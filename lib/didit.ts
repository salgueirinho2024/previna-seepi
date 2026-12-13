import { local } from "./local-config";
import { z } from "zod";
import type { DiditAttempt } from "@prisma/client";

export function automatic(company: string) {
  return false;
}
export const lifetime = 600000;
export function config() {
  const key = process.env.DIDIT_API_KEY;
  const enroll = process.env.DIDIT_ENROLL_WORKFLOW_ID;
  const match = process.env.DIDIT_MATCH_WORKFLOW_ID;
  const base = process.env.NEXTAUTH_URL;
  if (
    !key ||
    !base?.startsWith("https://") ||
    !enroll ||
    !match ||
    enroll === match ||
    !z.string().uuid().safeParse(enroll).success ||
    !z.string().uuid().safeParse(match).success
  )
    throw Error("Configuração Didit incompleta");
  return { key, enroll, match, base };
}
async function api(path: string, body?: object) {
  const res = await fetch("https://verification.didit.me/v3/session/" + path, {
    method: body ? "POST" : "GET",
    headers: { "x-api-key": config().key, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw Error("Falha no provedor");
  return res.json();
}
export async function createSession(a: DiditAttempt) {
  const data = await api("", {
    workflow_id: a.workflow,
    vendor_data: a.reference,
    callback: new URL("/didit/retorno/" + a.id, config().base).toString(),
    language: "pt",
    callback_method: "initiator",
    metadata: { epi: a.challenge },
    session_expiration_time: 3600,
  });
  const url = new URL(data.url);
  if (
    url.origin !== "https://verify.didit.me" ||
    url.username ||
    url.password ||
    data.workflow_id !== a.workflow ||
    data.vendor_data !== a.reference ||
    data.metadata?.epi !== a.challenge ||
    data.status !== "Not Started"
  )
    throw Error("Sessão inválida");
  return { url: url.href, sessionId: z.string().uuid().parse(data.session_id) };
}
export async function decision(a: DiditAttempt) {
  return await api(z.string().uuid().parse(a.sessionId) + "/decision/");
}

const identity = z.object({
  session_id: z.string().uuid(),
  session_kind: z.literal("user"),
  environment: z.literal("live"),
  workflow_id: z.string(),
  vendor_data: z.string(),
  metadata: z.object({ epi: z.string() }),
  status: z.string(),
});
const approved = z.string().refine((x) => x.toLowerCase() === "approved");
const check = z.object({
  status: approved,
  warnings: z.array(z.unknown()).max(0),
});
const final = identity.extend({
  status: approved,
  created_at: z.string(),
  status_override: z.null(),
  sandbox_scenario: z.null().optional(),
  shared_from_session: z.null().optional(),
  decision_trace: z.object({
    decided_by: z.literal("automatic"),
    decided_at: z.string(),
    status: approved,
  }),
  liveness_checks: z.tuple([check.extend({ method: z.literal("PASSIVE") })]),
  face_matches: z
    .array(check.extend({ source_image_session_id: z.string().uuid() }))
    .nullish(),
});
export function evaluate(raw: unknown, a: DiditAttempt, now = Date.now()) {
  const first = identity.safeParse(raw);
  if (
    !first.success ||
    now < a.inicio.getTime() ||
    now - a.inicio.getTime() > lifetime
  )
    return "deny";
  const p = first.data;
  if (
    p.session_id !== a.sessionId ||
    p.workflow_id !== a.workflow ||
    p.vendor_data !== a.reference ||
    p.metadata.epi !== a.challenge
  )
    return "deny";
  if (
    ["Not Started", "In Progress", "In Review", "Awaiting User"].includes(
      p.status,
    )
  )
    return "wait";
  const parsed = final.safeParse(raw);
  if (!parsed.success) return "deny";
  const d = parsed.data;
  const created = Date.parse(d.created_at),
    at = Date.parse(d.decision_trace.decided_at);
  if (
    !Number.isFinite(created) ||
    !Number.isFinite(at) ||
    created < a.inicio.getTime() - 2000 ||
    at < created ||
    at > now + 5000 ||
    at < a.inicio.getTime() - 2000
  )
    return "deny";
  if (a.entregaId && d.face_matches?.length !== 1) return "deny";
  return {
    sessionId: d.session_id,
    workflowId: d.workflow_id,
    challenge: a.challenge,
    decidedAt: d.decision_trace.decided_at,
    source: d.face_matches?.[0]?.source_image_session_id ?? null,
    liveness: "Approved",
    method: "PASSIVE",
    faceMatch: a.entregaId ? "Approved" : null,
  };
}
