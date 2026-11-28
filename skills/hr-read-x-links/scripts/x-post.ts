#!/usr/bin/env bun
// Read X/Twitter posts through the public fxtwitter API (with vxtwitter, X
// syndication and oEmbed fallbacks): full text, expanded links, quoted posts,
// long-form articles, downloadable images, and optional self-threads/replies.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs as parseCli } from "node:util";

const API = "https://api.fxtwitter.com";
const VX_API = "https://api.vxtwitter.com";
const SYNDICATION_API = "https://cdn.syndication.twimg.com/tweet-result";
const OEMBED_API = "https://publish.twitter.com/oembed";
// pbs.twimg.com answers 403 without a browser-like user agent.
const HEADERS = { "user-agent": "Mozilla/5.0" };
const HOSTS = /^(?:www\.|mobile\.)?(?:x|twitter|fixupx|fxtwitter|vxtwitter|fixvx)\.com$/;
const DECIMAL_ID = /^\d+$/;
const SAFE_EXT = /^[a-z0-9]{1,8}$/i;
const DEFAULT_MAX_REPLIES = 50;
const MAX_REPLIES_CAP = 200;

// The parts of fxtwitter's response this script reads.
type Facet = { type?: string; original?: string; replacement?: string; indices: [number, number] };
type ArticleMedia = { media_id?: string; media_info?: { original_img_url?: string } };
type Block = { type?: string; text?: string; entityRanges?: { key?: number | string }[] };
type Entity = { type?: string; data?: { mediaItems?: { mediaId?: string }[] } };
export type Article = {
  title?: string;
  content?: { blocks?: Block[]; entityMap?: { key: number | string; value: Entity }[] };
  cover_media?: ArticleMedia;
  media_entities?: ArticleMedia[];
};
export type ReplyTarget = string | { screen_name?: string; status?: string } | null;
export type Tweet = {
  id: string;
  type?: string;
  url?: string;
  text?: string;
  created_at?: string;
  created_timestamp?: number;
  replies?: number;
  raw_text?: { text?: string; facets?: Facet[] };
  author?: { screen_name?: string; name?: string };
  replying_to?: ReplyTarget;
  replying_to_status?: string | null;
  media?: {
    photos?: { url: string }[];
    videos?: { url: string; thumbnail_url?: string; duration?: number }[];
  };
  article?: Article;
  quote?: Tweet;
};

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** Decode standard named and numeric HTML entities. */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Valid decimal status ID string, or null when missing or unsafe. */
export function validStatusId(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") {
    return null;
  }
  const s = String(value);
  return DECIMAL_ID.test(s) ? s : null;
}

/** `{ user, id }` for a post URL on x.com or a known mirror; null otherwise. */
export function parseStatusUrl(input: string): { user: string; id: string } | null {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (!HOSTS.test(url.hostname)) {
    return null;
  }
  const match = /^\/([^/]+)\/status(?:es)?\/(\d+)/.exec(url.pathname);
  return match ? { user: match[1]!, id: match[2]! } : null;
}

/** Safe path for a downloaded image inside `mediaDir`; null when `tweetId` is not a decimal status ID. */
export function mediaDownloadPath(
  mediaDir: string,
  tweetId: unknown,
  index: number,
  url: string,
): string | null {
  const safeId = validStatusId(tweetId);
  if (!safeId) {
    return null;
  }
  const rawExt = /\.(\w+)(?:\?|$)/.exec(url)?.[1] ?? "jpg";
  const ext = SAFE_EXT.test(rawExt) ? rawExt.toLowerCase() : "jpg";
  return join(mediaDir, `${safeId}-${index}.${ext}`);
}

/** Parent handle and status id, handling both FxTwitter v1 strings and v2 objects. */
export function replyParent(tweet: Tweet): { user: string | null; status: string | null } {
  const rt = tweet.replying_to;
  if (rt && typeof rt === "object") {
    return {
      user: rt.screen_name ?? null,
      status: rt.status ? String(rt.status) : (tweet.replying_to_status ?? null),
    };
  }
  return {
    user: typeof rt === "string" && rt ? rt : null,
    status: tweet.replying_to_status ? String(tweet.replying_to_status) : null,
  };
}

