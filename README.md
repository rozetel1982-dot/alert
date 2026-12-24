# Malcam: Worker and Recruiter Management Platform

Recruiters, workers, follow-ups, training and Telegram reminders, shared by the whole team.

## Setup

Add these environment variables to the Netlify project, then deploy again.

| Name | Needed | What it is |
| --- | --- | --- |
| `TEAM_USERS` | For the team | Who can sign in: `name:password,name:password`. Passwords cannot contain a comma. Use long passwords. |
| `TELEGRAM_BOT_TOKEN` | For Telegram | The token BotFather gives you after `/newbot`. |
| `STAFF_CHAT_IDS` | For Telegram | Who gets "needs help" alerts and replies: chat numbers separated by commas. Send `/id` to the bot to see yours. |
| `SESSION_SECRET` | No | Signs the sign-in cookie. A random one is made and kept in storage if this is empty. |
| `TELEGRAM_WEBHOOK_SECRET` | No | Proves messages come from Telegram. Made from the bot token if this is empty. |
| `SETUP_KEY` | No | Lets you open `/api/tg-setup?key=...` without signing in. |

### Who can open the app

- **Without `TEAM_USERS`:** only people who can open this private Netlify project. They go straight in with their Netlify login. If the project is made public before `TEAM_USERS` is set, nobody can get in.
- **With `TEAM_USERS`:** each person signs in with their name and password. Make the project public if they have no Netlify login.

### Scan ID card

Claude reads the photo and fills in the form, through Netlify AI Gateway. There is no key to add. Each scan uses the Netlify team's credits. The photos are sent to Anthropic, which keeps data for 30 days with the model used here, so scan a card only with the person's permission.

### Connect the Telegram bot

1. Add `TELEGRAM_BOT_TOKEN` and deploy to production.
2. The site must be public. Telegram cannot reach a private project.
3. Sign in on the live site, then open `/api/tg-setup` once. It should answer `"ok": true`. Do this again if you change the token or the site address.
4. In the app, open a follow-up, press **Message**, then **Make invitation link**, and send the link to the person. Each link works once.

Reminders go out within 5 minutes of the due time (Cambodia time), only from the live site.

## Good to know

- Changing or removing a password in `TEAM_USERS` signs that person out after the next deploy.
- Preview deploys have their own empty storage. Records added in a preview do not appear on the live site.

## Files

- `public/`: the app, the sign-in page and `shim.js`, which connects the app to the API
- `netlify/functions/`: the API, Telegram webhook and scheduled reminders
- `netlify/lib/`: shared code for sign-in, storage and Telegram
- `tests/`: `npm test`. For the browser test, run `node tests/serve.mjs`, then `node tests/ui.cjs` (needs Playwright)
