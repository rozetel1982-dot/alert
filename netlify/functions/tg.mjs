/* Telegram calls this for every message and button press. */
import { randomBytes } from "node:crypto";
import { json, same } from "../lib/auth.mjs";
import { byId, readCol, updateCol } from "../lib/store.mjs";
import { addDays, hookSecret, nameOf, nowKH, say, tellStaff, tg } from "../lib/telegram.mjs";

const NOT_LINKED = "សូមសុំតំណអញ្ជើញពី Malcam ជាមុនសិន។\nPlease ask Malcam for an invitation link first.";

export default async (req) => {
  const secret = hookSecret();
  if (!secret || !same(req.headers.get("x-telegram-bot-api-secret-token") ?? "", secret)) return json({ error: "Not allowed." }, 401);
  let u;
  try { u = await req.json(); } catch { return json({ ok: true }); }
  if (u?.callback_query) await onButton(u.callback_query);
  else if (u?.message?.chat) await onMessage(u.message);
  return json({ ok: true });
};

async function onMessage(m) {
  const chat = m.chat.id, text = String(m.text || "").trim();
  /* Staff use /id to find the number for STAFF_CHAT_IDS. It also works in a staff group. */
  if (/^\/id\b/.test(text)) return say(chat, "Chat ID: " + chat);
  if (m.chat.type && m.chat.type !== "private") return;
  const start = /^\/start(?:\s+(\S+))?/.exec(text);
  if (start?.[1]) return connect(m, start[1]);

  const whos = await linkedTo(chat);
  if (!whos.length) return say(chat, NOT_LINKED);
  if (start) return say(chat, "អ្នកបានភ្ជាប់រួចហើយ។\nYou are already connected.");
  if (!text) return say(chat, "សូមសរសេរជាអក្សរ។ កុំផ្ញើរូបថតឯកសារនៅទីនេះ។\nPlease write a text message. Do not send photos of documents here.");

  /* Save it on the follow-up they were last reminded about. */
  let title = "", who = whos[0];
  await updateCol("tasks", (docs) => {
    const t = docs.filter((d) => d.status === "open" && whos.includes(d.who))
      .sort((a, b) => (b.tgSent || "").localeCompare(a.tgSent || "") || String(a.due).localeCompare(String(b.due)))[0];
    title = "";
    if (!t) return false;
    title = t.title; who = t.who;
    t.tgMsgs = [...(t.tgMsgs || []), { t: text.slice(0, 1000), at: nowKH() }].slice(-20);
  });
  await tellStaff(`Message from ${(await nameOf(who)) || m.from?.first_name || "someone"}${title ? ` (${title})` : ""}:\n${text}`);
  await say(chat, "អរគុណ។ ក្រុមការងារបានទទួលសាររបស់អ្នក។\nThank you. The team received your message.");
}

const linkedTo = async (chat) => (await readCol("tgmap")).docs.filter((d) => d.chat === chat).map((d) => d.who);

/* Opening an invitation link sends "/start CODE". Each code works once. */
async function connect(m, code) {
  const chat = m.chat.id, link = byId((await readCol("tglink")).docs, code);
  const name = link && (await nameOf(link.who));
  if (!name) {
    /* Telegram can deliver the same press twice, and people press START twice. */
    if ((await linkedTo(chat)).length) return say(chat, "អ្នកបានភ្ជាប់រួចហើយ។\nYou are already connected.");
    return say(chat, "តំណនេះមិនត្រឹមត្រូវ ឬបានប្រើរួចហើយ។ សូមសុំតំណថ្មី។\nThis link is not valid or was already used. Please ask Malcam for a new one.");
  }
  const id = link.who.replace(":", "_"), doc = { id, who: link.who, chat, name: m.from?.first_name || "", at: nowKH() };
  await updateCol("tgmap", (docs) => { const i = docs.findIndex((d) => d.id === id); if (i < 0) docs.push(doc); else docs[i] = doc; });
  await updateCol("tglink", (docs) => { const i = docs.findIndex((d) => d.id === code); if (i < 0) return false; docs.splice(i, 1); });
  await say(chat, `សូមស្វាគមន៍ ${name}! អ្នកនឹងទទួលការរំលឹកពី Malcam នៅទីនេះ។\nWelcome ${name}! You will get reminders from Malcam here.`);
}

/* Buttons under a reminder: r:<task id>:<d done | l tomorrow | h help> */
async function onButton(q) {
  const answer = (text) => tg("answerCallbackQuery", { callback_query_id: q.id, text });
  const m = /^r:([\w-]+):([dlh])$/.exec(q.data || ""), chat = q.message?.chat?.id;
  if (!m || !chat) return answer("");
  const [, id, act] = m, whos = await linkedTo(chat);

  let task = null, was = "";
  await updateCol("tasks", (docs) => {
    const t = byId(docs, id);
    task = null; was = "";
    if (!t || !whos.includes(t.who)) { was = "gone"; return false; }
    if (t.status !== "open") { was = "done"; return false; }
    if (act === "d") {
      Object.assign(t, { status: "done", doneAt: nowKH(), outcome: "reached", reply: "done", fb: t.fb || "Marked done on Telegram" });
      /* Repeating follow-ups continue, the same as when the team presses Done. */
      const rep = +t.rep || 0;
      if (rep > 0) docs.push({ id: randomBytes(8).toString("hex"), who: t.who, wn: t.wn || "", type: t.type, title: t.title, note: "", by: t.by || "", rep,
        status: "open", created: nowKH(), due: addDays(nowKH(), rep) + "T" + t.due.slice(11), prev: t.id });
    } else if (act === "l") {
      const today = nowKH().slice(0, 10), day = t.due.slice(0, 10) > today ? t.due : today;
      t.due = addDays(day, 1) + "T" + t.due.slice(11);
      t.reply = "later";
      delete t.tgSent; delete t.tgFor;
    } else t.reply = "help";
    task = { ...t };
  });
  if (!task) return answer(was === "done" ? "រួចរាល់ហើយ / Already done" : "មិនមាន / Not available");

  if (act === "h") await tellStaff(`Needs help: ${(await nameOf(task.who)) || task.wn || "someone"}\n${task.title}`);
  else await tg("editMessageReplyMarkup", { chat_id: chat, message_id: q.message.message_id });
  await answer({ d: "អរគុណ! / Thank you!", l: "យើងនឹងរំលឹកអ្នកថ្ងៃស្អែក / We will remind you tomorrow", h: "ក្រុមការងារនឹងទាក់ទងអ្នក / The team will contact you" }[act]);
}

export const config = { path: "/api/tg", method: "POST" };
