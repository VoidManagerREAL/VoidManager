//! The local API and stream overlay: a tiny HTTP server on 127.0.0.1 only (`Settings::local_api_port`,
//! 0: off), for your own tools and OBS.
//! - Every request needs the token (`?token=` or `Authorization: Bearer`), compared in constant
//!   time; a Host other than 127.0.0.1 / localhost at this port is refused (DNS rebinding), and so is
//!   a POST that carries an Origin (a web page's form or fetch: scripts and curl send none). No CORS
//!   headers, so other sites can't read the answers.
//! - `GET /overlay`: a page for an OBS browser source (transparent, live counts, no names).
//! - `GET /status`: counts as JSON. `GET /favourites`: ids and names.
//! - `POST /favourites/{id}/launch`: as the tray's launch (423 while locked). `POST /close-all`.
//! The token lives in the encrypted database (`localApiToken`); a new one can be made at any time.

use std::sync::Mutex;
use std::time::Duration;

use serde_json::json;
use tauri::{AppHandle, Manager};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

use crate::App;
use crate::error::Result;
use crate::model::InstanceState;

const TOKEN_KEY: &str = "localApiToken";
const MAX_REQUEST: usize = 8 * 1024;
const READ_WAIT: Duration = Duration::from_secs(5);

/// The server running now: its port and task.
static SERVER: Mutex<Option<(u16, tauri::async_runtime::JoinHandle<()>)>> = Mutex::new(None);
/// Why the last start failed (port taken), for the UI.
static FAILED: Mutex<Option<(u16, String)>> = Mutex::new(None);

/// What Settings shows about the local API.
#[derive(serde::Serialize, ts_rs::TS, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LocalApiInfo {
    pub port: u16,
    pub running: bool,
    /// The token (needed for every request); "" while the vault is locked.
    pub token: String,
    /// Why it isn't running although it's on (the port is in use).
    pub error: Option<String>,
}

/// The token, made the first time.
pub fn token(s: &App) -> Result<String> {
    if let Some(t) = s.db.setting_value(TOKEN_KEY)?.filter(|t| t.len() >= 32) {
        return Ok(t);
    }
    new_token(s)
}

/// A new random token (the old one stops working at once).
pub fn new_token(s: &App) -> Result<String> {
    let mut b = [0u8; 24];
    getrandom::fill(&mut b).map_err(|e| crate::error::AppError::Internal(format!("random: {e}")))?;
    let t = crate::discord::hex(&b);
    s.db.set_setting_value(TOKEN_KEY, Some(&t))?;
    Ok(t)
}

pub fn info(s: &App) -> LocalApiInfo {
    let port = s.db.settings().map_or(0, |v| v.local_api_port);
    let running = SERVER.lock().unwrap_or_else(|e| e.into_inner()).as_ref().is_some_and(|(p, _)| *p == port && port != 0);
    let token = if s.vault.is_locked() { String::new() } else { token(s).unwrap_or_default() };
    let error = if port != 0 && !running { FAILED.lock().unwrap_or_else(|e| e.into_inner()).clone().filter(|(p, _)| *p == port).map(|(_, why)| why) } else { None };
    LocalApiInfo { port, running, token, error }
}

/// Starts, stops or moves the server to match the settings (at start, and after a settings change).
pub fn apply(app: &AppHandle) {
    let port = app.state::<App>().db.settings().map_or(0, |v| v.local_api_port);
    let mut server = SERVER.lock().unwrap_or_else(|e| e.into_inner());
    if server.as_ref().is_some_and(|(p, _)| *p == port) {
        return;
    }
    if let Some((_, task)) = server.take() {
        task.abort();
    }
    // Kept while this port keeps failing (it's tried again every tick), so the UI can say why.
    let mut failed = FAILED.lock().unwrap_or_else(|e| e.into_inner());
    if failed.as_ref().is_some_and(|(p, _)| *p != port) {
        *failed = None;
    }
    drop(failed);
    if port == 0 {
        return;
    }
    let app = app.clone();
    let task = tauri::async_runtime::spawn(async move {
        let listener = match TcpListener::bind(("127.0.0.1", port)).await {
            Ok(l) => l,
            Err(e) => {
                log::warn!("local API: port {port}: {e}");
                *FAILED.lock().unwrap_or_else(|e| e.into_inner()) = Some((port, tr!("Port {port} is in use. Pick another.", port = port)));
                // Only its own entry: a newer server on another port stays.
                let mut server = SERVER.lock().unwrap_or_else(|e| e.into_inner());
                if server.as_ref().is_some_and(|(p, _)| *p == port) {
                    server.take();
                }
                return;
            }
        };
        log::info!("local API on 127.0.0.1:{port}");
        FAILED.lock().unwrap_or_else(|e| e.into_inner()).take();
        loop {
            let Ok((stream, _)) = listener.accept().await else { continue };
            let app = app.clone();
            tauri::async_runtime::spawn(async move { serve(app, stream, port).await });
        }
    });
    *server = Some((port, task));
}

