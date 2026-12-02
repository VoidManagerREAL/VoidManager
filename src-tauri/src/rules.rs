//! Automation's rules: "when this happens, do that". Looked at on Automation's tick (every 15 s):
//! - `Crashes` / `Disconnects`: the recorded ends (`Db::crashes`) within its minutes, counting only
//!   ends after it last fired, so one burst fires it once.
//! - `FewerClients`: fewer clients running (starting, joining, in game) than its count; not while
//!   a launch or batch is under way, so a refill isn't stacked on one still arriving.
//! - `GroupShout`: the group's shout (`groups.roblox.com/v1/groups/{id}`, no cookie), read every
//!   `SHOUT_EVERY`; the first read only learns it, a later change fires.
//! A rule fires at most once per `RULE_COOLDOWN_MIN` (a shout: once per change). Firing records
//! `last_fired` in the settings first, then acts: tells you (a notice and Discord, as the follows'
//! alerts), launches a favourite (as the tray does) or closes every client.

use std::collections::HashMap;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, Manager};

use crate::App;
use crate::commands::{notice, now_ms};
use crate::error::{AppError, Result};
use crate::automation::LocalTime;
use crate::model::{CrashKind, InstanceState, Rule, RuleThen, RuleWhen};

pub const MAX_RULES: usize = 20;
pub const RULE_COOLDOWN_MIN: i64 = 10;
const SHOUT_EVERY: Duration = Duration::from_secs(300);
const MAX_ID: usize = 64;
const MAX_NAME: usize = 100;
/// The longest message a rule posts to Discord.
const MAX_TEXT: usize = 300;
/// The most of a shout an alert quotes.
const SHOUT_QUOTE: usize = 300;

/// The list the UI sends, checked. `last_fired` stays what VoidManager recorded (by id), whatever was sent.
pub fn checked_rules(mut list: Vec<Rule>, before: &[Rule]) -> Result<Vec<Rule>> {
    if list.len() > MAX_RULES {
        return Err(AppError::Invalid(tr!("There can be at most {max} rules.", max = MAX_RULES)));
    }
    for (i, r) in list.iter_mut().enumerate() {
        if r.id.is_empty() || r.id.len() > MAX_ID {
            return Err(AppError::Invalid("rule id".into()));
        }
        r.last_fired = before.iter().find(|b| b.id == r.id).and_then(|b| b.last_fired);
        let ok = match &mut r.when {
            RuleWhen::Crashes { count, minutes } | RuleWhen::Disconnects { count, minutes } => (1..=50).contains(count) && (1..=1440).contains(minutes),
            RuleWhen::FewerClients { count } => (1..=200).contains(count),
            RuleWhen::Away { minutes } => (1..=240).contains(minutes),
            RuleWhen::Power { .. } => true,
            RuleWhen::GroupShout { group_id, name } => {
                *name = name.trim().chars().take(MAX_NAME).collect();
                *group_id > 0
            }
            RuleWhen::Players { place_id, name, count, .. } => {
                *name = name.trim().chars().take(MAX_NAME).collect();
                *place_id > 0 && (1..=50_000_000).contains(count)
            }
        };
        if !ok {
            return Err(AppError::Invalid(tr!("Rule {n} has a number out of range.", n = i + 1)));
        }
        if let RuleThen::LaunchFavourite { favourite_id } = r.then
            && favourite_id <= 0
        {
            return Err(AppError::Invalid(tr!("Rule {n} has no favourite picked.", n = i + 1)));
        }
        if let RuleThen::Discord { text } = &mut r.then {
            *text = text.trim().chars().take(MAX_TEXT).collect();
            if text.is_empty() {
                return Err(AppError::Invalid(tr!("Rule {n} has no message to post.", n = i + 1)));
            }
        }
        if let RuleThen::Run { path, approved } = &mut r.then {
            *path = path.trim().trim_matches('"').to_string();
            if !runnable(path) {
                return Err(AppError::Invalid(tr!("Rule {n} needs a program: a full path to an .exe, .bat or .cmd file.", n = i + 1)));
            }
            // Approval stays only for the very path that was approved (never from what was sent).
            *approved = before.iter().find(|b| b.id == r.id).is_some_and(|b| matches!(&b.then, RuleThen::Run { path: p, approved: true } if p == path));
        }
        if r.days > 127 || r.from_min >= 1440 || r.to_min >= 1440 {
            return Err(AppError::Invalid(tr!("Rule {n} has a number out of range.", n = i + 1)));
        }
    }
    for (i, r) in list.iter().enumerate() {
        if let RuleThen::SetRule { rule_id, .. } = &r.then
            && (rule_id == &r.id || !list.iter().any(|o| &o.id == rule_id))
        {
            return Err(AppError::Invalid(tr!("Rule {n} switches a rule that isn't in the list.", n = i + 1)));
        }
    }
    let mut ids: Vec<&str> = list.iter().map(|r| r.id.as_str()).collect();
    ids.sort_unstable();
    if ids.windows(2).any(|w| w[0] == w[1]) {
        return Err(AppError::Invalid("rule ids repeat".into()));
    }
    Ok(list)
}

