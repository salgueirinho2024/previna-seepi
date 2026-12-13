import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
export function encrypt(vector: number[], key: Buffer, scope: string) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(scope));
  const data = Buffer.concat([
    iv,
    c.update(JSON.stringify(vector)),
    c.final(),
    c.getAuthTag(),
  ]);
  return "local7:" + data.toString("base64");
}
export function decrypt(value: string, key: Buffer, scope: string): number[] {
  const data = Buffer.from(value.slice(7), "base64");
  const c = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
  c.setAAD(Buffer.from(scope));
  c.setAuthTag(data.subarray(-16));
  return JSON.parse(
    Buffer.concat([c.update(data.subarray(12, -16)), c.final()]).toString(),
  );
}
