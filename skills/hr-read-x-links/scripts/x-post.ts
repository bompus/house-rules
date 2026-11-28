#!/usr/bin/env bun
// Read X/Twitter posts through the public fxtwitter API (with vxtwitter, X
// syndication and oEmbed fallbacks): full text, expanded links, quoted posts,
// long-form articles, downloadable images, and optional self-threads/replies.
import { randomBytes } from "node:crypto";
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs as parseCli } from "node:util";
import {
  HEADERS,
  MAX_CONVERSATION_PAGES,
  buildConversation,
  decodeEntities,
  fetchConversation,
  fetchPost,
  finalizeAttachments,
  fromOembed,
  fromSyndication,
  fromVxTwitter,
  isAllowedMediaUrl,
  isUsableStatus,
  mergeVideos,
  parseStatusUrl,
  replyParent,
  validStatusId,
  type Article,
  type ConversationResult,
  type Facet,
  type ReplyEntry,
  type ReplyTarget,
  type Tweet,
  type VideoAttachment,
} from "./x-sources.ts";

export {
  buildConversation,
  decodeEntities,
  fetchConversation,
  fetchPost,
  fromOembed,
  fromSyndication,
  fromVxTwitter,
  isAllowedMediaUrl,
  isUsableStatus,
  parseStatusUrl,
  replyParent,
  validStatusId,
  type Article,
  type ConversationResult,
  type Facet,
  type ReplyEntry,
  type ReplyTarget,
  type Tweet,
  type VideoAttachment,
};

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const SAFE_EXT = /^[a-z0-9]{1,8}$/i;
const DEFAULT_MAX_REPLIES = 50;
const MAX_REPLIES_CAP = 200;
const MAX_MEDIA_REDIRECTS = 3;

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

/**
 * Select validated, non-overlapping URL facets matching `text` across one or more
 * `raw_text` sources in precedence order (earlier sources and entries win on overlap).
 */
export function compatibleUrlFacets(text: string, ...sources: Tweet["raw_text"][]): Facet[] {
  if (!text) {
    return [];
  }
  const kept: Facet[] = [];
  for (const raw of sources) {
    if (!raw || !Array.isArray(raw.facets) || (raw.text && raw.text !== text)) {
      continue;
    }
    for (const f of raw.facets as unknown[]) {
      if (!f || typeof f !== "object") {
        continue;
      }
      const c = f as Partial<Facet>;
      if (c.type !== "url" || typeof c.original !== "string" || !c.original) {
        continue;
      }
      if (typeof c.replacement !== "string" || !c.replacement || !Array.isArray(c.indices)) {
        continue;
      }
      const [start, end] = c.indices as unknown[];
      if (
        typeof start !== "number" ||
        typeof end !== "number" ||
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 0 ||
        end <= start ||
        end > text.length ||
        text.slice(start, end) !== c.original ||
        kept.some((k) => start < k.indices[1] && k.indices[0] < end)
      ) {
        continue;
      }
      kept.push({
        type: "url",
        original: c.original,
        replacement: c.replacement,
        indices: [start, end],
      });
    }
  }
  return kept;
}

/**
 * Reconcile two verified copies of the same post, preferring `primary` while preserving
 * text/facets, articles, quotes and distinct media that only `secondary` carries.
 */
export function mergeTweets(primary: Tweet, secondary: Tweet, depth = 0): Tweet {
  const photoUrls = new Set<string>();
  const photos: { url: string }[] = [];
  for (const p of [...(primary.media?.photos ?? []), ...(secondary.media?.photos ?? [])]) {
    if (p.url && !photoUrls.has(p.url)) {
      photoUrls.add(p.url);
      photos.push({ url: p.url });
    }
  }
  const videos = mergeVideos(primary.media?.videos ?? [], secondary.media?.videos ?? []);
  const attachments = finalizeAttachments(
    [...(primary.media?.attachments ?? []), ...(secondary.media?.attachments ?? [])],
    photos,
    videos,
  );
  let quote = primary.quote ?? secondary.quote;
  if (depth === 0 && primary.quote && secondary.quote) {
    const pId = validStatusId(primary.quote.id);
    const sId = validStatusId(secondary.quote.id);
    if (pId && pId === sId) {
      quote = mergeTweets(primary.quote, secondary.quote, 1);
    }
  }
  const primaryText = primary.raw_text?.text || primary.text || "";
  const secondaryText = secondary.raw_text?.text || secondary.text || "";
  const text = primaryText || secondaryText || undefined;
  const facets = text ? compatibleUrlFacets(text, primary.raw_text, secondary.raw_text) : [];
  const raw_text = text && facets.length > 0 ? { text, facets } : undefined;
  return {
    ...secondary,
    ...primary,
    id: primary.id || secondary.id,
    url: primary.url ?? secondary.url,
    text,
    raw_text,
    created_at: primary.created_at ?? secondary.created_at,
    created_timestamp: primary.created_timestamp ?? secondary.created_timestamp,
    replies: primary.replies ?? secondary.replies,
    author:
      primary.author || secondary.author
        ? {
            screen_name: primary.author?.screen_name ?? secondary.author?.screen_name,
            name: primary.author?.name ?? secondary.author?.name,
          }
        : undefined,
    replying_to: primary.replying_to ?? secondary.replying_to,
    replying_to_status: primary.replying_to_status ?? secondary.replying_to_status,
    article: primary.article ?? secondary.article,
    quote,
    media:
      photos.length || videos.length || attachments.length
        ? { photos, videos, attachments }
        : undefined,
  };
}

