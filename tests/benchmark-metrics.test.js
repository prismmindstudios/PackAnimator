import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize, frameSummary } from '../benchmarks/metrics.js';

test('benchmark summary reports nearest-rank percentiles without modifying input', () => {
  const data = [20, 1, 4, 2];
  assert.deepEqual(summarize(data), { count: 4, mean: 6.75, p50: 2, p95: 20, max: 20 });
  assert.deepEqual(data, [20, 1, 4, 2]);
});
test('benchmark summaries distinguish absent data from zero and reject invalid samples', () => {
  assert.equal(frameSummary([]).callbackFps, null);
  assert.equal(frameSummary([0]).callbackFps, null);
  assert.equal(frameSummary([10, 20]).callbackFps, 1000 / 15);
  for (const value of [NaN, -1, Infinity, '10']) assert.throws(() => summarize([value]), TypeError);
});
