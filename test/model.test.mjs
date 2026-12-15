import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildModel, buildTimeline, dayOf, formatDate, formatRange, publishingByYear } from '../scripts/lib/model.mjs';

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
        { value: '2', label: 'books', note: 'n' },
      ],
    },
    highlights: { events: [] },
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
  assert.deepEqual(model.tiles.map(tile => [tile.value, tile.note]), [['2', 'since 2022'], ['31', 'across 1 repos'], ['2', 'n']]);
  assert.equal(model.updated, '2026-12-15');
});
