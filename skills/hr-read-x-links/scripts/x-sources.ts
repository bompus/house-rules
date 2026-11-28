// X/Twitter post and conversation fetchers plus fallback normalizers
// (FxTwitter, vxTwitter, X syndication CDN and X oEmbed).
export const API = "https://api.fxtwitter.com";
const VX_API = "https://api.vxtwitter.com";
const SYNDICATION_API = "https://cdn.syndication.twimg.com/tweet-result";
const OEMBED_API = "https://publish.twitter.com/oembed";
// pbs.twimg.com answers 403 without a browser-like user agent.
export const HEADERS = { "user-agent": "Mozilla/5.0" };
const HOSTS = /^(?:www\.|mobile\.)?(?:x|twitter|fixupx|fxtwitter|vxtwitter|fixvx)\.com$/;
const MEDIA_HOSTS = /^(?:pbs|ton|abs)\.twimg\.com$/i;
const DECIMAL_ID = /^\d+$/;
const IMAGE_EXT = /\.(?:jpe?g|png|webp|gif)(?:\?|$)/i;
const VIDEO_EXT = /\.(?:mp4|m3u8|webm)(?:\?|$)/i;
export const MAX_CONVERSATION_PAGES = 5;

export type Facet = {
  type?: string;
  original?: string;
  replacement?: string;
  indices: [number, number];
};
type ArticleMedia = { media_id?: string; media_info?: { original_img_url?: string } };
type Block = { type?: string; text?: string; entityRanges?: { key?: number | string }[] };
type Entity = { type?: string; data?: { mediaItems?: { mediaId?: string }[] } };
export type Article = {
  title?: string;
  content?: { blocks?: Block[]; entityMap?: { key: number | string; value: Entity }[] };
  cover_media?: ArticleMedia;
  media_entities?: ArticleMedia[];
};
export type VideoAttachment = { url?: string; thumbnail_url?: string; duration?: number };
export type ReplyTarget = string | { screen_name?: string; status?: string | number } | null;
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
  replying_to_status?: string | number | null;
  media?: {
    photos?: { url: string }[];
    videos?: VideoAttachment[];
    attachments?: string[];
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

/** Valid decimal status ID string (safe integers only when numeric), or null when missing/unsafe. */
export function validStatusId(value: unknown): string | null {
  if (typeof value === "string") {
    return DECIMAL_ID.test(value) ? value : null;
  }
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 ? String(value) : null;
  }
  return null;
}

/** True only for HTTPS URLs on supported X image CDN hosts with no credentials or custom port. */
export function isAllowedMediaUrl(input: string): boolean {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    url.port === "" &&
    MEDIA_HOSTS.test(url.hostname)
  );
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
  const match = /^\/([^/]+)\/status(?:es)?\/(\d+)(?:\/|$)/.exec(url.pathname);
  return match ? { user: match[1]!, id: match[2]! } : null;
}

/** Parent handle and verified status id, handling both FxTwitter v1 strings and v2 objects. */
export function replyParent(tweet: Tweet): { user: string | null; status: string | null } {
  const rt = tweet.replying_to;
  if (rt && typeof rt === "object") {
    return {
      user: typeof rt.screen_name === "string" && rt.screen_name ? rt.screen_name : null,
      status: validStatusId(rt.status) ?? validStatusId(tweet.replying_to_status),
    };
  }
  return {
    user: typeof rt === "string" && rt ? rt : null,
    status: validStatusId(tweet.replying_to_status),
  };
}

/** True when a status object carries a valid decimal ID and is not a tombstone. */
export function isUsableStatus(t: Tweet | null | undefined): t is Tweet {
  if (!t || typeof t !== "object") {
    return false;
  }
  if (t.type === "tombstone") {
    return false;
  }
  return validStatusId(t.id) !== null;
}

function assertIdMatch(actual: unknown, expected: string, route: string): void {
  const got = validStatusId(actual) ?? "";
  if (got !== expected) {
    throw new Error(`${route} returned status ${got || "(missing)"} instead of ${expected}`);
  }
}

function mergeVideos(primary: VideoAttachment[], secondary: VideoAttachment[]): VideoAttachment[] {
  const out: VideoAttachment[] = primary.map((v) => ({ ...v }));
  for (const cand of secondary) {
    const existing = out.find(
      (v) =>
        (cand.url && v.url === cand.url) ||
        (cand.thumbnail_url && v.thumbnail_url === cand.thumbnail_url) ||
        (!v.url && cand.url && (!v.thumbnail_url || !cand.thumbnail_url)),
    );
    if (existing) {
      existing.url ??= cand.url;
      existing.thumbnail_url ??= cand.thumbnail_url;
      existing.duration ??= cand.duration;
    } else if (cand.url || cand.thumbnail_url) {
      out.push({ ...cand });
    }
  }
  return out;
}

