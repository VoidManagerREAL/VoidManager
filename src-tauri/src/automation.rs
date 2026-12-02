//! Automation, VoidManager's own (RoALT has none of it), in one loop while VoidManager runs (the tray too):
//! - Schedules: launch a favourite, close every client, stop them all or hop servers, at a time of
//!   day (or every N minutes from it) on chosen weekdays or once, optionally only while the PC is
//!   idle or plugged in. Local time, read from Windows each tick; a minute VoidManager wasn't running for is
//!   skipped, one it was only late for (a busy tick, waking from sleep) runs up to `GRACE_MIN` later.
//! - Follows: whenever a Roblox user joins a game, chosen accounts are sent after them with Roblox's
//!   own join-a-player (`LaunchTarget::FollowUser`), so that user's privacy settings decide, and/or
//!   you are told. One presence request covers every follow, asked with a stored account's cookie.
//! - Game updates: every 5 minutes while clients play, the games they're in are checked; one that
//!   updated is told and, if asked, its clients move to a fresh server (`UpdateWatcher`).
//! - The daily report (`ScheduleAction::Report`): clients running, playtime and crashes today.
//! - The command line (`cli`): `--launch`, `--close-all`, `--stop-all`, `--hop`, for scripts and
//!   shortcuts.
//!
//! The lists live in the settings (`Settings::schedules`, `Settings::follows`); a run is marked
//! there before it starts, so it never repeats, and the page hears `settings://changed`.

use std::collections::HashMap;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, Manager};

use crate::App;
use crate::commands::{notice, now_ms};
use crate::error::{AppError, Result};
use crate::model::{AccountStatus, Follow, InstanceState, LaunchTarget, SameServer, Schedule, ScheduleAction, UpdateWatch};
use crate::roblox_api::types::UserPresence;

const TICK: Duration = Duration::from_secs(15);
/// Presence is asked at most this often, for every follow at once.
const FOLLOW_EVERY: Duration = Duration::from_secs(30);
/// A follow sends accounts at most this often, however often its user hops.
const FOLLOW_COOLDOWN_MS: i64 = 90_000;
/// Games with clients in them are checked for an update this often.
const UPDATES_EVERY: Duration = Duration::from_secs(300);
/// A schedule still runs this many minutes after its time (a late tick, a PC waking from sleep).
const GRACE_MIN: u16 = 2;
/// Roblox's presence type for a user in a game.
const IN_GAME: i64 = 2;
pub const MAX_SCHEDULES: usize = 50;
pub const MAX_FOLLOWS: usize = 20;
const MAX_FOLLOW_ACCOUNTS: usize = 50;
const MAX_ID: usize = 64;
const MAX_USERNAME: usize = 32;
const MAX_NOTES: usize = 300;
const MAX_NOTE: usize = 2_000;

/// Now on this PC's clock: the weekday (0 Sunday .. 6 Saturday) and the minute of the day.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct LocalTime {
    pub weekday: u8,
    pub minute: u16,
}

pub(crate) fn local_now() -> LocalTime {
    let t = clock();
    LocalTime { weekday: (t.wDayOfWeek % 7) as u8, minute: (t.wHour * 60 + t.wMinute) % 1440 }
}

fn clock() -> windows::Win32::Foundation::SYSTEMTIME {
    // SAFETY: GetLocalTime takes no input and only fills the SYSTEMTIME it returns.
    unsafe { windows::Win32::System::SystemInformation::GetLocalTime() }
}

/// "3h 05m", "42m": a span of play for the report.
pub fn span(ms: i64) -> String {
    let m = ms.max(0) / 60_000;
    if m >= 60 { format!("{}h {:02}m", m / 60, m % 60) } else { format!("{m}m") }
}

/// Whether `s` should run now (pure): enabled, its time came at most `GRACE_MIN` minutes ago on one
/// of its days (the day it came due on, also across midnight), and it hasn't run since.
pub fn due(s: &Schedule, now: LocalTime, now_ms: i64) -> bool {
    if !s.enabled || s.at_min >= 1440 {
        return false;
    }
    if s.every_min > 0 {
        // Every N minutes from `at_min` until midnight, on its days (none picked: every day).
        let on_day = s.days == 0 || s.days & (1 << now.weekday) != 0;
        // A tick's worth early still counts: ticks come every 15 s.
        let waited = s.last_run.is_none_or(|t| now_ms - t >= i64::from(s.every_min) * 60_000 - 20_000);
        return on_day && now.minute >= s.at_min && waited;
    }
    let late = (now.minute + 1440 - s.at_min) % 1440;
    if late > GRACE_MIN {
        return false;
    }
    let day = if now.minute >= s.at_min { now.weekday } else { (now.weekday + 6) % 7 };
    let on_day = s.days == 0 || s.days & (1 << day) != 0;
    // Longer than the window it can run in: one run per time.
    let ran = s.last_run.is_some_and(|t| now_ms - t < i64::from(GRACE_MIN + 2) * 60_000);
    on_day && !ran
}

