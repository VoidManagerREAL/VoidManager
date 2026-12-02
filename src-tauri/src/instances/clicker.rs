//! The auto clicker: a button clicked every so often, where the pointer is or on a picked spot,
//! until stopped or a count is reached. Its key (`Clicker::hotkey`, F6 at first) starts and stops
//! it from anywhere; the panic key and a lock stop it with the macros (`macros::stop_all`).
//!
//! With "Roblox only" it clicks only while one of VoidManager's clients is the window in front, so
//! alt-tabbing away pauses it instead of clicking into another app.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::sleep;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use ts_rs::TS;

use crate::App;
use crate::error::{AppError, Result};
use crate::model::{Clicker, InstanceState};

/// The run now, if any: its stop flag.
static RUN: Mutex<Option<Arc<AtomicBool>>> = Mutex::new(None);
/// Clicks sent by the current (or last) run.
static CLICKS: AtomicU64 = AtomicU64::new(0);
/// How often "Roblox only" looks again at which window is in front.
const FRONT_EVERY: Duration = Duration::from_millis(150);
/// The gap between the two clicks of a double click.
const DOUBLE_GAP: Duration = Duration::from_millis(40);

#[derive(Serialize, TS, Clone, Debug)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ClickerState {
    pub on: bool,
    pub clicks: u64,
}

pub fn state() -> ClickerState {
    ClickerState { on: RUN.lock().unwrap_or_else(|e| e.into_inner()).is_some(), clicks: CLICKS.load(Ordering::Relaxed) }
}

fn changed(app: &AppHandle) {
    let _ = app.emit("clicker://changed", state());
}

/// The settings as they may be stored (pure).
pub fn checked(c: Clicker) -> Result<Clicker> {
    if !(1..=3_600_000).contains(&c.interval_ms) {
        return Err(AppError::Invalid(tr!("Click every 1 ms to 1 hour.")));
    }
    if c.count > 1_000_000 {
        return Err(AppError::Invalid(tr!("Stop after at most 1,000,000 clicks.")));
    }
    Ok(Clicker { hotkey: c.hotkey.trim().to_owned(), ..c })
}

/// Its key: on when off, off when on. In hold mode a press starts it and letting go stops it.
pub fn toggle(app: &AppHandle) {
    let hold = app.state::<App>().db.settings().map(|v| v.clicker.hold).unwrap_or(false);
    if hold {
        if !state().on
            && let Err(e) = start(app)
        {
            crate::commands::notice(app, true, e.message());
        }
        return;
    }
    if state().on {
        stop(app);
    } else if let Err(e) = start(app) {
        crate::commands::notice(app, true, e.message());
    }
}

pub fn stop(app: &AppHandle) {
    if let Some(flag) = RUN.lock().unwrap_or_else(|e| e.into_inner()).take() {
        flag.store(true, Ordering::SeqCst);
        changed(app);
    }
}

/// Starts clicking with the stored settings; nothing when it already runs.
pub fn start(app: &AppHandle) -> Result<()> {
    let c = app.state::<App>().db.settings()?.clicker;
    let flag = Arc::new(AtomicBool::new(false));
    {
        let mut run = RUN.lock().unwrap_or_else(|e| e.into_inner());
        if run.is_some() {
            return Ok(());
        }
        *run = Some(flag.clone());
    }
    CLICKS.store(0, Ordering::Relaxed);
    let spawned = std::thread::Builder::new().name("clicker".into()).spawn({
        let app = app.clone();
        let flag = flag.clone();
        move || {
            run(&app, &c, &flag);
            let mut run = RUN.lock().unwrap_or_else(|e| e.into_inner());
            if run.as_ref().is_some_and(|f| Arc::ptr_eq(f, &flag)) {
                *run = None;
            }
            drop(run);
            changed(&app);
        }
    });
    if let Err(e) = spawned {
        *RUN.lock().unwrap_or_else(|e| e.into_inner()) = None;
        return Err(AppError::Internal(e.to_string()));
    }
    changed(app);
    Ok(())
}

/// The pids of the running clients.
fn client_pids(app: &AppHandle) -> Vec<u32> {
    let s = app.state::<App>();
    s.tracker
        .clients()
        .into_iter()
        .filter_map(|(id, pid, _, _)| {
            let inst = s.tracker.get(&id)?;
            (!matches!(inst.state, InstanceState::Exited | InstanceState::Disconnected)).then_some(pid)
        })
        .collect()
}

/// The pid of the window in front, if any.
pub fn front_pid() -> Option<u32> {
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};
    // SAFETY: reads which window is in front and its process; a null window gives 0.
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.is_invalid() {
            return None;
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        (pid != 0).then_some(pid)
    }
}

