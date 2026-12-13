import { encrypt, decrypt } from "../lib/local-template";
import { similar } from "../lib/local-motion";
import { randomBytes } from "node:crypto";
const key = randomBytes(32);
const start = performance.now();
const entries = Array.from({ length: 5000 }, (_, i) =>
  encrypt(
    Array.from({ length: 128 }, (_, j) => Math.sin(i * 129 + j)),
    key,
    String(i),
  ),
);
const end = performance.now();
const vectors = Array.from({ length: 6 }, () => Array(128).fill(0));
let matches = 0;
for (const [i, entry] of entries.entries()) {
  const v = decrypt(entry, key, String(i));
  if (vectors.some((x) => similar(v, x))) matches++;
}
console.log(
  JSON.stringify({
    synthetic: true,
    entries: entries.length,
    comparisons: entries.length * 6,
    matches,
    createMs: Math.round(end - start),
    scanMs: Math.round(performance.now() - end),
    rssMiB: Math.round(process.memoryUsage().rss / 1048576),
  }),
);
