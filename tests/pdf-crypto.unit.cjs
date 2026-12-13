const test = require("node:test");
const assert = require("node:assert/strict");
const { pdfHash } = require("../lib/pdf-crypto.ts");
test("Confere os bytes do arquivo histórico sem certificado ou senha", () => {
  assert.equal(pdfHash(Buffer.from("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.notEqual(pdfHash(Buffer.from("abc")), pdfHash(Buffer.from("abcd")));
});
