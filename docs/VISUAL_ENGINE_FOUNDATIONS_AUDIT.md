# Visual engine foundations — initial audit

Baseline: `main` at `d08997130f3bf67f16081d9404f9c34847d398ab` (2027-01-02).

## Existing infrastructure

- The repository contains 414 visual styles and a shared `regl` renderer.
- The GPU renderer owns a full-screen four-vertex triangle-strip buffer and runs fragment passes into bounded render targets.
- Eight stateful shader paths already ping-pong a previous-frame texture. This is useful temporal accumulation, but it is not yet motion-compensated datamoshing.
- The `signal-corrupt` shader samples a copied source canvas; it does not sample the previous rendered frame.
- Several shaders named as particle systems generate cell/tile-based screen-space patterns in fragment shaders. They do not maintain independent per-particle position/velocity records or render instanced particle geometry.
- The palette compositor maps most red/green signal channels through hard thresholds to the configured background, foreground and accent. This is the main reason many GPU styles collapse to near-binary palette output.

## Implemented visual systems

The first thirty visual-system prototypes are registered from #415–444: Blob Hunter, Greeble Core, True Datamosh, Curl Smoke, Latent Atlas, Slice Scanner, Schlieren, Electron Scope, Shape Migration, Mycelium Volume, Lenia Bestiary, Fractal Flame, Powder Chamber, CT Stack, Splat Dissolve, Voxel Decay, Cable Harness Rutt–Etra Relief, Exploded Assembly, Fold Engine, Mercury Studio, Macroblock Rot, Time Cube, Monitor Loop, Stride Break, Machine Archaeology, Circuit Organisms, Mechanical Metamorphosis, Fractured Architecture and Synthetic Nervous System. They have independent state models and mechanisms: autonomous tracking trajectories, articulated projected solids, previous-frame displacement, GPU-resident particles, embedding-space migration, rotating volume-plane intersection, refractive density fields and granular microscope scanning.

The simulation and optical families add 48-part exploded mechanical assembly, recursively folding 127-panel architecture, implicit chrome surface shading, macroblock compression decay, time-indexed mosaics, recursive Canvas2D feedback and wrong-row-stride pixel remapping, stratified mechanical relics, evolving PCB graphs, articulated mechanical pose morphing, Voronoi fracture facades and 3D neural pulse networks, identity-preserving shape migration, nutrient-driven 3D branching, continuous Lenia cellular dynamics, iterated fractal histogram accumulation, a sand/water/fire material automaton, slice-volume fan-out, brushstroke-particle dissolution, voxel surface erosion, routed cable harnesses and brightness-displaced scanline relief. The shared GPU palette uses continuous tonal interpolation. The shared GPU layer includes previous-source/previous-output Datamosh history and a 65,536-agent float-texture/point-sprite simulation where supported. Curl Smoke falls back to Canvas2D if float render targets or vertex texture fetch are unavailable.

## First vertical slice

Blob Hunter is the first autonomous Canvas2D instrument. The data/instrument systems expand this principle with tagged embedding migration, geometric volume slicing, optical-density simulation and granular microscope scanning. Their base movement does not depend on audio or BPM.

## Capability sequence

1. Blob Hunter — current Canvas2D path; autonomous motion and tracking state.
2. Greeble Core — full-tone 3D-like procedural geometry and a continuous palette/compositing path.
3. True Datamosh — previous-frame image history with motion-aware displacement and persistent old-frame content.
4. GPU agent particles — implemented as a 65,536-agent Curl Smoke prototype; higher counts, depth-aware accumulation and volumetric trails remain future work.
5. Latent Atlas — cluster/sphere/grid embedding migration.
6. Slice Scanner — moving plane intersection and live section density analysis.
7. Schlieren — side-lit refractive density fields.
8. Electron Scope — granular microscope scanning and instrument telemetry.

Each system must remain visually coherent with audio disconnected. Audio controls may influence its internal parameters, but must not be the only source of motion or complexity.
