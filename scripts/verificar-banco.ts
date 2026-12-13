import { prisma } from "../lib/prisma";
import { verifyFile } from "../lib/integrity";
import { auditMac } from "../lib/security";
async function run() {
  const id = process.argv[2];
  if (!id) throw Error("Informe o ID da entrega.");
  const row = await prisma.entrega.findUnique({
    where: { id },
    include: { pdfOriginal: true },
  });
  const file = row?.pdfOriginal;
  if (
    !row?.assinado ||
    !file ||
    !row.signaturePayload ||
    !row.signatureSeal ||
    !row.signatureDigest
  )
    throw Error("Registro incompleto ou sem arquivo.");
  const p = JSON.parse(row.signaturePayload);
  if (
    p.entregaId !== id ||
    p.empresaId !== row.empresaId ||
    p.colaboradorId !== row.colaboradorId ||
    file.digest !== row.signatureDigest ||
    file.empresaId !== row.empresaId
  )
    throw Error("Vínculos divergentes");
  const sha = verifyFile(
    {
      arquivoPDF: {
        sha256: file.pdfSha256,
        certificadoSha256: file.certificado,
      },
      sha256: row.signatureDigest,
      signatureSeal: row.signatureSeal,
      payloadOriginalUTF8: row.signaturePayload,
    },
    file.dados,
  );
  const logs = await prisma.epiAudit.findMany({
    where: { empresaId: row.empresaId },
    orderBy: { id: "asc" },
  });
  let head = "v1",
    legacy = 0;
  for (const r of logs) {
    if (!r.mac && head === "v1") {
      legacy++;
      continue;
    }
    if (!r.mac || r.previous !== head || auditMac(r) !== r.mac)
      throw Error("Cadeia divergente");
    head = r.mac;
  }
  const events = logs.filter((r) => r.entregaId === id);
  const triggers = await prisma.$queryRaw<
    { name: string }[]
  >`SELECT c.relname||'.'||t.tgname AS name FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND t.tgenabled IN ('O','A') AND NOT t.tgisinternal`;
  const missing = [
    "EpiAudit.epi_audit_guard",
    "EpiPdfOriginal.epi_original_guard",
    "Entrega.proteger_entrega_assinada",
    "EntregaItem.proteger_itens_assinados",
    "Entrega.bloquear_truncate",
    "EntregaItem.bloquear_truncate",
  ].filter((n) => !triggers.some((t) => t.name === n));
  const status = events
    .filter((e) =>
      [
        "DOCUMENTO_CANCELADO",
        "CONTESTACAO_ABERTA",
        "CONTESTACAO_MANTIDA",
      ].includes(e.evento),
    )
    .at(-1)?.evento;
  console.log(
    JSON.stringify(
      {
        sha256: sha,
        selos: "conferidos",
        motor: p.audit?.channel,
        aceite: p.audit?.accepted === true,
        ipRegistrado: !!p.ip,
        dispositivoRegistrado: !!p.device,
        idAssinatura: !!p.signatureId,
        registrosSemSelo: legacy,
        eventosDaEntrega: events.length,
        situacao: status ?? "sem contestação registrada",
        gatilhosAusentes: missing,
      },
      null,
      2,
    ),
  );
  if (missing.length || head === "v1" || !events.length) process.exitCode = 1;
}
run()
  .catch(() => {
    console.error(
      "Verificação inconclusiva ou divergente. Confira o ID, credenciais, chaves, arquivo e auditoria.",
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
