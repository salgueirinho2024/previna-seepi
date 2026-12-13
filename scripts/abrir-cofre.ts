import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { verifyFile } from "../lib/integrity";
try {
  const [, , path, dest] = process.argv;
  if (!path || !dest || !process.env.AGE_IDENTITY_FILE) throw Error();
  const data = execFileSync("age",["-d","-i",process.env.AGE_IDENTITY_FILE,"--",path],{maxBuffer:64*1024*1024,timeout:30000});
  const {evidence,pdf} = JSON.parse(data.toString());
  const bytes = Buffer.from(pdf,"base64");
  verifyFile(evidence,bytes);
  mkdirSync(dest,{mode:0o700});
  writeFileSync(join(dest,"original.pdf"),bytes,{flag:"wx",mode:0o600});
  writeFileSync(join(dest,"evidencia.json"),JSON.stringify(evidence),{flag:"wx",mode:0o600});
  console.log("Original recuperado com hash e selos válidos.");
} catch {
  console.error("Falha ao abrir comprovante. Confira arquivo, chaves e pasta de destino inédita.");
  process.exitCode=1;
}
