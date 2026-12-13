import ReceiptAccess from "@/components/ReceiptAccess";
import { localAcceptance } from "@/lib/acceptance";
import { local } from "@/lib/local-config";
import { LocalFace } from "@/components/LocalFace";
import { diditAcceptance } from "@/lib/acceptance";
import { automatic } from "@/lib/didit";
import { Didit } from "@/components/Didit";
import { hasCA } from "@/lib/acceptance";
import { SignatureQr } from "@/components/SignatureQr";
import { faceioForCompany } from "@/lib/faceio";
import { FaceId } from "@/components/FaceId";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { formatDate, formatEventDate } from "@/lib/utils";
import { PrintButton } from "@/components/PrintButton";
import { receipt, receiptTerm, reviewSeal } from "@/lib/receipt";
import { Logo } from "@/components/Logo";

export default async function FichaEpi({
  colaboradorId,
  entregaId,
}: {
  colaboradorId: string;
  entregaId?: string;
}) {
  const session = await requireSession();

  const colaborador = await prisma.colaborador.findFirst({
    where: { id: colaboradorId, empresaId: session.user.empresaId },
    include: {
      unidade: true,
      setor: true,
      empresa: true,
      entregas: {
        where: { id: entregaId, empresaId: session.user.empresaId },
        include: {
          itens: { include: { item: true } },
          pdfOriginal: { select: { pdfSha256: true } },
        },
        orderBy: { entregueEm: "asc" },
      },
    },
  });
  if (!colaborador || (entregaId && colaborador.entregas.length === 0))
    notFound();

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
  const entrega = entregaId ? colaborador.entregas[0] : undefined;
  const canceled =
    entregaId &&
    (await prisma.epiAudit.findFirst({
      where: {
        empresaId: session.user.empresaId,
        entregaId,
        evento: "DOCUMENTO_CANCELADO",
      },
    }));
  const pending =
    entregaId &&
    !canceled &&
    (
      await prisma.epiAudit.findFirst({
        where: {
          empresaId: session.user.empresaId,
          entregaId,
          evento: { in: ["CONTESTACAO_ABERTA", "CONTESTACAO_MANTIDA"] },
        },
        orderBy: { id: "desc" },
        select: { evento: true },
      })
    )?.evento === "CONTESTACAO_ABERTA";
  const missingCA =
    entrega?.itens.filter((i) => !hasCA(i.item.ca)).map((i) => i.item.nome) ??
    [];
  const secret = process.env.EPI_SIGNATURE_SECRET;
  const review =
    entrega &&
    !entrega.assinado &&
    !missingCA.length &&
    secret &&
    secret.length >= 32
      ? reviewSeal(
          receipt(
            { ...entrega, empresa: colaborador.empresa },
            colaborador,
            local(colaborador.empresaId)
              ? localAcceptance
              : useDidit
                ? diditAcceptance
                : undefined,
          ),
          session.user.id,
          secret,
        )
      : undefined;

  // Uma linha por item entregue, na ordem cronológica das entregas.
  const linhas = colaborador.entregas.flatMap((entrega) =>
    entrega.itens.map((ei) => ({
      id: ei.id,
      entrega,
      item: ei.item,
      quantidade: ei.quantidade,
      proximaTroca: ei.proximaTroca,
    })),
  );

  return (
    <div className="mx-auto max-w-4xl px-3 py-6 sm:px-6 sm:py-8 print:px-0 print:py-0">
      <div className="mb-6 flex flex-wrap gap-3 items-center justify-between print:hidden">
        <div className="flex items-center gap-3">
          <a
            className="btn-secondary inline-flex items-center gap-2"
            href={
              entrega?.solicitacaoId
                ? `/solicitacoes/${entrega.solicitacaoId}`
                : `/colaboradores/${colaborador.id}`
            }
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M20 12H4m7-7-7 7 7 7" />
            </svg>
            Voltar
          </a>
          <Logo size={26} />
        </div>
        {entregaId && entrega?.signaturePayload ? (
          <a
            className="btn-secondary"
            href={`/api/assinatura-pdf/${entregaId}?view=print`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Abrir PDF para imprimir
          </a>
        ) : (
          <PrintButton />
        )}
        {entregaId && colaborador.entregas[0]?.signaturePayload && (
          <a className="btn-primary" href={`/api/assinatura-pdf/${entregaId}`}>
            Baixar PDF da ficha
          </a>
        )}
      </div>

      <div className="card p-4 sm:p-8 print:border-0 print:p-0 print:shadow-none">
        {/* Cabeçalho */}
        <div className="mb-6 flex items-start justify-between border-b border-ink-100 pb-6">
          <div>
            <h1 className="text-lg font-bold uppercase tracking-wide text-ink-900">
              Ficha de Controle de Entrega de EPI
            </h1>
            <p className="mt-1 text-xs text-ink-500">
              Nos termos da NR-6 — Equipamento de Proteção Individual
            </p>
          </div>
          <div className="text-right text-xs text-ink-500">
            <p className="font-semibold text-ink-800">
              {colaborador.empresa.nome}
            </p>
            {colaborador.empresa.cnpj && (
              <p>CNPJ: {colaborador.empresa.cnpj}</p>
            )}
          </div>
        </div>

        {/* Dados do colaborador */}
        <div className="mb-6 grid grid-cols-2 gap-4 rounded-lg bg-ink-100/40 p-4 text-sm sm:grid-cols-4 print:bg-transparent print:border print:border-ink-100">
          <div>
            <p className="text-xs uppercase tracking-wide text-ink-300">
              Colaborador
            </p>
            <p className="mt-0.5 font-medium text-ink-800">
              {colaborador.nome}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-ink-300">
              Matrícula
            </p>
            <p className="mt-0.5 font-medium text-ink-800">
              {colaborador.matricula ?? "—"}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-ink-300">CPF</p>
            <p className="mt-0.5 font-medium text-ink-800">
              {colaborador.cpf ?? "—"}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-ink-300">
              Cargo
            </p>
            <p className="mt-0.5 font-medium text-ink-800">
              {colaborador.cargo ?? "—"}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-ink-300">
              Setor
            </p>
            <p className="mt-0.5 font-medium text-ink-800">
              {colaborador.setor?.nome ?? "—"}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-ink-300">
              Unidade
            </p>
            <p className="mt-0.5 font-medium text-ink-800">
              {colaborador.unidade?.nome ?? "—"}
            </p>
          </div>
        </div>

        {/* Tabela de entregas */}
        <div className="-mx-1 overflow-x-auto px-1 print:overflow-visible">
          <table className="w-full min-w-[640px] border-collapse text-xs print:min-w-0">
            <thead>
              <tr className="border-b-2 border-ink-800 text-left uppercase tracking-wide text-ink-500">
                <th className="py-2 pr-2">Data</th>
                <th className="py-2 pr-2">EPI</th>
                <th className="py-2 pr-2">CA</th>
                <th className="py-2 pr-2 text-center">Qtd.</th>
                <th className="py-2 pr-2">Motivo</th>
                <th className="py-2 pr-2">Próx. troca</th>
                <th className="py-2 pr-2">Assinatura</th>
              </tr>
            </thead>
            <tbody>
              {linhas.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-ink-300">
                    Nenhuma entrega de EPI registrada para este colaborador.
                  </td>
                </tr>
              ) : (
                linhas.map((linha) => (
                  <tr key={linha.id} className="border-b border-ink-100">
                    <td className="py-2 pr-2 align-top">
                      {formatEventDate(linha.entrega.entregueEm)}
                    </td>
                    <td className="py-2 pr-2 align-top font-medium text-ink-800">
                      {linha.item.nome}
                    </td>
                    <td className="py-2 pr-2 align-top">
                      {linha.item.ca ?? "—"}
                    </td>
                    <td className="py-2 pr-2 text-center align-top">
                      {linha.quantidade}
                    </td>
                    <td className="py-2 pr-2 align-top">
                      {linha.entrega.solicitacaoId ? "Entrega" : "—"}
                    </td>
                    <td className="py-2 pr-2 align-top">
                      {linha.proximaTroca
                        ? formatDate(linha.proximaTroca)
                        : "—"}
                    </td>
                    <td className="py-2 pr-2 align-top">
                      {linha.entrega.assinado ? (
                        <span className="text-brand-700">
                          ✓ assinado (
                          {linha.entrega.assinaturaTipo === "eletronica_facial"
                            ? "Reconhecimento facial"
                            : linha.entrega.assinaturaTipo ===
                                "eletronica_faceio"
                              ? "facial + PIN"
                              : linha.entrega.assinaturaTipo ===
                                  "eletronica_pin"
                                ? "eletrônica por PIN"
                                : linha.entrega.assinaturaTipo ===
                                    "eletronica_face_piloto"
                                  ? "facial + PIN (piloto)"
                                  : "manual"}
                          ) em {formatEventDate(linha.entrega.assinadoEm)}
                        </span>
                      ) : (
                        <span className="text-ink-300">pendente</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {entregaId && colaborador.entregas[0]?.signaturePayload && (
          <div className="mt-4 break-all text-xs print:hidden">
            <strong>Evidência eletrônica (registro original)</strong>
            <p>SHA-256: {colaborador.entregas[0].signatureDigest}</p>
            {colaborador.entregas[0].signatureDigest && (
              <SignatureQr digest={colaborador.entregas[0].signatureDigest} />
            )}
            <p>O QR consulta a integridade do registro.</p>
            <p>
              {entrega?.pdfOriginal
                ? `PDF original arquivado · SHA-256 do arquivo: ${entrega.pdfOriginal.pdfSha256}`
                : "O PDF é uma cópia da ficha com aceite eletrônico."}
            </p>
          </div>
        )}
        {entregaId &&
          entrega?.signaturePayload &&
          session.user.role === "admin" && (
            <a
              className="btn-secondary mt-3 inline-flex print:hidden"
              href={`/api/assinatura-pdf/${entregaId}?view=audit`}
            >
              Baixar evidências da assinatura (JSON)
            </a>
          )}
        {entregaId && entrega && !entrega.assinado && session.user.role === "admin" &&
          process.env.EPI_MAIL_URL?.startsWith("https://") && process.env.EPI_MAIL_TOKEN &&
          process.env.EPI_MAIL_FROM && (
          <section className="card space-y-2 print:hidden">
            <label className="block">E-mail do colaborador (opcional)
              <input id={"receipt-email-" + entregaId} className="input" type="email" autoComplete="off" maxLength={254} />
            </label>
            <label><input id={"receipt-confirm-" + entregaId} type="checkbox" /> Conferi o destinatário e quero enviar o link automaticamente após assinar. Entregarei o código em separado.</label>
          </section>
        )}
        {canceled ? (
          <p role="alert">
            Documento cancelado. Original preservado para auditoria.
          </p>
        ) : (
          entrega?.signatureDigest &&
          entrega.pdfOriginal &&
          session.user.role === "admin" && (
            <ReceiptAccess
              admin
              pending={!!pending}
              digest={entrega.signatureDigest}
            />
          )
        )}
        {entregaId &&
          entrega?.signaturePayload &&
          session.user.role === "admin" && (
            <a
              href={`/api/assinatura-pdf/${entregaId}?view=report`}
              className="btn-secondary print:hidden"
            >
              Evidências em PDF
            </a>
          )}
        {entregaId &&
          entrega &&
          !entrega.assinado &&
          local(colaborador.empresaId) &&
          secret && (
            <FaceId
              colaboradorId={colaborador.id}
              entregaId={entregaId}
              review={reviewSeal(
                receipt(
                  { ...entrega, empresa: colaborador.empresa },
                  colaborador,
                ),
                session.user.id,
                secret,
              )}
              term={receiptTerm}
            />
          )}
        {entrega && !entrega.assinado && missingCA.length > 0 && (
          <p
            role="alert"
            className="my-4 rounded-lg bg-amber-50 p-4 text-amber-900"
          >
            Assinatura eletrônica bloqueada. Confira o CA no cadastro, corrija e
            reabra a ficha. Itens: {missingCA.join(", ")}.
          </p>
        )}
        {entregaId &&
          !colaborador.entregas[0]?.assinado &&
          (local(colaborador.empresaId) ? (
            <LocalFace
              colaboradorId={colaborador.id}
              linked={!!colaborador.faceTemplate?.startsWith("local7:")}
              entregaId={entregaId}
              review={review}
            />
          ) : useDidit ? (
            <Didit
              colaboradorId={colaborador.id}
              linked={linked}
              entregaId={entregaId}
              review={review}
            />
          ) : (
            <FaceId
              colaboradorId={colaborador.id}
              entregaId={entregaId}
              review={review}
              term={receiptTerm}
              faceioPublicId={faceioForCompany(colaborador.empresaId)?.appId}
              registered={!!colaborador.faceioFingerprint}
              deleting={colaborador.faceioDeleting}
            />
          ))}
        {/* Declaração e assinatura */}
        <div className="mt-10 space-y-6 text-xs text-ink-700">
          <p>
            Esta ficha registra o recebimento dos EPIs. Registre treinamentos
            separadamente. Utilize os equipamentos para a finalidade prevista e
            informe qualquer condição que impeça o uso seguro.
          </p>

          <div className="grid grid-cols-1 gap-10 pt-10 sm:grid-cols-2 print:grid-cols-2">
            <div className="border-t border-ink-800 pt-2 text-center">
              <p>{colaborador.nome}</p>
              <p className="text-ink-300">Assinatura do colaborador</p>
            </div>
            <div className="border-t border-ink-800 pt-2 text-center">
              <p>Responsável pela entrega</p>
              <p className="text-ink-300">{colaborador.empresa.nome}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
