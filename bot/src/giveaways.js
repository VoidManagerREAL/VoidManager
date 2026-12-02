// Giveaways: /giveaway start posts one with an Enter button (press again to leave); it ends by itself
// at its time, even after the bot restarts, picks random winners and announces them. Staff can end it
// early, reroll, cancel or list. Ended ones are kept a week for rerolls.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags } from "discord.js";
import { COLORS, channelOf, footer, log, reply, roleOf } from "./guild.js";
import { data, save } from "./store.js";
import { fmtDuration, parseDuration, pickWinners } from "./util.js";

const KEEP_ENDED = 7 * 86_400_000;
const MAX_LENGTH = 60 * 86_400_000;

function giveawayEmbed(g) {
  const ended = g.ended;
  const lines = [
    g.details ? `${g.details}\n` : "",
    ended ? `**Ended** <t:${Math.floor(g.endsAt / 1000)}:R>` : `**Ends** <t:${Math.floor(g.endsAt / 1000)}:R> (<t:${Math.floor(g.endsAt / 1000)}:f>)`,
    `**Winners:** ${ended ? (g.winnerIds.length ? g.winnerIds.map((id) => `<@${id}>`).join(", ") : "nobody entered") : g.winners}`,
    `**Entries:** ${g.entrants.length}`,
    g.requiredRole ? `**Only for:** <@&${g.requiredRole}>` : "",
    `**Hosted by:** <@${g.host}>`,
  ].filter(Boolean);
  return new EmbedBuilder()
    .setColor(ended ? 0x6b7280 : COLORS.pink)
    .setTitle(`🎉 ${g.prize}`)
    .setDescription(lines.join("\n"))
    .setFooter(footer(ended ? "giveaway ended" : "giveaway"))
    .setTimestamp(new Date(g.endsAt));
}

const enterRow = (g) =>
  new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("gw:enter").setStyle(ButtonStyle.Success).setEmoji("🎉").setLabel(g.ended ? "Ended" : `Enter (${g.entrants.length})`).setDisabled(!!g.ended),
  );

async function messageOf(guild, id, g) {
  const ch = guild.channels.cache.get(g.channelId);
  return ch ? ch.messages.fetch(id).catch(() => null) : null;
}

export async function onGiveawayCommand(i) {
  const sub = i.options.getSubcommand();
  const d = data(i.guild);
  if (sub === "start") {
    const ms = parseDuration(i.options.getString("duration", true));
    if (!ms || ms < 60_000 || ms > MAX_LENGTH) return reply(i, "Give a duration like 30m, 12h or 3d (1 minute to 60 days).");
    const ch = i.options.getChannel("channel") ?? channelOf(i.guild, "giveaways") ?? i.channel;
    const role = i.options.getRole("required_role");
    const g = {
      channelId: ch.id,
      prize: i.options.getString("prize", true),
      details: i.options.getString("details") ?? "",
      winners: i.options.getInteger("winners") ?? 1,
      requiredRole: role?.id ?? null,
      host: i.user.id,
      endsAt: Date.now() + ms,
      entrants: [],
      winnerIds: [],
      ended: false,
    };
    const ping = roleOf(i.guild, "giveaways");
    const msg = await ch.send({ content: ping ? `${ping}` : undefined, allowedMentions: { roles: ping ? [ping.id] : [] }, embeds: [giveawayEmbed(g)], components: [enterRow(g)] });
    d.giveaways[msg.id] = g;
    save(i.guild);
    await log(i.guild, `${i.user.tag} started a giveaway: ${g.prize} (${fmtDuration(ms)}).`);
    return reply(i, `Giveaway started in ${ch}: it ends in ${fmtDuration(ms)}. Message ID \`${msg.id}\`.`);
  }
  if (sub === "list") {
    const running = Object.entries(d.giveaways).filter(([, g]) => !g.ended);
    if (!running.length) return reply(i, "No giveaways running.");
    return reply(i, running.map(([id, g]) => `• **${g.prize}** in <#${g.channelId}> · ends <t:${Math.floor(g.endsAt / 1000)}:R> · ${g.entrants.length} entries · \`${id}\``).join("\n"));
  }
  const id = i.options.getString("message_id", true).trim();
  const g = d.giveaways[id];
  if (!g) return reply(i, "There's no giveaway with that message ID (copy it from /giveaway list).");
  if (sub === "end") {
    if (g.ended) return reply(i, "That giveaway has already ended.");
    await reply(i, "Ending it now.");
    return endGiveaway(i.guild, id);
  }
  if (sub === "reroll") {
    if (!g.ended) return reply(i, "That giveaway is still running: end it first.");
    const count = i.options.getInteger("winners") ?? g.winners;
    const pool = g.entrants.filter((u) => !g.winnerIds.includes(u));
    const picked = pickWinners(pool.length ? pool : g.entrants, count);
    if (!picked.length) return reply(i, "Nobody entered, so there's nobody to pick.");
    g.winnerIds = picked;
    save(i.guild);
    const msg = await messageOf(i.guild, id, g);
    if (msg) await msg.edit({ embeds: [giveawayEmbed(g)], components: [enterRow(g)] });
    const ch = i.guild.channels.cache.get(g.channelId);
    await ch?.send({ content: `🎉 New winner${picked.length > 1 ? "s" : ""} of **${g.prize}**: ${picked.map((u) => `<@${u}>`).join(", ")}!`, allowedMentions: { users: picked } });
    return reply(i, "Rerolled.");
  }
  if (sub === "cancel") {
    const msg = await messageOf(i.guild, id, g);
    if (msg) await msg.edit({ embeds: [giveawayEmbed({ ...g, ended: true, winnerIds: [] }).setTitle(`❌ ${g.prize} (cancelled)`)], components: [] });
    delete d.giveaways[id];
    save(i.guild);
    return reply(i, "Giveaway cancelled.");
  }
}

