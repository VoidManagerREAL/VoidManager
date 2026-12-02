// Small pure helpers, tested in test/util.test.js.

const UNITS = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 };

/** "10m", "1h30m", "2d", "1w" as milliseconds; null when it isn't a duration. */
export function parseDuration(text) {
  const s = String(text ?? "").toLowerCase().replace(/\s+/g, "");
  if (!/^(\d+[smhdw])+$/.test(s)) return null;
  let ms = 0;
  for (const [, n, u] of s.matchAll(/(\d+)([smhdw])/g)) ms += Number(n) * UNITS[u];
  return ms > 0 ? ms : null;
}

/** 5400000 as "1h 30m". */
export function fmtDuration(ms) {
  const parts = [];
  let left = Math.max(0, Math.round(ms / 1000));
  for (const [u, s] of [["d", 86400], ["h", 3600], ["m", 60], ["s", 1]]) {
    if (left >= s) {
      parts.push(`${Math.floor(left / s)}${u}`);
      left %= s;
    }
  }
  return parts.slice(0, 2).join(" ") || "0s";
}

/** "1.2k", "3,400", "2M" as a number; null when it isn't one. */
export function parseCount(text) {
  const m = /^([\d.,]+)\s*([km])?$/i.exec(String(text ?? "").trim());
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  return Math.round(n * (m[2] ? (m[2].toLowerCase() === "k" ? 1_000 : 1_000_000) : 1));
}

/** `count` different entries picked at random (fewer when there aren't enough). */
export function pickWinners(entries, count, random = Math.random) {
  const pool = [...new Set(entries)];
  const out = [];
  while (out.length < count && pool.length) out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  return out;
}

/** Why a Content Creator application misses the requirements, or [] when it meets them. */
export function ccMisses(app, req) {
  const out = [];
  const platform = String(app.platform ?? "").trim().toLowerCase();
  if (req.platforms?.length && !req.platforms.some((p) => platform.includes(p.toLowerCase()))) out.push(`Platform must be one of: ${req.platforms.join(", ")}.`);
  if (app.followers === null) out.push("Followers must be a number, like 1200 or 1.2k.");
  else if (app.followers < req.minFollowers) out.push(`At least ${req.minFollowers.toLocaleString("en")} followers (you have ${app.followers.toLocaleString("en")}).`);
  if (app.views === null) out.push("Average views must be a number, like 300 or 1k.");
  else if (app.views < req.minViews) out.push(`At least ${req.minViews.toLocaleString("en")} average views (you have ${app.views.toLocaleString("en")}).`);
  if (!/^https?:\/\/\S+\.\S+/i.test(String(app.link ?? "").trim())) out.push("The channel link must be a full link starting with https://.");
  return out;
}

/** Days left before someone may apply again after a decline (0: they may). */
export function cooldownDays(history, now = Date.now(), days = 7) {
  if (!history || history.status !== "declined") return 0;
  const left = history.at + days * 86_400_000 - now;
  return left > 0 ? Math.ceil(left / 86_400_000) : 0;
}

/** A ticket channel's name: ticket-0007-username, in Discord's channel-name characters. */
export function ticketName(n, username) {
  const user = String(username).toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 20) || "user";
  return `ticket-${String(n).padStart(4, "0")}-${user}`;
}
