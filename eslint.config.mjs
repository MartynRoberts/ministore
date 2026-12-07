// For more info, see https://github.com/storybookjs/eslint-plugin-storybook#configuration-flat-config-format
import storybook from "eslint-plugin-storybook";

import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "storybook-static/**",
    "public/mockServiceWorker.js",
    "next-env.d.ts",
  ]),
  ...storybook.configs["flat/recommended"],
  {
    files: ["src/{features,components,hooks,lib,types,utils}/**/*.{js,jsx,ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: ["@/app", "@/app/**", "**/app/**"],
          message: "Compose features in the application layer. Keep route imports inside src/app.",
        }],
      }],
    },
  },
  {
    files: ["src/{components,hooks,lib,types,utils}/**/*.{js,jsx,ts,tsx}"],
    ignores: ["src/lib/database/**"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: ["@/app", "@/app/**", "**/app/**", "@/features", "@/features/**", "**/features/**"],
          message: "Shared code must be independent of routes and features.",
        }],
      }],
    },
  },
]);

export default eslintConfig;
