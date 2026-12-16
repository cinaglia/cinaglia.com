<h2>
  <img alt="Victor Cinaglia" src="https://www.cinaglia.com/favicon.svg" width="14" />
  <span>cinaglia.com</span>
</h2>

Source for my [personal website](https://www.cinaglia.com). It is a single static HTML page with no dependencies, deployed on [Cloudflare Pages](https://pages.cloudflare.com/).

## Layout

- `site/` is what gets published: `index.html`, the favicon, and the bundled Raleway font (with its license, `fonts/OFL.txt`).
- `scripts/contributions.mjs` renders the GitHub activity graph into `site/index.html`, between the `contributions:start` and `contributions:end` markers.

## Development

Serve the `site/` directory with any static file server:

```sh
python3 -m http.server -d site 8000
```

To refresh the GitHub activity graph locally (Node 22):

```sh
node scripts/contributions.mjs
```

The script reads the public contribution calendar from the GitHub profile, so it needs no token. If the calendar can't be fetched or parsed, it leaves the page unchanged.

## Deployment

Cloudflare Pages builds every push to `master` with:

- Build command: `node scripts/contributions.mjs`
- Build output directory: `site`
