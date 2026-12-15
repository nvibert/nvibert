import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildModel, buildTimeline, buildVideos, dayOf, formatDate, formatMonth, formatRange, publishingByYear, selectElsewhere } from '../scripts/lib/model.mjs';

test('normalises timestamps to UTC days', () => {
  assert.equal(dayOf('2026-12-15'), '2026-12-15');
  assert.equal(dayOf('2026-12-15T12:00:00Z'), '2026-12-15');
  assert.equal(dayOf('2026-12-15T23:30:00-05:00'), '2026-12-16');
  assert.equal(dayOf(new Date('2026-12-15T23:59:59Z')), '2026-12-15');
});

test('subtracting months clamps to the end of a shorter month', () => {
  const curated = [{ date: '2027-02-28', title: 'on the cutoff' }, { date: '2027-02-27', title: 'just before it' }];
  // 31 May minus 3 months is 28 Feb, not 3 Mar.
  const { rows } = buildTimeline({ curated }, '2027-05-31', { monthsBack: 3 });
  assert.deepEqual(rows.map(event => event.title), ['on the cutoff']);
});

test('formats dates and ranges without em dashes', () => {
  assert.equal(formatDate('2026-12-08'), '8 Dec 2026');
  assert.equal(formatMonth('2026-12-08'), 'Dec 2026');
  assert.equal(formatRange('2027-02-08', '2027-02-12'), '8–12 Feb 2027');
  assert.equal(formatRange('2026-05-31', '2026-06-04'), '31 May to 4 Jun 2026');
  assert.equal(formatRange('2026-12-30', '2027-01-02'), '30 Dec 2026 to 2 Jan 2027');
  assert.equal(formatRange('2026-03-24'), '24 Mar 2026');
  assert.equal(formatRange('2026-03-24', '2026-03-24'), '24 Mar 2026');
});

test('counts publications per year and fills empty years', () => {
  const items = [
    { date: '2022-06-16', type: 'blog' },
    { date: '2024-04-23', type: 'book' },
    { date: '2024-05-01', type: 'blog' },
    { date: '2024-04-23', type: 'book', translation: true },
  ];
  assert.deepEqual(publishingByYear(items, '2025-03-01'), [
    { year: 2022, blog: 1, other: 0 },
    { year: 2023, blog: 0, other: 0 },
    { year: 2024, blog: 1, other: 1 },
    { year: 2025, blog: 0, other: 0 },
  ]);
  assert.deepEqual(publishingByYear([], '2026-01-01'), []);
});

const conference = (date, extra = {}) => ({ date, title: `Conf ${date}`, detail: 'detail', ...extra });
const webinar = date => ({ date, title: `Webinar ${date}`, url: `https://example.com/${date}` });

test('splits events into upcoming and past, and keeps the dashboard list short', () => {
  const timeline = buildTimeline({
    curated: [conference('2027-02-08', { endDate: '2027-02-12' }), conference('2026-05-31', { endDate: '2026-06-04' }), conference('2024-01-01')],
    webinars: [webinar('2026-12-01'), webinar('2026-11-01'), webinar('2026-10-01'), webinar('2026-09-01')],
  }, '2026-12-15', { webinars: 2, monthsBack: 14 });

  assert.deepEqual(timeline.upcoming.map(event => event.date), ['2027-02-08']);
  assert.deepEqual(timeline.rows.map(event => event.date), ['2027-02-08', '2026-12-01', '2026-11-01', '2026-05-31']);
  assert.ok(!timeline.rows.some(event => event.date === '2024-01-01'), 'old conferences fall off the dashboard');
  assert.ok(timeline.past.some(event => event.date === '2024-01-01'), 'but stay in the full list');
});

test('an event moves to the past once its last day has gone', () => {
  const curated = [conference('2027-02-08', { endDate: '2027-02-12' })];
  const during = buildTimeline({ curated }, '2027-02-12');
  assert.equal(during.upcoming.length, 1);
  const after = buildTimeline({ curated }, '2027-02-13');
  assert.equal(after.upcoming.length, 0);
  assert.equal(after.past.length, 1);
});

