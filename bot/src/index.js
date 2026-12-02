// VoidManager's Discord bot. Run with DISCORD_TOKEN set; see bot/README.md.
import http from "node:http";
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, Client, EmbedBuilder, Events, GatewayIntentBits,
  MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle,
} from "discord.js";
import { config } from "./config.js";
import { COMMANDS } from "./commands.js";
import { FAQ } from "./faq.js";
import { installerOf, latestRelease, notesOf, releaseByVersion, releasesPage, repoUrl } from "./github.js";
import { ICON_URL, runSetup, updateStats, welcomePayload } from "./setup.js";
import { COLORS, channelOf, log, modLog, reply, roleOf, upsertPanel } from "./guild.js";
import { bindChannel, data, load } from "./store.js";
import { MOD_COMMANDS, onModCommand } from "./moderation.js";
import { onChannelDelete, onTicketButton, onTicketCommand, onTicketModal, onTicketSelect } from "./tickets.js";
import { onGiveawayButton, onGiveawayCommand, startGiveawayClock } from "./giveaways.js";
import { onCreatorButton, onCreatorCommand, onCreatorModal } from "./creators.js";

if (!config.token) {
  console.error("DISCORD_TOKEN is not set. Put the bot's token in the environment (see bot/README.md).");
  process.exit(1);
}

const started = Date.now();
let lastRelease = null;

bindChannel((guild) => channelOf(guild, "data"));

function releaseEmbed(rel) {
  const exe = installerOf(rel);
  const e = new EmbedBuilder()
    .setColor(config.violet)
    .setTitle(`VoidManager ${rel.tag_name}`)
    .setURL(rel.html_url)
    .setDescription(notesOf(rel))
    .setFooter({ text: `VoidManager · release:${rel.tag_name}` })
    .setTimestamp(new Date(rel.published_at ?? Date.now()));
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(exe ? `Download ${exe.name}` : "Release page").setURL(exe?.browser_download_url ?? rel.html_url),
  );
  return { embeds: [e], components: [row] };
}

// ---- Release announcements: each published release once, in #announcements ----
async function announceReleases(client) {
  let rel;
  try {
    rel = await latestRelease();
  } catch (e) {
    console.warn("release check:", e.message);
    return;
  }
  if (!rel) return;
  lastRelease = rel;
  for (const guild of client.guilds.cache.values()) {
    const ch = channelOf(guild, "announcements");
    if (!ch) continue;
    const marker = `release:${rel.tag_name}`;
    const recent = await ch.messages.fetch({ limit: 30 }).catch(() => null);
    if (!recent || recent.some((m) => m.embeds.some((e) => e.footer?.text?.endsWith(marker)))) continue;
    const ping = roleOf(guild, "updates");
    await ch
      .send({ content: ping ? `${ping} VoidManager ${rel.tag_name} is out.` : `VoidManager ${rel.tag_name} is out.`, allowedMentions: { roles: ping ? [ping.id] : [] }, ...releaseEmbed(rel) })
      .then(() => log(guild, `Announced ${rel.tag_name}.`))
      .catch((e) => console.warn("announce:", e.message));
    // The welcome panel's download button follows the newest release.
    const welcome = channelOf(guild, "welcome");
    if (welcome) await upsertPanel(welcome, "welcome", await welcomePayload()).catch(() => {});
  }
}

