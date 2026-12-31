# Development guide

## Local setup

Use the [Docker quick start](../README.md#start-with-docker) for a local instance or [start without Docker](../README.md#start-without-docker) for source development with Vite and the API watcher. See [Deployments](./LEARN.md#deployments) for the roles of each service.

## Access from a phone on the LAN

1. Run the API as in the [local quick start](../README.md#start-without-docker).
2. Leave [`VITE_API_URL`](./CONFIGURATION.md#vite_api_url) unset in the frontend environment.
3. Add your computer's exact frontend origin, such as `http://192.168.1.25:5175`, to [`CLIENT_ORIGIN`](./CONFIGURATION.md#client_origin) in `.env` and restart the API.
4. Start Vite with the following command.

```sh
npm run dev --workspace frontend -- --host 0.0.0.0 --port 5175
```

Open that origin on a phone connected to the same network. The phone must be able to reach both the Vite port and the API [`PORT`](./CONFIGURATION.md#port).

## Architecture

| Area | Source |
| --- | --- |
| Frontend navigation and URLs | [appRoutes.ts](../frontend/src/lib/appRoutes.ts) defines canonical paths and legacy aliases. [App.tsx](../frontend/src/App.tsx) renders the selected page and handles browser navigation. React Query caches remote data. Zustand holds the bet slip and cross-page navigation targets. |
| API routing and request errors | [app.ts](../backend/src/app.ts) mounts the routers. [errors.ts](../backend/src/middleware/errors.ts) handles validation and unexpected errors. |
| Anonymous profiles | [device.ts](../frontend/src/lib/device.ts) retains the browser ID. [profile.ts](../backend/src/middleware/profile.ts) resolves it to a database profile. |
| Accounts, creators and payments | [marketplace services](../backend/src/services/marketplace) hold accounts, publishing, creators, Stripe and administration. [access.ts](../backend/src/services/marketplace/access.ts) defines who can read a premium pick, and [pick.service.ts](../backend/src/services/social/pick.service.ts) applies it to every read. |
| Research credits and bankroll | [rewards.service.ts](../backend/src/services/rewards.service.ts) defines the reward rules and daily objectives. [bets.ts](../backend/src/services/bets.ts) synchronizes the bankroll. |
| Odds and sportsbook pricing | [odds.service.ts](../backend/src/services/odds.service.ts) orchestrates fetching, refreshes, and caching. [oddsCatalog.ts](../backend/src/services/oddsCatalog.ts) defines books and markets. |
| Stats research | [espnStats.ts](../backend/src/providers/espnStats.ts) normalizes provider data. [statsMetrics.ts](../backend/src/services/statsMetrics.ts) defines displayed metrics. |
| Games of the Day | [gamesOfDay.service.ts](../backend/src/services/gamesOfDay.service.ts) selects the slate and calls the [projection](../backend/src/services/projectionEngine.ts) and [ranking](../backend/src/services/betRankingEngine.ts) engines. |
| Database | [schema.sql](../backend/src/db/schema.sql), [numbered SQL migrations](../backend/src/db/migrations), and the [Prisma schema](../backend/prisma/schema.prisma). |

Add database changes as new numbered SQL migrations and keep the Prisma schema aligned. The [migration runner](../backend/src/db/migrate.ts) records checksums for applied migrations. To apply the baseline and pending migrations without starting the API, run `npm run db:migrate --workspace backend`. The CI database also loads [seed.sql](../backend/src/db/seed.sql).

## Verification

Run these commands from the root after `npm ci`, with a disposable PostgreSQL database configured for the API tests.

```sh
npm run prisma:generate --workspace backend
npm run lint
npm run typecheck
env -u TRUST_PROXY npm test
npm run build
npm audit --audit-level=high
```

### Documentation

Edit [Learn](./LEARN.md) for concepts, guides for tasks, and the [HTTP API](./API.md) or [configuration](./CONFIGURATION.md) reference for individual entries. Run these commands from the project root.

```sh
npm run build:docs --workspace frontend
python3 scripts/check-docs.py --site
```

The checker validates Markdown links, route and configuration coverage, links between Learn and Reference, shell examples, and links and anchors in the generated HTML. Use `--update-urls` to record new pages or headings in [the URL list](./urls.txt). When renaming a heading, put an alias with its old ID on the line before the new heading, such as `<a name="old-heading"></a>`.

CI also runs the [HTTP API quick start](./API.md#quick-start) against the built API and a disposable PostgreSQL database.

### Lint

[`npm run lint`](../package.json) runs type-aware Oxlint with the Cloudflare preset first. Warnings fail the check. [`oxlint.config.mts`](../oxlint.config.mts) holds shared rules and file-scoped overrides for the backend, frontend, and tooling. Generate the Prisma client before running lint on a fresh checkout so the type-aware rules can resolve it.

[`eslint.config.mjs`](../eslint.config.mjs) enables one fallback rule, `no-octal`, for `.cjs` files. Oxlint accepts legacy octal literals in sloppy-mode CommonJS. Run `npm run lint:eslint` to check the fallback alone. Keep general lint rules in the Oxlint config.

### Build targets

The [Vite build](../frontend/vite.config.ts) and [frontend TypeScript config](../frontend/tsconfig.json) target ES2022. The [backend TypeScript config](../backend/tsconfig.json) uses Node16 module resolution and the workspace builds a CommonJS server.

## Feature release checklist

1. Update the applicable guide or reference and add a changelog entry.
2. Set the intended version in the root and workspace package manifests and lockfile. Record the release in [RELEASE_NOTES.md](../RELEASE_NOTES.md).
3. Run [verification](#verification).
4. Follow the [tag workflow](./DEPLOYMENT.md#releases) after the release changes reach `main`.
