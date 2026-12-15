import { fetchWithRetry } from './http.mjs';

// Cilium Weekly is a series of short feature videos I post on LinkedIn. The episode list lives
// in the README of github.com/nvibert/cilium-weekly, so that README is the source of truth here:
// add an episode there and it shows up on the profile the next morning.

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

const LINKEDIN = /(^|\.)linkedin\.com$|^lnkd\.in$/;

/**
 * LinkedIn adds tracking parameters when you press "share" (including one that identifies the
 * person who shared). The posts work without them, so they are dropped. Other sites keep their
 * query strings, which can matter (the Cisco Live session link needs its search term).
 */
export function cleanLink(url) {
  try {
    const parsed = new URL(url);
    if (LINKEDIN.test(parsed.hostname)) {
      parsed.search = '';
      parsed.hash = '';
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

/** "August 2025" becomes "2025-08-01"; anything else gives null. */
export function parseMonth(text) {
  const [name, year] = String(text).trim().toLowerCase().split(/\s+/);
  const month = MONTHS.indexOf(name) + 1;
  return month && /^\d{4}$/.test(year) ? `${year}-${String(month).padStart(2, '0')}-01` : null;
}

const cleanTitle = text => String(text)
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/^["“”]+|["“”]+$/g, '')
  .replace(/\s+/g, ' ')
  .trim();

/**
 * Reads the episode table of the Cilium Weekly README:
 *   | Episode | Month | Title | LinkedIn Link | Category |
 * Rows without a number, a month and a link are skipped. Newest episode first.
 */
export function parseWeekly(markdown, { log = console } = {}) {
  const episodes = new Map();
  for (const line of String(markdown).split('\n')) {
    if (!line.trimStart().startsWith('|')) continue;
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
    if (cells.length < 5 || !/^\d+$/.test(cells[0])) continue;
    const [number, month, title, link, category] = cells;
    const url = link.match(/\]\((https?:\/\/[^)\s]+)\)/)?.[1];
    const date = parseMonth(month);
    if (!url || !date) {
      log.warn(`Cilium Weekly episode ${number} skipped: ${url ? `unreadable month "${month}"` : 'no link'}`);
      continue;
    }
    if (!episodes.has(Number(number))) {
      episodes.set(Number(number), { episode: Number(number), date, title: cleanTitle(title), url: cleanLink(url), category });
    }
  }
  return [...episodes.values()].sort((a, b) => b.episode - a.episode);
}

/** The README of a public repository, as text. */
export async function fetchReadme(repo, { token, fetchImpl = fetchWithRetry } = {}) {
  const response = await fetchImpl(`https://api.github.com/repos/${repo}/readme`, {
    headers: {
      accept: 'application/vnd.github.raw+json',
      'x-github-api-version': '2022-11-28',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  });
  return response.text();
}

/** Refuses to replace a long episode list with a much shorter one (a changed table layout, not deleted episodes). */
export function assertNoSuddenLoss(previous, next) {
  if (previous && previous.length >= 10 && next.length < previous.length * 0.7) {
    throw new Error(`Found ${next.length} Cilium Weekly episodes (was ${previous.length}). Check the table in the repository's README before trusting this run.`);
  }
}

export async function fetchWeekly({ repo }, options) {
  const episodes = parseWeekly(await fetchReadme(repo, options), options);
  if (!episodes.length) throw new Error(`No Cilium Weekly episodes found in ${repo}'s README`);
  return { repo, episodes };
}
