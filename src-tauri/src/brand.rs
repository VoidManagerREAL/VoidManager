//! Every address VoidManager itself reaches beyond Roblox, in one place.
//!
//! Each one is set when VoidManager is built, from an environment variable of the same name
//! (`.github/workflows/release.yml` sets `VOIDMANAGER_GITHUB_REPO` to the repository it runs in). An
//! empty value switches that service off: nothing is ever sent to an address VoidManager doesn't own.
//!
//! | Variable                 | What it turns on                                              |
//! |--------------------------|---------------------------------------------------------------|
//! | `VOIDMANAGER_GITLAB_PROJECT`   | `group/name` on gitlab.com: update checks and releases in News |
//! |                          | (used instead of `VOIDMANAGER_GITHUB_REPO` when both are set)         |
//! | `VOIDMANAGER_GITHUB_REPO`      | `owner/name`: update checks and VoidManager's releases in News       |
//! | `VOIDMANAGER_DISCORD_INVITE`   | The Discord button in the app menu and in rich presence       |
//! | `VOIDMANAGER_DISCORD_APP_ID`   | Discord rich presence (an application id from the dev portal) |
//! | `VOIDMANAGER_ONLINE_URL`       | The online counter (`server/online-counter`, deployed by you) |
//! | `VOIDMANAGER_REMOTE_WEB`       | The Remote dashboard's address (`web/remote`, hosted by you)  |
//! | `VOIDMANAGER_REMOTE_RELAY`     | The default Remote relay (`server/remote-relay`, by you)      |
//! | `VOIDMANAGER_EXTRAS_URL`       | A JSON file naming a sponsor and supporters (see `news.rs`)   |

/// `option_env!` with "" when unset, usable in a `const`.
const fn or_empty(v: Option<&'static str>) -> &'static str {
    match v {
        Some(v) => v,
        None => "",
    }
}

pub const GITHUB_REPO: &str = or_empty(option_env!("VOIDMANAGER_GITHUB_REPO"));
pub const GITLAB_PROJECT: &str = or_empty(option_env!("VOIDMANAGER_GITLAB_PROJECT"));
pub const DISCORD_INVITE: &str = or_empty(option_env!("VOIDMANAGER_DISCORD_INVITE"));
pub const DISCORD_APP_ID: &str = or_empty(option_env!("VOIDMANAGER_DISCORD_APP_ID"));
pub const ONLINE_URL: &str = or_empty(option_env!("VOIDMANAGER_ONLINE_URL"));
pub const REMOTE_WEB: &str = or_empty(option_env!("VOIDMANAGER_REMOTE_WEB"));
pub const REMOTE_RELAY: &str = or_empty(option_env!("VOIDMANAGER_REMOTE_RELAY"));
pub const EXTRAS_URL: &str = or_empty(option_env!("VOIDMANAGER_EXTRAS_URL"));

/// `https://api.github.com/repos/<repo>/<path>`, or None when no repository is set.
pub fn github_api(path: &str) -> Option<String> {
    (!GITHUB_REPO.is_empty()).then(|| format!("https://api.github.com/repos/{GITHUB_REPO}/{path}"))
}

/// `https://github.com/<repo>/<path>`, or None when no repository is set.
pub fn github_page(path: &str) -> Option<String> {
    (!GITHUB_REPO.is_empty()).then(|| format!("https://github.com/{GITHUB_REPO}/{path}"))
}

/// Where VoidManager's releases live: GitLab when a project is set, else GitHub, else nowhere.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Releases {
    GitLab,
    GitHub,
}

pub fn releases() -> Option<Releases> {
    if !GITLAB_PROJECT.is_empty() {
        Some(Releases::GitLab)
    } else if !GITHUB_REPO.is_empty() {
        Some(Releases::GitHub)
    } else {
        None
    }
}

/// The project's path with `/` as `%2F`, as GitLab's API names a project.
fn gitlab_id() -> String {
    GITLAB_PROJECT.replace('/', "%2F")
}

