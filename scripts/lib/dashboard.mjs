import { honeycomb } from './art.mjs';
import { publishingChart, weeklyBars } from './charts.mjs';
import { formatDate, formatMonth, formatRange, number } from './model.mjs';
import { escapeXml, glyph, hasGlyph, icon, line, rect } from './svg-kit.mjs';
import { KINDS, THEMES } from './theme.mjs';
import { Typesetter, round } from './typeset.mjs';

const LAYOUTS = {
  desktop: { width: 1000, margin: 40, gap: 30 },
  mobile: { width: 440, margin: 20, gap: 26 },
};

const TILE_COLORS = ['honey', 'blue', 'green', 'violet', 'honey'];

function makeContext(model, { compact, theme }) {
  const layout = LAYOUTS[compact ? 'mobile' : 'desktop'];
  const palette = THEMES[theme];
  return {
    model, compact, theme, palette,
    ts: new Typesetter(),
    W: layout.width, M: layout.margin, gap: layout.gap,
    inner: layout.width - 2 * layout.margin,
  };
}

/** Row of pills that wraps at `maxWidth`. Each item is { label, icon? }. */
function pills(ctx, items, { x, y, maxWidth, height = 34, fill, stroke, size = 14, iconColor }) {
  const { ts, palette } = ctx;
  const parts = [];
  let cursor = x;
  let top = y;
  for (const item of items) {
    const hasIcon = item.icon && hasGlyph(item.icon);
    const width = 28 + ts.measure(item.label, { face: 'semibold', size }) + (hasIcon ? 23 : 0);
    if (cursor > x && cursor + width > x + maxWidth) {
      cursor = x;
      top += height + 10;
    }
    parts.push(rect(cursor, top, width, height, { radius: height / 2, fill, stroke, strokeWidth: 1.2 }));
    let textX = cursor + 14;
    if (hasIcon) {
      parts.push(glyph(item.icon, cursor + 14, top + (height - 16) / 2, 16, iconColor ?? palette.ink));
      textX += 23;
    }
    parts.push(ts.text(item.label, textX, top + height / 2 + size * 0.36, { face: 'semibold', size, fill: palette.ink }));
    cursor += width + 10;
  }
  return { body: parts.join(''), height: top + height - y };
}

function hero(ctx) {
  const { ts, palette, W, M, compact, model } = ctx;
  const { profile } = model;
  const textWidth = compact ? W - 2 * M : 620;
  const nameSize = compact ? 54 : 72;
  const nameTracking = compact ? -1.8 : -2.4;
  const nameY = compact ? 96 : 128;
  const texts = [
    ts.text(profile.name, M, nameY, { face: 'extrabold', size: nameSize, tracking: nameTracking, fill: palette.ink }),
    ts.text('.', M + ts.measure(profile.name, { face: 'extrabold', size: nameSize, tracking: nameTracking }) + 3, nameY, { face: 'extrabold', size: nameSize, fill: palette.honey }),
  ];

  let y = nameY + 46;
  const taglineSize = compact ? 22 : 26;
  for (const text of ts.wrap(profile.tagline, textWidth, { face: 'medium', size: taglineSize, maxLines: 3 })) {
    texts.push(ts.text(text, M, y, { face: 'medium', size: taglineSize, fill: palette.ink, tracking: -0.3 }));
    y += taglineSize * 1.3;
  }
  const roleSize = compact ? 14.5 : 16.5;
  for (const text of ts.wrap(`${profile.role} · ${profile.company}`, textWidth, { size: roleSize, maxLines: 2 })) {
    texts.push(ts.text(text, M, y + 2, { size: roleSize, fill: palette.muted }));
    y += compact ? 20 : 22;
  }
  const chips = pills(ctx, model.topics, {
    x: M, y: y + (compact ? 14 : 16), maxWidth: compact ? textWidth : 700,
    fill: palette.paper, stroke: palette.line, iconColor: palette.ink,
  });
  const H = Math.ceil(y + (compact ? 14 : 16) + chips.height + (compact ? 30 : 34));

  const art = honeycomb(compact
    ? { x0: 190, width: W - 190 + 70, height: H, radius: 20, start: [1, 1], route: ['E', 'E', 'E', 'E', 'E'], palette, maxOpacity: 0.5 }
    : { x0: 590, width: W - 590 + 80, height: H, radius: 25, start: [1, 5], route: ['E', 'E', 'NE', 'E', 'SE', 'E', 'NE', 'NE', 'E', 'SE', 'E', 'NE'], palette });

  return {
    h: H,
    body: [
      `<clipPath id="hero-clip"><rect width="${W}" height="${H}" rx="26"/></clipPath>`,
      rect(0, 0, W, H, { radius: 26, fill: palette.card }),
      `<g clip-path="url(#hero-clip)">${art.body}</g>`,
      ...texts,
      chips.body,
    ].join(''),
  };
}

