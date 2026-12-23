# Standalone desktop architecture audit

## Current application shape

At the audited revision, the application is a Vite + React renderer with no desktop runtime. The production build is a browser bundle. The Vite development server is used only during development.

Audio upload is implemented with the browser `File` API and Web Audio decoding. Track analysis runs in a module Web Worker. Playback and synthesis use Web Audio APIs. Video rendering uses Mediabunny/WebCodecs and writes its large temporary MP4 into the Origin Private File System (OPFS), then saves the resulting file through the browser output-folder/download path.

The `.schemata` project format is a portable JSON container. The project save hook embeds the uploaded source audio and its analysis/tempo map. Opening a project restores that embedded audio and analysis. The active patch, custom presets, BPM lock and genre lock are persisted in `localStorage`; remembered output-directory handles are stored in IndexedDB. A saved `.schemata` file is the portable project backup. The uploaded track is not automatically embedded into browser session storage: users should save the project when they need the source audio and analysis to survive a restart.

## Dependencies and network audit

There was no server entry point, API route tree, or server process in the repository tree. The `@google/genai`, `express`, `dotenv`, and `@types/express` entries were package scaffolding only: no corresponding runtime imports or server files exist in this app. The `.env.example` contained only Gemini and hosted-app URL placeholders and is removed. No AI provider replaces Gemini.

The only external resource required by the initial page shell was the Google Fonts stylesheet (Archivo and IBM Plex Mono). It is removed so the renderer makes no remote font request. The UI falls back to locally available system sans-serif and monospace fonts. GitHub/reference URLs in the reference catalogue are user-facing reference data, not startup dependencies; opening such a link is an explicit user action and launches the system browser.

## Desktop runtime choice

Electron is selected because the current app already relies on Chromium capabilities: Web Audio, module workers, WebCodecs, OPFS, IndexedDB, the File System Access API, and the browser `File` interface. Electron packages the existing renderer without a UI rewrite or a second native audio stack. Tauri would introduce a Rust host and additional bridging work without removing the renderer's Chromium requirements.

The production shell serves the Vite output through a privileged, secure `syntaxstep://app/` protocol rather than a development server or an insecure `file://` origin. This gives relative assets, workers, fetch, audio/video streaming and secure-context browser APIs a stable local origin. The Electron renderer keeps context isolation and sandboxing enabled, with Node integration disabled.

## Local persistence and offline boundaries

The app's Electron `userData` path is fixed to the per-user `SYNTAXSTEP` application-data directory. Chromium `localStorage`, IndexedDB output-folder handles, and OPFS export scratch files therefore live under Electron's persistent user-data profile rather than a build directory. The NSIS installer is configured not to delete app data on uninstall.

The packaged renderer has a restrictive Content Security Policy. Electron additionally blocks HTTP(S) and WebSocket requests from the packaged renderer. User-initiated external reference links are handed to the operating system's browser; they are not required for local creation, playback, analysis, saving or export.

## Build / verification limits

`npm run dev:desktop` starts Vite on loopback and opens the development Electron shell. `npm run package:win` creates an x64 NSIS installer under `release/`. A first build requires the normal npm/Electron package downloads; the installed application does not require internet access to launch or operate.

The offline-build script checks production HTML, CSS and bundled JavaScript for remote page assets and hard-coded remote fetch endpoints. CI builds the Windows installer. This is not equivalent to testing a signed installer on a clean Windows machine with its network physically disconnected; that final release acceptance check remains necessary.
