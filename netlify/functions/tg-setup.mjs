/* Open /api/tg-setup once, while signed in, to connect the Telegram bot to this site.
   SETUP_KEY is optional and allows /api/tg-setup?key=... without signing in. */
import { json, same, userOf } from "../lib/auth.mjs";
import { env } from "../lib/env.mjs";
import { botToken, botName, hookSecret, tg } from "../lib/telegram.mjs";

export default async (req, context) => {
  const u = new URL(req.url), key = env("SETUP_KEY");
  if (!(key && same(u.searchParams.get("key") ?? "", key)) && !(await userOf(req, context))) return json({ error: "Sign in first, then open this page again." }, 403);
  if (!botToken()) return json({ ok: false, error: "Add TELEGRAM_BOT_TOKEN to the project first." }, 503);
  const name = await botName();
  if (!name) return json({ ok: false, error: "Telegram did not accept the bot token." }, 502);
  /* URL is the live site's address, so opening this on a preview never points the bot at the preview. */
  const webhook = (env("URL") || u.origin).replace(/^http:/, "https:") + "/api/tg";
  const r = await tg("setWebhook", { url: webhook, secret_token: hookSecret(), allowed_updates: ["message", "callback_query"] });
  return r.ok ? json({ ok: true, bot: "@" + name, webhook }) : json({ ok: false, error: r.description }, 502);
};

export const config = { path: "/api/tg-setup" };
