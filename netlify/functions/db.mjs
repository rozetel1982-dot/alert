import { createHash } from "node:crypto";
import { denied, json, userOf } from "../lib/auth.mjs";
import { byId, readCol, updateCol } from "../lib/store.mjs";

const WRITE = ["agents", "workers", "tasks", "courses", "acprog", "aceval", "tglink"];
const READ = [...WRITE, "tgmap"]; /* tgmap is filled in only by the Telegram webhook */
const ID = /^[\w-]{1,120}$/;
const MAX = 1_000_000;

/* Only the server writes these. A browser holding an older copy must not wipe them. */
const BOT_FIELDS = ["tgSent", "tgFor", "tgErr", "tgMsgs", "reply"];

const bad = (error, status = 400) => json({ error }, status);

export default async (req, context) => {
  if (!(await userOf(req, context))) return denied();
  const q = new URL(req.url).searchParams;

  if (req.method === "GET") {
    const col = q.get("col");
    if (!READ.includes(col)) return bad("Unknown collection.");
    const { docs, etag } = await readCol(col);
    const tag = createHash("sha256").update(col + etag).digest("hex").slice(0, 32);
    const headers = { etag: `"${tag}"`, "cache-control": "private, no-cache" };
    /* includes(), because a CDN may add W/ or a suffix to the tag */
    if ((req.headers.get("if-none-match") || "").includes(tag)) return new Response(null, { status: 304, headers });
    return json({ docs }, 200, headers);
  }

  if (req.method === "PUT") {
    const raw = await req.text();
    if (raw.length > MAX) return bad("This record is too large.", 413);
    let b;
    try { b = JSON.parse(raw); } catch { b = null; }
    if (!WRITE.includes(b?.col)) return bad("Unknown collection.");
    if (!ID.test(b.id ?? "") || !b.data || typeof b.data !== "object" || Array.isArray(b.data)) return bad("Record is not valid.");
    await updateCol(b.col, (docs) => {
      const doc = { ...b.data, id: b.id }, i = docs.findIndex((d) => d.id === b.id);
      if (i < 0) { docs.push(doc); return; }
      if (b.col === "tasks") for (const f of BOT_FIELDS) { if (f in docs[i]) doc[f] = docs[i][f]; else delete doc[f]; }
      docs[i] = doc;
    });
    return json({ ok: true });
  }

  if (req.method === "DELETE") {
    const col = q.get("col"), id = q.get("id");
    if (!WRITE.includes(col)) return bad("Unknown collection.");
    await updateCol(col, (docs) => {
      if (!byId(docs, id)) return false;
      docs.splice(docs.findIndex((d) => d.id === id), 1);
    });
    return json({ ok: true });
  }

  return bad("Method not allowed.", 405);
};

export const config = { path: "/api/db" };
