import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KINDS } from '../scripts/lib/theme.mjs';
import { hasGlyph } from '../scripts/lib/svg-kit.mjs';
import { readYaml } from '../scripts/lib/store.mjs';

// data/highlights.yml is edited by hand. These checks catch typos before they reach the profile.

const highlights = await readYaml('data/highlights.yml');
const config = await readYaml('config/profile.yml');

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const asDay = value => (value instanceof Date ? value.toISOString().slice(0, 10) : String(value));

function assertEntries(name, entries, required) {
  assert.ok(Array.isArray(entries) && entries.length, `${name} is a non-empty list`);
  entries.forEach((entry, index) => {
    for (const field of required) assert.ok(String(entry[field] ?? '').trim(), `${name}[${index}] needs "${field}"`);
    if (entry.date !== undefined) {
      assert.match(asDay(entry.date), ISO_DAY, `${name}[${index}] has a YYYY-MM-DD date`);
      assert.ok(!Number.isNaN(Date.parse(asDay(entry.date))), `${name}[${index}] has a real date`);
    }
    if (entry.url !== undefined) assert.match(entry.url, /^https:\/\/[^\s]+$/, `${name}[${index}] has an https URL without spaces`);
  });
  const urls = entries.map(entry => entry.url).filter(Boolean);
  assert.equal(new Set(urls).size, urls.length, `${name} has no duplicate URLs`);
}

test('featured work cards are complete, use a known kind and fill the grid', () => {
  assertEntries('featured', highlights.featured, ['kind', 'title', 'meta', 'url']);
  for (const item of highlights.featured) assert.ok(KINDS[item.kind], `unknown kind "${item.kind}"`);
  const { rows, mobileRows } = config.featured;
  assert.equal(rows % 3, 0, 'the desktop grid has three columns, so show a multiple of three cards');
  assert.ok(highlights.featured.length >= rows, `at least ${rows} cards are listed`);
  assert.ok(mobileRows <= rows);
  for (const item of highlights.featured) {
    for (const placeholder of item.meta.match(/\{\w+\}/g) ?? []) assert.equal(placeholder, '{weekly}', `unknown placeholder ${placeholder} in "${item.meta}"`);
  }
});

test('pieces published elsewhere are complete and use a known kind', () => {
  assertEntries('elsewhere', highlights.elsewhere, ['date', 'kind', 'outlet', 'title', 'url']);
  for (const entry of highlights.elsewhere) assert.ok(KINDS[entry.kind], `unknown kind "${entry.kind}" for ${entry.title}`);
  const featured = highlights.elsewhere.filter(entry => entry.featured);
  assert.ok(featured.length >= (config.elsewhere?.rows ?? 6), 'enough entries are featured to fill the dashboard');
});

test('events, labs, videos and webinars are complete', () => {
  assertEntries('events', highlights.events, ['date', 'title', 'detail']);
  for (const event of highlights.events) {
    if (event.endDate) assert.ok(asDay(event.endDate) >= asDay(event.date), `${event.title} ends after it starts`);
  }
  assertEntries('labs', highlights.labs, ['date', 'title', 'detail', 'url']);
  assertEntries('videos', highlights.videos, ['date', 'title', 'channel', 'url']);
  const episodes = highlights.videos.filter(video => video.weekly !== undefined).map(video => video.weekly);
  for (const episode of episodes) assert.ok(Number.isInteger(episode) && episode > 0, `weekly must be a positive episode number, got ${episode}`);
  assert.equal(new Set(episodes).size, episodes.length, 'two videos cannot both be the same Cilium Weekly episode');
  assertEntries('webinars', highlights.webinars, ['date', 'title', 'url']);
  assertEntries('awards', highlights.awards, ['date', 'title', 'detail']);
  assertEntries('courses', highlights.courses, ['title', 'detail', 'url']);
  assertEntries('books', highlights.books, ['title', 'detail', 'url']);
});

test('the weekly source and the broken-link list are well formed', () => {
  assert.match(config.weekly.repo, /^[\w.-]+\/[\w.-]+$/, 'weekly.repo looks like owner/name');
  for (const episode of config.weekly.brokenLinks ?? []) assert.ok(Number.isInteger(episode) && episode > 0, `brokenLinks entry ${episode}`);
});

test('credential chips only use icons that exist, and tiles only use known sources', () => {
  for (const credential of highlights.credentials) {
    assert.ok(credential.label, 'a credential needs a label');
    if (credential.icon) assert.ok(hasGlyph(credential.icon), `unknown icon "${credential.icon}"`);
  }
  for (const topic of config.topics) if (topic.icon) assert.ok(hasGlyph(topic.icon), `unknown icon "${topic.icon}"`);
  for (const tile of config.tiles) {
    assert.ok(tile.value || ['articles', 'mergedPullRequests', 'labs', 'videos'].includes(tile.source), `tile "${tile.label}" needs a value or a known source`);
    if (tile.icon) assert.ok(hasGlyph(tile.icon), `unknown icon "${tile.icon}"`);
  }
});