function tiles(ctx) {
  const { ts, palette, M, inner, compact, model } = ctx;
  const columns = compact ? 2 : model.tiles.length;
  const dense = columns > 5;
  const gap = dense ? 10 : 12;
  const height = 152;
  const pad = dense ? 15 : 18;
  const rows = Math.ceil(model.tiles.length / columns);
  const parts = [];
  model.tiles.forEach((tile, i) => {
    const column = i % columns;
    const row = Math.floor(i / columns);
    const spansRow = compact && i === model.tiles.length - 1 && model.tiles.length % 2 === 1;
    const width = spansRow ? inner : (inner - gap * (columns - 1)) / columns;
    const x = M + (spansRow ? 0 : column * (width + gap));
    const y = row * (height + gap);
    const colorName = TILE_COLORS[i % TILE_COLORS.length];
    const textWidth = width - 2 * pad;
    parts.push(rect(x, y, width, height, { radius: 20, fill: palette.card }));
    if (tile.icon && hasGlyph(tile.icon)) {
      parts.push(`<circle cx="${round(x + width - pad - 14, 1)}" cy="${y + 28}" r="14" fill="${palette[colorName]}" opacity=".17"/>`);
      parts.push(glyph(tile.icon, x + width - pad - 14 - 8, y + 28 - 8, 16, palette[`${colorName}Ink`]));
    }
    const valueSize = dense ? 34 : 40;
    parts.push(ts.text(tile.value, x + pad, y + 78, { face: 'extrabold', size: valueSize, tracking: -1.4, fill: palette.ink }));
    const labelSize = dense ? 13.5 : 14.5;
    ts.wrap(tile.label, textWidth, { face: 'semibold', size: labelSize, maxLines: 2 }).forEach((text, n) => {
      parts.push(ts.text(text, x + pad, y + 100 + n * 18, { face: 'semibold', size: labelSize, fill: palette.ink }));
    });
    parts.push(ts.text(ts.truncate(tile.note, textWidth, { size: 12 }), x + pad, y + height - 16, { size: 12, fill: palette.muted }));
  });
  return { h: rows * (height + gap) - gap, body: parts.join('') };
}

function card(ctx, x, y, width, height) {
  return rect(x, y, width, height, { radius: 22, fill: ctx.palette.card });
}

