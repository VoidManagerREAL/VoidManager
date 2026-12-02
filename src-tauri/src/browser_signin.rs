//! Signing in through Chrome or Edge: VoidManager opens the browser on Roblox's login page in a
//! profile of its own (a fresh, empty folder, removed afterwards), you sign in there as you always
//! do, and the moment Roblox gives that browser its sign-in cookie, the account is saved here.
//! With "keep going" the cookies are cleared and a new tab opens for the next account.
//!
//! The sign-up helper works the same way on Roblox's sign-up page, and fills in only the birthday,
//! username and password it was given. You press Sign up and solve the check yourself; once the
//! new account is signed in, it is saved like any other.
//!
//! VoidManager talks to the browser it started over the DevTools protocol, on a port only this PC
//! can reach, and only to read Roblox's cookie and fill the sign-up fields. Nothing is typed into
//! the login form: your password stays between you and Roblox.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tauri::{AppHandle, Emitter, Manager};
use tokio_tungstenite::tungstenite::Message;
use ts_rs::TS;

use crate::App;
use crate::error::{AppError, Result};
use crate::vault::Secret;

const LOGIN_URL: &str = "https://www.roblox.com/login";
const SIGNUP_URL: &str = "https://www.roblox.com/";
/// A session ends on its own after this long.
const LONGEST: Duration = Duration::from_secs(20 * 60);
const POLL: Duration = Duration::from_millis(900);

#[derive(Serialize, Deserialize, TS, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Browser {
    Chrome,
    Edge,
}

/// Which browsers are installed.
#[derive(Serialize, TS, Clone, Debug)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Browsers {
    pub chrome: bool,
    pub edge: bool,
}

/// What the sign-up helper fills in.
#[derive(Deserialize, TS, Clone, Debug)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SignUpFill {
    pub username: String,
    pub password: String,
    /// Year, month (1..=12), day.
    pub birthday: [u32; 3],
    /// Keep the password in the new account's notes (stored encrypted with everything else).
    pub keep_password: bool,
}

/// How a session ended, for browser-signin://ended.
#[derive(Serialize, TS, Clone, Debug)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SignInEnded {
    /// "closed" (the browser was closed), "stopped", "timeout", "done" or "error".
    pub reason: String,
    pub message: Option<String>,
    pub added: u32,
}

/// One account saved, for browser-signin://added.
#[derive(Serialize, TS, Clone, Debug)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SignInAdded {
    pub username: String,
    pub display_name: String,
    pub updated: bool,
}

struct Session {
    stop: std::sync::Arc<AtomicBool>,
}

static SESSION: Mutex<Option<Session>> = Mutex::new(None);

fn exe_of(b: Browser) -> Option<PathBuf> {
    let roots = ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"].into_iter().filter_map(std::env::var_os).map(PathBuf::from);
    let rel = match b {
        Browser::Chrome => Path::new(r"Google\Chrome\Application\chrome.exe"),
        Browser::Edge => Path::new(r"Microsoft\Edge\Application\msedge.exe"),
    };
    roots.map(|r| r.join(rel)).find(|p| p.is_file())
}

pub fn installed() -> Browsers {
    Browsers { chrome: exe_of(Browser::Chrome).is_some(), edge: exe_of(Browser::Edge).is_some() }
}

pub fn stop() {
    if let Some(s) = SESSION.lock().unwrap_or_else(|e| e.into_inner()).as_ref() {
        s.stop.store(true, Ordering::SeqCst);
    }
}

