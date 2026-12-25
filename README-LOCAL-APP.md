# SYNTAXSTEP — local Windows app

SYNTAXSTEP is packaged as a Windows desktop application. The desktop runtime loads the built app from the local installation; it does not start a localhost server in production and does not need an account, API key, or cloud backend.

## Development

Requirements: Node.js 22 or 24 and npm 10.

```powershell
npm ci
npm run dev:desktop
```

This starts Vite on `127.0.0.1:3000` and launches the Electron development shell. It is a development workflow only.

## Build the Windows installer

Run on Windows. The build step automatically repairs a missing Windows Rolldown native optional dependency when npm has skipped it:

```powershell
npm ci
npm run package:win
npm run smoke:desktop
```

The x64 NSIS installer is written to:

```text
release/SYNTAXSTEP-Setup-0.1.0-x64.exe
```

The smoke test launches the installed app without Vite, verifies its secure local protocol and OPFS persistence across relaunch, then runs the app's own 8-second 1080p/30fps MP4 export. It inspects the MP4 container for video and audio tracks and asks Chromium to decode the first video frame. It also checks that packaged use and export make no remote network requests.

The installer is currently unsigned. Windows SmartScreen may display an unknown-publisher warning until a code-signing certificate is configured.

## Local data

The Electron profile is stored in the current Windows user's application data at:

```text
%APPDATA%\SYNTAXSTEP
```

This profile holds the browser storage used for the active patch, custom presets, locks, remembered output-folder handle, and OPFS export scratch data. The installer does not erase this profile when the app is uninstalled.

Use **Save .schemata** to create a portable project file. It includes the patch, custom presets, track settings, uploaded source audio and saved track analysis/tempo map. Store these project files somewhere backed up; they are separate from the app's profile.

Choose an output folder inside the app to send MP4 and project exports directly to a stable local directory. Without a selected folder, Chromium downloads to the user's Downloads directory.

## Offline use

The packaged renderer uses only bundled assets and a local secure app protocol. Remote requests from the packaged renderer are blocked. External reference links, when explicitly clicked, open in the operating system's browser and may of course need internet access.