function publishingCard(ctx, x, y, width, height) {
  const { ts, palette, model } = ctx;
  const years = model.publishing;
  const parts = [card(ctx, x, y, width, height)];
  const pad = 26;
  parts.push(ts.text('Publishing', x + pad, y + 44, { face: 'bold', size: 22, tracking: -0.4, fill: palette.ink }));
  const first = years[0]?.year ?? '';
  const subtitles = [
    `${model.articleCount} articles and reports since ${first}, plus books and ${model.videos.total} videos`,
    `${model.articleCount} articles and reports since ${first}, plus ${model.videos.total} videos`,
    `${model.articleCount} articles and reports since ${first}`,
  ];
  const subtitle = subtitles.find(text => ts.measure(text, { size: 14 }) <= width - 2 * pad) ?? subtitles.at(-1);
  parts.push(ts.text(subtitle, x + pad, y + 68, { size: 14, fill: palette.muted }));
  parts.push(publishingChart(ts, palette, {
    x: x + pad, y: y + 98, width: width - 2 * pad, height: height - 98 - 56, years, currentYear: Number(model.asOf.slice(0, 4)),
  }));
  const legendY = y + height - 26;
  let cursor = x + pad;
  for (const [label, color] of [['Blog posts and articles', palette.blue], ['Briefs, reports and books', palette.honey]]) {
    parts.push(rect(cursor, legendY - 10, 12, 12, { radius: 4, fill: color }));
    parts.push(ts.text(label, cursor + 19, legendY + 1, { size: 13, fill: palette.muted }));
    cursor += 19 + ts.measure(label, { size: 13 }) + 22;
  }
  return parts.join('');
}

function openSourceCard(ctx, x, y, width, height) {
  const { ts, palette, model } = ctx;
  const { openSource } = model;
  const parts = [card(ctx, x, y, width, height)];
  const pad = 26;
  const inner = width - 2 * pad;
  parts.push(ts.text('Open source', x + pad, y + 44, { face: 'bold', size: 22, tracking: -0.4, fill: palette.ink }));
  parts.push(ts.text(ts.truncate('Merged PRs in other people’s public repos', inner, { size: 14 }), x + pad, y + 68, { size: 14, fill: palette.muted }));

  const big = number(openSource.total);
  parts.push(ts.text(big, x + pad, y + 126, { face: 'extrabold', size: 52, tracking: -2, fill: palette.honeyInk }));
  const bigWidth = ts.measure(big, { face: 'extrabold', size: 52, tracking: -2 });
  parts.push(ts.text('merged pull requests', x + pad + bigWidth + 14, y + 108, { face: 'semibold', size: 15, fill: palette.ink }));
  parts.push(ts.text(`across ${openSource.repos.length} repositories`, x + pad + bigWidth + 14, y + 128, { size: 13.5, fill: palette.muted }));

  const rows = openSource.repos.slice(0, 5);
  const peak = Math.max(1, ...rows.map(row => row.count));
  const nameWidth = Math.min(220, inner * 0.66);
  const barX = x + pad + nameWidth + 8;
  const barWidth = x + width - pad - 28 - barX;
  rows.forEach((row, i) => {
    const rowY = y + 166 + i * 28;
    parts.push(ts.text(ts.truncate(row.repo, nameWidth, { face: 'medium', size: 13.5 }), x + pad, rowY + 4, { face: 'medium', size: 13.5, fill: palette.ink }));
    parts.push(rect(barX, rowY - 6, barWidth, 8, { radius: 4, fill: palette.line }));
    parts.push(rect(barX, rowY - 6, Math.max(8, (row.count / peak) * barWidth), 8, { radius: 4, fill: palette.honey }));
    parts.push(ts.text(String(row.count), x + width - pad, rowY + 4, { anchor: 'end', face: 'bold', size: 13.5, fill: palette.ink }));
  });

  const dividerY = y + 166 + rows.length * 28 + 4;
  parts.push(line(x + pad, dividerY, x + width - pad, dividerY, palette.line, { width: 1.2 }));
  const { contributions } = openSource;
  parts.push(ts.text(`${number(contributions.total)} GitHub contributions in the past year`, x + pad, dividerY + 30, { face: 'semibold', size: 14, fill: palette.ink }));
  parts.push(weeklyBars(palette, { x: x + pad, y: dividerY + 44, width: inner, height: 30, weeks: contributions.weeks }));
  return parts.join('');
}

