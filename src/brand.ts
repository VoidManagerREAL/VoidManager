// Every address of VoidManager's own (beyond Roblox), set when VoidManager is built from the same environment
// variables as the backend's `brand.rs` (vite.config.ts passes them in). Empty: that link or
// service doesn't show. Links can only open hosts src-tauri/capabilities/main.json allows.
const env = import.meta.env;

/** `owner/name` of VoidManager's GitHub repository: releases, issues, updates. */
export const GITHUB_REPO: string = env.VOIDMANAGER_GITHUB_REPO;
/** VoidManager's Discord invite (`https://discord.gg/...`). */
export const DISCORD_INVITE: string = env.VOIDMANAGER_DISCORD_INVITE;
/** Where Donate goes (Ko-fi, Buy Me a Coffee, a Roblox gamepass...). */
export const DONATE_URL: string = env.VOIDMANAGER_DONATE_URL;
/** Where the News sponsor card sends to; a sponsor shows only with `VOIDMANAGER_EXTRAS_URL` set. */
export const SPONSOR_URL: string = env.VOIDMANAGER_SPONSOR_URL;
/** Whether a supporters list (`VOIDMANAGER_EXTRAS_URL`) is read at all: the Hall of Fame needs one. */
export const HAS_EXTRAS: boolean = env.VOIDMANAGER_EXTRAS_URL !== "";

/** A page of the repository on github.com, or "" without one. */
export const githubPage = (path: string) => (GITHUB_REPO ? `https://github.com/${GITHUB_REPO}/${path}` : "");
/** `group/name` of VoidManager's GitLab project: where releases live when set (before GitHub). */
export const GITLAB_PROJECT: string = env.VOIDMANAGER_GITLAB_PROJECT;
/** The page listing VoidManager's releases, on GitLab or GitHub, or "" without either. */
export const releasesPage = (): string => (GITLAB_PROJECT ? `https://gitlab.com/${GITLAB_PROJECT}/-/releases` : githubPage("releases"));