/// A program a rule may start: an absolute Windows path to an .exe, .bat or .cmd (pure).
pub fn runnable(path: &str) -> bool {
    let lower = path.to_ascii_lowercase();
    let absolute = lower.as_bytes().get(1..3) == Some(b":\\".as_slice()) || lower.starts_with("\\\\");
    absolute && !lower.contains("..") && [".exe", ".bat", ".cmd"].iter().any(|e| lower.ends_with(e)) && path.len() <= 260
}

/// What a tick knows: now, the recorded ends (kind, unix ms) and the clients running.
pub struct Now<'a> {
    pub ms: i64,
    pub ends: &'a [(CrashKind, i64)],
    pub live: usize,
    pub local: LocalTime,
}

/// Whether `r` may fire at `now` on this PC's clock: one of its days, inside its hours (pure).
pub fn in_window(r: &Rule, now: LocalTime) -> bool {
    let day = r.days == 0 || r.days & (1 << now.weekday) != 0;
    let (from, to, m) = (r.from_min, r.to_min, now.minute);
    let hours = from == to || if from < to { (from..to).contains(&m) } else { m >= from || m < to };
    day && hours
}

/// Whether `r` fires now (pure). Shouts are fired by `Rules::shouts`, never here.
pub fn wants(r: &Rule, now: &Now) -> bool {
    if !r.enabled || !in_window(r, now.local) || r.last_fired.is_some_and(|t| now.ms - t < RULE_COOLDOWN_MIN * 60_000) {
        return false;
    }
    let recent = |minutes: u16, kinds: &[CrashKind]| {
        let since = (now.ms - i64::from(minutes) * 60_000).max(r.last_fired.unwrap_or(i64::MIN));
        now.ends.iter().filter(|(k, at)| *at > since && kinds.contains(k)).count()
    };
    match &r.when {
        RuleWhen::Crashes { count, minutes } => recent(*minutes, &[CrashKind::Crash, CrashKind::Hang]) >= usize::from(*count),
        RuleWhen::Disconnects { count, minutes } => recent(*minutes, &[CrashKind::Disconnect]) >= usize::from(*count),
        RuleWhen::FewerClients { count } => now.live < usize::from(*count),
        // Fired on a change, by `Rules::edges`.
        RuleWhen::GroupShout { .. } | RuleWhen::Away { .. } | RuleWhen::Power { .. } | RuleWhen::Players { .. } => false,
    }
}

/// For a rule that fires on a change: whether its state is on now (`idle_ms`: no input that long;
/// `battery`: on battery). None for the other kinds (pure).
pub fn edge_state(r: &Rule, idle_ms: u32, battery: bool) -> Option<bool> {
    match r.when {
        RuleWhen::Away { minutes } => Some(idle_ms >= u32::from(minutes) * 60_000),
        RuleWhen::Power { battery: b } => Some(battery == b),
        _ => None,
    }
}

