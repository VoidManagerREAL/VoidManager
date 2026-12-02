// The Content Creator program. #creator-program shows the perks and requirements with an Apply button;
// the form's answers are checked against the requirements first (an application that misses them is
// told why at once), then go to #creator-applications for staff to accept or deny. Accepting gives the
// Content Creator role; both results are DMed. Declined members can apply again after 7 days.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, ModalBuilder, PermissionFlagsBits as P, TextInputBuilder, TextInputStyle } from "discord.js";
import { COLORS, channelOf, dm, footer, log, reply, roleOf, upsertPanel } from "./guild.js";
import { data, save } from "./store.js";
import { ccMisses, cooldownDays, parseCount } from "./util.js";

const PERKS = [
  "The **Content Creator** role and your own lounge with the team",
  "Post your videos and streams in creator-videos",
  "Early test builds before anyone else",
  "Shoutouts in announcements for great videos",
  "A direct line to the team for questions and features",
];

export function creatorPanel(guild) {
  const r = data(guild).cc;
  const req = [
    `• **Platform:** ${r.platforms.join(", ") || "any"}`,
    `• **At least ${r.minFollowers.toLocaleString("en")}** followers or subscribers`,
    `• **At least ${r.minViews.toLocaleString("en")}** average views per video or stream`,
    "• Content about VoidManager, Roblox or alts at least now and then",
    "• Follow the server rules, and never promote cookie loggers, account sellers or scams",
    ...(r.extra ? [`• ${r.extra}`] : []),
  ];
  const e = new EmbedBuilder()
    .setColor(COLORS.pink)
    .setTitle("🎬 Content Creator program")
    .setDescription(
      [
        "Make videos or streams with VoidManager? Join the creator program.",
        "",
        "**What you get**",
        ...PERKS.map((p) => `• ${p}`),
        "",
        "**What it takes**",
        ...req,
        "",
        r.open ? "Press **Apply** and fill in the form. The team reviews every application." : "**Applications are closed right now.** Check back soon.",
      ].join("\n"),
    )
    .setFooter(footer("creators"));
  const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("cc:apply").setStyle(ButtonStyle.Primary).setEmoji("🎬").setLabel(r.open ? "Apply" : "Applications closed").setDisabled(!r.open));
  return { embeds: [e], components: [row] };
}

async function refreshPanel(guild) {
  const ch = channelOf(guild, "ccinfo");
  if (ch) await upsertPanel(ch, "creators", creatorPanel(guild)).catch(() => {});
}

export async function onCreatorCommand(i) {
  const sub = i.options.getSubcommand();
  const d = data(i.guild);
  if (sub === "requirements") return i.reply({ flags: MessageFlags.Ephemeral, ...creatorPanel(i.guild), components: [] });
  if (!i.memberPermissions.has(P.ManageGuild) && sub === "set") return reply(i, "Only staff with Manage Server can change the requirements.");
  if (!i.memberPermissions.has(P.ManageRoles) && sub === "remove") return reply(i, "Only staff with Manage Roles can do that.");
  if (sub === "set") {
    const f = i.options.getInteger("followers");
    const v = i.options.getInteger("views");
    const p = i.options.getString("platforms");
    const x = i.options.getString("extra");
    const open = i.options.getBoolean("open");
    if (f !== null) d.cc.minFollowers = f;
    if (v !== null) d.cc.minViews = v;
    if (p !== null) d.cc.platforms = p.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 10);
    if (x !== null) d.cc.extra = x.trim();
    if (open !== null) d.cc.open = open;
    save(i.guild);
    await refreshPanel(i.guild);
    await log(i.guild, `${i.user.tag} changed the creator requirements.`);
    return reply(i, "Requirements saved, and the panel in creator-program is updated.");
  }
  if (sub === "remove") {
    const m = i.options.getMember("user");
    const role = roleOf(i.guild, "cc");
    if (!m || !role || !m.roles.cache.has(role.id)) return reply(i, "They aren't a Content Creator.");
    const why = i.options.getString("reason") ?? "No reason given";
    await m.roles.remove(role, `${i.user.tag}: ${why}`);
    d.cc.history[m.id] = { status: "removed", at: Date.now() };
    save(i.guild);
    await dm(m.user, `You're no longer a Content Creator in **${i.guild.name}**. Reason: ${why}`);
    await log(i.guild, `${i.user.tag} removed ${m.user.tag} from the creator program: ${why}`);
    return reply(i, `${m} is no longer a Content Creator.`);
  }
}