/// The schedules a change brings, checked; when each last ran stays the backend's.
pub fn checked_schedules(mut list: Vec<Schedule>, before: &[Schedule]) -> Result<Vec<Schedule>> {
    if list.len() > MAX_SCHEDULES {
        return Err(AppError::Invalid(tr!("There can be at most {max} schedules.", max = MAX_SCHEDULES)));
    }
    for i in 0..list.len() {
        let x = &list[i];
        if x.id.is_empty() || x.id.len() > MAX_ID || list[..i].iter().any(|o| o.id == x.id) {
            return Err(AppError::Invalid(tr!("Each schedule and follow needs an id of its own.")));
        }
        if x.at_min >= 1440 || x.days > 127 || (x.every_min != 0 && !(5..=1440).contains(&x.every_min)) || x.idle_min > 240 {
            return Err(AppError::Invalid(tr!("A schedule needs a time of day and days of the week.")));
        }
        list[i].last_run = before.iter().find(|o| o.id == list[i].id).and_then(|o| o.last_run);
    }
    Ok(list)
}

/// The follows a change brings, checked: a user, a few accounts each, none twice.
/// Players a group follow watches besides its first.
pub use crate::rules::checked_rules;

pub const MAX_FOLLOW_ALSO: usize = 9;

pub fn checked_follows(mut list: Vec<Follow>) -> Result<Vec<Follow>> {
    if list.len() > MAX_FOLLOWS {
        return Err(AppError::Invalid(tr!("There can be at most {max} follows.", max = MAX_FOLLOWS)));
    }
    for i in 0..list.len() {
        let f = &list[i];
        if f.id.is_empty() || f.id.len() > MAX_ID || list[..i].iter().any(|o| o.id == f.id) {
            return Err(AppError::Invalid(tr!("Each schedule and follow needs an id of its own.")));
        }
        let twice = f.account_ids.iter().enumerate().any(|(j, a)| f.account_ids[..j].contains(a));
        if f.user_id <= 0 || f.account_ids.len() > MAX_FOLLOW_ACCOUNTS || twice {
            return Err(AppError::Invalid(tr!("A follow needs a Roblox user and at most {max} accounts, each once.", max = MAX_FOLLOW_ACCOUNTS)));
        }
        let also_bad = f.also.len() > MAX_FOLLOW_ALSO || f.also.iter().enumerate().any(|(j, u)| u.user_id <= 0 || u.user_id == f.user_id || f.also[..j].iter().any(|o| o.user_id == u.user_id));
        if also_bad {
            return Err(AppError::Invalid(tr!("A group follow watches at most {max} more players, each once.", max = MAX_FOLLOW_ALSO)));
        }
        list[i].username = list[i].username.trim().chars().take(MAX_USERNAME).collect();
        for u in &mut list[i].also {
            u.username = u.username.trim().chars().take(MAX_USERNAME).collect();
        }
    }
    Ok(list)
}

/// Notes per game, checked: by place id, trimmed, empty ones dropped.
pub fn checked_notes(notes: std::collections::BTreeMap<String, String>) -> Result<std::collections::BTreeMap<String, String>> {
    let notes: std::collections::BTreeMap<String, String> =
        notes.into_iter().map(|(k, v)| (k.trim().to_owned(), v.trim().to_owned())).filter(|(_, v)| !v.is_empty()).collect();
    let bad = |k: &String, v: &String| k.is_empty() || k.len() > 20 || !k.bytes().all(|b| b.is_ascii_digit()) || v.chars().count() > MAX_NOTE;
    if notes.len() > MAX_NOTES || notes.iter().any(|(k, v)| bad(k, v)) {
        return Err(AppError::Invalid(tr!("A game note can be at most {max} characters.", max = MAX_NOTE)));
    }
    Ok(notes)
}

pub const MAX_LAYOUTS: usize = 10;

