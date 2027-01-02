# Visual engine foundations — initial audit

Baseline: `main` at `d08997130f3bf67f16081d9404f9c34847d398ab` (2027-01-02).

## Existing infrastructure

- The repository contains 414 visual styles and a shared `regl` renderer.
- The GPU renderer owns a full-screen four-vertex triangle-strip buffer and runs fragment passes into bounded render targets.
- Eight stateful shader paths already ping-pong a previous-frame texture. This is useful temporal accumulation, but it is not yet motion-compensated datamoshing.
- The `signal-corrupt` shader samples a copied source canvas; it does not sample the previous rendered frame.
- Several shaders named as particle systems generate cell/tile-based screen-space patterns in fragment shaders. They do not maintain independent per-particle position/velocity records or render instanced particle geometry.
- The palette compositor maps most red/green signal channels through hard thresholds to the configured background, foreground and accent. This is the main reason many GPU styles collapse to near-binary palette output.

## First vertical slice

Blob Hunter is implemented as an autonomous Canvas2D instrument to validate the new-system standard without changing audio, GPU or export infrastructure. It has seven stable tracker identities, seeded autonomous trajectories, procedural point-cloud clusters, confidence telemetry, lock-loss/reacquisition, coordinate readouts, historical trails and leader connectors that visibly break when tracking is lost.

## Capability sequence

1. Blob Hunter — current Canvas2D path; autonomous motion and tracking state.
2. Greeble Core — full-tone 3D-like procedural geometry and a continuous palette/compositing path.
3. True Datamosh — previous-frame image history with motion-aware displacement and persistent old-frame content.
4. GPU agent particles — persistent particle state, independent velocity/position updates, and geometry/point rendering rather than screen-space tile approximations.

Each system must remain visually coherent with audio disconnected. Audio controls may influence its internal parameters, but must not be the only source of motion or complexity.
