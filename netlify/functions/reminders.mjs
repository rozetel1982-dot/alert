/* Every 5 minutes: sends due follow-ups to people who are connected to the bot, once each. */
import { byId, readCol, updateCol } from "../lib/store.mjs";
import { botToken, markSent, nameIn, nowKH, sendReminder } from "../lib/telegram.mjs";

const BATCH = 20, STOP_AFTER = 15_000;

export default async () => {
  if (!botToken()) return;
  const [tasks, map, agents, workers] = await Promise.all(["tasks", "tgmap", "agents", "workers"].map(readCol));
  const now = nowKH(), start = Date.now(), chats = new Map(map.docs.map((m) => [m.who, m.chat]));
  const due = tasks.docs
    .filter((t) => t.status === "open" && t.due && t.due <= now && t.tgFor !== t.due && chats.has(t.who))
    .map((t) => ({ t, name: nameIn(t.who, agents.docs, workers.docs) }))
    .filter((x) => x.name);

  /* Small batches keep under Telegram's limit. Anything left over goes out in the next run. */
  for (let i = 0; i < due.length && Date.now() - start < STOP_AFTER; i += BATCH) {
    const done = await Promise.all(due.slice(i, i + BATCH).map(async ({ t, name }) => ({ t, res: await sendReminder(chats.get(t.who), t, name) })));
    await updateCol("tasks", (docs) => {
      for (const { t, res } of done) {
        const cur = byId(docs, t.id);
        /* If the due time was changed while sending, leave it so the new time gets its own reminder. */
        if (cur && cur.due === t.due) markSent(cur, res);
      }
    });
    if (i + BATCH < due.length) await new Promise((r) => setTimeout(r, 1000));
  }
};

export const config = { schedule: "*/5 * * * *" };
