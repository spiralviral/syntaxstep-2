import assert from 'node:assert/strict';
import { EngineEventBridge } from '../src/audio/engineEvents';

async function run(): Promise<void> {
  const target = new EventTarget();
  const jumps: number[] = [];
  const songSteps: number[] = [];
  let playing = true;
  const bridge = new EngineEventBridge({
    onJump: (step) => jumps.push(step),
    onSongStep: (step) => songSteps.push(step),
  }, target);

  const validJump = Object.assign(new Event('syntaxstep-jump'), { detail: 32 });
  target.dispatchEvent(validJump);
  target.dispatchEvent(Object.assign(new Event('syntaxstep-jump'), { detail: -1 }));
  target.dispatchEvent(Object.assign(new Event('syntaxstep-jump'), { detail: 1.5 }));
  assert.deepEqual(jumps, [32], 'Only non-negative integer arrangement jumps are accepted.');

  bridge.scheduleSongStep(16, 15, () => playing);
  bridge.invalidate();
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.deepEqual(songSteps, [], 'Invalidating playback cancels previously scheduled UI events.');

  bridge.scheduleSongStep(48, 0, () => playing);
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.deepEqual(songSteps, [48], 'Current-generation song events are delivered.');

  playing = false;
  bridge.scheduleSongStep(64, 0, () => playing);
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.deepEqual(songSteps, [48], 'Stopped playback does not publish song events.');

  bridge.dispose();
  process.stdout.write('Engine event lifecycle tests passed.\n');
}

void run();
