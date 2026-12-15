import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CACHE_VERSION, decodeEntities, describeEvent, describePage, eventLinks, isoWeek, parseSitemap, sectionOf, syncIsovalent,
} from '../scripts/lib/isovalent.mjs';

const quiet = { info() {}, warn() {} };
const NOW = new Date('2026-12-15T12:00:00Z');

const page = ({ headline = 'Title', date = '2026-01-01', authors = ['Nico Vibert'] }) => `<html><head>
<script type="application/ld+json">${JSON.stringify({ '@type': 'BlogPosting', headline, datePublished: date, author: authors.map(name => ({ '@type': 'Person', name })) })}</script>
${authors.map(name => `<meta name="author" content="${name}"/>`).join('')}
</head></html>`;

test('decodes entities in titles', () => {
  assert.equal(decodeEntities('Isovalent &amp; Cisco ACI: &quot;Better&quot; Together &#x27;26 &#8217;'), 'Isovalent & Cisco ACI: "Better" Together \'26 ’');
});

test('reads a sitemap and classifies sections', () => {
  const entries = parseSitemap(`<urlset><url><loc>https://isovalent.com/blog/post/a/</loc><lastmod>2026-01-02T00:00:00.000Z</lastmod></url>
    <url><loc>https://isovalent.com/videos/b/</loc></url></urlset>`);
  assert.deepEqual(entries, [
    { url: 'https://isovalent.com/blog/post/a/', lastmod: '2026-01-02T00:00:00.000Z' },
    { url: 'https://isovalent.com/videos/b/', lastmod: '' },
  ]);
  assert.equal(sectionOf(entries[0].url), 'blog');
  assert.equal(sectionOf('https://isovalent.com/briefs/x/'), 'brief');
  assert.equal(sectionOf(entries[1].url), null);
});

test('describes a page from JSON-LD, with trimmed titles and de-duplicated authors', () => {
  const info = describePage(page({ headline: 'Cilium 1.20 ', date: '2026-07-30T10:00:00.000Z', authors: ['Nico Vibert', 'Donia Chaiehloudj'] }));
  assert.deepEqual(info, { title: 'Cilium 1.20', date: '2026-07-30', authors: ['Nico Vibert', 'Donia Chaiehloudj'], ok: true });
});

test('a page missing its title, date or authors is not "ok"', () => {
  assert.equal(describePage('<html><body>Just a moment...</body></html>').ok, false);
  assert.equal(describePage(page({ authors: [] })).ok, false);
  assert.equal(describePage(page({ headline: '' })).ok, false);
});

test('finds events on an author page and only accepts real event dates', () => {
  const html = '<a href="/events/2026-04-09-bookcircle/">x</a><a href="/events/details">y</a><a href="/events/mcp-workshop/">z</a>';
  assert.deepEqual(eventLinks(html), [
    'https://isovalent.com/events/2026-04-09-bookcircle/',
    'https://isovalent.com/events/mcp-workshop/',
  ]);
  const withStart = `<script type="application/ld+json">${JSON.stringify({ '@type': 'Event', startDate: '2026-10-15T00:00:00.000Z' })}</script>`;
  assert.equal(describeEvent(withStart, 'https://isovalent.com/events/mcp-workshop/').date, '2026-10-15');
  assert.equal(describeEvent('<html></html>', 'https://isovalent.com/events/2025-09-16-declutter/').date, '2025-09-16');
  assert.equal(describeEvent(page({ date: '2026-01-01' }), 'https://isovalent.com/events/no-date/').date, '', 'the publication date is never used');
});

test('labels ISO weeks', () => {
  assert.equal(isoWeek(new Date('2026-12-15T12:00:00Z')), '2026-W51');
  assert.equal(isoWeek(new Date('2027-01-01T12:00:00Z')), '2026-W53');
  assert.equal(isoWeek(new Date('2026-01-01T12:00:00Z')), '2026-W01');
});

