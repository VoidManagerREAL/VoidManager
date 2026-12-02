//! The account watcher: every `AccountWatch::every_min` minutes (and when asked), one look at each
//! account, compared with the last look (`account_watch` table), to tell you what changed:
//! - banned / unbanned, and a new username or display name: `users.roblox.com/v1/users/{id}`,
//!   public, always while the watcher is on;
//! - Robux going up or down (`economy`, the account's cookie) and new friend requests (`friends`,
//!   the cookie), each when its check is on and the account is signed in;
//! - Premium starting or ending (the cookie), and the day an account turns a year older on Roblox
//!   (told on the first look of that day). Its join date and Premium also fill the Accounts columns.
//! The first look at an account only learns it. A failed read changes nothing (no false alarms).
//! Each change raises a notice, goes to Discord (`DiscordEvents::watch`; a ban mentions you as
//! urgent) and to the activity log. Only while unlocked and no launch is under way; one at a time.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use tauri::{AppHandle, Manager};

use crate::App;
use crate::commands::{audit, notice, now_ms, stored_cookie};
use crate::error::{AppError, Result};
use crate::model::{AccountStatus, WatchRow};

const FIRST: Duration = Duration::from_secs(180);
const TICK: Duration = Duration::from_secs(60);
/// Between two accounts, so a big list doesn't hit Roblox all at once.
const GAP: Duration = Duration::from_millis(600);

static RUNNING: AtomicBool = AtomicBool::new(false);

/// What changed for one account between two looks.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Change {
    Banned,
    Unbanned,
    Renamed { from: String, to: String },
    DisplayName { from: String, to: String },
    Robux { from: i64, to: i64 },
    FriendRequests { from: i64, to: i64 },
    Premium { on: bool },
    Birthday { years: u32 },
}

impl Change {
    pub fn urgent(&self) -> bool {
        matches!(self, Self::Banned)
    }

    /// In words, for the notice and Discord (the account's name goes in front).
    pub fn words(&self) -> String {
        match self {
            Self::Banned => tr!("Roblox shows this account as banned"),
            Self::Unbanned => tr!("no longer banned"),
            Self::Renamed { from, to } => tr!("username changed from {from} to {to}", from = from, to = to),
            Self::DisplayName { from, to } => tr!("display name changed from {from} to {to}", from = from, to = to),
            Self::Robux { from, to } if to > from => tr!("Robux went up by {n} (now {to})", n = to - from, to = to),
            Self::Robux { from, to } => tr!("Robux went down by {n} (now {to})", n = from - to, to = to),
            Self::FriendRequests { from, to } => tr!("{n} new friend requests ({to} waiting)", n = to - from, to = to),
            Self::Premium { on: true } => tr!("Premium started"),
            Self::Premium { on: false } => tr!("Premium ended"),
            Self::Birthday { years } => tr!("{n} years on Roblox today", n = years),
        }
    }
}

/// The changes from `before` to `now` (pure). No `before`: the first look, nothing to tell.
/// A value not read this time (None) is no change; fewer friend requests (answered) neither.
pub fn changes(before: Option<&WatchRow>, now: &WatchRow) -> Vec<Change> {
    let Some(b) = before else { return Vec::new() };
    let mut out = Vec::new();
    match (b.banned, now.banned) {
        (false, true) => out.push(Change::Banned),
        (true, false) => out.push(Change::Unbanned),
        _ => {}
    }
    if !b.username.is_empty() && !now.username.is_empty() && !b.username.eq_ignore_ascii_case(&now.username) {
        out.push(Change::Renamed { from: b.username.clone(), to: now.username.clone() });
    }
    if !b.display_name.is_empty() && !now.display_name.is_empty() && b.display_name != now.display_name {
        out.push(Change::DisplayName { from: b.display_name.clone(), to: now.display_name.clone() });
    }
    if let (Some(from), Some(to)) = (b.robux, now.robux)
        && from != to
    {
        out.push(Change::Robux { from, to });
    }
    if let (Some(from), Some(to)) = (b.friend_requests, now.friend_requests)
        && to > from
    {
        out.push(Change::FriendRequests { from, to });
    }
    if let (Some(from), Some(to)) = (b.premium, now.premium)
        && from != to
    {
        out.push(Change::Premium { on: to });
    }
    out
}