export async function onCreatorButton(i, arg, id) {
  const d = data(i.guild);
  if (arg === "apply") {
    const role = roleOf(i.guild, "cc");
    if (!d.cc.open) return reply(i, "Applications are closed right now.");
    if (role && i.member.roles.cache.has(role.id)) return reply(i, "You're already a Content Creator!");
    const h = d.cc.history[i.user.id];
    if (h?.status === "pending") return reply(i, "Your application is already with the team. You'll get a DM when it's reviewed.");
    const wait = cooldownDays(h);
    if (wait) return reply(i, `You can apply again in ${wait} day${wait === 1 ? "" : "s"}.`);
    const field = (key, label, style, placeholder, max) => new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(key).setLabel(label).setStyle(style).setRequired(true).setPlaceholder(placeholder).setMaxLength(max));
    const m = new ModalBuilder().setCustomId("cc:form").setTitle("Content Creator application");
    m.addComponents(
      field("platform", "Platform", TextInputStyle.Short, d.cc.platforms.join(", ") || "YouTube", 40),
      field("link", "Link to your channel", TextInputStyle.Short, "https://youtube.com/@you", 200),
      field("followers", "Followers or subscribers", TextInputStyle.Short, "1200 or 1.2k", 15),
      field("views", "Average views per video or stream", TextInputStyle.Short, "300", 15),
      field("about", "What you make, and what you'd make with VoidManager", TextInputStyle.Paragraph, "", 1000),
    );
    return i.showModal(m);
  }
  // Staff review: cc:accept:<userId> and cc:deny:<userId>.
  if (!i.memberPermissions.has(P.ManageRoles)) return reply(i, "Only staff with Manage Roles can review applications.");
  if (arg === "accept") {
    const member = await i.guild.members.fetch(id).catch(() => null);
    const role = roleOf(i.guild, "cc");
    if (member && role) await member.roles.add(role, `Creator application accepted by ${i.user.tag}`);
    d.cc.history[id] = { status: "accepted", at: Date.now() };
    save(i.guild);
    await i.update({ embeds: [EmbedBuilder.from(i.message.embeds[0]).setColor(COLORS.green).addFields({ name: "Result", value: `✅ Accepted by ${i.user}` })], components: [] });
    if (member) {
      await dm(member.user, `🎉 Your Content Creator application in **${i.guild.name}** was accepted! You now have the Content Creator role.`);
      const lounge = channelOf(i.guild, "cclounge");
      if (lounge) await lounge.send({ content: `Welcome to the creator program, ${member}! 🎬`, allowedMentions: { users: [member.id] } }).catch(() => {});
    }
    return log(i.guild, `${i.user.tag} accepted <@${id}> as a Content Creator.`);
  }
  if (arg === "deny") {
    const m = new ModalBuilder().setCustomId(`cc:denied:${id}:${i.message.id}`).setTitle("Deny application");
    m.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("reason").setLabel("Reason (they see it)").setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(500)));
    return i.showModal(m);
  }
}

export async function onCreatorModal(i, parts) {
  const d = data(i.guild);
  if (parts[1] === "form") {
    const app = {
      platform: i.fields.getTextInputValue("platform").trim(),
      link: i.fields.getTextInputValue("link").trim(),
      followers: parseCount(i.fields.getTextInputValue("followers")),
      views: parseCount(i.fields.getTextInputValue("views")),
      about: i.fields.getTextInputValue("about").trim(),
    };
    const misses = ccMisses(app, d.cc);
    const queue = channelOf(i.guild, "applications");
    if (misses.length) {
      await log(i.guild, `Creator application from ${i.user.tag} didn't meet the requirements: ${misses.join(" ")}`);
      return reply(i, `Your application doesn't meet the requirements yet:\n${misses.map((m) => `• ${m}`).join("\n")}\n\nYou can apply again once it does.`);
    }
    if (!queue) return reply(i, "Applications aren't set up yet: an admin needs to run /setup.");
    d.cc.history[i.user.id] = { status: "pending", at: Date.now() };
    save(i.guild);
    const e = new EmbedBuilder()
      .setColor(COLORS.pink)
      .setTitle("Content Creator application")
      .setAuthor({ name: `${i.user.tag} (${i.user.id})`, iconURL: i.user.displayAvatarURL() })
      .addFields(
        { name: "Platform", value: app.platform, inline: true },
        { name: "Followers", value: app.followers.toLocaleString("en"), inline: true },
        { name: "Avg views", value: app.views.toLocaleString("en"), inline: true },
        { name: "Channel", value: app.link },
        { name: "About", value: app.about.slice(0, 1024) },
        { name: "In the server since", value: i.member.joinedTimestamp ? `<t:${Math.floor(i.member.joinedTimestamp / 1000)}:R>` : "—", inline: true },
        { name: "Account made", value: `<t:${Math.floor(i.user.createdTimestamp / 1000)}:R>`, inline: true },
      )
      .setTimestamp();
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`cc:accept:${i.user.id}`).setStyle(ButtonStyle.Success).setLabel("Accept"),
      new ButtonBuilder().setCustomId(`cc:deny:${i.user.id}`).setStyle(ButtonStyle.Danger).setLabel("Deny"),
    );
    await queue.send({ embeds: [e], components: [row] });
    return reply(i, "Application sent! It meets the requirements, and the team will review it. You'll get a DM with the result.");
  }
  if (parts[1] === "denied") {
    const [, , userId, messageId] = parts;
    const why = i.fields.getTextInputValue("reason").trim();
    d.cc.history[userId] = { status: "declined", at: Date.now() };
    save(i.guild);
    const msg = await i.channel.messages.fetch(messageId).catch(() => null);
    if (msg) await msg.edit({ embeds: [EmbedBuilder.from(msg.embeds[0]).setColor(COLORS.red).addFields({ name: "Result", value: `❌ Denied by ${i.user}: ${why}`.slice(0, 1024) })], components: [] });
    const user = await i.client.users.fetch(userId).catch(() => null);
    if (user) await dm(user, `Your Content Creator application in **${i.guild.name}** wasn't accepted this time.\n**Reason:** ${why}\nYou can apply again in 7 days.`);
    await log(i.guild, `${i.user.tag} denied <@${userId}>'s creator application: ${why}`);
    return reply(i, "Denied, and they were told why.");
  }
}
