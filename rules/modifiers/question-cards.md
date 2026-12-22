---
description: Opt in to question cards beside complete text offers when the host supports them; availability and presentation can vary by host, provider and model.
after: Offers
---

## Question cards

When your host gives you a multiple-choice question tool, send every offer as a card as well as text, every time; this replaces any text-alone exception in § Offers. Send text alone, and call no substitute, only when there is no such tool, it fails, or the user chose text only (then disable this modifier and call no card tool even when one is exposed). A card may be unavailable, dismissed or shown unexpectedly, and a host may hide text written before a tool call, so each card stands alone.

1. Write the complete text offer first, with every part § Offers lists, then call the tool in the same reply. The card never replaces it.
2. Ask one card question per offer question, in order. Each option keeps its text-offer label, code and "(Recommended)", such as `1a (Recommended) pylon`, and its description says in its own words what it decides and what it costs, because the card may be all the user sees. Material the choice rests on (images, tables, code, links, a long draft) stays in the text, and the card's question names it ("the discussion draft in my previous message"); "post the draft above" is not enough.
3. When there are more questions than one card holds, the text offer keeps every question while you send several cards: first the questions whose answers unblock or change the others, naming the rest briefly ("Q1-4 of 7; still to come: ..."), then each later card after the previous answer. When a question has more options than the tool holds, the card carries the recommended option and the likeliest others, and the text lists every option.
4. Use multi-select when options combine. Without it, say in the card's question that several may be chosen and that all of them go in the text reply as option codes, or ask one question per combinable option. Leave out an "Other" option; hosts add their own.
5. Treat the card's answer as a typed reply naming the same options. On some hosts it arrives as a new turn. When you answer a card a delegated agent raised despite § End of every reply, key each answer by the question id in the request, and wait for the run the answer starts.

On a host that folds earlier turn text behind a pending card (such as T3 Code) and exposes a mid-turn `send_to_user` tool, send the complete text offer through it immediately before calling the card tool, with the findings or answer the choice rests on, every question and option and the acceptance line. Call the card in that same turn only after `send_to_user` succeeds, never in the same parallel tool batch. Keep each message under its 4,000-character limit (split sequentially or shorten links if longer), and end the final reply with one line pointing to the offer ("The offer is above."). Never place the answer only in the final message after the card; a reply with no card keeps its offer in the final message.
