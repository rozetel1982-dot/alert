/* "Send now" button: sends one follow-up to the person through the bot. */
import { denied, json, userOf } from "../lib/auth.mjs";
import { byId, readCol, updateCol } from "../lib/store.mjs";
import { markSent, nameOf, sendReminder } from "../lib/telegram.mjs";

export default async (req, context) => {
  if (!(await userOf(req, context))) return denied();
  let id;
  try { id = (await req.json()).taskId; } catch { /* handled below */ }
  const no = (reason) => json({ ok: false, reason });

  const [tasks, map] = await Promise.all([readCol("tasks"), readCol("tgmap")]);
  const task = byId(tasks.docs, id);
  if (!task) return no("This follow-up no longer exists.");
  if (task.status !== "open") return no("This follow-up is already done.");
  const link = map.docs.find((m) => m.who === task.who);
  if (!link) return no("This person is not connected to the bot yet. Send the invitation link first.");
  const name = await nameOf(task.who);
  if (!name) return no("This person was removed.");

  const res = await sendReminder(link.chat, task, name);
  await updateCol("tasks", (docs) => { const t = byId(docs, id); if (!t) return false; markSent(t, res); });
  return res.ok ? json({ ok: true }) : no(res.error_code === 403 ? "This person blocked the bot." : "Telegram could not send it: " + res.description);
};

export const config = { path: "/api/tgsend", method: "POST" };
