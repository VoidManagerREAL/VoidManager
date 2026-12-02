//! Macros: a list of steps (key presses, typed text, clicks, waits) played into Roblox clients,
//! one client at a time. Like anti-AFK (`afk`), every step is real input (`SendInput`) into the
//! client while it is the window in front: the client is brought forward, the steps run, and the
//! window that was in front gets the focus back. Nothing is injected into or read from a client.
//!
//! A run plays `times` rounds over its clients, then, with `every_min`, waits and plays again until
//! stopped (the Stop button, the stop-all key, or VoidManager locking). A timed round waits for the user
//! to leave the keyboard and mouse alone for a moment first, so it never types into their work.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::sleep;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, Manager};

use crate::App;
use crate::error::{AppError, Result};
use crate::model::{InstanceState, Macro, MacroStep};

/// What the stored list may hold.
pub const MAX_MACROS: usize = 30;
pub const MAX_STEPS: usize = 500;
const MAX_TEXT: usize = 200;
/// A timed round waits for this long a pause in the user's own input.
const IDLE_MS: u32 = 2_000;
const POLL: Duration = Duration::from_millis(100);

/// Runs going now, by macro id, with their stop flag.
static RUNS: Mutex<Vec<(String, Arc<AtomicBool>)>> = Mutex::new(Vec::new());

/// A key's set-1 scan code and whether it is an extended (E0) key, by the name the editor uses
/// (case-insensitive, pure).
pub fn scan_of(name: &str) -> Option<(u16, bool)> {
    let n = name.trim().to_ascii_lowercase();
    const LETTERS: [(char, u16); 26] = [
        ('q', 0x10), ('w', 0x11), ('e', 0x12), ('r', 0x13), ('t', 0x14), ('y', 0x15), ('u', 0x16), ('i', 0x17), ('o', 0x18), ('p', 0x19),
        ('a', 0x1E), ('s', 0x1F), ('d', 0x20), ('f', 0x21), ('g', 0x22), ('h', 0x23), ('j', 0x24), ('k', 0x25), ('l', 0x26),
        ('z', 0x2C), ('x', 0x2D), ('c', 0x2E), ('v', 0x2F), ('b', 0x30), ('n', 0x31), ('m', 0x32),
    ];
    let mut chars = n.chars();
    if let (Some(c), None) = (chars.next(), chars.next()) {
        if let Some(&(_, code)) = LETTERS.iter().find(|(l, _)| *l == c) {
            return Some((code, false));
        }
        if let Some(d) = c.to_digit(10) {
            // 1..9 are 0x02..0x0A, 0 is 0x0B.
            return Some((if d == 0 { 0x0B } else { 0x01 + d as u16 }, false));
        }
        let punct = match c {
            '-' => 0x0C,
            '=' => 0x0D,
            '[' => 0x1A,
            ']' => 0x1B,
            ';' => 0x27,
            '\'' => 0x28,
            '`' => 0x29,
            '\\' => 0x2B,
            ',' => 0x33,
            '.' => 0x34,
            '/' => 0x35,
            _ => 0,
        };
        return (punct != 0).then_some((punct, false));
    }
    if let Some(f) = n.strip_prefix('f').and_then(|f| f.parse::<u16>().ok()) {
        return match f {
            1..=10 => Some((0x3A + f, false)),
            11 => Some((0x57, false)),
            12 => Some((0x58, false)),
            _ => None,
        };
    }
    Some(match n.as_str() {
        "space" => (0x39, false),
        "enter" | "return" => (0x1C, false),
        "tab" => (0x0F, false),
        "escape" | "esc" => (0x01, false),
        "backspace" => (0x0E, false),
        "shift" => (0x2A, false),
        "ctrl" | "control" => (0x1D, false),
        "alt" => (0x38, false),
        "up" => (0x48, true),
        "down" => (0x50, true),
        "left" => (0x4B, true),
        "right" => (0x4D, true),
        _ => return None,
    })
}

