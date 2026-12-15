const USER_AGENT = 'nvibert-profile-bot (+https://github.com/nvibert/nvibert)';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** GET with a few retries for transient failures (5xx, 429, network errors). */
export async function fetchWithRetry(url, { retries = 3, headers = {}, ...options } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, { ...options, headers: { 'user-agent': USER_AGENT, ...headers } });
      if (response.ok) return response;
      lastError = Object.assign(new Error(`${response.status} ${response.statusText} for ${url}`), { status: response.status });
      if (response.status < 500 && response.status !== 429) break;
    } catch (error) {
      lastError = error;
    }
    if (attempt < retries) await sleep(500 * attempt ** 2);
  }
  throw lastError;
}

export async function getText(url, options) {
  return (await fetchWithRetry(url, options)).text();
}

/** Runs `worker` over `items` with at most `limit` in flight. Results keep input order. */
export async function mapPool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  const lanes = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(lanes);
  return results;
}
