import { audit, recordEvent, limit } from "@/lib/security";
import { certificate } from "@/lib/archive";
import { pdfHash } from "@/lib/pdf-crypto";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { pdf, verify } from "@/lib/evidence-pdf.cjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ entregaId: string }> },
) {
  const { entregaId } = await params;
  const session = await getServerSession(authOptions);
  if (!session?.user.empresaId)
    return new Response("Não autorizado", { status: 401 });
  const empresaId = session.user.empresaId;
  const record = await prisma.entrega.findFirst({
    where: { id: entregaId, empresaId, assinado: true },
    select: {
      pdfOriginal: true,
      colaboradorId: true,
      colaborador: {
        select: {
          empresaId: true,
          cpf: true,
          cargo: true,
          setor: { select: { nome: true } },
          unidade: { select: { nome: true } },
        },
      },
      signaturePayload: true,
      signatureDigest: true,
      signatureSeal: true,
    },
  });
  if (
    !record?.signaturePayload ||
    !record.signatureDigest ||
    !verify(
      record.signaturePayload,
      record.signatureDigest,
      record.signatureSeal,
      process.env.EPI_SIGNATURE_SECRET,
    )
  ) {
    return new Response("Registro não validado", { status: 404 });
  }

  const base = process.env.NEXTAUTH_URL;
  if (!base) return new Response("Configure NEXTAUTH_URL", { status: 503 });
  const original = JSON.parse(record.signaturePayload);
  if (
    original.empresaId !== empresaId ||
    original.colaboradorId !== record.colaboradorId ||
    original.entregaId !== entregaId
  ) {
    return new Response("Registro não validado", { status: 404 });
  }
  const archive = record.pdfOriginal;
  if (original.archiveRequired && !archive)
    return new Response("PDF original indisponível.", { status: 409 });
  if (
    archive &&
    ((original.documentVersion === 1 &&
      archive.certificado !==
        certificate(
          empresaId,
          entregaId,
          record.signatureDigest,
          archive.pdfSha256,
        )) ||
      archive.empresaId !== empresaId ||
      archive.digest !== record.signatureDigest ||
      archive.entregaId !== entregaId ||
      pdfHash(archive.dados) !== archive.pdfSha256)
  )
    return new Response("PDF arquivado inconsistente.", { status: 409 });
  const view = new URL(req.url).searchParams.get("view");
  if (view === "report" || view === "audit") {
    const admin = await prisma.user.findFirst({
      where: { id: session.user.id, empresaId, role: "admin" },
      select: { id: true },
    });
    if (!admin || original.colaboradorId !== record.colaboradorId)
      return new Response("Acesso restrito", { status: 403 });
    await recordEvent({
      data: {
        empresaId,
        entregaId,
        colaboradorId: record.colaboradorId,
        operador: admin.id,
        evento: "EXPORTACAO_SOLICITADA",
      },
    });
    const eventos = await prisma.epiAudit.findMany({
      where: { empresaId, entregaId, colaboradorId: record.colaboradorId },
      orderBy: { id: "asc" },
      select: { criadoEm: true, evento: true, operador: true, tentativa: true },
    });
    if (view === "report")
      return new Response(
        new Uint8Array(
          pdf(
            record.signaturePayload,
            record.signatureDigest,
            new URL("/validar/" + record.signatureDigest, base).href,
            { unidade: original.unidade },
            {
              events: eventos,
              sha: archive?.pdfSha256,
              seal: record.signatureSeal,
              cert: archive?.certificado,
            },
          ),
        ),
        {
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": "attachment; filename=evidencias.pdf",
            "Cache-Control": "private, no-store",
          },
        },
      );
    return Response.json(
      {
        arquivoPDF: archive
          ? {
              sha256: archive.pdfSha256,
              certificadoSha256: archive.certificado,
              criadoEm: archive.criadoEm,
            }
          : null,
        eventos,
        escopo:
          "Eventos registrados desde a implantação da auditoria. A lista não integra o hash da ficha.",
        signatureSeal: record.signatureSeal,
        formato: "previna-epi-evidencia-v2",
        exportadoEm: new Date().toISOString(),
        sha256: record.signatureDigest,
        payloadOriginalUTF8: record.signaturePayload,
        verificacao:
          "SHA-256 do texto UTF-8 de payloadOriginalUTF8. Selo HMAC verificado pelo servidor na exportação.",
        limite:
          "O hash corresponde ao registro armazenado. Não autentica isoladamente uma cópia do PDF nem comprova presença física.",
      },
      {
        headers: {
          "Content-Disposition": 'attachment; filename="evidencias-epi.json"',
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  }
  await recordEvent({
    data: {
      empresaId,
      entregaId,
      colaboradorId: record.colaboradorId,
      operador: session.user.id,
      evento: "COMPROVANTE_DISPONIBILIZADO",
    },
  });
  const c = record.colaborador;
  const profile =
    !archive &&
    c.empresaId === empresaId &&
    original.colaboradorId === record.colaboradorId
      ? {
          cpf: c.cpf,
          cargo: c.cargo,
          setor: c.setor?.nome,
          unidade: c.unidade?.nome,
        }
      : {};
  const url = new URL("/validar/" + record.signatureDigest, base).toString();
  const disposition =
    new URL(req.url).searchParams.get("view") === "print"
      ? "inline"
      : "attachment";
  return new Response(
    new Uint8Array(
      archive?.dados ??
        pdf(record.signaturePayload, record.signatureDigest, url, profile),
    ),
    {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition":
          disposition + '; filename="ficha-epi-assinada.pdf"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