/// Saved window layouts, checked (a rename or removal from the page; saving goes through
/// `layout_save`): a few, each named once, with sane sizes.
pub fn checked_layouts(mut list: Vec<crate::model::SavedLayout>) -> Result<Vec<crate::model::SavedLayout>> {
    for l in &mut list {
        l.name = l.name.trim().chars().take(40).collect();
    }
    let named_twice = list.iter().enumerate().any(|(i, l)| list[..i].iter().any(|o| o.name.eq_ignore_ascii_case(&l.name)));
    let bad = |w: &crate::model::SavedWindow| w.w <= 0 || w.h <= 0 || w.w > 20_000 || w.h > 20_000;
    if list.len() > MAX_LAYOUTS || named_twice || list.iter().any(|l| l.name.is_empty() || l.windows.len() > 200 || l.windows.iter().any(bad)) {
        return Err(AppError::Invalid(tr!("Up to {max} window layouts, each with a name of its own.", max = MAX_LAYOUTS)));
    }
    Ok(list)
}

/// Whether a schedule's conditions hold now: the PC idle long enough, and plugged in.
fn conditions_met(x: &Schedule) -> bool {
    let idle_ok = x.idle_min == 0 || crate::instances::afk::idle_ms() >= u32::from(x.idle_min) * 60_000;
    idle_ok && (!x.on_power || plugged_in())
}

/// True on mains power, and when Windows can't tell (a desktop has no battery to report).
pub(crate) fn plugged_in() -> bool {
    let mut st = windows::Win32::System::Power::SYSTEM_POWER_STATUS::default();
    // SAFETY: `st` is a local the call fills.
    match unsafe { windows::Win32::System::Power::GetSystemPowerStatus(&mut st) } {
        Ok(()) => st.ACLineStatus != 0,
        Err(_) => true,
    }
}

/// Starts the loop (once, at start).
pub fn spawn(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut follower = Follower::default();
        let mut updates = UpdateWatcher::default();
        let mut rules = crate::rules::Rules::default();
        loop {
            tokio::time::sleep(TICK).await;
            run_schedules(&app).await;
            follower.tick(&app).await;
            updates.tick(&app).await;
            rules.tick(&app).await;
            // Starts the local API once the settings can be read (a vault opened after start).
            crate::local_api::apply(&app);
        }
    });
}

/// Marks the schedules that are due as run (a once-only one also off), saves that, then runs them.
async fn run_schedules(app: &AppHandle) {
    let s = app.state::<App>();
    let (now, ms) = (local_now(), now_ms());
    let ran: Vec<Schedule> = {
        let _change = s.db.settings_change();
        let mut v = match s.db.settings() {
            Ok(v) => v,
            Err(e) => {
                log::warn!("schedules skipped, settings unreadable: {e}");
                return;
            }
        };
        // Due but waiting for its conditions: looked at again next tick (within its grace).
        let ran: Vec<Schedule> = v.schedules.iter().filter(|x| due(x, now, ms) && conditions_met(x)).cloned().collect();
        if ran.is_empty() {
            return;
        }
        for x in v.schedules.iter_mut().filter(|x| ran.iter().any(|r| r.id == x.id)) {
            x.last_run = Some(ms);
            x.skip_next = false;
            if x.days == 0 && x.every_min == 0 {
                x.enabled = false;
            }
        }
        // Not marked, not run: it would run again on every tick.
        if let Err(e) = s.db.save_settings(&v) {
            log::warn!("schedules not run, could not mark them: {e}");
            return;
        }
        ran
    };
    let _ = app.emit("settings://changed", ());
    for x in ran {
        if x.skip_next {
            log::info!("schedule {} skipped once", x.id);
            continue;
        }
        log::info!("schedule {} runs: {:?}", x.id, x.action);
        match x.action {
            ScheduleAction::LaunchFavourite { favourite_id } => {
                if s.vault.is_locked() {
                    notice(app, true, tr!("A schedule couldn't launch its favourite: VoidManager is locked."));
                } else {
                    crate::tray::launch_favourite(app, favourite_id);
                }
            }
            ScheduleAction::CloseAll => {
                if let Err(e) = crate::commands::close_running(&s).await {
                    notice(app, true, tr!("Couldn't close the clients: {why}", why = e.message()));
                }
            }
            ScheduleAction::KillAll => crate::tray::kill_all(app),
            ScheduleAction::ServerHop => hop_all(app).await,
            ScheduleAction::Report => report(app),
            ScheduleAction::CloseFavourite { favourite_id } => close_favourite(app, favourite_id).await,
            ScheduleAction::GameStats { place_id } => game_stats(app, place_id).await,
        }
    }
}

