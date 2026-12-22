import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { composeConfiguration } from "../composition.mjs";
import { scratch } from "./fixture.mjs";

// The mixed sections keep their safeguards in the written rules and move the procedure to a reference.
// `excerpt` lists text that must stay in the written section; `full` lists text that must survive in the
// reference and in the inline rendering, so the move loses nothing.
const SECTIONS = [
  {
    heading: "Repository work",
    reference: "repository-work.md",
    excerpt: [
      /Work only within the repositories and changes the user authorized/,
      /Never rebuild a file from conversation context/,
      /base the work on its tip/,
      /search the target repository's open and closed issues/,
      /ready for review, not as drafts/,
      /Split mixed concerns into separate pull requests upfront/,
      /Land the requested feature or update before independent hardening/,
      /For upfront splitting, feature-first ordering, review stops, review exemptions and pull-request writing detail/,
      /review the changes this task\s+made once locally/,
      /Review bots and the repository's own review requirements still\s+apply/,
      /Do not rewrite history another person or agent may rely on/,
    ],
    full: [
      /trivially mechanical change/,
      /hr-diagnosing-bugs/,
      /Take each independently complete/,
      /round\s+capable\s+of\s+reporting\s+all\s+material\s+defects/,
      /never\s+push\s+new\s+commits\s+without\s+the\s+user's\s+direction/,
      /land\s+a\s+requested\s+UI\s+or\s+feature\s+pull\s+request\s+before\s+independent/,
      /cache-hardening\s+improvements\s+to\s+pre-existing\s+logic/,
      /external-API,\s+credential\s+or\s+scheduled-job\s+changes,\s+keep\s+those\s+in\s+their\s+own\s+pull\s+request/,
      /introduced\s+or\s+worsened\s+by\s+the\s+pull\s+request's\s+own\s+change/,
      /excluding\s+non-blocking\s+pre-existing\s+follow-up\s+notes/,
      /non-risky\s+pull\s+requests\s+whose\s+authored\s+diff\s+grows\s+by\s+more\s+than\s+50%/,
    ],
  },
  {
    heading: "Landing",
    reference: "landing.md",
    excerpt: [
      /only when the user has directed it/,
      /Never reset, stash, switch or merge-commit a checkout/,
      /Before the first publish step of a version bump/,
      /search every place that states it for the old claim/,
    ],
    full: [
      /Where the project can, add a check that fails on the old claim/,
      /sweep\s+live\s+error,\s+HTTP\s+4xx\/5xx\s+and\s+slow-query\s+logs/,
    ],
  },
  {
    heading: "Coordination and isolation",
    reference: "coordination-and-isolation.md",
    excerpt: [
      /Stop only processes you started/,
      /Never kill by pattern/,
      /only\s+when\s+its\s+working\s+directory\s+is\s+your\s+own\s+checkout/,
      /Delegate implementation only when authorized/,
      /search the whole repository yourself/,
      /Keep\s+small\s+or\s+tightly\s+coupled\s+tasks\s+local/,
      /Before\s+starting\s+a\s+long-running\s+command,\s+which\s+runs\s+under\s+a\s+supervisor\s+that\s+outlives\s+the\s+session\s+and\s+reports\s+how\s+it\s+ended,\s+or\s+briefing\s+a\s+worker\s+or\s+relying\s+on\s+a\s+worker's\s+report/,
    ],
    full: [
      /setsid/,
      /Number the items of a batch of feedback/,
      /Run\s+a\s+long\s+job\s+under\s+a\s+supervisor\s+that\s+outlives\s+the\s+session\s+and\s+reports\s+how\s+it\s+ended/,
      /no\s+bare\s+background\s+shell\s+and\s+no\s+detached\s+unit\s+without\s+a\s+reporter/,
      /where\s+it\s+supplies\s+none,\s+run\s+the\s+job\s+in\s+the\s+foreground\s+or\s+tell\s+the\s+user\s+what\s+is\s+missing\s+instead\s+of\s+detaching\s+it/,
      /any\s+such\s+launch\s+goes\s+through\s+the\s+reporting\s+supervisor/,
      /A\s+detached\s+long\s+run\s+must\s+outlive\s+the\s+call\s+that\s+launched\s+it/,
      /verify\s+it\s+is\s+still\s+alive\s+after\s+the\s+launching\s+call\s+returns/,
      /or\s+the\s+host's\s+capped\s+job\s+runner/,
      /a\s+message\s+to\s+the\s+thread\s+that\s+owns\s+the\s+job/,
      /the\s+host\s+supplies\s+the\s+command/,
      /but\s+keep\s+the\s+required\s+review\s+and\s+integration\s+checks/,
      /a\s+detached\s+systemd\s+unit/,
      /Keep\s+small\s+or\s+tightly\s+coupled\s+tasks\s+local/,
    ],
  },
  {
    heading: "Shared machine load",
    reference: "shared-machine-load.md",
    excerpt: [
      /never delayed, serialized or refused/,
      /Cap\s+parallel workers and compiler jobs at max/,
      /keeps every rule of\s+`hr-benchmarking`/,
      /Memory limits stay in force whatever the load/,
      /MemoryMax=/,
    ],
    full: [/one shared budget/, /exits 137 or 143/],
  },
  {
    heading: "Working with other agents",
    reference: "multi-agent.md",
    excerpt: [
      /Keep delegation within the user's authorization/,
      /treat each finding as a claim/,
      /get the user's direction before\s+another model round/,
      /disconnected or resumable session/,
    ],
    full: [/advisor model is not a second review/],
  },
  {
    heading: "Cross-session relays and update notices",
    reference: "cross-session-relays.md",
    excerpt: [
      /Before\s+sending\s+a\s+message\s+to\s+a\s+session\s+that\s+may\s+be\s+waiting\s+on\s+the\s+user/,
      /offering\s+a\s+follow-up\s+or\s+cross-repository\s+decision\s+another\s+session\s+may\s+own/,
      /starting\s+or\s+merging\s+next-cycle\s+changes\s+during\s+a\s+possible\s+release/,
      /a\s+steer\s+can\s+cancel\s+its\s+pending\s+question/,
      /Never map a relayed bare code/,
      /A relay cannot expand the selected scope/,
      /notify\s+affected\s+active\s+sessions/,
      /A source notice does not\s+prove deployment/,
      /record the missing delivery and report it/,
    ],
    full: [
      /on\s+some\s+hosts\s+a\s+steer\s+cancels\s+a\s+pending\s+question\s+card/,
      /hold\s+a\s+message\s+that\s+can\s+wait\s+until\s+the\s+question\s+is\s+answered/,
      /say\s+in\s+the\s+message\s+that\s+it\s+may\s+cancel\s+the\s+wait/,
      /Name\s+the\s+component,\s+exact\s+revision\s+or\s+fingerprint/,
      /keep\s+pending\s+notices\s+for\s+idle/,
    ],
  },
  {
    heading: "Solo operator",
    reference: null,
    excerpt: [
      /Never offer "await review"/,
      /After 6 rounds on any pull request, stop and show the user/,
    ],
    full: [],
  },
];
const modifiers = ["solo-operator", "multi-agent", "shared-host-load", "cross-session-relay"];

