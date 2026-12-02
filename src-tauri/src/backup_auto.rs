//! Automatic backups: the same `.voidmanager` file as Settings › Data › Export, written to a folder every
//! few days while the vault is open, with only the newest `keep` of them left there.
//!
//! The backup password is kept in the encrypted database, sealed with the vault key (like the
//! Discord webhook), so a backup can only be made while the vault is open, as with every cookie.
//! Setting them up asks the same "confirm it's you" as an export.

use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::App;
use crate::commands::{audit, now_ms};
use crate::error::{AppError, Result};
use crate::model::AutoBackupStatus;
use crate::vault::Secret;

/// Settings-table rows: the schedule and last result (JSON), and the sealed password (hex).
const CONFIG: &str = "auto_backup";
const KEY: &str = "auto_backup_key";
const AAD: &[u8] = b"voidmanager.auto-backup.password";
/// Every automatic backup's file name starts with this; only those are ever deleted.
pub const PREFIX: &str = "VoidManager-auto-";
const EXT: &str = "voidmanager";
const DAY: i64 = 86_400_000;
pub const MIN_PASSWORD: usize = 12;
pub const MAX_KEEP: u32 = 50;
pub const MAX_EVERY_DAYS: u32 = 30;
/// After a failed try, the next waits this long (unless asked for with Back up now).
const RETRY_MS: i64 = 6 * 3_600_000;

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
struct Stored {
    every_days: u32,
    keep: u32,
    folder: Option<String>,
    last_at: Option<i64>,
    last_count: u32,
    last_error: Option<String>,
    last_try: Option<i64>,
}

fn stored(s: &App) -> Stored {
    s.db.setting_value(CONFIG).ok().flatten().and_then(|j| serde_json::from_str(&j).ok()).unwrap_or_default()
}

fn save(s: &App, st: &Stored) -> Result<()> {
    let json = serde_json::to_string(st).map_err(|e| AppError::Internal(e.to_string()))?;
    s.db.set_setting_value(CONFIG, Some(&json))
}

fn folder_of(s: &App, st: &Stored) -> PathBuf {
    st.folder.as_deref().map(PathBuf::from).unwrap_or_else(|| s.data_dir.join("backups"))
}

/// When the next backup is due (pure): right away if none was made yet, else `every_days` after
/// the last one, and never before `RETRY_MS` after a failed try.
fn next_at(st: &Stored) -> Option<i64> {
    if st.every_days == 0 {
        return None;
    }
    let due = st.last_at.map_or(0, |t| t + st.every_days as i64 * DAY);
    let retry = match (st.last_error.is_some(), st.last_try) {
        (true, Some(t)) => t + RETRY_MS,
        _ => 0,
    };
    Some(due.max(retry))
}

pub fn status(s: &App) -> Result<AutoBackupStatus> {
    let st = stored(s);
    Ok(AutoBackupStatus {
        every_days: st.every_days,
        keep: st.keep.clamp(1, MAX_KEEP),
        folder: folder_of(s, &st).display().to_string(),
        default_folder: st.folder.is_none(),
        has_password: s.db.setting_value(KEY)?.is_some(),
        last_at: st.last_at,
        last_count: st.last_count,
        last_error: st.last_error.clone(),
        next_at: next_at(&st),
    })
}

