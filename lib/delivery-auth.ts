import { proofSchema } from "./individual-proof";
import { z } from "zod";
import { createHash } from "node:crypto";

const schema = z.object({
  version: z.literal("delivery-v4"), prompt:z.string().optional(), promptAt:z.number().optional(), strict: z.boolean(),
  proof:proofSchema.extend({appId:z.string(),keyId:z.string()}).optional(), entregaId: z.string(), operator: z.string(), closed: z.boolean().optional(), review: z.string(), fingerprint: z.string(),
  nonceHash: z.string(), start: z.number(), authenticated: z.number().optional()
});
export const hashNonce = (token: string) => createHash("sha256").update(token).digest("hex");
export function currentAttempt(raw: string | null, fingerprint: string, now = Date.now()) {
  try {
    const a = schema.parse(JSON.parse(raw || "null"));
    if (a.fingerprint === fingerprint && a.start <= now && now - a.start < 120000) return a;
  } catch { return undefined; }
}
