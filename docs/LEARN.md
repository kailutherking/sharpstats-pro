# Learn SharpStats Pro

Use SharpStats to research a game, compare sportsbook lines, and track how your decisions perform with a virtual balance.

## Anonymous profiles

The app keeps your activity together across visits to the same browser. The browser saves a randomly generated device ID in local storage and sends it using the [`X-SharpStats-Device` header](./API.md#profiles-no-accounts). The API creates a profile the first time it sees that ID and stores its hash. Treat the ID like a session credential. Clearing site data causes the browser to start a different profile. Use Reset Application Data in Settings to delete the current profile's server-side data.

## Research tools

A single game can have different prices at different books. The Odds screen and Market lab let you compare prices and inspect how they moved. Stats, Injury report, and Live games provide the context for that comparison. Games of the Day ranks games and selections and shows the inputs behind each recommendation. See the [odds](./API.md#odds-intelligence-platform) and [Games of the Day](./API.md#games-of-the-day) entries for coverage and refresh behavior.

## Sports data providers

The API fetches and caches scores, statistics, injuries, and prices. ESPN feeds supply much of the sports data, and league feeds supplement them. The multi-book board requires a supported provider plan. With the default [`ODDS_PROVIDER`](./CONFIGURATION.md#odds_provider) setting and an empty [`ODDS_API_KEY`](./CONFIGURATION.md#odds_api_key), the board uses the DraftKings lines available from ESPN. Provider keys belong on the API server.

## Research Bankroll

A new profile starts with a virtual $500. Pick a line and add it to the bet slip to see the current price and potential payout. Confirming the slip reserves the stake. The grader uses published game results to settle eligible wagers, and Analytics summarizes the graded history. The Research Bankroll cannot be purchased or withdrawn. See [simulated betting](./API.md#simulated-betting) for placement, grading, cancellations, and refunds.

## Research credits

Research credits add to the Research Bankroll when qualifying research data loads. The Research workspace shows your daily research objectives, streak, level, and research log. See the [rewards reference](./API.md#wagers-and-rewards) for qualifying actions and limits.

## Shared picks

Community lets you share a pending bet as a pick. Its public record is based on the shared price and stake in units. A pick shared before the game can be verified after the grader resolves it. See [Community, notifications and realtime](./API.md#community-notifications-and-realtime).

## Deployments

The browser loads the frontend, which calls the Express API. The API applies the PostgreSQL schema and seeds the sportsbook catalog before it starts accepting requests. The browser gets its API base at build time through [`VITE_API_URL`](./CONFIGURATION.md#vite_api_url). The API uses [`CLIENT_ORIGIN`](./CONFIGURATION.md#client_origin) to decide which browser origins can make cross-origin requests.

The [production guide](./DEPLOYMENT.md) covers the Vercel frontend, Railway API, and container images. For a checkout running on your own machine, use a [local quick start](../README.md#requirements).
