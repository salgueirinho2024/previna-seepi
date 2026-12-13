"use client";
import { autoReceipt } from "@/lib/auto-receipt";

import { useState } from "react";
import { acceptance } from "@/lib/acceptance";
import { useRouter } from "next/navigation";

type Widget = {
  enroll(options: {
    locale: string;
    showAbortBtn: boolean;
  }): Promise<{ facialId: string }>;
  authenticate(options: {
    locale: string;
    showAbortBtn: boolean;
  }): Promise<{ facialId: string }>;
  restartSession(): boolean;
};
type WidgetConstructor = new (id: string) => Widget;
declare const faceIO: WidgetConstructor | undefined;
declare const fioErrCode: Record<string, number> | undefined;

type WidgetWindow = Window & {
  faceIO?: WidgetConstructor;
  fioErrCode?: Record<string, number>;
  previnaFaceioLoad?: Promise<WidgetConstructor>;
  previnaFaceioWidget?: Widget;
  previnaFaceioBusy?: boolean;
  previnaFaceioConsumed?: boolean;
};

function getConstructor(scope: WidgetWindow) {
  // Scripts clássicos podem declarar faceIO sem adicioná-lo ao objeto window.
  return typeof faceIO === "function" ? faceIO : scope.faceIO;
}

function loadWidget(scope: WidgetWindow): Promise<WidgetConstructor> {
  const loaded = getConstructor(scope);
  if (loaded) return Promise.resolve(loaded);

  scope.previnaFaceioLoad ??= new Promise<WidgetConstructor>(
    (resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.faceio.net/fio.js";
      script.async = true;
      script.onload = () => {
        const constructor = getConstructor(scope);
        if (constructor) resolve(constructor);
        else
          reject(
            new Error(
              "O script FACEIO carregou sem disponibilizar o widget. Recarregue a página.",
            ),
          );
      };
      script.onerror = () => {
        script.remove();
        delete scope.previnaFaceioLoad;
        reject(
          new Error("Não foi possível baixar o script da câmera do FACEIO."),
        );
      };
      document.body.appendChild(script);
    },
  );
  return scope.previnaFaceioLoad;
}

class FaceioReloadRequired extends Error {}

async function withWidget<T>(
  appId: string,
  operation: (
    capture: (
      method: "enroll" | "authenticate",
    ) => Promise<{ facialId: string }>,
  ) => Promise<T>,
): Promise<T> {
  if (!navigator.onLine)
    throw new Error("Sem conexão. Reconecte antes de iniciar a câmera.");
  if (!appId) throw new Error("O FACEIO não está configurado.");
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    throw new Error("A câmera exige HTTPS e um navegador compatível.");
  }
  if (!document.getElementById("faceio-modal")) {
    const modal = document.createElement("div");
    modal.id = "faceio-modal";
    document.body.appendChild(modal);
  }

  const scope = window as WidgetWindow;
  if (scope.previnaFaceioBusy)
    throw new Error("Aguarde a operação de câmera em andamento.");

  scope.previnaFaceioBusy = true;
  try {
    const Constructor = await loadWidget(scope);
    const widget = (scope.previnaFaceioWidget ??= new Constructor(appId));
    if (scope.previnaFaceioConsumed) {
      if (!widget.restartSession()) throw new FaceioReloadRequired();
      scope.previnaFaceioConsumed = false;
    }
    return await operation((method) => {
      scope.previnaFaceioConsumed = true;
      return widget[method]({ locale: "pt", showAbortBtn: true });
    });
  } finally {
    scope.previnaFaceioBusy = false;
  }
}

