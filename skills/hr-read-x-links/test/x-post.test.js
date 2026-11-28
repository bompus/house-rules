import { describe, expect, test } from "bun:test";
import { linkSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  articleText,
  buildConversation,
  decodeEntities,
  downloadMedia,
  expandedText,
  fetchConversation,
  fetchPost,
  fromOembed,
  fromSyndication,
  fromVxTwitter,
  isAllowedMediaUrl,
  mediaDownloadPath,
  mediaOf,
  parseArgs,
  parseStatusUrl,
  readStatus,
  replyParent,
} from "../scripts/x-post.ts";

test("status URLs on x.com and mirrors parse; other URLs do not", () => {
  expect(parseStatusUrl("https://x.com/example_user/status/1234567890123456789?s=20")).toEqual({
    user: "example_user",
    id: "1234567890123456789",
  });
  expect(parseStatusUrl("https://mobile.twitter.com/a/statuses/12/photo/1")).toEqual({
    user: "a",
    id: "12",
  });
  expect(parseStatusUrl("https://fixupx.com/i/status/99")).toEqual({ user: "i", id: "99" });
  expect(parseStatusUrl("https://x.com/i/article/2101225288546029568")).toBeNull();
  expect(parseStatusUrl("https://notx.com/a/status/1")).toBeNull();
  expect(parseStatusUrl("not a url")).toBeNull();
});

test("replyParent handles both v1 strings and v2 objects", () => {
  expect(replyParent({ id: "2", replying_to: "alice", replying_to_status: "1" })).toEqual({
    user: "alice",
    status: "1",
  });
  expect(replyParent({ id: "3", replying_to: { screen_name: "bob", status: "2" } })).toEqual({
    user: "bob",
    status: "2",
  });
  expect(replyParent({ id: "1" })).toEqual({ user: null, status: null });
});

test("decodeEntities decodes named, decimal and hex entities", () => {
  expect(decodeEntities("A &amp; B &lt;&#39;c&#x27;&gt;")).toBe("A & B <'c'>");
});

test("t.co links expand in place, later links first so earlier indices stay valid", () => {
  /** @type {import("../scripts/x-post.ts").Tweet} */
  const tweet = {
    id: "1",
    raw_text: {
      text: "see https://t.co/AAA and https://t.co/BBB pic",
      facets: [
        {
          type: "url",
          indices: [4, 20],
          original: "https://t.co/AAA",
          replacement: "https://github.com/a/b",
        },
        {
          type: "url",
          indices: [25, 41],
          original: "https://t.co/BBB",
          replacement: "https://example.com/c",
        },
        {
          type: "media",
          indices: [42, 45],
          original: "https://t.co/CCC",
          replacement: "https://x.com/u/status/1/photo/1",
        },
      ],
    },
  };
  expect(expandedText(tweet)).toBe("see https://github.com/a/b and https://example.com/c pic");
});

test("article blocks render headings, lists, quotes and image markers numbered like the downloads", () => {
  const article = {
    content: {
      entityMap: [
        { key: "0", value: { type: "DIVIDER", data: {} } },
        { key: "1", value: { type: "MEDIA", data: { mediaItems: [{ mediaId: "222" }] } } },
      ],
      blocks: [
        { type: "header-two", text: "Setup" },
        { type: "ordered-list-item", text: "install" },
        { type: "ordered-list-item", text: "configure" },
        { type: "atomic", text: " ", entityRanges: [{ key: 1 }] },
        { type: "atomic", text: " ", entityRanges: [{ key: 0 }] },
        { type: "unstyled", text: "  " },
        { type: "blockquote", text: "pin the model" },
        { type: "ordered-list-item", text: "restart numbering" },
      ],
    },
  };
  const photos = [null, "111", "222"].map((id, i) => ({ url: `u${i}`, id }));
  expect(articleText(article, photos)).toBe(
    "## Setup\n1. install\n2. configure\n[image 3]\n> pin the model\n1. restart numbering",
  );
});

