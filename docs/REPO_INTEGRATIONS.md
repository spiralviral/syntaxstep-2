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

## Prompt 15 — cached streamline fields

- Added `src/visuals/styles/streamlineField.ts`, a deterministic RK2 streamline integrator with evenly distributed seeded starts, phrase-level `rc.memory` caching, build-driven reveal of denser cached paths, and a drop-edge recut. Aspect-aware seeding keeps 16:9 and 9:16 compositions distinct.
- Adapted preset 35 Crosshatch Etch (orthogonal hatch families), 42 Topo Contours (tangent flow along a harmonic elevation field), 150 Geo Strata (folded strata and fault flow), 254 Burin Engraving (interlaced burin cuts), and 366 Fingerprint Helix (polar whorl streamlines).
- Bass thickens each preset's ink strokes. Field geometry is generated once per phrase and held stable until the next phrase or drop; drop edges reseed/reorient the field. Build progressively reveals more of the cached dense line set, tightening apparent spacing without per-frame line recomputation.
- Added deterministic geometry, phrase-cache, build-density and drop-recut tests. No runtime dependency or lockfile change.
- Reviewed upstream streamlines MIT licence. No upstream source was copied, so no third-party notice was needed.

### Remaining acceptance checks

- Verify no visible line shimmer at phrase boundaries and no stutter on drop recuts.
- Check the five presets at 1080p and 4K, 16:9 and 9:16; confirm bass stroke weight and build density changes are legible without frame-rate loss.
- Compare preview and exported MP4. Manual visual/performance acceptance remains pending.

## Prompt 22 — seeded wave-collapse circuits

- Added `src/visuals/styles/waveCollapse.ts`, a deterministic 16-pattern connector solver. It selects low-entropy frontier cells by seeded priority, constrains adjacent connector domains, and stores the solved field and traveling wire pulses in per-style memory.
- Adapted preset 136 PCB Traces (`lattice3.ts`), preset 316 Circuit Collapse (`arcs.ts`) and preset 407 Circuit Traces (`pinsExtraB.ts`).
- `beat.build` controls the share of solved cells; a drop edge completes the remaining grid. Kicks/snares launch pulses through connected routes. Preset 316 uses a bounded 540-cell field with a 300-second natural growth horizon, so it grows without an expanding/unbounded history or periodic reset.
- The grid dimensions follow the composition aspect ratio. The palette is drawn only from `rc.pal`; no external dependency or lockfile change.
- Reviewed WaveFunctionCollapse MIT licence. No upstream C# source was copied or ported verbatim.

### Remaining acceptance checks

- Confirm the three circuit designs retain distinct identities, every adjacent connector matches, and the drop completes the grid.
- Run preset 316 continuously for five minutes and confirm bounded memory, stable frame time and no reset/crowding.
- Check kick/snare pulses, 16:9/9:16 and preview/export parity. Manual visual/performance acceptance remains pending.

## Prompt 19 — deterministic rough ink

- Added `src/visuals/styles/roughInk.ts`: seeded double-stroke paths, clipped diagonal hachure fills, and a per-style memory state that re-inks only when the detected bar changes. Each shape has a stable seed within its bar; snare/transient energy increases jitter amplitude without random boiling.
- Adapted preset 237 Shipibo Kené Maze and 238 Kené Ronin (`keneTribal1.ts`), preset 246 Tapa Barkcloth (`keneTribal2.ts`), and preset 221 Graphic Score (`symbolic1.ts`).
- Added a test for stable per-bar seeds, deterministic re-inking and snare-driven roughness. No runtime dependency or lockfile change.
- Reviewed rough.js MIT licence. No upstream source was copied; the rough-ink geometry is a local deterministic implementation.

### Remaining acceptance checks

- Confirm lines stay stable within a bar, re-ink on bar changes, and roughness rises on snares without boiling.
- Check hachure density and double-stroke legibility at 1080p/4K and 16:9/9:16. Compare preview and exported MP4.

## Prompt 5 — two-ink dither screens

- Added `src/visuals/styles/ditherPrint.ts`: deterministic 4×4/8×8 Bayer thresholds, serpentine Floyd–Steinberg and Atkinson error diffusion, plus a per-style drop-switched screen state.
- Adapted preset 117 Bayer Dither (`lattice2.ts`), 247 Atkinson, 249 Bayer Relief, 251 Hilbert Stipple, 253 Rosette Press and 256 Dual Screen Morph (`ditherOptics.ts`), and 31 Halftone Screen (`lattice.ts`).
- Bass controls dot size; `beat.build` raises screen frequency; each drop edge swaps the ordered/diffusion or screen-angle pattern once. Screen pitch is scaled through `rc.s` to preserve relative dot scale across export resolutions.
- Added deterministic threshold, diffusion, build, bass and drop-toggle tests. No dependency or lockfile change.
- Reviewed ditherer MIT licence. No upstream source was copied; the ordered matrices and diffusion routines are local implementations.

### Remaining acceptance checks

- Confirm dots remain stable between frames, build visibly tightens the screen, and drops swap patterns only once.
- Compare dot scale and density at 1080p/4K and 16:9/9:16; verify preview/export parity and frame rate.

## Prompt 3 — 3D-Chladni modal grain fields

