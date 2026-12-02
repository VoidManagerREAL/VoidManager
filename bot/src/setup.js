// /setup: builds (or repairs) the server from layout.js and posts the panels. Safe to run again.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, PermissionFlagsBits as P } from "discord.js";
import { config } from "./config.js";
import { CATEGORIES, ROLES, channelType, overwritesFor } from "./layout.js";
import { latestRelease, installerOf, releasesPage, repoUrl } from "./github.js";
import { findChannel, upsertPanel } from "./guild.js";
import { ticketPanel } from "./tickets.js";
import { creatorPanel } from "./creators.js";
import { ensureAutomod } from "./automod.js";
import { MOD_PERMS } from "./moderation.js";
import { data, load, save } from "./store.js";

export { findChannel, upsertPanel };

/** The role named `def.name`, created if missing. */
async function ensureRole(guild, def) {
  const found = guild.roles.cache.find((r) => r.name === def.name);
  if (found) return found;
  return guild.roles.create({ name: def.name, color: def.color || undefined, hoist: def.hoist, permissions: def.permissions, mentionable: false, reason: "VoidManager /setup" });
}


async function ensureCategory(guild, name, overwrites) {
  const found = findChannel(guild, name, ChannelType.GuildCategory);
  if (found) {
    await found.permissionOverwrites.set(overwrites, "VoidManager /setup");
    return found;
  }
  return guild.channels.create({ name, type: ChannelType.GuildCategory, permissionOverwrites: overwrites, reason: "VoidManager /setup" });
}

/** Discord's starter channels, taken over by name instead of left beside ours. */
const ADOPT = { general: { name: "general", type: ChannelType.GuildText }, lounge: { name: "General", type: ChannelType.GuildVoice } };
/** Discord's starter categories: removed once empty. */
const STARTER_CATEGORIES = ["Text Channels", "Voice Channels", "Text channels", "Voice channels"];

async function ensureChannel(guild, ch, parent, overwrites) {
  let found = findChannel(guild, ch.name);
  if (!found && ADOPT[ch.key]) found = findChannel(guild, ADOPT[ch.key].name, ADOPT[ch.key].type);
  if (found && found.name !== ch.name) await found.setName(ch.name, "VoidManager /setup");
  if (found) {
    const edit = { parent, permissionOverwrites: overwrites, reason: "VoidManager /setup" };
    if (!ch.voice) edit.topic = ch.topic ?? null;
    await found.edit(edit);
    return found;
  }
  const make = (type) => guild.channels.create({ name: ch.name, type, parent, topic: ch.topic, permissionOverwrites: overwrites, reason: "VoidManager /setup" });
  if (ch.voice) return make(ChannelType.GuildVoice);
  try {
    return await make(channelType(ch));
  } catch (e) {
    // Forums need a Community server: a plain channel stands in until it is one.
    if (!ch.forum) throw e;
    return make(ChannelType.GuildText);
  }
}


const footer = (marker) => ({ text: `VoidManager · ${marker}` });

export async function welcomePayload() {
  const rel = await latestRelease().catch(() => null);
  const exe = installerOf(rel);
  const e = new EmbedBuilder()
    .setColor(config.violet)
    .setTitle("Welcome to VoidManager")
    .setDescription(
      [
        "**All your Roblox accounts. One place.**",
        "",
        "VoidManager runs as many Roblox accounts as your PC can handle, side by side, with everything kept encrypted on your PC.",
        "",
        "• **Launch** any mix of accounts into a game, a server or a friend",
        "• **Boost**: a RAM trimmer and CPU limiter so more clients run smoothly",
        "• **Macros**, **automation** and **anti-AFK** for long sessions",
        "• **Your phone**: watch and control your clients from anywhere",
        "",
        rel ? `Latest version: **${rel.tag_name}**` : "The first release is on its way.",
      ].join("\n"),
    )
    .setFooter(footer("welcome"));
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("Download for Windows").setURL(exe?.browser_download_url ?? releasesPage()),
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("Source code").setURL(repoUrl()),
  );
  return { embeds: [e], components: [row] };
}

