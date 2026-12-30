# Porting existing code to Rust

When porting a script, library, or bottleneck from another language to Rust,
keep the original's observable behavior first and measure whether the call
boundary actually pays off.

## 1. Measure the call boundary before porting

A small function called once per item from a fast host runtime (Node.js, Bun,
the JVM, or Go) is often slower across a native FFI boundary than staying in the
host language, because crossing the boundary costs more than the work inside the
function. Port the function together with its calling loop, or batch inputs per
call (such as a `TypedArray` slice or bulk buffer), and measure the boundary
overhead before committing to a port.

## 2. Five-step porting workflow

1. **List observable behavior before writing Rust:** record every public
   function, its inputs and outputs, and every failure mode, including result
   order, tie-breaking, empty input, and what counts as an error.
2. **Port tests first:** write one Rust test per original test, named so it maps
   back to the original. Where tests are missing, write characterization tests
   from the behavior list. When the original can run against a copy of the
   project, record its actual results and errors on edge-case inputs (empty,
   very large, negative, non-ASCII, `NaN`) and replay them against the port. Run
   recordings only on a copy, because generated inputs can trigger file writes.

   For stateful APIs, parsers, or runtime bindings where both builds can run
   side by side, add a seeded differential fuzzer that feeds both builds valid
   and structurally mutated inputs (for example, altering parsed binary frames
   rather than only flipping raw bytes). Compare every observable effect—return
   values, error types and messages, property-read order, and async settlement
   timing (synchronous, microtask, or event-loop turn)—while injecting hostile
   caller behavior mid-call (mutating or detaching buffers, throwing from
   getters, polluting prototypes, and varying buffer views such as non-zero
   offsets or resizable/shared buffers). For nondeterministic outputs, compare
   shape and invariants (such as length and bounds on random bytes or IVs), and
   verify generated keys or signatures via round-trips or an independent
   implementation.

3. **Keep original bugs and quirks, and flag them:** a port is not the place to
   fix behavioral quirks silently. Preserve them so callers see identical
   behavior, and list each quirk for the maintainer to decide separately.
4. **Keep the port proportionate:** use Rust's standard library for what the
   source language's runtime provided (`lines`, `trim`, `parse`) instead of
   re-implementing that runtime, and add no public API that existing callers do
   not use. Compare non-test, non-comment code size with the original: a C port
   usually lands near the original size, and a Python or JavaScript port usually
   lands around two to three times; much larger output often means the port
   copied the source runtime or expanded the API.
5. **Write `PORTING.md` beside the code:** record the API map, test map,
   deliberate differences, quirks kept on purpose, and the verification commands
   with their results.

## 3. Parity traps that slip past unit tests

Test ported code against realistic input from the original workload for these
common cross-language divergences:

- **String offsets:** JavaScript and Java index UTF-16 code units, while Rust
  indexes UTF-8 byte offsets.
- **Regular expressions and Unicode classes:** the `regex` crate's `\w`, `\b`,
  `\d`, and case-insensitive matching differ from JavaScript, Python, and Java
  on non-ASCII characters (for example Turkish dotless `ı` and the Kelvin sign
  `K`, U+212A). Likewise, `char::is_alphanumeric` accepts a different set of
  code points than Java's `isLetterOrDigit` or Python's `isalpha`.
- **Iteration order and numeric formatting:** map key iteration order and float
  formatting (such as `1e21` and `-0`) differ across runtimes.
