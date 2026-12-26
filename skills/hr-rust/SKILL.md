---
name: hr-rust
description: Checklist of Rust build profiles, lints, PGO, memory/RSS control, on-disk encoding, porting traps, zero-dep JS/TS FFI bindings, and the Rust codecs, allocator, parsers and lint tool that Bun built. Use when configuring Cargo profiles or lints, porting code to Rust, optimizing latency/RAM/size, choosing a codec, parser or allocator, or binding a cdylib.
---

# Rust builds and performance

Each item carries an evidence tier:

- **M**: measured on a real workload (a 200k-doc Rust full-text search engine and HTTP daemon on `rustc 1.100.1` / LLVM `23.1.5`, x86_64 Linux).
- **D**: documented toolchain or allocator behavior, not separately re-measured here.
- **B**: measured by the Bun project on its own code, not re-measured here.

Before changing a profile or data structure for speed, measure your own workload with `hr-benchmarking`.

Before writing or choosing a codec, parser, allocator or lint tool, read [what the Bun project built instead of using a library](references/bun-components.md).

## Release profiles and portability

1. **Use `lto = "fat"`, `codegen-units = 1`, and `strip = true` for distributed binaries; make `panic = "abort"` conditional on your recovery contract.** LTO and single-CGU codegen give LLVM full cross-crate inlining while keeping binaries compact (M: ~3.3 MB shared library, ~3.5 MB HTTP daemon). Note that `lto = false` enables thin local LTO (none when `codegen-units = 1` or `opt-level = 0`), while `lto = "off"` disables LTO completely (D). Set `panic = "abort"` only when process termination on any panic is acceptable; keep `panic = "unwind"` whenever a server catches per-request panics or an FFI/Node-API boundary uses `catch_unwind` to turn panics into host errors. Because `cargo test` ignores profile panic settings, verify panic recovery against the shipped release artifact (`cdylib` or binary), not through `cargo test` (D).
2. **Use a separate `[profile.quick]` for fast local edit-test loops.** Inherit from `release` with `lto = false`, `codegen-units = 16`, and `incremental = true` so local rebuilds stay fast; never measure performance with a `quick` build—switch back to `--release` before benchmarking (D).
3. **Never set `-C target-cpu=native` in `Cargo.toml` or `.cargo/config.toml` for distributed binaries.** It emits host-only instructions (such as AVX-512 or newer AVX2 subsets) that crash with `SIGILL` on older CPUs (D). Rely on runtime CPU feature detection (`is_x86_feature_detected!` or SIMD crates that dispatch at runtime) instead.
4. **Keep debug symbols out of production releases, and enable line tables only during profiling.** Pass `CARGO_PROFILE_RELEASE_DEBUG=line-tables-only CARGO_PROFILE_RELEASE_STRIP=none` when profiling with `perf` or flamegraphs so release Cargo profiles stay clean (D).
5. **Do not assume beta or nightly Rust speeds up hot code.** Check `rustc -vV` for the bundled LLVM version first: once your stable toolchain already ships the latest LLVM backend, beta/nightly mostly adds stdlib stabilizations and compiler-frontend work rather than runtime codegen leaps (D).

## Lints, `unsafe`, and examples

6. **Set lints in `[lints.rust]` and `[lints.clippy]` in `Cargo.toml` to `warn` and enforce `-D warnings` in CI.** Never put `#![deny(warnings)]` in crate source: newer toolchains add warnings that break direct builds of the crate (Cargo only caps lints in dependencies). Run `cargo fmt --check`, `cargo clippy --all-targets --locked -- -D warnings`, and `cargo test --locked` as the crate gate (D).
7. **Pick individual Clippy `restriction` lints and count findings before landing.** When adopting a stricter `[lints.clippy]` table (such as Microsoft's Pragmatic Rust Guidelines baseline), select individual `restriction` lints rather than enabling the whole category; run Clippy once, count per-lint findings, and fix or drop each lint in the same PR with no blanket `allow` (D).
8. **Suppress justified exceptions with `#[expect(lint, reason = "...")]`, not `#[allow]`.** `#[expect]` fails the gate once the suppression stops firing. For crates that need a justified `unsafe` block, set `unsafe_code = "deny"` under `[lints.rust]` and annotate only that block with `#[expect(unsafe_code, reason = "...")]` (`forbid` cannot be overridden) (D).
9. **Compile every Rust code example written into docs or skills** (via doctests or a quick `rustc` check) so stale syntax or APIs do not ship unverified (D).

- **Name the performance lints you want.** `redundant_clone`, `unnecessary_to_owned`, `needless_collect`, `or_fun_call`, `assigning_clones`, `iter_overeager_cloned`, `large_enum_variant` and `large_types_passed_by_value` are not all in Clippy's default set. Count the findings before landing, as in item 7 (B: part of Bun's workspace lints).
- **In a workspace, put the lints in the root** as `[workspace.lints.rust]` and `[workspace.lints.clippy]`, and give every member only `[lints] workspace = true`. Cargo refuses a member that has both that line and lint tables of its own, and does not warn about a member that has neither, which then has no shared lints. Check that every member has the line (D).
- **After `try_reserve`, look for hidden growth.** A later `push`, `extend` or helper can still allocate, and aborts where the code promised an error (B).
- **Do not read memory that was never written, not even to test it for zero.** It is undefined in Rust even when the machine returns zeros. Miri finds it only in code that Miri runs, so look at what `cfg(miri)` leaves out (D).