test("media collects post photos, article cover and inline images, videos and unclassified attachments", () => {
  const tweet = {
    id: "1",
    media: {
      photos: [{ url: "https://pbs.twimg.com/media/P1.jpg" }],
      videos: [
        {
          url: "https://video.twimg.com/v.mp4",
          thumbnail_url: "https://pbs.twimg.com/t.jpg",
          duration: 24,
        },
      ],
      attachments: ["https://example.org/unknown-media"],
    },
    article: {
      cover_media: {
        media_id: "111",
        media_info: { original_img_url: "https://pbs.twimg.com/media/COVER.jpg" },
      },
      media_entities: [
        { media_id: "222", media_info: { original_img_url: "https://pbs.twimg.com/media/IN.jpg" } },
        { media_info: {} },
      ],
    },
  };
  expect(mediaOf(tweet)).toEqual({
    photos: [
      { url: "https://pbs.twimg.com/media/P1.jpg", id: null },
      { url: "https://pbs.twimg.com/media/COVER.jpg", id: "111" },
      { url: "https://pbs.twimg.com/media/IN.jpg", id: "222" },
    ],
    videos: [
      {
        url: "https://video.twimg.com/v.mp4",
        thumbnail: "https://pbs.twimg.com/t.jpg",
        duration: 24,
      },
    ],
    attachments: ["https://example.org/unknown-media"],
  });
});

describe("fallback normalizers", () => {
  test("fromVxTwitter parses post and media, classifies video/unclassified mediaURLs, and rejects ID mismatches", () => {
    expect(
      fromVxTwitter(
        {
          tweetID: "42",
          tweetURL: "https://twitter.com/alice/status/42",
          text: "hello",
          date_epoch: 1790000000,
          user_screen_name: "alice",
          user_name: "Alice",
          media_extended: [
            { type: "image", url: "https://pbs.twimg.com/a.jpg" },
            {
              type: "video",
              url: "https://video.twimg.com/b.mp4",
              thumbnail_url: "https://pbs.twimg.com/t.jpg",
              duration_millis: 12400,
            },
          ],
        },
        "42",
      ),
    ).toMatchObject({
      id: "42",
      url: "https://x.com/alice/status/42",
      text: "hello",
      created_at: "2026-09-21T14:13:20.000Z",
      author: { screen_name: "alice", name: "Alice" },
      media: {
        photos: [{ url: "https://pbs.twimg.com/a.jpg" }],
        videos: [
          {
            url: "https://video.twimg.com/b.mp4",
            thumbnail_url: "https://pbs.twimg.com/t.jpg",
            duration: 12,
          },
        ],
      },
    });
    const mediaUrlsOnly = fromVxTwitter(
      {
        tweetID: "43",
        text: "clip",
        mediaURLs: [
          "https://video.twimg.com/ext_tw_video/1/pu/vid/clip.mp4",
          "https://cdn.example/unclassified",
        ],
      },
      "43",
    );
    expect(mediaOf(mediaUrlsOnly)).toEqual({
      photos: [],
      videos: [{ url: "https://video.twimg.com/ext_tw_video/1/pu/vid/clip.mp4" }],
      attachments: ["https://cdn.example/unclassified"],
    });
    expect(() => fromVxTwitter({ tweetID: "99" }, "42")).toThrow("instead of 42");
  });

  test("fromSyndication parses photos and videos, rejects tombstones and ID mismatches", () => {
    expect(
      fromSyndication(
        {
          id_str: "77",
          text: "hi",
          created_at: "2026-11-28T00:00:00Z",
          user: { screen_name: "bob", name: "Bob" },
          photos: [{ url: "https://pbs.twimg.com/p.jpg" }],
        },
        "77",
      ),
    ).toMatchObject({
      id: "77",
      url: "https://x.com/bob/status/77",
      text: "hi",
      author: { screen_name: "bob", name: "Bob" },
      media: { photos: [{ url: "https://pbs.twimg.com/p.jpg" }] },
    });
    const videoOnly = fromSyndication(
      {
        id_str: "78",
        text: "demo",
        user: { screen_name: "bob" },
        mediaDetails: [
          {
            type: "video",
            media_url_https: "https://pbs.twimg.com/poster.jpg",
            video_info: {
              duration_millis: 15200,
              variants: [
                {
                  content_type: "video/mp4",
                  bitrate: 256000,
                  url: "https://video.twimg.com/lo.mp4",
                },
                {
                  content_type: "video/mp4",
                  bitrate: 2176000,
                  url: "https://video.twimg.com/hi.mp4",
                },
              ],
            },
          },
        ],
      },
      "78",
    );
    expect(mediaOf(videoOnly)).toEqual({
      photos: [],
      videos: [
        {
          url: "https://video.twimg.com/hi.mp4",
          thumbnail: "https://pbs.twimg.com/poster.jpg",
          duration: 15,
        },
      ],
      attachments: [],
    });
    expect(() =>
      fromSyndication(
        { __typename: "TweetTombstone", tombstone: { text: { text: "deleted" } } },
        "77",
      ),
    ).toThrow("deleted");
    expect(() => fromSyndication({ id_str: "88" }, "77")).toThrow("instead of 77");
  });

  test("fromOembed extracts decoded text and rejects missing or mismatched status URLs", () => {
    expect(
      fromOembed(
        {
          url: "https://twitter.com/carol/status/101",
          author_name: "Carol",
          author_url: "https://twitter.com/carol",
          html: '<blockquote><p>Line 1 &amp; <a href="https://example.org">docs</a><br>Line 2</p>&mdash; Carol <a href="https://twitter.com/carol/status/101">November 28, 2026</a></blockquote>',
        },
        "101",
      ),
    ).toMatchObject({
      id: "101",
      url: "https://x.com/carol/status/101",
      text: "Line 1 & docs (https://example.org)\nLine 2",
      created_at: "November 28, 2026",
      author: { screen_name: "carol", name: "Carol" },
    });
    expect(() =>
      fromOembed({ url: "https://twitter.com/carol/status/202", html: "<p>wrong</p>" }, "101"),
    ).toThrow("instead of 101");
    expect(() => fromOembed({ html: "<p>no url</p>" }, "101")).toThrow(
      "missing or unrecognized status URL",
    );
    expect(() =>
      fromOembed({ url: "https://evil.example/a/status/101", html: "<p>spoof</p>" }, "101"),
    ).toThrow("missing or unrecognized status URL");
  });
});

