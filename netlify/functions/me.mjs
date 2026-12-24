import { denied, json, team, userOf } from "../lib/auth.mjs";

export default async (req, context) => {
  const user = await userOf(req, context);
  return user ? json({ user, via: team().size ? "team" : "netlify" }) : denied();
};

export const config = { path: "/api/me" };
