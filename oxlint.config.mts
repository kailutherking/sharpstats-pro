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
    "typescript/no-non-null-assertion": "off",
    "typescript/no-unsafe-type-assertion": "off",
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
      // Keep these small helpers beside the data transformation, fixture, or UI code that owns them.
      files: [
        "backend/src/middleware/cors.test.ts",
        "backend/src/providers/espnLive.ts",
        "backend/src/providers/espnStats.ts",
        "backend/src/providers/ncaaData.test.ts",
        "backend/src/services/gamesOfDay.service.ts",
        "backend/src/services/injuryImpact.service.ts",
        "backend/src/services/lineMovement.service.ts",
        "backend/src/services/liveGame.service.ts",
        "backend/src/services/ncaa.service.ts",
        "backend/src/services/odds.test.ts",
        "backend/src/services/oddsSignals.test.ts",
        "backend/src/services/rewards.service.ts",
        "backend/src/services/social/gamification.service.ts",
        "backend/src/services/social/maintenance.ts",
        "backend/src/services/social/social.test.ts",
        "backend/src/services/stats.service.ts",
        "backend/src/services/statsMetrics.ts",
        "frontend/src/components/economy/Economy.tsx",
        "frontend/src/components/gotd/ModelConfidenceCard.tsx",
        "frontend/src/components/live/LiveGameCard.tsx",
        "frontend/src/components/live/liveUi.tsx",
        "frontend/src/lib/statsFormat.ts",
      ],
      rules: { "unicorn/consistent-function-scoping": "off" },
    },
    {
      // These effects synchronize existing form, navigation, or stream state when their external inputs change.
      files: [
        "frontend/src/App.tsx",
        "frontend/src/components/MarketLab.tsx",
        "frontend/src/components/live/LivePlayerTracker.tsx",
        "frontend/src/components/odds/OddsSearch.tsx",
        "frontend/src/components/sim/BetSlip.tsx",
        "frontend/src/components/social/SocialSettings.tsx",
        "frontend/src/components/stats/PlayerProfileView.tsx",
        "frontend/src/components/stats/PlayerStatsTable.tsx",
        "frontend/src/components/stats/StatsSearch.tsx",
        "frontend/src/lib/useOddsStream.ts",
        "frontend/src/lib/useRealtime.ts",
        "frontend/src/pages/CommunityPage.tsx",
        "frontend/src/pages/LiveGamesPage.tsx",
        "frontend/src/pages/OddsPage.tsx",
      ],
      rules: { "react/set-state-in-effect": "off" },
    },
    {
      // These display paths read the current clock for live odds, game, or injury labels.
      files: [
        "frontend/src/App.tsx",
        "frontend/src/components/live/LivePlayerTracker.tsx",
        "frontend/src/components/odds/LineMovement.tsx",
        "frontend/src/pages/InjuryReportPage.tsx",
      ],
      rules: { "react/purity": "off" },
    },
    {
      // Unvalidated provider payloads and extensible social metadata narrow their fields at the point of use.
      files: [
        "backend/src/controllers/injury.controller.ts",
        "backend/src/providers/espnInjuries.ts",
        "backend/src/providers/espnLive.ts",
        "backend/src/providers/ncaaData.ts",
        "backend/src/services/social/feed.service.ts",
        "frontend/src/lib/socialTypes.ts",
      ],
      rules: { "quality/no-unsafe-dictionary-type": "off" },
    },
    {
      // These data boundaries hand untrusted payloads to a separate parser or schema.
      files: [
        "backend/src/middleware/asyncHandler.ts",
        "backend/src/providers/ncaaData.ts",
        "backend/src/providers/sportradar.ts",
        "backend/src/routes/social.routes.ts",
      ],
      rules: { "quality/no-unknown-returns": "off" },
    },
    {
      // Existing public return contracts and dynamically keyed tables intentionally declare a wider type.
      files: [
        "backend/src/controllers/gamesOfDay.controller.ts",
        "backend/src/providers/espnLive.ts",
        "backend/src/providers/ncaaData.test.ts",
        "backend/src/providers/ncaaData.ts",
        "backend/src/services/gamesOfDay.service.ts",
        "backend/src/services/odds.service.ts",
        "backend/src/services/oddsAggregator.service.ts",
        "backend/src/services/propResearch.service.ts",
        "backend/src/services/rewards.service.ts",
        "backend/src/services/simGrading.ts",
        "backend/src/services/social/gamification.service.ts",
        "backend/src/services/statsInsights.ts",
        "frontend/src/App.tsx",
        "frontend/src/components/live/LiveOddsPanel.tsx",
        "frontend/src/components/odds/LineMovement.tsx",
        "frontend/src/components/sim/BetSlip.tsx",
        "frontend/src/components/social/ActivityFeed.tsx",
        "frontend/src/components/social/NotificationCenter.tsx",
        "frontend/src/components/social/socialUi.tsx",
        "frontend/src/components/stats/StatsCharts.tsx",
        "frontend/src/lib/oddsFormat.ts",
        "frontend/src/lib/sse.ts",
        "frontend/src/lib/useOddsStream.ts",
      ],
      rules: { "quality/no-known-value-widening": "off" },
    },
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
