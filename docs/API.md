<a name="sharpstats-pro-api"></a>

# HTTP API reference

## Quick start

Start a local instance with [Docker](../README.md#start-with-docker) or [Node and PostgreSQL](../README.md#start-without-docker). From another terminal with Node.js and curl, call [API health](#get-apihealth) and [get a profile](#get-apiprofile).

<!-- docs-example: api-quick-start -->
```sh
api=http://localhost:4000/api
device_id=$(node -p 'require("node:crypto").randomUUID()')
curl --fail --silent --show-error --write-out '\n' "$api/health"
curl --fail --silent --show-error --write-out '\n' -H "X-SharpStats-Device: $device_id" "$api/profile"
```

The first response contains `"status": "ok"`. The second returns your new [anonymous profile](./LEARN.md#anonymous-profiles) under `user`. Reuse the device ID to access that profile on subsequent requests.

## Health

See [Deployments](./LEARN.md#deployments) for when the API starts listening.

### `GET /health`

Platform health check. Returns `{ "status": "ok", "service": "sharpstats-backend" }`.

[Deployments](./LEARN.md#deployments)

### `GET /api/health`

Same response on the API base path.

[Deployments](./LEARN.md#deployments)

<a name="profiles-no-accounts"></a>

## Profiles

### `X-SharpStats-Device`

Send `X-SharpStats-Device: <id>` on profile-scoped routes, including streams. The ID must be 22–64 characters from `[A-Za-z0-9_-]`. A missing or malformed ID returns 400. Creating more than 30 profiles per client IP per hour returns 429. The [`API_RATE_LIMIT`](./CONFIGURATION.md#api_rate_limit) setting controls the request limit across `/api`. See [Anonymous profiles](./LEARN.md#anonymous-profiles) for how the browser keeps access to a profile.

Signed-in browsers send `Authorization: Bearer <session>` instead, which takes precedence over the device header. An invalid or expired session returns 401. See [Accounts](#accounts).

### `GET /api/profile`

This profile: `{ user: { id, username, created_at } }`.

[Anonymous profiles](./LEARN.md#anonymous-profiles)

### `PUT /api/profile`

`{ "username" }` sets the display name (2–40 characters).

[Anonymous profiles](./LEARN.md#anonymous-profiles)

### `DELETE /api/profile`

Deletes this profile, and its account if it has one, with its data, including bets, preferences, and Community posts and picks. Returns 409 while a subscription you pay for, or one paid to you, is still active. Returns 204. The browser also clears its local ID and preferences when you use **Reset Application Data**.

[Anonymous profiles](./LEARN.md#anonymous-profiles)

### `POST /api/bankroll/reset`

Restores the $500 balance. Deletes all bets, including pending bets, along with bet slips, bankroll transactions, and research credits. Research level, streak, badges, favorites, and preferences are retained. Shared picks keep their audience and snapshot and lose their link to the original bet.

[Research Bankroll](./LEARN.md#research-bankroll)

## Accounts

Accounts are optional. Sign-in, registration and password routes allow 20 attempts per IP per 15 minutes; sign-in and reset requests also allow 10 per email. Passwords need 10–200 characters. Sessions last 30 days.

### `GET /api/account`

Whether this request is signed in, the account's email and verification state, its role, which features (email, payments, premium, registration) this server has turned on, and the operator's policy links.

[Accounts](./LEARN.md#accounts)

### `POST /api/account/register`

`{ email, password, over21: true }`. Turns the current anonymous profile into an account, keeping its data, and returns a session token. Returns 503 while sign-up is closed, which it is until [email is configured](./CONFIGURATION.md#resend_api_key). The device ID stops working for that profile. Returns 201.

[Accounts](./LEARN.md#accounts)

### `POST /api/account/login`

`{ email, password }`. Returns a session token. Wrong details return the same 401 whether or not the email exists.

[Accounts](./LEARN.md#accounts)

### `POST /api/account/logout`

Ends the session sent in `Authorization`. Returns 204.

[Accounts](./LEARN.md#accounts)

### `POST /api/account/password`

`{ current, next }`. Changes the password, ends every other session and returns a new session token. Needs an account.

[Accounts](./LEARN.md#accounts)

### `POST /api/account/forgot`

`{ email }`. Sends a reset link when the account exists and [email is configured](./CONFIGURATION.md#resend_api_key). Always returns 202, so it doesn't reveal who has an account.

[Accounts](./LEARN.md#accounts)

### `POST /api/account/reset`

`{ token, password }`. Sets a new password from an emailed link and ends existing sessions.

[Accounts](./LEARN.md#accounts)

### `POST /api/account/verify-email`

`{ token }`. Confirms the address from an emailed link.

[Accounts](./LEARN.md#accounts)

### `POST /api/account/resend-verification`

Sends a new confirmation link. `sent` is false when email isn't configured or the address is already confirmed. Needs an account.

[Accounts](./LEARN.md#accounts)

## Games of the Day

See [Research tools](./LEARN.md#research-tools).

### `GET /api/games-of-the-day`

Every league: `{ leagues, refreshMinutes, updatedAt, sportsbooks }`.

[Research tools](./LEARN.md#research-tools)

### `GET /api/games-of-the-day/:league`

One league: `nba`, `nfl`, `mlb`, `nhl` or `ncaa` (NCAA men's basketball).

[Research tools](./LEARN.md#research-tools)

### Game and pick response

Query: `refresh=true` rebuilds now and loads player props for each league's Game of the Day (rate limited to 3 a minute per profile; costs Odds API credits). `preview=true` never spends credits: it returns the last result, or builds from whatever odds are already loaded. Otherwise results are cached 15 minutes (2 minutes while a league's odds haven't loaded), and an empty board is loaded the way the Odds screen loads it (one featured-markets call, about 3 credits).

Each league: `status` (`ok`, `no_games`, `no_picks`, `unavailable`), `message` ("No qualifying Games of the Day available." when there's nothing), `slateDate` (the first US Eastern day with 3+ games in the next 4 days), `gamesEvaluated`, `gameOfDay` (game, both teams' records, last 10, venue record, adjusted margin, league metrics, injuries, rest, rank; current line and total; model line and total; home win probability; `recommended` pick; reasons), `bestBets` (`overall`, `underdog`, `total`, `prop`, `sgp`), `propNote`, `inputs` (`used` and `unavailable` model inputs), `oddsSource`, `oddsUpdatedAt`, `updatedAt`, `nextRefreshAt`.

A pick: `label`, `market`, `game`, `book` (best price), `american`, `decimal`, `line`, `projection`, `modelProbability`, `marketProbability` (no-vig), `winProbability` (blend), `ev`, `edge`, `edgePoints`, `confidence` and `risk` (0–100), `score`, `stars` (1–5) and `rating` (Pass, Lean, Solid, Strong, Elite), `reasons`, `comparison` (every book's line, odds and EV at the model probability) and `legs` (bet slip legs).

Model (`services/projectionEngine.ts`, `services/betRankingEngine.ts`): team rating = scoring margin per game × games / (games + k), plus last-10 form, venue split, 60% of the injury impact model's rating change and a back-to-back penalty; margin = home − away + home advantage; outcomes are normal around the projected margin and total. The model is scaled to the slate's market (least squares on margins, median offset on totals), then blended with the no-vig price on the log-odds scale (model weight 15–25% by league, capped so it moves the market by under 4 points at a coin flip). Confidence drops when the model is far from the market; such picks are capped at Solid. A bet needs positive EV and a Lean (★★) rating to qualify.

## Wagers and rewards

See [Research credits](./LEARN.md#research-credits) for how activity affects the Research Bankroll.

Removed in 2.0.0: `POST /bets`, `PATCH /bets/:id`, `DELETE /bets/:id`, `POST /bets/import`, `POST /bets/grade`, `GET /bets/export`, `GET /bets/report/xlsx`, `GET /bets/report/pdf`.

### `GET /api/bets`

Query example: `search=`. Wager history (newest first, up to 500). Each row has `source: "simulated"` and `cancelled: true` for wagers cancelled before the start.

[Research Bankroll](./LEARN.md#research-bankroll)

### `GET /api/rewards`

Research progress: `activities` (each research action's credit and today's limit), `objectives` (six daily research objectives with progress), `session` (done, total, complete, bonus, actions today), `streak` (current, best, researched today, last 7 days, next milestone and bonus), `progression` (XP, level, rank, XP in level, next rank), `history` (research log, last 30), `earnedToday`, `lifetimeEarned`, `researchActions`, `bankroll`. Calling it records the daily check-in.

[Research credits](./LEARN.md#research-credits)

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

### `GET /api/analytics/summary`

Daily/weekly/monthly P/L, ROI, win rate, units, settled and total bets, longest and current streak, biggest win and loss, best sport/market/sportsbook, research rewards earned, available bankroll, CLV. Cancelled wagers are excluded.

[Research tools](./LEARN.md#research-tools)

### `GET /api/analytics/performance`

Grouped league/sport/book/market performance and time series.

[Research tools](./LEARN.md#research-tools)

### `GET /api/bankroll`

`{ bankroll, overview }`: stored bankroll and the live overview (available, exposure, risk %, open bets). `overview` was named `simulation` before 3.2.1.

[Research Bankroll](./LEARN.md#research-bankroll)

### `PUT /api/bankroll`

Set `unit_size` to an amount greater than zero and at most 1,000,000. The Bankroll screen accepts amounts from $0.01. Returns the updated `bankroll`.

[Research Bankroll](./LEARN.md#research-bankroll)

### Market lab scanning

Market Lab scans are limited to six requests per minute per IP. A scan stores price snapshots when the provider returns lines. The snapshots endpoint summarizes changes from the past seven days. Provider results, limits, and coverage depend on the configured API subscription.

### `GET /api/odds/scan`

Query example: `sport=basketball_nba&includeProps=true`. Market Lab: provider market prices, no-vig multi-book consensus, EV and arbitrage.

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/snapshots`

Market Lab: per-user historical price snapshots.

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/model`

Personal odds-calibration status, sample size, minimum sample size, and Brier score. The model uses logistic regression on historical odds and win/loss outcomes. It requires 50 usable decisions.

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/risk`

Open risk and capped portfolio budget.

[Research tools](./LEARN.md#research-tools)

### `GET /api/sportsbooks`

Books with user favorites.

[Research tools](./LEARN.md#research-tools)

### `PUT /api/sportsbooks/:id/favorite`

Set a favorite.

[Research tools](./LEARN.md#research-tools)

## Stats research center

See [Research tools](./LEARN.md#research-tools).

`:league` is `nba`, `nfl`, `mlb`, `nhl` or `ncaab`. `window` is `season` (default), `last10` or `last30`.

### Stats cache and refresh

Data comes from ESPN's public stats feeds, plus MLB Stats API relief splits for bullpen ERA. Responses are cached in memory and in the `stats_cache` table for `STATS_REFRESH_MINUTES` (default 15). A background job re-fetches every league on that interval. If a provider fails, the last saved copy is served with `stale: true`. Manual refreshes (`POST .../refresh`, or `refresh=true` on profile routes) are limited to six per minute. `last10`/`last30` form views recalculate stats from game logs for the highest-volume players in each position group. Team tables always use full-season data. NFL EPA and DVOA are not published by these providers and are listed in `unavailableMetrics`. Provider failures with no saved copy return 502.

### `GET /api/stats/:league`

Query example: `window=season`. League leaders, player tables by position group, team standings with advanced metrics and offensive/defensive ranks, filter options, `fetchedAt`.

[Research tools](./LEARN.md#research-tools)

### `POST /api/stats/:league/refresh`

Query example: `window=season`. Bypass the cache and re-fetch from the providers.

[Research tools](./LEARN.md#research-tools)

### `GET /api/stats/player/:id`

Query example: `league=nba&window=season`. Bio, season/window stats, game log, prop research metrics, betting insights, home/away and opponent splits, career history.

[Research tools](./LEARN.md#research-tools)

### `GET /api/stats/team/:id`

Query example: `league=nba`. Team metrics, completed games, splits, form insights and team leaders.

[Research tools](./LEARN.md#research-tools)

### `GET /api/stats/favorites`

The user's favorite players and teams across leagues.

[Research tools](./LEARN.md#research-tools)

### `PUT /api/stats/favorites`

`{ league, entityType: "player" | "team", entityId, name, teamAbbr, imageUrl, favorite }`.

[Research tools](./LEARN.md#research-tools)

## NCAA men's basketball

See [Sports data providers](./LEARN.md#sports-data-providers).

`ncaab` is also a valid `league` for `/stats/*`, `/live-games/*` and `/injuries/*`, and a valid `sport` for `/odds/*`.

`/stats/team/:id?league=ncaab` adds `trends`: ATS and over/under records, Last 5 / Last 10 form and strength of schedule.

### `GET /api/ncaa/stats`

Query example: `conference=&window=`. Team table (ratings, tempo, four factors), leaders and conference standings.

[Sports data providers](./LEARN.md#sports-data-providers)

### `GET /api/ncaa/players`

Query example: `team=&conference=&position=&search=&sort=&order=&limit=&offset=&window=`. Paged player stats (default 50, max 500 per page).

[Sports data providers](./LEARN.md#sports-data-providers)

### `GET /api/ncaa/teams`

Query example: `conference=&search=&ranked=`. Teams with records and AP / Coaches / NET / KenPom ranks.

[Sports data providers](./LEARN.md#sports-data-providers)

### `GET /api/ncaa/rankings`

Query example: `poll=&limit=`. Polls (`ap`, `coaches`, `net`, `kenpom`) and the reason any poll is unavailable.

[Sports data providers](./LEARN.md#sports-data-providers)

### `GET /api/ncaa/conferences`

Query example: `conference=`. Standings for every conference (or one).

[Sports data providers](./LEARN.md#sports-data-providers)

### `GET /api/ncaa/live-games`

Today's Division I slate with scores, clocks, win probability and lines.

[Sports data providers](./LEARN.md#sports-data-providers)

### `GET /api/ncaa/futures`

National title, Final Four and conference futures (DraftKings via ESPN).

[Sports data providers](./LEARN.md#sports-data-providers)

## Simulated betting

See [Research bankroll](./LEARN.md#research-bankroll).

No endpoint here places a real wager.

### Bet slip request

Slip body: `{ "mode": "single" | "parlay", "stake": 10, "legs": [{ "kind": "market", "sport": "ncaab", "gameId": "...", "selectionId": "...", "book": "draftkings", "american": -110, "stake": 25 }] }`. `selectionId` and `gameId` come from `/odds` selections. Singles carry `stake` per leg; a parlay uses the top-level `stake`. Futures legs are `{ "kind": "future", "marketId": "...", "outcome": "Duke", "american": 450, "stake": 10 }` and must be singles.

### `POST /api/bet-slip/quote`

Price a slip: current odds, payout, EV, risk %, and any `problems`.

[Research Bankroll](./LEARN.md#research-bankroll)

### `POST /api/bet-slip`

Place the slip. `409` when a price moved (resend the new `american`, or set `acceptOddsChanges`) or a market closed.

[Research Bankroll](./LEARN.md#research-bankroll)

### `GET /api/open-bets`

Open simulated wagers with legs, plus bankroll exposure.

[Research Bankroll](./LEARN.md#research-bankroll)

### `POST /api/open-bets/grade`

Grade your open wagers now (also runs on a schedule).

[Research Bankroll](./LEARN.md#research-bankroll)

### `POST /api/open-bets/:id/void`

Cancel before the first game starts; the stake is refunded.

[Research Bankroll](./LEARN.md#research-bankroll)

### `POST /api/open-bets/:id/settle`

`{ "result": "push" }` refunds a future or a wager the grader could not match. `won` and `lost` return 403: results come only from final scores.

[Research Bankroll](./LEARN.md#research-bankroll)

### `GET /api/bankroll/history`

Query example: `limit=`. Bankroll overview, transaction ledger (stakes, payouts, refunds, rewards) and daily bankroll curve (graded wagers plus rewards).

[Research Bankroll](./LEARN.md#research-bankroll)

### `GET /api/sim/bets`

Query example: `status=&sport=&limit=`. Simulated wager history.

[Research Bankroll](./LEARN.md#research-bankroll)

### `GET /api/sim/analytics`

ROI by sport, conference, bet type and sportsbook, NCAA splits, CLV, EV and the profit curve.

[Research Bankroll](./LEARN.md#research-bankroll)

## Live game tracker

See [Research tools](./LEARN.md#research-tools).

`league` is `nba` (default), `nfl`, `mlb`, `nhl` or `ncaab`.

### Live scores and odds sources

Sources: ESPN scoreboard and summary feeds (scores, situations, box scores, ESPN win probability, DraftKings lines) and the NHL official API (power-play strength). Responses are cached for 10 seconds. Win probability falls back to the no-vig moneyline where ESPN doesn't publish one (NHL). Sportsbook prices come from the odds board and follow its credit-paced refresh schedule; viewing a game never buys extra refreshes. "Closing" is each book's last recorded price before the start time. Snapshots are stored in `games`, `live_scores`, `player_game_stats` and `live_odds_snapshots`.

### `GET /api/live-games`

Query example: `league=nba`. Today's games (the current week for the NFL) with status, clock, period, possession, situation, team timeouts/fouls/shots, win probability and live moneyline/spread/total. `counts`, `fetchedAt`, `oddsUpdatedAt`, `refreshSeconds` (15). `refresh=true` skips the cache (12 per minute). If the ESPN scoreboard fails, MLB and NHL use the leagues' official feeds (real scores, `source` naming the feed, a `notice`, game ids from that feed). Otherwise, with no recent copy, the list is built from the odds feed instead: real teams, start times, status and live lines, `score: null`, `source` naming The Odds API, and a `notice` saying scores are unavailable (otherwise `notice` is `null`).

[Research tools](./LEARN.md#research-tools)

### `GET /api/live-games/:id`

Query example: `league=nba`. One game: everything above plus team stats, box score by stat group, leaders, recent plays, win probability series and `odds` (per-book current, opening and closing prices, movement from open, period markets if loaded, coverage of the eight tracked books, ESPN DraftKings open/latest).

[Research tools](./LEARN.md#research-tools)

### `GET /api/live-games/player/:id`

Query example: `league=nba&gameId=…`. Live player performance: current stats, game progress and per-prop current value, season average, pace, projected finish, line (sportsbook prop or `stat`+`line` override), hit probability, over progress and under cushion.

[Research tools](./LEARN.md#research-tools)

### Live player projection

Projection: projected finish = current + expected remaining production. The rate blends the season average with tonight's pace, weighted by game progress (NBA uses minutes played and season minutes per game). Hit probability treats the remaining production as Poisson (counting stats) or normal with stat-specific dispersion (points, yards).

## Injury report

See [Research tools](./LEARN.md#research-tools).

### `GET /api/injuries`

Query example: `league=nba`. Injury rows with impact, status counts, team health and filter options. Filters: `team`, `position`, `status` (comma-separated), `updated` (`24h`, `3d`, `7d`, `all`), `q`. "Active" (returning) rows are hidden unless `status` includes `Active`. `refresh=true` re-fetches (6 per minute). If ESPN fails, MLB uses the MLB Stats API injured list (`source` says so); other leagues serve the last report from the database cache or the saved `injuries` table with `stale: true` and `fetchedAt` set to when it was saved.

[Research tools](./LEARN.md#research-tools)

### `GET /api/injuries/player/:id`

Query example: `league=nba`. Full details, first-reported date, recorded status timeline, past injuries, recent news (Rotowire via ESPN), practice participation and workload notes from the reports, and spread impact.

[Research tools](./LEARN.md#research-tools)

### `GET /api/injuries/team/:id`

Query example: `league=nba`. Team health (score, label, counts, key absences), its injuries, spread impact for the top absence and the recorded health trend.

[Research tools](./LEARN.md#research-tools)

### `GET /api/injuries/impact`

Query example: `league=nba&min=30&limit=25`. Key injuries (importance ≥ `min`, status weight ≥ 0.3) with spread movement on each team's next game.

[Research tools](./LEARN.md#research-tools)

### Injury status and impact

Statuses: Out, Doubtful, Questionable, Game Time Decision (from report notes), Probable, Day-to-Day, Injured Reserve, Suspended, Inactive and Active (listed but cleared, shown as Returning).

Impact model: season statistics are converted into team strength lost per game against a replacement-level player (NBA game score, NFL passing or scrimmage production by position, MLB OPS or ERA × innings, NHL points or save %). Importance (0–100) scales that loss to an elite absence for the league. Status weight sets how much applies to the next game (Out 100%, Doubtful 75%, Game Time Decision 50%, Questionable 40%, Day-to-Day 30%, Probable 10%). Win impact uses about 2.8% per point (NBA), 3% per point (NFL), 10% per run (MLB) and 20% per goal (NHL). Team health = 100 × Π(1 − 0.5 × importance × weight). These are rules of thumb, not a trained model; each row's `basis` explains its inputs.

Odds impact: each book's last spread at or before the report time vs. its current spread on the team's next game. When the report predates line tracking, the first tracked line is used and `baseline` is `tracking_start`. Movement after a report is a correlation, not proof the injury caused it.

Alerts (Odds screen alert feed, types `injury_out`, `injury_upgrade`, `injury_downgrade`, `injury_return`, `injury_line`): raised for players with importance ≥ 30 when the status changes between syncs, and when a key player's team spread moves a point or more against them after the report. The first sync after the tables are created only records a baseline. Reports are stored in `injuries`, `injury_history`, `injury_impact` and `team_health`.

## Community, notifications and realtime

See [Shared picks](./LEARN.md#shared-picks) for how the Community record works.

### `GET /api/social/me`

Your Community profile, onboarding state, and unread count.

[Community audience](./LEARN.md#community-audience)

### `PUT /api/social/me`

Update `handle`, `bio`, `avatarUrl`, `favoriteSports`, `isPublic`, or `onboardingDismissed`. Handles use 3–30 lowercase letters, digits, or underscores.

[Community audience](./LEARN.md#community-audience)

### `GET /api/social/links`

Your social links, including hidden ones.

[Community audience](./LEARN.md#community-audience)

### `PUT /api/social/links`

`{ links: [{ platform, url, username, isPublic }] }`. Replaces your links. Platforms: `instagram`, `x`, `discord`, `tiktok`, `youtube`, `twitch`, `facebook`, `threads`, `website`. Links must be `https` and, except for `website`, on that platform's own domain.

[Community audience](./LEARN.md#community-audience)

### `POST /api/social/reports`

`{ targetType, targetId, reason, details }`. Report a `post`, `comment` or `profile` for `spam`, `impersonation`, `harassment`, `fraud`, `misleading` or `other`. Returns 201.

[Community audience](./LEARN.md#community-audience)

### `GET /api/social/achievements`

Research level, XP, streak, and badge progress.

[Research credits](./LEARN.md#research-credits)

### `GET /api/social/profiles/search`

Search public profiles by `q` (1–40 characters).

[Community audience](./LEARN.md#community-audience)

### `GET /api/social/profiles/:handle`

Public profile and pick record.

[Community audience](./LEARN.md#community-audience)

### `GET /api/social/profiles/:handle/:direction`

Follow list. Use `followers` or `following` for `:direction`.

[Community audience](./LEARN.md#community-audience)

### `PUT /api/social/follows/:handle`

Follow or unfollow using `{ following: boolean }`.

[Community audience](./LEARN.md#community-audience)

### `GET /api/social/feed`

Activity feed. See the filters below.

[Community audience](./LEARN.md#community-audience)

### `GET /api/social/picks`

Picks in `scope=all` or `following`. Sort by `popular` (default), `tailed`, `props`, `sharp`, `winners`, or `recent`.

[Shared picks](./LEARN.md#shared-picks)

### `GET /api/social/picks/shared-bets`

Map of your shared bet IDs to post IDs.

[Shared picks](./LEARN.md#shared-picks)

### `POST /api/social/picks`

Share a pending bet you own using `{ betId, body, visibility }`. `betId` is a positive integer and `body` is an optional note up to 500 characters. See [visibility](#post-and-pick-visibility). Returns 201 with `{ post }`. An already shared or settled bet returns 409.

[Shared picks](./LEARN.md#shared-picks)

### `POST /api/social/posts`

Create a text post using `{ body, visibility }`. `body` is 1–500 characters after trimming. See [visibility](#post-and-pick-visibility). Returns 201 with `{ post }`.

[Community audience](./LEARN.md#community-audience)

### `GET /api/social/posts/:id`

Read a visible post.

[Community audience](./LEARN.md#community-audience)

### `DELETE /api/social/posts/:id`

Delete your post. A pick published from the odds board, or a shared bet with locked terms, is hidden instead: its result still counts in your verified record. Returns 204.

[Community audience](./LEARN.md#community-audience)

### `PUT /api/social/posts/:id/reactions`

Toggle a reaction using `{ reaction, enabled }`.

[Community audience](./LEARN.md#community-audience)

### `GET /api/social/posts/:id/comments`

List comments on a visible post.

[Community audience](./LEARN.md#community-audience)

### `POST /api/social/posts/:id/comments`

Add a comment using `{ body }`. Returns 201.

[Community audience](./LEARN.md#community-audience)

### `DELETE /api/social/comments/:id`

Delete your comment. Returns 204.

[Community audience](./LEARN.md#community-audience)

### `GET /api/social/leaderboards`

Rank by `metric` (`roi`, `winrate`, `units`, `props`), `period` (`7d`, `30d`, `all`), and `scope` (`global`, `following`).

[Community audience](./LEARN.md#community-audience)

### `GET /api/social/leaderboards/sportsbooks`

Sportsbook rankings for the selected `period`.

[Community audience](./LEARN.md#community-audience)

### `GET /api/notifications`

Notifications and unread count. Accepts `unread=true` and `limit` (default 30, maximum 100).

[Community audience](./LEARN.md#community-audience)

### `POST /api/notifications/read`

Mark up to 200 notifications read with `{ ids }`, or mark all with `{ all: true }`.

[Community audience](./LEARN.md#community-audience)

### `GET /api/notifications/preferences`

Read notification preferences.

[Community audience](./LEARN.md#community-audience)

### `PUT /api/notifications/preferences`

Update preferences using an object of notification types mapped to booleans.

[Community audience](./LEARN.md#community-audience)

### `GET /api/notifications/email-preferences`

Which notifications also go to your confirmed email address.

[Community audience](./LEARN.md#community-audience)

### `PUT /api/notifications/email-preferences`

Turn email on or off per type: `premium_pick`, `following_pick`, `follower`, `comment`, `comment_reply`, `pick_settled`, `subscription`, `payment_failed`, `creator_status`. Billing and creator-status emails start on; the rest start off.

[Community audience](./LEARN.md#community-audience)

### `GET /api/realtime/stream`

Server-Sent Events. Omit `topic` for personal updates or use `topic=game:<league>:<id>` for a game.

[Community audience](./LEARN.md#community-audience)

### `GET /api/live-games/:id/chat`

Game chat. Pass `league` in the query string.

[Research tools](./LEARN.md#research-tools)

### `POST /api/live-games/:id/chat`

Send a chat message using `{ league, body }`.

[Research tools](./LEARN.md#research-tools)

### `DELETE /api/live-games/chat/:messageId`

Delete your chat message. Returns 204.

[Research tools](./LEARN.md#research-tools)

### `POST /api/live-games/:id/reactions`

React to a game or play using `{ league, reaction, playId }`.

[Research tools](./LEARN.md#research-tools)

### `GET /api/live-games/:id/my-bets`

Your bets on a game, tracked live. Pass `league` in the query string.

[Research tools](./LEARN.md#research-tools)

### Post and pick visibility

See [Community audience](./LEARN.md#community-audience) for the audience choices in the app.

The create endpoints accept `public`, `followers`, or `private` for `visibility`. The request default is `public`. If the author's Community profile is private, the API stores the new item as `private` regardless of the requested value. Read `post.visibility` in the response for the saved value.

Changing a profile to private hides its existing posts and picks from other viewers. Changing it back to public restores access according to each item's stored visibility. An item saved as `private` remains visible only to its author. The API applies the same visibility rule to big-win feed items and `following_pick` notifications linked to a pick. New private picks do not notify followers.

### Community activity and notifications

- **Picks.** Pick views include a `tail` bet slip leg for eligible open, single-leg picks before their start. Tail adds the same selection to the viewer's slip at a price the server requotes. See [Shared picks](./LEARN.md#shared-picks) for the shared snapshot and verification.
- **Leaderboards.** Rankings use public, settled picks from public profiles at the shared odds. ROI is net units won divided by units risked. Rate leaderboards need 5 settled picks for 7 days or 10 for 30 days or all time. The units leaderboard needs 3. Rank change compares against a snapshot from about a day earlier. Profile pick records use the picks visible to the viewer.
- **Feed:** `GET /social/feed?scope=all|following&filter=all|picks|wins|injuries|market|news`. Injury items for `scope=following` are limited to players and teams in your Stats favorites. Market items are steam, sharp, reverse and arbitrage alerts above info severity. Headlines come from ESPN (cached 10 minutes), for your favorite sports or all four.
- **Notifications:** types `prop_hit`, `bet_result`, `injury`, `line_move`, `odds_change`, `positive_ev`, `arbitrage`, `follower`, `following_pick`, `reaction`, `comment`, `streak`, `achievement`, `news`, `premium_pick`, `pick_settled`, `comment_reply`, `subscription`, `payment_failed`, `creator_status`. A `premium_pick` notification names only the creator and league. Odds types come from your alert rules; injury notifications come from your rules and your followed players/teams. Each notification is deduplicated per user. Read notifications older than 60 days are pruned.
- **Realtime.** Personal streams emit `notification`, `post`, and `reward`. Game topics emit `chat`, `chat_deleted`, `reaction`, and `presence`. Both send heartbeats every 20 seconds, with up to 6 streams per user.
- **Live game chat:** messages are up to 280 characters (10 per minute). Reactions: `fire`, `money`, `shock`, `clap`, `cold`, `lock` (40 per minute), one per user per play, or per 15 minutes for the game.
- **Rate limits:** posting, reacting and commenting are limited to 30 actions per minute per user.

## Picks and creators

Every read applies the paywall in the database query. A premium pick the viewer can't read has `unlocked: false`. Its selection, line and analysis, and any field the creator didn't choose to preview, are returned as `null` or empty text. See [the preview fields](#premium-pick-previews).

Publishing, saving and studio changes allow 20 actions per minute per profile.

### `GET /api/picks`

Published picks, 20 per page. Filters: `access` (`free`, `premium`), `scope` (`all`, `following`, `mine`, `saved`), `sport`, `market`, `status` (`pending`, `settled`), `sort` (`recent`, `popular`) and `offset`. Returns `{ picks, nextOffset }`.

[Creators and premium picks](./LEARN.md#creators-and-premium-picks)

### `POST /api/picks`

Publish a pick before the event starts. With `source: "board"`, send `sport`, `gameId`, `selectionId`, `book`, `american`, `units`, `analysis`, and optionally `access: "premium"`, `previewFields` and `revealAfterSettlement`. The server prices the selection again from the odds board and returns 409 if the price moved. With `source: "manual"`, send the event details yourself; the pick is always free, labelled self-reported and left out of verified records. Premium needs an approved creator. Returns 201 with `{ post }`.

[Creators and premium picks](./LEARN.md#creators-and-premium-picks)

### `PUT /api/picks/:id/save`

`{ saved }`. Save a pick you can see, or remove it from your saved picks.

[Creators and premium picks](./LEARN.md#creators-and-premium-picks)

### `GET /api/picks/:id/revisions`

Earlier versions of the analysis, and any result corrections, with reasons and times. Locked picks return no earlier text.

[Verified records](./LEARN.md#verified-records)

### `POST /api/picks/:id/revisions`

`{ analysis, reason }`. Change your analysis. The earlier text is kept. The selection, line, odds, units and start time can't be changed.

[Verified records](./LEARN.md#verified-records)

### `POST /api/picks/:id/result`

`{ result }` (`win`, `loss`, `push`, `void`). Record the result of your own self-reported pick. Board picks are graded only from final scores.

[Verified records](./LEARN.md#verified-records)

### `GET /api/creators`

Discover creators, 24 per page. Filters: `category` (`all`, `trending`, `new`, `free`, `premium`, `followed`), `sport`, `market`, `q`, `maxPriceCents`, `sort` (`trending`, `followers`, `picks`, `roi`, `price`, `recent`) and `offset`. ROI sorting ranks creators with a large enough verified sample first.

[Creators and premium picks](./LEARN.md#creators-and-premium-picks)

### `GET /api/creators/premium-interest`

Whether you asked to be told when Premium Picks opens: `{ interested }`.

[Creators and premium picks](./LEARN.md#creators-and-premium-picks)

### `PUT /api/creators/premium-interest`

`{ interested }`. Join or leave that list. It reserves and charges nothing.

[Creators and premium picks](./LEARN.md#creators-and-premium-picks)

### Premium pick previews

A locked pick always shows its creator, sport, league, publication time, status and price to subscribe. The creator chooses which of `event`, `market`, `eventStart`, `odds`, `sportsbook` and `units` also appear; the default is `market` and `eventStart`. The selection, line, player and analysis are never part of a preview. With `revealAfterSettlement`, a pick opens to everyone once it settles.

A pick is readable by its author, by a subscriber whose paid access hasn't ended, and by someone holding a current promotional grant.

[Creators and premium picks](./LEARN.md#creators-and-premium-picks)

## Creator Studio

These routes need an account and act only on that account's own creator profile. While [Premium Picks are closed](./CONFIGURATION.md#premium_picks_enabled), applying, setting a plan, granting access and connecting a payout account return 503, as do publishing a premium pick and starting a checkout.

### `GET /api/creator-studio`

Application status and requirements, plan, audience, verified performance, revenue totals and recent activity.

[Creators and premium picks](./LEARN.md#creators-and-premium-picks)

### `POST /api/creator-studio/apply`

`{ headline, application, disclosure, acceptTerms: true }`. Apply to sell premium picks. An administrator decides. Returns 201.

[Creators and premium picks](./LEARN.md#creators-and-premium-picks)

### `PUT /api/creator-studio/profile`

`{ headline, disclosure }`.

[Creators and premium picks](./LEARN.md#creators-and-premium-picks)

### `PUT /api/creator-studio/plan`

`{ plan: { name, description, priceCents, trialDays } }`, or `{ plan: null }` to stop selling. Prices must fall inside the platform limits. Existing subscribers keep the price they agreed to.

[Creators and premium picks](./LEARN.md#creators-and-premium-picks)

### `GET /api/creator-studio/subscribers`

Paying subscribers and promotional grants. Never includes email addresses or payment details.

[Creators and premium picks](./LEARN.md#creators-and-premium-picks)

### `GET /api/creator-studio/earnings`

Payments, refunds, commission, your share and payouts, from Stripe's records.

[Creator payments](./LEARN.md#creator-payments)

### `POST /api/creator-studio/grants`

`{ handle, days }` (1–90, within the platform limit). Give someone free access to your premium picks. Returns 201.

[Creators and premium picks](./LEARN.md#creators-and-premium-picks)

### `DELETE /api/creator-studio/grants/:handle`

End a promotional grant. Returns 204.

[Creators and premium picks](./LEARN.md#creators-and-premium-picks)

### `POST /api/creator-studio/payout-account`

Returns a Stripe onboarding URL. Returns 503 while payments are off.

[Creator payments](./LEARN.md#creator-payments)

## Subscriptions and payments

Access is decided only by what Stripe reports in signed webhooks. No request from a browser can grant it. These routes return 503 while [payments are off](./CONFIGURATION.md#payments_enabled).

### `GET /api/subscriptions`

Your subscriptions, access dates and payment history. Works while payments are off.

[Creator payments](./LEARN.md#creator-payments)

### `POST /api/subscriptions/checkout`

`{ planId, acceptRecurring: true }`. Returns a Stripe Checkout URL. The price comes from the plan, not the request.

[Creator payments](./LEARN.md#creator-payments)

### `POST /api/subscriptions/portal`

Returns a Stripe customer portal URL for cards and receipts.

[Creator payments](./LEARN.md#creator-payments)

### `PUT /api/subscriptions/:id/cancellation`

`{ cancel }`. Cancel at the end of the paid period, or undo that before it ends.

[Creator payments](./LEARN.md#creator-payments)

### `POST /api/payments/webhook`

Stripe events. Needs a valid signature from [`STRIPE_WEBHOOK_SECRET`](./CONFIGURATION.md#stripe_webhook_secret) or [`STRIPE_CONNECT_WEBHOOK_SECRET`](./CONFIGURATION.md#stripe_connect_webhook_secret). Each event is processed once; a failure returns 500 so Stripe sends it again.

[Creator payments](./LEARN.md#creator-payments)

## Administration

These routes need an account with the `admin` role; everyone else gets 404. Every change is written to the audit log. The role is [granted from the command line](./PAYMENTS_AND_COMPLIANCE.md#create-the-first-administrator), never through the API.

### `GET /api/admin/revenue`

Payments, refunds, platform commission, creator share, disputes, active subscriptions and monthly totals.

[Creator payments](./LEARN.md#creator-payments)

### `GET /api/admin/users`

Search users with `q`, paged by `offset`.

[Creator payments](./LEARN.md#creator-payments)

### `PUT /api/admin/users/:id/restriction`

`{ reason }` stops the account publishing, commenting and subscribing; `{ reason: null }` lifts it.

[Creator payments](./LEARN.md#creator-payments)

### `GET /api/admin/creators`

Creators and applications, filtered by `status`.

[Creator payments](./LEARN.md#creator-payments)

### `PUT /api/admin/creators/:id/status`

`{ status, note }` with `approved`, `rejected` or `suspended`.

[Creator payments](./LEARN.md#creator-payments)

### `GET /api/admin/reports`

Reports by `status` (`open`, `actioned`, `dismissed`), plus accounts with unusual activity.

[Creator payments](./LEARN.md#creator-payments)

### `POST /api/admin/reports/:id/resolve`

`{ action, note }` with `dismiss`, `remove_content` or `none` (actioned without removing anything).

[Creator payments](./LEARN.md#creator-payments)

### `GET /api/admin/picks`

Recent published picks.

[Creator payments](./LEARN.md#creator-payments)

### `POST /api/admin/picks/:id/result`

`{ result, reason }`. Correct a wrong result. The correction appears in the pick's public history.

[Creator payments](./LEARN.md#creator-payments)

### `GET /api/admin/payments`

Payments and webhook events, including failures.

[Creator payments](./LEARN.md#creator-payments)

### `POST /api/admin/payments/:id/refund`

`{ amountCents, endAccess, reason }`. A null amount refunds the full payment.

[Creator payments](./LEARN.md#creator-payments)

### `GET /api/admin/settings`

Commission, price limits, minimum payout, trial and grace limits, refund policy and creator eligibility.

[Creator payments](./LEARN.md#creator-payments)

### `PUT /api/admin/settings`

Change any of those settings. Commission changes apply to new subscriptions.

[Creator payments](./LEARN.md#creator-payments)

### `GET /api/admin/audit`

The audit log, newest first.

[Creator payments](./LEARN.md#creator-payments)

## Error format

For requests with a JSON body, set `Content-Type: application/json`.

Errors use `{ "error": "..." }`. Validation errors may include a `details` field. Common statuses are 400 (invalid input), 401 (sign in needed or session ended), 403 (origin or action blocked), 404 (resource missing), 409 (conflict, such as odds changing), and 429 (rate limit).


## Odds intelligence platform

Send the [device header](#profiles-no-accounts) on these routes. `sport` is `nba` (default), `nfl`, `mlb`, `nhl`, or `ncaab`. Prices are American odds. See [Research tools](./LEARN.md#research-tools).

### Odds refresh and signals

Provider selection and fallback are described under [`ODDS_PROVIDER`](./CONFIGURATION.md#odds_provider).

Signals: steam = 3+ books moving the same side the same way within 10 minutes by at least 10 cents (15 for props), with no injury news and no game-wide re-pricing (see [steam classification](./SIGNAL_AGENTS.md#steam-classification)). `signals.steamAssessment` carries the evidence: `status` (`steam`, `possible_steam`, `market_adjustment`, `injury_related`, `price_move`, `unverified`), per-book moves with previous and current prices and timestamps, and reasons; sharp = the reference book (Pinnacle) leads or joins the move; reverse line movement (estimated) = a 2.5%+ implied move (about a point) since open toward the underdog or under, backed by most books with history. Public ticket and handle percentages are not available from the providers, so the favorite and the over are treated as the public side.

During [credit pacing](./CONFIGURATION.md#odds_credit_pacing), viewed leagues get the budget first and background refresh pauses when it cannot be afforded. The status response includes `pacing` (`intervalSeconds`, `resetAt`) when pacing is slower than [`ODDS_REFRESH_SECONDS`](./CONFIGURATION.md#odds_refresh_seconds). The last quota reading and refresh times are restored on restart.

In-play games: prices still show, but steam, sharp and reverse-line-movement signals and all alerts are limited to games that haven't started, and EV confidence drops by 30 for live prices.

The [odds scheduling reference](./CONFIGURATION.md#odds-scheduling) lists refresh intervals and on-demand cache windows.

### `GET /api/odds`

Market board: games, selections (every book's price with open/previous/peak/low, best and worst price, implied, no-vig fair, EV, edge, Kelly, confidence, arbitrage, steam/sharp/reverse-line-movement signals), `validation` (`ev` and `steam`: every check of the [signal validation gate](./SIGNAL_AGENTS.md#signal-validation-gate) with `pass` and `detail`; `tier` and `signals.steam` are set only when validation passes), dashboard metrics, markets, books, provider status and bankroll sizing. Filters: `category` (`game`, `period`, `team`, `alternate`, `prop`, `all`), `market`, `book`, `date` + `tzOffset`, `q`, `evOnly`, `arbOnly`, `live`, `pregame`, `gameId`, `limit`.

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/live`

Board restricted to games in progress, plus moves from the last 15 minutes.

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/game/:id`

Every market for one game (periods, team totals, alternates; `props=true` adds player props).

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/movement`

Biggest movers since open, steam, sharp and (estimated) reverse line movement, and the 24h movement feed (`gameId`, `market`, `hours`).

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/history`

Change-only price history for one selection by book (`sideId`, optional `book`), plus `range`: best/worst price, market average and fair value over time.

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/ev`

+EV prices with no-vig probability, fair odds, EV, edge, Kelly, confidence (0–100 with reasons), risk and tier (`minEv` as a fraction, `market`, `book`), plus 24h EV history.

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/arbitrage`

Open arbitrage with legs, stakes for `total`, calculated return at the quoted prices and rating, plus recently closed windows.

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/props`

Prop rows (best over/under, books, line move) with hit rates (L5, L10, season, home, away, vs opponent). Filters: `gameId`, `market`, `player`, `team`, `book`, `date`, `type` (`ou`/`yes`).

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/player-props`

Alias of `GET /api/odds/props`.

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/sportsbooks`

Registry with connection status, favorites and per-sport provider status.

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/status`

Provider status: active mode, `provider` setting (`ODDS_PROVIDER`), configuration `warning`, connection, last success/error, next refresh, credits remaining.

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/diagnostics`

Feed health for the Odds screen Diagnostics tab: `provider` (setting, mode, `apiKeyPresent`, warning, connected, credits), `scheduler`, `cache` (refresh-log database `healthy`/`error`), `totals` (games, markets, selections, sportsbooks, `lastRefreshAt`) and `sports[]` per league (source, `fallback`, last refresh/attempt/error, next refresh, games, games with lines, markets, books). Never returns the key and never calls a provider.

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/search`

Query example: `q=`. Global search across games, teams, players, props, markets and sportsbooks.

[Research tools](./LEARN.md#research-tools)

### `POST /api/odds/refresh`

Force a provider refresh (6 per minute).

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/stream`

Server-Sent Events: `ready`, `update`, `alerts`, `heartbeat`.

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/alerts`

Alerts from the last `hours` (default 24); `types`, `mine=true` for rule matches.

[Research tools](./LEARN.md#research-tools)

### `POST /api/odds/alerts/rules`

Create a custom alert rule.

[Research tools](./LEARN.md#research-tools)

### `PATCH /api/odds/alerts/rules/:id`

Set `active` to pause or resume the rule.

[Research tools](./LEARN.md#research-tools)

### `DELETE /api/odds/alerts/rules/:id`

Delete the rule.

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/favorites`

List favorite markets, props, and games.

[Research tools](./LEARN.md#research-tools)

### `PUT /api/odds/favorites`

Add or remove a market, prop, or game favorite.

[Research tools](./LEARN.md#research-tools)

### `GET /api/odds/clv`

Closing line value for your bets (closing CLV and live CLV vs current fair price).

[Research tools](./LEARN.md#research-tools)
