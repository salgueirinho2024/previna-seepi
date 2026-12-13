const test = require("node:test");
const assert = require("node:assert/strict");
const pad = require("../lib/local-pad.cjs");
test("09 sem novas variáveis exige os dois modelos e confere o V1SE", async () => {
  process.env.EPI_LOCAL_PAD_ENABLED = "true";
  process.env.EPI_LOCAL_PAD_SHA256 = "5ea7c96f5e45c3083d3dc4135a891c52b491a512d5b292fd111bbe51d68935a7";
  delete process.env.EPI_PAD_V1SE_ENABLED;
  delete process.env.EPI_PAD_V1SE_SHA256;
  assert.equal(pad.dualEnabled(), true);
  process.env.EPI_PAD_V1SE_SHA256 = "0".repeat(64);
  await assert.rejects(pad.prepare(), /hash mismatch/);
  delete process.env.EPI_PAD_V1SE_SHA256;
  const [v2,v1] = await pad.prepare();
  assert.ok(v2.session && v1.session);
  process.env.EPI_PAD_V1SE_ENABLED = "false";
  assert.equal(pad.dualEnabled(), false);
  process.env.EPI_LOCAL_PAD_ENABLED = "false";
  delete process.env.EPI_PAD_V1SE_ENABLED;
  assert.equal(pad.dualEnabled(), false);
});
test("Comprovante exige confirmação, envia uma vez e separa o código do e-mail",async()=>{
  const {autoReceipt}=require("../lib/auto-receipt.ts");
  const field={value:"test@example.invalid",checkValidity:()=>true};
  const box={checked:false};
  const old=global.fetch;
  const calls=[],alerts=[];
  global.document={getElementById:id=>id.includes("email")?field:box};
  global.window={alert:m=>alerts.push(m)};
  global.fetch=async(url,options)=>{
    calls.push(JSON.parse(options.body));
    return Response.json({sent:true,pin:"0123456789"});
  };
  try {
    const run=()=>autoReceipt("teste","a".repeat(64));
    await run();
    assert.equal(calls.length,0);
    box.checked=true;
    await Promise.all([run(),run()]);
    assert.deepEqual(calls,[{action:"issue",digest:"a".repeat(64),email:"test@example.invalid"}]);
    assert.match(alerts[0],/0123456789/);
    assert.equal(field.value,"");
  }finally{global.fetch=old;delete global.window;delete global.document;}
});
