import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { composeConfiguration } from "../composition.mjs";
import { scratch } from "./fixture.mjs";

// Each section below keeps a short excerpt in the always-on rules and moves its full text to a
// reference. `excerpt` lists what must stay in the excerpt (the safeguards and the pointer), so none of
// them moves into a file an agent may not open; `full` lists text that must survive in the reference
// and in the inline rendering, so the move loses nothing.
const SECTIONS = [
  {
    heading: "Implementation economy",
    modifier: null,
    reference: "implementation-economy.md",
    excerpt: [
      /defensive code and edge cases/,
      /per-request work, hooks, skills, fixing a repeated mistake or recommending a paid resource/,
      /or validation round/,
      /When nothing outside the change depends on the old shape, replace it/,
      /a second run must change nothing and repeat no external action/,
      /timeout on every request/,
      /recommending a follow-up fix/,
      /Before adding, replacing or removing functionality/,
      /more\s+than\s+three\s+places/,
      /Reuse first/,
      /simplest solution/,
      /never\s+at\s+the\s+cost\s+of\s+security,\s+validation\s+or\s+stated\s+requirements/,
      /release\s+notes\s+for\s+every\s+version\s+in\s+between/,
      /building\s+on\s+a\s+feed,\s+log\s+or\s+API/,
    ],
    full: [
      /no\s+blind\s+upgrades/,
      /cannot\s+tell\s+whether\s+something\s+still\s+has\s+a\s+user,\s+ask/,
      /analysis\s+repeats\s+across\s+many\s+files\s+or\s+records/,
      /useLayoutEffect/,
      /encode it in\s+structure before prose/,
      /Write regression tests/,
      /outside\s+its\s+contract\s+as\s+ground\s+truth/,
      /hypothetical\s+internal-storage\s+corruption/,
      /check\s+real\s+data\s+and\s+frequency\s+read-only\s+first/,
      /one\s+central\s+CSRF\s+gate/,
      /unused\s+framework\s+or\s+CMS\s+edge-case\s+shapes\s+no\s+current\s+or\s+supported\s+older\s+writer/,
      /cooperative\s+local-tool\s+threat\s+model\s+to\s+trusted\s+operator\s+inputs/,
      /tolerate\s+millisecond\s+read\s+skew/,
      /shared\s+test\s+shims/,
      /synthetic\s+offline\s+reproduction\s+alone\s+does\s+not\s+establish\s+priority/,
      /explicit\s+stopping\s+condition/,
      /Group\s+related\s+low-value\s+findings/,
      /recommend\s+stopping\s+or\s+returning\s+to\s+the\s+primary\s+goal/,
      /real-engine\s+`EXPLAIN`\s+at\s+realistic\s+scale/,
      /affected\s+role\s+×\s+caller\/screen\s+path/,
      /fastest\s+adequate\s+library\s+rather\s+than\s+hand-rolling/,
      /simple,\s+narrow\s+utilities\s+outside\s+those\s+complex\s+or\s+security-sensitive\s+domains/,
      /prefer\s+a\s+small,\s+tested\s+in-repo\s+helper/,
      /anti-DCE\s+sinks/,
      /repeated\s+alternated\s+trials/,
      /following\s+`hr-benchmarking`\s+when\s+installed/,
      /no\s+clear\s+winner\s+within\s+run-to-run\s+variation/,
      /Skip\s+boilerplate\s+defensive\s+checks/,
      /internal\s+or\s+trusted\s+lookup\s+tables/,
      /never\s+add\s+`Object\.hasOwn`\s+on\s+trusted\s+lookup\s+tables\s+whose\s+keys\s+cannot\s+collide\s+with\s+`Object\.prototype`/,
      /primitive\s+value\/type\s+check/,
      /Reserve\s+`Object\.hasOwn`\s+strictly\s+for\s+plain\s+`\{\}`\s+lookups\s+where\s+an\s+untrusted\s+or\s+valid\s+missing\s+key/,
      /blocking\s+prototype-polluting\s+writes/,
      /Do\s+not\s+regress\s+tuned,\s+hot-path\s+or\s+per-request\s+code/,
      /extra\s+`Set`\s+or\s+array-copy\s+allocations/,
      /give\s+distinct\s+failure\s+branches\s+distinct\s+error\s+codes/,
      /verify\s+the\s+actual\s+live\s+deployment\s+topology\s+or\s+state/,
      /Ban\s+tautological\s+unit\s+tests/,
      /unnecessary\s+`async`\/`await`\s+wrapper\s+frames/,
      /Before recommending any paid resource/,
      /check what is already owned and its reuse or license rights/,
      /weigh free alternatives/,
      /independently implemented/,
      /materially improves\s+quality, simplicity or delivery/,
      /Explain the\s+concrete benefit/,
      /get explicit user approval before spending/,
    ],
  },
  {
    heading: "Periodic status updates",
    modifier: "periodic-updates",
    reference: "periodic-updates.md",
    excerpt: [
      /changes in a supported forecast/,
      /even when nothing changed/,
      /before launching, taking over or resuming such a job, or creating, updating or disabling such a task/,
      /Milestones, failures, stalls and changes in a supported forecast go in full/,
      /fire condition/,
      /an end/,
    ],
    full: [
      /whole-task\s+ETA/,
      /sends\s+no\s+"nothing\s+to\s+report"\s+message/,
      /no\s+metered\s+route\s+unless\s+approved/,
      /longer than about 10 minutes/,
      /status update on its\s+own schedule/,
      /exits silently/,
      /Wait\s+on the job through the watcher/,
      /\(3 is a start\)/,
      /change\s+only\s+the\s+fields\s+you\s+mean\s+to/,
      /not\s+in\s+one\s+long\s+blocking\s+call/,
      /no\s+metered\s+route\s+unless\s+approved/,
      /[Ss]top\s+the\s+updates\s+when\s+the\s+job\s+ends/,
      /read\s+it\s+back/,
    ],
  },
  {
    heading: "Upstream contributions",
    modifier: "upstream-contributions",
    reference: "upstream-contributions.md",
    excerpt: [
      /If later evidence changes its headline, edit the title and opening/,
      /Show the user the exact text and channel once before posting/,
    ],
    full: [
      /prior\s+approval,\s+starts\s+with\s+a\s+comment\s+or\s+discussion/,
      /matches\s+a\s+kind\s+of\s+change/,
      /cannot be undone/,
      /Only a user instruction naming the kind of\s+submission/,
      /one per request/,
    ],
  },
  {
    heading: "Web image formats",
    modifier: "web-image-formats",
    reference: "web-image-formats.md",
    excerpt: [/does not authorize downloading, transcoding or rehosting/, /WebP/, /SVG/],
    full: [
      /preference\s+does\s+not\s+authorize\s+downloading,\s+transcoding\s+or\s+rehosting/,
      /target\s+browsers\s+and\s+publishing\s+pipeline/,
      /only\s+within\s+the\s+selected\s+task's\s+scope/,
      /does not authorize downloading, transcoding or rehosting/,
      /repository-relative\s+README\s+image\s+paths/,
    ],
  },
  {
    heading: "Durable notes",
    modifier: null,
    reference: "durable-notes.md",
    excerpt: [
      /remote-backed repo unless a skill owns the path/,
      /plans, handoffs, logs and scratch in a committed project path, else notes dir/,
      /Before an unsafe-to-repeat external action, record intent and ID, then result; check before retry if unrecorded/,
      /When stuck on an error, blocker or unknown, search saved records first/,
      /save a reusable fix once found, in the record that owns it \(symptom words, cause, fix, evidence, date\)/,
      /Put better fixes first and keep earlier ones with their evidence/,
      /before saving durable data, closing or handing off/,
    ],
    full: [
      /reusable catalogs, inventories, structured research and lasting decisions/,
      /Keep an existing skill-owned path when a skill reads and writes records there/,
      /Keep large binaries, licensed third-party assets, secrets and live databases out of Git and in encrypted backups/,
      /project's documented location when they will be committed there, and keep skill-owned record paths/,
      /reserve the local notes directory for ephemeral execution plans, handoffs, run logs and working scratch/,
      /search the saved records .* by its symptom words/,
      /save it then, not at closeout, in the record that owns the subject/,
      /Keep the earlier one below it with its evidence/,
      /committed and pushed to a remote repository, or covered by an active backup/,
      /Apply the same check to durable records written at skill-owned notes paths/,
      /flag any local-only Git repository with no configured remote/,
      /record the intent and any operation ID, then the result/,
    ],
  },
  {
    heading: "Writing",
    modifier: null,
    reference: "writing-and-naming.md",
    excerpt: [
      /explain any label you coin/,
      /unless\s+the\s+user\s+asks\s+for\s+it\s+elsewhere/,
      /describe current behavior/,
      /saving HTML reports/,
    ],
    full: [
      /MCP\s+registries/,
      /search the registries/,
      /let the user pick/,
      /`hr-plain-prose` has the\s+full procedure/,
      /Operational references to available repository guidance/,
      /Keep a Changelog headings/,
      /Omit internal implementation dumps/,
      /embed permitted local\s+images/,
      /`data:` URIs in\s+`<img>` elements for raster files and third-party SVGs/,
      /Reserve inline `<svg>` for trusted markup you control/,
      /machine- or\s+OS-specific\s+absolute paths/,
      /verify that\s+the rendered images actually load across every view, tab and state/,
      /assigned or swapped by JavaScript/,
    ],
  },
  {
    heading: "Maintainer edits",
    modifier: "maintainer-edits",
    reference: "maintainer-edits.md",
    excerpt: [
      /report a failed update rather than claiming the setting is on/,
      /does not authorize enabling Actions or adding secrets/,
      /never `--no-maintainer-edit`/,
      /maintainer edits/,
    ],
    full: [
      /Report\s+failed\s+updates\s+rather\s+than\s+claiming\s+the\s+setting\s+is\s+enabled/,
      /without\s+changing\s+repository\s+access/,
      /never pass `--no-maintainer-edit`/,
      /does\s+not\s+authorize\s+enabling\s+Actions\s+or\s+adding\s+secrets/,
      /maintainer_can_modify/,
    ],
  },
  {
    heading: "JavaScript and TypeScript runtime",
    modifier: "bun-runtime",
    reference: "bun-runtime.md",
    excerpt: [/frozen\s+evaluation\s+inputs\s+and\s+historical\s+records\s+unchanged/, /record/],
    full: [
      /a\s+Node\s+shebang/,
      /Bun by default/,
      /Node only when the user explicitly/,
      /A Bun\s+parent does not change an explicit `node` child/,
    ],
  },
  {
    heading: "Compression codecs",
    modifier: "compression-codecs",
    reference: "compression-codecs.md",
    excerpt: [/Leave existing data alone unless asked/, /zstd, then brotli,\s+then gzip/],
    full: [
      /does\s+not\s+add\s+a\s+codec\s+to\s+a\s+runtime/,
      /Accept-Encoding/,
      /permessage-deflate/,
      /single runs on Node/,
    ],
  },
  {
    heading: "Design audiences",
    modifier: "design-audiences",
    reference: "design-audiences.md",
    excerpt: [
      /users, then agents, then developers/,
      /never at the cost of security, validation or a stated requirement/,
      /no interactive prompts/,
      /parseable output/,
      /expected or recoverable condition/,
    ],
    full: [
      /users, then agents, then developers/,
      /no interactive prompts and parseable output/,
      /without echoing values that may carry secrets/,
      /served `tools\/list` and the client's compacted preview/,
      /Separate admission limits/,
    ],
  },
];
const modifiers = SECTIONS.flatMap((s) => (s.modifier ? [s.modifier] : []));
const MAX_EXCERPT_BYTES = 2290;
const MAX_ALL_EXCERPTS_BYTES = 9000;
const bytes = (/** @type {string} */ text) => Buffer.byteLength(text, "utf8");

