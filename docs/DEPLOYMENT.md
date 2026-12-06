# Deployment guide

See [Deployments](./LEARN.md#deployments) for the services and where configuration is read.

## Docker Compose

Start with the [Docker quick start](../README.md#start-with-docker). Add provider keys or build settings from the [configuration reference](./CONFIGURATION.md) as needed. Compose supplies the database URL and frontend origin shown in [docker-compose.yml](../docker-compose.yml). To change these container settings, update the Compose service environment.

To run the services in the background, add `-d` to the Compose command. Check [API health](./API.md#health), then open the dashboard with a fresh browser profile. Back up the PostgreSQL volume before changing the stack or removing volumes.

For a public deployment, route the frontend and API through HTTPS and keep PostgreSQL on a private network. Set [`CLIENT_ORIGIN`](./CONFIGURATION.md#client_origin) to the public frontend origin, pass the public API base through [`VITE_API_URL`](./CONFIGURATION.md#vite_api_url) at image build time, and set [`TRUST_PROXY`](./CONFIGURATION.md#trust_proxy) to match the route to the API.

## Railway

Configure [`DATABASE_URL`](./CONFIGURATION.md#database_url) and [`CLIENT_ORIGIN`](./CONFIGURATION.md#client_origin) on the backend service. Let Railway assign [`PORT`](./CONFIGURATION.md#port) and set the health-check path to [`GET /health`](./API.md#get-health). Allow time for the database initialization described in [Deployments](./LEARN.md#deployments) before the service passes its first health check. For a direct Railway API URL, use the default [`TRUST_PROXY`](./CONFIGURATION.md#trust_proxy) of one hop.

## Vercel

The [production dashboard](https://sharpstats-pro.vercel.app/overview) uses Vercel. For a new Vercel project, set the root directory to `frontend` so Vercel reads the [SPA rewrites](../frontend/vercel.json). These rewrites let direct links such as `/overview` and `/stats` load the app.

Set [`VITE_API_URL`](./CONFIGURATION.md#vite_api_url) in Vercel for Production and Preview to the public Railway API base. The current production base is `https://sharpstats-backend-production.up.railway.app/api`. Redeploy after changing the setting. For a custom frontend origin, add it to [`CLIENT_ORIGIN`](./CONFIGURATION.md#client_origin) on Railway. To allow matching project preview URLs, configure [`CORS_VERCEL_PROJECT`](./CONFIGURATION.md#cors_vercel_project) and [`CORS_VERCEL_TEAM`](./CONFIGURATION.md#cors_vercel_team) on Railway.

### Documentation site

Vercel serves [the documentation](https://sharpstats-pro.vercel.app/docs) as static HTML under `/docs`. The [Vercel build configuration](../frontend/vercel.json) builds it from the Markdown sources after building the dashboard. Run the [documentation checks](./DEVELOPMENT.md#documentation) before pushing or merging docs changes to `main`. After Vercel deploys that commit, verify a changed page, a heading deep link, and the **Dashboard** link back to the app.

**Odds feed.** Set these on the Railway API service (Variables tab), not in Vercel. The key is read server-side only:

```text
ODDS_PROVIDER=theoddsapi
ODDS_API_KEY=<your key from https://the-odds-api.com/account/>
```

Railway redeploys the service when variables change. Without a key, the API serves DraftKings lines from ESPN's public scoreboard and shows a warning. To check the feed after a deploy, open Odds screen → Diagnostics, or call `GET https://<railway-host>/api/odds/diagnostics` with any [`X-SharpStats-Device`](./API.md#x-sharpstats-device) header (22–64 letters, digits, `_` or `-`). Look for `provider.apiKeyPresent: true`, `provider.mode: "the-odds-api"`, `cache.status: "healthy"`, and per-league `games` / `markets` / `sportsbooks` above zero with `lastError: null`. A `lastError` such as `ESPN odds feed is unreachable` or `The Odds API rejected ODDS_API_KEY (401)` names the failing source. `ESPN scoreboard request failed (403)` means ESPN is refusing requests from the server's network; only [`ODDS_API_KEY`](./CONFIGURATION.md#odds_api_key) restores odds then.

## CI/CD

- [CI](../.github/workflows/ci.yml) runs on pull requests targeting `main` or `develop` and on pushes to `develop`, `feature/**`, and `fix/**`. It installs on Node 22, generates Prisma, runs lint, applies and seeds the schema on PostgreSQL 16, runs tests and type checks, builds both workspaces, verifies the docs, and audits dependencies at the high threshold. The production-readiness job builds both Docker images and checks schema and secrets hygiene.
- [Deploy](../.github/workflows/deploy.yml) runs on `main` pushes and manual dispatch. It calls the same CI workflow before publishing the backend and frontend images to GHCR with `latest` and `sha-<commit>` tags. The standalone CI push trigger is reserved for the development branches listed above.
- The image build reads the repository variable [`VITE_API_URL`](./CONFIGURATION.md#vite_api_url). If the [`DEPLOY_WEBHOOK_URL`](./CONFIGURATION.md#deploy_webhook_url) secret is configured, Deploy posts to it after the image pushes.
- [CodeQL](../.github/workflows/codeql.yml) runs on pushes and pull requests for `main` and `develop` and on a weekly schedule. [Dependabot](../.github/dependabot.yml) opens dependency PRs against `develop`.

### Verify a production change

1. Open the GitHub commit for the change. Confirm that Deploy and CodeQL passed for that SHA. Expand Deploy to confirm that CI and image publishing passed.
2. Check the Vercel and Railway production deployment results for the same SHA. These are separate results from the GHCR publishing job.
3. Open the [production dashboard](https://sharpstats-pro.vercel.app/overview) and the [Railway API health endpoint](https://sharpstats-backend-production.up.railway.app/api/health). In your browser's Network panel, confirm the dashboard sends its API requests to the Railway host and gets a successful response.

If the direct health request passes while the dashboard fails, inspect the failing request's URL and origin. Compare the URL with [`VITE_API_URL`](./CONFIGURATION.md#vite_api_url) and the origin with the [allowlist](./CONFIGURATION.md#client_origin).

### Releases

Push a `vX.Y.Z` tag after the [release checklist](./DEVELOPMENT.md#feature-release-checklist). The [release workflow](../.github/workflows/release.yml) calls CI, checks the tag against the root package version, builds the GitHub release from that version's changelog section, and publishes versioned images.

## Operational limitations

Odds refresh follows provider quota and the [refresh settings](./CONFIGURATION.md#odds-scheduling), so deployed data can lag the sportsbook. Use the [simulated betting reference](./API.md#simulated-betting) for what to do when the grader cannot resolve a wager.