/// What happened, in words, for the notice and Discord.
fn why(r: &Rule) -> String {
    match &r.when {
        RuleWhen::Crashes { count, minutes } => tr!("A rule fired: clients crashed {count} times within {minutes} minutes.", count = count, minutes = minutes),
        RuleWhen::Disconnects { count, minutes } => {
            tr!("A rule fired: clients were disconnected {count} times within {minutes} minutes.", count = count, minutes = minutes)
        }
        RuleWhen::FewerClients { count } => tr!("A rule fired: fewer than {count} clients were running.", count = count),
        RuleWhen::GroupShout { name, .. } => tr!("{group} posted a new shout.", group = name),
        RuleWhen::Away { minutes } => tr!("A rule fired: no input on this PC for {minutes} minutes.", minutes = minutes),
        RuleWhen::Power { battery: true } => tr!("A rule fired: the PC is on battery."),
        RuleWhen::Power { battery: false } => tr!("A rule fired: the PC is plugged in."),
        RuleWhen::Players { name, above: true, count, .. } => tr!("{game} went over {count} players.", game = name, count = count),
        RuleWhen::Players { name, above: false, count, .. } => tr!("{game} went under {count} players.", game = name, count = count),
    }
}

#[derive(Default)]
pub struct Rules {
    /// Group id → its shout as last read (when it changed, and its text).
    shouts: HashMap<i64, String>,
    asked: Option<Instant>,
    /// Rule id → its state at the last tick, for the rules that fire on a change.
    edges: HashMap<String, bool>,
    /// Player-count rules: place → universe, rule id → whether it was past its count, and when read.
    universes: HashMap<i64, i64>,
    counts: HashMap<String, bool>,
    counted: Option<Instant>,
}

impl Rules {
    pub async fn tick(&mut self, app: &AppHandle) {
        let s = app.state::<App>();
        let Ok(v) = s.db.settings() else { return };
        if !v.rules.iter().any(|r| r.enabled) {
            return;
        }
        let ends: Vec<(CrashKind, i64)> = s.db.crashes().map(|c| c.into_iter().map(|c| (c.kind, c.at)).collect()).unwrap_or_default();
        let live = s.tracker.list().iter().filter(|i| matches!(i.state, InstanceState::Starting | InstanceState::Joining | InstanceState::InGame)).count();
        let now = Now { ms: now_ms(), ends: &ends, live, local: crate::automation::local_now() };
        let busy = s.bulk.any_busy();
        for r in v.rules.iter().filter(|r| wants(r, &now)) {
            // A refill waits for a launch under way to land first.
            if matches!(r.when, RuleWhen::FewerClients { .. }) && busy {
                continue;
            }
            fire(app, r, why(r), true).await;
        }
        self.edges(app, &v.rules, now.local).await;
        self.shouts(app, &v.rules).await;
        self.players(app, &v.rules).await;
    }

    /// Reads the watched games' player counts (every `SHOUT_EVERY`) and fires the rules whose
    /// count was just crossed. The first read only learns where it stands.
    async fn players(&mut self, app: &AppHandle, rules: &[Rule]) {
        if self.counted.is_some_and(|t| t.elapsed() < SHOUT_EVERY) {
            return;
        }
        let local = crate::automation::local_now();
        let watched: Vec<&Rule> = rules.iter().filter(|r| r.enabled && in_window(r, local) && matches!(r.when, RuleWhen::Players { .. })).collect();
        if watched.is_empty() {
            self.counts.clear();
            return;
        }
        self.counted = Some(Instant::now());
        let s = app.state::<App>();
        for r in watched {
            let RuleWhen::Players { place_id, above, count, .. } = r.when else { continue };
            let universe = match self.universes.get(&place_id) {
                Some(&u) => u,
                None => match s.api.place_universe(place_id).await {
                    Ok(Some(u)) => {
                        self.universes.insert(place_id, u);
                        u
                    }
                    _ => continue,
                },
            };
            let Ok(games) = s.api.games(&[universe]).await else { continue };
            let Some(g) = games.first() else { continue };
            let past = if above { g.playing > i64::from(count) } else { g.playing < i64::from(count) };
            let before = self.counts.insert(r.id.clone(), past);
            if past && before == Some(false) {
                fire(app, r, format!("{} ({})", why(r), g.playing), true).await;
            }
        }
        self.counts.retain(|id, _| rules.iter().any(|r| &r.id == id));
    }

