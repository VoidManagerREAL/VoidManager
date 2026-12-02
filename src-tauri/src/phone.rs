//! Phone alerts through ntfy (https://ntfy.sh, or your own ntfy server): the same alerts as Discord's
//! (`discord::notify`), posted as plain text to the topic URL in `Settings::ntfy_url`. Install the
//! ntfy app, subscribe to that topic, and the alerts arrive as push notifications. A topic is only as
//! private as its name, so the page suggests a long random one.
//!
//! Alerts that come close together go as one message (`BATCH`), so a burst of crashes is one push.

use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use crate::error::{AppError, Result};

/// Alerts within this long of the first go together.
const BATCH: Duration = Duration::from_secs(3);
/// ntfy's message limit is 4 KB; longer is cut.
const MAX_BYTES: usize = 3_900;

static PENDING: Mutex<Vec<(String, u8)>> = Mutex::new(Vec::new());
static FLUSHING: AtomicBool = AtomicBool::new(false);

/// A topic URL as VoidManager accepts it: https, a host and a topic, no spaces; "" turns phone alerts off.
pub fn checked_url(url: &str) -> Result<String> {
    let url = url.trim();
    if url.is_empty() {
        return Ok(String::new());
    }
    let ok = url.len() <= 200
        && !url.chars().any(char::is_whitespace)
        && url.strip_prefix("https://").is_some_and(|rest| rest.split_once('/').is_some_and(|(host, topic)| host.contains('.') && !topic.is_empty()));
    if !ok {
        return Err(AppError::Invalid(tr!("An ntfy topic URL looks like https://ntfy.sh/your-topic.")));
    }
    Ok(url.to_owned())
}

/// Discord's markdown out of a line (`**bold**`, `\_` escapes): a phone shows plain text.
pub fn plain(line: &str) -> String {
    let mut out = String::with_capacity(line.len());
    let mut chars = line.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '*' if chars.peek() == Some(&'*') => {
                chars.next();
            }
            '\\' => {
                if let Some(n) = chars.next() {
                    out.push(n);
                }
            }
            _ => out.push(c),
        }
    }
    out
}

/// Queues one alert line (Discord's wording) with its severity (0 info, 1 warning, 2 urgent).
pub fn queue(url: String, line: String, severity: u8) {
    PENDING.lock().unwrap_or_else(|e| e.into_inner()).push((plain(&line), severity));
    if FLUSHING.swap(true, Ordering::AcqRel) {
        return;
    }
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(BATCH).await;
        let batch = std::mem::take(&mut *PENDING.lock().unwrap_or_else(|e| e.into_inner()));
        FLUSHING.store(false, Ordering::Release);
        if batch.is_empty() {
            return;
        }
        let severity = batch.iter().map(|(_, s)| *s).max().unwrap_or(0);
        let mut text = batch.into_iter().map(|(l, _)| l).collect::<Vec<_>>().join("\n");
        if text.len() > MAX_BYTES {
            let mut cut = MAX_BYTES;
            while !text.is_char_boundary(cut) {
                cut -= 1;
            }
            text.truncate(cut);
            text.push('…');
        }
        if let Err(e) = post(&url, &text, severity).await {
            log::info!("ntfy: alert not sent: {e}");
        }
    });
}

/// One message to the topic. Title, priority and an icon tag as ntfy reads them from headers.
pub async fn post(url: &str, text: &str, severity: u8) -> Result<()> {
    let http = crate::http::client("ntfy").ok_or_else(|| AppError::Network("no HTTP client".into()))?;
    let (priority, tag) = match severity {
        2 => ("high", "rotating_light"),
        1 => ("default", "warning"),
        _ => ("default", "robot"),
    };
    let res = http
        .post(url)
        .header("Title", "VoidManager")
        .header("Priority", priority)
        .header("Tags", tag)
        .body(text.to_owned())
        .send()
        .await
        .map_err(|e| AppError::Network(e.to_string()))?;
    if !res.status().is_success() {
        return Err(AppError::Network(format!("ntfy answered {}", res.status())));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn urls_are_checked() {
        assert_eq!(checked_url("  ").unwrap(), "");
        assert_eq!(checked_url(" https://ntfy.sh/voidmanager-a8f3 ").unwrap(), "https://ntfy.sh/voidmanager-a8f3");
        assert!(checked_url("http://ntfy.sh/x").is_err(), "https only");
        assert!(checked_url("https://ntfy.sh/").is_err(), "a topic");
        assert!(checked_url("https://ntfy.sh/a b").is_err());
        assert!(checked_url("https://localhost/x").is_err(), "a real host");
    }

    #[test]
    fn markdown_comes_out() {
        assert_eq!(plain("**Alt\\_01** crashed"), "Alt_01 crashed");
        assert_eq!(plain("🤖 a * b"), "🤖 a * b");
    }
}
