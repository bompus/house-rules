// Findings a review bot puts only in its review body, and the comments that answer them, for check-pr-review.ts.
// That file's header says what counts as an answer.
import type { OpenItem, ReviewState } from "./check-pr-review.ts";
import { CODERABBIT, isBot } from "./review-values.ts";

// CodeRabbit's names for the sections of its review that hold findings without a thread.
const BODY_FINDINGS = /Outside diff range comments|Nitpick comments|Duplicate comments/;
// The private reviewer's summary holds the findings it could not post as threads: each under a heading line of its own
// ("**high: <title>** · `ref 0a1b2c`"), or only counted when the summary would be too long. Its follow-up notes and
// its list of findings an earlier review already posted have neither line, so they do not match.
const SUMMARY_FINDINGS =
  /^\*\*(?:critical|high|medium|low): .+\*\* · `ref [0-9a-f]+`|^\d+ finding\(s\) are not shown in full here\b/m;
// The code of a finding in such a heading, and of an earlier finding a later summary only lists as found again.
const SUMMARY_REF = /^\*\*(?:critical|high|medium|low): .+\*\* · `ref ([0-9a-f]+)`/gm;
// A summary that was too long lists findings without their codes, so any finding found again may be one of them.
const SHORTENED = /^\d+ finding\(s\) are not shown in full here\b/m;
const FOUND_AGAIN = /^- `ref ([0-9a-f]+)` · /gm;
const REASON_TO_WRITE = "<why each finding is fixed or does not apply>";

const postedAt = (review: { submittedAt: string | null; lastEditedAt: string | null }) =>
  Math.max(
    Date.parse(review.submittedAt ?? ""),
    Date.parse(review.lastEditedAt ?? review.submittedAt ?? ""),
  );
const refsIn = (body: string, pattern: RegExp) =>
  [...body.matchAll(pattern)].map(([, ref]) => ref!);

/** Review bodies from bots that carry findings GitHub cannot show as threads and have no acknowledgement. */
export function unansweredReviewBodies(
  pr: ReviewState,
  isPrivateReviewer: (login: string) => boolean,
): OpenItem[] {
  const unanswered: OpenItem[] = [];
  for (const review of pr.reviews.nodes) {
    if (
      isBot(review.author) &&
      ((CODERABBIT.test(review.author!.login) && BODY_FINDINGS.test(review.body)) ||
        (isPrivateReviewer(review.author!.login) && SUMMARY_FINDINGS.test(review.body)))
    ) {
      const refs = refsIn(review.body, SUMMARY_REF);
      const shortened = SHORTENED.test(review.body);
      // A later summary that finds one of these again asks for a new answer.
      const reviewedAt = Math.max(
        postedAt(review),
        ...pr.reviews.nodes
          .filter(
            (later) =>
              later.author?.login === review.author!.login &&
              postedAt(later) > postedAt(review) &&
              refsIn(later.body, FOUND_AGAIN).some((ref) => shortened || refs.includes(ref)),
          )
          .map(postedAt),
      );
      const authorized =
        pr.viewer?.__typename === "User" &&
        ["WRITE", "MAINTAIN", "ADMIN"].includes(pr.viewerPermission ?? "");
      const answered =
        authorized &&
        pr.comments.nodes.some((comment) => {
          if (
            comment.author?.__typename !== "User" ||
            comment.author.login !== pr.viewer?.login ||
            comment.isMinimized !== false ||
            Date.parse(comment.createdAt) <= reviewedAt ||
            !Number.isFinite(reviewedAt)
          ) {
            return false;
          }
          if (
            comment.lastEditedAt &&
            (comment.editor?.__typename !== "User" || comment.editor.login !== pr.viewer.login)
          ) {
            return false;
          }
          const ack =
            /^Review: (\S+)\r?\nHead: (?:[a-f0-9]{40}|[a-f0-9]{64})\r?\nReason: ([\s\S]+)$/.exec(
              comment.body.trim(),
            );
          const reason = ack?.[2]?.trim();
          return ack?.[1] === review.url && Boolean(reason) && reason !== REASON_TO_WRITE;
        });
      if (!answered) {
        unanswered.push({
          kind: "thread",
          text: [
            `unanswered findings in a review body: ${review.url}`,
            "  answer them in one PR comment of these three lines:",
            `Review: ${review.url}`,
            `Head: ${pr.headRefOid}`,
            `Reason: ${REASON_TO_WRITE}`,
          ].join("\n"),
        });
      }
    }
  }
  return unanswered;
}
