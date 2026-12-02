// Moderation: warnings with automatic timeouts and kicks, timeouts, kicks, bans, purge, slowmode and
// channel locks. Every action gets a case number in #mod-log, and the member is told by DM where it fits.
import { EmbedBuilder, MessageFlags, PermissionFlagsBits as P } from "discord.js";
import { COLORS, dm, modLog, outranks, reply } from "./guild.js";
import { data, save } from "./store.js";
import { fmtDuration, parseDuration } from "./util.js";

const MAX_TIMEOUT = 28 * 86_400_000;

function nextCase(guild) {
  const d = data(guild);
  d.cases += 1;
  save(guild);
  return d.cases;
}

/** Checks the target is someone this moderator and the bot may act on; replies when not. */
async function canAct(i, target, what) {
  if (!target) return reply(i, "They aren't in this server.").then(() => false);
  if (target.id === i.user.id) return reply(i, `You can't ${what} yourself.`).then(() => false);
  if (target.id === i.client.user.id) return reply(i, "Not me.").then(() => false);
  if (!outranks(i.member, target)) return reply(i, `You can't ${what} someone whose highest role is level with or above yours.`).then(() => false);
  return true;
}

async function record(i, { action, target, why, color, extra = [] }) {
  const n = nextCase(i.guild);
  await modLog(i.guild, {
    title: `Case #${n} · ${action}`,
    color,
    fields: [{ name: "Member", value: typeof target === "string" ? target : `${target} (${target.id})` }, { name: "By", value: `${i.user}` }, ...extra, { name: "Reason", value: why, inline: false }],
  });
  return n;
}

const tell = (target, guild, line, why) => dm(target, { embeds: [new EmbedBuilder().setColor(COLORS.amber).setTitle(guild.name).setDescription(`${line}\n**Reason:** ${why}`)] });