/// Closes the running clients of a favourite's accounts (the other half of a rotation shift).
async fn close_favourite(app: &AppHandle, favourite_id: i64) {
    let s = app.state::<App>();
    let Some(fav) = s.db.favourites().ok().and_then(|l| l.into_iter().find(|f| f.id == favourite_id)) else {
        notice(app, true, tr!("A schedule's favourite no longer exists."));
        return;
    };
    let live = |st: InstanceState| matches!(st, InstanceState::Starting | InstanceState::Joining | InstanceState::InGame);
    let ids: Vec<String> = s.tracker.list().into_iter().filter(|i| live(i.state) && fav.account_ids.contains(&i.account_id)).map(|i| i.id).collect();
    if ids.is_empty() {
        return;
    }
    if let Err(e) = crate::commands::close_instances(&s, &ids).await {
        notice(app, true, tr!("Couldn't close the clients: {why}", why = e.message()));
    }
}

/// A game's players online and visits, as Roblox counts them now (a notice, and Discord).
async fn game_stats(app: &AppHandle, place_id: i64) {
    let s = app.state::<App>();
    let game = match s.api.place_universe(place_id).await {
        Ok(Some(u)) => s.api.games(&[u]).await.ok().and_then(|g| g.into_iter().next()),
        _ => None,
    };
    let Some(g) = game else {
        notice(app, true, tr!("Couldn't read that game's numbers from Roblox."));
        return;
    };
    let line = |name: String| tr!("{game}: {playing} playing now, {visits} visits.", game = name, playing = g.playing, visits = g.visits);
    notice(app, false, line(g.name.clone()));
    crate::discord::notify(app, crate::discord::Event::Automation { text: line(format!("**{}**", crate::discord::escape(&g.name))) });
}

/// Today so far, in one line: clients running, playtime and crashes (a notice, and Discord).
fn report(app: &AppHandle) {
    let s = app.state::<App>();
    let t = clock();
    let today = i32::from(t.wYear) * 10_000 + i32::from(t.wMonth) * 100 + i32::from(t.wDay);
    let since_midnight = (i64::from(t.wHour) * 3600 + i64::from(t.wMinute) * 60 + i64::from(t.wSecond)) * 1000;
    let midnight = now_ms() - since_midnight;
    let running = s.tracker.list().iter().filter(|i| matches!(i.state, InstanceState::Starting | InstanceState::Joining | InstanceState::InGame)).count();
    let played: i64 = s.db.playtime_days().map(|d| d.iter().filter(|r| r.day == today).map(|r| r.ms).sum()).unwrap_or(0);
    let ends = s.db.crashes().map(|c| c.iter().filter(|x| x.at >= midnight).count()).unwrap_or(0);
    let text = tr!("Daily report: {running} clients running, {played} played today, {ends} crashes or disconnects today.", running = running, played = span(played), ends = ends);
    notice(app, false, text.clone());
    crate::discord::notify(app, crate::discord::Event::Automation { text });
}

/// Moves every client in a game to another server of it, one after another (`instance_move`: the
/// smallest other public server, else wherever Roblox puts it).
pub async fn hop_all(app: &AppHandle) {
    let s = app.state::<App>();
    if s.vault.is_locked() {
        notice(app, true, tr!("A schedule couldn't hop servers: VoidManager is locked."));
        return;
    }
    let clients: Vec<_> = s.tracker.list().into_iter().filter(|i| i.state == InstanceState::InGame).collect();
    let mut failed = 0;
    for i in &clients {
        let Some(place_id) = i.place_id else { continue };
        let target = LaunchTarget::Place { place_id, launch_data: None };
        if let Err(e) = crate::commands::instance_move(app.clone(), app.state::<App>(), i.id.clone(), target, None).await {
            log::info!("server hop of instance {}: {e}", i.id);
            failed += 1;
        }
    }
    if failed > 0 {
        notice(app, true, tr!("Server hop: {failed} of {total} clients couldn't move.", failed = failed, total = clients.len()));
    }
}

/// The command line, from a shortcut or a script (also sent to the VoidManager already running):
/// `--launch "<favourite>"`, `--close-all`, `--stop-all`, `--hop`. True when the args held one, so
/// the window stays as it is.
pub fn cli(app: &AppHandle, args: &[String]) -> bool {
    let mut handled = false;
    let mut it = args.iter();
    while let Some(a) = it.next() {
        match a.as_str() {
            "--launch" => {
                handled = true;
                let Some(name) = it.next() else { continue };
                let found = app.state::<App>().db.favourites().ok().and_then(|l| l.into_iter().find(|f| f.name.trim().eq_ignore_ascii_case(name.trim())));
                match found {
                    Some(f) => crate::tray::launch_favourite(app, f.id),
                    None => notice(app, true, tr!("No favourite is called \"{name}\".", name = name)),
                }
            }
            "--close-all" => {
                handled = true;
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    if let Err(e) = crate::commands::close_running(&app.state::<App>()).await {
                        notice(&app, true, tr!("Couldn't close the clients: {why}", why = e.message()));
                    }
                });
            }
            "--stop-all" => {
                handled = true;
                crate::tray::kill_all(app);
            }
            "--hop" => {
                handled = true;
                let app = app.clone();
                tauri::async_runtime::spawn(async move { hop_all(&app).await });
            }
            _ => {}
        }
    }
    handled
}

