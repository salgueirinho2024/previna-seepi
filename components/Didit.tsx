"use client";
import {useEffect,useState} from "react";
import {diditAcceptance as term} from "@/lib/acceptance";
async function send(data:object){
 const res=await fetch("/api/didit",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)});
 const body=await res.json();
 if(!res.ok)throw Error(body.error||"Verificação indisponível.");
 return body;
}
export function Didit({colaboradorId,entregaId,review,linked}:{colaboradorId:string;entregaId?:string;review?:string;linked:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function start(){
   const revoke=linked&&!entregaId;
   if(revoke&&!confirm("Desativar o vínculo local? A exclusão dos dados na Didit deve ser tratada separadamente."))return;
   if(!entregaId&&!revoke&&!confirm("Conferi a identidade presencialmente e apresentei o aviso de privacidade. Iniciar o cadastro?"))return;
   setBusy(true);
   try{
     const r=await send({action:revoke?"revoke":"start",colaboradorId,entregaId,review,accept:true,version:term.version});
     location.replace(r.url||r.path);
   }catch(e){setError(e instanceof Error?e.message:"Serviço indisponível.");setBusy(false)}
 }
 return <section className="card my-4 space-y-3 p-5 print:hidden">
   {busy && <div role="status" className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4"><div className="w-full max-w-sm rounded-3xl border border-emerald-400/40 bg-slate-900 p-8 text-center text-white shadow-2xl"><img src="/logo.png" alt="Previna-Se" className="mx-auto mb-4 h-16 w-16 object-contain"/><div className="mx-auto mb-4 h-16 w-16 animate-pulse rounded-full border-2 border-emerald-400"/><h3 className="text-xl font-bold">Previna-Se Face ID</h3><p className="mt-3 text-emerald-200">Preparando verificação segura. Olhe naturalmente para a câmera quando solicitado.</p></div></div>}
   <h2 className="font-bold">Previna-Se Face ID · Prova de vida passiva</h2>
   <p className="text-sm">{term.notice} <a href="/privacidade" className="underline" target="_blank" rel="noreferrer">Privacidade</a></p>
   {entregaId&&<p>{term.text}</p>}
   {entregaId&&!linked?<p>Solicite o cadastro facial na Didit ou use a ficha em papel.</p>:
   <button type="button" className="btn-primary" disabled={busy||!!entregaId&&!review} onClick={start}>
     {busy?"Aguarde…":entregaId?"Aceitar e assinar com o rosto":linked?"Desativar vínculo local":"Cadastrar rosto na Didit"}</button>}
   <p role="alert">{error}</p>
 </section>;
}
export function ReturnDidit({id}:{id:string}){
 const [message,setMessage]=useState("Conferindo o resultado da câmera…"),[employee,setEmployee]=useState(""),[retry,setRetry]=useState(0);
 useEffect(()=>{
   let stopped=false,timer:ReturnType<typeof setTimeout>,count=0;
   async function run(){
    try{
      const r=await send({action:"finish",id,confirmed:retry===-1});
      if(stopped)return;
      if(r.pending&&++count<=15){timer=setTimeout(run,3000);return}
      if(r.confirm){setEmployee(r.confirm);setMessage("Administrador, confirme o cadastro presencial de "+r.confirm+".");return;}
      if(r.path){location.replace(r.path);return;}
      setMessage("Resultado ainda indisponível. Recarregue esta página para consultar novamente.");
    }catch(e){if(!stopped)setMessage(e instanceof Error?e.message:"Falha ao consultar.")}
   }
   run();return ()=>{stopped=true;clearTimeout(timer)};
 },[id,retry]);
 return <main className="card mx-auto my-12 max-w-xl space-y-4 p-6"><h1 className="font-bold">Previna-se EPI · Verificação</h1>
 <p role="status">{message}</p>
 {employee&&<button className="btn-primary" onClick={()=>{setEmployee("");setRetry(-1)}}>Conferi a identidade e confirmo o vínculo</button>}
 <a className="block underline" href="/solicitacoes">Voltar às entregas</a></main>;
}
