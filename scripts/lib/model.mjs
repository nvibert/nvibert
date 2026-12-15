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

/** "Dec 2026". */
export function formatMonth(day) {
  const [year, month] = dayOf(day).split('-').map(Number);
  return `${MONTHS[month - 1]} ${year}`;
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

const newestFirst = (a, b) => b.date.localeCompare(a.date);

/** Dated entries from the highlights file, with dates normalised, newest first. */
const dated = entries => (entries ?? []).map(entry => ({ ...entry, date: dayOf(entry.date) })).sort(newestFirst);

/**
 * Publications per year, split into blog posts and everything else (briefs, reports, books).
 * `extraArticles` are articles published elsewhere; they count as blog posts.
 */
export function publishingByYear(items, asOf, extraArticles = []) {
  const counted = [
    ...items.filter(item => !item.translation && item.date),
    ...extraArticles.map(article => ({ date: dayOf(article.date), type: 'blog' })),
  ];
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

/** The entries shown on the dashboard: the featured ones (or, if none are marked, the newest), newest first. */
export function selectElsewhere(entries, rows) {
  const all = dated(entries);
  const featured = all.filter(entry => entry.featured);
  return (featured.length ? featured : all).slice(0, rows);
}

/**
 * Cross-references the Cilium Weekly episode list with the videos listed by hand: a video that names an
 * episode (`weekly: 27`) becomes that episode's "also on YouTube" link instead of a separate entry.
 * Episodes in `brokenLinks` (posts that have been removed) are listed without a link.
 */
export function buildVideos(highlightVideos, weekly, { brokenLinks = [] } = {}) {
  const broken = new Set(brokenLinks.map(Number));
  const videos = dated(highlightVideos);
  const byEpisode = new Map(videos.filter(video => video.weekly).map(video => [Number(video.weekly), video]));
  const episodes = (weekly?.episodes ?? []).map(entry => ({
    ...entry,
    date: dayOf(entry.date),
    url: broken.has(entry.episode) ? undefined : entry.url,
    youtube: byEpisode.get(entry.episode)?.url,
  })).sort((a, b) => b.episode - a.episode);
  const known = new Set(episodes.map(entry => entry.episode));
  const other = videos.filter(video => !(video.weekly && known.has(Number(video.weekly))));
  return { weekly: episodes, other, total: episodes.length + other.length, repo: weekly?.repo ?? '' };
}

function buildCounts({ items, github, labs, externalArticles, videos }) {
  const articles = items.filter(item => ARTICLE_TYPES.has(item.type) && !item.translation);
  const years = [...articles, ...externalArticles].map(item => Number(item.date.slice(0, 4)));
  const prs = github.mergedPullRequests;
  return {
    since: years.length ? Math.min(...years) : '',
    articles: articles.length + externalArticles.length,
    repos: prs.repos.length,
    prs: prs.total,
    labs: labs.length,
    videos: videos.total,
    weekly: videos.weekly.length,
  };
}

function buildTiles(config, counts) {
  const computed = { articles: counts.articles, mergedPullRequests: counts.prs, labs: counts.labs, videos: counts.videos };
  return config.tiles.map(tile => {
    if (tile.source && !(tile.source in computed)) throw new Error(`Unknown tile source "${tile.source}" in config/profile.yml`);
    return { value: tile.value ?? number(computed[tile.source]), label: tile.label, note: fill(tile.note, counts), icon: tile.icon };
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
  const upcoming = all.filter(event => event.upcoming).sort((a, b) => a.date.localeCompare(b.date));
  const past = all.filter(event => !event.upcoming).sort(newestFirst);
  const conferences = all.filter(event => event.kind === 'conference' && (event.upcoming || event.date >= cutoff));
  const shownWebinars = [
    ...upcoming.filter(event => event.kind === 'webinar'),
    ...past.filter(event => event.kind === 'webinar').slice(0, webinarRows),
  ];
  return { upcoming, past, rows: [...conferences, ...shownWebinars].sort(newestFirst) };
}

export function buildModel({ config, highlights, snapshot, isovalent, weekly = { repo: '', episodes: [] }, asOf = new Date() }) {
  const day = dayOf(asOf);
  const items = isovalent.items;
  const github = snapshot.github;
  const articles = items.filter(item => ARTICLE_TYPES.has(item.type) && !item.translation);
  const elsewhere = dated(highlights.elsewhere);
  const externalArticles = elsewhere.filter(entry => entry.kind === 'article');
  const labs = dated(highlights.labs);
  const videos = buildVideos(highlights.videos, weekly, { brokenLinks: config.weekly?.brokenLinks });
  const counts = buildCounts({ items, github, labs, externalArticles, videos });

  // Webinars: the recent ones found on isovalent.com plus older ones listed by hand, without duplicates.
  const webinars = [...isovalent.events, ...dated(highlights.webinars)]
    .filter((event, index, all) => all.findIndex(other => other.url === event.url) === index);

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
    counts,
    tiles: buildTiles(config, counts),
    publishing: publishingByYear(items, day, externalArticles),
    articleCount: articles.length + externalArticles.length,
    publications: items,
    openSource: {
      total: github.mergedPullRequests.total,
      repos: github.mergedPullRequests.repos,
      contributions: github.contributions,
      pinned: github.pinned,
    },
    featured: (highlights.featured ?? []).map(item => ({ ...item, meta: fill(item.meta, counts) })),
    featuredRows: { desktop: config.featured?.rows ?? 9, compact: config.featured?.mobileRows ?? 6 },
    elsewhere: {
      all: elsewhere,
      shown: selectElsewhere(highlights.elsewhere, config.elsewhere?.rows ?? 6),
      shownCompact: selectElsewhere(highlights.elsewhere, config.elsewhere?.mobileRows ?? 4),
    },
    labs,
    videos,
    timeline: buildTimeline({ curated: highlights.events, webinars }, day, config.timeline),
    credentials: highlights.credentials ?? [],
    highlights,
  };
}
