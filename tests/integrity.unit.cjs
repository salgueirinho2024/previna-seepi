const test = require("node:test"),
  assert = require("node:assert/strict");
const { metrics } = require("../lib/metrics.ts");
test("Separação de aquisição, PAD e reconhecimento", () => {
  const trial = {
    kind: "real",
    identity: true,
    quality: true,
    antifraud: false,
  };
  const m = metrics([
    trial,
    { ...trial, quality: false },
    { ...trial, kind: "other", invalid: true },
    { ...trial, kind: "screen", quality: false },
  ]);
  assert.match(m.Aquisição, /2\/3/);
  assert.match(m.FRR, /0\/1/);
  assert.match(m.BPCER, /1\/1/);
  assert.equal(m.FAR, "Sem amostra");
  assert.equal(m["APCER screen"], "Sem amostra");
});
test("Alterações no evento e no PDF invalidam selos", () => {
  process.env.EPI_AUDIT_KEY = "a".repeat(64);
  process.env.EPI_SIGNATURE_SECRET = "b".repeat(64);
  const { auditMac } = require("../lib/security.ts"),
    { certificate } = require("../lib/archive.ts");
  assert.notEqual(auditMac({ evento: "A" }), auditMac({ evento: "B" }));
  assert.notEqual(
    certificate("a", "1", "x", "y"),
    certificate("a", "2", "x", "y"),
  );
});
test("V2 real executa em CPU com imagem sintética, sem avaliar precisão", async () => {
  process.env.EPI_LOCAL_PAD_SHA256 =
    "5ea7c96f5e45c3083d3dc4135a891c52b491a512d5b292fd111bbe51d68935a7";
  const img = await require("sharp")({
    create: { width: 320, height: 320, channels: 3, background: "#999999" },
  })
    .jpeg()
    .toBuffer();
  const result = await require("../lib/local-pad.cjs").assess(
    img.toString("base64"),
    { x: 90, y: 90, width: 140, height: 140 },
  );
  assert.ok(Number.isFinite(result.score));
});
