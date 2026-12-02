import { test } from "node:test";
import assert from "node:assert/strict";
import { PermissionFlagsBits as P } from "discord.js";
import { CATEGORIES, CHANNELS, overwritesFor } from "../src/layout.js";
import { COMMANDS } from "../src/commands.js";
import { FAQ_CHOICES } from "../src/faq.js";
import { notesOf, installerOf, fromGitLab } from "../src/github.js";

const ids = { everyone: "1", mod: "2", me: "3" };
const deny = (o, id) => o.find((x) => x.id === id)?.deny ?? [];
const allow = (o, id) => o.find((x) => x.id === id)?.allow ?? [];

test("channel names are unique", () => {
  const names = CATEGORIES.flatMap((c) => c.channels.map((ch) => ch.name));
  assert.equal(new Set(names).size, names.length);
});
test("read-only channels stop @everyone writing but not the bot", () => {
  const o = overwritesFor(CHANNELS.announcements, ids);
  assert.ok(deny(o, "1").includes(P.SendMessages));
  assert.ok(allow(o, "3").includes(P.SendMessages));
});
test("staff channels are hidden from @everyone", () => {
  const o = overwritesFor(CHANNELS.log, ids);
  assert.ok(deny(o, "1").includes(P.ViewChannel));
  assert.ok(allow(o, "2").includes(P.ViewChannel));
});
test("open channels let everyone write", () => {
  assert.deepEqual(deny(overwritesFor(CHANNELS.general, ids), "1"), []);
});
test("commands are valid", () => {
  assert.ok(COMMANDS.length >= 7);
  for (const c of COMMANDS) assert.match(c.name, /^[a-z]{1,32}$/);
  assert.ok(FAQ_CHOICES.length <= 25);
});
test("long notes are trimmed at a line", () => {
  const body = Array.from({ length: 400 }, (_, i) => `- line ${i}`).join("\n");
  const n = notesOf({ body }, 500);
  assert.ok(n.length < 600 && n.endsWith("release page."));
  assert.equal(notesOf({ body: "" }), "No notes for this release.");
});
test("the installer is found among the assets", () => {
  const rel = { assets: [{ name: "VoidManager-Setup-1.1.0.exe.sig" }, { name: "VoidManager-Setup-1.1.0.exe" }] };
  assert.equal(installerOf(rel).name, "VoidManager-Setup-1.1.0.exe");
});
test("a GitLab release reads like a GitHub one", () => {
  const r = fromGitLab({ tag_name: "v1.1.0", description: "notes", released_at: "2026-11-29T00:00:00Z", _links: { self: "https://gitlab.com/x/y/-/releases/v1.1.0" }, assets: { links: [{ name: "VoidManager-Setup-1.1.0.exe", url: "https://a", direct_asset_url: "https://b" }] } });
  assert.equal(r.html_url, "https://gitlab.com/x/y/-/releases/v1.1.0");
  assert.equal(installerOf(r).browser_download_url, "https://b");
  assert.equal(r.body, "notes");
});