/// One request, as far as this server cares.
#[derive(Debug, PartialEq, Default)]
pub struct Request {
    pub method: String,
    pub path: String,
    pub token: Option<String>,
    pub host: Option<String>,
    pub origin: bool,
}

/// Reads the request line and headers (pure). None when it isn't HTTP.
pub fn parse(raw: &str) -> Option<Request> {
    let mut lines = raw.split("\r\n");
    let mut first = lines.next()?.split(' ');
    let (method, target) = (first.next()?.to_string(), first.next()?);
    if !first.next()?.starts_with("HTTP/1.") {
        return None;
    }
    let (path, query) = target.split_once('?').unwrap_or((target, ""));
    let mut r = Request { method, path: path.to_string(), ..Default::default() };
    r.token = query.split('&').find_map(|kv| kv.strip_prefix("token=")).map(str::to_string);
    for line in lines.take_while(|l| !l.is_empty()) {
        let Some((k, v)) = line.split_once(':') else { continue };
        let v = v.trim();
        match k.trim().to_ascii_lowercase().as_str() {
            "host" => r.host = Some(v.to_ascii_lowercase()),
            "origin" => r.origin = true,
            "authorization" => {
                if let Some(t) = v.strip_prefix("Bearer ") {
                    r.token = Some(t.trim().to_string());
                }
            }
            _ => {}
        }
    }
    Some(r)
}

/// Equal without telling how much of it matched (pure).
pub fn same(a: &str, b: &str) -> bool {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |d, (x, y)| d | (x ^ y)) == 0
}

/// The status code a request is refused with, or None when it may go on (pure).
pub fn refused(r: &Request, port: u16, token: &str) -> Option<u16> {
    let hosts = [format!("127.0.0.1:{port}"), format!("localhost:{port}")];
    if !r.host.as_ref().is_some_and(|h| hosts.contains(h)) {
        return Some(421);
    }
    if r.method == "POST" && r.origin {
        return Some(403);
    }
    if token.is_empty() || !r.token.as_deref().is_some_and(|t| same(t, token)) {
        return Some(401);
    }
    None
}

async fn serve(app: AppHandle, mut stream: TcpStream, port: u16) {
    let mut buf = Vec::with_capacity(1024);
    let read = tokio::time::timeout(READ_WAIT, async {
        let mut chunk = [0u8; 1024];
        while !buf.windows(4).any(|w| w == b"\r\n\r\n") && buf.len() < MAX_REQUEST {
            match stream.read(&mut chunk).await {
                Ok(0) | Err(_) => break,
                Ok(n) => buf.extend_from_slice(&chunk[..n]),
            }
        }
    })
    .await;
    let raw = String::from_utf8_lossy(&buf);
    let (code, kind, body) = match (read, parse(&raw)) {
        (Ok(()), Some(r)) => answer(&app, &r, port).await,
        _ => (400, "text/plain", "Bad request".to_string()),
    };
    let head = format!(
        "HTTP/1.1 {code} {}\r\nContent-Type: {kind}; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n",
        reason(code),
        body.len()
    );
    let _ = stream.write_all(head.as_bytes()).await;
    let _ = stream.write_all(body.as_bytes()).await;
    let _ = stream.shutdown().await;
}

fn reason(code: u16) -> &'static str {
    match code {
        200 => "OK",
        202 => "Accepted",
        400 => "Bad Request",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        421 => "Misdirected Request",
        423 => "Locked",
        _ => "Error",
    }
}

async fn answer(app: &AppHandle, r: &Request, port: u16) -> (u16, &'static str, String) {
    let s = app.state::<App>();
    // Locked: the token can't be read, so nothing is answered but the overlay's counts.
    let token = s.db.setting_value(TOKEN_KEY).ok().flatten().unwrap_or_default();
    if let Some(code) = refused(r, port, &token) {
        return (code, "text/plain", reason(code).to_string());
    }
    let json = |v: serde_json::Value| (200, "application/json", v.to_string());
    match (r.method.as_str(), r.path.as_str()) {
        ("GET", "/overlay") => (200, "text/html", OVERLAY.to_string()),
        ("GET", "/status") => json(status(&s)),
        ("GET", "/favourites") => {
            if s.vault.is_locked() {
                return (423, "text/plain", reason(423).to_string());
            }
            let list: Vec<_> = s.db.favourites().unwrap_or_default().into_iter().map(|f| json!({ "id": f.id, "name": f.name })).collect();
            json(json!(list))
        }
        ("POST", "/close-all") => match crate::commands::close_running(&s).await {
            Ok(()) => (202, "application/json", "{}".into()),
            Err(e) => (400, "text/plain", e.message()),
        },
        ("POST", p) => match p.strip_prefix("/favourites/").and_then(|x| x.strip_suffix("/launch")).and_then(|x| x.parse::<i64>().ok()) {
            Some(_) if s.vault.is_locked() => (423, "text/plain", reason(423).to_string()),
            Some(id) if s.db.favourites().is_ok_and(|l| l.iter().any(|f| f.id == id)) => {
                crate::tray::launch_favourite(app, id);
                (202, "application/json", "{}".into())
            }
            _ => (404, "text/plain", reason(404).to_string()),
        },
        _ => (404, "text/plain", reason(404).to_string()),
    }
}

