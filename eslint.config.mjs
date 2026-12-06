import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { localCommentsPlugin } from "./scripts/comments/no-comments-eslint-rule.mjs";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    plugins: { local: localCommentsPlugin },
    rules: { "local/no-comments": "error" },
  },
  globalIgnores([
    ".next/**",
    ".reports/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