/// Where a user in a game is: their server when presence shows it, else their place, else only
/// that they are in a game (a user who hides it).
fn whereabouts(p: &UserPresence) -> Option<String> {
    (p.user_presence_type == IN_GAME).then(|| p.game_id.clone().or_else(|| p.place_id.map(|id| format!("place:{id}"))).unwrap_or_else(|| "in-game".into()))
}

#[derive(Default)]
struct Follower {
    /// Where each follow's user was last seen (by follow id); None: not in a game.
    seen: HashMap<String, Option<String>>,
    /// When each follow last sent accounts (Unix ms).
    sent: HashMap<String, i64>,
    asked: Option<Instant>,
}

impl Follower {
    async fn tick(&mut self, app: &AppHandle) {
        if self.asked.is_some_and(|t| t.elapsed() < FOLLOW_EVERY) {
            return;
        }
        let s = app.state::<App>();
        let follows: Vec<Follow> = match s.db.settings() {
            Ok(v) => v.follows.into_iter().filter(|f| f.enabled && (f.notify || !f.account_ids.is_empty())).collect(),
            Err(_) => return,
        };
        // A follow turned off and on again starts over: its user's game counts as new.
        self.seen.retain(|id, _| follows.iter().any(|f| &f.id == id));
        if follows.is_empty() || s.vault.is_locked() {
            return;
        }
        self.asked = Some(Instant::now());
        let Some((watcher, cookie)) = watcher(&s, &follows) else { return };
        let mut users: Vec<i64> = follows.iter().flat_map(|f| std::iter::once(f.user_id).chain(f.also.iter().map(|u| u.user_id))).collect();
        users.sort_unstable();
        users.dedup();
        let rows = match s.api.presence(watcher, &cookie, &users).await {
            Ok(r) => r,
            Err(e) => {
                log::info!("follows: presence failed: {e}");
                return;
            }
        };
        for f in follows {
            // A group follow: the player it follows now (where they are), else the first in a game.
            let where_of = |uid: i64| rows.iter().find(|p| p.user_id == uid).and_then(whereabouts);
            let before_at = self.seen.get(&f.id).cloned().flatten();
            let candidates: Vec<(i64, String)> = std::iter::once((f.user_id, f.username.clone())).chain(f.also.iter().map(|u| (u.user_id, u.username.clone()))).collect();
            let chosen = candidates
                .iter()
                .find(|(uid, _)| before_at.is_some() && where_of(*uid) == before_at)
                .or_else(|| candidates.iter().find(|(uid, _)| where_of(*uid).is_some()))
                .cloned()
                .unwrap_or((f.user_id, f.username.clone()));
            let f = Follow { user_id: chosen.0, username: chosen.1, ..f };
            let at = rows.iter().find(|p| p.user_id == f.user_id).and_then(whereabouts);
            let before = self.seen.insert(f.id.clone(), at.clone());
            let Some(at) = at else { continue };
            if before.as_ref().is_some_and(|b| b.as_deref() == Some(at.as_str())) {
                continue;
            }
            let row = rows.iter().find(|p| p.user_id == f.user_id);
            if f.notify {
                tell(app, &f.username, row.and_then(|p| p.last_location.as_deref()).filter(|g| !g.trim().is_empty()));
            }
            if f.account_ids.is_empty() {
                continue;
            }
            if self.sent.get(&f.id).is_some_and(|&t| now_ms() - t < FOLLOW_COOLDOWN_MS) {
                // Too soon after the last: looked at again next time.
                self.seen.insert(f.id.clone(), before.flatten());
                continue;
            }
            let job = row.and_then(|p| p.game_id.clone());
            match send(app, &f, job.as_deref()).await {
                Ok(true) => {
                    self.sent.insert(f.id.clone(), now_ms());
                }
                Ok(false) => {}
                Err(e) => {
                    // Tried again next time (a batch was running, a client wouldn't close).
                    self.seen.insert(f.id.clone(), before.flatten());
                    log::info!("follow {}: {e}", f.id);
                    notice(app, true, tr!("Couldn't follow {name} into their game: {why}", name = f.username, why = e.message()));
                }
            }
        }
    }
}

