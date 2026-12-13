const {test}=require("node:test");
const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
const {mkdtempSync,readFileSync,writeFileSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const {X509Certificate}=require("node:crypto");
const {pdfHash,signOriginal}=require("../lib/pdf-crypto.ts");
test("PKCS#12 de teste: assinatura PDF, adulteração e isolamento da empresa",async t=>{
 const cwd=mkdtempSync(join(tmpdir(),"epi-test-"));
 try {
 const cmd=(name,...args)=>execFileSync(name,args,{cwd,stdio:["ignore","pipe","pipe"]}).toString();
 try{cmd("openssl","version")}catch{return t.skip("Requer OpenSSL")}
 cmd("openssl","req","-newkey","rsa:2048","-nodes","-x509","-days","1","-keyout","temp.key","-out","temp.pem","-subj","/CN=EPI TEST ONLY","-addext","basicConstraints=critical,CA:FALSE","-addext","keyUsage=digitalSignature");
 cmd("openssl","pkcs12","-export","-inkey","temp.key","-in","temp.pem","-out","test.p12","-passout","pass:synthetic-test");
 const cert=new X509Certificate(readFileSync(join(cwd,"temp.pem")));
 Object.assign(process.env,{EPI_PDF_EMPRESA_ID:"test",EPI_PDF_PFX_BASE64:readFileSync(join(cwd,"test.p12")).toString("base64"),
 EPI_PDF_CERT_SHA256:cert.fingerprint256,EPI_PDF_PFX_PASSWORD:"synthetic-test",NEXTAUTH_URL:"https://example.org"});
 const payload=JSON.stringify({empresaId:"test",entregaId:"a",empresa:"Teste",nome:"Teste",method:"FACEIO",term:"Teste",itens:[{nome:"Luva",quantidade:1}]});
 const hash=pdfHash(Buffer.from(payload));
 const {dados,pdfSha256}=await signOriginal("test",payload,hash,{});
 assert.equal(pdfHash(dados),pdfSha256);
 assert.ok(dados.includes("/ByteRange"));
 await assert.rejects(signOriginal("outra",payload,hash,{}));
 process.env.EPI_PDF_CERT_SHA256="0".repeat(64);
 await assert.rejects(signOriginal("test",payload,hash,{}));
 const out=join(cwd,"signed.pdf");
 writeFileSync(out,dados);
 try{cmd("pdfsig","-v")}catch{t.diagnostic("Sem pdfsig, apenas estrutura testada");return;}
 const result=cmd("pdfsig","-nocert",out);
 assert.match(result,/Signature is Valid/i);
 assert.match(result,/Total document signed/i);
 const altered=Buffer.from(dados);
 const i=altered.indexOf("Integridade da ficha");
 assert.ok(i>0);
 altered[i]=88;writeFileSync(out,altered);
 assert.doesNotMatch(cmd("pdfsig","-nocert",out),/Signature is Valid/i);
 }finally{rmSync(cwd,{recursive:true,force:true})}
});