/// Sets the schedule (`every_days` 0 turns it off and forgets the password). `password`: a new
/// backup password (at least `MIN_PASSWORD` characters), needed the first time. `folder` None: the
/// default one. The caller has confirmed it's the user.
pub fn configure(s: &App, every_days: u32, keep: u32, folder: Option<String>, password: Option<Secret>) -> Result<()> {
    let mut st = stored(s);
    if every_days == 0 {
        st.every_days = 0;
        st.last_error = None;
        s.db.set_setting_value(KEY, None)?;
        return save(s, &st);
    }
    if every_days > MAX_EVERY_DAYS || !(1..=MAX_KEEP).contains(&keep) {
        return Err(AppError::Invalid(tr!("Back up every 1 to {days} days and keep 1 to {keep} backups.", days = MAX_EVERY_DAYS, keep = MAX_KEEP)));
    }
    let folder = folder.map(|f| f.trim().to_owned()).filter(|f| !f.is_empty());
    if let Some(f) = &folder {
        if !Path::new(f).is_absolute() || f.chars().count() > 260 {
            return Err(AppError::Invalid(tr!("Pick a folder for the backups.")));
        }
    }
    match password {
        Some(pw) => {
            if pw.expose().chars().count() < MIN_PASSWORD {
                return Err(AppError::Invalid(tr!("Use at least {min} characters for the backup password.", min = MIN_PASSWORD)));
            }
            let blob = s.vault.encrypt(AAD, pw.expose().as_bytes())?;
            s.db.set_setting_value(KEY, Some(&crate::discord::hex(&blob)))?;
        }
        None if s.db.setting_value(KEY)?.is_none() => {
            return Err(AppError::Invalid(tr!("Choose a password for the automatic backups.")));
        }
        None => {}
    }
    if st.folder != folder {
        // Another folder starts a new series: the first backup goes there right away.
        st.last_at = None;
    }
    st.every_days = every_days;
    st.keep = keep;
    st.folder = folder;
    st.last_error = None;
    save(s, &st)
}

fn password(s: &App) -> Result<Secret> {
    let hex = s.db.setting_value(KEY)?.ok_or_else(|| AppError::Invalid(tr!("Choose a password for the automatic backups.")))?;
    let blob = crate::discord::unhex(&hex).ok_or(AppError::Crypto)?;
    s.vault.decrypt_secret(AAD, &blob)
}

/// The stored password sealed under `new_key` instead (the vault key changes when a master
/// password is first set). None when there is none.
pub fn reencrypt_password(s: &App, new_key: &[u8; 32]) -> Result<Option<String>> {
    let Some(hex) = s.db.setting_value(KEY)? else { return Ok(None) };
    let blob = crate::discord::unhex(&hex).ok_or(AppError::Crypto)?;
    Ok(Some(crate::discord::hex(&s.vault.reencrypt_with_key(new_key, AAD, &blob)?)))
}

/// Stores a re-sealed password (`reencrypt_password`) once the new key is in use.
pub fn store_reencrypted(s: &App, hex: Option<String>) {
    if let Some(hex) = hex
        && let Err(e) = s.db.set_setting_value(KEY, Some(&hex))
    {
        log::warn!("automatic backups: password not re-sealed ({e}); they need setting up again");
    }
}

/// `YYYY-MM-DD_HHMM` in UTC for Unix ms (pure; names sort in time order).
pub fn stamp(ms: i64) -> String {
    let secs = ms.div_euclid(1000);
    let (days, rest) = (secs.div_euclid(86_400), secs.rem_euclid(86_400));
    // Howard Hinnant's days-to-civil.
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!("{y:04}-{m:02}-{d:02}_{:02}{:02}", rest / 3600, rest % 3600 / 60)
}

/// The automatic backups in `dir`, newest first (by name).
fn listed(dir: &Path) -> Vec<PathBuf> {
    let mut files: Vec<PathBuf> = std::fs::read_dir(dir)
        .map(|d| {
            d.filter_map(|e| e.ok())
                .map(|e| e.path())
                .filter(|p| p.is_file() && p.extension().is_some_and(|x| x.eq_ignore_ascii_case(EXT)) && p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with(PREFIX)))
                .collect()
        })
        .unwrap_or_default();
    files.sort_by(|a, b| b.file_name().cmp(&a.file_name()));
    files
}

/// Deletes all but the newest `keep` automatic backups in `dir`; how many went. Other files are
/// never touched.
pub fn prune(dir: &Path, keep: u32) -> u32 {
    let mut gone = 0;
    for old in listed(dir).into_iter().skip(keep as usize) {
        match std::fs::remove_file(&old) {
            Ok(()) => gone += 1,
            Err(e) => log::warn!("automatic backups: could not delete an old one: {e}"),
        }
    }
    gone
}

