import QRCode from '@/lib/vendor/QRCode';
export function SignatureQr({digest}:{digest:string}){
 const base=process.env.NEXTAUTH_URL;if(!base)return <p>Configure NEXTAUTH_URL para gerar o QR Code.</p>;
 const url=new URL('/validar/'+digest,base).toString();const qr=new QRCode(-1,1);qr.addData(url);qr.make();const n=qr.getModuleCount();let path='';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))path+=`M${x+4} ${y+4}h1v1h-1z`;
 return <div className="my-4"><svg width="150" height="150" viewBox={`0 0 ${n+8} ${n+8}`} shapeRendering="crispEdges" role="img" aria-label="QR Code de validação"><rect width={n+8} height={n+8} fill="white"/><path d={path} fill="black"/></svg><a href={url} className="break-all underline">{url}</a></div>;
}
