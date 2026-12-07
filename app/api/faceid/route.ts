import { validDescriptor, challengeValid, verifyPin, decodeTemplate } from '@/lib/face-validation.cjs';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { NextResponse } from 'next/server';
import { createHash, createHmac, randomBytes, randomInt, scryptSync, createCipheriv } from 'crypto';
export const runtime = 'nodejs';
const term = 'Confirmo que recebi os EPIs discriminados nesta entrega.';
const fail = (error:string, status=400) => NextResponse.json({error},{status});
export async function POST(req:Request) {
 const s=await getServerSession(authOptions); if(!s?.user.empresaId) return fail('Não autorizado',401);
 if(req.headers.get('origin') !== new URL(req.url).origin && req.headers.get('origin') !== process.env.NEXTAUTH_URL) return fail('Origem inválida',403);
 const key=process.env.EPI_SIGNATURE_SECRET; if(!key || key.length<32) return fail('Configure EPI_SIGNATURE_SECRET no servidor.',503);
 const b=await req.json().catch(()=>null); if(!b || typeof b.colaboradorId!=='string' || typeof b.pin!=='string' || !/^\d{8,12}$/.test(b.pin)) return fail('Informe PIN de 8 a 12 dígitos.');
 const c=await prisma.colaborador.findFirst({where:{id:b.colaboradorId,empresaId:s.user.empresaId}}); if(!c) return fail('Colaborador não encontrado',404);
 let faceDistance:number|null=null;
 if(b.action==='eraseFace') {
  if(s.user.role!=='admin') return fail('Somente administrador',403);
  await prisma.colaborador.update({where:{id:c.id},data:{faceTemplate:null,faceChallenge:null}});
  return NextResponse.json({ok:true});
 }
 if(b.action==='enrollFace' && b.privacyAcknowledged!==true) return fail('Confirme a leitura do aviso de privacidade');
 if(['challenge','enrollFace','checkFace','signFace'].includes(b.action)) {
  if(process.env.EPI_FACE_PILOT !== 'true') return fail('Piloto facial desativado',503);
  if(!c.signaturePin) return fail('Cadastre o PIN primeiro');
  if(c.signatureLockedUntil && c.signatureLockedUntil>new Date()) return fail('Tentativas bloqueadas',429);
  if(!verifyPin(b.pin,c.signaturePin)) {await prisma.colaborador.update({where:{id:c.id},data:{signatureLockedUntil:new Date(Date.now()+60000)}});return fail('PIN inválido',403);}
  if(b.action==='challenge') {if(!['enrollFace','signFace','checkFace'].includes(b.purpose)) return fail('Finalidade inválida'); if(b.purpose==='enrollFace' && s.user.role!=='admin') return fail('Somente administrador',403); if(b.purpose==='signFace' && typeof b.entregaId!=='string') return fail('Entrega obrigatória'); const token=randomBytes(24).toString('hex');const steps= randomInt(2)===0?['blink','turn']:['turn','blink'];await prisma.colaborador.update({where:{id:c.id},data:{faceChallenge:JSON.stringify({token,steps,purpose:b.purpose,expires:Date.now()+120000,user:s.user.id,entregaId:b.entregaId??null})}});return NextResponse.json({token,steps});}
  if(b.action==='enrollFace' && s.user.role!=='admin') return fail('Somente administrador',403);
  let ch; try { ch=JSON.parse(c.faceChallenge||'null'); } catch { return fail('Desafio inválido'); }
  if(!challengeValid(ch,b,s.user.id)) return fail('Desafio inválido ou expirado');
  if(!validDescriptor(b.descriptor)) return fail('Vetor inválido');
  const consumed=await prisma.colaborador.updateMany({where:{id:c.id,empresaId:c.empresaId,faceChallenge:c.faceChallenge},data:{faceChallenge:null}});if(!consumed.count)return fail('Desafio utilizado',409);
  const encryptionKey=createHash('sha256').update(key+':face-template').digest();const aad=Buffer.from(c.empresaId+':'+c.id);
  if(b.action==='enrollFace'){const iv=randomBytes(12);const cipher=createCipheriv('aes-256-gcm',encryptionKey,iv);cipher.setAAD(aad);const encrypted=Buffer.concat([cipher.update(JSON.stringify(b.descriptor)),cipher.final()]);const result=await prisma.colaborador.updateMany({where:{id:c.id,empresaId:c.empresaId,faceTemplate:null},data:{faceTemplate:[iv,cipher.getAuthTag(),encrypted].map(x=>x.toString('hex')).join(':')}});return result.count?NextResponse.json({ok:true}):fail('Biometria já cadastrada',409);}
  if(!c.faceTemplate)return fail('Cadastre o rosto primeiro');
  const stored=decodeTemplate(c.faceTemplate,encryptionKey,aad);if(!stored)return fail('Cadastro biométrico inválido',409);const distance=Math.sqrt(stored.reduce((sum,v,i)=>sum+(v-b.descriptor[i])**2,0));if(!Number.isFinite(distance)||distance>0.5)return fail('Rosto não compatível',403); if(b.action==='checkFace')return NextResponse.json({ok:true}); faceDistance=distance;
 }
 if(b.action==='enroll') {
  if(s.user.role!=='admin') return fail('Somente administrador',403);
  const salt=randomBytes(16).toString('hex');
  const hash=scryptSync(b.pin,salt,64).toString('hex');
  const result=await prisma.colaborador.updateMany({where:{id:c.id,empresaId:s.user.empresaId,signaturePin:null},data:{signaturePin:salt+':'+hash}});
  return result.count ? NextResponse.json({ok:true}) : fail('Credencial já cadastrada',409);
 }
 if(!['sign','signFace'].includes(b.action) || b.accept!==true || typeof b.entregaId!=='string') return fail('Confirmação inválida');
 if(!c.signaturePin) return fail('Cadastre a credencial primeiro');
 if(c.signatureLockedUntil && c.signatureLockedUntil>new Date()) return fail('Tentativas bloqueadas temporariamente',429);
 if(!verifyPin(b.pin,c.signaturePin)) {
  await prisma.colaborador.update({where:{id:c.id},data:{signatureLockedUntil:new Date(Date.now()+60000)}}); return fail('Credencial inválida',403);
 }
 return prisma.$transaction(async tx => {
 await tx.$queryRaw`SELECT id FROM "Entrega" WHERE id=${b.entregaId} AND "empresaId"=${s.user.empresaId} FOR UPDATE`;
 const e=await tx.entrega.findFirst({where:{id:b.entregaId,colaboradorId:c.id,empresaId:s.user.empresaId},include:{itens:{include:{item:true}},empresa:true}});
 if(!e || e.assinado) return fail('Entrega indisponível ou já assinada',409);
 const now=new Date();
 const payload=JSON.stringify({version:1,entregaId:e.id,empresaId:e.empresaId,empresa:e.empresa.nome,cnpj:e.empresa.cnpj,colaboradorId:c.id,nome:c.nome,matricula:c.matricula,entregueEm:e.entregueEm,operador:s.user.id,assinadoEm:now.toISOString(),term,method:faceDistance===null?'PIN_INDIVIDUAL':'FACE_PIN_PILOTO',faceEvidence:faceDistance===null?null:{distance:faceDistance,threshold:0.5,liveness:'client_random_blink_turn_unverified'},itens:e.itens.map(i=>({nome:i.item.nome,ca:i.item.ca,quantidade:i.quantidade,proximaTroca:i.proximaTroca}))});
 const digest=createHash('sha256').update(payload).digest('hex'); const seal=createHmac('sha256',key).update(payload).digest('hex');
 const result=await tx.entrega.updateMany({where:{id:e.id,empresaId:e.empresaId,assinado:false},data:{assinado:true,assinaturaTipo:faceDistance===null?'eletronica_pin':'eletronica_face_piloto',assinadoEm:now,signaturePayload:payload,signatureDigest:digest,signatureSeal:seal}});
 return result.count ? NextResponse.json({ok:true,digest}) : fail('Entrega já assinada',409);
 });
}
