/* Reads photos of a Cambodian ID card with Claude and returns the printed details.
   Netlify AI Gateway supplies the credentials. The photos are not saved or logged here. */
import Anthropic from "@anthropic-ai/sdk";
import { denied, json, userOf } from "../lib/auth.mjs";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_PHOTOS = 2, MAX_BYTES = 4_000_000;
const PROVINCES = ["Banteay Meanchey", "Battambang", "Kampong Cham", "Kampong Chhnang", "Kampong Speu", "Kampong Thom", "Kampot", "Kandal", "Kep", "Koh Kong", "Kratie", "Mondulkiri", "Oddar Meanchey", "Pailin", "Phnom Penh", "Preah Sihanouk", "Preah Vihear", "Prey Veng", "Pursat", "Ratanakiri", "Siem Reap", "Stung Treng", "Svay Rieng", "Takeo", "Tbong Khmum"];

const text = (description) => ({ type: "string", description });
const FIELDS = {
  nk: text("Full name in Khmer script"),
  nl: text("Full name in Latin letters, as printed"),
  sx: { type: "string", enum: ["Female", "Male", ""], description: "ស្រី = Female, ប្រុស = Male" },
  dob: text("Date of birth, YYYY-MM-DD"),
  ht: text("Height in centimetres, digits only"),
  pob: text("Place of birth in English letters"),
  ad: text("Address in English letters (house, street, village, commune, district, province), as far as printed"),
  idn: text("ID card number, digits only"),
  idd: text("Issue date, YYYY-MM-DD"),
  exp: text("Expiry date, YYYY-MM-DD"),
  province: { type: "string", enum: [...PROVINCES, ""], description: "Province or capital of the address" },
  district: text("District, khan or municipality of the address, in English letters"),
};
const SCHEMA = {
  type: "object",
  properties: {
    is_id_card: { type: "boolean", description: "True only if the photos show a Cambodian national identity card" },
    ...FIELDS,
    unsure: { type: "array", items: { type: "string", enum: Object.keys(FIELDS) }, description: "Fields that were hard to read" },
  },
  required: ["is_id_card", ...Object.keys(FIELDS), "unsure"],
  additionalProperties: false,
};
const PROMPT = `These photos show the front and/or back of one Cambodian national identity card (អត្តសញ្ញាណប័ណ្ណសញ្ជាតិខ្មែរ). An agency clerk is using them to fill in that person's registration form, and will check every field against the card.

Copy only what is printed. Use "" for anything missing or unreadable, because an empty field is better than a guess. Convert Khmer numerals to digits, and Khmer dates to YYYY-MM-DD (Gregorian). List every field you are not confident about in "unsure". If the photos do not show this kind of card, set is_id_card to false and leave the other fields empty.`;

const fail = (code, status) => json({ code }, status);

export default async (req, context) => {
  if (!(await userOf(req, context))) return denied();

  let photos;
  try { photos = (await req.formData()).getAll("photo"); } catch { photos = []; }
  if (!photos.length || photos.length > MAX_PHOTOS || photos.some((p) => typeof p === "string" || !TYPES.includes(p.type) || !p.size)) return fail("image_rejected", 415);
  if (photos.reduce((n, p) => n + p.size, 0) > MAX_BYTES) return fail("image_rejected", 413);

  try {
    const images = await Promise.all(photos.map(async (p) => ({
      type: "image",
      source: { type: "base64", media_type: p.type, data: Buffer.from(await p.arrayBuffer()).toString("base64") },
    })));
    const r = await new Anthropic().messages.create({
      model: "claude-opus-5-6",
      max_tokens: 16000,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content: [...images, { type: "text", text: PROMPT }] }],
    }, { signal: AbortSignal.timeout(50_000) }); /* functions stop at 60 seconds */
    if (r.stop_reason !== "end_turn") {
      console.error("scan-id: stopped with", r.stop_reason);
      return fail("unreadable", 502);
    }
    const { is_id_card, ...card } = JSON.parse(r.content.find((b) => b.type === "text").text);
    return json(is_id_card ? { card } : { card: null });
  } catch (e) {
    /* Never log the message body: it can hold personal data. */
    console.error("scan-id:", e?.name, e?.status ?? "");
    if (e instanceof Anthropic.RateLimitError) return fail("rate_limited", 429);
    if (e instanceof Anthropic.BadRequestError) return fail("image_rejected", 422);
    if (e instanceof SyntaxError || e instanceof Anthropic.APIUserAbortError) return fail("unreadable", 502);
    return fail("unavailable", 503);
  }
};

export const config = {
  path: "/api/scan-id",
  method: "POST",
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
