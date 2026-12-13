import { createHmac, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { pdf } from "./evidence-pdf.cjs";
import { pdfHash } from "./pdf-crypto";
export function context(req: Request) {
  return {
    archiveRequired: true,
    documentVersion: 1,
    signatureId: randomUUID(),
    ip: req.headers.get("x-vercel-forwarded-for")?.slice(0, 80) ?? null,
    device: req.headers.get("user-agent")?.slice(0, 240),
    clock: "server",
    system: "Previna-Se EPI 2026.12",
  };
}
export function certificate(
  company: string,
  id: string,
  digest: string,
  sha: string,
) {
  return (
    "v1:" +
    createHmac("sha256", process.env.EPI_SIGNATURE_SECRET!)
      .update(JSON.stringify(["pdf", company, id, digest, sha]))
      .digest("hex")
  );
}
export async function archivePdf(
  tx: Prisma.TransactionClient,
  payload: string,
  digest: string,
) {
  const { empresaId, entregaId, unidade } = JSON.parse(payload);
  const dados = pdf(
    payload,
    digest,
    new URL("/validar/" + digest, process.env.NEXTAUTH_URL).href,
    { unidade },
  );
  const pdfSha256 = pdfHash(dados);
  await tx.epiPdfOriginal.create({
    data: {
      empresaId,
      entregaId,
      dados,
      digest,
      pdfSha256,
      certificado: certificate(empresaId, entregaId, digest, pdfSha256),
    },
  });
}
