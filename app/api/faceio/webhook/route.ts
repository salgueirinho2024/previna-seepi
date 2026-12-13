import { audit, recordEvent, limit } from "@/lib/security";
import { required, validateProof } from "@/lib/individual-proof";
import { currentAttempt } from "@/lib/delivery-auth";
import {
  facialIdCandidates,
  eventSchema,
  faceioConfig,
  fingerprint,
  webhookAuthorized,
} from "@/lib/faceio";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (req.method === "POST") return new Response(null, { status: 410 });
  const config = faceioConfig();
  if (!config) return new Response(null, { status: 503 });
  if (!webhookAuthorized(req.headers.get("www-authenticate"), config.token)) {
    return new Response(null, { status: 401 });
  }
  if (
    req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  ) {
    return new Response(null, { status: 415 });
  }

  const input = await req.json().catch(() => null);
  const event = eventSchema.safeParse(input);
  if (!event.success || event.data.appId !== config.appId) {
    return new Response(null, { status: 400 });
  }
  // Only acknowledge a live attempt. The webhook never signs a receipt.
  const empresaId = process.env.EPI_FACEIO_EMPRESA_ID;
  if (empresaId && empresaId === process.env.EPI_LOCAL_EMPRESA_ID)
    return new Response(null, { status: 204 });
  if (
    event.data.eventName === "AUTH" &&
    empresaId &&
    process.env.EPI_FACEIO_ENABLED === "true"
  ) {
    const now = Date.now();
    const ids = facialIdCandidates(event.data.facialId, config.appId).map(
      (id) => fingerprint(config, id),
    );
    const matches = await prisma.colaborador.findMany({
      where: {
        empresaId,
        faceioFingerprint: { in: ids },
        faceioDeleting: false,
      },
      select: { id: true, faceChallenge: true, faceioFingerprint: true },
      take: 2,
    });
    const c = matches.length === 1 ? matches[0] : undefined;
    if (c?.faceioFingerprint) {
      const a = currentAttempt(c.faceChallenge, c.faceioFingerprint, now);
      if (!a || a.closed || a.authenticated || a.strict !== required())
        return new Response(null, { status: 200 });
      const proof = a.strict
        ? validateProof(
            input.epiProof,
            config.appId,
            event.data.facialId,
            a,
            now,
          )
        : undefined;
      if (a.strict && !proof) return new Response(null, { status: 422 });
      await prisma.$transaction(async (tx) => {
        const changed = await tx.colaborador.updateMany({
          where: {
            id: c.id,
            empresaId,
            faceioFingerprint: c.faceioFingerprint,
            faceChallenge: c.faceChallenge,
            faceioDeleting: false,
          },
          data: {
            faceChallenge: JSON.stringify({ ...a, proof, authenticated: now }),
          },
        });
        if (changed.count)
          await audit(tx, {
            data: {
              empresaId,
              colaboradorId: c.id,
              entregaId: a.entregaId,
              tentativa: a.nonceHash,
              evento: proof ? "AUTH_ATESTADO" : "AUTH_RECEBIDO",
            },
          });
      });
    }
  }
  if (
    event.data.eventName === "ENROLL" &&
    process.env.EPI_FACEIO_ENABLED === "true" &&
    process.env.EPI_FACEIO_EMPRESA_ID
  ) {
    const id = fingerprint(config, event.data.facialId);
    await prisma.faceioEnrollmentReceipt.createMany({
      data: [{ fingerprint: id }],
      skipDuplicates: true,
    });
  }
  return new Response(null, { status: 200 });
}
