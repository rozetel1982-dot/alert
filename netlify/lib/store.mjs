/* All storage goes through here: one JSON document per collection, plus photos. */
import { getStore, getDeployStore } from "@netlify/blobs";

const NAME = "malcam";

export function store() {
  if (globalThis.__TEST_STORE__) return globalThis.__TEST_STORE__;
  const ctx = globalThis.Netlify?.context?.deploy?.context;
  /* Previews get their own storage, so testing never touches the real records. */
  if (ctx === "deploy-preview" || ctx === "branch-deploy") return getDeployStore({ name: NAME, consistency: "strong" });
  return getStore({ name: NAME, consistency: "strong" });
}

const key = (col) => "col/" + col;

export async function readCol(col) {
  const r = await store().getWithMetadata(key(col), { type: "json" });
  return r ? { docs: r.data, etag: r.etag } : { docs: [], etag: "" };
}

/* Read, change, write. If someone else saved in between, start again from their version,
   so two people saving at the same moment both keep their changes.
   `change` edits the list in place; returning false means there is nothing to save. */
export async function updateCol(col, change) {
  for (let i = 0; i < 40; i++) {
    const { docs, etag } = await readCol(col);
    const out = change(docs);
    if (out === false) return false;
    const w = await store().setJSON(key(col), docs, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
    if (w.modified) return out;
    await new Promise((r) => setTimeout(r, Math.random() * Math.min(20 * (i + 1), 300)));
  }
  throw new Error("Storage is busy: " + col);
}

export const byId = (docs, id) => docs.find((d) => d.id === id);
