import { brands, lucide } from './icons.mjs';
import { round } from './typeset.mjs';

// Characters that are not allowed in XML 1.0 documents (control characters and two non-characters).
const XML_INVALID = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

export const escapeXml = value => String(value ?? '')
  .replace(XML_INVALID, '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&apos;');

export function rect(x, y, width, height, { radius = 0, fill = 'none', stroke, strokeWidth, opacity, extra = '' } = {}) {
  const attrs = [`x="${round(x, 2)}"`, `y="${round(y, 2)}"`, `width="${round(width, 2)}"`, `height="${round(height, 2)}"`];
  if (radius) attrs.push(`rx="${radius}"`);
  attrs.push(`fill="${fill}"`);
  if (stroke) attrs.push(`stroke="${stroke}"`, `stroke-width="${strokeWidth ?? 1}"`);
  if (opacity !== undefined) attrs.push(`opacity="${opacity}"`);
  return `<rect ${attrs.join(' ')}${extra}/>`;
}

export const line = (x1, y1, x2, y2, stroke, { width = 1, opacity, dash } = {}) =>
  `<path d="M${round(x1, 2)} ${round(y1, 2)}L${round(x2, 2)} ${round(y2, 2)}" stroke="${stroke}" stroke-width="${width}"`
  + `${opacity === undefined ? '' : ` opacity="${opacity}"`}${dash ? ` stroke-dasharray="${dash}"` : ''} fill="none"/>`;

/** A 24x24 Lucide stroke icon scaled to `size` pixels with its top-left at (x, y). */
export function icon(name, x, y, size, color, { strokeWidth = 2 } = {}) {
  if (!lucide[name]) throw new Error(`Unknown icon "${name}"`);
  return `<g aria-hidden="true" transform="translate(${round(x, 2)} ${round(y, 2)}) scale(${round(size / 24, 4)})" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${lucide[name]}</g>`;
}

/** A filled Simple Icons brand glyph (24x24 grid). */
export function brand(name, x, y, size, color) {
  if (!brands[name]) throw new Error(`Unknown brand icon "${name}"`);
  return `<path aria-hidden="true" transform="translate(${round(x, 2)} ${round(y, 2)}) scale(${round(size / 24, 4)})" fill="${color}" d="${brands[name].path}"/>`;
}

/** An icon from either set, so that config can name any of them. */
export function glyph(name, x, y, size, color) {
  if (brands[name]) return brand(name, x, y, size, color);
  return icon(name, x, y, size, color, { strokeWidth: 2 });
}

export const hasGlyph = name => Boolean(brands[name] || lucide[name]);
