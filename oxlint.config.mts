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
    "eqeqeq": "off",
    "import/consistent-type-specifier-style": "off",
    "no-console": "off",
    "no-promise-executor-return": "off",
    "oxc/no-accumulating-spread": "off",
    "quality/no-array-filter-map": "off",
    "quality/no-conditional-empty-object-spread": "off",
    "quality/no-known-value-widening": "off",
    "quality/no-unknown-returns": "off",
    "quality/no-unsafe-dictionary-type": "off",
    "react/button-has-type": "off",
    "react/immutability": "off",
    "react/no-unescaped-entities": "off",
    "react/purity": "off",
    "react/refs": "off",
    "react/set-state-in-effect": "off",
    "typescript/consistent-type-imports": "off",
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
    "unicorn/no-useless-spread": "off",
    "unicorn/prefer-array-flat-map": "off",
    "unicorn/prefer-set-has": "off",
    "unicorn/prefer-string-replace-all": "off",
    "unicorn/prefer-top-level-await": "off",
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
