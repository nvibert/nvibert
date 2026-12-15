import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  assertNoSuddenLoss, cleanLink, fetchReadme, fetchWeekly, parseMonth, parseWeekly,
} from '../scripts/lib/weekly.mjs';

const quiet = () => {
  const warnings = [];
  return { warnings, log: { info() {}, warn: message => warnings.push(message) } };
};

const TABLE = `
# Cilium Weekly

| Episode | Month | Title | LinkedIn Link | Category |
|---------|-------|-------|---------------|:--------:|
|  2  | October 2022 | "Shared Load Balancer" | [LinkedIn Link](https://www.linkedin.com/posts/x-activity-1-abcd?utm_source=share&utm_medium=member_desktop&rcm=SECRET) | Service Mesh |
| 61 | August 2025 | Cilium 1.18 Highlights (Guest spot by [@saintdle](https://github.com/saintdle)) | [LinkedIn Link](https://lnkd.in/abc123) | CNI |
| 54 | February 2025 | An Introduction to Cilium | [Cisco Live](https://www.ciscolive.com/on-demand/on-demand-library.html?zid=global&search=BRKCLD-2696#/session/1) | General Introduction |
| 62 | September 2025 | Not published yet | coming soon | CNI |
| 63 | Someday | Bad month | [LinkedIn Link](https://www.linkedin.com/posts/y) | CNI |
| 2 | October 2022 | A duplicate row | [LinkedIn Link](https://www.linkedin.com/posts/dup) | CNI |

Some other table:

| Name | Value |
|------|-------|
| 7 | not an episode |
`;

test('reads the episode table, newest first, and skips rows it cannot use', () => {
  const { warnings, log } = quiet();
  const episodes = parseWeekly(TABLE, { log });
  assert.deepEqual(episodes.map(episode => episode.episode), [61, 54, 2]);
  assert.deepEqual(episodes[0], {
    episode: 61, date: '2025-08-01', title: 'Cilium 1.18 Highlights (Guest spot by @saintdle)', url: 'https://lnkd.in/abc123', category: 'CNI',
  });
  assert.equal(episodes[2].title, 'Shared Load Balancer', 'wrapping quotes are removed');
  assert.equal(episodes[2].url, 'https://www.linkedin.com/posts/x-activity-1-abcd', 'the first row for an episode wins, and tracking is dropped');
  assert.equal(warnings.length, 2, 'the row without a link and the row with an unreadable month are reported');
});

test('drops LinkedIn tracking parameters but keeps other query strings', () => {
  assert.equal(cleanLink('https://www.linkedin.com/posts/a-b?utm_source=share&rcm=SECRET'), 'https://www.linkedin.com/posts/a-b');
  assert.equal(cleanLink('https://lnkd.in/eUS8QA6U'), 'https://lnkd.in/eUS8QA6U');
  const cisco = 'https://www.ciscolive.com/on-demand/on-demand-library.html?zid=global&search=BRKCLD-2696#/session/1';
  assert.equal(cleanLink(cisco), cisco);
  assert.equal(cleanLink('not a url'), 'not a url');
});

test('reads months', () => {
  assert.equal(parseMonth('August 2025'), '2025-08-01');
  assert.equal(parseMonth(' january  2023 '), '2023-01-01');
  assert.equal(parseMonth('Someday'), null);
  assert.equal(parseMonth('August'), null);
});

test('fetches the README of a public repository as raw text', async () => {
  let seen;
  const text = await fetchReadme('nvibert/cilium-weekly', {
    token: 'secret',
    fetchImpl: async (url, init) => {
      seen = { url, init };
      return new Response(TABLE);
    },
  });
  assert.equal(text, TABLE);
  assert.equal(seen.url, 'https://api.github.com/repos/nvibert/cilium-weekly/readme');
  assert.equal(seen.init.headers.accept, 'application/vnd.github.raw+json');
  assert.equal(seen.init.headers.authorization, 'Bearer secret');
});

test('refuses an empty list or a sudden loss of episodes', async () => {
  const { log } = quiet();
  await assert.rejects(fetchWeekly({ repo: 'a/b' }, { log, fetchImpl: async () => new Response('no table here') }), /No Cilium Weekly episodes/);
  const result = await fetchWeekly({ repo: 'a/b' }, { log, fetchImpl: async () => new Response(TABLE) });
  assert.equal(result.episodes.length, 3);

  const previous = Array.from({ length: 20 }, (_, i) => i);
  assert.doesNotThrow(() => assertNoSuddenLoss(previous, previous.slice(0, 15)));
  assert.doesNotThrow(() => assertNoSuddenLoss(undefined, []));
  assert.doesNotThrow(() => assertNoSuddenLoss([1, 2, 3], []), 'a short previous list is not protected');
  assert.throws(() => assertNoSuddenLoss(previous, previous.slice(0, 10)), /Check the table/);
});
