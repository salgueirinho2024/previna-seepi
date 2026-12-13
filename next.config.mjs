/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['@tensorflow/tfjs','@tensorflow/tfjs-backend-wasm','@vladmandic/face-api','sharp','onnxruntime-node'],
  outputFileTracingIncludes: {'/api/biometric-lab':['./models/minifasnet-v2.onnx','./node_modules/onnxruntime-node/bin/napi-v3/linux/x64/**','./node_modules/@tensorflow/tfjs-backend-wasm/dist/*.wasm','./node_modules/@vladmandic/face-api/model/{tiny_face_detector,face_landmark_68,face_recognition}_model*'], '/api/local-face':['./models/minifasnet-v2.onnx','./node_modules/onnxruntime-node/bin/napi-v3/linux/x64/**','./node_modules/@tensorflow/tfjs-backend-wasm/dist/*.wasm','./node_modules/@vladmandic/face-api/model/{tiny_face_detector,face_landmark_68,face_recognition}_model*']},
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
};
export default nextConfig;