// ---- Commands ----
async function onCommand(i) {
  if (MOD_COMMANDS.has(i.commandName)) return onModCommand(i);
  switch (i.commandName) {
    case "ticket":
      return onTicketCommand(i);
    case "giveaway":
      return onGiveawayCommand(i);
    case "creator":
      return onCreatorCommand(i);
    case "announce": {
      const m = new ModalBuilder().setCustomId(`announce:${i.options.getString("ping") ?? "none"}:${i.options.getChannel("channel")?.id ?? ""}`).setTitle("Announcement");
      const f = (id, label, style, max, required) => new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setMaxLength(max).setRequired(required));
      m.addComponents(f("title", "Title", TextInputStyle.Short, 200, true), f("body", "Message", TextInputStyle.Paragraph, 3500, true), f("image", "Image link (optional)", TextInputStyle.Short, 400, false));
      return i.showModal(m);
    }
    case "userinfo": {
      const u = i.options.getUser("user") ?? i.user;
      const m = await i.guild.members.fetch(u.id).catch(() => null);
      const warns = data(i.guild).warnings[u.id]?.length ?? 0;
      const e = new EmbedBuilder()
        .setColor(m?.displayColor || COLORS.violet)
        .setAuthor({ name: u.tag, iconURL: u.displayAvatarURL() })
        .setThumbnail(u.displayAvatarURL({ size: 256 }))
        .addFields(
          { name: "Account made", value: `<t:${Math.floor(u.createdTimestamp / 1000)}:R>`, inline: true },
          { name: "Joined", value: m?.joinedTimestamp ? `<t:${Math.floor(m.joinedTimestamp / 1000)}:R>` : "Not in the server", inline: true },
          { name: "Warnings", value: String(warns), inline: true },
          { name: "Roles", value: m ? m.roles.cache.filter((r) => r.id !== i.guild.id).map((r) => `${r}`).join(" ").slice(0, 1024) || "None" : "—" },
        )
        .setFooter({ text: `ID ${u.id}` });
      return i.reply({ embeds: [e], flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
    }
    case "serverinfo": {
      const g = i.guild;
      const e = new EmbedBuilder()
        .setColor(COLORS.violet)
        .setTitle(g.name)
        .setThumbnail(g.iconURL({ size: 256 }))
        .addFields(
          { name: "Members", value: g.memberCount.toLocaleString("en"), inline: true },
          { name: "Channels", value: String(g.channels.cache.size), inline: true },
          { name: "Roles", value: String(g.roles.cache.size), inline: true },
          { name: "Boosts", value: `${g.premiumSubscriptionCount ?? 0} (level ${g.premiumTier})`, inline: true },
          { name: "Made", value: `<t:${Math.floor(g.createdTimestamp / 1000)}:D>`, inline: true },
          { name: "Owner", value: `<@${g.ownerId}>`, inline: true },
        );
      return i.reply({ embeds: [e], allowedMentions: { parse: [] } });
    }
    case "download": {
      const rel = await latestRelease().catch(() => null);
      if (!rel) return reply(i, `There's no release yet. Watch ${repoUrl()} for the first one.`);
      return i.reply({ flags: MessageFlags.Ephemeral, ...releaseEmbed({ ...rel, body: "Run the installer; it needs no admin rights. If Windows warns you, use `/faq Windows says it protected my PC`." }) });
    }
    case "changelog": {
      const v = i.options.getString("version");
      const rel = await (v ? releaseByVersion(v.trim()) : latestRelease()).catch(() => null);
      if (!rel) return reply(i, v ? `There's no VoidManager ${v}. See every version at ${releasesPage()}.` : "There's no release yet.");
      return i.reply({ flags: MessageFlags.Ephemeral, ...releaseEmbed(rel) });
    }
    case "faq": {
      const f = FAQ[i.options.getString("topic", true)];
      return i.reply({ embeds: [new EmbedBuilder().setColor(config.violet).setTitle(f.title).setDescription(f.text)] });
    }
    case "bug":
    case "suggest":
      return i.showModal(reportModal(i.commandName));
    case "status": {
      const up = Math.round((Date.now() - started) / 60000);
      const rel = lastRelease ?? (await latestRelease().catch(() => null));
      return reply(i, `Online for ${up < 120 ? `${up} min` : `${Math.round(up / 60)} h`} · ping ${Math.round(i.client.ws.ping)} ms · newest VoidManager: ${rel?.tag_name ?? "none yet"}`);
    }
    case "setup": {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const report = await runSetup(i.guild);
        await log(i.guild, `${i.user.tag} ran /setup. ${report}`);
        await announceReleases(i.client);
        return i.editReply(report);
      } catch (e) {
        return i.editReply(`Setup stopped: ${e.message}`);
      }
    }
  }
}

function reportModal(kind) {
  const bug = kind === "bug";
  const m = new ModalBuilder().setCustomId(`report:${kind}`).setTitle(bug ? "Report a bug" : "Suggest an idea");
  const field = (id, label, style, required, placeholder, max) =>
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(required).setPlaceholder(placeholder).setMaxLength(max));
  m.addComponents(
    field("title", bug ? "What's wrong, in a line" : "Your idea, in a line", TextInputStyle.Short, true, bug ? "Macros don't stop with the hotkey" : "Group accounts by game", 90),
    field("body", bug ? "Steps to make it happen, and what you expected" : "How it would work and why it helps", TextInputStyle.Paragraph, true, bug ? "1. ...\n2. ...\nExpected: ...\nGot: ..." : "", 1800),
    ...(bug ? [field("version", "VoidManager version (Settings › About)", TextInputStyle.Short, false, "1.1.0", 20)] : []),
  );
  return m;
}