- Added `src/visuals/styles/chladniField.ts`. It evaluates a three-axis modal sum on a 2D Canvas slice and moves grains under the force `-grad(Phi²)`, drawing cached nodal contours and a capped particle field.
- Adapted preset 137 Chladni Plate (`fieldFlow2.ts`), preset 154 Drumhead Grid (`fieldFlow3.ts`), preset 40 Ripple Tank (`fieldFlow.ts`) and preset 364 Cymatic Plate (`pinsExtraA.ts`).
- Bass and mids select the three mode numbers only on bar lines. A drop edge throws grains outward; modal forces and damping resettle them over one bar. Particle count is capped at 900, state advances with `rc.dtScale`, and the field uses composition aspect ratio.
- Added tests for deterministic grains, bar-locked modes, drop impulse, one-bar resettling and the particle cap. No dependency or lockfile change.
- Reviewed the upstream 3D-Chladni Apache-2.0 licence. The modal-field idea was adapted to a 2D Canvas slice; no upstream source or assets were copied. The adaptation is documented here.

### Remaining acceptance checks

- Confirm grains settle visibly onto nodal curves, mode changes occur only at bar lines, and drops disperse then re-form the pattern over one bar.
- Run 16:9 and 9:16 at 1080p/4K, check particle cap/frame time, and compare preview with exported MP4.

## Prompt 16 — Truchet isohedral-inspired morph

- Updated only preset 34, Truchet Maze, in `src/visuals/styles/lattice.ts`.
- Added deterministic shared-edge parallelogram tiling geometry. Adjacent cells derive shared curved edges from the same canonical grid edge, preventing cracks while mids bend the geometry.
- Mid/low/flux energy controls edge deformation; `beat.build` reduces deformation so the lattice locks before the drop. A downbeat-aligned drop switches between orthogonal and oblique lattice bases.
- The 9:16 composition uses taller tiles and a denser vertical framing. Palette remains `rc.pal` black/white/red; state is per-style memory and advances by `rc.dtScale`.
- TactileJS (Craig S. Kaplan, BSD-3-Clause) was reviewed as the geometric reference. No TactileJS source was copied and no dependency was added.
- Completed the same morphing-tile treatment for preset 119 Warp & Weft (`lattice2.ts`), preset 134 Herringbone (`lattice3.ts`) and preset 112 Girih Star (`geometric3.ts`). Each keeps its original woven, chevron or eight-point-star motif while using deterministic shared-edge cells, mid/low/flux deformation, build locking, a drop-switched lattice basis and portrait-specific proportions.
- The user explicitly requested that work continue through the entire Stage 1 before review, superseding the earlier per-preset pause.

### Remaining acceptance checks

- Run the full test/lint/line-count/build workflow.
- Preview presets 34, 119, 134 and 112 in 16:9 and 9:16 with a detected drop. Confirm there are no visible seams, the three motifs remain recognisable, mids bend edges, build locks the pattern, and the drop changes the tiling basis.
- Compare preview and exported MP4. Visual acceptance remains pending; Stage 1 work continues in roadmap order.


## Stage 2 — first-listed Canvas presets

- Preset 36 Iso Cubes uses a beat-stepped isometric camera and opaque back-to-front faces to hide rear edges. Build adds surface hatching; a drop extrudes the field. Portrait uses a taller, narrower grid.
- Preset 315 Maze Carver uses a seeded rewrite-rule interpreter: one carve per beat, kick bursts, build-accelerated steps, drop-switched rule order and a bounded dying tail.
- Preset 301 Domino Run uses a fixed-60Hz rigid-body chain, capped at 300 bodies. The drop starts toppling; the next phrase progressively reassembles it.
- Preset 243 Nazca Linework plots a seeded phrase-specific geoglyph through the phrase, completes on the drop, then drifts deterministically.
- Preset 18 Ridge Plot scrolls a bounded ring of immutable ridge profiles at beat tempo. Bass affects only newly entering peaks; drops add a red ridge and sun. Portrait has separate terrain density and framing.
- Preset 51 Hex Dump Wall displays actual sequencer patterns, current step, arrangement count, drop/build state and live low/mid/high levels.
- Added opt-in CAVA-style bar smoothing and peak gravity in src/visuals/audioMotion.ts; only preset 41 String Harp uses it. Fall-off advances by rc.dtScale; its portrait layout uses the composition-safe frame and a portrait-specific string count.
- No upstream implementation was copied; no dependency or lockfile change was needed.
- Only the first listed preset in each Stage 2 prompt is changed. Other presets remain untouched pending review.
- CAVA tests cover attack, peak hold, freeze, release and resizing. Local lint, full tests, line-count and build checks plus preview/export visual comparison remain outstanding.


## Prompt 9 — GPU marbled ink (preset 287)

- Adapted only preset 287, Marbled Ink. Presets 297 Drip Wall and 300 Shibori remain untouched.
- Added a deterministic fluid-like advection pass to the shared regl layer. Two shared ping-pong framebuffers preserve the ink field across frames without allocating per-style GPU textures or restarting on bar boundaries.
- Kicks deposit ink, snares increase directional drag, build adds rotational flow, and a drop edge deposits red pigment that diffuses through the field.
- The palette pass remains restricted to black, white and red from rc.pal. Simulation advances by rc.dtScale; the existing Canvas2D renderer remains the fallback.
- Reviewed WebGL-Fluid-Simulation's MIT licence. No upstream source, shader or asset was copied. No dependency or lockfile change.
- Tests cover target sizing, uniform clamping, deterministic dispatch and beat/build inputs. Manual visual acceptance remains: continuous flow without eight-bar resets, crisp non-saturating ink, red drop bloom, portrait/landscape framing and preview/export parity.


## Stage 3 — GPU systems (first-listed preset from each prompt)

