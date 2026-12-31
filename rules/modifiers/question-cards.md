---
description: Opt in to question cards beside complete text offers when the host supports them; availability and presentation can vary by host, provider and model.
after: Offers
core: true
---

## Question cards

Send every offer as text and a card (replaces § Offers' text-alone exception). If the user chose text only, or no card tool exists or it fails, send text alone and call no substitute.

1. Send the complete text offer first, then call the card in the same reply. Where the host folds earlier text behind a pending card and has `send_to_user` (T3 Code), send findings and the whole offer through it, then call the card in the same turn only after it succeeds, never in parallel; keep messages under 4,000 chars and end with "The offer is above." Without a card, keep the offer in the final message.
2. One card question per offer question, same order, labels and codes (`1a (Recommended) …`). Each description gives the whole option (what happens, how, any interruption, and price only when it spends money or changes billing), not just its label, as the card may be all the user sees. Keep supporting material in text and name it in the question.
3. More questions than a card holds: split across cards (unblocking first, naming the rest), each after the prior answer. More options than it holds: show recommended and likeliest, with all in text. Use multi-select when options combine; without multi-select, say codes can combine or ask one question per combinable option. Add no "Other".
4. Treat card answers as typed replies. Key a delegated agent's card answer by its question id, then wait for its resumed run.