/// Opens the browser for signing in (`fill` None) or signing up; ends with browser-signin://ended.
pub fn start(app: &AppHandle, browser: Browser, keep_going: bool, fill: Option<SignUpFill>) -> Result<()> {
    let exe = exe_of(browser).ok_or_else(|| {
        AppError::Invalid(match browser {
            Browser::Chrome => tr!("Chrome isn't installed on this PC."),
            Browser::Edge => tr!("Edge isn't installed on this PC."),
        })
    })?;
    if let Some(f) = &fill {
        checked_fill(f)?;
    }
    let stop = std::sync::Arc::new(AtomicBool::new(false));
    {
        let mut s = SESSION.lock().unwrap_or_else(|e| e.into_inner());
        if s.is_some() {
            return Err(AppError::Invalid(tr!("A browser sign-in is already open. Finish or stop it first.")));
        }
        *s = Some(Session { stop: stop.clone() });
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let dir = app.state::<App>().data_dir.join("browser-signin").join(uuid::Uuid::new_v4().simple().to_string());
        let ended = run(&app, &exe, &dir, keep_going && fill.is_none(), fill, &stop).await;
        remove_dir(&dir).await;
        *SESSION.lock().unwrap_or_else(|e| e.into_inner()) = None;
        let _ = app.emit("browser-signin://ended", ended);
    });
    Ok(())
}

/// The sign-up values as Roblox takes them (pure).
pub fn checked_fill(f: &SignUpFill) -> Result<()> {
    let u = &f.username;
    let name_ok = (3..=20).contains(&u.len())
        && u.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
        && !u.starts_with('_')
        && !u.ends_with('_')
        && u.matches('_').count() <= 1;
    if !name_ok {
        return Err(AppError::Invalid(tr!("Usernames are 3 to 20 letters, digits and at most one underscore, not at either end.")));
    }
    if !(8..=200).contains(&f.password.chars().count()) || f.password.eq_ignore_ascii_case(u) {
        return Err(AppError::Invalid(tr!("Use a password of at least 8 characters that isn't the username.")));
    }
    let [y, m, d] = f.birthday;
    if !(1900..=2100).contains(&y) || !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return Err(AppError::Invalid(tr!("That birthday isn't a real date.")));
    }
    Ok(())
}

async fn remove_dir(dir: &Path) {
    // The browser lets go of its files a moment after it exits.
    for _ in 0..10 {
        if !dir.exists() || std::fs::remove_dir_all(dir).is_ok() {
            return;
        }
        tokio::time::sleep(Duration::from_millis(500)).await;
    }
    log::warn!("browser sign-in: couldn't remove {}", dir.display());
}

fn ended(reason: &str, message: Option<String>, added: u32) -> SignInEnded {
    SignInEnded { reason: reason.into(), message, added }
}

async fn run(app: &AppHandle, exe: &Path, dir: &Path, keep_going: bool, fill: Option<SignUpFill>, stop: &AtomicBool) -> SignInEnded {
    if let Err(e) = std::fs::create_dir_all(dir) {
        return ended("error", Some(e.to_string()), 0);
    }
    let url = if fill.is_some() { SIGNUP_URL } else { LOGIN_URL };
    let mut cmd = std::process::Command::new(exe);
    cmd.arg(format!("--user-data-dir={}", dir.display()))
        .args(["--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check", "--disable-sync", "--new-window", url]);
    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => return ended("error", Some(tr!("Couldn't open the browser: {why}", why = e.to_string())), 0),
    };
    let result = drive(app, dir, keep_going, fill, stop, &mut child).await;
    let _ = child.kill();
    let _ = child.wait();
    result
}

/// The browser's DevTools address, once it has written it.
async fn devtools_url(dir: &Path, child: &mut std::process::Child) -> Option<String> {
    let file = dir.join("DevToolsActivePort");
    let until = Instant::now() + Duration::from_secs(20);
    while Instant::now() < until {
        if let Ok(text) = std::fs::read_to_string(&file) {
            let mut lines = text.lines();
            if let (Some(port), Some(path)) = (lines.next(), lines.next())
                && port.trim().parse::<u16>().is_ok()
            {
                return Some(format!("ws://127.0.0.1:{}{}", port.trim(), path.trim()));
            }
        }
        if matches!(child.try_wait(), Ok(Some(_))) {
            return None;
        }
        tokio::time::sleep(Duration::from_millis(200)).await;
    }
    None
}

type Ws = tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>>;

struct Cdp {
    ws: Ws,
    next: u64,
}

