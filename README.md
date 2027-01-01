# SharpStats Pro

**[Read the documentation](https://sharpstats-pro.vercel.app/docs)**

SharpStats Pro is a sports research and analytics app with a community where people publish picks and approved creators can offer premium ones. It isn't a sportsbook and takes no bets. Use the hosted app, run your own instance, or call its HTTP API.

## Start in the browser

1. Open [Overview](https://sharpstats-pro.vercel.app/overview). SharpStats creates an [anonymous profile](./docs/LEARN.md#anonymous-profiles) for this browser.
2. Open [Bankroll](https://sharpstats-pro.vercel.app/bankroll). A fresh profile shows a $500 starting [Research Bankroll](./docs/LEARN.md#research-bankroll).
3. Open [Odds screen](https://sharpstats-pro.vercel.app/odds) and choose a league to see [available prices](./docs/LEARN.md#research-tools).

## Requirements

- **Docker quick start** requires Docker with the Compose plugin.
- **Local development** requires Node.js 22.18+ on the 22.x line or Node.js 24+, npm 10+, and PostgreSQL 15+.
- **HTTP API quick start** requires a running instance, Node.js, and curl.

## Start with Docker

From the project root, run the following commands and open the [local dashboard](http://localhost:5173/overview).

```sh
test -e .env || cp .env.example .env
TRUST_PROXY=false docker compose up --build
```

Check [API health](./docs/API.md#get-apihealth), then use the [deployment guide](./docs/DEPLOYMENT.md#docker-compose) for persistent hosting or database backups.

## Start without Docker

Create a PostgreSQL database and a user that can create tables in it. From the project root, copy the [environment template](./.env.example), then set [`DATABASE_URL`](./docs/CONFIGURATION.md#database_url) in `.env` to that database.

```sh
test -e .env || cp .env.example .env
```

Install the dependencies, generate the Prisma client, and start both workspaces.

```sh
npm ci
npm run prisma:generate --workspace backend
npm run dev
```

Open the [local dashboard](http://localhost:5173/overview). The [local development guide](./docs/DEVELOPMENT.md) covers verification and phone testing.

## Main API

Follow the [HTTP API quick start](./docs/API.md#quick-start) to check health and open an anonymous profile. The [API reference](./docs/API.md) describes the available routes and request parameters.

## Learn

Start with [how SharpStats works](./docs/LEARN.md), from browser profiles and sports data to the Research Bankroll, research credits, and shared picks.

## Guides

- [Share a pending bet as a pick](./docs/SHARE_A_PICK.md)
- [Publish picks and run a subscription](./docs/CREATOR_MARKETPLACE.md)
- [Manage your profile](./docs/MANAGE_PROFILE.md)
- [Develop and verify changes](./docs/DEVELOPMENT.md)
- [Deploy and verify production](./docs/DEPLOYMENT.md)
- [Operate creator payments](./docs/PAYMENTS_AND_COMPLIANCE.md)
- [Run the Steam and Positive EV signal agents](./docs/SIGNAL_AGENTS.md)
- [Access the app from a phone on the LAN](./docs/DEVELOPMENT.md#access-from-a-phone-on-the-lan)

## Reference

- [HTTP API](./docs/API.md)
- [Configuration](./docs/CONFIGURATION.md)

## Project structure

The [architecture guide](./docs/DEVELOPMENT.md#architecture) maps the frontend, API, database and providers to their source files.

## Environment variables

Use the [configuration reference](./docs/CONFIGURATION.md) to find where each setting is read and what it does.

## Development workflow

See [verification](./docs/DEVELOPMENT.md#verification), [CI and releases](./docs/DEPLOYMENT.md#cicd), the [changelog](./CHANGELOG.md), and [release notes](./RELEASE_NOTES.md).

## Notes

The [application audit](./docs/APP_AUDIT.md), [research progression design](./docs/GAMIFICATION.md), and [competitive analysis](./docs/REAL_COMPETITIVE_ANALYSIS.md) record earlier design decisions.

### Simulated betting

See [the Research Bankroll](./docs/LEARN.md#research-bankroll) and the [simulated betting endpoints](./docs/API.md#simulated-betting).

### Creator subscriptions

Payments are off by default. [Before live payments](./docs/PAYMENTS_AND_COMPLIANCE.md#before-live-payments) lists what must be settled first, including Stripe's approval.

### NCAA data sources

See [NCAA men's basketball](./docs/API.md#ncaa-mens-basketball) for the feeds and supported queries.
