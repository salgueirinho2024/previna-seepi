"use client";

import { useState } from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { anexarCertificado } from "@/app/(app)/treinamentos/actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="text-xs font-medium text-brand-700 hover:underline disabled:opacity-50 dark:text-brand-400" disabled={pending}>
      {pending ? "Enviando..." : "Salvar"}
    </button>
  );
}

/** Formulário compacto para anexar o certificado de um treinamento já registrado. */
export function CertificadoUploadForm({ realizacaoId }: { realizacaoId: string }) {
  const action = anexarCertificado.bind(null, realizacaoId);
  const [state, formAction] = useActionState(action, {});
  const [aberto, setAberto] = useState(false);

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="text-xs font-medium text-ink-500 hover:underline"
      >
        📎 Anexar certificado
      </button>
    );
  }

  return (
    <form action={formAction} encType="multipart/form-data" className="flex flex-wrap items-center gap-2">
      <input
        name="certificado"
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        className="max-w-[220px] text-xs text-ink-500"
        required
      />
      <SubmitButton />
      <button type="button" onClick={() => setAberto(false)} className="text-xs text-ink-300 hover:underline">
        cancelar
      </button>
      {state.error && <p className="w-full text-xs text-red-600 dark:text-red-400">{state.error}</p>}
      {state.success && <p className="w-full text-xs text-emerald-600">Certificado anexado.</p>}
    </form>
  );
}
