// Checks that the browser version of the sales model still matches the Python original.
// Run from the project folder: node --test tests/models.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FEATURES, parseModel, predictRow } from '../js/sales-model.js';

const read = (path) => { const b = readFileSync(new URL(path, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const expected = JSON.parse(readFileSync(new URL('models.json', import.meta.url)));

test('store sales matches LightGBM', () => {
  const trees = parseModel(read('../assets/lab/sales_model.bin'));
  for (const { x, units } of expected.sales) {
    const row = FEATURES.map((_, i) => x[i] ?? 0);
    assert.ok(Math.abs(predictRow(trees, row) - units) < 1e-6 * (1 + units));
  }
});
