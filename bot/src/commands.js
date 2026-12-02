// The slash commands, as Discord registers them.
import { PermissionFlagsBits as P, SlashCommandBuilder } from "discord.js";
import { FAQ_CHOICES } from "./faq.js";

export const COMMANDS = [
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
    .setName("setup")
    .setDescription("Build or repair this server's channels, roles and panels")
    .setDefaultMemberPermissions(P.Administrator)
    .setDMPermission(false),
].map((c) => c.toJSON());
