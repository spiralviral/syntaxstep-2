# Shared sonic recipes and sound-role events

This phase adds five deterministic, original TypeScript synthesis recipes inspired by the supplied SuperCollider patch's sound-design behaviours: pitch-drop kick, dual-body/noise snare, sample-and-hold glitch, FM pluck, and a sub-plus-pulse bass. The patch itself is not executed and no SuperCollider runtime is shipped.

## Architecture

- `src/audio/synthesisRecipes.ts` owns recipe metadata and the pure PCM synthesis kernel.
- `src/audio/liveRecipeVoice.ts` renders the same kernel into a short Web Audio buffer for live triggering.
- `src/audio/render/offlineVoice.ts` routes catalogue recipe IDs through that kernel during export. Existing catalogue instruments retain their previous renderer.
- `src/audio/dspPrimitives.ts` supplies fractional delay, one-pole smoothing, and normalized soft clip. Storage is prepared outside the sample loop.
- `src/visuals/soundEvents.ts` maps audio-lane envelopes and spectral changes to kick, snare, bass, pluck, glitch, and feedback signals. Generative Systems use them as additional controls; Texture Matrix remains intentionally sound-agnostic.

## Research boundaries

This is a selective TypeScript implementation, not a transplant of another engine. No yxz1 compiler/WASM runtime, C++ toolchain, GPL phase-vocoder code, MATLAB Signal Processing Toolbox, remote service, or new dependency is included.

- xnyn informs allocation-conscious DSP conventions: https://github.com/inrd/xnyn
- yxz1 and tzara informed architecture research only: https://github.com/inrd/yxz1 and https://github.com/inrd/tzara
- pitchshifterpp is GPL-3.0 and is not copied or linked: https://github.com/iv461/pitchshifterpp
- cloning_equalizer remains separate future Match EQ research, not a sound-cloning engine: https://github.com/iv461/cloning_equalizer

## Deliberately deferred

A true frequency shifter, full modular feedback graph, spectral phase-vocoder pitch/time engine, and reference Match EQ are not delivered here. They need separate algorithm design, performance profiling, and listening/quality acceptance. This phase establishes the shared deterministic voice kernel and event vocabulary they can build on.
