#!/usr/bin/env node
// Renders the GitHub contribution calendar for the last few years as inline
// SVGs between the contributions markers in site/index.html. Without a token,
// or when the API call fails, the page is left as is so a deploy never ships
// an empty graph.
import { readFile, writeFile } from 'node:fs/promises';

const LOGIN = 'cinaglia';
const PAGE = new URL('../site/index.html', import.meta.url);
const START_MARKER = '<!-- contributions:start -->';
const END_MARKER = '<!-- contributions:end -->';

// The year switcher in index.html has CSS rules for up to five years.
const YEARS = 5;

const CELL = 10;
const GAP = 3;
const PITCH = CELL + GAP;
const LABEL_HEIGHT = 16;
const DAYS_PER_WEEK = 7;
const MIN_WEEKS_BETWEEN_LABELS = 3;

const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const number = new Intl.NumberFormat('en-US');
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function yearRanges(now) {
  const current = now.getUTCFullYear();
  return Array.from({ length: YEARS }, (_, i) => {
    const year = current - i;
    const from = new Date(Date.UTC(year, 0, 1));
    const to = i === 0 ? now : new Date(Date.UTC(year, 11, 31, 23, 59, 59));
    return { year, from, to };
  });
}

function buildQuery(ranges) {
  const collections = ranges
    .map((r) => `y${r.year}: contributionsCollection(from: "${r.from.toISOString()}", to: "${r.to.toISOString()}") { ...calendar }`)
    .join('\n    ');
  return `query ($login: String!) {
  user(login: $login) {
    ${collections}
  }
}
fragment calendar on ContributionsCollection {
  restrictedContributionsCount
  contributionCalendar {
    totalContributions
    weeks { contributionDays { date weekday contributionCount contributionLevel } }
  }
}`;
}

async function fetchContributions(token, ranges) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: buildQuery(ranges), variables: { login: LOGIN } }),
  });
  if (!res.ok) throw new Error(`GitHub API returned ${res.status}`);
  const body = await res.json();
  if (body.errors) throw new Error(body.errors.map((e) => e.message).join('; '));
  return ranges.map(({ year }) => ({ year, ...body.data.user[`y${year}`] }));
}

function contributions(n) {
  return `${number.format(n)} ${n === 1 ? 'contribution' : 'contributions'}`;
}

function monthLabels(weeks, totalWeeks) {
  const starts = [];
  weeks.forEach((week, x) => {
    const month = new Date(week.contributionDays[0].date).getUTCMonth();
    if (starts.at(-1)?.month !== month) starts.push({ x, month });
  });
  return starts
    .filter((s, i) => (starts[i + 1]?.x ?? totalWeeks) - s.x >= MIN_WEEKS_BETWEEN_LABELS)
    .map((s) => `<text x="${s.x * PITCH}" y="10">${MONTHS[s.month]}</text>`);
}

function cells(weeks) {
  return weeks.flatMap((week, x) =>
    week.contributionDays.map((d) => {
      const level = LEVELS[d.contributionLevel] ?? 0;
      const title = `${contributions(d.contributionCount)} on ${day.format(new Date(d.date))}`;
      return `<rect class="l${level}" x="${x * PITCH}" y="${LABEL_HEIGHT + d.weekday * PITCH}" width="${CELL}" height="${CELL}" rx="2"><title>${title}</title></rect>`;
    }),
  );
}

function renderYear({ year, restrictedContributionsCount, contributionCalendar: { totalContributions, weeks } }, totalWeeks) {
  const width = totalWeeks * PITCH - GAP;
  const height = LABEL_HEIGHT + DAYS_PER_WEEK * PITCH - GAP;
  const summary = `${contributions(totalContributions)} in ${year}`;
  const caption = restrictedContributionsCount > 0
    ? `${summary}, ${number.format(restrictedContributionsCount)} of them in private repositories.`
    : `${summary}.`;
  return {
    graph: [
      '<figure>',
      `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${summary} on GitHub">`,
      ...monthLabels(weeks, totalWeeks),
      ...cells(weeks),
      '</svg>',
      '</figure>',
    ],
    caption: `<p>${caption}</p>`,
  };
}

function render(years) {
  const totalWeeks = Math.max(...years.map((y) => y.contributionCalendar.weeks.length));
  const switcher = years.flatMap(({ year }, i) => [
    `<input type="radio" name="contributions-year" id="contributions-${year}" class="visually-hidden"${i === 0 ? ' checked' : ''} />`,
    `<label for="contributions-${year}">${year}</label>`,
  ]);
  const rendered = years.map((y) => renderYear(y, totalWeeks));
  return [
    '<div class="contributions">',
    ...switcher,
    ...rendered.flatMap((r) => r.graph),
    ...rendered.map((r) => r.caption),
    '</div>',
  ].join('\n');
}

async function main() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    console.warn('GITHUB_TOKEN is not set, keeping the existing graph');
    return;
  }

  let years;
  try {
    years = await fetchContributions(token, yearRanges(new Date()));
  } catch (err) {
    console.warn(`Could not fetch contributions, keeping the existing graph: ${err.message}`);
    return;
  }

  const page = await readFile(PAGE, 'utf8');
  const start = page.indexOf(START_MARKER);
  const end = page.indexOf(END_MARKER);
  if (start === -1 || end < start) throw new Error(`contributions markers not found in ${PAGE.pathname}`);

  const updated = `${page.slice(0, start + START_MARKER.length)}\n${render(years)}\n${page.slice(end)}`;
  await writeFile(PAGE, updated);
}

await main();
