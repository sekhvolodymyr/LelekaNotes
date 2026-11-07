# LelekaNotes for Windows

The `windows-desktop` branch contains the Windows desktop client and the shared
web synchronization changes. The main branch is not merged or rewritten.

## Install

Run `LelekaNotes-Setup-0.3.0-x64.exe` on Windows 10/11 x64. Installation is per user;
choose the destination and optional desktop shortcut. The portable alternative is
`LelekaNotes-Portable-0.3.0-x64.exe`. The current build is not digitally signed.

Sign in with the same account as at https://lelekanotes.vercel.app. The desktop
client loads the current web application over HTTPS and uses the same private
account database. It does not run a separate server or upload a local SQLite file.
This release requires the web code from this branch to enable automatic sync and
browser sign-in; later web updates appear without reinstalling the EXE.

## Synchronization and offline use

- Local edits are saved to IndexedDB while typing. Commits are created after a pause.
- Changes sync automatically after about 6–10 seconds of inactivity, on focus,
  and after returning online. The other open client polls for changes every 10 seconds.
- Concurrent compatible edits merge. A conflict pauses automatic sync and asks
  for an explicit choice through the synchronization button. Neither side is silently discarded.
- First launch and first account login require internet. Once the application
  and account are cached, offline changes remain on that device and upload after reconnecting.
- Closing during offline use preserves local changes. Reopen this same desktop
  profile and reconnect to finish syncing; closing the app stops background work.
- Browser and desktop sessions are separate; logging out revokes only that session.
- Profile data lives under `%APPDATA%\LelekaNotes` (Electron user data). Uninstalling
  preserves app data. Removing that directory discards any unsynchronized local copy.

## Browser sign-in

Use “Увійти через системний браузер” in the login form or application menu. Sign in
in your browser, verify the displayed account, and explicitly approve connecting
Windows. A random verifier held only by the desktop app claims the one-time,
five-minute request. A separate session is stored as a Secure/HttpOnly cookie;
the renderer never receives the session token from the main process.

Google authentication runs in the system browser using the existing web flow.
It remains unavailable until Google OAuth credentials are configured on the server.
Email/password login works directly in the desktop application.

## Build and verify

```powershell
npm ci
npm test
npm run build
npm run test:e2e
npm run test:desktop
npm run desktop:build
```

EXE files are generated under `release/windows/`, excluded from Git. Distribute
them as GitHub Release assets attached to this branch. No OAuth, database, or
signing secrets are bundled. Configure a valid Windows signing certificate for a
signed public distribution.

The Electron renderer is sandboxed, with context isolation and Node integration
disabled. Navigation is restricted to the application origin; external HTTP(S)
links open in the system browser. No shell/file APIs are exposed to remote pages.

Шрифти та експорт PDF, DOCX, XLS: [інструкція](export.md).
