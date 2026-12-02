//! Alerts through Telegram and Pushover, besides Discord and ntfy: the same alerts (`discord::notify`
//! and its switches), as plain text. Their tokens are secrets, so the targets are kept in the
//! encrypted database sealed with the vault key (like the Discord webhook), and alerts only go while
//! the vault is open, as Discord's do.

use serde::{Deserialize, Serialize};

use crate::App;
use crate::error::{AppError, Result};
use crate::model::PushStatus;

const KEY: &str = "push_targets";
const AAD: &[u8] = b"voidmanager.push.targets";
/// Telegram's and Pushover's message limits are 4096 and 1024 characters; Pushover's is the tighter.
const TELEGRAM_MAX: usize = 4000;
const PUSHOVER_MAX: usize = 1000;

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default)]
pub struct Targets {
    /// Bot token and chat id.
    pub telegram: Option<(String, String)>,
    /// User key and application token.
    pub pushover: Option<(String, String)>,
}

pub fn load(s: &App) -> Result<Targets> {
    let Some(hex) = s.db.setting_value(KEY)? else { return Ok(Targets::default()) };
    let blob = crate::discord::unhex(&hex).ok_or(AppError::Crypto)?;
    let json = s.vault.decrypt_secret(AAD, &blob)?;
    serde_json::from_str(json.expose()).map_err(|e| AppError::Internal(e.to_string()))
}

fn store(s: &App, t: &Targets) -> Result<()> {
    if t.telegram.is_none() && t.pushover.is_none() {
        return s.db.set_setting_value(KEY, None);
    }
    let json = serde_json::to_string(t).map_err(|e| AppError::Internal(e.to_string()))?;
    let blob = s.vault.encrypt(AAD, json.as_bytes())?;
    s.db.set_setting_value(KEY, Some(&crate::discord::hex(&blob)))
}

pub fn status(s: &App) -> Result<PushStatus> {
    let t = load(s)?;
    Ok(PushStatus { telegram: t.telegram.is_some(), pushover: t.pushover.is_some(), telegram_chat: t.telegram.map(|(_, chat)| chat) })
}

