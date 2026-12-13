import { prisma } from "../lib/prisma";
import { adminFactor } from "../lib/totp";
import { dualEnabled, prepare } from "../lib/local-pad.cjs";
const e = process.env;
function check(condition: unknown, label: string, required = true) {
  console.log(condition ? "OK" : required ? "FALHA" : "PENDENTE", label);
  if (!condition && required) process.exitCode = 1;
}
function https(value?: string) {
  try {
    const url = new URL(value || "");
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}
async function run() {
  check(https(e.NEXTAUTH_URL), "Origem HTTPS do login");
  for (const name of ["NEXTAUTH_SECRET", "EPI_SIGNATURE_SECRET"])
    check((e[name]?.length || 0) >= 32, name);
  for (const name of ["EPI_LOCAL_STORAGE_KEY", "EPI_AUDIT_KEY"])
    check(/^[a-f0-9]{64}$/i.test(e[name] || ""), name);
  const keys = [e.NEXTAUTH_SECRET,e.EPI_SIGNATURE_SECRET,e.EPI_LOCAL_STORAGE_KEY,e.EPI_AUDIT_KEY];
  check(new Set(keys).size === keys.length, "Separação de chaves");
  check(dualEnabled(), "Antifraude duplo habilitado");
  const [v2,v1] = await prepare();
  check(v2?.session && v1?.session, "Dois modelos com hash verificado");
  check(https(e.EPI_MAIL_URL) && e.EPI_MAIL_TOKEN && e.EPI_MAIL_FROM, "Configuração de e-mail",false);
  check((e.EPI_MONITOR_TOKEN?.length || 0) >= 32,"Token do monitor",false);
  if (!e.DATABASE_URL) throw Error();
  const expected = ["EpiAudit","EpiPdfOriginal","LabTrial","AttemptBucket","Entrega","Colaborador"];
  const tables = await prisma.$queryRaw<{name:string}[]>`SELECT tablename AS name FROM pg_tables WHERE schemaname='public'`;
  for (const name of expected) check(tables.some(t=>t.name===name),name);
  const triggers = await prisma.$queryRaw<{name:string}[]>`SELECT c.relname||'.'||t.tgname AS name FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND t.tgenabled IN ('O','A') AND NOT t.tgisinternal`;
  for (const name of ["EpiAudit.epi_audit_guard","EpiPdfOriginal.epi_original_guard","Entrega.proteger_entrega_assinada","EntregaItem.proteger_itens_assinados","Entrega.bloquear_truncate","EntregaItem.bloquear_truncate"])
    check(triggers.some(t=>t.name===name),name);
  const ids = [...new Set((e.EPI_LOCAL_EMPRESA_ID || "").split(",").map(x=>x.trim()).filter(Boolean))];
  check(ids.length && await prisma.empresa.count({where:{id:{in:ids}}})===ids.length,"Empresas da câmera");
  const users = await prisma.user.findMany({where:{role:"admin"},select:{id:true,empresaId:true}});
  const factors = users.map(u=>adminFactor(u.id,"admin")?.secret).filter(Boolean);
  check(new Set(factors).size===factors.length,"Chaves TOTP individuais");
  check(users.length && factors.length===users.length && e.EPI_REQUIRE_ADMIN_2FA==="true","2FA obrigatório com todos os administradores provisionados", false);
  check(ids.every(id=>users.filter(u=>u.empresaId===id).length>=2),"Dois administradores para contestações por empresa", false);
}
run().catch(()=>{console.error("Verificação incompleta. Confira conexão, modelos e configuração de segundo fator.");process.exitCode=1;}).finally(()=>prisma.$disconnect());
