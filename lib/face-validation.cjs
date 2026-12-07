function validDescriptor(v) { return Array.isArray(v) && v.length === 128 && Object.keys(v).length === 128 && v.every(x => typeof x === 'number' && Number.isFinite(x) && Math.abs(x)<=2) && v.some(x=>x!==0); }
function challengeValid(ch,b,user,now=Date.now()) { return !!ch && !!b && typeof ch.token==='string' && ch.token===b.challenge && Number.isFinite(ch.expires) && ch.expires>now && ch.user===user && ['enrollFace','signFace','checkFace'].includes(ch.purpose) && ch.purpose===b.action && ch.entregaId===(b.entregaId??null) && Array.isArray(ch.steps) && ch.steps.length===2 && ch.steps.includes('blink') && ch.steps.includes('turn') && JSON.stringify(b.steps)===JSON.stringify(ch.steps); }
module.exports={validDescriptor,challengeValid};

const {scryptSync,timingSafeEqual}=require('node:crypto');
function verifyPin(pin,credential){if(typeof pin!=='string'||!/^\d{8,12}$/.test(pin)||typeof credential!=='string'||! /^[a-f0-9]{32}:[a-f0-9]{128}$/.test(credential))return false;const [salt,hash]=credential.split(':');return timingSafeEqual(scryptSync(pin,salt,64),Buffer.from(hash,'hex'));}
module.exports.verifyPin=verifyPin;

function decodeTemplate(template,key,aad){
 if(typeof template!== 'string'||template.length>20000||! /^[a-f0-9]{24}:[a-f0-9]{32}:(?:[a-f0-9]{2})+$/.test(template))return null;
 try {const [iv,tag,data]=template.split(':').map(x=>Buffer.from(x,'hex'));const d=require('node:crypto').createDecipheriv('aes-256-gcm',key,iv);d.setAAD(aad);d.setAuthTag(tag);const v=JSON.parse(Buffer.concat([d.update(data),d.final()]).toString());return validDescriptor(v)?v:null;}catch{return null;}
}
module.exports.decodeTemplate=decodeTemplate;
