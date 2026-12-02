//! Night mode: during the hours set (`Settings.night`) every client is muted and/or minimized,
//! once as the night starts and again for clients that start during it; when it ends, the ones
//! it muted are unmuted (they stay minimized: bring them back from Live or the tray).

use std::time::Duration;

use tauri::{AppHandle, Manager};

use crate::App;

/// Whether `now` (minutes after midnight) is in the night from `from` to `to` (pure; may wrap).
pub fn in_night(now: u16, from: u16, to: u16) -> bool {
    if from < to { (from..to).contains(&now) } else { now >= from || now < to }
}

fn local_minutes() -> u16 {
    // SAFETY: reads the local clock.
    let t = unsafe { windows::Win32::System::SystemInformation::GetLocalTime() };
    t.wHour * 60 + t.wMinute
}

pub fn spawn(app: AppHandle) {
    let spawned = std::thread::Builder::new().name("night".into()).spawn(move || {
        // Clients night mode has already dealt with (pids), so each is handled once a night.
        let mut done: Vec<u32> = Vec::new();
        let mut was = false;
        loop {
            std::thread::sleep(Duration::from_secs(20));
            let s = app.state::<App>();
            let Ok(v) = s.db.settings() else { continue };
            let n = v.night;
            let night = n.enabled && in_night(local_minutes(), n.from_min, n.to_min);
            let pids: Vec<u32> = s.tracker.clients().into_iter().map(|(_, pid, _, _)| pid).collect();
            if night {
                if !was {
                    log::info!("night mode: on");
                    crate::commands::notice(&app, false, tr!("Night mode is on: clients muted and out of the way."));
                }
                let fresh: Vec<u32> = pids.iter().copied().filter(|p| !done.contains(p)).collect();
                for pid in fresh {
                    if n.mute {
                        super::audio::set_mute_now(pid, true);
                    }
                    if n.minimize {
                        let _ = super::window::show(pid, super::window::Show::Minimize);
                    }
                    done.push(pid);
                }
            } else if was {
                log::info!("night mode: off");
                if n.mute {
                    for &pid in done.iter().filter(|p| pids.contains(p)) {
                        super::audio::set_mute_now(pid, false);
                    }
                }
                done.clear();
            }
            done.retain(|p| pids.contains(p));
            was = night;
        }
    });
    if let Err(e) = spawned {
        log::warn!("night mode off: {e}");
    }
}

#[cfg(test)]
mod tests {
    use super::in_night;

    #[test]
    fn nights_may_run_past_midnight() {
        assert!(in_night(23 * 60 + 30, 23 * 60, 7 * 60));
        assert!(in_night(3 * 60, 23 * 60, 7 * 60));
        assert!(!in_night(12 * 60, 23 * 60, 7 * 60));
        assert!(in_night(14 * 60, 13 * 60, 15 * 60));
        assert!(!in_night(15 * 60, 13 * 60, 15 * 60));
    }
}
