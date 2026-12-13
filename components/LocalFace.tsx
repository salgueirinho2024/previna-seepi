"use client";
import { autoReceipt } from "@/lib/auto-receipt";
import { useEffect, useRef, useState } from "react";
import { localAcceptance as terms } from "@/lib/acceptance";
import { matches, poses, Pose } from "@/lib/local-motion";

let loading: Promise<any> | undefined;
function models() {
  return (loading ??= (async () => {
    if (!(window as any).faceapi)
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "/face-local/face-api.js";
        script.onload = () => resolve();
        script.onerror = () =>
          reject(Error("Falha ao carregar a câmera. Recarregue a página."));
        document.head.appendChild(script);
      });
    const api = (window as any).faceapi;
    await Promise.all(
      [api.nets.tinyFaceDetector, api.nets.faceLandmark68Net].map((n) =>
        n.loadFromUri("/face-local"),
      ),
    );
    return api;
  })().catch((e) => {
    loading = undefined;
    throw e;
  }));
}
export function LocalFace({
  colaboradorId,
  linked,
  entregaId,
  review,
}: {
  colaboradorId: string;
  linked: boolean;
  entregaId?: string;
  review?: string;
}) {
  const [verification, setVerification] = useState<{
    faceDetected: boolean;
    biometricMatch: boolean;
    antifraud: string;
    signatureRecorded: boolean;
  } | null>(null);
  const [points, setPoints] = useState<{ x: number; y: number }[]>([]);
  const video = useRef<HTMLVideoElement>(null),
    run = useRef(0);
  const [busy, setBusy] = useState(false),
    [sending, setSending] = useState(false),
    [msg, setMsg] = useState(""),
    [aware, setAware] = useState(false),
    [accepted, setAccepted] = useState(false);
  function stop() {
    setPoints([]);
    const v = video.current;
    if (v) {
      (v.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
      v.srcObject = null;
    }
  }
  const stream = useRef<MediaStream | null>(null);
  useEffect(
    () => () => {
      run.current++;
      stream.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  async function post(data: object) {
    const r = await fetch("/api/local-face", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ colaboradorId, entregaId, review, ...data }),
    });
    const result = await r.json();
    if (!r.ok) throw Error(result.error);
    return result;
  }
  async function start(remove = false) {
    if (
      remove &&
      !confirm(
        "Remover a referência facial local? As fichas assinadas serão preservadas.",
      )
    )
      return;
    const n = ++run.current;
    setVerification(null);
    setBusy(true);
    setMsg("Preparando…");
    try {
      if (remove) {
        setSending(true);
        const reason = prompt("Motivo da remoção (mínimo de 10 caracteres):");
        if (!reason || reason.trim().length < 10)
          throw Error("Informe uma justificativa válida.");
        await post({ action: "revoke", reason });
        location.reload();
        return;
      }
      const api = await models();
      if (n !== run.current) return;
      if (!navigator.mediaDevices?.getUserMedia)
        throw Error("Use HTTPS e permita o acesso à câmera.");
      setMsg("Validando ficha e iniciando sessão…");
      if (!aware || !accepted) return;
      const consent = {
        privacy: terms.privacyVersion,
        accept: true,
        version: terms.version,
      };
      const { steps, nonce }: { steps: Pose[]; nonce: string } = await post({
        action: "start",
        ...consent,
      });
      if (n !== run.current) return;
      const media = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      if (n !== run.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      const track = media.getVideoTracks()[0];
      if (
        !track ||
        track.readyState !== "live" ||
        track.getSettings().displaySurface ||
        /virtual|obs camera|manycam|snap camera/i.test(track.label)
      ) {
        throw Error(
          "Use a câmera física do dispositivo ou escolha PIN ou papel.",
        );
      }
      const v = video.current!;
      v.srcObject = media;
      await v.play();
      if (n !== run.current) return;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 320;
      const ctx = canvas.getContext("2d")!,
        frames: string[] = [];
      const deadline = Date.now() + 105000;
      for (const pose of steps) {
        let hits = 0;
        let jpeg = "";
        const instruction = frames.length + 1 + "/5 · " + poses[pose];
        while (hits < 2) {
          if (n !== run.current) return;
          if (Date.now() > deadline || !media.active)
            throw Error(
              "Tempo encerrado ou câmera interrompida. Tente novamente.",
            );
          setMsg(instruction);
          await new Promise((r) => setTimeout(r, 180));
          if (n !== run.current) return;
          const w = v.videoWidth,
            h = v.videoHeight,
            s = Math.min(w, h);
          ctx.drawImage(v, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 320, 320);
          // Confira a imagem já comprimida e envie os mesmos bytes ao servidor.
          jpeg = canvas.toDataURL("image/jpeg", 0.9);
          const decoded = new Image();
          decoded.src = jpeg;
          await decoded.decode();
          if (n !== run.current) return;
          ctx.drawImage(decoded, 0, 0);
          const pixels = ctx.getImageData(0, 0, 320, 320).data;
          let light = 0;
          for (let i = 0; i < pixels.length; i += 16)
            light += (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
          light /= 25600;
          if (light < 45 || light > 216) {
            hits = 0;
            setPoints([]);
            setMsg(
              light < 45
                ? "Procure mais luz frontal."
                : "Evite luz direta na câmera.",
            );
            await new Promise((r) => setTimeout(r, 300));
            continue;
          }
          const faces = await api
            .detectAllFaces(
              canvas,
              new api.TinyFaceDetectorOptions({
                inputSize: 320,
                scoreThreshold: 0.4,
              }),
            )
            .withFaceLandmarks();
          if (n !== run.current) return;
          setPoints(
            faces.length === 1
              ? faces[0].landmarks.positions.map(
                  (p: { x: number; y: number }) => ({ x: p.x, y: p.y }),
                )
              : [],
          );
          if (faces.length === 1) {
            const b = faces[0].detection.box;
            if (
              b.width > 290 ||
              b.height > 306 ||
              b.x < 3 ||
              b.y < 3 ||
              b.x + b.width > 317 ||
              b.y + b.height > 317
            ) {
              hits = 0;
              setMsg(
                "Afaste um pouco a câmera. Mantenha o rosto inteiro no quadro.",
              );
              await new Promise((r) => setTimeout(r, 300));
              continue;
            }
          }
          hits =
            faces.length === 1 &&
            matches(faces[0].landmarks.positions, pose, true)
              ? hits + 1
              : 0;
          if (
            faces.length === 1 &&
            !hits &&
            faces[0].landmarks.positions[45].x -
              faces[0].landmarks.positions[36].x <
              66
          ) {
            setMsg(
              "Aproxime o rosto da câmera e mantenha os olhos na horizontal.",
            );
            await new Promise((r) => setTimeout(r, 500));
          } else if (faces.length !== 1) {
            setMsg(
              faces.length > 1
                ? "Há várias pessoas na imagem. Mantenha somente um rosto no quadro."
                : "Centralize seu rosto e olhe para a câmera.",
            );
            await new Promise((r) => setTimeout(r, 450));
          }
        }
        frames.push(jpeg.split(",")[1]);
      }
      if (n !== run.current) return;
      stop();
      setSending(true);
      setMsg("Conferindo no servidor…");
      const result = await post({
        ...consent,
        action: "finish",
        nonce,
        frames,
      });
      if (n !== run.current) return;
      if (entregaId && result.verification?.signatureRecorded === true) {
        await autoReceipt(entregaId, result.digest);
        setVerification(result.verification);
        setMsg("Assinatura registrada com sucesso.");
      } else {
        location.reload();
      }
    } catch (e) {
      if (n === run.current)
        setMsg(
          e instanceof DOMException
            ? "Câmera indisponível. Confira a permissão e tente novamente."
            : e instanceof Error
              ? e.message
              : "Confira a conexão.",
        );
    } finally {
      if (n === run.current) {
        stop();
        setBusy(false);
        setSending(false);
        setAccepted(false);
        setAware(false);
      }
    }
  }
  if (entregaId && !linked)
    return (
      <p>
        Solicite o cadastro facial local ao administrador ou use a ficha em
        papel.
      </p>
    );
  if (entregaId && !review)
    return <p>Assinatura indisponível. Confira a ficha e a configuração.</p>;
  return (
    <section className="my-4 rounded-xl border p-4 space-y-3 print:hidden">
      <h3 className="font-semibold">Facial local · piloto experimental</h3>
      {!entregaId && linked ? (
        <>
          <p>Referência local cadastrada.</p>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={() => start(true)}
          >
            Remover cadastro local
          </button>
        </>
      ) : (
        <>
          <p className="text-sm">{terms.notice}</p>
          <label className="block">
            <input
              type="checkbox"
              checked={aware}
              disabled={busy}
              onChange={(e) => setAware(e.target.checked)}
            />{" "}
            Li o{" "}
            <a
              href="/privacidade"
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              aviso de privacidade biométrica
            </a>{" "}
            e conheço as alternativas de assinatura.
          </label>
          <label className="block">
            <input
              type="checkbox"
              checked={accepted}
              disabled={busy}
              onChange={(e) => setAccepted(e.target.checked)}
            />{" "}
            {entregaId
              ? terms.text
              : "Escolho cadastrar meu rosto para futuras entregas. O administrador conferiu minha identidade presencialmente."}
          </label>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Verificação facial"
            className={
              busy || verification
                ? "fixed inset-0 z-[100] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
                : "hidden"
            }
          >
            <div className="max-h-[95dvh] overflow-y-auto w-full max-w-md rounded-3xl border border-emerald-400/30 bg-slate-900 p-6 text-white shadow-2xl space-y-4 text-center">
              <img
                src="/logo.png"
                alt="Previna-Se"
                className="mx-auto h-14 w-14 object-contain"
              />
              <h2 className="text-xl font-bold">
                Previna-Se · Identidade digital
              </h2>
              <div
                className={
                  verification || sending
                    ? "hidden"
                    : "relative mx-auto max-w-xs aspect-square overflow-hidden rounded-3xl ring-2 ring-emerald-400/60"
                }
              >
                <video
                  muted
                  playsInline
                  ref={video}
                  hidden={!busy || sending}
                  className="mx-auto w-full max-w-xs aspect-square object-cover rounded-xl -scale-x-100"
                />
                {busy && !sending && (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 320 320"
                    className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100"
                  >
                    <g
                      stroke="#6ee7b7"
                      strokeWidth="1.2"
                      fill="none"
                      opacity=".85"
                    >
                      {[
                        [
                          0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
                          16,
                        ],
                        [17, 18, 19, 20, 21],
                        [22, 23, 24, 25, 26],
                        [27, 28, 29, 30, 33],
                        [31, 32, 33, 34, 35],
                        [36, 37, 38, 39, 40, 41, 36],
                        [42, 43, 44, 45, 46, 47, 42],
                        [48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 48],
                        [0, 17, 36, 31, 48, 8, 54, 35, 45, 26, 16],
                        [21, 27, 22],
                        [39, 30, 42],
                        [31, 33, 35],
                        [33, 51],
                      ].map(
                        (line, i) =>
                          points.length === 68 && (
                            <polyline
                              key={i}
                              points={line
                                .map((j) => `${points[j].x},${points[j].y}`)
                                .join(" ")}
                            />
                          ),
                      )}
                    </g>
                    {points.map((p, i) => (
                      <circle
                        key={i}
                        cx={p.x}
                        cy={p.y}
                        r="1.8"
                        fill="#a7f3d0"
                      />
                    ))}
                    <path
                      d="M24 70V24H70 M250 24H296V70 M24 250V296H70 M250 296H296V250"
                      stroke="#34d399"
                      strokeWidth="3"
                      fill="none"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
              </div>
              <p role="status" className="text-emerald-300">
                {msg}
              </p>
              {sending && (
                <p className="text-sm text-slate-300 animate-pulse">
                  Analisando identidade e proteções configuradas no servidor…
                </p>
              )}
              {verification && (
                <div className="space-y-2 text-left" aria-live="polite">
                  {[
                    ["Rosto identificado", verification.faceDetected],
                    [
                      "Verificação antifraude",
                      verification.antifraud === "passed",
                    ],
                    ["Biometria compatível", verification.biometricMatch],
                    [
                      "Assinatura registrada com selo",
                      verification.signatureRecorded,
                    ],
                  ].map(([label, passed]) => (
                    <div
                      key={String(label)}
                      className="flex items-center gap-3 rounded-xl bg-white/5 p-3 text-sm"
                    >
                      <span
                        className={
                          passed ? "text-emerald-300" : "text-amber-300"
                        }
                      >
                        {passed ? "✓" : "—"}
                      </span>
                      <span>
                        {label}
                        {!passed && " · não verificado"}
                      </span>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="w-full rounded-xl bg-emerald-400 p-3 font-semibold text-slate-950"
                    onClick={() => location.reload()}
                  >
                    Concluir e visualizar ficha
                  </button>
                </div>
              )}
              {!sending && !verification && (
                <button
                  type="button"
                  className="rounded-full border border-slate-500 px-5 py-2"
                  onClick={() => {
                    run.current++;
                    stop();
                    setBusy(false);
                    setAccepted(false);
                    setAware(false);
                    setMsg("Captura cancelada.");
                  }}
                >
                  Cancelar
                </button>
              )}
              <p className="text-xs text-slate-300">
                Reconhecimento facial experimental · antifraude não certificada
                · alternativa em papel disponível
              </p>
            </div>
          </div>
          {!busy ? (
            <button
              type="button"
              className="btn-primary"
              disabled={!accepted || !aware}
              onClick={() => start()}
            >
              {entregaId ? "Assinar esta entrega" : "Cadastrar rosto"}
            </button>
          ) : (
            !sending && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  run.current++;
                  stop();
                  setBusy(false);
                  setAccepted(false);
                  setAware(false);
                  setMsg("Captura cancelada.");
                }}
              >
                Cancelar
              </button>
            )
          )}
        </>
      )}
      <p role="status" className="font-semibold">
        {msg}
      </p>
    </section>
  );
}
