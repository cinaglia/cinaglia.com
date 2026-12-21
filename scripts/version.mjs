#!/usr/bin/env node
// Stamps the deployed commit and the build time between the version markers
// in site/index.html: a commit icon in the footer that links to the commit
// and slides out its short SHA and the build time on hover. The build time is
// the one that matters: a rebuild of the same commit still refreshes the
// contribution graph. Cloudflare Pages gives the commit in
// CF_PAGES_COMMIT_SHA; local builds ask git. Without either, the page is left
// as is and the icon stays hidden.
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';

const REPO_URL = 'https://github.com/cinaglia/cinaglia.com';
const PAGE = new URL('../site/index.html', import.meta.url);
const START_MARKER = '<!-- version:start -->';
const END_MARKER = '<!-- version:end -->';
const SHORT_SHA = 7;

const built = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
  timeZone: 'America/New_York',
});

// A commit: a node on a line, drawn in the text color.
const ICON = [
  '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">',
  '<circle cx="8" cy="8" r="2.75" />',
  '<path d="M1 8h4.25M10.75 8H15" />',
  '</svg>',
].join('');

function commitSha() {
  if (process.env.CF_PAGES_COMMIT_SHA) return process.env.CF_PAGES_COMMIT_SHA;
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

function render(sha, now) {
  const short = sha.slice(0, SHORT_SHA);
  const date = built.format(now);
  return [
    `<a href="${REPO_URL}/commit/${sha}" aria-label="Version ${short}, built ${date}">`,
    ICON,
    `<span>${short} · <time datetime="${now.toISOString()}">${date}</time></span>`,
    '</a>',
  ].join('');
}

async function main() {
  const sha = commitSha();
  if (!/^[0-9a-f]{40}$/.test(sha ?? '')) {
    console.warn('Could not find the commit SHA, leaving the version out');
    return;
  }

  const page = await readFile(PAGE, 'utf8');
  const start = page.indexOf(START_MARKER);
  const end = page.indexOf(END_MARKER);
  if (start === -1 || end < start) throw new Error(`version markers not found in ${PAGE.pathname}`);

  const updated = `${page.slice(0, start + START_MARKER.length)}${render(sha, new Date())}${page.slice(end)}`;
  await writeFile(PAGE, updated);
}

await main();