/// How many years old the account turns today, when today (`today`, YYYYMMDD) is its Roblox
/// birthday and the last look (`last_day`) was on an earlier day (pure). A 29 February account
/// has its day in leap years only.
pub fn birthday(created: &str, last_day: i32, today: i32) -> Option<u32> {
    let date = created.get(..10)?;
    let born: i32 = date.replace('-', "").parse().ok()?;
    if date.len() != 10 || born <= 0 || last_day >= today || born % 10_000 != today % 10_000 {
        return None;
    }
    u32::try_from(today / 10_000 - born / 10_000).ok().filter(|&y| y >= 1)
}

/// What a look keeps when a read failed: the last value, so the next look compares like with like.
pub fn kept(before: Option<&WatchRow>, mut now: WatchRow) -> WatchRow {
    if let Some(b) = before {
        if now.robux.is_none() {
            now.robux = b.robux;
        }
        if now.friend_requests.is_none() {
            now.friend_requests = b.friend_requests;
        }
        if now.premium.is_none() {
            now.premium = b.premium;
        }
        if now.created.is_none() {
            now.created = b.created.clone();
        }
    }
    now
}

/// Runs for the app's lifetime: a look whenever one is due.
pub fn spawn(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(FIRST).await;
        let mut last: Option<i64> = None;
        loop {
            let s = app.state::<App>();
            let every = s.db.settings().ok().map(|v| v.account_watch).filter(|w| w.enabled).map(|w| i64::from(w.every_min) * 60_000);
            if let Some(every) = every
                && last.is_none_or(|t| now_ms() - t >= every)
                && !s.vault.is_locked()
                && !s.bulk.any_busy()
            {
                match run(&app).await {
                    Ok(_) => last = Some(now_ms()),
                    Err(e) => log::info!("account watch: {e}"),
                }
            }
            tokio::time::sleep(TICK).await;
        }
    });
}

/// One look at every account; the number of changes found.
pub async fn run(app: &AppHandle) -> Result<u32> {
    if RUNNING.swap(true, Ordering::SeqCst) {
        return Err(AppError::Invalid(tr!("The watcher is already looking.")));
    }
    let out = look(app).await;
    RUNNING.store(false, Ordering::SeqCst);
    out
}

async fn look(app: &AppHandle) -> Result<u32> {
    let s = app.state::<App>();
    let w = s.db.settings()?.account_watch;
    let before = s.db.watch_rows()?;
    let mut found = 0u32;
    for (i, a) in s.db.accounts()?.into_iter().enumerate() {
        if s.vault.is_locked() {
            break;
        }
        if i > 0 {
            tokio::time::sleep(GAP).await;
        }
        let signed_in = a.status != AccountStatus::Invalid;
        let cookie = if signed_in { stored_cookie(&s, a.id).ok() } else { None };
        // Public, with the cookie when there is one (a higher limit).
        let user = match s.api.user_details(a.id, cookie.as_ref(), a.user_id).await {
            Ok(u) => u,
            Err(e) => {
                log::info!("account watch: account {}: {e}", a.id);
                continue;
            }
        };
        let mut now = WatchRow {
            account_id: a.id,
            banned: user.is_banned,
            username: user.name,
            display_name: user.display_name,
            checked_at: now_ms(),
            created: user.created,
            ..Default::default()
        };
        if let Some(c) = &cookie {
            now.premium = s.api.premium(a.id, c, a.user_id).await.inspect_err(|e| log::debug!("account watch: premium {}: {e}", a.id)).ok();
            if w.robux {
                now.robux = s.api.robux(a.id, c).await.inspect_err(|e| log::debug!("account watch: robux {}: {e}", a.id)).ok();
            }
            if w.friend_requests {
                now.friend_requests = s.api.friend_requests(a.id, c).await.map(|r| r.len() as i64).inspect_err(|e| log::debug!("account watch: requests {}: {e}", a.id)).ok();
            }
        }
        let last = before.iter().find(|b| b.account_id == a.id);
        let now = kept(last, now);
        let name = if a.display_name.is_empty() { a.username.clone() } else { a.display_name.clone() };
        let mut told = changes(last, &now);
        if let (Some(b), Some(created)) = (last, now.created.as_deref())
            && let (Ok(last_day), Ok(today)) = (s.db.local_day_of(b.checked_at), s.db.local_day_ago(0))
            && let Some(years) = birthday(created, last_day, today)
        {
            told.push(Change::Birthday { years });
        }
        for c in told {
            found += 1;
            tell(app, &name, &c);
        }
        if let Err(e) = s.db.save_watch(&now) {
            log::warn!("account watch: not saved for {}: {e}", a.id);
        }
    }
    Ok(found)
}

