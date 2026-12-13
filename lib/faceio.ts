import { local } from "./local-config";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";

export const facialIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]+$/)
  .max(128);
export const eventSchema = z.object({
  eventName: z.enum(["ENROLL", "AUTH", "DELETION"]),
  appId: z.string().max(64),
  facialId: facialIdSchema,
});

export function equal(a: string, b: string) {
  return timingSafeEqual(
    createHash("sha256").update(a).digest(),
    createHash("sha256").update(b).digest(),
  );
}

export function webhookAuthorized(header: string | null, token: string) {
  const match = /^Bearer ([^\s,]+)$/i.exec(header ?? "");
  return !!match && equal(match[1], token);
}

export function faceioConfig() {
  const appId = process.env.NEXT_PUBLIC_FACEIO_PUBLIC_ID;
  const secret = process.env.EPI_FACEIO_STORAGE_KEY;
  const token = process.env.FACEIO_WEBHOOK_TOKEN;
  const apiKey = process.env.FACEIO_API_KEY;
  if (!appId || !secret || !/^[0-9a-f]{64}$/i.test(secret) || !token || !apiKey)
    return null;
  return { appId, key: Buffer.from(secret, "hex"), token, apiKey };
}

type Config = NonNullable<ReturnType<typeof faceioConfig>>;

export function fingerprint(config: Config, facialId: string) {
  return createHmac("sha256", config.key)
    .update(JSON.stringify(["faceio:lookup:v1", config.appId, facialId]))
    .digest("hex");
}

export function facialIdCandidates(receivedId: string, appId: string) {
  if (receivedId === appId) return [];
  const bare = receivedId.endsWith(appId)
    ? receivedId.slice(0, -appId.length).replace(/[-_]$/, "")
    : receivedId;
  if (!/^[0-9a-f]{32}$/i.test(bare)) return [receivedId];
  return [
    ...new Set([receivedId, bare, bare.toLowerCase(), bare.toUpperCase()]),
  ];
}

function cipherKey(config: Config) {
  return createHmac("sha256", config.key).update("faceio:aes-gcm:v1").digest();
}

export function encryptId(config: Config, id: string, scope: string[]) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", cipherKey(config), iv);
  cipher.setAAD(Buffer.from(JSON.stringify([config.appId, ...scope])));
  const data = Buffer.concat([cipher.update(id, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data]
    .map((part) => part.toString("hex"))
    .join(":");
}

export function decryptId(config: Config, stored: string, scope: string[]) {
  const [iv, tag, data] = stored
    .split(":")
    .map((part) => Buffer.from(part, "hex"));
  const cipher = createDecipheriv("aes-256-gcm", cipherKey(config), iv);
  cipher.setAAD(Buffer.from(JSON.stringify([config.appId, ...scope])));
  cipher.setAuthTag(tag);
  return facialIdSchema.parse(
    Buffer.concat([cipher.update(data), cipher.final()]).toString("utf8"),
  );
}

export async function faceioRest(
  config: Config,
  endpoint: "checkfacialid" | "deletefacialid",
  id: string,
) {
  const url = new URL(endpoint, "https://api.faceio.net/");
  url.search = new URLSearchParams({ key: config.apiKey, fid: id }).toString();
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(4000),
  });
  const field = endpoint === "checkfacialid" ? "valid" : "payload";
  const body = z
    .object({ status: z.literal(200), [field]: z.boolean() })
    .safeParse(await response.json());
  if (!response.ok || !body.success) throw new Error("Falha no FACEIO");
  return body.data[field];
}

export function faceioForCompany(empresaId: string) {
  return null as ReturnType<typeof faceioConfig> | null;
}
