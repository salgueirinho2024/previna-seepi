import { local } from "@/lib/local-config";
import { LocalFace } from "@/components/LocalFace";
import { automatic } from "@/lib/didit";
import { Didit } from "@/components/Didit";
import { faceioForCompany } from "@/lib/faceio";
import { FaceId } from "@/components/FaceId";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { PageHeader, EmptyState } from "@/components/ui";
import {
  formatDate,
  formatDateTime,
  treinamentoRealizacaoSemCertificadoSelect,
} from "@/lib/utils";
import { DeleteButton } from "@/components/DeleteButton";
import { RealizacaoDeleteButton } from "@/components/RealizacaoDeleteButton";
import { CertificadoUploadForm } from "@/components/CertificadoUploadForm";
import { deleteColaborador } from "../actions";

export default async function ColaboradorDetalhePage({
  params: paramsPromise,
  searchParams: searchParamsPromise,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ modulo?: string }>;
}) {
  const params = await paramsPromise;
  const searchParams = await searchParamsPromise;
  const session = await requireSession();
  const colaborador = await prisma.colaborador.findFirst({
    where: { id: params.id, empresaId: session.user.empresaId },
    include: {
      unidade: true,
      setor: true,
      entregas: {
        include: { itens: { include: { item: true } } },
        orderBy: { entregueEm: "desc" },
      },
      devolucoes: { include: { item: true }, orderBy: { devolvidoEm: "desc" } },
      treinamentoRealizacoes: {
        select: {
          ...treinamentoRealizacaoSemCertificadoSelect,
          treinamento: true,
        },
        orderBy: { realizadoEm: "desc" },
      },
    },
  });
  if (!colaborador) notFound();

  const useDidit = automatic(colaborador.empresaId);
  const linked =
    useDidit &&
    !!(await prisma.diditAttempt.findFirst({
      where: {
        empresaId: colaborador.empresaId,
        colaboradorId: colaborador.id,
        estado: "VINCULADA",
      },
      select: { id: true },
    }));
  const isTreinamentos = searchParams.modulo === "treinamentos";
  const sufixoModulo = isTreinamentos ? "?modulo=treinamentos" : "";
  const outroModuloHref = isTreinamentos
    ? `/colaboradores/${colaborador.id}`
    : `/colaboradores/${colaborador.id}?modulo=treinamentos`;
  const outroModuloLabel = isTreinamentos
    ? "Ver dados de EPI deste colaborador"
    : "Ver dados de treinamentos deste colaborador";

  return (
    <div>
      <PageHeader
        title={colaborador.nome}
        subtitle={`${colaborador.matricula ?? "sem matrícula"} · ${colaborador.cargo ?? "—"} · ${
          colaborador.setor?.nome ?? "sem setor"
        } · ${colaborador.unidade?.nome ?? "sem unidade"}`}
      />

      <div className="mb-3 flex flex-wrap gap-3">
        {isTreinamentos ? (
          <>
            <Link
              href={`/treinamentos/registrar?colaboradorId=${colaborador.id}`}
              className="btn-primary"
            >
              🎓 Registrar treinamento
            </Link>
            <Link
              href={`/ficha-treinamento/${colaborador.id}`}
              className="btn-secondary"
            >
              📄 Ficha de treinamento
            </Link>
          </>
        ) : (
          <>
            <Link
              href={`/solicitacoes/nova?colaboradorId=${colaborador.id}`}
              className="btn-primary"
            >
              + Nova entrega de EPI
            </Link>
            <Link
              href={`/devolucoes/nova?colaboradorId=${colaborador.id}`}
              className="btn-secondary"
            >
              ↩️ Registrar devolução
            </Link>
            <Link href="#entregas" className="btn-secondary">
              📄 Fichas de entrega
            </Link>
          </>
        )}
        <a
          href={`/colaboradores/${colaborador.id}/editar${sufixoModulo}`}
          className="btn-secondary"
        >
          Editar
        </a>
        {!colaborador.faceioFingerprint && !colaborador.faceTemplate && (
          <DeleteButton
            action={deleteColaborador.bind(
              null,
              colaborador.id,
              isTreinamentos ? "treinamentos" : "epi",
            )}
          />
        )}
      </div>

      <div className="mb-6">
        <a
          href={outroModuloHref}
          className="text-sm text-brand-700 hover:underline dark:text-brand-400"
        >
          {outroModuloLabel} →
        </a>
      </div>

      {session.user.role === "admin" && (
        <div id="cadastro-facial" className="mb-6">
          <h2 className="mb-3 text-lg font-semibold">
            Cadastro facial e assinatura eletrônica
          </h2>
          <a
            className="btn-secondary"
            href={`/colaboradores/${colaborador.id}/auditoria`}
          >
            Ver histórico de assinaturas
          </a>
          {local(colaborador.empresaId) && (
            <FaceId
              colaboradorId={colaborador.id}
              enrollment
              hasPin={!!colaborador.signaturePin}
            />
          )}
          {local(colaborador.empresaId) ? (
            <LocalFace
              colaboradorId={colaborador.id}
              linked={!!colaborador.faceTemplate?.startsWith("local7:")}
            />
          ) : useDidit ? (
            <Didit colaboradorId={colaborador.id} linked={linked} />
          ) : (
            <FaceId
              colaboradorId={colaborador.id}
              enrollment
              faceioPublicId={faceioForCompany(colaborador.empresaId)?.appId}
              hasPin={!!colaborador.signaturePin}
              registered={!!colaborador.faceioFingerprint}
              deleting={colaborador.faceioDeleting}
              hasPendingEnrollment={!!colaborador.faceioEnrollment}
              legacy={!!colaborador.faceTemplate}
            />
          )}
        </div>
      )}

      {isTreinamentos ? (
        <div className="card p-5">
          <h2 className="mb-4 text-base font-semibold text-ink-900">
            Histórico de treinamentos
          </h2>
          {colaborador.treinamentoRealizacoes.length === 0 ? (
            <EmptyState title="Nenhum treinamento registrado ainda" />
          ) : (
            <div className="divide-y divide-ink-100">
              {colaborador.treinamentoRealizacoes.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink-800">
                      {r.treinamento.nome}
                    </p>
                    <p className="text-xs text-ink-300">
                      Realizado em {formatDateTime(r.realizadoEm)}
                      {r.instrutor ? ` · ${r.instrutor}` : ""}
                      {r.validoAte
                        ? ` · válido até ${formatDate(r.validoAte)}`
                        : " · não vence"}
                      {r.observacao ? ` · ${r.observacao}` : ""}
                    </p>
                    <div className="mt-1.5">
                      {r.certificadoNome ? (
                        <a
                          href={`/api/certificados/${r.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline dark:text-brand-400"
                        >
                          📎 {r.certificadoNome}
                        </a>
                      ) : (
                        <CertificadoUploadForm realizacaoId={r.id} />
                      )}
                    </div>
                  </div>
                  <div className="shrink-0">
                    <RealizacaoDeleteButton id={r.id} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          <div id="entregas" className="card p-5">
            <h2 className="mb-4 text-base font-semibold text-ink-900">
              Histórico de entregas
            </h2>
            {colaborador.entregas.length === 0 ? (
              <EmptyState title="Nenhuma entrega registrada ainda" />
            ) : (
              <div className="divide-y divide-ink-100">
                {colaborador.entregas.map((e) => (
                  <div key={e.id} className="py-3">
                    <p className="text-xs text-ink-300">
                      {formatDateTime(e.entregueEm)}
                    </p>
                    <ul className="mt-1 space-y-1">
                      {e.itens.map((i) => (
                        <li key={i.id} className="text-sm text-ink-800">
                          {i.quantidade}× {i.item.nome}{" "}
                          {i.item.ca ? `(CA ${i.item.ca})` : ""}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Link
                        href={`/ficha-epi/${colaborador.id}/${e.id}`}
                        className="btn-secondary"
                      >
                        📄 Ficha desta entrega
                      </Link>
                      <Link
                        href={`/solicitacoes/${e.solicitacaoId}`}
                        className="btn-secondary"
                      >
                        Ver entrega e anexo
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card mt-6 p-5">
            <h2 className="mb-4 text-base font-semibold text-ink-900">
              Histórico de devoluções
            </h2>
            {colaborador.devolucoes.length === 0 ? (
              <EmptyState title="Nenhuma devolução registrada" />
            ) : (
              <div className="divide-y divide-ink-100">
                {colaborador.devolucoes.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between py-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-ink-800">
                        {d.quantidade}× {d.item.nome}
                      </p>
                      <p className="text-xs text-ink-300">
                        {d.motivo} · {formatDateTime(d.devolvidoEm)}
                        {d.observacao ? ` · ${d.observacao}` : ""}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
