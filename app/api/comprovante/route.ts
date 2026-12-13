import { createHmac, randomInt } from "node:crypto";
import { z } from "zod";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { certificate } from "@/lib/archive";
import { pdfHash } from "@/lib/pdf-crypto";
import { verify } from "@/lib/evidence-pdf.cjs";
import { audit, limit } from "@/lib/security";
import { prisma } from "@/lib/prisma";
export const runtime = "nodejs";
const schema = z
  .object({
    digest: z.string().regex(/^[0-9a-f]{64}$/),
    action: z.enum(["issue", "download", "cancel", "contest", "uphold"]),
    code: z
      .string()
      .regex(/^\d{10}$/)
      .optional(),
    email: z.string().email().max(254).optional(),
    reason: z.string().trim().min(8).max(200).optional(),
  })
  .strict();
const fail = (status = 403) => new Response(null, { status });
export async function POST(req: Request) {
  const base = process.env.NEXTAUTH_URL;
  if (
    !base ||
    req.headers.get("origin") !== new URL(base).origin ||
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 2048
  )
    return fail();
  const input = schema.safeParse(await req.json().catch(() => null));
  if (!input.success) return fail(400);
  const { action, digest, code, email, reason } = input.data;
  const user =
    action === "download" ? null : (await getServerSession(authOptions))?.user;
  if (action !== "download" && (!user?.empresaId || user.role !== "admin"))
    return fail();
  if (
    !(await limit(
      "receipt:" + action + ":" + (user?.id || digest),
      action === "download" ? 8 : 30,
    ))
  )
    return fail(429);
  const row = await prisma.entrega.findFirst({
    where: {
      signatureDigest: digest,
      assinado: true,
      ...(user ? { empresaId: user.empresaId } : {}),
    },
    include: { pdfOriginal: true },
  });
  const a = row?.pdfOriginal;
  if (
    !row ||
    !a ||
    !row.signaturePayload ||
    !verify(
      row.signaturePayload,
      digest,
      row.signatureSeal,
      process.env.EPI_SIGNATURE_SECRET,
    )
  )
    return fail();
  const { empresaId, id: entregaId, colaboradorId } = row;
  const original = JSON.parse(row.signaturePayload);
  if (
    original.entregaId !== entregaId ||
    original.empresaId !== empresaId ||
    original.colaboradorId !== colaboradorId ||
    a.empresaId !== empresaId ||
    a.digest !== digest ||
    pdfHash(a.dados) !== a.pdfSha256 ||
    certificate(empresaId, entregaId, digest, a.pdfSha256) !== a.certificado
  )
    return fail();
  const log = { empresaId, entregaId, colaboradorId, operador: user?.id };
  const pin =
    action === "issue" ? String(randomInt(1000000000, 10000000000)) : code;
  const key = createHmac("sha256", process.env.EPI_AUDIT_KEY!)
    .update("receipt:" + digest + ":" + pin)
    .digest("hex");
  const ok = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Entrega" WHERE id=${entregaId} AND "empresaId"=${empresaId} FOR UPDATE`;
    if (
      await tx.epiAudit.findFirst({
        where: { empresaId, entregaId, evento: "DOCUMENTO_CANCELADO" },
      })
    )
      return false;
    if (
      user &&
      !(await tx.user.findFirst({
        where: { id: user.id, empresaId, role: "admin" },
        select: { id: true },
      }))
    )
      return false;
    const review = await tx.epiAudit.findFirst({
      where: {
        empresaId,
        entregaId,
        evento: { in: ["CONTESTACAO_ABERTA", "CONTESTACAO_MANTIDA"] },
      },
      orderBy: { id: "desc" },
    });
    const pending = review?.evento === "CONTESTACAO_ABERTA";
    if (action === "contest") {
      if (!reason || pending) return false;
      await audit(tx, {
        data: { ...log, evento: "CONTESTACAO_ABERTA", motivo: reason },
      });
      return true;
    }
    if (
      (action === "uphold" || action === "cancel") &&
      pending &&
      review?.operador === user?.id
    )
      return false;
    if (action === "uphold") {
      if (!reason || !pending) return false;
      await audit(tx, {
        data: {
          ...log,
          evento: "CONTESTACAO_MANTIDA",
          motivo: reason,
          tentativa: String(review.id),
        },
      });
      return true;
    }
    if (action === "cancel") {
      if (!reason) return false;
      await audit(tx, {
        data: {
          ...log,
          evento: "DOCUMENTO_CANCELADO",
          motivo: reason,
          tentativa: pending ? String(review.id) : null,
        },
      });
    } else if (action === "issue") {
      await tx.attemptBucket.create({
        data: { key, expires: new Date(Date.now() + 600000), hits: 1 },
      });
      await audit(tx, { data: { ...log, evento: "COMPROVANTE_LIBERADO" } });
    } else {
      if (
        !code ||
        !(
          await tx.attemptBucket.deleteMany({
            where: { key, expires: { gt: new Date() } },
          })
        ).count
      )
        return false;
      await audit(tx, { data: { ...log, evento: "COMPROVANTE_RESGATADO" } });
    }
    return true;
  });
  if (!ok) return fail();
  if (action === "download")
    return new Response(new Uint8Array(a.dados), {
      headers: {
        "Content-Type": "application/pdf",
        "Cache-Control": "private, no-store",
        "Content-Disposition": "attachment; filename=comprovante.pdf",
      },
    });
  let sent = false;
  if (
    action === "issue" &&
    email &&
    process.env.EPI_MAIL_URL?.startsWith("https://") &&
    process.env.EPI_MAIL_TOKEN &&
    process.env.EPI_MAIL_FROM
  ) {
    try {
      sent = (
        await fetch(process.env.EPI_MAIL_URL, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(5000),
          headers: {
            Authorization: "Bearer " + process.env.EPI_MAIL_TOKEN,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: process.env.EPI_MAIL_FROM,
            to: [email],
            subject: "Comprovante de entrega",
            text:
              "Consulte seu comprovante em " +
              new URL("/validar/" + digest, base).href +
              " com o código recebido separadamente.",
          }),
        })
      ).ok;
    } catch {}
  }
  if (action === "issue" && email) {
    await prisma.$transaction((tx) =>
      audit(tx, {
        data: {
          ...log,
          evento: sent ? "EMAIL_ACEITO_PELO_SERVICO" : "EMAIL_NAO_ENVIADO",
        },
      }),
    );
  }
  return Response.json(
    { pin: action === "issue" ? pin : undefined, sent },
    { headers: { "Cache-Control": "no-store" } },
  );
}