test('computes tiles from live data and keeps fixed ones', () => {
  const model = buildModel({
    config: {
      login: 'x', name: 'X', tagline: 't', role: 'r', company: 'c', location: 'l', topics: [], links: [],
      isovalent: { author: 'X Y' },
      tiles: [
        { source: 'articles', label: 'articles', note: 'since {since}' },
        { source: 'mergedPullRequests', label: 'PRs', note: 'across {repos} repos' },
        { source: 'labs', label: 'labs', note: 'n' },
        { value: '2', label: 'books', note: 'n' },
      ],
    },
    highlights: {
      events: [],
      labs: [{ date: '2023-01-01', title: 'A' }, { date: '2024-01-01', title: 'B' }, { date: '2025-01-01', title: 'C' }],
      elsewhere: [{ date: '2021-05-05', kind: 'article', outlet: 'O', title: 'Written elsewhere' }, { date: '2025-05-05', kind: 'podcast', outlet: 'P', title: 'Spoke elsewhere' }],
    },
    snapshot: {
      generatedAt: '2026-12-15T12:00:00Z',
      github: { mergedPullRequests: { total: 31, repos: [{ repo: 'a/b', count: 31 }] }, contributions: { total: 1, weeks: [] }, pinned: [] },
    },
    isovalent: {
      items: [
        { type: 'blog', date: '2022-01-01', title: 'a' }, { type: 'brief', date: '2024-01-01', title: 'b' },
        { type: 'book', date: '2024-01-01', title: 'c' }, { type: 'blog', date: '2025-01-01', title: 'd', translation: true },
      ],
      events: [],
    },
    asOf: '2026-12-15',
  });
  // Two Isovalent articles (a blog post and a brief, not the book or the translation) plus one written elsewhere.
  assert.deepEqual(model.tiles.map(tile => [tile.value, tile.note]), [['3', 'since 2021'], ['31', 'across 1 repos'], ['3', 'n'], ['2', 'n']]);
  assert.equal(model.articleCount, 3);
  assert.equal(model.publishing[0].year, 2021, 'an article elsewhere appears on the publishing chart');
  assert.equal(model.updated, '2026-12-15');
  assert.deepEqual(model.labs.map(lab => lab.title), ['C', 'B', 'A'], 'labs are listed newest first');
});

test('an unknown tile source is reported, not silently shown as a number', () => {
  const build = source => buildModel({
    config: { login: 'x', name: 'X', topics: [], links: [], isovalent: { author: 'A' }, tiles: [{ source, label: 'l', note: 'n' }] },
    highlights: {},
    snapshot: { generatedAt: '2026-01-01T00:00:00Z', github: { mergedPullRequests: { total: 1, repos: [] }, contributions: { total: 0, weeks: [] }, pinned: [] } },
    isovalent: { items: [], events: [] },
    asOf: '2026-01-01',
  });
  assert.doesNotThrow(() => build('labs'));
  assert.throws(() => build('stars'), /Unknown tile source "stars"/);
});

test('the elsewhere list shows featured entries newest first, or the newest when none are featured', () => {
  const entries = [
    { date: '2024-01-01', title: 'old featured', featured: true },
    { date: '2026-01-01', title: 'new unfeatured' },
    { date: '2025-01-01', title: 'mid featured', featured: true },
    { date: '2026-06-01', title: 'newest featured', featured: true },
  ];
  assert.deepEqual(selectElsewhere(entries, 2).map(entry => entry.title), ['newest featured', 'mid featured']);
  assert.deepEqual(selectElsewhere(entries.map(({ featured, ...rest }) => rest), 2).map(entry => entry.title), ['newest featured', 'new unfeatured']);
  assert.deepEqual(selectElsewhere(undefined, 3), []);
});

