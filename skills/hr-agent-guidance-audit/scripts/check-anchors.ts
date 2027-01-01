#!/usr/bin/env bun
// Fails when a relative Markdown link names a heading its target file does not have, so renaming a heading cannot
// leave links that open the top of the page. Read-only.
//
//   bun --config=/dev/null --no-env-file check-anchors.ts [--root <checkout>] [--skip <path prefix>]...
//
// The two Bun flags keep a `bunfig.toml` or `.env` in the audited folder from loading; on Windows start it from a
// folder that has neither. Reads the Markdown of the checkout that git does not ignore (default: the current folder) except test fixtures, rendered with Bun's
// parser, so it needs Bun. `--skip` leaves out a folder, such as dated records. Headings
// become anchors as GitHub makes them (Bun's own heading ids differ): lower case, punctuation dropped, spaces to
// hyphens, repeats numbered. Headings written as HTML count, and so do any element's `id` and an `<a name="…">`.
// A link to a missing file is not reported here. Exit 0: every anchor exists; 1: one line per broken link.
import { readFileSync, realpathSync } from "node:fs";
import { dirname, join, normalize, resolve, sep } from "node:path";
import { parseArgs } from "node:util";

const FIXTURES = /(?:^|\/)fixtures?\//;
const ESCAPED: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
};
/** HTML text or an attribute with each character reference decoded once; Bun's Markdown parser knows all the names. */
const plain = (html: string): string =>
  html.replace(/&(?:#x?[\da-f]+|[a-z][\da-z]*);/gi, (reference) => {
    const shown = Bun.markdown.html(`x${reference}x`).slice("<p>x".length, -"x</p>\n".length);
    return ESCAPED[shown] ?? (shown.startsWith("&") ? reference : shown);
  });

/** Every anchor a Markdown file offers, worked out from the rendered headings as GitHub does. */
export function anchors(text: string): Set<string> {
  const seen = new Map<string, number>();
  const taken = new Set<string>();
  const found = new Set<string>();
  const headings: string[] = [];
  new HTMLRewriter()
    .on("[id], a[name]", {
      element(element) {
        for (const name of element.tagName === "a" ? ["id", "name"] : ["id"]) {
          const id = element.getAttribute(name);
          if (id) {
            found.add(plain(id));
          }
        }
      },
    })
    .on("h1, h2, h3, h4, h5, h6", {
      element() {
        headings.push("");
      },
      text(chunk) {
        headings[headings.length - 1] += chunk.text;
      },
    })
    .transform(Bun.markdown.html(text));
  for (const heading of headings) {
    const slug = plain(heading)
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}_\- ]/gu, "")
      .replaceAll(" ", "-");
    // GitHub numbers a repeat until the anchor is free, so "Foo", "Foo 1", "Foo" end in foo-2.
    let count = seen.get(slug) ?? 0;
    let anchor = count === 0 ? slug : `${slug}-${count}`;
    while (taken.has(anchor)) {
      anchor = `${slug}-${++count}`;
    }
    seen.set(slug, count + 1);
    taken.add(anchor);
    found.add(anchor);
  }
  return found;
}

function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text; // a bare `%`, which a browser also takes as it is
  }
}

/** Relative links with an anchor, as rendered, so code is never read as a link. */
export function anchorLinks(text: string): { path: string; anchor: string }[] {
  const links: { path: string; anchor: string }[] = [];
  new HTMLRewriter()
    .on("a[href]", {
      element(element) {
        const href = plain(element.getAttribute("href")!);
        const hash = href.indexOf("#");
        const path = href.slice(0, hash);
        if (hash !== -1 && hash < href.length - 1 && !/^(?:[a-z][a-z+.-]*:|~|\/)/i.test(path)) {
          links.push({ path: decoded(path), anchor: decoded(href.slice(hash + 1)) });
        }
      },
    })
    .transform(Bun.markdown.html(text));
  return links;
}

export function brokenAnchors(files: string[], read: (file: string) => string | null): string[] {
  const cache = new Map<string, Set<string> | null>();
  const of = (file: string) => {
    if (!cache.has(file)) {
      const text = read(file);
      cache.set(file, text === null ? null : anchors(text));
    }
    return cache.get(file)!;
  };
  return files.flatMap((file) =>
    anchorLinks(read(file) ?? "").flatMap(({ path, anchor }) => {
      const target = path === "" ? file : normalize(join(dirname(file), path));
      // A file outside the checkout is not this check's to read.
      const inside = target !== ".." && !/^\.\.[\\/]/.test(target);
      const offered = inside && target.endsWith(".md") ? of(target) : null;
      return offered === null || offered.has(anchor)
        ? []
        : [`${file} links to ${path}#${anchor}, which ${target} has no heading for`];
    }),
  );
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      root: { type: "string", default: "." },
      skip: { type: "string", multiple: true, default: [] },
    },
  });
  const root = realpathSync(resolve(values.root));
  const listed = Bun.spawnSync(
    ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "*.md"],
    { cwd: root },
  );
  if (listed.exitCode !== 0) {
    throw new Error(listed.stderr.toString());
  }
  const files = listed.stdout
    .toString()
    .split("\0")
    .filter(
      (file) =>
        file !== "" &&
        !FIXTURES.test(file) &&
        !values.skip.some((prefix) => file.startsWith(prefix)),
    );
  const broken = brokenAnchors(files, (file) => {
    try {
      // A link in the checkout can point outside it; what it names is not read.
      const path = realpathSync(join(root, file));
      return path.startsWith(root + sep) ? readFileSync(path, "utf8") : null;
    } catch {
      return null;
    }
  });
  if (broken.length > 0) {
    console.error(broken.join("\n"));
  }
  process.exitCode = broken.length > 0 ? 1 : 0;
}