function charts(ctx) {
  const { M, inner, compact } = ctx;
  if (compact) {
    const first = 330;
    const second = 404;
    return {
      h: first + 14 + second,
      body: `<g transform="translate(0 0)">${publishingCard(ctx, M, 0, inner, first)}</g><g transform="translate(0 ${first + 14})">${openSourceCard(ctx, M, 0, inner, second)}</g>`,
    };
  }
  const height = 404;
  const gap = 14;
  const right = 388;
  const left = inner - gap - right;
  return { h: height, body: publishingCard(ctx, M, 0, left, height) + openSourceCard(ctx, M + left + gap, 0, right, height) };
}

function heading(ctx, title, note) {
  const { ts, palette, M, compact } = ctx;
  const parts = [ts.text(title, M, 26, { face: 'bold', size: compact ? 23 : 26, tracking: -0.6, fill: palette.ink })];
  if (note) parts.push(ts.text(note, M, 51, { size: 14.5, fill: palette.muted }));
  return { body: parts.join(''), h: note ? 72 : 54 };
}

function work(ctx) {
  const { ts, palette, M, inner, compact, model } = ctx;
  const head = heading(ctx, 'Selected work', 'Books, courses, labs, videos and reports');
  const columns = compact ? 1 : 3;
  const gap = 12;
  const width = (inner - gap * (columns - 1)) / columns;
  const height = 124;
  const parts = [head.body];
  const items = model.featured.slice(0, compact ? model.featuredRows.compact : model.featuredRows.desktop);
  items.forEach((item, i) => {
    const kind = KINDS[item.kind] ?? KINDS.paper;
    const x = M + (i % columns) * (width + gap);
    const y = head.h + Math.floor(i / columns) * (height + gap);
    parts.push(rect(x, y, width, height, { radius: 20, fill: palette.card }));
    const chipWidth = ts.measure(kind.label, { face: 'bold', size: 11, tracking: 1 }) + 20;
    parts.push(rect(x + 18, y + 16, chipWidth, 24, { radius: 12, fill: palette[kind.color], opacity: 0.18 }));
    parts.push(ts.text(kind.label, x + 28, y + 32.5, { face: 'bold', size: 11, tracking: 1, fill: palette[kind.ink] }));
    parts.push(icon(kind.icon, x + width - 18 - 22, y + 16, 22, palette[kind.ink]));
    const lines = ts.wrap(item.title, width - 36, { face: 'bold', size: 17, maxLines: 2 });
    lines.forEach((text, n) => parts.push(ts.text(text, x + 18, y + 64 + n * 22, { face: 'bold', size: 17, tracking: -0.2, fill: palette.ink })));
    parts.push(ts.text(ts.truncate(item.meta, width - 36, { size: 13 }), x + 18, y + height - 16, { size: 13, fill: palette.muted }));
  });
  const rows = Math.ceil(items.length / columns);
  return { h: head.h + rows * (height + gap) - gap, body: parts.join('') };
}

function elsewhere(ctx) {
  const { ts, palette, M, inner, compact, model } = ctx;
  const entries = compact ? model.elsewhere.shownCompact : model.elsewhere.shown;
  if (!entries.length) return { h: 0, body: '' };
  const head = heading(ctx, 'Elsewhere', 'Articles I wrote, plus interviews and podcasts');
  const columns = compact ? 1 : 2;
  const gap = 12;
  const width = (inner - gap * (columns - 1)) / columns;
  const height = 98;
  const parts = [head.body];
  entries.forEach((entry, i) => {
    const kind = KINDS[entry.kind] ?? KINDS.article;
    const x = M + (i % columns) * (width + gap);
    const y = head.h + Math.floor(i / columns) * (height + gap);
    parts.push(rect(x, y, width, height, { radius: 20, fill: palette.card }));
    const chipWidth = ts.measure(kind.label, { face: 'bold', size: 11, tracking: 1 }) + 20;
    parts.push(rect(x + 18, y + 16, chipWidth, 24, { radius: 12, fill: palette[kind.color], opacity: 0.18 }));
    parts.push(ts.text(kind.label, x + 28, y + 32.5, { face: 'bold', size: 11, tracking: 1, fill: palette[kind.ink] }));
    const where = `${entry.outlet} · ${formatMonth(entry.date)}`;
    const whereWidth = width - 36 - chipWidth - 14;
    parts.push(ts.text(ts.truncate(where, whereWidth, { size: 12.5 }), x + width - 18, y + 32, { anchor: 'end', size: 12.5, fill: palette.muted }));
    ts.wrap(entry.title, width - 36, { face: 'bold', size: 15.5, maxLines: 2 }).forEach((text, n) => {
      parts.push(ts.text(text, x + 18, y + 64 + n * 20, { face: 'bold', size: 15.5, tracking: -0.15, fill: palette.ink }));
    });
  });
  const rows = Math.ceil(entries.length / columns);
  return { h: head.h + rows * (height + gap) - gap, body: parts.join('') };
}

