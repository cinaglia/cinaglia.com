<h2>
  <img alt="Victor Cinaglia" src="https://www.cinaglia.com/favicon.svg" width="14" />
  <span>cinaglia.com</span>
</h2>

Source for my [personal website](https://www.cinaglia.com). It is a single static HTML page with no dependencies, deployed on [Cloudflare Pages](https://pages.cloudflare.com/).

## Layout

- `site/` is what gets published: `index.html`, the favicon, the bundled Raleway font (with its license, `fonts/OFL.txt`), `card.txt` and `.well-known/security.txt`. Renew the `Expires` date in `security.txt` before it passes.
- `functions/index.js` is a Cloudflare Pages Function that serves `card.txt` instead of the page to command-line clients, so `curl -L cinaglia.com` prints a text card.
- `scripts/contributions.mjs` renders the GitHub activity graph into `site/index.html`, between the `contributions:start` and `contributions:end` markers.
- `scripts/version.mjs` stamps the deployed commit into the footer, between the `version:start` and `version:end` markers, with the build time on hover. It reads `CF_PAGES_COMMIT_SHA` on Cloudflare and falls back to `git` locally; without either, the version line stays hidden.
- `scripts/build.mjs` runs both, in order.

## Development

Serve the `site/` directory with any static file server:

```sh
python3 -m http.server -d site 8000
```

To refresh the GitHub activity graph and the version locally (Node 22):

```sh
node scripts/build.mjs
```

The graph script reads the public contribution calendar from the GitHub profile, so it needs no token. If the calendar can't be fetched or parsed, it leaves the page unchanged.

## Deployment

Cloudflare Pages builds every push to `master` with:

- Build command: `node scripts/build.mjs`
- Build output directory: `site`
