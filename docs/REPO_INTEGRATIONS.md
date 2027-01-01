# Repository integrations

## Prompt 0 — pre-drop buildup signal

- Drop events are aligned to the nearest detected downbeat before the track player emits their drop pulses.
- A deterministic `build` value ramps from 0 to 1 across the eight complete detected bars before the next aligned drop. Drops without eight preceding downbeats have no buildup window.
- `TrackBeatState.build` passes into visual `BeatInfo.build`; preview uses the live state, export capture snapshots it, and offline rendering replays the captured track state.
- No dependency or lockfile changes.

### Remaining acceptance check

Audition a track with at least eight bars before a detected drop. Confirm the buildup rises in the live preview and remains identical in the exported MP4. This still requires a local listen/visual inspection; automated tests cover timing, preview-state propagation, and export snapshot preservation.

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
