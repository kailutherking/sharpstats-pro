# Development guide

## Local setup

1. Install Node.js 22.18+ on the 22.x line, or Node.js 24+, and PostgreSQL 15+.
2. Copy `.env.example` to `.env`.
3. Create the database named by `DATABASE_URL`.
4. Run `npm ci`.
5. Run `npm run db:migrate --workspace backend` (baseline `schema.sql` plus pending migrations), then apply `backend/src/db/seed.sql`. The API also applies the schema and pending migrations during startup.
6. Run `npm run prisma:generate --workspace backend`.
7. Run `npm run dev`.

Run `npm run lint` for the same checks as CI. Oxlint runs first across the repository. ESLint then checks CommonJS files for legacy octal literals, which Oxlint's parser accepts in sloppy mode. Run `npm run lint:eslint` to check that fallback by itself.

There's no sign-in: the app opens on the dashboard, and each browser gets an anonymous profile on its first request (see `middleware/profile.ts` and `frontend/src/lib/device.ts`). To start over, use Reset Application Data in the profile menu, or clear the site's localStorage.

## Access from a phone on the LAN

Leave `VITE_API_URL` unset for local and LAN development. The frontend then calls the API on the same host it was opened from (`http://<that host>:4000/api`), so it works on `localhost` and on whatever LAN IP the router assigns. Pinning an IP in `frontend/.env.local` breaks sign-in as soon as the address changes. Start Vite with `npm run dev --workspace frontend -- --host 0.0.0.0 --port 5175` and open `http://<computer-LAN-IP>:5175` on the phone. The API's CORS allowlist ([`backend/src/middleware/cors.ts`](../backend/src/middleware/cors.ts)) accepts `http://localhost` and `http://127.0.0.1` on any port and the LAN origins on ports 5173, 5175 and 5177; add other origins to `CLIENT_ORIGIN` (comma-separated). Set `VITE_API_URL` only when the API is on a different host, as in production.

## Architecture

- Games of the Day: `services/gamesOfDay.service.ts` (slate selection, team matching, candidates, reasons, best bets, 15-minute cache), `services/projectionEngine.ts` (team strength, projections, slate calibration, market blend, prop projection) and `services/betRankingEngine.ts` (EV, edge, confidence, risk, stars); route `routes/gamesOfDay.routes.ts`, controller `controllers/gamesOfDay.controller.ts`; UI `pages/GamesOfDayPage.tsx` and `components/gotd/`. The engines are pure and unit-tested; tune `LEAGUE_PARAMS` (home advantage, shrinkage, sigmas, model weight) there.
- Simulated bankroll economy: `backend/src/services/rewards.service.ts` holds the reward rules, daily caps and missions (`REWARD_RULES`, `MISSIONS`). Rewards are recorded server-side by the research routes (`rewardOn(...)` middleware or `track(...)` in controllers) after a successful response, in a transaction holding a per-user advisory lock, into `bankroll_rewards` (unique per user, kind, day and item). The balance is `starting_bankroll ($500) + SUM(bets.profit_loss) + SUM(bankroll_rewards.amount)` (`syncBankroll` in `services/bets.ts`). Analytics read the `counted_bets` view, which leaves out cancelled simulated wagers. To add a rewarded activity, add a `RewardKind` and rule, then call `rewardOn` on the route that serves the data.
- React Query owns cached remote data; Zustand holds the bet slip and cross-page navigation targets. Pages are real paths (`/overview`, `/bets`, …); the frontend's nginx and `vercel.json` fall back to `index.html`.
- The Express API validates JSON at the boundary with Zod. There are no accounts: `requireProfile` resolves (or creates) the anonymous profile for the `X-SharpStats-Device` header and sets `req.user`; only a SHA-256 hash of the device ID is stored (`users.device_hash`).
- Prisma 7 models the relational schema and manages user/refresh-token workflows through the PostgreSQL driver adapter. PostgreSQL parameterized SQL remains in high-volume analytical aggregates and atomic bet/bankroll transactions.
- `backend/prisma.config.ts` loads the database URL for Prisma CLI commands; the generated client lives in `backend/src/generated/prisma`.
- `backend/src/db/schema.sql` is the idempotent baseline schema. New database changes go in numbered migrations under `backend/src/db/migrations/` (`NNN_description.sql`). They are applied once, in order, inside a transaction, recorded in `schema_migrations` with a checksum, and guarded by an advisory lock. Never edit an applied migration; add a new one. Keep `backend/prisma/schema.prisma` aligned with both.
- Odds platform: providers in `backend/src/providers/theOddsApi.ts` (multi-book, quota-aware, rejects unsupported markets once) and `providers/espnOdds.ts` (keyless DraftKings fallback). The book and market registry is `services/oddsCatalog.ts`; to add a sportsbook, append a `BookDef` or set `ODDS_EXTRA_BOOKS="key|Name|kind"`. Pricing math lives in `services/evCalculator.service.ts`, grouping/no-vig/arbitrage in `services/oddsAggregator.service.ts`, movement/steam in `services/lineMovement.service.ts`, arbitrage history in `services/arbitrage.service.ts`, alerts in `services/oddsAlerts.service.ts`, prop hit rates in `services/propResearch.service.ts`, the SSE hub in `services/oddsStream.ts`, and orchestration, scheduler and caching in `services/odds.service.ts`. Routes: `routes/odds.routes.ts` and `controllers/odds.controller.ts`. UI: `frontend/src/pages/OddsPage.tsx` and `frontend/src/components/odds/`.
- Stats research center: `backend/src/providers/espnStats.ts` (ESPN/MLB Stats API adapters and normalizers), `services/statsMetrics.ts` (per-league stat, leader, prop and team-metric definitions), `services/statsInsights.ts` (hit rates, splits and insight engine; pure and unit-tested), `services/statsCache.ts` (memory plus `stats_cache` table, stale fallback), and `services/stats.service.ts` (league datasets, form windows, profiles, favorites, 15-minute scheduler). Routes are in `routes/stats.routes.ts` and `controllers/stats.controller.ts`; the UI is `frontend/src/pages/StatsPage.tsx` and `frontend/src/components/stats/`. To add a stat, add a `MetricDef` in `statsMetrics.ts` and reference it from a group's `columns` or `leaders`.
- Provider keys are server-side only. There is no sample data: every figure is provider data or the profile's own activity.

## Verification

```sh
npm run prisma:generate --workspace backend
npm test
npm run typecheck
npm run build
npm audit --audit-level=high
```

Tests cover calculation services, API health, device-profile and rate-limit boundaries, and a React component. Add regression tests for new routes and result calculations.

## Feature release checklist

1. Add implementation and tests.
2. Update `CHANGELOG.md` and the relevant README/API docs.
3. Update root and workspace package versions using SemVer.
4. Add a dated entry to `RELEASE_NOTES.md`.
5. Run test, typecheck, build, and dependency audit.
6. Use a suggested commit title such as `feat(market): add multi-book EV scanner`.
