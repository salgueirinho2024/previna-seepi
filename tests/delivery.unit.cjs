const test = require("node:test");
const assert = require("node:assert/strict");

const { receipt, reviewSeal } = require("../lib/receipt.ts");
const { faceioConfig, fingerprint } = require("../lib/faceio.ts");
const { currentAttempt } = require("../lib/delivery-auth.ts");
test("Provedor externo FACEIO desativado inclusive com configuração antiga", async () => {
  process.env.EPI_FACEIO_ENABLED = "true";
  process.env.EPI_FACEIO_EMPRESA_ID = "e";
  assert.equal(require("../lib/faceio.ts").faceioForCompany("e"), null);
  for (const route of ["cadastro", "webhook"])
    assert.equal(
      (
        await require("../app/api/faceio/" + route + "/route.ts").POST(
          new Request("https://test.invalid", { method: "POST" }),
        )
      ).status,
      410,
    );
});
