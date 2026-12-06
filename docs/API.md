# SharpStats Pro API

## Quick start

Start a local instance with [Docker](../README.md#start-with-docker) or [Node and PostgreSQL](../README.md#start-without-docker). Run the following commands from another terminal to check [health](#health) and open an [anonymous profile](#profiles-no-accounts).

<!-- docs-example: api-quick-start -->
```sh
api=http://localhost:4000/api
device_id=$(node -p 'require("node:crypto").randomUUID()')
curl --fail --silent --show-error --write-out '\n' "$api/health"
curl --fail --silent --show-error --write-out '\n' -H "X-SharpStats-Device: $device_id" "$api/profile"
```

The first response contains `"status": "ok"`. The second returns your new profile under `user`. Reuse the device ID to access that profile on subsequent requests.

## Health

See [Deployments](./LEARN.md#deployments) for when the API starts listening.

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Platform health check. Returns `{ "status": "ok", "service": "sharpstats-backend" }`. |
| GET | `/api/health` | Same response on the API base path. |

For requests with a JSON body, set `Content-Type: application/json`.

## Profiles (no accounts)

Send `X-SharpStats-Device: <id>` on profile-scoped routes, including streams. The ID must be 22–64 characters from `[A-Za-z0-9_-]`. A missing or malformed ID returns 400. Creating more than 30 profiles per client IP per hour returns 429. The [`API_RATE_LIMIT`](./CONFIGURATION.md#api_rate_limit) setting controls the request limit across `/api`. See [Anonymous profiles](./LEARN.md#anonymous-profiles) for how the browser keeps access to a profile.

| Method | Path | Description |
|---|---|---|
| GET | `/api/profile` | This profile: `{ user: { id, username, created_at } }` |
| PUT | `/api/profile` | `{ "username" }` sets the display name (2–40 characters) |
| DELETE | `/api/profile` | Reset Application Data: deletes the profile and everything tied to it (204) |
| POST | `/api/bankroll/reset` | Reset Bankroll: $500, no wagers, bet slips, ledger or rewards; favorites and preferences stay |

Removed in 3.0.0: `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `GET /auth/me`, the `Authorization: Bearer` header and the refresh cookie.

## Games of the Day

See [Research tools](./LEARN.md#research-tools).

| Method | Path | Description |
|---|---|---|
| GET | `/api/games-of-the-day` | Every league: `{ leagues, refreshMinutes, updatedAt, sportsbooks }` |
| GET | `/api/games-of-the-day/:league` | One league: `nba`, `nfl`, `mlb`, `nhl` or `ncaa` (NCAA men's basketball) |

Query: `refresh=true` rebuilds now and loads player props for each league's Game of the Day (rate limited to 3 a minute per profile; costs Odds API credits). `preview=true` never spends credits: it returns the last result, or builds from whatever odds are already loaded. Otherwise results are cached 15 minutes (2 minutes while a league's odds haven't loaded), and an empty board is loaded the way the Odds screen loads it (one featured-markets call, about 3 credits).

Each league: `status` (`ok`, `no_games`, `no_picks`, `unavailable`), `message` ("No qualifying Games of the Day available." when there's nothing), `slateDate` (the first US Eastern day with 3+ games in the next 4 days), `gamesEvaluated`, `gameOfDay` (game, both teams' records, last 10, venue record, adjusted margin, league metrics, injuries, rest, rank; current line and total; model line and total; home win probability; `recommended` pick; reasons), `bestBets` (`overall`, `underdog`, `total`, `prop`, `sgp`), `propNote`, `inputs` (`used` and `unavailable` model inputs), `oddsSource`, `oddsUpdatedAt`, `updatedAt`, `nextRefreshAt`.

A pick: `label`, `market`, `game`, `book` (best price), `american`, `decimal`, `line`, `projection`, `modelProbability`, `marketProbability` (no-vig), `winProbability` (blend), `ev`, `edge`, `edgePoints`, `confidence` and `risk` (0–100), `score`, `stars` (1–5) and `rating` (Pass, Lean, Solid, Strong, Elite), `reasons`, `comparison` (every book's line, odds and EV at the model probability) and `legs` (bet slip legs).

Model (`services/projectionEngine.ts`, `services/betRankingEngine.ts`): team rating = scoring margin per game × games / (games + k), plus last-10 form, venue split, 60% of the injury impact model's rating change and a back-to-back penalty; margin = home − away + home advantage; outcomes are normal around the projected margin and total. The model is scaled to the slate's market (least squares on margins, median offset on totals), then blended with the no-vig price on the log-odds scale (model weight 15–25% by league, capped so it moves the market by under 4 points at a coin flip). Confidence drops when the model is far from the market; such picks are capped at Solid. A bet needs positive EV and a Lean (★★) rating to qualify.

## Wagers and rewards

See [Research credits](./LEARN.md#research-credits) for how activity affects the Research Bankroll.

| Method | Path | Description |
|---|---|---|
| GET | `/api/bets` | Query example: `search=`. Wager history (newest first, up to 500). Each row has `source: "simulated"` and `cancelled: true` for wagers cancelled before the start |
| GET | `/api/rewards` | Research progress: `activities` (each research action's credit and today's limit), `objectives` (six daily research objectives with progress), `session` (done, total, complete, bonus, actions today), `streak` (current, best, researched today, last 7 days, next milestone and bonus), `progression` (XP, level, rank, XP in level, next rank), `history` (research log, last 30), `earnedToday`, `lifetimeEarned`, `researchActions`, `bankroll`. Calling it records the daily check-in |

Removed in 2.0.0: `POST /bets`, `PATCH /bets/:id`, `DELETE /bets/:id`, `POST /bets/import`, `POST /bets/grade`, `GET /bets/export`, `GET /bets/report/xlsx`, `GET /bets/report/pdf`.

Rewards are recorded by the research endpoints themselves after a successful response, never by a client claim. One row per item per day (US Eastern), with a per-user lock:

| Activity | Recorded by | Reward | Daily limit |
|---|---|---|---|
| `daily_login` | `GET /rewards` (daily visit; not on the profile's first day, so a new profile starts at exactly $500) | $50 | 1 |
| `live_game` | `GET /live-games/:id` for a game scheduled today or in progress | $100 | 5 |
| `stats_view` | `GET /stats/:league` | $25 | 1 |
| `injury_view` | `GET /injuries` | $25 | 1 |
| `odds_view` | `GET /odds` (not with `context=slip`, the Make A Bet list) | $25 | 1 |
| `player_research` | `GET /stats/player/:id`, `GET /injuries/player/:id` | $25 | 1 |
| `prop_research` | `GET /odds/history` for a player prop, `GET /live-games/player/:id` | $25 | 1 |
| `market_tool` | `GET /odds/ev`, `GET /odds/arbitrage`, `GET /odds/scan` | $25 | 1 |
| `follow` | `PUT /stats/favorites` with `favorite: true` | $10 | 5 (once per team or player, ever) |

Daily research objectives (bonus once a day): the injury report (+$25), line movement (+$25), prices on 3 distinct games (+$50), 2 distinct teams' trends (+$25), 3 distinct live games (+$75), 2 distinct player props (+$50); all six adds a +$100 session bonus (`kind: "mission"`, ref `full_session`). Research-streak milestones (3, 7, 14, 30, 60, 100 days) pay $50–$1,000 (`kind: "streak"`). New actions: `line_movement` (`GET /odds/movement`, `GET /odds/history` for game lines), `book_compare` (`GET /odds/game/:id`), `team_research` (`GET /stats/team/:id`, `GET /injuries/team/:id`), $25 once a day each. Research actions also update XP and badges (`GET /social/achievements`). Each reward is also written to the bankroll ledger (`kind: "reward"`) and pushed on the personal realtime stream as a `reward` event.

## Analytics and odds

See [Research tools](./LEARN.md#research-tools).

| Method | Path | Description |
|---|---|---|
| GET | `/api/analytics/summary` | Daily/weekly/monthly P/L, ROI, win rate, units, settled and total bets, longest and current streak, biggest win and loss, best sport/market/sportsbook, research rewards earned, available bankroll, CLV. Cancelled wagers are excluded |
| GET | `/api/analytics/performance` | Grouped league/sport/book/market performance and time series |
| GET | `/api/bankroll` | `{ bankroll, overview }`: stored bankroll and the live overview (available, exposure, risk %, open bets). `overview` was named `simulation` before 3.2.1 |
| PUT | `/api/bankroll` | `{ "unit_size" }` only; the starting bankroll is fixed at $500 |
| GET | `/api/odds/scan` | Query example: `sport=basketball_nba&includeProps=true`. Market Lab: provider market prices, no-vig multi-book consensus, EV and arbitrage |
| GET | `/api/odds/snapshots` | Market Lab: per-user historical price snapshots |
| GET | `/api/odds/model` | Personal odds-calibration status, sample size, minimum sample size, and Brier score. The model uses logistic regression on historical odds and win/loss outcomes. It requires 50 usable decisions. |
| GET | `/api/odds/risk` | Open risk and capped portfolio budget |
| GET | `/api/sportsbooks` | Books with user favorites |
| PUT | `/api/sportsbooks/:id/favorite` | Set a favorite |

Market Lab scans are limited to six requests per minute per IP. A scan stores price snapshots when the provider returns lines. The snapshots endpoint summarizes changes from the past seven days. Provider results, limits, and coverage depend on the configured API subscription.

## Stats research center

See [Research tools](./LEARN.md#research-tools).

`:league` is `nba`, `nfl`, `mlb`, `nhl` or `ncaab`. `window` is `season` (default), `last10` or `last30`.

| Method | Path | Description |
|---|---|---|
| GET | `/api/stats/:league` | Query example: `window=season`. League leaders, player tables by position group, team standings with advanced metrics and offensive/defensive ranks, filter options, `fetchedAt` |
| POST | `/api/stats/:league/refresh` | Query example: `window=season`. Bypass the cache and re-fetch from the providers |
| GET | `/api/stats/player/:id` | Query example: `league=nba&window=season`. Bio, season/window stats, game log, prop research metrics, betting insights, home/away and opponent splits, career history |
| GET | `/api/stats/team/:id` | Query example: `league=nba`. Team metrics, completed games, splits, form insights and team leaders |
| GET | `/api/stats/favorites` | The user's favorite players and teams across leagues |
| PUT | `/api/stats/favorites` | `{ league, entityType: "player" \| "team", entityId, name, teamAbbr, imageUrl, favorite }` |

Data comes from ESPN's public stats feeds, plus MLB Stats API relief splits for bullpen ERA. Responses are cached in memory and in the `stats_cache` table for `STATS_REFRESH_MINUTES` (default 15). A background job re-fetches every league on that interval. If a provider fails, the last saved copy is served with `stale: true`. Manual refreshes (`POST .../refresh`, or `refresh=true` on profile routes) are limited to six per minute. `last10`/`last30` form views recalculate stats from game logs for the highest-volume players in each position group. Team tables always use full-season data. NFL EPA and DVOA are not published by these providers and are listed in `unavailableMetrics`. Provider failures with no saved copy return 502.

## NCAA men's basketball

See [Sports data providers](./LEARN.md#sports-data-providers).

`ncaab` is also a valid `league` for `/stats/*`, `/live-games/*` and `/injuries/*`, and a valid `sport` for `/odds/*`.

| Method | Path | Description |
|---|---|---|
| GET | `/api/ncaa/stats` | Query example: `conference=&window=`. Team table (ratings, tempo, four factors), leaders and conference standings |
| GET | `/api/ncaa/players` | Query example: `team=&conference=&position=&search=&sort=&order=&limit=&offset=&window=`. Paged player stats (default 50, max 500 per page) |
| GET | `/api/ncaa/teams` | Query example: `conference=&search=&ranked=`. Teams with records and AP / Coaches / NET / KenPom ranks |
| GET | `/api/ncaa/rankings` | Query example: `poll=&limit=`. Polls (`ap`, `coaches`, `net`, `kenpom`) and the reason any poll is unavailable |
| GET | `/api/ncaa/conferences` | Query example: `conference=`. Standings for every conference (or one) |
| GET | `/api/ncaa/live-games` | Today's Division I slate with scores, clocks, win probability and lines |
| GET | `/api/ncaa/futures` | National title, Final Four and conference futures (DraftKings via ESPN) |

`/stats/team/:id?league=ncaab` adds `trends`: ATS and over/under records, Last 5 / Last 10 form and strength of schedule.

## Simulated betting

See [Research bankroll](./LEARN.md#research-bankroll).

No endpoint here places a real wager.

| Method | Path | Description |
|---|---|---|
| POST | `/api/bet-slip/quote` | Price a slip: current odds, payout, EV, risk %, and any `problems` |
| POST | `/api/bet-slip` | Place the slip. `409` when a price moved (resend the new `american`, or set `acceptOddsChanges`) or a market closed |
| GET | `/api/open-bets` | Open simulated wagers with legs, plus bankroll exposure |
| POST | `/api/open-bets/grade` | Grade your open wagers now (also runs on a schedule) |
| POST | `/api/open-bets/:id/void` | Cancel before the first game starts; the stake is refunded |
| POST | `/api/open-bets/:id/settle` | `{ "result": "push" }` refunds a future or a wager the grader could not match. `won` and `lost` return 403: results come only from final scores |
| GET | `/api/bankroll/history` | Query example: `limit=`. Bankroll overview, transaction ledger (stakes, payouts, refunds, rewards) and daily bankroll curve (graded wagers plus rewards) |
| GET | `/api/sim/bets` | Query example: `status=&sport=&limit=`. Simulated wager history |
| GET | `/api/sim/analytics` | ROI by sport, conference, bet type and sportsbook, NCAA splits, CLV, EV and the profit curve |

Slip body: `{ "mode": "single" | "parlay", "stake": 10, "legs": [{ "kind": "market", "sport": "ncaab", "gameId": "...", "selectionId": "...", "book": "draftkings", "american": -110, "stake": 25 }] }`. `selectionId` and `gameId` come from `/odds` selections. Singles carry `stake` per leg; a parlay uses the top-level `stake`. Futures legs are `{ "kind": "future", "marketId": "...", "outcome": "Duke", "american": 450, "stake": 10 }` and must be singles.

## Live game tracker

See [Research tools](./LEARN.md#research-tools).

`league` is `nba` (default), `nfl`, `mlb`, `nhl` or `ncaab`.

| Method | Path | Description |
|---|---|---|
| GET | `/api/live-games` | Query example: `league=nba`. Today's games (the current week for the NFL) with status, clock, period, possession, situation, team timeouts/fouls/shots, win probability and live moneyline/spread/total. `counts`, `fetchedAt`, `oddsUpdatedAt`, `refreshSeconds` (15). `refresh=true` skips the cache (12 per minute). |
| GET | `/api/live-games/:id` | Query example: `league=nba`. One game: everything above plus team stats, box score by stat group, leaders, recent plays, win probability series and `odds` (per-book current, opening and closing prices, movement from open, period markets if loaded, coverage of the eight tracked books, ESPN DraftKings open/latest). |
| GET | `/api/live-games/player/:id` | Query example: `league=nba&gameId=…`. Live player performance: current stats, game progress and per-prop current value, season average, pace, projected finish, line (sportsbook prop or `stat`+`line` override), hit probability, over progress and under cushion. |

Sources: ESPN scoreboard and summary feeds (scores, situations, box scores, ESPN win probability, DraftKings lines) and the NHL official API (power-play strength). Responses are cached for 10 seconds. Win probability falls back to the no-vig moneyline where ESPN doesn't publish one (NHL). Sportsbook prices come from the odds board and follow its credit-paced refresh schedule; viewing a game never buys extra refreshes. "Closing" is each book's last recorded price before the start time. Snapshots are stored in `games`, `live_scores`, `player_game_stats` and `live_odds_snapshots`.

Projection: projected finish = current + expected remaining production. The rate blends the season average with tonight's pace, weighted by game progress (NBA uses minutes played and season minutes per game). Hit probability treats the remaining production as Poisson (counting stats) or normal with stat-specific dispersion (points, yards).

## Injury report

See [Research tools](./LEARN.md#research-tools).

| Method | Path | Description |
|---|---|---|
| GET | `/api/injuries` | Query example: `league=nba`. Injury rows with impact, status counts, team health and filter options. Filters: `team`, `position`, `status` (comma-separated), `updated` (`24h`, `3d`, `7d`, `all`), `q`. "Active" (returning) rows are hidden unless `status` includes `Active`. `refresh=true` re-fetches (6 per minute). |
| GET | `/api/injuries/player/:id` | Query example: `league=nba`. Full details, first-reported date, recorded status timeline, past injuries, recent news (Rotowire via ESPN), practice participation and workload notes from the reports, and spread impact. |
| GET | `/api/injuries/team/:id` | Query example: `league=nba`. Team health (score, label, counts, key absences), its injuries, spread impact for the top absence and the recorded health trend. |
| GET | `/api/injuries/impact` | Query example: `league=nba&min=30&limit=25`. Key injuries (importance ≥ `min`, status weight ≥ 0.3) with spread movement on each team's next game. |

Statuses: Out, Doubtful, Questionable, Game Time Decision (from report notes), Probable, Day-to-Day, Injured Reserve, Suspended, Inactive and Active (listed but cleared, shown as Returning).

Impact model: season statistics are converted into team strength lost per game against a replacement-level player (NBA game score, NFL passing or scrimmage production by position, MLB OPS or ERA × innings, NHL points or save %). Importance (0–100) scales that loss to an elite absence for the league. Status weight sets how much applies to the next game (Out 100%, Doubtful 75%, Game Time Decision 50%, Questionable 40%, Day-to-Day 30%, Probable 10%). Win impact uses about 2.8% per point (NBA), 3% per point (NFL), 10% per run (MLB) and 20% per goal (NHL). Team health = 100 × Π(1 − 0.5 × importance × weight). These are rules of thumb, not a trained model; each row's `basis` explains its inputs.

Odds impact: each book's last spread at or before the report time vs. its current spread on the team's next game. When the report predates line tracking, the first tracked line is used and `baseline` is `tracking_start`. Movement after a report is a correlation, not proof the injury caused it.

Alerts (Odds screen alert feed, types `injury_out`, `injury_upgrade`, `injury_downgrade`, `injury_return`, `injury_line`): raised for players with importance ≥ 30 when the status changes between syncs, and when a key player's team spread moves a point or more against them after the report. The first sync after the tables are created only records a baseline. Reports are stored in `injuries`, `injury_history`, `injury_impact` and `team_health`.

## Community, notifications and realtime

See [Shared picks](./LEARN.md#shared-picks) for how the Community record works.

| Method | Path | Description |
|---|---|---|
| GET | `/api/social/me` | Your Community profile, onboarding state, and unread count. |
| PUT | `/api/social/me` | Update `handle`, `bio`, `avatarUrl`, `favoriteSports`, `isPublic`, or `onboardingDismissed`. Handles use 3–30 lowercase letters, digits, or underscores. |
| GET | `/api/social/achievements` | Research level, XP, streak, and badge progress. |
| GET | `/api/social/profiles/search` | Search public profiles by `q` (1–40 characters). |
| GET | `/api/social/profiles/:handle` | Public profile and pick record. |
| GET | `/api/social/profiles/:handle/:direction` | Follow list. Use `followers` or `following` for `:direction`. |
| PUT | `/api/social/follows/:handle` | Follow or unfollow using `{ following: boolean }`. |
| GET | `/api/social/feed` | Activity feed. See the filters below. |
| GET | `/api/social/picks` | Picks in `scope=all` or `following`. Sort by `popular` (default), `tailed`, `props`, `sharp`, `winners`, or `recent`. |
| GET | `/api/social/picks/shared-bets` | Map of your shared bet IDs to post IDs. |
| POST | `/api/social/picks` | Share a pending bet using `{ betId, body, visibility }`. Returns 201. |
| POST | `/api/social/posts` | Create a text post using `{ body, visibility }`. Returns 201. |
| GET | `/api/social/posts/:id` | Read a visible post. |
| DELETE | `/api/social/posts/:id` | Delete your post. Returns 204. |
| PUT | `/api/social/posts/:id/reactions` | Toggle a reaction using `{ reaction, enabled }`. |
| GET | `/api/social/posts/:id/comments` | List comments on a visible post. |
| POST | `/api/social/posts/:id/comments` | Add a comment using `{ body }`. Returns 201. |
| DELETE | `/api/social/comments/:id` | Delete your comment. Returns 204. |
| GET | `/api/social/leaderboards` | Rank by `metric` (`roi`, `winrate`, `units`, `props`), `period` (`7d`, `30d`, `all`), and `scope` (`global`, `following`). |
| GET | `/api/social/leaderboards/sportsbooks` | Sportsbook rankings for the selected `period`. |
| GET | `/api/notifications` | Notifications and unread count. Accepts `unread=true` and `limit` (default 30, maximum 100). |
| POST | `/api/notifications/read` | Mark up to 200 notifications read with `{ ids }`, or mark all with `{ all: true }`. |
| GET | `/api/notifications/preferences` | Read notification preferences. |
| PUT | `/api/notifications/preferences` | Update preferences using an object of notification types mapped to booleans. |
| GET | `/api/realtime/stream` | Server-Sent Events. Omit `topic` for personal updates or use `topic=game:<league>:<id>` for a game. |
| GET | `/api/live-games/:id/chat` | Game chat. Pass `league` in the query string. |
| POST | `/api/live-games/:id/chat` | Send a chat message using `{ league, body }`. |
| DELETE | `/api/live-games/chat/:messageId` | Delete your chat message. Returns 204. |
| POST | `/api/live-games/:id/reactions` | React to a game or play using `{ league, reaction, playId }`. |
| GET | `/api/live-games/:id/my-bets` | Your bets on a game, tracked live. Pass `league` in the query string. |

Posts and picks accept `public`, `followers`, or `private` visibility. The default is `public`.

- **Picks:** `POST /social/picks { betId, body, visibility }` shares a pending simulated bet. Pick views include `tail` (a bet slip leg: sport, gameId, selectionId, book, american) for open single-leg simulated picks before their start, so the Tail action adds the same selection to the follower's slip; the server re-prices it. Odds, line and size (units = stake ÷ unit size) are snapshotted when you share. `locked` = shared before the start time on the odds board; verified = locked and graded from the final score (`auto_graded`). Settled bets can't be shared (409).
- **Records and leaderboards** use public, settled picks only, at the shared odds. ROI = units won ÷ units risked. Rate leaderboards need 5 (7 days) or 10 (30 days / all time) settled picks; units needs 3. Rank change compares against a snapshot from about a day earlier.
- **Feed:** `GET /social/feed?scope=all|following&filter=all|picks|wins|injuries|market|news`. Injury items for `scope=following` are limited to players and teams in your Stats favorites. Market items are steam, sharp, reverse and arbitrage alerts above info severity. Headlines come from ESPN (cached 10 minutes), for your favorite sports or all four.
- **Notifications:** types `prop_hit`, `bet_result`, `injury`, `line_move`, `odds_change`, `positive_ev`, `arbitrage`, `follower`, `following_pick`, `reaction`, `comment`, `streak`, `achievement`, `news`. Odds types come from your alert rules; injury notifications come from your rules and your followed players/teams. Each notification is deduplicated per user. Read notifications older than 60 days are pruned.
- **Realtime:** `GET /realtime/stream` (personal: `notification`, `post`) and `?topic=game:<league>:<id>` (`chat`, `chat_deleted`, `reaction`, `presence`). Both send heartbeats every 20 seconds, with up to 6 streams per user.
- **Live game chat:** messages are up to 280 characters (10 per minute). Reactions: `fire`, `money`, `shock`, `clap`, `cold`, `lock` (40 per minute), one per user per play, or per 15 minutes for the game.
- **Rate limits:** posting, reacting and commenting are limited to 30 actions per minute per user.

## Error format

Errors use `{ "error": "..." }`. Validation errors may include a `details` field. Common statuses are 400 (invalid input), 403 (origin or action blocked), 404 (resource missing), 409 (conflict, such as odds changing), and 429 (rate limit).


## Odds intelligence platform

Send the [device header](#profiles-no-accounts) on these routes. `sport` is `nba` (default), `nfl`, `mlb`, `nhl`, or `ncaab`. Prices are American odds. See [Research tools](./LEARN.md#research-tools).

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/odds` | Market board: games, selections (every book's price with open/previous/peak/low, best and worst price, implied, no-vig fair, EV, edge, Kelly, confidence, arbitrage, steam/sharp/reverse-line-movement signals), dashboard metrics, markets, books, provider status and bankroll sizing. Filters: `category` (`game`, `period`, `team`, `alternate`, `prop`, `all`), `market`, `book`, `date` + `tzOffset`, `q`, `evOnly`, `arbOnly`, `live`, `pregame`, `gameId`, `limit`. |
| GET | `/api/odds/live` | Board restricted to games in progress, plus moves from the last 15 minutes. |
| GET | `/api/odds/game/:id` | Every market for one game (periods, team totals, alternates; `props=true` adds player props). |
| GET | `/api/odds/movement` | Biggest movers since open, steam, sharp and (estimated) reverse line movement, and the 24h movement feed (`gameId`, `market`, `hours`). |
| GET | `/api/odds/history` | Change-only price history for one selection by book (`sideId`, optional `book`), plus `range`: best/worst price, market average and fair value over time. |
| GET | `/api/odds/ev` | +EV prices with no-vig probability, fair odds, EV, edge, Kelly, confidence (0–100 with reasons), risk and tier (`minEv` as a fraction, `market`, `book`), plus 24h EV history. |
| GET | `/api/odds/arbitrage` | Open arbitrage with legs, stakes for `total`, calculated return at the quoted prices and rating, plus recently closed windows. |
| GET | `/api/odds/props` | Prop rows (best over/under, books, line move) with hit rates (L5, L10, season, home, away, vs opponent). Filters: `gameId`, `market`, `player`, `team`, `book`, `date`, `type` (`ou`/`yes`). |
| GET | `/api/odds/player-props` | Alias of `GET /api/odds/props`. |
| GET | `/api/odds/sportsbooks` | Registry with connection status, favorites and per-sport provider status. |
| GET | `/api/odds/status` | Provider status: active mode, `provider` setting (`ODDS_PROVIDER`), configuration `warning`, connection, last success/error, next refresh, credits remaining. |
| GET | `/api/odds/diagnostics` | Feed health for the internal Diagnostics view: `provider` (setting, mode, `apiKeyPresent`, warning, connected, credits), `scheduler`, `cache` (refresh-log database `healthy`/`error`), `totals` (games, markets, selections, sportsbooks, `lastRefreshAt`) and `sports[]` per league (source, `fallback`, last refresh/attempt/error, next refresh, games, games with lines, markets, books). Never returns the key and never calls a provider. |
| GET | `/api/odds/search` | Query example: `q=`. Global search across games, teams, players, props, markets and sportsbooks. |
| POST | `/api/odds/refresh` | Force a provider refresh (6 per minute). |
| GET | `/api/odds/stream` | Server-Sent Events: `ready`, `update`, `alerts`, `heartbeat`. |
| GET | `/api/odds/alerts` | Alerts from the last `hours` (default 24); `types`, `mine=true` for rule matches. |
| POST | `/api/odds/alerts/rules` | Create a custom alert rule. |
| PATCH | `/api/odds/alerts/rules/:id` | Set `active` to pause or resume the rule. |
| DELETE | `/api/odds/alerts/rules/:id` | Delete the rule. |
| GET | `/api/odds/favorites` | List favorite markets, props, and games. |
| PUT | `/api/odds/favorites` | Add or remove a market, prop, or game favorite. |
| GET | `/api/odds/clv` | Closing line value for your bets (closing CLV and live CLV vs current fair price). |

Provider selection and fallback are described under [`ODDS_PROVIDER`](./CONFIGURATION.md#odds_provider).

Signals: steam = 3+ books moving the same side within 10 minutes; sharp = the reference book (Pinnacle) leads or joins the move; reverse line movement (estimated) = a 2.5%+ implied move (about a point) since open toward the underdog or under, backed by most books with history. Public ticket and handle percentages are not available from the providers, so the favorite and the over are treated as the public side.

During [credit pacing](./CONFIGURATION.md#odds_credit_pacing), viewed leagues get the budget first and background refresh pauses when it cannot be afforded. The status response includes `pacing` (`intervalSeconds`, `resetAt`) when pacing is slower than [`ODDS_REFRESH_SECONDS`](./CONFIGURATION.md#odds_refresh_seconds). The last quota reading and refresh times are restored on restart.

In-play games: prices still show, but steam, sharp and reverse-line-movement signals and all alerts are limited to games that haven't started, and EV confidence drops by 30 for live prices.

The [odds scheduling reference](./CONFIGURATION.md#odds-scheduling) lists refresh intervals and on-demand cache windows.
