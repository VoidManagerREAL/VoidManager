// The bot's memory: warnings, mod cases, giveaways, tickets and the Content Creator program, per server.
// Kept in Discord itself, as a JSON file on the bot's newest message in the staff-only #bot-data
// channel, because Render's free disk is wiped every time the service restarts.
import { AttachmentBuilder } from "discord.js";

const FILE = "voidmanager-bot-data.json";
const SAVE_AFTER = 2_000;

export const defaults = () => ({
  cases: 0,
  warnings: {},
  autoWarn: { timeoutAt: 3, timeoutMin: 60, kickAt: 5 },
  giveaways: {},
  tickets: { count: 0, open: {} },
  cc: { open: true, minFollowers: 500, minViews: 200, platforms: ["YouTube", "TikTok", "Twitch"], extra: "", history: {} },
  statsChannel: null,
});

const state = new Map();
const pending = new Map();
let channelFor = () => null;

/** How the store finds a server's #bot-data channel. */
export function bindChannel(fn) {
  channelFor = fn;
}

/** Fills in anything a saved file from an older bot is missing (pure). */
export function merged(saved) {
  const d = defaults();
  if (!saved || typeof saved !== "object") return d;
  return {
    ...d,
    ...saved,
    autoWarn: { ...d.autoWarn, ...saved.autoWarn },
    tickets: { ...d.tickets, ...saved.tickets },
    cc: { ...d.cc, ...saved.cc, history: { ...saved.cc?.history } },
  };
}

/** Reads a server's saved data from #bot-data. */
export async function load(guild) {
  const ch = channelFor(guild);
  let saved = null;
  if (ch) {
    const msgs = await ch.messages.fetch({ limit: 20 }).catch(() => null);
    const mine = msgs?.filter((m) => m.author.id === guild.client.user.id && m.attachments.some((a) => a.name === FILE)).first();
    const url = mine?.attachments.find((a) => a.name === FILE)?.url;
    if (url) saved = await fetch(url, { signal: AbortSignal.timeout(15_000) }).then((r) => r.json()).catch(() => null);
  }
  state.set(guild.id, merged(saved));
  return state.get(guild.id);
}

/** A server's data (defaults until loaded). */
export function data(guild) {
  if (!state.has(guild.id)) state.set(guild.id, defaults());
  return state.get(guild.id);
}

/** Saves a server's data a moment from now; changes made meanwhile go in the same save. */
export function save(guild) {
  clearTimeout(pending.get(guild.id));
  pending.set(
    guild.id,
    setTimeout(async () => {
      pending.delete(guild.id);
      const ch = channelFor(guild);
      if (!ch) return;
      const file = new AttachmentBuilder(Buffer.from(JSON.stringify(data(guild))), { name: FILE });
      const sent = await ch.send({ content: "Bot data. Don't delete or post in this channel.", files: [file] }).catch((e) => console.warn("save:", e.message));
      if (!sent) return;
      const msgs = await ch.messages.fetch({ limit: 20 }).catch(() => null);
      for (const m of msgs?.values() ?? []) if (m.id !== sent.id && m.author.id === guild.client.user.id) await m.delete().catch(() => {});
    }, SAVE_AFTER),
  );
}
