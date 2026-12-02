# VoidManager bot

The Discord bot of VoidManager's server. It builds the server's channels and roles, hands out roles from
buttons, opens private support tickets, takes bug reports and ideas through forms, answers common
questions, and announces each new VoidManager release from GitLab.

## Commands

| Command | What it does |
| --- | --- |
| `/setup` | Builds the server: roles (Moderator, Beta Tester, Update Pings), the channels below, and the panels in welcome, rules, roles and support. Admins only. Safe to run again: it adds what's missing and fixes permissions, and never deletes. |
| `/download` | The newest installer. |
| `/changelog [version]` | A version's release notes. |
| `/faq topic` | Quick answers: installing, the SmartScreen warning, account safety, multiple clients, phone, macros, updating. |
| `/bug`, `/suggest` | A form; the result becomes a post in bug-reports or suggestions. |
| `/status` | Uptime, ping and the newest version. |

New releases are posted in announcements (with an Update Pings mention) within 10 minutes of being
published, once each.

## Channels `/setup` makes

- **Start here**: welcome, rules, announcements, roles (read-only)
- **Community**: general, showcase, off-topic
- **Support**: support (the ticket button), bug-reports and suggestions (forums in a Community
  server, else plain channels)
- **Staff** (Moderators only): staff, bot-log

## Running it

Needs Node 20 or newer, and these environment variables:

| Variable | |
| --- | --- |
| `DISCORD_TOKEN` | Required. The bot's token (Developer Portal › your app › Bot › Reset Token). Keep it secret. |
| `GITLAB_PROJECT` | `group/name` of VoidManager's GitLab project, where releases are read. Default `voidflarerblx/voidmanager`. |
| `RELEASES_FROM` | `gitlab` (default) or `github`. |
| `GITHUB_REPO`, `GITHUB_TOKEN` | Only with `RELEASES_FROM=github`: the repository, and an optional token for a higher rate limit. |
| `PORT` | The health page's port (Render sets it). |

```
cd bot
npm ci
DISCORD_TOKEN=... npm start
```

In the Developer Portal, under Bot, turn on **Server Members Intent** so new members are greeted
(the bot runs without it, minus the greeting).

### On Render

New › Web Service › this repository, then: Root Directory `bot`, Runtime Node, Build Command
`npm ci`, Start Command `npm start`, Health Check Path `/`, and `DISCORD_TOKEN` under Environment.

Render's free plan stops a service after 15 minutes without web traffic, which takes the bot
offline. Either pick the Starter plan, or point a free uptime monitor (UptimeRobot, Better Stack) at
the service's address every 5 minutes so it stays up.

## Tests

`npm test` checks the layout, permissions, commands and release helpers without Discord.
