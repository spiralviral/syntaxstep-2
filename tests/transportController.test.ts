import assert from 'node:assert/strict';
import {
  AudioTransportController,
  TransportEnginePort,
  TransportTrackPort,
  TransportCompositionPort,
} from '../src/audio/transportController';

class FakeEngine implements TransportEnginePort {
  playing = false;
  starts: boolean[] = [];
  stops = 0;
  pauses = 0;

  getIsPlaying() { return this.playing; }
  start(resetToStart = false) {
    this.starts.push(resetToStart);
    this.playing = true;
  }
  pause() {
    this.pauses += 1;
    this.playing = false;
  }
  stop() {
    this.stops += 1;
    this.playing = false;
  }
}

class FakeTrack implements TransportTrackPort {
  loaded = false;
  playing = false;
  position = 0;
  playCalls: Array<number | undefined> = [];
  pauses = 0;
  stops = 0;

  hasTrack() { return this.loaded; }
  getIsPlaying() { return this.playing; }
  getCurrentTime() { return this.position; }
  play(fromSec?: number) {
    if (fromSec !== undefined) this.position = fromSec;
    this.playCalls.push(fromSec);
    this.playing = true;
  }
  pause() {
    this.pauses += 1;
    this.playing = false;
  }
  stop() {
    this.stops += 1;
    this.playing = false;
    this.position = 0;
  }
}

function setup() {
  const engine = new FakeEngine();
  const track = new FakeTrack();
  const transport = new AudioTransportController(engine, track);
  return { engine, track, transport };
}

{
  const { engine, transport } = setup();
  transport.togglePlay();
  assert.equal(engine.playing, true);
  assert.deepEqual(transport.getSnapshot(), {
    sourceMode: 'synth', isPlaying: true, isTrackPlaying: false,
  });
  transport.togglePlay();
  assert.equal(engine.playing, false);
  assert.equal(transport.getSnapshot().isPlaying, false);
}

{
  const { engine, track, transport } = setup();
  engine.start();
  track.loaded = true;
  track.position = 12.5;
  transport.setSourceMode('hybrid');
  assert.equal(engine.playing, true);
  assert.equal(track.playing, true);
  assert.deepEqual(track.playCalls, [12.5]);
  assert.deepEqual(transport.getSnapshot(), {
    sourceMode: 'hybrid', isPlaying: true, isTrackPlaying: true,
  });

  transport.togglePlay();
  assert.equal(engine.playing, false);
  assert.equal(track.playing, false);
  assert.equal(transport.getSnapshot().isPlaying, false);

  transport.togglePlay();
  assert.equal(engine.playing, true);
  assert.equal(track.playing, true);
  assert.deepEqual(transport.getSnapshot(), {
    sourceMode: 'hybrid', isPlaying: true, isTrackPlaying: true,
  });
}

{
  const { engine, track, transport } = setup();
  engine.start();
  track.loaded = true;
  track.play(7);
  transport.setSourceMode('synth');
  assert.equal(engine.playing, true);
  assert.equal(track.playing, false);
  assert.equal(track.pauses, 1);
  assert.deepEqual(transport.getSnapshot(), {
    sourceMode: 'synth', isPlaying: true, isTrackPlaying: false,
  });
}

{
  const { engine, track, transport } = setup();
  engine.start();
  transport.handleTrackLoaded();
  assert.equal(engine.playing, false);
  assert.equal(track.playing, true);
  assert.deepEqual(track.playCalls, [0]);
  assert.deepEqual(transport.getSnapshot(), {
    sourceMode: 'track', isPlaying: true, isTrackPlaying: true,
  });
  transport.handleTrackEnded();
  assert.deepEqual(transport.getSnapshot(), {
    sourceMode: 'track', isPlaying: false, isTrackPlaying: false,
  });
}

{
  const { engine, track, transport } = setup();
  track.loaded = true;
  transport.setSourceMode('track');
  transport.startForExport();
  assert.equal(track.playing, true);
  assert.deepEqual(track.playCalls, [0]);
  assert.equal(transport.getSnapshot().isPlaying, true);
}

{
  const { engine, track, transport } = setup();
  track.loaded = true;
  track.play(9);
  transport.setSourceMode('track');
  track.stop();
  transport.handleTrackCleared();
  assert.equal(track.playing, false, 'The player is stopped before the controller publishes the cleared state.');
  assert.deepEqual(transport.getSnapshot(), {
    sourceMode: 'synth', isPlaying: false, isTrackPlaying: false,
  });
  assert.equal(engine.playing, false);
}

