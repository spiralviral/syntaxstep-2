# Part A — full-track 4K export verification

**Recorded:** 2026-12-25 (Asia/Kolkata)  
**Repository:** `spiralviral/syntaxstep-2`  
**Audit branch:** `audit/part-a-export-diagnostics`  
**Baseline:** `620c20fb2ebe63f055b304e445c9db2910107fee`  
**Diagnostics commit:** `1fd5c502398439f54549404e51787158ecdb34c5`

## Outcome

**PASS — one complete, user-watched full-track 4K/30 fps export completed successfully.**

The SyntaxStep export status reported:

| Property | Observed result |
|---|---:|
| Resolution | 3840 × 2160 (4K) |
| Aspect ratio | 16:9 |
| Frame rate | 30 fps |
| Duration | 229.0 seconds |
| File size | 545.0 MB |
| Displayed average bitrate | 20.0 Mbps |
| Video codec | H.264 |
| Audio codec | AAC |
| Export status | Ready |

The user watched the rendered MP4 from beginning to end and reported that the video and audio were all correct, with no visible or audible defects. This is a user playback verification; it is not an independent frame-by-frame visual analysis.

## Bitrate interpretation

The 20.0 Mbps shown in the Ready status is the **measured average bitrate of the finished file**, not the encoder target.

At 3840 × 2160 and 30 fps, the current H.264 `getBitrate()` calculation selects the 4K bits-per-pixel factor (0.23) and the 30 fps multiplier (0.65):

`0.23 × 3840 × 2160 × 60 × 0.65 = 74,400,768 bits/second`

That is a nominal encoder target of approximately **74.4 Mbps**. The UI separately calculates the displayed 20.0 Mbps from the finished file's byte size and duration. The successful export therefore used the existing default 4K30 H.264 target; the user did not lower or manually change the bitrate.

Relevant source:
- [`getBitrate()` and export bitrate rules](../src/utils/exporter.ts)
- [Rendered-file size and displayed average bitrate](../src/hooks/useExportJob.ts)
- [Encoder target passed to Mediabunny](../src/utils/renderVideo.ts)

## Preserved local media evidence

The MP4 was copied (not moved) from the Downloads folder into:

`artifacts/part-a-evidence/videos/syntaxstep-syntaxstep-prime-SS-2026-D47A-16x9-4k-30fps.mp4`

The original Downloads file was left intact. SHA-256 was calculated independently for the original and the evidence copy; both returned the same value:

`66B2E11346897189A7A53A475A5FCFAEF55DFBE812B2AE80973018ED89F3F8C4`

The MP4 is intentionally retained as a **local evidence artifact**, not added to ordinary Git history. Keep the file and this hash together. A matching hash establishes that the evidence copy is byte-for-byte identical to the original; it does not, by itself, validate playback.

## Earlier quota failures and remaining uncertainty

Earlier full-track 4K30 attempts stopped with a browser storage-quota error. Those failures occurred with the same calculated H.264 target bitrate (approximately 74.4 Mbps). The later successful run demonstrates that this export profile can complete; it does **not** establish the root cause of the earlier failures or prove that the failures are impossible to reproduce.

The approved diagnostics patch records the failing export stage, write ranges, frame progress, storage snapshots before cleanup and at failure, and Chrome JS heap information when available. It reports this information in the existing UI error. Because the later export succeeded, it produced no failure diagnostic snapshot. The earlier quota incident therefore remains **unexplained**, not a confirmed encoder-bitrate defect.

No bitrate, codec, renderer, export-format, project-format, dependency, or lockfile change was made for this successful test.

## Diagnostics patch and CI

The narrow diagnostics patch is committed on `audit/part-a-export-diagnostics` at:

`1fd5c502398439f54549404e51787158ecdb34c5`

The patch touched four files:
- `src/hooks/useExportJob.ts`
- `src/utils/exportDiagnostics.ts` (new)
- `src/utils/renderVideo.ts`
- `tests/exportReplay.test.ts`

The associated GitHub Actions run completed successfully: [CI run #855](https://github.com/spiralviral/syntaxstep-2/actions/runs/51648467505). The final run passed the line-count check, lint, strict type-check, tests on Node 22 and Node 24, production and offline/vintage builds on both versions, Playwright Chromium tests, and the Windows installer build/install/desktop smoke test.

## Scope and disposition

- This record closes the **full-track 4K30 export/playback evidence item** for the tested project and machine.
- It does not certify every resolution, frame rate, duration, machine, or browser.
- The earlier storage-quota failure remains in the audit history as an unresolved intermittent failure.
- The diagnostics branch remains separate from `main`; the audit baseline was `620c20f`.
- PR #12 remains untouched and unmerged.
- Do not infer that all Part A / Stage A gates are complete from this export result alone. Other audit evidence and sign-off criteria remain governed by the Part A audit checklist.
