import { archivePdf, context } from "@/lib/archive";
import { audit, recordEvent, limit } from "@/lib/security";
import { getServerSession } from "next-auth";
import { randomBytes, createHash } from "node:crypto";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { local } from "@/lib/local-config";
import { matches, similar, Pose } from "@/lib/local-motion";
import { encrypt, decrypt } from "@/lib/local-template";
import { receipt, reviewSeal, sealSignature } from "@/lib/receipt";
import { validCnpj } from "@/lib/cnpj";
import { localAcceptance, hasCA } from "@/lib/acceptance";

export const runtime = "nodejs";
export const maxDuration = 30;
const id = z.string().min(1).max(128);
const input = z
  .object({
    action: z.enum(["start", "finish", "revoke"]),
    colaboradorId: id,
    entregaId: id.optional(),
    review: z.string().length(64).optional(),
    accept: z.literal(true).optional(),
    privacy: z.literal(localAcceptance.privacyVersion).optional(),
    version: z.literal(localAcceptance.version).optional(),
    reason: z.string().trim().min(10).max(500).optional(),
    nonce: z.string().length(64).optional(),
    frames: z
      .array(
        z
          .string()
          .max(140000)
          .regex(/^[A-Za-z0-9+/]+=*$/),
      )
      .length(5)
      .optional(),
  })
  .strict();
