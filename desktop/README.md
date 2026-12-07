# FLARE EDIT for Windows

One product, one codebase. The Windows app is a small [Tauri 2](https://tauri.app) shell
(`desktop/src-tauri`) around the **same frontend build** as flareedit.com (`flare-edit-website`).
There is no second editor: every UI, tool and plan change is made once in `flare-edit-website`.

| Piece | Where |
|---|---|
| Editor, account pages, design system | `flare-edit-website/src` (shared) |
| Web ⇄ desktop differences | `flare-edit-website/src/lib/platform.js` |
| Startup splash (desktop only) | `flare-edit-website/editor.html` (`#fe-splash-tpl`), `src/desktop/splash.js`, `public/desktop/splash-1.webp`, `splash-2.webp` |
| Sign-in callback (loopback) | `desktop/src-tauri/src/auth.rs`, `flare-edit-website/src/lib/platform.js` |
| Code signing | `desktop/scripts/sign.mjs`, `signature.mjs`, `desktop/signing.json` |
| Installer tweaks (desktop shortcut, licence page) | `desktop/src-tauri/windows/hooks.nsh` |
| Update prompt | `flare-edit-website/src/desktop/updates.js` |
| Native shell, installer, permissions | `desktop/src-tauri` |

## What the app does

- **Startup (every launch):** Splash 1 for 8 s → soft crossfade with a light sweep → Splash 2 for 8 s →
  the dashboard (signed in) or the sign-in screen; ENTER STUDIO on the dashboard opens the editor. The images are shown exactly as supplied, with one small
  circular loader at the bottom centre that keeps spinning across both screens. The editor boots
  **underneath** the splash (session check, plan, editor render); if that takes longer than 16 s,
  Splash 2 stays up, loader spinning, until it's ready.
- **Offline-capable UI:** the frontend is bundled in the app (served from `tauri.localhost`); no
  remote page is loaded into the window. Editing, local files and rendering run in WebView2
  (Chromium), with its hardware video decode/encode (WebCodecs) and GPU compositing.
- **Accounts:** same Supabase project as the website. Email/password sign-in works in the app.
  Google sign-in and sign-up confirmation links finish in the default browser and come back to the
  app over a one-time loopback listener (`http://127.0.0.1:<random port>/auth-callback`, RFC 8252,
  PKCE — the verifier never leaves the app). Supabase already accepts `127.0.0.1` redirects; no
  dashboard change is needed. After signing in or confirming the email, the app opens the dashboard.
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
3. The updater key pair is in `%USERPROFILE%\.flare-edit-keys\` (`updater.key`, `updater.key.password`,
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
a Start Menu entry (FLAMESONE → FLARE EDIT) and a **FLARE EDIT desktop shortcut** (also restored on
updates). Icons: the official logo on solid black (`src-tauri/icons`, generated from `icons/source.png`). WebView2 is
installed automatically if missing. Every binary goes through `scripts/sign.mjs` (app exe, NSIS
plugins, uninstaller, installer).

## Legal documents

One source, `flare-edit-website/src/legal/docs.js`, feeds:
- the website pages `/legal/<privacy|terms|eula|cookies|refunds|billing|acceptable-use|copyright>`
  (footer, sign-in/sign-up, pricing, checkout and dashboard link to them);
- the installer's licence page: `scripts/eula.mjs` writes `src-tauri/windows/EULA.rtf` before each
  build. The page has an unticked **"I accept the License Agreement."** checkbox; Next stays disabled
  until it's ticked (NSIS `MUI_LICENSEPAGE_CHECKBOX`, see `windows/hooks.nsh`). Updates run passive and
  skip it;
- the app's first-launch notice (`flare-edit-website/src/desktop/consent.js`), which records the accepted
  `LEGAL_VERSION` and time in `localStorage["flare.legal"]` and asks again only when it changes.

Text in `[[…]]` is shown as "To confirm" until FLAMESONE fills it in. Have a lawyer review the
documents; bump `LEGAL_VERSION` for substantive changes.

## Code signing (removes "Unknown publisher")

Windows shows the publisher from an **Authenticode signature by a publicly trusted CA** — nothing else
(the `publisher` field only fills in Apps & features). Until a certificate is configured, builds are
unsigned and `release.mjs` refuses to publish them unless given `--allow-unsigned`.

The name Windows shows is the certificate's subject, so for **"FLAMESONE"** the certificate must be
issued to an organisation legally registered as FLAMESONE. An individual certificate shows the
person's legal name instead.

**Get a certificate (India-based business):** Microsoft Artifact Signing (Azure Trusted Signing,
~US$10/month) has so far only validated organisations in the USA, Canada, EU and UK, and individuals
in the USA and Canada (check Microsoft's current eligibility before buying anything else), so use a public CA's **OV code-signing certificate** (Sectigo, DigiCert,
SSL.com, GlobalSign; roughly US$200–500/year):
1. Register FLAMESONE as a business if it isn't already (e.g. Udyam/MSME, partnership, LLP or Pvt Ltd)
   and make sure the registered name, address and phone number are verifiable in public records or
   directories (a D-U-N-S number helps).
2. Order an **OV Code Signing** certificate with organisation name exactly `FLAMESONE`. Since June
   2023 the key must live on hardware: choose the CA's USB token (FIPS 140-2) or its cloud signing
   service (e.g. SSL.com eSigner, DigiCert KeyLocker).
3. Complete validation (documents + a call-back to the listed phone number), usually 1–7 days.
4. Install the token driver, then find the certificate's thumbprint:
   `Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Format-List Subject, Thumbprint`
5. Build with `FLARE_SIGN_THUMBPRINT=<thumbprint>` and `FLARE_REQUIRE_SIGNING=1` set (cloud signers:
   `FLARE_SIGN_COMMAND`, see `scripts/sign.mjs`). Each file is signed SHA-256 with an RFC 3161 SHA-256
   timestamp (`signing.json` → `timestampUrl`) and verified: valid chain, timestamped, subject
   `FLAMESONE` — otherwise the build fails. Renew with the **same organisation name**, so the
   publisher identity stays the same across updates.

**SmartScreen:** a correctly signed installer shows "Verified publisher: FLAMESONE" in the UAC prompt
instead of "Unknown publisher". A *new* certificate still has no download reputation, so Microsoft
Defender SmartScreen may show "Windows protected your PC" for a while; that fades as the signed
installer is downloaded. EV certificates no longer skip this.

## Releasing

1. Bump `version` in `src-tauri/tauri.conf.json` (and `Cargo.toml`).
2. Build (above), then **install and test that installer** (fresh install and an update over the
   previous version).
3. `node scripts/release.mjs "What's new"` — checks the Authenticode signature, copies the installer to `flare-edit-website/public/desktop/`,
   writes `latest.json` and turns on the website's **Download for Windows** button.
4. Commit and deploy the website. Installed apps see the update on their next launch.

Every released installer stays in `flare-edit-website/public/desktop/` at its own URL
(`https://flareedit.com/desktop/FLARE-EDIT_<version>_x64-setup.exe`) and is never replaced — the Microsoft
Store listing points at a fixed URL. `release.mjs` refuses to overwrite a version that is already published.
Silent install for the Store: `/S`.

## macOS app

The same app builds for macOS on GitHub's Mac runners. `.github/workflows/macos.yml` produces a
universal `.dmg` (Apple Silicon + Intel, macOS 11+) and publishes it as the GitHub release
`mac-v<version>`. It runs automatically when `tauri.conf.json` (the version) changes, or by hand from
GitHub → Actions → "macOS app" → Run workflow. `src-tauri/tauri.macos.conf.json` holds the Mac-only
settings (dmg bundle, `.icns` icon, ad-hoc signature, no updater artifacts).

The website has no Mac download button for now; the `.dmg` is only on the GitHub release.

The Mac build is ad-hoc signed, not notarised (that needs an Apple Developer account). On first launch
macOS says it can't verify the developer. Open it once with right-click → Open, or System Settings →
Privacy & Security → Open Anyway. The Mac app doesn't auto-update yet: `latest.json` only lists Windows.