/// The newest published release (JSON).
pub fn latest_release_api() -> Option<String> {
    match releases()? {
        Releases::GitLab => Some(format!("https://gitlab.com/api/v4/projects/{}/releases/permalink/latest", gitlab_id())),
        Releases::GitHub => github_api("releases/latest"),
    }
}

/// The newest few releases (JSON list).
pub fn release_list_api() -> Option<String> {
    match releases()? {
        Releases::GitLab => Some(format!("https://gitlab.com/api/v4/projects/{}/releases?per_page=5", gitlab_id())),
        Releases::GitHub => github_api("releases?per_page=5"),
    }
}

/// One release's page, by version (`1.2.3`).
pub fn release_page(version: &str) -> Option<String> {
    match releases()? {
        Releases::GitLab => Some(format!("https://gitlab.com/{GITLAB_PROJECT}/-/releases/v{version}")),
        Releases::GitHub => github_page(&format!("releases/tag/v{version}")),
    }
}

/// The page of the newest release.
pub fn latest_release_page() -> Option<String> {
    match releases()? {
        Releases::GitLab => Some(format!("https://gitlab.com/{GITLAB_PROJECT}/-/releases/permalink/latest")),
        Releases::GitHub => github_page("releases/latest"),
    }
}

/// A GitLab release (or list of them) in GitHub's shape: `tag_name`, `body`, `published_at`,
/// `prerelease` (GitLab's upcoming releases) and `assets` with `browser_download_url`.
pub fn gitlab_as_github(v: &serde_json::Value) -> serde_json::Value {
    use serde_json::{Value, json};
    let one = |r: &Value| {
        let assets: Vec<Value> = r["assets"]["links"]
            .as_array()
            .map(|l| {
                l.iter()
                    .map(|a| json!({ "name": a["name"], "browser_download_url": a["direct_asset_url"].as_str().or(a["url"].as_str()) }))
                    .collect()
            })
            .unwrap_or_default();
        json!({
            "tag_name": r["tag_name"],
            "body": r["description"],
            "published_at": r["released_at"].as_str().or(r["created_at"].as_str()),
            "draft": false,
            "prerelease": r["upcoming_release"].as_bool().unwrap_or(false),
            "assets": assets,
        })
    };
    match v {
        Value::Array(list) => Value::Array(list.iter().map(one).collect()),
        r => one(r),
    }
}

/// A release answer as GitHub would give it, whichever host gave it.
pub fn release_json(body: &[u8]) -> Option<Vec<u8>> {
    match releases()? {
        Releases::GitHub => Some(body.to_vec()),
        Releases::GitLab => serde_json::from_slice::<serde_json::Value>(body).ok().map(|v| gitlab_as_github(&v).to_string().into_bytes()),
    }
}

#[cfg(test)]
mod tests {
    use super::gitlab_as_github;
    use serde_json::json;

    #[test]
    fn a_gitlab_release_reads_as_github() {
        let g = json!({
            "tag_name": "v1.2.0", "description": "notes", "released_at": "2026-11-29T18:00:00Z", "upcoming_release": false,
            "assets": { "links": [{ "name": "VoidManager-Setup-1.2.0.exe", "url": "https://gitlab.com/a/b/-/raw/x", "direct_asset_url": "https://gitlab.com/a/b/-/releases/v1.2.0/downloads/VoidManager-Setup-1.2.0.exe" }] }
        });
        let h = gitlab_as_github(&g);
        assert_eq!(h["tag_name"], "v1.2.0");
        assert_eq!(h["body"], "notes");
        assert_eq!(h["prerelease"], false);
        assert_eq!(h["assets"][0]["browser_download_url"], "https://gitlab.com/a/b/-/releases/v1.2.0/downloads/VoidManager-Setup-1.2.0.exe");
        let list = gitlab_as_github(&json!([g.clone(), g]));
        assert_eq!(list.as_array().unwrap().len(), 2);
        assert_eq!(gitlab_as_github(&json!({ "tag_name": "v1.0.0", "upcoming_release": true }))["prerelease"], true);
    }
}