    /// Fires the rules that fire on a change (away, power) whose state just turned on. The first
    /// look at one only learns its state: VoidManager starting on battery fires nothing.
    async fn edges(&mut self, app: &AppHandle, rules: &[Rule], local: LocalTime) {
        if !rules.iter().any(|r| r.enabled && matches!(r.when, RuleWhen::Away { .. } | RuleWhen::Power { .. })) {
            self.edges.clear();
            return;
        }
        let idle = crate::instances::afk::idle_ms();
        let battery = !crate::automation::plugged_in();
        for r in rules.iter().filter(|r| r.enabled) {
            let Some(on) = edge_state(r, idle, battery) else { continue };
            let before = self.edges.insert(r.id.clone(), on);
            if on && before == Some(false) && in_window(r, local) {
                fire(app, r, why(r), true).await;
            }
        }
        self.edges.retain(|id, _| rules.iter().any(|r| r.enabled && &r.id == id));
    }

    /// Reads the watched groups' shouts (every `SHOUT_EVERY`) and fires the rules of those that changed.
    async fn shouts(&mut self, app: &AppHandle, rules: &[Rule]) {
        if self.asked.is_some_and(|t| t.elapsed() < SHOUT_EVERY) {
            return;
        }
        let local = crate::automation::local_now();
        let watched: Vec<&Rule> = rules.iter().filter(|r| r.enabled && in_window(r, local) && matches!(r.when, RuleWhen::GroupShout { .. })).collect();
        if watched.is_empty() {
            return;
        }
        self.asked = Some(Instant::now());
        let s = app.state::<App>();
        let mut groups: Vec<i64> = watched.iter().filter_map(|r| if let RuleWhen::GroupShout { group_id, .. } = r.when { Some(group_id) } else { None }).collect();
        groups.sort_unstable();
        groups.dedup();
        for g in groups {
            let shout = match s.api.group_shout(g).await {
                Ok(x) => x,
                Err(e) => {
                    log::info!("shout watch: group {g}: {e}");
                    continue;
                }
            };
            let Some(shout) = shout else { continue };
            let key = format!("{}\u{1f}{}", shout.updated, shout.body);
            let before = self.shouts.insert(g, key.clone());
            if before.is_none_or(|b| b == key) || shout.body.trim().is_empty() {
                continue;
            }
            for r in watched.iter().filter(|r| matches!(r.when, RuleWhen::GroupShout { group_id, .. } if group_id == g)) {
                let quote: String = shout.body.chars().take(SHOUT_QUOTE).collect();
                let by = if shout.poster.is_empty() { String::new() } else { format!(" ({})", shout.poster) };
                fire(app, r, format!("{}{by} “{quote}”", why(r)), true).await;
            }
        }
    }
}

/// Starts `path` on its own, in its own folder (a .bat or .cmd through cmd.exe).
fn run_program(path: &str) -> std::io::Result<()> {
    let p = std::path::Path::new(path);
    let lower = path.to_ascii_lowercase();
    let mut cmd = if lower.ends_with(".exe") {
        std::process::Command::new(p)
    } else {
        let mut c = std::process::Command::new("cmd.exe");
        c.arg("/C").arg(p);
        c
    };
    if let Some(dir) = p.parent() {
        cmd.current_dir(dir);
    }
    cmd.spawn().map(|_| ())
}

/// Approves `id`'s program after asking on this PC (a native Windows dialog, which no remote can
/// answer). True when approved.
pub async fn approve_run(app: &AppHandle, id: &str) -> Result<bool> {
    use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
    let s = app.state::<App>();
    let path = match s.db.settings()?.rules.iter().find(|r| r.id == id).map(|r| r.then.clone()) {
        Some(RuleThen::Run { path, .. }) => path,
        _ => return Err(AppError::NotFound),
    };
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .message(tr!("Let this rule start {path} whenever it fires? Only approve a program you trust.", path = path))
        .title(tr!("Approve a program"))
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom(tr!("Approve"), tr!("Cancel")))
        .show(move |ok| {
            let _ = tx.send(ok);
        });
    if !rx.await.unwrap_or(false) {
        return Ok(false);
    }
    let _change = s.db.settings_change();
    let mut v = s.db.settings()?;
    let Some(r) = v.rules.iter_mut().find(|r| r.id == id) else { return Err(AppError::NotFound) };
    // Still the path that was asked about.
    match &mut r.then {
        RuleThen::Run { path: p, approved } if *p == path => *approved = true,
        _ => return Ok(false),
    }
    s.db.save_settings(&v)?;
    let _ = app.emit("settings://changed", ());
    crate::commands::audit(&s, "rule.approved", &path);
    Ok(true)
}

