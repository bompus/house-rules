# What the Bun project built instead of using a library

Bun has replaced most of its C and C++ libraries with its own Rust. Read this before writing or choosing a codec, parser, allocator or lint tool, and when a JavaScript project could simply use what its Bun version already contains.

Figures come from two places. Those in the components table are Bun's own, from the linked pull request, on Bun's workloads. Those under [Measured outside Bun](#measured-outside-bun) were taken with the crates in another program, on one desktop CPU (Core Ultra 7 270K Plus). Measure yours with `hr-benchmarking` before relying on either. Complete up to commit `eb769f9e` of Bun's `main`.

## Using them outside Bun

- **Not published by Bun.** Crates on crates.io named `bun_zstd` and `bun_highway` come from another project that shares the prefix. Check the repository field of any `bun_*` crate before depending on it.
- **Use a git dependency with a pinned `rev`; a copy is rarely needed.** `bun_malloc = { git = "https://github.com/oven-sh/bun", rev = "<commit>" }` works, and Cargo finds the other `bun_*` crates by itself. The first fetch took 25 s and 928 MB with `-Zgit=shallow-deps`. Build with the nightly that `rust-toolchain.toml` names at that commit.
- **Copy the directory if you publish to crates.io,** which refuses git dependencies, or if you have to patch the code. The manifests take their version, edition, lints and dependencies from the `Cargo.toml` at the root of Bun's repository, so write those values into the copy. Record the commit, keep your changes as a patch file and script the update, so a newer version is one command.
- **Keep the notices.** The code is MIT, and parts derive from other libraries (`LICENSE.md` in Bun's repository).
- **Look at three things first:** nightly features, dependencies on other `bun_*` crates, and use of `bun_highway` (C++ kernels, see below). A crate with no `#![feature]` line can still need the nightly, through a dependency or an attribute such as `#[optimize]`, so build it before you decide. `bun_core` needs the nightly and the `build_options.rs` file below, and `bun_zlib` needs `removable_features.rs` too.
- **In a JavaScript project, upgrade Bun instead.** `node:zlib`, `Bun.zstdCompress`, `Bun.Image`, `Bun.Archive` and `fetch` use these already.

### Crates that use `bun_highway`

`bun_zstd_decoder` needs only the nightly: no generated file and no C++. `bun_zstd_encoder` needs these steps, tried at commit `f4d77ace` on Linux x86-64:

1. **Generated files.** Set `BUN_CODEGEN_DIR` to a folder with two files. Write `build_options.rs` by hand: 13 constants, listed in `scripts/build/buildOptionsRs.ts`. `SHA` has to be empty or at least 9 characters long. Generate `removable_features.rs` in a Bun checkout with `bun src/codegen/generate-removable-features.ts --root=<checkout> --codegen-path=<folder>`.
2. **C++ kernels.** Get google/highway at the commit in `scripts/build/deps/highway.ts`. With Clang, `-O3 -std=gnu++23 -DHWY_STATIC_DEFINE` and both include folders, compile `highway_zstd.cpp`, `highway_zstd_ladder.cpp` and `highway_zstd_stages.cpp` from `src/jsc/bindings/`, and `abort.cc`, `targets.cc` and `per_target.cc` from Highway's `hwy/`. This takes 8 s. The files refuse to compile without optimization.
3. **Link** the objects and the C++ standard library into your program.
4. **Do not judge the speed without the kernels.** The `test_support` feature of `bun_highway` links without them, but plain loops take their place, and the result is slower and larger than C zstd.
5. **Count the copies of the kernels.** Highway compiles each one for several generations of processors and picks one at run time. Bun builds with `-march=nehalem` and gets two for zstd, SSSE3 and AVX2. A build for any x86-64 processor adds SSE2, and the one for SSSE3 then serves only processors that have it and lack AVX2. Leaving it out made a search library 320 KB smaller (6.80 to 6.48 MB), with the same output and speed on a processor with AVX2.
   - **See them** in a binary with symbols: `nm -C <file> | grep -oE 'N_(SSE2|SSSE3|SSE4|AVX2|AVX3[A-Z_0-9]*)' | sort | uniq -c`.
   - **Change the list in the source.** `highway_zstd_ladder.cpp` and `highway_zstd_stages.cpp` undefine `HWY_DISABLED_TARGETS` and set it themselves, so `-DHWY_DISABLED_TARGETS=…` does nothing there and gives no warning. Let the build stop when the line it changes is gone, and check the size afterwards.
   - **Keep the copy for the oldest processor you support, and test it.** A new processor never runs it. In a debugger, call `hwy::SetSupportedTargetsForTest` with the bits of the old targets before the first use, run the tests, and confirm with a breakpoint which copy ran.

The checksums (`crc32`) need `highway_checksums.cpp` in the same way. `brotli`, `deflate` and `zlib` use `bun_highway` too, so the same steps should apply with their own `highway_*.cpp` files. That is inferred from their manifests, not tried. `deflate` does not depend on the two crates that read the generated files.

### From a project on stable Rust

Build a `staticlib` with a C interface on the nightly, with `panic = "abort"`. Merge its objects with `ld -r --gc-sections`, then run `objcopy` to keep only your exports global (`--keep-global-symbol`) and to remove `.eh_frame`. Link the result. The program then holds two Rust standard libraries, which adds 1.6 MB.

### Measured outside Bun

Commit `f4d77ace` against C zstd 1.6.0 and `crc32fast` 1.5, on one fast core of a Core Ultra 7 270K Plus:

| Work                                             | Bun's crate against the usual one                    |
| ------------------------------------------------ | ---------------------------------------------------- |
| zstd, whole files, no dictionary, levels 3 and 9 | 2.1 to 2.9 times as fast, about the same size        |
| zstd, 10 KB of text, trained dictionary, level 9 | 3.0 times as fast (188 against 62 MB/s), 1.2% larger |
| zstd, 10 KB of text, trained dictionary, level 3 | The same speed                                       |
| zstd, unpacking                                  | 1.5 times as fast (1,616 against 1,057 MB/s)         |
| CRC-32 (`crc32` in `bun_highway`), 5 KB          | **Slower:** 44.6 against 104 GB/s. Use `crc32fast`   |
| CRC-32, 200 bytes                                | **Slower:** 36.8 against 45.1 GB/s                   |

Benchmark a codec with many different blocks. With a few repeated ones the processor learns their branches, and C can look faster than it is.

Skip `bun_hash` for its `FxHashMap`: it wraps the `rustc-hash` crate, which you can use directly. Entries marked "Not tried" in the next table come from the crates' manifests and source.

## Components

| Component (`src/`)                      | Replaced                                      | What Bun measured                                                                                                                                                                                                                                                                                     | Outside Bun                                                                                                                       |
| --------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `malloc`                                | mimalloc                                      | Over 16 workloads, time and peak memory 4% lower; some workloads use slightly more ([#50217](https://github.com/oven-sh/bun/pull/50217))                                                                                                                                                              | Yes, on Bun's nightly. See [the allocator](#the-allocator) for stable Rust and an open soundness report. x86-64 and arm64 only    |
| `zstd`                                  | zstd 1.5.7                                    | Port: compression takes 0.82 of the time, decompression 0.83 to 0.86 ([#49205](https://github.com/oven-sh/bun/pull/49205)). The later encoder is 4.4 to 5.9 times as fast as that at level 9 on 1 and 16 KB, about 2 times at the default level ([#49603](https://github.com/oven-sh/bun/pull/49603)) | Works on the nightly; the encoder needs [setup](#crates-that-use-bun_highway). Try your data through `Bun.zstdCompressSync` first |
| `brotli`                                | google/brotli                                 | Against Bun 1.4.4: quality 11 is 2.4 to 5.3 times as fast ([#49035](https://github.com/oven-sh/bun/pull/49035)). The later encoder is 6 to 8 times as fast again at the default quality                                                                                                               | Not tried. Nightly, and probably the same setup as zstd                                                                           |
| `deflate`, `zlib`                       | libdeflate, zlib-ng                           | Compression by default 3.4 to 5.3 times as fast, decompression 1.5 to 2.2 times ([#49603](https://github.com/oven-sh/bun/pull/49603))                                                                                                                                                                 | Not tried. Nightly, and probably the same setup as zstd                                                                           |
| `jpeg`, `png`, `webp`                   | libjpeg-turbo, libspng, libwebp               | JPEG decode 15.9 to 8.1 ms ([#49024](https://github.com/oven-sh/bun/pull/49024)); WebP encode of a photo at quality 80, 88.0 to 22.7 ms ([#49034](https://github.com/oven-sh/bun/pull/49034)); PNG writes the same bytes ([#47070](https://github.com/oven-sh/bun/pull/47070))                        | Not tried. Nightly and `bun_highway`; JPEG also needs `bun_core`, PNG `bun_core` and `bun_zlib`                                   |
| `http1`                                 | picohttpparser, llhttp                        | Request and response heads of 100 bytes or more 1.1 to 2.4 times as fast ([#49033](https://github.com/oven-sh/bun/pull/49033)); llhttp's heads 1.2 to 1.8 times ([#49110](https://github.com/oven-sh/bun/pull/49110))                                                                                 | Not tried. Nightly and `bun_core`                                                                                                 |
| `hpack`                                 | ls-hpack                                      | About 0.6 of the time; a 16 MB table fills 2.5 times slower ([#49106](https://github.com/oven-sh/bun/pull/49106))                                                                                                                                                                                     | Builds on the nightly, small dependencies                                                                                         |
| JSON parser (`parsers`)                 | Bun's own                                     | A SIMD pass finds quotes and structure at over 3 GB/s, and rows replace a syntax tree. A dry-run install takes 100 ms instead of 133 ([#33032](https://github.com/oven-sh/bun/pull/33032))                                                                                                            | Copy the idea. The parser belongs to Bun's syntax tree                                                                            |
| `text_diff`                             | Earlier code                                  | Line diffs 1.2 to 3 times as fast ([#49480](https://github.com/oven-sh/bun/pull/49480))                                                                                                                                                                                                               | Not tried. Needs `bun_core`, so nightly                                                                                           |
| `histogram`                             | HdrHistogram_c                                | Correctness, not speed ([#46650](https://github.com/oven-sh/bun/pull/46650))                                                                                                                                                                                                                          | Builds on stable Rust. No dependencies, no `unsafe`                                                                               |
| `tar`                                   | libarchive                                    | Correctness; the reader takes input in any pieces ([#46638](https://github.com/oven-sh/bun/pull/46638))                                                                                                                                                                                               | Not tried. Needs `bun_core`, `bun_highway` and `bun_zlib`, so nightly                                                             |
| `sort`                                  | The standard library's sorts, copied per type | The binary is 1.1 to 1.4 MB smaller, at the same speed ([#50282](https://github.com/oven-sh/bun/pull/50282))                                                                                                                                                                                          | Builds on the nightly, no dependencies. Speed not tried. For the size of a large binary with hundreds of sorts                    |
| `icu`, `dns/client`, Windows event loop | ICU, c-ares, libuv                            | ICU constructors take 0.38 of the time ([#49369](https://github.com/oven-sh/bun/pull/49369)). The event loop is 38% slower for one TCP connection on 2 processors ([#49254](https://github.com/oven-sh/bun/pull/49254))                                                                               | No. Only the parts that Bun needs                                                                                                 |

"Slower" cases are in each pull request. Read them before using a crate: most name inputs where the old library still wins.

### The allocator

- **On stable Rust** (1.100.1), `bun_malloc` needs a small patch: remove `feature(thread_local)` from `lib.rs`, add `extern crate std;`, and turn the two `#[thread_local]` statics that Linux uses (`os/tls.rs`, `thread.rs`) into `std::thread_local!` with `const` initial values. `RUSTC_BOOTSTRAP=1` also builds it unchanged, but Rust does not support that for ordinary projects.
- **Open soundness report:** on Linux it reads memory that may be uninitialized when `calloc` reuses a large block, which is undefined behavior in Rust. The report knows of no crash or wrong result ([#51667](https://github.com/oven-sh/bun/issues/51667)). Check its state before you ship the allocator.

## Tools

| Tool                               | What it is                                                                                                                                                                                                  | Use it when                                                                                                                                                                                                                                                   |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mordant (`tools/mordant`)          | Dozens of Rust lints that need type information: values looked up twice, generic code compiled many times, padded options, lock order, invariants that the types do not enforce. It knows nothing about Bun | As an occasional report on a finished crate: `cargo +<nightly> install --locked --git https://github.com/oven-sh/bun mordant`, with the nightly its README names. Your crate can stay on stable. The crate called `mordant` on crates.io is a Markdown parser |
| `bun check`, `bun lint`, `bun fmt` | TypeScript checker, linter and formatter in Rust                                                                                                                                                            | The project already runs Bun                                                                                                                                                                                                                                  |
| `scripts/rust-miri.ts`             | Which crates run under Miri, and what is switched off for each                                                                                                                                              | You mix pure Rust with foreign calls and want Miri for the first part                                                                                                                                                                                         |
| `test/internal/source-lints`       | Small tests that search the source for one forbidden pattern each                                                                                                                                           | A rule is specific to your project and Clippy cannot say it                                                                                                                                                                                                   |

## Checking for newer ones

Go through every commit since the recorded one. A search by title or date misses some, and once the recorded commit moves, nobody looks at them again.

```bash
cd "$(mktemp -d)" && git clone --bare --filter=blob:none --single-branch https://github.com/oven-sh/bun new.git && cd new.git &&
  old=eb769f9e new=$(git rev-parse HEAD) &&
  git diff --name-status --no-renames --diff-filter=AD "$old" "$new" -- 'src/**Cargo.toml' 'tools/**Cargo.toml' 'scripts/build/deps/*' &&
  git log --format='%h %cs %s' "$old..$new" -- src tools scripts test/internal/source-lints
```

A new clone each time keeps an old one from hiding the latest commits. The first list has the crates and C or C++ libraries that came or went. Read the second in full, with no limit: two weeks can be over 300 commits. A title ends with its pull request's number, which has the measurements. Then update the tables, and replace the commit above and at the top of this page with `$new`.
