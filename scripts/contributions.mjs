#!/usr/bin/env node
// Renders the GitHub contribution calendar for the last few years as inline
// SVGs between the contributions markers in site/index.html. The data comes
// from the public calendar on the GitHub profile, the only source that counts
// private contributions without a token that can read private repositories.
// Its markup is undocumented, so when it can't be fetched or parsed the page
// is left as is and a deploy never ships an empty graph.
import { readFile, writeFile } from 'node:fs/promises';

const LOGIN = 'cinaglia';
const CALENDAR_URL = `https://github.com/users/${LOGIN}/contributions`;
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
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MIN_WEEKS_BETWEEN_LABELS = 3;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Each day is a <td data-date data-level> cell, and its count is only in the
// text of the <tool-tip> that points at the cell's id.
const DAY_CELL = /<td\b[^>]*\bdata-date="(\d{4}-\d{2}-\d{2})"[^>]*>/g;
const TOOLTIP = /<tool-tip\b[^>]*\bfor="(contribution-day-component-[\d-]+)"[^>]*>([^<]*)<\/tool-tip>/g;
const TOOLTIP_COUNT = /^(No|[\d,]+) contributions? on /;

const number = new Intl.NumberFormat('en-US');
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function parseCount(text) {
  const match = TOOLTIP_COUNT.exec(text.trim());
  if (!match) throw new Error(`unexpected tooltip text: ${text}`);
  return match[1] === 'No' ? 0 : Number(match[1].replaceAll(',', ''));
}

function parseCalendar(html) {
  const counts = new Map([...html.matchAll(TOOLTIP)].map(([, id, text]) => [id, parseCount(text)]));
  return [...html.matchAll(DAY_CELL)].map(([cell, date]) => {
    const id = cell.match(/\bid="([^"]+)"/)?.[1];
    const level = Number(cell.match(/\bdata-level="([0-4])"/)?.[1]);
    if (!counts.has(id) || Number.isNaN(level)) throw new Error(`could not read the calendar cell for ${date}`);
    return { date, count: counts.get(id), level };
  });
}

function toWeeks(days) {
  const weeks = [];
  for (const d of days) {
    const date = new Date(d.date);
    const jan1 = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    const week = Math.floor(((date - jan1) / MS_PER_DAY + jan1.getUTCDay()) / DAYS_PER_WEEK);
    (weeks[week] ??= []).push({ ...d, weekday: date.getUTCDay() });
  }
  return weeks;
}

async function fetchYear(year, today) {
  const url = new URL(CALENDAR_URL);
  url.searchParams.set('from', `${year}-01-01`);
  url.searchParams.set('to', `${year}-12-31`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  const days = parseCalendar(await res.text()).filter((d) => d.date.startsWith(`${year}-`) && d.date <= today);
  if (days.length === 0) throw new Error(`no calendar days found for ${year}`);
  return { year, total: days.reduce((sum, d) => sum + d.count, 0), weeks: toWeeks(days) };
}

function fetchContributions(now) {
  const today = now.toISOString().slice(0, 10);
  const current = now.getUTCFullYear();
  return Promise.all(Array.from({ length: YEARS }, (_, i) => fetchYear(current - i, today)));
}

function contributions(n) {
  return `${number.format(n)} ${n === 1 ? 'contribution' : 'contributions'}`;
}

function monthLabels(weeks, totalWeeks) {
  const starts = [];
  weeks.forEach((week, x) => {
    const month = new Date(week[0].date).getUTCMonth();
    if (starts.at(-1)?.month !== month) starts.push({ x, month });
  });
  return starts
    .filter((s, i) => (starts[i + 1]?.x ?? totalWeeks) - s.x >= MIN_WEEKS_BETWEEN_LABELS)
    .map((s) => `<text x="${s.x * PITCH}" y="10">${MONTHS[s.month]}</text>`);
}

function cells(weeks) {
  return weeks.flatMap((week, x) =>
    week.map((d) => {
      const title = `${contributions(d.count)} on ${day.format(new Date(d.date))}`;
      return `<rect class="l${d.level}" x="${x * PITCH}" y="${LABEL_HEIGHT + d.weekday * PITCH}" width="${CELL}" height="${CELL}" rx="2"><title>${title}</title></rect>`;
    }),
  );
}

function renderYear({ year, total, weeks }, totalWeeks) {
  const width = totalWeeks * PITCH - GAP;
  const height = LABEL_HEIGHT + DAYS_PER_WEEK * PITCH - GAP;
  const summary = `${contributions(total)} in ${year}`;
  return {
    graph: [
      '<figure>',
      `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${summary} on GitHub">`,
      ...monthLabels(weeks, totalWeeks),
      ...cells(weeks),
      '</svg>',
      '</figure>',
    ],
    caption: `<p>${summary}.</p>`,
  };
}

function render(years) {
  const totalWeeks = Math.max(...years.map((y) => y.weeks.length));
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
  let years;
  try {
    years = await fetchContributions(new Date());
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
