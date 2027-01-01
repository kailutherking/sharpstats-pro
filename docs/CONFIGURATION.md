# Configuration reference

Set backend variables in the project-root `.env` for local development or in the runtime environment for a hosted API. The [environment template](../.env.example) shows common local values. Keep keys in the backend environment and outside Git. [Deployments](./LEARN.md#deployments) describes when each service reads its settings.

## Runtime and database

### `DATABASE_URL`

PostgreSQL connection URL for the API, migration CLI, and Prisma. Set it explicitly. The local template uses the `sharpstats` database and credentials. [Docker Compose](./DEPLOYMENT.md#docker-compose) supplies a URL on the Compose network.

[Deployments](./LEARN.md#deployments)

### `ENV_FILE`

Path to a dotenv file for the backend server, migration CLI, and Prisma CLI. Defaults to `../.env` relative to the backend process's working directory. Set it in the process environment before startup to load another file.

[Deployments](./LEARN.md#deployments)

### `NODE_ENV`

Backend runtime mode. The SQL pool enables TLS when this equals `production`, and Prisma logs warnings in `development`. The backend image sets `production`; Compose defaults to `development`.

[Deployments](./LEARN.md#deployments)

### `PORT`

Backend listening port. Defaults to `4000`; Railway injects the port. The frontend's local fallback uses port `4000`.

[Deployments](./LEARN.md#deployments)


## Request handling

### `TRUST_PROXY`

Number of trusted proxy hops, or an Express subnet list. Defaults to one hop. Use `false` for a directly exposed API, `1` for direct Railway, or `2` when Vercel rewrites API requests to Railway. `0` and `off` also disable proxy trust. The value `true` resolves to one hop.

[Deployments](./LEARN.md#deployments)

### `API_RATE_LIMIT`

Requests per minute, per client IP, across `/api`. Defaults to `1200`; some routes have additional limits.

[Deployments](./LEARN.md#deployments)

### `CLIENT_ORIGIN`

Comma-separated frontend origins, including scheme and any non-default port. The app matches these origins after trimming whitespace and trailing slashes and lowercasing them. The runtime list is empty when unset. HTTP loopback origins on any port, two specific LAN hosts on development ports, and matching Vercel deployments are included separately. The local template sets `http://localhost:5173`.

[Deployments](./LEARN.md#deployments)

### `CORS_VERCEL_PROJECT`

Project slug for the Vercel origin pattern. Defaults to `sharpstats`. Allows `https://<project>.vercel.app` and, with the team setting, `https://<project>-<deployment-or-branch>-<team>.vercel.app`. Set `off` to disable the pattern.

[Deployments](./LEARN.md#deployments)

### `CORS_VERCEL_TEAM`

Team slug used in the [Vercel origin pattern](#cors_vercel_project). Defaults to `sharpstats`.

[Deployments](./LEARN.md#deployments)

### `VITE_API_URL`

Public API base embedded in the frontend build. For a full URL, include the `/api` path. A bare domain becomes `https://<domain>/api`. A relative path works when a reverse proxy serves the API on the frontend origin. Leading and trailing whitespace and trailing slashes are removed. If blank or unset, the browser calls `http://<frontend-hostname>:4000/api`. Set this in the frontend environment, as a Docker build argument, or as a repository variable for the image workflows.

[Deployments](./LEARN.md#deployments)


## Provider credentials and feeds

See [Sports data providers](./LEARN.md#sports-data-providers) for provider roles. Provider override URLs are backend settings.

### `ODDS_PROVIDER`

Odds board mode, with a runtime default of `auto`. `auto` uses The Odds API when a key is present and ESPN otherwise. `espn` uses the keyless ESPN feed. `theoddsapi` requests The Odds API and falls back to ESPN with a warning when the key is missing. It also falls back to ESPN when a configured key is rejected, runs out of credits, or the provider is down and there are no Odds API prices from the last 15 minutes. Odds screen → Diagnostics (`GET /api/odds/diagnostics`) shows which source is live. The template and Compose default to `theoddsapi`.

[Sports data providers](./LEARN.md#sports-data-providers)

### `ODDS_API_KEY`

The Odds API subscription key. Defaults to empty. Book, market, and prop availability depends on the subscription and the sport.

[Sports data providers](./LEARN.md#sports-data-providers)

### `ODDS_API_URL`

The Odds API base URL. Defaults to `https://api.the-odds-api.com/v4`.

[Sports data providers](./LEARN.md#sports-data-providers)

### `ODDS_PROVIDER_TIMEOUT_MS`

Odds board provider request timeout in milliseconds. Defaults to `15000`, with a minimum of `2000`.

[Sports data providers](./LEARN.md#sports-data-providers)

### `SPORTRADAR_API_KEY`

Subscription key for the Sportradar schedule adapter. Defaults to empty.

[Sports data providers](./LEARN.md#sports-data-providers)

### `ESPN_SITE_API_URL`

ESPN site feed base URL. Defaults to `https://site.api.espn.com`.

[Sports data providers](./LEARN.md#sports-data-providers)

### `ESPN_WEB_API_URL`

ESPN web feed base URL used by stats and injuries. Defaults to `https://site.web.api.espn.com`.

[Sports data providers](./LEARN.md#sports-data-providers)

### `ESPN_CORE_API_URL`

ESPN core feed base URL used by NCAA markets and results. Defaults to `https://sports.core.api.espn.com`.

[Sports data providers](./LEARN.md#sports-data-providers)

### `MLB_STATS_API_URL`

MLB Stats API base URL. Defaults to `https://statsapi.mlb.com`. Used for bullpen splits, and as the backup for MLB scores (live games, Games of the Day results, wager grading) and the MLB injured list when ESPN fails. No key needed.

[Sports data providers](./LEARN.md#sports-data-providers)

### `NHL_API_URL`

NHL API base URL. Defaults to `https://api-web.nhle.com`. Used for power plays and shots, and as the backup for NHL scores (live games, Games of the Day results, wager grading) when ESPN fails. No key needed.

[Sports data providers](./LEARN.md#sports-data-providers)

### `NCAA_API_URL`

NCAA.com JSON mirror base URL for NET rankings. Defaults to `https://ncaa-api.henrygd.me`.

[Sports data providers](./LEARN.md#sports-data-providers)

### `KENPOM_API_URL`

KenPom ratings endpoint. Defaults to `https://kenpom.com/api.php`.

[Sports data providers](./LEARN.md#sports-data-providers)

### `KENPOM_API_KEY`

Optional KenPom subscription key. Defaults to empty, which leaves KenPom ratings unavailable.

[Sports data providers](./LEARN.md#sports-data-providers)

### `STATS_PROVIDER_TIMEOUT_MS`

Stats, injury, and NCAA provider request timeout in milliseconds. Defaults to `20000`.

[Sports data providers](./LEARN.md#sports-data-providers)

### `LIVE_PROVIDER_TIMEOUT_MS`

Live game provider request timeout in milliseconds. Defaults to `12000`.

[Sports data providers](./LEARN.md#sports-data-providers)


## Odds scheduling

See [Research tools](./LEARN.md#research-tools) for the prices and markets these settings affect.

### `ODDS_AUTO_REFRESH`

Enables the automatic odds scheduler. Defaults to enabled. Set `false` to disable it.

[Research tools](./LEARN.md#research-tools)

### `ODDS_REFRESH_SECONDS`

Active-market refresh interval in seconds. Defaults to `30`, with a minimum of `10`. Provider credit pacing can increase the effective interval.

[Research tools](./LEARN.md#research-tools)

### `ODDS_IDLE_SECONDS`

Seconds after the last demand before a market is treated as idle. Defaults to `180`, with a minimum of `30`.

[Research tools](./LEARN.md#research-tools)

### `ODDS_BACKGROUND_REFRESH_MINUTES`

Refresh interval in minutes for idle markets. Defaults to `30`; `0` disables it.

[Research tools](./LEARN.md#research-tools)

### `ODDS_EVENT_REFRESH_SECONDS`

Cache window for on-demand game markets, in seconds. Defaults to `120`, with a minimum of `30`.

[Research tools](./LEARN.md#research-tools)

### `ODDS_PROP_REFRESH_SECONDS`

Cache window for on-demand game props, in seconds. Defaults to `180`, with a minimum of `30`.

[Research tools](./LEARN.md#research-tools)

### `ODDS_PROP_SCAN_MAX_EVENTS`

Maximum events checked per player prop scan. Defaults to `12`, with a minimum of `1`.

[Research tools](./LEARN.md#research-tools)

### `ODDS_PROP_RESEARCH_LIMIT`

Maximum prop rows enriched with hit-rate research per response. Defaults to `60`; `0` disables enrichment.

[Research tools](./LEARN.md#research-tools)

### `ODDS_MIN_CREDITS`

If reported provider credits fall below this threshold, refreshes back off to ten minutes. Defaults to `250`; `0` disables the low-credit threshold.

[Research tools](./LEARN.md#research-tools)

### `ODDS_CREDIT_PACING`

Defaults to enabled. Automatic refreshes leave a 20% credit reserve and pace requests to the next quota reset. Set `false` to disable quota pacing.

[Research tools](./LEARN.md#research-tools)

### `ODDS_CREDITS_RESET_DAY`

UTC day of the month used for quota pacing. Defaults to `1`. The scheduler rounds and clamps the value to days `1` through `28`.

[Research tools](./LEARN.md#research-tools)

### `ODDS_SHARP_BOOK`

Sportsbook key used as the sharp-move reference. Defaults to `pinnacle`.

[Research tools](./LEARN.md#research-tools)

### `ODDS_EXTRA_BOOKS`

Comma-separated additional books, each written as `key|Name|kind` with `sportsbook` or `dfs` as the kind. Defaults to empty.

[Research tools](./LEARN.md#research-tools)

### `ODDS_HISTORY_DAYS`

Retention for odds-board price history, in days. Defaults to `14`, with a minimum of `1`.

[Research tools](./LEARN.md#research-tools)

### `ODDS_STEAM_WINDOW_MINUTES`

Time window for a steam signal. Defaults to `10`, with a minimum of `1` minute.

[Research tools](./LEARN.md#research-tools)

### `ODDS_STEAM_MIN_BOOKS`

Minimum number of books moving together to qualify as steam. Defaults to `3`, with a minimum of `2`.

[Research tools](./LEARN.md#research-tools)

### `ODDS_STEAM_MIN_CENTS`

Median move, in cents of American odds, that game-market steam needs. -110 to -145 is 35 cents; -105 to +105 is 10. Defaults to `10`. A point (line) move also qualifies. See [Steam and Positive EV badges](./LEARN.md#steam-and-positive-ev-badges).

### `ODDS_STEAM_MIN_PROP_CENTS`

Median move that player-prop steam needs. Props are thinner, so the default is larger: `15`. See [Steam and Positive EV badges](./LEARN.md#steam-and-positive-ev-badges).

### `ODDS_STEAM_MARKET_WIDE`

When most of the moving books changed at least this many markets of the same game within the window, the move is labelled a market-wide adjustment instead of steam. Defaults to `4`. See [Steam and Positive EV badges](./LEARN.md#steam-and-positive-ev-badges).

### `ODDS_STEAM_INJURY_LOOKBACK_MINUTES`

How far back an injury status change for the team or player still explains a move. The move is then labelled injury-related instead of steam. Defaults to `60`. See [Steam and Positive EV badges](./LEARN.md#steam-and-positive-ev-badges).

### `ODDS_KELLY_MULTIPLIER`

Fraction of the full Kelly stake used for odds-board sizing. Defaults to `0.25` and is clamped to `0.05` through `1`. See [Research Bankroll](./LEARN.md#research-bankroll).


## Signal validation

Every Steam and Positive EV badge passes these checks before it is shown. See the [signal agents guide](./SIGNAL_AGENTS.md#signal-validation-gate).

### `SIGNAL_MAX_SEEN_AGE_SECONDS`

Longest time since SharpStats last received a price from its provider for that price to carry a Positive EV badge. Defaults to `900` (15 minutes). See [Steam and Positive EV badges](./LEARN.md#steam-and-positive-ev-badges).

### `SIGNAL_RECHECK_SECONDS`

Longest time a computed board, with its Steam and Positive EV validation, is reused before it is rechecked against the clock. Defaults to `60`; minimum `15`. Rechecking needs no provider call. See [Steam and Positive EV badges](./LEARN.md#steam-and-positive-ev-badges).

### `SIGNAL_MAX_BOOK_AGE_SECONDS`

Longest time since the sportsbook itself last updated a price, when the provider reports it. Defaults to `3600`. See [Steam and Positive EV badges](./LEARN.md#steam-and-positive-ev-badges).

### `SIGNAL_START_GRACE_MINUTES`

Minutes after the listed start time that a game may still report "pregame" before its status is treated as stale and its signals are rejected. Defaults to `10`. See [Steam and Positive EV badges](./LEARN.md#steam-and-positive-ev-badges).

### `SIGNAL_MAX_PLAUSIBLE_EV`

Edges above this fraction (default `0.25`, meaning 25%) are almost always stale or mismatched lines, so they get no badge. See [Steam and Positive EV badges](./LEARN.md#steam-and-positive-ev-badges).

### `SIGNAL_MIN_FAIR_BOOKS`

Books needed in the no-vig consensus when the sharp reference book does not price the line. Defaults to `2` (minimum `2`). See [Steam and Positive EV badges](./LEARN.md#steam-and-positive-ev-badges).

## Signal agents

Read by `npm run agent` only; the API does not use them. See the [signal agents guide](./SIGNAL_AGENTS.md#agent-commands).

### `AGENT_API_URL`

Backend URL that `npm run agent -- health` and `audit` check. Defaults to `http://localhost:` plus `PORT`. `--api` overrides it. See [Deployments](./LEARN.md#deployments).

### `AGENT_DEVICE_ID`

Device ID that `npm run agent` sends as `X-SharpStats-Device`, which every API request needs. When unset, the CLI generates a random ID once and keeps it in `backend/.agent-device-id`, which git ignores, so every run uses the same anonymous profile. Treat it like a session credential. See [Anonymous profiles](./LEARN.md#anonymous-profiles).

### `AGENT_FRONTEND_ORIGIN`

Origin used for the CORS preflight check. Defaults to the first `CLIENT_ORIGIN`. `--origin` overrides it. See [Deployments](./LEARN.md#deployments).

### `AGENT_FRONTEND_URL`

Frontend URL the health check loads. Defaults to the CORS origin. `--frontend` overrides it. See [Deployments](./LEARN.md#deployments).

## Stats, injuries, and grading

### `STATS_REFRESH_MINUTES`

League stats cache and scheduled refresh interval. Defaults to `15`, with a minimum of `1` minute.

[Research tools](./LEARN.md#research-tools)

### `STATS_AUTO_REFRESH`

Enable scheduled stats refresh and NCAA sync. Defaults to enabled. Set `false` to disable both.

[Research tools](./LEARN.md#research-tools)

### `INJURY_REFRESH_MINUTES`

Injury cache and scheduled sync interval. Defaults to `5`, with a minimum of `2` minutes.

[Research tools](./LEARN.md#research-tools)

### `SIM_GRADING_MINUTES`

Interval between scheduled grading passes for the [Research Bankroll](./LEARN.md#research-bankroll). Defaults to `5`, with a minimum of `1` minute.

### `SIM_AUTO_GRADING`

Enable scheduled grading. Defaults to enabled. Set `false` to disable it. See [Research Bankroll](./LEARN.md#research-bankroll).


## Accounts, email and payments

Everything here is optional. Without it, research, free picks and following work in an anonymous profile, and sign-up, premium picks and payments stay closed.

### `APP_URL`

Public frontend origin used in emailed links and Stripe return addresses. Defaults to the first [`CLIENT_ORIGIN`](#client_origin) entry, then `http://localhost:5173`.

[Accounts](./LEARN.md#accounts)

### `RESEND_API_KEY`

[Resend](https://resend.com) key for confirmation, password reset and notification emails. Needs [`EMAIL_FROM`](#email_from) too. Without both, sign-up stays closed, because forgotten passwords couldn't be reset.

[Accounts](./LEARN.md#accounts)

### `EMAIL_FROM`

Sender address on a domain verified with Resend, such as `SharpStats Pro <hello@example.com>`.

[Accounts](./LEARN.md#accounts)

### `ACCOUNTS_WITHOUT_EMAIL`

Set to `true` to open sign-up without [`RESEND_API_KEY`](#resend_api_key) and [`EMAIL_FROM`](#email_from), for local development and tests. Don't use it in production: people who forget a password couldn't recover their account.

[Accounts](./LEARN.md#accounts)

### `TERMS_URL`

`https` address of your Terms of Service. Linked from sign-up and the Help center when set.

[Accounts](./LEARN.md#accounts)

### `PRIVACY_URL`

`https` address of your Privacy Policy. Linked from sign-up and the Help center when set.

[Accounts](./LEARN.md#accounts)

### `SUPPORT_EMAIL`

Public support address shown in the Help center when set.

[Accounts](./LEARN.md#accounts)

### `PREMIUM_PICKS_ENABLED`

Set to `true` to open Premium Picks. Defaults to off, which shows a Coming Soon page and makes the API refuse creator applications, plans, grants, payout accounts, premium publishing and checkout. Charging also needs [`PAYMENTS_ENABLED`](#payments_enabled). The first start with this on notifies everyone who asked.

[Creators and premium picks](./LEARN.md#creators-and-premium-picks)

### `PAYMENTS_ENABLED`

Set to `true` to offer paid subscriptions. Defaults to off. Also needs [`STRIPE_SECRET_KEY`](#stripe_secret_key) and [`STRIPE_WEBHOOK_SECRET`](#stripe_webhook_secret). A Stripe test key gives test mode with no real charges.

[Creator payments](./LEARN.md#creator-payments)

### `PAYMENTS_LIVE_APPROVED`

Second switch for live Stripe keys. Set it to `true` only after Stripe has approved this business in writing. Until then a live key leaves payments off. See the [launch checklist](./PAYMENTS_AND_COMPLIANCE.md#before-live-payments).

[Creator payments](./LEARN.md#creator-payments)

### `STRIPE_SECRET_KEY`

Stripe secret or restricted key. Read only by the backend.

[Creator payments](./LEARN.md#creator-payments)

### `STRIPE_WEBHOOK_SECRET`

Signing secret of the Stripe endpoint for events on your own account.

[Creator payments](./LEARN.md#creator-payments)

### `STRIPE_CONNECT_WEBHOOK_SECRET`

Signing secret of the Stripe endpoint for events on connected accounts, which report creator onboarding and payouts.

[Creator payments](./LEARN.md#creator-payments)


## GitHub deployment

### `DEPLOY_WEBHOOK_URL`

Optional GitHub secret read by the [Deploy workflow](../.github/workflows/deploy.yml). When set, the workflow sends an HTTP POST to this URL after publishing the two images. See [Deployments](./LEARN.md#deployments).

### `GITHUB_TOKEN`

GitHub Actions supplies this token for each workflow run. The image workflows use it to authenticate to GHCR. The release workflow also uses it to publish the GitHub release.

[Deployments](./LEARN.md#deployments)
