// Everything the bot reads from its environment. Only DISCORD_TOKEN is required.
export const config = {
  token: process.env.DISCORD_TOKEN ?? "",
  /** Where releases are read from: "github" (default) or "gitlab". */
  releasesFrom: (process.env.RELEASES_FROM || "github").toLowerCase(),
  /** group/name of a GitLab project, when RELEASES_FROM=gitlab. */
  gitlabProject: process.env.GITLAB_PROJECT || "",
  /** owner/name of VoidManager's GitHub repository. */
  repo: process.env.GITHUB_REPO || "VoidManagerREAL/VoidManager",
  /** Optional: a GitHub token only raises the API's rate limit (60 an hour without one). */
  githubToken: process.env.GITHUB_TOKEN ?? "",
  /** How often new releases are looked for, in minutes. */
  releaseEveryMin: Math.max(5, Number(process.env.RELEASE_POLL_MINUTES) || 10),
  /** The health page Render (and an uptime pinger) checks. */
  port: Number(process.env.PORT) || 8080,
  /** Brand colours. */
  violet: 0x8b5cf6,
  blue: 0x3b82f6,
};
