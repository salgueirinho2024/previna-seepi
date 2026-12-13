import { audit, recordEvent, limit } from "@/lib/security";
import { getServerSession } from "next-auth";
import { randomUUID, createHmac } from "node:crypto";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  automatic,
  config,
  createSession,
  decision,
  evaluate,
  lifetime,
} from "@/lib/didit";
import { receipt, reviewSeal, sealSignature } from "@/lib/receipt";
import { validCnpj } from "@/lib/cnpj";
import { diditAcceptance, hasCA } from "@/lib/acceptance";

export const runtime = "nodejs";
const id = z.string().min(1).max(128);
const input = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    colaboradorId: id,
    entregaId: id.optional(),
    review: z.string().length(64).optional(),
    accept: z.literal(true),
    version: z.literal(diditAcceptance.version),
  }),
  z.object({
    action: z.literal("finish"),
    id: z.string().uuid(),
    confirmed: z.boolean().optional(),
  }),
  z.object({ action: z.literal("revoke"), colaboradorId: id }),
]);
const reply = (data: object, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const deny = (
  error = "Verificação não aprovada. Confira o cadastro ou utilize papel.",
  status = 409,
) => reply({ error }, status);
export async function POST(req: Request) {
  if (req.method === "POST") return new Response(null, { status: 410 });
  const session = await getServerSession(authOptions);
  if (!session?.user.empresaId) return deny("Sessão expirada.", 401);
  const { empresaId, id: operador } = session.user;
  const key = process.env.EPI_SIGNATURE_SECRET;
  if (
    !automatic(empresaId) ||
    !key ||
    key.length < 32 ||
    !process.env.NEXTAUTH_URL ||
    req.headers.get("origin") !== new URL(process.env.NEXTAUTH_URL).origin
  )
    return deny("Indisponível.", 403);
  const body = input.safeParse(await req.json().catch(() => null));
  if (!body.success) return deny("Dados inválidos.", 400);
  const b = body.data;
  const user = await prisma.user.findFirst({
    where: { id: operador, empresaId },
    select: { role: true },
  });
  if (!user) return deny("Sessão inválida.", 403);
  try {
    const old =
      b.action === "finish"
        ? await prisma.diditAttempt.findFirst({
            where: { id: b.id, empresaId, operador },
          })
        : null;
    const colaboradorId =
      b.action === "finish" ? old?.colaboradorId : b.colaboradorId;
    if (!colaboradorId) return deny();
    const scope = { empresaId, colaboradorId };
    const entregaId = b.action === "start" ? b.entregaId : old?.entregaId;
    if (!entregaId && user.role !== "admin")
      return deny("Cadastro restrito à administração.", 403);
    const path = entregaId
      ? `/ficha-epi/${colaboradorId}/${entregaId}`
      : `/colaboradores/${colaboradorId}`;
    const log = { ...scope, operador, entregaId: entregaId ?? null };
    if (b.action === "revoke") {
      await prisma.$transaction(async (tx) => {
        await tx.diditAttempt.updateMany({
          where: { ...scope, estado: { in: ["ATIVA", "VINCULADA"] } },
          data: { estado: "REVOGADA", fim: new Date() },
        });
        await audit(tx, { data: { ...log, evento: "DIDIT_REVOGADA" } });
      });
      return reply({ path });
    }
    const cfg = config();
    const c = await prisma.colaborador.findFirst({
      where: { id: colaboradorId, empresaId },
      select: { id: true, nome: true, matricula: true },
    });
    if (!c) return deny();
    const linked = await prisma.diditAttempt.findFirst({
      where: { ...scope, estado: "VINCULADA" },
    });
    if (b.action === "start") {
      if (!!linked !== !!entregaId)
        return deny("Confira o vínculo biométrico antes de continuar.");
      const attemptId = randomUUID(),
        reference = linked?.reference ?? randomUUID();
      let review = "cadastro";
      if (entregaId) {
        const e = await prisma.entrega.findFirst({
          where: {
            ...scope,
            id: entregaId,
            assinado: false,
            signaturePayload: null,
          },
          include: { empresa: true, itens: { include: { item: true } } },
        });
        if (e && !validCnpj(e.empresa.cnpj))
          return deny("CNPJ da empresa ausente ou inválido.");
        if (
          !e ||
          !e.itens.length ||
          e.itens.some(
            (i) => !hasCA(i.item.ca) || i.item.empresaId !== empresaId,
          )
        )
          return deny();
        review = reviewSeal(receipt(e, c, diditAcceptance), operador, key);
        if (review !== b.review)
          return deny("Reabra a ficha para conferir as alterações.");
      }
      const challenge = createHmac("sha256", key)
        .update(
          JSON.stringify(["didit-v1", attemptId, reference, review, operador]),
        )
        .digest("hex");
      await prisma.diditAttempt.updateMany({
        where: {
          ...scope,
          estado: "ATIVA",
          inicio: { lt: new Date(Date.now() - lifetime) },
        },
        data: { estado: "EXPIRADA", fim: new Date() },
      });
      const a = await prisma.diditAttempt.create({
        data: {
          ...log,
          id: attemptId,
          workflow: entregaId ? cfg.match : cfg.enroll,
          challenge,
          reference,
          review,
          estado: "ATIVA",
          inicio: new Date(),
        },
      });
      try {
        const remote = await createSession(a);
        const saved = await prisma.$transaction(async (tx) => {
          const changed = await tx.diditAttempt.updateMany({
            where: { id: a.id, estado: "ATIVA" },
            data: { sessionId: remote.sessionId },
          });
          if (!changed.count) return false;
          await audit(tx, {
            data: { ...log, evento: "DIDIT_INICIO", tentativa: challenge },
          });
          return true;
        });
        if (!saved) return deny();
        return reply({ url: remote.url });
      } catch {
        await prisma.diditAttempt.updateMany({
          where: { id: a.id, estado: "ATIVA" },
          data: { estado: "ERRO", fim: new Date() },
        });
        return deny(
          "A Didit não abriu uma sessão nova. Confira os fluxos e sessões pendentes.",
          503,
        );
      }
    }
    if (!old) return deny();
    if (["ASSINADA", "VINCULADA"].includes(old.estado)) return reply({ path });
    if (
      old.estado !== "ATIVA" ||
      !old.sessionId ||
      old.workflow !== (entregaId ? cfg.match : cfg.enroll) ||
      Date.now() - old.inicio.getTime() > lifetime
    )
      return deny("Sessão encerrada ou expirada.");
    const result = evaluate(await decision(old), old);
    if (result === "wait") return reply({ pending: true }, 202);
    if (result === "deny") {
      await prisma.$transaction(async (tx) => {
        const changed = await tx.diditAttempt.updateMany({
          where: { id: old.id, estado: "ATIVA" },
          data: { estado: "NEGADA", fim: new Date() },
        });
        if (changed.count)
          await audit(tx, {
            data: {
              ...log,
              evento: "DIDIT_RECUSADA",
              tentativa: old.challenge,
            },
          });
      });
      return deny();
    }
    if (!entregaId && !b.confirmed) return reply({ confirm: c.nome });
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Colaborador" WHERE id=${colaboradorId} AND "empresaId"=${empresaId} FOR UPDATE`;
      const person = await tx.colaborador.findFirst({
        where: { id: colaboradorId, empresaId },
        select: { id: true, nome: true, matricula: true },
      });
      if (!person || Date.now() - old.inicio.getTime() > lifetime)
        return deny();
      const current = await tx.diditAttempt.findFirst({
        where: { ...scope, estado: "VINCULADA" },
      });
      if (entregaId) {
        if (!current || current.reference !== old.reference || !result.source)
          return deny();
        const source = await tx.diditAttempt.findFirst({
          where: {
            ...scope,
            reference: old.reference,
            sessionId: result.source,
            estado: { in: ["ASSINADA", "VINCULADA"] },
          },
        });
        if (!source)
          return deny("Referência facial desconhecida. Solicite revisão.");
        await tx.$queryRaw`SELECT id FROM "Entrega" WHERE id=${entregaId} AND "empresaId"=${empresaId} FOR UPDATE`;
        const e = await tx.entrega.findFirst({
          where: {
            ...scope,
            id: entregaId,
            assinado: false,
            signaturePayload: null,
          },
          include: { empresa: true, itens: { include: { item: true } } },
        });
        if (e && !validCnpj(e.empresa.cnpj))
          return deny("CNPJ da empresa ausente ou inválido.");
        if (
          !e ||
          !e.itens.length ||
          e.itens.some(
            (i) => i.item.empresaId !== empresaId || !hasCA(i.item.ca),
          )
        )
          return deny();
        const snap = receipt(e, person, diditAcceptance);
        if (reviewSeal(snap, operador, key) !== old.review)
          return deny("Ficha alterada. É preciso conferir novamente.");
        const assinadoEm = new Date();
        const signaturePayload = JSON.stringify({
          ...snap,
          operador,
          assinadoEm: assinadoEm.toISOString(),
          method: "DIDIT",
          audit: {
            accepted: true,
            termVersion: diditAcceptance.version,
            reviewedDigest: old.review,
            channel: "DIDIT_API_V3",
            correlation: "session_and_challenge",
            liveness: "provider_passive_approved",
          },
          faceAuth: { ...result, startedAt: old.inicio.toISOString() },
        });
        await tx.entrega.update({
          where: { id: entregaId },
          data: {
            assinado: true,
            assinaturaTipo: "eletronica_facial",
            assinadoEm,
            signaturePayload,
            ...sealSignature(signaturePayload, key),
          },
        });
      } else if (current) return deny();
      const used = await tx.diditAttempt.updateMany({
        where: { id: old.id, estado: "ATIVA" },
        data: { estado: entregaId ? "ASSINADA" : "VINCULADA", fim: new Date() },
      });
      if (!used.count) throw Error("Conflito");
      await audit(tx, {
        data: {
          ...log,
          evento: entregaId ? "DIDIT_ASSINADA" : "DIDIT_VINCULADA",
          tentativa: old.challenge,
        },
      });
      return reply({ path });
    });
  } catch (err) {
    if ((err as { code?: string }).code === "P2002")
      return deny(
        "Há uma sessão em andamento. Conclua a verificação ou aguarde dez minutos.",
      );
    return deny(
      "Não foi possível consultar a verificação. Confira o serviço e a conexão.",
      503,
    );
  }
}
