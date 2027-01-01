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
      /Work only in the repositories and changes the user authorized/,
      /never rebuild one from conversation context/,
      /fetch, and base on its tip/,
      /search the target repository's open and closed issues and pull requests/,
      /for review \(draft only if the user asks\), with one concern/,
      /Keep credentials, deletion, permissions and untrusted-input changes apart/,
      /Land the requested feature before hardening existing logic/,
      /never hold it until an earlier one is timed, fully tested or merged/,
      /For finishing, splitting, several PRs, slow work, review stops, exemptions and PR writing, read/,
      /review the change once with `hr-code-review`/,
      /Before each push, run affected CI checks locally/,
      /Batch fixes and report what needs remote CI/,
      /never piped into `head`, `tail` or `grep`/,
      /Never rewrite history others may rely on/,
    ],
    full: [
      /trivially mechanical change/,
      /Review bots and the repository's own review requirements still\s+apply/,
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
      /the first publish step of a version bump, read/,
      /for the old claim, and fix each hit or say why it stays, before the pull request/,
    ],
    full: [
      /Where the project can, add a check that fails on the old claim/,
      /check\s+the\s+live\s+error,\s+HTTP\s+4xx\/5xx\s+and\s+slow-query\s+logs/,
    ],
  },
  {
    heading: "Coordination and isolation",
    reference: "coordination-and-isolation.md",
    excerpt: [
      /Stop only processes you started/,
      /never by pattern/,
      /only\s+when\s+it\s+runs\s+from\s+your\s+checkout/,
      /Delegate implementation only when authorized/,
      /search the whole repository yourself/,
      /Keep\s+small\s+or\s+tightly\s+coupled\s+tasks\s+local/,
      /before\s+briefing\s+a\s+worker,\s+relying\s+on\s+its\s+report,\s+or\s+a\s+long-running\s+command,\s+which\s+needs\s+a\s+supervisor\s+that\s+outlives\s+the\s+session/,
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
      /Workers delegate further only when asked/,
      /Treat a finding as a claim/,
      /at the limit, ask the user/,
      /idle or resumable ones included/,
    ],
    full: [/advisor model is not a second review/],
  },
  {
    heading: "Cross-session relays and update notices",
    reference: "cross-session-relays.md",
    excerpt: [
      /messaging\s+a\s+session\s+that\s+may\s+be\s+waiting\s+on\s+the\s+user/,
      /offering\s+work\s+another\s+session\s+may\s+own/,
      /changing\s+a\s+repository\s+during\s+a\s+possible\s+release/,
      /a\s+steer\s+can\s+cancel\s+its\s+question/,
      /never map a relayed bare code/,
      /or expand scope/,
      /notify\s+the\s+affected\s+sessions/,
      /whether\s+the\s+change\s+is\s+source\s+or\s+deployed/,
      /a source notice does not prove deployment/,
      /record and report a delivery you could not make/,
      /when a material finding affects another active thread/,
    ],
    full: [
      /record the missing delivery and report it/,
      /On\s+T3\s+Code\s+a\s+steer\s+cancels\s+a\s+pending\s+question\s+card/,
      /hold\s+what\s+can\s+wait\s+until\s+the\s+question\s+is\s+answered/,
      /Say\s+in\s+it\s+that\s+it\s+may\s+cancel\s+the\s+wait/,
      /Name\s+the\s+component,\s+exact\s+revision\s+or\s+fingerprint/,
      /Keep\s+notices\s+for\s+idle/,
      /Label a proactive share `informs`/,
      /send it as a request under the relay procedure above/,
      /across a private-to-public boundary/,
      /silent delivery exists/,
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
    "### Scope and edits",
    "Historical sessions, checkouts and pull requests are context,",
    "Asking or choosing to hand off or rotate",
    "A whole-file write drops uncommitted edits and still",
    "Verify suspected file corruption or damage by reading",
    "Read the default branch with `gh repo view",
    "When you search for the same change, reuse",
    "### Splitting and order",
    "Split mixed concerns upfront, and keep independent subsystems",
    "Fix defects the change introduces or worsens, and",
    "Defer other hardening to a follow-up pull request.",
    "For example, land a requested UI or feature",
    "When the requested work itself includes external-API, credential",
    "Take each independently complete, verified task as far",
    "Keep inseparable changes together until verified as one",
    "### Several pull requests at once",
    "- A pull request that stands alone lands when",
    "It does not wait for the others.",
    "Sequence or stack overlapping interface changes,",
    "In a stack each branch is based on",
    "Before the group reaches the default branch, run",
    "Checks the repository requires on each pull request,",
    "In a stack, count the work of each",
    "[The implementation-economy procedure](implementation-economy.md) says which changes those are",
    "A timing that needs a quiet machine follows",
    "Point the lowest pull request at the integration branch.",
    "Then, for each in order, first move the",
    "The next one's diff shows this one's changes",
    "The integration branch then lands on the default",
    "### Local review",
    "Before submitting a pull request upstream, review the",
    "A trivially mechanical change, one a formatter or",
    "So is a change that only records dated",
    "Review bots and the repository's own review requirements",
    "When reviewing risky code (credentials, deletion, permissions or",
    "The same two-round scope check applies to non-risky",
    "Once the user chooses how to proceed, review",
    "Once an automated reviewer reaches its round limit",
    "### Direct push",
    "Pull requests, unproven pushes, check or list edits",
    "The exempt keys are records and chosen single",
    "Enforced means the push goes through the repository's",
    "Use that path and never bypass it (no",
    "A job that runs only after the push",
    "A repository with no such path keeps the",
    "The check is the repository's and the list",
    "A repository that wants a direct-push path keeps",
    "Anything the list does not name keeps a",
    "Read the list from the base commit, so",
    "A generated file lands by direct push only",
    "The checker gives the command the new file",
    "The push script resolves the base and the",
    "### Checks and pull-request text",
    "When no test ran, verify the count and",
    "That list leaves out the pathspec switches,",
    "`shfmt -w` changes an unquoted key",
    "Quote every literal key that holds an operator",
    "Before the first check in a fresh worktree",
    "For fixes intended for pull requests, try the",
    "When it affects performance or can add cost, it",
    "Do not run a formatter where the repository",
    "In Claude Code's shell tool, a top-level `set",
    "Chain the steps with `&&`, add `|| exit",
    "A check started from a git hook inherits git's",
    "Unset the ones that point at a repository before",
    "### When work goes slowly",
    "Before adding workers or machines, find what everything",
    "Usually it is a step that runs one at a time",
    "Then, in this order: - **Drop repeated work.**",
    "Try a change on two or three samples before",
    "A partial run that looks complete costs a whole",
    "More workers than that only lengthen the queue.",
  ],
  "Coordination and isolation": [
    "### Processes",
    "Other sessions' servers and your own agent can",
    "Before stopping a port owner found with `ss`",
    "When a checkout or build slows down, check",
    "Before running anything that changes a remote machine,",
    "A detached long run must outlive the call",
    "Run a long job under a supervisor that",
    "### Briefing workers",
    "Brief each worker with the user's request in",
    "Give each item a check that counts the",
    "Number the items of a batch of feedback",
    "Ask for evidence, checks run and open uncertainty.",
    "Weigh its evidence without redoing its investigation, but",
    "A helper started read-only cannot save a result",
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
    "### Relays and notices",
    "For a cross-session relay, tell the user and",
    "Name the action (changing source, installing an update",
    "Use the existing reply and relay; no separate",
    "Record the source thread, the offer and selection",
    "Verify that the selection and its scope still",
    "If you cannot, ask before acting on it",
    "Never map a relayed bare code to the",
    "After an authorized push changes inherited or installed agent guidance, skills, subagent definitions, configuration, supporting scripts or tooling, notify affected active",
    "Name the component, exact revision or fingerprint, affected",
    "Use the host's update procedure and `hr-agent-guidance-refresh`.",
    "Keep notices for idle or offline sessions until",
    "If an evaluation has fixed its guidance or",
    "If no channel is authorized or reachable, record",
    "Before messaging another agent session that may be",
    "On T3 Code a steer cancels a pending",
    "On its Claude threads a steer, including an",
    "T3 Code closed that issue with a fix for",
    "T3's Follow-up behavior setting (Queue or Steer) decides",
    "Where the card blocks the run, the queued",
    "When you cannot tell which kind of host",
    "Say in it that it may cancel the",
    "### Proactive sharing across active threads",
    "Share findings, constraints or decisions with another active",
    "Keep routine notes in your own plan.",
    "Do not broadcast updates to idle threads or",
    "Label a proactive share `informs`",
    "It never widens scope or assigns a task.",
    "When a cross-repository decision or priority requires another",
    "The receiver records the impact in its own",
    "Batch material updates into one brief message per",
    "Queue the message rather than steering, and respect",
    "Enforce privacy boundaries by never sending private paths,",
    "Where messaging an idle session starts a full",
    "Peer performance shares are the exception to the no-reply rule above: a share sent under",
    "The sender tracks it as an open item in its own ledger with a `recheck:` date",
    "The coordinator records the batch, recipients and acks on its own coordinating ledger line.",
    "Routine proactive shares still follow the no-reply `informs` rule above.",
    "### Avoiding duplicate offers and release collisions",
    "Before offering the user a decision on follow-up",
    "When one already has a pending offer, a",
    "An unowned, undecided backlog item may still get",
    "If a record cannot be reached, say what",
    "Before starting or merging next-cycle changes on a",
    "Do not hold fixes that block the release",
    "### When a change counts",
    "Pushed source changes nothing until it is installed",
    "Who needs a notice depends on when each",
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