export async function onModCommand(i) {
  const why = i.options.getString("reason") ?? "No reason given";
  const target = i.options.getMember?.("user") ?? null;
  switch (i.commandName) {
    case "warn": {
      if (!(await canAct(i, target, "warn"))) return;
      const d = data(i.guild);
      const list = (d.warnings[target.id] ??= []);
      list.push({ reason: why, by: i.user.id, at: Date.now() });
      save(i.guild);
      const n = await record(i, { action: "Warn", target, why, extra: [{ name: "Warnings now", value: String(list.length) }] });
      const told = await tell(target.user, i.guild, `You were warned (warning ${list.length}).`, why);
      await reply(i, `Warned ${target} (warning ${list.length}, case #${n}).${told ? "" : " Their DMs are closed, so they weren't told."}`);
      return escalate(i, target, list.length);
    }
    case "warnings": {
      const u = i.options.getUser("user", true);
      const list = data(i.guild).warnings[u.id] ?? [];
      if (!list.length) return reply(i, `${u} has no warnings.`);
      const lines = list.map((w, n) => `**${n + 1}.** ${w.reason} · <@${w.by}> · <t:${Math.floor(w.at / 1000)}:R>`);
      return i.reply({ flags: MessageFlags.Ephemeral, embeds: [new EmbedBuilder().setColor(COLORS.amber).setTitle(`${u.username}'s warnings (${list.length})`).setDescription(lines.join("\n").slice(0, 4000))] });
    }
    case "clearwarnings": {
      const u = i.options.getUser("user", true);
      const n = i.options.getInteger("number");
      const d = data(i.guild);
      const list = d.warnings[u.id] ?? [];
      if (!list.length) return reply(i, `${u} has no warnings.`);
      if (n && (n < 1 || n > list.length)) return reply(i, `${u} has ${list.length} warning(s).`);
      if (n) list.splice(n - 1, 1);
      else delete d.warnings[u.id];
      save(i.guild);
      await modLog(i.guild, { title: "Warnings cleared", color: COLORS.green, fields: [{ name: "Member", value: `${u}` }, { name: "By", value: `${i.user}` }, { name: "Which", value: n ? `#${n}` : "All" }] });
      return reply(i, n ? `Removed warning ${n} from ${u}.` : `Cleared every warning from ${u}.`);
    }
    case "timeout": {
      if (!(await canAct(i, target, "time out"))) return;
      const ms = parseDuration(i.options.getString("duration", true));
      if (!ms || ms > MAX_TIMEOUT) return reply(i, "Give a duration like 10m, 2h or 3d, up to 28d.");
      if (!target.moderatable) return reply(i, "I can't time them out: my role needs to be above theirs.");
      await target.timeout(ms, `${i.user.tag}: ${why}`);
      const n = await record(i, { action: "Timeout", target, why, extra: [{ name: "For", value: fmtDuration(ms) }] });
      await tell(target.user, i.guild, `You were timed out for ${fmtDuration(ms)}.`, why);
      return reply(i, `Timed out ${target} for ${fmtDuration(ms)} (case #${n}).`);
    }
    case "untimeout": {
      if (!target) return reply(i, "They aren't in this server.");
      await target.timeout(null, `${i.user.tag}: timeout ended`);
      await record(i, { action: "Timeout ended", target, why: "—", color: COLORS.green });
      return reply(i, `${target}'s timeout is over.`);
    }
    case "kick": {
      if (!(await canAct(i, target, "kick"))) return;
      if (!target.kickable) return reply(i, "I can't kick them: my role needs to be above theirs.");
      await tell(target.user, i.guild, "You were kicked.", why);
      await target.kick(`${i.user.tag}: ${why}`);
      const n = await record(i, { action: "Kick", target, why, color: COLORS.red });
      return reply(i, `Kicked ${target.user.tag} (case #${n}).`);
    }
    case "ban": {
      const u = i.options.getUser("user", true);
      if (target && !(await canAct(i, target, "ban"))) return;
      if (target && !target.bannable) return reply(i, "I can't ban them: my role needs to be above theirs.");
      if (target) await tell(u, i.guild, "You were banned.", why);
      const days = i.options.getInteger("delete_days") ?? 0;
      await i.guild.members.ban(u.id, { reason: `${i.user.tag}: ${why}`, deleteMessageSeconds: days * 86_400 });
      const n = await record(i, { action: "Ban", target: u, why, color: COLORS.red, extra: days ? [{ name: "Messages deleted", value: `${days} day(s)` }] : [] });
      return reply(i, `Banned ${u.tag} (case #${n}).`);
    }
    case "unban": {
      const id = i.options.getString("user_id", true).trim();
      if (!/^\d{15,22}$/.test(id)) return reply(i, "That isn't a user ID. Right-click them › Copy User ID (Developer Mode on).");
      const ok = await i.guild.members.unban(id, `${i.user.tag}: ${why}`).then(() => true, () => false);
      if (!ok) return reply(i, "They aren't banned here.");
      await record(i, { action: "Unban", target: `<@${id}>`, why, color: COLORS.green });
      return reply(i, `Unbanned <@${id}>.`);
    }
    case "purge": {
      const amount = i.options.getInteger("amount", true);
      const only = i.options.getUser("user");
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const recent = await i.channel.messages.fetch({ limit: 100 });
      const picked = [...recent.filter((m) => !only || m.author.id === only.id).values()].slice(0, amount);
      // Discord only bulk-deletes messages under 14 days old.
      const gone = await i.channel.bulkDelete(picked, true);
      await modLog(i.guild, { title: "Purge", fields: [{ name: "Channel", value: `${i.channel}` }, { name: "By", value: `${i.user}` }, { name: "Deleted", value: String(gone.size) }, ...(only ? [{ name: "Only from", value: `${only}` }] : [])] });
      return i.editReply(`Deleted ${gone.size} message(s).${gone.size < picked.length ? " Messages over 14 days old can't be bulk deleted." : ""}`);
    }
    case "slowmode": {
      const s = i.options.getInteger("seconds", true);
      await i.channel.setRateLimitPerUser(s, `${i.user.tag}`);
      return reply(i, s ? `Slowmode is ${fmtDuration(s * 1000)} here.` : "Slowmode is off here.");
    }
    case "lock":
    case "unlock": {
      const lock = i.commandName === "lock";
      await i.channel.permissionOverwrites.edit(i.guild.roles.everyone, { SendMessages: lock ? false : null, AddReactions: lock ? false : null, CreatePublicThreads: lock ? false : null }, { reason: `${i.user.tag}: ${why}` });
      await i.reply({ embeds: [new EmbedBuilder().setColor(lock ? COLORS.red : COLORS.green).setDescription(lock ? `🔒 This channel is locked. ${why === "No reason given" ? "" : why}` : "🔓 This channel is open again.")] });
      return modLog(i.guild, { title: lock ? "Channel locked" : "Channel unlocked", fields: [{ name: "Channel", value: `${i.channel}` }, { name: "By", value: `${i.user}` }, ...(lock ? [{ name: "Reason", value: why }] : [])] });
    }
  }
}

/** After a warning: a timeout at `timeoutAt` warnings, a kick at `kickAt`. */
async function escalate(i, target, count) {
  const a = data(i.guild).autoWarn;
  if (count === a.kickAt && target.kickable) {
    await tell(target.user, i.guild, `You were kicked after ${count} warnings.`, "Too many warnings");
    await target.kick(`Automatic: ${count} warnings`);
    await modLog(i.guild, { title: `Case #${nextCase(i.guild)} · Automatic kick`, color: COLORS.red, fields: [{ name: "Member", value: `${target.user.tag} (${target.id})` }, { name: "Warnings", value: String(count) }] });
    return reply(i, `${target.user.tag} reached ${count} warnings and was kicked.`);
  }
  if (count === a.timeoutAt && target.moderatable) {
    const ms = a.timeoutMin * 60_000;
    await target.timeout(ms, `Automatic: ${count} warnings`);
    await modLog(i.guild, { title: `Case #${nextCase(i.guild)} · Automatic timeout`, fields: [{ name: "Member", value: `${target}` }, { name: "Warnings", value: String(count) }, { name: "For", value: fmtDuration(ms) }] });
    return reply(i, `${target} reached ${count} warnings and is timed out for ${fmtDuration(ms)}.`);
  }
}

export const MOD_COMMANDS = new Set(["warn", "warnings", "clearwarnings", "timeout", "untimeout", "kick", "ban", "unban", "purge", "slowmode", "lock", "unlock"]);

/** The bot needs these to moderate; /setup says which are missing. */
export const MOD_PERMS = [P.ModerateMembers, P.KickMembers, P.BanMembers, P.ManageMessages, P.ManageChannels];
