import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { randomBytes, scryptSync } from "node:crypto";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifyPin } from "@/lib/pin.cjs";
import { receipt, reviewSeal, sealSignature } from "@/lib/receipt";
import { equal } from "@/lib/faceio";

export const runtime = "nodejs";
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("enroll"), colaboradorId: z.string().min(1).max(128), pin: z.string().regex(/^\d{8,12}$/) }),
  z.object({
    action: z.literal("sign"),
    colaboradorId: z.string().min(1).max(128),
    pin: z.string().regex(/^\d{8,12}$/),
    entregaId: z.string().min(1).max(128),
    accept: z.literal(true),
    review: z.string().regex(/^[0-9a-f]{64}$/),
  }),
]);
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user.empresaId) return fail("Sessão expirada.", 401);
  const origin = req.headers.get("origin");
  if (!origin || (origin !== new URL(req.url).origin && origin !== process.env.NEXTAUTH_URL)) {
    return fail("Origem inválida.", 403);
  }
  const key = process.env.EPI_SIGNATURE_SECRET;
  if (!key || key.length < 32) return fail("Assinatura indisponível. Use a ficha impressa.", 503);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Confira a entrega, a confirmação e o PIN de 8 a 12 dígitos.");
  const b = parsed.data;
  const { id: operator, empresaId } = session.user;
  const user = await prisma.user.findFirst({ where: { id: operator, empresaId }, select: { role: true } });
  if (!user) return fail("Sessão inválida.", 403);

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Colaborador" WHERE id=${b.colaboradorId} AND "empresaId"=${empresaId} FOR UPDATE`;
    const c = await tx.colaborador.findFirst({ where: { id: b.colaboradorId, empresaId } });
    if (!c) return fail("Colaborador não encontrado.", 404);
    if (b.action === "enroll") {
      if (user.role !== "admin") return fail("Somente administradores podem cadastrar o PIN.", 403);
      if (c.signaturePin) return fail("PIN já cadastrado.", 409);
      const salt = randomBytes(16).toString("hex");
      await tx.colaborador.update({ where: { id: c.id }, data: { signaturePin: salt + ":" + scryptSync(b.pin, salt, 64).toString("hex") } });
      return NextResponse.json({ ok: true });
    }
    if (!c.signaturePin) return fail("Solicite o cadastro do seu PIN ou use a ficha impressa.");
    if (c.signatureLockedUntil && c.signatureLockedUntil > new Date()) {
      return fail("Aguarde um minuto para tentar novamente.", 429);
    }
    if (!verifyPin(b.pin, c.signaturePin)) {
      await tx.colaborador.update({ where: { id: c.id }, data: { signatureLockedUntil: new Date(Date.now() + 60000) } });
      return fail("PIN inválido.", 403);
    }

    await tx.$queryRaw`SELECT id FROM "Entrega" WHERE id=${b.entregaId} AND "empresaId"=${empresaId} FOR UPDATE`;
    const e = await tx.entrega.findFirst({
      where: { id: b.entregaId, colaboradorId: c.id, empresaId, assinado: false },
      include: { itens: { include: { item: true } }, empresa: true },
    });
    if (!e || !e.itens.length || e.itens.some(({ item }) => item.empresaId !== empresaId)) {
      return fail("Entrega indisponível, sem itens ou já assinada.", 409);
    }
    const snapshot = receipt(e, c);
    if (!equal(b.review, reviewSeal(snapshot, operator, key))) {
      return fail("A ficha foi alterada. Recarregue e confira os itens antes de assinar.", 409);
    }
    const assinadoEm = new Date();
    const signaturePayload = JSON.stringify({
      ...snapshot, operador: operator, assinadoEm: assinadoEm.toISOString(), method: "PIN_INDIVIDUAL",
    });
    await tx.entrega.update({
      where: { id: e.id },
      data: {
        assinado: true, assinaturaTipo: "eletronica_pin", assinadoEm, signaturePayload,
        ...sealSignature(signaturePayload, key),
      },
    });
    return NextResponse.json({ ok: true });
  });
}
