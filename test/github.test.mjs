import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchMergedPullRequests, summariseProfile } from '../scripts/lib/github.mjs';

test('sums contribution days into weeks and drops forked pinned repos', () => {
  const summary = summariseProfile({
    login: 'nvibert',
    followers: { totalCount: 81 },
    contributionsCollection: {
      contributionCalendar: {
        totalContributions: 9,
        weeks: [
          { firstDay: '2026-12-06', contributionDays: [{ contributionCount: 2 }, { contributionCount: 3 }] },
          { firstDay: '2026-12-13', contributionDays: [{ contributionCount: 4 }] },
        ],
      },
    },
    pinnedItems: {
      nodes: [
        { nameWithOwner: 'isovalent/cilium-up-and-running', description: null, stargazerCount: 131, isFork: false },
        { nameWithOwner: 'nvibert/cilium', description: 'fork', stargazerCount: 0, isFork: true },
      ],
    },
  });
  assert.deepEqual(summary.contributions, { total: 9, weeks: [{ start: '2026-12-06', count: 5 }, { start: '2026-12-13', count: 4 }] });
  assert.deepEqual(summary.pinned, [{ repo: 'isovalent/cilium-up-and-running', stars: 131, description: '' }]);
  assert.equal(summary.followers, 81);
});

test('groups merged pull requests by repository, busiest first', async () => {
  const original = globalThis.fetch;
  const item = repo => ({ repository_url: `https://api.github.com/repos/${repo}` });
  globalThis.fetch = async url => {
    assert.match(String(url), /author%3Anvibert%20is%3Apr%20is%3Amerged%20is%3Apublic%20-user%3Anvibert/);
    return new Response(JSON.stringify({ total_count: 4, items: [item('b/two'), item('a/one'), item('a/one'), item('c/three')] }), { status: 200 });
  };
  try {
    const result = await fetchMergedPullRequests('nvibert', 'token');
    assert.deepEqual(result, { total: 4, repos: [{ repo: 'a/one', count: 2 }, { repo: 'b/two', count: 1 }, { repo: 'c/three', count: 1 }] });
  } finally {
    globalThis.fetch = original;
  }
});

async function withFetch(responses, run) {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => new Response(JSON.stringify(responses[Math.min(calls++, responses.length - 1)]), { status: 200 });
  try {
    return await run(() => calls);
  } finally {
    globalThis.fetch = original;
  }
}

test('retries a search page that GitHub flags as incomplete, and gives up rather than undercount', async () => {
  const page = { total_count: 1, items: [{ repository_url: 'https://api.github.com/repos/a/one' }] };
  await withFetch([{ ...page, incomplete_results: true }, page], async calls => {
    const result = await fetchMergedPullRequests('nvibert', 'token', { pause: async () => {} });
    assert.equal(result.total, 1);
    assert.equal(calls(), 2);
  });
  await withFetch([{ ...page, incomplete_results: true }], async () => {
    await assert.rejects(fetchMergedPullRequests('nvibert', 'token', { pause: async () => {} }), /incomplete results/);
  });
});

test('refuses to guess when there are more results than the search API can list', async () => {
  await withFetch([{ total_count: 1500, items: [] }], async () => {
    await assert.rejects(fetchMergedPullRequests('nvibert', 'token'), /more than the search API can list/);
  });
});
