// Tickets: members pick what they need from the menu in #support, describe it, and get a private
// channel with the team under Tickets. Staff can claim, add people, and close: closing saves a
// transcript in #ticket-transcripts (and DMs it to the member) before the channel goes.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, MessageFlags, ModalBuilder,
  PermissionFlagsBits as P, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle,
} from "discord.js";
import { COLORS, channelOf, dm, findChannel, footer, log, reply, roleOf } from "./guild.js";
import { data, save } from "./store.js";
import { ticketName } from "./util.js";

export const TICKET_TYPES = {
  help: { label: "Help with VoidManager", emoji: "🛠️", hint: "Installing, launching, multibox, macros..." },
  bug: { label: "Bug or crash", emoji: "🐞", hint: "Something broke or VoidManager closed" },
  report: { label: "Report a member", emoji: "🚩", hint: "Scams, harassment, rule breaks" },
  creator: { label: "Content Creator question", emoji: "🎬", hint: "The creator program and your application" },
  partner: { label: "Partnership or business", emoji: "🤝", hint: "Collabs, sponsorships, servers" },
  other: { label: "Something else", emoji: "💬", hint: "Anything that doesn't fit above" },
};

const CATEGORY = "Tickets";

export function ticketPanel() {
  const e = new EmbedBuilder()
    .setColor(COLORS.violet)
    .setTitle("Need help?")
    .setDescription(
      [
        "Try `/faq` first: most questions are answered there.",
        "",
        "Still stuck? **Pick what you need below.** You get a private channel only you and the team can see.",
        "Say what you tried, what happened, and your VoidManager version (Settings › About). Screenshots help.",
        "",
        "**Never post cookies or passwords.** Nobody here needs them.",
      ].join("\n"),
    )
    .setFooter(footer("support"));
  const menu = new StringSelectMenuBuilder()
    .setCustomId("ticket:type")
    .setPlaceholder("Open a ticket about...")
    .addOptions(Object.entries(TICKET_TYPES).map(([value, t]) => ({ value, label: t.label, description: t.hint, emoji: t.emoji })));
  return { embeds: [e], components: [new ActionRowBuilder().addComponents(menu)] };
}

/** The open ticket channel of a member, if it still exists. */
function openTicketOf(guild, userId) {
  const id = data(guild).tickets.open[userId];
  return id ? (guild.channels.cache.get(id) ?? null) : null;
}

export async function onTicketSelect(i) {
  const type = i.values[0];
  const open = openTicketOf(i.guild, i.user.id);
  if (open) return reply(i, `You already have a ticket open: ${open}`);
  const m = new ModalBuilder().setCustomId(`ticket:new:${type}`).setTitle(TICKET_TYPES[type].label.slice(0, 45));
  m.addComponents(
    new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId("about").setLabel("What's going on?").setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1500).setPlaceholder("What you tried, what happened, your VoidManager version"),
    ),
  );
  return i.showModal(m);
}

export async function onTicketModal(i, type) {
  const guild = i.guild;
  if (openTicketOf(guild, i.user.id)) return reply(i, "You already have a ticket open.");
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const category = findChannel(guild, CATEGORY, ChannelType.GuildCategory);
  if (!category) return i.editReply("Tickets aren't set up yet: an admin needs to run /setup.");
  const d = data(guild);
  d.tickets.count += 1;
  const mod = roleOf(guild, "mod");
  const ch = await guild.channels.create({
    name: ticketName(d.tickets.count, i.user.username),
    type: ChannelType.GuildText,
    parent: category.id,
    topic: `${TICKET_TYPES[type]?.label ?? "Ticket"} · opened by ${i.user.tag} (${i.user.id})`,
    permissionOverwrites: [
      { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
      { id: i.user.id, allow: [P.ViewChannel, P.SendMessages, P.AttachFiles, P.EmbedLinks, P.ReadMessageHistory] },
      ...(mod ? [{ id: mod.id, allow: [P.ViewChannel, P.SendMessages, P.AttachFiles, P.EmbedLinks, P.ReadMessageHistory, P.ManageMessages] }] : []),
      { id: guild.members.me.id, allow: [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles, P.ReadMessageHistory, P.ManageChannels, P.ManageMessages] },
    ],
    reason: `Ticket for ${i.user.tag}`,
  });
  d.tickets.open[i.user.id] = ch.id;
  save(guild);
  const t = TICKET_TYPES[type] ?? TICKET_TYPES.other;
  await ch.send({
    content: `${i.user}${mod ? ` ${mod}` : ""}`,
    allowedMentions: { users: [i.user.id], roles: mod ? [mod.id] : [] },
    embeds: [
      new EmbedBuilder()
        .setColor(COLORS.violet)
        .setTitle(`${t.emoji} ${t.label}`)
        .setDescription(i.fields.getTextInputValue("about"))
        .setAuthor({ name: i.user.username, iconURL: i.user.displayAvatarURL() })
        .setFooter({ text: "The team will be with you soon. Never post cookies or passwords." }),
    ],
    components: [ticketButtons(false)],
  });
  await log(guild, `Ticket ${ch.name} opened by ${i.user.tag} (${t.label}).`);
  return i.editReply(`Your ticket is open: ${ch}`);
}

function ticketButtons(claimed) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("ticket:claim").setStyle(ButtonStyle.Primary).setLabel(claimed ? "Claimed" : "Claim").setDisabled(claimed),
    new ButtonBuilder().setCustomId("ticket:close").setStyle(ButtonStyle.Danger).setLabel("Close"),
  );
}

