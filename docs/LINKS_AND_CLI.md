# voidmanager:// links and the command line

Other tools can drive VoidManager in two ways. A **`voidmanager://` link** opens Play with a game or server
already filled in. The **command line** (`VoidManager.exe --launch …`) runs a favourite, closes or stops
clients, or hops servers. This page covers both, for RoVoid (the browser extension), Stream Deck
buttons, Task Scheduler and your own scripts.

Both work whether VoidManager is closed or already open. When VoidManager is already running, the new
`VoidManager.exe` hands its arguments to the running copy and exits (single instance), so nothing starts
twice.

## voidmanager:// links

The installer registers `voidmanager:` for the current user
(`HKCU\Software\Classes\voidmanager\shell\open\command` → `"VoidManager.exe" "%1"`). A portable copy registers
nothing, so its links only work if VoidManager is also installed.

### Formats

| Link | Opens Play with |
| --- | --- |
| `voidmanager://play?place=<placeId>` | that game |
| `voidmanager://play?place=<placeId>&job=<jobId>` | that exact server |

- `place` is the place id (digits, above 0), the number in `roblox.com/games/<placeId>/…`.
- `job` is the server's job id, a UUID like `3f2b8c1e-6d5a-4c1b-9e0f-1a2b3c4d5e6f`. Upper or lower
  case both work.
- `voidmanager://play/?place=…` (with the slash) works too. Other query values are ignored.
- The whole link must be 2048 characters or fewer.
- Private servers (link codes, access codes) are **never** accepted in a `voidmanager://` link. Share
  those as ordinary Roblox links instead (see below).

Anything else is ignored and logged in `voidmanager.log` (Debug): `voidmanager://home`, a missing or zero
`place`, or a `job` that isn't a UUID.

### What happens

1. VoidManager opens (or comes to the front) on **Play** with the target filled in.
2. **You pick the accounts and press Play.** A link never launches anything by itself, so no web
   page can start your accounts.
3. With a master password, the link waits until the vault is unlocked.

### Roblox's own links work too

`VoidManager.exe` accepts these as arguments the same way:

- `roblox://placeId=<id>` and `roblox://navigation/…` deep links, including private servers and
  following a user.
- `roblox-player:…` (the link roblox.com's Play button opens). With VoidManager set as the **Default
  Roblox launcher** and **Pick the account for browser Play links** on (both in Settings), a Play
  click on roblox.com comes to VoidManager and fills in Play, so you pick the account. This link can be up
  to 8192 characters.

### From the RoVoid extension

A page or extension can open the link like any other URL:

```js
// A game:
window.location.href = `voidmanager://play?place=${placeId}`;
// A server, from the server list on a game page:
window.location.href = `voidmanager://play?place=${placeId}&job=${jobId}`;
```

Chrome asks "Open VoidManager?" the first time and can remember the answer for roblox.com. Build the link
from numbers and UUIDs you have checked (`/^\d{1,19}$/`, `/^[0-9a-f-]{36}$/i`), and never pass page
text straight in.

To check whether VoidManager is installed, there is no reliable way from a web page: Chrome gives no
error when a protocol has no handler. Show the button and explain where to get VoidManager if nothing
happens.

## Command line

```
VoidManager.exe --launch "<favourite>"
VoidManager.exe --close-all
VoidManager.exe --stop-all
VoidManager.exe --hop
```

| Flag | Does |
| --- | --- |
| `--launch "<name>"` | Launches that favourite: its signed-in accounts that aren't already running. The name is matched ignoring case and spaces at either end. No match → a notice says so. |
| `--close-all` | Asks every running client to close (the tray's "Close all clients"). |
| `--stop-all` | Ends every Roblox client at once (the panic stop). |
| `--hop` | Moves every client to another server of the game it's in. |

- Flags can be combined and run in order: `VoidManager.exe --close-all --launch "Night farm"`.
- `--launch` can appear more than once.
- Started this way, VoidManager opens in the tray; an open window stays as it is.
- Results and errors show as notices (the bell, Discord and phone alerts if set up), never as an
  exit code. The command returns at once.
- With a master password, `--launch` and `--hop` need the vault unlocked. Otherwise a notice says
  it couldn't run.

### Examples

**A desktop shortcut:** right-click VoidManager's shortcut › Properties, and put the flags after the
quoted path in Target:

```
"C:\Users\<you>\AppData\Local\Programs\VoidManager\VoidManager.exe" --launch "Farm"
```

**Task Scheduler** (or use VoidManager's own Automation, which needs no setup): Program
`…\VoidManager.exe`, Arguments `--launch "Farm"`.

**PowerShell:**

```powershell
& "$env:LOCALAPPDATA\Programs\VoidManager\VoidManager.exe" --hop
```

## Not covered yet

The extension can't yet:

- Launch a favourite, or pick accounts, from a link
- Read VoidManager's state back (what's running, which accounts are signed in)

Both need a deliberate design first, because a web page must never be able to start or list your
accounts. If RoVoid needs them, the safe route is a local, paired connection like Remote's, not
more link formats.

## Local API and stream overlay

Settings › Remote › **Local API and stream overlay** starts a small web server on `127.0.0.1`
(port 47821 unless you change it). Only this PC can reach it, and every request needs the token
shown there (**Copy token**; **New token** stops the old one at once).

**OBS:** add a *Browser* source with the overlay link (**Copy overlay link**). It shows how many
alts are in game (and a batch's progress), never names. Add `&label=farming` to the link to change
the small line under the number.

**Your own tools:** send the token as `Authorization: Bearer <token>` (or `?token=` on a GET).

| Request | What it does |
|---|---|
| `GET /status` | `{ inGame, starting, disconnected, accounts, locked, batch }` (batch: `{ inGame, total, paused }` or null) |
| `GET /favourites` | `[{ id, name }]` (423 while VoidManager is locked) |
| `POST /favourites/{id}/launch` | Launches that favourite's accounts that aren't running, as the tray does (202) |
| `POST /close-all` | Asks every client to close (202) |

Requests from a web page are refused (a POST with an `Origin` header, or a `Host` other than
`127.0.0.1` / `localhost` at that port), so a site you visit can't drive VoidManager.

```powershell
$t = "<token>"
Invoke-RestMethod http://127.0.0.1:47821/status -Headers @{ Authorization = "Bearer $t" }
Invoke-RestMethod http://127.0.0.1:47821/favourites/3/launch -Method Post -Headers @{ Authorization = "Bearer $t" }
```
