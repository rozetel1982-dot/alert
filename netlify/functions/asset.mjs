/* Profile and ID photos. Only signed-in team members can upload or see them. */
import { randomBytes } from "node:crypto";
import { denied, json, userOf } from "../lib/auth.mjs";
import { store } from "../lib/store.mjs";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX = 4_000_000;

export default async (req, context) => {
  if (!(await userOf(req, context))) return denied();

  if (req.method === "POST") {
    const type = (req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!TYPES.includes(type)) return json({ error: "Use a JPG, PNG or WebP photo." }, 415);
    const data = await req.arrayBuffer();
    if (!data.byteLength) return json({ error: "The photo is empty." }, 400);
    if (data.byteLength > MAX) return json({ error: "The photo is too large." }, 413);
    const id = randomBytes(16).toString("hex");
    await store().set("asset/" + id, data, { metadata: { type } });
    return json({ id });
  }

  const id = new URL(req.url).pathname.split("/").pop();
  if (!/^[0-9a-f]{32}$/.test(id)) return json({ error: "Not found." }, 404);

  if (req.method === "DELETE") {
    await store().delete("asset/" + id);
    return json({ ok: true });
  }
  if (req.method !== "GET") return json({ error: "Method not allowed." }, 405);
  const r = await store().getWithMetadata("asset/" + id, { type: "arrayBuffer" });
  if (!r) return json({ error: "Not found." }, 404);
  return new Response(r.data, { headers: {
    "content-type": TYPES.includes(r.metadata.type) ? r.metadata.type : "application/octet-stream",
    "x-content-type-options": "nosniff",
    "cache-control": "private, max-age=600",
  } });
};

export const config = { path: ["/api/asset", "/api/asset/*", "/_blob/*"] };