## Profile-Guided Optimization (PGO)

10. **Skip PGO by default on compact LTO=`fat` + SIMD binaries.** When hot loops already fit in L1i cache, use explicit runtime-dispatched SIMD or C libraries (`zstd`), and have predictable branches, PGO adds minor or noise-level gains while doubling CI build time and breaking simple cross-compilation.

- Measured out-of-sample (trained on a 50k synthetic corpus, evaluated across 3 alternating rounds on a separate 200k corpus): **0.0% to −2.0%** embedded query latency (noise), **−2.1% to −2.3%** daemon HTTP/UDS latency, **+0.7%** index build time, **+1.0% to +1.2%** binary size, and **2.3× longer compile time** (21.0 s -> 48.7 s per target) (M).
- Reserve PGO for large indirect-branch or interpreter-heavy codebases (compilers, VMs, database planners) where hot code exceeds L1i and branch prediction is the dominant stall. Always train out-of-sample and verify cross-target CI cost before adopting.

## Memory and RSS discipline

11. **Inspect `/proc/<pid>/smaps_rollup` (`Anonymous` vs `Rss`) before chasing RSS growth.** File-backed `mmap` pages faulted during queries count toward `VmRSS` even when heap usage is flat (M). Separate anonymous heap from mmap page cache before optimizing.
12. **Purge allocator arenas after bursty parallel builds or compactions, accounting for live worker threads.** With `mimalloc`, `mi_collect(true)` on the coordinating thread reclaims the caller's heap plus _abandoned_ heaps—so it works cleanly after an ephemeral `rayon::ThreadPool` is dropped, whereas a persistent pool keeps its worker threads (and their thread-local heaps) alive (D). On a persistent pool, run `pool.broadcast(|_| mi_collect(true))` on each worker (or use glibc `malloc_trim(0)` when on glibc) and verify retained anonymous RSS in `smaps_rollup` before vs after (M: ephemeral Rayon pools + `mi_collect(true)` held steady daemon RSS at ~39 MB after 200k-doc builds).

