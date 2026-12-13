/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['@tensorflow/tfjs','@tensorflow/tfjs-backend-wasm','@vladmandic/face-api','sharp'],
  outputFileTracingIncludes: {'/api/local-face':['./node_modules/@tensorflow/tfjs-backend-wasm/dist/*.wasm','./node_modules/@vladmandic/face-api/model/{tiny_face_detector,face_landmark_68,face_recognition}_model*']},
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
};
export default nextConfig;
