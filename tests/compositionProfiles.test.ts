import assert from 'node:assert/strict';
import type { AspectRatioId } from '../src/types';
import { getExportDimensions } from '../src/utils/exporter';
import {
  fitCompositionRect,
  getCompositionFrame,
  getCompositionProfile,
} from '../src/visuals/compositionProfiles';

const ratios: AspectRatioId[] = ['16:9', '9:16', '4:3', '1:1'];
const expectedLayouts = ['landscape', 'portrait', 'classic', 'square'];

for (let index = 0; index < ratios.length; index++) {
  const ratio = ratios[index];
  const profile = getCompositionProfile(ratio);
  assert.equal(profile.id, ratio);
  assert.equal(profile.layout, expectedLayouts[index]);

  for (const resolution of ['1080p', '2k', '4k'] as const) {
    const dimensions = getExportDimensions(resolution, ratio);
    const expectedAspect = ratio === '16:9' ? 16 / 9
      : ratio === '9:16' ? 9 / 16
        : ratio === '4:3' ? 4 / 3 : 1;
    assert.ok(
      Math.abs(dimensions.width / dimensions.height - expectedAspect) < 1e-10,
      `${resolution} ${ratio} output dimensions must preserve the requested aspect ratio.`
    );

    const frame = getCompositionFrame(profile, dimensions.width, dimensions.height);
    const { top, right, bottom, left } = profile.safeInsets;
    assert.ok(frame.x >= dimensions.width * left - 0.001);
    assert.ok(frame.y >= dimensions.height * top - 0.001);
    assert.ok(frame.x + frame.width <= dimensions.width * (1 - right) + 0.001);
    assert.ok(frame.y + frame.height <= dimensions.height * (1 - bottom) + 0.001);
    assert.ok(frame.focalX >= frame.x && frame.focalX <= frame.x + frame.width);
    assert.ok(frame.focalY >= frame.y && frame.focalY <= frame.y + frame.height);
    assert.ok(frame.width > 0 && frame.height > 0);
  }
}

const portrait = getCompositionProfile('9:16');
assert.ok(portrait.safeInsets.bottom > portrait.safeInsets.top,
  'Portrait leaves a larger lower destination-safe reserve for platform chrome.');
assert.ok(portrait.safeInsets.left > 0 && portrait.safeInsets.right > 0,
  'Portrait keeps horizontal content away from screen edges.');

const wideBounds = { x: 20, y: 40, width: 900, height: 500 };
const wideFit = fitCompositionRect(wideBounds, 16 / 9);
assert.equal(wideFit.height, 500);
assert.ok(Math.abs(wideFit.width / wideFit.height - 16 / 9) < 1e-10);
assert.ok(wideFit.x > wideBounds.x);
assert.equal(wideFit.y, wideBounds.y);

const squareFit = fitCompositionRect({ x: 0, y: 0, width: 420, height: 900 }, 1);
assert.equal(squareFit.width, 420);
assert.equal(squareFit.height, 420);
assert.equal(squareFit.x, 0);
assert.equal(squareFit.y, 240);

const tallFit = fitCompositionRect({ x: 0, y: 0, width: 400, height: 200 }, 9 / 16);
assert.equal(tallFit.width, 112.5);
assert.equal(tallFit.height, 200);
assert.equal(tallFit.x, 143.75);
assert.equal(tallFit.y, 0);

assert.deepEqual(getCompositionFrame(portrait, 0, 1920), {
  x: 0, y: 0, width: 0, height: 0, focalX: 0, focalY: 0,
});
assert.deepEqual(fitCompositionRect({ x: 0, y: 0, width: 0, height: 100 }, 1), {
  x: 0, y: 0, width: 0, height: 0,
});
assert.deepEqual(fitCompositionRect({ x: 0, y: 0, width: 100, height: 100 }, Number.NaN), {
  x: 0, y: 0, width: 0, height: 0,
});

process.stdout.write('Composition profiles passed: all native output ratios, safe-area bounds, focal points and aspect-preserving layout fits.\n');