/// A macro as it may be stored: named, 1..=100 sensible steps, a known key in each key step, its
/// numbers in range (pure). Its id is kept, or `fresh` when it has none.
pub fn checked(m: Macro, fresh: impl FnOnce() -> String) -> Result<Macro> {
    let name: String = m.name.trim().chars().take(40).collect();
    if name.is_empty() {
        return Err(AppError::Invalid(tr!("Give the macro a name.")));
    }
    let alert_only = m.steps.is_empty() && m.trigger.as_ref().is_some_and(|t| t.notify);
    if (m.steps.is_empty() && !alert_only) || m.steps.len() > MAX_STEPS {
        return Err(AppError::Invalid(tr!("A macro has 1 to {n} steps.", n = MAX_STEPS)));
    }
    for (i, step) in m.steps.iter().enumerate() {
        let ok = match step {
            MacroStep::Key { key, hold_ms } => scan_of(key).is_some() && (30..=10_000).contains(hold_ms),
            MacroStep::Text { text } => !text.is_empty() && text.chars().count() <= MAX_TEXT && !text.chars().any(char::is_control),
            MacroStep::Click { x, y, .. } => (0.0..=1.0).contains(x) && (0.0..=1.0).contains(y),
            MacroStep::Wait { ms } => (10..=600_000).contains(ms),
            MacroStep::Press { key, .. } => scan_of(key).is_some(),
            MacroStep::Repeat { back, times } => (1..=i as u32).contains(back) && (1..=999).contains(times),
            MacroStep::IfColor { x, y, color, tolerance, skip } => {
                (0.0..=1.0).contains(x) && (0.0..=1.0).contains(y) && super::triggers::rgb(color).is_some() && *tolerance <= 100 && (1..=50).contains(skip) && i + (*skip as usize) < m.steps.len()
            }
        };
        if !ok {
            return Err(AppError::Invalid(tr!("Macro {name} has a step that can't run: check its keys, text and numbers.", name = name)));
        }
    }
    if !(1..=999).contains(&m.times) || m.every_min > 24 * 60 {
        return Err(AppError::Invalid(tr!("Macro {name} repeats 1 to 999 times, at most every 24 hours.", name = name)));
    }
    if let Some(t) = &m.trigger {
        let hex = t.color.strip_prefix('#').filter(|h| h.len() == 6 && h.bytes().all(|b| b.is_ascii_hexdigit()));
        if hex.is_none() || !(0.0..=1.0).contains(&t.x) || !(0.0..=1.0).contains(&t.y) || t.tolerance > 100 || !(1..=3600).contains(&t.cooldown_s) {
            return Err(AppError::Invalid(tr!("Macro {name}'s colour trigger needs a spot, a colour, and a wait of 1 to 3600 seconds.", name = name)));
        }
    }
    let id = if m.id.trim().is_empty() { fresh() } else { m.id.chars().take(24).collect() };
    let mut accounts = m.accounts;
    accounts.sort_unstable();
    accounts.dedup();
    Ok(Macro { id, name, steps: m.steps, times: m.times, every_min: m.every_min, accounts, trigger: m.trigger })
}

/// The stored list, each checked, names unique (case-insensitive), at most 30 (pure but for ids).
pub fn checked_list(list: Vec<Macro>) -> Result<Vec<Macro>> {
    if list.len() > MAX_MACROS {
        return Err(AppError::Invalid(tr!("Keep at most {n} macros.", n = MAX_MACROS)));
    }
    let mut out: Vec<Macro> = Vec::with_capacity(list.len());
    let mut next = list.iter().filter_map(|m| m.id.strip_prefix('m')?.parse::<u64>().ok()).max().unwrap_or(0);
    for m in list {
        let m = checked(m, || {
            next += 1;
            format!("m{next}")
        })?;
        if out.iter().any(|o| o.name.eq_ignore_ascii_case(&m.name)) {
            return Err(AppError::Invalid(tr!("Two macros are called {name}.", name = m.name)));
        }
        if out.iter().any(|o| o.id == m.id) {
            return Err(AppError::Invalid(tr!("Two macros are called {name}.", name = m.name)));
        }
        out.push(m);
    }
    Ok(out)
}

