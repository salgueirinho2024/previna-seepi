import { audit, recordEvent, limit } from "@/lib/security";
import { local } from "@/lib/local-config";
import { automatic } from "@/lib/didit";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  decryptId,
  encryptId,
  equal,
  facialIdCandidates,
  facialIdSchema,
  faceioConfig,
  faceioRest,
  fingerprint,
} from "@/lib/faceio";

export const runtime = "nodejs";
const base = z.object({ colaboradorId: z.string().min(1).max(128) });
const body = z.discriminatedUnion("action", [
  base.extend({
    action: z.literal("begin"),
    acknowledged: z.literal(true),
    resume: z.boolean().optional(),
  }),
  base.extend({
    action: z.literal("finish"),
    facialId: facialIdSchema,
    token: z.string().regex(/^[0-9a-f]{64}$/),
  }),
  base.extend({ action: z.literal("delete") }),
  base.extend({ action: z.literal("deleteLegacy") }),
  base.extend({
    action: z.literal("diagnose"),
    facialId: facialIdSchema,
    entregaId: z.string().min(1).max(128),
  }),
]);
const enrollmentSchema = z.object({
  token: z.string(),
  operator: z.string(),
  started: z.number(),
  enrollmentStarted: z.number().optional(),
});
const windowMs = 5 * 60_000;
const fail = (error: string, status = 400) =>
  NextResponse.json({ error }, { status });
const ok = () => NextResponse.json({ ok: true });