/// A followed player joined a game: a notice here, and on Discord when alerts are set up.
fn tell(app: &AppHandle, name: &str, game: Option<&str>) {
    let say = |name: &str| match game {
        Some(g) => tr!("{name} is playing {game}.", name = name, game = g),
        None => tr!("{name} joined a game.", name = name),
    };
    notice(app, false, say(name));
    let plain = match game {
        Some(g) => tr!("{name} is playing {game}.", name = format!("**{}**", crate::discord::escape(name)), game = crate::discord::escape(g)),
        None => say(&format!("**{}**", crate::discord::escape(name))),
    };
    crate::discord::notify(app, crate::discord::Event::Automation { text: plain });
}

/// Watches the games clients are in for an update (Roblox's `updated` time changing).
#[derive(Default)]
struct UpdateWatcher {
    /// Place id → universe id, asked once each.
    universes: HashMap<i64, i64>,
    /// Universe id → its `updated` when last checked.
    seen: HashMap<i64, String>,
    asked: Option<Instant>,
}

impl UpdateWatcher {
    async fn tick(&mut self, app: &AppHandle) {
        if self.asked.is_some_and(|t| t.elapsed() < UPDATES_EVERY) {
            return;
        }
        let s = app.state::<App>();
        let watch = s.db.settings().map(|v| v.update_watch).unwrap_or(UpdateWatch::Off);
        if watch == UpdateWatch::Off {
            return;
        }
        self.asked = Some(Instant::now());
        let clients: Vec<_> = s.tracker.list().into_iter().filter(|i| i.state == InstanceState::InGame).collect();
        let mut places: Vec<i64> = clients.iter().filter_map(|i| i.place_id).collect();
        places.sort_unstable();
        places.dedup();
        for p in &places {
            if !self.universes.contains_key(p)
                && let Ok(Some(u)) = s.api.place_universe(*p).await
            {
                self.universes.insert(*p, u);
            }
        }
        let mut universes: Vec<i64> = places.iter().filter_map(|p| self.universes.get(p).copied()).collect();
        universes.sort_unstable();
        universes.dedup();
        if universes.is_empty() {
            return;
        }
        let games = match s.api.games(&universes).await {
            Ok(g) => g,
            Err(e) => {
                log::info!("update watch: {e}");
                return;
            }
        };
        for g in games {
            let Some(updated) = g.updated.clone() else { continue };
            let before = self.seen.insert(g.universe_id, updated.clone());
            if before.is_none_or(|b| b == updated) {
                continue;
            }
            log::info!("game {} updated", g.universe_id);
            let text = tr!("{game} just updated.", game = g.name.clone());
            notice(app, false, text);
            crate::discord::notify(app, crate::discord::Event::Automation { text: tr!("{game} just updated.", game = format!("**{}**", crate::discord::escape(&g.name))) });
            if watch == UpdateWatch::Hop {
                for i in clients.iter().filter(|i| i.place_id.and_then(|p| self.universes.get(&p)) == Some(&g.universe_id)) {
                    let Some(place_id) = i.place_id else { continue };
                    let target = LaunchTarget::Place { place_id, launch_data: None };
                    if let Err(e) = crate::commands::instance_move(app.clone(), app.state::<App>(), i.id.clone(), target, None).await {
                        log::info!("update hop of instance {}: {e}", i.id);
                    }
                }
            }
        }
    }
}

/// The account that asks Roblox where the followed users are: one of the follows' own accounts
/// when it can (a friend sees more), else any account that is signed in.
fn watcher(s: &App, follows: &[Follow]) -> Option<(i64, crate::vault::Secret)> {
    let valid = |id: i64| s.db.account(id).is_ok_and(|a| a.status == AccountStatus::Valid);
    let mine = follows.iter().flat_map(|f| f.account_ids.iter().copied());
    let rest = s.db.accounts().ok()?.into_iter().map(|a| a.id);
    mine.chain(rest).filter(|&id| valid(id)).find_map(|id| crate::commands::stored_cookie(s, id).ok().map(|c| (id, c)))
}