/// The ids of the macros running now.
/// Whether a run with this id is going.
pub fn is_running(id: &str) -> bool {
    RUNS.lock().unwrap_or_else(|e| e.into_inner()).iter().any(|(r, _)| r == id)
}

pub fn running() -> Vec<String> {
    RUNS.lock().unwrap_or_else(|e| e.into_inner()).iter().map(|(id, _)| id.clone()).collect()
}

/// Stops one run (it finishes the step it is on).
pub fn stop(app: &AppHandle, id: &str) {
    for (run, flag) in RUNS.lock().unwrap_or_else(|e| e.into_inner()).iter() {
        if run == id {
            flag.store(true, Ordering::SeqCst);
        }
    }
    let _ = app.emit("macros://changed", ());
}

/// Stops every run (the stop-all key, the panic key, a lock).
pub fn stop_all(app: &AppHandle) {
    super::clicker::stop(app);
    super::recorder::cancel();
    for (_, flag) in RUNS.lock().unwrap_or_else(|e| e.into_inner()).iter() {
        flag.store(true, Ordering::SeqCst);
    }
    let _ = app.emit("macros://changed", ());
}

/// Starts `m` on its own thread; refused when it already runs.
pub fn start(app: AppHandle, m: Macro) -> Result<()> {
    start_as(app, m, true)
}

/// `start`, but a colour trigger's run (`triggers`) isn't written to the activity log each time.
pub fn start_as(app: AppHandle, m: Macro, audited: bool) -> Result<()> {
    let flag = Arc::new(AtomicBool::new(false));
    {
        let mut runs = RUNS.lock().unwrap_or_else(|e| e.into_inner());
        if runs.iter().any(|(id, _)| *id == m.id) {
            return Err(AppError::Invalid(tr!("{name} is already running.", name = m.name)));
        }
        runs.push((m.id.clone(), flag.clone()));
    }
    let id = m.id.clone();
    let spawned = std::thread::Builder::new().name(format!("macro-{id}")).spawn({
        let app = app.clone();
        move || {
            run(&app, &m, &flag);
            RUNS.lock().unwrap_or_else(|e| e.into_inner()).retain(|(r, _)| *r != m.id);
            let _ = app.emit("macros://changed", ());
        }
    });
    if let Err(e) = spawned {
        RUNS.lock().unwrap_or_else(|e| e.into_inner()).retain(|(r, _)| *r != id);
        return Err(AppError::Internal(e.to_string()));
    }
    if audited {
        crate::commands::audit(&app.state::<App>(), "macro.started", &m_name(&app, &id));
    }
    let _ = app.emit("macros://changed", ());
    Ok(())
}

fn m_name(app: &AppHandle, id: &str) -> String {
    app.state::<App>().db.settings().ok().and_then(|v| v.macros.into_iter().find(|m| m.id == id)).map_or_else(|| id.to_owned(), |m| m.name)
}

/// Waits `d`, or less when stopped; true when stopped.
fn pause(d: Duration, stop: &AtomicBool) -> bool {
    let until = Instant::now() + d;
    while Instant::now() < until {
        if stop.load(Ordering::SeqCst) {
            return true;
        }
        sleep(POLL.min(until.saturating_duration_since(Instant::now())));
    }
    stop.load(Ordering::SeqCst)
}

/// The clients a round plays into, as (pid, account id): running, with a window, of the macro's
/// accounts (all when it names none).
fn targets(app: &AppHandle, m: &Macro) -> Vec<u32> {
    let s = app.state::<App>();
    s.tracker
        .clients()
        .into_iter()
        .filter_map(|(id, pid, _, _)| {
            let inst = s.tracker.get(&id)?;
            let live = !matches!(inst.state, InstanceState::Exited | InstanceState::Disconnected);
            (live && (m.accounts.is_empty() || m.accounts.contains(&inst.account_id))).then_some(pid)
        })
        .collect()
}

