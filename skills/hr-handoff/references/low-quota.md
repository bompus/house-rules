# Hand off when quota is low

For a low-quota handoff (trigger defined by the `low-quota-handoff` modifier), do only what
is necessary to reach a safe boundary. Do not abandon time-critical duty mid-action. Create the essential
current state, Git ownership, open items
and next action (parts 1, 4 and 5 of the outline) first so they survive an interrupted write; then fill in the
remaining context. Record the triggering bucket, reading source/time and reset
time when known, and unknown quota/reset information as unknown. When the user
explicitly asks for a quota reading without spending a model turn, follow
[quota.md](quota.md).

Verify the saved handoff, report its absolute path, and end the turn without
continuing substantive work, even if tasks were previously authorized; this is the stop
the house rules' § End of every reply allows for a rule you are following. Only an explicit
user instruction resumes work, limited to its requested scope; update this same
handoff and stop again afterward while quota remains low. Do not change
provider, model or effort without authorization.

The checks in [full-check.md](full-check.md) do not apply, except that each pending wait or check without its details is
written as "wake-up not set" or "access not recorded" instead of being left out.

At a low-quota stop, save essential state first and record partial coverage when feasible. An unfinished receipt or failing check never delays that stop.

The saved handoff and its recorded next action serve as the offer that the house rules' § Offers asks for; do not ask a
new selection question.
