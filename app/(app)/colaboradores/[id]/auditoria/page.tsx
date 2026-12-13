import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";

const labels: Record<string,string> = {
  VINCULO_CRIADO:"Cadastro facial vinculado", VINCULO_REMOVIDO:"Vínculo facial removido",
  CA_INVALIDO:"Assinatura bloqueada por CA", TENTATIVA_INICIADA:"Autenticação iniciada",
  CAMERA_INTERROMPIDA:"Câmera interrompida", TEMPO_ESGOTADO:"Tempo de espera esgotado",
  FALHA_DE_COMUNICACAO:"Falha de comunicação", ROSTO_DIVERGENTE:"Rosto divergente",
  AUTH_RECEBIDO:"Autenticação recebida do FACEIO", ASSINATURA_FACIAL:"Assinatura facial registrada",
  ASSINATURA_PIN:"Assinatura por PIN", EXPORTACAO_SOLICITADA:"Exportação de evidências solicitada",
  MANUAL_CONFIRMADA:"Assinatura em papel confirmada pelo operador",
};
export default async function Historico({params,searchParams}:{
  params:Promise<{id:string}>; searchParams:Promise<{antes?:string}>
}){
  const {user}=await requireSession();
  const {empresaId}=user;
  const {id}=await params;
  const {antes}=await searchParams;
  if(antes && !/^[0-9]{1,18}$/.test(antes))notFound();
  const admin=await prisma.user.findFirst({where:{id:user.id,empresaId,role:"admin"},select:{id:true}});
  if(!admin)notFound();
  const employee=await prisma.colaborador.findFirst({where:{id,empresaId},select:{nome:true}});
  if(!employee)notFound();
  const rows=await prisma.epiAudit.findMany({where:{empresaId,colaboradorId:id,
    ...(antes?{id:{lt:BigInt(antes)}}:{})},orderBy:{id:"desc"},take:51});
  const operators=await prisma.user.findMany({where:{empresaId,id:{in:rows.flatMap(r=>r.operador?[r.operador]:[])}},select:{id:true,name:true}});
  return <main className="mx-auto max-w-5xl space-y-4 p-4">
    <a className="btn-secondary" href={`/colaboradores/${id}`}>← Voltar ao cadastro</a>
    <h1 className="text-xl font-bold">Histórico de assinaturas · {employee.nome}</h1>
    <p className="text-sm">Horário de Brasília. O histórico começa na implantação da auditoria. O recebimento de um evento do FACEIO, sozinho, não confirma a assinatura.</p>
    <div className="card overflow-x-auto p-4">
      <table className="w-full text-left text-sm">
        <thead><tr>{["Data e hora","Evento","Operador","Entrega","Tentativa"].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead>
        <tbody>{rows.slice(0,50).map(r=><tr key={String(r.id)} className="border-t">
          <td className="p-2">{r.criadoEm.toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</td>
          <td className="p-2">{labels[r.evento]??r.evento}</td>
          <td className="p-2" title={r.operador??undefined}>{operators.find(o=>o.id===r.operador)?.name??r.operador??"Sistema"}</td>
          <td className="p-2">{r.entregaId?<a className="underline" href={`/ficha-epi/${id}/${r.entregaId}`}>{r.entregaId.slice(-10)}</a>:"—"}</td>
          <td className="p-2 font-mono">{r.tentativa?.slice(0,12)??"—"}</td>
        </tr>)}</tbody>
      </table>
      {!rows.length&&<p className="p-4">Nenhum evento registrado neste período.</p>}
    </div>
    {antes&&<a className="btn-secondary" href={`/colaboradores/${id}/auditoria`}>Mais recentes</a>}
    {rows.length>50&&<a className="btn-secondary" href={`?antes=${rows[49].id}`}>Eventos anteriores →</a>}
  </main>;
}
