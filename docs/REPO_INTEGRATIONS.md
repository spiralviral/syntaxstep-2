# Repository integrations

## Prompt 0 — pre-drop buildup signal

- Drop events are aligned to the nearest detected downbeat before the track player emits their drop pulses.
- A deterministic `build` value ramps from 0 to 1 across the eight complete detected bars before the next aligned drop. Drops without eight preceding downbeats have no buildup window.
- `TrackBeatState.build` passes into visual `BeatInfo.build`; preview uses the live state, export capture snapshots it, and offline rendering replays the captured track state.
- CI passed on Node 22 and 24, including browser tests, production/offline/vintage builds, and Windows MP4 export smoke test. Automated tests cover the build envelope and captured export state; manual visual audition remains recommended.

## Prompt 25 — shared regl GPU layer

- Adds one lazy, module-shared regl/WebGL context and one reusable framebuffer/texture, shared by live preview and the offline Mediabunny render path.
- Styles submit a named shader kernel plus deterministic phase, bass/mid/high energy, buildup, density, complexity, seed and the active `rc.pal` colours through `StyleRenderCtx.gpu`.
- The shared second pass quantizes shader luminance to the supplied background, foreground and red accent colours; the GPU canvas is composited with `rc.ctx.drawImage`.
- GPU renders preserve aspect ratio and are capped at 1920px on the long edge and 1920×1080 total pixels. 9:16 retains a portrait simulation surface; larger outputs upscale from the capped buffer.
- Context loss/restoration is handled by regl. One shared render target is reused across styles, so no per-style simulation textures accumulate. If WebGL cannot initialise or is lost, the selected style falls back to its existing Canvas2D renderer.
- Only `curl_flowfield` is wired to the GPU kernel as the first integration example; all other preset IDs and renderers remain unchanged. No copied regl source; `regl@2.1.1` is an MIT runtime dependency recorded in `THIRD_PARTY_NOTICES.md`.

### Remaining acceptance check

Preview `curl_flowfield` with audio in 16:9 and 9:16, then export the same section to MP4. Compare the GPU layer's motion, palette and framing between preview and export, and check the Canvas2D fallback by disabling WebGL in browser settings.
