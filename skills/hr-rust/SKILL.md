---
name: hr-rust
description: Checklist of Rust release build profiles, PGO trade-offs, memory/RSS control, on-disk encoding, and zero-dep JS/TS FFI/Node-API bindings grounded in measured results. Use when configuring Cargo release profiles, optimizing Rust latency, RAM, binary or index size, or binding a Rust cdylib to Bun or Node.js.
---

# Rust builds and performance

Each item carries an evidence tier:

- **M**: measured on a real workload (a 200k-doc Rust full-text search engine and HTTP daemon on `rustc 1.100.1` / LLVM `23.1.5`, x86_64 Linux).
- **D**: documented toolchain or allocator behavior, not separately re-measured here.

Before changing a profile or data structure for speed, measure your own workload with `hr-benchmarking`.

## Release profiles and portability

1. **Use `lto = "fat"`, `codegen-units = 1`, and `strip = true` for distributed binaries; make `panic = "abort"` conditional on your recovery contract.** LTO and single-CGU codegen give LLVM full cross-crate inlining while keeping binaries compact (M: ~3.3 MB shared library, ~3.5 MB HTTP daemon). Set `panic = "abort"` only when process termination on any panic is acceptable; keep `panic = "unwind"` whenever a server catches per-request panics or an FFI/Node-API boundary uses `catch_unwind` to turn panics into host errors, and verify recovery on the release artifact (D). Keep a fast `dev` profile for iteration.
2. **Never set `-C target-cpu=native` in `Cargo.toml` or `.cargo/config.toml` for distributed binaries.** It emits host-only instructions (such as AVX-512 or newer AVX2 subsets) that crash with `SIGILL` on older CPUs (D). Rely on runtime CPU feature detection (`is_x86_feature_detected!` or SIMD crates that dispatch at runtime) instead.
3. **Keep debug symbols out of production releases, and enable line tables only during profiling.** Pass `CARGO_PROFILE_RELEASE_DEBUG=line-tables-only CARGO_PROFILE_RELEASE_STRIP=none` when profiling with `perf` or flamegraphs so release Cargo profiles stay clean (D).
4. **Do not assume beta or nightly Rust speeds up hot code.** Check `rustc -vV` for the bundled LLVM version first: once your stable toolchain already ships the latest LLVM backend, beta/nightly mostly adds stdlib stabilizations and compiler-frontend work rather than runtime codegen leaps (D).

## Profile-Guided Optimization (PGO)

5. **Skip PGO by default on compact LTO=`fat` + SIMD binaries.** When hot loops already fit in L1i cache, use explicit runtime-dispatched SIMD or C libraries (`zstd`), and have predictable branches, PGO adds minor or noise-level gains while doubling CI build time and breaking simple cross-compilation.
   - Measured out-of-sample (trained on a 50k synthetic corpus, evaluated across 3 alternating rounds on a separate 200k corpus): **0.0% to −2.0%** embedded query latency (noise), **−2.1% to −2.3%** daemon HTTP/UDS latency, **+0.7%** index build time, **+1.0% to +1.2%** binary size, and **2.3× longer compile time** (21.0 s -> 48.7 s per target) (M).
   - Reserve PGO for large indirect-branch or interpreter-heavy codebases (compilers, VMs, database planners) where hot code exceeds L1i and branch prediction is the dominant stall. Always train out-of-sample and verify cross-target CI cost before adopting.

## Memory and RSS discipline