function rulesPayload() {
  const e = new EmbedBuilder()
    .setColor(config.violet)
    .setTitle("Rules")
    .setDescription(
      [
        "**1. Be decent.** No harassment, hate or slurs.",
        "**2. Never share cookies, passwords or `.ROBLOSECURITY`.** Nobody from VoidManager will ever ask for them. Anyone who does is scamming you.",
        "**3. No selling or trading accounts**, and nothing that breaks Roblox's Terms of Use.",
        "**4. Keep it on topic** in each channel; help goes in support, bugs in bug-reports.",
        "**5. No spam or self-promotion**, and no DMing members ads.",
        "**6. Only download VoidManager from the link in welcome.** Re-uploads can carry malware.",
        "**7. No NSFW, gore or shock content**, and keep names and profile pictures clean.",
        "**8. Listen to staff.** Disagree with a decision? Open a ticket instead of arguing in chat.",
        "**9. Follow Discord's [Terms](https://discord.com/terms) and [Guidelines](https://discord.com/guidelines).**",
        "",
        "Breaking these gets a warning; 3 warnings mean a 1-hour timeout and 5 a kick. Serious cases are banned straight away.",
      ].join("\n"),
    )
    .setFooter(footer("rules"));
  return { embeds: [e] };
}

function rolesPayload() {
  const e = new EmbedBuilder()
    .setColor(config.blue)
    .setTitle("Pick your pings")
    .setDescription("**Update Pings**: a mention when a new VoidManager version is out.\n**Giveaway Pings**: a mention when a giveaway starts.\n**Beta Tester**: try test builds early and report what breaks.\n\nPress again to remove a role.")
    .setFooter(footer("roles"));
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("role:updates").setStyle(ButtonStyle.Primary).setLabel("Update Pings"),
    new ButtonBuilder().setCustomId("role:giveaways").setStyle(ButtonStyle.Primary).setLabel("Giveaway Pings"),
    new ButtonBuilder().setCustomId("role:beta").setStyle(ButtonStyle.Secondary).setLabel("Beta Tester"),
  );
  return { embeds: [e], components: [row] };
}

function giveawaysPayload() {
  const e = new EmbedBuilder()
    .setColor(0xec4899)
    .setTitle("🎉 Giveaways")
    .setDescription("Giveaways are posted here. Press **Enter** on one to join it, and press again to leave.\n\nWant a ping when one starts? Pick **Giveaway Pings** in roles. Winners claim their prize with a ticket in support.")
    .setFooter(footer("giveaways"));
  return { embeds: [e] };
}

/** VoidManager's logo, shipped with the bot. */
export const ICON_URL = new URL("../assets/icon.png", import.meta.url).pathname;

/** A never-expiring invite into welcome: the bot's own one if it made one before. */
async function permanentInvite(channel) {
  const all = await channel.guild.invites.fetch().catch(() => null);
  const mine = all?.find((i) => i.inviter?.id === channel.client.user.id && !i.maxAge && i.channelId === channel.id);
  if (mine) return mine.url;
  const made = await channel.createInvite({ maxAge: 0, maxUses: 0, unique: true, reason: "VoidManager /setup" }).catch(() => null);
  return made?.url ?? null;
}

