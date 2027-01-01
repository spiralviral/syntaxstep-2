# Repository integrations

## Prompt 0 — pre-drop buildup signal

- Drop events are aligned to the nearest detected downbeat before the track player emits their drop pulses.
- A deterministic `build` value ramps from 0 to 1 across the eight complete detected bars before the next aligned drop. Drops without eight preceding downbeats have no buildup window.
- `TrackBeatState.build` passes into visual `BeatInfo.build`; preview uses the live state, export capture snapshots it, and offline rendering replays the captured track state.
- No dependency or lockfile changes.

### Remaining acceptance check

Audition a track with at least eight bars before a detected drop. Confirm the buildup rises in the live preview and remains identical in the exported MP4. This still requires a local listen/visual inspection; automated tests cover timing, preview-state propagation, and export snapshot preservation.
