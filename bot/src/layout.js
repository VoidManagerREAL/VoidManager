// The server /setup builds: roles, then categories and their channels. Running it again only adds
// what's missing and fixes permissions; nothing is deleted. Channels are found by their exact name.
import { PermissionFlagsBits as P, ChannelType } from "discord.js";

export const ROLES = {
  mod: { name: "Moderator", color: 0x8b5cf6, hoist: true, permissions: [P.ManageMessages, P.ManageThreads, P.KickMembers, P.ModerateMembers, P.ManageNicknames, P.MuteMembers, P.MoveMembers] },
  beta: { name: "Beta Tester", color: 0x3b82f6, hoist: true, permissions: [] },
  updates: { name: "Update Pings", color: 0, hoist: false, permissions: [] },
  cc: { name: "Content Creator", color: 0xec4899, hoist: true, permissions: [] },
  giveaways: { name: "Giveaway Pings", color: 0, hoist: false, permissions: [] },
  member: { name: "Member", color: 0, hoist: false, permissions: [] },
};

/** Who may write: everyone, or only staff (and the bot). */
const READ_ONLY = "read-only";
const STAFF_ONLY = "staff-only";
/** Everyone reads; only Content Creators (and staff) post. */
const CC_POST = "cc-post";
/** Only Content Creators (and staff) see it. */
const CC_ONLY = "cc-only";

export const CATEGORIES = [
  {
    name: "Start here",
    channels: [
      { key: "welcome", name: "👋・welcome", mode: READ_ONLY, topic: "What VoidManager is and where to get it." },
      { key: "rules", name: "📜・rules", mode: READ_ONLY, topic: "Keep it friendly." },
      { key: "announcements", name: "📣・announcements", mode: READ_ONLY, topic: "New VoidManager releases, posted by the bot." },
      { key: "roles", name: "🎭・roles", mode: READ_ONLY, topic: "Pick the pings you want." },
      { key: "giveaways", name: "🎉・giveaways", mode: READ_ONLY, topic: "Press Enter on a giveaway to join it." },
    ],
  },
  {
    name: "Community",
    channels: [
      { key: "general", name: "💬・general", topic: "Talk about VoidManager, alts and Roblox." },
      { key: "showcase", name: "📸・showcase", topic: "Show off your setup: how many clients, which layout." },
      { key: "offtopic", name: "🎲・off-topic", topic: "Anything else." },
    ],
  },
  {
    name: "Content Creators",
    channels: [
      { key: "ccinfo", name: "🎬・creator-program", mode: READ_ONLY, topic: "What you get, what it takes, and the Apply button." },
      { key: "cccontent", name: "📺・creator-videos", mode: CC_POST, topic: "Videos and streams from our Content Creators." },
      { key: "cclounge", name: "🎥・creator-lounge", mode: CC_ONLY, topic: "Content Creators and staff only." },
    ],
  },
  {
    name: "Hangout",
    channels: [{ key: "lounge", name: "🔊・Lounge", voice: true }],
  },
  {
    name: "Support",
    channels: [
      { key: "support", name: "🆘・support", mode: READ_ONLY, topic: "Pick what you need help with: a private ticket with the team." },
      { key: "bugs", name: "🐞・bug-reports", forum: true, topic: "One post per bug. /bug opens a form." },
      { key: "ideas", name: "💡・suggestions", forum: true, topic: "One post per idea. /suggest opens a form." },
    ],
  },
  {
    name: "Tickets",
    staff: true,
    tickets: true,
    channels: [],
  },
  {
    name: "Staff",
    staff: true,
    channels: [
      { key: "staff", name: "🛡️・staff", mode: STAFF_ONLY },
      { key: "log", name: "🤖・bot-log", mode: STAFF_ONLY, topic: "Joins, leaves, tickets, reports and setup runs." },
      { key: "modlog", name: "🔨・mod-log", mode: STAFF_ONLY, topic: "Warnings, timeouts, kicks, bans and AutoMod." },
      { key: "applications", name: "📝・creator-applications", mode: STAFF_ONLY, topic: "Content Creator applications to accept or deny." },
      { key: "transcripts", name: "🗂️・ticket-transcripts", mode: STAFF_ONLY, topic: "A transcript of every closed ticket." },
      { key: "data", name: "💾・bot-data", mode: STAFF_ONLY, topic: "The bot's memory. Don't post or delete here." },
    ],
  },
];

/** Every channel by key. */
export const CHANNELS = Object.fromEntries(CATEGORIES.flatMap((c) => c.channels.map((ch) => [ch.key, { ...ch, staff: c.staff || ch.mode === STAFF_ONLY }])));

/** The permission overwrites for one channel: @everyone, the Moderator role and the bot. */
export function overwritesFor(ch, { everyone, mod, me, cc }) {
  const staffAllow = [P.ViewChannel, P.SendMessages, P.ManageMessages, P.ManageThreads, P.SendMessagesInThreads];
  const meAllow = [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.ReadMessageHistory, P.ManageMessages, P.ManageThreads, P.CreatePrivateThreads, P.SendMessagesInThreads, P.MentionEveryone];
  const o = [
    { id: mod, allow: staffAllow },
    { id: me, allow: meAllow },
  ];
  const creatorAllow = [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles, P.ReadMessageHistory, P.AddReactions];
  if (ch.staff) o.push({ id: everyone, deny: [P.ViewChannel] });
  else if (ch.mode === CC_ONLY) {
    o.push({ id: everyone, deny: [P.ViewChannel] });
    if (cc) o.push({ id: cc, allow: creatorAllow });
  } else if (ch.mode === CC_POST) {
    o.push({ id: everyone, allow: [P.ViewChannel, P.ReadMessageHistory, P.AddReactions], deny: [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads] });
    if (cc) o.push({ id: cc, allow: creatorAllow });
  }
  else if (ch.mode === READ_ONLY) o.push({ id: everyone, allow: [P.ViewChannel, P.ReadMessageHistory], deny: [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads, P.AddReactions] });
  else if (ch.voice) o.push({ id: everyone, allow: [P.ViewChannel, P.Connect, P.Speak] });
  else o.push({ id: everyone, allow: [P.ViewChannel] });
  return o;
}

export const channelType = (ch) => (ch.voice ? ChannelType.GuildVoice : ch.forum ? ChannelType.GuildForum : ChannelType.GuildText);