/** Post text with t.co links replaced by their targets. */
export function expandedText(tweet: Tweet): string {
  const text = tweet.raw_text?.text || tweet.text || "";
  const facets = compatibleUrlFacets(text, tweet.raw_text).sort(
    (a, b) => b.indices[0] - a.indices[0],
  );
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

/** Every image, video and unclassified attachment a post carries, including article images. */
export function mediaOf(tweet: Tweet): {
  photos: Photo[];
  videos: { url?: string; thumbnail?: string; duration?: number }[];
  attachments: string[];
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
  const attachments = finalizeAttachments(
    tweet.media?.attachments ?? [],
    photos,
    tweet.media?.videos ?? [],
  );
  return { photos, videos, attachments };
}

/**
 * Download an image from an allowed X media CDN URL (validating each redirect hop) and
 * atomically replace `path` via an exclusive temporary file in the same directory so an
 * existing symlink or hard link at `path` never overwrites an external target.
 */
export async function downloadMedia(url: string, path: string): Promise<string> {
  let current = url;
  let res: Response | null = null;
  for (let hop = 0; hop <= MAX_MEDIA_REDIRECTS; hop++) {
    if (!isAllowedMediaUrl(current)) {
      throw new Error(`disallowed media URL: ${current}`);
    }
    const candidate = await fetch(current, { headers: HEADERS, redirect: "manual" });
    if (REDIRECT_STATUSES.has(candidate.status)) {
      const loc = candidate.headers.get("location");
      if (!loc) {
        throw new Error(`HTTP ${candidate.status} without Location`);
      }
      if (hop === MAX_MEDIA_REDIRECTS) {
        throw new Error("too many media redirects");
      }
      current = new URL(loc, current).toString();
      continue;
    }
    res = candidate;
    break;
  }
  if (!res || !res.ok) {
    throw new Error(`HTTP ${res?.status ?? "unknown"}`);
  }
  const bytes = Buffer.from(await res.arrayBuffer());
  const tmp = join(dirname(path), `.x-post-${process.pid}-${randomBytes(6).toString("hex")}.tmp`);
  try {
    writeFileSync(tmp, bytes, { flag: "wx" });
    renameSync(tmp, path);
  } catch (error) {
    rmSync(tmp, { force: true });
    throw error;
  }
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
  const { photos, videos, attachments } = mediaOf(tweet);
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
      `image ${i + 1}: ${await downloadMedia(url, path).catch((e: unknown) => `${url} (download failed: ${e instanceof Error ? e.message : String(e)})`)}`,
    );
  }
  for (const [i, v] of videos.entries()) {
    const thumb = v.thumbnail ? ` thumbnail: ${v.thumbnail}` : "";
    if (v.url) {
      out.push(`video ${i + 1} (${v.duration ?? "?"}s, not readable as text): ${v.url}${thumb}`);
    } else {
      out.push(`video ${i + 1} (${v.duration ?? "?"}s, playback URL unavailable)${thumb}`);
    }
  }
  for (const [i, url] of attachments.entries()) {
    out.push(`attachment ${i + 1} (unclassified media): ${url}`);
  }
  return out.join("\n");
}

