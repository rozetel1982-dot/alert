/* Telegram bot calls, message texts, and Cambodia time. */
import { createHash } from "node:crypto";
import { env } from "./env.mjs";
import { byId, readCol } from "./store.mjs";

export const botToken = () => env("TELEGRAM_BOT_TOKEN");

/* Proves a webhook call came from Telegram. Made from the bot token unless one is set. */
export const hookSecret = () =>
  env("TELEGRAM_WEBHOOK_SECRET") || (botToken() ? createHash("sha256").update("webhook:" + botToken()).digest("hex") : "");

/* Never throws: gives back Telegram's answer, or { ok: false, description }. */
export async function tg(method, body = {}) {
  if (!botToken()) return { ok: false, description: "The bot is not set up yet." };
  try {
    const r = await fetch(`https://api.telegram.org/bot${botToken()}/${method}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000),
    });
    return await r.json();
  } catch {
    return { ok: false, description: "Could not reach Telegram." };
  }
}
export const say = (chat_id, text, extra = {}) => tg("sendMessage", { chat_id, text, ...extra });

let bot = null;
export async function botName() {
  if (!botToken()) return "";
  if (!bot || bot.token !== botToken()) {
    const r = await tg("getMe");
    if (!r.ok) return "";
    bot = { token: botToken(), name: r.result.username };
  }
  return bot.name;
}

export const staffChats = () => env("STAFF_CHAT_IDS").split(",").map((s) => s.trim()).filter(Boolean);
export const tellStaff = (text) => Promise.all(staffChats().map((c) => say(c, text)));

/* Follow-up times are saved as Cambodia time (UTC+7, no daylight saving): "2026-12-01T09:00" */
export const nowKH = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 16);
export const addDays = (day, n) => new Date(Date.parse(day.slice(0, 10) + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);

/* "agent:a1" -> their name, or null when that person was removed */
export function nameIn(who, agents, workers) {
  const [kind, id] = String(who || "").split(":");
  const p = byId(kind === "agent" ? agents : workers, id);
  return p ? String((kind === "agent" ? p.n : p.nl || p.nk) || "?") : null;
}
export async function nameOf(who) {
  const [a, w] = await Promise.all([readCol("agents"), readCol("workers")]);
  return nameIn(who, a.docs, w.docs);
}

const EN = { call: "Call", email: "Email", meet: "Meeting", follow: "Follow-up" };
const KH = { call: "ទូរស័ព្ទ", email: "អ៊ីមែល", meet: "ការជួបគ្នា", follow: "ការតាមដាន" };

export function sendReminder(chat, task, name) {
  const when = String(task.due || "").replace("T", " ");
  const text = `សួស្តី ${name} នេះជា Malcam។\nរំលឹក៖ ${KH[task.type] || KH.follow}, ${when}\n${task.title}\n\n` +
    `Hello ${name}, this is Malcam.\nReminder: ${EN[task.type] || EN.follow}, ${when}\n${task.title}`;
  const b = (t, a) => ({ text: t, callback_data: `r:${task.id}:${a}` });
  return say(chat, text, { reply_markup: { inline_keyboard: [
    [b("✅ រួចរាល់ / Done", "d")],
    [b("🕘 ស្អែក / Tomorrow", "l"), b("🆘 ជំនួយ / Need help", "h")],
  ] } });
}

/* Writes the result of a reminder onto the task. `tgFor` is the due time it was sent for,
   so changing the due time later makes the reminder go out again. */
export function markSent(task, res) {
  if (res.ok) {
    task.tgSent = nowKH();
    delete task.tgErr;
  } else {
    task.tgErr = res.error_code === 403 ? "This person blocked the bot." : String(res.description || "Could not send.").slice(0, 200);
  }
  /* 400 and 403 will not fix themselves, so do not keep trying the same reminder. */
  if ((res.ok && task.due <= nowKH()) || [400, 403].includes(res.error_code)) task.tgFor = task.due;
}