- Prompt 9: preset 287 Marbled Ink — persistent fluid-style advection; kicks deposit ink, snares drag flow, build adds rotational motion, and the drop edge deposits red pigment.
- Prompt 10: preset 37 Flow Field — GPU particle traces advect through a bass-bent vector field; build raises particle density/speed and drop changes the field equation.
- Prompt 11: preset 147 Neural Web — persistent Physarum-like trails steer toward four spectral peak food points; mids alter sensor steering, build changes travel, and a drop seeds a new ring.
- Prompt 12: preset 317 Turing Skin — persistent Gray–Scott reaction-diffusion state; hats add deterministic seeds, bass/mids alter feed, snares/highs alter kill, and drops add a non-resetting ring.
- Prompt 13: preset 318 Strange Attractor — GPU particle-body projection with depth shading, curl turbulence and a red comet trail; bass/mids/highs and drop bursts change the body.
- Prompt 14: preset 97 Tesseract — GPU 4D hypercube projection with independent XW/ZW rotations, depth shading and red W-axis edges.
- Prompt 1: preset 26 Gate Tunnel — GPU feedback tunnel with build-driven zoom, kick/snare twist and a drop-edge trail clear.
- Prompt 6: preset 54 Signal Corrupt — GPU pixel-sort/block-shift filter samples the preset's rendered Canvas frame through a bounded downsampled source texture; it preserves the source's existing palette rather than recolouring it.
- Prompt 4: preset 148 Boids Swarm — GPU species-attraction field with persistent particle trails; bass/mids/highs alter interactions and a drop pulls the swarm into a temporary shape before release.
- All kernels use the shared regl context and bounded ping-pong targets where state is required. The signal filter uses a reusable source texture downsampled to the GPU target size. Preview and offline export both call the same renderer; rc.dtScale, deterministic seeds, beat/build inputs and rc.pal are used.
- Only the first listed preset from each Stage 3 prompt was changed. Other presets remain untouched; presets 288, 289 and 290 remain untouched. No new dependency, lockfile change, copied upstream source or asset. The repository has no root LICENSE file; the regl MIT notice already exists in THIRD_PARTY_NOTICES.md.

### Validation and final acceptance

