const isoDay = date => date.toISOString().slice(0, 10);

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** A calendar day (YYYY-MM-DD, in UTC) from a date, a plain day or an ISO timestamp. */
export function dayOf(value) {
  if (value instanceof Date) return isoDay(value);
  const text = String(value);
  if (DATE_ONLY.test(text)) return text;
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? text.slice(0, 10) : isoDay(parsed);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "8 Dec 2026". */
export function formatDate(day) {
  const [year, month, date] = dayOf(day).split('-').map(Number);
  return `${date} ${MONTHS[month - 1]} ${year}`;
}

/** "8–12 Feb 2027", "31 May to 4 Jun 2026" or a single date. */
export function formatRange(start, end) {
  if (!end || dayOf(end) === dayOf(start)) return formatDate(start);
  const [y1, m1, d1] = dayOf(start).split('-').map(Number);
  const [y2, m2, d2] = dayOf(end).split('-').map(Number);
  if (y1 === y2 && m1 === m2) return `${d1}–${d2} ${MONTHS[m1 - 1]} ${y1}`;
  if (y1 === y2) return `${d1} ${MONTHS[m1 - 1]} to ${d2} ${MONTHS[m2 - 1]} ${y1}`;
  return `${formatDate(start)} to ${formatDate(end)}`;
}

export const number = value => Number(value).toLocaleString('en-GB');

const fill = (template, values) => String(template ?? '').replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

const ARTICLE_TYPES = new Set(['blog', 'brief', 'report']);

/** Publications per year, split into blog posts and everything else (briefs, reports, books). */
export function publishingByYear(items, asOf) {
  const counted = items.filter(item => !item.translation && item.date);
  if (!counted.length) return [];
  const first = Math.min(...counted.map(item => Number(item.date.slice(0, 4))));
  const last = Number(dayOf(asOf).slice(0, 4));
  const years = [];
  for (let year = first; year <= last; year++) {
    const inYear = counted.filter(item => item.date.startsWith(String(year)));
    years.push({
      year,
      blog: inYear.filter(item => item.type === 'blog').length,
      other: inYear.filter(item => item.type !== 'blog').length,
    });
  }
  return years;
}

function buildTiles(config, { items, github }) {
  const articles = items.filter(item => ARTICLE_TYPES.has(item.type) && !item.translation);
  const since = articles.length ? Math.min(...articles.map(item => Number(item.date.slice(0, 4)))) : '';
  const prs = github.mergedPullRequests;
  const values = { since, articles: articles.length, repos: prs.repos.length, prs: prs.total };
  return config.tiles.map(tile => {
    const value = tile.value ?? (tile.source === 'articles' ? number(articles.length) : number(prs.total));
    return { value, label: tile.label, note: fill(tile.note, values), icon: tile.icon };
  });
}

/** The same day-of-month `months` earlier, clamped so that 31 Mar minus a month is 28 Feb, not 3 Mar. */
function monthsBefore(day, months) {
  const [year, month, date] = dayOf(day).split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 - months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(date, lastDay));
  return isoDay(target);
}

/**
 * Curated conferences plus webinars discovered on isovalent.com. `rows` is what the
 * dashboard shows, newest first: everything upcoming, recent conferences, and the latest past webinars.
 */
export function buildTimeline({ curated = [], webinars = [] }, asOf, { webinars: webinarRows = 3, monthsBack = 14 } = {}) {
  const today = dayOf(asOf);
  const cutoff = monthsBefore(today, monthsBack);
  const all = [
    ...curated.map(event => ({ ...event, kind: 'conference' })),
    ...webinars.map(event => ({ date: event.date, title: event.title, detail: 'Isovalent webinar', url: event.url, kind: 'webinar' })),
  ].map(event => ({
    ...event,
    date: dayOf(event.date),
    endDate: event.endDate ? dayOf(event.endDate) : undefined,
    upcoming: dayOf(event.endDate ?? event.date) >= today,
  }));
  const newestFirst = (a, b) => b.date.localeCompare(a.date);
  const upcoming = all.filter(event => event.upcoming).sort((a, b) => a.date.localeCompare(b.date));
  const past = all.filter(event => !event.upcoming).sort(newestFirst);
  const conferences = all.filter(event => event.kind === 'conference' && (event.upcoming || event.date >= cutoff));
  const shownWebinars = [
    ...upcoming.filter(event => event.kind === 'webinar'),
    ...past.filter(event => event.kind === 'webinar').slice(0, webinarRows),
  ];
  return { upcoming, past, rows: [...conferences, ...shownWebinars].sort(newestFirst) };
}

export function buildModel({ config, highlights, snapshot, isovalent, asOf = new Date() }) {
  const day = dayOf(asOf);
  const items = isovalent.items;
  const github = snapshot.github;
  const articles = items.filter(item => ARTICLE_TYPES.has(item.type) && !item.translation);
  return {
    asOf: day,
    updated: dayOf(snapshot.generatedAt),
    profile: {
      login: config.login,
      name: config.name,
      tagline: config.tagline,
      role: config.role,
      company: config.company,
      location: config.location,
    },
    author: config.isovalent.author,
    topics: config.topics,
    links: config.links,
    tiles: buildTiles(config, { items, github }),
    publishing: publishingByYear(items, day),
    articleCount: articles.length,
    publications: items,
    openSource: {
      total: github.mergedPullRequests.total,
      repos: github.mergedPullRequests.repos,
      contributions: github.contributions,
      pinned: github.pinned,
    },
    featured: highlights.featured ?? [],
    timeline: buildTimeline({ curated: highlights.events, webinars: isovalent.events }, day, config.timeline),
    credentials: highlights.credentials ?? [],
    highlights,
  };
}
