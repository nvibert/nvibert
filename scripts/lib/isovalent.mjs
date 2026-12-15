import { getText, mapPool } from './http.mjs';

const SITE = 'https://isovalent.com';

// Bump when the parsing rules change, so that every page is read again with the new rules.
export const CACHE_VERSION = 1;

// A page that can't be understood is retried on each run, then left alone until it changes.
const MAX_ATTEMPTS = 5;

// Isovalent's sitemap lists every page; only these sections can carry an author.
const SECTIONS = { 'blog/post': 'blog', briefs: 'brief', reports: 'report', books: 'book' };

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(value) {
  return String(value ?? '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&([a-z]+);/gi, (match, name) => ENTITIES[name.toLowerCase()] ?? match);
}

export function parseSitemap(xml) {
  return [...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]*)<\/lastmod>)?/g)]
    .map(([, url, lastmod]) => ({ url: url.trim(), lastmod: lastmod?.trim() ?? '' }));
}

export function sectionOf(url) {
  const path = url.replace(`${SITE}/`, '');
  const key = Object.keys(SECTIONS).find(section => path.startsWith(`${section}/`));
  return key ? SECTIONS[key] : null;
}

function jsonLd(html) {
  const blocks = [];
  for (const [, body] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      blocks.push(JSON.parse(body));
    } catch {
      // Ignore malformed blocks: the meta tags are the fallback.
    }
  }
  return blocks.flat();
}

function metaContent(html, attribute, name) {
  const match = html.match(new RegExp(`<meta ${attribute}="${name}" content="([^"]*)"`));
  return match ? decodeEntities(match[1]).trim() : '';
}

/**
 * Title, publication date and authors of a published page. `ok` is false when any of them
 * is missing, which means the page (or this parser) is not what we expect, not that the
 * page has no author.
 */
