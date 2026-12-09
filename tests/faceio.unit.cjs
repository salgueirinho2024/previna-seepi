const test = require("node:test");
const assert = require("node:assert/strict");
const { scryptSync } = require("node:crypto");
const { verifyPin } = require("../lib/pin.cjs");
const { encryptId, decryptId, fingerprint, eventSchema, webhookAuthorized } = require("../lib/faceio.ts");
const { receipt, receiptTerm, reviewSeal } = require("../lib/receipt.ts");

test("PIN existente mantém o formato scrypt e rejeita entradas inválidas", () => {
  const salt = "a".repeat(32);
  const credential = salt + ":" + scryptSync("12345678", salt, 64).toString("hex");
  assert(verifyPin("12345678", credential));
  assert(!verifyPin("12345679", credential));
  assert(!verifyPin("12345678", "credencial-corrompida"));
});

test("AES-GCM protege o Facial ID e autentica empresa, colaborador e aplicação", () => {
  const cfg = { key: Buffer.alloc(32, 19), appId: "fio-teste" };
  const scope = ["empresa-a", "colaborador-x"];
  const ciphertext = encryptId(cfg, "facial-id-ficticio", scope);
  assert.notEqual(ciphertext, encryptId(cfg, "facial-id-ficticio", scope));
  assert.equal(decryptId(cfg, ciphertext, scope), "facial-id-ficticio");
  assert.throws(() => decryptId(cfg, ciphertext, ["empresa-b", scope[1]]));
  assert.throws(() => decryptId({ ...cfg, appId: "fio-outro" }, ciphertext, scope));
  const last = ciphertext.endsWith("0") ? "1" : "0";
  assert.throws(() => decryptId(cfg, ciphertext.slice(0, -1) + last, scope));
  assert.notEqual(fingerprint(cfg, "id-1"), fingerprint(cfg, "id-2"));
});

test("autenticação e esquema do webhook usam somente os campos documentados", () => {
  assert(webhookAuthorized("Bearer valor-secreto", "valor-secreto"));
  assert(!webhookAuthorized("Bearer outro", "valor-secreto"));
  assert(!webhookAuthorized("valor-secreto", "valor-secreto"));
  assert(!webhookAuthorized(null, "valor-secreto"));
  const event = { eventName: "ENROLL", facialId: "teste-123", appId: "fio-teste" };
  assert.deepEqual(eventSchema.parse({ ...event, clientIp: "192.0.2.1", details: { age: "40" } }), event);
  assert(!eventSchema.safeParse({ ...event, eventName: "SIGNED" }).success);
});

test("vínculo da conferência muda com operador, entrega, CA e quantidade", () => {
  const employee = { id: "colaborador", nome: "Pessoa Teste", matricula: null };
  const delivery = {
    id: "entrega", empresaId: "empresa", empresa: { nome: "Teste", cnpj: null },
    entregueEm: new Date("2026-12-01T12:00:00Z"),
    itens: [{ id: "item", quantidade: 1, proximaTroca: null, item: { nome: "Luva", ca: "123" } }],
  };
  const snapshot = receipt(delivery, employee);
  assert.equal(snapshot.term, receiptTerm);
  const key = "k".repeat(32);
  const signed = reviewSeal(snapshot, "op", key);
  assert.notEqual(signed, reviewSeal(snapshot, "outro-op", key));
  assert.notEqual(signed, reviewSeal({ ...snapshot, entregaId: "outra" }, "op", key));
  assert.notEqual(signed, reviewSeal({ ...snapshot, itens: [{ ...snapshot.itens[0], quantidade: 2 }] }, "op", key));
  assert.notEqual(signed, reviewSeal({ ...snapshot, itens: [{ ...snapshot.itens[0], ca: "999" }] }, "op", key));
});
