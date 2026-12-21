#!/usr/bin/env node
// The Cloudflare Pages build: renders the contribution graph, then stamps the
// version. Both rewrite site/index.html, so they run one after the other.
await import('./contributions.mjs');
await import('./version.mjs');
