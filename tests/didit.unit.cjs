const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { evaluate } = require("../lib/didit.ts");
const { receipt, reviewSeal } = require("../lib/receipt.ts");
const { diditAcceptance } = require("../lib/acceptance.ts");
const now = Date.now(),
  at = new Date(now).toISOString();
const a = {
  inicio: new Date(now - 1000),
  workflow: randomUUID(),
  sessionId: randomUUID(),
  reference: "ref",
  challenge: "hash",
  entregaId: "delivery",
};
const good = {
  created_at: at,
  session_kind: "user",
  environment: "live",
  metadata: { epi: a.challenge },
  session_id: a.sessionId,
  workflow_id: a.workflow,
  vendor_data: a.reference,
  status: "Approved",
  status_override: null,
  decision_trace: {
    decided_by: "automatic",
    status: "Approved",
    decided_at: at,
  },
  liveness_checks: [
    {
      method: "PASSIVE",
      status: "Approved",
      warnings: [],
      video_url: "no-store",
    },
  ],
  face_matches: [
    { status: "Approved", warnings: [], source_image_session_id: randomUUID() },
  ],
};
test("Didit exige prova de vida e comparação automáticas na mesma sessão", () => {
  const ok = evaluate(good, a, now);
  assert.equal(ok.liveness, "Approved");
  assert.ok(!JSON.stringify(ok).includes("no-store"));
  for (const diff of [
    { session_id: randomUUID() },
    { metadata: { epi: "outra" } },
    { vendor_data: "outro" },
    { workflow_id: randomUUID() },
    { environment: "sandbox" },
    { status_override: {} },
    { decision_trace: { ...good.decision_trace, decided_by: "manual" } },
    { face_matches: [] },
    { liveness_checks: [] },
    { face_matches: [{ ...good.face_matches[0], status: "Declined" }] },
    { liveness_checks: [{ ...good.liveness_checks[0], warnings: [{}] }] },
    { liveness_checks: [{ ...good.liveness_checks[0], status: "Declined" }] },
    { shared_from_session: "outra" },
    { created_at: new Date(now - 120000).toISOString() },
  ])
    assert.equal(evaluate({ ...good, ...diff }, a, now), "deny");
  assert.equal(evaluate(good, a, now + 601000), "deny");
  assert.equal(evaluate({ ...good, status: "In Progress" }, a, now), "wait");
});
test("Didit desativado", async () => {
  assert.equal(
    (
      await require("../app/api/didit/route.ts").POST(
        new Request("https://test.invalid", { method: "POST" }),
      )
    ).status,
    410,
  );
});
