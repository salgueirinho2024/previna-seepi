"use client";
import { useState } from "react";
export default function ReceiptAccess({
  digest,
  admin = false,
  pending = false,
}: {
  digest: string;
  admin?: boolean;
  pending?: boolean;
}) {
  const [msg, set] = useState(""),
    [busy, wait] = useState(false);
  async function submit(action: string, extra: object) {
    wait(true);
    set("");
    try {
      const r = await fetch("/api/comprovante", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ digest, action, ...extra }),
      });
      if (!r.ok) {
        set(
          r.status === 429
            ? "Aguarde 15 minutos."
            : "Operação indisponível. Verifique o código e a validade do documento.",
        );
        return;
      }
      if (["cancel", "contest", "uphold"].includes(action)) {
        location.reload();
        return;
      }
      if (action === "download") {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(await r.blob());
        a.download = "comprovante.pdf";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        set("Download solicitado. Código consumido.");
        return;
      }
      const { pin, sent } = await r.json();
      set(
        "Código único · " +
          pin +
          " · válido por dez minutos. Entregue pessoalmente. " +
          (sent ? "E-mail aceito pelo serviço." : "Nenhum e-mail enviado."),
      );
    } catch {
      set("Falha de comunicação. Confira o histórico antes de repetir.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="card p-4 space-y-3 print:hidden">
      <strong>Comprovante individual</strong>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const v = String(
            new FormData(e.currentTarget).get("value") || "",
          ).trim();
          void submit(
            admin ? "issue" : "download",
            admin ? { email: v || undefined } : { code: v },
          );
        }}
      >
        <label>
          {admin
            ? "E-mail conferido (opcional, somente o link)"
            : "Código individual de 10 dígitos"}
          <input
            className="input"
            required={!admin}
            name="value"
            type={admin ? "email" : "password"}
            autoComplete="off"
            pattern={admin ? undefined : "[0-9]{10}"}
          />
        </label>
        <button className="btn-secondary" disabled={busy}>
          {admin ? "Gerar código de acesso" : "Baixar comprovante"}
        </button>
      </form>
      {admin && (
        <>
          <button
            disabled={busy}
            onClick={() =>
              window.open(
                "https://wa.me/?text=" +
                  encodeURIComponent(location.origin + "/validar/" + digest),
                "_blank",
                "noopener,noreferrer",
              )
            }
          >
            Compartilhar apenas o link pelo WhatsApp
          </button>
          <details>
            <summary>
              {pending ? "Contestação em análise" : "Registrar contestação"}
            </summary>
            <p>
              {pending
                ? "Outro administrador deve decidir entre manter e cancelar o documento."
                : "Confirme a identidade do solicitante. Não inclua dados pessoais no motivo."}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const reason = prompt(
                  pending
                    ? "Fundamento da decisão de manter o documento (8 a 200 caracteres)"
                    : "Motivo da contestação (8 a 200 caracteres)",
                );
                if (reason && reason.trim().length >= 8 && reason.length <= 200)
                  void submit(pending ? "uphold" : "contest", { reason });
              }}
            >
              {pending ? "Manter documento após revisão" : "Abrir contestação"}
            </button>
          </details>
          <details>
            <summary>Cancelar documento</summary>
            <p>
              Preserva o registro e o estoque. Exige nova ficha para correção.
            </p>
            <button
              disabled={busy}
              onClick={() => {
                const reason = prompt(
                  "Motivo do cancelamento (8 a 200 caracteres)",
                );
                if (
                  reason &&
                  confirm("Confirmar cancelamento permanente deste documento?")
                )
                  void submit("cancel", { reason });
              }}
            >
              Confirmar cancelamento
            </button>
          </details>
        </>
      )}
      <p role="status">{msg}</p>
    </section>
  );
}
