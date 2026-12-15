import { round } from './typeset.mjs';

// The hero illustration: a honeycomb (a nod to Cilium's hexagon and to the eBee) with one
// highlighted route, and a packet that travels along it. It is generated with a fixed
// seed, so the picture only changes when this file does.

const SQRT3 = Math.sqrt(3);

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Neighbour offsets for an "odd-r" layout (odd rows are shifted half a cell right).
const STEPS = {
  E: () => [1, 0],
  W: () => [-1, 0],
  NE: row => [row % 2 ? 1 : 0, -1],
  NW: row => [row % 2 ? 0 : -1, -1],
  SE: row => [row % 2 ? 1 : 0, 1],
  SW: row => [row % 2 ? 0 : -1, 1],
};

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));

export function honeycomb({ x0, width, height, radius, start, route, palette, seed = 11, maxOpacity = 1 }) {
  const cellWidth = SQRT3 * radius;
  const rowHeight = 1.5 * radius;
  const centre = ([col, row]) => [x0 + col * cellWidth + (row % 2 ? cellWidth / 2 : 0), row * rowHeight];

  // Vertices of a pointy-top hexagon relative to its centre, as relative path steps.
  const corners = Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 180) * (60 * i - 90);
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  });
  const outline = corners.slice(1).map(([x, y], i) => `l${round(x - corners[i][0], 1)} ${round(y - corners[i][1], 1)}`).join('') + 'z';
  const hexPath = ([cx, cy]) => `M${round(cx + corners[0][0], 1)} ${round(cy + corners[0][1], 1)}${outline}`;

  const cols = Math.ceil(width / cellWidth) + 2;
  const rows = Math.ceil(height / rowHeight) + 2;
  const fade = cx => clamp((cx - x0) / (width * 0.62)) ** 1.6 * maxOpacity;

  // Route cells, walked from the start cell.
  const cells = [start];
  for (const step of route) {
    const [col, row] = cells.at(-1);
    const [dc, dr] = STEPS[step](row);
    cells.push([col + dc, row + dr]);
  }
  const onRoute = new Set(cells.map(cell => cell.join(',')));

  const rand = random(seed);
  const levels = 5;
  const lines = Array.from({ length: levels }, () => []);
  const tints = Array.from({ length: 3 }, () => []);
  for (let row = -1; row < rows; row++) {
    for (let col = -1; col < cols; col++) {
      const c = centre([col, row]);
      const key = `${col},${row}`;
      const level = Math.min(levels - 1, Math.floor(fade(c[0]) * levels));
      if (onRoute.has(key)) continue;
      lines[level].push(hexPath(c));
      if (rand() < 0.2 && fade(c[0]) > 0.15) tints[Math.floor(rand() * tints.length)].push(hexPath(c));
    }
  }

  const strokeOpacity = level => round(((level + 1) / levels) * 0.34, 2);
  const tintOpacity = [0.08, 0.15, 0.24];
  const parts = [
    ...lines.map((paths, level) => paths.length
      ? `<path d="${paths.join('')}" fill="none" stroke="${palette.honey}" stroke-width="1.2" stroke-opacity="${strokeOpacity(level)}"/>` : ''),
    ...tints.map((paths, i) => paths.length
      ? `<path d="${paths.join('')}" fill="${palette.honey}" fill-opacity="${tintOpacity[i]}"/>` : ''),
  ];

  const points = cells.map(centre);
  const routeHexes = points.map(hexPath).join('');
  const polyline = points.map(([x, y], i) => `${i ? 'L' : 'M'}${round(x, 1)} ${round(y, 1)}`).join('');
  parts.push(
    `<path d="${routeHexes}" fill="${palette.honey}" fill-opacity=".2" stroke="${palette.honey}" stroke-width="1.6" stroke-opacity=".75"/>`,
    `<path d="${polyline}" fill="none" stroke="${palette.honey}" stroke-opacity=".22" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<path d="${polyline}" fill="none" stroke="${palette.honey}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
    points.map(([x, y], i) => `<circle cx="${round(x, 1)}" cy="${round(y, 1)}" r="${i === 0 || i === points.length - 1 ? 6 : 3.4}" fill="${palette.card}" stroke="${palette.honey}" stroke-width="2.4"/>`).join(''),
  );

  // The packet: a bright head with a short fading tail. Every element starts "already running"
  // (negative begin), so nothing flashes at the corner of the picture before it begins.
  // Hidden for people who prefer reduced motion.
  const motion = (begin, r, opacity, fill) => `<circle r="${r}" fill="${fill}" opacity="${opacity}"><animateMotion dur="7s" begin="${begin}s" repeatCount="indefinite" path="${polyline}"/></circle>`;
  const packet = [
    motion(-0.15, 3, 0.3, palette.honey),
    motion(-0.3, 4, 0.5, palette.honey),
    motion(-0.45, 5, 0.75, palette.honey),
    motion(-0.6, 14, 0.22, palette.honey),
    motion(-0.6, 7, 1, palette.honey),
    motion(-0.6, 2.6, 1, palette.paper),
  ].join('');
  parts.push(`<g class="motion">${packet}</g>`);

  return { body: parts.join(''), end: points.at(-1) };
}