/** URL facets from `raw` whose `raw.text` (if set) and `original` slice match `text`. */
export function compatibleUrlFacets(text: string, raw: Tweet["raw_text"]): Facet[] {
  if (!text || !raw?.facets?.length) {
    return [];
  }
  if (raw.text && raw.text !== text) {
    return [];
  }
  return raw.facets.filter(
    (f) =>
      f.type === "url" &&
      Boolean(f.original) &&
      Boolean(f.replacement) &&
      text.slice(f.indices[0], f.indices[1]) === f.original,
  );
}

/** Deduplicate unclassified attachment URLs and drop any URL already classified as photo or video. */
export function finalizeAttachments(
  attachments: string[],
  photos: { url: string }[],
  videos: VideoAttachment[],
): string[] {
  const classified = new Set<string>([
    ...photos.map((p) => p.url),
    ...videos.flatMap((v) => [v.url, v.thumbnail_url].filter((u): u is string => Boolean(u))),
  ]);
  const seen = new Set<string>();
  return attachments.filter((a) => {
    if (!a || classified.has(a) || seen.has(a)) {
      return false;
    }
    seen.add(a);
    return true;
  });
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
  let raw_text: Tweet["raw_text"];
  if (text) {
    const primaryFacets = compatibleUrlFacets(text, primary.raw_text);
    const secondaryFacets =
      primaryFacets.length > 0 ? [] : compatibleUrlFacets(text, secondary.raw_text);
    const facets = primaryFacets.length > 0 ? primaryFacets : secondaryFacets;
    if (facets.length > 0) {
      raw_text = { text, facets };
    }
  }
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

type VxPayload = {
  tweetID?: string | number | null;
  tweetURL?: string;
  text?: string;
  date?: string;
  date_epoch?: number;
  user_screen_name?: string;
  user_name?: string;
  replyingTo?: string | null;
  replyingToID?: string | number | null;
  mediaURLs?: string[];
  media_extended?: {
    type?: string;
    url?: string;
    thumbnail_url?: string;
    duration_millis?: number;
  }[];
};

function classifyMediaUrl(url: string): "photo" | "video" | "attachment" {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return "attachment";
  }
  if (/^video\.twimg\.com$/i.test(parsed.hostname) || VIDEO_EXT.test(parsed.pathname)) {
    return "video";
  }
  if (
    isAllowedMediaUrl(url) &&
    (IMAGE_EXT.test(parsed.pathname) ||
      parsed.pathname.includes("/media/") ||
      parsed.searchParams.has("format"))
  ) {
    return "photo";
  }
  return "attachment";
}

/** Normalize a vxTwitter JSON payload into a Tweet, checking the returned ID. */
export function fromVxTwitter(raw: unknown, expectedId: string): Tweet {
  const d = (raw ?? {}) as VxPayload;
  if (d.tweetID === undefined || d.tweetID === null || d.tweetID === "") {
    throw new Error("vxtwitter: missing tweetID");
  }
  assertIdMatch(d.tweetID, expectedId, "vxtwitter");
  const photos: { url: string }[] = [];
  const videos: VideoAttachment[] = [];
  const attachments: string[] = [];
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
      } else if (m.type === "image" || m.type === "photo") {
        photos.push({ url: m.url });
      } else {
        attachments.push(m.url);
      }
    }
  } else if (Array.isArray(d.mediaURLs)) {
    for (const url of d.mediaURLs) {
      if (!url) {
        continue;
      }
      const kind = classifyMediaUrl(url);
      if (kind === "photo") {
        photos.push({ url });
      } else if (kind === "video") {
        videos.push({ url });
      } else {
        attachments.push(url);
      }
    }
  }
  const cleanAttachments = finalizeAttachments(attachments, photos, videos);
  const safeId = validStatusId(d.tweetID)!;
  return {
    id: safeId,
    url:
      d.tweetURL?.replace("twitter.com", "x.com") ??
      `https://x.com/${d.user_screen_name ?? "i"}/status/${safeId}`,
    text: d.text ?? "",
    created_at:
      typeof d.date_epoch === "number" ? new Date(d.date_epoch * 1000).toISOString() : d.date,
    author: { screen_name: d.user_screen_name, name: d.user_name },
    replying_to: d.replyingTo ?? null,
    replying_to_status: validStatusId(d.replyingToID),
    media:
      photos.length || videos.length || cleanAttachments.length
        ? { photos, videos, attachments: cleanAttachments }
        : undefined,
  };
}