/** A fake isovalent.com. `pages` maps a path to { lastmod, html }; set `html: null` to make it fail with a 503. */
function fakeSite(pages, { listedEvents = ['2026-12-01-live'], eventPages = {} } = {}) {
  const requests = [];
  const fetchText = async url => {
    requests.push(url);
    if (url.endsWith('/sitemap.xml')) {
      return `<urlset>${Object.entries(pages).map(([path, { lastmod }]) => `<url><loc>https://isovalent.com/${path}</loc>${lastmod === undefined ? '' : `<lastmod>${lastmod}</lastmod>`}</url>`).join('')}</urlset>`;
    }
    if (url.includes('/authors/')) return listedEvents.map(slug => `<a href="/events/${slug}/">e</a>`).join('');
    if (url.includes('/events/')) {
      const slug = url.split('/events/')[1].replace('/', '');
      if (eventPages[slug] === 404) throw Object.assign(new Error('404 Not Found'), { status: 404 });
      return eventPages[slug] ?? page({ headline: 'Event' });
    }
    const entry = pages[url.replace('https://isovalent.com/', '')];
    if (!entry || entry.html === null) throw Object.assign(new Error('503'), { status: 503 });
    return entry.html;
  };
  return { fetchText, requests };
}

const options = { author: 'Nico Vibert', authorSlug: 'nico-vibert', log: quiet, now: NOW };

test('keeps only content written by the author, and downloads each page once', async () => {
  const site = fakeSite({
    'blog/post/mine/': { lastmod: '1', html: page({ headline: 'Mine', date: '2026-01-01' }) },
    'blog/post/theirs/': { lastmod: '1', html: page({ headline: 'Theirs', date: '2026-01-02', authors: ['Someone Else'] }) },
    'books/zh-book-zh/': { lastmod: '1', html: page({ headline: 'Translated', date: '2026-01-03' }) },
  });
  const first = await syncIsovalent({ ...options, fetchText: site.fetchText });
  assert.deepEqual(first.content.items.map(item => item.title), ['Translated', 'Mine']);
  assert.equal(first.content.items[0].translation, true);
  assert.equal(first.content.events.length, 1);
  assert.equal(first.cache.version, CACHE_VERSION);

  site.requests.length = 0;
  const second = await syncIsovalent({ ...options, previous: first, fetchText: site.fetchText });
  assert.deepEqual(second.content, first.content);
  assert.deepEqual(second.cache, first.cache);
  assert.ok(!site.requests.some(url => url.includes('/blog/post/')), 'unchanged pages are not downloaded again');
});

test('re-reads a page when its lastmod changes and drops items that lose the author', async () => {
  const pages = { 'blog/post/mine/': { lastmod: '1', html: page({ headline: 'Mine' }) } };
  const first = await syncIsovalent({ ...options, fetchText: fakeSite(pages).fetchText });
  pages['blog/post/mine/'] = { lastmod: '2', html: page({ headline: 'Mine, edited' }) };
  const edited = await syncIsovalent({ ...options, previous: first, fetchText: fakeSite(pages).fetchText });
  assert.equal(edited.content.items[0].title, 'Mine, edited');
  pages['blog/post/mine/'] = { lastmod: '3', html: page({ authors: ['Someone Else'] }) };
  const removed = await syncIsovalent({ ...options, previous: edited, fetchText: fakeSite(pages).fetchText });
  assert.equal(removed.content.items.length, 0);
});

test('a page that fails to download keeps its record and is retried', async () => {
  const pages = { 'blog/post/mine/': { lastmod: '1', html: page({ headline: 'Mine' }) } };
  const first = await syncIsovalent({ ...options, fetchText: fakeSite(pages).fetchText });
  pages['blog/post/mine/'] = { lastmod: '2', html: null };
  const failed = await syncIsovalent({ ...options, previous: first, fetchText: fakeSite(pages).fetchText });
  assert.equal(failed.content.items[0].title, 'Mine');
  assert.equal(failed.cache.pending['https://isovalent.com/blog/post/mine/'], 1);
  assert.equal(failed.cache.checked['https://isovalent.com/blog/post/mine/'], undefined, 'not marked as read');
});

test('a page that downloads but cannot be understood keeps its record, retries, then gives up quietly', async () => {
  const pages = { 'blog/post/mine/': { lastmod: '1', html: page({ headline: 'Mine' }) } };
  let state = await syncIsovalent({ ...options, fetchText: fakeSite(pages).fetchText });
  pages['blog/post/mine/'] = { lastmod: '2', html: '<html>Just a moment...</html>' };
  for (let attempt = 1; attempt <= 4; attempt++) {
    state = await syncIsovalent({ ...options, previous: state, fetchText: fakeSite(pages).fetchText });
    assert.equal(state.content.items[0].title, 'Mine', `attempt ${attempt} keeps the old record`);
    assert.equal(state.cache.pending['https://isovalent.com/blog/post/mine/'], attempt);
  }
  state = await syncIsovalent({ ...options, previous: state, fetchText: fakeSite(pages).fetchText });
  assert.equal(state.content.items[0].title, 'Mine');
  assert.equal(state.cache.checked['https://isovalent.com/blog/post/mine/'], '2', 'stops retrying until the page changes');
  assert.deepEqual(state.cache.pending, {});
});