/// Runs `id`'s action now, as a test: tells you it's a test and doesn't record it as fired.
pub async fn test(app: &AppHandle, id: &str) -> Result<()> {
    let s = app.state::<App>();
    let v = s.db.settings()?;
    let r = v.rules.iter().find(|r| r.id == id).ok_or(AppError::NotFound)?;
    // Bound first: tr!'s arguments must not live across the await.
    let text = tr!("Test: {why}", why = why(r));
    fire(app, r, text, false).await;
    Ok(())
}

/// Records that `r` fired (`record`), then tells you and does what it says.
async fn fire(app: &AppHandle, r: &Rule, text: String, record: bool) {
    let s = app.state::<App>();
    if record {
        let _change = s.db.settings_change();
        let Ok(mut v) = s.db.settings() else { return };
        let Some(x) = v.rules.iter_mut().find(|x| x.id == r.id) else { return };
        x.last_fired = Some(now_ms());
        // Not recorded, not done: it would fire again on every tick.
        if let Err(e) = s.db.save_settings(&v) {
            log::warn!("rule {} not run, could not record it: {e}", r.id);
            return;
        }
    }
    let _ = app.emit("settings://changed", ());
    log::info!("rule {} fires: {:?}", r.id, r.then);
    notice(app, false, text.clone());
    crate::commands::audit(&s, "rule.fired", &text);
    // A Discord rule posts its own words instead of VoidManager's line.
    let post = match &r.then {
        RuleThen::Discord { text: own } => crate::discord::escape(own),
        _ => crate::discord::escape(&text),
    };
    crate::discord::notify(app, crate::discord::Event::Automation { text: post });
    match r.then {
        RuleThen::Notify | RuleThen::Discord { .. } => {}
        RuleThen::LaunchFavourite { favourite_id } => {
            if s.vault.is_locked() {
                notice(app, true, tr!("A rule couldn't launch its favourite: VoidManager is locked."));
            } else {
                crate::tray::launch_favourite(app, favourite_id);
            }
        }
        RuleThen::SetRule { ref rule_id, enabled } => {
            let _change = s.db.settings_change();
            if let Ok(mut v) = s.db.settings()
                && let Some(x) = v.rules.iter_mut().find(|x| &x.id == rule_id)
            {
                x.enabled = enabled;
                if let Err(e) = s.db.save_settings(&v) {
                    log::warn!("rule {}: could not switch rule {rule_id}: {e}", r.id);
                }
            }
            let _ = app.emit("settings://changed", ());
        }
        RuleThen::Run { ref path, approved } => {
            if !approved {
                notice(app, true, tr!("A rule wants to start {path}, which isn't approved yet. Approve it in Automation.", path = path));
            } else if let Err(e) = run_program(path) {
                notice(app, true, tr!("A rule couldn't start {path}: {why}", path = path, why = e));
            }
        }
        RuleThen::CloseAll => {
            if let Err(e) = crate::commands::close_running(&s).await {
                notice(app, true, tr!("Couldn't close the clients: {why}", why = e.message()));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rule(when: RuleWhen, last_fired: Option<i64>) -> Rule {
        Rule { id: "r".into(), enabled: true, when, then: RuleThen::Notify, last_fired, days: 0, from_min: 0, to_min: 0 }
    }
    const MIN: i64 = 60_000;
    /// A Wednesday at noon.
    const NOON: LocalTime = LocalTime { weekday: 3, minute: 720 };

    #[test]
    fn windows_of_days_and_hours() {
        let mut r = rule(RuleWhen::FewerClients { count: 4 }, None);
        assert!(in_window(&r, NOON), "no window: always");
        r.days = 1 << 6; // Saturdays only
        assert!(!in_window(&r, NOON));
        r.days = 1 << 3;
        assert!(in_window(&r, NOON));
        // 21:00 to 02:00, across midnight.
        (r.from_min, r.to_min) = (21 * 60, 2 * 60);
        assert!(!in_window(&r, NOON));
        assert!(in_window(&r, LocalTime { weekday: 3, minute: 23 * 60 }));
        assert!(in_window(&r, LocalTime { weekday: 3, minute: 60 }));
        assert!(!in_window(&r, LocalTime { weekday: 3, minute: 2 * 60 }), "the end is outside");
        // 09:00 to 17:00.
        (r.from_min, r.to_min) = (9 * 60, 17 * 60);
        assert!(in_window(&r, NOON));
        let at = Now { ms: 100 * MIN, ends: &[], live: 3, local: LocalTime { weekday: 3, minute: 18 * 60 } };
        assert!(!wants(&r, &at), "outside its hours");
    }

    #[test]
    fn crash_rule_counts_recent_ends_since_it_fired() {
        let now = 1_000 * MIN;
        let ends = [(CrashKind::Crash, now - 2 * MIN), (CrashKind::Hang, now - 4 * MIN), (CrashKind::Crash, now - 30 * MIN), (CrashKind::Disconnect, now - MIN)];
        let at = Now { ms: now, ends: &ends, live: 3, local: NOON };
        assert!(wants(&rule(RuleWhen::Crashes { count: 2, minutes: 10 }, None), &at));
        assert!(!wants(&rule(RuleWhen::Crashes { count: 3, minutes: 10 }, None), &at));
        assert!(wants(&rule(RuleWhen::Crashes { count: 3, minutes: 60 }, None), &at));
        // Fired 11 min ago: the crashes since then count, the older one doesn't.
        assert!(!wants(&rule(RuleWhen::Crashes { count: 3, minutes: 60 }, Some(now - 11 * MIN)), &at));
        assert!(wants(&rule(RuleWhen::Crashes { count: 2, minutes: 60 }, Some(now - 11 * MIN)), &at));
        // Within the cooldown: never.
        assert!(!wants(&rule(RuleWhen::Crashes { count: 1, minutes: 60 }, Some(now - 5 * MIN)), &at));
        assert!(wants(&rule(RuleWhen::Disconnects { count: 1, minutes: 5 }, None), &at));
    }

    #[test]
    fn programs_and_edges() {
        assert!(runnable("C:\\Tools\\restart.bat"));
        assert!(runnable("D:\\Games\\obs64.EXE"));
        assert!(!runnable("restart.bat"), "relative");
        assert!(!runnable("C:\\Tools\\..\\x.exe"));
        assert!(!runnable("C:\\Tools\\script.ps1"));
        let away = rule(RuleWhen::Away { minutes: 10 }, None);
        assert_eq!(edge_state(&away, 9 * 60_000, false), Some(false));
        assert_eq!(edge_state(&away, 10 * 60_000, false), Some(true));
        let unplug = rule(RuleWhen::Power { battery: true }, None);
        assert_eq!(edge_state(&unplug, 0, true), Some(true));
        assert_eq!(edge_state(&unplug, 0, false), Some(false));
        assert_eq!(edge_state(&rule(RuleWhen::FewerClients { count: 1 }, None), 0, true), None);
        assert!(!wants(&away, &Now { ms: 0, ends: &[], live: 0, local: NOON }), "edges never fire from wants");
    }

    #[test]
    fn fewer_clients_and_off() {
        let at = Now { ms: 100 * MIN, ends: &[], live: 3, local: NOON };
        assert!(wants(&rule(RuleWhen::FewerClients { count: 4 }, None), &at));
        assert!(!wants(&rule(RuleWhen::FewerClients { count: 3 }, None), &at));
        let mut off = rule(RuleWhen::FewerClients { count: 9 }, None);
        off.enabled = false;
        assert!(!wants(&off, &at));
        assert!(!wants(&rule(RuleWhen::GroupShout { group_id: 1, name: "G".into() }, None), &at));
    }
}
