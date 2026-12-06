import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: [
    ...(cloudflare.ignorePatterns ?? []),
    "**/dist/**",
    "**/coverage/**",
    "backend/src/generated/**",
  ],
  options: {
    typeAware: true,
    reportUnusedDisableDirectives: "error",
  },
  rules: {
    "@nkzw/no-instanceof": "off",
    "no-console": "off",
    "oxc/no-accumulating-spread": "off",
    "quality/no-array-filter-map": "off",
    "quality/no-conditional-empty-object-spread": "off",
    "quality/no-known-value-widening": "off",
    "quality/no-unknown-returns": "off",
    "quality/no-unsafe-dictionary-type": "off",
    "react/immutability": "off",
    "react/purity": "off",
    "react/refs": "off",
    "react/set-state-in-effect": "off",
    "typescript/no-misused-promises": "off",
    "typescript/no-misused-spread": "off",
    "typescript/no-non-null-assertion": "off",
    "typescript/no-unsafe-argument": "off",
    "typescript/no-unsafe-assignment": "off",
    "typescript/no-unsafe-member-access": "off",
    "typescript/no-unsafe-return": "off",
    "typescript/no-unsafe-type-assertion": "off",
    "typescript/use-unknown-in-catch-callback-variable": "off",
    "unicorn/consistent-function-scoping": "off",
    // Preserve the existing TypeScript rules and unused-parameter convention.
    "typescript/no-namespace": "error",
    "typescript/no-this-alias": "error",
    "no-unused-vars": ["error", {
      args: "after-used",
      argsIgnorePattern: "^_",
      varsIgnorePattern: "^_",
      fix: { imports: "safe-fix", variables: "off" },
    }],
  },
  overrides: [
    {
      files: ["frontend/**/*.{ts,tsx}"],
      // The browser build targets ES2020, which does not include String.prototype.replaceAll.
      rules: { "unicorn/prefer-string-replace-all": "off" },
    },
    {
      files: ["backend/src/server.ts", "backend/src/db/migrate.cli.ts"],
      // These CommonJS entry points cannot use top-level await.
      rules: { "unicorn/prefer-top-level-await": "off" },
    },
    { files: ["backend/**/*.ts"], env: { node: true, browser: false } },
    { files: ["frontend/src/**/*.{ts,tsx}"], env: { browser: true, node: false } },
    {
      files: ["frontend/**/*.{ts,tsx}"],
      // Array.prototype.at requires ES2022. The browser build targets ES2020.
      rules: { "unicorn/prefer-at": "off" },
    },
    {
      files: ["**/*.cjs"],
      env: { node: true, browser: false },
      rules: { "typescript/no-require-imports": "off" },
    },
    {
      files: ["**/*.{test,spec,integration,e2e}.{ts,tsx,mts,cts}", "**/__tests__/**/*.{ts,tsx,mts,cts}"],
      rules: { "typescript/no-explicit-any": "error" },
    },
  ],
});
