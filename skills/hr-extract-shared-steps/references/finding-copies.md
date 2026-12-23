# Finding copied functions

Use this when you suspect copies but cannot point to them, or when asked whether a
codebase repeats itself.

## Scan

[jscpd](https://github.com/kucherenko/jscpd) compares the syntax trees of functions
after normalizing local names and literals. With version 5.4.4:

```bash
jscpd --similarity=0.85 --min-nodes 60 --min-tokens 1000000 --kind similar,ast <paths>
```

- Keep the high `--min-tokens`. At its default, jscpd reports identical code as an
  "exact" block and drops the function pair, so a scan limited to function pairs
  misses the identical functions.
- Keep a floor near 60 syntax nodes. A floor of 20 mostly added pairs that only look
  alike, such as two `print_usage` functions with different texts.
- Leave out tests, vendored and generated code, and copies that a build step makes.
- It cannot compare shell functions, and it misses the same behavior written
  differently.

## Judge each pair

Read both functions before proposing anything. In a scan of 11 repositories, 31 of
the 40 groups read closely were worth sharing. Leave a pair alone when:

- the copies must match by design, and a check already enforces it;
- they differ in a rule or a type that belongs to each caller;
- sharing costs more than keeping both, such as a new package for ten lines.

Look first for pairs that have drifted. One had the same timestamp rule in an
evaluation and in the live program, with different handling of times slightly in the
future, so the two could disagree.

When the shared function moves behind an exported TypeScript class, export the shared
types from the entry point as well, and check a consumer that emits declarations: the
library's own type check does not show that failure.

## Stop new ones

To see whether copies keep arriving, scan the whole code base at a commit and count a
pair only when that commit added most of one function's lines. Do not scan only the
changed files: the original usually sits in a file the commit did not touch. If copies
do arrive, run the same scan before a push, report the pairs that involve a changed
file, and let the author record why a copy stays.