- **For a server with many threads, try an allocator that gives memory back by itself.** mimalloc keeps freed memory on each thread, and threads that sleep never return it. Large pages make each leftover 2 MiB. Bun's allocator returns it from a thread of its own (M: search server on 10M docs, 180 MiB instead of 345 after searches, 295 instead of 843 MiB five seconds after a bulk load; bulk writes 13% to 20% slower; no collect calls needed).
- **In a Node-API or FFI addon, use mimalloc 2.x, not 3.** mimalloc 3.3.2 crashed Node and Bun when the worker thread that first loaded the addon ended and another worker then allocated ([microsoft/mimalloc#1287](https://github.com/microsoft/mimalloc/issues/1287)). The `mimalloc` crate defaults to 3; its features `v2` and `local_dynamic_tls` select a build that is safe to load late. Test that sequence on each platform you ship (M: the same test crashed on 3.3.2 and passed on 2.x).
- **Export none of the allocator's C names from a shared library, and keep the library loaded.** A library that exported mimalloc's names crashed a program with a mimalloc of its own. The end of a thread also runs the allocator's code, so unloading the library while the program's threads live is unsafe (M: seen in one search library, fixed by hiding the names and never unloading; whether the worker crash above has the same cause is not shown).
- **Expect an allocator swap to move peak memory more than time in a parallel batch job.** A C library linked into the crate keeps the system allocator until you pass it yours, for example with tree-sitter's `ts_set_allocator` (M: a code indexer with 12 threads peaked 8% lower than on glibc, 9,240 to 8,468 MiB, with 2% less CPU time and level wall time).
- **Give back oversized buffers on every way out of a request.** A buffer that a worker reuses keeps the size of its largest request. Trim it after success, error, close and panic alike, and measure memory once the process is idle (B: 228 KB returned per connection after a 250 KB read, [#50009](https://github.com/oven-sh/bun/pull/50009)).

13. **Stream-decompress read-only tables instead of `decode_all` into a temporary buffer.** Decoding a compressed dictionary or index table directly through `zstd::stream::read::Decoder` avoids a large transient allocation that fragments or inflates anonymous RSS (M: switching from `zstd::decode_all` to streaming decode cut daemon anonymous RSS by ~17 MB).
14. **Cap Zstd compressor window/hash/chain tables for small blocks.** Default Zstd `CCtx` parameters allocate multi-megabyte tables per worker thread; capping `WindowLog`/`HashLog`/`ChainLog` to match small block sizes (e.g. `14` for 4–8 KiB blocks) slashes per-thread arena RAM with no compression loss (M).
15. **Advise `Advice::Random` on random-access `mmap` files.** Default OS readahead pulls neighboring pages into RSS on point lookups (postings, positions, docstore blocks) (M).

## Storage, indexing, and hot loops

16. **Eliminate temporary text/JSON round-trips in compaction and bulk ingest.** Serializing structs to temporary JSONL and re-parsing them wastes CPU and disk bandwidth; feed in-memory slices or direct iterators through the same chunk pipeline (M).
17. **Cluster record IDs by primary filter keys at build time, and restrict single-range substitution to proven contiguous spans.** Lexicographic sorting by `(tenant, status, recency, id)` makes a fixed leading key prefix (such as one tenant + one status + recency range) contiguous, shrinking Roaring bitmaps (`3×`) and improving block compression (M: filtered ACL queries 18 times as fast, 0.08 ms -> under 0.01 ms, while shrinking total disk). Only replace a filter bitmap with a single `[lo, hi]` range scan when contiguity is proven (for example, `hi - lo + 1 == bitmap.len()` on the resolved bitmap); multi-group filters such as `(A, active)` + `(B, active)` with an intervening `(A, inactive)` record are non-contiguous and must retain the bitmap or use a union of ranges to preserve exact filter semantics (D).
18. **Replace external-ID hash-set tombstones with dense internal-ID Roaring bitmaps.** Resolving tombstoned external IDs to internal ordinals once at write/load time avoids per-candidate ID decompression and preserves fast exact-count paths (`df - |postings ∩ tombstones|`) after live mutations (M).
19. **Use tiered `O(N_delta)` flushes instead of full-index rebuilds for incremental writes.** Flushing a small memtable into a new immutable sorted segment decouples write maintenance from total corpus size (M: 1,000-doc flush took 12.3 ms vs 424 ms full compaction on 200k docs, 34× faster).
20. **Pair `ArcSwap` with lock-free reads for hot registries and snapshots.** Readers load an immutable snapshot pointer without acquiring a `RwLock`, avoiding read-side cache-line contention under concurrent load (D).
21. **Verify compression-level trade-offs end-to-end.** Raising Zstd level past ~9 on small blocks often slows parallel builds sharply for <1% disk savings, and compressing already bit-packed integer streams hurts decode latency more than it saves on disk (M: Zstd level 11 regressed build speed for negligible disk gain; keeping positions un-Zstd PFOR-BP128 beat Zstd on both latency and total size).

22. **Accumulate per-record values in small flat windows, not a hash table or a many-way merge.** Process record IDs 4,096 at a time: a `[f32; 4096]` score array, a count array and a 64-word bitmap that says which slots are in use, drained in ID order. The arrays stay in first-level cache and need no hashing (M: OR scoring with an exact count or facets 2 to 3 times as fast as with a hash map or a merge of cursors, and a one-letter prefix search 7 times).
23. **Collect large match sets in a plain bit array and compress once at the end.** Setting a bit costs a fraction of inserting into a Roaring bitmap. Keep the compressed form for sets that are small next to the ID range (M: sorting by ID or year 7 to 12 times as fast, facets 3 times).
24. **Give early termination a crossover.** Skipping blocks by their maximum score pays for few terms, but its bookkeeping grows with each one. Measure the term count where reading everything wins (M: more than 5 words, at 200k and 3M docs), and stop outright once no remaining record can enter the results (M: field-weighted search 80 times as fast).
25. **When a bonus is added after candidates are chosen, bound the bonus.** Taking the top N by partial score and re-ranking them drops records that the bonus would lift. Keep every record whose partial score plus its largest possible bonus can still win (M: 13% of two-word searches with an exact count missed a better result).
26. **Fix the order of float sums that decide ranking, and prune slightly below the cutoff.** The same scores added in another order differ in the last bits, so parallel segments can drop or reorder equal results between runs (M: 213 of 78,208 repeated searches changed, then none of 101,504).
27. **Try structure-of-arrays, inline small lists and hash-table removal one at a time, and keep only what measures faster.** Splitting `(id, frequency)` pairs into two arrays made short-list scoring no faster (M: 2% slower, where two copies of one build differed by 1%), as each step reads both.

## Analyzing many source files

Measured on a code indexer that parses with tree-sitter and links names, mostly on a project of 31,000 TypeScript files. Together with other changes these took its CPU time from 647 to 333 s, with identical output.

- **Count the bytes you parse against the bytes you have.** A linking step parsed 988 MB of a 214 MB project, because each question about a file parsed it again (M). A counter shows this when a profile shows only "parsing".
- **Rule a question out from the text before parsing.** Collect once per file every name its text could declare; a name outside that set needs no syntax tree. The test may say "maybe" too often, but never "no" wrongly. Where the text settles nothing, parse as before (M: 988 to 611 MB).
- **Share parsed trees between workers.** Work split into chunks sends one file to several workers. Keep a small cache for the whole process, compare by full text, and let a second worker wait for the first one's parse (M: with a few more text tests, 611 to 273 MB).
- **Compile no pattern per name.** Search for the name as plain text, then match one fixed pattern beside it. Run the cheapest test that can end the question first (M: Django index 43.3 to 37.3 s of CPU).
- **Split a file into lines only when a line is read**, rather than keep the text and a string per line (M: together with one more pattern made fixed, 371 to 344 s of CPU).
- **Look names up once, not per node or row.** Resolve tree-sitter field names to ids, and read rusqlite columns by position: reading by name lists the statement's columns for each value (M: 2.2% of all samples for the columns; one function from 6.9% to 4.4% for the field ids).
- **Compare the output of every speed change with the old build's** on several projects, row by row. An unchanged count can hide one row lost and another gained.

## Native JS/TS bindings and porting

28. **Serve both Bun and Node.js from one zero-dependency `cdylib`.** Export a standard C-ABI for Bun (`bun:ffi` loaded synchronously via `createRequire`) alongside `napi_register_module_v1` for Node.js (`process.dlopen`). Resolve the ~12 Node-API C functions dynamically from the host process (`dlsym(RTLD_DEFAULT, ...)` on Unix, `GetProcAddress(GetModuleHandleA(NULL), ...)` on Windows) so the library links zero Node.js artifacts, builds identically across Linux/macOS/Windows, and still loads cleanly in Bun (M: verified on Bun 1.5 and Node 26).
29. **Batch hot native calls and use a zero-JSON TypedArray fast path.** A small function called once per item from a fast runtime (Node.js, Bun, the JVM, or Go) is usually slower across a native boundary than staying in the host language; port it with its callers or batch inputs and measure the boundary first (D). Passing caller-owned `BigUint64Array`/`Float32Array` buffers into the native function (via `ptr(...)` on Bun and `napi_get_typedarray_info` on Node.js) avoids JSON serialization and per-call allocation (M: about 220,000 calls per second in Node.js vs 3,300 to 5,600 over loopback HTTP, one at a time from the median call, 39 to 67 times as fast).

- **Create any buffer whose address native code keeps over its own `ArrayBuffer`** (`new Float32Array(new ArrayBuffer(n * 4))`), and hold a reference to it. Bun can move the memory of a small typed array made with `new Float32Array(n)` once the code is hot, so an address taken earlier with `ptr()` points at stale memory. Nothing crashes: calls silently reuse old input (M: 35,000 of 60,000 searches ran an earlier query or filter, starting after about 5,900 calls). Test with tens of thousands of calls that change their input.
- **Read 64-bit results as two 32-bit halves** through a `Uint32Array` view when values stay under `Number.MAX_SAFE_INTEGER`, because each `BigUint64Array` read creates a BigInt (D).

30. **Port existing code behavior-first with characterization tests and `PORTING.md`.** When porting a script or library from another language to Rust, follow [Porting existing code to Rust](references/porting.md) for the five-step workflow, quirk preservation, proportionate sizing, and UTF-16/UTF-8, `regex`, and float-formatting parity traps (D).