/** Post text with t.co links replaced by their targets. */
export function expandedText(tweet: Tweet): string {
  const text = tweet.raw_text?.text ?? tweet.text ?? "";
  const facets = (tweet.raw_text?.facets ?? [])
    .filter((f) => f.type === "url" && f.original && f.replacement)
    .sort((a, b) => b.indices[0] - a.indices[0]);
  let out = text;
  for (const f of facets) {
    out = out.slice(0, f.indices[0]) + f.replacement + out.slice(f.indices[1]);
  }
  return out;
}

export type Photo = { url: string; id: string | null };

/**
 * Article body as Markdown-ish text. An image block becomes `[image N]`, where N
 * is that image's position in `mediaOf(tweet).photos` (and its downloaded file).
 */
export function articleText(article: Article | undefined, photos: Photo[] = []): string {
  const blocks = article?.content?.blocks ?? [];
  const entities = new Map(
    (article?.content?.entityMap ?? []).map((e) => [String(e.key), e.value]),
  );
  const lines: string[] = [];
  let ordered = 0;
  for (const block of blocks) {
    const text = (block.text ?? "").trim();
    if (block.type !== "ordered-list-item") {
      ordered = 0;
    }
    if (block.type === "atomic") {
      const entity = entities.get(String(block.entityRanges?.[0]?.key));
      const mediaId = entity?.type === "MEDIA" ? entity.data?.mediaItems?.[0]?.mediaId : null;
      if (mediaId) {
        const n = photos.findIndex((p) => p.id === mediaId);
        lines.push(n >= 0 ? `[image ${n + 1}]` : "[image]");
      }
      continue;
    }
    if (!text) {
      continue;
    }
    if (block.type === "header-one") {
      lines.push(`# ${text}`);
    } else if (block.type === "header-two") {
      lines.push(`## ${text}`);
    } else if (block.type === "unordered-list-item") {
      lines.push(`- ${text}`);
    } else if (block.type === "ordered-list-item") {
      lines.push(`${++ordered}. ${text}`);
    } else if (block.type === "blockquote") {
      lines.push(`> ${text}`);
    } else {
      lines.push(text);
    }
  }
  return lines.join("\n");
}

/** Every image and video a post carries, including article images. */
export function mediaOf(tweet: Tweet): {
  photos: Photo[];
  videos: { url: string; thumbnail?: string; duration?: number }[];
} {
  const photos: Photo[] = (tweet.media?.photos ?? []).map((p) => ({ url: p.url, id: null }));
  const article = tweet.article;
  for (const m of [article?.cover_media, ...(article?.media_entities ?? [])]) {
    if (m?.media_info?.original_img_url) {
      photos.push({ url: m.media_info.original_img_url, id: m.media_id ?? null });
    }
  }
  const videos = (tweet.media?.videos ?? []).map((v) => ({
    url: v.url,
    thumbnail: v.thumbnail_url,
    duration: v.duration,
  }));
  return { photos, videos };
}

function assertIdMatch(actual: unknown, expected: string, route: string): void {
  const got = validStatusId(actual) ?? "";
  if (got !== expected) {
    throw new Error(`${route} returned status ${got || "(missing)"} instead of ${expected}`);
  }
}

type VxPayload = {
  tweetID?: string;
  tweetURL?: string;
  text?: string;
  date?: string;
  date_epoch?: number;
  user_screen_name?: string;
  user_name?: string;
  replyingTo?: string | null;
  replyingToID?: string | null;
  mediaURLs?: string[];
  media_extended?: {
    type?: string;
    url?: string;
    thumbnail_url?: string;
    duration_millis?: number;
  }[];
};

