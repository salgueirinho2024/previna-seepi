import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { local } from "@/lib/local-config";
import { decrypt } from "@/lib/local-template";
import { matches } from "@/lib/local-motion";
import { audit, limit } from "@/lib/security";
import { z } from "zod";
export const runtime = "nodejs";
export const maxDuration = 30;
const schema = z
  .object({
    kind: z.enum(["real", "other", "print", "screen", "video"]),
    colaboradorId: z.string().max(128),
    frames: z
      .array(
        z
          .string()
          .max(140000)
          .regex(/^[A-Za-z0-9+/]+=*$/),
      )
      .length(5),
  })
  .strict();
const reply = (data: object, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(req: Request) {
  const s = await getServerSession(authOptions);
  if (
    !s?.user.empresaId ||
    !local(s.user.empresaId) ||
    process.env.EPI_BIOMETRIC_LAB_ENABLED !== "true"
  )
    return reply({ error: "Laboratório indisponível" }, 403);
  const { empresaId, id } = s.user;
  const admin = await prisma.user.findFirst({
    where: { id, empresaId, role: "admin" },
  });
  if (
    !admin ||
    !process.env.NEXTAUTH_URL ||
    req.headers.get("origin") !== new URL(process.env.NEXTAUTH_URL).origin
  )
    return reply({ error: "Acesso restrito" }, 403);
  let kind: string | undefined,
    stage = "preparo";
  const begun = Date.now();
  try {
    if (
      !req.headers.get("content-type")?.startsWith("application/json") ||
      Number(req.headers.get("content-length")) > 720000
    )
      return reply({ error: "Envio inválido" }, 400);
    const raw = await req.text();
    if (raw.length > 720000) return reply({ error: "Envio excessivo" }, 413);
    const input = JSON.parse(raw);
    if (input?.action === "list") {
      const trials = await prisma.labTrial.findMany({
        where: { empresaId },
        orderBy: { created: "desc" },
        take: 1000,
      });
      return reply({
        rows: trials.map((t) => ({
          ...(t.result as object),
          id: t.id,
          date: t.created,
          kind: t.kind,
          device: t.device,
          invalid: t.invalid,
        })),
      });
    }
    if (input?.action === "invalidate") {
      const item = z
        .object({
          id: z.string().uuid(),
          reason: z.string().trim().min(4).max(160),
        })
        .safeParse(input);
      if (!item.success) return reply({ error: "Informe o motivo" }, 400);
      return prisma.$transaction(async (tx) => {
        const updated = await tx.labTrial.updateMany({
          where: { empresaId, id: item.data.id, invalid: false },
          data: { invalid: true },
        });
        if (!updated.count) return reply({ error: "Teste indisponível" }, 409);
        await audit(tx, {
          data: {
            empresaId,
            operador: id,
            colaboradorId: "LAB",
            evento: "LAB_INVALIDADO",
            tentativa: item.data.id,
            motivo: item.data.reason,
          },
        });
        return reply({ ok: true });
      });
    }
    if (!(await limit("lab:" + empresaId + ":" + id, 80)))
      return reply({ error: "Limite de testes. Aguarde 15 minutos." }, 429);
    const parsed = schema.safeParse(input);
    if (!parsed.success) return reply({ error: "Dados inválidos" }, 400);
    const { colaboradorId, frames } = parsed.data;
    if (new Set(frames).size !== 5)
      return reply({ error: "Capturas repetidas; repita o teste" }, 400);
    const c = await prisma.colaborador.findFirst({
      where: { id: colaboradorId, empresaId },
      select: { faceTemplate: true },
    });
    const key = process.env.EPI_LOCAL_STORAGE_KEY;
    if (
      !c?.faceTemplate?.startsWith("local7:") ||
      !key ||
      !/^[a-f0-9]{64}$/i.test(key)
    )
      return reply({ error: "Cadastro local indisponível" }, 409);
    kind = parsed.data.kind;
    const pad = await import("@/lib/local-pad.cjs");
    if (!pad.dualEnabled())
      return reply(
        { error: "Ative o MiniFASNet no ambiente de homologação" },
        409,
      );
    stage = "carregamento PAD";
    await pad.prepare();
    stage = "leitura da referência";
    const reference = decrypt(
      c.faceTemplate,
      Buffer.from(key, "hex"),
      JSON.stringify({ empresaId, colaboradorId }),
    );
    const { analyze } = await import("@/lib/local-inference.cjs");
    const start = Date.now(),
      distances: number[] = [],
      v2: number[] = [],
      v1: number[] = [];
    let reason = "";
    for (const frame of frames) {
      stage = "análise facial";
      const face = await analyze(frame);
      if (!face) {
        reason = "Não foi detectado exatamente um rosto";
        break;
      }
      if (face.problem) {
        reason = face.problem;
        break;
      }
      if (face.light < 42 || face.light > 220) {
        reason = "Iluminação fora da faixa";
        break;
      }
      if (!matches(face.points, "center")) {
        reason = "Distância ou posição frontal inadequada";
        break;
      }
      distances.push(
        Math.hypot(
          ...face.vector.map((x: number, i: number) => x - reference[i]),
        ),
      );
      stage = "inferência PAD";
      const result = await pad.assess(frame, face.box);
      v2.push(result.score);
      if (result.v1se) v1.push(result.v1se.score);
    }
    const quality = !reason,
      distance = quality ? Math.max(...distances) : null;
    const identity = distance === null ? null : distance < 0.49;
    const antifraud = quality ? [...v2, ...v1].every((x) => x >= 0.9) : null;
    const result = {
      mode: v1.length ? "V2 + V1SE" : "V2",
      quality,
      distance,
      identity,
      antifraud,
      v2: quality ? Math.min(...v2) : null,
      v1: quality && v1.length === 5 ? Math.min(...v1) : null,
      reason:
        reason ||
        [
          !identity ? "Identidade incompatível" : "",
          !antifraud ? "Antifraude abaixo de 0,90" : "",
        ]
          .filter(Boolean)
          .join(" / ") ||
        "Aprovado",
      accepted: !!(quality && identity && antifraud),
      ms: Date.now() - start,
    };
    const device = /ipad|tablet/i.test(req.headers.get("user-agent") || "")
      ? "Tablet"
      : /mobile|android/i.test(req.headers.get("user-agent") || "")
        ? "Celular"
        : "Computador";
    const row = await prisma.labTrial.create({
      data: { empresaId, operador: id, kind: parsed.data.kind, device, result },
    });
    return reply({ ...result, id: row.id, device, date: row.created });
  } catch {
    if (kind) {
      const result = {
        technical: true,
        accepted: false,
        quality: false,
        reason: "Falha técnica em " + stage,
        identity: null,
        distance: null,
        antifraud: null,
        v1: null,
        v2: null,
        ms: Date.now() - begun,
      };
      const row = await prisma.labTrial
        .create({
          data: {
            empresaId,
            operador: id,
            kind,
            device: "Indeterminado",
            result,
          },
        })
        .catch(() => null);
      if (row)
        return reply({
          ...result,
          id: row.id,
          device: row.device,
          date: row.created,
        });
    }
    return reply({ error: "Falha técnica. Teste sem registro." }, 503);
  }
}
