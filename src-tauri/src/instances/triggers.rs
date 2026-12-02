//! Colour triggers: a macro with a `ColorTrigger` also runs by itself in a client whenever that
//! colour shows at its spot of the client's window (a button appearing, a bar filling up).
//!
//! Once a second, while any macro has a trigger, each target client's newest live picture
//! (`capture`, the same small pictures Home and Live show) is looked at, at the spot, averaged
//! over a few pixels. A match runs the macro in that client alone, then that client waits the
//! trigger's cooldown. Minimized clients draw nothing and so never match.

use std::collections::HashMap;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager};

use crate::App;
use crate::model::{ColorTrigger, InstanceState, Macro};

const EVERY: Duration = Duration::from_secs(1);
/// The picture width asked for: enough to tell a button's colour, cheap to copy.
const WIDTH: u32 = 320;

/// Starts the watcher (once, at start).
pub fn spawn(app: AppHandle) {
    let spawned = std::thread::Builder::new().name("colour-triggers".into()).spawn(move || {
        let mut last: HashMap<(String, i64), Instant> = HashMap::new();
        loop {
            std::thread::sleep(EVERY);
            if crate::session::locked() || app.state::<App>().vault.is_locked() {
                continue;
            }
            let Ok(v) = app.state::<App>().db.settings() else { continue };
            let armed: Vec<Macro> = v.macros.into_iter().filter(|m| m.trigger.is_some()).collect();
            if armed.is_empty() {
                last.clear();
                continue;
            }
            tick(&app, &armed, &mut last);
        }
    });
    if let Err(e) = spawned {
        log::warn!("colour triggers off: {e}");
    }
}

fn tick(app: &AppHandle, armed: &[Macro], last: &mut HashMap<(String, i64), Instant>) {
    let s = app.state::<App>();
    let clients: Vec<(i64, u32)> = s
        .tracker
        .clients()
        .into_iter()
        .filter_map(|(id, pid, _, _)| {
            let inst = s.tracker.get(&id)?;
            (inst.state == InstanceState::InGame).then_some((inst.account_id, pid))
        })
        .collect();
    for m in armed {
        let Some(t) = &m.trigger else { continue };
        let Some(want) = rgb(&t.color) else { continue };
        for &(account, pid) in clients.iter().filter(|(a, _)| m.accounts.is_empty() || m.accounts.contains(a)) {
            let key = (m.id.clone(), account);
            if last.get(&key).is_some_and(|at| at.elapsed() < Duration::from_secs(u64::from(t.cooldown_s))) {
                continue;
            }
            let run_id = format!("{}~{account}", m.id);
            if super::macros::is_running(&run_id) || super::macros::is_running(&m.id) {
                continue;
            }
            let Some((hwnd, _)) = super::process::main_window(pid) else { continue };
            super::capture::request(hwnd, WIDTH, false);
            let Some(shot) = super::capture::last(hwnd, Some(WIDTH), false) else { continue };
            // A picture older than a few seconds is of a window that stopped drawing.
            if shot.at.elapsed() > Duration::from_secs(3) {
                continue;
            }
            let Some(seen) = sample(&shot.thumb.rgba, shot.thumb.width, shot.thumb.height, t.x, t.y) else { continue };
            if !matches(seen, want, t) {
                continue;
            }
            last.insert(key, Instant::now());
            if t.notify {
                let who = s.db.account(account).map(|a| a.username).unwrap_or_default();
                let line = tr!("Colour alert \"{name}\" in {account}'s client.", name = m.name.as_str(), account = who.as_str());
                crate::commands::notice(app, false, line.clone());
                crate::push::queue(&s, &line, 1);
            }
            if m.steps.is_empty() {
                continue;
            }
            let one = Macro { id: run_id, accounts: vec![account], every_min: 0, trigger: None, ..m.clone() };
            log::info!("colour trigger of macro {} fired in account {account}'s client", m.id);
            if let Err(e) = super::macros::start_as(app.clone(), one, false) {
                log::info!("colour trigger of macro {}: {e}", m.id);
            }
        }
    }
}

/// `#rrggbb` as numbers.
pub fn rgb(hex: &str) -> Option<[u8; 3]> {
    let h = hex.strip_prefix('#')?;
    if h.len() != 6 {
        return None;
    }
    let n = |i: usize| u8::from_str_radix(h.get(i..i + 2)?, 16).ok();
    Some([n(0)?, n(2)?, n(4)?])
}

/// The average colour of the 3×3 pixels around (`x`, `y`) (fractions) of an RGBA picture.
pub fn sample(rgba: &[u8], w: u32, h: u32, x: f32, y: f32) -> Option<[u8; 3]> {
    if w == 0 || h == 0 || rgba.len() < (w * h * 4) as usize {
        return None;
    }
    let cx = ((x.clamp(0.0, 1.0) * (w - 1) as f32).round()) as i64;
    let cy = ((y.clamp(0.0, 1.0) * (h - 1) as f32).round()) as i64;
    let (mut sum, mut n) = ([0u32; 3], 0u32);
    for dy in -1..=1 {
        for dx in -1..=1 {
            let (px, py) = (cx + dx, cy + dy);
            if px < 0 || py < 0 || px >= i64::from(w) || py >= i64::from(h) {
                continue;
            }
            let i = ((py as u32 * w + px as u32) * 4) as usize;
            for c in 0..3 {
                sum[c] += u32::from(rgba[i + c]);
            }
            n += 1;
        }
    }
    (n > 0).then(|| sum.map(|v| (v / n) as u8))
}

/// Each channel within the trigger's tolerance of the colour.
pub fn matches(seen: [u8; 3], want: [u8; 3], t: &ColorTrigger) -> bool {
    let room = u16::from(t.tolerance) * 255 / 100;
    seen.iter().zip(want).all(|(&a, b)| u16::from(a.abs_diff(b)) <= room)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn trig(tolerance: u8) -> ColorTrigger {
        ColorTrigger { x: 0.5, y: 0.5, color: "#30c060".into(), tolerance, cooldown_s: 5, notify: false }
    }

    #[test]
    fn reads_hex_and_matches_within_tolerance() {
        assert_eq!(rgb("#30c060"), Some([0x30, 0xc0, 0x60]));
        assert_eq!(rgb("30c060"), None);
        assert!(matches([0x34, 0xbc, 0x60], [0x30, 0xc0, 0x60], &trig(5)));
        assert!(!matches([0x60, 0xc0, 0x60], [0x30, 0xc0, 0x60], &trig(5)));
    }

    #[test]
    fn samples_the_middle() {
        // 3×3 picture, all red but a green middle: the average leans red.
        let mut rgba = [255u8, 0, 0, 255].repeat(9);
        rgba[16..20].copy_from_slice(&[0, 255, 0, 255]);
        let s = sample(&rgba, 3, 3, 0.5, 0.5).unwrap();
        assert_eq!(s, [226, 28, 0]);
    }
}