/// A Telegram bot token as BotFather gives it: digits, ':', then 30+ of [A-Za-z0-9_-] (pure).
pub fn token_ok(token: &str) -> bool {
    token.split_once(':').is_some_and(|(id, rest)| !id.is_empty() && id.len() <= 16 && id.bytes().all(|b| b.is_ascii_digit()) && rest.len() >= 30 && rest.len() <= 60 && rest.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-'))
}

/// A Telegram chat id: a number (negative for groups), or @channelname (pure).
pub fn chat_ok(chat: &str) -> bool {
    let digits = chat.strip_prefix('-').unwrap_or(chat);
    (!digits.is_empty() && digits.len() <= 20 && digits.bytes().all(|b| b.is_ascii_digit()))
        || chat.strip_prefix('@').is_some_and(|n| (5..=32).contains(&n.len()) && n.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_'))
}

/// A Pushover user or application key: 30 letters and digits (pure).
pub fn pushover_key_ok(k: &str) -> bool {
    k.len() == 30 && k.bytes().all(|b| b.is_ascii_alphanumeric())
}

/// Sets (both values) or clears (both empty) Telegram or Pushover.
pub fn set(s: &App, kind: &str, a: &str, b: &str) -> Result<()> {
    let (a, b) = (a.trim(), b.trim());
    let mut t = load(s)?;
    let clear = a.is_empty() && b.is_empty();
    match kind {
        "telegram" if clear => t.telegram = None,
        "telegram" if token_ok(a) && chat_ok(b) => t.telegram = Some((a.to_owned(), b.to_owned())),
        "telegram" => return Err(AppError::Invalid(tr!("Paste the bot token from BotFather and your chat id (a number, or @channel)."))),
        "pushover" if clear => t.pushover = None,
        "pushover" if pushover_key_ok(a) && pushover_key_ok(b) => t.pushover = Some((a.to_owned(), b.to_owned())),
        "pushover" => return Err(AppError::Invalid(tr!("Pushover's user key and application token are 30 letters and digits each."))),
        _ => return Err(AppError::Invalid(format!("unknown alert target {kind}"))),
    }
    store(s, &t)
}

/// The targets sealed under `new_key` instead (the vault key changes when a master password is first
/// set). None when there are none.
pub fn reencrypt(s: &App, new_key: &[u8; 32]) -> Result<Option<String>> {
    let Some(hex) = s.db.setting_value(KEY)? else { return Ok(None) };
    let blob = crate::discord::unhex(&hex).ok_or(AppError::Crypto)?;
    Ok(Some(crate::discord::hex(&s.vault.reencrypt_with_key(new_key, AAD, &blob)?)))
}

pub fn store_reencrypted(s: &App, hex: Option<String>) {
    if let Some(hex) = hex
        && let Err(e) = s.db.set_setting_value(KEY, Some(&hex))
    {
        log::warn!("telegram/pushover: not re-sealed ({e}); they need setting up again");
    }
}

/// Text cut to `max` characters, with an ellipsis (pure).
pub fn cut(text: &str, max: usize) -> String {
    if text.chars().count() <= max {
        return text.to_owned();
    }
    let mut out: String = text.chars().take(max - 1).collect();
    out.push('…');
    out
}

/// Sends one alert to every target that is set (each on its own; failures only logged).
pub fn queue(s: &App, line: &str, severity: u8) {
    let t = match load(s) {
        Ok(t) => t,
        Err(e) => {
            log::info!("telegram/pushover: targets unreadable: {e}");
            return;
        }
    };
    if t.telegram.is_none() && t.pushover.is_none() {
        return;
    }
    let text = crate::phone::plain(line);
    tauri::async_runtime::spawn(async move {
        if let Some((token, chat)) = &t.telegram
            && let Err(e) = telegram(token, chat, &text).await
        {
            log::info!("telegram: alert not sent: {e}");
        }
        if let Some((user, app)) = &t.pushover
            && let Err(e) = pushover(user, app, &text, severity).await
        {
            log::info!("pushover: alert not sent: {e}");
        }
    });
}

pub async fn telegram(token: &str, chat: &str, text: &str) -> Result<()> {
    let http = crate::http::client("telegram").ok_or_else(|| AppError::Network("no HTTP client".into()))?;
    let res = http
        .post(format!("https://api.telegram.org/bot{token}/sendMessage"))
        .json(&serde_json::json!({ "chat_id": chat, "text": cut(&format!("VoidManager: {text}"), TELEGRAM_MAX), "disable_web_page_preview": true }))
        .send()
        .await
        .map_err(|e| AppError::Network(e.without_url().to_string()))?;
    if !res.status().is_success() {
        return Err(AppError::Network(tr!("Telegram answered {status}.", status = res.status().as_u16())));
    }
    Ok(())
}

pub async fn pushover(user: &str, app: &str, text: &str, severity: u8) -> Result<()> {
    let http = crate::http::client("pushover").ok_or_else(|| AppError::Network("no HTTP client".into()))?;
    let priority = if severity >= 2 { 1 } else { 0 };
    let res = http
        .post("https://api.pushover.net/1/messages.json")
        .json(&serde_json::json!({ "token": app, "user": user, "title": "VoidManager", "message": cut(text, PUSHOVER_MAX), "priority": priority }))
        .send()
        .await
        .map_err(|e| AppError::Network(e.without_url().to_string()))?;
    if !res.status().is_success() {
        return Err(AppError::Network(tr!("Pushover answered {status}.", status = res.status().as_u16())));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checks_what_is_pasted() {
        assert!(token_ok("123456789:AAHk3_ZxYwVuTsRqPoNmLkJiHgFeDcBa-12"));
        assert!(!token_ok("123456789AAHk3"));
        assert!(!token_ok("abc:AAHk3_ZxYwVuTsRqPoNmLkJiHgFeDcBa-12"));
        assert!(!token_ok("123:short"));
        assert!(chat_ok("123456") && chat_ok("-1001234567890") && chat_ok("@my_channel"));
        assert!(!chat_ok("") && !chat_ok("-") && !chat_ok("@ab") && !chat_ok("12a"));
        assert!(pushover_key_ok("uQiRzpo4DXghDmr9QzzfQu27cmVRsG"));
        assert!(!pushover_key_ok("short") && !pushover_key_ok("uQiRzpo4DXghDmr9QzzfQu27cmVRs!"));
    }

    #[test]
    fn cuts_long_text() {
        assert_eq!(cut("abc", 5), "abc");
        assert_eq!(cut("abcdef", 4), "abc…");
        assert_eq!(cut("ééééé", 3), "éé…");
    }
}
