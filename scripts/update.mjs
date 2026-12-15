import { refreshData } from './lib/refresh.mjs';
import { renderAll } from './lib/render-all.mjs';

// Fetches fresh data, then rebuilds every generated file.
//   GITHUB_TOKEN=$(gh auth token) npm run update
//   npm run update -- --no-render     (data only)
const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;

try {
  const { snapshot } = await refreshData({ token });
  console.log(`Data refreshed (generated ${snapshot.generatedAt})`);
  if (!process.argv.includes('--no-render')) {
    const changed = await renderAll({ asOf: new Date() });
    console.log(changed.length ? `Updated: ${changed.join(', ')}` : 'Nothing to update');
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
