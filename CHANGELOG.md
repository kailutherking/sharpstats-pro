# Changelog

All notable changes to SharpStats Pro are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [3.6.0] - 2027-01-01

### Added
- Optional accounts (`/api/account`): register from the current anonymous profile without losing data, sign in on other devices, change or reset the password, confirm an email.
- Published picks (`/api/picks`): free picks from the odds board with server-checked prices, or self-reported picks entered by hand; saving, analysis revisions with history, and Free Picks, Premium Picks and Following pages.
- Premium picks behind a server-side paywall. Responses for people without access leave out the selection, line and analysis. Creators choose what a locked preview shows.
- Creator marketplace: applications, Creator Studio, monthly plans, free trials, promotional access, creator discovery and verified performance with sample-size warnings.
- Subscriptions through Stripe Checkout and Connect with a configurable commission, signed webhooks, refunds, disputes and daily payouts. Off by default; live keys also need `PAYMENTS_LIVE_APPROVED`.
- Admin area: revenue, users, creators, reports, picks, payments, settings and an audit log. `npm run admin:grant` assigns the role.
- Social links, public `/u/:handle` and `/p/:id` addresses, share cards, and reporting of picks, comments and profiles.
- Notifications for premium picks, settled picks, replies, subscriptions, failed payments and creator decisions, with optional email through Resend.
- Migration `009_creator_marketplace.sql`, with a rollback script.
- Premium Picks launch as Coming Soon: `PREMIUM_PICKS_ENABLED` is off by default and the API refuses every premium and payment action until it's on. People can ask to be notified (`/api/creators/premium-interest`, migration `010_premium_interest.sql`).
- Sign-up stays closed until password-reset email is configured. Password changes send a security email.
- Community rules in the Help center, and links to the operator's terms, privacy policy and support address when set.
- Settings: `PREMIUM_PICKS_ENABLED`, `ACCOUNTS_WITHOUT_EMAIL`, `TERMS_URL`, `PRIVACY_URL`, `SUPPORT_EMAIL`, `APP_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, `PAYMENTS_ENABLED`, `PAYMENTS_LIVE_APPROVED`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CONNECT_WEBHOOK_SECRET`.

### Changed
- Deleting a shared pick whose terms are locked now hides it. Its result still counts in the author's record.
- **Reset Application Data** also deletes the account when signed in, and is refused while a creator subscription is active.

### Fixed
- Injury report: when a player dropped off the report, saving that league failed with `inconsistent types deduced for parameter $1`, so the cleared player wasn't recorded and injury alerts were skipped.
- Live update streams stayed open after leaving a page. Over HTTP/1.1, a few page loads used every connection and the app stopped loading.

### Security
- The limit on new profiles counts an IPv6 subnet as one visitor, so changing address within it no longer avoids the limit.
- The frontend sends `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy` headers.
- The terms of a published board pick can't be changed: a database trigger rejects the update.
- Dependencies: `mysql2` 3.27.0 (Prisma CLI), `parse5` 8.1.1 (test environment), `js-yaml` 3.15.3 and `ws` 8.23.4, which clear every high-severity `npm audit` advisory. 18 moderate ones remain.

## [3.5.1] - 2026-12-08

