import {getServerSession} from 'next-auth';
import {authOptions} from '@/lib/auth';
import {prisma} from '@/lib/prisma';
import {pdf,verify} from '@/lib/evidence-pdf.cjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(_req:Request,{params}:{params:{entregaId:string}}){
 const s=await getServerSession(authOptions);if(!s?.user.empresaId)return new Response('Não autorizado',{status:401});
 const e=await prisma.entrega.findFirst({where:{id:params.entregaId,empresaId:s.user.empresaId,assinado:true},select:{signaturePayload:true,signatureDigest:true,signatureSeal:true}});
 if(!e||!e.signaturePayload||!e.signatureDigest||!verify(e.signaturePayload,e.signatureDigest,e.signatureSeal,process.env.EPI_SIGNATURE_SECRET))return new Response('Registro não validado',{status:404});
 const base=process.env.NEXTAUTH_URL;if(!base)return new Response('Configure NEXTAUTH_URL',{status:503});
 const bytes=pdf(e.signaturePayload,e.signatureDigest,new URL('/validar/'+e.signatureDigest,base).toString());
 return new Response(new Uint8Array(bytes),{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="ficha-epi-assinada.pdf"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
