"use client";
import { useState, useRef, useEffect } from "react";
import { metrics, sensitivity } from "@/lib/metrics";
import { ScanFace } from "lucide-react";
type Result = {
  technical?: boolean;
  mode?: string;
  quality: boolean;
  identity: boolean | null;
  id: string;
  reason: string;
  device: string;
  invalid?: boolean;
  distance: number | null;
  v1: number | null;
  v2: number | null;
  antifraud: boolean | null;
  accepted: boolean;
  ms: number;
};
type Trial = Result & { kind: string; date: string };
const kinds = [
  ["real", "Pessoa cadastrada real"],
  ["other", "Outra pessoa real"],
  ["print", "Foto impressa"],
  ["screen", "Foto em tela"],
  ["video", "Vídeo em tela"],
];
export default function Lab({
  people,
}: {
  people: { id: string; nome: string }[];
}) {
  const [person, setPerson] = useState(""),
    [kind, setKind] = useState("real"),
    [rows, setRows] = useState<Trial[]>([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [camera, setCamera] = useState(false);
  const video = useRef<HTMLVideoElement>(null),
    stream = useRef<MediaStream | null>(null);
  function stop() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCamera(false);
  }
  useEffect(
    () => () => {
      stream.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  async function open() {
    try {
      stop();
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });
      if (video.current) {
        video.current.srcObject = stream.current;
        await video.current.play();
      }
      setCamera(true);
    } catch {
      stop();
      setMessage("Câmera indisponível.");
    }
  }
  async function run() {
    setBusy(true);
    setMessage("Capturando cinco imagens…");
    try {
      const frames: string[] = [];
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 320;
      const ctx = canvas.getContext("2d")!;
      for (let i = 0; i < 5; i++) {
        await new Promise((r) => setTimeout(r, 350));
        const v = video.current;
        if (!v?.videoWidth) throw Error("Câmera indisponível");
        const w = v.videoWidth,
          h = v.videoHeight,
          s = Math.min(w, h);
        ctx.drawImage(v, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 320, 320);
        frames.push(canvas.toDataURL("image/jpeg", 0.9).split(",")[1]);
      }
      const res = await fetch("/api/biometric-lab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ colaboradorId: person, frames, kind }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || "Falha técnica");
      setRows((old) => [{ ...data, kind }, ...old]);
      setMessage(
        data.technical
          ? data.reason
          : data.accepted
            ? "Teste aceito"
            : data.reason || "Teste recusado",
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Falha técnica");
    } finally {
      setBusy(false);
    }
  }
  const [filters, set] = useState(["", "", "", "", ""]);
  async function command(action: string, id?: string, reason?: string) {
    const res = await fetch("/api/biometric-lab", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, id, reason }),
    });
    const data = await res.json();
    if (!res.ok) throw Error(data.error);
    if (data.rows) setRows(data.rows);
  }
  useEffect(() => {
    command("list").catch(() => setMessage("Histórico indisponível"));
  }, []);
  const filtered = rows.filter((r) =>
    [
      new Date(r.date).toLocaleDateString("pt-BR"),
      r.kind,
      r.device,
      r.invalid ? "Invalidado" : r.accepted ? "Aceito" : "Recusado",
      r.mode || "Não informado",
    ].every((v, i) => !filters[i] || filters[i] === v),
  );
  const stats = metrics(filtered);
  const scenarios = sensitivity(filtered);
  async function pdfLab() {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF();
    let y = 22;
    function line(text: string) {
      for (const part of doc.splitTextToSize(text, 177)) {
        if (y > 279) {
          doc.addPage();
          y = 20;
        }
        doc.text(part, 16, y);
        y += 6;
      }
    }
    doc.setFontSize(16);
    line("Previna-Se | Relatório biométrico experimental");
    doc.setFontSize(10);
    y += 6;
    line(
      new Date().toISOString() +
        " / " +
        filtered.length +
        " testes selecionados",
    );
    line(
      "Rótulos do operador. Falhas técnicas, aquisições e invalidações separadas. Sem certificação.",
    );
    line("Distância máxima < 0,49. PAD mínimo por modelo ativo >= 0,90.");
    for (const [label, value] of Object.entries(stats))
      line(label + "  " + value);
    line(
      "Filtros (data, modalidade, dispositivo, resultado, motor) " +
        filters.map((v) => v || "todos").join(" / "),
    );
    line(
      "Simulações por motor com pontuações completas. Não alteram a decisão. Filtros e repetições podem enviesar os índices.",
    );
    for (const s of scenarios)
      line(
        Object.entries(s)
          .map(([k, v]) => k + " " + v)
          .join(" | "),
      );
    for (const r of filtered) {
      y += 4;
      line(
        [
          r.date,
          r.mode || "Motor não informado",
          r.kind,
          r.device,
          r.invalid ? "INVALIDADO" : r.reason,
          r.ms + " ms",
        ].join(" | "),
      );
      line(
        "Distância " +
          (r.distance ?? "-") +
          " / V2 " +
          (r.v2 ?? "-") +
          " / V1SE " +
          (r.v1 ?? "-"),
      );
    }
    doc.save("laboratorio-epi.pdf");
  }
  function download(csv: boolean) {
    const values = filtered.map((r) => [
      r.date,
      r.kind,
      r.device,
      r.invalid ? "Invalidado" : r.reason,
      r.ms,
      r.distance,
      r.v2,
      r.v1,
    ]);
    const blob = new Blob([
      csv
        ? [
            "UTC;Tipo;Dispositivo;Resultado;ms;Distância;V2;V1SE",
            ...values.map((v) => v.join(";")),
          ].join("\n")
        : JSON.stringify(
            { experimental: true, stats, scenarios, filters, tests: filtered },
            null,
            2,
          ),
    ]);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "laboratorio." + (csv ? "csv" : "json");
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  return (
    <section className="lab space-y-5 rounded-3xl bg-slate-950 p-6 text-white">
      <ScanFace size={36} className="text-emerald-400" />
      <h1 className="text-3xl font-bold">Laboratório biométrico</h1>
      <p>
        Últimos 1.000 testes da empresa · Sem assinatura · Use voluntários
        autorizados. Rótulos manuais, sem certificação.
      </p>
      <div className="grid gap-3 sm:grid-cols-4">
        {Object.entries(stats).map(([k, v]) => (
          <div key={k} className="rounded-xl bg-white/10 p-3">
            <small>{k === "Aquisição" ? "Falhas de aquisição" : k}</small>
            <div className="font-semibold text-emerald-300">{v}</div>
          </div>
        ))}
      </div>
      <p>
        Identidade por distância euclidiana máxima abaixo de 0,49. PAD mínimo de
        0,90 em cada modelo ativo. Falhas de aquisição e testes invalidados
        ficam fora dos índices de decisão.
      </p>
      <div className="print:hidden space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <select
            aria-label="Pessoa de referência"
            disabled={busy}
            value={person}
            onChange={(e) => setPerson(e.target.value)}
          >
            <option value="">Selecione a pessoa</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
          <select
            aria-label="Tipo de teste"
            className="rounded bg-slate-800 p-3"
            disabled={busy}
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            {kinds.map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <video
          ref={video}
          muted
          playsInline
          className="mx-auto aspect-square w-full max-w-xs rounded-2xl bg-black object-cover"
        />
        <div className="flex flex-wrap gap-3">
          <button
            disabled={busy}
            onClick={open}
            className="rounded bg-slate-700 p-3"
          >
            Abrir câmera
          </button>
          <button
            disabled={busy || !camera}
            onClick={stop}
            className="rounded bg-slate-700 p-3"
          >
            Fechar câmera
          </button>
          <button
            disabled={busy || !camera || !person}
            onClick={run}
            className="rounded bg-emerald-500 p-3 text-black disabled:opacity-40"
          >
            Executar teste
          </button>
        </div>
        <p role="status">{message}</p>
        <div className="flex flex-wrap gap-2">
          {["Data", "Modalidade", "Dispositivo", "Resultado", "Motor PAD"].map(
            (label, i) => (
              <select
                key={label}
                aria-label={label}
                value={filters[i]}
                onChange={(e) =>
                  set(filters.map((v, j) => (i === j ? e.target.value : v)))
                }
              >
                <option value="">{label}</option>
                {Array.from(
                  new Set(
                    rows.map(
                      (r) =>
                        [
                          new Date(r.date).toLocaleDateString("pt-BR"),
                          r.kind,
                          r.device,
                          r.invalid
                            ? "Invalidado"
                            : r.accepted
                              ? "Aceito"
                              : "Recusado",
                          r.mode || "Não informado",
                        ][i],
                    ),
                  ),
                ).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            ),
          )}
          <button onClick={() => download(false)}>JSON</button>
          <button onClick={() => download(true)}>CSV</button>
          <button onClick={pdfLab}>Relatório técnico PDF</button>
          <button onClick={() => window.print()}>Imprimir / PDF</button>
        </div>
      </div>
      {filtered.map((r) => (
        <article
          key={r.id}
          className="rounded-xl bg-white/10 p-4 break-inside-avoid"
        >
          <strong>
            {kinds.find((k) => k[0] === r.kind)?.[1]} ·{" "}
            {r.invalid ? "Invalidado · " : ""}
            {r.reason}
          </strong>
          <p>
            {new Date(r.date).toLocaleString("pt-BR")} · {r.device} · {r.ms} ms
          </p>
          <p>
            Distância {r.distance?.toFixed(4) ?? "—"} · V2{" "}
            {r.v2?.toFixed(4) ?? "—"} · V1SE {r.v1?.toFixed(4) ?? "—"}
          </p>
          {!r.invalid && (
            <button
              className="print:hidden"
              onClick={async () => {
                const reason = prompt(
                  "Motivo da invalidação (4 a 160 caracteres)",
                );
                if (reason)
                  try {
                    await command("invalidate", r.id, reason);
                    await command("list");
                  } catch {
                    setMessage("Não foi possível invalidar o teste");
                  }
              }}
            >
              Invalidar
            </button>
          )}
        </article>
      ))}
    </section>
  );
}
