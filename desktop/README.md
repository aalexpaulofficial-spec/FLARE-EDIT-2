# FLARE EDIT for Windows

One product, one codebase. The Windows app is a small [Tauri 2](https://tauri.app) shell
(`desktop/src-tauri`) around the **same frontend build** as flareedit.com (`lionz-website`).
There is no second editor: every UI, tool and plan change is made once in `lionz-website`.

| Piece | Where |
|---|---|
| Editor, account pages, design system | `lionz-website/src` (shared) |
| Web ⇄ desktop differences | `lionz-website/src/lib/platform.js` |
| Startup splash (desktop only) | `lionz-website/splash.html`, `src/desktop/splash.js`, `public/desktop/splash-1.webp`, `splash-2.webp` |
| Update prompt | `lionz-website/src/desktop/updates.js` |
| Native shell, installer, permissions | `desktop/src-tauri` |

## What the app does

- **Startup:** Splash 1 for 8 s → crossfade → Splash 2 for 8 s → fade → editor, on every launch.
  The images are shown exactly as supplied (whole picture, original proportions); the editor's code
  is preloaded meanwhile.
- **Offline-capable UI:** the frontend is bundled in the app (served from `tauri.localhost`); no
  remote page is loaded into the window. Editing, local files and rendering run in WebView2
  (Chromium), with its hardware video decode/encode (WebCodecs) and GPU compositing.
- **Accounts:** same Supabase project as the website. Email/password works in the app. Google
  sign-in opens the default browser and returns through `flareedit://auth-callback`.
- **Payments:** Razorpay checkout opens in the default browser on flareedit.com; the app picks the
  new plan up automatically. External links open in the browser too.
- **API:** account/billing calls go to `https://flareedit.com/api/*` with the WebView's own fetch
  (Chromium network stack — works behind corporate HTTPS inspection); the API allows the app's
  origin (`http://tauri.localhost`) via CORS in `api/_lib/http.js`.
- **Updates:** `tauri-plugin-updater` reads `https://flareedit.com/desktop/latest.json`, verifies the
  installer's minisign signature against the public key compiled into the app, and offers
  **Update now / Update later**. Projects, sign-in and settings live in the WebView2 profile
  (`%LOCALAPPDATA%\com.flamesone.flareedit`), which updates don't touch. The updater uses Windows'
  TLS and certificate store (`native-tls`), so it also works behind HTTPS-inspecting firewalls.

## One-time setup

1. Rust (MSVC toolchain), Visual Studio Build Tools with C++, Node 20+.
2. `cd desktop && npm install`
3. Supabase → Authentication → URL Configuration → **Redirect URLs**: add `flareedit://auth-callback`
   (needed for Google sign-in in the app).
4. The updater key pair is in `%USERPROFILE%\.flare-edit-keys\` (`updater.key`, `updater.key.password`,
   `updater.key.pub`). **Back it up and never commit it** — without it, installed apps can't be updated.

## Build the installer

```powershell
cd desktop
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content "$env:USERPROFILE\.flare-edit-keys\updater.key" -Raw
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = Get-Content "$env:USERPROFILE\.flare-edit-keys\updater.key.password" -Raw
npm run build
```

Output: `src-tauri/target/release/bundle/nsis/FLARE EDIT_<version>_x64-setup.exe` (+ `.sig`).
The NSIS wizard installs per-user (no admin prompt), lets the user pick the install folder, and creates
Start Menu and desktop shortcuts; WebView2 is installed automatically if missing.

## Releasing

1. Bump `version` in `src-tauri/tauri.conf.json` (and `Cargo.toml`).
2. Build (above), then **install and test that installer** (fresh install and an update over the
   previous version).
3. `node scripts/release.mjs "What's new"` — copies the installer to `lionz-website/public/desktop/`,
   writes `latest.json` and turns on the website's **Download for Windows** button.
4. Commit and deploy the website. Installed apps see the update on their next launch.
