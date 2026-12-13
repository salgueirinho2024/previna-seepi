import { createHash, X509Certificate } from "node:crypto";
import forge from "node-forge";
import { PDFDocument } from "pdf-lib";
import { pdflibAddPlaceholder } from "@signpdf/placeholder-pdf-lib";
import { P12Signer } from "@signpdf/signer-p12";
import { SignPdf } from "@signpdf/signpdf";
import { pdf } from "./evidence-pdf.cjs";

export const pdfHash=(data:Uint8Array)=>createHash("sha256").update(data).digest("hex");
export function pdfEnabled(empresaId:string){
  return !!empresaId && process.env.EPI_PDF_EMPRESA_ID===empresaId;
}

// Never select a certificate by a name or ID provided by the browser.
export async function signOriginal(empresaId:string,payload:string,digest:string,profile:{
  cpf?:string|null;cargo?:string|null;setor?:string|null;unidade?:string|null
}){
  const record=JSON.parse(payload);
  if(!pdfEnabled(empresaId) || record.empresaId!==empresaId ||
    pdfHash(Buffer.from(payload))!==digest)throw Error("Escopo do PDF inválido");
  const passphrase=process.env.EPI_PDF_PFX_PASSWORD;
  const pin=process.env.EPI_PDF_CERT_SHA256?.replace(/:/g,"").toLowerCase();
  const encoded=process.env.EPI_PDF_PFX_BASE64;
  const base=new URL(process.env.NEXTAUTH_URL || "");
  if(!encoded || !passphrase || !pin || base.protocol!=="https:")throw Error("Configuração incompleta");
  const bytes=Buffer.from(encoded,"base64");
  const p12=forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(bytes.toString("binary")),true,passphrase);
  const {certBag,pkcs8ShroudedKeyBag}=forge.pki.oids;
  const keys=p12.getBags({bagType:pkcs8ShroudedKeyBag})[pkcs8ShroudedKeyBag]??[];
  const priv=keys[0]?.key;
  if(keys.length!==1 || !priv || priv.n.bitLength()<2048)throw Error("Chave RSA incompatível");
  const matches=(p12.getBags({bagType:certBag})[certBag]??[]).filter(b=>{
    const pub=b.cert?.publicKey as forge.pki.rsa.PublicKey|undefined;
    return pub?.n?.compareTo(priv.n)===0 && pub.e.compareTo(priv.e)===0;
  });
  const cert=matches[0]?.cert;
  if(matches.length!==1 || !cert)throw Error("Certificado ambíguo");
  const x509=new X509Certificate(forge.pki.certificateToPem(cert));
  const now=new Date();
  const use=cert.getExtension("keyUsage") as {digitalSignature?:boolean;nonRepudiation?:boolean}|null;
  if(x509.ca || pdfHash(x509.raw)!==pin || now<cert.validity.notBefore || now>cert.validity.notAfter ||
    (use && !use.digitalSignature && !use.nonRepudiation))throw Error("Certificado não habilitado");
  const url=new URL("/validar/"+digest,base).toString();
  const doc=await PDFDocument.load(pdf(payload,digest,url,profile));
  pdflibAddPlaceholder({pdfDoc:doc,reason:"Integridade da ficha de entrega de EPI",name:"Emissor da ficha",
    location:"Brasil",contactInfo:"",signatureLength:24576,signingTime:now});
  const raw=await doc.save({useObjectStreams:false});
  const dados=await new SignPdf().sign(raw,new P12Signer(bytes,{passphrase,asn1StrictParsing:true}),now);
  if(dados.length>4_000_000)throw Error("PDF acima do limite");
  return {dados,certificado:pin,pdfSha256:pdfHash(dados),digest,empresaId,entregaId:record.entregaId};
}
