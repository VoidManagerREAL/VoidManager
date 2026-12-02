//! Roblox's cache cleaner: the files Roblox keeps between sessions and rebuilds by itself
//! (downloaded assets and sounds in %TEMP%\Roblox, the content store in
//! %LOCALAPPDATA%\Roblox\rbx-storage and leftover installers in its Downloads). Files a running
//! client holds open are skipped, so it is safe with clients running; most is freed with none.

use std::path::{Path, PathBuf};

/// The folders cleaned, those that exist.
fn folders() -> Vec<PathBuf> {
    let mut out = vec![std::env::temp_dir().join("Roblox")];
    if let Some(local) = std::env::var_os("LOCALAPPDATA").map(PathBuf::from) {
        out.push(local.join("Roblox").join("rbx-storage"));
        out.push(local.join("Roblox").join("Downloads"));
    }
    out.into_iter().filter(|p| p.is_dir()).collect()
}

/// Files and bytes under `dir` (pure walk, links not followed).
fn measure(dir: &Path, total: &mut (u64, u32)) {
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let Ok(m) = e.metadata() else { continue };
        if m.is_dir() {
            measure(&e.path(), total);
        } else if m.is_file() {
            total.0 += m.len();
            total.1 += 1;
        }
    }
}

/// Deletes what it can under `dir` (the folder itself stays); bytes and files freed.
fn sweep(dir: &Path, freed: &mut (u64, u32)) {
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let Ok(m) = std::fs::symlink_metadata(e.path()) else { continue };
        let p = e.path();
        if m.is_dir() {
            sweep(&p, freed);
            let _ = std::fs::remove_dir(&p);
        } else if std::fs::remove_file(&p).is_ok() {
            freed.0 += m.len();
            freed.1 += 1;
        }
    }
}

/// How big Roblox's cache is: (bytes, files).
pub fn size() -> (u64, u32) {
    let mut t = (0, 0);
    for d in folders() {
        measure(&d, &mut t);
    }
    t
}

/// Cleans Roblox's cache: (bytes, files) freed.
pub fn clean() -> (u64, u32) {
    let mut t = (0, 0);
    for d in folders() {
        sweep(&d, &mut t);
    }
    log::info!("Roblox cache cleaned: {} files, {} bytes", t.1, t.0);
    t
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sweeps_files_and_keeps_the_folder() {
        let dir = std::env::temp_dir().join(format!("vm-cache-test-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("a/b")).unwrap();
        std::fs::write(dir.join("one"), b"12345").unwrap();
        std::fs::write(dir.join("a/b/two"), b"123").unwrap();
        let mut seen = (0, 0);
        measure(&dir, &mut seen);
        assert_eq!(seen, (8, 2));
        let mut freed = (0, 0);
        sweep(&dir, &mut freed);
        assert_eq!(freed, (8, 2));
        assert!(dir.is_dir());
        assert!(!dir.join("a").exists());
        let _ = std::fs::remove_dir(&dir);
    }
}
