import assert from 'node:assert/strict';
import { getContainedFrameSize } from '../src/utils/exporter';

const ratios = [
  { label: 'landscape 16:9', ratio: 16 / 9, expectedWidth: 960, expectedHeight: 540 },
  { label: 'portrait 9:16', ratio: 9 / 16, expectedWidth: 303.75, expectedHeight: 540 },
  { label: '4:3', ratio: 4 / 3, expectedWidth: 720, expectedHeight: 540 },
  { label: 'square 1:1', ratio: 1, expectedWidth: 540, expectedHeight: 540 },
];

for (const item of ratios) {
  const fit = getContainedFrameSize(1600, 540, item.ratio);
  assert.ok(Math.abs(fit.width - item.expectedWidth) < 0.001, item.label + ' width');
  assert.ok(Math.abs(fit.height - item.expectedHeight) < 0.001, item.label + ' height');
  assert.ok(Math.abs(fit.width / fit.height - item.ratio) < 1e-10, item.label + ' must not stretch');
  assert.ok(fit.width <= 1600 && fit.height <= 540, item.label + ' must fit viewport');
}

const narrowLandscape = getContainedFrameSize(700, 360, 16 / 9);
assert.ok(Math.abs(narrowLandscape.width - 640) < 0.001);
assert.ok(Math.abs(narrowLandscape.height - 360) < 0.001);
assert.ok(Math.abs(narrowLandscape.width / narrowLandscape.height - 16 / 9) < 1e-10);

const narrowPortrait = getContainedFrameSize(300, 700, 9 / 16);
assert.ok(Math.abs(narrowPortrait.width - 300) < 0.001);
assert.ok(Math.abs(narrowPortrait.height - 533.3333333333) < 0.001);
assert.ok(Math.abs(narrowPortrait.width / narrowPortrait.height - 9 / 16) < 1e-10);

for (const invalid of [
  getContainedFrameSize(0, 500, 16 / 9),
  getContainedFrameSize(500, 0, 16 / 9),
  getContainedFrameSize(500, 500, 0),
  getContainedFrameSize(Number.NaN, 500, 1),
]) {
  assert.deepEqual(invalid, { width: 0, height: 0 });
}

console.log('Stage aspect-ratio fitting passed for landscape, portrait, 4:3 and square layouts.');