fn tell(app: &AppHandle, name: &str, c: &Change) {
    let s = app.state::<App>();
    let words = c.words();
    let text = format!("{name}: {words}.");
    notice(app, c.urgent(), text.clone());
    audit(&s, "watch.change", &text);
    crate::discord::notify(app, crate::discord::Event::Watch { name: crate::discord::escape(name), note: crate::discord::escape(&words), urgent: c.urgent() });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn row(banned: bool, name: &str, display: &str, robux: Option<i64>, req: Option<i64>) -> WatchRow {
        WatchRow { account_id: 1, banned, username: name.into(), display_name: display.into(), robux, friend_requests: req, checked_at: 0, created: None, premium: None }
    }

    #[test]
    fn first_look_only_learns() {
        assert!(changes(None, &row(true, "a", "A", Some(5), Some(9))).is_empty());
    }

    #[test]
    fn finds_each_change() {
        let b = row(false, "alt01", "Alt", Some(100), Some(2));
        assert_eq!(changes(Some(&b), &b.clone()), vec![]);
        assert_eq!(changes(Some(&b), &row(true, "alt01", "Alt", Some(100), Some(2))), vec![Change::Banned]);
        assert_eq!(changes(Some(&row(true, "a", "A", None, None)), &row(false, "a", "A", None, None)), vec![Change::Unbanned]);
        assert_eq!(
            changes(Some(&b), &row(false, "alt02", "Alt!", Some(80), Some(5))),
            vec![
                Change::Renamed { from: "alt01".into(), to: "alt02".into() },
                Change::DisplayName { from: "Alt".into(), to: "Alt!".into() },
                Change::Robux { from: 100, to: 80 },
                Change::FriendRequests { from: 2, to: 5 },
            ]
        );
        // Case only: the same username. Fewer requests (answered): nothing.
        assert_eq!(changes(Some(&b), &row(false, "ALT01", "Alt", Some(100), Some(0))), vec![]);
    }

    #[test]
    fn premium_changes() {
        let mut b = row(false, "a", "A", None, None);
        b.premium = Some(false);
        let mut now = b.clone();
        now.premium = Some(true);
        assert_eq!(changes(Some(&b), &now), vec![Change::Premium { on: true }]);
        now.premium = None;
        assert_eq!(kept(Some(&b), now).premium, Some(false));
    }

    #[test]
    fn birthdays() {
        assert_eq!(birthday("2019-03-12T10:00:00.000Z", 20261128, 20260312), None, "an earlier day can't be later");
        assert_eq!(birthday("2019-03-12T10:00:00.000Z", 20260311, 20260312), Some(7));
        assert_eq!(birthday("2019-03-12T10:00:00.000Z", 20260312, 20260312), None, "told once a day");
        assert_eq!(birthday("2026-03-12T10:00:00.000Z", 20260311, 20260312), None, "joined today");
        assert_eq!(birthday("2019-03-13", 20260311, 20260312), None);
        assert_eq!(birthday("2020-02-29", 20280228, 20280229), Some(8));
        assert_eq!(birthday("bad", 1, 2), None);
    }

    #[test]
    fn failed_reads_keep_the_last_value() {
        let b = row(false, "a", "A", Some(100), Some(2));
        let now = kept(Some(&b), row(false, "a", "A", None, None));
        assert_eq!((now.robux, now.friend_requests), (Some(100), Some(2)));
        assert!(changes(Some(&b), &now).is_empty());
    }
}