const isStaff = (member) => member.permissions.has(P.ManageMessages);
const isTicket = (ch) => ch?.parent?.name === CATEGORY && ch.name.startsWith("ticket-");

export async function onTicketButton(i, arg) {
  // Tickets from before (private threads in #support).
  if (arg === "close" && i.channel?.isThread()) {
    await i.reply({ content: `Closed by ${i.user}.`, allowedMentions: { parse: [] } });
    await i.channel.setLocked(true).catch(() => {});
    return i.channel.setArchived(true).catch(() => {});
  }
  if (!isTicket(i.channel)) return;
  if (arg === "claim") {
    if (!isStaff(i.member)) return reply(i, "Only staff can claim tickets.");
    await i.update({ components: [ticketButtons(true)] });
    return i.channel.send({ content: `${i.user} has this ticket.`, allowedMentions: { parse: [] } });
  }
  if (arg === "close") {
    const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("ticket:confirm").setStyle(ButtonStyle.Danger).setLabel("Close and delete"));
    return reply(i, "Close this ticket? A transcript is saved first.", { components: [row] });
  }
  if (arg === "confirm") {
    await i.update({ content: "Closing…", components: [] });
    return closeTicket(i.channel, i.user);
  }
}

export async function onTicketCommand(i) {
  if (!isTicket(i.channel)) return reply(i, "Use this inside a ticket channel.");
  const sub = i.options.getSubcommand();
  if (sub === "close") {
    await reply(i, "Closing…");
    return closeTicket(i.channel, i.user);
  }
  const u = i.options.getUser("user", true);
  if (sub === "add") {
    await i.channel.permissionOverwrites.edit(u.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true });
    return i.reply({ content: `Added ${u} to this ticket.`, allowedMentions: { users: [u.id] } });
  }
  await i.channel.permissionOverwrites.delete(u.id);
  return i.reply({ content: `Took ${u} out of this ticket.`, allowedMentions: { parse: [] } });
}

/** Writes the transcript, tells the member, forgets the ticket and deletes the channel. */
export async function closeTicket(ch, by) {
  const guild = ch.guild;
  const messages = [];
  let before;
  for (let page = 0; page < 10; page++) {
    const batch = await ch.messages.fetch({ limit: 100, before }).catch(() => null);
    if (!batch?.size) break;
    messages.push(...batch.values());
    before = batch.last().id;
  }
  messages.reverse();
  const lines = messages.map((m) => {
    const embeds = m.embeds.map((e) => [e.title, e.description].filter(Boolean).join(": ")).filter(Boolean);
    const files = m.attachments.map((a) => a.url);
    return `[${m.createdAt.toISOString().replace("T", " ").slice(0, 19)}] ${m.author.tag}: ${[m.content, ...embeds, ...files].filter(Boolean).join(" | ")}`;
  });
  const text = `Transcript of #${ch.name}\n${ch.topic ?? ""}\nClosed by ${by.tag} at ${new Date().toISOString()}\n\n${lines.join("\n")}\n`;
  const file = () => new AttachmentBuilder(Buffer.from(text, "utf8"), { name: `${ch.name}.txt` });
  const d = data(guild);
  const ownerId = Object.entries(d.tickets.open).find(([, id]) => id === ch.id)?.[0];
  const where = channelOf(guild, "transcripts");
  if (where) {
    await where
      .send({
        embeds: [
          new EmbedBuilder()
            .setColor(COLORS.violet)
            .setTitle(ch.name)
            .addFields({ name: "Opened by", value: ownerId ? `<@${ownerId}>` : "—", inline: true }, { name: "Closed by", value: `${by}`, inline: true }, { name: "Messages", value: String(messages.length), inline: true })
            .setTimestamp(),
        ],
        files: [file()],
        allowedMentions: { parse: [] },
      })
      .catch(() => {});
  }
  if (ownerId) {
    const owner = await guild.client.users.fetch(ownerId).catch(() => null);
    if (owner) await dm(owner, { content: `Your ticket in **${guild.name}** was closed. Here's a copy of it.`, files: [file()] });
    delete d.tickets.open[ownerId];
    save(guild);
  }
  await log(guild, `Ticket ${ch.name} closed by ${by.tag}.`);
  setTimeout(() => ch.delete(`Ticket closed by ${by.tag}`).catch(() => {}), 4_000);
}

/** A ticket channel deleted by hand is forgotten too. */
export function onChannelDelete(ch) {
  if (!ch.guild) return;
  const d = data(ch.guild);
  const owner = Object.entries(d.tickets.open).find(([, id]) => id === ch.id)?.[0];
  if (owner) {
    delete d.tickets.open[owner];
    save(ch.guild);
  }
}
