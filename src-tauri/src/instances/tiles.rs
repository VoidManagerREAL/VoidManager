//! The multibox keys (Settings' `tile_keys`, with a window layout on): Ctrl+Alt+1..9 brings that
//! tile's client to the front, Ctrl+Alt+Left and Right step through the tiles, and Ctrl+Alt+Enter
//! swaps the client in front into the first slot (the big one in the Main layout) and lays every
//! tile out again. Registered by `hotkeys`, run through `tray::on_menu` like the other global keys.

use tauri::{AppHandle, Manager};

use super::{afk, process};

/// The keys and what each runs, as `hotkeys` registers them.
pub fn keys() -> Vec<(String, String)> {
    let mut out: Vec<(String, String)> = (1..=9).map(|n| (format!("Ctrl+Alt+{n}"), format!("tile-focus:{n}"))).collect();
    out.push(("Ctrl+Alt+Enter".into(), "tile-main".into()));
    out.push(("Ctrl+Alt+ArrowRight".into(), "tile-next".into()));
    out.push(("Ctrl+Alt+ArrowLeft".into(), "tile-prev".into()));
    out
}

/// Runs a tile key; false when `id` isn't one.
pub fn on_key(app: &AppHandle, id: &str) -> bool {
    let Some(what) = id.strip_prefix("tile-") else { return false };
    let app = app.clone();
    let what = what.to_owned();
    // Window calls wait for the clients: never on the main thread.
    tauri::async_runtime::spawn_blocking(move || run(&app, &what));
    true
}

fn run(app: &AppHandle, what: &str) {
    let s = app.state::<crate::App>();
    // (pid, account) of every tiled client, in slot order.
    let mut tiled: Vec<(usize, u32, i64)> = s.tracker.slotted().into_iter().map(|(_, pid, slot, account)| (slot, pid, account)).collect();
    tiled.sort_by_key(|t| t.0);
    if tiled.is_empty() {
        return;
    }
    let front = process::foreground_pid();
    let at = front.and_then(|f| tiled.iter().position(|t| t.1 == f));
    match what {
        "next" | "prev" => {
            let n = tiled.len();
            let i = match (at, what) {
                (Some(i), "next") => (i + 1) % n,
                (Some(i), _) => (i + n - 1) % n,
                (None, _) => 0,
            };
            bring(tiled[i].1);
        }
        "main" => {
            let Some(i) = at else { return };
            if s.tracker.swap_to_first(tiled[i].2) {
                super::tracker::relayout_all(app);
            }
            bring(tiled[i].1);
        }
        n => {
            if let Some(pid) = n.strip_prefix("focus:").and_then(|n| n.parse::<usize>().ok()).and_then(|n| tiled.get(n.checked_sub(1)?)).map(|t| t.1) {
                bring(pid);
            }
        }
    }
}

/// Moves `account`'s client into the first slot and lays the tiles out again (Live's "Make main").
pub fn to_main(app: &AppHandle, account: i64) -> bool {
    let s = app.state::<crate::App>();
    let moved = s.tracker.swap_to_first(account);
    if moved {
        super::tracker::relayout_all(app);
    }
    moved
}

/// `pid`'s window to the front (restored first if it was minimized).
fn bring(pid: u32) {
    if let Some((hwnd, _)) = process::main_window(pid) {
        if !afk::to_front(hwnd) {
            log::debug!("tile key: client {pid} couldn't be brought to the front");
        }
    }
}