const reply = (data: object, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const deny = (
  error = "Tentativa inválida ou expirada. Reabra a ficha.",
  status = 409,
) => reply({ error }, status);
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user.empresaId) return deny("Sessão expirada.", 401);
  const { empresaId, id: operador } = session.user;
  const secret = process.env.EPI_SIGNATURE_SECRET,
    hex = process.env.EPI_LOCAL_STORAGE_KEY;
  if (
    !local(empresaId) ||
    !secret ||
    secret.length < 32 ||
    !hex ||
    !/^[a-f0-9]{64}$/i.test(hex) ||
    !process.env.NEXTAUTH_URL ||
    req.headers.get("origin") !== new URL(process.env.NEXTAUTH_URL).origin
  )
    return deny("Verifique a configuração do piloto.", 403);
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 720000
  )
    return deny("Envio inválido.", 400);
  const raw = await req.text();
  if (raw.length > 720000) return deny("Imagens muito grandes.", 413);
  try {
    if (!(await limit("face:" + empresaId + ":" + operador, 50)))
      return deny("Aguarde 15 minutos.", 429);
    const parsed = input.safeParse(JSON.parse(raw));
    if (!parsed.success) return deny("Dados inválidos.", 400);
    const {
      action,
      colaboradorId,
      entregaId,
      review,
      accept,
      version,
      nonce,
      frames,
      reason,
    } = parsed.data;
    const where = { id: colaboradorId, empresaId },
      scope = { empresaId, colaboradorId },
      log = { ...scope, operador, entregaId: entregaId ?? null };
    const key = Buffer.from(hex, "hex"),
      aad = JSON.stringify(scope);
    const user = await prisma.user.findFirst({
      where: { id: operador, empresaId },
      select: { role: true, name: true },
    });
    if (!user || ((!entregaId || action === "revoke") && user.role !== "admin"))
      return deny("Acesso restrito.", 403);
    const c = await prisma.colaborador.findFirst({
      where,
      select: {
        id: true,
        nome: true,
        matricula: true,
        faceTemplate: true,
        faceChallenge: true,
        localLockedUntil: true,
        localFailures: true,
      },
    });
    if (!c) return deny();
    const template = c.faceTemplate;
    if (template && !template.startsWith("local7:"))
      return deny("Há um cadastro antigo. Solicite revisão ao administrador.");
    if (action === "revoke") {
      if (!template || entregaId || !reason)
        return deny("Informe o motivo da remoção.");
      return await prisma.$transaction(async (tx) => {
        if (
          !(await tx.user.findFirst({
            where: { id: operador, empresaId, role: "admin" },
          }))
        )
          return deny("Acesso restrito.", 403);
        const changed = await tx.colaborador.updateMany({
          where: { ...where, faceTemplate: template },
          data: { faceTemplate: null, faceChallenge: null },
        });
        if (!changed.count) return deny();
        await audit(tx, {
          data: { ...log, evento: "LOCAL_REMOVIDA", motivo: reason },
        });
        return reply({ ok: true });
      });
    }
    if (c.localLockedUntil && c.localLockedUntil > new Date())
      return deny(
        "Bloqueado temporariamente. Aguarde 15 minutos ou use papel.",
        429,
      );
    if (!!template !== !!entregaId)
      return deny(
        "Cadastro facial ou modalidade de entrega divergente. Atualize a página.",
      );
    if (!accept || !version || !parsed.data.privacy)
      return deny("Confirme o termo de aceite antes de continuar.");
    const binding = hash(
      JSON.stringify([log, version, review, c.nome, c.matricula, template]),
    );
    if (action === "start") {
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
        if (!e)
          return deny("Entrega indisponível ou já assinada. Atualize a ficha.");
        if (!validCnpj(e.empresa.cnpj))
          return deny(
            "CNPJ da empresa ausente ou inválido. Corrija o cadastro e atualize a ficha.",
          );
        if (!e.itens.length) return deny("Entrega sem equipamentos.");
        if (
          e.itens.some(
            (i) => i.item.empresaId !== empresaId || i.quantidade < 1,
          )
        )
          return deny("Itens da entrega inválidos.");
        if (e.itens.some((i) => !hasCA(i.item.ca)))
          return deny(
            "Há EPI sem CA válido. Corrija o cadastro e atualize a ficha.",
          );
        if (
          reviewSeal(receipt(e, c, localAcceptance), operador, secret) !==
          review
        )
          return deny(
            "Ficha desatualizada. Recarregue a página e confira os dados novamente.",
          );
      }
      const previous = JSON.parse(c.faceChallenge || "null");
      if (previous?.local === 10 && Date.now() - previous.start < 8000)
        return deny("Aguarde oito segundos para tentar novamente.");
      const token = randomBytes(32).toString("hex"),
        tentativa = hash(token);
      const pad = await import("@/lib/local-pad.cjs");
      if (!pad.dualEnabled())
        return deny("Antifraude indisponível. Use PIN ou papel.", 503);
      if (pad.enabled()) {
        try {
          await pad.prepare();
        } catch {
          return deny("Proteção antifraude indisponível. Utilize papel.", 503);
        }
      }
      const steps: Pose[] = ["center", "center", "center", "center", "center"];
      const faceChallenge = JSON.stringify({
        local: 10,
        binding,
        tentativa,
        steps,
        padRequired: pad.enabled(),
        start: Date.now(),
      });
      return await prisma.$transaction(async (tx) => {
        const changed = await tx.colaborador.updateMany({
          where: {
            ...where,
            faceTemplate: template,
            faceChallenge: c.faceChallenge,
          },
          data: { faceChallenge },
        });
        if (!changed.count) return deny();
        await audit(tx, {
          data: {
            ...log,
            evento: "LOCAL_INICIO",
            motivo:
              "Ciência " + localAcceptance.privacyVersion + " / " + version,
            tentativa,
          },
        });
        return reply({ steps, nonce: token });
      });
    }
    if (!nonce || !frames || !c.faceChallenge) return deny();
    const a = JSON.parse(c.faceChallenge),
      tentativa = hash(nonce);
    if (
      a?.local !== 10 ||
      !Array.isArray(a.steps) ||
      a.steps.length !== 5 ||
      a.steps.some((step: unknown) => step !== "center") ||
      a.used ||
      a.binding !== binding ||
      a.tentativa !== tentativa ||
      Date.now() - a.start < 1500 ||
      Date.now() - a.start > 120000
    )
      return deny();
    const used = JSON.stringify({ ...a, used: true });
    const claimed = await prisma.colaborador.updateMany({
      where: {
        ...where,
        faceTemplate: template,
        faceChallenge: c.faceChallenge,
      },
      data: { faceChallenge: used },
    });
    if (!claimed.count) return deny();
    const refuse = async (reason: string) => {
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Colaborador" WHERE id=${colaboradorId} AND "empresaId"=${empresaId} FOR UPDATE`;
        const current = await tx.colaborador.findFirstOrThrow({ where });
        const failures =
          current.localLockedUntil && current.localLockedUntil <= new Date()
            ? 1
            : current.localFailures + 1;
        await tx.colaborador.updateMany({
          where,
          data: {
            localFailures: failures,
            localLockedUntil:
              failures >= 5 ? new Date(Date.now() + 900000) : null,
          },
        });
        await audit(tx, {
          data: {
            ...log,
            motivo: reason,
            evento: failures >= 5 ? "LOCAL_BLOQUEADA" : "LOCAL_RECUSADA",
            tentativa,
          },
        });
      });
      return deny(reason + " Reinicie a tentativa ou use papel.");
    };
    if (new Set(frames).size !== 5)
      return await refuse(
        "A câmera repetiu uma imagem. Verifique se o vídeo travou.",
      );
    const tokens = frames.map((frame) =>
      createHash("sha256")
        .update(empresaId)
        .update(Buffer.from(frame, "base64"))
        .digest("hex"),
    );
    if (new Set(tokens).size !== 5) return await refuse("Capturas repetidas.");
    const fresh = await prisma.attemptBucket.createMany({
      data: tokens.sort().map((key) => ({
        key,
        hits: 1,
        expires: new Date(Date.now() + 86400000),
      })),
      skipDuplicates: true,
    });
    if (fresh.count !== 5) return await refuse("Captura já utilizada.");
    const { analyze } = await import("@/lib/local-inference.cjs");
    const reference = template ? decrypt(template, key, aad) : null;
    const vectors: number[][] = [],
      distances: number[] = [],
      pixels = new Set<string>();
    const pad = await import("@/lib/local-pad.cjs");
    if (!pad.enabled() || Boolean(a.padRequired) !== pad.enabled())
      return deny("Configuração alterada. Reabra a ficha.");
    const padResults: { score: number; modelHash: string; passed: boolean }[] =
      [];
    for (let i = 0; i < 5; i++) {
      const face = await analyze(frames[i]);
      const step = "Etapa " + (i + 1) + "/5. ";
      if (!face)
        return await refuse(
          step +
            "Não foi possível detectar um único rosto. Centralize o rosto e evite luz atrás de você.",
        );
      if (face.problem) return await refuse(step + face.problem);
      if (!face.pixelId || pixels.has(face.pixelId))
        return await refuse("Quadros idênticos. Confira a câmera.");
      pixels.add(face.pixelId);
      if (reference)
        distances.push(
          Math.hypot(
            ...face.vector.map((x: number, j: number) => x - reference[j]),
          ),
        );
      if (face.light < 42 || face.light > 220)
        return await refuse("Ajuste a iluminação frontal.");
      if (!matches(face.points, a.steps[i]))
        return await refuse(
          step +
            "Rosto fora da posição frontal. Olhe naturalmente para a câmera.",
        );
      if (!similar(face.vector, reference ?? vectors[0] ?? face.vector))
        return await refuse(
          step +
            (reference
              ? "A comparação com o cadastro não foi confirmada. Confira o colaborador selecionado."
              : "A comparação com a primeira imagem falhou. Mantenha a mesma distância da câmera."),
        );
      if (!pad.dualEnabled())
        return deny("Antifraude indisponível. Use PIN ou papel.", 503);
      if (pad.enabled()) {
        try {
          const result = await pad.assess(frames[i], face.box);
          if (!result.v1se)
            return deny("V1SE indisponível. Use PIN ou papel.", 503);
          if (!result.passed)
            return await refuse(
              "Captura não aprovada pela análise antifraude.",
            );
          padResults.push(result);
        } catch {
          return deny("Proteção antifraude indisponível. Utilize papel.", 503);
        }
      }
      vectors.push(face.vector);
    }
    const claimedPixels = await prisma.attemptBucket.createMany({
      data: [...pixels]
        .sort()
        .map((id) => ({
          key: hash(JSON.stringify(["pixels", empresaId, id])),
          hits: 1,
          expires: new Date(Date.now() + 86400000),
        })),
      skipDuplicates: true,
    });
    if (claimedPixels.count !== 5)
      return await refuse("Imagem já utilizada. Faça nova captura.");
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Empresa" WHERE id=${empresaId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM "Colaborador" WHERE id=${colaboradorId} AND "empresaId"=${empresaId} FOR UPDATE`;
      const active = await tx.user.findFirst({
        where: { id: operador, empresaId },
        select: { role: true, name: true },
      });
      const person = await tx.colaborador.findFirst({
        where: {
          ...where,
          faceTemplate: template,
          faceChallenge: used,
          nome: c.nome,
          matricula: c.matricula,
        },
      });
      if (
        !active ||
        (!entregaId && active.role !== "admin") ||
        !person ||
        (person.localLockedUntil && person.localLockedUntil > new Date()) ||
        Date.now() - a.start > 120000
      )
        return deny();
      let digest: string | undefined;
      if (entregaId) {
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
        if (
          !e ||
          !validCnpj(e.empresa.cnpj) ||
          !e.itens.length ||
          e.itens.some(
            (i) =>
              !hasCA(i.item.ca) ||
              i.item.empresaId !== empresaId ||
              i.quantidade < 1,
          )
        )
          return deny();
        const snap = receipt(e, person, localAcceptance);
        if (reviewSeal(snap, operador, secret) !== review)
          return deny("Ficha alterada. Confira novamente.");
        const assinadoEm = new Date();
        const unidade = person.unidadeId
          ? (
              await tx.unidade.findFirst({
                where: { empresaId, id: person.unidadeId },
              })
            )?.nome
          : null;
        const signaturePayload = JSON.stringify({
          ...context(req),
          unidade,
          ...snap,
          cpf: person.cpf,
          cargo: person.cargo,
          setor: person.setorId
            ? (
                await tx.setor.findFirst({
                  where: { empresaId, id: person.setorId },
                  select: { nome: true },
                })
              )?.nome
            : null,
          operatorName: active.name,
          operador,
          assinadoEm: assinadoEm.toISOString(),
          method: "LOCAL",
          audit: {
            accepted: true,
            termVersion: version,
            privacyVersion: localAcceptance.privacyVersion,
            privacyAcknowledged: true,
            reviewedDigest: review,
            channel: "LOCAL_SERVER_10",
            liveness:
              padResults.length === 5
                ? "experimental_pad_passed"
                : "not_verified",
          },
          faceAuth: {
            attempt: tentativa,
            startedAt: new Date(a.start).toISOString(),
            movements: [],
            captureMode: "frontal_multiframe",
            match: true,
            distances,
            maxDistance: Math.max(...distances),
            distanceThreshold: 0.49,
            certified: false,
            pad:
              padResults.length === 5
                ? {
                    frames: padResults,
                    model: "MiniFASNet-V2",
                    modelHash: padResults[0].modelHash,
                    scores: padResults.map((r) => r.score),
                    threshold: 0.9,
                    certified: false,
                  }
                : null,
          },
        });
        await tx.entrega.update({
          where: { id: entregaId },
          data: {
            assinado: true,
            assinaturaTipo: "eletronica_facial",
            assinadoEm,
            signaturePayload,
            ...sealSignature(signaturePayload, secret),
          },
        });
        digest = sealSignature(signaturePayload, secret).signatureDigest;
        await archivePdf(tx, signaturePayload, digest);
      } else {
        const avg = vectors[0].map(
          (x, i) => (x + vectors[2][i] + vectors[4][i]) / 3,
        );
        const others = await tx.colaborador.findMany({
          where: {
            empresaId,
            id: { not: colaboradorId },
            faceTemplate: { startsWith: "local7:" },
          },
          select: { id: true, faceTemplate: true },
        });
        for (const other of others) {
          const existing = decrypt(
            other.faceTemplate!,
            key,
            JSON.stringify({ empresaId, colaboradorId: other.id }),
          );
          if ([avg, ...vectors].some((v) => similar(v, existing))) {
            await audit(tx, {
              data: { ...log, evento: "LOCAL_DUPLICIDADE", tentativa },
            });
            return deny(
              "Este rosto possivelmente já está vinculado a outro colaborador. Solicite revisão administrativa.",
            );
          }
        }
        await tx.colaborador.update({
          where: { id: colaboradorId },
          data: { faceTemplate: encrypt(avg, key, aad), faceChallenge: null },
        });
      }
      await tx.colaborador.updateMany({
        where,
        data: { localFailures: 0, localLockedUntil: null },
      });
      await audit(tx, {
        data: {
          ...log,
          evento: entregaId ? "LOCAL_ASSINADA" : "LOCAL_CADASTRADA",
          tentativa,
        },
      });
      return reply({
        ok: true,
        digest,
        verification: {
          faceDetected: vectors.length === 5,
          biometricMatch: Boolean(
            entregaId && reference && vectors.length === 5,
          ),
          antifraud: padResults.length === 5 ? "passed" : "not_verified",
          signatureRecorded: Boolean(entregaId),
        },
      });
    });
  } catch {
    return deny(
      "Falha na verificação. Confira a ficha antes de tentar novamente.",
      503,
    );
  }
}
