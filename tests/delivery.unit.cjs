const test = require("node:test");
const assert = require("node:assert/strict");

const {receipt, reviewSeal} = require("../lib/receipt.ts");
const {faceioConfig,fingerprint} = require("../lib/faceio.ts");
const {currentAttempt} = require("../lib/delivery-auth.ts");
test("Entrega individual com sessão, Prisma e FACEIO simulados", async () => {
 const empresaId="test", key="k".repeat(40);
 Object.assign(process.env,{EPI_SIGNATURE_SECRET:key,EPI_FACEIO_ENABLED:"true",EPI_FACEIO_EMPRESA_ID:empresaId,
 NEXT_PUBLIC_FACEIO_PUBLIC_ID:"fio-test", EPI_FACEIO_STORAGE_KEY:"a".repeat(64), FACEIO_WEBHOOK_TOKEN:"test",FACEIO_API_KEY:"test"});
 const c={id:"c",nome:"Teste",faceioFingerprint:fingerprint(faceioConfig(),"person"),faceioEncryptedId:"mock",
 signaturePin:null};
 const deliveries=["a","b"].map(id=>({id,empresaId,empresa:{nome:"Test"},itens:[{id:"1",item:{empresaId,nome:"EPI",ca:"12345"},quantidade:1}]}));
 const events=[];
 const db={epiAudit:{create:({data})=>events.push(data.evento)},user:{findFirst:()=>({})},$transaction:fn=>fn(db),$queryRaw:()=>[],
 colaborador:{findFirst:()=>c,findMany:({where})=>where.faceioFingerprint.in.includes(c.faceioFingerprint)?[c]:[],
 update:({data})=>Object.assign(c,data),updateMany:({data})=>{Object.assign(c,data);return {count:1}}},
 entrega:{findFirst:({where})=>deliveries.find(e=>e.id===where.id&&!e.assinado),
 update:({where,data})=>Object.assign(deliveries.find(e=>e.id===where.id),data)}};
 for(const [path,exports] of [["next-auth",{getServerSession:()=>({user:{id:"u",empresaId}})}],
 ["../lib/auth.ts",{}],["../lib/prisma.ts",{prisma:db}]]) require.cache[require.resolve(path)]={loaded:true,exports};
 const sign=require("../app/api/faceid/route.ts").POST, hook=require("../app/api/faceio/webhook/route.ts").POST;
 const post=(fn,body)=>fn(new Request("https://example.org/api",{method:"POST",headers:{origin:"https://example.org","content-type":"application/json","www-authenticate":"Bearer test"},body:JSON.stringify(body)}));
 const args=deliveries.map(e=>({entregaId:e.id,colaboradorId:c.id,accept:true,termVersion:require("../lib/acceptance.ts").acceptance.version,review:reviewSeal(receipt(e,c),"u",key)}));
 assert.equal((await post(sign,{...args[0],action:"sign",pin:"12345678"})).status,403);
 assert.equal((await post(sign,{...args[0],action:"startFace",accept:false})).status,400);
 assert.equal((await post(sign,{...args[0],action:"startFace",termVersion:"old"})).status,400);
 deliveries[0].itens[0].item.ca=null;
 assert.equal((await post(sign,{...args[0],review:reviewSeal(receipt(deliveries[0],c),"u",key),action:"startFace"})).status,422);
 deliveries[0].itens[0].item.ca="12345";
 for(const reason of ["camera","network","pad","mismatch"]){
   const {token}=await (await post(sign,{...args[0],action:"startFace"})).json();
   const op=reason!=="mismatch"?{action:"cancelFace",reason}:{action:"finishFace",facialId:"other"};
   assert.equal((await post(sign,{...args[0],...op,token})).status,reason!=="mismatch"?200:403);
   await post(hook,{eventName:"AUTH",appId:"fio-test",facialId:"person"});
   assert.equal((await post(sign,{...args[0],action:"finishFace",facialId:"person",token})).status,409);
   assert.ok(!deliveries[0].assinado);
   c.faceChallenge=null; // simulate expiry of cooldown
 }
 const {token}=await (await post(sign,{...args[0],action:"startFace"})).json();
 assert.ok(token);
 assert.equal(currentAttempt(c.faceChallenge,c.faceioFingerprint,Date.now()+121000),undefined);
 const finish={action:"finishFace",facialId:"person",token};
 assert.equal((await post(sign,{...args[0],...finish})).status,202);
 assert.equal((await post(hook,{eventName:"AUTH",appId:"fio-test",facialId:"person"})).status,200);
 assert.equal((await post(sign,{...args[1],...finish})).status,409);
 await post(hook,{eventName:"AUTH",appId:"fio-test",facialId:"person"});
 const check=await post(sign,{...args[0],...finish});
 assert.equal(check.status,202);
 const {prompt}=await check.json();
 assert.equal((await post(sign,{...args[0],...finish,witness:true,prompt:"outra"})).status,409);
 assert.ok(!deliveries[0].assinado);
 assert.equal((await post(sign,{...args[0],...finish,witness:true,prompt})).status,200);
 const saved=JSON.parse(deliveries[0].signaturePayload);
 assert.equal(saved.presencial.desafio,prompt);
 assert.equal(saved.audit.termVersion,args[0].termVersion);
 assert.equal(saved.acceptance.text,saved.term);
 assert.ok(saved.faceAuth.receivedAt);
 assert.equal(deliveries[0].assinaturaTipo,"eletronica_facial");
 assert.equal((await post(sign,{...args[1],...finish})).status,409);
 assert.ok(!deliveries[1].assinado);
 assert.deepEqual(events,["CA_INVALIDO","TENTATIVA_INICIADA","CAMERA_INTERROMPIDA","TENTATIVA_INICIADA","FALHA_DE_COMUNICACAO","TENTATIVA_INICIADA","ALERTA_PAD_CLIENTE","TENTATIVA_INICIADA","ROSTO_DIVERGENTE","TENTATIVA_INICIADA","AUTH_RECEBIDO","DESAFIO_PRESENCIAL","PRESENCA_CONFIRMADA_OPERADOR","ASSINATURA_FACIAL"]);
 process.env.EPI_PROOF_MODE="strict";
 assert.equal((await post(sign,{...args[1],action:"startFace"})).status,503);
 const crypto=require("node:crypto");
 const {privateKey,publicKey}=crypto.generateKeyPairSync("ed25519");
 process.env.EPI_PROOF_PUBLIC_KEY=publicKey.export({type:"spki",format:"der"}).toString("base64");
 const next=await (await post(sign,{...args[1],action:"startFace"})).json();
 const auth={eventName:"AUTH",appId:"fio-test",facialId:"person"};
 assert.equal((await post(hook,auth)).status,422);
 const {sha}=require("../lib/individual-proof.ts");
 const p={challenge:next.challenge,subject:sha(JSON.stringify([auth.appId,auth.facialId,next.challenge])),eventId:"event-test",observedAt:Date.now(),live:true};
 p.signature=crypto.sign(null,Buffer.from(JSON.stringify(["epi-proof-v1",auth.appId,"AUTH",p.challenge,p.subject,p.eventId,p.observedAt,true])),privateKey).toString("base64url");
 for(const change of [{live:false},{eventId:"different"},{challenge:"f".repeat(64)},{observedAt:1},{subject:"a".repeat(64)}]){
   assert.equal((await post(hook,{...auth,epiProof:{...p,...change}})).status,422);
 }
 const done={...args[1],...finish,token:next.token};
 assert.equal((await post(sign,done)).status,202);
 assert.equal((await post(hook,{...auth,epiProof:p})).status,200);
 assert.equal((await post(sign,done)).status,200);
 assert.equal(JSON.parse(deliveries[1].signaturePayload).audit.liveness,"issuer_attested");
 assert.equal(events.filter(x=>x==="AUTH_ATESTADO").length,1);
});
