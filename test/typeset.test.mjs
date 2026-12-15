import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Typesetter } from '../scripts/lib/typeset.mjs';

test('measures text and respects tracking', () => {
  const ts = new Typesetter();
  const plain = ts.measure('Cilium', { face: 'bold', size: 20 });
  assert.ok(plain > 40 && plain < 100);
  assert.ok(ts.measure('Cilium', { face: 'bold', size: 20, tracking: -1 }) < plain);
  assert.ok(ts.measure('Cilium', { face: 'bold', size: 40 }) > plain * 1.9);
});

test('draws glyph references and defines each outline once', () => {
  const ts = new Typesetter();
  const first = ts.text('Hello', 10, 20, { face: 'regular', size: 16, fill: '#123456' });
  ts.text('Hello again', 10, 40, { face: 'regular', size: 16 });
  assert.match(first, /<g transform="translate\(10 20\) scale\([\d.]+\)" fill="#123456">/);
  assert.equal((first.match(/<use /g) ?? []).length, 5);
  const defs = ts.defs();
  assert.equal(new Set(defs.match(/id="[^"]+"/g)).size, (defs.match(/<path /g) ?? []).length, 'ids are unique');
  assert.ok(!/NaN|undefined/.test(first + defs));
});

test('anchors text at the end and the middle', () => {
  const ts = new Typesetter();
  const width = ts.measure('Right', { size: 16 });
  const x = (svg) => Number(svg.match(/translate\(([-\d.]+) /)[1]);
  assert.ok(Math.abs(x(ts.text('Right', 100, 0, { anchor: 'end' })) - (100 - width)) < 0.05);
  assert.ok(Math.abs(x(ts.text('Right', 100, 0, { anchor: 'middle' })) - (100 - width / 2)) < 0.05);
});

test('wraps and truncates to a maximum width', () => {
  const ts = new Typesetter();
  const font = { face: 'medium', size: 16 };
  const text = 'Connecting and Securing MCP Servers on Kubernetes with Cilium and Tetragon';
  const lines = ts.wrap(text, 220, { ...font, maxLines: 2 });
  assert.equal(lines.length, 2);
  for (const line of lines) assert.ok(ts.measure(line, font) <= 220 + 0.01, line);
  assert.ok(lines[1].endsWith('…'), 'overflow is ellipsised');
  assert.deepEqual(ts.wrap('Short title', 220, font), ['Short title']);
  assert.equal(ts.truncate('Short', 200, font), 'Short');
});

test('skips characters the fonts cannot draw and remembers them', () => {
  const ts = new Typesetter();
  assert.deepEqual(ts.unsupported('Kubernetes 网络').sort(), ['网', '络'].sort());
  const svg = ts.text('Kubernetes 网络', 0, 0);
  assert.ok(svg.includes('<use '));
  assert.deepEqual([...ts.missing].sort(), ['网', '络'].sort());
});

test('covers the characters used in the house style', () => {
  const ts = new Typesetter();
  const sample = 'Raphaël Pinson · 8–12 Feb 2027 · 3× · It’s “quoted” … O\'Reilly #22990 @nvibert 4.8+';
  for (const face of ['regular', 'medium', 'semibold', 'bold', 'extrabold']) assert.deepEqual(ts.unsupported(sample, face), [], face);
});
