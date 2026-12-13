import torch,numpy as np,onnxruntime as ort,onnx,hashlib
from MiniFASNet import MiniFASNetV1SE,MiniFASNetV2
torch.set_num_threads(1)
for name,model,src in [('v1se',MiniFASNetV1SE,'/tmp/v1'),('v2',MiniFASNetV2,'/tmp/2.7_80x80_MiniFASNetV2.pth')]:
 m=model(conv6_kernel=(5,5)).eval()
 m.load_state_dict({k.removeprefix('module.'):v for k,v in torch.load(src,map_location='cpu',weights_only=True).items()})
 path='models/minifasnet-'+name+'.onnx'
 if name=='v1se':torch.onnx.export(m,torch.zeros(1,3,80,80),path,dynamo=False,opset_version=17,input_names=['input'],output_names=['logits'])
 onnx.checker.check_model(path)
 sess=ort.InferenceSession(path,providers=['CPUExecutionProvider'])
 diff=[]
 for n in range(32):
  x=np.random.default_rng(n).integers(0,256,(1,3,80,80)).astype('float32')
  a=m(torch.from_numpy(x)).detach().numpy()
  b=sess.run(None,{sess.get_inputs()[0].name:x})[0]
  diff.append(float(np.abs(a-b).max()))
 print(name,hashlib.sha256(open(src,'rb').read()).hexdigest(),hashlib.sha256(open(path,'rb').read()).hexdigest(),len(diff),max(diff),flush=True)
 assert max(diff)<0.001