### Changed
- Dependencies: `lucide-react` 0.469.0 → 1.87.0 (Dependabot #37). Icons render unchanged; typecheck, tests and build pass.

### Fixed
- `npm run agent -- performance` exited 1 with a blank line when it could not reach the database: `pg` reports a refused connection as an error with an empty message. The CLI now prints the cause (for example `Cannot read signal history from DATABASE_URL: ECONNREFUSED`), and error descriptions no longer repeat a cause the message already contains.

## [3.5.0] - 2026-12-07

### Added
- Steam and Positive EV agent team: nine Claude Code subagents in `.claude/agents/` (steam-detection, positive-ev-analyst, odds-monitor, market-intelligence, signal-validator, performance-analytics, system-health, signal-ux, signal-maintenance) and a `/signal-ops` skill that runs them (`check`, `tune`, `incident`, `review`).
- Steam classifier (`backend/src/services/signals/steamClassifier.ts`): each side's recent moves are graded as `steam`, `possible_steam`, `market_adjustment`, `injury_related`, `price_move` or `unverified`, with per-book evidence (previous and current price, cents moved, timestamps) and reasons. Only `steam` can show a badge. Moves are measured in cents (-110 to -145 is 35 cents); props need 15 cents, game markets 10.
- Injury news feed for steam: injury status changes are recorded in memory, and moves within 60 minutes of news for that team or player are labelled injury-related, not steam.
- Signal validation gate (`backend/src/services/signals/signalValidator.ts`): every Positive EV and Steam badge must pass checks for market availability, sportsbook source, line consistency, odds format, freshness, event timing, player identity, selection direction, fair probability and source, EV math, threshold and plausibility. Results are returned on each selection as `validation`.
- Explainable badges: selecting STEAM or +EV on the market board, EV scanner, prop research or line movement opens the evidence (books, prices, timestamps, the EV formula with numbers filled in, and every validation check).
- `npm run agent -- health | audit | performance`: read-only checks of env vars, database, API, provider status per league, CORS and the frontend; an audit that fails when any badge reached the board without passing validation; and a closing-line-value report (closing EV by league, book and EV band, steam follow-through).
- Settings: `ODDS_STEAM_MIN_CENTS`, `ODDS_STEAM_MIN_PROP_CENTS`, `ODDS_STEAM_MARKET_WIDE`, `ODDS_STEAM_INJURY_LOOKBACK_MINUTES`, `SIGNAL_MAX_SEEN_AGE_SECONDS`, `SIGNAL_RECHECK_SECONDS`, `SIGNAL_MAX_BOOK_AGE_SECONDS`, `SIGNAL_START_GRACE_MINUTES`, `SIGNAL_MAX_PLAUSIBLE_EV`, `SIGNAL_MIN_FAIR_BOOKS`, `AGENT_API_URL`, `AGENT_FRONTEND_ORIGIN`, `AGENT_FRONTEND_URL`.
- Docs: `docs/SIGNAL_AGENTS.md`, a Learn section on the badges, configuration entries and API fields.

### Changed
- Dependencies: `concurrently` 9.2.5 → 10.1.0 (Dependabot #36), used only by `npm run dev`.
- The Positive EV badge (`tier`), the EV scanner, EV history and +EV alerts now include only prices that pass validation. EV numbers stay on each selection for research.
- Steam now also requires a minimum move size and consistent direction. Moves that follow injury news or come from game-wide re-pricing no longer count as steam, and a bare `steam: true` without evidence is rejected.
- Market board per-book +EV badges respect the selection's validation.

### Fixed
- Signals went stale between refreshes. Credit pacing puts refreshes hours apart, and the board (with its validation) was computed once per refresh, so a production audit found badges on prices hours old. The board is now recomputed at least every `SIGNAL_RECHECK_SECONDS` (default 60) without a provider call, so badges drop when a price ages past `SIGNAL_MAX_SEEN_AGE_SECONDS` or the game starts.
- Freshness used a "last seen" time that defaulted to now for prices with no tracked state, so prices restored at startup looked seconds old. Freshness now uses the real receive time (`observedAt` on each book price) and fails when it is unknown.
- Steam timed moves by the snapshot they were recorded in. With refreshes hours apart, a move between two distant snapshots could look like it happened inside the 10-minute window. Each move now records the gap between the snapshots it was seen across (`observedGapMinutes`), and a steam group with any gap wider than the window is `unverified`.
- `npm run agent -- health` and `audit` got HTTP 400 from every `/api` route because they didn't send the required `X-SharpStats-Device` header. The CLI now uses one stable anonymous profile: `AGENT_DEVICE_ID`, or a random ID generated once into the gitignored `backend/.agent-device-id`.

## [3.4.1] - 2026-12-06

### Fixed
- Odds board after a restart: every deploy started with an empty board, and credit pacing put the next paid refresh hours away (about 9 hours on the free plan). The first odds page view bought a refresh, but Live games reads the board without buying one, so right after the 3.4.0 deploy NBA live games returned 502 until someone opened Make A Bet. At startup the server now restores each league's last refreshed board from `odds_lines`/`odds_games` (lines seen in that refresh, games that started at most 4 hours ago, refreshed within 36 hours), keeping its real fetch time so pacing continues unchanged. Deploys no longer spend credits just to repopulate the board.

## [3.4.0] - 2026-12-06

### Added
- Official league feeds as ESPN's backup for MLB and NHL (no keys, no cost): the MLB Stats API and the NHL web API now supply live scores when ESPN fails, with innings, count, runners, batter and pitcher for MLB, and period, clock, shots and power plays for NHL. Live games shows a notice naming the feed; detail pages still need ESPN, so those cards don't open one.
- Wager grading and Games of the Day results fall back to the same feeds for MLB and NHL, so simulated bets on those leagues settle while ESPN refuses the server. Bets placed from a game page (stored with ESPN's event id) are matched by teams and start time when that id isn't on the board.
- MLB injury report backup: each club's 40-man injured list (7/10/15/60-day, full season) with the injury from the latest "placed on the injured list" transaction. Players are mapped to ESPN ids by name so impact ratings and team links work. These rows are never written to the `injuries` table, so they can't clear ESPN's saved report.

### Notes
- NHL's official API has no injury data, so NHL injuries still use ESPN and then the saved report.

## [3.3.2] - 2026-12-06

### Fixed
- Live games and Injury report showed "SharpStats is temporarily unavailable" after every redeploy while ESPN refused the server (HTTP 403). Their caches were memory-only, so a redeploy left nothing to fall back on and the API returned 502. Stats already persisted its cache and kept working with a "last saved data" notice.
- Injury report: the cache is now persisted to `stats_cache`, and when ESPN fails with nothing cached the report is rebuilt from the saved `injuries` table (impact recomputed from saved stats) and marked stale with the time it was saved.
- Live games: when the ESPN scoreboard fails with no recent copy, the list is built from the odds feed (The Odds API): today's games with teams, start time, live/upcoming status and live sportsbook lines, scores shown as unavailable, and a notice saying so. These cards don't open a detail view. No extra API credits are used.
- Error messages: on 502/503 the frontend now shows the server's message (e.g. "The injury report provider is unavailable right now") instead of the generic "SharpStats is temporarily unavailable".

## [3.3.1] - 2026-12-06

### Fixed
- Production audit: every ESPN request from the Railway API (odds, live games, injuries, stats) has returned HTTP 403 since at least 2026-12-02, while the same requests succeed from other networks. With `ODDS_API_KEY` unset, that left the keyless odds feed with no lines, which production reported as "No NBA lines right now". `/api/odds/status` now adds a note explaining the 403 and pointing to `ODDS_API_KEY`, and Make A Bet says the provider is refusing requests from our servers instead of promising the lines will return on their own.
- Bet grading: "LA Clippers" and "Los Angeles Clippers" (and any leading "LA") now match, so wagers on games where the odds and score providers spell the team differently get graded.
- Lint: the grading change failed `eslint(curly)`; fixed.

### Changed
- Frontend build splits React, Recharts and TanStack Query into their own long-lived chunks. The app chunk drops from 874 kB to 211 kB and the Vite size warning is gone; later deploys only invalidate the app chunk.

### Documentation
- Updated the [documentation](README.md#start-in-the-browser) for the current browser workflows. Added individual API entries and navigation for the [published docs](https://sharpstats-pro.vercel.app/docs).

### Infrastructure
- Vercel: `VITE_API_URL` was set for Production only, so every preview deployment called `http://<preview-host>:4000/api` and failed. Added it for Preview (same public Railway host). The backend's CORS already allows this project's preview URLs.

## [3.3.0] - 2026-12-06

### Fixed
- Make A Bet: when the odds feed failed, the page showed the `ODDS_API_KEY is empty` warning plus "No NBA lines right now", which read as "no games" and hid the real error. `status.lastError` was in the response but never displayed. The empty state now tells apart a provider error ("Live odds data is currently unavailable." with the error and a Retry), a feed that never responded ("Odds provider unavailable."), a first load still running, games scheduled but not yet priced, and a league with no upcoming games.
- Make A Bet no longer shows the raw environment-variable warning to bettors. When the feed is limited it shows "Showing DraftKings lines only right now…" with a link to the diagnostics; the technical message stays on the Odds screen and in diagnostics.
- Odds: if The Odds API fails (rejected key, credits exhausted, outage) and there are no Odds API prices from the last 15 minutes, the server now serves ESPN's DraftKings lines instead of an empty board, and `status.warning` says why. Recent Odds API prices are still kept through short failures.
- ESPN odds feed network errors now read "ESPN odds feed is unreachable (…)" instead of the bare `fetch failed`.

### Added
- `GET /api/odds/diagnostics`: provider setting and active mode, API key present/missing (never the key), connected, credits, scheduler settings, cache (refresh-log database) health, totals (games, priced markets, sportsbooks, last refresh) and a per-league breakdown (source, fallback, last refresh/attempt/error, next refresh, games, games with lines, markets, books). Reads in-memory state only and never triggers a provider call.
- Odds screen → **Diagnostics** tab showing the same data (Provider, API key, Last refresh, Games pulled, Markets pulled, Sportsbooks, Cache, plus a per-league table). It also loads when the board itself fails. Make A Bet links to it from the unavailable state.

## [3.2.3] - 2026-12-05

### Security
- `cross-spawn` 7.0.6 → 7.1.2 (critical: GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f, command/argument injection on Windows). Transitive dev-tool dependency of eslint, jest (execa), concurrently and prisma (foreground-child). Lockfile-only patch update.
- `ws` 8.22.1 → 8.23.1 (high: GHSA-37g9-w4hg-h9qr, memory exhaustion from unbounded automatic pong responses). Transitive dev dependency of the frontend tests (`jest-environment-jsdom` → `jsdom@20`, which accepts `ws@^8.11.0`). Added root `overrides.ws: "^8.23.1"` so a later lockfile regeneration can't drop back to a vulnerable version.
- CI's `npm audit --audit-level=high` passes again (0 high, 0 critical). The 25 remaining moderate advisories come from `minimatch`/`glob` inside jest 29 and typescript-eslint; fixing them needs a jest major upgrade, so they're tracked separately.

## [3.2.2] - 2026-12-05

### Fixed
- CORS: Vercel deployments got CORS errors because each deployment has its own URL (`https://sharpstats-<hash>-sharpstats.vercel.app`) and the API allowed only the fixed origins in `CLIENT_ORIGIN`. The API now allows this project's Vercel deployment and branch URLs (`https://sharpstats.vercel.app`, `https://sharpstats-*-sharpstats.vercel.app`), scoped by the new `CORS_VERCEL_PROJECT` / `CORS_VERCEL_TEAM` settings (`sharpstats` by default; `CORS_VERCEL_PROJECT=off` turns it off). Other `*.vercel.app` sites stay blocked.
- CORS: disallowed browser origins now get `403 {"error":"Origin not allowed"}`. Previously the response came back without CORS headers.

### Changed
- CORS logic moved to `backend/src/middleware/cors.ts`. `CLIENT_ORIGIN` entries match regardless of case and trailing slash. `http://localhost`, `127.0.0.1` and `[::1]` are allowed on any port (previously only 5173/5175/5177). Preflight responses are cached for 10 minutes (`Access-Control-Max-Age: 600`).

## [3.2.1] - 2026-11-29

### Changed
- Positioning: SharpStats is presented as a sports research and analytics platform. Every user-facing use of "practice" (practice funds, practice bets, practice-bet P/L, "PRACTICE BET" slip header) and "simulated"/"simulation" wording is removed from the app, API messages and current docs. Bets are simply "bets"; the Research Bankroll is "a virtual balance for tracking decisions". "No real money" stays where money moves (bet slip, footer, Help center).
- Labels: "Practice-bet P/L" → "Betting P/L"; analytics section "Simulation" → "Bet performance"; slip header → "RESEARCH BANKROLL · NO REAL MONEY"; Your bets badge → "RESEARCH BANKROLL".
- API: `GET /api/bankroll` returns the live overview as `overview` (was `simulation`). Graded bets' notes read "Graded · …" (was "Simulated wager · …"); the slip and settle errors no longer say "simulated".

### Unchanged on purpose
- The injury report's NFL "practice participation" (Full / Limited / Did not practice) is official team-practice data, not betting terminology, and stays.
- Internal identifiers (`bets.source = 'simulated'`, `simulated_bets` tables, `/api/sim/*` paths) aren't shown to users and keep their names to avoid a data migration.

## [3.2.0] - 2026-11-29

### Added
- **Research progression**: one system tying research to rewards. Daily research objectives (injury report, line movement, sportsbook price comparison on 3 games, 2 teams' trends, 3 live games, 2 player props) with a +$100 session bonus for all six.
- New research actions with $25 credits: line movement analysis (`GET /odds/movement`, game-line price history), sportsbook price comparison (`GET /odds/game/:id`), team trend review (`GET /stats/team/:id`, team injuries).
- **Research streak** (days with research, not app opens) with milestone credits at 3, 7, 14, 30, 60 and 100 days and research-streak notifications.
- **Research XP**: research actions (2 XP), objectives (10), full sessions (25) and research days (5) count toward the shared level.
- **Research badges**: First Session, Injury Analyst, Line Watcher, Price Shopper, Film Room, Prop Scout, Trend Spotter, Full Desk, Centurion, Iron Researcher (migration `008_research_progression.sql`).
- Dashboard "Your research progress" (research level, streak with 7-day row, today's session, research log) and a rebuilt Research hub (objectives, research badges with progress, tools, credit schedule, research log).
- `GET /api/rewards` returns `objectives`, `session`, `streak`, `progression` and `researchActions`.
- `docs/GAMIFICATION.md`: audit, benchmarks, naming, credit, objective, streak, level and badge design.

### Changed
- Vocabulary: Simulated bankroll → **Research Bankroll** (practice funds), research rewards → **research credits**, daily missions → **daily research objectives**, reward history → **research log**, simulated wagers → **practice bets**, daily visit → daily check-in. Research log entries name the action ("Line movement analysis", "Team trend review").
- Ranks: Rookie / Contender / Pro / Sharp / Legend → **Scout / Analyst / Strategist / Sharp / Master Analyst**.
- The streak now counts research days. The "On a Roll" badge means 7 days of research. Existing streaks restarted (best streaks kept).
- Credit toasts say what happened: "Research logged", "Objective complete", "Streak milestone".
- Objectives replace "Check the Odds Screen" with line movement, price comparison and team trends; "Visit the Injury Report" is now "Review the injury report".

### Removed
- Streak and XP from simply opening the app.

## [3.1.2] - 2026-11-27

### Fixed
- The frontend production image failed to build: Make A Bet used `Array.prototype.at()`, which isn't in the frontend's ES2020 TypeScript library. It type-checked inside the monorepo only because the root's `@types/node` declares it. Replaced with index access.

## [3.1.1] - 2026-11-27

### Security
- Pinned `effect` to 3.22.5 (npm override) to fix a high-severity ReDoS advisory ([GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw)) that reaches the project through Prisma's CLI (`prisma` → `@prisma/config`, which pins `effect` 3.20.0). npm's suggested fix downgraded Prisma to 6; the override keeps Prisma 7.

### Fixed
- The 3.1.0 Release and Deploy workflows stopped at the CI dependency audit (`npm audit --audit-level=high`), so no release or images were published. The audit passes again.

## [3.1.0] - 2026-11-27

### Added
- **Games of the Day** (Research → Games of the Day, `/games-of-the-day`) for NBA, NFL, MLB, NHL and NCAA men's basketball: each league's Game of the Day (current line and total, model line and total, both teams' form, venue record, adjusted margin, league metrics, injuries and rest, recommended bet, reasoning, sportsbook comparison) and five best bets: overall, underdog, player prop, total and same game parlay. Every pick has EV, edge, win probability, confidence, risk, a ★–★★★★★ rating and Add to slip.
- **Best Bet engine** (`betRankingEngine.ts`): expected value at the best price, edge over the price's implied probability, confidence (agreement of model and market, edge size, books, sample, line movement, injuries), risk (price length, props, parlays, thin markets) and ratings Elite / Strong / Solid / Lean / Pass. Negative-EV bets are always a Pass; large model–market disagreements are capped at Solid.
- **Projection engine** (`projectionEngine.ts`): team strength from real ESPN team stats (scoring margin with small-sample shrinkage, last-10 form, home/away split, back-to-backs from yesterday's scoreboard, injury impact at 60%), normal margin and total model, calibration to each slate's market, log-odds blend with the no-vig price, and player prop projections from game logs.
- **Player prop of the day** from real prop prices and game logs (projection, edge, EV, confidence, sportsbook). Props load on Refresh for each league's Game of the Day to save Odds API credits.
- Dashboard **Games of the Day widget** (NBA, NFL, MLB, NHL and NCAA picks, View all) that never spends Odds API credits.
- 15-minute automatic refresh, a manual Refresh button (3 a minute) and a Last updated time. Each league lists the model inputs it uses and the ones no current data source provides.
- API: `GET /api/games-of-the-day`, `GET /api/games-of-the-day/:league` (`nba`, `nfl`, `mlb`, `nhl`, `ncaa`), with `refresh` and `preview`.

### Changed
- Research navigation: Odds screen, Stats, Injury report, Games of the Day, Live games, Market lab, Parlay builder, Pick analysis. The Research hub and Help center include Games of the Day.

## [3.0.0] - 2026-11-14

SharpStats is a public research app: no login, sign-up, landing page or authentication. It opens straight to the dashboard.

### Added
- **Anonymous local profiles.** On first visit the browser creates a random device ID (localStorage) and sends it as `X-SharpStats-Device`; the API creates a profile with a $500 bankroll and $0 rewards on the first request and keeps the bankroll, bets, rewards, favorites, followed teams and players and preferences under it. Only a SHA-256 hash of the ID is stored.
- **Profile menu** (avatar): Settings, Preferences, Theme, Reset Bankroll and Reset Application Data. Settings has a "Your data" section with both resets.
- `POST /api/bankroll/reset` (back to $500; deletes wagers, slips, ledger and rewards; favorites and preferences stay) and `DELETE /api/profile` (deletes the profile and everything tied to it; the browser then starts a new one).
- **Path routing:** `/overview`, `/bets`, `/analytics`, `/community`, `/research`, `/odds`, `/stats`, `/injury-report`, `/live-games`, `/market-lab`, `/parlay-builder`, `/pick-analysis`, `/bankroll`, `/settings`. `/`, `/dashboard` and unknown paths open `/overview`; old `#hash` links redirect. `frontend/vercel.json` rewrites page paths to `index.html` (nginx already did).
- Dashboard shortcuts to Odds (sportsbooks with live prices), Stats and Injury report (key injuries across the leagues).
- A per-IP request budget across `/api` (`API_RATE_LIMIT`, default 1200 a minute) and a cap of 30 new profiles per IP per hour, since the API is now public.
- Migration `007_anonymous_profiles.sql`: `users.device_hash`; email and password become optional; refresh tokens cleared.

### Changed
- Every API route takes the device header instead of a bearer token (missing or malformed: 400, never 401).
- A new profile's first day has no daily visit reward, so first launch shows exactly $500 and $0 rewards. The reward is labelled "Daily visit".
- Settings edits a display name; email is gone. A warning appears when the browser can't save site data (private window).

### Removed
- Login, register, sign-out, the auth loading gate, token storage, refresh logic, 401 handling and the auth store.
- API: `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `GET /auth/me`; JWT verification; refresh cookies.
- The demo account and its seed; `JWT_SECRET`, `JWT_EXPIRES_IN`, `DEMO_EMAIL`, `DEMO_PASSWORD` settings; the `jsonwebtoken`, `bcryptjs` and `cookie-parser` dependencies.

## [2.0.0] - 2026-11-14

SharpStats becomes a sports research game with a simulated bankroll economy. Every visible metric now comes from real sportsbook, stats, injury and game data or from the user's own activity.

### Added
- **Simulated bankroll economy.** Every account starts with $500 of virtual bankroll (not real money, not withdrawable). Rewards: daily login $50; opening one of today's live games $100 (5 a day, $500 max); Stats, Injury report and Odds screen $25 each a day; player research $25; prop research $25; market tools (+EV, arbitrage, Market lab) $25; following a team or player $10 (once per item, 5 a day). Days reset at midnight US Eastern.
- Anti-abuse: rewards are recorded by the server when the real data is served (never claimed by the browser), unique per user, activity, day and item, with daily caps, a per-user database lock, live-game checks (the game must be today's or in progress) and once-per-item follow rewards.
- **Daily missions:** view 3 live games (+$75), research 2 player props (+$50), visit the Injury Report (+$25), check the Odds Screen (+$25).
- **Research** page (Workspace): every research tool with what it earns, today's earning limits, missions and reward history (date, time, item, amount).
- **Make A Bet** page (replaces Bet tracker): real moneyline, spread and total prices for every league, one tap to the bet slip, shortcuts to player props, alternate lines and NCAA futures, pending and settled bets, bet history with search, filters and Share pick.
- Bet slip: current bankroll, available funds, wager, potential return, payout, risk level (Low / Moderate / High / Very high) and a Place Bet → Confirm Bet step.
- **Live games** page in Research, with its own league picker (moved out of Stats).
- **Dashboard** (replaces the setup checklist): current bankroll, open bets, today's activity, live games available, daily missions, research rewards earned, bankroll growth chart and performance stats.
- Analytics from real wagers: ROI, win rate, units won/lost, best sport, best market, best sportsbook, longest and current win streak, biggest win, biggest loss.
- Tailing a community pick adds the same selection to your bet slip (open single simulated picks before their start).
- Reward toasts and live balance updates over the realtime stream.
- API: `GET /api/rewards`. `GET /api/analytics/summary` adds `settled_bets`, `total_bets`, `longest_win_streak`, `current_streak`, `biggest_win`, `biggest_loss`, `best_sport`, `best_market`, `best_sportsbook`, `rewards_earned`, `available`. `GET /api/bets` rows add `cancelled`. Pick views add `tail`. `GET /api/odds` accepts `context=slip`.
- Migration `005_bankroll_economy.sql`: `bankroll_rewards`, `archived_bets`, `archived_posts`, `archived_comments`, `archived_reactions`, the `reward` ledger kind, $500 / $10 bankroll defaults. Migration `006_counted_bets.sql`: the `counted_bets` view.

### Changed
- Navigation: Workspace (Overview, Make A Bet, Analytics, Community, Research), Research (Odds screen, Stats, Injury report, Live games, Market lab, Parlay builder, Pick analysis), Tools (Bankroll, Settings). Old `#bet-tracker` links and stored notifications open Make A Bet.
- The balance is `$500 + settled simulated P/L + research rewards`. The bankroll curve and ledger include rewards. Bankroll settings keep only unit size (default $10).
- Analytics, CLV and the bankroll curve ignore wagers cancelled before the start; history labels them "Cancelled".
- The demo account is created clean: $500, no history. The sign-in form is no longer prefilled with demo credentials.
- Parlay builder is a calculator that points to the bet slip for real parlays. Pick analysis sizes against your available bankroll.
- Empty states replace zero values across the dashboard, Analytics, Make A Bet and the slip ("No betting history yet", "No bets placed yet", …).

### Removed
- Manual bet logging, editing, deleting and self-reported results; CSV import; the manual score grader; Market lab's Track and Grade settled actions; the Odds screen's Track (+) action.
- Every export: bet CSV, Excel and PDF reports, and CSV export on the Odds screen, Stats (tables and player game logs) and Injury report. The `exceljs` and `pdfkit` dependencies.
- API: `POST /bets`, `PATCH /bets/:id`, `DELETE /bets/:id`, `POST /bets/import`, `POST /bets/grade`, `GET /bets/export`, `GET /bets/report/:format`. `PUT /bankroll` no longer accepts `starting_bankroll`.
- Demo sample bets, the demo $2,500 bankroll and the onboarding checklist.

### Fixed
- **Free-money exploit:** a simulated futures wager could be marked "won" right after it was placed. `POST /open-bets/:id/settle` now accepts only `push` (refund); `won` and `lost` return 403.
- A cancelled wager counted as a graded bet in ROI, win rate and settled stake.

## [1.8.0] - 2026-11-14

### Added
- Edit and delete manual bets from the Bet tracker (pencil and trash on each row, delete asks first). The bet form opens in edit mode with every field filled. Simulated wagers are marked "SIM" and stay read-only.
- "Log parlay to bet tracker" in the Parlay builder: opens the bet form with combined odds, stake, the legs as the event and a per-leg breakdown in notes.
- Page URLs: the current page is kept in the URL hash (`#bet-tracker`, `#odds-screen`, …). Refresh keeps your page, Back/Forward work, and deep links survive sign-in.
- Help center panel from the footer, with a guide to each page, keyboard shortcuts and responsible-gambling resources.
- ⌘K / Ctrl+K focuses bet search, as the header badge shows.
- Full-application audit report: `docs/APP_AUDIT.md`.

### Changed
- Light mode now covers every surface, pill, border and secondary text color, uses a darker green for text on light backgrounds, and is remembered between visits.
- Typing in the header search from any page opens the Bet tracker with the results.
- The Overview greeting follows the time of day. The footer shows the current year. The sidebar shows a red down arrow and "loss" when all-time results are negative.
- The bet form sends the chosen date as an ISO timestamp, so servers running in UTC store the time the user picked.
- LAN development no longer needs `VITE_API_URL`. Docs now say to leave it unset (the frontend uses the page's host).

### Fixed
- **Settling or editing a bet no longer wipes its other fields.** `PATCH /api/bets/:id` reset the bet date, bet type, market, league, pick, selection, line and notes whenever they weren't in the request (Zod 4 applies defaults inside `.partial()`). Only the fields sent are changed now.
- Saving all five favorite sports in Community settings failed ("Too big: expected array to have <=4 items"). The limit now matches the number of leagues.
- Tailing a community pick kept its "Tailed @handle" note. The bet form now also prefills closing odds, result and date from a draft.
- The Bankroll form could show and save placeholder values ($1,000 / $25) when opened before the bankroll had loaded.
- The footer "Help center" button did nothing.
- The floating Bet slip button covered the footer links on desktop.

## [1.7.0] - 2026-11-10

### Added
- **NCAA Division I men's basketball** (`ncaab`) as a league across Stats, Odds screen, Live games, Injury report, Market lab, Bet tracker and community settings. All 32 conferences and 365 programs come from the provider on every refresh, so a new season, realignment or a program moving to Division I needs no code change.
- NCAA team stats: offensive, defensive and net rating, tempo/pace, effective FG%, turnover %, offensive and total rebounding %, free throw rate, plus home, away and conference records.
- NCAA player stats: points, rebounds, assists, steals, blocks, minutes, FG%, 3P%, FT%, turnovers, PER, usage rate (derived), eFG% and TS%, with game logs, prop hit rates and Last 10 / Last 30 windows.
- Rankings panel on Stats → NCAAB: AP Top 25, Coaches Poll and NET, plus KenPom ratings when `KENPOM_API_KEY` is set. Conference standings for every conference.
- Team profiles for college teams show against-the-spread and over/under records (DraftKings closing lines), Last 5 / Last 10 form and strength of schedule.
- NCAA odds markets: moneyline, spread, total, 1st-half and 2nd-half markets, team totals, alternates and player props, across DraftKings, FanDuel, BetMGM, Caesars, ESPN BET, Fanatics, PrizePicks and Underdog. NCAA futures (national champion, Final Four, conference regular-season winners) on the Odds screen.
- Live tracker support for college games: halves, halftime, team stats, player leaders, win probability and live lines.
- **Simulated betting.** A bet slip (Odds screen → slip button next to any price) places simulated singles, parlays, same game parlays and futures. Nothing is wagered for real. The server re-prices every leg from the live board, rejects stale or moved prices, and reserves the stake against the bankroll.
- Simulated wagers are graded automatically from final scores every 5 minutes (`SIM_GRADING_MINUTES`), including half markets and basketball player props. Pushes and voided legs reduce a parlay; a wager can be cancelled for a refund until its first game starts.
- Bankroll now shows available balance, open exposure, risk %, units at risk and open positions, with a transaction ledger and bankroll curve.
- Simulation analytics on the Analytics page: profit curve, bankroll curve, ROI by sport, conference, bet type and sportsbook, NCAA splits, average CLV and average EV.
- API: `GET /api/ncaa/stats`, `/ncaa/players`, `/ncaa/teams`, `/ncaa/rankings`, `/ncaa/conferences`, `/ncaa/live-games`, `/ncaa/futures`; `POST /api/bet-slip`, `POST /api/bet-slip/quote`; `GET /api/open-bets`, `POST /api/open-bets/grade`, `POST /api/open-bets/:id/void`, `POST /api/open-bets/:id/settle`; `GET /api/bankroll/history`; `GET /api/sim/bets`, `GET /api/sim/analytics`.
- Migration `004_ncaa_sim_betting.sql`: `ncaa_conferences`, `ncaa_teams`, `ncaa_players`, `ncaa_rankings`, `ncaa_statistics`, `bet_slips`, `simulated_bets`, `simulated_bet_legs`, `bankroll_transactions`, the `open_wagers` view and `bets.source`.
- Settings: `KENPOM_API_KEY`, `KENPOM_API_URL`, `NCAA_API_URL`, `ESPN_CORE_API_URL`, `SIM_GRADING_MINUTES`, `SIM_AUTO_GRADING`.

### Changed
- `GET /api/bankroll` also returns `simulation` (available, exposure, risk %, pending bets).
- Simulated wagers appear in the Bet tracker with `source: "simulated"`. They can't be edited or deleted there (409); cancel or settle them under Simulated wagers.
- `POST /api/bets/grade` skips simulated wagers (they have their own grader) and now grades manually logged college basketball bets.

### Fixed
- Player game logs were empty for leagues whose provider labels the regular season on the category instead of the season type (college basketball).

## [1.6.1] - 2026-11-09

### Fixed
- Requests behind Railway (and other proxies) logged `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR`, and every visitor shared the proxy's rate-limit bucket. A few users could then lock everyone out of sign-in (30 attempts per 15 minutes in total). Express now trusts the proxy hops in front of it (`app.set("trust proxy", …)` before any middleware), so `req.ip` is the real client and each rate limiter counts per visitor.

### Added
- `TRUST_PROXY` setting: hop count (default `1` for Railway, Render or one Nginx; `2` for a Vercel rewrite in front of Railway), a subnet list, or `false` when the API is exposed directly. docker-compose defaults to `false`. `true` is mapped to `1` so clients can't spoof their IP.
- `GET /health` (and `/api/health`) now also returns `"service": "sharpstats-backend"`.

## [1.6.0] - 2026-11-09

### Added
- Community page (Workspace → Community) with Feed, Picks, Leaderboards and Profile tabs, plus bettor search.
- Share pending bets as picks from the Bet tracker. Picks snapshot odds, line and units (never dollars). They're locked when shared before the start time and verified when locked and graded from the final score. Visibility can be public, followers or private.
- Reactions on picks and posts (like, fire, lock, tail, fade), comments and share. Tail opens the bet slip pre-filled with the pick.
- Pick lists: popular, most tailed, trending props, sharp bettors, top winners and latest.
- Public profiles: handle, bio, favorite sports, record from shared picks (W-L-P, units, ROI, win %, verified count), performance chart, record by sport, followers and following, badges, followed teams, players and sportsbooks, tail/fade analytics and recent picks. Profiles can be made private.
- Follow bettors. Following teams, players and sportsbooks reuses Stats favorites and favorite sportsbooks, which now drive injury notifications and feed items.
- Activity feed (everyone or following): picks, big wins, badges, injury news, sharp line moves and ESPN headlines with trade/signing tags.
- Leaderboards: global and friends; units, ROI, win rate, props and sportsbooks; 7 days, 30 days and all time; minimum sample sizes and rank change.
- Gamification: 10 badges with progress, XP, levels, ranks (Rookie to Legend), a daily streak with milestone notifications, and a dashboard progress card.
- Notification center in the header with 14 notification types, live push, unread count, toasts, deep links and per-type preferences in Settings.
- Live game room in the game view: chat, game reactions, reactions on individual plays, live viewer count, and your pending bets on the game tracked live. A background scan sends "prop cashed live" notifications.
- Mobile bottom navigation bar and a first-run setup checklist on the dashboard.
- Realtime service (`/api/realtime/stream`, Server-Sent Events) with per-user and per-game topics.
- API: `/api/social/*`, `/api/notifications/*`, `/api/realtime/stream`, `/api/live-games/:id/chat|reactions|my-bets`.
- Migration `003_social_engagement.sql`: `user_profiles`, `user_preferences`, `follows`, `posts`, `comments`, `reactions`, `badges`, `achievements`, `notifications`, `feed_events`, `leaderboard_snapshots`, `live_game_events`, with matching Prisma models.
- `docs/REAL_COMPETITIVE_ANALYSIS.md`: comparison with Real Sports, feature gap audit, priority roadmap and plans.

### Changed
- Stored odds and injury alerts now also create feed events, and notifications for matching alert rules and followed players and teams.
- Bet result changes (manual or automatic grading) update shared picks, send result or prop-hit notifications and re-check badges.

## [1.5.0] - 2026-11-09

### Added
- Live Game Tracker (Stats → Live games) for the NBA, NFL, MLB and NHL. It refreshes every 15 seconds and has a manual refresh and a last-updated time. Each game shows status (pregame, live, halftime, end of quarter/period, final), clock, period or inning, possession, score, win probability and live moneyline, spread and total.
- Sport-specific live panels: NBA timeouts, team fouls and bonus; NFL down and distance and a red-zone flag; MLB balls, strikes, outs, base runners and pitcher/batter (pitch counts in the box score); NHL shots on goal, power play (NHL official API) and recent penalties.
- Game view with linescore, win probability chart, live team stats, player leaders, a box score by stat group, recent plays and a sportsbook comparison. The comparison shows current, opening and closing odds, movement from open, coverage for the eight tracked books, on-demand quarter markets and props, and ESPN's DraftKings opening and latest lines.
- Live player tracker: current game stats, projected finish, pace, hit probability, over progress and under cushion for each prop stat. Lines come from sportsbook props or can be entered by hand.
- Injury Report page (Research → Injury report, under Stats) with ESPN injury feeds for all four leagues. Filters by team, position, status, date updated and search. The table shows player, team, position, injury, status, expected return, last updated, source and impact.
- Injury betting impact model: importance, team rating change, projected and win impact, offensive, defensive, fantasy and prop impact, and teammates likely to gain usage.
- Team health dashboard showing active, questionable, returning and suspended players and a 0–100 health score.
- Player injury page: injury details, first-reported date, recorded history, recent news, practice participation and workload restrictions taken from the report notes, and the spread before vs. now on the team's next game.
- Injury alerts in the Odds screen alert feed: player ruled out, questionable upgraded or downgraded, return announcements and line-movement correlation. There is also an "Injury impact" tab on the Odds screen.
- API: `GET /api/live-games`, `/api/live-games/:id`, `/api/live-games/player/:id`, `/api/injuries`, `/api/injuries/player/:id`, `/api/injuries/team/:id`, `/api/injuries/impact`.
- Migration `002_live_games_injuries.sql`: `games`, `live_scores`, `player_game_stats`, `live_odds_snapshots`, `injuries`, `injury_history`, `injury_impact`, `team_health` (with matching Prisma models).
- Settings `INJURY_REFRESH_MINUTES`, `LIVE_PROVIDER_TIMEOUT_MS`, `NHL_API_URL`.

### Changed
- After a server restart, the live tracker uses ESPN's DraftKings lines until the next credit-paced odds refresh is due, instead of buying an immediate refresh.

## [1.4.1] - 2026-11-08

### Added
- `GET /health` returns `{ "status": "ok" }` for platform health checks such as Railway. `/api/health` still works.

### Fixed
- The API falls back to port 4000 when `PORT` is empty or not a number, instead of failing to start. Hosts like Railway that assign `PORT` work unchanged.

## [1.4.0] - 2026-11-08

### Added
- Credit pacing for The Odds API (`ODDS_CREDIT_PACING`, `ODDS_CREDITS_RESET_DAY`). Automatic refreshes are stretched so the remaining credits, less a 20% reserve for manual refreshes, game drawers and props, last until the monthly reset. The league you're viewing gets the budget first, and background refresh pauses when it can't be afforded. The Odds screen explains the current cadence, and `/api/odds/status` returns `pacing`.
- The last quota reading and refresh times are restored from `odds_refresh_log` on restart, so restarts don't trigger a burst of paid calls.

### Changed
- Steam, sharp and reverse-line-movement signals and all alerts now cover only games that haven't started. In-play prices still show.
- EV confidence drops by 30 points for in-play prices, because books update at different speeds.
- Refresh status text no longer assumes a fixed 30-second cadence.

### Fixed
- With the free plan (500 credits/month), the default 30-second and 30-minute background refreshes would have used up the monthly quota in about a day.

## [1.3.0] - 2026-11-08

### Added
- `ODDS_PROVIDER` setting: `theoddsapi` (primary), `espn` (keyless DraftKings only) or `auto`. If `theoddsapi` is set without `ODDS_API_KEY`, the server falls back to ESPN and the Odds screen and `/api/odds/status` show a warning.
- Reverse line movement (estimated): flags game lines that moved 2.5%+ implied (about a point) since open toward the underdog or under, backed by most books with history. Shown as an RLM badge, a Line movement panel and a new `reverse_move` alert type. The providers don't publish public ticket/handle splits, so the favorite and the over are treated as the public side.
- EV confidence rating (0–100 with reasons) based on sharp reference vs consensus, number of books, price freshness, odds length, prop status and edge size. Shown in the +EV scanner.
- Worst available price per selection, alongside the best price.
- Market range history: a new `odds_selection_history` table records best/worst price, market average and fair value whenever they change. The line history drawer adds a "Best vs worst" chart.
- Sportsbook comparison adds Edge and EV columns. The worst price shows on hover over Best.
- "Props only" filter toggle.
- `GET /api/odds/props` (alias of `/api/odds/player-props`). `/api/odds/history` returns `range`, `/api/odds/movement` returns `reverse`.
- Versioned SQL migrations: numbered files in `backend/src/db/migrations`, applied once in order inside a transaction, checksummed in `schema_migrations`, guarded by an advisory lock. Run on API startup and via `npm run db:migrate`. CI applies them.
- Browser tab icon (fixes the `favicon.ico` 404).

### Changed
- `odds.aggregate.service.ts` is renamed to `oddsAggregator.service.ts`.
- docker-compose passes `ODDS_PROVIDER` (default `theoddsapi`).

### Fixed
- `docs/API.md` listed the old Market Lab paths (`/odds`, `/odds/movement`) instead of `/odds/scan` and `/odds/snapshots`.

## [1.2.0] - 2026-11-08

### Added
- Real-time odds intelligence platform replacing the basic Odds Screen: dashboard metrics, a market board (current/opening odds, line move, best price, market average, implied and no-vig model probability, EV, arbitrage, Kelly and recommended stake), sportsbook comparison / line shopping, per-game drawer with every market, line-movement history charts, steam and sharp-money signals, +EV scanner (positive/strong/elite tiers with risk ratings), arbitrage scanner with stake sizing, player prop screener with L5/L10/season/home/away/opponent hit rates, real-time alerts with custom rules, CLV tracker with automatic closing-price capture, global search, favorite sportsbooks/markets/props and CSV export.
- Odds providers: The Odds API (DraftKings, FanDuel, BetMGM, Caesars, ESPN BET, Fanatics, BetRivers, PrizePicks, Underdog, Pinnacle as the sharp reference) and a keyless ESPN DraftKings fallback. Server polls every 30 seconds while the screen is open and pushes updates over Server-Sent Events.
- New tables: odds_games, odds_markets, odds_lines, odds_history, odds_line_movements, odds_ev_history, odds_arbitrage, odds_refresh_log, odds_alerts, odds_alert_rules, odds_favorites and the odds_player_props view.
- Stats research center under Research → Stats for NBA, NFL, MLB and NHL. It includes league leaders, sortable player tables by position group, and team tables with records, home/away splits, points for/against, offensive/defensive ranks and advanced metrics (NBA ratings and pace, NFL yards per play, MLB OPS and bullpen ERA, NHL special teams).
- Player profiles with bio card, season and form stats, game log, last-5/last-10 performance, home/away and opponent splits, prop research with editable lines and hit rates, trend and career history charts, and generated betting insights.
- Team profiles with scoring trend, splits, recent games, form insights and team leaders.
- Season / last 10 games / last 30 days windows; team, position, conference and division filters; player and team search; CSV export; player and team comparison; favorite players and teams.
- ESPN public stats and MLB Stats API adapters, with a server-side cache (memory plus the `stats_cache` table), a 15-minute background refresh, manual refresh, and stale-data fallback.
- `stats_cache` and `favorite_stats` tables and the matching Prisma models.
- ESLint (`npm run lint`) with TypeScript and React Hooks rules.
- GitHub Actions: CI now runs lint and separate backend/frontend builds on `main`, `develop`, `feature/**` and `fix/**`, then verifies the production Docker images; new `deploy.yml` (GHCR images on `main`, optional host webhook), `release.yml` (GitHub release from the changelog on `vX.Y.Z` tags) and `codeql.yml`.
- Release process docs: `docs/DEVLOG.md`, README environment-variable table and development workflow.

### Changed
- Market Lab's legacy endpoints moved: `GET /api/odds` → `GET /api/odds/scan` and `GET /api/odds/movement` → `GET /api/odds/snapshots`, so `/api/odds` serves the new odds platform. The bundled frontend is updated; external API clients must switch paths.
- docker-compose passes the new `ODDS_*` and `STATS_REFRESH_MINUTES` settings to the backend.

### Fixed
- Two React hook dependency issues that recomputed the dashboard's latest bets and the sportsbook comparison columns on every render.

### Security
- Dependabot weekly updates for npm, GitHub Actions and Docker base images, targeting `develop`.
- CodeQL `security-extended` analysis on `main`, `develop`, pull requests and weekly.
- CI fails if a `.env` file is committed. Provider keys (`ODDS_API_KEY`, `SPORTRADAR_API_KEY`) remain server-side environment variables.

## [1.1.1] - 2026-11-07

### Fixed
- Frontend API requests now use the configured Vite API URL, with network and HTTP failure diagnostics.
- Added LAN frontend origins to the API CORS allowlist and documented phone-on-Wi-Fi setup.
- Prevented local Vite environment files from entering the Docker build context.

## [1.1.0] - 2026-11-07

### Added
- Prisma schema/client for users, bets, bankroll, sportsbooks, favorites, analytics, odds snapshots, and refresh sessions.
- Prisma 7 PostgreSQL driver-adapter setup with an explicit project-local generated client and Prisma config.
- Rotating opaque refresh tokens in HTTP-only cookies with database revocation and 15-minute JWT access tokens.
- React Query remote-data caching and Zustand client auth state.
- Authenticated Excel and PDF report exports alongside CSV; CSV output neutralizes spreadsheet formulas.
- Jest service/API tests and a React component test.
- GitHub Actions CI, API/development/deployment docs, and feature release notes.

### Changed
- Docker backend build now includes Prisma schema/client generation.
- Docker now serves the production frontend through Nginx and prunes development dependencies from the backend image.
- Odds and analysis features are documented as quota-dependent, on-demand research rather than guaranteed predictions.

[Unreleased]: https://github.com/kailutherking/sharpstats-pro/compare/v1.7.0...HEAD
[1.7.0]: https://github.com/kailutherking/sharpstats-pro/compare/v1.6.1...v1.7.0
[1.6.1]: https://github.com/kailutherking/sharpstats-pro/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/kailutherking/sharpstats-pro/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/kailutherking/sharpstats-pro/compare/v1.4.1...v1.5.0
[1.4.1]: https://github.com/kailutherking/sharpstats-pro/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/kailutherking/sharpstats-pro/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/kailutherking/sharpstats-pro/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/kailutherking/sharpstats-pro/compare/0398248...v1.2.0
