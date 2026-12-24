import { json, same, sessionCookie, team } from "../lib/auth.mjs";

export default async (req) => {
  const users = team();
  if (!users.size) return json({ error: "Sign-in is not set up yet. Add TEAM_USERS to the project." }, 503);
  let b;
  try { b = await req.json(); } catch { b = null; }
  const user = String(b?.user ?? "").trim().toLowerCase(), want = users.get(user);
  /* Compare even when the name is unknown, so timing does not give away who exists. */
  const good = same(String(b?.pass ?? "").trim(), want ?? "\0");
  if (!want || !good) return json({ error: "Wrong name or password." }, 401);
  return json({ user }, 200, { "set-cookie": await sessionCookie(user) });
};

export const config = {
  path: "/api/login",
  method: "POST",
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
