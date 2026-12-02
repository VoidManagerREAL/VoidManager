<div align="center">

<img src="src-tauri/icons/icon.png" alt="VoidManager" width="112">

# VoidManager

**Every account. One screen.**<br>
A free, open-source Roblox account manager for Windows: tiled multibox, live view, macros, an auto clicker
and automation, in one clean app.

![Windows 10 | 11](https://img.shields.io/badge/Windows-10%20%7C%2011-0078d4?style=flat-square&logo=windows)
![Tauri 2](https://img.shields.io/badge/Tauri-2-24c8db?style=flat-square&logo=tauri&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-2024-dea584?style=flat-square&logo=rust&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=white)
![License: MIT](https://img.shields.io/badge/license-MIT-8b5cf6?style=flat-square)

</div>

## Download

Get the newest **VoidManager-Setup.exe** from [Releases](https://github.com/VoidManagerREAL/VoidManager/releases). It installs for your
Windows user (no admin rights) and keeps itself up to date: every update is signed, and VoidManager refuses one that isn't.

Questions, bugs and ideas: [VoidManager's Discord](https://discord.gg/3PbaeBur83).

## What it does

**Easy from the first minute.** VoidManager asks how well you know account managers. Beginners see
Home, Play, Live and Accounts; Intermediate adds Macros, the auto clicker, Boost, Servers, Stats and
Discord; Master shows every tab. Change it any time in Settings, and hidden tabs still open from search
(`Ctrl+K`).

| | |
|---|---|
| 🪟 **Tiled multibox** | Every client gets its own tile on your screen as soon as it's in a game: **Fit**, **Tiny** or **Main** (one big window, the rest in a column beside it). Tiles are borderless, so every pixel is game. `Ctrl+Alt+1`–`9` jumps to a tile, `Ctrl+Alt+←`/`→` steps through them and `Ctrl+Alt+Enter` swaps the one in front into the main spot. |
| 📺 **Live** | Every running client, moving, side by side. Click one to play it, pop one out **picture-in-picture**, open the **mini overlay**, and a tile glows when its client drops. |
| 📣 **Broadcast** | Type one chat message or press one key, and it goes to every client you picked. |
| ⏺️ **Macro recorder** | Press Record, play, press F8. Your keys, holds, clicks and timing become a macro you can edit, repeat and play into any client. Ready-made macros (anti-AFK walk, jump spam, chat message…) and **share codes** to swap macros with friends. |
| 🖱️ **Auto clicker** | Interval down to the millisecond, left, right or middle, single or double, until stopped or a set count, where the pointer is or on a picked spot, only while Roblox is in front. `F6` starts and stops it. |
| 🌐 **Sign in with Chrome or Edge** | Add an account by signing in to Roblox in your own browser; it's saved the moment you're in. Keep going and a new tab opens for the next account. |
| ✍️ **Sign-up helper** | Makes up a username, password and birthday and fills them in on Roblox's sign-up page. You press Sign up and solve the check yourself; the new account is then saved. |
| 🔐 **Your VoidManager account** | Sign in each time with an email and password, or open straight away: either way your accounts are encrypted on this PC (Windows DPAPI, or Argon2id + AES-256-GCM). Windows Hello works too. |
| 📦 **Import** | Roblox Account Manager's `AccountData.json`, cookie lists from any manager, and VoidManager, RoSync and RoALT backups. |
| 🌊 **The Void look** | A violet theme with soft animated waves. Animations go Full, Light or Off, and the waves can move, stand still or go away, at the height and speed you like. |

And everything you'd expect from a serious manager:

- **Launching**: paste any game link, place ID, server, private server or `@username` and send one account or
  fifty into it, into the same server or spread out; a launch queue you can pause and reorder; chain join.
- **Keeping them running**: auto-rejoin, crash restarts, anti-AFK, CPU, memory and FPS limits per client,
  a monitor of what each one uses, and Boost for squeezing more clients onto your PC.
- **Automation**: schedules, follow players, rules ("3 crashes in 10 minutes → tell me"), server hops,
  game update watching, Discord and phone alerts, a local API and an OBS overlay.
- **Accounts**: groups and smart groups, health checks, notes and checklists, friends across accounts,
  Robux and limiteds over time, stats and a weekly Wrapped.
- **Phone control** (Remote), a command palette, a command line, portable mode and automatic backups.

## Install

1. Download `VoidManager-Setup-<version>.exe` from this repository's **Releases**.
2. Run it. No admin rights needed; it installs to `%LOCALAPPDATA%\Programs\VoidManager`.
3. If SmartScreen warns (the installer isn't code-signed yet), click **More info → Run anyway**.

Needs Windows 10 (1809+) or 11, x64, and the WebView2 Runtime (built into Windows 11; Setup offers it if missing).

## Build from source

**Needs:** Node.js 24, Rust (stable, with the Visual Studio Build Tools' C++ workload) and, for the
installer, [Inno Setup 6.6+](https://jrsoftware.org/isdl.php).

```powershell
git clone https://github.com/VoidManagerREAL/VoidManager.git
cd voidmanager
npm ci
npm run tauri dev        # the full app, with hot reload
```

| Command | What it does |
|---|---|
| `npm run tauri dev` | Runs the full app. |
| `npm run dev` | Runs the UI alone in a browser, against a mock backend (`src/dev/mockIpc.ts`). |
| `npm run build` | Type-checks, checks translations and the IPC contract, builds the UI into `dist/`. |
| `npm run bindings` | Regenerates `src/bindings/` from the Rust types (after changing a `#[ts(export)]` type). |
| `powershell -ExecutionPolicy Bypass -File scripts\build-installer.ps1` | Release build plus installer: `dist-installer\VoidManager-Setup-<version>.exe`. |
| `bash scripts/build-installer-nsis.sh` | The same installer built on Linux (Ubuntu 24.04): a MinGW cross-build plus `installer/VoidManager.nsi`. See the script's header for what to install. |

> [!TIP]
> Set `VOIDMANAGER_DATA_DIR` to a scratch folder to run a build without touching your real accounts.

### Your own addresses

VoidManager has no servers of its own built in. Each of these environment variables, set when building, turns
one thing on (the release workflow fills in `VOIDMANAGER_GITHUB_REPO` by itself; the rest are optional
repository **Variables** under *Settings › Secrets and variables › Actions*):

| Variable | Turns on |
|---|---|
| `VOIDMANAGER_GITHUB_REPO` | `owner/name` on GitHub: update checks, release notes in News, the Releases link |
| `VOIDMANAGER_GITLAB_PROJECT` | The same from a gitlab.com project instead (wins when both are set) |
| `VOIDMANAGER_DISCORD_INVITE` | The Discord button (`https://discord.gg/...`) |
| `VOIDMANAGER_DISCORD_APP_ID` | Discord rich presence: create an app at discord.com/developers, upload your logo as an art asset named `voidmanager` |
| `VOIDMANAGER_DONATE_URL` | The Donate button (Ko-fi, Buy Me a Coffee, a Roblox gamepass, GitHub Sponsors) |
| `VOIDMANAGER_ONLINE_URL` | The online counter: deploy `server/online-counter` (Cloudflare Worker) and put its `/ping` URL here |
| `VOIDMANAGER_REMOTE_RELAY`, `VOIDMANAGER_REMOTE_WEB` | Remote (phone control): host `server/remote-relay` and `web/remote`, see their READMEs |
| `VOIDMANAGER_EXTRAS_URL`, `VOIDMANAGER_SPONSOR_URL` | A supporters list (Hall of Fame) and a sponsor card in News |

Links the app opens must be on a host allowed in `src-tauri/capabilities/main.json` (GitHub, Discord,
Ko-fi, Buy Me a Coffee and roblox.com are already).

## Releasing

Pushing to `main` builds, tests, signs and publishes a release (`.github/workflows/release.yml`). Once,
before the first one:

1. Run `node scripts/new-update-key.mjs`. It writes the public key into `src-tauri/src/self_update.rs`
   (commit that) and the private key to `voidmanager-update-key.pem`.
2. Add the whole `.pem` text as a repository **secret** named `VOIDMANAGER_UPDATE_KEY`, then move the file
   somewhere safe. It must never be committed: anyone with it can push updates to every VoidManager.
3. Push. The first release takes the version in `src-tauri/tauri.conf.json` (1.0.0); each later push
   bumps the patch number. Write each version's notes in [CHANGELOG.md](CHANGELOG.md).

Installed copies check your repository's latest release every 6 hours and only install one signed with
your key.

## Project layout

| Path | What's there |
|---|---|
| `src/` | The React UI: `features/live`, `features/clicker`, `features/macros`, `features/automation`, `app/` |
| `src-tauri/src/` | The Rust backend: `instances/` (tiles, clicker, recorder, macros), `browser_signin.rs`, `automation.rs`, `brand.rs` (your addresses) |
| `src/bindings/` | TypeScript types generated from the Rust ones |
| `src/i18n/locales`, `src-tauri/locales` | Translations: 18 languages, checked by `npm run build` |
| `installer/VoidManager.iss` | The Inno Setup installer |
| `server/`, `web/remote` | Optional services you can host yourself (online counter, Remote relay and dashboard) |

## Safety and privacy

- Accounts are only ever signed in on this PC; cookies are encrypted at rest and kept out of logs and
  diagnostics. Copied cookies are cleared from the clipboard after 30 seconds.
- VoidManager talks to `*.roblox.com` and `*.rbxcdn.com`, plus only the addresses you built it with.
- Use it for accounts you own. Running several accounts is fine on Roblox; using them to break a
  game's rules or Roblox's Terms of Use isn't, and VoidManager doesn't change what Roblox allows.

## License

[MIT](LICENSE). VoidManager started from the code of [RoALT](https://github.com/inspectsoftware/RoALT) by
inspectsoftware (MIT), whose copyright notice it keeps as the license requires; see [NOTICE.md](NOTICE.md).
VoidManager isn't affiliated with Roblox Corporation or with RoALT.
