import {createHash,createPublicKey,verify} from "node:crypto";
import {z} from "zod";

// Contract for an independent, trusted issuer. Native FACEIO AUTH is not an attestation.
const hex = z.string().regex(/^[0-9a-f]{64}$/);
export const proofSchema = z.object({
  challenge:hex, subject:hex, eventId:z.string().regex(/^[A-Za-z0-9_-]{8,128}$/),
  observedAt:z.number().int().positive(), live:z.literal(true),
  signature:z.string().regex(/^[A-Za-z0-9_-]{86}$/)
}).strict();
export type Evidence = z.infer<typeof proofSchema>;
export const sha=(s:string)=>createHash("sha256").update(s).digest("hex");
export function required(){
  const flag=process.env.EPI_PROOF_MODE;
  return flag !== undefined && flag !== "pilot";
}
function key(){
  const k=createPublicKey({key:Buffer.from(process.env.EPI_PROOF_PUBLIC_KEY??"", "base64"),format:"der",type:"spki"});
  if(k.asymmetricKeyType!=="ed25519")throw Error("Invalid issuer");
  return k;
}
export function issuerReady(){
  try{return process.env.EPI_PROOF_MODE==="strict" && !!key();}catch{return false;}
}
export function challenge(review:string,nonceHash:string){
  return sha(JSON.stringify(["epi-proof-v1",review,nonceHash]));
}
export function validateProof(raw:unknown,appId:string,facialId:string,a:{start:number;nonceHash:string;review:string},now:number){
  const parsed=proofSchema.safeParse(raw);
  if(!parsed.success)return;
  const p=parsed.data;
  if(p.observedAt<a.start || p.observedAt>now || now-a.start>=120000 ||
    p.challenge!==challenge(a.review,a.nonceHash) ||
    p.subject!==sha(JSON.stringify([appId,facialId,p.challenge])))return;
  try{
    const k=key();
    const message=JSON.stringify(["epi-proof-v1",appId,"AUTH",p.challenge,p.subject,p.eventId,p.observedAt,true]);
    if(verify(null,Buffer.from(message),k,Buffer.from(p.signature,"base64url")))
      return {...p,appId,keyId:sha(k.export({format:"der",type:"spki"}).toString("base64"))};
  }catch{return;}
}
