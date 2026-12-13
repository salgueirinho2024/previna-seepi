import { createHmac, createHash, timingSafeEqual } from "node:crypto";
export function otp(secret: string, counter: number) {
  if (!/^[A-Z2-7]{32}$/.test(secret)) throw Error("Chave TOTP inválida");
  const bits = Array.from(secret, (c) =>
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0"),
  ).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const data = Buffer.alloc(8);
  data.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", key).update(data).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1000000).padStart(
    6,
    "0",
  );
}
export function adminFactor(id: string, role: string) {
  if (role !== "admin") return null;
  const map = JSON.parse(process.env.EPI_ADMIN_TOTP_JSON || "{}");
  const secret = Object.hasOwn(map, id) ? map[id] : undefined;
  if (!secret && process.env.EPI_REQUIRE_ADMIN_2FA !== "true") return null;
  if (typeof secret !== "string" || !/^[A-Z2-7]{32}$/.test(secret))
    throw Error("Administrador sem TOTP configurado");
  return {
    secret,
    stamp: createHmac("sha256", secret)
      .update("epi-admin:" + id)
      .digest("hex"),
  };
}
export function claimKey(
  id: string,
  secret: string,
  code: string,
  now = Date.now(),
) {
  if (!/^\d{6}$/.test(code)) return null;
  for (const offset of [0, -1, 1]) {
    const step = Math.floor(now / 30000) + offset;
    if (timingSafeEqual(Buffer.from(otp(secret, step)), Buffer.from(code)))
      return createHash("sha256")
        .update(JSON.stringify(["otp", id, step]))
        .digest("hex");
  }
  return null;
}