{
  const { engine, track, transport } = setup();
  track.loaded = true;
  transport.setSourceMode('track');
  transport.toggleTrackPlayback();
  assert.equal(track.playing, true);
  transport.stopTrack();
  assert.equal(track.playing, false);
  assert.equal(transport.getSnapshot().isPlaying, false);

  engine.start();
  transport.handleTrackCleared();
  assert.equal(transport.getSnapshot().sourceMode, 'synth');
  assert.equal(transport.getSnapshot().isPlaying, true);
}


{
  const { engine, track, transport } = setup();
  transport.playPlayback();
  assert.equal(engine.playing, true, 'Play starts the synth.');
  transport.pausePlayback();
  assert.equal(engine.playing, false, 'Pause suspends synth scheduling without invoking Stop.');
  assert.equal(engine.pauses, 1);
  transport.playPlayback();
  assert.equal(engine.playing, true, 'Play resumes after Pause.');
  transport.stopPlayback();
  assert.equal(engine.playing, false);
  assert.equal(engine.stops, 1);
  assert.equal(track.stops, 1, 'Stop resets the track player too.');
}

{
  const { track, transport } = setup();
  track.loaded = true;
  transport.setSourceMode('track');
  transport.playPlayback();
  transport.pausePlayback();
  assert.equal(track.playing, false);
  assert.equal(track.pauses, 1);
  track.position = 18;
  transport.playPlayback();
  assert.equal(track.playing, true);
  assert.equal(track.position, 18, 'Resume preserves the uploaded track position.');
  transport.stopPlayback();
  assert.equal(track.position, 0, 'Stop resets the uploaded track position.');
}

{
  const { engine, track, transport } = setup();
  track.loaded = true;
  transport.setSourceMode('hybrid');
  transport.playPlayback();
  transport.pausePlayback();
  assert.equal(engine.playing, false);
  assert.equal(track.playing, false);
  assert.equal(engine.pauses, 1);
  assert.equal(track.pauses, 1);
}


class FakeComposition implements TransportCompositionPort {
  loaded = true;
  playing = false;
  position = 0;
  playCalls: Array<number | undefined> = [];
  pauses = 0;
  stops = 0;
  ended?: () => void;

  hasComposition() { return this.loaded; }
  getIsPlaying() { return this.playing; }
  getCurrentTime() { return this.position; }
  play(fromSec?: number) {
    if (fromSec !== undefined) this.position = fromSec;
    this.playCalls.push(fromSec);
    this.playing = true;
  }
  pause() { this.pauses += 1; this.playing = false; }
  stop() { this.stops += 1; this.playing = false; this.position = 0; }
  seek(positionSec: number) { this.position = positionSec; }
  setOnEnded(callback?: () => void) { this.ended = callback; }
}

{
  const engine = new FakeEngine();
  const track = new FakeTrack();
  const composition = new FakeComposition();
  const transport = new AudioTransportController(engine, track, composition, 'composition');

  transport.playPlayback();
  assert.equal(composition.playing, true, 'Compose Play starts the full arrangement.');
  assert.equal(engine.playing, false, 'The legacy synth stays inactive in Compose mode.');
  assert.deepEqual(transport.getSnapshot(), {
    sourceMode: 'composition', isPlaying: true, isTrackPlaying: false,
  });

  composition.position = 12.5;
  transport.pausePlayback();
  assert.equal(composition.playing, false);
  assert.equal(composition.pauses, 1);

  transport.playPlayback();
  assert.deepEqual(composition.playCalls, [undefined, undefined]);
  assert.equal(composition.position, 12.5, 'Compose resumes at the paused musical position.');

  transport.seekComposition(31.25);
  assert.equal(composition.position, 31.25, 'The studio waveform can seek the generated arrangement.');

  transport.stopPlayback();
  assert.equal(composition.playing, false);
  assert.equal(composition.position, 0);
  assert.equal(composition.stops, 1);
  assert.equal(transport.getSnapshot().isPlaying, false);
}

{
  const engine = new FakeEngine();
  const track = new FakeTrack();
  const composition = new FakeComposition();
  const transport = new AudioTransportController(engine, track, composition, 'composition');
  transport.startForExport();
  assert.deepEqual(composition.playCalls, [0], 'Video export starts the composition from its beginning.');
  assert.equal(composition.playing, true);
  assert.equal(engine.playing, false);
  assert.equal(track.playing, false);
}

{
  const engine = new FakeEngine();
  const track = new FakeTrack();
  const composition = new FakeComposition();
  const transport = new AudioTransportController(engine, track, composition, 'composition');
  transport.playPlayback();
  transport.setSourceMode('synth');
  assert.equal(composition.playing, false, 'Switching source pauses the composition.');
  assert.equal(engine.playing, true, 'Switching to Synth starts the legacy live engine.');
  assert.equal(transport.getSnapshot().sourceMode, 'synth');
}

process.stdout.write('Transport controller transition tests passed.\\n');