/** Normalize a vxTwitter JSON payload into a Tweet, checking the returned ID. */
export function fromVxTwitter(raw: unknown, expectedId: string): Tweet {
  const d = (raw ?? {}) as VxPayload;
  if (!d.tweetID) {
    throw new Error("vxtwitter: missing tweetID");
  }
  assertIdMatch(d.tweetID, expectedId, "vxtwitter");
  const photos: { url: string }[] = [];
  const videos: { url: string; thumbnail_url?: string; duration?: number }[] = [];
  if (Array.isArray(d.media_extended) && d.media_extended.length > 0) {
    for (const m of d.media_extended) {
      if (!m.url) {
        continue;
      }
      if (m.type === "video" || m.type === "gif") {
        videos.push({
          url: m.url,
          thumbnail_url: m.thumbnail_url,
          duration:
            typeof m.duration_millis === "number"
              ? Math.round(m.duration_millis / 1000)
              : undefined,
        });
      } else {
        photos.push({ url: m.url });
      }
    }
  } else if (Array.isArray(d.mediaURLs)) {
    for (const url of d.mediaURLs) {
      if (url) {
        photos.push({ url });
      }
    }
  }
  return {
    id: String(d.tweetID),
    url:
      d.tweetURL?.replace("twitter.com", "x.com") ??
      `https://x.com/${d.user_screen_name ?? "i"}/status/${d.tweetID}`,
    text: d.text ?? "",
    created_at:
      typeof d.date_epoch === "number" ? new Date(d.date_epoch * 1000).toISOString() : d.date,
    author: { screen_name: d.user_screen_name, name: d.user_name },
    replying_to: d.replyingTo ?? null,
    replying_to_status: d.replyingToID ?? null,
    media: photos.length || videos.length ? { photos, videos } : undefined,
  };
}

type SyndicationPayload = {
  __typename?: string;
  id_str?: string;
  text?: string;
  created_at?: string;
  in_reply_to_screen_name?: string | null;
  in_reply_to_status_id_str?: string | null;
  user?: { screen_name?: string; name?: string };
  photos?: { url?: string }[];
  tombstone?: { text?: { text?: string } };
};

/** Normalize an X syndication CDN payload into a Tweet, rejecting tombstones and ID mismatches. */
export function fromSyndication(raw: unknown, expectedId: string): Tweet {
  const d = (raw ?? {}) as SyndicationPayload;
  if (d.__typename === "TweetTombstone") {
    throw new Error(`syndication: ${d.tombstone?.text?.text ?? "post unavailable"}`);
  }
  if (!d.id_str) {
    throw new Error("syndication: empty result");
  }
  assertIdMatch(d.id_str, expectedId, "syndication");
  const photos = (d.photos ?? [])
    .filter((p): p is { url: string } => typeof p.url === "string" && p.url.length > 0)
    .map((p) => ({ url: p.url }));
  return {
    id: d.id_str,
    url: `https://x.com/${d.user?.screen_name ?? "i"}/status/${d.id_str}`,
    text: d.text ?? "",
    created_at: d.created_at,
    author: { screen_name: d.user?.screen_name, name: d.user?.name },
    replying_to: d.in_reply_to_screen_name ?? null,
    replying_to_status: d.in_reply_to_status_id_str ?? null,
    media: photos.length ? { photos } : undefined,
  };
}

type OembedPayload = {
  url?: string;
  author_name?: string;
  author_url?: string;
  html?: string;
};

