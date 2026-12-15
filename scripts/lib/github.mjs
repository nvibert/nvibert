import { fetchWithRetry } from './http.mjs';

const API = 'https://api.github.com';

const PROFILE_QUERY = `
query($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    login
    name
    followers { totalCount }
    contributionsCollection(from: $from, to: $to) {
      contributionCalendar {
        totalContributions
        weeks { firstDay contributionDays { contributionCount } }
      }
    }
    pinnedItems(first: 6, types: REPOSITORY) {
      nodes { ... on Repository { nameWithOwner description stargazerCount isFork } }
    }
  }
}`;

async function api(path, token, init = {}) {
  const response = await fetchWithRetry(`${API}${path}`, {
    ...init,
    headers: {
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  return response.json();
}

async function graphql(query, variables, token) {
  const body = await api('/graphql', token, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  if (body.errors?.length) throw new Error(`GitHub GraphQL: ${body.errors.map(e => e.message).join('; ')}`);
  return body.data;
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** One page of search results. GitHub sometimes flags a page as incomplete (timed out), which would undercount. */
async function searchPage(query, page, token, pause) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const result = await api(`/search/issues?q=${query}&per_page=100&page=${page}`, token);
    if (!result.incomplete_results) return result;
    await pause(1000 * attempt);
  }
  throw new Error('GitHub search kept returning incomplete results, so the pull request counts can\'t be trusted today');
}

/** Pull requests merged into other people's public repositories, grouped by repository. */
export async function fetchMergedPullRequests(login, token, { pause = sleep } = {}) {
  const query = encodeURIComponent(`author:${login} is:pr is:merged is:public -user:${login}`);
  const counts = new Map();
  let total = 0;
  for (let page = 1; page <= 10; page++) {
    const result = await searchPage(query, page, token, pause);
    total = result.total_count;
    if (total > 1000) throw new Error(`${total} merged pull requests is more than the search API can list (1,000). Split the search by date range.`);
    for (const item of result.items) {
      const repo = item.repository_url.replace(`${API}/repos/`, '');
      counts.set(repo, (counts.get(repo) ?? 0) + 1);
    }
    if (page * 100 >= total) break;
  }
  return {
    total,
    repos: [...counts].map(([repo, count]) => ({ repo, count }))
      .sort((a, b) => b.count - a.count || a.repo.localeCompare(b.repo)),
  };
}

export function summariseProfile(user) {
  const calendar = user.contributionsCollection.contributionCalendar;
  return {
    login: user.login,
    followers: user.followers.totalCount,
    contributions: {
      total: calendar.totalContributions,
      weeks: calendar.weeks.map(week => ({
        start: week.firstDay,
        count: week.contributionDays.reduce((sum, day) => sum + day.contributionCount, 0),
      })),
    },
    pinned: user.pinnedItems.nodes.filter(repo => !repo.isFork).map(repo => ({
      repo: repo.nameWithOwner,
      stars: repo.stargazerCount,
      description: repo.description ?? '',
    })),
  };
}

export async function fetchGitHub(login, token, now = new Date()) {
  const from = new Date(now.getTime() - 365 * 24 * 3600 * 1000);
  const data = await graphql(PROFILE_QUERY, { login, from: from.toISOString(), to: now.toISOString() }, token);
  if (!data.user) throw new Error(`GitHub user "${login}" not found`);
  return { ...summariseProfile(data.user), mergedPullRequests: await fetchMergedPullRequests(login, token) };
}