/// Writes one automatic backup now (blocking: the key derivation takes a moment); how many
/// accounts it holds. The result, good or bad, is stored for Settings and the activity log.
pub fn run(app: &AppHandle) -> Result<u32> {
    let s = app.state::<App>();
    let mut st = stored(&s);
    st.last_try = Some(now_ms());
    let done = write_one(&s, &st);
    match &done {
        Ok(count) => {
            st.last_at = st.last_try;
            st.last_count = *count;
            st.last_error = None;
            audit(&s, "backup.auto", &count.to_string());
        }
        // Locked: nothing to report, it runs once the vault is open.
        Err(AppError::Locked) => {}
        Err(e) => {
            log::warn!("automatic backup failed: {e}");
            let first = st.last_error.is_none();
            st.last_error = Some(e.to_string());
            audit(&s, "backup.autoFailed", &e.to_string());
            if first {
                crate::commands::notice(app, true, tr!("Automatic backup failed: {e}", e = e.to_string()));
            }
        }
    }
    if let Err(e) = save(&s, &st) {
        log::warn!("automatic backups: state not saved: {e}");
    }
    done
}

fn write_one(s: &App, st: &Stored) -> Result<u32> {
    if s.vault.is_locked() {
        return Err(AppError::Locked);
    }
    let pw = password(s)?;
    let (payload, count) = crate::commands::backup_payload(s)?;
    let dir = folder_of(s, st);
    std::fs::create_dir_all(&dir).map_err(|e| {
        log::warn!("automatic backups: folder not made: {e}");
        AppError::Invalid(tr!("VoidManager couldn't open the backup folder {path}.", path = dir.display().to_string()))
    })?;
    let base = format!("{PREFIX}{}", stamp(now_ms()));
    let mut path = dir.join(format!("{base}.{EXT}"));
    for n in 2..100 {
        if !path.exists() {
            break;
        }
        path = dir.join(format!("{base}-{n}.{EXT}"));
    }
    crate::vault::backup::write(&path, pw.expose(), &payload)?;
    prune(&dir, st.keep.clamp(1, MAX_KEEP));
    Ok(count)
}

/// Checks every 10 minutes (the first a few minutes after start) whether a backup is due, and
/// writes it if the vault is open.
pub fn spawn(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(180)).await;
        loop {
            let s = app.state::<App>();
            let due = next_at(&stored(&s)).is_some_and(|t| now_ms() >= t) && !s.vault.is_locked();
            if due {
                let handle = app.clone();
                let _ = tauri::async_runtime::spawn_blocking(move || run(&handle)).await;
            }
            tokio::time::sleep(Duration::from_secs(600)).await;
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stamps() {
        assert_eq!(stamp(0), "1970-01-01_0000");
        assert_eq!(stamp(951_782_400_000), "2000-02-29_0000");
        assert_eq!(stamp(1795857300000), "2026-11-28_0915");
    }

    #[test]
    fn due() {
        let mut st = Stored { every_days: 0, ..Default::default() };
        assert_eq!(next_at(&st), None);
        st.every_days = 3;
        assert_eq!(next_at(&st), Some(0));
        st.last_at = Some(10 * DAY);
        assert_eq!(next_at(&st), Some(13 * DAY));
        st.last_error = Some("x".into());
        st.last_try = Some(13 * DAY);
        assert_eq!(next_at(&st), Some(13 * DAY + RETRY_MS));
    }

    #[test]
    fn prunes_only_its_own() {
        let dir = std::env::temp_dir().join(format!("voidmanager-prune-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        for n in ["VoidManager-auto-2026-01-01_0000.voidmanager", "VoidManager-auto-2026-01-02_0000.voidmanager", "VoidManager-auto-2026-01-03_0000.voidmanager", "mine.voidmanager", "VoidManager-auto-notes.txt"] {
            std::fs::write(dir.join(n), b"x").unwrap();
        }
        assert_eq!(prune(&dir, 2), 1);
        assert!(!dir.join("VoidManager-auto-2026-01-01_0000.voidmanager").exists());
        assert!(dir.join("VoidManager-auto-2026-01-03_0000.voidmanager").exists());
        assert!(dir.join("mine.voidmanager").exists() && dir.join("VoidManager-auto-notes.txt").exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