test('a new page that cannot be understood is retried rather than forgotten', async () => {
  const pages = { 'blog/post/new/': { lastmod: '1', html: '<html>challenge</html>' } };
  const first = await syncIsovalent({ ...options, fetchText: fakeSite(pages).fetchText });
  assert.equal(first.content.items.length, 0);
  assert.equal(first.cache.pending['https://isovalent.com/blog/post/new/'], 1);
  pages['blog/post/new/'] = { lastmod: '1', html: page({ headline: 'New' }) };
  const second = await syncIsovalent({ ...options, previous: first, fetchText: fakeSite(pages).fetchText });
  assert.equal(second.content.items[0].title, 'New');
});

test('refuses to wipe the data when the author suddenly disappears', async () => {
  const pages = {};
  for (let i = 0; i < 12; i++) pages[`blog/post/p${i}/`] = { lastmod: '1', html: page({ headline: `P${i}` }) };
  const first = await syncIsovalent({ ...options, fetchText: fakeSite(pages).fetchText });
  for (const key of Object.keys(pages)) pages[key] = { lastmod: '2', html: page({ authors: ['N. Vibert'] }) };
  await assert.rejects(syncIsovalent({ ...options, previous: first, fetchText: fakeSite(pages).fetchText }), /Check how isovalent.com lists authors/);
});

test('pages without a lastmod are read again each week, and a new cache version reads everything again', async () => {
  const pages = { 'blog/post/mine/': { html: page({ headline: 'Mine' }) } };
  const site = fakeSite(pages);
  const first = await syncIsovalent({ ...options, fetchText: site.fetchText });
  site.requests.length = 0;
  await syncIsovalent({ ...options, previous: first, fetchText: site.fetchText });
  assert.ok(!site.requests.some(url => url.includes('/blog/post/')), 'same week: cached');

  await syncIsovalent({ ...options, now: new Date('2026-12-23T12:00:00Z'), previous: first, fetchText: site.fetchText });
  assert.ok(site.requests.some(url => url.includes('/blog/post/')), 'next week: read again');

  site.requests.length = 0;
  const outdated = { ...first, cache: { ...first.cache, version: CACHE_VERSION - 1 } };
  await syncIsovalent({ ...options, previous: outdated, fetchText: site.fetchText });
  assert.ok(site.requests.some(url => url.includes('/blog/post/')), 'old cache version: read again');
});

test('events stay when they fall off the author page, unless the page is gone', async () => {
  const pages = { 'blog/post/mine/': { lastmod: '1', html: page({}) } };
  const startDate = (date, title) => `${page({ headline: title })}<script type="application/ld+json">${JSON.stringify({ '@type': 'Event', startDate: date })}</script>`;
  const eventPages = { 'a-live': startDate('2026-12-01', 'A'), 'b-live': startDate('2026-11-01', 'B') };
  const first = await syncIsovalent({ ...options, fetchText: fakeSite(pages, { listedEvents: ['a-live', 'b-live'], eventPages }).fetchText });
  assert.equal(first.content.events.length, 2);

  const incomplete = await syncIsovalent({ ...options, previous: first, fetchText: fakeSite(pages, { listedEvents: [], eventPages }).fetchText });
  assert.equal(incomplete.content.events.length, 2, 'an empty author page does not erase the events');

  const gone = await syncIsovalent({ ...options, previous: first, fetchText: fakeSite(pages, { listedEvents: ['a-live'], eventPages: { ...eventPages, 'b-live': 404 } }).fetchText });
  assert.deepEqual(gone.content.events.map(event => event.url), ['https://isovalent.com/events/a-live/']);
});

test('skips an event without a real date', async () => {
  const pages = { 'blog/post/mine/': { lastmod: '1', html: page({}) } };
  const result = await syncIsovalent({ ...options, fetchText: fakeSite(pages, { listedEvents: ['mystery'], eventPages: { mystery: page({ date: '2026-01-01' }) } }).fetchText });
  assert.equal(result.content.events.length, 0);
});
