import { verifyFile } from "../lib/integrity";
import { readFileSync } from "node:fs";
try {
  const [, , json, pdf] = process.argv;
  const e = JSON.parse(readFileSync(json, "utf8"));
  console.log(
    "Registro, PDF e selos conferidos. SHA-256",
    verifyFile(e, readFileSync(pdf)),
  );
} catch {
  console.error(
    "Sem confirmação. Confira chave, JSON v2 e PDF da mesma entrega.",
  );
  process.exitCode = 1;
}
