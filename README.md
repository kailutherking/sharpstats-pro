# SharpStats Pro

A sports research and analytics platform built on real data. There's no sign-in: the app opens straight to the dashboard, and every browser gets an anonymous profile that starts with a **$500 Research Bankroll** for tracking decisions, earns more by researching real games, odds, stats, injuries and props, and wagers it on real sportsbook lines through a simulated bet slip graded from final scores. The bankroll is virtual: it isn't real money, can't be bought and can't be withdrawn. Under the hood: a React/TypeScript app, an Express API and PostgreSQL. Each browser keeps a random device ID in localStorage that links it to its profile (bankroll, bets, rewards, favorites, preferences); there are no accounts, passwords or tokens. Live odds need a configured provider key; without one the odds features fall back to ESPN's DraftKings lines or say that data is unavailable.

The Market Lab adds multi-book no-vig market estimates, player-prop boards, EV and arbitrage scans, per-user odds calibration, manual line-history snapshots, and fractional-Kelly portfolio caps. These research tools do not claim independent predictions or guaranteed opportunities when data is missing.

The Stats research center (Research → Stats) covers current-season NBA, NFL, MLB and NHL statistics: league leaders, sortable player and team tables, team records, home/away splits, offensive and defensive ranks, advanced team metrics, player profiles with game logs, splits, trend and history charts, prop hit-rate research, and auto-generated betting insights. It also includes player/team comparison and favorites. Data comes from ESPN's public stats feeds and the MLB Stats API (no key required), is cached server-side, and refreshes every 15 minutes.