export async function POST(req: Request) {
  if (req.method === "POST") return new Response(null, { status: 410 });
  const session = await getServerSession(authOptions);
  if (!session?.user.empresaId) return fail("Sessão expirada.", 401);
  const origin = req.headers.get("origin");
  if (
    !origin ||
    (origin !== new URL(req.url).origin && origin !== process.env.NEXTAUTH_URL)
  ) {
    return fail("Origem inválida.", 403);
  }
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Dados do cadastro inválidos.");
  const b = parsed.data;
  const { id: operator, empresaId } = session.user;
  if (local(empresaId)) return fail("Use a câmera local.", 403);
  if (
    automatic(empresaId) &&
    b.action !== "delete" &&
    b.action !== "deleteLegacy"
  )
    return fail("Use o fluxo de prova de vida da empresa.", 403);
  const current = await prisma.user.findFirst({
    where: { id: operator, empresaId },
    select: { role: true },
  });
  if (!current || (b.action !== "diagnose" && current.role !== "admin"))
    return fail("Acesso restrito.", 403);
  const where = { id: b.colaboradorId, empresaId };
  const c = await prisma.colaborador.findFirst({
    where,
    select: {
      id: true,
      faceioFingerprint: true,
      faceioEncryptedId: true,
      faceioEnrollment: true,
      faceioDeleting: true,
    },
  });
  if (!c) return fail("Colaborador não encontrado.", 404);

  if (b.action === "deleteLegacy") {
    await prisma.colaborador.updateMany({
      where: { ...where, NOT: { faceTemplate: { startsWith: "local7:" } } },
      data: { faceTemplate: null, faceChallenge: null },
    });
    return ok();
  }

  const config = faceioConfig();
  if (
    !config ||
    process.env.EPI_FACEIO_EMPRESA_ID !== empresaId ||
    (b.action !== "delete" && process.env.EPI_FACEIO_ENABLED !== "true")
  ) {
    return fail("FACEIO indisponível. Utilize a ficha impressa.", 503);
  }
  const scope = [empresaId, c.id];

  if (b.action === "diagnose") {
    const entrega = await prisma.entrega.findFirst({
      where: {
        id: b.entregaId,
        empresaId,
        colaboradorId: c.id,
        assinado: false,
      },
      select: { id: true },
    });
    if (
      !entrega ||
      c.faceioDeleting ||
      !c.faceioFingerprint ||
      !facialIdCandidates(b.facialId, config.appId).some((id) =>
        equal(c.faceioFingerprint!, fingerprint(config, id)),
      )
    ) {
      return fail(
        "O resultado do widget não corresponde ao cadastro disponível para esta entrega.",
        409,
      );
    }
    return NextResponse.json({ ok: true, signed: false });
  }

  if (b.action === "begin") {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Colaborador" WHERE id=${c.id} AND "empresaId"=${empresaId} FOR UPDATE`;
      const fresh = await tx.colaborador.findFirst({ where });
      if (!fresh || fresh.faceioFingerprint || fresh.faceioDeleting)
        return fail("Já existe um cadastro facial ativo ou em exclusão.", 409);
      const previous = enrollmentSchema.safeParse(
        parseEnrollment(fresh.faceioEnrollment),
      );
      if (
        b.resume &&
        (!previous.success || previous.data.operator !== operator)
      ) {
        return fail(
          "A retomada exige uma tentativa anterior iniciada por este administrador.",
          409,
        );
      }
      const started = Date.now();
      const enrollmentStarted =
        b.resume && previous.success
          ? (previous.data.enrollmentStarted ?? previous.data.started)
          : started;
      const token = randomBytes(32).toString("hex");
      await tx.colaborador.update({
        where: { id: c.id },
        data: {
          faceioEnrollment: JSON.stringify({
            token,
            operator,
            started,
            enrollmentStarted,
          }),
        },
      });
      return NextResponse.json({ token });
    });
  }

  if (b.action === "delete") {
    if (!c.faceioEncryptedId || !c.faceioFingerprint)
      return fail("Cadastro FACEIO inexistente.", 404);
    // A marcação permanece após falha remota. A mesma exclusão pode ser retomada.
    const marked = await prisma.colaborador.updateMany({
      where: { ...where, faceioFingerprint: c.faceioFingerprint },
      data: { faceioDeleting: true, faceChallenge: null },
    });
    if (!marked.count) return fail("O cadastro mudou. Atualize a página.", 409);
    try {
      const id = decryptId(config, c.faceioEncryptedId, scope);
      if (!equal(c.faceioFingerprint, fingerprint(config, id)))
        return fail("Referência biométrica inconsistente.", 409);
      if (
        (await faceioRest(config, "checkfacialid", id)) &&
        !(await faceioRest(config, "deletefacialid", id))
      ) {
        return fail("O FACEIO não confirmou a exclusão. Tente novamente.", 502);
      }
      await prisma.$transaction(async (tx) => {
        const removed = await tx.colaborador.updateMany({
          where: {
            ...where,
            faceioFingerprint: c.faceioFingerprint,
            faceioDeleting: true,
          },
          data: {
            faceioFingerprint: null,
            faceioEncryptedId: null,
            faceioEnrollment: null,
            faceioDeleting: false,
          },
        });
        if (removed.count)
          await audit(tx, {
            data: {
              empresaId,
              colaboradorId: c.id,
              operador: operator,
              evento: "VINCULO_REMOVIDO",
            },
          });
      });
      return ok();
    } catch {
      return fail("Exclusão pendente no FACEIO. Tente novamente.", 502);
    }
  }

  const pending = enrollmentSchema.safeParse(
    parseEnrollment(c.faceioEnrollment),
  );
  if (
    !pending.success ||
    pending.data.operator !== operator ||
    !equal(pending.data.token, b.token) ||
    Date.now() >= pending.data.started + windowMs ||
    c.faceioFingerprint ||
    c.faceioDeleting
  ) {
    return fail("Cadastro expirado ou já concluído. Atualize a página.", 409);
  }

  const enrollmentStarted =
    pending.data.enrollmentStarted ?? pending.data.started;
  const receivedAt = {
    gte: new Date(enrollmentStarted),
    lt: new Date(enrollmentStarted + windowMs),
  };
  const receivedId = b.facialId;
  const variants = facialIdCandidates(receivedId, config.appId);
  if (!variants.length) {
    return fail(
      "O FACEIO retornou somente o ID do aplicativo. Falta o identificador facial do colaborador.",
      422,
    );
  }
  const candidates = variants.map((facialId) => ({
    facialId,
    fingerprint: fingerprint(config, facialId),
  }));
  const receipts = await prisma.faceioEnrollmentReceipt.findMany({
    where: {
      fingerprint: { in: candidates.map((candidate) => candidate.fingerprint) },
    },
  });
  const pendingReceipts = receipts.filter(
    (event) =>
      !event.consumedAt &&
      event.receivedAt >= receivedAt.gte &&
      event.receivedAt < receivedAt.lt,
  );
  const matching = candidates.filter((candidate) =>
    pendingReceipts.some(
      (event) => event.fingerprint === candidate.fingerprint,
    ),
  );
  const candidate =
    matching.find((entry) => entry.facialId === receivedId) ??
    (matching.length === 1 ? matching[0] : undefined);
  if (!candidate) {
    const suffix = receivedId.slice(-8);
    if (matching.length > 1)
      return fail(
        "Há mais de um recibo possível para esse identificador.",
        409,
      );
    if (receipts.some((event) => !event.consumedAt)) {
      return fail(
        `O recibo do FACEIO para o ID final ${suffix} está fora da janela da tentativa original.`,
        425,
      );
    }
    if (receipts.length)
      return fail(
        `O recibo do FACEIO para o ID final ${suffix} já foi utilizado.`,
        425,
      );
    return fail(
      `O Neon ainda não tem recibo para o ID retornado pela câmera (${receivedId.length} caracteres, final ${suffix}).`,
      425,
    );
  }
  const id = candidate.fingerprint;
  const eventWindow = { fingerprint: id, consumedAt: null, receivedAt };
  try {
    if (!(await faceioRest(config, "checkfacialid", candidate.facialId))) {
      return fail("Cadastro não localizado no FACEIO.", 409);
    }
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Colaborador" WHERE id=${c.id} AND "empresaId"=${empresaId} FOR UPDATE`;
      const updated = await tx.colaborador.updateMany({
        where: {
          ...where,
          faceioFingerprint: null,
          faceioDeleting: false,
          faceioEnrollment: c.faceioEnrollment,
        },
        data: {
          faceioFingerprint: id,
          faceioEncryptedId: encryptId(config, candidate.facialId, scope),
          faceioEnrollment: null,
        },
      });
      if (!updated.count || Date.now() >= pending.data.started + windowMs)
        throw new EnrollmentConflict();
      const event = await tx.faceioEnrollmentReceipt.updateMany({
        where: eventWindow,
        data: { consumedAt: new Date() },
      });
      if (!event.count) throw new EnrollmentConflict();
      await audit(tx, {
        data: {
          empresaId,
          colaboradorId: c.id,
          operador: operator,
          evento: "VINCULO_CRIADO",
        },
      });
      return ok();
    });
  } catch (error) {
    if (
      error instanceof EnrollmentConflict ||
      (error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002")
    ) {
      return fail(
        "Cadastro facial já utilizado ou alterado. Atualize a página.",
        409,
      );
    }
    return fail(
      "Não foi possível verificar o cadastro. Tente confirmar novamente.",
      502,
    );
  }
}

class EnrollmentConflict extends Error {}

function parseEnrollment(value: string | null): unknown {
  try {
    return JSON.parse(value ?? "null");
  } catch {
    return null;
  }
}
