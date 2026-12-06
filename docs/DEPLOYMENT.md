# Deployment guide

## Docker Compose

1. Set provider keys in `.env`.
2. Run `docker compose up --build -d`.
3. Verify `/api/health`, then open the frontend: it should land on `/overview` with a $500 bankroll and no sign-in.
4. Back up PostgreSQL and monitor container health/logs.

For production, set `NODE_ENV=production`, terminate TLS at a trusted reverse proxy, set the public `CLIENT_ORIGIN` and browser-reachable `VITE_API_URL` before building the frontend image, and rotate keys. The API is public (no accounts): tune `API_RATE_LIMIT` for your traffic. If the frontend is on Vercel, `frontend/vercel.json` rewrites page paths such as `/stats` to `index.html`; set the Vercel project root to `frontend` or copy that rewrite to the root. Do not publish PostgreSQL to the public internet.

## Railway

Railway assigns the port through `PORT`, and the API listens on it (4000 when unset), so don't set `PORT` yourself. Set the service health-check path to `/health`, which returns `{ "status": "ok", "service": "sharpstats-backend" }`. Railway sits in front of the API as one proxy hop, so the default `TRUST_PROXY=1` is correct; it makes rate limits apply per visitor and avoids express-rate-limit's `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR` error. If another proxy is added in front (for example a Vercel rewrite that forwards `/api` to Railway), set `TRUST_PROXY=2`. Render and a single Nginx reverse proxy also use `1`. The API starts listening only after the schema and migrations are applied, so allow a startup timeout of at least a minute. Also set `DATABASE_URL` and `CLIENT_ORIGIN` (your frontend's public URL; separate several with commas).

**CORS and Vercel previews.** Vercel gives every deployment its own URL, such as `https://sharpstats-hk9030pe7-sharpstats.vercel.app`. The API allows this project's Vercel URLs by pattern (`https://sharpstats.vercel.app` and `https://sharpstats-*-sharpstats.vercel.app`), so previews work without changing `CLIENT_ORIGIN`. If the Vercel project or team slug differs, set `CORS_VERCEL_PROJECT` / `CORS_VERCEL_TEAM` on Railway. Set `CORS_VERCEL_PROJECT=off` to keep previews away from the production API. Add a custom domain by appending it to `CLIENT_ORIGIN`. Other origins get `403 Origin not allowed`. In Vercel, set `VITE_API_URL=https://<railway-host>/api` for both Production and Preview environments, then redeploy, because Vite embeds the value at build time.

**Odds feed.** Set these on the Railway API service (Variables tab), not in Vercel. The key is read server-side only:

```
ODDS_PROVIDER=theoddsapi
ODDS_API_KEY=<your key from https://the-odds-api.com/account/>
```

Railway redeploys the service when variables change. Without a key, the API serves DraftKings lines from ESPN's public scoreboard and shows a warning. To check the feed after a deploy, open Odds screen → Diagnostics, or call `GET https://<railway-host>/api/odds/diagnostics` with any `X-SharpStats-Device` header (22–64 letters, digits, `_` or `-`). Look for `provider.apiKeyPresent: true`, `provider.mode: "the-odds-api"`, `cache.status: "healthy"`, and per-league `games` / `markets` / `sportsbooks` above zero with `lastError: null`. A `lastError` such as `ESPN odds feed is unreachable` or `The Odds API rejected ODDS_API_KEY (401)` names the failing source.

## CI/CD

- `ci.yml` runs on pushes to `main`, `develop`, `feature/**` and `fix/**`, and on pull requests: lint, Prisma generation, schema apply, tests, type checks, backend and frontend builds, `npm audit --audit-level=high`, and Docker image builds.
- `deploy.yml` runs on `main`: it reruns CI, then publishes `ghcr.io/<owner>/<repo>-backend` and `-frontend` images tagged `latest` and `sha-<commit>`. Set the `VITE_API_URL` repository variable to the public API URL, and the `DEPLOY_WEBHOOK_URL` secret to have your host pull the new images. The job uses the `production` environment, so you can require approval in repository settings.
- `release.yml` runs on `vX.Y.Z` tags: it checks the tag matches `package.json`, creates a GitHub release from that version's `CHANGELOG.md` section, and publishes versioned images.
- `codeql.yml` runs security analysis on `main`/`develop` and weekly; Dependabot opens weekly dependency PRs against `develop`.

## Operational limitations

The starter does not include managed migrations, distributed odds ingestion, queue-based grading, email delivery, or multi-region failover. Move schema changes into reviewed Prisma migrations before a multi-instance deployment. Odds refresh is on-demand and provider quota-limited; it is not an exchange-speed feed. Manual review remains necessary for ambiguous settlements and all player props.
