import { renderAll } from './lib/render-all.mjs';

// Rebuilds the dashboard, README sections and documents from the data already in the repo.
// No network access. Set ASOF=2026-12-15 to render as if it were another day.
const asOf = process.env.ASOF ? new Date(`${process.env.ASOF}T12:00:00Z`) : new Date();

try {
  const changed = await renderAll({ asOf });
  console.log(changed.length ? `Updated: ${changed.join(', ')}` : 'Nothing to update');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