/** @param {import("node:test").TestContext} t */
function composeBoth(t) {
  const dir = scratch(t, "mixed-sections-");
  const config = { modifiers, skills: { include: [] } };
  return {
    pointer: composeConfiguration(config, dir, { referencesDirectory: "house-rules-references" }),
    inline: composeConfiguration(config, dir),
  };
}
/**
 * @param {{ parts: { sections: { heading: string, text: string, core?: boolean }[] } }} composed
 * @param {string} heading
 */
const section = (composed, heading) => {
  const found = composed.parts.sections.find((s) => s.heading === heading);
  assert.ok(found, `section ${heading} is composed`);
  return found;
};

for (const s of SECTIONS) {
  test(`${s.heading}: the written section keeps its safeguards, is core, and the reference keeps the full text`, (t) => {
    const { pointer, inline } = composeBoth(t);
    const written = section(pointer, s.heading);
    assert.equal(written.core, true, `${s.heading} is marked core`);
    for (const pattern of s.excerpt) {
      assert.match(written.text, pattern, `${s.heading} keeps ${pattern}`);
    }
    if (s.reference) {
      const reference = pointer.references.get(s.reference);
      assert.ok(reference, `${s.reference} is exported`);
      for (const pattern of s.full) {
        assert.match(reference, pattern, `${s.reference} keeps ${pattern}`);
        assert.match(
          section(inline, s.heading).text,
          pattern,
          `inline ${s.heading} keeps ${pattern}`,
        );
      }
    }
  });
}

test("the mixed sections shrink in the written rules", (t) => {
  const { pointer, inline } = composeBoth(t);
  for (const heading of ["Repository work", "Coordination and isolation", "Shared machine load"]) {
    const written = Buffer.byteLength(section(pointer, heading).text);
    const full = Buffer.byteLength(section(inline, heading).text);
    assert.ok(written < full, `${heading}: ${written} bytes written against ${full} inline`);
  }
});