impl Cdp {
    /// Sends one command and waits for its answer (events in between are skipped).
    async fn call(&mut self, method: &str, params: Value, session: Option<&str>) -> Result<Value> {
        self.next += 1;
        let id = self.next;
        let mut msg = json!({ "id": id, "method": method, "params": params });
        if let Some(s) = session {
            msg["sessionId"] = json!(s);
        }
        self.ws.send(Message::Text(msg.to_string().into())).await.map_err(|e| AppError::Internal(e.to_string()))?;
        let until = Instant::now() + Duration::from_secs(10);
        while Instant::now() < until {
            let next = tokio::time::timeout(Duration::from_secs(10), self.ws.next()).await;
            let Ok(Some(Ok(m))) = next else {
                return Err(AppError::Internal("the browser closed".into()));
            };
            let Message::Text(t) = m else { continue };
            let v: Value = serde_json::from_str(t.as_str()).unwrap_or(Value::Null);
            if v.get("id").and_then(Value::as_u64) == Some(id) {
                if let Some(err) = v.get("error") {
                    return Err(AppError::Internal(err.to_string()));
                }
                return Ok(v.get("result").cloned().unwrap_or(Value::Null));
            }
        }
        Err(AppError::Internal("the browser didn't answer".into()))
    }

    /// Roblox's sign-in cookie, once this profile has one.
    async fn roblox_cookie(&mut self) -> Result<Option<String>> {
        let r = self.call("Storage.getCookies", json!({}), None).await?;
        Ok(r.get("cookies").and_then(Value::as_array).and_then(|list| {
            list.iter()
                .find(|c| c.get("name").and_then(Value::as_str) == Some(".ROBLOSECURITY") && c.get("domain").and_then(Value::as_str).is_some_and(|d| d.ends_with("roblox.com")))
                .and_then(|c| c.get("value").and_then(Value::as_str))
                .filter(|v| !v.is_empty())
                .map(str::to_owned)
        }))
    }

    /// Tries the fill script in each Roblox tab; true once a tab had the fields and took them.
    async fn fill(&mut self, script: &str) -> Result<bool> {
        let targets = self.call("Target.getTargets", json!({}), None).await?;
        let pages: Vec<String> = targets
            .get("targetInfos")
            .and_then(Value::as_array)
            .map(|l| {
                l.iter()
                    .filter(|t| t.get("type").and_then(Value::as_str) == Some("page") && t.get("url").and_then(Value::as_str).is_some_and(|u| u.contains("roblox.com")))
                    .filter_map(|t| t.get("targetId").and_then(Value::as_str).map(str::to_owned))
                    .collect()
            })
            .unwrap_or_default();
        for target in pages {
            let attached = self.call("Target.attachToTarget", json!({ "targetId": target, "flatten": true }), None).await?;
            let Some(session) = attached.get("sessionId").and_then(Value::as_str).map(str::to_owned) else { continue };
            let r = self.call("Runtime.evaluate", json!({ "expression": script, "returnByValue": true }), Some(&session)).await;
            let _ = self.call("Target.detachFromTarget", json!({ "sessionId": session }), None).await;
            if r.ok().and_then(|v| v.pointer("/result/value").and_then(Value::as_str).map(|s| s == "done")).unwrap_or(false) {
                return Ok(true);
            }
        }
        Ok(false)
    }
}

