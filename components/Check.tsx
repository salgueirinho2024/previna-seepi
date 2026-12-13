"use client";
import { useState } from "react";
export default function Check({ sha }: { sha: string }) {
  const [msg, set] = useState("");
  return (
    <div className="space-y-3">
      <p className="break-all">SHA-256 do original · {sha}</p>
      <label>
        Conferir PDF neste dispositivo, sem envio ao servidor
        <input
          type="file"
          accept="application/pdf"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            set("");
            if (!file) return;
            if (file.size > 30000000) return set("Limite de 30 MB.");
            try {
              const hash = Array.from(
                new Uint8Array(
                  await crypto.subtle.digest(
                    "SHA-256",
                    await file.arrayBuffer(),
                  ),
                ),
                (x) => x.toString(16).padStart(2, "0"),
              ).join("");
              set(
                hash === sha
                  ? "Arquivo idêntico ao original."
                  : "Arquivo diferente do original.",
              );
            } catch {
              set("Verificação indisponível.");
            }
          }}
        />
      </label>
      <strong role="status">{msg}</strong>
    </div>
  );
}
