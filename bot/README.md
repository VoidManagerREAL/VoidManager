# VoidManager bot

The Discord bot of VoidManager's server. One `/setup` builds the whole server, and then it runs it:
tickets, the Content Creator program, giveaways, moderation with AutoMod, role buttons, bug reports and
ideas, FAQs, a member count, welcomes, logs, and an announcement for each new VoidManager release.

## /setup

Admins only, and safe to run again: it adds what's missing, fixes permissions and refreshes the panels,
and never deletes anything of yours. It makes:

- **Roles**: Moderator, Content Creator, Beta Tester, Update Pings, Giveaway Pings, Member (given to
  everyone, and to each new member)
- **Start here**: welcome (download buttons), rules, announcements, roles (ping buttons), giveaways
- **Community**: general, showcase, off-topic
- **Content Creators**: creator-program (perks, requirements and the Apply button), creator-videos
  (everyone reads, creators post), creator-lounge (creators and staff only)
- **Hangout**: Lounge (voice)
- **Support**: support (the ticket menu), bug-reports and suggestions (forums in a Community server)
- **Tickets**: where each ticket gets its own private channel
- **Staff** (Moderators only): staff, bot-log, mod-log, creator-applications, ticket-transcripts, bot-data
- A **👥 Members** counter at the top
- **AutoMod** rules (Discord's own, so they work even while the bot is offline): scams and cookie
  loggers, invite links, mention spam, slurs and explicit content, and spam. Staff are exempt; every
  block shows up in mod-log.

## Commands

| Command | Who | What it does |
| --- | --- | --- |
| `/setup` | Admins | Builds or repairs the server (above). |
| `/announce [ping] [channel]` | Manage Server | A form; posts an announcement embed, with an optional ping. |
| `/warn`, `/warnings`, `/clearwarnings` | Timeout Members | Warnings with case numbers. 3 warnings mean a 1-hour timeout, 5 a kick. |
| `/timeout`, `/untimeout` | Timeout Members | Durations like `10m`, `2h`, `3d` (up to 28 days). |
| `/kick`, `/ban`, `/unban` | Kick / Ban Members | The member is told why by DM first. |
| `/purge amount [user]` | Manage Messages | Deletes up to 100 recent messages here. |
| `/slowmode`, `/lock`, `/unlock` | Manage Channels | For the channel you're in. |
| `/ticket add`, `remove`, `close` | Manage Messages | Inside a ticket. |
| `/giveaway start`, `end`, `reroll`, `cancel`, `list` | Manage Server | Giveaways with an Enter button, optional role-only entry, several winners; they end on time even after a restart. |
| `/creator requirements` | Everyone | The creator program's requirements. |
| `/creator set`, `remove` | Manage Server / Roles | Change the requirements (followers, average views, platforms, extra rules, open or closed), or take the role away. |
| `/download`, `/changelog`, `/faq`, `/status` | Everyone | VoidManager's installer, release notes, quick answers. |
| `/bug`, `/suggest` | Everyone | A form; the result becomes a post in bug-reports or suggestions. |
| `/userinfo`, `/serverinfo` | Everyone | About a member or the server. |

Staff commands only show for members with the permission. Server Settings › Integrations › the bot
changes who sees what.

### Tickets

Members pick a topic in support (help, bug, report a member, creator question, partnership, other) and
describe it; the bot opens a private channel under Tickets for them and the Moderators. Staff can
claim it; closing it saves a transcript in ticket-transcripts, DMs a copy to the member, and deletes the
channel. One open ticket per member.

### Content Creator program

The Apply button opens a form: platform, channel link, followers, average views, and what they make.
Answers that miss the requirements are turned away at once with what's missing; the rest go to
creator-applications with Accept and Deny. Accept gives the Content Creator role; Deny asks for a reason.
Both are DMed. Someone denied can apply again after 7 days.

### Where it keeps things

Warnings, cases, giveaways, open tickets and the creator settings are saved as a file in bot-data, so they
survive restarts (Render's free disk doesn't). Don't post in or clear that channel.

## Running it

Needs Node 20 or newer, and these environment variables:

| Variable | |
| --- | --- |
| `DISCORD_TOKEN` | Required. The bot's token (Developer Portal › your app › Bot › Reset Token). Keep it secret. |
| `GITLAB_PROJECT` | Only with `RELEASES_FROM=gitlab`: the `group/name` of a GitLab project to read releases from. |
| `RELEASES_FROM` | `github` (default) or `gitlab`. |
| `GITHUB_REPO`, `GITHUB_TOKEN` | The repository (default `VoidManagerREAL/VoidManager`), and an optional token for a higher rate limit. |
| `PORT` | The health page's port (Render sets it). |

```
cd bot
npm ci
DISCORD_TOKEN=... npm start
```

In the Developer Portal › your app › Bot, turn on **Server Members Intent** (greetings, the Member
role, the member count) and **Message Content Intent** (logging deleted and edited messages). The bot
still runs without them, minus those parts.

Invite it with the `bot` and `applications.commands` scopes and the **Administrator** permission, then
drag its role to the top of the role list so it can moderate everyone below it. Run `/setup`.

### On Render

New › Blueprint › this repository: `render.yaml` sets up the `voidmanager-bot` service, and Render asks
for `DISCORD_TOKEN`. Or by hand: New › Web Service › this repository, Root Directory `bot`, Runtime
Node, Build Command `npm ci`, Start Command `npm start`, Health Check Path `/`, and `DISCORD_TOKEN`
under Environment.

Render's free plan stops a service after 15 minutes without web traffic, which takes the bot
offline. Either pick the Starter plan, or point a free uptime monitor (UptimeRobot, Better Stack) at
the service's address every 5 minutes so it stays up.

## Tests

`npm test` checks the layout, permissions, commands and release helpers without Discord.