fn run(app: &AppHandle, c: &Clicker, stop: &AtomicBool) {
    let every = Duration::from_millis(u64::from(c.interval_ms));
    let mut looked = Instant::now() - FRONT_EVERY;
    let mut roblox_front = !c.roblox_only;
    let mut last_emit = Instant::now();
    let mut next = Instant::now();
    let started = Instant::now();
    let held_key = if c.hold { vk_of(&c.hotkey) } else { None };
    loop {
        if stop.load(Ordering::SeqCst) || crate::session::locked() {
            return;
        }
        // Hold mode: stops once its key is up (a moment's grace for the press that started it).
        if let Some(vk) = held_key
            && started.elapsed() >= Duration::from_millis(120)
            && !key_down(vk)
        {
            return;
        }
        if c.roblox_only && looked.elapsed() >= FRONT_EVERY {
            looked = Instant::now();
            roblox_front = front_pid().is_some_and(|p| client_pids(app).contains(&p));
        }
        if !roblox_front {
            sleep(Duration::from_millis(50));
            next = Instant::now();
            continue;
        }
        if let Some([x, y]) = c.point {
            send::move_to(x, y);
        }
        send::click(c.button);
        if c.double {
            sleep(DOUBLE_GAP);
            send::click(c.button);
        }
        let n = CLICKS.fetch_add(1, Ordering::Relaxed) + 1;
        if last_emit.elapsed() >= Duration::from_millis(250) {
            last_emit = Instant::now();
            changed(app);
        }
        if c.count > 0 && n >= u64::from(c.count) {
            return;
        }
        // Paced from the planned time, so a slow click doesn't stretch every gap after it; short
        // waits in small steps keep a stop quick.
        next += every;
        let now = Instant::now();
        if next < now {
            next = now;
        }
        while Instant::now() < next {
            if stop.load(Ordering::SeqCst) {
                return;
            }
            sleep((next - Instant::now()).min(Duration::from_millis(50)));
        }
    }
}

/// The virtual-key code of a hotkey's main key ("Ctrl+Shift+F6" → F6), for hold mode.
pub fn vk_of(hotkey: &str) -> Option<i32> {
    let key = hotkey.rsplit('+').next()?.trim();
    let upper = key.to_ascii_uppercase();
    if upper.len() == 1 {
        let c = upper.as_bytes()[0];
        if c.is_ascii_alphanumeric() {
            return Some(i32::from(c));
        }
    }
    if let Some(n) = upper.strip_prefix('F').and_then(|n| n.parse::<i32>().ok())
        && (1..=24).contains(&n)
    {
        return Some(0x70 + n - 1);
    }
    Some(match upper.as_str() {
        "SPACE" => 0x20,
        "ENTER" => 0x0D,
        "TAB" => 0x09,
        "BACKSPACE" => 0x08,
        "INSERT" => 0x2D,
        "DELETE" => 0x2E,
        "HOME" => 0x24,
        "END" => 0x23,
        "PAGEUP" => 0x21,
        "PAGEDOWN" => 0x22,
        "UP" | "ARROWUP" => 0x26,
        "DOWN" | "ARROWDOWN" => 0x28,
        "LEFT" | "ARROWLEFT" => 0x25,
        "RIGHT" | "ARROWRIGHT" => 0x27,
        _ => return None,
    })
}

fn key_down(vk: i32) -> bool {
    use windows::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
    // SAFETY: reads the key's state; the high bit is set while it's down.
    (unsafe { GetAsyncKeyState(vk) } as u16 & 0x8000) != 0
}

/// Where the pointer is now, in physical screen pixels (for picking a spot).
pub fn cursor() -> Option<[i32; 2]> {
    use windows::Win32::Foundation::POINT;
    use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;
    let mut p = POINT::default();
    // SAFETY: writes the pointer's position into `p`.
    unsafe { GetCursorPos(&mut p) }.ok()?;
    Some([p.x, p.y])
}

mod send {
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        INPUT, INPUT_0, INPUT_MOUSE, MOUSE_EVENT_FLAGS, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP, MOUSEEVENTF_RIGHTDOWN,
        MOUSEEVENTF_RIGHTUP, MOUSEINPUT, SendInput,
    };
    use windows::Win32::UI::WindowsAndMessaging::SetCursorPos;

    use crate::model::ClickButton;

    fn mouse(flags: MOUSE_EVENT_FLAGS) -> INPUT {
        INPUT { r#type: INPUT_MOUSE, Anonymous: INPUT_0 { mi: MOUSEINPUT { dx: 0, dy: 0, mouseData: 0, dwFlags: flags, time: 0, dwExtraInfo: 0 } } }
    }

    pub fn click(button: ClickButton) {
        let (down, up) = match button {
            ClickButton::Left => (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP),
            ClickButton::Right => (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP),
            ClickButton::Middle => (MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP),
        };
        // SAFETY: two fully initialised INPUTs, their size as the API asks.
        unsafe { SendInput(&[mouse(down), mouse(up)], size_of::<INPUT>() as i32) };
    }

    pub fn move_to(x: i32, y: i32) {
        // SAFETY: moves the pointer; a spot off every screen is clamped by Windows.
        let _ = unsafe { SetCursorPos(x, y) };
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checks_ranges() {
        assert!(checked(Clicker { interval_ms: 0, ..Clicker::default() }).is_err());
        assert!(checked(Clicker { count: 2_000_000, ..Clicker::default() }).is_err());
        assert_eq!(checked(Clicker { hotkey: " F6 ".into(), ..Clicker::default() }).unwrap().hotkey, "F6");
    }

    #[test]
    fn hold_keys() {
        assert_eq!(vk_of("F6"), Some(0x75));
        assert_eq!(vk_of("Ctrl+Shift+X"), Some(0x58));
        assert_eq!(vk_of("Alt+Space"), Some(0x20));
        assert_eq!(vk_of("Ctrl+;"), None);
    }
}
