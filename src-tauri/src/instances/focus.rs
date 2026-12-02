//! What follows the client in front, checked a few times a second while any of it is on:
//! - Sound follows focus: the client in front plays sound, the others are muted.
//! - Faded back tiles: clients not in front are drawn see-through (`Settings.fade_background`).
//! - Hover to focus: while you're playing a client, pointing at another one's window for a moment
//!   brings it forward. Only then, so it never pulls focus from another app.
//! - Coloured frames: each client's window border takes its account's colour (Windows 11).

use std::collections::HashMap;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager};
use windows::Win32::Foundation::{COLORREF, HWND, POINT};
use windows::Win32::Graphics::Dwm::{DWMWA_BORDER_COLOR, DwmSetWindowAttribute};
use windows::Win32::UI::WindowsAndMessaging::{
    GA_ROOT, GWL_EXSTYLE, GetAncestor, GetCursorPos, GetForegroundWindow, GetWindowLongPtrW, GetWindowThreadProcessId, LWA_ALPHA, SetLayeredWindowAttributes,
    SetWindowLongPtrW, WS_EX_LAYERED, WindowFromPoint,
};

use crate::App;
use crate::model::InstanceState;

const EVERY: Duration = Duration::from_millis(150);
/// How long the pointer rests on a client before hover-to-focus brings it forward.
const HOVER: Duration = Duration::from_millis(350);
/// Account colours when an account has none of its own.
const PALETTE: [u32; 8] = [0x7e4dff, 0xc86bff, 0x4f7cff, 0x3ddc97, 0xffb84d, 0xff6b8a, 0x40c8e0, 0xa3e635];

#[derive(Default)]
struct State {
    front: Option<u32>,
    muted: HashMap<u32, bool>,
    alpha: HashMap<u32, u8>,
    framed: HashMap<u32, u32>,
    hover: Option<(u32, Instant)>,
}

pub fn spawn(app: AppHandle) {
    let spawned = std::thread::Builder::new().name("focus".into()).spawn(move || {
        let mut st = State::default();
        loop {
            std::thread::sleep(EVERY);
            let Ok(v) = app.state::<App>().db.settings() else { continue };
            let any = v.sound_follows_focus || v.fade_background > 0 || v.hover_focus || v.color_frames;
            if !any && st.muted.is_empty() && st.alpha.is_empty() && st.framed.is_empty() {
                continue;
            }
            tick(&app, &v, &mut st);
        }
    });
    if let Err(e) = spawned {
        log::warn!("focus helpers off: {e}");
    }
}

fn pid_of(hwnd: HWND) -> u32 {
    let mut pid = 0u32;
    // SAFETY: reads the window's process id; an invalid window gives 0.
    unsafe { GetWindowThreadProcessId(hwnd, Some(&mut pid)) };
    pid
}

fn tick(app: &AppHandle, v: &crate::model::Settings, st: &mut State) {
    let s = app.state::<App>();
    let accounts = s.db.accounts().unwrap_or_default();
    // (pid, window, account colour) of each running client.
    let clients: Vec<(u32, HWND, u32)> = s
        .tracker
        .clients()
        .into_iter()
        .filter_map(|(id, pid, _, _)| {
            let inst = s.tracker.get(&id)?;
            if inst.state == InstanceState::Exited {
                return None;
            }
            let (hwnd, _) = super::process::main_window(pid)?;
            let color = accounts
                .iter()
                .find(|a| a.id == inst.account_id)
                .and_then(|a| a.color.as_deref().and_then(|c| u32::from_str_radix(c.trim_start_matches('#'), 16).ok()))
                .unwrap_or(PALETTE[(inst.account_id.unsigned_abs() as usize) % PALETTE.len()]);
            Some((pid, hwnd, color))
        })
        .collect();
    let live: Vec<u32> = clients.iter().map(|c| c.0).collect();
    st.muted.retain(|p, _| live.contains(p));
    st.alpha.retain(|p, _| live.contains(p));
    st.framed.retain(|p, _| live.contains(p));

    // SAFETY: reads which window is in front.
    let fg = pid_of(unsafe { GetForegroundWindow() });
    let front = live.contains(&fg).then_some(fg);
    // The client in front keeps its place while VoidManager itself is in front (switching to
    // VoidManager shouldn't mute everyone or fade every tile).
    if front.is_some() || !live.contains(&st.front.unwrap_or(0)) {
        st.front = front.or(st.front.filter(|p| live.contains(p)));
    }

    for &(pid, hwnd, color) in &clients {
        let is_front = st.front == Some(pid);
        // Sound.
        let want_mute = v.sound_follows_focus && st.front.is_some() && !is_front;
        if st.muted.get(&pid) != Some(&want_mute) && (want_mute || st.muted.contains_key(&pid)) && super::audio::set_mute_now(pid, want_mute) {
            st.muted.insert(pid, want_mute);
        }
        // See-through.
        let want_alpha = if v.fade_background > 0 && st.front.is_some() && !is_front { (u32::from(100 - v.fade_background.min(90)) * 255 / 100) as u8 } else { 255 };
        if st.alpha.get(&pid).copied().unwrap_or(255) != want_alpha {
            set_alpha(hwnd, want_alpha);
            if want_alpha == 255 {
                st.alpha.remove(&pid);
            } else {
                st.alpha.insert(pid, want_alpha);
            }
        }
        // Frame colour (COLORREF is 0x00bbggrr); DWMWA_COLOR_DEFAULT puts Windows' own back.
        let want_frame = if v.color_frames { ((color & 0xff) << 16) | (color & 0xff00) | ((color >> 16) & 0xff) } else { 0xFFFF_FFFF };
        if st.framed.get(&pid).copied().unwrap_or(0xFFFF_FFFF) != want_frame {
            let c = COLORREF(want_frame);
            // SAFETY: sets one DWM attribute of a live window from a stack value of the right size.
            let _ = unsafe { DwmSetWindowAttribute(hwnd, DWMWA_BORDER_COLOR, (&raw const c).cast(), size_of::<COLORREF>() as u32) };
            if want_frame == 0xFFFF_FFFF {
                st.framed.remove(&pid);
            } else {
                st.framed.insert(pid, want_frame);
            }
        }
    }

    // Hover to focus: only while a client is the window in front.
    if v.hover_focus && front.is_some() {
        let mut p = POINT::default();
        // SAFETY: reads the pointer's position and the window under it.
        let under = unsafe {
            if GetCursorPos(&mut p).is_err() {
                return;
            }
            GetAncestor(WindowFromPoint(p), GA_ROOT)
        };
        let pid = pid_of(under);
        if live.contains(&pid) && Some(pid) != front {
            match st.hover {
                Some((h, since)) if h == pid => {
                    if since.elapsed() >= HOVER {
                        super::afk::to_front(under);
                        st.hover = None;
                    }
                }
                _ => st.hover = Some((pid, Instant::now())),
            }
        } else {
            st.hover = None;
        }
    }
}

/// Draws the window at `alpha` (255: opaque, and no longer layered).
fn set_alpha(hwnd: HWND, alpha: u8) {
    // SAFETY: reads and sets the window's extended style and layered alpha.
    unsafe {
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        if alpha == 255 {
            if ex & WS_EX_LAYERED.0 as isize != 0 {
                let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), 255, LWA_ALPHA);
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex & !(WS_EX_LAYERED.0 as isize));
            }
            return;
        }
        if ex & WS_EX_LAYERED.0 as isize == 0 {
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex | WS_EX_LAYERED.0 as isize);
        }
        let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), alpha, LWA_ALPHA);
    }
}
