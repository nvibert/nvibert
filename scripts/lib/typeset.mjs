import { readFileSync } from 'node:fs';
import opentype from 'opentype.js';

// GitHub serves README images in a sandbox: no web fonts, no external files. Every
// character is therefore drawn as an SVG path from the bundled (SIL OFL) fonts, so the
// dashboard looks identical on every device. Glyph outlines are defined once per
// document and re-used, which keeps the files small.

const FACES = {
  regular: ['inter-latin-400-normal.woff', 'a'],
  medium: ['inter-latin-500-normal.woff', 'b'],
  semibold: ['inter-latin-600-normal.woff', 'c'],
  bold: ['inter-latin-700-normal.woff', 'd'],
  extrabold: ['inter-latin-800-normal.woff', 'e'],
  mono: ['jetbrains-mono-latin-500-normal.woff', 'm'],
};

const loaded = new Map();

function face(name) {
  if (!FACES[name]) throw new Error(`Unknown font face "${name}"`);
  if (!loaded.has(name)) {
    const bytes = readFileSync(new URL(`../../assets/fonts/${FACES[name][0]}`, import.meta.url));
    loaded.set(name, opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)));
  }
  return loaded.get(name);
}

export const round = (value, places = 1) => {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
};

export class Typesetter {
  #glyphs = new Map();

  /** Characters the bundled fonts could not draw. They are skipped rather than printed as a box. */
  missing = new Set();

  /** Lays out a string and returns glyph positions in font units plus the width in px. */
  #layout(text, { face: faceName = 'regular', size = 16, tracking = 0 } = {}) {
    const font = face(faceName);
    const scale = size / font.unitsPerEm;
    const drawable = [...String(text)].filter(ch => {
      const known = !ch.trim() || font.charToGlyphIndex(ch) !== 0;
      if (!known) this.missing.add(ch);
      return known;
    }).join('');
    const glyphs = font.stringToGlyphs(drawable);
    const trackingUnits = tracking / scale;
    const placed = [];
    let cursor = 0;
    glyphs.forEach((glyph, i) => {
      placed.push({ glyph, at: cursor });
      cursor += glyph.advanceWidth ?? 0;
      if (i < glyphs.length - 1) cursor += font.getKerningValue(glyph, glyphs[i + 1]) + trackingUnits;
    });
    return { placed, width: cursor * scale, scale, faceName };
  }

  measure(text, options) {
    return this.#layout(text, options).width;
  }

  /** Characters the bundled fonts cannot draw (they would render as a blank box). */
  unsupported(text, faceName = 'regular') {
    const font = face(faceName);
    return [...new Set([...String(text)].filter(ch => ch.trim() && font.charToGlyphIndex(ch) === 0))];
  }

  /**
   * Draws one line of text. `x` is the left edge, centre or right edge depending on
   * `anchor`; `y` is the baseline.
   */
  text(text, x, y, { anchor = 'start', fill = 'currentColor', opacity, ...font } = {}) {
    const { placed, width, scale, faceName } = this.#layout(text, font);
    if (!placed.length) return '';
    const left = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
    const uses = [];
    for (const { glyph, at } of placed) {
      if (!glyph.path.commands.length) continue;
      const key = `${faceName}:${glyph.index}`;
      if (!this.#glyphs.has(key)) {
        const d = glyph.getPath(0, 0, face(faceName).unitsPerEm).toPathData(0);
        this.#glyphs.set(key, { id: `${FACES[faceName][1]}${glyph.index.toString(36)}`, d });
      }
      uses.push(`<use href="#${this.#glyphs.get(key).id}" x="${Math.round(at)}"/>`);
    }
    const alpha = opacity === undefined ? '' : ` fill-opacity="${opacity}"`;
    return `<g transform="translate(${round(left, 2)} ${round(y, 2)}) scale(${round(scale, 5)})" fill="${fill}"${alpha}>${uses.join('')}</g>`;
  }

  /** Splits text into lines no wider than `maxWidth`. The last line is ellipsised when `maxLines` is hit. */
  wrap(text, maxWidth, { maxLines = Infinity, ...font } = {}) {
    const lines = [];
    let current = '';
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
      const trial = current ? `${current} ${word}` : word;
      if (!current || this.measure(trial, font) <= maxWidth) {
        current = trial;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    if (lines.length > maxLines) {
      lines.push(this.truncate(lines.splice(maxLines - 1).join(' '), maxWidth, font));
    }
    return lines.map(line => this.truncate(line, maxWidth, font));
  }

  /** Shortens text with an ellipsis so that it fits in `maxWidth`. */
  truncate(text, maxWidth, font) {
    const value = String(text);
    if (this.measure(value, font) <= maxWidth) return value;
    const clip = end => value.slice(0, end).trimEnd().replace(/[.,:;·-]+$/, '');
    let end = value.length;
    while (end > 1 && this.measure(`${clip(end)}…`, font) > maxWidth) end--;
    return `${clip(end)}…`;
  }

  /** The shared glyph outlines. Place once, inside the root <defs>. */
  defs() {
    return [...this.#glyphs.values()].sort((a, b) => a.id.localeCompare(b.id))
      .map(({ id, d }) => `<path id="${id}" d="${d}"/>`).join('');
  }
}