/// Counts only: safe on a stream.
fn status(s: &App) -> serde_json::Value {
    let list = s.tracker.list();
    let n = |f: fn(&InstanceState) -> bool| list.iter().filter(|i| f(&i.state)).count();
    let batch = s.bulk.current().filter(|b| !b.done).map(|b| {
        let ok = b.items.iter().filter(|i| matches!(i.stage, crate::model::BulkStage::InGame | crate::model::BulkStage::Done)).count();
        json!({ "inGame": ok, "total": b.items.len(), "paused": b.paused })
    });
    json!({
        "inGame": n(|x| *x == InstanceState::InGame),
        "starting": n(|x| matches!(x, InstanceState::Starting | InstanceState::Joining)),
        "disconnected": n(|x| *x == InstanceState::Disconnected),
        "accounts": s.db.accounts().map_or(0, |a| a.len()),
        "locked": s.vault.is_locked(),
        "batch": batch,
    })
}

/// The OBS browser source: transparent, big numbers, polls /status with the token from its own URL.
const OVERLAY: &str = r#"<!doctype html><html><head><meta charset="utf-8"><title>VoidManager overlay</title>
<style>
html,body{margin:0;background:transparent;font-family:"Segoe UI",system-ui,sans-serif;color:#fff}
.box{display:inline-flex;align-items:center;gap:14px;padding:12px 18px;border-radius:16px;background:rgba(14,10,26,.72);box-shadow:0 0 0 1px rgba(167,139,250,.35)}
.dot{width:12px;height:12px;border-radius:50%;background:#4ade80;box-shadow:0 0 12px #4ade80}
.dot.off{background:#6b7280;box-shadow:none}
.big{font-size:34px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1}
.small{font-size:14px;opacity:.75}
</style></head><body><div class="box"><span id="d" class="dot off"></span><div><div class="big" id="n">–</div><div class="small" id="s">VoidManager</div></div></div>
<script>
const q=new URLSearchParams(location.search);const t=q.get("token")||"";const label=q.get("label")||"alts in game";
async function tick(){try{const r=await fetch("/status?token="+encodeURIComponent(t),{cache:"no-store"});if(!r.ok)throw 0;const j=await r.json();
const n=document.getElementById("n");n.textContent=j.inGame+(j.batch?" / "+j.batch.total:"");
document.getElementById("s").textContent=j.batch?(j.batch.paused?"batch paused":"launching… "+j.batch.inGame+"/"+j.batch.total):(j.starting?label+" · "+j.starting+" starting":label);
document.getElementById("d").className="dot"+(j.inGame?"":" off");}catch(e){document.getElementById("d").className="dot off";}}
tick();setInterval(tick,3000);
</script></body></html>"#;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_and_refuses() {
        let r = parse("GET /status?token=abc&x=1 HTTP/1.1\r\nHost: 127.0.0.1:47821\r\n\r\n").unwrap();
        assert_eq!((r.method.as_str(), r.path.as_str(), r.token.as_deref()), ("GET", "/status", Some("abc")));
        assert_eq!(refused(&r, 47821, "abc"), None);
        assert_eq!(refused(&r, 47821, "abd"), Some(401));
        assert_eq!(refused(&r, 47821, ""), Some(401), "no token yet: nothing answered");
        assert_eq!(refused(&r, 5000, "abc"), Some(421), "another port in Host");
        let evil = parse("GET /status?token=abc HTTP/1.1\r\nHost: evil.example:47821\r\n\r\n").unwrap();
        assert_eq!(refused(&evil, 47821, "abc"), Some(421));
        let bearer = parse("POST /close-all HTTP/1.1\r\nhost: LOCALHOST:47821\r\nAuthorization: Bearer abc\r\n\r\n").unwrap();
        assert_eq!(refused(&bearer, 47821, "abc"), None);
        let page = parse("POST /close-all HTTP/1.1\r\nHost: localhost:47821\r\nOrigin: https://evil.example\r\nAuthorization: Bearer abc\r\n\r\n").unwrap();
        assert_eq!(refused(&page, 47821, "abc"), Some(403));
        assert_eq!(parse("hello"), None);
        assert_eq!(parse("GET / FTP\r\n\r\n"), None);
    }

    #[test]
    fn constant_time_equal() {
        assert!(same("abc", "abc"));
        assert!(!same("abc", "abd"));
        assert!(!same("abc", "abcd"));
    }
}
