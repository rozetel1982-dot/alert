import { denied, json, userOf } from "../lib/auth.mjs";
import { botName } from "../lib/telegram.mjs";

export default async (req, context) => ((await userOf(req, context)) ? json({ bot: await botName() }) : denied());

export const config = { path: "/api/config" };
