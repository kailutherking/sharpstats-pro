# Development log

One entry per completed task, newest first. Commit hashes refer to the feature branch commit; see `git log` for merges.

## 2027-01-01 — Free marketplace launch gates (3.6.0, unreleased)

- **Feature:** Premium Picks as Coming Soon, sign-up gated on password recovery
- **Description:** A production audit found no email settings on Railway and no database backups, so a deploy would have opened sign-up with no way to reset a password. Sign-up now stays closed until email is configured. `PREMIUM_PICKS_ENABLED` is checked in the services, so premium publishing, applications, plans, grants, payout accounts and checkout are refused whatever the payment settings say. Added the notify list, a password-change email, community rules, operator policy links and frontend security headers.
- **Files changed:** New: `backend/src/services/marketplace/launch.ts`, migration and rollback `010_premium_interest`, `frontend/src/components/market/PremiumComingSoon.tsx`. Modified: account, picks, creators and payments services, `creators.routes.ts`, `server.ts`, `App.tsx`, Picks, Studio and Account pages, `vercel.json`, docs and `.env.example`.
- **Commit hash:** see the `feat(launch)` commit on `feature/creator-marketplace`
- **Version:** 3.6.0 (unreleased, so no separate bump)

## 2026-12-31 — Creator marketplace (3.6.0)

- **Feature:** Optional accounts, free and premium picks, creator subscriptions, Creator Studio, administration
- **Description:** Extended the existing Community, pick and notification services instead of adding parallel ones. The paywall is one SQL rule applied where posts are read, so every route that returns a pick shares it. Paid access is written only from signed Stripe events. Payments stay off by default because Stripe's position on paid picks is unresolved. Verified with database-backed tests using a stand-in Stripe client and signed webhooks, a migration rollback that restored an identical schema, and a browser run covering sign-up, publishing, locked picks, share cards, studio and admin. No request was made to the real Stripe API.
- **Files changed:** New: `backend/src/db/migrations/009_creator_marketplace.sql`, `backend/src/db/rollback/`, `backend/src/db/admin.cli.ts`, `backend/src/services/marketplace/`, `backend/src/routes/{account,picks,creators,payments,admin}.routes.ts`, `frontend/src/components/market/`, five page files and supporting libraries in `frontend/src`, `docs/{CREATOR_MARKETPLACE,PAYMENTS_AND_COMPLIANCE}.md`. Modified: the social services, profile middleware, `App.tsx`, Community and Settings pages, reference docs, `.env.example` and package files.
- **Commit hash:** see the commits on `feature/creator-marketplace`
- **Version:** 3.6.0

## 2026-12-08 — Merge lucide-react 1.87 (3.5.1)