/// Sends a follow's accounts after its user (in `job` when presence named it). Accounts already in
/// that server stay; ones playing elsewhere move when the follow says so. True when any went.
async fn send(app: &AppHandle, f: &Follow, job: Option<&str>) -> Result<bool> {
    let s = app.state::<App>();
    let live = |i: &crate::model::Instance| matches!(i.state, InstanceState::Starting | InstanceState::Joining | InstanceState::InGame);
    let clients: Vec<crate::model::Instance> = s.tracker.list().into_iter().filter(live).collect();
    let (mut ids, mut close) = (Vec::new(), Vec::new());
    for &id in &f.account_ids {
        if !s.db.account(id).is_ok_and(|a| a.status == AccountStatus::Valid) {
            continue;
        }
        let mine: Vec<&crate::model::Instance> = clients.iter().filter(|i| i.account_id == id).collect();
        if mine.is_empty() {
            ids.push(id);
        } else if job.is_some_and(|j| mine.iter().any(|i| i.job_id.as_deref().is_some_and(|k| k.eq_ignore_ascii_case(j)))) {
            // Already with them.
        } else if f.move_running {
            close.extend(mine.iter().map(|i| i.id.clone()));
            ids.push(id);
        }
    }
    if ids.is_empty() {
        return Ok(false);
    }
    if !close.is_empty() {
        crate::commands::close_instances(&s, &close).await?;
    }
    notice(app, false, tr!("Following {name} into their game.", name = f.username));
    let target = LaunchTarget::FollowUser { user_id: f.user_id };
    if !crate::tray::launch_ids(app, ids, target, None, SameServer::Off, None).await? {
        return Err(AppError::Invalid(tr!("Turn on multi-instance to launch several accounts.")));
    }
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(at_min: u16, days: u8) -> Schedule {
        Schedule { id: "a".into(), enabled: true, action: ScheduleAction::CloseAll, at_min, days, last_run: None, every_min: 0, skip_next: false, idle_min: 0, on_power: false }
    }
    const MON: u8 = 1;
    const TUE: u8 = 2;

    #[test]
    fn a_schedule_runs_at_its_time_on_its_days() {
        let s = at(9 * 60, 1 << MON);
        assert!(due(&s, LocalTime { weekday: MON, minute: 9 * 60 }, 0));
        assert!(due(&s, LocalTime { weekday: MON, minute: 9 * 60 + 2 }, 0), "a late tick still runs it");
        assert!(!due(&s, LocalTime { weekday: MON, minute: 9 * 60 + 3 }, 0), "too late: skipped");
        assert!(!due(&s, LocalTime { weekday: MON, minute: 9 * 60 - 1 }, 0), "not yet");
        assert!(!due(&s, LocalTime { weekday: TUE, minute: 9 * 60 }, 0), "not on its days");
        assert!(due(&at(9 * 60, 0), LocalTime { weekday: TUE, minute: 9 * 60 }, 0), "once: any day");
    }

    #[test]
    fn a_schedule_runs_once_per_time() {
        let mut s = at(600, 0);
        s.last_run = Some(1_000_000);
        let now = LocalTime { weekday: MON, minute: 601 };
        assert!(!due(&s, now, 1_000_000 + 60_000), "just ran");
        assert!(due(&s, now, 1_000_000 + 24 * 3_600_000), "ran yesterday");
        s.enabled = false;
        assert!(!due(&s, now, 1_000_000 + 24 * 3_600_000), "off");
    }

    #[test]
    fn a_schedule_just_before_midnight_runs_after_it_on_its_own_day() {
        let s = at(1439, 1 << MON);
        assert!(due(&s, LocalTime { weekday: TUE, minute: 1 }, 0), "Monday 23:59, seen on Tuesday 00:01");
        assert!(!due(&s, LocalTime { weekday: MON, minute: 1 }, 0), "Sunday's 23:59 isn't one of its days");
    }

    #[test]
    fn a_repeating_schedule_runs_every_n_minutes_from_its_time() {
        let s = Schedule { every_min: 30, ..at(9 * 60, 0) };
        let at_ = |m| LocalTime { weekday: MON, minute: m };
        assert!(!due(&s, at_(8 * 60 + 59), 0), "not before its start");
        assert!(due(&s, at_(9 * 60), 0), "first run at its start");
        let ran = Schedule { last_run: Some(1_000_000), ..s.clone() };
        assert!(!due(&ran, at_(9 * 60 + 10), 1_000_000 + 10 * 60_000), "10 min later: not yet");
        assert!(due(&ran, at_(9 * 60 + 30), 1_000_000 + 30 * 60_000), "30 min later");
        assert!(due(&ran, at_(23 * 60), 1_000_000 + 30 * 60_000 - 15_000), "a tick early still counts");
        let weekdays = Schedule { days: 1 << TUE, ..s };
        assert!(!due(&weekdays, at_(10 * 60), 0), "not on its days");
        assert!(checked_schedules(vec![Schedule { every_min: 2, ..at(0, 0) }], &[]).is_err(), "too often");
    }

    #[test]
    fn layouts_are_checked() {
        use crate::model::{SavedLayout, SavedWindow};
        let w = SavedWindow { account_id: 1, x: 0, y: 0, w: 800, h: 600 };
        let l = |name: &str| SavedLayout { name: name.into(), windows: vec![w] };
        assert_eq!(checked_layouts(vec![l("  Farm  ")]).unwrap()[0].name, "Farm");
        assert!(checked_layouts(vec![l("Farm"), l("farm")]).is_err(), "one name twice");
        assert!(checked_layouts(vec![l(" ")]).is_err(), "no name");
        assert!(checked_layouts(vec![SavedLayout { name: "x".into(), windows: vec![SavedWindow { w: 0, ..w }] }]).is_err());
    }

    #[test]
    fn spans_read_as_hours_and_minutes() {
        assert_eq!(span(42 * 60_000), "42m");
        assert_eq!(span(185 * 60_000), "3h 05m");
        assert_eq!(span(-5), "0m");
    }

    #[test]
    fn notes_are_kept_by_place_and_checked() {
        let mut m = std::collections::BTreeMap::new();
        m.insert(" 123 ".to_owned(), " code: FREE ".to_owned());
        m.insert("456".to_owned(), "   ".to_owned());
        let n = checked_notes(m).unwrap();
        assert_eq!(n.get("123").map(String::as_str), Some("code: FREE"));
        assert!(!n.contains_key("456"), "an empty note goes");
        let mut bad = std::collections::BTreeMap::new();
        bad.insert("abc".to_owned(), "x".to_owned());
        assert!(checked_notes(bad).is_err(), "not a place id");
    }

    #[test]
    fn checks_keep_when_a_schedule_last_ran() {
        let mut old = at(60, 0);
        old.last_run = Some(42);
        let mut new = at(120, 0);
        new.last_run = Some(7);
        assert_eq!(checked_schedules(vec![new.clone()], &[old]).unwrap()[0].last_run, Some(42), "never the page's");
        assert!(checked_schedules(vec![new.clone(), new.clone()], &[]).is_err(), "one id twice");
        assert!(checked_schedules(vec![at(1440, 0)], &[]).is_err());
        assert!(checked_schedules(vec![at(0, 128)], &[]).is_err());
    }

    #[test]
    fn checks_follows() {
        let f = Follow { id: "f".into(), enabled: true, user_id: 1, username: "  someone ".into(), account_ids: vec![1, 2], move_running: true, notify: false, also: vec![] };
        let u = |id: i64| crate::model::FollowUser { user_id: id, username: format!(" u{id} ") };
        assert_eq!(checked_follows(vec![Follow { also: vec![u(2), u(3)], ..f.clone() }]).unwrap()[0].also[0].username, "u2");
        assert!(checked_follows(vec![Follow { also: vec![u(2), u(2)], ..f.clone() }]).is_err(), "a player twice");
        assert!(checked_follows(vec![Follow { also: vec![u(1)], ..f.clone() }]).is_err(), "the first again");
        assert!(checked_follows(vec![Follow { also: (2..13).map(u).collect(), ..f.clone() }]).is_err(), "too many");
        assert_eq!(checked_follows(vec![f.clone()]).unwrap()[0].username, "someone");
        assert!(checked_follows(vec![Follow { account_ids: vec![1, 1], ..f.clone() }]).is_err(), "an account twice");
        assert!(checked_follows(vec![Follow { user_id: 0, ..f.clone() }]).is_err());
        assert!(checked_follows(vec![f.clone(), f]).is_err(), "one id twice");
    }

    #[test]
    fn whereabouts_go_by_the_most_precise() {
        let p = |t, place: Option<i64>, game: Option<&str>| UserPresence {
            user_id: 1,
            user_presence_type: t,
            last_location: None,
            place_id: place,
            root_place_id: None,
            game_id: game.map(str::to_owned),
            universe_id: None,
        };
        assert_eq!(whereabouts(&p(IN_GAME, Some(5), Some("job"))).as_deref(), Some("job"));
        assert_eq!(whereabouts(&p(IN_GAME, Some(5), None)).as_deref(), Some("place:5"));
        assert_eq!(whereabouts(&p(IN_GAME, None, None)).as_deref(), Some("in-game"));
        assert_eq!(whereabouts(&p(1, Some(5), Some("job"))), None, "online, not in a game");
    }
}