6. **Inspect `/proc/<pid>/smaps_rollup` (`Anonymous` vs `Rss`) before chasing RSS growth.** File-backed `mmap` pages faulted during queries count toward `VmRSS` even when heap usage is flat (M). Separate anonymous heap from mmap page cache before optimizing.
7. **Purge allocator arenas after bursty parallel builds or compactions, accounting for live worker threads.** With `mimalloc`, `mi_collect(true)` on the coordinating thread reclaims the caller's heap plus _abandoned_ heaps—so it works cleanly after an ephemeral `rayon::ThreadPool` is dropped, whereas a persistent pool keeps its worker threads (and their thread-local heaps) alive (D). On a persistent pool, run `pool.broadcast(|_| mi_collect(true))` on each worker (or use glibc `malloc_trim(0)` when on glibc) and verify retained anonymous RSS in `smaps_rollup` before vs after (M: ephemeral Rayon pools + `mi_collect(true)` held steady daemon RSS at ~39 MB after 200k-doc builds).
8. **Stream-decompress read-only tables instead of `decode_all` into a temporary buffer.** Decoding a compressed dictionary or index table directly through `zstd::stream::read::Decoder` avoids a large transient allocation that fragments or inflates anonymous RSS (M: switching from `zstd::decode_all` to streaming decode cut daemon anonymous RSS by ~17 MB).
9. **Cap Zstd compressor window/hash/chain tables for small blocks.** Default Zstd `CCtx` parameters allocate multi-megabyte tables per worker thread; capping `WindowLog`/`HashLog`/`ChainLog` to match small block sizes (e.g. `14` for 4–8 KiB blocks) slashes per-thread arena RAM with no compression loss (M).
10. **Advise `Advice::Random` on random-access `mmap` files.** Default OS readahead pulls neighboring pages into RSS on point lookups (postings, positions, docstore blocks) (M).

## Storage, indexing, and hot loops

11. **Eliminate temporary text/JSON round-trips in compaction and bulk ingest.** Serializing structs to temporary JSONL and re-parsing them wastes CPU and disk bandwidth; feed in-memory slices or direct iterators through the same chunk pipeline (M).
12. **Cluster record IDs by primary filter keys at build time, and restrict single-range substitution to proven contiguous spans.** Lexicographic sorting by `(tenant, status, recency, id)` makes a fixed leading key prefix (such as one tenant + one status + recency range) contiguous, shrinking Roaring bitmaps (`3×`) and improving block compression (M: 18× faster filtered ACL queries, 0.076 ms -> 0.004 ms, while shrinking total disk). Only replace a filter bitmap with a single `[lo, hi]` range scan when contiguity is proven (for example, `hi - lo + 1 == bitmap.len()` on the resolved bitmap); multi-group filters such as `(A, active)` + `(B, active)` with an intervening `(A, inactive)` record are non-contiguous and must retain the bitmap or use a union of ranges to preserve exact filter semantics (D).
13. **Replace external-ID hash-set tombstones with dense internal-ID Roaring bitmaps.** Resolving tombstoned external IDs to internal ordinals once at write/load time avoids per-candidate ID decompression and preserves fast exact-count paths (`df - |postings ∩ tombstones|`) after live mutations (M).
14. **Use tiered `O(N_delta)` flushes instead of full-index rebuilds for incremental writes.** Flushing a small memtable into a new immutable sorted segment decouples write maintenance from total corpus size (M: 1,000-doc flush took 12.3 ms vs 424 ms full compaction on 200k docs, 34× faster).
15. **Pair `ArcSwap` with lock-free reads for hot registries and snapshots.** Readers load an immutable snapshot pointer without acquiring a `RwLock`, avoiding read-side cache-line contention under concurrent load (D).
16. **Verify compression-level trade-offs end-to-end.** Raising Zstd level past ~9 on small blocks often slows parallel builds sharply for <1% disk savings, and compressing already bit-packed integer streams hurts decode latency more than it saves on disk (M: Zstd level 11 regressed build speed for negligible disk gain; keeping positions un-Zstd PFOR-BP128 beat Zstd on both latency and total size).

## Native JS/TS bindings without native toolchain bloat

17. **Serve both Bun and Node.js from one zero-dependency `cdylib`.** Export a standard C-ABI for Bun (`bun:ffi` loaded synchronously via `createRequire`) alongside `napi_register_module_v1` for Node.js (`process.dlopen`). Resolve the ~12 Node-API C functions dynamically from the host process (`dlsym(RTLD_DEFAULT, ...)` on Unix, `GetProcAddress(GetModuleHandleA(NULL), ...)` on Windows) so the library links zero Node.js artifacts, builds identically across Linux/macOS/Windows, and still loads cleanly in Bun (M: verified on Bun 1.5 and Node 26).
18. **Use a zero-JSON TypedArray fast path for hot native calls.** Passing caller-owned `BigUint64Array`/`Float32Array` buffers into the native function (via `ptr(...)` on Bun and `napi_get_typedarray_info` on Node.js) avoids JSON serialization and per-call allocation (M: 4.5 µs p50 in Node.js vs 177–306 µs over loopback HTTP, 39×–67× faster).
