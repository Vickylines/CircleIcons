import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import renderer from '../build/generated/teavm/js/renderer.js';

const { prepareIcon, extractMask, stretchContrast } = renderer;
const seed = n => {
  let x = n;
  return () => (x = Math.imul(x, 1664525) + 1013904223 | 0);
};
const random = seed(83);
const rgb = (r, g, b) => (255 << 24) | (r << 16) | (g << 8) | b;
const target = (x, y) => Math.abs(x - .50) + Math.abs(y - .50) < .19;
const samples = [
  ['empty', () => 0],
  ['uniform plate', () => -1],
  ['subpixel alpha', (x, y) => ((x * 255) << 24) | 0x7f88e2],
  ['offset shape', (x, y) => Math.hypot(x - .6, y - .48) < .28 ? -1 : 0],
  ['equal RGB sum', (x, y) => target(x, y) ? 0xffeb9c14 : 0xff2281f8],
  ['gradient', (x, y) => target(x, y) ? -1 : rgb(62 + 135 * x, 126 - 90 * y, 129 + 20 * x + 80 * y)],
  ['enclosed background', (x, y) => Math.abs(Math.hypot(x - .5, y - .5) - .2) < .05 ? -1 : 0xff1074aa],
  ['nonlinear edge', (x, y) => rgb(130 + 95 * Math.sin(9 * x), 26 + y * 183, 53)],
  ...Array.from({ length: 12 }, (_, i) => ['texture ' + i,
    (x, y) => x < i / 56 || y > 1 - i / 63 ? 0 : (random() | 0xff000000)]),
];
const raster = (size, color) => Int32Array.from({ length: size * size }, (_, n) =>
  color((n % size) / size, Math.floor(n / size) / size));
const cases = samples.map(([name, color]) => ({
  name, tile: raster(256, color), mask: raster(128, color), alpha: Int8Array.from({ length: 128 * 128 }, random),
}));
const bytes = array => Buffer.from(array.buffer, array.byteOffset, array.byteLength);
const input = Buffer.concat([Buffer.from([cases.length]),
  ...cases.flatMap(c => [bytes(c.tile), bytes(c.mask), bytes(c.alpha)])]);
const oracle = spawnSync('java', ['-cp', ['main', 'test'].map(t => 'build/classes/java/' + t).join(delimiter),
  'com.yusd.circleicons.PixelOracle'], {
  cwd: fileURLToPath(new URL('..', import.meta.url)), input, maxBuffer: 32 * 1024 * 1024,
});
assert.equal(oracle.status, 0, String(oracle.stderr));
const expected = oracle.stdout;
let offset = 0;
const paths = new Set(), modes = new Set();

for (const { name, tile, mask, alpha } of cases) {
  const bg = new Int32Array(64 * 64), box = new Float64Array(6);
  const path = prepareIcon(tile, bg, box), mode = extractMask(mask);
  stretchContrast(alpha);
  assert.equal(path, ['EMPTY', 'GRADIENT', 'SOLID', 'ALPHA'][expected[offset++]], name);
  assert.equal(mode, ['KEEP', 'MASK', 'MONOCHROME'][expected[offset++]], name);
  paths.add(path);
  modes.add(mode);
  for (const v of box) {
    assert.ok(Math.abs(v - expected.readDoubleLE(offset)) < 1e-6, name + ' crop ' + v);
    offset += 8;
  }
  for (const [label, array] of Object.entries({ tile, mask, bg, alpha })) {
    const data = bytes(array);
    const reference = expected.subarray(offset, offset + data.length);
    const first = data.equals(reference) ? -1 : data.findIndex((v, i) => v !== reference[i]);
    assert.equal(first, -1, name + ' ' + label + ' differs at byte ' + first);
    offset += data.length;
  }
}
assert.equal(offset, expected.length);
assert.equal(paths.size, 4);
assert.equal(modes.size, 3);
console.log(cases.length + ' JVM/browser pairs passed, ' + offset + ' bytes checked.');
