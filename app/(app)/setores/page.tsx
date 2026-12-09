import Link from "next/link";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { PageHeader, EmptyState, Badge } from "@/components/ui";

export default async function SetoresPage({
  searchParams: searchParamsPromise,
}: {
  searchParams: Promise<{ modulo?: string }>;
}) {
  const searchParams = await searchParamsPromise;
  const session = await requireSession();
  const setores = await prisma.setor.findMany({
    where: { empresaId: session.user.empresaId },
    include: {
      itensObrigatorios: { include: { item: true } },
      treinamentosObrigatorios: { include: { treinamento: true } },
      _count: { select: { colaboradores: true } },
    },
    orderBy: { nome: "asc" },
  });
  const isTreinamentos = searchParams.modulo === "treinamentos";
  const sufixoModulo = isTreinamentos ? "?modulo=treinamentos" : "";

  return (
    <div>
      <PageHeader
        title="Setores"
        subtitle={`${setores.length} setor(es) cadastrado(s)`}
        action={{ href: `/setores/novo${sufixoModulo}`, label: "+ Novo setor" }}
      />

      {setores.length === 0 ? (
        <EmptyState
          title="Nenhum setor cadastrado"
          subtitle="Cadastre setores e defina quais EPIs são obrigatórios para cada um."
        />
      ) : (
        <div className="card divide-y divide-ink-100">
          {setores.map((s) => (
            <Link
              key={s.id}
              href={`/setores/${s.id}/editar${sufixoModulo}`}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-ink-100/40"
            >
              <div>
                <p className="text-sm font-medium text-ink-800">{s.nome}</p>
                <p className="text-xs text-ink-300">
                  {s._count.colaboradores} colaborador(es) ·{" "}
                  {isTreinamentos
                    ? `${s.treinamentosObrigatorios.length} treinamento(s) obrigatório(s)`
                    : `${s.itensObrigatorios.length} EPI(s) obrigatório(s)`}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {isTreinamentos ? (
                  s.treinamentosObrigatorios.length === 0 ? (
                    <span className="text-xs text-ink-300">Nenhum treinamento obrigatório definido</span>
                  ) : (
                    s.treinamentosObrigatorios.map((st) => (
                      <Badge key={st.id} className="bg-brand-100 text-brand-800">
                        🎓 {st.treinamento.nome}
                      </Badge>
                    ))
                  )
                ) : s.itensObrigatorios.length === 0 ? (
                  <span className="text-xs text-ink-300">Nenhum EPI obrigatório definido</span>
                ) : (
                  s.itensObrigatorios.map((si) => (
                    <Badge key={si.id} className="bg-ink-100 text-ink-700 dark:text-ink-800">
                      {si.item.nome}
                    </Badge>
                  ))
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
