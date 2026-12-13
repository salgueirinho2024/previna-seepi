import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { auditMac } from "@/lib/security";
import { ShieldCheck } from "lucide-react";
import { PrintButton } from "@/components/PrintButton";
export default async function Page() {
  const { user } = await requireSession();
  const empresaId = user.empresaId;
  if (user.role !== "admin") return <p>Acesso restrito.</p>;
  const rows = await prisma.epiAudit.findMany({
    where: { empresaId },
    orderBy: { id: "asc" },
  });
  let head = "v1",
    ok = true,
    legacy = 0;
  for (const r of rows) {
    if (!r.mac) {
      legacy++;
      if (head !== "v1") ok = false;
      continue;
    }
    if (r.previous !== head || auditMac(r) !== r.mac) ok = false;
    head = r.mac;
  }
  const alerts = rows.filter(
    (r) =>
      /BLOQUEADA|DUPLICIDADE|RECUSAD/.test(r.evento) &&
      Date.now() - r.criadoEm.getTime() < 86400000,
  );
  return (
    <section className="space-y-4">
      <div className="card p-6">
        <ShieldCheck />
        <h1 className="text-2xl font-bold">Auditoria da empresa</h1>
        <p>
          {!ok
            ? "Alerta de integridade"
            : head === "v1"
              ? "Sem cadeia assinada"
              : "Encadeamento verificado"}{" "}
          · {legacy} eventos sem selo · {alerts.length} recusas, duplicidades ou
          bloqueios em 24 h
        </p>
        <p className="break-all text-xs">Último selo · {head}</p>
        <a className="btn-secondary" href="/laboratorio-biometrico">
          Laboratório
        </a>{" "}
        <PrintButton />
      </div>
      {rows.reverse().map((r) => (
        <article key={String(r.id)} className="card p-3 break-words">
          <strong>{r.evento}</strong> · {r.criadoEm.toISOString()}
          <p>
            {r.operador} · {r.entregaId || r.tentativa} {r.motivo}
          </p>
        </article>
      ))}
    </section>
  );
}
