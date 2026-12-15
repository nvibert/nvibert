import { renderDashboard } from './dashboard.mjs';
import { dashboardRegion, latestRegion, renderAchievements, renderPublications, replaceRegion, textRegion } from './markdown.mjs';
import { buildModel } from './model.mjs';
import { readJson, readText, readYaml, writeText } from './store.mjs';
import { assertValidSvg } from './validate.mjs';

export const DASHBOARDS = [
  { file: 'assets/profile.svg', compact: false, theme: 'light' },
  { file: 'assets/profile-dark.svg', compact: false, theme: 'dark' },
  { file: 'assets/profile-mobile.svg', compact: true, theme: 'light' },
  { file: 'assets/profile-mobile-dark.svg', compact: true, theme: 'dark' },
];

export async function loadModel({ asOf = new Date() } = {}) {
  const [config, highlights, snapshot, isovalent, weekly] = await Promise.all([
    readYaml('config/profile.yml'),
    readYaml('data/highlights.yml'),
    readJson('data/snapshot.json'),
    readJson('data/isovalent.json'),
    readJson('data/weekly.json', { repo: '', episodes: [] }),
  ]);
  return buildModel({ config, highlights, snapshot, isovalent, weekly, asOf });
}

/** Rebuilds every generated file. Returns the list of files that changed. Nothing is written if any dashboard fails validation. */
export async function renderAll({ asOf = new Date() } = {}) {
  const model = await loadModel({ asOf });
  const changed = [];
  const write = async (file, content) => {
    if (await writeText(file, content)) changed.push(file);
  };

  const dashboards = DASHBOARDS.map(({ file, ...options }) => {
    const svg = renderDashboard(model, options);
    assertValidSvg(svg, file);
    return { file, svg };
  });

  let readme = await readText('README.md');
  readme = replaceRegion(readme, 'dashboard', dashboardRegion(model));
  readme = replaceRegion(readme, 'latest', latestRegion(model));
  readme = replaceRegion(readme, 'text', textRegion(model));

  for (const { file, svg } of dashboards) await write(file, svg);
  await write('README.md', readme);
  await write('PUBLICATIONS.md', renderPublications(model, model.author));
  await write('ACHIEVEMENTS.md', renderAchievements(model));
  return changed;
}