function stage(ctx) {
  const { ts, palette, M, W, inner, compact, model } = ctx;
  const head = heading(ctx, 'On stage', 'Conferences, panels and webinars, newest first');
  const parts = [head.body];
  const rowsData = model.timeline.rows;
  const railX = compact ? M + 7 : M + 176;
  const textX = compact ? M + 28 : M + 200;
  const textWidth = W - M - textX;
  let y = head.h + 8;
  const rowTops = [];

  rowsData.forEach(event => {
    const badge = event.badge ? { text: event.badge, award: true } : event.upcoming ? { text: 'UPCOMING', award: false } : null;
    const dates = formatRange(event.date, event.endDate);
    const dateColor = event.upcoming ? palette.honeyInk : palette.muted;
    rowTops.push(y + (compact ? 12 : 18));
    const badgeWidth = !badge ? 0
      : badge.award ? ts.measure(badge.text, { face: 'bold', size: 12.5 }) + 46
        : ts.measure(badge.text, { face: 'bold', size: 11, tracking: 1 }) + 24;

    if (compact) {
      parts.push(ts.text(dates, textX, y + 17, { face: 'semibold', size: 13, fill: dateColor }));
    } else {
      parts.push(ts.text(dates, railX - 24, y + 23, { anchor: 'end', face: 'semibold', size: 14, fill: dateColor }));
    }
    const dotY = y + (compact ? 12 : 18);
    if (event.upcoming) parts.push(`<circle cx="${railX}" cy="${dotY}" r="10" fill="${palette.honey}" opacity=".25"/>`);
    const dotFill = event.kind === 'webinar' ? palette.paper : event.upcoming ? palette.honey : palette.blue;
    const dotStroke = event.upcoming ? palette.honey : palette.blue;
    parts.push(`<circle cx="${railX}" cy="${dotY}" r="5.5" fill="${dotFill}" stroke="${dotStroke}" stroke-width="2.4"/>`);

    const titleY = y + (compact ? 38 : 23);
    const titleWidth = compact ? textWidth : textWidth - (badgeWidth ? badgeWidth + 16 : 0);
    const titleLines = compact ? ts.wrap(event.title, titleWidth, { face: 'bold', size: 15.5, maxLines: 2 }) : [ts.truncate(event.title, titleWidth, { face: 'bold', size: 16.5 })];
    titleLines.forEach((text, n) => parts.push(ts.text(text, textX, titleY + n * 20, { face: 'bold', size: compact ? 15.5 : 16.5, fill: palette.ink })));
    const detailY = titleY + (compact ? titleLines.length * 20 : 21);
    const detailLines = compact
      ? ts.wrap(event.detail, textWidth, { size: 13.5, maxLines: 2 })
      : [ts.truncate(event.detail, textWidth, { size: 13.5 })];
    detailLines.forEach((text, n) => parts.push(ts.text(text, textX, detailY + n * 18, { size: 13.5, fill: palette.muted })));
    const lastDetailY = detailY + (detailLines.length - 1) * 18;

    if (badge) {
      const badgeX = compact ? textX : W - M - badgeWidth;
      const badgeY = compact ? lastDetailY + 10 : y + 4;
      parts.push(rect(badgeX, badgeY, badgeWidth, 26, { radius: 13, fill: palette.honey, opacity: 0.2 }));
      if (badge.award) {
        parts.push(icon('award', badgeX + 11, badgeY + 5, 16, palette.honeyInk));
        parts.push(ts.text(badge.text, badgeX + 33, badgeY + 17.5, { face: 'bold', size: 12.5, fill: palette.honeyInk }));
      } else {
        parts.push(ts.text(badge.text, badgeX + badgeWidth / 2, badgeY + 17.5, { anchor: 'middle', face: 'bold', size: 11, tracking: 1, fill: palette.honeyInk }));
      }
    }
    y += compact ? (badge ? lastDetailY + 36 : lastDetailY + 4) - y + 20 : 60;
  });

  // The rail goes in first so the dots sit on top of it.
  if (rowTops.length > 1) parts.unshift(line(railX, rowTops[0], railX, rowTops.at(-1), palette.line, { width: 2 }));
  return { h: y + 4, body: parts.join('') };
}

