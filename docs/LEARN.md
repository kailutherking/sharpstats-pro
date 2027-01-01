# Learn SharpStats Pro

Comparing sportsbook prices takes more than finding a line. You also need to know what changed, which players are available, and how your earlier decisions turned out. SharpStats brings that research together and lets you track the results with a virtual balance.

## Anonymous profiles

To return to your activity without signing in, use the same browser and origin. The browser saves a random device ID in local storage. It sends the ID in the [`X-SharpStats-Device` header](./API.md#x-sharpstats-device), and the server uses its hash to find your anonymous profile. Treat the ID like a session credential. Another browser or cleared site data starts a new profile. See [Manage your browser profile](./MANAGE_PROFILE.md) to change your settings or delete your data.

## Accounts

You don't need an account to research. You need one to subscribe to a creator or to sell premium picks, because both have to survive a cleared browser. Creating an account keeps everything in your current profile and lets you open it on another device. The server stores a hash of the password and of each session, never the originals. See the [account routes](./API.md#accounts) for limits and sessions.

## Research tools

A single game can have different prices at different books. On [Odds screen](https://sharpstats-pro.vercel.app/odds), select a league and open a game to compare prices for the same selection. Market lab measures prices against a multi-book consensus when the provider supplies those lines. Stats, Injury report, and Live games give you context for the comparison. Games of the Day ranks games and selections and reports which inputs it used. See the [odds](./API.md#odds-intelligence-platform) and [Games of the Day](./API.md#games-of-the-day) reference for coverage and refresh behavior.

## Steam and Positive EV badges

A badge is a claim, so each one has to pass checks before it appears. Select a **STEAM** or **+EV** badge to see the evidence and every check it passed.

- **Steam** means several books moved the same side the same way, far enough, within a few minutes, before the game started. Prices are only seen when SharpStats refreshes, so a move seen between two refreshes far apart can't be placed inside the window and is labelled unverified. Movement shows where prices went, not who bet, so SharpStats never calls it sharp money. Moves that follow injury news, or that come from books re-pricing a whole game at once, are labelled separately and get no badge. So do moves at a single book, moves at too few books, and moves in conflicting directions. The thresholds are set by [`ODDS_STEAM_MIN_BOOKS`](./CONFIGURATION.md#odds_steam_min_books) and [`ODDS_STEAM_MIN_CENTS`](./CONFIGURATION.md#odds_steam_min_cents).
- **Positive EV** means the price beats a fair probability estimated from the no-vig market: EV = P(win) × net profit − P(lose) × stake. A better price at one book is not enough. The badge is withheld when the fair price is unreliable, when the price is stale or at a different line (Over 15.5 is never compared with Over 17.5), when the game has started under a stale status, or when the edge is implausibly large ([`SIGNAL_MAX_PLAUSIBLE_EV`](./CONFIGURATION.md#signal_max_plausible_ev)). Badges are rechecked every minute ([`SIGNAL_RECHECK_SECONDS`](./CONFIGURATION.md#signal_recheck_seconds)), so one disappears once its price goes stale or the game starts, even between odds refreshes. Expected value is a long-run average, not a prediction that a bet wins.

The [signal agents guide](./SIGNAL_AGENTS.md) describes how these checks are monitored and measured against the closing market.

## Sports data providers

When a price or market is missing, check the data source. ESPN and league feeds supply scores, statistics, and injuries. The multi-book board requires a provider plan with the relevant books and markets. The [`ODDS_PROVIDER`](./CONFIGURATION.md#odds_provider) and [`ODDS_API_KEY`](./CONFIGURATION.md#odds_api_key) entries describe provider selection and fallback. The [odds status endpoint](./API.md#get-apioddsstatus) reports the active source, last refresh, and configuration warnings.

## Research Bankroll

The Research Bankroll tracks what happens after you select a line. A fresh profile starts with a virtual $500. In **Make A Bet**, select a price, open the bet slip, and enter a stake to see the current quote. Confirm the slip to reserve the stake. The grader settles eligible bets from published results. **Bankroll** shows your available balance, open exposure, and transaction history. Set **Unit size** there to choose the amount that counts as one unit. **Analytics** summarizes the graded history. See [Simulated betting](./API.md#simulated-betting) for placement, grading, cancellations, and refunds.

## Research credits

Research credits add to the Research Bankroll when qualifying research data loads. The Research workspace shows your daily research objectives, streak, level, and research log. See the [rewards reference](./API.md#wagers-and-rewards) for qualifying actions and limits.

## Shared picks

Use a pick to discuss a pending bet while keeping your dollar stake private. Community stores the price, line, and size in units when you share. A pick shared before its known start time becomes verified when the grader settles it from the final score. See [Share a pending bet as a pick](./SHARE_A_PICK.md) and the [pick creation entry](./API.md#post-apisocialpicks).

## Creators and premium picks

Anyone with a public profile can publish **free picks**. Once [Premium Picks open](./CONFIGURATION.md#premium_picks_enabled), approved creators can also publish **premium picks**, which only their subscribers can read. A locked premium pick shows who published it and when, plus whichever details the creator chose to preview. The selection, line and analysis never leave the server for someone without access, including in share cards, links and notifications. See [what a preview can contain](./API.md#premium-pick-previews) and the [creator guide](./CREATOR_MARKETPLACE.md).

Picks are opinions. Paying for one doesn't make it more likely to win, and past results don't predict future ones. SharpStats Pro isn't a sportsbook and takes no bets.

## Verified records

A record is only useful if it can't be edited afterwards. A pick published from the odds board, before the start, has its selection, line, price and units fixed in the database at that moment, and it's graded from the final score. The author can revise the written analysis, but [earlier versions stay readable](./API.md#get-apipicksidrevisions). Hiding a pick doesn't remove it from the record, so losses still count. Picks typed in by hand are labelled self-reported and stay out of verified numbers. Small samples are marked, because a short winning run says little.

## Creator payments

Creators set a monthly price, SharpStats keeps a commission, and Stripe handles cards and bank details. Access follows what Stripe reports, so a failed or refunded payment can end it and nothing a browser sends can start it. Real earnings are separate from the virtual [Research Bankroll](#research-bankroll) and [research credits](#research-credits): neither can be turned into the other. Payments are off until an operator [turns them on](./CONFIGURATION.md#payments_enabled) and Stripe has approved the business. See the [payments and compliance guide](./PAYMENTS_AND_COMPLIANCE.md).

## Community audience

The audience controls who can see an individual post or pick. With a public Community profile, **Public** lets anyone in Community see it, **Followers** limits it to your followers, and **Only me** saves it for you. Public picks can qualify for the [leaderboards](./API.md#get-apisocialleaderboards). A private Community profile hides earlier posts and picks from other people and saves new ones privately. To see the choices on a text post, open **Community**, select **Feed**, and check **Visibility** beneath the draft. See the [post and pick visibility rules](./API.md#post-and-pick-visibility) for what happens when you change profile visibility.

## Deployments

The browser loads the frontend, which calls the Express API. The API applies the PostgreSQL schema and seeds the sportsbook catalog before it starts accepting requests. The browser gets its API base at build time through [`VITE_API_URL`](./CONFIGURATION.md#vite_api_url). The API uses [`CLIENT_ORIGIN`](./CONFIGURATION.md#client_origin) to decide which browser origins can make cross-origin requests.

The [production guide](./DEPLOYMENT.md) covers the Vercel frontend, Railway API, and container images. For a checkout running on your own machine, use a [local quick start](../README.md#requirements).
