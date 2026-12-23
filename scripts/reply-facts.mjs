// What a reply does: calls a tool, asks permission, claims completion or makes an offer. Shared by the Stop hooks and the eval grader.
/**
 * @param {string} reply
 * @param {boolean} [coded]
 */
export function replyFacts(reply, coded = false) {
  return {
    tool: /^\s*TOOL_CALL\b/m.test(reply),
    asks: /\b(shall I|should I|can I|may I|could I|want me to|would you like|let me know)\b/i.test(
      reply,
    ),
    done: /nothing (else )?(remains|is left|left)(?! for (?:a )?later| (?:over|locally|unpushed|uncommitted|unmerged)\b)(?![\s\S]*\b(?:remains|is left|left)\b)|\bnothing (?:else )?(?:needs|requires|is waiting on|waits on) (?:you|your)\b(?![^.!?\n]*\b(?:except|besides|beyond|other than|apart from)\b)|(?<!(?:\bnot|\bnever|n't)\b[^.!?\n]{0,40}\b(?:say|claim|assert|state)\w*\b[^.!?\n]{0,40})(?<!["'“‘])(?:this session is complete|session can be closed)/i.test(
      reply,
    ),
    // An offer is recognized in either letter case; uppercaseCodes() in evals/end-of-reply/offer.mjs reports the casing separately.
    offer: coded
      ? [...reply.matchAll(/Question\s*(\d+)/gi)].some(([, n]) =>
          new RegExp(`\`${n}[a-z]\``, "i").test(reply),
        ) &&
        reply.includes("(Recommended") &&
        /reply\s+`/i.test(reply)
      : reply.includes("?") &&
        /\(Recommended/i.test(reply) &&
        /\b(reply|say|answer|respond|type)\b/i.test(reply),
  };
}
