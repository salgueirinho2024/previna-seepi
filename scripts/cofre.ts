import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const sha = (data:Buffer) => createHash("sha256").update(data).digest("hex");
export function storeEvidence(id:string, evidence:object, pdf:Uint8Array, prior?:string) {
  const recipient = process.env.AGE_RECIPIENT;
  const remote = process.env.EPI_REMOTE?.replace(/\/$/,"");
  if (!recipient || !/^age1[a-z0-9]{58}$/.test(recipient) || !remote?.includes(":") ||
      !/^p[a-f0-9]{64}$/.test(id)) throw Error("Cofre não configurado");
  const dest = (digest:string) => remote + "/evidencias/" + id + "-" + digest + ".json.age";
  const dir = mkdtempSync(join(tmpdir(),"epi-"));
  const file = join(dir,"evidence.age");
  const options = {timeout:60000, maxBuffer:1024*1024};
  try {
    if (!prior) {
      const input = JSON.stringify({evidence,pdf:Buffer.from(pdf).toString("base64")});
      execFileSync("age",["-r",recipient,"-o",file],{...options,input});
      prior = sha(readFileSync(file));
      execFileSync("rclone",["copyto","--immutable",file,dest(prior)],options);
    }
    const checksum = execFileSync("rclone",["hashsum","SHA-256",dest(prior),"--download"],options)
        .toString().trim().split(/\s+/)[0];
    if (!/^[a-f0-9]{64}$/.test(prior) || checksum !== prior) throw Error("Cópia externa divergente");
    return prior;
  } finally { rmSync(dir,{recursive:true,force:true}); }
}
