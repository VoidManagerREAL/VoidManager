//! The macro recorder: what you press and click in a Roblox client, played back later as a macro.
//! Low-level keyboard and mouse hooks (on their own thread, with its own message loop) note each
//! key going down and up and each click, with when it happened, but only while one of VoidManager's
//! clients is the window in front: switching back to VoidManager to press Stop isn't recorded.
//! F8 also stops it. Input VoidManager sends itself (macros, the auto clicker) is left out.
//!
//! When it stops, the notes become steps (`steps_of`): a key pressed and let go with nothing in
//! between is one Key step, keys held across others are Press steps, gaps become Waits.

use std::collections::HashSet;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager};

use crate::App;
use crate::error::{AppError, Result};
use crate::model::{InstanceState, MacroStep};

/// The most steps a macro may have (`macros::MAX_STEPS`); recording stops there.
const MOST: usize = super::macros::MAX_STEPS;
/// A recording ends on its own after this long.
const LONGEST: Duration = Duration::from_secs(10 * 60);
/// The key that stops a recording (not recorded).
const STOP_VK: u32 = 0x77; // F8

/// Something noted, `at` ms after the recording started.
#[derive(Clone, Debug, PartialEq)]
pub enum Note {
    Key { at: u64, scan: u16, ext: bool, down: bool },
    Click { at: u64, x: f32, y: f32, right: bool },
}

struct Rec {
    app: AppHandle,
    started: Instant,
    notes: Vec<Note>,
    held: HashSet<(u16, bool)>,
    pids: Vec<u32>,
    pids_at: Instant,
    thread: u32,
}

static REC: Mutex<Option<Rec>> = Mutex::new(None);

pub fn recording() -> bool {
    REC.lock().unwrap_or_else(|e| e.into_inner()).is_some()
}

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

/// Starts recording; refused while one runs or with no client to record in.
pub fn start(app: &AppHandle) -> Result<()> {
    let pids = client_pids(app);
    if pids.is_empty() {
        return Err(AppError::Invalid(tr!("Start a client first: the recorder notes what you do in Roblox.")));
    }
    if recording() {
        return Err(AppError::Invalid(tr!("Already recording.")));
    }
    let (tx, rx) = std::sync::mpsc::channel();
    let app2 = app.clone();
    std::thread::Builder::new()
        .name("macro-recorder".into())
        .spawn(move || hooks::run(app2, pids, tx))
        .map_err(|e| AppError::Internal(e.to_string()))?;
    match rx.recv_timeout(Duration::from_secs(3)) {
        Ok(Ok(())) => Ok(()),
        Ok(Err(e)) => Err(AppError::Internal(e)),
        Err(_) => Err(AppError::Internal("the recorder didn't start".into())),
    }
}

/// Ends the recording; its steps come with recorder://done.
pub fn stop() {
    let thread = REC.lock().unwrap_or_else(|e| e.into_inner()).as_ref().map(|r| r.thread);
    if let Some(t) = thread {
        hooks::quit(t);
    }
}

/// Ends the recording and drops what it noted (the panic key, a lock).
pub fn cancel() {
    if let Some(r) = REC.lock().unwrap_or_else(|e| e.into_inner()).as_mut() {
        r.notes.clear();
    }
    stop();
}

/// The name the macro editor uses for a key, by its scan code; None for keys macros can't press.
pub fn name_of(scan: u16, ext: bool) -> Option<String> {
    let mut names: Vec<String> = ('A'..='Z').chain('0'..='9').map(String::from).collect();
    names.extend(["-", "=", "[", "]", ";", "'", "`", "\\", ",", ".", "/"].map(String::from));
    names.extend((1..=12).map(|n| format!("F{n}")));
    names.extend(["Space", "Enter", "Tab", "Escape", "Backspace", "Shift", "Ctrl", "Alt", "Up", "Down", "Left", "Right"].map(String::from));
    if let Some(n) = names.into_iter().find(|n| super::macros::scan_of(n) == Some((scan, ext))) {
        return Some(n);
    }
    // The right-hand twins: right Shift has its own code, right Ctrl and Alt are the extended left ones.
    match (scan, ext) {
        (0x36, _) => Some("Shift".into()),
        (0x1D, true) => Some("Ctrl".into()),
        (0x38, true) => Some("Alt".into()),
        (0x1C, true) => Some("Enter".into()),
        _ => None,
    }
}