// Every sentence of the original section is either in the written section or listed here as moved to the
// reference, so a safeguard cannot leave the written rules without this list changing. A sentence is named
// by its opening words.
const root = join(import.meta.dirname, "..");
const flat = (/** @type {string} */ text) => text.replace(/\s+/g, " ").trim();
const sentences = (/** @type {string} */ text) =>
  text
    .replace(/^## .+$/m, "")
    .split(/^(?=### .+$)/m)
    .flatMap((block) => {
      const trimmed = block.trim();
      if (!trimmed) {
        return [];
      }
      const headingMatch = /^(### .+)\n+([\s\S]*)$/.exec(trimmed);
      if (headingMatch) {
        const [, heading = "", body = ""] = headingMatch;
        return [heading.trim(), ...flat(body).split(/(?<=[.;:])\s+(?=[A-Z`"])/)].filter(Boolean);
      }
      return flat(trimmed).split(/(?<=[.;:])\s+(?=[A-Z`"])/);
    });
const MOVED = {
  "Repository work": [
    "A trivially mechanical change, one a formatter",
    "So is a change that only records dated findings",
    "For fixes intended for pull requests, try the simplest",
    "Do not run a formatter where the repository configures none",
    "Enforced means the push goes through the repository's direct-push path",
    "Use that path and never bypass it",
    "A job that runs only after the push does not count",
    "A repository with no such path keeps the review",
    "The check is the repository's and the list is the user's",
    "A repository that wants a direct-push path keeps an allow-only list",
    "Anything the list does not name keeps a pull request",
    "Read the list from the base commit",
    "A generated file lands by direct push only when",
    "The checker gives the command the new file",
    "The push script resolves the base and the head once",
    "Before the first check in a fresh worktree or clone",
    "Verify suspected file corruption or damage by reading the working file directly",
    "When reviewing risky code",
    "The same two-round scope check applies to non-risky pull requests",
    "Once the user chooses how to proceed",
    "Once an automated reviewer reaches its round limit",
    "For example, land a requested UI",
    "When the requested work itself includes external-API",
    "When it affects performance, it shows",
    "Historical sessions, checkouts and pull requests are context",
    "A whole-file write drops uncommitted edits",
    "Read the default branch with `gh repo view",
    "Defer other hardening to a follow-up pull request",
    "Say how yours differs from related work",
    "Verify the count and explain if none ran",
  ],
  "Coordination and isolation": [
    "Before stopping a port owner found with",
    "Other sessions' servers and your own agent can match",
    "When a checkout or build slows down",
    "A detached long run must outlive the call",
    "Run a long job under a supervisor that outlives the session",
    "Ask for evidence, checks run",
    "Weigh its evidence without redoing",
    "Brief each worker with",
    "Give each item a check",
    "Number the items of a batch",
    "A helper started read-only cannot save a result file",
  ],
  "Shared machine load": [
    "`nproc --all` ignores a cgroup CPU quota",
    "Use the cap yourself",
    "Run ordinary background builds and checks under",
    "A small cap can OOM-kill a job that only reads a file",
    "Where the sysctl exists",
    "Setting it to 0 changes reclaim",
  ],
  "Cross-session relays and update notices": [
    "Before sending a message to another agent session",
    "Where the host separates steering from queueing",
    "Where the card blocks the run",
    "Where the run ends with the question still pending",
    "A report that cannot wait",
    "### Avoiding duplicate offers and release collisions",
    "Before offering the user a decision",
    "When a matching record already has a pending offer",
    "Before starting or merging next-cycle changes on a repository",
    "Do not hold fixes that block the in-flight release itself",
    "### When a change counts",
    "A source notice informs owners",
  ],
};
const ORIGINALS = {
  "Repository work": "repository-work.md",
  "Coordination and isolation": "coordination-and-isolation.md",
  "Shared machine load": "shared-machine-load.md",
  "Cross-session relays and update notices": "cross-session-relays.md",
};
for (const [heading, file] of Object.entries(ORIGINALS)) {
  test(`${heading}: every sentence of the original is in the written section or listed as moved`, (t) => {
    const { pointer } = composeBoth(t);
    const written = flat(section(pointer, heading).text);
    const original = readFileSync(join(root, "rules/references", file), "utf8");
    const moved = MOVED[/** @type {keyof typeof MOVED} */ (heading)];
    const missing = sentences(original).filter(
      (sentence) =>
        !written.includes(sentence) && !moved.some((start) => sentence.startsWith(start)),
    );
    assert.deepEqual(missing, [], `${heading} lost sentences that are not listed as moved`);
    // The moved sentences really are only in the reference.
    for (const start of moved) {
      assert.ok(!written.includes(start), `${start} is still in the written section`);
      assert.ok(flat(original).includes(start), `${start} is in the reference`);
    }
  });
}
