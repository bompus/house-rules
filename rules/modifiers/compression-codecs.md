---
description: Prefer zstd, then brotli, then gzip for data you write, with browser negotiation and gzip where another tool must read the file; levels and measurements are in a reference.
after: Implementation economy
reference: ../references/compression-codecs.md
---

## Compression codecs

For data a project writes itself, prefer zstd, then brotli, then gzip: the first every writer and reader supports. Leave existing data alone unless asked. Before choosing or changing a codec or level, or implementing or changing HTTP negotiation, read [the compression reference](../references/compression-codecs.md).