async function renderWithQuote(
  tweet: Tweet,
  mediaDir: string | null,
  label: string,
  opts: { noteEarlier?: boolean },
  quoteCache: Map<string, Tweet>,
): Promise<string[]> {
  const parts = [await render(tweet, mediaDir, label, opts)];
  if (!tweet.quote) {
    return parts;
  }
  const embedded = tweet.quote;
  let quote = embedded;
  const quoteId = validStatusId(embedded.id);
  if (quoteId) {
    const cached = quoteCache.get(quoteId);
    if (cached) {
      quote = mergeTweets(cached, embedded);
    } else {
      try {
        const fetched = await fetchPost(embedded.author?.screen_name ?? "i", quoteId);
        quote = fetched.fallback
          ? mergeTweets(embedded, fetched.tweet)
          : mergeTweets(fetched.tweet, embedded);
        quoteCache.set(quoteId, quote);
        if (fetched.fallback) {
          console.error(`quoted ${quoteId}: source: ${fetched.fallback}`);
        }
      } catch (error) {
        parts.push(
          `Quoted post fetch failed (${error instanceof Error ? error.message : String(error)}); showing the embedded copy, which can lack its article and full media.`,
        );
      }
    }
  }
  parts.push(await render(quote, mediaDir, "Quoted post", { noteEarlier: true }));
  return parts;
}

function formatRepliesHeading(conv: ConversationResult): string {
  const parts: string[] = [
    `${conv.replies.length} shown`,
    `${conv.directToRoot} direct to post${conv.reportedReplies !== undefined ? ` of ${conv.reportedReplies} reported` : ""}`,
  ];
  if (conv.nestedOrOther > 0) {
    parts.push(`${conv.nestedOrOther} nested or unknown-parent`);
  }
  if (conv.omitted > 0) {
    parts.push(`${conv.omitted} fetched replies omitted by --max-replies`);
  }
  if (conv.hasMorePages) {
    const why =
      conv.stopReason === "page-limit"
        ? `${MAX_CONVERSATION_PAGES}-page limit reached`
        : "stopped at --max-replies";
    parts.push(`more pages unread (${why})`);
  }
  if (conv.partialError) {
    parts.push(`paging stopped: ${conv.partialError}`);
  }
  return `#### Replies (${parts.join("; ")})`;
}

/** Read and render one X status URL, reconciling verified single-post and conversation copies. */
export async function readStatus(
  ref: { user: string; id: string },
  opts: { mediaDir: string | null; replies: boolean; maxReplies: number },
): Promise<string> {
  let postRes: { tweet: Tweet; fallback?: string } | null = null;
  let postError: string | null = null;
  try {
    postRes = await fetchPost(ref.user, ref.id);
  } catch (error) {
    postError = error instanceof Error ? error.message : String(error);
  }

  let conv: ConversationResult | null = null;
  let convError: string | null = null;
  if (opts.replies) {
    try {
      conv = await fetchConversation(ref.id, opts.maxReplies);
    } catch (error) {
      convError = error instanceof Error ? error.message : String(error);
    }
  }

  let tweet: Tweet;
  if (postRes && conv) {
    tweet = postRes.fallback
      ? mergeTweets(conv.root, postRes.tweet)
      : mergeTweets(postRes.tweet, conv.root);
  } else if (postRes) {
    tweet = postRes.tweet;
    if (postRes.fallback) {
      console.error(`${ref.user}/status/${ref.id}: source: ${postRes.fallback}`);
    }
  } else if (conv) {
    tweet = conv.root;
    console.error(`${ref.user}/status/${ref.id}: source: fxtwitter conversation fallback`);
  } else {
    const reason = [postError, convError].filter(Boolean).join("; ");
    throw new Error(reason || `${ref.user}/status/${ref.id}: fetch failed`);
  }

  const quoteCache = new Map<string, Tweet>([[ref.id, tweet]]);
  const parts: string[] = [];
  if (conv) {
    for (const [i, ancestor] of conv.ancestors.entries()) {
      parts.push(
        ...(await renderWithQuote(
          ancestor,
          opts.mediaDir,
          `Earlier thread post ${i + 1}`,
          {},
          quoteCache,
        )),
      );
    }
  }
  parts.push(
    ...(await renderWithQuote(
      tweet,
      opts.mediaDir,
      "Post",
      { noteEarlier: !(conv && conv.ancestors.length > 0) },
      quoteCache,
    )),
  );
  if (conv) {
    for (const [i, post] of conv.thread.entries()) {
      parts.push(
        ...(await renderWithQuote(post, opts.mediaDir, `Thread post ${i + 2}`, {}, quoteCache)),
      );
    }
    parts.push(formatRepliesHeading(conv));
    for (const entry of conv.replies) {
      const label = entry.depth > 1 ? `Reply (depth ${entry.depth})` : "Reply";
      parts.push(...(await renderWithQuote(entry.tweet, opts.mediaDir, label, {}, quoteCache)));
    }
  } else if (convError) {
    parts.push(`Replies fetch failed (${convError}); open the post in a browser to read replies.`);
  }
  return parts.join("\n\n");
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
      const rendered = await readStatus(ref, { mediaDir, replies, maxReplies });
      console.log(`## ${input}\n${rendered}\n`);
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