- **Feature:** Dependency update from Dependabot (#37)
- **Description:** Remote `develop` gained `lucide-react` 0.469.0 → 1.87.0 after the 3.5.0 push. Merged into local `develop` before pushing; lint, typecheck (all icon imports resolve), 287 tests, build and the docs checker pass.
- **Files changed:** `frontend/package.json`, `package-lock.json`, CHANGELOG, RELEASE_NOTES, DEVLOG.
- **Commit hash:** bd24e69 (Dependabot), merged into `develop`
- **Version:** 3.5.1

## 2026-12-08 — Agent CLI database error (3.5.1)

- **Feature:** Readable failure from `npm run agent -- performance`
- **Description:** The post-deploy production check of 3.5.0 passed: the audit found 0 defects in 362 selections, and validation was rechecked 21 seconds before the check against prices 83 minutes old. The performance report failed with a blank line, because `pg` reports a refused connection as an AggregateError with an empty message and the CLI printed `error.message`. The CLI now uses `describeError`, the performance command names `DATABASE_URL` in its error, and `describeError` no longer repeats a cause the message already contains. Verified with a new test and a run against an unreachable database.
- **Files changed:** Modified: `backend/src/agents/{cli,healthCheck}.ts`, `backend/src/agents/agents.test.ts`, `docs/SIGNAL_AGENTS.md`, CHANGELOG, RELEASE_NOTES, DEVLOG, the three `package.json` files and `package-lock.json`.
- **Commit hash:** see the `fix(agents): explain database failures` commit on `fix/agent-cli-error`
- **Version:** 3.5.1

## 2026-12-08 — Release 3.5.0 and production check

- **Feature:** Release 3.5.0 to production
- **Description:** Merged Dependabot's `concurrently` 9.2.5 → 10.1.0 (#36) from remote `develop`, then merged `develop` into `main` as the 3.5.0 release (05251d3). Railway deployed it on 2026-12-08 at 04:22 UTC, and the API served 3.5.0 about 105 seconds after the push. Production check: the audit found 0 defects in 362 selections across NBA, NFL, NHL and NCAAB (MLB had none). Every +EV candidate was rejected for freshness because prices were 83 to 518 minutes old, and validation had been rechecked 21 seconds earlier. Health passed for the backend, all five league provider statuses, CORS and the frontend. The performance report was not run: it needs production's `DATABASE_URL`.
- **Files changed:** `package.json`, `package-lock.json` (from #36); release merge only.
- **Commit hash:** 05251d3 (release merge on `main`)
- **Version:** 3.5.0

## 2026-12-07 — Live signal recheck (3.5.0, unreleased)

- **Feature:** Fix stale Steam and Positive EV badges between refreshes
- **Description:** The production audit (3.4.1 data) showed that validation ran once per refresh while credit pacing spaces refreshes hours apart, so badges outlived their freshness limit. Three fixes: `compute()` now also expires its cache after `SIGNAL_RECHECK_SECONDS` (default 60, no provider call); freshness uses each price's real receive time (`BookPrice.observedAt`) instead of a "last seen" that defaulted to now; and each move records the gap between the snapshots it was seen across, so steam with a gap wider than the window is `unverified`. Verified with a new end-to-end test (restore an NHL board, then 20 minutes later the tier is withdrawn by `freshness`), three classifier gap tests, the full suite, lint, typecheck and build.
- **Files changed:** New: `backend/src/services/oddsRecheck.test.ts`. Modified: `backend/src/services/{odds,oddsAggregator,lineMovement}.service.ts`, `backend/src/services/signals/{steamClassifier,signalValidator}.ts`, `backend/src/services/{odds,oddsSignals}.test.ts`, `backend/src/services/signals/signals.test.ts`, `frontend/src/lib/oddsTypes.ts`, `frontend/src/components/odds/SignalExplainer.tsx`, `.env.example`, `docs/{CONFIGURATION,LEARN,SIGNAL_AGENTS}.md`, `docs/urls.txt`, CHANGELOG, RELEASE_NOTES, DEVLOG.
- **Commit hash:** see the `fix(signals): recheck signals between refreshes` commit on `fix/live-signal-recheck`
- **Version:** 3.5.0 (unreleased, so no separate bump)

## 2026-12-07 — Agent CLI device header (3.5.0, unreleased)

- **Feature:** Fix for `npm run agent` against a real API
- **Description:** The first production run returned HTTP 400 on every `/api` route: the API requires `X-SharpStats-Device`, and the CLI tests used fake responses. The CLI now sends a stable agent device ID (`AGENT_DEVICE_ID`, or one generated once into the gitignored `backend/.agent-device-id`, mode 600). Verified against production (3.4.1): health passes for the backend, all five provider statuses, CORS and the frontend. The audit read 588 selections.
- **Files changed:** New: `backend/src/agents/deviceId.ts`. Modified: `backend/src/agents/{cli,healthCheck}.ts`, `backend/src/agents/agents.test.ts`, `.gitignore`, `.env.example`, `docs/CONFIGURATION.md`, `docs/urls.txt`, CHANGELOG, DEVLOG.
- **Commit hash:** see the `fix(agents): send the device header` commit on `fix/agent-device-header`
- **Version:** 3.5.0 (unreleased, so no separate bump)

## 2026-12-07 — Steam and Positive EV agent team (3.5.0)

- **Feature:** Signal agent team, steam classifier, signal validation gate, explainable badges, agent CLI
- **Description:** Added nine Claude Code subagents and a `/signal-ops` coordinator skill for Steam and Positive EV. Steam is now classified from per-book net moves (cents, direction, window, injury news, game-wide re-pricing), and only `steam` can show a badge. Every Positive EV and Steam badge passes a validation gate whose per-check results ship on each selection. The EV scanner, history and alerts use only validated prices. STEAM and +EV badges open evidence dialogs. `npm run agent` provides read-only health, board audit and closing-line-value commands. Verified with 27 new backend tests (classifier, validator, Over 15.5 versus 17.5, EV formula, agents), 3 frontend tests, the full suite, lint, typecheck, build, the docs checker and a local CLI run.
- **Files changed:** New: `.claude/agents/*.md` (9), `.claude/skills/signal-ops/SKILL.md`, `backend/src/services/signals/{steamClassifier,signalValidator,injuryNews}.ts`, `backend/src/services/signals/signals.test.ts`, `backend/src/agents/{cli,healthCheck,signalAudit,signalPerformance}.ts`, `backend/src/agents/agents.test.ts`, `frontend/src/components/odds/SignalExplainer.tsx`, `frontend/src/components/odds/SignalExplainer.test.tsx`, `docs/SIGNAL_AGENTS.md`. Modified: `oddsAggregator.service.ts`, `lineMovement.service.ts`, `odds.service.ts`, `oddsAlerts.service.ts`, `injury.service.ts`, `propResearch.service.ts`, `odds.test.ts`, `oddsSignals.test.ts`, `OddsUi.tsx`, `MarketBoard.tsx`, `Scanners.tsx`, `PropResearch.tsx`, `LineMovement.tsx`, `oddsTypes.ts`, `lucideMock.tsx`, `oxlint.config.mts`, `.env.example`, `README.md`, `docs/{API,CONFIGURATION,LEARN}.md`, `docs/urls.txt`, `frontend/scripts/build-docs.mjs`, CHANGELOG, RELEASE_NOTES, the three `package.json` files and `package-lock.json`.
- **Commit hash:** see the `feat(signals): Steam and Positive EV agent team` commit on `feature/signal-agents`
- **Version:** 3.5.0

## 2026-12-06 — Restore the odds board at startup (3.4.1)

- **Feature:** Odds board restore after restart
- **Description:** Production check after 3.4.0: NHL and MLB came from the official feeds, but NBA live games returned 502. Diagnostics showed every league with 0 games after the restart and the next paced refresh about 9 hours away (468 credits left). `getBoard` buys a first refresh, but `oddsSnapshot` (used by Live games) doesn't, so the odds-schedule fallback had nothing until someone opened an odds page. Added `restoreBoards()`, called from `restoreRefreshState()`, which rebuilds each league's featured slice from the lines seen in its last refresh. Verified with a test that restores a board and makes no provider call.
- **Files changed:** New: `backend/src/services/oddsRestore.test.ts`. Modified: `backend/src/services/odds.service.ts`, CHANGELOG, RELEASE_NOTES, DEVLOG, package files.
- **Commit hash:** see the `fix(odds)` commit on `fix/restore-odds-board-3.4.1`
- **Version:** 3.4.1

## 2026-12-06 — Official MLB and NHL feeds (3.4.0)

- **Feature:** MLB Stats API and NHL web API as ESPN's backup for scores, grading and the MLB injured list
- **Description:** Added `providers/officialScores.ts` (MLB schedule with linescore; NHL score feed plus schedule for city names), normalized to `ProviderLiveGame`, with `liveScoreboard()` and `scoreboardForDate()` trying ESPN first. Live games, Games of the Day results and wager grading use them. Grading now name-matches when a stored ESPN event id isn't on the board. Added `providers/mlbInjuries.ts` (40-man roster IL codes plus the injury from IL transactions, last-sentence parse), mapped to ESPN ids by name and cached as `injuries:mlb:official`, never synced to `injuries`. Verified the parsers against real feeds (NHL 2026-12-05 finals, an 11-inning MLB game on 2026-09-15, today's NHL slate, Aug 1–5 IL transactions). Live games are a fallback rather than the primary source because game detail pages use ESPN ids.
- **Files changed:** New: `backend/src/providers/officialScores.ts`, `backend/src/providers/mlbInjuries.ts`, `backend/src/providers/officialScores.test.ts`. Modified: `backend/src/services/liveGame.service.ts`, `backend/src/services/injury.service.ts`, `backend/src/services/simBetting.service.ts`, `backend/src/services/gamesOfDay.service.ts`, `backend/src/services/providerFallback.test.ts`, `oxlint.config.mts`, `docs/API.md`, `docs/CONFIGURATION.md`, CHANGELOG, RELEASE_NOTES, DEVLOG, package files.
- **Commit hash:** see the `feat(providers)` commit on `feature/official-mlb-nhl-feeds`
- **Version:** 3.4.0

## 2026-12-06 — Fallbacks for ESPN outages (3.3.2)

- **Feature:** Saved-data and odds-feed fallbacks for Injury report and Live games
- **Description:** After the redeploy that added `ODDS_API_KEY`, ESPN again answered 403 to every request from Railway. Stats kept working (its `stats_cache` is persisted), but `/api/live-games` and `/api/injuries` returned 502 because their caches were memory-only and empty after the restart. Injuries: persisted the cache and added `savedLeague()`, which rebuilds the report from the `injuries` table and recomputes impact. Live games: added `scheduleFromOdds()`, which builds score-free games from the odds snapshot (no extra credits) with a `notice`, and skips writing those to the `games` table. The frontend shows the notice, disables detail links for those cards, and shows server messages on 502/503. Tests simulate ESPN 403s with and without saved data.
- **Files changed:** New: `backend/src/services/providerFallback.test.ts`. Modified: `backend/src/services/injury.service.ts`, `backend/src/services/liveGame.service.ts`, `frontend/src/lib/api.ts`, `frontend/src/lib/liveTypes.ts`, `frontend/src/pages/LiveGamesPage.tsx`, `frontend/src/components/live/LiveGameCard.tsx`, `frontend/src/components/live/LiveGameCard.test.tsx`, `docs/API.md`, CHANGELOG, RELEASE_NOTES, DEVLOG, package files.
- **Commit hash:** see the `fix(providers)` commit on `fix/espn-outage-fallbacks-3.3.2`
- **Version:** 3.3.2

## 2026-12-06 — Production audit (3.3.1)

- **Feature:** Production audit of Railway, Vercel, CI and the odds pipeline
- **Description:** Lint, typecheck, 235 tests, build and `npm audit` (0 vulnerabilities) pass; develop CI and CodeQL are green. Probed every production API route with a device header: core routes return 200, but `/api/live-games` and `/api/injuries` return 502 and the NBA odds board is empty. Railway logs show every ESPN call (odds, live, injuries, stats) failing with 403 since at least 2026-12-02. The same requests and headers return 200 from a dev machine, so ESPN is blocking Railway's network. `ODDS_API_KEY` is not set on Railway, so there's no fallback. Added a 403 note to the odds status and a matching Make A Bet message. Added `VITE_API_URL` for Vercel Preview (previews were calling `:4000` on their own host). Included the LA/Los Angeles team-matching fix for grading. Split vendor chunks (app chunk 874 kB → 211 kB). Production main still runs pre-3.3.0 code: `/api/odds/diagnostics` returns 404 there.
- **Files changed:** `backend/src/services/odds.service.ts`, `backend/src/services/oddsFallback.test.ts`, `backend/src/services/simGrading.ts`, `backend/src/services/simGrading.test.ts`, `frontend/src/lib/oddsFeed.ts`, `frontend/src/lib/oddsFeed.test.tsx`, `frontend/vite.config.ts`, CHANGELOG, RELEASE_NOTES, DEVLOG, package files.
- **Commit hash:** see the `fix(audit)` commit on `fix/production-audit-3.3.1`
- **Version:** 3.3.1

## 2026-12-06 — Odds feed visibility, Odds API fallback and diagnostics (3.3.0)

- **Feature:** Make A Bet empty states, ESPN fallback on Odds API failure, odds feed diagnostics
- **Description:** Make A Bet showed the `ODDS_API_KEY is empty` warning plus "No NBA lines right now". Traced the pipeline (ESPN/The Odds API → normalize → in-memory per-sport cache → aggregate → `/api/odds` → React Query). Locally in keyless mode, every stage works: NBA had 13 games and 54 priced DraftKings sides from ESPN. With ESPN unreachable, the API returned 200 with `lastError: "fetch failed"`, zero games and the key warning. The page ignored `lastError`, so an outage looked like an empty league, which matches the production symptom. Added `feedState()`/`limitedFeedNotice()` (frontend) to tell apart error, never connected, connecting, unpriced and empty, and to keep env-var text away from bettors. Added an ESPN fallback when The Odds API fails with no prices from the last 15 minutes (`SportState.fallback` → `status.warning`). ESPN network errors are now readable. Added `GET /api/odds/diagnostics` and the Odds screen Diagnostics tab. Probed `/api/odds`, `/live`, `/status`, `/sportsbooks`, `/diagnostics` and `/stream` in-process with real ESPN calls and a stubbed DB, both healthy and with ESPN unreachable. Production (Railway) wasn't reachable from the dev machine, so the live feed there is unverified.
- **Files changed:** New: `backend/src/services/oddsFallback.test.ts`, `frontend/src/lib/oddsFeed.ts`, `frontend/src/lib/oddsFeed.test.tsx`, `frontend/src/components/odds/OddsDiagnostics.tsx`. Modified: `backend/src/services/odds.service.ts`, `backend/src/providers/espnOdds.ts`, `backend/src/controllers/odds.controller.ts`, `backend/src/routes/odds.routes.ts`, `frontend/src/pages/MakeABetPage.tsx`, `frontend/src/pages/OddsPage.tsx`, `frontend/src/lib/api.ts`, `frontend/src/lib/oddsTypes.ts`, README, `docs/API.md`, `docs/DEPLOYMENT.md`, CHANGELOG, RELEASE_NOTES, package files.
- **Commit hash:** 7118e6c
- **Version:** 3.3.0

## 2026-12-05 — Dependency audit fix (3.2.3)

- **Feature:** Clear the high/critical `npm audit` findings blocking CI
- **Description:** `cross-spawn` 7.0.6 → 7.1.2 (critical, Windows command injection; via eslint, jest/execa, concurrently, prisma) and `ws` 8.22.1 → 8.23.1 (high, pong-flood DoS; via jest-environment-jsdom → jsdom@20). Both are dev and test tools that don't ship in production. `npm update` and `npm audit fix` wouldn't move `ws` (npm treated jsdom's locked edge as satisfied, and `audit fix` also pulled in unrelated typescript-eslint bumps), so the `ws` lock entry was set to 8.23.1 with the registry integrity hash and pinned with root `overrides.ws`. Verified with `npm ci`, `npm ls`, `npm audit --audit-level=high` (0 high/critical), lint, typecheck, backend 200/200 and frontend 17/17 tests, and both builds. 25 moderate advisories (minimatch/glob in jest 29) remain and need a jest major.
- **Files changed:** `package.json` (overrides), `package-lock.json`, `backend/package.json`, `frontend/package.json`, CHANGELOG, RELEASE_NOTES.
- **Commit hash:** 621b537
- **Version:** 3.2.3

## 2026-12-05 — CORS for Vercel preview deployments (3.2.2)

- **Feature:** Dynamic CORS allowlist (production, localhost, Vercel previews)
- **Description:** Vercel deployments failed CORS because every deployment has a new URL and the API allowed only the fixed origins in `CLIENT_ORIGIN`. Moved CORS to `middleware/cors.ts` with `isAllowedOrigin()`: no Origin header → allow; `CLIENT_ORIGIN` entries (comma-separated, case and trailing-slash insensitive); `http://localhost`, `127.0.0.1` and `[::1]` on any port; the LAN dev origins; and this project's Vercel URLs (`https://sharpstats.vercel.app`, `https://sharpstats-*-sharpstats.vercel.app`), scoped by `CORS_VERCEL_PROJECT` / `CORS_VERCEL_TEAM` rather than a bare `.vercel.app` suffix, so other Vercel sites stay blocked. Disallowed origins get a 403. Preflights are cached for 10 minutes. Added 44 tests covering origin matching and the response headers.
- **Files changed:** New: `backend/src/middleware/cors.ts`, `backend/src/middleware/cors.test.ts`. Modified: `backend/src/app.ts`, `backend/src/middleware/errors.ts`, `.env.example`, README, `docs/DEPLOYMENT.md`, `docs/DEVELOPMENT.md`, CHANGELOG, RELEASE_NOTES, package files.
- **Commit hash:** cd80a8b
- **Version:** 3.2.2

## 2026-11-29 — Remove "practice" positioning (3.2.1)

- **Feature:** Copy and positioning: research and analytics platform, not "practice betting"
- **Description:** Removed all user-facing "practice" wording (dashboard, sidebar, Make A Bet, Research hub, Bankroll, Analytics, bet slip, wagers panel, settings, reset dialogs, Help center, footer) and the related "simulated"/"simulation" labels (analytics eyebrow and loading text, live-game bets panel, market board tooltip, Games of the Day note), backend messages (insufficient-bankroll problem, settle error, graded-bet notes) and current docs (README, API, GAMIFICATION). Renamed the `/api/bankroll` `simulation` field to `overview` (unused by the frontend). Kept NFL injury practice-participation data and internal identifiers. Verified by scanning the rendered text of all 15 pages, the bet slip and the Help center in headless Chrome: no matches, no errors.
- **Files changed:** frontend `App.tsx`, `pages/{MakeABetPage,ResearchPage,GamesOfDayPage}.tsx`, `components/sim/{BetSlip,BetSlip.test,SimWagers,SimAnalytics}.tsx`, `components/economy/Economy.tsx`, `components/social/SocialSettings.tsx`, `components/live/LiveGameChat.tsx`, `components/odds/MarketBoard.tsx`; backend `services/simBetting.service.ts`, `routes/bankroll.ts`, `services/rewards.service.ts`, `services/social/gamification.service.ts`; README, `docs/API.md`, `docs/GAMIFICATION.md`, CHANGELOG, RELEASE_NOTES, package files.
- **Commit hash:** 020368a
- **Version:** 3.2.1

## 2026-11-29 — Research progression: premium gamification (3.2.0)

- **Feature:** Gamification reworked into a research progression system (kept, not removed)
- **Description:** Audited every gamification surface (docs/GAMIFICATION.md, with benchmarks against Duolingo, Strava, Chess.com, Robinhood/Coinbase, DraftKings Dynasty, Yahoo Fantasy, PrizePicks). Unified the research economy with Community XP: research actions, objectives, sessions and research days earn XP; ranks renamed Scout → Master Analyst; ten research badges (migration 008). Six daily research objectives plus session bonus; new credited actions line_movement, book_compare, team_research hooked to the Odds and Stats routes; the streak now counts research days (`recordResearchDay`, called inside the credit transaction) with milestone credits and notifications, and no longer moves on app opens. Renamed vocabulary across the app (Research Bankroll, research credits, objectives, research log, practice bets). New dashboard progress column and Research hub (level, streak week row, session, badges with progress, credit schedule, log); richer toasts. Verified live on a fresh profile (4 actions → 3 objectives, $150 credits, 68 XP = 8+30+5+25, First Session badge, streak 1) and in headless Chrome (copy, toasts, hub, bankroll, slip, mobile).
- **Files changed:** New: `docs/GAMIFICATION.md`, `backend/src/db/migrations/008_research_progression.sql`. Modified: `services/rewards.service.ts`, `services/social/gamification.service.ts`, `services/social/profile.service.ts`, `routes/social.routes.ts`, `routes/odds.routes.ts`, `routes/stats.routes.ts`, `routes/injury.routes.ts`, tests (`rewards.test.ts`, `social.test.ts`, `BetSlip.test.tsx`); frontend `components/economy/Economy.tsx`, `pages/ResearchPage.tsx`, `App.tsx`, `lib/rewardTypes.ts`, `components/social/` (socialUi, AchievementsPanel, NotificationCenter, SocialSettings), `components/sim/` (BetSlip, SimWagers, SimAnalytics), `pages/MakeABetPage.tsx`, `pages/LiveGamesPage.tsx`; README, API docs, CHANGELOG, RELEASE_NOTES, package files.
- **Commit hash:** bc73568
- **Version:** 3.2.0

## 2026-11-27 — Frontend image build fix (3.1.2)

- **Feature:** Release pipeline fix
- **Description:** 3.1.1's audit passed, but the Production images job failed building the frontend image. Reproduced the Docker build outside Docker (frontend files only, fresh `npm install`, `npm run build`): `Array.prototype.at` in `MakeABetPage.tsx` isn't in the frontend's ES2020 lib and only passed in the monorepo through the root's `@types/node`. Replaced with `slice(-1)[0]`; the isolated build, lint, typecheck, 167 tests, build and high-level audit pass.
- **Files changed:** `frontend/src/pages/MakeABetPage.tsx`, CHANGELOG, RELEASE_NOTES, DEVLOG, the three `package.json` files.
- **Commit hash:** a70aa91
- **Version:** 3.1.2

## 2026-11-27 — Dependency audit fix and first production release since 1.7.0 (3.1.1)

- **Feature:** Security patch; release pipeline unblocked
- **Description:** Released 3.1.0 to `main` (tag `v3.1.0`); its Release and Deploy workflows failed at the CI dependency audit on a new high-severity advisory in `effect` (GHSA-7589-6fvf-x4pw) pulled in by `prisma` → `@prisma/config` (pinned 3.20.0). Added an npm override to `effect` 3.22.5 (keeps Prisma 7; npm's suggested fix downgraded to Prisma 6), re-resolved the lockfile with `npm update effect`, verified `npm audit --audit-level=high` passes, `prisma generate`, `npm ci`, lint, typecheck, 167 tests and the build. Released as 3.1.1.
- **Files changed:** `package.json`, `package-lock.json`, `backend/package.json`, `frontend/package.json`, CHANGELOG, RELEASE_NOTES, DEVLOG.
- **Commit hash:** 83c1dfe
- **Version:** 3.1.1

## 2026-11-27 — Games of the Day and Best Bet engine (3.1.0)

- **Feature:** Games of the Day for NBA, NFL, MLB, NHL and NCAAB: Game of the Day per league plus best overall, underdog, prop, total and same game parlay; dashboard widget
- **Description:** `projectionEngine.ts` (team strength from ESPN scoring margin with shrinkage, last-10 form, venue split, back-to-backs from yesterday's scoreboard, injury impact at 60%; normal margin/total model; per-slate calibration to market spreads and totals; log-odds blend with the no-vig price capped at weight × 0.6; prop projections from game logs). `betRankingEngine.ts` (EV, edge, confidence, risk, Elite–Pass stars; negative EV is a Pass; model–market gaps > 0.8 log-odds capped at Solid). `gamesOfDay.service.ts` picks the first US Eastern day with 3+ games, matches odds teams to ESPN teams, ranks candidates, builds data-driven reasons and per-book comparisons, caches 15 minutes (2 while odds load), loads empty boards on page view only, and loads props for the Game of the Day on manual refresh. Iterated calibration against live boards: removed false "Elite" longshots (raw model 40% vs market 19%), stopped injury double-counting, dropped margin bonuses on moneylines, and added slate calibration after finding a systematic underdog bias. Verified live on NBA (5 games), NFL (10), NHL (13) and NCAAB (54) boards and in headless Chrome (cards, filters, Add to slip, model inputs, widget, mobile); MLB correctly empty (offseason). Live prop loading was refused by The Odds API ("Requests are too frequent") during testing.
- **Files changed:** 29. New: `backend/src/services/projectionEngine.ts`, `betRankingEngine.ts`, `gamesOfDay.service.ts` and their tests, `controllers/gamesOfDay.controller.ts`, `routes/gamesOfDay.routes.ts`; frontend `pages/GamesOfDayPage.tsx`, `components/gotd/{GameOfDayCard,BestBetCard,BestPropCard,SportsbookComparisonCard,ModelConfidenceCard,gotdUi}.tsx`, `lib/gotdTypes.ts`. Modified: `app.ts`, `App.tsx`, `lib/api.ts`, `pages/ResearchPage.tsx`, README, API and development docs, CHANGELOG, RELEASE_NOTES, package files.
- **Commit hash:** 5d7b349
- **Version:** 3.1.0

## 2026-11-14 — Remove authentication: public app with anonymous local profiles (3.0.0)

- **Feature:** No login, sign-up or auth gate; the app opens on /overview and each browser gets an anonymous profile
- **Description:** Replaced JWT/refresh-token auth with `requireProfile`: the browser's random device ID (localStorage, `X-SharpStats-Device`) resolves or creates a profile ($500, no first-day visit reward) storing only its SHA-256 hash (migration 007). Removed `/api/auth/*`, the demo seed, JWT config and the `jsonwebtoken`/`bcryptjs`/`cookie-parser` dependencies. Added `POST /bankroll/reset`, `DELETE /profile`, a per-IP `/api` budget (`API_RATE_LIMIT`, 1200/min) and 30 new profiles per IP per hour. Frontend: removed Login, the boot gate, token store, refresh and 401 handling; path routing (/overview, /bets, /odds, …) with `/`, `/dashboard`, unknown paths and old hash links redirected; profile menu (Settings, Preferences, Theme, Reset Bankroll, Reset Application Data); dashboard Odds/Stats/Injury shortcuts; private-window warning; `frontend/vercel.json` rewrite. Verified in headless Chrome: `/` opens the dashboard at $500/$0, all 14 routes load directly, profile and theme persist across reloads, both resets work, no API or console errors.
- **Files changed:** 49. New: `backend/src/middleware/profile.ts`, `backend/src/db/migrations/007_anonymous_profiles.sql`, `frontend/src/lib/device.ts`, `frontend/vercel.json`. Deleted: `backend/src/routes/auth.ts`, `backend/src/middleware/auth.ts`, `backend/src/services/seedDemo.ts`, `frontend/src/lib/authStore.ts`. Modified: every API route file (middleware and request type), `app.ts`, `server.ts`, `types.ts`, profile, bankroll, odds and rewards code, `app.test.ts`, Prisma schema and client, `App.tsx`, `lib/api.ts`, `lib/types.ts`, `.env.example`, `docker-compose.yml`, CI, README, API, development and deployment docs, CHANGELOG, RELEASE_NOTES, package files.
- **Commit hash:** 1555eae
- **Version:** 3.0.0

## 2026-11-14 — Simulated bankroll economy and betting system (2.0.0)

- **Feature:** Converted SharpStats into a sports research game: $500 simulated starting bankroll, server-granted research rewards and daily missions, Make A Bet with a sportsbook-style slip, real-data dashboard and analytics; removed fake data, manual bets and all exports
- **Description:** Migration 005 archives manual/demo bets and their picks, fixes the $500 start and adds `bankroll_rewards`; migration 006 adds the `counted_bets` view. `rewards.service.ts` records activity from the research routes after real data is served (live game $100 ×5/day for today's or in-progress games, $25 research items once a day, $50 login, $10 follows once per item), with per-user advisory locks, unique daily rows, in-memory de-duplication and mission bonuses, pushed as realtime `reward` events. New Research, Make A Bet and Live games pages; dashboard replaces the onboarding checklist; analytics add streaks, biggest win/loss and best sport/market/book; slip adds bankroll, risk level and confirm; tail uses the shared simulated leg. Removed manual bet CRUD, import, manual grader, exports (bets, odds, stats, injuries, game logs) and `exceljs`/`pdfkit`. Closed a self-graded futures exploit (settle now refund-only) and excluded cancelled wagers from analytics. Verified on the live API (reward totals, caps, missions, ledger) and in headless Chrome (place, confirm, cancel/refund, toasts, empty states, mobile).
- **Files changed:** 69. New: `backend/src/db/migrations/005_bankroll_economy.sql`, `006_counted_bets.sql`, `services/rewards.service.ts`, `services/rewards.test.ts`, `services/analyticsMetrics.ts`, `services/analyticsMetrics.test.ts`, `services/simSettlement.test.ts`, `routes/rewards.routes.ts`; frontend `pages/MakeABetPage.tsx`, `pages/ResearchPage.tsx`, `components/economy/Economy.tsx`, `lib/rewardTypes.ts`, `lib/slipLegs.ts`. Deleted: `services/grading.ts`, `services/bets.test.ts`, `components/BetModal.tsx`, `components/social/OnboardingChecklist.tsx` (+ test). Modified: bets, bankroll, analytics, stats, injury, odds and live routes/controllers, simBetting, pick and odds services, seed, Prisma schema and client, App shell, Odds/Stats/Injury/Live pages, bet slip, wagers, Market lab, social components, API client and types, README, API and development docs, CHANGELOG, RELEASE_NOTES, package files.
- **Commit hash:** b993fa8
- **Version:** 2.0.0

## 2026-11-14 — Full application audit and completion pass (1.8.0)

- **Feature:** End-to-end audit with fixes for every broken, dead or half-wired item found; bet edit/delete, parlay logging, page URLs
- **Description:** Audited all pages, 97 API routes (59 GET endpoints called live), mobile and betting flows; report in `docs/APP_AUDIT.md`. Fixed `PATCH /api/bets/:id` wiping unsent fields under Zod 4 `.partial()` (new `parseBetPatch`, regression tests), the four-sport cap on favorite sports, lost draft fields in the bet form (tail notes, closing odds, result, date) and bankroll placeholders being saved. Added bet edit/delete in the tracker, parlay → tracker, URL hash routing with deep links, Help center, ⌘K, full light-mode coverage with saved theme, time-of-day greeting, current-year footer and negative-P/L sidebar state. LAN docs no longer pin `VITE_API_URL`. Verified in headless Chrome (edit, settle, delete, parlay, routing, theme, mobile 390 px) and against the live API.
- **Files changed:** 17. New: `docs/APP_AUDIT.md`. Modified: `backend/src/services/bets.ts`, `backend/src/services/bets.test.ts`, `backend/src/routes/bets.ts`, `backend/src/routes/social.routes.ts`, `frontend/src/App.tsx`, `frontend/src/components/BetModal.tsx`, `frontend/src/index.css`, `docs/API.md`, `docs/DEVELOPMENT.md`, `README.md`, `CHANGELOG.md`, `RELEASE_NOTES.md`, the three `package.json` files, `package-lock.json`.
- **Commit hash:** d636128
- **Version:** 1.8.0

## 2026-11-10 — NCAA Division I men's basketball and simulated betting (1.7.0)

- **Feature:** NCAA D-I men's basketball across Stats, Odds, Live games, Injuries and the Bet tracker; simulated betting system integrated with the bankroll
- **Description:** Added `ncaab` as a league (32 conferences, 365 programs, read from ESPN each refresh). College team metrics (ORTG/DRTG/net, tempo, eFG%, TOV%, ORB%/REB%, FT rate), player PER, derived usage rate, eFG% and TS%. AP/Coaches (ESPN), NET (NCAA.com mirror) and optional KenPom rankings, conference standings, ATS and over/under records from DraftKings closing lines, strength of schedule, NCAA futures. Odds catalog gained NCAAB with 1st- and 2nd-half markets. Simulated bet slip priced server-side from the live board with price-change protection, stakes reserved against the bankroll, automatic grading (spreads, totals, team totals, moneylines, halves, basketball props, parlay reduction on pushes and voids), transaction ledger, and simulation analytics. Fixed empty college game logs.
- **Files changed:** 57 files. New: `backend/src/db/migrations/004_ncaa_sim_betting.sql`, `providers/ncaaData.ts`, `services/ncaa.service.ts`, `services/ncaaTrends.ts`, `services/simGrading.ts`, `services/simBetting.service.ts`, `routes/ncaa.routes.ts`, `routes/simBetting.routes.ts`, tests `providers/ncaaData.test.ts`, `services/simGrading.test.ts`; frontend `components/sim/*`, `components/ncaa/NcaaHub.tsx`, `lib/simTypes.ts`, `lib/betSlipStore.ts`. Modified: stats, odds, live, injury, grading and bankroll code, Prisma schema, App shell, Odds/Stats pages, docs.
- **Commit hash:** 51e8ddd
- **Version:** 1.7.0

## 2026-11-09 — Railway trust proxy and rate limiter fix (1.6.1)

- **Feature:** Trust proxy configuration for Railway, Render, Vercel and Nginx; health endpoint service name
- **Description:** Production on Railway logged `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR`, because Express trusted no proxies while Railway sets X-Forwarded-For. Every visitor was also rate-limited as the proxy's IP. Added `app.set("trust proxy", trustProxySetting())` right after `express()`, before any middleware. `TRUST_PROXY` defaults to 1 hop, accepts a hop count, a subnet list or `false`, and maps `true` to 1. Reviewed all 10 rate limiters (auth, stats, odds, injuries, live games, social): they key on `req.ip` or on the signed-in user with `req.ip` as fallback, so all of them now count per client. docker-compose defaults to `TRUST_PROXY=false` (API exposed directly). A regression test confirms that one client hitting the auth limit doesn't block another, and that no `ERR_ERL_` errors are logged. The test fails with `TRUST_PROXY=false`, which reproduces the production bug. `PORT` handling was already `Number(process.env.PORT) || 4000`.
- **Files changed:** `backend/src/app.ts`, `backend/src/app.test.ts`, `docker-compose.yml`, `.env.example`, `README.md`, `docs/DEPLOYMENT.md`, `CHANGELOG.md`, `RELEASE_NOTES.md`, `package.json` ×3, `package-lock.json`
- **Commit hash:** fe26bff
- **Version:** 1.6.1

## 2026-11-09 — Community, engagement and notification systems (1.6.0)

- **Feature:** Real-inspired social layer: Community page (feed, picks, leaderboards, profiles), follows, reactions and comments, verified picks, badges/XP/levels/streaks, notification center, live game chat and reactions, live bet tracker, mobile bottom navigation, onboarding checklist
- **Description:**
  - **Research:** compared SharpStats with Real Sports using public sources (realapp.com, App Store listing, ScreensDesign teardown); analysis and roadmap are in `docs/REAL_COMPETITIVE_ANALYSIS.md`.
  - **Scope:** built the high-priority items. Groups, push/email, the news hub and the trade feed are on the roadmap. Cards and virtual currency won't be built.
  - **Picks:** only pending bets can be shared, so records can't be padded. Picks snapshot odds and units and are locked/verified from start times and auto-grading.
  - **Privacy:** profiles show only shared picks, never the private bet tracker or dollar stakes.
  - **Follows:** team, player and sportsbook follows reuse existing favorites, which now drive injury notifications and the injury feed.
  - **Notification engine:** 14 types with per-user switches and dedupe keys, fed by alert fan-out, bet settlement, follows, reactions, comments, badges and streaks.
  - **Real-time:** Server-Sent Events (personal stream plus per-game topics) instead of WebSockets. It fits the existing auth and proxy setup and the existing odds streams.
  - **Live bet tracker:** links Odds-screen bets to ESPN games and scans every 60 seconds for prop hits.
  - **Fixes during testing:** a Postgres parameter type conflict in pick settlement; sharing settled bets is now blocked.
  - **Verified:**
    - With a temporary second account (deleted afterwards): follow, tail, comment, notifications, profile record, feed with ESPN headlines, leaderboards.
    - In a live NBA game: chat, reactions and plays.
    - On mobile at 390px: no horizontal scrolling.
- **Files changed:**
  - **New backend:** `services/social/*` (realtime, notification, profile, pick, feed, leaderboard, gamification, liveChat, liveBetTracker, alertFanout, maintenance, tests), `routes/social.routes.ts`, `routes/notifications.routes.ts`, `routes/realtime.routes.ts`, `db/migrations/003_social_engagement.sql`.
  - **New frontend:** `pages/CommunityPage.tsx`, `components/social/*`, `components/live/LiveGameChat.tsx`, `lib/socialTypes.ts`, `lib/useRealtime.ts`, `lib/navStore.ts`, a test.
  - **Modified:** `app.ts`, `server.ts`, `routes/bets.ts`, `routes/liveGame.routes.ts`, `services/grading.ts`, `services/oddsAlerts.service.ts`, `services/liveGame.service.ts`, Prisma schema, `App.tsx`, `StatsPage.tsx`, `LiveGamesPage.tsx`, `OddsPage.tsx`, `api.ts`, test icon mock, README, API docs, CHANGELOG, RELEASE_NOTES, versions.
- **Commit hash:** 8f9ec04
- **Version:** 1.6.0

## 2026-11-09 — Live game tracker and injury intelligence center (1.5.0)

- **Feature:** Live Game Tracker (Stats → Live games), live player prop tracker, Injury Report page, injury impact model, team health, injury alerts and odds impact
- **Description:**
  - **Data sources:** ESPN scoreboard and summary feeds (scores, situations, box scores, win probability, DraftKings open/close) and the NHL official API (power plays).
  - **Live tracker:** 15-second refresh, linked to the multi-book odds board. Opening and current prices come from the board; closing prices come from `odds_history`.
  - **Player tracker:** projected finish (season rate blended with in-game pace, minute-based for the NBA) and hit probability (Poisson or normal model).
  - **Injury report:** ESPN injury feeds for four leagues with a rules-based impact model (team rating change against a replacement-level player, scaled by status), team health scores, and practice and workload notes taken from report text.
  - **Odds impact:** spread at the report time vs. now, falling back to the first tracked line for older reports.
  - **Alerts:** status-change and line-correlation alerts raised from a 5-minute background sync.
  - **Credits:** the live tracker reuses ESPN lines after a restart, so it never buys extra The Odds API refreshes.
  - **Verified live (Nov 9):**
    - NBA games in progress: clock, timeouts, fouls, ESPN win probability, box score and player projections.
    - Earlier finished NFL games: box score, leaders, plays and DraftKings open/close.
    - Injury reports for all four leagues.
- **Files changed:**
  - **New backend:** `providers/espnLive.ts`, `providers/espnInjuries.ts`, `services/liveGame.service.ts`, `services/injury.service.ts`, `services/injuryImpact.service.ts`, `controllers/liveGame.controller.ts`, `controllers/injury.controller.ts`, `routes/liveGame.routes.ts`, `routes/injury.routes.ts`, `db/migrations/002_live_games_injuries.sql`, plus tests.
  - **New frontend:** `pages/LiveGamesPage.tsx`, `pages/InjuryReportPage.tsx`, `components/live/*`, `components/injuries/*`, `lib/liveTypes.ts`, `lib/injuryTypes.ts`, plus a test.
  - **Modified:** `app.ts`, `server.ts`, `odds.service.ts`, `oddsAlerts.service.ts`, the Prisma schema, `App.tsx`, `StatsPage.tsx`, `OddsPage.tsx`, `AlertsPanel.tsx`, `api.ts`, `oddsTypes.ts`, docs, `.env.example`, `docker-compose.yml`, versions.
- **Commit hash:** c835606
- **Version:** 1.5.0

## 2026-11-08 — Railway port and /health endpoint (1.4.1)

- **Feature:** Host-assigned port and a platform health check
- **Description:** The API listens on `Number(process.env.PORT) || 4000`, so Railway's assigned port is used and an empty or invalid value falls back to 4000. Added `GET /health` returning `{ "status": "ok" }` (`/api/health` kept). Added a Railway section to the deployment guide. Verified by starting the server with `PORT=8080`: it logged "SharpStats API listening on 8080" and both health routes returned `{"status":"ok"}`.
- **Files changed:** `backend/src/server.ts`, `backend/src/app.ts`, `backend/src/app.test.ts`, `README.md`, `docs/DEPLOYMENT.md`, `CHANGELOG.md`, `RELEASE_NOTES.md`, `package.json` ×3, `package-lock.json`
- **Commit hash:** 3647a30
- **Version:** 1.4.1

## 2026-11-08 — Credit pacing and pregame-only signals (1.4.0)

- **Feature:** The Odds API credit pacing; signals and alerts limited to pregame markets
- **Description:** Connected the user's The Odds API key (free plan, 500 credits/month) and verified live: NFL and NBA boards with DraftKings, FanDuel, BetMGM, ESPN BET, BetRivers and Pinnacle. The default 30s/30min schedule would have used up the quota in about a day, so added credit pacing: viewed leagues first, background paused when unaffordable, a 20% reserve, and quota and refresh times restored on restart. Live NFL games produced most +EV, steam and alert noise, so signals and alerts now cover only games not yet started, and in-play confidence drops by 30. Found that The Odds API currently has no Caesars or Fanatics prices in the us/us2 regions.
- **Files changed:** new `backend/src/services/creditPacing.ts` and `creditPacing.test.ts`; modified `odds.service.ts`, `oddsAggregator.service.ts`, `oddsAlerts.service.ts`, `evCalculator.service.ts`, `theOddsApi.ts`, `odds.routes.ts`, `oddsSignals.test.ts`, `frontend/src/lib/oddsTypes.ts`, `frontend/src/pages/OddsPage.tsx`, `.env.example`, `docker-compose.yml`, README, `docs/API.md`, CHANGELOG, RELEASE_NOTES, `package.json` ×3, `package-lock.json`
- **Commit hash:** ee34145
- **Version:** 1.4.0

## 2026-11-08 — Multi-book odds aggregation upgrade (1.3.0)

- **Feature:** Provider selection, reverse line movement, EV confidence, best/worst line history, versioned migrations
- **Description:** Added `ODDS_PROVIDER` (theoddsapi/espn/auto), with an ESPN fallback and an on-screen warning when no key is set. Added estimated reverse line movement (signal, badge, panel and alerts), a 0–100 EV confidence rating, worst price per selection, and Edge/EV columns in the sportsbook comparison. Added a "Props only" filter, the `/api/odds/props` endpoint, and `odds_selection_history` with a best-vs-worst chart. Added versioned SQL migrations (`schema_migrations`, `npm run db:migrate`). Renamed the aggregator to `oddsAggregator.service.ts`. Verified live in keyless mode: NFL board, RLM flags, range history rows and the provider warning.
- **Files changed:** 38. New: `backend/src/db/migrate.ts`, `backend/src/db/migrate.cli.ts`, `backend/src/db/migrations/001_odds_selection_history.sql`, `backend/src/services/oddsSignals.test.ts`, `frontend/public/favicon.svg`. Renamed: `odds.aggregate.service.ts` → `oddsAggregator.service.ts`. Modified: odds, line-movement, EV, alerts and props services; `server.ts`; odds routes; the Prisma schema; odds UI components and types; CI; docker-compose; `.env.example`; README, API and development docs; CHANGELOG; RELEASE_NOTES; the three `package.json` files.
- **Commit hash:** 1df0d5c
- **Version:** 1.3.0

## 2026-11-08 — Release tooling and project history

- **Feature:** Release management (CI/CD, security automation, project history)
- **Description:** Added ESLint (`npm run lint`); expanded CI (lint, separate backend and frontend builds, Docker image verification, `.env` guard) for `main`, `develop`, `feature/**` and `fix/**`; added `deploy.yml` (GHCR images on `main`, optional host webhook), `release.yml` (GitHub release from CHANGELOG on `vX.Y.Z` tags), `codeql.yml` and Dependabot; adopted the `main`/`develop`/`feature/*`/`fix/*` branch model; cut version 1.2.0.
- **Files changed:** `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, `.github/workflows/release.yml`, `.github/workflows/codeql.yml`, `.github/dependabot.yml`, `eslint.config.mjs`, `package.json`, `package-lock.json`, `backend/package.json`, `frontend/package.json`, `CHANGELOG.md`, `RELEASE_NOTES.md`, `docs/DEPLOYMENT.md`, `docs/DEVLOG.md`
- **Commit hash:** see the `chore(release): 1.2.0` commit on `develop`
- **Version:** 1.2.0

## 2026-11-08 — Odds intelligence platform and Stats research center

- **Feature:** Real-time odds intelligence platform; Stats research center
- **Description:** Replaced the basic Odds Screen with a market board, line shopping, line-movement history with steam/sharp signals, +EV and arbitrage scanners, prop screener with hit rates, alerts with custom rules, CLV tracker, search, favorites and SSE live updates. Providers: The Odds API (multi-book, Pinnacle reference) and a keyless ESPN DraftKings fallback. Added the Stats research center for NBA, NFL, MLB and NHL from ESPN and the MLB Stats API.
- **Files changed:** 79 files. Backend `controllers/odds.controller.ts`, `routes/odds.routes.ts`, `routes/stats.routes.ts`, `providers/theOddsApi.ts`, `providers/espnOdds.ts`, `providers/espnStats.ts`, `services/odds*.ts`, `services/lineMovement.service.ts`, `services/evCalculator.service.ts`, `services/arbitrage.service.ts`, `services/propResearch.service.ts`, `services/stats*.ts`, `db/schema.sql`, `db/seed.sql`, `prisma/schema.prisma`, `app.ts`, `server.ts`, `routes/odds.ts`; frontend `pages/`, `components/odds/`, `components/stats/`, `lib/odds*`, `lib/stats*`, `lib/sse.ts`, `lib/useOddsStream.ts`, `lib/api.ts`, `App.tsx`, `MarketLab.tsx`, `BetModal.tsx`; docs and `.env.example`, `docker-compose.yml`
- **Commit hash:** c705e30
- **Version:** 1.2.0
