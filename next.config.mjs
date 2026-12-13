/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: Object.entries({
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
          "X-Frame-Options": "SAMEORIGIN",
          "Permissions-Policy": "camera=(self), microphone=(), geolocation=()",
          "Content-Security-Policy":
            "object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
        }).map(([key, value]) => ({ key, value })),
      },
    ];
  },
  outputFileTracingExcludes: {
    "/*": [
      "./node_modules/onnxruntime-node/bin/**/libonnxruntime_providers_cuda.so",
      "./node_modules/onnxruntime-node/bin/**/libonnxruntime_providers_tensorrt.so",
      "./node_modules/onnxruntime-node/bin/napi-v3/{darwin,win32}/**",
      "./node_modules/onnxruntime-node/bin/napi-v3/linux/arm64/**",
    ],
  },
  serverExternalPackages: [
    "@tensorflow/tfjs",
    "@tensorflow/tfjs-backend-wasm",
    "@vladmandic/face-api",
    "sharp",
    "onnxruntime-node",
  ],
  outputFileTracingIncludes: {
    "/api/biometric-lab": [
      "./models/minifasnet-*.onnx",
      "./node_modules/onnxruntime-node/bin/napi-v3/linux/x64/**",
      "./node_modules/@tensorflow/tfjs-backend-wasm/dist/*.wasm",
      "./node_modules/@vladmandic/face-api/model/{tiny_face_detector,face_landmark_68,face_recognition}_model*",
    ],
    "/api/saude-biometria": [
      "./models/minifasnet-*.onnx",
      "./node_modules/onnxruntime-node/bin/napi-v3/linux/x64/**",
      "./node_modules/@tensorflow/tfjs-backend-wasm/dist/*.wasm",
      "./node_modules/@vladmandic/face-api/model/{tiny_face_detector,face_landmark_68,face_recognition}_model*",
    ],
    "/api/local-face": [
      "./models/minifasnet-*.onnx",
      "./node_modules/onnxruntime-node/bin/napi-v3/linux/x64/**",
      "./node_modules/@tensorflow/tfjs-backend-wasm/dist/*.wasm",
      "./node_modules/@vladmandic/face-api/model/{tiny_face_detector,face_landmark_68,face_recognition}_model*",
    ],
  },
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
};
export default nextConfig;