/** @param {import("node:test").TestContext} t */
function composeBoth(t) {
  const dir = scratch(t, "deferred-sections-");
  const config = { modifiers, skills: { include: [] } };
  return {
    pointer: composeConfiguration(config, dir, { referencesDirectory: "house-rules-references" }),
    inline: composeConfiguration(config, dir),
  };
}
/**
 * @param {{ parts: { sections: { heading: string, text: string }[] } }} composed
 * @param {string} heading
 */
const sectionText = (composed, heading) => {
  const found = composed.parts.sections.find((s) => s.heading === heading);
  assert.ok(found, `section ${heading} is composed`);
  return found.text;
};

for (const s of SECTIONS) {
  test(`${s.heading}: a short excerpt keeps its safeguards and the full text moves to a reference`, (t) => {
    const { pointer, inline } = composeBoth(t);
    const excerpt = sectionText(pointer, s.heading);
    assert.ok(
      bytes(excerpt) <= MAX_EXCERPT_BYTES,
      `${s.heading} excerpt is ${bytes(excerpt)} bytes, over ${MAX_EXCERPT_BYTES}`,
    );
    assert.match(excerpt, new RegExp(`\\]\\(house-rules-references/${s.reference}\\)`));
    for (const pattern of s.excerpt) {
      assert.match(excerpt, pattern, `${s.heading} excerpt keeps ${pattern}`);
    }
    const reference = pointer.references.get(s.reference);
    assert.ok(reference, `${s.reference} is exported`);
    for (const pattern of s.full) {
      assert.match(reference, pattern, `${s.reference} keeps ${pattern}`);
      assert.match(sectionText(inline, s.heading), pattern, `inline ${s.heading} keeps ${pattern}`);
    }
  });
}

