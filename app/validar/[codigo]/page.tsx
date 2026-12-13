import { limit, recordEvent } from "@/lib/security";
import ReceiptAccess from "@/components/ReceiptAccess";
import { certificate } from "@/lib/archive";
import Check from "@/components/Check";
import { prisma } from "@/lib/prisma";
import { verify } from "@/lib/evidence-pdf.cjs";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Validar ficha | Previna-se EPI",
  robots: { index: false, follow: false },
};

export default async function Validar({
  params: paramsPromise,
}: {
  params: Promise<{ codigo: string }>;
}) {
  const params = await paramsPromise;
  const code = params.codigo;
  const key = process.env.EPI_SIGNATURE_SECRET;
  const record =
    /^[a-f0-9]{64}$/.test(code) && key && key.length >= 32
      ? await prisma.entrega.findFirst({
          where: { signatureDigest: code, assinado: true },
          select: {
            pdfOriginal: {
              select: {
                certificado: true,
                pdfSha256: true,
                digest: true,
                empresaId: true,
              },
            },
            signaturePayload: true,
            signatureSeal: true,
            id: true,
            empresaId: true,
            colaboradorId: true,
          },
        })
      : null;
  const verified =
    !!record &&
    verify(record.signaturePayload, code, record.signatureSeal, key);
  const original =
    verified && record?.signaturePayload
      ? JSON.parse(record.signaturePayload)
      : null;
  const valid =
    !!original &&
    original.entregaId === record?.id &&
    original.empresaId === record?.empresaId &&
    original.colaboradorId === record?.colaboradorId;
  const canceled =
    valid &&
    record &&
    (await prisma.epiAudit.findFirst({
      where: {
        empresaId: record.empresaId,
        entregaId: record.id,
        evento: "DOCUMENTO_CANCELADO",
      },
    }));
  if (valid && record && (await limit("validation:" + code, 12, 60))) {
    await recordEvent({
      data: {
        empresaId: record.empresaId,
        entregaId: record.id,
        colaboradorId: record.colaboradorId,
        evento: "CONSULTA_PUBLICA",
      },
    });
  }
  const pending =
    valid &&
    record &&
    !canceled &&
    (
      await prisma.epiAudit.findFirst({
        where: {
          empresaId: record.empresaId,
          entregaId: record.id,
          evento: { in: ["CONTESTACAO_ABERTA", "CONTESTACAO_MANTIDA"] },
        },
        orderBy: { id: "desc" },
        select: { evento: true },
      })
    )?.evento === "CONTESTACAO_ABERTA";
  const a = record && record.pdfOriginal;
  const sha =
    valid &&
    a &&
    record &&
    a.empresaId === record.empresaId &&
    a.digest === code &&
    a.certificado ===
      certificate(record.empresaId, record.id, code, a.pdfSha256)
      ? a.pdfSha256
      : null;
  return (
    <main className="card mx-auto my-12 max-w-xl space-y-4 p-8">
      <h1 className="text-2xl font-bold">Validação da ficha de EPI</h1>
      <p>
        {canceled
          ? "Documento cancelado. Original preservado."
          : valid
            ? "Registro eletrônico localizado com selo íntegro."
            : "Registro indisponível ou inválido."}
      </p>
      {pending && (
        <p role="status">
          Documento sob contestação. Aguarde a revisão da empresa.
        </p>
      )}
      {valid && original.method === "LOCAL" && (
        <p>Comparação facial experimental sem certificação.</p>
      )}
      {valid && original.method === "DIDIT" && (
        <p>Assinatura facial com prova de vida passiva aprovada pela Didit.</p>
      )}
      {valid && original.method === "FACEIO" && (
        <p>Assinatura por reconhecimento facial.</p>
      )}
      {valid && original.method === "FACEIO_PIN" && (
        <p>Assinatura por reconhecimento facial e PIN.</p>
      )}
      {valid && original.method === "FACE_PIN_PILOTO" && (
        <p>
          Registro histórico do piloto. A comparação facial foi experimental.
        </p>
      )}
      {valid && <p className="break-all text-xs">SHA-256 {code}</p>}
      {sha && !canceled && <ReceiptAccess digest={code} />}
      {sha ? (
        <Check sha={sha} />
      ) : valid ? (
        <p>Sem hash autenticado do arquivo para comparação.</p>
      ) : null}
    </main>
  );
}