const errors: Record<string, string> = {
  PERMISSION_REFUSED: "Autorize a câmera no navegador para utilizar o FACEIO.",
  NO_FACES_DETECTED:
    "Posicione o rosto no enquadramento e confira a iluminação.",
  UNRECOGNIZED_FACE: "O FACEIO não reconheceu o rosto.",
  MANY_FACES: "Mantenha apenas uma pessoa no enquadramento.",
  FACE_DUPLICATION:
    "Este rosto já está cadastrado no FACEIO. Confira o vínculo antes de tentar cadastrar novamente.",
  MINORS_NOT_ALLOWED: "O FACEIO bloqueou a captura pela configuração de idade.",
  PAD_ATTACK: "O FACEIO rejeitou a apresentação facial.",
  WRONG_PIN_CODE: "PIN do FACEIO incorreto.",
  FACE_MISMATCH: "As capturas não coincidiram. Confira o enquadramento.",
  NETWORK_IO:
    "O FACEIO interrompeu a conexão. Confira o status da ficha antes de tentar de novo. Aguarde até dois minutos desde o início, recarregue e teste outra rede. Não duplique a entrega.",
  PROCESSING_ERR: "O FACEIO retornou uma falha de processamento.",
  TERMS_NOT_ACCEPTED: "Confira o aceite do aviso exibido pelo FACEIO.",
  UI_NOT_READY: "A câmera ainda está inicializando. Tente novamente.",
  TIMEOUT: "O FACEIO demorou a responder.",
  TOO_MANY_REQUESTS:
    "Limite temporário de tentativas atingido. Aguarde antes de tentar novamente.",
  UNAUTHORIZED: "Confira se a aplicação está ativa no console FACEIO.",
  FORBIDDEN_ORIGIN: "Este endereço não está autorizado no console FACEIO.",
  SESSION_IN_PROGRESS: "A sessão do FACEIO precisa ser reiniciada.",
  ABORTED_BY_USER: "A operação da câmera foi cancelada.",
};

function getWidgetErrorName(code: number) {
  const scope = window as WidgetWindow;
  const codes =
    typeof fioErrCode !== "undefined" ? fioErrCode : scope.fioErrCode;
  return Object.keys(codes ?? {}).find((name) => codes?.[name] === code);
}

async function request(path: string, data: object) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(result?.error ?? "Falha de comunicação. Tente novamente.");
  return result;
}

export function FaceioStatus({
  registered,
  deleting,
}: {
  registered?: boolean;
  deleting?: boolean;
}) {
  const active = registered && !deleting;
  return (
    <span
      className={`inline-block rounded-full px-2 py-1 text-xs font-medium ${active ? "bg-green-100 text-green-800" : "bg-ink-100 text-ink-700"}`}
    >
      {deleting
        ? "Exclusão facial pendente"
        : active
          ? "Rosto cadastrado no FACEIO"
          : "Rosto ainda sem cadastro no FACEIO"}
    </span>
  );
}

