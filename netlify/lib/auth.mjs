/* Team sign-in: names and passwords come from TEAM_USERS, the session is a signed cookie. */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "./env.mjs";
import { store } from "./store.mjs";

const DAYS = 14;
const sha = (s) => createHash("sha256").update(s).digest();
export const same = (a, b) => timingSafeEqual(sha(String(a)), sha(String(b)));

/* TEAM_USERS looks like "saren:password1,pheap:password2" */
export function team() {
  const m = new Map();
  for (const part of env("TEAM_USERS").split(",")) {
    const i = part.indexOf(":");
    const name = part.slice(0, i).trim().toLowerCase(), pass = part.slice(i + 1).trim();
    if (i > 0 && name && pass) m.set(name, pass);
  }
  return m;
}

/* SESSION_SECRET is optional. Without it, a random key is made once and kept in storage. */
let made = null;
async function secret() {
  const s = env("SESSION_SECRET");
  if (s) return s;
  if (made) return made;
  const st = store(), k = "secret/session";
  let v = await st.get(k, { type: "json" });
  if (!v) {
    await st.setJSON(k, { key: randomBytes(32).toString("hex") }, { onlyIfNew: true });
    v = await st.get(k, { type: "json" });
  }
  return (made = v.key);
}

/* The password is part of the signature, so changing it signs that person out everywhere. */
const sign = async (payload, pass) =>
  createHmac("sha256", await secret()).update(payload + "." + sha(pass).toString("hex")).digest("base64url");

const cookie = (v, age) => `sid=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
export const clearCookie = () => cookie("", 0);
export async function sessionCookie(user) {
  const payload = Buffer.from(JSON.stringify({ u: user, x: Date.now() + DAYS * 864e5 })).toString("base64url");
  return cookie(payload + "." + (await sign(payload, team().get(user))), DAYS * 86400);
}

/* Returns the signed-in name, or null.
   Until TEAM_USERS is set, the only way in is the Netlify login of a private project: Netlify checks
   the visitor and sets context.user itself. On a public project that is empty, so nobody gets in. */
export async function userOf(req, context) {
  if (!team().size) return context?.user ? context.user.email || context.user.id : null;
  const m = /(?:^|;\s*)sid=([\w-]+)\.([\w-]+)/.exec(req.headers.get("cookie") || "");
  if (!m) return null;
  try {
    const { u, x } = JSON.parse(Buffer.from(m[1], "base64url").toString());
    const pass = team().get(u);
    return pass && x > Date.now() && same(m[2], await sign(m[1], pass)) ? u : null;
  } catch {
    return null;
  }
}

export const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { "cache-control": "private, no-store", ...headers } });
export const denied = () => json({ error: "Sign in first." }, 401);
