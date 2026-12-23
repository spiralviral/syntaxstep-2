# Seed Quality Benchmark

This directory defines the frozen seed corpus used to compare SYNTAXSTEP generator versions.

## Current state

- Corpus: 700 seeds across 35 genres.
- Groove excerpt: eight bars per seed.
- Full arrangements: two seeds per genre (001 and 011), for 70 full arrangements total.
- Current-main 35-genre reference audio: not yet captured.
- Human listening scores: not yet recorded. `benchmark:review` generates a blind browser-based review surface for all 700 eight-bar excerpts; scores must be entered by a human listener.
- The historical `baselineCommit` field in the corpus is provenance metadata only; no WAV baseline exists for that commit. The first auditable reference run is captured from the exact commit that runs the benchmark workflow.

A corpus manifest is not evidence that audio was generated, checked, or listened to. Do not report a baseline pass rate or quality score until the workflow has completed and the WAVs have been auditioned.

## Frozen generation conditions

For each genre, start from the first built-in preset (`<genre>-01`), enable genre lock, disable BPM lock, preserve the base preset's kit and export settings, and apply the exact seed ID as written in `corpus.v1.json (35-genre expansion)`.

Keep candidate runs on the same seed IDs, excerpt boundaries, sample rate, bit depth, render configuration, and starting presets. The workflow records the exact source commit, BPM, kit, duration, and checksum in `manifest.json`. Review the BPM distribution in the manifest to verify tempo coverage rather than assuming the seed list guarantees it.

## Storage

Keep manifests, scoring rubrics, metric definitions, and the blank CSV scorecard in Git. Keep rendered WAV/PCM assets and run reports in the local `benchmark-output/` directory (or the matching CI artifact). Do not commit large rendered audio files.

Each audio asset records:
- corpus ID and seed ID
- source commit and generator version
- starting preset ID via the corpus definition and resolved kit/BPM
- render format, sample rate, bit depth, channels, and duration
- SHA checksum and capture timestamp

A missing, failed, or invalid render is not a comparison candidate.

## Running the corpus

```bash
npm run benchmark:generate
npm run benchmark:render
npm run benchmark:analyze
npm run benchmark:scorecard
npm run benchmark:review
npm run benchmark:score -- <runId>
npm run benchmark:report
```

These commands generate and technically analyze the corpus; they do not perform human listening or prove musical quality. `benchmark:review` creates a blind browser-based score sheet for all 700 eight-bar excerpts. Open `benchmark-output/<runId>/listening-review.html`, listen to each excerpt, score all eight dimensions and overall quality, then export `human-scores.json` into the run folder. `benchmark:score -- <runId>` validates and summarizes the completed human scores. The human release gate remains pending until all 700 seeds have actually been heard and scored. Blind A/B scoring is a separate step after there are two actual generator-version renders for identical seeds.
