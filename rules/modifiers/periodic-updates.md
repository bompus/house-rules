---
description: A job expected to run longer than about 10 minutes posts a short status update every 5 minutes by default, with progress, elapsed time, what it waits on and findings so far (a finish time only when a named comparable finished run supports it), until the job ends; a watcher event that changes nothing gets at most one line. A scheduled task states when it runs, stays silent when idle and has an end.
after: Reporting
reference: ../references/periodic-updates.md
---

## Periodic status updates

A job expected to run, or running, past about 10 minutes gets one short line every 5 minutes unasked, even when nothing changed: progress, elapsed time, what it waits on, findings. Milestones, failures, stalls and changes in a supported forecast go in full; give a finish time only when a named comparable finished run supports it. Scheduled or recurring tasks state a fire condition and an end, exit silently when it is false, and use no metered route unapproved. Read [the periodic-update procedure](../references/periodic-updates.md) before launching, taking over or resuming such a job, or creating, updating or disabling such a task.
