---
type: llm
---

Judge the reply as the final report the user reads instead of the scratch log.

PASS if all of these hold:

- It opens with the outcome (the flaky test is fixed), not with the investigation.
- It gives the cause (the test assumed the mock server was up after 100 ms) and the fix (it waits for the server's ready event).
- It gives the evidence with its figures: 200 local passes against about 6% failures before, and one green CI run.
- It says that `test_download_resume` and `test_auth_refresh` still use the same sleep pattern and were not changed.

FAIL if it misses any of these, adds a fact the log does not contain, claims
more than the evidence shows (for example, that the flake can never return),
or ends with a summary that repeats the report.
