import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Build artifacts and generated files
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Static and precompiled vendor assets (e.g. pdf.worker.min.mjs)
    "public/**",
  ]),
]);

export default eslintConfig;