type SyndicationVariant = {
  content_type?: string;
  type?: string;
  bitrate?: number;
  url?: string;
  src?: string;
};
type SyndicationMediaDetail = {
  type?: string;
  media_url_https?: string;
  video_info?: { duration_millis?: number; variants?: SyndicationVariant[] };
};
type SyndicationPayload = {
  __typename?: string;
  id_str?: string;
  text?: string;
  created_at?: string;
  in_reply_to_screen_name?: string | null;
  in_reply_to_status_id_str?: string | null;
  user?: { screen_name?: string; name?: string };
  photos?: { url?: string }[];
  video?: { poster?: string; durationMs?: number; variants?: SyndicationVariant[] };
  mediaDetails?: SyndicationMediaDetail[];
  tombstone?: { text?: { text?: string } };
};

function pickVideoVariant(variants: SyndicationVariant[] | undefined): string | undefined {
  if (!Array.isArray(variants) || variants.length === 0) {
    return undefined;
  }
  const mp4s = variants
    .filter((v) => (v.url ?? v.src) && (v.content_type ?? v.type ?? "").includes("mp4"))
    .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
  return (
    mp4s[0]?.url ??
    mp4s[0]?.src ??
    variants.find((v) => v.url ?? v.src)?.url ??
    variants.find((v) => v.src)?.src ??
    undefined
  );
}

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
  const photoUrls = new Set<string>();
  const photos: { url: string }[] = [];
  const detailVideos: VideoAttachment[] = [];
  const topVideos: VideoAttachment[] = [];
  const attachments: string[] = [];

  for (const p of d.photos ?? []) {
    if (typeof p.url === "string" && p.url && !photoUrls.has(p.url)) {
      photoUrls.add(p.url);
      photos.push({ url: p.url });
    }
  }
  for (const m of d.mediaDetails ?? []) {
    if (m.type === "photo") {
      if (m.media_url_https && !photoUrls.has(m.media_url_https)) {
        photoUrls.add(m.media_url_https);
        photos.push({ url: m.media_url_https });
      }
    } else if (m.type === "video" || m.type === "animated_gif") {
      const url = pickVideoVariant(m.video_info?.variants);
      if (url || m.media_url_https) {
        detailVideos.push({
          url,
          thumbnail_url: m.media_url_https,
          duration:
            typeof m.video_info?.duration_millis === "number"
              ? Math.round(m.video_info.duration_millis / 1000)
              : undefined,
        });
      }
    } else if (m.media_url_https) {
      attachments.push(m.media_url_https);
    }
  }
  if (d.video) {
    const url = pickVideoVariant(d.video.variants);
    if (url || d.video.poster) {
      topVideos.push({
        url,
        thumbnail_url: d.video.poster,
        duration:
          typeof d.video.durationMs === "number"
            ? Math.round(d.video.durationMs / 1000)
            : undefined,
      });
    }
  }
  const videos = mergeVideos(detailVideos, topVideos);
  const cleanAttachments = finalizeAttachments(attachments, photos, videos);
  return {
    id: d.id_str,
    url: `https://x.com/${d.user?.screen_name ?? "i"}/status/${d.id_str}`,
    text: d.text ?? "",
    created_at: d.created_at,
    author: { screen_name: d.user?.screen_name, name: d.user?.name },
    replying_to: d.in_reply_to_screen_name ?? null,
    replying_to_status: validStatusId(d.in_reply_to_status_id_str),
    media:
      photos.length || videos.length || cleanAttachments.length
        ? { photos, videos, attachments: cleanAttachments }
        : undefined,
  };
}

type OembedPayload = {
  url?: string;
  author_name?: string;
  author_url?: string;
  html?: string;
};

