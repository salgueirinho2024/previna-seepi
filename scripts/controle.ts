import { storeEvidence } from "./cofre";
import { createHash, createHmac } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { prisma } from "../lib/prisma";
import { auditMac } from "../lib/security";
import { verifyFile } from "../lib/integrity";
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
function seal(body: string) {
  const key = process.env.ANCHOR_SECRET;
  if (!key || !/^[0-9a-f]{64}$/i.test(key))
    throw Error("Chave de âncora ausente");
  return createHmac("sha256", key).update(body).digest("hex");
}
async function main() {
  const previous = process.argv[2];
  const baseline: Record<string, string> = {};
  if (previous) {
    const old = JSON.parse(readFileSync(previous, "utf8"));
    if (old.mac !== seal(JSON.stringify(old.body)))
      throw Error("Âncora inválida");
    Object.assign(baseline, old.body.entries);
  } else if (process.env.ANCHOR_INIT !== "true")
    throw Error("Base externa obrigatória");
  const entries: Record<string, string> = {};
  const originals:string[] = [];
  let alerts = 0;
  await prisma.$transaction(
    async (tx) => {
      const heads = new Map<string, string>();
      let cursor = BigInt(0);
      while (true) {
        const batch = await tx.epiAudit.findMany({
          where: { id: { gt: cursor } },
          orderBy: { id: "asc" },
          take: 500,
        });
        if (!batch.length) break;
        for (const r of batch) {
          cursor = r.id;
          if (r.mac) {
            if (
              (heads.get(r.empresaId) ?? "v1") !== r.previous ||
              r.mac !== auditMac(r)
            )
              throw Error("Cadeia divergente");
            heads.set(r.empresaId, r.mac);
          } else if (heads.has(r.empresaId)) throw Error("Evento sem selo");
          const key = "a" + r.id;
          if (
            !baseline[key] &&
            /CONTESTACAO_ABERTA|EMAIL_NAO_ENVIADO|BLOQUEADA|DUPLICIDADE|RECUSAD|REMOVIDA|CANCELADO/.test(
              r.evento,
            )
          )
            alerts++;
          entries[key] = hash(JSON.stringify({ ...r, id: String(r.id) }));
        }
      }
      let last = "";
      while (true) {
        const batch = await tx.entrega.findMany({
          where: { id: { gt: last }, signaturePayload: { not: null } },
          include: { pdfOriginal: true },
          take: 10,
          orderBy: { id: "asc" },
        });
        if (!batch.length) break;
        for (const r of batch) {
          last = r.id;
          const a = r.pdfOriginal,
            p = JSON.parse(r.signaturePayload!);
          if (p.archiveRequired && p.documentVersion === 1) {
            if (
              !a ||
              a.empresaId !== r.empresaId ||
              a.digest !== r.signatureDigest ||
              p.empresaId !== r.empresaId ||
              p.entregaId !== r.id ||
              p.colaboradorId !== r.colaboradorId ||
              !r.assinado
            )
              throw Error("Arquivo ausente");
            originals.push(r.id);
            verifyFile(
              {
                payloadOriginalUTF8: r.signaturePayload!,
                signatureSeal: r.signatureSeal!,
                sha256: r.signatureDigest!,
                arquivoPDF: {
                  sha256: a.pdfSha256,
                  certificadoSha256: a.certificado,
                },
              },
              a.dados,
            );
          }
          entries["p" + hash(r.id)] = hash(
            JSON.stringify([
              r.signaturePayload,
              r.signatureDigest,
              r.signatureSeal,
              a?.pdfSha256,
              a?.certificado,
            ]),
          );
        }
      }
    },
    { isolationLevel: "RepeatableRead", timeout: 180000 },
  );
  if (process.env.EPI_VAULT_ENABLED === "true") {
    for (const id of originals) {
      const key = "p" + hash(id);
      const prior = baseline["v" + key];
      if (prior) {
        entries["v" + key] = storeEvidence(key,{},new Uint8Array(),prior);
        continue;
      }
      const r = await prisma.entrega.findUniqueOrThrow({where:{id},include:{pdfOriginal:true}});
      const a = r.pdfOriginal!;
      if (hash(JSON.stringify([r.signaturePayload,r.signatureDigest,r.signatureSeal,a.pdfSha256,a.certificado])) !== entries[key]) throw Error("Arquivo mudou");
      const evidence = {payloadOriginalUTF8:r.signaturePayload!,signatureSeal:r.signatureSeal!,sha256:r.signatureDigest!,arquivoPDF:{sha256:a.pdfSha256,certificadoSha256:a.certificado}};
      verifyFile(evidence,a.dados);
      entries["v" + key] = storeEvidence(key,evidence,a.dados);
    }
  }
  for (const [key, value] of Object.entries(baseline))
    if (entries[key] !== value) throw Error("Histórico externo divergente");
  const body = { date: new Date().toISOString(), entries };
  writeFileSync(
    "anchor.json",
    JSON.stringify({ body, mac: seal(JSON.stringify(body)) }),
    { mode: 0o600 },
  );
  console.log("Registros conferidos", Object.keys(entries).length);
  if (alerts && previous)
    await notify(alerts + " eventos sensíveis desde a última conferência");
}
async function notify(message: string) {
  const url = process.env.ALERT_URL;
  if (!url?.startsWith("https://")) throw Error("Sem canal");
  const res = await fetch(url, {
    method: "POST",
    redirect: "error",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: "Previna-Se EPI — " + message }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw Error("Canal indisponível");
}
main()
  .catch(async () => {
    console.error(
      "Falha na conferência independente. Verifique as credenciais, cadeia, originais e âncora.",
    );
    await notify("Falha na verificação externa").catch(() => {});
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
