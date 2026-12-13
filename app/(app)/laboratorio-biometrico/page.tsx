import { requireSession } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { local } from '@/lib/local-config';
import Lab from '@/components/BiometricLab';
export default async function Page(){
 const s=await requireSession(); const empresaId=s.user.empresaId;
 const admin=await prisma.user.findFirst({where:{id:s.user.id,empresaId,role:'admin'}});
 if(!admin || !local(empresaId) || process.env.EPI_BIOMETRIC_LAB_ENABLED!=='true') return <p>Laboratório restrito à homologação administrativa.</p>;
 const people=await prisma.colaborador.findMany({where:{empresaId,faceTemplate:{startsWith:'local7:'}},select:{id:true,nome:true},orderBy:{nome:'asc'}});
 return <Lab people={people}/>;
}