/** Normalize an X oEmbed payload into a text-only Tweet, requiring a recognized status URL and matching ID. */
export function fromOembed(raw: unknown, expectedId: string): Tweet {
  const d = (raw ?? {}) as OembedPayload;
  const parsedUrl = typeof d.url === "string" ? parseStatusUrl(d.url) : null;
  if (!parsedUrl) {
    throw new Error("oembed: missing or unrecognized status URL");
  }
  assertIdMatch(parsedUrl.id, expectedId, "oembed");
  const html = d.html ?? "";
  const p = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(html)?.[1] ?? "";
  if (!p) {
    throw new Error("oembed: missing post text");
  }
  const text = decodeEntities(
    p
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(
        /<a\s[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi,
        (_, href: string, label: string) => {
          const cleanHref = decodeEntities(href);
          const cleanLabel = decodeEntities(label.replace(/<[^>]+>/g, "")).trim();
          return !cleanLabel || cleanLabel === cleanHref
            ? cleanHref
            : `${cleanLabel} (${cleanHref})`;
        },
      )
      .replace(/<[^>]+>/g, ""),
  ).trim();
  const screenName =
    /(?:twitter|x)\.com\/([A-Za-z0-9_]+)/i.exec(d.author_url ?? "")?.[1] ?? parsedUrl.user;
  const dateText =
    /<a href="https:\/\/(?:twitter|x)\.com\/[^"]+\/status\/\d+[^"]*">([^<]+)<\/a>\s*<\/blockquote>/i.exec(
      html,
    )?.[1];
  return {
    id: expectedId,
    url: d.url!.replace("twitter.com", "x.com"),
    text,
    created_at: dateText,
    author: { screen_name: screenName, name: d.author_name },
  };
}

async function fetchFxPost(user: string, id: string): Promise<Tweet> {
  const res = await fetch(`${API}/${user}/status/${id}`, { headers: HEADERS });
  const body = (await res.json().catch(() => null)) as { tweet?: Tweet; message?: string } | null;
  if (!res.ok || !body?.tweet) {
    throw new Error(`fxtwitter HTTP ${res.status} ${body?.message ?? ""}`.trim());
  }
  assertIdMatch(body.tweet.id, id, "fxtwitter");
  return body.tweet;
}

async function fetchVxPost(user: string, id: string): Promise<Tweet> {
  const res = await fetch(`${VX_API}/${user}/status/${id}`, { headers: HEADERS });
  if (!res.ok) {
    throw new Error(`vxtwitter HTTP ${res.status}`);
  }
  const text = await res.text();
  if (!text.trimStart().startsWith("{")) {
    throw new Error("vxtwitter returned non-JSON (no post data)");
  }
  return fromVxTwitter(JSON.parse(text), id);
}

async function fetchSyndicationPost(id: string): Promise<Tweet> {
  const res = await fetch(`${SYNDICATION_API}?id=${id}&token=a`, { headers: HEADERS });
  if (!res.ok) {
    throw new Error(`syndication HTTP ${res.status}`);
  }
  const text = await res.text();
  if (!text.trim()) {
    throw new Error("syndication returned empty body");
  }
  return fromSyndication(JSON.parse(text), id);
}

async function fetchOembedPost(user: string, id: string): Promise<Tweet> {
  const target = encodeURIComponent(`https://x.com/${user}/status/${id}`);
  const res = await fetch(`${OEMBED_API}?url=${target}&omit_script=1`, { headers: HEADERS });
  if (!res.ok) {
    throw new Error(`oembed HTTP ${res.status}`);
  }
  return fromOembed(await res.json(), id);
}

/** Fetch one post through FxTwitter, falling back to vxTwitter, X syndication and oEmbed. */
export async function fetchPost(
  user: string,
  id: string,
): Promise<{ tweet: Tweet; fallback?: string }> {
  const routes: { name: string; note?: string; run: () => Promise<Tweet> }[] = [
    { name: "fxtwitter", run: () => fetchFxPost(user, id) },
    {
      name: "vxtwitter",
      note: "vxtwitter fallback (cached copy; articles and quotes may be omitted)",
      run: () => fetchVxPost(user, id),
    },
    {
      name: "syndication",
      note: "X syndication fallback (articles and quotes may be omitted)",
      run: () => fetchSyndicationPost(id),
    },
    {
      name: "oembed",
      note: "X oEmbed fallback (text only; media, quotes and articles omitted)",
      run: () => fetchOembedPost(user, id),
    },
  ];
  const errors: string[] = [];
  for (const route of routes) {
    try {
      const tweet = await route.run();
      return route.note ? { tweet, fallback: route.note } : { tweet };
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  throw new Error(`${user}/status/${id}: ${errors.join("; ")}`);
}

export type ReplyEntry = { tweet: Tweet; depth: number };

function isUsableStatus(t: Tweet | null | undefined): t is Tweet {
  if (!t || typeof t !== "object") {
    return false;
  }
  if (t.type === "tombstone") {
    return false;
  }
  return validStatusId(t.id) !== null;
}

/**
 * Separate earlier ancestor posts, the focal author's self-thread continuations,
 * and other replies (flattened in tree order with depth 1 = direct reply to the
 * focal post/self-thread or unloaded parent, 2+ = nested reply).
 */
export function buildConversation(
  rootId: string,
  root: Tweet,
  threadPosts: Tweet[],
  replyPosts: Tweet[],
  maxReplies: number,
): { ancestors: Tweet[]; thread: Tweet[]; replies: ReplyEntry[]; omitted: number } {
  const rootAuthor = root.author?.screen_name?.toLowerCase() ?? "";
  const seenThread = new Set<string>();
  const cleanThread: Tweet[] = [];
  for (const t of threadPosts) {
    if (!isUsableStatus(t)) {
      continue;
    }
    const tid = String(t.id);
    if (seenThread.has(tid)) {
      continue;
    }
    seenThread.add(tid);
    cleanThread.push(t);
  }

  // FxTwitter's `thread` holds the ancestor chain up to the focal status, and any
  // self-thread continuations after it. Keep ancestors in provider order and seed
  // self-thread continuation detection strictly from the focal post.
  const rootIdx = cleanThread.findIndex((t) => String(t.id) === rootId);
  const ancestors: Tweet[] = [];
  const ancestorIds = new Set<string>();
  const thread: Tweet[] = [];
  const selfThreadIds = new Set<string>([rootId]);

  if (rootIdx >= 0) {
    for (const t of cleanThread.slice(0, rootIdx)) {
      ancestors.push(t);
      ancestorIds.add(String(t.id));
    }
    for (const t of cleanThread.slice(rootIdx + 1)) {
      const tid = String(t.id);
      const author = t.author?.screen_name?.toLowerCase() ?? "";
      if (rootAuthor && author === rootAuthor) {
        selfThreadIds.add(tid);
        thread.push(t);
      }
    }
  } else {
    // If `thread` omits the focal status, treat entries preceding its parent chain as ancestors.
    for (const t of cleanThread) {
      const tid = String(t.id);
      if (tid === rootId) {
        continue;
      }
      ancestors.push(t);
      ancestorIds.add(tid);
    }
  }

  // FxTwitter sometimes places self-thread continuations inside `replies`.
  let added = true;
  while (added) {
    added = false;
    for (const r of replyPosts) {
      if (!isUsableStatus(r)) {
        continue;
      }
      const rid = String(r.id);
      if (selfThreadIds.has(rid) || ancestorIds.has(rid)) {
        continue;
      }
      const author = r.author?.screen_name?.toLowerCase() ?? "";
      const parentId = replyParent(r).status;
      if (rootAuthor && author === rootAuthor && parentId && selfThreadIds.has(parentId)) {
        selfThreadIds.add(rid);
        thread.push(r);
        added = true;
      }
    }
  }
  thread.sort((a, b) => (a.created_timestamp ?? 0) - (b.created_timestamp ?? 0));

  type Node = { tweet: Tweet; children: Node[] };
  const nodes = new Map<string, Node>();
  for (const r of replyPosts) {
    if (!isUsableStatus(r)) {
      continue;
    }
    const rid = String(r.id);
    if (selfThreadIds.has(rid) || ancestorIds.has(rid) || nodes.has(rid)) {
      continue;
    }
    nodes.set(rid, { tweet: r, children: [] });
  }
  const roots: Node[] = [];
  for (const node of nodes.values()) {
    const parentId = replyParent(node.tweet).status;
    const parent =
      parentId && !selfThreadIds.has(parentId) && !ancestorIds.has(parentId)
        ? nodes.get(parentId)
        : undefined;
    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }
  const all: ReplyEntry[] = [];
  const walk = (list: Node[], depth: number) => {
    for (const node of list) {
      all.push({ tweet: node.tweet, depth });
      walk(node.children, depth + 1);
    }
  };
  walk(roots, 1);
  const kept = all.slice(0, maxReplies);
  return { ancestors, thread, replies: kept, omitted: all.length - kept.length };
}

type ConversationPayload = {
  code?: number;
  message?: string;
  status?: Tweet | null;
  thread?: Tweet[];
  replies?: Tweet[];
  cursor?: { bottom?: string | null };
};

export type ConversationResult = {
  ancestors: Tweet[];
  thread: Tweet[];
  replies: ReplyEntry[];
  omitted: number;
  reportedReplies?: number;
  pages: number;
  partialError?: string;
};

/** Fetch a post's ancestor chain, self-thread and replies from FxTwitter's `/2/conversation/<id>` API. */
export async function fetchConversation(
  id: string,
  maxReplies: number,
): Promise<ConversationResult> {
  const maxPages = Math.min(5, Math.ceil(maxReplies / 20) + 1);
  let cursor: string | undefined;
  let root: Tweet | undefined;
  const threadPosts: Tweet[] = [];
  const replyPosts: Tweet[] = [];
  let pages = 0;
  let partialError: string | undefined;

  while (pages < maxPages) {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    let body: ConversationPayload;
    try {
      const res = await fetch(`${API}/2/conversation/${id}${query}`, { headers: HEADERS });
      const parsed = (await res.json().catch(() => null)) as ConversationPayload | null;
      if (!res.ok || !parsed) {
        throw new Error(
          `fxtwitter conversation HTTP ${res.status} ${parsed?.message ?? ""}`.trim(),
        );
      }
      if (parsed.status) {
        assertIdMatch(parsed.status.id, id, "fxtwitter conversation");
      } else if (pages === 0) {
        throw new Error(
          `fxtwitter conversation HTTP ${res.status} ${parsed.message ?? "missing status"}`.trim(),
        );
      } else if (!Array.isArray(parsed.replies)) {
        throw new Error(`fxtwitter conversation HTTP ${res.status} missing replies on cursor page`);
      }
      body = parsed;
    } catch (error) {
      if (pages === 0) {
        throw error;
      }
      partialError = error instanceof Error ? error.message : String(error);
      break;
    }
    pages++;
    if (body.status) {
      root ??= body.status;
    }
    if (Array.isArray(body.thread)) {
      threadPosts.push(...body.thread);
    }
    const pageReplies = Array.isArray(body.replies) ? body.replies : [];
    replyPosts.push(...pageReplies);
    const displayableCount = buildConversation(id, root!, threadPosts, replyPosts, maxReplies)
      .replies.length;
    const next = body.cursor?.bottom ?? undefined;
    if (displayableCount >= maxReplies || !next || pageReplies.length === 0 || next === cursor) {
      break;
    }
    cursor = next;
  }

  const built = buildConversation(id, root!, threadPosts, replyPosts, maxReplies);
  return {
    ...built,
    reportedReplies: typeof root?.replies === "number" ? root.replies : undefined,
    pages,
    partialError,
  };
}

async function download(url: string, path: string): Promise<string> {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  return path;
}

async function render(
  tweet: Tweet,
  mediaDir: string | null,
  label: string,
  opts: { noteEarlier?: boolean } = {},
): Promise<string> {
  const out: string[] = [];
  const a = tweet.author ?? {};
  out.push(
    `### ${label}: @${a.screen_name ?? "unknown"} (${a.name ?? ""}) · ${tweet.created_at ?? ""}`,
  );
  if (tweet.url) {
    out.push(tweet.url);
  }
  const parent = replyParent(tweet);
  if (parent.user || parent.status) {
    const suffix = opts.noteEarlier ? "; earlier thread posts are not included." : "";
    out.push(
      `Reply to @${parent.user ?? "unknown"}${parent.status ? ` (${parent.status})` : ""}${suffix}`,
    );
  }
  out.push("", expandedText(tweet));
  const { photos, videos } = mediaOf(tweet);
  if (tweet.article) {
    out.push("", `#### Article: ${tweet.article.title}`, "", articleText(tweet.article, photos));
  }
  for (const [i, { url }] of photos.entries()) {
    if (!mediaDir) {
      out.push(`image ${i + 1}: ${url}`);
      continue;
    }
    const path = mediaDownloadPath(mediaDir, tweet.id, i + 1, url);
    if (!path) {
      out.push(`image ${i + 1}: ${url} (download skipped: invalid status ID)`);
      continue;
    }
    out.push(
      `image ${i + 1}: ${await download(url, path).catch((e: unknown) => `${url} (download failed: ${e instanceof Error ? e.message : String(e)})`)}`,
    );
  }
  for (const [i, v] of videos.entries()) {
    out.push(
      `video ${i + 1} (${v.duration ?? "?"}s, not readable as text): ${v.url} thumbnail: ${v.thumbnail}`,
    );
  }
  return out.join("\n");
}

export function parseArgs(argv: string[]): {
  mediaDir: string | null;
  replies: boolean;
  maxReplies: number;
  urls: string[];
  error?: string;
} {
  let parsed;
  try {
    parsed = parseCli({
      args: argv,
      allowPositionals: true,
      options: {
        "media-dir": { type: "string" },
        replies: { type: "boolean" },
        "max-replies": { type: "string" },
      },
    });
  } catch (error) {
    return {
      mediaDir: null,
      replies: false,
      maxReplies: DEFAULT_MAX_REPLIES,
      urls: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
  const mediaDir = parsed.values["media-dir"] ?? null;
  // A forgotten directory would otherwise take the first URL as its value.
  if (mediaDir !== null && /^https?:/i.test(mediaDir)) {
    return {
      mediaDir: null,
      replies: false,
      maxReplies: DEFAULT_MAX_REPLIES,
      urls: [],
      error: "--media-dir needs a directory value",
    };
  }
  const rawMax = parsed.values["max-replies"];
  const maxReplies = rawMax === undefined ? DEFAULT_MAX_REPLIES : Number(rawMax);
  if (!Number.isInteger(maxReplies) || maxReplies < 1 || maxReplies > MAX_REPLIES_CAP) {
    return {
      mediaDir: null,
      replies: false,
      maxReplies: DEFAULT_MAX_REPLIES,
      urls: [],
      error: `bad --max-replies value ${rawMax} (expected integer 1..${MAX_REPLIES_CAP})`,
    };
  }
  const replies = parsed.values.replies === true || rawMax !== undefined;
  return { mediaDir, replies, maxReplies, urls: parsed.positionals };
}

async function main(argv: string[]): Promise<number> {
  const { mediaDir, replies, maxReplies, urls, error } = parseArgs(argv);
  if (error || urls.length === 0) {
    if (error) {
      console.error(error);
    }
    console.error(
      "usage: x-post.ts [--media-dir DIR] [--replies] [--max-replies N] <x.com status URL>...",
    );
    return 2;
  }
  if (mediaDir) {
    mkdirSync(mediaDir, { recursive: true });
  }
  let failed = 0;
  for (const input of urls) {
    const ref = parseStatusUrl(input);
    if (!ref) {
      console.log(`## ${input}\nnot an X post URL\n`);
      failed++;
      continue;
    }
    try {
      const { tweet, fallback } = await fetchPost(ref.user, ref.id);
      if (fallback) {
        console.error(`${ref.user}/status/${ref.id}: source: ${fallback}`);
      }
      let conv: ConversationResult | null = null;
      let convError: string | null = null;
      if (replies) {
        try {
          conv = await fetchConversation(ref.id, maxReplies);
        } catch (error) {
          convError = error instanceof Error ? error.message : String(error);
        }
      }
      const parts: string[] = [];
      if (conv) {
        for (const [i, ancestor] of conv.ancestors.entries()) {
          parts.push(await render(ancestor, mediaDir, `Earlier thread post ${i + 1}`));
        }
      }
      parts.push(
        await render(tweet, mediaDir, "Post", {
          noteEarlier: !(conv && conv.ancestors.length > 0),
        }),
      );
      // The embedded quote omits its article and full media; fetch it directly.
      if (tweet.quote) {
        const embedded = tweet.quote;
        let quote = embedded;
        const quoteId = validStatusId(embedded.id);
        if (quoteId) {
          try {
            const fetched = await fetchPost(embedded.author?.screen_name ?? "i", quoteId);
            quote = fetched.tweet;
            if (fetched.fallback) {
              console.error(`quoted ${quoteId}: source: ${fetched.fallback}`);
            }
          } catch (error) {
            parts.push(
              `Quoted post fetch failed (${error instanceof Error ? error.message : String(error)}); showing the embedded copy, which can lack its article and full media.`,
            );
          }
        }
        parts.push(await render(quote, mediaDir, "Quoted post", { noteEarlier: true }));
      }
      if (conv) {
        for (const [i, post] of conv.thread.entries()) {
          parts.push(await render(post, mediaDir, `Thread post ${i + 2}`));
        }
        const meta: string[] = [`${conv.replies.length} loaded`];
        if (conv.reportedReplies !== undefined) {
          meta.push(`${conv.reportedReplies} reported`);
        }
        if (conv.omitted > 0) {
          meta.push(`${conv.omitted} omitted by --max-replies`);
        }
        if (conv.partialError) {
          meta.push(`paging stopped: ${conv.partialError}`);
        }
        parts.push(`#### Replies (${meta.join("; ")})`);
        for (const entry of conv.replies) {
          const label = entry.depth > 1 ? `Reply (depth ${entry.depth})` : "Reply";
          parts.push(await render(entry.tweet, mediaDir, label));
        }
      } else if (convError) {
        parts.push(
          `Replies fetch failed (${convError}); open the post in a browser to read replies.`,
        );
      }
      console.log(`## ${input}\n${parts.join("\n\n")}\n`);
    } catch (error) {
      console.log(
        `## ${input}\nfetch failed: ${error instanceof Error ? error.message : String(error)}\n`,
      );
      failed++;
    }
  }
  return failed ? 1 : 0;
}

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