export function FaceId({
  colaboradorId,
  entregaId,
  enrollment,
  review,
  term,
  faceioPublicId,
  registered,
  deleting,
  legacy,
  hasPin,
  hasPendingEnrollment,
}: {
  colaboradorId: string;
  entregaId?: string;
  enrollment?: boolean;
  review?: string;
  term?: string;
  faceioPublicId?: string;
  registered?: boolean;
  deleting?: boolean;
  legacy?: boolean;
  hasPin?: boolean;
  hasPendingEnrollment?: boolean;
}) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [accept, setAccept] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [cameraNeedsReload, setCameraNeedsReload] = useState(false);
  const [candidate, setCandidate] = useState<{
    facialId: string;
    token: string;
  }>();
  const validPin = /^\d{8,12}$/.test(pin);
  const biometric = (action: string, data: object = {}) =>
    request("/api/faceio/cadastro", { action, colaboradorId, ...data });

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (error) {
      if (error instanceof FaceioReloadRequired) {
        setCameraNeedsReload(true);
        setMessage(
          "O FACEIO recusou o reinício da sessão. Abra uma sessão nova pelo botão abaixo.",
        );
      } else if (typeof error === "number") {
        const name = getWidgetErrorName(error);
        setCameraNeedsReload(
          name === "SESSION_IN_PROGRESS" || name === "NETWORK_IO",
        );
        const text =
          (name && errors[name]) || "O FACEIO interrompeu a operação.";
        setMessage(
          `${text} Código do FACEIO: ${name ? `${name} (${error})` : error}.`,
        );
      } else {
        setMessage(
          error instanceof Error
            ? error.message
            : "Não foi possível concluir a operação.",
        );
      }
    } finally {
      setBusy(false);
    }
  }

  function captureEnrollment(appId: string, resume: boolean) {
    return withWidget(appId, async (capture) => {
      const { token } = await biometric("begin", { acknowledged, resume });
      setPin("");
      const { facialId } = await capture(resume ? "authenticate" : "enroll");
      setCandidate({ facialId, token });
      setMessage(
        "Captura concluída. Confira presencialmente o colaborador e confirme o vínculo.",
      );
    });
  }

  async function finish(value: NonNullable<typeof candidate>) {
    await biometric("finish", value);
    setCandidate(undefined);
    setMessage("Cadastro supervisionado vinculado ao colaborador.");
    router.refresh();
  }

  return (
    <section className="card my-4 space-y-3 p-4 print:hidden">
      <h2 className="font-bold">
        {enrollment ? "Credenciais do colaborador" : "Confirmar recebimento"}
      </h2>
      {faceioPublicId && (
        <FaceioStatus registered={registered} deleting={deleting} />
      )}
      {enrollment && !faceioPublicId && (
        <p className="text-sm">
          {hasPin
            ? "PIN individual cadastrado."
            : "Peça ao colaborador para definir e digitar seu PIN em particular."}
        </p>
      )}
      {!enrollment && (
        <div className="space-y-1 rounded-lg bg-ink-100/40 p-3 text-sm">
          <strong>Termo de adesão por entrega · {acceptance.version}</strong>
          <p>{acceptance.notice}</p>
          <a
            className="underline"
            href="/privacidade"
            target="_blank"
            rel="noopener noreferrer"
          >
            Consultar aviso de privacidade antes de assinar
          </a>
        </div>
      )}
      {!enrollment && (
        <p className="text-sm">
          Confira os itens da ficha. Você também pode imprimir, assinar à mão e
          entregar a ficha ao responsável.
        </p>
      )}
      {!faceioPublicId && (!enrollment || !hasPin) && (
        <label className="block text-sm">
          PIN individual · 8 a 12 dígitos
          <input
            className="input mt-1 block max-w-xs"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            onChange={(event) => setPin(event.target.value)}
            maxLength={12}
            disabled={busy}
          />
        </label>
      )}
      {!enrollment && !faceioPublicId && (
        <label className="flex gap-2 text-sm">
          <input
            type="checkbox"
            checked={accept}
            onChange={(event) => setAccept(event.target.checked)}
            disabled={busy}
          />
          {term}
        </label>
      )}
      {!enrollment && faceioPublicId && (!registered || deleting) && (
        <p>
          Cadastro facial indisponível. Procure o responsável pelo cadastro ou
          utilize a ficha impressa.
        </p>
      )}
      {!enrollment && faceioPublicId && registered && !deleting && (
        <div className="space-y-2">
          <p className="text-sm">{term}</p>
          <p className="text-sm">
            Ao tocar no botão, você aceita assinar esta entrega. Após a câmera,
            devolva o dispositivo ao operador para a conferência presencial,
            quando solicitada.
          </p>
          <button
            type="button"
            className="btn-primary"
            disabled={busy || cameraNeedsReload || !review}
            onClick={() =>
              run(() =>
                withWidget(faceioPublicId, async (capture) => {
                  const fields = {
                    colaboradorId,
                    entregaId,
                    review,
                    termVersion: acceptance.version,
                    accept: true,
                  };
                  const { token } = await request("/api/faceid", {
                    ...fields,
                    action: "startFace",
                  });
                  let reason = "camera";
                  try {
                    const { facialId } = await capture("authenticate");
                    reason = "network";
                    setMessage("Aguardando confirmação do FACEIO…");
                    let prompt: string | undefined;
                    for (let i = 0; i < 13; i++) {
                      const result = await request("/api/faceid", {
                        ...fields,
                        token,
                        facialId,
                        action: "finishFace",
                        ...(prompt ? { prompt, witness: true } : {}),
                      });
                      if (result?.ok) {
                        setPin("");
                        setAccept(false);
                        setMessage(
                          "Entrega assinada por reconhecimento facial.",
                        );
                        router.refresh();
                        return;
                      }
                      if (result?.prompt && !prompt) {
                        prompt = String(result.prompt);
                        if (
                          !window.confirm(
                            `CONFERÊNCIA DO OPERADOR — 60 segundos\n\nPeça ao colaborador presente para repetir ou sinalizar estas palavras agora:\n\n${prompt}\n\nSomente o operador deve clicar em OK. Confirmo que conferi a identidade e presenciei a resposta correta. Se houver dúvida, cancele.`,
                          )
                        ) {
                          reason = "declined";
                          throw new Error(
                            "Presença não confirmada. A entrega permanece sem assinatura.",
                          );
                        }
                        continue;
                      }
                      if (!result?.pending) break;
                      await new Promise((resolve) => setTimeout(resolve, 1500));
                    }
                    reason = "timeout";
                    throw new Error(
                      "Confirmação não recebida. Confira o webhook AUTH e tente novamente após dois minutos.",
                    );
                  } catch (error) {
                    if (reason === "camera" && typeof error === "number") {
                      const code = getWidgetErrorName(error);
                      if (code === "PAD_ATTACK") reason = "pad";
                      if (code === "NETWORK_IO") reason = "network";
                    }
                    await request("/api/faceid", {
                      action: "cancelFace",
                      colaboradorId,
                      entregaId,
                      token,
                      reason,
                    }).catch(() => null);
                    throw error;
                  }
                }),
              )
            }
          >
            Aceitar e assinar com o rosto
          </button>
        </div>
      )}
      {!faceioPublicId && (!enrollment || !hasPin) && (
        <button
          type="button"
          className={enrollment ? "btn-primary" : "btn-secondary"}
          disabled={busy || !validPin || (!enrollment && (!accept || !review))}
          onClick={() =>
            run(async () => {
              const signed = await request("/api/faceid", {
                action: enrollment ? "enroll" : "sign",
                colaboradorId,
                entregaId,
                pin,
                accept,
                termVersion: acceptance.version,
                review,
              });
              setPin("");
              if (!enrollment && entregaId) await autoReceipt(entregaId, signed.digest);
              setMessage(
                enrollment ? "PIN cadastrado." : "Entrega assinada por PIN.",
              );
              router.refresh();
            })
          }
        >
          {enrollment ? "Cadastrar PIN" : "Assinar por PIN"}
        </button>
      )}
      {enrollment && faceioPublicId && !registered && (
        <div className="space-y-2 border-t pt-3">
          <p className="text-sm">
            Cadastro FACEIO supervisionado. O responsável deve conferir
            presencialmente quem será cadastrado.
          </p>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => setAcknowledged(event.target.checked)}
              disabled={busy}
            />
            Confirmo a identificação presencial e a apresentação do aviso de
            privacidade ao colaborador.
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-secondary"
              disabled={
                busy || !acknowledged || cameraNeedsReload || !!candidate
              }
              onClick={() =>
                run(() => captureEnrollment(faceioPublicId, false))
              }
            >
              Cadastrar pela câmera
            </button>
            {hasPendingEnrollment && !candidate && (
              <button
                type="button"
                className="btn-secondary"
                disabled={busy || !acknowledged || cameraNeedsReload}
                onClick={() =>
                  run(() => captureEnrollment(faceioPublicId, true))
                }
              >
                Retomar vínculo pela câmera
              </button>
            )}
            {candidate && (
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={() => run(() => finish(candidate))}
              >
                Confirmar vínculo FACEIO
              </button>
            )}
          </div>
        </div>
      )}
      {enrollment && registered && (
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              if (
                !window.confirm(
                  "Solicitar a exclusão do cadastro facial no FACEIO?",
                )
              )
                return;
              await biometric("delete");
              setMessage("Cadastro FACEIO removido.");
              router.refresh();
            })
          }
        >
          {deleting ? "Retomar exclusão FACEIO" : "Excluir cadastro FACEIO"}
        </button>
      )}
      {enrollment && legacy && (
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              if (
                !window.confirm(
                  "Excluir o cadastro facial experimental antigo?",
                )
              )
                return;
              await biometric("deleteLegacy");
              setMessage("Cadastro experimental removido.");
              router.refresh();
            })
          }
        >
          Excluir cadastro facial antigo
        </button>
      )}
      <p className="text-xs">
        <a className="underline" href="/privacidade">
          Política de Privacidade
        </a>
        {" · "}
        <a className="underline" href="/termos">
          Termos de Uso
        </a>
      </p>
      {busy && (
        <p role="status" className="text-sm">
          Aguarde…
        </p>
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      {cameraNeedsReload && !candidate && (
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() => window.location.reload()}
        >
          Reiniciar sessão da câmera
        </button>
      )}
    </section>
  );
}