- Full automated regression passed on Node 22 and Node 24 at integration head `364693be`: line-count, lint, strict typecheck, unit tests, production/offline/vintage builds, Playwright browser suite, Windows installer, installation smoke test and packaged MP4 export smoke test. [CI run](https://github.com/spiralviral/syntaxstep-2/actions/runs/53229386014).
- Manual review is intentionally deferred until all stages are complete. Review all nine adapted presets together in 16:9 and 9:16, including long continuous runs, clear kick/snare/hat/build/drop response, GPU fallback, preview/export parity, and 1080p/4K sharpness.
- Automated shader and dispatch tests do not replace visual quality, real-audio performance, or final preview/export frame comparison.


## Stage 4 — whole-app audiovisual integration

- Prompt 2: added optional, project-saved spectrum routes for Composite controls. Each route maps a bounded Hz range to complexity, barcode density, glow or visual scale, with amount and deterministic dt-scaled smoothing. The Stage rack exposes up to four routes; absent routes preserve legacy project behaviour.
- Prompt 24: completed the existing clip-attached transition pipeline. Auto Choreography detects adjacent 034 Truchet Maze → 136 PCB Traces clips already aligned to an analyzed drop, then attaches a deterministic grid-flip to the destination clip, beginning at the previous downbeat and finishing on the drop. The editor inspector also exposes wipe, slices and grid-flip for manual clip transitions.
- The compiled timeline resolves the incoming clip before its cut; both clip engines stay alive through the transition and the shared EditorLayerRenderer draws it in preview and Mediabunny export. Pair 137 → 040 remains untouched.
- No upstream shader/code copied and no new dependency or lockfile change. Automated routing, timeline, schema round-trip and transition progress tests are included. The full Node 22/24 and Windows regression workflow passed on integration head `364693be`; final visual acceptance and preview/export frame comparison are deferred to the consolidated review.

## Visual systems and renderer foundation — 2027-01-02

- Added the first visual-system batch: **415 Blob Hunter**, **416 Greeble Core**, **417 True Datamosh**, **418 Curl Smoke**, plus **419 Latent Atlas**, **420 Slice Scanner**, **421 Schlieren**, **422 Electron Scope**, **423 Shape Migration**, **424 Mycelium Volume**, **425 Lenia Bestiary**, **426 Fractal Flame**, and **427 Powder Chamber**. These are autonomous procedural visuals; audio modulation is supplemental, not their only source of motion.
- Renderer foundations now include continuous black/white/red tone interpolation, previous-frame/source buffers for motion-compensated datamosh, and a persistent 65,536-agent GPU particle simulation with point-sprite rendering and a Canvas2D fallback.
- Added deterministic unit coverage for tracking, projected hard-surface geometry, temporal buffer displacement, GPU particle state/UV addressing, and the scientific/data systems. No dependencies or lockfile changes; no upstream code copied. Repository tree has no root licence file, and no external code was copied.
- Validation passed on Node 22 and 24: lint, strict typecheck, line-count check, full unit suite, production/offline/vintage builds and browser tests. Windows installer, packaged desktop launch and MP4 export smoke test also passed. [CI run](https://github.com/spiralviral/syntaxstep-2/actions/runs/53236655140).
- Remaining: inspect the new presets in the running app, especially 9:16 composition, long-run performance, real-audio response, GPU fallback and preview/export frame parity. The GPU particle path still needs visual review on actual supported hardware. Do not begin another preset batch until this visual review is approved.


## True Datamosh visual rebuild — 2027-01-02

- Rebuilt only preset 417. Replaced the small five-polygon source with a full-frame deterministic layered composition containing deforming contours, intersecting planes, nested shells, radial ribs, orbital structures and fine perimeter modules.
- Replaced four cardinal luminance probes with a dedicated low-resolution 3×3 patch-matching pass scored on centre luminance and directional gradients; the full-resolution composite samples one motion vector per block instead of repeating the search for every output pixel. Bass expands search range, mids add vertical shear, highs create fine fragmentation, build increases displacement, and kick/snare/drop alter persistence and tearing. Portrait framing has its own composition branch.
- Corrected the final palette path to preserve the source's actual black/white/red pixels rather than reinterpreting red as a white intensity channel.
- Added a bounded 640px CPU fallback with patch matching and previous-output smears when WebGL is unavailable. No new dependency and no upstream code copied.
- Automated tests now assert the richer source geometry, patch-gradient search, displaced history sampling, tear path, and autonomous source evolution. Motion estimation runs once per macroblock in a dedicated low-resolution GPU pass; the final datamosh composite can render up to native 4K when the device texture limit permits. Hardware performance, export parity and visual acceptance still require review.

- Scope correction: removed the unapproved 428–444 and 450–464 catalogue expansion from this branch. The catalogue now stops at 427; no further presets are being added during the visual rebuild.


## Visual systems batch refinement — 2027-01-02

- Reworked preset 417's autonomous datamosh field: block-coherent time-varying advection, moving macroblock tears, persistent displaced frame history and stronger echo paths now operate even when optical matching returns near-zero motion. The style's source geometry, GPU seed and CPU fallback history retain a stable project seed across beat-seed shifts rather than resetting on every beat.
- Fixed the underlying precision bug in the shared RGBA8 motion target: signed, sub-quantization UV offsets were previously clipped or rounded to zero. The motion pass now encodes signed block offsets around 0.5 and the composite pass decodes them, preserving small vectors in both directions without float-texture extensions.
- Added unit precision assertions and a Playwright WebGL regression that compiles the actual motion/composite shaders and compares pixels after two successive GPU feedback frames. This closes the prior gap where a mocked GPU callback only proved dispatch, not shader execution or visible pixel change.
- Refined the rest of presets 415–427 without changing IDs: Blob Hunter now has independent bass/mid/high/build tracking behaviour and a stacked portrait registry; Greeble Core articulates from separate spectral bands; Latent Atlas morph speed and build locking are audio-routed; Slice Scanner has its own portrait cross-section layout and spectral plane controls; Electron Scope's refresh cadence follows highs; Shape Migration's spring and morph lock respond to bass/build/drop; Mycelium uses spectral chemotaxis/branching and a bounded rolling 3,000-segment history; Lenia accumulates fractional timesteps and applies bass/mid kernel shifts; Fractal Flame varies iteration density and swirl selection from bass/highs while using only the black/white/red palette; Schlieren uses palette-safe monochrome/red output and bass-modulated field evolution; Powder Chamber routes bass/mids/highs/build/kicks to granular emitters and fire bursts. Curl Smoke retains its existing shared GPU-agent audio routing.
- Audio routing for the batch now blends continuous `rc.motion`, measured `rc.frame` bands, beat/build state and optional `rc.choreography` phrase roles; the bands drive different physical parameters per style rather than a shared flash/scale response.
- No preset numbers or IDs changed; 288, 289 and 290 remain untouched. No dependencies or lockfiles changed and no upstream code was copied.
- Validation is pending on this batch's latest commit: `npm run lint`, `npm test`, `npm run check:lines`, `npm run build`, offline/vintage builds, Playwright WebGL test and Windows packaging/export smoke test`. Manual visual acceptance remains pending for the 415–427 group, especially 16:9/9:16 composition, real-audio nuance, GPU fallback, long-run stability and preview/export parity.

## Kinetic preset audio separation

- Added `src/visuals/styles/kineticAudio.ts` with ten role-specific phase drivers for the walker, gear train, pantograph, iris, acoustic levitator, zoetrope, loom, epitrochoid, prism and chronophoto systems.
- Replaced the identical splitting/deformation/reconfiguration phase formula in the two kinetic renderer modules. Each mechanism now uses different spectral, stereo, transient or structural controls appropriate to its visual role.
- Added `tests/kineticAudio.test.ts` to verify distinct phase signatures and isolated-band response for all ten mechanisms. No third-party source or dependency was added.
- Remaining: verify rendered geometry differences (not only phase values), inspect 16:9 and 9:16, compare preview/export, and run the full regression workflow.

## Oscilloscope preset audio separation

- Added `src/visuals/styles/oscilloscopeAudio.ts` with eight role-specific phase drivers for the Maurer Rose, Lorenz orbit, Fourier epicycles, Z-mod ring, ECG telemetry, Rössler ribbon, Butterfly curve and Torus knot.
- Replaced the repeated deformation/splitting/reconfiguration phase formula in those eight renderers. The dual-trace scope and correlation arc remain direct signal instruments and were not given artificial phase animation.
- Extended `tests/kineticAudio.test.ts` to assert distinct phase signatures and actual Canvas command changes under isolated band changes for both the ten kinetic systems and eight oscilloscope systems.
- Remaining: run CI, inspect all 18 systems in 16:9/9:16, and compare preview/export at 1080p and 4K.

## Scan & Code payload stability — 2027-01-02

- Stabilised the deterministic pseudo-payload in QR Telemetry, Aztec Bullseye, PDF417 Stack and DataMatrix Grid. Their encoded cell layouts no longer shift with the renderer phase or beat-seed offset; the scan/readout animation remains separate from the underlying pattern.
- This prevents a moving read head from appearing to rewrite the code continuously. The instruments remain audio-responsive through their spectral readout, signal marks and scan position; this change does not claim standards-compliant QR/Aztec/PDF417/DataMatrix encoding.
- No preset IDs, dependencies, lockfiles or third-party code changed. The two renderer modules remain below 500 lines.
- Added renderer-level Canvas-command regression tests asserting Aztec, PDF417 and DataMatrix payload geometry remains unchanged as the readout phase advances. QR Telemetry also uses a fixed payload seed while its red read beam continues to move.
- Preset 070 Magstripe Flux now keeps its magnetic-domain pattern fixed and moves a separate red read head across it; spectral energy changes domain width/readout emphasis rather than shifting the stored bits. Added a Canvas-command test for read-head movement.
- Validation: CI for the preceding kinetic/oscilloscope commit had Node 22 unit tests, lint, strict typecheck, line-count, production, offline and vintage builds passing; browser and Windows packaging jobs were still running. This scan-payload commit requires a fresh full CI run. Visual review and preview/export comparison remain pending.

## Field & Flow audio separation

- Added `src/visuals/styles/fieldFlowAudio.ts` with six role-specific continuous-audio drivers: vector-field advection, optical moiré interference, magnetic dipole movement, resonant string excitation, topographic contour flow and orbital motion.
- Updated presets 037–043 where applicable: Vector Flow Field, Moiré Interference, Magnetic Dipoles, String Harp, Contour Topography and Orbital Orrery. Ripple Tank remains routed through its dedicated Chladni simulation rather than receiving an unrelated phase driver.
- Added unit assertions for distinct phase signatures and isolated-band sensitivity, plus renderer-level Canvas-command checks for five systems. This tests actual geometry changes instead of only checking profile metadata.
- No preset IDs, dependencies or lockfiles changed. No third-party code copied. The new helper, renderer and test files remain below 500 lines.
- Validation: latest commit still needs a fresh CI run. Full visual acceptance, portrait composition, preview/export parity and longer real-audio tests remain outstanding.

## Field dynamics audio separation

- Added `src/visuals/styles/fieldDynamicsAudio.ts` with nine role-specific drivers for gravity, coronal plasma, weather pressure contours, twin vortices, acoustic wavefronts, wind-tunnel flow, star streams, double-pendulum chaos and pendulum-wave interference.
- Updated presets 138–156 where those renderers are used; Chladni Plate remains on its modal-plate solver. The systems now consume different continuous bands, transient/flux measures, centroid/stereo data and structural controls rather than sharing the same raw phase.
- Extended the Canvas-command regression suite with distinct phase signatures, isolated-band assertions and renderer-level geometry checks for all nine systems.
- No preset IDs, dependencies or lockfiles changed; no third-party code copied. All changed source and test files remain below 500 lines.
- Validation: fresh CI is required for the latest branch head. Visual acceptance, portrait checks, preview/export parity and real-track performance remain pending.

## Field material and agent audio separation

- Added `src/visuals/styles/fieldMaterialAudio.ts` with nine independent drivers for neural event propagation, boid steering, electrical branching, tectonic deformation, granular dunes, plasma filaments, pulsar jets, ferrofluid spikes and velocity-rain trajectories.
- Updated presets 147–156 where applicable. Drumhead Grid stays on its Chladni modal solver. The drivers now use different combinations of transients, spectral flux, stereo correlation, bass pressure, air/high-frequency energy and continuous movement.
- Added phase-signature and isolated-band tests for all nine roles, plus actual Canvas-command response checks for eight renderers.
- No preset IDs, dependencies or lockfiles changed; no third-party code copied. The new helper, renderer and test files remain below 500 lines.
- Validation: CI is still required for the latest commit; visual acceptance, portrait composition, preview/export parity and real-track performance remain outstanding.

## Lattice, tiling and recursive-geometry audio separation

- Added `src/visuals/styles/latticeAudio.ts` with 13 construction-specific continuous-audio drivers for Voronoi partitions, halftone screens, honeycomb cells, Cairo pentagons, Op-Art bands, Hilbert traversal, Dragon recursion, triangle meshes, Kagome lattices, moiré grids, dot-wave matrices, registration crosses and coral growth.
- Updated presets 030–036 and 118–136 where applicable. Existing Truchet, weave and circuit route solvers retain their own stateful mechanisms rather than being replaced by the new helper.
- Added distinct-signature and isolated-band assertions for all 13 roles, plus renderer-level Canvas-command comparisons for 13 implementations, including the crossed moiré grid. These tests are intended to catch profile-only changes that never reach geometry.
- No preset IDs, dependencies or lockfiles changed; no third-party code copied. Source/test files remain below 500 lines.
- Validation: latest commit requires fresh CI. Preview/export parity, portrait composition, real-track behaviour and full visual review remain outstanding.

## Print, halftone and dither process separation

- Added `src/visuals/styles/ditherAudio.ts` with ten process-specific drivers for Atkinson diffusion, Floyd–Steinberg torus shading, Bayer ordered relief, blue-noise caustics, Hilbert stipple, FM vortex screening, clustered rosette printing, burin engraving, mezzotint and dual-screen morphing.
- Updated presets 247–256 so the primary phase/geometry response is not a shared bass-driven dot-size or generic spectrum pulse. The burin field uses its role driver when phrase-cached streamlines are rebuilt and independently changes engraving weight with low/mid energy.
- Regression coverage now checks ten unique driver signatures, assigned-band sensitivity and actual Canvas-command changes for all ten renderers. The dither algorithms themselves remain distinct: Atkinson/Floyd error diffusion, ordered Bayer thresholds, deterministic blue-noise-like sampling, Hilbert traversal, FM screen geometry and two-screen registration are not collapsed into one quantizer.
- No preset IDs, dependencies or lockfiles changed; no third-party code copied. Source/test files remain below 500 lines.
- Validation: fresh CI on the latest head is required. Preview/export parity, portrait composition, real-track listening and visual quality review remain outstanding.

## Formal and computational visual systems

- Added `src/visuals/styles/syntaxAudio.ts` with ten distinct audio drivers for recursive L-systems, AST traversal, BNF rails, Artin braids, Turing machines, Markov transitions, Langton ants, Petri nets, elementary cellular automata and sorting networks.
- Rebuilt preset 259 as a persistent three-state deterministic Turing machine with an explicit read/write/move/state transition table and a frame-rate-normalized tick accumulator.
- Rebuilt preset 261 as a persistent four-ant Langton grid with per-cell state, turning rules, trail memory and frame-rate-normalized simulation steps.
- Reworked preset 260 into a deterministic weighted Markov walk with signal-dependent transition weights; reworked preset 262 into a Petri marking with enabled transitions and conserved token counts.
- Other systems retain their native construction: recursive branching, AST edges, railroad branches, braid-generator swaps, rule-based CA evolution and odd-even comparator stages. They now receive separate audio controls rather than the same geometry-phase formula.
- Added unique-signature, isolated-band and actual Canvas-output regression checks for all ten systems. No preset IDs, dependencies or lockfiles changed; no third-party code copied. Changed source/test files remain below 500 lines.
- Validation: fresh CI on the latest head is required. Preview/export parity, portrait composition and real-track performance/visual review remain outstanding.

## Material and surface-process audio separation

- Added `src/visuals/styles/materialAudio.ts` with 14 independent force profiles for drip viscosity, glaze fracture, shibori folds, scratchboard cuts, cross-stitch, cut-grid layering, scrawl, string-loom tension, plumage, louvres, growth rings, grass wind, quarry loading and velvet folds.
- Updated the accumulating-paint and living-surface factories in `material4.ts` to use the relevant profile for mark scale, autonomous growth, pulse speed/width and event placement. Domino Run remains on its dedicated physics solver.
- Added tests for all 14 unique force profiles and each profile's assigned audio band. Protected presets 288–290 were not edited.
- No dependencies or lockfiles changed; no third-party code copied. Source/test files remain below 500 lines.
- Validation: latest CI must be rerun after the lattice and material test updates. Preview/export parity, portrait composition and visual review remain outstanding.

## Morphogenesis, growth and material-process systems

- Added `src/visuals/styles/arcAudio.ts` with ten process-specific force profiles for differential growth, leaf venation, frost aggregation, maze carving, circuit propagation, reaction-diffusion, strange attractors, fracture propagation, circle packing and non-crossing flow ribbons.
- Reworked the shared persistent-growth scheduler in `arcs.ts`: each system now advances from its own acoustic force and event signal instead of the same generic growth/branching profile.
- Differential growth now changes neighbour spacing and branch insertion; venation changes attraction radius, branch angle and vein taper; frost aggregation changes walker count and nucleation; reaction-diffusion changes diffusion/feed/kill behaviour and reseeding; fracture propagation changes crack spawning, directional drift and fracture shading; circle packing changes candidate search and insertion scale; flow ribbons respond through field curvature and drift.
- Maze carving now combines transient, mid-band and build energy while drop events alter its rewrite ordering. The strange attractor's rotation and orbit tracer respond separately to stereo, high and bass energy. Circuit Collapse retains its constraint-based wave-collapse solver.
- Added distinct-profile and assigned-band tests for all ten systems. No catalogue IDs or indices changed; presets 288–290 remain untouched. No dependencies or lockfiles changed and no third-party code was copied.
- Validation: latest CI is required after this wave. Preview/export parity, portrait composition and real-track performance/visual review remain outstanding.

## Pin-board presets 322–331

- The ten original pin-board mechanisms now have independent simulation clocks and edge-triggered excitation: Pin Vortex (low/stereo circulation), Pin Tide (bass swell), Pin Studs (high/transient impacts), Pin Exodus (spectral-flux release), Pin Craters (sub impacts), Pin Mandala (mid/centroid deformation), Pin Eye (high-frequency blink aperture), Pin Cast (stereo/phase-correlation tumbling), Pin Stitch (high/transient stitch excitation) and Pin Towers (bass-pressure lift).
- The shared renderer now creates a hit only on a trigger's rising edge, preventing sustained high-energy bands from depositing a new hit on every frame. Each preset may define its own clock and trigger while preserving the existing authored relief and audio-height functions.
- Added actual Canvas-geometry regression checks for all ten presets. Preset numbers and IDs are unchanged; 288–290 remain untouched.
- No dependencies or lockfiles changed; no third-party code copied. Changed TypeScript files remain below 500 lines.
- Validation: latest CI is required after this wave. Preview/export parity, portrait composition and real-track performance/visual review remain outstanding.

## Interference and moiré systems 332–341

- Added ten role-specific spectral drivers in `moire.ts`: ring spacing/circulation, grid shear, radial fan density, counter-spiral rotation, halftone screen pitch, liquid-line drift, box/ring scale, zone-plate frequency, red-tide radial swell and iris meshing.
- The shared grating renderer now applies each role's signal to pitch, relative layer rotation, translation, scale and interference pulse. The authored grating primitives remain distinct; this is not a generic FFT overlay.
- Added ten Canvas geometry regression checks and distinct drive-signature tests. No IDs or preset numbers changed; protected 288–290 remain untouched.
- No dependencies or lockfiles changed; no third-party code copied. Source files remain below 500 lines.
- Validation: latest CI is required after the pin-board and interference waves. Preview/export parity, portrait composition and real-track visual/performance review remain outstanding.

## Texture and surface treatments 342–351

- Added `src/visuals/styles/textureAudio.ts` with ten independent drivers for facet folding, sphere illumination/grain, calibrated dial sectors, recursive pursuit tiles, ledger cuts, fan-scale swell, Penrose quilt rotation, spiral-cell traversal, scanline monolith tearing and perforated-plate breathing.
- Updated `texture.ts` and `textureExtra.ts` so those signals alter each treatment's actual construction parameters: vertex displacement, hatch angle/spacing, light direction, recursion, cut offsets, tile rotation, scanline spacing and perforation dimensions.
- Added `tests/textureAudio.test.ts` to verify distinct drive signatures and actual Canvas output changes for all ten renderers; registered it in `npm test`.
- No dependencies or lockfiles changed; no third-party code copied. Source and test files remain below 500 lines.
- Validation: latest CI is required after the texture wave. Preview/export parity, portrait composition and real-track performance/visual review remain outstanding.

## Depth-map and optical instruments 352–361

- Added ten independent depth audio profiles in `depthAudio.ts` and role-specific surface warps for contour relief, normal-directed hatch, Z-slices, voxel columns, stereo parallax, depth of field, cast shadows, displacement grids, ambient stipple and refractive lenses.
- Updated `depthShared.ts` so the selected instrument's audio profile affects its depth field, ripple propagation, light orientation, focus plane, deformation and detail response. The renderers continue to use their native measurements (surface normals, height slices, parallax, focus, shadow and gradients).
- Added `tests/depthAudio.test.ts` with ten drive-signature and actual Canvas-output checks; registered it in `npm test`.
- No IDs or preset numbers changed; protected 288–290 remain untouched. No dependencies or lockfiles changed; no third-party code copied. Source/test files remain below 500 lines.
- Validation: latest CI is required after the depth wave. Preview/export parity, portrait composition and real-track visual/performance review remain outstanding.

## Expanded pin-board processes 362–371

- Added ten distinct simulation clocks and edge-triggered excitations for Aurora Curtain (mid/air shear), Faultline Shear (low/bass slip), Cymatic Plate (mid/high modal response), Magnetic Dipole (stereo/correlation field), Fingerprint Helix (centroid/ridge drift), Accretion Disk (bass/low compression), Solar Corona (high/air streamer flare), Nebula Cloud (air/movement drift), Voronoi Crust (flux/high fracture) and Leaf Venation (mid/stereo branching).
- The shared pin renderer now applies each variant's clock and trigger callbacks; sustained high levels produce one excitation per rising edge rather than depositing a hit every frame.
- Existing per-variant surface-height functions remain intact. All 60 Pushpins audio-height functions retain distinct isolated-band signatures. No preset IDs or indices changed; 288–290 remain untouched.
- No dependencies or lockfiles changed; no third-party code copied. `pinsExtraA.ts` remains below 500 lines.
- Validation: latest CI is required after the pin-board expansion. Preview/export parity, portrait composition and real-track visual/performance review remain outstanding.

## Expanded pin-board processes 372–381

- Added independent clocks and edge-triggered excitations for Fractal Bough (bass/mid branching), Geodesic Dome (high/bass facet loading), Gear Sun (low/high tooth rotation), Clock Escapement (transient impulse), Warp/Weft (mid/low interlacing), Tornado Funnel (low/stereo circulation), Vortex Street (mid/high wake shedding), Rainfall Basin (transient impacts), River Delta (low/mid distributary flow) and Cascade Steps (bass-driven terrace surges).
- These ten designs retain their distinct authored surface-height fields; their simulation clocks and impact events now respond to their own acoustic drivers through the shared pin renderer.
- The 60 Pushpins entries remain registered with unique IDs, labels, descriptions and isolated-band response functions. No IDs or preset numbers changed; 288–290 remain untouched.
- No dependencies or lockfiles changed; no third-party code copied. `pinsExtraA.ts` remains below 500 lines.
- Validation: latest CI is required after the additional pin-board wave. Preview/export parity, portrait composition and real-track visual/performance review remain outstanding.

## Expanded pin-board processes 382–386

- Added independent clocks and rising-edge excitations to Foam Cells (high/low membrane swell), Bubble Chamber (transient track/bubble events), Lava Crust (bass-driven plate pressure), Quartz Growth (high/mid facet accretion) and Glacier Crevasse (low/high fracture propagation).
- Existing per-preset height and lean functions remain the source of the geometry; the added clocks and events deepen the material-process behaviour without changing the pin renderer's deterministic construction.
- No IDs or indices changed; protected 288–290 remain untouched. No dependencies or lockfiles changed; no third-party code copied. `pinsExtraA.ts` remains below 500 lines.
- Validation: latest CI is required after the extended pin-board wave.

## Expanded pin-board processes 387–396

- Added independent clocks and rising-edge excitation for Dune Ridges (air/low wind transport), Mountain Spine (bass/mid ridge loading), Canyon Strata (mid/bass sediment bands), Tectonic Plates (bass/low fault slip), Braid Field (mid/high strand crossings), Rosette Engine (mid/high petal serration), Helix Column (mid/low helical twist), Heartbeat Membrane (bass/transient contraction), Skull Relief (bass/mid sculptural loading) and Palm Terrain (mid/low crease relief).
- Each retains its own authored height and lean geometry; the shared renderer now advances and deposits events according to the preset's acoustic process.
- No IDs or indices changed; protected 288–290 remain untouched. No dependencies or lockfiles changed; no third-party code copied. `pinsExtraB.ts` remains below 500 lines.
- Validation: latest CI is required after the additional pin-board wave.

## Expanded pin-board processes 397–406

- Added independent clocks and rising-edge excitations for Muscle Fibers (high/low striation), Gear Train (low/mid transmission), Cyclone Eye (bass/low storm wall), Waveguide Modes (mid/high resonant modes), Sonar Basin (transient/high range sweep), Pendulum Wave (mid/low coupled oscillation), Bloom Disk (mid/high petal opening), Moiré Saddle (mid/high interference), Honeycomb Relief (bass/low cell pressure) and City Grid (bass/high tower loading).
- These ten designs retain their separate authored geometry and overlays; the shared pin renderer now gives each a distinct simulation rate and event source.
- No IDs or indices changed; protected 288–290 remain untouched. No dependencies or lockfiles changed; no third-party code copied. `pinsExtraB.ts` remains below 500 lines.
- Validation: latest CI is required after the pin-board wave.

## Expanded pin-board processes 407–411

- Completed distinct simulation clocks and edge-triggered events for Circuit Traces (flux/byte propagation), Harmonic Scape (low/mid/high partial structure), Subwoofer Cone (bass/subwoofer membrane), Crystal Quadrants (mid/high facet fronts) and Lens Array (centroid/air focusing).
- All 50 expanded pin-board variants now have preset-specific simulation clocks and event excitation on top of their individual authored height and lean functions. The shared renderer still uses deterministic seeded positions and rising-edge hit creation.
- The 60 Pushpins catalogue entries retain their original IDs and indices; protected 288–290 remain untouched. No dependencies or lockfiles changed; no third-party code copied. Both expanded pin source files remain below 500 lines.
- Validation: latest CI is required after the full expanded pin-board pass. Preview/export parity, portrait composition and real-track visual/performance review remain outstanding.

## Generative and simulation systems 412–427

- **412 Spectral Cube:** retained the projected 3D filament volume, spectral density, bass pressure, mid/low twist, high-band sparks and transient/flux event edges. Replaced non-project colors with `rc.pal` and added a portrait-specific cube scale and vertical anchor.
- **413 Network Typography:** retained glyph slicing, graph proximity and fragmentation/reassembly controls; replaced green/purple colors with project foreground/accent and arranged the word fragments vertically in portrait composition.
- **414 Texture Matrix:** intentionally remains sound-agnostic. Its six former multicolor palettes are now three permutations of `rc.pal.bg`, `fg`, `fgHigh` and `accent`; the 9:16 grid uses `rc.composition` rather than inferred dimensions.
- **415 Blob Hunter** and **416 Greeble Core:** retain persistent identity tracking and articulated part geometry. Greeble now has a larger portrait-specific mechanical assembly layout.
- **417 True Datamosh:** retains deterministic source generation, previous-frame patch matching and persistent-output smearing. GPU and bounded CPU paths remain separate; the fallback's 640px working limit is deliberate.
- **418 Curl Smoke:** GPU path retains 65,536 persistent agents; the bounded CPU fallback uses 720. Both now use the same clamped frame delta and reduced-motion time scale. The fallback and GPU viewport have explicit portrait insets; catalogue wording now states the fallback count.
- **419–427 scientific/simulation systems:** Latent Atlas keeps tagged cluster/sphere/lattice migration; Slice Scanner retains plane intersection and histogram; Schlieren derives its offscreen luminance from the project palette; Electron Scope retains seeded grains and scan refresh; Shape Migration retains spring-driven 3D morphing; Mycelium retains nutrient-gradient branching; Lenia retains continuous-state convolution; Fractal Flame maps its density histogram through the project palette and uses a square portrait field; Powder Chamber keeps its material automaton and centers its 2:3 simulation field in portrait.
- Updated the generative renderer smoke suite to supply composition/palette context and assert black/white/red-only output for Spectral Cube, Network Typography and Texture Matrix. Texture Matrix's sound-agnostic assertion remains in place. Existing scientific, simulation, GPU-agent and True Datamosh regression suites remain registered in `npm test`.
- Corrected the stale shared-GPU test to assert Curl Flow's resolved audio-modulated phase instead of the obsolete static phase value.
- No preset IDs or indices changed. Protected 288–290 remain untouched; index 411 remains unchanged. No dependencies or lockfiles changed; no third-party code copied. All touched source and test files remain below 500 lines.
- Validation: latest CI is running after this wave. Local preview/export comparison, full-track visual review and 4K/60fps performance review remain outstanding.

## Studio bundle splitting

- Moved Discovery, Shorts Workflow, Video Editor, Sequencer, Synthesis, Seed Comparison and References views behind typed React lazy boundaries. These secondary workspaces now load only when their corresponding view is opened; the Video Studio stage and audio/visual transport remain eager.
- Each lazy view has a small in-app loading fallback. This is intended to reduce the initial Studio entry chunk without changing workspace behaviour or adding dependencies.
- Validation required: Windows lint, full tests, line-count check and production build; inspect emitted chunk sizes and exercise each lazy route in the desktop/browser preview. Do not treat chunk splitting as complete until route loading and Electron packaging are checked.

- Follow-up typecheck fix: lazy wrappers now derive each view's props from its exported component type; the Video Editor export-duration callback is explicitly numeric. This removes the temporary `any` prop boundary and restores strict callback inference.


## Full-catalogue renderer audit

- Added `tests/visualPresetAudit.test.ts` to exercise every non-core catalogue renderer through the actual extended-style dispatcher.
- The audit checks registry coverage, fixed-context deterministic replay, 9:16 drawing output, and whether a contrasting audio passage changes each sound-reactive renderer's actual Canvas command trace. Texture Matrix is excluded from audio-response checks by design.
- This is a regression gate, not a claim that visual quality can be judged by command traces alone. Human review of composition, legibility, material plausibility, long-run simulation stability and export parity remains required.
