"use client";

import { useState } from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { RealizacaoFormState } from "@/app/(app)/treinamentos/actions";

type Treinamento = {
  id: string;
  nome: string;
  periodicidadeDias: number | null;
  setoresObrigatorios: { setorId: string }[];
};

type Colaborador = {
  id: string;
  nome: string;
  matricula: string | null;
  setorId: string | null;
  setorNome: string | null;
};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "Registrando..." : "Registrar realização"}
    </button>
  );
}

function todayISO() {
  const d = new Date();
  const tz = d.getTimezoneOffset();
  const local = new Date(d.getTime() - tz * 60000);
  return local.toISOString().slice(0, 10);
}

export function TreinamentoRealizacaoForm({
  action,
  colaboradores,
  treinamentos,
  colaboradorIdInicial,
  treinamentoIdInicial,
}: {
  action: (prev: RealizacaoFormState, formData: FormData) => Promise<RealizacaoFormState>;
  colaboradores: Colaborador[];
  treinamentos: Treinamento[];
  colaboradorIdInicial?: string;
  treinamentoIdInicial?: string;
}) {
  const [state, formAction] = useActionState<RealizacaoFormState, FormData>(action, {});
  const [busca, setBusca] = useState("");
  const [selecionados, setSelecionados] = useState<string[]>(
    colaboradores.some((c) => c.id === colaboradorIdInicial) && colaboradorIdInicial ? [colaboradorIdInicial] : []
  );
  const [treinamentoId, setTreinamentoId] = useState(treinamentoIdInicial ?? "");
  const [setor, setSetor] = useState("");
  const setores = Array.from(new Map(
    colaboradores.flatMap((c) => c.setorId && c.setorNome ? [[c.setorId, c.setorNome] as const] : [])
  ));
  const obrigatorios = new Set(treinamentos.find((t) => t.id === treinamentoId)?.setoresObrigatorios.map((s) => s.setorId));
  const q = busca.trim().toLocaleLowerCase("pt-BR");
  const visiveis = colaboradores.filter((c) =>
    (!setor || c.setorId === setor) &&
    (c.nome.toLocaleLowerCase("pt-BR").includes(q) || c.matricula?.toLocaleLowerCase("pt-BR").includes(q))
  );

  return (
    <form action={formAction} className="space-y-6">
      {selecionados.map((id) => <input key={id} type="hidden" name="colaboradorId" value={id} />)}
      <div className="card space-y-4 p-6">
        <h2 className="text-base font-semibold text-ink-900">Detalhes do treinamento</h2>

        {treinamentos.length === 0 ? (
          <p className="text-sm text-ink-300">
            Nenhum treinamento cadastrado ainda. Cadastre no catálogo primeiro.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label">Treinamento</label>
              <select name="treinamentoId" className="input" value={treinamentoId} onChange={(e) => setTreinamentoId(e.target.value)} required>
                <option value="" disabled>
                  Selecione...
                </option>
                {treinamentos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                    {t.periodicidadeDias ? ` · válido por ${t.periodicidadeDias} dias` : " · não vence"}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">Data de realização</label>
              <input name="realizadoEm" type="date" defaultValue={todayISO()} className="input" required />
            </div>
            <div>
              <label className="label">Instrutor / Instituição (opcional)</label>
              <input name="instrutor" className="input" placeholder="Ex: SESI, Fulano de Tal" />
            </div>

            <div className="sm:col-span-2">
              <label className="label">Observação (opcional)</label>
              <textarea name="observacao" className="input min-h-20" placeholder="Ex: turma extra, reciclagem" />
            </div>
          </div>
        )}
      </div>

      <div className="card space-y-4 p-6">
        <h2 className="text-base font-semibold text-ink-900">Participantes · {selecionados.length} selecionado(s)</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input className="input" aria-label="Buscar colaborador" placeholder="Nome ou matrícula" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <select className="input" aria-label="Filtrar por setor" value={setor} onChange={(e) => setSetor(e.target.value)}>
            <option value="">Todos os setores</option>
            {setores.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" disabled={!visiveis.length}
            onClick={() => setSelecionados((ids) => Array.from(new Set([...ids, ...visiveis.map((c) => c.id)])))}>
            Selecionar todos da lista
          </button>
          {obrigatorios.size > 0 && (
            <button type="button" className="btn-secondary"
              onClick={() => setSelecionados(colaboradores.filter((c) => c.setorId && obrigatorios.has(c.setorId)).map((c) => c.id))}>
              Selecionar setores obrigatórios
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={() => setSelecionados([])}>Limpar seleção</button>
        </div>
        <div className="max-h-72 overflow-y-auto divide-y divide-ink-100">
          {!visiveis.length && <p className="py-2 text-sm text-ink-500">Nenhum colaborador encontrado.</p>}
          {visiveis.map((c) => (
            <label key={c.id} className="flex items-center gap-3 py-2 text-sm">
              <input type="checkbox" checked={selecionados.includes(c.id)}
                onChange={(e) => {
                  const marcado = e.target.checked;
                  setSelecionados((ids) => marcado ? [...ids, c.id] : ids.filter((id) => id !== c.id));
                }} />
              <span>{c.nome}<span className="text-ink-500"> · {c.matricula ?? "sem matrícula"} · {c.setorNome ?? "sem setor"}</span></span>
            </label>
          ))}
        </div>
      </div>

      {selecionados.length === 1 && (
        <div className="card p-6">
          <label className="label">Certificado (opcional)</label>
          <input
            name="certificado"
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            className="input file:mr-3 file:rounded-md file:border-0 file:bg-ink-100 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-ink-700"
          />
          <p className="mt-1 text-xs text-ink-300">PDF, JPG, PNG ou WEBP · até 10MB</p>
        </div>
      )}

      {state.error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-950/40 dark:text-red-400">
          {state.error}
        </p>
      )}

      <div className="flex justify-end">
        <SubmitButton />
      </div>
    </form>
  );
}