test("the deferred sections together stay small in the always-on rules", (t) => {
  const { pointer, inline } = composeBoth(t);
  const sum = (/** @type {typeof pointer} */ composed) =>
    SECTIONS.reduce((total, s) => total + bytes(sectionText(composed, s.heading)), 0);
  assert.ok(sum(pointer) <= MAX_ALL_EXCERPTS_BYTES, `excerpts total ${sum(pointer)} bytes`);
  assert.ok(sum(inline) > 15000, "the inline rendering still carries the full text");
});

test("a personal layer's own writing.md reference still composes beside the core references", (t) => {
  const dir = scratch(t, "deferred-sections-personal-");
  mkdirSync(join(dir, "rules"), { recursive: true });
  mkdirSync(join(dir, "references"), { recursive: true });
  writeFileSync(
    join(dir, "rules", "mine.md"),
    "---\nafter: Writing\nreference: ../references/writing.md\n---\n\n## Personal drafting\n\nShort. See [the procedure](../references/writing.md).\n",
  );
  writeFileSync(
    join(dir, "references", "writing.md"),
    "## Personal drafting\n\nLong personal procedure.\n",
  );
  const result = composeConfiguration({ skills: { include: [] } }, dir, {
    referencesDirectory: "house-rules-references",
  });
  assert.ok(result.references.has("writing.md"), "the personal reference is exported");
  assert.ok(
    result.references.has("writing-and-naming.md"),
    "the core reference keeps its own name",
  );
});
