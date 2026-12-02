// The slash commands, as Discord registers them. Staff commands are hidden from members who lack the
// permission (server admins can change who sees them in Server Settings › Integrations).
import { ChannelType, PermissionFlagsBits as P, SlashCommandBuilder } from "discord.js";
import { FAQ_CHOICES } from "./faq.js";

const staff = (b, perm) => b.setDefaultMemberPermissions(perm).setDMPermission(false);
const user = (o, d = "Who") => o.setName("user").setDescription(d).setRequired(true);
const reason = (o) => o.setName("reason").setDescription("Why (they see it)").setMaxLength(400);

export const COMMANDS = [
  // ---- VoidManager ----
  new SlashCommandBuilder().setName("download").setDescription("Get the newest VoidManager installer"),
  new SlashCommandBuilder()
    .setName("changelog")
    .setDescription("What changed in a VoidManager version")
    .addStringOption((o) => o.setName("version").setDescription("Like 1.1.0 (the newest when left out)")),
  new SlashCommandBuilder()
    .setName("faq")
    .setDescription("Quick answers to common questions")
    .addStringOption((o) => o.setName("topic").setDescription("What about").setRequired(true).addChoices(...FAQ_CHOICES)),
  new SlashCommandBuilder().setName("bug").setDescription("Report a bug in VoidManager"),
  new SlashCommandBuilder().setName("suggest").setDescription("Suggest an idea for VoidManager"),
  new SlashCommandBuilder().setName("status").setDescription("The bot's status and VoidManager's newest version"),
  new SlashCommandBuilder()
    .setName("userinfo")
    .setDescription("About a member: joined, created, roles, warnings")
    .addUserOption((o) => o.setName("user").setDescription("Who (you when left out)")),
  new SlashCommandBuilder().setName("serverinfo").setDescription("About this server"),

  // ---- Setup ----
  staff(new SlashCommandBuilder().setName("setup").setDescription("Build or repair the whole server: roles, channels, panels, AutoMod"), P.Administrator),
  staff(
    new SlashCommandBuilder()
      .setName("announce")
      .setDescription("Post an announcement (a form opens)")
      .addStringOption((o) =>
        o.setName("ping").setDescription("Who to ping").addChoices({ name: "Nobody", value: "none" }, { name: "Update Pings", value: "updates" }, { name: "Giveaway Pings", value: "giveaways" }, { name: "@everyone", value: "everyone" }),
      )
      .addChannelOption((o) => o.setName("channel").setDescription("Where (announcements when left out)").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),
    P.ManageGuild,
  ),

  // ---- Moderation ----
  staff(new SlashCommandBuilder().setName("warn").setDescription("Warn a member").addUserOption(user).addStringOption((o) => reason(o).setRequired(true)), P.ModerateMembers),
  staff(new SlashCommandBuilder().setName("warnings").setDescription("A member's warnings").addUserOption(user), P.ModerateMembers),
  staff(
    new SlashCommandBuilder()
      .setName("clearwarnings")
      .setDescription("Remove a member's warnings")
      .addUserOption(user)
      .addIntegerOption((o) => o.setName("number").setDescription("Only this one (from /warnings); all when left out").setMinValue(1)),
    P.ModerateMembers,
  ),
  staff(
    new SlashCommandBuilder()
      .setName("timeout")
      .setDescription("Time a member out")
      .addUserOption(user)
      .addStringOption((o) => o.setName("duration").setDescription("Like 10m, 2h, 1d (up to 28d)").setRequired(true))
      .addStringOption(reason),
    P.ModerateMembers,
  ),
  staff(new SlashCommandBuilder().setName("untimeout").setDescription("End a member's timeout").addUserOption(user), P.ModerateMembers),
  staff(new SlashCommandBuilder().setName("kick").setDescription("Kick a member").addUserOption(user).addStringOption(reason), P.KickMembers),
  staff(
    new SlashCommandBuilder()
      .setName("ban")
      .setDescription("Ban a member")
      .addUserOption(user)
      .addStringOption(reason)
      .addIntegerOption((o) => o.setName("delete_days").setDescription("Delete their messages from the last N days (0-7)").setMinValue(0).setMaxValue(7)),
    P.BanMembers,
  ),
  staff(
    new SlashCommandBuilder()
      .setName("unban")
      .setDescription("Unban someone")
      .addStringOption((o) => o.setName("user_id").setDescription("Their user ID").setRequired(true))
      .addStringOption(reason),
    P.BanMembers,
  ),
  staff(
    new SlashCommandBuilder()
      .setName("purge")
      .setDescription("Delete recent messages here")
      .addIntegerOption((o) => o.setName("amount").setDescription("How many (1-100)").setRequired(true).setMinValue(1).setMaxValue(100))
      .addUserOption((o) => o.setName("user").setDescription("Only this member's")),
    P.ManageMessages,
  ),
  staff(
    new SlashCommandBuilder()
      .setName("slowmode")
      .setDescription("Set slowmode here")
      .addIntegerOption((o) => o.setName("seconds").setDescription("0 turns it off (max 21600)").setRequired(true).setMinValue(0).setMaxValue(21600)),
    P.ManageChannels,
  ),
  staff(new SlashCommandBuilder().setName("lock").setDescription("Stop members posting here").addStringOption(reason), P.ManageChannels),
  staff(new SlashCommandBuilder().setName("unlock").setDescription("Let members post here again"), P.ManageChannels),

  // ---- Tickets ----
  staff(
    new SlashCommandBuilder()
      .setName("ticket")
      .setDescription("Manage this ticket")
      .addSubcommand((s) => s.setName("add").setDescription("Add someone to this ticket").addUserOption(user))
      .addSubcommand((s) => s.setName("remove").setDescription("Take someone out of this ticket").addUserOption(user))
      .addSubcommand((s) => s.setName("close").setDescription("Close this ticket and save its transcript")),
    P.ManageMessages,
  ),

  // ---- Giveaways ----
  staff(
    new SlashCommandBuilder()
      .setName("giveaway")
      .setDescription("Run giveaways")
      .addSubcommand((s) =>
        s
          .setName("start")
          .setDescription("Start a giveaway")
          .addStringOption((o) => o.setName("prize").setDescription("What they win").setRequired(true).setMaxLength(200))
          .addStringOption((o) => o.setName("duration").setDescription("Like 30m, 12h, 3d").setRequired(true))
          .addIntegerOption((o) => o.setName("winners").setDescription("How many win (default 1)").setMinValue(1).setMaxValue(20))
          .addRoleOption((o) => o.setName("required_role").setDescription("Only members with this role can enter"))
          .addStringOption((o) => o.setName("details").setDescription("Anything else to know").setMaxLength(500))
          .addChannelOption((o) => o.setName("channel").setDescription("Where (giveaways when left out)").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),
      )
      .addSubcommand((s) => s.setName("end").setDescription("End a giveaway now").addStringOption((o) => o.setName("message_id").setDescription("The giveaway's message ID").setRequired(true)))
      .addSubcommand((s) =>
        s
          .setName("reroll")
          .setDescription("Pick new winners")
          .addStringOption((o) => o.setName("message_id").setDescription("The giveaway's message ID").setRequired(true))
          .addIntegerOption((o) => o.setName("winners").setDescription("How many (default: as many as before)").setMinValue(1).setMaxValue(20)),
      )
      .addSubcommand((s) => s.setName("cancel").setDescription("Cancel a giveaway with no winners").addStringOption((o) => o.setName("message_id").setDescription("The giveaway's message ID").setRequired(true)))
      .addSubcommand((s) => s.setName("list").setDescription("Running giveaways")),
    P.ManageGuild,
  ),

  // ---- Content Creator program ----
  new SlashCommandBuilder()
    .setName("creator")
    .setDescription("The Content Creator program")
    .setDMPermission(false)
    .addSubcommand((s) => s.setName("requirements").setDescription("What it takes to become a Content Creator"))
    .addSubcommand((s) =>
      s
        .setName("set")
        .setDescription("Staff: change the requirements")
        .addIntegerOption((o) => o.setName("followers").setDescription("Minimum followers or subscribers").setMinValue(0))
        .addIntegerOption((o) => o.setName("views").setDescription("Minimum average views").setMinValue(0))
        .addStringOption((o) => o.setName("platforms").setDescription("Comma-separated, like YouTube, TikTok, Twitch").setMaxLength(200))
        .addStringOption((o) => o.setName("extra").setDescription("Other rules shown on the panel").setMaxLength(800))
        .addBooleanOption((o) => o.setName("open").setDescription("Taking applications")),
    )
    .addSubcommand((s) => s.setName("remove").setDescription("Staff: take the Content Creator role away").addUserOption(user).addStringOption(reason)),
].map((c) => c.toJSON());