test('cross-references Cilium Weekly with the videos listed by hand', () => {
  const weekly = {
    repo: 'a/b',
    episodes: [
      { episode: 28, date: '2023-07-01', title: 'L2', url: 'https://linkedin.example/28', category: 'x' },
      { episode: 19, date: '2023-05-01', title: 'Gone', url: 'https://linkedin.example/19', category: 'x' },
      { episode: 1, date: '2022-08-01', title: 'First', url: 'https://linkedin.example/1', category: 'x' },
    ],
  };
  const videos = [
    { date: '2023-10-06', title: 'L2 on YouTube', url: 'https://youtube.example/28', weekly: 28 },
    { date: '2026-12-02', title: 'Standalone', url: 'https://youtube.example/standalone' },
    { date: '2023-03-01', title: 'Names an episode that is not in the list', url: 'https://youtube.example/99', weekly: 99 },
  ];
  const result = buildVideos(videos, weekly, { brokenLinks: [19] });
  assert.deepEqual(
    result.weekly.map(entry => [entry.episode, entry.youtube, entry.url]),
    [[28, 'https://youtube.example/28', 'https://linkedin.example/28'], [19, undefined, undefined], [1, undefined, 'https://linkedin.example/1']],
    'a YouTube video becomes its episode\'s second link, and a removed post is listed without a link',
  );
  assert.deepEqual(result.other.map(video => video.title), ['Standalone', 'Names an episode that is not in the list']);
  assert.equal(result.total, 5, 'a video that is also an episode is counted once');
  assert.equal(result.repo, 'a/b');
  assert.deepEqual(buildVideos(undefined, undefined), { weekly: [], other: [], total: 0, repo: '' });
});

test('the featured cards can quote the Cilium Weekly count, and the card limits come from the config', () => {
  const model = buildModel({
    config: { login: 'x', name: 'X', topics: [], links: [], isovalent: { author: 'A' }, tiles: [], featured: { rows: 6, mobileRows: 3 } },
    highlights: {
      featured: [{ kind: 'series', title: 'Cilium Weekly', meta: '{weekly} short demos', url: 'https://example.com' }],
      videos: [{ date: '2023-01-01', title: 'V', channel: 'C', url: 'https://youtube.example/v' }],
    },
    snapshot: { generatedAt: '2026-01-01T00:00:00Z', github: { mergedPullRequests: { total: 1, repos: [] }, contributions: { total: 0, weeks: [] }, pinned: [] } },
    isovalent: { items: [], events: [] },
    weekly: { repo: 'a/b', episodes: [{ episode: 1, date: '2022-08-01', title: 'T', url: 'https://linkedin.example/1', category: 'c' }, { episode: 2, date: '2022-09-01', title: 'U', url: 'https://linkedin.example/2', category: 'c' }] },
    asOf: '2026-12-15',
  });
  assert.equal(model.featured[0].meta, '2 short demos');
  assert.deepEqual(model.featuredRows, { desktop: 6, compact: 3 });
  assert.equal(model.counts.videos, 3);
});

test('older webinars listed by hand join the discovered ones without duplicates', () => {
  const model = buildModel({
    config: { login: 'x', name: 'X', topics: [], links: [], isovalent: { author: 'A' }, tiles: [] },
    highlights: {
      webinars: [
        { date: '2025-02-25', title: 'By hand', url: 'https://example.com/a' },
        { date: '2026-01-01', title: 'Also found automatically', url: 'https://example.com/b' },
      ],
    },
    snapshot: { generatedAt: '2026-01-01T00:00:00Z', github: { mergedPullRequests: { total: 1, repos: [] }, contributions: { total: 0, weeks: [] }, pinned: [] } },
    isovalent: { items: [], events: [{ date: '2026-01-01', title: 'Also found automatically', url: 'https://example.com/b' }] },
    asOf: '2026-12-15',
  });
  const titles = model.timeline.past.filter(event => event.kind === 'webinar').map(event => event.title);
  assert.deepEqual(titles, ['Also found automatically', 'By hand']);
});