async fn drive(app: &AppHandle, dir: &Path, keep_going: bool, fill: Option<SignUpFill>, stop: &AtomicBool, child: &mut std::process::Child) -> SignInEnded {
    let Some(url) = devtools_url(dir, child).await else {
        return ended("error", Some(tr!("The browser didn't open. Close every window of it and try again.")), 0);
    };
    let ws = match tokio_tungstenite::connect_async(url.as_str()).await {
        Ok((ws, _)) => ws,
        Err(e) => return ended("error", Some(tr!("Couldn't reach the browser: {why}", why = e.to_string())), 0),
    };
    let mut cdp = Cdp { ws, next: 0 };
    let script = fill.as_ref().map(fill_script);
    let mut filled = false;
    let mut added = 0u32;
    let started = Instant::now();
    loop {
        if stop.load(Ordering::SeqCst) {
            return ended("stopped", None, added);
        }
        if started.elapsed() >= LONGEST {
            return ended("timeout", None, added);
        }
        if matches!(child.try_wait(), Ok(Some(_))) {
            return ended("closed", None, added);
        }
        if let Some(s) = &script
            && !filled
        {
            filled = cdp.fill(s).await.unwrap_or(false);
        }
        let cookie = match cdp.roblox_cookie().await {
            Ok(c) => c,
            // The browser went away between two looks.
            Err(_) => return ended("closed", None, added),
        };
        if let Some(c) = cookie {
            let notes = fill.as_ref().filter(|f| f.keep_password).map(|f| tr!("Password: {password}", password = f.password.clone()));
            match crate::commands::add_signed_in(app, Secret::new(c), notes).await {
                Ok(a) => {
                    added += 1;
                    let _ = app.emit("browser-signin://added", a);
                }
                Err(e) => return ended("error", Some(e.message()), added),
            }
            if !keep_going {
                return ended("done", None, added);
            }
            // Next account: a clean profile and a fresh login tab.
            let _ = cdp.call("Storage.clearCookies", json!({}), None).await;
            let _ = cdp.call("Target.createTarget", json!({ "url": LOGIN_URL }), None).await;
        }
        tokio::time::sleep(POLL).await;
    }
}

/// The sign-up page script: sets the birthday, username and password the way a person typing
/// would (so the page's own checks run), and nothing else. "done" once set, "wait" before the
/// form is there.
fn fill_script(f: &SignUpFill) -> String {
    let [y, m, d] = f.birthday;
    const MONTHS: [&str; 12] = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const FULL: [&str; 12] = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    let values = json!({
        "username": f.username,
        "password": f.password,
        "month": [MONTHS[(m - 1) as usize], FULL[(m - 1) as usize], m.to_string(), format!("{m:02}")],
        "day": [d.to_string(), format!("{d:02}")],
        "year": [y.to_string()],
    });
    format!(
        r##"(() => {{
  const v = {values};
  const q = (list) => {{ for (const s of list) {{ const e = document.querySelector(s); if (e) return e; }} return null; }};
  const set = (el, val) => {{
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, val);
    for (const t of ["input", "change", "blur"]) el.dispatchEvent(new Event(t, {{ bubbles: true }}));
  }};
  const pick = (sel, wants) => {{
    if (!sel) return false;
    const o = [...sel.options].find((o) => wants.some((w) => o.value === w || o.text.trim() === w));
    if (o) set(sel, o.value);
    return !!o;
  }};
  const user = q(["#signup-username", "input[name=signupUsername]", "input[autocomplete=username]"]);
  const pass = q(["#signup-password", "input[name=signupPassword]", "input[type=password]"]);
  const month = q(["#MonthDropdown", "select[name=birthdayMonth]"]);
  const day = q(["#DayDropdown", "select[name=birthdayDay]"]);
  const year = q(["#YearDropdown", "select[name=birthdayYear]"]);
  if (!user || !pass) return "wait";
  pick(month, v.month); pick(day, v.day); pick(year, v.year);
  set(user, v.username);
  set(pass, v.password);
  return "done";
}})()"##
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fill(u: &str, p: &str) -> SignUpFill {
        SignUpFill { username: u.into(), password: p.into(), birthday: [2001, 4, 9], keep_password: true }
    }

    #[test]
    fn usernames_follow_roblox() {
        assert!(checked_fill(&fill("Void_Runner42", "long enough pw")).is_ok());
        assert!(checked_fill(&fill("_bad", "long enough pw")).is_err());
        assert!(checked_fill(&fill("a_b_c", "long enough pw")).is_err());
        assert!(checked_fill(&fill("ab", "long enough pw")).is_err());
        assert!(checked_fill(&fill("VoidRunner", "short")).is_err());
    }

    #[test]
    fn script_carries_the_values() {
        let s = fill_script(&fill("VoidRunner", "p4ss-word!"));
        assert!(s.contains("\"VoidRunner\"") && s.contains("\"Apr\"") && s.contains("\"09\""));
    }
}
