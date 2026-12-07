import {prisma} from '@/lib/prisma';
import {createHash,createHmac,timingSafeEqual} from 'crypto';
export const dynamic='force-dynamic';
export default async function Validar({params}:{params:{codigo:string}}){
 const code=params.codigo; const key=process.env.EPI_SIGNATURE_SECRET;
 const e=/^[a-f0-9]{64}$/.test(code)&&key&&key.length>=32?await prisma.entrega.findFirst({where:{signatureDigest:code,assinado:true},select:{signaturePayload:true,signatureSeal:true}}):null;
 const valid=!!(e?.signaturePayload&&e.signatureSeal&&key&&createHash('sha256').update(e.signaturePayload).digest('hex')===code&&/^[a-f0-9]{64}$/.test(e.signatureSeal)&&timingSafeEqual(Buffer.from(e.signatureSeal,'hex'),createHmac('sha256',key).update(e.signaturePayload).digest()));
 return <main className="mx-auto max-w-xl p-8"><h1 className="text-2xl font-bold">Previna-se | Validação de assinatura</h1><p className="my-4">{valid?'Registro eletrônico localizado e selo íntegro.':'Não foi possível validar este registro.'}</p><p className="break-all text-xs">{code}</p><p className="mt-4">A validação confirma a integridade do registro armazenado, não a identidade presencial nem a autenticidade de uma cópia impressa. Nenhum dado biométrico é divulgado.</p></main>;
}
