import { createHmac } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
function mac(value: string) {
  const k = process.env.EPI_AUDIT_KEY;
  if (!k || !/^[a-f0-9]{64}$/i.test(k)) throw Error("Configure EPI_AUDIT_KEY");
  return createHmac("sha256", Buffer.from(k, "hex"))
    .update(value)
    .digest("hex");
}
export async function limit(scope: string, max: number, minutes = 15) {
  const key = mac(scope);
  const rows = await prisma.$queryRaw<
    { hits: number }[]
  >`INSERT INTO "AttemptBucket" VALUES (${key},1,now()+${minutes}*interval '1 minute') ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN "AttemptBucket".expires<=now() THEN 1 ELSE "AttemptBucket".hits+1 END, expires=CASE WHEN "AttemptBucket".expires<=now() THEN excluded.expires ELSE "AttemptBucket".expires END RETURNING hits`;
  return rows[0].hits <= max;
}
export function auditMac(d: Prisma.EpiAuditCreateInput) {
  return mac(
    JSON.stringify([
      d.previous,
      d.empresaId,
      d.colaboradorId,
      d.entregaId,
      d.operador,
      d.evento,
      d.motivo,
      d.tentativa,
      d.criadoEm,
    ]),
  );
}
export async function audit(
  tx: Prisma.TransactionClient,
  { data }: { data: Prisma.EpiAuditCreateInput },
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"audit:" + data.empresaId}))`;
  const prev = await tx.epiAudit.findFirst({
    where: { empresaId: data.empresaId, mac: { not: null } },
    orderBy: { id: "desc" },
  });
  const row = { ...data, criadoEm: new Date(), previous: prev?.mac ?? "v1" };
  return tx.epiAudit.create({ data: { ...row, mac: auditMac(row) } });
}
export const recordEvent = (arg: { data: Prisma.EpiAuditCreateInput }) =>
  prisma.$transaction((tx) => audit(tx, arg));
