import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { local } from '@/lib/local-config';
import { decrypt } from '@/lib/local-template';
import { matches, similar } from '@/lib/local-motion';
import { z } from 'zod';
export const runtime = 'nodejs';
export const maxDuration = 30;
const schema = z.object({ colaboradorId:z.string().max(128), frames:z.array(z.string().max(140000).regex(/^[A-Za-z0-9+/]+=*$/)).length(5) }).strict();
const reply = (data:object,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request) {
 const s=await getServerSession(authOptions);
 if(!s?.user.empresaId || !local(s.user.empresaId) || process.env.EPI_BIOMETRIC_LAB_ENABLED!=='true') return reply({error:'Laboratório indisponível'},403);
 const {empresaId,id}=s.user;
 const admin=await prisma.user.findFirst({where:{id,empresaId,role:'admin'}});
 if(!admin || !process.env.NEXTAUTH_URL || req.headers.get('origin')!==new URL(process.env.NEXTAUTH_URL).origin) return reply({error:'Acesso restrito'},403);
 try {
 if(!req.headers.get('content-type')?.startsWith('application/json') || Number(req.headers.get('content-length'))>720000) return reply({error:'Envio inválido'},400);
 const raw=await req.text(); if(raw.length>720000) return reply({error:'Envio excessivo'},413);
 const parsed=schema.safeParse(JSON.parse(raw)); if(!parsed.success) return reply({error:'Dados inválidos'},400);
 const {colaboradorId,frames}=parsed.data;
 if(new Set(frames).size!==5) return reply({error:'Capturas repetidas; repita o teste'},400);
 const c=await prisma.colaborador.findFirst({where:{id:colaboradorId,empresaId},select:{faceTemplate:true}});
 const key=process.env.EPI_LOCAL_STORAGE_KEY;
 if(!c?.faceTemplate?.startsWith('local7:') || !key || !/^[a-f0-9]{64}$/i.test(key)) return reply({error:'Cadastro local indisponível'},409);
 const pad=await import('@/lib/local-pad.cjs'); if(!pad.enabled()) return reply({error:'Ative o MiniFASNet no ambiente de homologação'},409);
 await pad.prepare();
 const reference=decrypt(c.faceTemplate,Buffer.from(key,'hex'),JSON.stringify({empresaId,colaboradorId}));
 const {analyze}=await import('@/lib/local-inference.cjs');
 const start=Date.now(); let quality=true, identity=true, antifraud=true, padEvaluated=true;
 for(const frame of frames){
 const face=await analyze(frame);
 if(!face){quality=false;identity=false;padEvaluated=false;continue;}
 if(!matches(face.points,'center')) quality=false;
 if(!similar(face.vector,reference)) identity=false;
 const result=await pad.assess(frame,face.box); if(!result.passed) antifraud=false;
 }
 return reply({quality,identity,antifraud:padEvaluated?antifraud:null,accepted:quality&&identity&&padEvaluated&&antifraud,ms:Date.now()-start});
 } catch {return reply({error:'Falha técnica; teste inconclusivo'},503);}
}
