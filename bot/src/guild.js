// Finding the server's own channels and roles, replying, and logging: shared by every feature.
import { EmbedBuilder, MessageFlags } from "discord.js";
import { CHANNELS, ROLES } from "./layout.js";

/** The channel named `name` (of `type`), or null. */
export const findChannel = (guild, name, type) => guild.channels.cache.find((c) => c.name === name && (type === undefined || c.type === type)) ?? null;
/** The server's channel for a layout key ("general", "modlog"...), or null before /setup. */
export const channelOf = (guild, key) => findChannel(guild, CHANNELS[key].name);
/** The server's role for a layout key ("mod", "cc"...), or null before /setup. */
export const roleOf = (guild, key) => guild.roles.cache.find((r) => r.name === ROLES[key].name) ?? null;

/** An answer only the person who asked sees. */
export const reply = (i, content, extra = {}) => (i.deferred || i.replied ? i.followUp({ content, flags: MessageFlags.Ephemeral, ...extra }) : i.reply({ content, flags: MessageFlags.Ephemeral, ...extra }));

/** The footer that marks a panel the bot keeps up to date. */
export const footer = (marker) => ({ text: `VoidManager · ${marker}` });

export const COLORS = { violet: 0x8b5cf6, blue: 0x3b82f6, green: 0x22c55e, red: 0xef4444, amber: 0xf59e0b, pink: 0xec4899 };

/** A line in #bot-log. */
export async function log(guild, text) {
  const ch = channelOf(guild, "log");
  if (ch) await ch.send({ content: text.slice(0, 1900), allowedMentions: { parse: [] } }).catch(() => {});
}

/** An entry in #mod-log. */
export async function modLog(guild, { title, color = COLORS.amber, fields = [], description }) {
  const ch = channelOf(guild, "modlog");
  if (!ch) return;
  const e = new EmbedBuilder().setColor(color).setTitle(title).setTimestamp();
  if (description) e.setDescription(description.slice(0, 4000));
  if (fields.length) e.addFields(fields.map((f) => ({ name: f.name, value: String(f.value || "—").slice(0, 1024), inline: f.inline ?? true })));
  await ch.send({ embeds: [e], allowedMentions: { parse: [] } }).catch(() => {});
}

/** Posts `payload` in `channel`, or edits the bot's earlier post that carries the same `marker`. */
export async function upsertPanel(channel, marker, payload) {
  const recent = await channel.messages.fetch({ limit: 30 }).catch(() => null);
  const mine = recent?.find((m) => m.author.id === channel.client.user.id && m.embeds.some((e) => e.footer?.text?.endsWith(marker)));
  if (mine) return mine.edit(payload);
  return channel.send(payload);
}

/** Whether `member` may act on `target` (role order), as Discord would decide. */
export function outranks(member, target) {
  if (!target) return true;
  if (member.guild.ownerId === member.id) return target.id !== member.id;
  return member.roles.highest.comparePositionTo(target.roles.highest) > 0;
}

/** Sends a DM, quietly giving up when their DMs are closed. */
export const dm = (user, payload) => user.send(payload).then(() => true, () => false);