function credentials(ctx) {
  const { palette, M, inner, model } = ctx;
  if (!model.credentials.length) return { h: 0, body: '' };
  const head = heading(ctx, 'Credentials');
  const chips = pills(ctx, model.credentials, {
    x: M, y: head.h, maxWidth: inner, fill: palette.card, stroke: undefined, size: 14, iconColor: palette.honeyInk,
  });
  return { h: head.h + chips.height, body: head.body + chips.body };
}

function footer(ctx) {
  const { ts, palette, M, W, compact, model } = ctx;
  const parts = [
    line(M, 0, W - M, 0, palette.line, { width: 1.2 }),
    ts.text(`@${model.profile.login}`, M, 38, { face: 'mono', size: compact ? 16 : 17, fill: palette.honeyInk }),
    ts.text(`Updated ${formatDate(model.updated)}`, W - M, 38, { anchor: 'end', size: 13.5, fill: palette.muted }),
    ts.text(compact ? 'Built from public data by GitHub Actions' : 'Built from public data and refreshed by a GitHub Actions workflow', M, 62, { size: 12.5, fill: palette.muted }),
  ];
  return { h: 76, body: parts.join('') };
}

function description(model) {
  const next = model.timeline.upcoming[0];
  return [
    `${model.profile.name}. ${model.profile.tagline}`,
    `${model.profile.role}, ${model.profile.company}.`,
    ...model.tiles.map(tile => `${tile.value} ${tile.label}.`),
    next ? `Next up: ${next.title}, ${formatRange(next.date, next.endDate)}.` : '',
  ].filter(Boolean).join(' ');
}

export function renderDashboard(model, { compact = false, theme = 'light' } = {}) {
  const ctx = makeContext(model, { compact, theme });
  const blocks = [hero, tiles, charts, work, elsewhere, stage, credentials, footer];
  const placed = [];
  let y = 0;
  for (const block of blocks) {
    const { h, body } = block(ctx);
    if (!h) continue;
    placed.push(`<g transform="translate(0 ${y})">${body}</g>`);
    y += h + (block === footer ? 0 : ctx.gap) + (block === stage ? 6 : 0);
  }
  const height = Math.ceil(y + 6);
  const { W, palette } = ctx;
  if (ctx.ts.missing.size) console.warn(`Skipped characters the bundled fonts cannot draw: ${[...ctx.ts.missing].join(' ')}`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${height}" viewBox="0 0 ${W} ${height}" role="img" aria-labelledby="title desc">
<title id="title">${escapeXml(model.profile.name)} on GitHub</title>
<desc id="desc">${escapeXml(description(model))}</desc>
<defs><style>@media (prefers-reduced-motion: reduce){.motion{display:none}}</style>${ctx.ts.defs()}</defs>
${rect(0, 0, W, height, { fill: palette.paper })}
${placed.join('\n')}
</svg>
`;
}