async function onReport(i, kind) {
  const bug = kind === "bug";
  const title = i.fields.getTextInputValue("title").trim();
  const body = i.fields.getTextInputValue("body").trim();
  const version = bug ? i.fields.getTextInputValue("version").trim() : "";
  const ch = channelOf(i.guild, bug ? "bugs" : "ideas");
  if (!ch) return reply(i, "That channel isn't set up yet: an admin needs to run /setup.");
  const e = new EmbedBuilder()
    .setColor(bug ? 0xef4444 : config.blue)
    .setAuthor({ name: i.user.username, iconURL: i.user.displayAvatarURL() })
    .setDescription(body)
    .setFooter({ text: version ? `VoidManager ${version}` : bug ? "Version not given" : "Suggestion" });
  const content = `${i.user}`;
  let where;
  if (ch.type === ChannelType.GuildForum) {
    where = await ch.threads.create({ name: title.slice(0, 95), message: { content, embeds: [e], allowedMentions: { users: [i.user.id] } } });
  } else {
    const msg = await ch.send({ content: `**${title}** · ${content}`, embeds: [e], allowedMentions: { users: [i.user.id] } });
    where = await msg.startThread({ name: title.slice(0, 95) }).catch(() => msg);
  }
  await log(i.guild, `${bug ? "Bug" : "Idea"} from ${i.user.tag}: ${title}`);
  return reply(i, `Thanks! Posted in ${where}.`);
}

// ---- Buttons, menus and forms ----
async function onButton(i) {
  const [kind, arg, id] = i.customId.split(":");
  if (kind === "role") {
    const role = roleOf(i.guild, arg);
    if (!role) return reply(i, "That role isn't set up yet: an admin needs to run /setup.");
    const has = i.member.roles.cache.has(role.id);
    await (has ? i.member.roles.remove(role, "Role button") : i.member.roles.add(role, "Role button"));
    return reply(i, has ? `Removed **${role.name}**.` : `Added **${role.name}**.`);
  }
  if (kind === "ticket") return onTicketButton(i, arg);
  if (kind === "gw") return onGiveawayButton(i);
  if (kind === "cc") return onCreatorButton(i, arg, id);
}

async function onModal(i) {
  const parts = i.customId.split(":");
  if (parts[0] === "report") return onReport(i, parts[1]);
  if (parts[0] === "ticket") return onTicketModal(i, parts[2]);
  if (parts[0] === "cc") return onCreatorModal(i, parts);
  if (parts[0] === "announce") {
    const [, ping, channelId] = parts;
    const ch = (channelId && i.guild.channels.cache.get(channelId)) || channelOf(i.guild, "announcements");
    if (!ch) return reply(i, "There's no announcements channel yet: run /setup.");
    const e = new EmbedBuilder().setColor(COLORS.violet).setTitle(i.fields.getTextInputValue("title")).setDescription(i.fields.getTextInputValue("body")).setTimestamp();
    const img = i.fields.getTextInputValue("image").trim();
    if (/^https:\/\/\S+$/i.test(img)) e.setImage(img);
    const role = ping === "updates" || ping === "giveaways" ? roleOf(i.guild, ping) : null;
    const content = ping === "everyone" ? "@everyone" : role ? `${role}` : undefined;
    await ch.send({ content, embeds: [e], allowedMentions: ping === "everyone" ? { parse: ["everyone"] } : { roles: role ? [role.id] : [] } });
    await log(i.guild, `${i.user.tag} posted an announcement in #${ch.name}.`);
    return reply(i, `Posted in ${ch}.`);
  }
}