export async function onGiveawayButton(i) {
  const d = data(i.guild);
  const g = d.giveaways[i.message.id];
  if (!g || g.ended) return reply(i, "This giveaway has ended.");
  if (g.requiredRole && !i.member.roles.cache.has(g.requiredRole)) return reply(i, `Only members with <@&${g.requiredRole}> can enter this one.`, { allowedMentions: { parse: [] } });
  const at = g.entrants.indexOf(i.user.id);
  if (at >= 0) g.entrants.splice(at, 1);
  else g.entrants.push(i.user.id);
  save(i.guild);
  await i.update({ embeds: [giveawayEmbed(g)], components: [enterRow(g)] });
  return i.followUp({ content: at >= 0 ? "You left the giveaway." : "You're in! Good luck. Press again to leave.", flags: MessageFlags.Ephemeral });
}

export async function endGiveaway(guild, id) {
  const d = data(guild);
  const g = d.giveaways[id];
  if (!g || g.ended) return;
  g.ended = true;
  g.endsAt = Math.min(g.endsAt, Date.now());
  g.winnerIds = pickWinners(g.entrants, g.winners);
  save(guild);
  const msg = await messageOf(guild, id, g);
  if (msg) await msg.edit({ embeds: [giveawayEmbed(g)], components: [enterRow(g)] }).catch(() => {});
  const ch = guild.channels.cache.get(g.channelId);
  if (!ch) return;
  if (g.winnerIds.length) {
    await ch
      .send({ content: `🎉 Congratulations ${g.winnerIds.map((u) => `<@${u}>`).join(", ")}! You won **${g.prize}**. Open a ticket in support to claim it.`, allowedMentions: { users: g.winnerIds }, reply: msg ? { messageReference: msg.id } : undefined })
      .catch(() => {});
  } else {
    await ch.send({ content: `Nobody entered the **${g.prize}** giveaway, so there's no winner.` }).catch(() => {});
  }
  await log(guild, `Giveaway ended: ${g.prize}. Winners: ${g.winnerIds.length ? g.winnerIds.map((u) => `<@${u}>`).join(", ") : "none"}.`);
}

/** Every 15 seconds: ends giveaways whose time is up, and forgets ended ones after a week. */
export function startGiveawayClock(client) {
  setInterval(async () => {
    for (const guild of client.guilds.cache.values()) {
      const d = data(guild);
      for (const [id, g] of Object.entries(d.giveaways)) {
        if (!g.ended && g.endsAt <= Date.now()) await endGiveaway(guild, id).catch((e) => console.warn("giveaway:", e.message));
        else if (g.ended && g.endsAt + KEEP_ENDED < Date.now()) {
          delete d.giveaways[id];
          save(guild);
        }
      }
    }
  }, 15_000);
}