/// The notes as macro steps (pure): see the module comment. Keys macros can't press are left out.
pub fn steps_of(notes: &[Note]) -> Vec<MacroStep> {
    let mut out = Vec::new();
    let mut last: Option<u64> = None;
    let mut skip = HashSet::new();
    let wait = |out: &mut Vec<MacroStep>, last: Option<u64>, at: u64| {
        if let Some(l) = last {
            let gap = at.saturating_sub(l);
            if gap >= 10 {
                out.push(MacroStep::Wait { ms: gap.min(600_000) as u32 });
            }
        }
    };
    for (i, note) in notes.iter().enumerate() {
        if skip.contains(&i) {
            continue;
        }
        match note {
            Note::Key { at, scan, ext, down } => {
                let Some(key) = name_of(*scan, *ext) else { continue };
                wait(&mut out, last, *at);
                if *down
                    && let Some(Note::Key { at: up_at, scan: s2, ext: e2, down: false }) = notes.get(i + 1)
                    && (s2, e2) == (scan, ext)
                    && up_at - at <= 10_000
                {
                    out.push(MacroStep::Key { key, hold_ms: (up_at - at).clamp(30, 10_000) as u32 });
                    skip.insert(i + 1);
                    last = Some(*up_at);
                    continue;
                }
                out.push(MacroStep::Press { key, down: *down });
                last = Some(*at);
            }
            Note::Click { at, x, y, right } => {
                wait(&mut out, last, *at);
                out.push(MacroStep::Click { x: *x, y: *y, right: *right });
                last = Some(*at);
            }
        }
    }
    // Keys still down at the end are let go by the runner; a trailing Wait would only delay that.
    out.truncate(MOST);
    out
}

/// Called by the hooks: notes `n` if a client is in front; false when the recording should end.
fn note(make: impl FnOnce(u64) -> Option<Note>) -> bool {
    let mut g = REC.lock().unwrap_or_else(|e| e.into_inner());
    let Some(r) = g.as_mut() else { return false };
    if r.started.elapsed() >= LONGEST || r.notes.len() >= MOST * 2 {
        return false;
    }
    if r.pids_at.elapsed() >= Duration::from_secs(2) {
        r.pids = client_pids(&r.app);
        r.pids_at = Instant::now();
    }
    let front = super::clicker::front_pid();
    if !front.is_some_and(|p| r.pids.contains(&p)) {
        return true;
    }
    let at = r.started.elapsed().as_millis() as u64;
    if let Some(n) = make(at) {
        if let Note::Key { scan, ext, down, .. } = n {
            // Held keys repeat their down; only the first counts.
            if down && !r.held.insert((scan, ext)) {
                return true;
            }
            if !down && !r.held.remove(&(scan, ext)) {
                return true;
            }
        }
        r.notes.push(n);
    }
    true
}

mod hooks {
    use std::sync::mpsc::Sender;
    use std::time::Instant;