fn run(app: &AppHandle, m: &Macro, stop: &AtomicBool) {
    let mut first = true;
    loop {
        // A timed round: once VoidManager is unlocked and the user has paused, never into their typing.
        if !first {
            while crate::session::locked() || super::afk::idle_ms() < IDLE_MS {
                if pause(Duration::from_millis(500), stop) {
                    return;
                }
            }
        }
        first = false;
        for _ in 0..m.times {
            let clients = targets(app, m);
            if clients.is_empty() {
                log::info!("macro {}: no client to play into", m.id);
                break;
            }
            for pid in clients {
                if stop.load(Ordering::SeqCst) {
                    return;
                }
                if !play(pid, &m.steps, stop) {
                    log::info!("macro {}: client {pid} didn't come to the front", m.id);
                }
            }
        }
        if m.every_min == 0 || pause(Duration::from_secs(u64::from(m.every_min) * 60), stop) {
            return;
        }
    }
}

/// Steps played in one run at most, loops included (a loop can't run away).
const MAX_PLAYED: u32 = 100_000;

/// Whether the client's picture shows `color` (within `tolerance` %) at (`x`, `y`) now.
fn color_at(hwnd: windows::Win32::Foundation::HWND, x: f32, y: f32, color: &str, tolerance: u8) -> bool {
    let Some(want) = super::triggers::rgb(color) else { return false };
    super::capture::request(hwnd, 320, false);
    // A fresh picture: the one asked for, or one from the last moment.
    for _ in 0..10 {
        if let Some(shot) = super::capture::last(hwnd, Some(320), false).filter(|s| s.at.elapsed() < Duration::from_millis(800)) {
            let t = crate::model::ColorTrigger { x, y, color: color.into(), tolerance, cooldown_s: 1, notify: false };
            return super::triggers::sample(&shot.thumb.rgba, shot.thumb.width, shot.thumb.height, x, y).is_some_and(|seen| super::triggers::matches(seen, want, &t));
        }
        sleep(Duration::from_millis(60));
    }
    false
}

/// Brings the client forward, plays the steps, gives the focus back. False when it couldn't come
/// to the front (nothing was sent).
fn play(pid: u32, steps: &[MacroStep], stop: &AtomicBool) -> bool {
    use windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow;
    let Some((hwnd, minimized)) = super::process::main_window(pid) else {
        return false;
    };
    if minimized {
        super::window::unhide(pid, hwnd);
        sleep(Duration::from_millis(300));
    }
    // SAFETY: reads which window is in front.
    let prev = unsafe { GetForegroundWindow() };
    if !super::afk::to_front(hwnd) {
        return false;
    }
    // Keys a Press step put down; let go when the steps end, however they end.
    let mut held: Vec<(u16, bool)> = Vec::new();
    // Loops left at each Repeat step (by index), and a ceiling on steps played in one run.
    let mut loops: std::collections::HashMap<usize, u32> = std::collections::HashMap::new();
    let (mut at, mut played) = (0usize, 0u32);
    while let Some(step) = steps.get(at) {
        // Only into this client: if something else took the front, stop here.
        // SAFETY: reads which window is in front.
        if stop.load(Ordering::SeqCst) || unsafe { GetForegroundWindow() } != hwnd || played >= MAX_PLAYED {
            break;
        }
        played += 1;
        at += 1;
        match step {
            MacroStep::Repeat { back, times } => {
                let left = loops.entry(at - 1).or_insert(*times);
                if *left > 0 {
                    *left -= 1;
                    at = (at - 1).saturating_sub(*back as usize);
                } else {
                    // Spent: a loop around this one starts it fresh next time.
                    loops.remove(&(at - 1));
                }
                continue;
            }
            MacroStep::IfColor { x, y, color, tolerance, skip } => {
                if !color_at(hwnd, *x, *y, color, *tolerance) {
                    at += *skip as usize;
                }
                continue;
            }
            _ => {}
        }
        match step {
            MacroStep::Repeat { .. } | MacroStep::IfColor { .. } => {}
            MacroStep::Key { key, hold_ms } => {
                if let Some((scan, ext)) = scan_of(key) {
                    send::key(scan, ext, true);
                    pause(Duration::from_millis(u64::from(*hold_ms)), stop);
                    send::key(scan, ext, false);
                }
            }
            MacroStep::Text { text } => {
                for c in text.encode_utf16() {
                    send::unicode(c);
                    sleep(Duration::from_millis(15));
                }
            }
            MacroStep::Click { x, y, right } => send::click(hwnd, *x, *y, *right),
            MacroStep::Wait { ms } => {
                pause(Duration::from_millis(u64::from(*ms)), stop);
            }
            MacroStep::Press { key, down } => {
                if let Some(code) = scan_of(key) {
                    send::key(code.0, code.1, *down);
                    if *down {
                        held.push(code);
                    } else {
                        held.retain(|h| *h != code);
                    }
                }
            }
        }
        // Back-to-back presses and waits (recorded runs) keep their own timing.
        if !matches!(step, MacroStep::Wait { .. } | MacroStep::Press { .. }) {
            sleep(Duration::from_millis(30));
        }
    }
    for (scan, ext) in held {
        send::key(scan, ext, false);
    }
    if !prev.is_invalid() && prev != hwnd {
        super::afk::to_front(prev);
    }
    true
}

