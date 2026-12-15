import { fetchGitHub } from './github.mjs';
import { syncIsovalent } from './isovalent.mjs';
import { readJson, readYaml, writeJson } from './store.mjs';
import { assertNoSuddenLoss, fetchWeekly } from './weekly.mjs';

const THIRTY_DAYS = 30 * 24 * 3600 * 1000;

/**
 * Refreshes the data files:
 *   data/snapshot.json        GitHub numbers (shown on the profile)
 *   data/isovalent.json       publications and events (shown on the profile)
 *   data/weekly.json          the Cilium Weekly episode list (shown on the profile)
 *   data/isovalent-cache.json crawl bookkeeping (never shown)
 *
 * The "generated" date only moves when something shown on the profile changes, so quiet days
 * and unrelated changes elsewhere on isovalent.com don't create commits. After 30 quiet days it
 * moves anyway, which keeps the scheduled workflow from being switched off by GitHub for inactivity.
 */
export async function refreshData({ now = new Date(), token, log = console } = {}) {
  const config = await readYaml('config/profile.yml');
  const previousSnapshot = await readJson('data/snapshot.json', null);
  const previousContent = await readJson('data/isovalent.json', null);
  const previousCache = await readJson('data/isovalent-cache.json', null);
  const previousWeekly = await readJson('data/weekly.json', null);

  const github = await fetchGitHub(config.login, token, now);
  const { content, cache } = await syncIsovalent({
    previous: previousContent ? { content: previousContent, cache: previousCache ?? undefined } : undefined,
    author: config.isovalent.author,
    authorSlug: config.isovalent.slug,
    log,
    now,
  });

  let weekly = { repo: '', episodes: [] };
  if (config.weekly?.repo) {
    weekly = await fetchWeekly(config.weekly, { token, log });
    assertNoSuddenLoss(previousWeekly?.episodes, weekly.episodes);
    log.info(`Cilium Weekly: ${weekly.episodes.length} episodes in ${weekly.repo}`);
  }

  const unchanged = previousSnapshot
    && JSON.stringify(previousSnapshot.github) === JSON.stringify(github)
    && JSON.stringify(previousContent) === JSON.stringify(content)
    && JSON.stringify(previousWeekly) === JSON.stringify(weekly);
  const stale = previousSnapshot && now - Date.parse(previousSnapshot.generatedAt) > THIRTY_DAYS;
  const generatedAt = unchanged && !stale ? previousSnapshot.generatedAt : now.toISOString();

  const snapshot = { generatedAt, github };
  await writeJson('data/snapshot.json', snapshot);
  await writeJson('data/isovalent.json', content);
  await writeJson('data/isovalent-cache.json', cache);
  await writeJson('data/weekly.json', weekly);
  return { snapshot, isovalent: content, weekly };
}
