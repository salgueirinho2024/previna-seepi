import { validCnpj } from "@/lib/cnpj";
import { archivePdf, context } from "@/lib/archive";
import { audit, recordEvent, limit } from "@/lib/security";
import { local } from "@/lib/local-config";
import {
  challenge,
  issuerReady,
  required,
  type Evidence,
} from "@/lib/individual-proof";
import { acceptance, hasCA } from "@/lib/acceptance";
import { automatic } from "@/lib/didit";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { randomBytes, randomInt, scryptSync } from "node:crypto";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifyPin } from "@/lib/pin.cjs";
import { receipt, reviewSeal, sealSignature } from "@/lib/receipt";
import { currentAttempt, hashNonce } from "@/lib/delivery-auth";
import {
  equal,
  faceioForCompany,
  facialIdSchema,
  facialIdCandidates,
  fingerprint,
} from "@/lib/faceio";

export const runtime = "nodejs";
const body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("cancelFace"),
    colaboradorId: z.string().min(1).max(128),
    entregaId: z.string().min(1).max(128),
    token: z.string().regex(/^[a-f0-9]{64}$/),
    reason: z.enum(["camera", "timeout", "network", "pad", "declined"]),
  }),
  z.object({
    action: z.literal("enroll"),
    colaboradorId: z.string().min(1).max(128),
    pin: z.string().regex(/^\d{8,12}$/),
  }),
  z.object({
    action: z.literal("sign"),
    colaboradorId: z.string().min(1).max(128),
    pin: z.string().regex(/^\d{8,12}$/),
    entregaId: z.string().min(1).max(128),
    accept: z.literal(true),
    termVersion: z.literal(acceptance.version),
    review: z.string().regex(/^[0-9a-f]{64}$/),
  }),
  z.object({
    action: z.literal("startFace"),
    colaboradorId: z.string().min(1).max(128),
    entregaId: z.string().min(1).max(128),
    accept: z.literal(true),
    termVersion: z.literal(acceptance.version),
    review: z.string().regex(/^[0-9a-f]{64}$/),
  }),
  z.object({
    action: z.literal("finishFace"),
    token: z.string().regex(/^[a-f0-9]{64}$/),
    facialId: facialIdSchema,
    witness: z.literal(true).optional(),
    prompt: z.string().max(100).optional(),
    colaboradorId: z.string().min(1).max(128),
    entregaId: z.string().min(1).max(128),
    accept: z.literal(true),
    termVersion: z.literal(acceptance.version),
    review: z.string().regex(/^[0-9a-f]{64}$/),
  }),
]);
const fail = (error: string, status = 400) =>
  NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user.empresaId) return fail("Sessão expirada.", 401);
  const origin = req.headers.get("origin");
  if (
    !origin ||
    !process.env.NEXTAUTH_URL ||
    origin !== new URL(process.env.NEXTAUTH_URL).origin
  ) {
    return fail("Origem inválida.", 403);
  }
  const key = process.env.EPI_SIGNATURE_SECRET;
  if (!key || key.length < 32)
    return fail("Assinatura indisponível. Use a ficha impressa.", 503);
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 8192
  )
    return fail("Envio inválido.", 400);
  if (
    !(await limit("pin:" + session.user.empresaId + ":" + session.user.id, 60))
  )
    return fail("Aguarde 15 minutos.", 429);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return fail("Confira os dados da entrega e a confirmação.");
  const b = parsed.data;
  const { id: operator, empresaId } = session.user;
  if (!["sign", "enroll"].includes(b.action))
    return fail("Método externo desativado.", 403);

  if (automatic(empresaId))
    return fail("Use o fluxo de prova de vida da empresa.", 403);
  const user = await prisma.user.findFirst({
    where: { id: operator, empresaId },
    select: { role: true, name: true },
  });
  if (!user) return fail("Sessão inválida.", 403);

  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Colaborador" WHERE id=${b.colaboradorId} AND "empresaId"=${empresaId} FOR UPDATE`;
      const c = await tx.colaborador.findFirst({
        where: { id: b.colaboradorId, empresaId },
      });
      if (!c) return fail("Colaborador não encontrado.", 404);
      const log = (evento: string, entregaId: string, tentativa?: string) =>
        audit(tx, {
          data: {
            empresaId,
            colaboradorId: c.id,
            operador: operator,
            evento,
            entregaId,
            tentativa,
          },
        });
      if (b.action === "cancelFace") {
        const a = currentAttempt(c.faceChallenge, c.faceioFingerprint ?? "");
        if (
          !a ||
          a.closed ||
          a.entregaId !== b.entregaId ||
          a.operator !== operator ||
          !equal(a.nonceHash, hashNonce(b.token))
        )
          return fail("Tentativa encerrada ou inválida.", 409);
        await tx.colaborador.update({
          where: { id: c.id },
          data: { faceChallenge: JSON.stringify({ ...a, closed: true }) },
        });
        await log(
          {
            declined: "PRESENCA_NAO_CONFIRMADA",
            pad: "ALERTA_PAD_CLIENTE",
            camera: "CAMERA_INTERROMPIDA",
            timeout: "TEMPO_ESGOTADO",
            network: "FALHA_DE_COMUNICACAO",
          }[b.reason],
          a.entregaId,
          a.nonceHash,
        );
        return NextResponse.json({ ok: true });
      }
      if (b.action === "enroll" || b.action === "sign") {
        if (faceioForCompany(empresaId))
          return fail("Use o reconhecimento facial ou a ficha impressa.", 403);
        if (b.action === "enroll") {
          if (user.role !== "admin")
            return fail("Somente administradores podem cadastrar o PIN.", 403);
          if (c.signaturePin) return fail("PIN já cadastrado.", 409);
          await audit(tx, {
            data: {
              empresaId,
              colaboradorId: c.id,
              operador: operator,
              evento: "PIN_CADASTRADO",
            },
          });
          const salt = randomBytes(16).toString("hex");
          await tx.colaborador.update({
            where: { id: c.id },
            data: {
              signaturePin:
                salt + ":" + scryptSync(b.pin, salt, 64).toString("hex"),
            },
          });
          return NextResponse.json({ ok: true });
        }
        if (!c.signaturePin)
          return fail(
            "Solicite o cadastro do seu PIN ou use a ficha impressa.",
          );
        if (c.signatureLockedUntil && c.signatureLockedUntil > new Date()) {
          return fail("Aguarde um minuto para tentar novamente.", 429);
        }
        if (!verifyPin(b.pin, c.signaturePin)) {
          await tx.colaborador.update({
            where: { id: c.id },
            data: { signatureLockedUntil: new Date(Date.now() + 60000) },
          });
          await audit(tx, {
            data: {
              empresaId,
              colaboradorId: c.id,
              operador: operator,
              evento: "PIN_RECUSADO",
            },
          });
          return fail("PIN inválido.", 403);
        }
      }
      await tx.$queryRaw`SELECT id FROM "Entrega" WHERE id=${b.entregaId} AND "empresaId"=${empresaId} FOR UPDATE`;
      const e = await tx.entrega.findFirst({
        where: {
          id: b.entregaId,
          colaboradorId: c.id,
          empresaId,
          assinado: false,
        },
        include: { itens: { include: { item: true } }, empresa: true },
      });
      if (
        !e ||
        !e.itens.length ||
        e.itens.some(({ item }) => item.empresaId !== empresaId)
      ) {
        return fail("Entrega indisponível, sem itens ou já assinada.", 409);
      }
      if (!validCnpj(e.empresa.cnpj) || e.itens.some((i) => i.quantidade < 1))
        return fail("Confira CNPJ e quantidades.", 422);
      const snapshot = receipt(e, c);
      if (!equal(b.review, reviewSeal(snapshot, operator, key))) {
        return fail(
          "A ficha foi alterada. Recarregue e confira os itens antes de assinar.",
          409,
        );
      }
      if (snapshot.itens.some((item) => !hasCA(item.ca))) {
        await log("CA_INVALIDO", e.id);
        return fail(
          "Confira o número do CA de cada EPI antes de assinar.",
          422,
        );
      }
      let presencial:
        | {
            desafio: string;
            operador: string;
            solicitadoEm: string;
            confirmadoEm: string;
            declaracao: string;
          }
        | undefined;
      let faceAuth:
        | {
            startedAt: string;
            receivedAt: string;
            attempt: string;
            proof?: Evidence;
          }
        | undefined;
      if (b.action !== "sign") {
        const config = faceioForCompany(empresaId);
        const fp = c.faceioFingerprint;
        if (!config || !fp || c.faceioDeleting || !c.faceioEncryptedId)
          return fail("Cadastro facial indisponível.", 409);
        const active = currentAttempt(c.faceChallenge, fp);
        if (b.action === "startFace") {
          if (required() && !issuerReady())
            return fail(
              "Prova individual indisponível. Use a ficha impressa.",
              503,
            );
          if (active)
            return fail(
              "Há uma tentativa em andamento. Aguarde até dois minutos.",
              409,
            );
          const token = randomBytes(32).toString("hex");
          const faceChallenge = JSON.stringify({
            version: "delivery-v4",
            strict: required(),
            entregaId: e.id,
            operator,
            review: b.review,
            fingerprint: fp,
            nonceHash: hashNonce(token),
            start: Date.now(),
          });
          await tx.colaborador.update({
            where: { id: c.id },
            data: { faceChallenge },
          });
          await log("TENTATIVA_INICIADA", e.id, hashNonce(token));
          return NextResponse.json({
            token,
            challenge: challenge(b.review, hashNonce(token)),
          });
        }
        if (
          !active ||
          active.strict !== required() ||
          active.closed ||
          active.entregaId !== e.id ||
          active.operator !== operator ||
          !equal(active.review, b.review) ||
          !equal(active.nonceHash, hashNonce(b.token))
        )
          return fail("Tentativa inválida ou expirada. Reabra a ficha.", 409);
        if (
          !facialIdCandidates(b.facialId, config.appId).some((id) =>
            equal(fingerprint(config, id), fp),
          )
        ) {
          await tx.colaborador.update({
            where: { id: c.id },
            data: {
              faceChallenge: JSON.stringify({ ...active, closed: true }),
            },
          });
          await log("ROSTO_DIVERGENTE", e.id, active.nonceHash);
          return fail(
            "O rosto reconhecido não corresponde ao colaborador desta entrega.",
            403,
          );
        }
        if (!active.authenticated)
          return NextResponse.json({ pending: true }, { status: 202 });
        if (active.strict && !active.proof)
          return fail("Comprovante individual ausente.", 409);
        if (!active.strict) {
          if (!active.prompt || !active.promptAt) {
            const words = [
              "azul",
              "campo",
              "folha",
              "sol",
              "café",
              "lua",
              "verde",
              "ponte",
              "rio",
              "terra",
              "vento",
              "mar",
            ];
            const prompt = Array.from(
              { length: 3 },
              () => words[randomInt(words.length)],
            ).join(" · ");
            await tx.colaborador.update({
              where: { id: c.id },
              data: {
                faceChallenge: JSON.stringify({
                  ...active,
                  prompt,
                  promptAt: Date.now(),
                }),
              },
            });
            await log("DESAFIO_PRESENCIAL", e.id, active.nonceHash);
            return NextResponse.json({ prompt }, { status: 202 });
          }
          if (b.witness !== true || b.prompt !== active.prompt)
            return fail(
              "O operador deve conferir a resposta presencialmente.",
              409,
            );
          if (Date.now() - active.promptAt > 60000)
            return fail("Conferência expirada. Recomece.", 409);
          presencial = {
            desafio: active.prompt,
            operador: operator,
            solicitadoEm: new Date(active.promptAt).toISOString(),
            confirmadoEm: new Date().toISOString(),
            declaracao:
              "Conferi a identidade e presenciei a resposta correta do colaborador ao desafio desta entrega.",
          };
        }
        faceAuth = {
          proof: active.proof,
          startedAt: new Date(active.start).toISOString(),
          receivedAt: new Date(active.authenticated).toISOString(),
          attempt: active.nonceHash,
        };
        await tx.colaborador.update({
          where: { id: c.id },
          data: { faceChallenge: null },
        });
      }
      const assinadoEm = new Date();
      const unidade = c.unidadeId
        ? (
            await tx.unidade.findFirst({
              where: { empresaId, id: c.unidadeId },
            })
          )?.nome
        : null;
      const signaturePayload = JSON.stringify({
        ...context(req),
        unidade,
        ...snapshot,
        cpf: c.cpf,
        cargo: c.cargo,
        setor: c.setorId
          ? (
              await tx.setor.findFirst({
                where: { empresaId, id: c.setorId },
                select: { nome: true },
              })
            )?.nome
          : null,
        operatorName: user.name,
        operador: operator,
        assinadoEm: assinadoEm.toISOString(),
        audit: {
          accepted: true,
          termVersion: b.termVersion,
          reviewedDigest: b.review,
          channel: faceAuth ? "FACEIO_AUTH_WEBHOOK" : "PIN",
          ...(faceAuth
            ? {
                correlation: faceAuth.proof
                  ? "signed_event_challenge"
                  : "matching_face_and_active_time_window",
                liveness: faceAuth.proof
                  ? "issuer_attested"
                  : "not_verified_by_server",
              }
            : {}),
        },
        method: faceAuth ? "FACEIO" : "PIN_INDIVIDUAL",
        faceAuth,
        presencial,
      });
      const seal = sealSignature(signaturePayload, key);
      await tx.entrega.update({
        where: { id: e.id },
        data: {
          assinado: true,
          assinaturaTipo: faceAuth ? "eletronica_facial" : "eletronica_pin",
          assinadoEm,
          signaturePayload,
          ...seal,
        },
      });
      await archivePdf(tx, signaturePayload, seal.signatureDigest);
      if (presencial)
        await log("PRESENCA_CONFIRMADA_OPERADOR", e.id, faceAuth?.attempt);
      await log(
        faceAuth ? "ASSINATURA_FACIAL" : "ASSINATURA_PIN",
        e.id,
        faceAuth?.attempt,
      );
      return NextResponse.json({ ok: true, digest: seal.signatureDigest });
    },
    { timeout: 15000 },
  );
}