/// `SendInput` wrappers: keys by scan code, text as Unicode characters, clicks at a point of a
/// window's client area.
mod send {
    use windows::Win32::Foundation::{HWND, POINT, RECT};
    use windows::Win32::Graphics::Gdi::ClientToScreen;
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE, KEYBD_EVENT_FLAGS, KEYBDINPUT, KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP, KEYEVENTF_SCANCODE,
        KEYEVENTF_UNICODE, MOUSE_EVENT_FLAGS, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP, MOUSEINPUT, SendInput,
        VIRTUAL_KEY,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetClientRect, SetCursorPos};

    fn keyboard(scan: u16, flags: KEYBD_EVENT_FLAGS) {
        let input = INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VIRTUAL_KEY(0), wScan: scan, dwFlags: flags, time: 0, dwExtraInfo: 0 } },
        };
        // SAFETY: one fully initialised INPUT, its size as the API asks.
        unsafe { SendInput(&[input], size_of::<INPUT>() as i32) };
    }

    pub fn key(scan: u16, extended: bool, down: bool) {
        let mut flags = KEYEVENTF_SCANCODE;
        if extended {
            flags |= KEYEVENTF_EXTENDEDKEY;
        }
        if !down {
            flags |= KEYEVENTF_KEYUP;
        }
        keyboard(scan, flags);
    }

    pub fn unicode(c: u16) {
        keyboard(c, KEYEVENTF_UNICODE);
        keyboard(c, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP);
    }

    fn mouse(flags: MOUSE_EVENT_FLAGS) {
        let input = INPUT { r#type: INPUT_MOUSE, Anonymous: INPUT_0 { mi: MOUSEINPUT { dx: 0, dy: 0, mouseData: 0, dwFlags: flags, time: 0, dwExtraInfo: 0 } } };
        // SAFETY: one fully initialised INPUT, its size as the API asks.
        unsafe { SendInput(&[input], size_of::<INPUT>() as i32) };
    }

    pub fn click(hwnd: HWND, x: f32, y: f32, right: bool) {
        let mut r = RECT::default();
        // SAFETY: reads the size of a live top-level window's client area into a local.
        if unsafe { GetClientRect(hwnd, &mut r) }.is_err() {
            return;
        }
        let mut p = POINT { x: ((r.right - r.left) as f32 * x) as i32, y: ((r.bottom - r.top) as f32 * y) as i32 };
        // SAFETY: converts a point in that window's client area to the screen, in place.
        if !unsafe { ClientToScreen(hwnd, &mut p) }.as_bool() {
            return;
        }
        // SAFETY: moves the cursor; any point is allowed.
        if unsafe { SetCursorPos(p.x, p.y) }.is_err() {
            return;
        }
        std::thread::sleep(std::time::Duration::from_millis(40));
        let (down, up) = if right { (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP) } else { (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP) };
        mouse(down);
        std::thread::sleep(std::time::Duration::from_millis(50));
        mouse(up);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keys() {
        assert_eq!(scan_of("W"), Some((0x11, false)));
        assert_eq!(scan_of("space"), Some((0x39, false)));
        assert_eq!(scan_of("1"), Some((0x02, false)));
        assert_eq!(scan_of("0"), Some((0x0B, false)));
        assert_eq!(scan_of("F1"), Some((0x3B, false)));
        assert_eq!(scan_of("F12"), Some((0x58, false)));
        assert_eq!(scan_of("Up"), Some((0x48, true)));
        assert_eq!(scan_of("/"), Some((0x35, false)));
        assert_eq!(scan_of("F13"), None);
        assert_eq!(scan_of("WW"), None);
        assert_eq!(scan_of(""), None);
    }

    fn mac(name: &str, steps: Vec<MacroStep>) -> Macro {
        Macro { name: name.into(), steps, ..Macro::default() }
    }

    #[test]
    fn checks() {
        let ok = mac(" Jump ", vec![MacroStep::Key { key: "Space".into(), hold_ms: 80 }, MacroStep::Wait { ms: 500 }]);
        let m = checked(ok, || "m1".into()).unwrap();
        assert_eq!((m.name.as_str(), m.id.as_str()), ("Jump", "m1"));
        assert!(checked(mac("", vec![MacroStep::Wait { ms: 50 }]), || "x".into()).is_err());
        assert!(checked(mac("a", vec![]), || "x".into()).is_err());
        assert!(checked(mac("a", vec![MacroStep::Key { key: "Nope".into(), hold_ms: 80 }]), || "x".into()).is_err());
        assert!(checked(mac("a", vec![MacroStep::Click { x: 1.2, y: 0.5, right: false }]), || "x".into()).is_err());
        assert!(checked(mac("a", vec![MacroStep::Text { text: "hi\nthere".into() }]), || "x".into()).is_err());
        assert!(checked(Macro { times: 0, ..mac("a", vec![MacroStep::Wait { ms: 50 }]) }, || "x".into()).is_err());
        // A loop goes back over steps that exist; a branch skips steps that exist.
        let w = MacroStep::Wait { ms: 50 };
        assert!(checked(mac("a", vec![w.clone(), MacroStep::Repeat { back: 1, times: 3 }]), || "x".into()).is_ok());
        assert!(checked(mac("a", vec![w.clone(), MacroStep::Repeat { back: 2, times: 3 }]), || "x".into()).is_err());
        let branch = |skip| MacroStep::IfColor { x: 0.5, y: 0.5, color: "#ffffff".into(), tolerance: 8, skip };
        assert!(checked(mac("a", vec![branch(1), w.clone()]), || "x".into()).is_ok());
        assert!(checked(mac("a", vec![branch(2), w]), || "x".into()).is_err());
    }

    #[test]
    fn lists() {
        let w = || vec![MacroStep::Wait { ms: 50 }];
        let list = checked_list(vec![Macro { id: "m4".into(), ..mac("a", w()) }, mac("b", w()), mac("c", w())]).unwrap();
        assert_eq!(list.iter().map(|m| m.id.as_str()).collect::<Vec<_>>(), ["m4", "m5", "m6"]);
        assert!(checked_list(vec![mac("a", w()), mac("A", w())]).is_err(), "names are unique");
    }
}
