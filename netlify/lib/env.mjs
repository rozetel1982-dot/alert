/* Reads an environment variable on Netlify, and under plain Node in the tests. */
export const env = (k) => (globalThis.Netlify?.env?.get(k) ?? process.env[k] ?? "").trim();
