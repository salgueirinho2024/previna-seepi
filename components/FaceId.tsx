"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Widget = {
  enroll(options: { locale: string; showAbortBtn: boolean }): Promise<{ facialId: string }>;
  authenticate(options: { locale: string; showAbortBtn: boolean }): Promise<{ facialId: string }>;
  restartSession(): boolean;
};
type WidgetConstructor = new (id: string) => Widget;
declare const faceIO: WidgetConstructor | undefined;

type WidgetWindow = Window & {
  faceIO?: WidgetConstructor;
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

  scope.previnaFaceioLoad ??= new Promise<WidgetConstructor>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.faceio.net/fio.js";
    script.async = true;
    script.onload = () => {
      const constructor = getConstructor(scope);
      if (constructor) resolve(constructor);
      else reject(new Error("O script FACEIO carregou sem disponibilizar o widget. Recarregue a página."));
    };
    script.onerror = () => {
      script.remove();
      delete scope.previnaFaceioLoad;
      reject(new Error("Não foi possível baixar o script da câmera do FACEIO."));
    };
    document.body.appendChild(script);
  });
  return scope.previnaFaceioLoad;
}

class FaceioReloadRequired extends Error {}

async function withWidget<T>(appId: string, operation: (capture: (method: "enroll" | "authenticate") => Promise<{ facialId: string }>) => Promise<T>): Promise<T> {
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
  if (scope.previnaFaceioBusy) throw new Error("Aguarde a operação de câmera em andamento.");

  scope.previnaFaceioBusy = true;
  try {
    const Constructor = await loadWidget(scope);
    const widget = scope.previnaFaceioWidget ??= new Constructor(appId);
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

const errors: Record<number, string> = {
  1: "Autorize a câmera no navegador para utilizar o FACEIO.",
  2: "Nenhum rosto detectado. Ajuste a iluminação e o enquadramento.",
  3: "O FACEIO não reconheceu o rosto.",
  4: "Mantenha apenas uma pessoa no enquadramento.",
  5: "Este rosto já está cadastrado no FACEIO.",
  6: "O cadastro foi bloqueado pela configuração de idade do FACEIO.",
  7: "O FACEIO detectou uma tentativa de apresentação suspeita.",
  10: "PIN do FACEIO incorreto.",
  12: "Aplicação FACEIO indisponível. Verifique a configuração no console.",
  8: "As capturas não coincidiram. Confira o enquadramento e tente novamente.",
  9: "Falha de rede. Verifique a conexão e tente novamente.",
  13: "O aviso do FACEIO precisa ser lido para continuar o cadastro.",
  14: "A câmera ainda está inicializando. Tente novamente.",
  16: "O FACEIO demorou a responder. Tente novamente.",
  17: "Limite temporário de tentativas atingido.",
  19: "Este endereço não está autorizado no console FACEIO.",
  22: "A operação da câmera foi cancelada.",
};

async function request(path: string, data: object) {
  const response = await fetch(path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error ?? "Falha de comunicação. Tente novamente.");
  return result;
}

export function FaceioStatus({ registered, deleting }: { registered?: boolean; deleting?: boolean }) {
  const active = registered && !deleting;
  return (
    <span className={`inline-block rounded-full px-2 py-1 text-xs font-medium ${active ? "bg-green-100 text-green-800" : "bg-ink-100 text-ink-700"}`}>
      {deleting ? "Exclusão facial pendente" : active ? "Rosto cadastrado no FACEIO" : "Rosto ainda sem cadastro no FACEIO"}
    </span>
  );
}

export function FaceId({ colaboradorId, entregaId, enrollment, review, term, faceioPublicId, registered, deleting, legacy, hasPin }: {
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
}) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [accept, setAccept] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [cameraNeedsReload, setCameraNeedsReload] = useState(false);
  const [candidate, setCandidate] = useState<{ facialId: string; token: string }>();
  const validPin = /^\d{8,12}$/.test(pin);
  const biometric = (action: string, data: object = {}) =>
    request("/api/faceio/cadastro", { action, colaboradorId, ...data });

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (error) {
      if (error === 21 || error instanceof FaceioReloadRequired) {
        setCameraNeedsReload(true);
        setMessage("A sessão do FACEIO precisa ser reiniciada. Use o botão abaixo para abrir uma sessão nova.");
        return;
      }
      setMessage(typeof error === "number" ? errors[error] ?? "O FACEIO interrompeu a operação." :
        error instanceof Error ? error.message : "Não foi possível concluir a operação.");
    } finally {
      setBusy(false);
    }
  }

  async function finish(value: NonNullable<typeof candidate>) {
    await biometric("finish", value);
    setCandidate(undefined);
    setMessage("Cadastro supervisionado vinculado ao colaborador.");
    router.refresh();
  }

  return (
    <section className="card my-4 space-y-3 p-4 print:hidden">
      <h2 className="font-bold">{enrollment ? "Credenciais do colaborador" : "Confirmar recebimento"}</h2>
      <FaceioStatus registered={registered} deleting={deleting} />
      {enrollment && <p className="text-sm">{hasPin ? "PIN individual cadastrado." : "Peça ao colaborador para definir e digitar seu PIN em particular."}</p>}
      {!enrollment && <p className="text-sm">Confira os itens da ficha. Você também pode imprimir, assinar à mão e entregar a ficha ao responsável.</p>}
      {(!enrollment || !hasPin || (faceioPublicId && !registered)) && (
        <label className="block text-sm">
          PIN individual · 8 a 12 dígitos
          <input className="input mt-1 block max-w-xs" type="password" inputMode="numeric"
            autoComplete="off" value={pin} onChange={(event) => setPin(event.target.value)} maxLength={12} disabled={busy} />
        </label>
      )}
      {!enrollment && <label className="flex gap-2 text-sm">
        <input type="checkbox" checked={accept} onChange={(event) => setAccept(event.target.checked)} disabled={busy} />
        {term}
      </label>}
      {(!enrollment || !hasPin) && <button type="button" className="btn-primary"
        disabled={busy || !validPin || (!enrollment && (!accept || !review))}
        onClick={() => run(async () => {
          await request("/api/faceid", { action: enrollment ? "enroll" : "sign", colaboradorId, entregaId, pin, accept, review });
          setPin("");
          setMessage(enrollment ? "PIN cadastrado." : "Entrega assinada por PIN.");
          router.refresh();
        })}>{enrollment ? "Cadastrar PIN" : "Assinar por PIN"}</button>}
      {enrollment && faceioPublicId && !registered && hasPin && (
        <div className="space-y-2 border-t pt-3">
          <p className="text-sm">Cadastro FACEIO supervisionado. O responsável deve conferir presencialmente quem será cadastrado.</p>
          <label className="flex gap-2 text-sm">
            <input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} disabled={busy} />
            Confirmo a identificação presencial e a apresentação do aviso de privacidade ao colaborador.
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" disabled={busy || !validPin || !acknowledged || cameraNeedsReload || !!candidate}
              onClick={() => run(() => withWidget(faceioPublicId, async (capture) => {
                const { token } = await biometric("begin", { pin, acknowledged });
                setPin("");
                const { facialId } = await capture("enroll");
                setCandidate({ facialId, token });
                setMessage("Captura concluída. Confira presencialmente o colaborador e confirme o vínculo.");
              }))}>Cadastrar pela câmera</button>
            {candidate && <button type="button" className="btn-secondary" disabled={busy}
              onClick={() => run(() => finish(candidate))}>Confirmar vínculo FACEIO</button>}
          </div>
        </div>
      )}
      {enrollment && registered && <button type="button" className="btn-secondary" disabled={busy}
        onClick={() => run(async () => {
          if (!window.confirm("Solicitar a exclusão do cadastro facial no FACEIO?")) return;
          await biometric("delete");
          setMessage("Cadastro FACEIO removido.");
          router.refresh();
        })}>{deleting ? "Retomar exclusão FACEIO" : "Excluir cadastro FACEIO"}</button>}
      {enrollment && legacy && <button type="button" className="btn-secondary" disabled={busy}
        onClick={() => run(async () => {
          if (!window.confirm("Excluir o cadastro facial experimental antigo?")) return;
          await biometric("deleteLegacy");
          setMessage("Cadastro experimental removido.");
          router.refresh();
        })}>Excluir cadastro facial antigo</button>}
      {!enrollment && faceioPublicId && registered && !deleting && <div className="space-y-2 border-t pt-3">
        <p className="text-sm">A câmera pode testar o cadastro FACEIO. Para confirmar a entrega, assine por PIN.</p>
        <button type="button" className="btn-secondary" disabled={busy || cameraNeedsReload} onClick={() => run(() => withWidget(faceioPublicId, async (capture) => {
          const { facialId } = await capture("authenticate");
          await biometric("diagnose", { facialId, entregaId });
          setMessage("O identificador do widget corresponde ao cadastro. A entrega aguarda a assinatura por PIN.");
        }))}>Testar câmera FACEIO</button>
      </div>}
      <p className="text-xs"><a className="underline" href="/privacidade">Política de Privacidade</a>{" · "}
        <a className="underline" href="/termos">Termos de Uso</a></p>
      {busy && <p role="status" className="text-sm">Aguarde…</p>}
      {message && <p role="status" className="text-sm">{message}</p>}
      {cameraNeedsReload && !candidate && <button type="button" className="btn-secondary"
        disabled={busy} onClick={() => window.location.reload()}>Reiniciar sessão da câmera</button>}
    </section>
  );
}
