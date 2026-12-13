import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { pdf, verify } from "@/lib/evidence-pdf.cjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ entregaId: string }> }) {
  const { entregaId } = await params;
  const session = await getServerSession(authOptions);
  if (!session?.user.empresaId) return new Response("Não autorizado", { status: 401 });
  const empresaId = session.user.empresaId;
  const record = await prisma.entrega.findFirst({
    where: { id: entregaId, empresaId, assinado: true },
    select: { colaboradorId: true, colaborador: { select: {
      empresaId: true, cpf: true, cargo: true, setor: { select: { nome: true } }, unidade: { select: { nome: true } },
    } }, signaturePayload: true, signatureDigest: true, signatureSeal: true },
  });
  if (!record?.signaturePayload || !record.signatureDigest ||
      !verify(record.signaturePayload, record.signatureDigest, record.signatureSeal, process.env.EPI_SIGNATURE_SECRET)) {
    return new Response("Registro não validado", { status: 404 });
  }

  const base = process.env.NEXTAUTH_URL;
  if (!base) return new Response("Configure NEXTAUTH_URL", { status: 503 });
  const original = JSON.parse(record.signaturePayload);
  if (original.empresaId !== empresaId || original.entregaId !== entregaId) {
    return new Response("Registro não validado", { status: 404 });
  }
  if (new URL(req.url).searchParams.get("view") === "audit") {
    const admin = await prisma.user.findFirst({
      where: { id: session.user.id, empresaId, role: "admin" }, select: { id: true },
    });
    if (!admin || original.colaboradorId !== record.colaboradorId)
      return new Response("Acesso restrito", { status: 403 });
    await prisma.epiAudit.create({ data: { empresaId, entregaId, colaboradorId: record.colaboradorId,
      operador: admin.id, evento: "EXPORTACAO_SOLICITADA" } });
    const eventos = await prisma.epiAudit.findMany({
      where: { empresaId, entregaId, colaboradorId: record.colaboradorId },
      orderBy: { id: "asc" }, select: { criadoEm: true, evento: true, operador: true, tentativa: true },
    });
    return Response.json({
      eventos, escopo: "Eventos registrados desde a implantação da auditoria. A lista não integra o hash da ficha.",
      formato: "previna-epi-evidencia-v1", exportadoEm: new Date().toISOString(),
      sha256: record.signatureDigest, payloadOriginalUTF8: record.signaturePayload,
      verificacao: "SHA-256 do texto UTF-8 de payloadOriginalUTF8. Selo HMAC verificado pelo servidor na exportação.",
      limite: "O hash corresponde ao registro armazenado. Não autentica isoladamente uma cópia do PDF nem comprova presença física.",
    }, { headers: {
      "Content-Disposition": 'attachment; filename="evidencias-epi.json"',
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  }
  const c = record.colaborador;
  const profile = c.empresaId === empresaId && original.colaboradorId === record.colaboradorId
    ? { cpf: c.cpf, cargo: c.cargo, setor: c.setor?.nome, unidade: c.unidade?.nome } : {};
  const url = new URL("/validar/" + record.signatureDigest, base).toString();
  const disposition = new URL(req.url).searchParams.get("view") === "print" ? "inline" : "attachment";
  return new Response(new Uint8Array(pdf(record.signaturePayload, record.signatureDigest, url, profile)), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": disposition + '; filename="ficha-epi-assinada.pdf"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