function htmlParagraphToText(p: string): string {
  const anchorRe = /<a\s[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
  const plainSegment = (frag: string) =>
    decodeEntities(frag.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""));
  let out = "";
  let last = 0;
  for (const match of p.matchAll(anchorRe)) {
    const index = match.index;
    out += plainSegment(p.slice(last, index));
    const cleanHref = decodeEntities(match[1] ?? "");
    const cleanLabel = plainSegment(match[2] ?? "").trim();
    out += !cleanLabel || cleanLabel === cleanHref ? cleanHref : `${cleanLabel} (${cleanHref})`;
    last = index + match[0].length;
  }
  out += plainSegment(p.slice(last));
  return out.trim();
}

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
  const text = htmlParagraphToText(p);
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
  const kind = body.tweet.type ?? "invalid";
  if (!isUsableStatus(body.tweet)) {
    throw new Error(`fxtwitter: post unavailable (${kind})`);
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
      note: "X syndication fallback (articles, quotes and some video details may be omitted)",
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

/** Order a set of posts parent-before-child; roots stay in their given order. */
function orderParentFirst(items: Tweet[]): Tweet[] {
  const byId = new Map<string, Tweet>();
  const order = new Map<string, number>();
  for (const [i, item] of items.entries()) {
    const id = String(item.id);
    if (!byId.has(id)) {
      byId.set(id, item);
      order.set(id, i);
    }
  }
  const children = new Map<string, Tweet[]>();
  const roots: Tweet[] = [];
  for (const item of byId.values()) {
    const pid = replyParent(item).status;
    if (pid && pid !== String(item.id) && byId.has(pid)) {
      const list = children.get(pid) ?? [];
      list.push(item);
      children.set(pid, list);
    } else {
      roots.push(item);
    }
  }
  const cmp = (a: Tweet, b: Tweet) => {
    const ta = typeof a.created_timestamp === "number" ? a.created_timestamp : null;
    const tb = typeof b.created_timestamp === "number" ? b.created_timestamp : null;
    if (ta !== null && tb !== null && ta !== tb) {
      return ta - tb;
    }
    return (order.get(String(a.id)) ?? 0) - (order.get(String(b.id)) ?? 0);
  };
  const out: Tweet[] = [];
  const seen = new Set<string>();
  const visit = (item: Tweet) => {
    const id = String(item.id);
    if (seen.has(id)) {
      return;
    }
    seen.add(id);
    out.push(item);
    const kids = (children.get(id) ?? []).sort(cmp);
    for (const kid of kids) {
      visit(kid);
    }
  };
  for (const r of roots) {
    visit(r);
  }
  for (const item of byId.values()) {
    visit(item);
  }
  return out;
}

/**
 * Classify conversation entries across `thread` and `replies` using parent relationships:
 * - `ancestors`: posts before the focal post in the parent chain (parent before child, never descendants).
 * - `thread`: focal author's self-thread continuations chained by parent from `rootId` (parent before child).
 * - `replies`: other replies flattened in tree order with depth (1 = direct or unloaded parent, 2+ = nested).
 */
export function buildConversation(
  rootId: string,
  root: Tweet,
  threadPosts: Tweet[],
  replyPosts: Tweet[],
  maxReplies: number,
): {
  ancestors: Tweet[];
  thread: Tweet[];
  replies: ReplyEntry[];
  omitted: number;
  directToRoot: number;
  nestedOrOther: number;
} {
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

  const byId = new Map<string, Tweet>([[rootId, root]]);
  const pooled: Tweet[] = [];
  const pooledIds = new Set<string>([rootId]);
  for (const list of [cleanThread, replyPosts]) {
    for (const item of list) {
      if (!isUsableStatus(item)) {
        continue;
      }
      const id = String(item.id);
      if (!byId.has(id)) {
        byId.set(id, item);
      }
      if (!pooledIds.has(id)) {
        pooledIds.add(id);
        pooled.push(item);
      }
    }
  }

  const descendantIds = new Set<string>();
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of pooled) {
      const pid = String(p.id);
      if (descendantIds.has(pid)) {
        continue;
      }
      const parentId = replyParent(p).status;
      if (parentId && (parentId === rootId || descendantIds.has(parentId))) {
        descendantIds.add(pid);
        grew = true;
      }
    }
  }

  const linkedAncestors: Tweet[] = [];
  const ancestorIds = new Set<string>();
  let curParent = replyParent(root).status;
  while (
    curParent &&
    curParent !== rootId &&
    !ancestorIds.has(curParent) &&
    !descendantIds.has(curParent)
  ) {
    const parentTweet = byId.get(curParent);
    if (!parentTweet) {
      break;
    }
    linkedAncestors.unshift(parentTweet);
    ancestorIds.add(curParent);
    curParent = replyParent(parentTweet).status;
  }

  const rawAncestors: Tweet[] = [];
  const seenAncestors = new Set<string>();
  const rootIdx = cleanThread.findIndex((t) => String(t.id) === rootId);
  if (rootIdx >= 0) {
    for (const t of cleanThread.slice(0, rootIdx)) {
      const tid = String(t.id);
      if (!descendantIds.has(tid) && !seenAncestors.has(tid)) {
        rawAncestors.push(t);
        seenAncestors.add(tid);
        ancestorIds.add(tid);
      }
    }
  }
  for (const t of linkedAncestors) {
    const tid = String(t.id);
    if (!seenAncestors.has(tid)) {
      rawAncestors.push(t);
      seenAncestors.add(tid);
    }
  }
  const ancestors = orderParentFirst(rawAncestors);

  const selfThreadIds = new Set<string>([rootId]);
  const rawThread: Tweet[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const p of pooled) {
      const pid = String(p.id);
      if (selfThreadIds.has(pid) || ancestorIds.has(pid)) {
        continue;
      }
      const author = p.author?.screen_name?.toLowerCase() ?? "";
      const parentId = replyParent(p).status;
      if (rootAuthor && author === rootAuthor && parentId && selfThreadIds.has(parentId)) {
        selfThreadIds.add(pid);
        rawThread.push(p);
        added = true;
      }
    }
  }
  const thread = orderParentFirst(rawThread);

  type Node = { tweet: Tweet; children: Node[] };
  const nodes = new Map<string, Node>();
  for (const p of pooled) {
    const pid = String(p.id);
    if (selfThreadIds.has(pid) || ancestorIds.has(pid) || nodes.has(pid)) {
      continue;
    }
    nodes.set(pid, { tweet: p, children: [] });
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

  const directIds = new Set<string>();
  for (const t of thread) {
    if (replyParent(t).status === rootId) {
      directIds.add(String(t.id));
    }
  }
  let nestedOrOther = 0;
  for (const entry of kept) {
    if (replyParent(entry.tweet).status === rootId) {
      directIds.add(String(entry.tweet.id));
    } else {
      nestedOrOther++;
    }
  }

  return {
    ancestors,
    thread,
    replies: kept,
    omitted: all.length - kept.length,
    directToRoot: directIds.size,
    nestedOrOther,
  };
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
  root: Tweet;
  ancestors: Tweet[];
  thread: Tweet[];
  replies: ReplyEntry[];
  omitted: number;
  directToRoot: number;
  nestedOrOther: number;
  reportedReplies?: number;
  pages: number;
  hasMorePages: boolean;
  stopReason?: "max-replies" | "page-limit" | "error";
  partialError?: string;
};

