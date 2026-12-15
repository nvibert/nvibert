import { line, rect } from './svg-kit.mjs';
import { round } from './typeset.mjs';

/**
 * Stacked bars: one per year, blog posts at the bottom and briefs, reports and books on top.
 * Occupies the box (x, y, width, height) including the value labels and the year labels.
 */
export function publishingChart(ts, palette, { x, y, width, height, years, currentYear }) {
  const top = 24;
  const labelRoom = 26;
  const base = y + height - labelRoom;
  const plot = base - (y + top);
  const max = Math.max(1, ...years.map(d => d.blog + d.other));
  const slot = width / years.length;
  const barWidth = Math.min(58, slot * 0.58);
  const gap = 2;
  const parts = [line(x, base + 0.5, x + width, base + 0.5, palette.line, { width: 1.5 })];

  years.forEach((d, i) => {
    const centre = x + slot * (i + 0.5);
    const left = centre - barWidth / 2;
    const blogHeight = d.blog ? Math.max(5, (d.blog / max) * plot) : 0;
    const otherHeight = d.other ? Math.max(5, (d.other / max) * plot) : 0;
    let cursor = base;
    if (blogHeight) {
      cursor -= blogHeight;
      parts.push(rect(left, cursor, barWidth, blogHeight, { radius: 6, fill: palette.blue }));
    }
    if (otherHeight) {
      cursor -= otherHeight + (blogHeight ? gap : 0);
      parts.push(rect(left, cursor, barWidth, otherHeight, { radius: 6, fill: palette.honey }));
    }
    const total = d.blog + d.other;
    parts.push(ts.text(String(total), centre, (total ? cursor : base) - 8, { anchor: 'middle', face: 'bold', size: 15, fill: palette.ink }));
    const current = d.year === currentYear;
    parts.push(ts.text(String(d.year), centre, y + height - 4, {
      anchor: 'middle', face: current ? 'bold' : 'medium', size: 13.5, fill: current ? palette.ink : palette.muted,
    }));
  });
  return parts.join('');
}

/** One thin bar per week, scaled gently so that a single huge week doesn't flatten the rest. */
export function weeklyBars(palette, { x, y, width, height, weeks }) {
  if (!weeks.length) return '';
  const step = width / weeks.length;
  const barWidth = Math.max(1.5, step * 0.66);
  const counts = weeks.map(week => week.count).sort((a, b) => a - b);
  const peak = Math.max(1, counts[Math.floor(counts.length * 0.94)] ?? 1);
  return weeks.map((week, i) => {
    const ratio = Math.min(1, week.count / peak);
    const barHeight = week.count ? Math.max(3, Math.sqrt(ratio) * height) : 2;
    const fill = week.count ? palette.honey : palette.muted;
    const opacity = week.count ? round(0.4 + 0.6 * ratio, 2) : 0.28;
    return rect(x + i * step, y + height - barHeight, barWidth, barHeight, { radius: Math.min(1.5, barWidth / 2), fill, opacity });
  }).join('');
}