/** Builds everything. Returns a short report of what it did. */
export async function runSetup(guild) {
  await guild.channels.fetch();
  await guild.roles.fetch();
  const me = guild.members.me;
  if (!me.permissions.has(P.Administrator) && !me.permissions.has([P.ManageChannels, P.ManageRoles])) {
    throw new Error("I need the Manage Channels and Manage Roles permissions (or Administrator) to build the server.");
  }
  const before = guild.channels.cache.size;
  const roles = {};
  for (const [key, def] of Object.entries(ROLES)) roles[key] = await ensureRole(guild, def);
  const ids = { everyone: guild.roles.everyone.id, mod: roles.mod.id, me: me.id, cc: roles.cc.id };

  const made = {};
  for (const cat of CATEGORIES) {
    const catOverwrites = cat.staff ? overwritesFor({ staff: true }, ids) : [{ id: ids.everyone, allow: [P.ViewChannel] }];
    const parent = await ensureCategory(guild, cat.name, catOverwrites);
    for (const ch of cat.channels) {
      const full = { ...ch, staff: cat.staff || ch.mode === "staff-only" };
      made[ch.key] = await ensureChannel(guild, full, parent.id, overwritesFor(full, ids));
    }
  }

  await upsertPanel(made.welcome, "welcome", await welcomePayload());
  await upsertPanel(made.rules, "rules", rulesPayload());
  await upsertPanel(made.roles, "roles", rolesPayload());
  // The bot's memory lives in #bot-data: read it now the channel exists.
  await load(guild);
  await upsertPanel(made.support, "support", ticketPanel());
  await upsertPanel(made.giveaways, "giveaways", giveawaysPayload());
  await upsertPanel(made.ccinfo, "creators", creatorPanel(guild));
  const automod = await ensureAutomod(guild, { logChannel: made.modlog.id, exempt: [roles.mod.id] });
  await ensureStats(guild);
  // Everyone already here gets the Member role new members get on joining (needs Server Members).
  const everyone = await guild.members.fetch().catch(() => null);
  for (const m of [...(everyone?.values() ?? [])].filter((m) => !m.user.bot && !m.roles.cache.has(roles.member.id)).slice(0, 500)) await m.roles.add(roles.member, "VoidManager /setup").catch(() => {});

  // Join messages go to general; Discord's starter categories go once empty.
  await guild.edit({ systemChannel: made.general.id }).catch(() => {});
  for (const c of guild.channels.cache.filter((c) => c.type === ChannelType.GuildCategory && STARTER_CATEGORIES.includes(c.name)).values()) {
    if (!guild.channels.cache.some((x) => x.parentId === c.id)) await c.delete("VoidManager /setup: empty starter category").catch(() => {});
  }
  // VoidManager's logo as the server icon, when it has none.
  if (!guild.icon) await guild.setIcon(ICON_URL, "VoidManager /setup").catch((e) => console.warn("icon:", e.message));
  const invite = await permanentInvite(made.welcome);

  const added = guild.channels.cache.size - before;
  const missing = MOD_PERMS.filter((p) => !me.permissions.has(p)).length;
  return [
    `Server ready: ${Object.keys(made).length} channels checked (${added} new), roles ${Object.values(roles).map((r) => r.name).join(", ")}.`,
    `AutoMod: ${automod.ok} rules on.${automod.note ? ` ${automod.note}` : ""}`,
    missing ? "Some moderation won't work: give my role Timeout, Kick, Ban, Manage Messages and Manage Channels (or Administrator), and drag it above the roles it should moderate." : "",
    invite ? `Invite: ${invite}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** A locked voice channel at the top showing the member count (renamed every 10 minutes at most). */
async function ensureStats(guild) {
  const d = data(guild);
  let ch = d.statsChannel ? guild.channels.cache.get(d.statsChannel) : null;
  if (!ch) {
    ch = await guild.channels
      .create({
        name: statsName(guild),
        type: ChannelType.GuildVoice,
        position: 0,
        permissionOverwrites: [{ id: guild.roles.everyone.id, allow: [P.ViewChannel], deny: [P.Connect] }],
        reason: "VoidManager /setup: member count",
      })
      .catch(() => null);
    if (!ch) return;
    d.statsChannel = ch.id;
    save(guild);
  }
  await ch.setPosition(0).catch(() => {});
}

export const statsName = (guild) => `👥 Members: ${guild.memberCount.toLocaleString("en")}`;

/** Keeps the member count channel's name current. */
export async function updateStats(guild) {
  const id = data(guild).statsChannel;
  const ch = id ? guild.channels.cache.get(id) : null;
  if (ch && ch.name !== statsName(guild)) await ch.setName(statsName(guild), "Member count").catch(() => {});
}
