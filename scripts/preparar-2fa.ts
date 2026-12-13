import { randomBytes } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { prisma } from "../lib/prisma";
function generate() {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  return Array.from(randomBytes(32), (n) => alphabet[n & 31]).join("");
}
async function main() {
  if (process.env.CI || process.env.VERCEL || !process.env.DATABASE_URL ||
      process.argv[2] !== "--primeiro-acesso") throw Error();
  const current = JSON.parse(process.env.EPI_ADMIN_TOTP_JSON || "{}");
  if (Object.keys(current).length) throw Error();
  const users = await prisma.user.findMany({
    where:{role:"admin"}, select:{id:true,email:true},
  });
  if (!users.length) throw Error();
  const dir = mkdtempSync(join(homedir(), "epi-privado-"));
  const map = Object.fromEntries(users.map(u=>[u.id,generate()]));
  writeFileSync(join(dir,"vercel.json"),JSON.stringify(map),{mode:0o600,flag:"wx"});
  writeFileSync(join(dir,"entrega-individual.json"),JSON.stringify(users.map(u=>({
    email:u.email, chave:map[u.id]
  })),null,2),{mode:0o600,flag:"wx"});
  console.log("Arquivos privados para primeiro cadastro em",dir);
  console.log("Distribua somente a chave de cada titular por canal seguro. Não publique os arquivos.");
}
main().catch(()=>{
  console.error("Não gerado. Use apenas para a primeira configuração, em terminal privado com acesso ao banco.");
  process.exitCode=1;
}).finally(()=>prisma.$disconnect());