describe("media download safety", () => {
  test("mediaDownloadPath rejects non-decimal status IDs that could escape mediaDir", () => {
    const dir = join("scratch", "media");
    expect(mediaDownloadPath(dir, "12345", 1, "https://pbs.twimg.com/a.png?name=orig")).toBe(
      join(dir, "12345-1.png"),
    );
    expect(mediaDownloadPath(dir, "../escape", 1, "https://pbs.twimg.com/a.jpg")).toBeNull();
    expect(mediaDownloadPath(dir, "12/34", 1, "https://pbs.twimg.com/a.jpg")).toBeNull();
    expect(mediaDownloadPath(dir, undefined, 1, "https://pbs.twimg.com/a.jpg")).toBeNull();
  });

  test("isAllowedMediaUrl restricts downloads to HTTPS X media CDN origins", () => {
    expect(isAllowedMediaUrl("https://pbs.twimg.com/media/abc.jpg")).toBe(true);
    expect(isAllowedMediaUrl("https://ton.twimg.com/a.png")).toBe(true);
    expect(isAllowedMediaUrl("http://pbs.twimg.com/media/abc.jpg")).toBe(false);
    expect(isAllowedMediaUrl("https://pbs.twimg.com:8443/media/abc.jpg")).toBe(false);
    expect(isAllowedMediaUrl("http://127.0.0.1/secret")).toBe(false);
    expect(isAllowedMediaUrl("file:///etc/passwd")).toBe(false);
    expect(isAllowedMediaUrl("https://evil.example/a.jpg")).toBe(false);
  });

  test("downloadMedia blocks disallowed URLs and redirects and replaces symlinks/hard links atomically", async () => {
    const dir = mkdtempSync(join(tmpdir(), "x-post-media-"));
    const real = globalThis.fetch;
    /** @type {string[]} */
    const seen = [];
    globalThis.fetch = Object.assign(
      async (/** @type {string | URL | Request} */ input) => {
        const url = String(input);
        seen.push(url);
        if (url.includes("redirect-bad")) {
          return new Response("", {
            status: 302,
            headers: { location: "http://169.254.169.254/latest/meta-data/" },
          });
        }
        return new Response("NEW_IMAGE_BYTES", { status: 200 });
      },
      { preconnect: real.preconnect },
    );
    try {
      const target = join(dir, "outside.txt");
      writeFileSync(target, "KEEP_ME");
      const hardEntry = join(dir, "10-1.jpg");
      linkSync(target, hardEntry);
      await downloadMedia("https://pbs.twimg.com/media/ok.jpg", hardEntry);
      expect(readFileSync(hardEntry, "utf8")).toBe("NEW_IMAGE_BYTES");
      expect(readFileSync(target, "utf8")).toBe("KEEP_ME");

      if (process.platform !== "win32") {
        const symEntry = join(dir, "11-1.jpg");
        symlinkSync(target, symEntry);
        await downloadMedia("https://pbs.twimg.com/media/ok2.jpg", symEntry);
        expect(readFileSync(symEntry, "utf8")).toBe("NEW_IMAGE_BYTES");
        expect(readFileSync(target, "utf8")).toBe("KEEP_ME");
      }

      const badInitial = await downloadMedia("http://127.0.0.1/local", join(dir, "12-1.jpg")).catch(
        (/** @type {unknown} */ e) => e,
      );
      expect(String(badInitial)).toContain("disallowed media URL");
      expect(seen.some((u) => u.includes("127.0.0.1"))).toBe(false);

      const badRedirect = await downloadMedia(
        "https://pbs.twimg.com/media/redirect-bad.jpg",
        join(dir, "13-1.jpg"),
      ).catch((/** @type {unknown} */ e) => e);
      expect(String(badRedirect)).toContain("disallowed media URL");
      expect(seen.some((u) => u.includes("169.254.169.254"))).toBe(false);
    } finally {
      globalThis.fetch = real;
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("fetchPost fallback chain", () => {
  test("falls back from fxtwitter mismatch and vxtwitter HTML 200 to syndication", async () => {
    const real = globalThis.fetch;
    globalThis.fetch = Object.assign(
      async (/** @type {string | URL | Request} */ input) => {
        const url = String(input);
        if (url.includes("api.fxtwitter.com")) {
          return new Response(JSON.stringify({ tweet: { id: "999", text: "wrong" } }), {
            status: 200,
          });
        }
        if (url.includes("api.vxtwitter.com")) {
          return new Response("<html>not found</html>", { status: 200 });
        }
        if (url.includes("cdn.syndication.twimg.com")) {
          return new Response(
            JSON.stringify({
              id_str: "123",
              text: "from syndication",
              user: { screen_name: "u" },
            }),
            { status: 200 },
          );
        }
        return new Response("not found", { status: 404 });
      },
      { preconnect: real.preconnect },
    );
    try {
      const res = await fetchPost("u", "123");
      expect(res.tweet.id).toBe("123");
      expect(res.tweet.text).toBe("from syndication");
      expect(res.fallback).toContain("syndication");
    } finally {
      globalThis.fetch = real;
    }
  });
});

describe("conversation building, paging and rendering", () => {
  test("buildConversation classifies ancestors, continuations, author replies to others, and direct/nested counts", () => {
    const ancestor = { id: "0", author: { screen_name: "orig" }, created_timestamp: 50 };
    const tombstone = /** @type {import("../scripts/x-post.ts").Tweet} */ (
      /** @type {unknown} */ ({ type: "tombstone", text: "unavailable" })
    );
    const root = {
      id: "1",
      author: { screen_name: "alice" },
      replying_to: { screen_name: "orig", status: "0" },
      created_timestamp: 100,
    };
    const self2 = {
      id: "2",
      author: { screen_name: "alice" },
      replying_to: { screen_name: "alice", status: "1" },
      created_timestamp: 110,
    };
    const self3 = {
      id: "3",
      author: { screen_name: "alice" },
      replying_to: { screen_name: "alice", status: "2" },
      created_timestamp: 120,
    };
    const r1 = {
      id: "10",
      author: { screen_name: "bob" },
      replying_to: { screen_name: "alice", status: "1" },
    };
    // Author replying to another participant stays an ordinary nested reply, not a self-continuation.
    const authorToBob = {
      id: "11",
      author: { screen_name: "alice" },
      replying_to: { screen_name: "bob", status: "10" },
    };
    const r2 = {
      id: "12",
      author: { screen_name: "dave" },
      replying_to: { screen_name: "alice", status: "1" },
    };

    const withFocal = buildConversation(
      "1",
      root,
      [ancestor, tombstone, root, self2, authorToBob],
      [tombstone, self3, r1, r2],
      2,
    );
    const withoutFocal = buildConversation(
      "1",
      root,
      [ancestor, self2, authorToBob],
      [self3, r1, r2],
      2,
    );
    for (const built of [withFocal, withoutFocal]) {
      expect(built.ancestors.map((t) => t.id)).toEqual(["0"]);
      expect(built.thread.map((t) => t.id)).toEqual(["2", "3"]);
      expect(built.replies.map((r) => [r.tweet.id, r.depth])).toEqual([
        ["10", 1],
        ["11", 2],
      ]);
      expect(built.omitted).toBe(1);
      // Direct to root: self2 (continuation) + r1 = 2; authorToBob is nested (parent=10).
      expect(built.directToRoot).toBe(2);
      expect(built.nestedOrOther).toBe(1);
    }

    // Root whose only reply is a fully loaded self-continuation counts 1 direct to root.
    const soloCont = buildConversation("1", root, [root, self2], [], 10);
    expect(soloCont.replies).toEqual([]);
    expect(soloCont.directToRoot).toBe(1);
    expect(soloCont.nestedOrOther).toBe(0);
  });

  test("fetchConversation continues across empty or continuation-only pages up to 5 pages", async () => {
    const real = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = Object.assign(
      async (/** @type {string | URL | Request} */ input) => {
        calls++;
        const url = String(input);
        if (!url.includes("cursor=")) {
          return new Response(
            JSON.stringify({
              status: { id: "50", author: { screen_name: "a" }, replies: 3 },
              thread: [{ id: "50", author: { screen_name: "a" } }],
              replies: [],
              cursor: { bottom: "P2" },
            }),
            { status: 200 },
          );
        }
        if (url.includes("cursor=P2")) {
          return new Response(
            JSON.stringify({
              code: 200,
              status: null,
              replies: [
                {
                  id: "51",
                  author: { screen_name: "a" },
                  replying_to: { screen_name: "a", status: "50" },
                },
              ],
              cursor: { bottom: "P3" },
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            code: 200,
            status: null,
            replies: [
              {
                id: "52",
                author: { screen_name: "b" },
                replying_to: { screen_name: "a", status: "50" },
              },
            ],
            cursor: { bottom: "P4" },
          }),
          { status: 200 },
        );
      },
      { preconnect: real.preconnect },
    );
    try {
      const conv = await fetchConversation("50", 1);
      expect(calls).toBe(3);
      expect(conv.thread.map((t) => t.id)).toEqual(["51"]);
      expect(conv.replies.map((r) => r.tweet.id)).toEqual(["52"]);
      expect(conv.directToRoot).toBe(2);
      expect(conv.partialError).toBeUndefined();
    } finally {
      globalThis.fetch = real;
    }
  });

  test("fetchConversation preserves page 1 when page 2 fails and rejects root ID mismatch", async () => {
    const real = globalThis.fetch;
    globalThis.fetch = Object.assign(
      async (/** @type {string | URL | Request} */ input) => {
        const url = String(input);
        if (url.includes("/999")) {
          return new Response(JSON.stringify({ status: { id: "888" }, replies: [] }), {
            status: 200,
          });
        }
        if (!url.includes("cursor=")) {
          return new Response(
            JSON.stringify({
              status: { id: "50", author: { screen_name: "a" }, replies: 4 },
              replies: [{ id: "51", author: { screen_name: "b" }, replying_to: { status: "50" } }],
              cursor: { bottom: "NEXT_PAGE" },
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ message: "rate limited" }), { status: 429 });
      },
      { preconnect: real.preconnect },
    );
    try {
      const conv = await fetchConversation("50", 10);
      expect(conv.replies.map((r) => r.tweet.id)).toEqual(["51"]);
      expect(conv.partialError).toContain("429");
      const mismatch = await fetchConversation("999", 10).catch((/** @type {unknown} */ e) => e);
      expect(String(mismatch)).toContain("instead of 999");
    } finally {
      globalThis.fetch = real;
    }
  });

  test("readStatus uses conversation fallback when single-post routes fail and renders quotes on every conversation role", async () => {
    const real = globalThis.fetch;
    globalThis.fetch = Object.assign(
      async (/** @type {string | URL | Request} */ input) => {
        const url = String(input);
        if (url.includes("/2/conversation/100")) {
          return new Response(
            JSON.stringify({
              status: {
                id: "100",
                author: { screen_name: "alice" },
                text: "focal post",
                replies: 2,
                replying_to: { screen_name: "orig", status: "99" },
                media: { photos: [{ url: "https://pbs.twimg.com/media/focal.jpg" }] },
              },
              thread: [
                {
                  id: "99",
                  author: { screen_name: "orig" },
                  text: "earlier post",
                  quote: { id: "201", author: { screen_name: "q1" }, text: "quoted in ancestor" },
                },
                { id: "100", author: { screen_name: "alice" }, text: "focal post" },
                {
                  id: "101",
                  author: { screen_name: "alice" },
                  replying_to: { screen_name: "alice", status: "100" },
                  text: "see below",
                  quote: {
                    id: "202",
                    author: { screen_name: "q2" },
                    text: "quoted in continuation",
                    media: { photos: [{ url: "https://pbs.twimg.com/media/q2.jpg" }] },
                  },
                },
              ],
              replies: [
                {
                  id: "102",
                  author: { screen_name: "bob" },
                  replying_to: { screen_name: "alice", status: "100" },
                  text: "reply with quote",
                  quote: { id: "203", author: { screen_name: "q3" }, text: "quoted in reply" },
                },
              ],
            }),
            { status: 200 },
          );
        }
        return new Response("unavailable", { status: 503 });
      },
      { preconnect: real.preconnect },
    );
    try {
      const out = await readStatus(
        { user: "alice", id: "100" },
        { mediaDir: null, replies: true, maxReplies: 10 },
      );
      expect(out).toContain("focal post");
      expect(out).toContain("https://pbs.twimg.com/media/focal.jpg");
      expect(out).toContain("quoted in ancestor");
      expect(out).toContain("quoted in continuation");
      expect(out).toContain("https://pbs.twimg.com/media/q2.jpg");
      expect(out).toContain("quoted in reply");
      expect(out).toContain("1 shown; 2 direct to post of 2 reported");
    } finally {
      globalThis.fetch = real;
    }
  });
});

describe("x-post parseArgs", () => {
  const a = "https://x.com/a/status/1";
  const b = "https://x.com/b/status/2";

  test("takes URLs with optional --media-dir, --replies and --max-replies anywhere", () => {
    expect(parseArgs([a, b])).toEqual({
      mediaDir: null,
      replies: false,
      maxReplies: 50,
      urls: [a, b],
    });
    expect(parseArgs([a, "--media-dir", "/m", "--replies", b])).toEqual({
      mediaDir: "/m",
      replies: true,
      maxReplies: 50,
      urls: [a, b],
    });
    expect(parseArgs(["--max-replies", "25", a])).toEqual({
      mediaDir: null,
      replies: true,
      maxReplies: 25,
      urls: [a],
    });
  });

  test("rejects bad --media-dir, bad --max-replies and unknown options", () => {
    expect(parseArgs(["--media-dir", a, b]).error).toContain("--media-dir");
    expect(parseArgs([a, "--media-dir"]).error).toContain("--media-dir");
    expect(parseArgs(["--max-replies", "0", a]).error).toContain("--max-replies");
    expect(parseArgs(["--max-replies", "201", a]).error).toContain("--max-replies");
    expect(parseArgs(["--max-replies", "abc", a]).error).toContain("--max-replies");
    expect(parseArgs([a, "--media"]).error).toContain("--media");
  });
});
