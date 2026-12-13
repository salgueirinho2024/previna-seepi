const test=require('node:test'), assert=require('node:assert/strict');
const {crop,realScore,prepare}=require('../lib/local-pad.cjs');
test('crop stays inside image',()=>{for(const b of [{x:0,y:0,width:100,height:100},{x:260,y:260,width:60,height:60},{x:0,y:0,width:320,height:320}]){const c=crop(b,320,320);assert(c.left>=0&&c.top>=0&&c.left+c.width<=320&&c.top+c.height<=320);}});
test('class 1 logits and invalid outputs',()=>{assert(realScore([0,10,0])>.99);assert(realScore([10,0,0])<.01);assert.throws(()=>realScore([0,NaN,0]));assert.throws(()=>realScore([1,2]));});
test('missing hash fails closed',async()=>{delete process.env.EPI_LOCAL_PAD_SHA256;await assert.rejects(prepare(),/hash missing/);});

require('node:test')('MiniFASNet input preserves BGR byte intensity',()=>{
 const {toModelInput}=require('../lib/local-pad.cjs');
 const rgb=Buffer.alloc(80*80*3); rgb.set([255,128,64]);
 const input=toModelInput(rgb);
 require('node:assert/strict').deepEqual([input[0],input[6400],input[12800]],[64,128,255]);
});