// ---- Client ----
function makeClient({ members, content }) {
  const intents = [GatewayIntentBits.Guilds, GatewayIntentBits.GuildModeration];
  if (members) intents.push(GatewayIntentBits.GuildMembers);
  if (content) intents.push(GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent);
  const client = new Client({ intents });

  client.once(Events.ClientReady, async (c) => {
    console.log(`Signed in as ${c.user.tag} in ${c.guilds.cache.size} server(s).`);
    c.user.setPresence({ activities: [{ name: "your alts · /faq" }] });
    // VoidManager's logo as the bot's picture, once.
    if (!c.user.avatar) await c.user.setAvatar(ICON_URL).catch((e) => console.warn("avatar:", e.message));
    // Per server: commands show up at once (global ones can take an hour).
    for (const g of c.guilds.cache.values()) {
      await g.commands.set(COMMANDS).catch((e) => console.warn(`commands in ${g.name}:`, e.message));
      await g.channels.fetch().catch(() => {});
      await g.roles.fetch().catch(() => {});
      await load(g).catch((e) => console.warn(`data in ${g.name}:`, e.message));
    }
    startGiveawayClock(c);
    setInterval(() => {
      for (const g of c.guilds.cache.values()) updateStats(g);
    }, 10 * 60_000);
    await announceReleases(c);
    setInterval(() => announceReleases(c), config.releaseEveryMin * 60_000);
  });
  client.on(Events.GuildCreate, async (g) => {
    await g.commands.set(COMMANDS).catch(() => {});
    await load(g).catch(() => {});
  });
  client.on(Events.ChannelDelete, onChannelDelete);

  client.on(Events.InteractionCreate, async (i) => {
    try {
      if (i.isChatInputCommand()) await onCommand(i);
      else if (i.isButton()) await onButton(i);
      else if (i.isStringSelectMenu() && i.customId === "ticket:type") await onTicketSelect(i);
      else if (i.isModalSubmit()) await onModal(i);
    } catch (e) {
      console.error(e);
      const msg = { content: "Something went wrong. Try again in a moment.", flags: MessageFlags.Ephemeral };
      if (i.isRepliable()) await (i.deferred || i.replied ? i.followUp(msg) : i.reply(msg)).catch(() => {});
    }
  });

  client.on(Events.GuildMemberAdd, async (m) => {
    const member = roleOf(m.guild, "member");
    if (member) await m.roles.add(member, "Joined").catch(() => {});
    const ch = channelOf(m.guild, "general");
    const welcome = channelOf(m.guild, "welcome");
    const rules = channelOf(m.guild, "rules");
    if (ch) {
      const e = new EmbedBuilder()
        .setColor(COLORS.violet)
        .setAuthor({ name: `Welcome, ${m.user.username}!`, iconURL: m.user.displayAvatarURL() })
        .setDescription(`Read ${rules ?? "#rules"}, grab VoidManager in ${welcome ?? "#welcome"}, and ask anything in here.`)
        .setFooter({ text: `Member #${m.guild.memberCount.toLocaleString("en")}` });
      await ch.send({ content: `${m}`, embeds: [e], allowedMentions: { users: [m.id] } }).catch(() => {});
    }
    const age = Date.now() - m.user.createdTimestamp;
    await log(m.guild, `📥 ${m.user.tag} joined (account made <t:${Math.floor(m.user.createdTimestamp / 1000)}:R>)${age < 7 * 86_400_000 ? " ⚠️ new account" : ""}.`);
    updateStats(m.guild);
  });
  client.on(Events.GuildMemberRemove, async (m) => {
    await log(m.guild, `📤 ${m.user?.tag ?? m.id} left.`);
    updateStats(m.guild);
  });
  client.on(Events.MessageDelete, async (msg) => {
    if (!msg.guild || msg.author?.bot || !msg.content) return;
    await modLog(msg.guild, { title: "Message deleted", color: 0x6b7280, fields: [{ name: "Author", value: `${msg.author}` }, { name: "Channel", value: `${msg.channel}` }], description: msg.content });
  });
  client.on(Events.MessageUpdate, async (before, after) => {
    if (!after.guild || after.author?.bot || !before.content || before.content === after.content) return;
    await modLog(after.guild, { title: "Message edited", color: 0x6b7280, fields: [{ name: "Author", value: `${after.author}` }, { name: "Channel", value: `${after.channel}` }, { name: "Before", value: before.content, inline: false }, { name: "After", value: after.content ?? "—", inline: false }] });
  });
  client.on(Events.GuildBanAdd, (ban) => log(ban.guild, `🔨 ${ban.user.tag} was banned.`));
  return client;
}

/** Signs in with every intent the Developer Portal allows: message logs need Message Content, and
 * greetings and the member count need Server Members. Missing ones only switch those parts off. */
async function start() {
  const tries = [
    { members: true, content: true },
    { members: true, content: false },
    { members: false, content: false },
  ];
  for (const [n, t] of tries.entries()) {
    const client = makeClient(t);
    try {
      await client.login(config.token);
      if (!t.content) console.warn("Message Content intent is off: deleted and edited messages aren't logged.");
      if (!t.members) console.warn("Server Members intent is off: no greetings, auto role or member count.");
      return client;
    } catch (e) {
      client.destroy();
      if (!/disallowed intents/i.test(String(e?.message)) || n === tries.length - 1) throw e;
    }
  }
}

const client = await start();

// ---- Health page, for Render and an uptime pinger ----
http
  .createServer((req, res) => {
    const ok = client.isReady();
    res.writeHead(ok ? 200 : 503, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok, bot: client.user?.tag ?? null, servers: client.guilds.cache.size, upMinutes: Math.round((Date.now() - started) / 60000) }));
  })
  .listen(config.port, () => console.log(`Health page on :${config.port}`));

for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { client.destroy(); process.exit(0); });
