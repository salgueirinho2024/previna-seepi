"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { anexarFichaAssinada, type FichaAssinadaFormState } from "@/app/(app)/solicitacoes/actions";

function SalvarFicha({ substituir }: { substituir: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-secondary" disabled={pending}>
      {pending ? "Salvando..." : substituir ? "Substituir anexo" : "Anexar ficha"}
    </button>
  );
}

export function FichaEpiAssinadaForm({ entregaId, nome }: { entregaId: string; nome?: string }) {
  const [state, action] = useActionState<FichaAssinadaFormState, FormData>(
    anexarFichaAssinada.bind(null, entregaId), {}
  );

  return (
    <div className="card mt-4 space-y-3 p-5">
      <h2 className="text-base font-semibold text-ink-900">Ficha de EPI assinada</h2>
      {nome && (
        <a className="block break-all text-sm text-brand-700 underline" href={`/api/fichas-epi-assinadas/${entregaId}`}>
          Baixar {nome}
        </a>
      )}
      {!nome && <form action={action} className="space-y-2" onSubmit={(event) => {
        const input = event.currentTarget.elements.namedItem("fichaAssinada") as HTMLInputElement;
        input.setCustomValidity("");
        if ((input.files?.[0]?.size ?? 0) > 3 * 1024 * 1024) {
          event.preventDefault();
          input.setCustomValidity("O arquivo deve ter até 3 MB.");
          input.reportValidity();
        }
      }}>
        <label className="label" htmlFor="fichaAssinada">PDF, JPG, PNG ou WEBP até 3 MB</label>
        <input id="fichaAssinada" className="input" name="fichaAssinada" type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp" required
          onChange={(event) => event.currentTarget.setCustomValidity("")} />
        <SalvarFicha substituir={Boolean(nome)} />
        {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
        {state.success && <p role="status" className="text-sm text-ink-700">Ficha salva na entrega.</p>}
      </form>}
    </div>
  );
}
