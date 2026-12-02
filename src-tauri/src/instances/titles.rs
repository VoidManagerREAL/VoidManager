//! Each client's window named after its account ("Main - Roblox"), so they're told apart in the
//! taskbar, Alt+Tab and OBS (`Settings.name_windows`; an idea from MultiAlt). Every few seconds the
//! title of each running client is set again if Roblox put its own back. Turned off, the windows
//! VoidManager named get "Roblox" back.

use std::collections::HashMap;
use std::thread::sleep;
use std::time::Duration;

use tauri::{AppHandle, Manager};
use windows::Win32::UI::WindowsAndMessaging::{GetWindowTextW, SetWindowTextW};
use windows::core::HSTRING;

use crate::App;
use crate::model::InstanceState;

const TICK: Duration = Duration::from_secs(4);
const ROBLOX: &str = "Roblox";

/// The title a client's window gets (pure): its alias, else its username, then " - Roblox".
pub fn title_for(alias: &str, username: &str) -> String {
    let who: String = if alias.trim().is_empty() { username.trim() } else { alias.trim() }.chars().take(60).collect();
    if who.is_empty() { ROBLOX.to_owned() } else { format!("{who} - {ROBLOX}") }
}

pub fn spawn(app: AppHandle) {
    let started = std::thread::Builder::new().name("window-titles".into()).spawn(move || {
        // pid -> the title VoidManager gave it.
        let mut named: HashMap<u32, String> = HashMap::new();
        loop {
            sleep(TICK);
            tick(&app, &mut named);
        }
    });
    if let Err(e) = started {
        log::warn!("window titles not running: {e}");
    }
}

fn tick(app: &AppHandle, named: &mut HashMap<u32, String>) {
    let s = app.state::<App>();
    let on = s.db.settings().map(|v| v.name_windows).unwrap_or(false);
    let clients = s.tracker.clients();
    let live: Vec<u32> = clients.iter().map(|c| c.1).collect();
    named.retain(|pid, _| live.contains(pid));
    if !on {
        // Give back the plain title to the ones VoidManager named.
        for (pid, _) in named.drain() {
            if let Some((hwnd, _)) = super::process::main_window(pid) {
                // SAFETY: sets the caption of a live top-level window; one that is gone just fails.
                let _ = unsafe { SetWindowTextW(hwnd, &HSTRING::from(ROBLOX)) };
            }
        }
        return;
    }
    let accounts = s.db.accounts().unwrap_or_default();
    for (id, pid, _, _) in clients {
        let Some(inst) = s.tracker.get(&id) else { continue };
        if matches!(inst.state, InstanceState::Exited) {
            continue;
        }
        let Some(a) = accounts.iter().find(|a| a.id == inst.account_id) else { continue };
        let want = title_for(&a.alias, &a.username);
        let Some((hwnd, _)) = super::process::main_window(pid) else { continue };
        let mut buf = [0u16; 128];
        // SAFETY: reads a live top-level window's caption into a local buffer of its stated size.
        let n = unsafe { GetWindowTextW(hwnd, &mut buf) };
        let now = String::from_utf16_lossy(&buf[..usize::try_from(n).unwrap_or(0).min(buf.len())]);
        if now != want {
            // SAFETY: sets the caption of a live top-level window; one that is gone just fails.
            if unsafe { SetWindowTextW(hwnd, &HSTRING::from(want.as_str())) }.is_ok() {
                named.insert(pid, want);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn titles() {
        assert_eq!(title_for("Main", "nova_builds"), "Main - Roblox");
        assert_eq!(title_for("  ", "nova_builds"), "nova_builds - Roblox");
        assert_eq!(title_for("", ""), "Roblox");
    }
}
