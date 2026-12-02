// VoidManager's releases: the newest one, a named one, and the installer in it. Read from GitLab by
// default (GITLAB_PROJECT), or from GitHub when RELEASES_FROM=github. Either way a release comes back
// in one shape: { tag_name, html_url, body, published_at, assets: [{ name, browser_download_url }] }.
import { config } from "./config.js";

const timeout = () => AbortSignal.timeout(15_000);

async function getJson(url, headers = {}) {
  const r = await fetch(url, { headers: { "User-Agent": "VoidManager-bot", ...headers }, signal: timeout() });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${r.status} for ${url}`);
  return r.json();
}

// ---- GitLab ----
const glApi = (path) => `https://gitlab.com/api/v4/projects/${encodeURIComponent(config.gitlabProject)}${path}`;
const glWeb = () => `https://gitlab.com/${config.gitlabProject}`;

/** A GitLab release in GitHub's shape. Asset links point at the file itself where GitLab has one. */
export function fromGitLab(rel) {
  if (!rel) return null;
  const links = rel.assets?.links ?? [];
  return {
    tag_name: rel.tag_name,
    html_url: rel._links?.self ?? `${glWeb()}/-/releases/${encodeURIComponent(rel.tag_name)}`,
    body: rel.description ?? "",
    published_at: rel.released_at ?? rel.created_at,
    assets: links.map((l) => ({ name: l.name, browser_download_url: l.direct_asset_url || l.url })),
  };
}

// ---- GitHub ----
async function gh(path) {
  const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
  if (config.githubToken) headers.Authorization = `Bearer ${config.githubToken}`;
  return getJson(`https://api.github.com/repos/${config.repo}${path}`, headers);
}

const useGitHub = () => config.releasesFrom === "github";

/** The newest published release, or null when there is none. */
export async function latestRelease() {
  if (useGitHub()) return gh("/releases/latest");
  return fromGitLab(await getJson(glApi("/releases/permalink/latest")));
}

/** A release by its version ("1.1.0" or "v1.1.0"), or null. */
export async function releaseByVersion(v) {
  const tag = v.startsWith("v") ? v : `v${v}`;
  if (useGitHub()) return gh(`/releases/tags/${encodeURIComponent(tag)}`);
  return fromGitLab(await getJson(glApi(`/releases/${encodeURIComponent(tag)}`)));
}

/** The installer of a release: the asset named VoidManager-Setup-<version>.exe. */
export function installerOf(release) {
  return release?.assets?.find((a) => /^VoidManager-Setup-.*\.exe$/i.test(a.name)) ?? null;
}

/** The project's page. */
export const repoUrl = () => (useGitHub() ? `https://github.com/${config.repo}` : glWeb());

/** Release notes fit for an embed: markdown, trimmed at a line break near `max`. */
export function notesOf(release, max = 3500) {
  const body = (release?.body ?? "").replace(/\r\n/g, "\n").trim();
  if (body.length <= max) return body || "No notes for this release.";
  const cut = body.lastIndexOf("\n", max);
  return `${body.slice(0, cut > max / 2 ? cut : max)}\n\n…the rest is on the release page.`;
}

/** The page listing every release. */
export const releasesPage = () => (useGitHub() ? `${repoUrl()}/releases` : `${repoUrl()}/-/releases`);