    use tauri::{AppHandle, Emitter};
    use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
    use windows::Win32::Graphics::Gdi::ScreenToClient;
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::System::Threading::GetCurrentThreadId;
    use windows::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, DispatchMessageW, GetClientRect, GetForegroundWindow, GetMessageW, HHOOK, KBDLLHOOKSTRUCT, LLKHF_EXTENDED, LLKHF_INJECTED, LLMHF_INJECTED, MSG,
        MSLLHOOKSTRUCT, PostThreadMessageW, SetWindowsHookExW, TranslateMessage, UnhookWindowsHookEx, WH_KEYBOARD_LL, WH_MOUSE_LL, WM_KEYDOWN, WM_KEYUP, WM_LBUTTONDOWN,
        WM_QUIT, WM_RBUTTONDOWN, WM_SYSKEYDOWN, WM_SYSKEYUP,
    };

    use super::{Note, REC, Rec};

    pub fn quit(thread: u32) {
        // SAFETY: posts WM_QUIT to the recorder's own thread; a gone thread just fails.
        let _ = unsafe { PostThreadMessageW(thread, WM_QUIT, WPARAM(0), LPARAM(0)) };
    }

    fn end_now() {
        // SAFETY: called on the recorder's thread from its hooks; ends its message loop.
        let thread = unsafe { GetCurrentThreadId() };
        quit(thread);
    }

    unsafe extern "system" fn keyboard(code: i32, w: WPARAM, l: LPARAM) -> LRESULT {
        if code >= 0 {
            // SAFETY: for WH_KEYBOARD_LL, lParam points to a KBDLLHOOKSTRUCT for this call.
            let k = unsafe { &*(l.0 as *const KBDLLHOOKSTRUCT) };
            if (k.flags.0 & LLKHF_INJECTED.0) == 0 {
                let msg = w.0 as u32;
                let down = msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN;
                let up = msg == WM_KEYUP || msg == WM_SYSKEYUP;
                if k.vkCode == super::STOP_VK {
                    if down {
                        end_now();
                    }
                    // Not passed on: F8 belongs to the recorder while it records.
                    return LRESULT(1);
                }
                if (down || up) && !super::note(|at| Some(Note::Key { at, scan: k.scanCode as u16, ext: (k.flags.0 & LLKHF_EXTENDED.0) != 0, down })) {
                    end_now();
                }
            }
        }
        // SAFETY: passes the event on, as every hook must.
        unsafe { CallNextHookEx(None, code, w, l) }
    }

    unsafe extern "system" fn mouse(code: i32, w: WPARAM, l: LPARAM) -> LRESULT {
        if code >= 0 {
            let msg = w.0 as u32;
            if msg == WM_LBUTTONDOWN || msg == WM_RBUTTONDOWN {
                // SAFETY: for WH_MOUSE_LL, lParam points to an MSLLHOOKSTRUCT for this call.
                let m = unsafe { &*(l.0 as *const MSLLHOOKSTRUCT) };
                if (m.flags & LLMHF_INJECTED) == 0 {
                    let pt = m.pt;
                    let alive = super::note(|at| {
                        let (x, y) = fraction(pt)?;
                        Some(Note::Click { at, x, y, right: msg == WM_RBUTTONDOWN })
                    });
                    if !alive {
                        end_now();
                    }
                }
            }
        }
        // SAFETY: passes the event on, as every hook must.
        unsafe { CallNextHookEx(None, code, w, l) }
    }

    /// Where `pt` (screen) falls in the front window's client area, as fractions; None outside it.
    fn fraction(pt: POINT) -> Option<(f32, f32)> {
        // SAFETY: reads the front window, its client size, and maps a point into it.
        unsafe {
            let hwnd: HWND = GetForegroundWindow();
            let mut r = RECT::default();
            GetClientRect(hwnd, &mut r).ok()?;
            let mut p = pt;
            if !ScreenToClient(hwnd, &mut p).as_bool() {
                return None;
            }
            let (w, h) = ((r.right - r.left) as f32, (r.bottom - r.top) as f32);
            if w < 1.0 || h < 1.0 || p.x < 0 || p.y < 0 || p.x as f32 > w || p.y as f32 > h {
                return None;
            }
            Some(((p.x as f32 / w).clamp(0.0, 1.0), (p.y as f32 / h).clamp(0.0, 1.0)))
        }
    }

    pub fn run(app: AppHandle, pids: Vec<u32>, ready: Sender<Result<(), String>>) {
        // SAFETY: this thread's id, for WM_QUIT.
        let thread = unsafe { GetCurrentThreadId() };
        // SAFETY: the module VoidManager runs from, for the hooks.
        let module = match unsafe { GetModuleHandleW(None) } {
            Ok(m) => m,
            Err(e) => {
                let _ = ready.send(Err(e.to_string()));
                return;
            }
        };
        // SAFETY: installs the hooks on this thread, which pumps messages until WM_QUIT.
        let kb = unsafe { SetWindowsHookExW(WH_KEYBOARD_LL, Some(keyboard), Some(module.into()), 0) };
        // SAFETY: as above.
        let ms = unsafe { SetWindowsHookExW(WH_MOUSE_LL, Some(mouse), Some(module.into()), 0) };
        let (kb, ms): (HHOOK, HHOOK) = match (kb, ms) {
            (Ok(k), Ok(m)) => (k, m),
            (k, m) => {
                // SAFETY: removes whichever hook did get installed.
                unsafe {
                    if let Ok(k) = k {
                        let _ = UnhookWindowsHookEx(k);
                    }
                    if let Ok(m) = m {
                        let _ = UnhookWindowsHookEx(m);
                    }
                }
                let _ = ready.send(Err("Windows refused the input hooks".into()));
                return;
            }
        };
        *REC.lock().unwrap_or_else(|e| e.into_inner()) =
            Some(Rec { app: app.clone(), started: Instant::now(), notes: Vec::new(), held: Default::default(), pids, pids_at: Instant::now(), thread });
        let _ = app.emit("recorder://started", ());
        let _ = ready.send(Ok(()));
        let mut msg = MSG::default();
        // SAFETY: a plain message loop; it ends with WM_QUIT (or an error, -1).
        unsafe {
            while GetMessageW(&mut msg, None, 0, 0).0 > 0 {
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
            let _ = UnhookWindowsHookEx(kb);
            let _ = UnhookWindowsHookEx(ms);
        }
        let notes = REC.lock().unwrap_or_else(|e| e.into_inner()).take().map(|r| r.notes).unwrap_or_default();
        let _ = app.emit("recorder://done", super::steps_of(&notes));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn key(at: u64, scan: u16, down: bool) -> Note {
        Note::Key { at, scan, ext: false, down }
    }

    #[test]
    fn taps_become_keys_and_gaps_waits() {
        // W tapped, 500 ms, E tapped.
        let s = steps_of(&[key(0, 0x11, true), key(90, 0x11, false), key(590, 0x12, true), key(650, 0x12, false)]);
        assert_eq!(
            s,
            vec![
                MacroStep::Key { key: "W".into(), hold_ms: 90 },
                MacroStep::Wait { ms: 500 },
                MacroStep::Key { key: "E".into(), hold_ms: 60 },
            ]
        );
    }

    #[test]
    fn overlapping_keys_become_presses() {
        // W held while Space is tapped.
        let s = steps_of(&[key(0, 0x11, true), key(100, 0x39, true), key(150, 0x39, false), key(400, 0x11, false)]);
        assert_eq!(
            s,
            vec![
                MacroStep::Press { key: "W".into(), down: true },
                MacroStep::Wait { ms: 100 },
                MacroStep::Key { key: "Space".into(), hold_ms: 50 },
                MacroStep::Wait { ms: 250 },
                MacroStep::Press { key: "W".into(), down: false },
            ]
        );
    }

    #[test]
    fn names_round_trip() {
        assert_eq!(name_of(0x48, true).as_deref(), Some("Up"));
        assert_eq!(name_of(0x36, false).as_deref(), Some("Shift"));
        assert_eq!(name_of(0x3B, false).as_deref(), Some("F1"));
        assert_eq!(name_of(0x45, false), None);
    }
}
