const test = require("node:test"),
  assert = require("node:assert/strict");
test("TOTP RFC 6238 truncado e recusa de código fora da janela", () => {
  const { otp, claimKey } = require("../lib/totp.ts"),
    k = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  assert.equal(otp(k, 1), "287082");
  assert.ok(claimKey("a", k, "287082", 59000));
  assert.equal(claimKey("a", k, "287082", 180000), null);
});
test("Conferência V2 e V1SE reais no mesmo JPEG", async () => {
  Object.assign(process.env, {
    EPI_PAD_V1SE_ENABLED: "true",
    EPI_PAD_V1SE_SHA256:
      "6d8759f1a55b73eb73d1d487a1af51496da6e866ee31933c19ec6d495ff739fa",
    EPI_LOCAL_PAD_SHA256:
      "5ea7c96f5e45c3083d3dc4135a891c52b491a512d5b292fd111bbe51d68935a7",
  });
  const jpeg = await require("sharp")({
    create: { width: 320, height: 320, channels: 3, background: "#808080" },
  })
    .jpeg()
    .toBuffer();
  const out = await require("../lib/local-pad.cjs").assess(
    jpeg.toString("base64"),
    { x: 80, y: 80, width: 160, height: 160 },
  );
  assert.ok(Number.isFinite(out.v1se.score));
  assert.notEqual(out.modelHash, out.v1se.modelHash);
  assert.equal(out.passed, out.score >= 0.9 && out.v1se.score >= 0.9);
});
test("Qualidade do rosto e métricas sem falhas técnicas", () => {
  const { quality } = require("../lib/quality.cjs"),
    box = { x: 60, y: 60, width: 180, height: 180 };
  assert.match(quality(Buffer.alloc(307200), box), /luz/);
  assert.match(quality(Buffer.alloc(307200, 130), box), /definição/);
  const m = require("../lib/metrics.ts").metrics([
    { technical: true, quality: false, kind: "screen", antifraud: null },
  ]);
  assert.equal(m.Aquisição, "Sem amostra");
  assert.match(m.Técnicas, /1\/1/);
});
test("Simulação separa motores e ignora ensaios inválidos ou incompletos", () => {
  const { sensitivity } = require("../lib/metrics.ts");
  const row = {
    kind: "other",
    mode: "V2",
    distance: 0.49,
    v2: 0.92,
    quality: true,
  };
  const data = sensitivity([
    row,
    { ...row, invalid: true },
    { ...row, technical: true },
    { ...row, mode: "V2 + V1SE" },
    { ...row, mode: "V2 + V1SE", v1: 0.88 },
  ]);
  assert.equal(data.length, 10);
  assert.ok(data.every((s) => s.n === 1));
  assert.match(data[1].FAR, /^0\/1/);
  assert.match(data[2].FAR, /^1\/1/);
  assert.match(data[6].BPCER, /^1\/1/);
});