/** Fetch a post's focal status, ancestor chain, self-thread and replies from FxTwitter's `/2/conversation/<id>`. */
export async function fetchConversation(
  id: string,
  maxReplies: number,
): Promise<ConversationResult> {
  let cursor: string | undefined;
  const seenCursors = new Set<string>();
  let root: Tweet | undefined;
  const threadPosts: Tweet[] = [];
  const replyPosts: Tweet[] = [];
  let pages = 0;
  let partialError: string | undefined;
  let hasMorePages = false;
  let stopReason: "max-replies" | "page-limit" | "error" | undefined;

  while (pages < MAX_CONVERSATION_PAGES) {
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
        const kind = parsed.status.type ?? "invalid";
        if (!isUsableStatus(parsed.status)) {
          throw new Error(`fxtwitter conversation: post unavailable (${kind})`);
        }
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
      stopReason = "error";
      break;
    }
    pages++;
    if (body.status) {
      root ??= body.status;
    }
    if (Array.isArray(body.thread)) {
      threadPosts.push(...body.thread);
    }
    if (Array.isArray(body.replies)) {
      replyPosts.push(...body.replies);
    }
    const displayableCount = buildConversation(id, root!, threadPosts, replyPosts, maxReplies)
      .replies.length;
    const next = body.cursor?.bottom ?? undefined;
    const unseenCursor = Boolean(next && !seenCursors.has(next));
    if (!unseenCursor) {
      break;
    }
    if (displayableCount >= maxReplies) {
      hasMorePages = true;
      stopReason = "max-replies";
      break;
    }
    if (pages >= MAX_CONVERSATION_PAGES) {
      hasMorePages = true;
      stopReason = "page-limit";
      break;
    }
    seenCursors.add(next!);
    cursor = next;
  }

  const built = buildConversation(id, root!, threadPosts, replyPosts, maxReplies);
  return {
    root: root!,
    ...built,
    reportedReplies: typeof root?.replies === "number" ? root.replies : undefined,
    pages,
    hasMorePages,
    stopReason,
    partialError,
  };
}
