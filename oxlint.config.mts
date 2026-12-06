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
    "quality/no-known-value-widening": "off",
    "quality/no-unknown-returns": "off",
    "quality/no-unsafe-dictionary-type": "off",
    "react/purity": "off",
    "react/set-state-in-effect": "off",
    "typescript/no-non-null-assertion": "off",
    "typescript/no-unsafe-type-assertion": "off",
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
      // These pipelines retain separate selection and projection stages, including type-narrowing filters.
      files: [
        "backend/src/providers/theOddsApi.ts",
        "backend/src/services/injury.service.ts",
        "backend/src/services/injuryImpact.service.ts",
        "backend/src/services/liveGame.service.ts",
        "backend/src/services/ncaaTrends.ts",
        "backend/src/services/odds.service.ts",
        "backend/src/services/projectionEngine.ts",
        "backend/src/services/propResearch.service.ts",
        "backend/src/services/simBetting.service.ts",
        "backend/src/services/social/realtime.service.ts",
        "backend/src/services/stats.service.ts",
        "backend/src/services/statsInsights.ts",
        "backend/src/services/statsMetrics.ts",
        "frontend/src/components/sim/BetSlip.tsx",
        "frontend/src/components/social/PickCard.tsx",
      ],
      rules: { "quality/no-array-filter-map": "off" },
    },
    {
      // Keep existing startup, provider fallback, and request-error diagnostics.
      files: [
        "backend/src/controllers/injury.controller.ts",
        "backend/src/controllers/liveGame.controller.ts",
        "backend/src/controllers/stats.controller.ts",
        "backend/src/providers/espnStats.ts",
        "backend/src/routes/ncaa.routes.ts",
        "backend/src/services/arbitrage.service.ts",
        "backend/src/services/evCalculator.service.ts",
        "backend/src/services/lineMovement.service.ts",
        "backend/src/services/liveGame.service.ts",
        "backend/src/services/odds.service.ts",
        "backend/src/services/oddsAlerts.service.ts",
        "backend/src/services/social/alertFanout.service.ts",
        "backend/src/services/social/feed.service.ts",
        "backend/src/services/social/gamification.service.ts",
        "backend/src/services/social/liveBetTracker.service.ts",
        "backend/src/services/social/notification.service.ts",
        "backend/src/services/social/pick.service.ts",
        "backend/src/services/statsCache.ts",
      ],
      rules: { "no-console": ["error", { allow: ["warn"] }] },
    },
    {
      // Keep existing startup, provider fallback, and request-error diagnostics.
      files: [
        "backend/src/services/injury.service.ts",
        "backend/src/services/ncaa.service.ts",
        "backend/src/services/simBetting.service.ts",
        "backend/src/services/stats.service.ts",
      ],
      rules: { "no-console": ["error", { allow: ["info", "warn"] }] },
    },
    {
      // Keep existing startup, provider fallback, and request-error diagnostics.
      files: [
        "backend/src/server.ts",
      ],
      rules: { "no-console": ["error", { allow: ["error", "info", "log"] }] },
    },
    {
      // Keep existing startup, provider fallback, and request-error diagnostics.
      files: [
        "backend/src/db/migrate.cli.ts",
      ],
      rules: { "no-console": ["error", { allow: ["error", "info"] }] },
    },
    {
      // Keep existing startup, provider fallback, and request-error diagnostics.
      files: [
        "backend/src/db/pool.ts",
        "backend/src/middleware/errors.ts",
        "backend/src/services/gamesOfDay.service.ts",
        "backend/src/services/rewards.service.ts",
        "frontend/src/lib/api.ts",
      ],
      rules: { "no-console": ["error", { allow: ["error"] }] },
    },
    {
      files: ["backend/src/server.ts", "backend/src/db/migrate.cli.ts"],
      // These CommonJS entry points cannot use top-level await.
      rules: { "unicorn/prefer-top-level-await": "off" },
    },
    { files: ["backend/**/*.ts"], env: { node: true, browser: false } },
    { files: ["frontend/src/**/*.{ts,tsx}"], env: { browser: true, node: false } },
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