The Odds Screen (Research → Odds screen) is a real-time sportsbook market board for NBA, NFL, MLB and NHL: line shopping across DraftKings, FanDuel, BetMGM, Caesars, ESPN BET, Fanatics, BetRivers, PrizePicks and Underdog; opening/current/peak prices and best/worst price with history charts; steam, sharp and (estimated) reverse line movement plus biggest movers; no-vig fair odds, +EV scanner with edge and a 0–100 confidence rating, arbitrage scanner; player prop hit rates; live alerts and a CLV tracker. Set `ODDS_API_KEY` ([The Odds API](https://the-odds-api.com)) for full multi-book coverage; without it, DraftKings game lines load from ESPN's public feed.

The Live Game Tracker (Research → Live games) follows today's NBA, NFL, MLB and NHL games every 15 seconds: score, clock, period or inning, possession, game status (pregame, live, halftime, end of quarter/period, final), win probability and live moneyline, spread and total. Sport-specific panels cover NBA timeouts and team fouls, NFL down and distance with a red-zone flag, MLB balls, strikes, outs, base runners and pitcher/batter, and NHL shots and power plays. Each game has team stats, leaders, a full box score, a win probability chart, a sportsbook comparison with opening, current and closing odds, and a live player tracker that projects each player's finish and the chance of clearing a prop line. Data comes from ESPN's public game feeds and the NHL's official API (no key); sportsbook prices come from the Odds screen.

The Injury Report (Research → Injury report) lists every injury for the four leagues from ESPN's injury feeds, refreshed every 5 minutes, with filters by team, position, status, update date and search. Each injury gets a betting impact estimate (importance, team rating and win probability change, offensive, defensive, fantasy and prop impact, and teammates likely to gain usage), team health scores, a player page with history, news, practice participation and workload notes, and the spread movement on the team's next game since the report. Status changes raise alerts (ruled out, upgraded, downgraded, returning, line movement) in the Odds screen's alert feed.

Community (Workspace → Community) adds a social layer around the research tools without replacing them. You can share pending simulated bets as picks; they're locked if shared before the game and verified when graded from the final score. Picks get likes, fire, lock, tail and fade reactions and comments. There are public profiles with records from shared picks (sizes in units, never dollars), follows, an activity feed (picks, big wins, injury news for players and teams you follow, sharp line moves, headlines) and leaderboards (ROI, win rate, units, props, sportsbooks). Badges, XP, levels and a daily streak reward research habits. A live notification center covers prop hits, injuries, line moves, EV, arbitrage and activity on your picks. Live games get a chat room, reactions on plays and a tracker for your own bets. See [docs/REAL_COMPETITIVE_ANALYSIS.md](./docs/REAL_COMPETITIVE_ANALYSIS.md) for the competitive analysis and roadmap.

**Games of the Day** (Research → Games of the Day, `/games-of-the-day`) picks, for NBA, NFL, MLB, NHL and NCAA men's basketball, the most compelling game on the next slate and five best bets: overall, underdog, player prop, total and same game parlay. Each pick shows the line, the model's number, expected value, edge, win probability, a 0–100 confidence and risk score, a ★–★★★★★ rating (Pass, Lean, Solid, Strong, Elite), reasons drawn from the data, a sportsbook comparison and an Add to slip button. The model blends a team-strength projection (scoring margin shrunk for small samples, last-10 form, home/away splits, back-to-backs, injury impact, plus net rating, pace, yards per play, ERA, bullpen ERA, OPS, power play and penalty kill where the league has them) with the no-vig market price, after calibrating it to each slate's market. The market carries most of the weight, because sportsbook lines already price in news. Picks refresh every 15 minutes; Refresh rebuilds now and loads player props for each Game of the Day (Odds API credits). When the data isn't there, a league shows "No qualifying Games of the Day available." The dashboard has a Games of the Day widget that never spends credits. Public betting %, DVOA, EPA, expected goals, FIP, wRC+, weather and probable pitchers aren't available from SharpStats' data sources; each league's "Model inputs" lists what is and isn't used.

**Research progression.** Good bets start with good research, so SharpStats rewards the research itself. Every profile starts with a **$500 Research Bankroll**, a virtual balance for tracking how research-backed decisions perform (not real money, never withdrawable) and earns **research credits** for research actions. Credits are recorded by the server when the real data loads, once per item per day (days reset at midnight US Eastern):

| Research action | Credit | Limit |
| --- | --- | --- |
| Live game review (today's game or one in progress) | $100 | 5 a day |
| Injury report review, line movement analysis, sportsbook price comparison, team trend review | $25 each | once a day each |
| League stats, player research, prop research, odds board, market scan (+EV, arbitrage, Market lab) | $25 each | once a day each |
| Watchlist addition (follow a team or player) | $10 | once per item, 5 a day |
| Daily check-in | $50 | once a day (from the profile's second day) |

Six **daily research objectives** follow a pre-game workflow: review the injury report (+$25), analyze line movement (+$25), compare sportsbook prices on 3 games (+$50), review 2 teams' trends (+$25), review 3 live games (+$75) and research 2 player props (+$50). Completing all six adds a +$100 session bonus. The **research streak** counts days with research (not app opens), with milestone credits at 3, 7, 14, 30, 60 and 100 days. Research also earns XP toward one **research level** (ranks Scout, Analyst, Strategist, Sharp, Master Analyst, shared with Community) and **research badges** (Injury Analyst, Line Watcher, Price Shopper, Film Room, Prop Scout, Trend Spotter, Full Desk, Centurion, Iron Researcher). Workspace → Research is the hub: objectives, level, streak, badges, credits and the research log. Design and audit: [docs/GAMIFICATION.md](./docs/GAMIFICATION.md).

**Make A Bet** backs your research with bets on real game lines, tracked in your Research Bankroll. It lists real game lines (moneyline, spread, total) for every league; tap a price to add it to the bet slip, which shows current bankroll, available funds, wager, potential return, payout and a risk level, and asks you to confirm. Player props, alternate and period lines and NCAA futures are added from the Odds screen. Placing a bet reserves the stake; grading from final scores pays winnings, returns pushes and keeps losses, and updates ROI, units, analytics, charts and the dashboard. Results can't be entered by hand: a wager the grader can't resolve can only be refunded. Analytics covers ROI, win rate, units, best sport, market and sportsbook, longest win streak, biggest win and biggest loss, with empty states until bets are graded.

Each page has its own URL (`#make-a-bet`, `#odds-screen`, …), ⌘K / Ctrl+K searches your bets, the footer's Help center explains each page, and the light/dark choice is remembered. See [docs/APP_AUDIT.md](./docs/APP_AUDIT.md) for the 1.8.0 audit.

> SharpStats Pro is an analytics tool, not financial advice or a guarantee of results. Validate all odds and wager information with your sportsbook. Bet responsibly.

## Requirements

- Node.js 20+
- npm 10+
- Docker Desktop (recommended), or PostgreSQL 15+

## Start with Docker

1. Copy `.env.example` to `.env`.
2. From the project root run `docker compose up --build`.
3. Open [http://localhost:5173](http://localhost:5173).
4. The dashboard opens with a fresh $500 profile for your browser. The profile menu (avatar) has Settings, Preferences, Theme, Reset Bankroll and Reset Application Data.
5. API health check: [http://localhost:4000/health](http://localhost:4000/health) returns `{ "status": "ok", "service": "sharpstats-backend" }` (also at `/api/health`).

The database schema, pending migrations (`backend/src/db/migrations`) and example sportsbooks are applied automatically on API startup; `npm run db:migrate --workspace backend` runs them on demand. The demo user is created on the first successful API start with a clean $500 bankroll and no history To reseed a fresh local database, run `docker compose down -v` and start it again (this removes local database data).

## Start without Docker

1. Create a PostgreSQL database, run `npm run db:migrate --workspace backend` (with `DATABASE_URL` set), then apply `backend/src/db/seed.sql`.
2. Copy `.env.example` to `.env` and set `DATABASE_URL` and `CLIENT_ORIGIN`.
3. Run `npm ci` from the root, `npm run prisma:generate --workspace backend`, then `npm run dev`.
4. Visit the frontend at port 5173; it opens on `/overview`.

To test on a phone on the same Wi-Fi, leave `VITE_API_URL` unset (the frontend calls the API on the host it was opened from), start Vite with `npm run dev --workspace frontend -- --host 0.0.0.0 --port 5175`, and open `http://<computer-LAN-IP>:5175` on the phone. See the [LAN development guide](./docs/DEVELOPMENT.md#access-from-a-phone-on-the-lan).

## Project structure

```text
backend/
  src/
    db/                 PostgreSQL baseline schema, numbered migrations, migration runner and seed data
    controllers/        Request validation and response mapping (odds platform)
    middleware/         Anonymous device profiles and request error handling
    providers/          The Odds API, ESPN odds/stats, MLB Stats API and Sportradar adapters
    routes/             Bets, analytics, bankroll, rewards, odds, stats, profile
    services/           Odds aggregation, line movement, EV, arbitrage, alerts, stats and app logic
    app.ts              Express application and route wiring
    server.ts           Process startup and graceful shutdown
frontend/
  src/
    components/         Shared layout, cards and charts; odds/ and stats/ feature components
    lib/                API client, typed models, formatters and the live odds stream hook
    pages/              Odds and Stats workspaces
    App.tsx             App shell, page routing (/overview, /bets, …) and navigation
    index.css           Tailwind theme and global styles
```

## Environment variables

Copy `.env.example` to `.env`. Secrets stay in `.env`, which git ignores; never commit real keys.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | local Postgres | PostgreSQL connection string |
| `TRUST_PROXY` | `1` (`false` in docker-compose) | Proxy hops in front of the API, so rate limits use the real client IP: `1` for Railway, Render or one Nginx; `2` for a Vercel rewrite in front of Railway; `false` when the API is exposed directly. `true` is not accepted |
| `PORT` | `4000` | API port (hosts such as Railway set `PORT` automatically) |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Production browser origins, comma-separated and exact (e.g. `https://sharpstats.app,https://www.sharpstats.app`). `http://localhost` and `127.0.0.1` on any port are always allowed |
| `CORS_VERCEL_PROJECT` / `CORS_VERCEL_TEAM` | `sharpstats` / `sharpstats` | Also allow this Vercel project's deployment URLs (`https://<project>.vercel.app`, `https://<project>-*-<team>.vercel.app`) so preview deployments work. `CORS_VERCEL_PROJECT=off` disables this |
| `API_RATE_LIMIT` | `1200` | Requests per minute per client IP across `/api` (the API is public) |
| `ODDS_PROVIDER` | `auto` (`.env.example`: `theoddsapi`) | `theoddsapi` (primary), `espn` (keyless DraftKings only) or `auto` (The Odds API when a key is set). `theoddsapi` without a key falls back to ESPN and shows a warning; so does a configured key that The Odds API rejects or that runs out of credits. Odds screen → Diagnostics shows which source is live |
| `ODDS_API_KEY` | empty | The Odds API key; enables every sportsbook, period/alternate markets, props, EV and arbitrage |
| `ODDS_REFRESH_SECONDS` | `30` | Refresh interval while the odds screen is open |
| `ODDS_BACKGROUND_REFRESH_MINUTES` | `30` | Refresh interval with no viewers (`0` disables) |
| `ODDS_SHARP_BOOK` | `pinnacle` | Reference book for fair prices and sharp moves |
| `ODDS_MIN_CREDITS` | `250` | Below this many provider credits, refreshes slow to every 10 minutes |
| `ODDS_CREDIT_PACING` | `true` | Stretch automatic refreshes so remaining credits (less a 20% reserve for manual refreshes, drawers and props) last until the reset; background refresh pauses when the budget can't cover it |
| `ODDS_CREDITS_RESET_DAY` | `1` | Day of the month (UTC) your The Odds API quota resets |
| `ODDS_EXTRA_BOOKS` | empty | Extra books as `key\|Name\|kind`, comma-separated |
| `SPORTRADAR_API_KEY` | empty | Sportradar schedule adapter example |
| `STATS_REFRESH_MINUTES` / `STATS_AUTO_REFRESH` | `15` / `true` | Stats cache refresh |
| `STATS_PROVIDER_TIMEOUT_MS` | `20000` | Stats and injury provider request timeout |
| `LIVE_PROVIDER_TIMEOUT_MS` | `12000` | Live game provider request timeout |
| `INJURY_REFRESH_MINUTES` | `5` | Injury report refresh interval (also the background sync that raises injury alerts) |
| `NHL_API_URL` | `https://api-web.nhle.com` | NHL official API (power-play situations) |
| `NCAA_API_URL` | `https://ncaa-api.henrygd.me` | NCAA.com JSON mirror used for NET rankings |
| `ESPN_CORE_API_URL` | `https://sports.core.api.espn.com` | NCAA futures and closing lines (ATS records) |
| `KENPOM_API_KEY` / `KENPOM_API_URL` | empty / `https://kenpom.com/api.php` | Optional KenPom ratings (paid KenPom API) |
| `SIM_GRADING_MINUTES` / `SIM_AUTO_GRADING` | `5` / `true` | Automatic grading of simulated wagers |
| `VITE_API_URL` | current host | Frontend API base URL (build time) |

## Development workflow

- Branches: `main` is production, `develop` is active development, and work happens on `feature/*` or `fix/*` branches merged into `develop`.
- Checks: `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` from the root. CI runs all of them, plus Docker image builds and `npm audit`, on every push and pull request.
- Releases follow [Semantic Versioning](https://semver.org). Update `CHANGELOG.md`, `RELEASE_NOTES.md` and `docs/DEVLOG.md`, merge `develop` into `main`, then push a `vX.Y.Z` tag that matches `package.json`. The release workflow publishes the GitHub release and versioned images to GitHub Container Registry.
- GitHub automation: `ci.yml`, `deploy.yml` (publishes images on `main`; set the `DEPLOY_WEBHOOK_URL` secret and `VITE_API_URL` variable to deploy), `release.yml`, `codeql.yml` and Dependabot (weekly npm, Actions and Docker updates against `develop`).

## Main API

All routes are prefixed with `/api`. Except for health, requests send `X-SharpStats-Device: <random browser ID>`; there are no accounts or tokens.

- No sign-in: every request sends `X-SharpStats-Device` (a random browser ID); `GET|PUT|DELETE /profile`, `POST /bankroll/reset`
- `GET /bets` (wager history; wagers are placed through `POST /bet-slip`)
- `GET /analytics/summary`, `GET /analytics/performance`
- `GET /bankroll`, `PUT /bankroll` (unit size only), `GET /bankroll/history`
- `GET /rewards` (research rewards, daily missions and history; records the daily visit)
- `GET /sportsbooks`, `GET /odds/model`, `GET /odds/risk`
- Market Lab: `GET /odds/scan`, `GET /odds/snapshots`
- Odds platform: `GET /odds`, `/odds/live`, `/odds/movement`, `/odds/arbitrage`, `/odds/ev`, `/odds/props` (alias `/odds/player-props`), `/odds/sportsbooks`, `/odds/history`, `/odds/game/:id`, `/odds/search`, `/odds/clv`, `/odds/status`, `/odds/stream` (Server-Sent Events), `POST /odds/refresh`, `GET|POST|PATCH|DELETE /odds/alerts/rules`, `GET /odds/alerts`, `GET|PUT /odds/favorites` (full table in [docs/API.md](./docs/API.md))
- `GET|PUT /profile`
- `GET /stats/:league` (`nba`, `nfl`, `mlb`, `nhl`, `ncaab`), `POST /stats/:league/refresh`, `GET /stats/player/:id`, `GET /stats/team/:id`, `GET|PUT /stats/favorites`
- NCAA men's basketball: `GET /ncaa/stats`, `/ncaa/players`, `/ncaa/teams`, `/ncaa/rankings`, `/ncaa/conferences`, `/ncaa/live-games`, `/ncaa/futures`
- Simulated betting (no real money): `POST /bet-slip`, `POST /bet-slip/quote`, `GET /open-bets`, `POST /open-bets/grade`, `POST /open-bets/:id/void`, `POST /open-bets/:id/settle` (refund only), `GET /sim/bets`, `GET /sim/analytics`
- Games of the Day: `GET /games-of-the-day`, `GET /games-of-the-day/:league` (`nba`, `nfl`, `mlb`, `nhl`, `ncaa`); `?refresh=true` rebuilds and loads props, `?preview=true` never spends Odds API credits
- Live games: `GET /live-games`, `GET /live-games/:id`, `GET /live-games/player/:id`
- Injuries: `GET /injuries`, `GET /injuries/player/:id`, `GET /injuries/team/:id`, `GET /injuries/impact`
- Community: `GET|PUT /social/me`, `/social/profiles/:handle`, `PUT /social/follows/:handle`, `/social/feed`, `/social/picks`, `/social/posts/:id` (reactions, comments), `/social/leaderboards`, `/social/achievements`
- Notifications and realtime: `GET /notifications`, `POST /notifications/read`, `GET|PUT /notifications/preferences`, `GET /realtime/stream` (Server-Sent Events); live game chat: `/live-games/:id/chat`, `/live-games/:id/reactions`, `/live-games/:id/my-bets`

The Market Lab normalizes The Odds API prices across books, calculates no-vig consensus probabilities, identifies positive expected value and theoretical arbitrage, and records line snapshots for movement comparisons. Line movement history accrues on explicit scans (up to six scans per minute; snapshots are retained for 30 days). Player props are optional because provider market availability and API quotas vary. Configure `ODDS_API_KEY` in `.env` for current odds and historical snapshots. Configure `SPORTRADAR_API_KEY` for the separate Sportradar schedule adapter example. Provider requests are made server-side so keys are not exposed in the browser. Review each provider's API plan, terms, and rate limits before use.

The personal odds-calibration model is a regularized logistic regression trained on a user's settled bet outcomes and odds. It remains disabled until there are at least 50 settled decisions; it calibrates odds, not player statistics or independent game features. Consensus probabilities require paired outcomes from multiple books. Kelly stake suggestions are fractional and portfolio-capped, not guarantees.

## Notes

### Simulated betting

The bet slip never places a real wager and never contacts a sportsbook. A slip is priced on the server from the live odds board, its stake is reserved against the simulated bankroll (`available = current bankroll - open exposure`), and the wager is graded from ESPN final scores. Each wager is also written to `bets` with `source = 'simulated'`, which is how bet history, analytics, CLV and community picks include it. The balance is `$500 + settled P/L + research rewards`; manual and imported bets from before 2.0.0 were moved to `archived_bets` (with their community picks in `archived_posts`) and no longer count.

### NCAA data sources

ESPN public feeds (teams, players, standings, polls, scores, DraftKings futures and closing lines), an NCAA.com JSON mirror for NET rankings, The Odds API for multi-book college odds (`basketball_ncaab`), and optionally the KenPom API. These feeds are unofficial for third-party use: review their terms before deploying commercially.

- There are no accounts. A browser's profile is reachable by anyone holding its device ID (stored only in that browser; the server keeps a SHA-256 hash), so treat it like a session cookie. Clearing site data starts a new profile. For a public deployment, use TLS and add operational monitoring.
- Wager results (`win`, `loss`, `push`) and profit/loss come only from the automatic grader. Export (CSV, Excel, PDF) and CSV import were removed in 2.0.0.
- Prisma 7 models core persistence and uses the PostgreSQL driver adapter; analytics and bet transactions retain parameterized PostgreSQL SQL. `backend/src/db/schema.sql` is the baseline; later changes are numbered migrations in `backend/src/db/migrations`. Both must stay aligned with the Prisma schema.
- See [API documentation](./docs/API.md), [development guide](./docs/DEVELOPMENT.md), [deployment guide](./docs/DEPLOYMENT.md), [changelog](./CHANGELOG.md), and [release notes](./RELEASE_NOTES.md).
