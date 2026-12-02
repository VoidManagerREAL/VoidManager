// Discord's own AutoMod, set up by /setup: it blocks before anyone sees the message, even while the bot
// is offline. Staff are exempt, and every block is reported in #mod-log.
import { AutoModerationActionType as A, AutoModerationRuleEventType as E, AutoModerationRuleKeywordPresetType as K, AutoModerationRuleTriggerType as T, PermissionFlagsBits as P } from "discord.js";

/** The rules, by name: /setup creates the missing ones and updates the rest. */
export function automodRules({ logChannel, exempt }) {
  const actions = (msg) => [
    { type: A.BlockMessage, metadata: { customMessage: msg } },
    ...(logChannel ? [{ type: A.SendAlertMessage, metadata: { channel: logChannel } }] : []),
  ];
  return [
    {
      name: "VoidManager: scams and cookie loggers",
      triggerType: T.Keyword,
      triggerMetadata: {
        keywordFilter: ["*roblosecurity*", "*free robux*", "*robux generator*", "*robux gen*", "*free nitro*", "*nitro gift*", "*steamcommunity.ru*", "*discord-gift*", "*discordgift*", "*grabify*", "*iplogger*"],
      },
      actions: actions("That looks like a scam or a cookie logger, so it was blocked. Never share cookies."),
    },
    {
      name: "VoidManager: invite links",
      triggerType: T.Keyword,
      triggerMetadata: { regexPatterns: ["(discord\\.gg|discord(app)?\\.com/invite)/[a-z0-9-]+"] },
      actions: actions("Invite links to other servers aren't allowed here."),
    },
    {
      name: "VoidManager: mention spam",
      triggerType: T.MentionSpam,
      triggerMetadata: { mentionTotalLimit: 6, mentionRaidProtectionEnabled: true },
      actions: [...actions("Too many mentions in one message."), { type: A.Timeout, metadata: { durationSeconds: 600 } }],
    },
    {
      name: "VoidManager: slurs and explicit content",
      triggerType: T.KeywordPreset,
      triggerMetadata: { presets: [K.Slurs, K.SexualContent] },
      actions: actions("That language isn't allowed here."),
    },
    {
      name: "VoidManager: spam",
      triggerType: T.Spam,
      triggerMetadata: {},
      actions: actions("That message looks like spam."),
    },
  ].map((r) => ({ ...r, eventType: E.MessageSend, enabled: true, exemptRoles: exempt, reason: "VoidManager /setup" }));
}

/** Creates or updates the rules; returns how many are in place. */
export async function ensureAutomod(guild, { logChannel, exempt }) {
  if (!guild.members.me.permissions.has(P.ManageGuild)) return { ok: 0, note: "AutoMod skipped: I need Manage Server." };
  const existing = await guild.autoModerationRules.fetch().catch(() => null);
  let ok = 0;
  const failed = [];
  for (const rule of automodRules({ logChannel, exempt })) {
    const found = existing?.find((r) => r.name === rule.name) ?? existing?.find((r) => r.triggerType === rule.triggerType && (rule.triggerType === T.Spam || rule.triggerType === T.MentionSpam || rule.triggerType === T.KeywordPreset));
    try {
      if (found) {
        const { triggerType, ...edit } = rule;
        await found.edit(edit);
      } else await guild.autoModerationRules.create(rule);
      ok++;
    } catch (e) {
      failed.push(`${rule.name.replace("VoidManager: ", "")} (${e.message})`);
    }
  }
  return { ok, note: failed.length ? `AutoMod rules not set: ${failed.join("; ")}.` : "" };
}
