import { DOMParser } from '@xmldom/xmldom';

const MAX_BYTES = 300_000;

/**
 * Refuses to let a broken dashboard reach the repository. GitHub shows README images in a
 * sandbox, so the files must be well-formed, self-contained and free of anything active.
 */
export function assertValidSvg(svg, name = 'SVG') {
  const problems = [];
  const parseErrors = [];
  try {
    new DOMParser({ onError: (level, message) => parseErrors.push(`${level}: ${message}`) })
      .parseFromString(svg, 'image/svg+xml');
  } catch (error) {
    parseErrors.push(error.message);
  }
  if (parseErrors.length) problems.push(`not well-formed XML (${parseErrors[0]})`);

  if (/NaN|undefined|\[object/.test(svg)) problems.push('contains NaN, undefined or [object]');
  if (/(?:href|src)="https?:|url\(\s*['"]?https?:|@import/i.test(svg)) problems.push('refers to something outside the file');
  if (/<(script|image|foreignObject)\b/i.test(svg)) problems.push('contains a script, bitmap or foreign object');
  if (!svg.includes('prefers-reduced-motion')) problems.push('the animation does not respect reduced motion');
  if (Buffer.byteLength(svg) > MAX_BYTES) problems.push(`is ${Buffer.byteLength(svg)} bytes (limit ${MAX_BYTES})`);

  const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map(match => match[1]);
  if (new Set(ids).size !== ids.length) problems.push('has duplicate ids');
  const defined = new Set(ids);
  const missing = [...new Set([...svg.matchAll(/<use href="#([^"]+)"/g)].map(match => match[1]))].filter(id => !defined.has(id));
  if (missing.length) problems.push(`uses undefined outlines (${missing.slice(0, 3).join(', ')})`);

  if (problems.length) throw new Error(`${name} failed validation: ${problems.join('; ')}`);
}
