---
description: Opt in to question cards beside complete text offers when the host supports them; availability and presentation can vary by host, provider and model.
after: Offers
---

## Question cards

This modifier opts in to cards beside text. A card may be unavailable, skipped,
dismissed or shown unexpectedly, and a host may hide text written before a tool
call, so each card stands alone (item 2). If the user chooses text only, disable
this modifier and call no question-card tool, even when one is exposed.

When your host gives you a multiple-choice question tool, send every offer as a
card as well as text, every time; this replaces any text-alone exception in
§ Offers. Material the choice rests on (images, tables, code, links, a long draft
or comparison) stays in the text offer, and the card's question names it. When
the questions exceed what one card holds, send them in several cards; the text
offer keeps every question. Put the questions whose answers unblock or change
the others in the first card, name the rest briefly (such as "Q1-4 of 7; still
to come: ..."), and send each later card after the previous answer.

When one single-choice question has more options than
the tool holds, the card carries the recommended option and the likeliest others,
the text offer lists every option, and the user may answer the rest in text. Send
text alone only when there is no such tool, when the tool fails, or when the user
chose text only (the opt-out above).

1. Write the complete text offer first, with every part § Offers lists, then
   call the tool in the same reply. The card never replaces it, because some
   hosts cannot show cards. On a host that folds earlier turn text behind a
   pending card (such as T3 Code) and exposes a mid-turn `send_to_user` tool,
   send the complete text offer (findings or answer the choice rests on, every
   question and option, and the acceptance line) through `send_to_user`
   immediately before calling the card tool, call the card in that same turn
   only after `send_to_user` succeeds (never in the same parallel tool batch,
   so a validation failure cannot leave a contextless card), keep each
   `send_to_user` message under its 4,000-character limit (split sequentially
   or shorten links if longer), and end with one line pointing to the offer
   ("The offer is above."). Never place the answer only in the final message
   after the card; a reply with no card keeps its offer in the final message.
2. One card question per offer question, in order, over several cards when the
   tool holds fewer questions. Each option keeps its text-offer label, code and
   "(Recommended)", such as `1a (Recommended) pylon`, with a description that
   stands alone, saying in its own words what it decides and what it costs,
   because the card may be all the user sees. Where the choice rests on material
   kept in the text offer, the card's question names it ("the discussion draft in
   my previous message"); an option that only says "post the draft above" is not
   enough. Use multi-select when options combine and the tool has it; with none,
   say in the card's question that several may be chosen and that all of them go in
   the text reply as option codes, since a card click selects only one, or ask
   one single-select question per combinable option. Leave out an "Other" option;
   hosts add their own.
3. Treat the card's answer as a typed reply naming the same options. On some
   hosts it arrives as a new turn.

With no such tool, or when the tool fails, send the text offer alone and call no
substitute. When you answer a card a delegated agent raised despite § End of every reply, key each answer by
the question id in the request; some hosts end that agent's first run while its
card waits, so wait for the run the answer starts.
