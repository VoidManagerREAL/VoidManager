// VoidManager's Discord bot. Run with DISCORD_TOKEN set; see bot/README.md.
import http from "node:http";
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, Client, EmbedBuilder, Events, GatewayIntentBits,
  MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle,
} from "discord.js";
import { config } from "./config.js";
import { COMMANDS } from "./commands.js";
import { FAQ } from "./faq.js";
import { CHANNELS, ROLES } from "./layout.js";
import { installerOf, latestRelease, notesOf, releaseByVersion, releasesPage, repoUrl } from "./github.js";
import { ICON_URL, findChannel, runSetup, upsertPanel, welcomePayload } from "./setup.js";

if (!config.token) {
  console.error("DISCORD_TOKEN is not set. Put the bot's token in the environment (see bot/README.md).");
  process.exit(1);
}

const started = Date.now();
let lastRelease = null;

// ---- Small helpers ----
const channelOf = (guild, key) => findChannel(guild, CHANNELS[key].name);
const roleOf = (guild, key) => guild.roles.cache.find((r) => r.name === ROLES[key].name) ?? null;
const reply = (i, content, extra = {}) => i.reply({ content, flags: MessageFlags.Ephemeral, ...extra });

async function log(guild, text) {
  const ch = channelOf(guild, "log");
  if (ch) await ch.send({ content: text.slice(0, 1900), allowedMentions: { parse: [] } }).catch(() => {});
}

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
  switch (i.commandName) {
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

// ---- Buttons ----
async function onButton(i) {
  const [kind, arg] = i.customId.split(":");
  if (kind === "role") {
    const role = roleOf(i.guild, arg);
    if (!role) return reply(i, "That role isn't set up yet: an admin needs to run /setup.");
    const has = i.member.roles.cache.has(role.id);
    await (has ? i.member.roles.remove(role, "Role button") : i.member.roles.add(role, "Role button"));
    return reply(i, has ? `Removed **${role.name}**.` : `Added **${role.name}**.`);
  }
  if (kind === "ticket" && arg === "open") {
    const support = channelOf(i.guild, "support");
    const open = support.threads.cache.find((t) => !t.archived && t.name === `ticket-${i.user.username}`);
    if (open) return reply(i, `You already have a ticket open: ${open}`);
    const t = await support.threads.create({ name: `ticket-${i.user.username}`, type: ChannelType.PrivateThread, invitable: false, reason: `Ticket for ${i.user.tag}` });
    await t.members.add(i.user.id);
    const mod = roleOf(i.guild, "mod");
    await t.send({
      content: `${i.user}${mod ? ` ${mod}` : ""}`,
      allowedMentions: { users: [i.user.id], roles: mod ? [mod.id] : [] },
      embeds: [new EmbedBuilder().setColor(config.violet).setTitle("Ticket open").setDescription("Tell us what you tried, what happened, and your VoidManager version (Settings › About). Screenshots help.\n\nNever post cookies or passwords: nobody here needs them.")],
      components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("ticket:close").setStyle(ButtonStyle.Secondary).setLabel("Close ticket"))],
    });
    await log(i.guild, `Ticket opened by ${i.user.tag}: ${t}`);
    return reply(i, `Your ticket is open: ${t}`);
  }
  if (kind === "ticket" && arg === "close") {
    const t = i.channel;
    if (!t?.isThread()) return;
    await i.reply({ content: `Closed by ${i.user}.`, allowedMentions: { parse: [] } });
    await t.setLocked(true).catch(() => {});
    await t.setArchived(true).catch(() => {});
    await log(i.guild, `Ticket closed by ${i.user.tag}: ${t.name}`);
  }
}

// ---- Client ----
function makeClient(withMembers) {
  const intents = [GatewayIntentBits.Guilds];
  if (withMembers) intents.push(GatewayIntentBits.GuildMembers);
  const client = new Client({ intents });

  client.once(Events.ClientReady, async (c) => {
    console.log(`Signed in as ${c.user.tag} in ${c.guilds.cache.size} server(s).`);
    c.user.setPresence({ activities: [{ name: "your alts · /faq" }] });
    // VoidManager's logo as the bot's picture, once.
    if (!c.user.avatar) await c.user.setAvatar(ICON_URL).catch((e) => console.warn("avatar:", e.message));
    // Per server: commands show up at once (global ones can take an hour).
    for (const g of c.guilds.cache.values()) await g.commands.set(COMMANDS).catch((e) => console.warn(`commands in ${g.name}:`, e.message));
    await announceReleases(c);
    setInterval(() => announceReleases(c), config.releaseEveryMin * 60_000);
  });
  client.on(Events.GuildCreate, (g) => g.commands.set(COMMANDS).catch(() => {}));

  client.on(Events.InteractionCreate, async (i) => {
    try {
      if (i.isChatInputCommand()) await onCommand(i);
      else if (i.isButton()) await onButton(i);
      else if (i.isModalSubmit() && i.customId.startsWith("report:")) await onReport(i, i.customId.slice(7));
    } catch (e) {
      console.error(e);
      const msg = { content: "Something went wrong. Try again in a moment.", flags: MessageFlags.Ephemeral };
      if (i.isRepliable()) await (i.deferred || i.replied ? i.followUp(msg) : i.reply(msg)).catch(() => {});
    }
  });

  client.on(Events.GuildMemberAdd, async (m) => {
    const ch = channelOf(m.guild, "general");
    const welcome = channelOf(m.guild, "welcome");
    if (ch) await ch.send({ content: `Welcome ${m}! Grab VoidManager in ${welcome ?? "#welcome"} and ask anything in here.`, allowedMentions: { users: [m.id] } }).catch(() => {});
  });
  return client;
}

async function start() {
  let client = makeClient(true);
  try {
    await client.login(config.token);
  } catch (e) {
    // The Server Members intent isn't switched on in the Developer Portal: run without welcomes.
    if (!/disallowed intents/i.test(String(e?.message))) throw e;
    console.warn("Server Members intent is off: new members won't be greeted. Turn it on in the Developer Portal › Bot.");
    client.destroy();
    client = makeClient(false);
    await client.login(config.token);
  }
  return client;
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
