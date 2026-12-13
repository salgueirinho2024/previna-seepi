const {test}=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {evaluate}=require("../lib/didit.ts");
const {receipt,reviewSeal}=require("../lib/receipt.ts");
const {diditAcceptance}=require("../lib/acceptance.ts");
const now=Date.now(),at=new Date(now).toISOString();
const a={inicio:new Date(now-1000),workflow:randomUUID(),sessionId:randomUUID(),reference:"ref",challenge:"hash",entregaId:"delivery"};
const good={created_at:at,session_kind:"user",environment:"live",metadata:{epi:a.challenge},session_id:a.sessionId,workflow_id:a.workflow,
 vendor_data:a.reference,status:"Approved",status_override:null,decision_trace:{decided_by:"automatic",status:"Approved",decided_at:at},
 liveness_checks:[{method:"PASSIVE",status:"Approved",warnings:[],video_url:"no-store"}],
 face_matches:[{status:"Approved",warnings:[],source_image_session_id:randomUUID()}]};
test("Didit exige prova de vida e comparação automáticas na mesma sessão",()=>{
 const ok=evaluate(good,a,now);
 assert.equal(ok.liveness,"Approved");
 assert.ok(!JSON.stringify(ok).includes("no-store"));
 for(const diff of [{session_id:randomUUID()},{metadata:{epi:"outra"}},{vendor_data:"outro"},{workflow_id:randomUUID()},
 {environment:"sandbox"},{status_override:{}},{decision_trace:{...good.decision_trace,decided_by:"manual"}},
 {face_matches:[]},{liveness_checks:[]},{face_matches:[{...good.face_matches[0],status:"Declined"}]},
 {liveness_checks:[{...good.liveness_checks[0],warnings:[{}]}]},{liveness_checks:[{...good.liveness_checks[0],status:"Declined"}]},
 {shared_from_session:"outra"},{created_at:new Date(now-120000).toISOString()}])
 assert.equal(evaluate({...good,...diff},a,now),"deny");
 assert.equal(evaluate(good,a,now+601000),"deny");
 assert.equal(evaluate({...good,status:"In Progress"},a,now),"wait");
});
test("Fluxo simulado de cadastro e assinatura sem PIN, sessão única e consulta no servidor",async t=>{
 const empresaId="org",operator="user",key="x".repeat(36),base="https://epi.test";
 Object.assign(process.env,{DIDIT_EMPRESA_ID:empresaId,DIDIT_API_KEY:"mock",DIDIT_ENROLL_WORKFLOW_ID:randomUUID(),
  DIDIT_MATCH_WORKFLOW_ID:randomUUID(),NEXTAUTH_URL:base,EPI_SIGNATURE_SECRET:key});
 const c={id:"c",nome:"Teste",matricula:"1"};
 const e={id:"d",empresaId,empresa:{nome:"Empresa"},itens:[{id:"i",item:{ca:"123",empresaId,nome:"EPI"},quantidade:1}]};
 const list=[],sessions={},logs=[];
 const found=(r,w)=>Object.entries(w).every(([k,v])=>v?.in?v.in.includes(r[k]):v?.lt?r[k]<v.lt:r[k]===v);
 const db={$queryRaw:()=>[], $transaction:f=>f(db),user:{findFirst:()=>({role:"admin"})},colaborador:{findFirst:()=>c},
  entrega:{findFirst:()=>e,update:({data})=>Object.assign(e,data)},epiAudit:{create:({data})=>logs.push(data.evento)},
  diditAttempt:{create:({data})=>{list.push(data);return data},findFirst:({where})=>list.find(x=>found(x,where)),
   updateMany:({where,data})=>{const matches=list.filter(x=>found(x,where));matches.forEach(x=>Object.assign(x,data));return {count:matches.length}}}};
 for(const [path,exports] of [["next-auth",{getServerSession:()=>({user:{id:operator,empresaId}})}],
 ["../lib/auth.ts",{}],["../lib/prisma.ts",{prisma:db}]])require.cache[require.resolve(path)]={loaded:true,exports};
 const {POST}=require("../app/api/didit/route.ts");
 const original=global.fetch;t.after(()=>global.fetch=original);
 global.fetch=async(url,opts)=>{
  assert.equal(opts.headers["x-api-key"],"mock");
  if(opts.method==="GET")return Response.json(sessions[url.split("/").at(-3)]);
  const {vendor_data,metadata,workflow_id}=JSON.parse(opts.body);
  const session_id=randomUUID(),stamp=new Date().toISOString();
  sessions[session_id]={...good,session_id,vendor_data,metadata,workflow_id,created_at:stamp,decision_trace:{...good.decision_trace,decided_at:stamp},face_matches:list.length===1?null:[{...good.face_matches[0],source_image_session_id:list[0].sessionId}]};
  return Response.json({session_id,vendor_data,metadata,workflow_id,status:"Not Started",url:"https://verify.didit.me/session/test"},{status:201});
 };
 const call=data=>POST(new Request(base+"/api/didit",{method:"POST",headers:{origin:base},body:JSON.stringify(data)}));
 const start={action:"start",colaboradorId:c.id,accept:true,version:diditAcceptance.version};
 assert.equal((await call(start)).status,200);
 const enroll={action:"finish",id:list[0].id};
 assert.equal((await (await call(enroll)).json()).confirm,c.nome);
 assert.equal((await call({...enroll,confirmed:true})).status,200);
 assert.equal(list[0].estado,"VINCULADA");
 const review=reviewSeal(receipt(e,c,diditAcceptance),operator,key);
 assert.equal((await call({...start,entregaId:e.id,review})).status,200);
 const done={action:"finish",id:list[1].id};
 e.itens[0].quantidade=2;assert.equal((await call(done)).status,409);assert.ok(!e.assinado);
 e.itens[0].quantidade=1;
 assert.equal((await call(done)).status,200);
 assert.equal(JSON.parse(e.signaturePayload).method,"DIDIT");
 assert.equal((await call(done)).status,200);
 assert.equal(logs.filter(x=>x==="DIDIT_ASSINADA").length,1);
});