export function describePage(html) {
  const article = jsonLd(html).find(block => /Article|BlogPosting/.test(block['@type'] ?? ''));
  const authors = (article?.author ? [].concat(article.author).map(a => a.name) : [])
    .concat([...html.matchAll(/<meta name="author" content="([^"]*)"/g)].map(m => decodeEntities(m[1])))
    .map(name => String(name ?? '').trim()).filter(Boolean);
  const date = article?.datePublished ?? metaContent(html, 'property', 'article:published_time');
  const title = (article?.headline ? decodeEntities(article.headline) : metaContent(html, 'property', 'og:title')).trim();
  const page = { title, date: date ? String(date).slice(0, 10) : '', authors: [...new Set(authors)] };
  return { ...page, ok: Boolean(page.title && page.date && page.authors.length) };
}

/** Webinars and workshops linked from an author page. */
export function eventLinks(html) {
  const slugs = new Set([...html.matchAll(/\/events\/([a-z0-9][a-z0-9-]+)/g)].map(m => m[1]));
  slugs.delete('details');
  return [...slugs].sort().map(slug => `${SITE}/events/${slug}/`);
}

/** An event needs a real event date (never the publication date); `date` is empty when there is none. */
export function describeEvent(html, url) {
  const start = jsonLd(html).find(block => block['@type'] === 'Event')?.startDate;
  const slugDate = url.match(/\/events\/(\d{4}-\d{2}-\d{2})/)?.[1];
  return {
    url,
    title: describePage(html).title,
    date: start ? String(start).slice(0, 10) : slugDate ?? '',
  };
}

/** ISO week label such as "2026-W51", used to re-read pages whose sitemap entry has no lastmod. */
export function isoWeek(date) {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(day.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((day - yearStart) / 86400000 + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

const byDateDesc = (a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title);
const sorted = object => Object.fromEntries(Object.entries(object).sort(([a], [b]) => a.localeCompare(b)));

/**
 * Brings the publications and events up to date.
 *
 * `previous` is `{ content, cache }` from the last run. `content` (items and events) is what the
 * profile shows; `cache` is crawl bookkeeping. Only pages that are new, or whose sitemap `lastmod`
 * changed, are downloaded, so a normal run makes a handful of requests.
 *
 * Nothing is dropped unless the evidence is clear: a page that fails to download or can't be
 * parsed keeps its previous record and is retried, and an event stays until its page is gone.
 */
export async function syncIsovalent({
  previous, author, authorSlug, fetchText = getText, log = console, now = new Date(),
}) {
  const content = previous?.content ?? { items: [], events: [] };
  const cache = previous?.cache?.version === CACHE_VERSION
    ? previous.cache
    : { version: CACHE_VERSION, checked: {}, pending: {} };

  const sitemap = parseSitemap(await fetchText(`${SITE}/sitemap.xml`));
  if (!sitemap.length) throw new Error('Isovalent sitemap came back empty, keeping the previous data');
  const week = isoWeek(now);
  const candidates = sitemap.filter(entry => sectionOf(entry.url))
    .map(entry => ({ ...entry, stamp: entry.lastmod || `week:${week}` }));
  const known = new Map(content.items.map(item => [item.url, item]));
  const stale = candidates.filter(entry => cache.checked[entry.url] !== entry.stamp);

  const fetched = await mapPool(stale, 8, async entry => {
    try {
      return { entry, page: describePage(await fetchText(entry.url)) };
    } catch (error) {
      log.warn(`Could not read ${entry.url}: ${error.message}`);
      return { entry, page: null };
    }
  });

  const checked = {};
  const pending = {};
  const items = new Map();
  for (const { url, stamp } of candidates) {
    if (cache.checked[url] !== stamp) continue;
    checked[url] = stamp;
    if (known.has(url)) items.set(url, known.get(url));
  }
  for (const { entry, page } of fetched) {
    if (page?.ok) {
      checked[entry.url] = entry.stamp;
      if (page.authors.includes(author)) {
        items.set(entry.url, {
          url: entry.url,
          type: sectionOf(entry.url),
          title: page.title,
          date: page.date,
          authors: page.authors,
          translation: /-zh\/?$/.test(entry.url),
        });
      }
      continue;
    }
    // Downloaded but not understood, or not downloaded at all: keep what we knew and try again.
    if (known.has(entry.url)) items.set(entry.url, known.get(entry.url));
    const attempts = (cache.pending[entry.url] ?? 0) + 1;
    if (attempts >= MAX_ATTEMPTS) {
      log.warn(`Giving up on ${entry.url} until it changes (${attempts} attempts)`);
      checked[entry.url] = entry.stamp;
    } else {
      pending[entry.url] = attempts;
    }
  }

  // A sudden drop usually means the site changed how it names authors, not that posts vanished.
  if (content.items.length >= 10 && items.size < content.items.length * 0.7) {
    throw new Error(`Found ${items.size} items by ${author} (was ${content.items.length}). Check how isovalent.com lists authors before trusting this run.`);
  }

  const events = new Map(content.events.map(event => [event.url, event]));
  const listed = eventLinks(await fetchText(`${SITE}/authors/${authorSlug}/`));
  for (const url of listed) {
    try {
      const event = describeEvent(await fetchText(url), url);
      if (event.title && event.date) events.set(url, event);
      else log.warn(`Skipping ${url}: no title or event date`);
    } catch (error) {
      log.warn(`Could not read ${url}: ${error.message}`);
    }
  }
  // Events that fell off the author page stay, unless their page has been removed.
  for (const url of [...events.keys()].filter(url => !listed.includes(url))) {
    try {
      await fetchText(url);
    } catch (error) {
      if (error.status === 404) events.delete(url);
    }
  }

  log.info(`Isovalent: ${candidates.length} pages in the sitemap, ${stale.length} downloaded, ${items.size} by ${author}, ${events.size} events`);
  return {
    content: { items: [...items.values()].sort(byDateDesc), events: [...events.values()].sort(byDateDesc) },
    cache: { version: CACHE_VERSION, checked: sorted(checked), pending: sorted(pending) },
  };
}
