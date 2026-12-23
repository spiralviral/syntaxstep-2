# Seed Quality Benchmark

This directory defines the frozen seed corpus used to compare SYNTAXSTEP generator versions.

## Current state

- Baseline source commit: `4effd85f0501ec4fe6eec51e89694f8f39892fc3`.
- Corpus: 100 seeds across five genres.
- Groove excerpt: eight bars per seed.
- Full arrangements: two seeds per genre.
- Baseline audio: **not captured**.
- Listening scores: **not recorded**.

The presence of a corpus manifest does not mean that the audio benchmark has been run. Do not report a baseline pass rate or quality score until real audio has been rendered and listened to.

## Frozen generation conditions

For each genre, start from the first built-in preset (`<genre>-01`), enable genre lock, disable BPM lock, preserve the base preset's kit and export settings, and apply the exact seed ID in `corpus.seed-lab.v1.json`.

The baseline commit must be checked out when the original corpus audio is captured. Keep baseline renders immutable. Candidate versions must use the same seed IDs, excerpt boundaries, sample rate, render configuration and starting presets.

## Storage

Keep manifests, scoring rubrics and metric definitions in Git. Keep rendered WAV/PCM assets and listening-session exports outside the source tree in the local `benchmark-output/` directory. Do not commit large rendered audio files.

Each captured asset must have a manifest entry containing at minimum:
- corpus ID and seed ID
- source commit and generator version
- starting preset ID and resolved patch settings
- render format, sample rate, channel count and duration
- checksum
- capture timestamp and renderer version

A missing, failed or invalid render is not a comparison candidate.

## Running the corpus definition test

```bash
npm test
```

This validates only the corpus manifest. It does not generate audio, score compositions or prove musical quality.
