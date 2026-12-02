// The server /setup builds: roles, then categories and their channels. Running it again only adds
// what's missing and fixes permissions; nothing is deleted. Channels are found by their exact name.
import { PermissionFlagsBits as P, ChannelType } from "discord.js";

export const ROLES = {
  mod: { name: "Moderator", color: 0x8b5cf6, hoist: true, permissions: [P.ManageMessages, P.ManageThreads, P.KickMembers, P.ModerateMembers, P.ManageNicknames, P.MuteMembers, P.MoveMembers] },
  beta: { name: "Beta Tester", color: 0x3b82f6, hoist: true, permissions: [] },
  updates: { name: "Update Pings", color: 0, hoist: false, permissions: [] },
};

/** Who may write: everyone, or only staff (and the bot). */
const READ_ONLY = "read-only";
const STAFF_ONLY = "staff-only";

export const CATEGORIES = [
  {
    name: "Start here",
    channels: [
      { key: "welcome", name: "👋・welcome", mode: READ_ONLY, topic: "What VoidManager is and where to get it." },
      { key: "rules", name: "📜・rules", mode: READ_ONLY, topic: "Keep it friendly." },
      { key: "announcements", name: "📣・announcements", mode: READ_ONLY, topic: "New VoidManager releases, posted by the bot." },
      { key: "roles", name: "🎭・roles", mode: READ_ONLY, topic: "Pick the pings you want." },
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
    name: "Hangout",
    channels: [{ key: "lounge", name: "🔊・Lounge", voice: true }],
  },
  {
    name: "Support",
    channels: [
      { key: "support", name: "🆘・support", mode: READ_ONLY, topic: "Press Open a ticket: a private thread with the team." },
      { key: "bugs", name: "🐞・bug-reports", forum: true, topic: "One post per bug. /bug opens a form." },
      { key: "ideas", name: "💡・suggestions", forum: true, topic: "One post per idea. /suggest opens a form." },
    ],
  },
  {
    name: "Staff",
    staff: true,
    channels: [
      { key: "staff", name: "🛡️・staff", mode: STAFF_ONLY },
      { key: "log", name: "🤖・bot-log", mode: STAFF_ONLY, topic: "Tickets, reports and setup runs." },
    ],
  },
];

/** Every channel by key. */
export const CHANNELS = Object.fromEntries(CATEGORIES.flatMap((c) => c.channels.map((ch) => [ch.key, { ...ch, staff: c.staff || ch.mode === STAFF_ONLY }])));

/** The permission overwrites for one channel: @everyone, the Moderator role and the bot. */
export function overwritesFor(ch, { everyone, mod, me }) {
  const staffAllow = [P.ViewChannel, P.SendMessages, P.ManageMessages, P.ManageThreads, P.SendMessagesInThreads];
  const meAllow = [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.ReadMessageHistory, P.ManageMessages, P.ManageThreads, P.CreatePrivateThreads, P.SendMessagesInThreads, P.MentionEveryone];
  const o = [
    { id: mod, allow: staffAllow },
    { id: me, allow: meAllow },
  ];
  if (ch.staff) o.push({ id: everyone, deny: [P.ViewChannel] });
  else if (ch.mode === READ_ONLY) o.push({ id: everyone, allow: [P.ViewChannel, P.ReadMessageHistory], deny: [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads, P.AddReactions] });
  else if (ch.voice) o.push({ id: everyone, allow: [P.ViewChannel, P.Connect, P.Speak] });
  else o.push({ id: everyone, allow: [P.ViewChannel] });
  return o;
}

export const channelType = (ch) => (ch.voice ? ChannelType.GuildVoice : ch.forum ? ChannelType.GuildForum : ChannelType.GuildText);
