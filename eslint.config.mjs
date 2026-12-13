import parser from "@typescript-eslint/parser";
export default [
  {
    files: ["{app,components,lib,prisma}/**/*.{ts,tsx,cjs}"],
    ignores: ["lib/vendor/**"],
    languageOptions: { parser },
    rules: {
      "no-dupe-keys": "error",
      "no-constant-binary-expression": "error",
      "no-unsafe-finally": "error",
      "no-eval": "error",
      "no-debugger": "error",
      "no-cond-assign": "error",
      "no-self-assign": "error",
      "no-duplicate-case": "error",
    },
  },
];
