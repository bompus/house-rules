---
name: hr-read-x-links
description: Read X/Twitter post links (x.com, twitter.com and mirrors) in full, including quoted posts, long-form articles, expanded links, attached images, author self-threads and replies. Use whenever a task needs the content of an X post; generic web fetch returns truncated text and no images.
---

# Read X links

Generic web fetch usually sees X behind a login wall: text cut at "Show more", `t.co`
links, no images, and quoted articles reduced to a bare link. Read posts through
the bundled script instead. It calls the public [fxtwitter](https://github.com/FxEmbed/FxEmbed)
API without a key, falling back to vxTwitter, X's syndication CDN and X's oEmbed endpoint
(checking the returned post ID on every route) when fxtwitter fails. It sends the post's
handle and ID to those services and downloads attached images from the URLs they return.

```bash
bun scripts/x-post.ts --media-dir <scratch-dir>/media --replies <url> [<url>...]
```

Run it from this skill's directory. It prints, for each post and any quoted
post: author, date, full text with expanded links, the article body when the
post is an X article, and the local path of every downloaded image. Put
`--media-dir` in your task's scratch directory, on disk rather than in a
RAM-backed `/tmp`.

Pass `--replies` (and optionally `--max-replies N`, default 50, up to 200) to
also load earlier thread posts (when available), the author's self-thread and
nested reply tree through fxtwitter's `/2/conversation/<id>` API without needing
a browser. Omit `--replies` when only the single post and its quote are needed.

Then:

1. Open every downloaded image with the host's image-reading tool. Prompts,
   tables and charts are often posted only as screenshots, including in replies
   and self-thread continuations.
2. Follow expanded links (GitHub repos, blog posts) with web fetch when the post
   only points at the substance.
3. Report what stayed unread: videos (the script prints the video URL and a
   thumbnail), earlier posts in a thread (a reply shows its parent's ID; fetch
   that URL to walk up), replies omitted by `--max-replies`, unread later pages
   (`more pages unread` in the `Replies` heading), or replies unreturned by X
   (compare the `direct to post` count in the `Replies` heading with the post's
   `reported` reply count; nested and unknown-parent replies are counted
   separately — X only exposes a ranked subset without login), any fallback
   route's limits printed on stderr, and any post the script reported as failed.
   Say so rather than rating content you did not see.
4. When `--replies` fails (for example, if `/2/conversation/<id>` is down),
   fall back to opening the post URL in the host's browser tool if available,
   compare the count read with the post's reply count, and pass any reply cut at
   "Show more" to the script. With no browser tool, say the replies were not read.
5. When the post promotes a tool, method or result, keep what the post claims
   apart from what its source shows. Check each claim against the repository,
   docs or paper it links, report what the tool actually does, and name each
   claim with no evidence behind it, such as a benchmark with no method or a
   screenshot with no source.

A deleted, protected or age-restricted post fails with each route's message; ask
the user for a screenshot. If every route is down, fall back to web fetch and
state that text and images may be incomplete.
