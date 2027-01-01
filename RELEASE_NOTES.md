# Release notes

## SharpStats Pro 3.6.0

**Version:** 3.6.0
**Release date:** 2027-01-01

### Features added
- **Publish picks.** Share free picks straight from the odds board, follow the people you rate, and see their picks in one feed.
- **Records you can trust.** Picks are fixed when published and graded from final scores. Losses can't be deleted, and small samples say so.
- **Premium Picks: coming soon.** Exclusive creator picks are on the way. Ask for a notification when they open. Nothing is on sale yet.
- **Creator Studio.** Your picks, followers and verified performance in one place.
- **Optional accounts.** Keep your profile across devices. Research still needs no sign-in.
- **Profiles worth sharing.** Social links, public addresses and share cards.

### Bug fixes
- Injury alerts could be skipped for a league after one of its players left the injury report.
- Opening several pages in a row could leave the app stuck on a loading message on some connections.

### Performance improvements
- None.

### Breaking changes
- None for existing API clients. Deleting a shared pick with locked terms now hides it instead of removing its result from your record.

### Known issues
- Premium Picks and paid subscriptions are off. They need Stripe's approval and a legal review before launch, and have been tested only against a stand-in for Stripe.
- Sign-up opens once password-reset email is configured. Until then, free picks and following work without an account.
- Profile pictures are links, not uploads. Links shared to other sites don't show a picture preview. There are no push notifications.

## SharpStats Pro 3.5.1

**Version:** 3.5.1
**Release date:** 2026-12-08

### Features added
- None.

### Bug fixes
- The maintainer performance report (`npm run agent -- performance`) now says why it failed when it can't reach the database, instead of printing a blank line.

### Performance improvements
- None.

### Breaking changes
- None. The app, API and badges are unchanged. The icon library moved to `lucide-react` 1.87 with no visible change.

### Known issues
- Run the performance report with production's `DATABASE_URL` to measure production; `--api` doesn't apply to it.

## SharpStats Pro 3.5.0

**Version:** 3.5.0
**Release date:** 2026-12-07

### Features added
- **Badges you can check.** Select a STEAM or +EV badge to see the evidence behind it: which books moved, from what price to what price and when, or the expected value formula with the numbers filled in. Every validation check is listed with the result.
- **Stricter Steam.** A Steam badge now needs several books moving the same way by a meaningful amount within minutes. Moves after injury news, game-wide re-pricing, single-book moves and conflicting moves are labelled for what they are, and get no badge.
- **Stricter Positive EV.** A better price alone is no longer enough. The badge needs a reliable fair price, a fresh quote at the same line, a game that hasn't started, and an edge that isn't implausibly large.
- **Signal agent team for maintainers.** Claude Code agents and `npm run agent` monitor health, audit live boards and measure signals against the closing market.

### Bug fixes
- Positive EV and Steam could appear for stale prices, games already under way with a stale "pregame" status, or single-book consensus prices. These are now rejected.
- Badges are rechecked every minute, so a badge disappears when its price goes stale or the game starts, even when odds refreshes are hours apart.
- A Steam badge is no longer given to a move seen between two refreshes far apart, since its timing can't be confirmed. The evidence dialog shows how far apart the snapshots were.

### Performance improvements
- None. Validation is in-memory; the once-a-minute recheck reuses stored prices and makes no provider calls.

### Breaking changes
- None. API responses gain `validation` on selections and EV rows and `steamAssessment` on signals. Fewer badges may appear because more are rejected.

### Known issues
- Steam alerts and EV history start using the stricter rules from this release; earlier rows are not re-graded.
- The performance report needs games to reach their start time before closing line value is available.

## SharpStats Pro 3.4.1

**Version:** 3.4.1
**Release date:** 2026-12-06

### Features added
- None.

### Bug fixes
- **Odds and live games are ready right after a deploy.** The server reloads the last odds board at startup instead of starting empty, so Live games' schedule fallback works immediately and deploys don't spend API credits.

### Performance improvements
- One fewer paid refresh per league on every deploy.

### Breaking changes
- None.

### Known issues
- Restored prices are as old as the last refresh; the board's "last updated" time shows when that was.

## SharpStats Pro 3.4.0

**Version:** 3.4.0
**Release date:** 2026-12-06

### Features added
- **MLB and NHL scores no longer depend on ESPN.** When ESPN is unavailable, live scores come from the leagues' official feeds: innings, count and runners for baseball; period, clock, shots and power plays for hockey.
- **MLB and NHL bets keep settling** during ESPN outages.
- **MLB injured list from MLB itself** when ESPN's injury report is unavailable.

### Bug fixes
- None.

### Performance improvements
- None.

### Breaking changes
- None. While ESPN is down, MLB and NHL game ids in `/api/live-games` are the leagues' own.

### Known issues
- Game detail pages (box scores, play-by-play) still need ESPN.
- NHL injuries have no official source; they use ESPN, then the last saved report.
- NBA, NFL and NCAAB still depend on ESPN for scores and injuries.

## SharpStats Pro 3.3.2

**Version:** 3.3.2
**Release date:** 2026-12-06

### Features added
- None.

### Bug fixes
- **Injury report survives provider outages and redeploys.** If ESPN fails, the page shows the last saved report with a notice saying when it was saved, instead of an error.
- **Live games shows today's slate when scores are unavailable.** Teams, start times, live/upcoming status and live sportsbook lines come from the odds feed, with a notice that scores will return when the scoreboard feed recovers.
- **Clearer error messages.** Provider outages now say which feed is down.

### Performance improvements
- None.

### Breaking changes
- None. `GET /api/live-games` adds an optional `notice` field.

### Known issues
- ESPN refuses requests from some Railway network addresses (HTTP 403), and a redeploy can land on one. While that lasts, live scores, box scores, game detail pages and fresh injury updates are unavailable; stats and injuries show their last saved copy.

## SharpStats Pro 3.3.1

**Version:** 3.3.1
**Release date:** 2026-12-06

### Features added
- None.

### Bug fixes
- **Clear message when the odds provider blocks the server.** ESPN is refusing every request from the production API (HTTP 403). The odds status and Make A Bet now say so, instead of "No NBA lines right now".
- **LA Clippers bets grade correctly.** "LA" and "Los Angeles" team names now match between the odds and score providers.
- **Preview deployments reach the API.** Vercel previews now have `VITE_API_URL`.

### Performance improvements
- Vendor code (React, Recharts, TanStack Query) is in separate cached chunks. The app chunk is 211 kB instead of 874 kB.

### Breaking changes
- None.

### Known issues
- **Production has no live odds, live games, injuries or fresh stats until a data source is reachable.** ESPN blocks the Railway network (403). Set `ODDS_API_KEY` on the Railway API service to restore odds. Live games, injuries and stats come only from ESPN, so they stay unavailable (stats serve stale cache) until ESPN unblocks the server or another licensed provider is added.
- Railway still has unused variables (`JWT_SECRET`, `JWT_EXPIRES_IN`, `DEMO_EMAIL`, `DEMO_PASSWORD`, `Database`). The app has no login, so nothing reads them.

## SharpStats Pro 3.3.0

**Version:** 3.3.0
**Release date:** 2026-12-06

### Features added
- **Odds feed diagnostics:** Odds screen → Diagnostics (and `GET /api/odds/diagnostics`) shows whether the provider is connected, whether `ODDS_API_KEY` is present, the last refresh, games, markets and sportsbooks pulled, cache health, and a per-league breakdown with the last error.

### Bug fixes
- **Make A Bet explains missing lines.** If the odds feed is down, the page now says "Live odds data is currently unavailable." with the error and a Retry button, instead of "No NBA lines right now". "No lines" now appears only when a league really has no upcoming games.
- **No more raw configuration warnings for bettors.** Make A Bet shows a plain note ("Showing DraftKings lines only right now…") when the full multi-book feed isn't connected.
- **Lines stay up when The Odds API fails.** A rejected key, exhausted credits or an outage now falls back to ESPN's DraftKings lines instead of an empty board.

### Performance improvements
- None. The diagnostics endpoint reads cached state and one database row; it never spends provider credits.

### Breaking changes
- None. `/api/odds/diagnostics` is new; existing responses are unchanged apart from the clearer warning and error text.

### Known issues
- Multi-book coverage (FanDuel, BetMGM, Caesars and others), player props, EV and arbitrage still need `ODDS_API_KEY` set on the API service. Without it, only DraftKings lines from ESPN are available.
- Like `/api/odds/status`, the diagnostics endpoint is readable by any client (there are no admin accounts). It shows whether a key is set, never the key.


## SharpStats Pro 3.2.3

**Version:** 3.2.3
**Release date:** 2026-12-05

### Features added
- None.

### Bug fixes
- Security: patched two vulnerable build and test dependencies (`cross-spawn`, critical; `ws`, high). This fixes the CI dependency-audit failure that blocked deployments. Neither package ships in the production API or frontend bundle.

### Performance improvements
- None.

### Breaking changes
- None. Both are patch or minor updates within the ranges their parent packages already declare.

### Known issues
- `npm audit` still lists 25 moderate advisories (`minimatch`/`glob` inside jest 29 and typescript-eslint). They don't fail CI (`--audit-level=high`). Fixing them requires upgrading jest to a new major version.

## SharpStats Pro 3.2.2

**Version:** 3.2.2
**Release date:** 2026-12-05

### Features added
- None.

### Bug fixes
- Vercel preview deployments now load data. Each new Vercel deployment has its own URL, and the API used to block every one except the production URL with a CORS error. The API now accepts this project's Vercel URLs and still blocks other sites.

### Performance improvements
- Browsers cache the CORS preflight for 10 minutes, so most API calls skip an extra OPTIONS request.

### Breaking changes
- None. Websites outside the allowlist now get a `403` response instead of a response without CORS headers. Browsers blocked those responses before as well.

### Known issues
- Vercel previews call the production API and use its database. Set `CORS_VERCEL_PROJECT=off` on the production API if previews should use a separate backend.

## SharpStats Pro 3.2.1

**Version:** 3.2.1
**Release date:** 2026-11-29

### Features added
- None.

### Bug fixes
- None.

### Changed
- SharpStats now reads as a sports research and analytics platform: "practice" and "simulated" wording is gone from every screen. Your bets are just bets, tracked in your Research Bankroll, with the same bankroll tracking, analytics and research progression as before.

### Performance improvements
- None.

### Breaking changes
- `GET /api/bankroll` renames the `simulation` field to `overview` (the SharpStats frontend didn't use it).

### Known issues
- The NFL injury "practice participation" report keeps the word "practice": it refers to team practices.

## SharpStats Pro 3.2.0

**Version:** 3.2.0
**Release date:** 2026-11-29

### Features added
- **Daily research objectives:** six steps of a pre-game research session (injury report, line movement, sportsbook prices, team trends, live games, player props), with a bonus for finishing all six.
- **Research streak:** count the days you research in a row, with credits at 3, 7, 14, 30, 60 and 100 days.
- **Research level and badges:** research earns XP toward your level (Scout to Master Analyst) and new badges like Injury Analyst, Line Watcher and Iron Researcher.
- **Research hub and dashboard progress:** see today's objectives, your level, streak, badges and a log of the research you've done.

### Bug fixes
- None.

### Performance improvements
- None.

### Breaking changes
- **Streaks restarted:** the streak now counts research days instead of app opens, so every current streak starts over (best streaks are kept). Migration `008_research_progression.sql` runs at startup.
- Ranks are renamed (Rookie → Scout, Contender → Analyst, Pro → Strategist, Legend → Master Analyst). Levels and XP carry over.

### Known issues
- Sportsbook price comparison is recorded when a game opens on the Odds screen, which may load extra markets (Odds API credits), as before.

## SharpStats Pro 3.1.2

**Version:** 3.1.2
**Release date:** 2026-11-27

### Features added
- None. Same features as 3.1.0 (Games of the Day).

### Bug fixes
- The frontend Docker image builds again (a newer JavaScript method in Make A Bet broke the standalone build). This unblocks the release and production images.

### Performance improvements
- None.

### Breaking changes
- None beyond those in 3.0.0 and 2.0.0, whose database migrations run on the first production deploy since 1.7.0.

### Known issues
- Same as 3.1.1.

## SharpStats Pro 3.1.1

**Version:** 3.1.1
**Release date:** 2026-11-27

### Features added
- None. Same features as 3.1.0 (Games of the Day).

### Bug fixes
- **Security:** a high-severity vulnerability in `effect`, a library used by Prisma's command-line tools, is patched by pinning `effect` 3.22.5. Prisma stays on version 7.
- The 3.1.0 release pipeline was blocked by the dependency audit; 3.1.1 publishes the release and production images.

### Performance improvements
- None.

### Breaking changes
- None beyond those in 3.0.0 and 2.0.0 (this is the first production release since 1.7.0, so their database migrations run on deploy).

### Known issues
- 24 moderate-severity npm audit findings remain; CI fails only on high or critical.

## SharpStats Pro 3.1.0

**Version:** 3.1.0
**Release date:** 2026-11-27

### Features added
- **Games of the Day:** the best game and best bets for NBA, NFL, MLB, NHL and college basketball, every day, from live sportsbook odds, team stats, injuries and line movement. Each pick shows the line, the model's number, expected value, confidence, risk, a star rating, the reasons behind it and where it's priced best, with one tap to add it to your bet slip.
- **Five best bets per league:** overall, underdog, player prop, total and same game parlay.
- **Dashboard widget** with each league's pick.

### Bug fixes
- None.

### Performance improvements
- Picks are cached for 15 minutes; the dashboard widget reuses them and never triggers new odds requests.

### Breaking changes
- None.

### Known issues
- **Data limits:** public betting %, sharp money %, DVOA, EPA, expected goals, FIP, wRC+, weather and probable pitchers aren't available from SharpStats' data sources, so the model doesn't use them. Line-movement signals stand in for sharp action. Each league's "Model inputs" shows exactly what's used.
- **Player props** load only when you press Refresh (one game per league), to protect Odds API credits, and only once sportsbooks have posted them. The Odds API can refuse rapid requests ("Requests are too frequent"); the prop slot says so.
- **Odds API credits:** opening Games of the Day after a server restart loads each league's board (about 3 credits per league), like opening the Odds screen. Refresh also loads props for each Game of the Day.
- **Early-season college basketball** ratings aren't schedule-adjusted, so NCAAB picks lean heavily on the market.
- **Same game parlays** are priced as independent legs, as the bet slip does; real sportsbooks price them lower.

## SharpStats Pro 3.0.0

**Version:** 3.0.0
**Release date:** 2026-11-14

### Features added
- **No sign-in.** SharpStats opens straight to the dashboard. Your browser gets its own profile automatically, starting at $500 with $0 rewards, and keeps your bankroll, bets, rewards, favorites and preferences between visits.
- **Profile menu** with Settings, Preferences, Theme, Reset Bankroll and Reset Application Data.
- **Real page addresses** such as `/stats` and `/bets` that you can bookmark and share.
- Dashboard shortcuts to Odds, Stats and the Injury report.

### Bug fixes
- None.

### Performance improvements
- No sign-in check before the app renders: the dashboard loads immediately.

### Breaking changes
- **Accounts are gone.** Existing email accounts (including the demo account) can't be signed into any more; their data stays in the database but no browser is linked to it. Each browser starts a fresh $500 profile.
- **API:** the `/auth/*` routes, bearer tokens and refresh cookies are removed. Clients send `X-SharpStats-Device` with a random 22–64 character ID instead.
- **Settings removed:** `JWT_SECRET`, `JWT_EXPIRES_IN`, `DEMO_EMAIL`, `DEMO_PASSWORD`. New: `API_RATE_LIMIT`.
- Migration `007_anonymous_profiles.sql` runs automatically at startup.

### Known issues
- **A profile lives in one browser.** Clearing site data, private windows or another device start a new profile; there's no way to move a profile between browsers.
- **The device ID works like a session cookie:** anyone who copies it from the browser's storage can use that profile.
- **Vercel:** page paths need the `frontend/vercel.json` rewrite; if the Vercel project root isn't `frontend`, copy the rewrite to the root.

## SharpStats Pro 2.0.0

**Version:** 2.0.0
**Release date:** 2026-11-14

SharpStats is now a sports research game. You start with $500 of simulated bankroll, earn more by researching real games, and bet it on real lines. It's a game currency: not real money, never withdrawable.

### Features added
- **Earn bankroll by researching:** $100 for each of today's live games you open (up to 5 a day), $25 for stats, the injury report, the odds screen, player research, prop research and market tools, $50 for logging in each day, and $10 for following teams and players.
- **Daily missions** with bonus rewards, and a **Research** page that shows today's limits, missions and every reward you've earned.
- **Make A Bet:** real moneyline, spread and total prices for every league; tap a price, set a stake, review the payout and risk level, and confirm. Bets are graded automatically from final scores and update your bankroll, ROI, units, charts and analytics.
- **New dashboard:** bankroll, open bets, today's activity, live games available, missions, rewards, bankroll growth and performance.
- **Analytics:** ROI, win rate, units, best sport, market and sportsbook, longest win streak, biggest win and biggest loss.
- **Live games** has its own page under Research.
- **Tail** a community pick to put the same selection on your slip.

### Bug fixes
- Closed a hole that let a futures bet be marked as won right after it was placed. Results now come only from final scores; bets the grader can't resolve can be refunded.
- Cancelled bets no longer count toward ROI and win rate.

### Performance improvements
- Repeat views (live games refresh every 15 seconds) are de-duplicated in memory before reaching the database.

### Breaking changes
- **Bet tracker is now Make A Bet.** Bets can't be logged, edited, deleted, imported or graded by hand. Every wager goes through the bet slip.
- **Exports removed:** CSV, Excel and PDF reports, and CSV export on the Odds screen, Stats and Injury report.
- **History reset:** manual and imported bets (and community picks built on them) were moved to archive tables and no longer count. Every bankroll is reset to the $500 start plus simulated results; custom starting bankrolls no longer apply. Migrations `005_bankroll_economy.sql` and `006_counted_bets.sql` run automatically at startup.
- **API removals:** `POST /bets`, `PATCH/DELETE /bets/:id`, `POST /bets/import`, `POST /bets/grade`, `GET /bets/export`, `GET /bets/report/:format`; `PUT /bankroll` accepts only `unit_size`; `POST /open-bets/:id/settle` accepts only `push`.

### Known issues
- **Futures can't win yet.** They're placed and priced normally, but there's no automatic futures grading, so they can only be refunded.
- **Rewards follow data loads:** a page that loads league stats or the odds board in the background counts as a visit. Reward checks can't prove someone read the page, only that the real data was served to them.
- **Mission refs:** prop missions count distinct props; the server checks the prop belongs to a player market but doesn't verify every ID against the board.
- The NCAAB stats payload (about 3 MB) and other open items from the 1.8.0 audit (`docs/APP_AUDIT.md`) still apply.

## SharpStats Pro 1.8.0

**Version:** 1.8.0
**Release date:** 2026-11-14

### Features added
- **Edit and delete bets** from the Bet tracker. Fix a typo, add closing odds for CLV, or remove a duplicate.
- **Log a parlay** from the Parlay builder straight into your tracker.
- **Pages have URLs.** Refreshing keeps your page, Back and Forward work, and you can bookmark any page.
- **Help center** in the footer, with a guide to each page and responsible-gambling resources.
- **⌘K / Ctrl+K** jumps to bet search.
- **Light mode** now looks right everywhere and is remembered.

### Bug fixes
- **Settling a bet no longer erases its details.** Picking Win/Loss/Push used to reset the bet's date, bet type, market, league, pick, line and notes. Bets you settle now keep everything.
- Saving all five favorite sports works again.
- Tailed picks keep their "Tailed @handle" note.
- The Bankroll page can no longer save placeholder values if opened while still loading.
- The Help center link works, and the Bet slip button no longer covers the footer.

### Performance improvements
- None in this release. See `docs/APP_AUDIT.md` (S1, S2) for the planned NCAAB payload and bundle-size work.

### Breaking changes
- None. No database migration. `PATCH /api/bets/:id` now changes only the fields sent, which is what clients already expected.

### Known issues
- **Bets settled before 1.8.0** may already have lost their league, bet type, date, selection, line or notes. This can't be rebuilt automatically. Use the new Edit button to correct any that look wrong.
- Open items from the audit (Market lab and Odds screen overlap, NCAAB payload size, password reset, American-odds entry, wider search) are listed with recommendations in `docs/APP_AUDIT.md`.
- Earlier known issues from 1.7.0 still apply.

## SharpStats Pro 1.7.0

**Version:** 1.7.0
**Release date:** 2026-11-10

### Features added
- **NCAA Division I men's basketball** everywhere a league can be picked: Stats, Odds screen, Live games, Injury report, Market lab and the Bet tracker. All 32 conferences and 365 programs, refreshed from the provider each season.
- **College stats:** team efficiency (offensive/defensive/net rating, tempo, eFG%, turnover %, rebounding %, free throw rate), player stats with PER and usage rate, game logs, AP / Coaches / NET rankings, conference standings, and ATS and over/under records on team pages. KenPom ratings appear when you add a KenPom API key.
- **College odds:** moneyline, spread, total, half markets, team totals, player props and futures (national title, Final Four, conference winners).
- **Simulated betting:** build a bet slip from the Odds screen, pick the sportsbook, enter a stake, review the payout and submit. Singles, parlays, same game parlays and futures. Stakes come out of your simulated bankroll and wagers are graded automatically. No real money is involved.
- **Bankroll:** available balance, exposure, risk %, open positions, a transaction ledger and a bankroll curve.
- **Analytics:** profit and bankroll curves, ROI by sport, conference, bet type and sportsbook, CLV and EV for simulated wagers.

### Bug fixes
- Player game logs now load for college players (the provider labels its regular season differently there).

### Performance improvements
- Placing a moneyline, spread or total reuses the odds board already in memory, so it costs no Odds API credits.

### Breaking changes
- None. Run the API once to apply migration `004_ncaa_sim_betting.sql` (it runs automatically at startup).

### Known issues
- **KenPom** needs a paid KenPom API key (`KENPOM_API_KEY`). The integration follows KenPom's documented ratings endpoint but has not been run against a live key.
- **NET rankings** show last season's final table until the NCAA publishes the first NET of the season (early December).
- **College injuries:** ESPN publishes few or no injury reports for college basketball, so the NCAAB injury report is usually empty.
- **Same game parlays** pay the uncorrelated product of their legs. Real sportsbooks price them lower.
- **Futures and unmatched games** are settled by hand from Simulated wagers (futures when the market is decided; other wagers only if the grader has not matched the game 36 hours after it started).
- **Automatic prop grading** covers basketball props and the props the live tracker already follows for other sports. Other props wait for manual settlement.
- **NCAAB stats payload:** `GET /api/stats/ncaab` returns about 5,500 players (roughly 3 MB). Use `/api/ncaa/players` for paged access.
- **Odds API credits:** NCAAB adds a fifth sport to the credit-paced refresh schedule, so each sport refreshes a little less often on small plans.

## SharpStats Pro 1.6.1

**Version:** 1.6.1
**Release date:** 2026-11-09

### Features added
- **`TRUST_PROXY` setting** for hosting behind Railway, Render, Vercel or Nginx.
- **Health check** at `/health` now identifies the service: `{ "status": "ok", "service": "sharpstats-backend" }`.

### Bug fixes
- **Railway rate limits:** production requests no longer log `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR`. Rate limits now count each visitor separately instead of sharing one bucket for the whole proxy, which could block sign-in for everyone.

### Performance improvements
- None.

### Breaking changes
- None. The `/health` response gained a field; `status` is unchanged.

### Known issues
- **Extra proxy hops:** if a Vercel rewrite forwards API calls to Railway, set `TRUST_PROXY=2`.

## SharpStats Pro 1.6.0

**Version:** 1.6.0
**Release date:** 2026-11-09

### Features added
- **Community:**
  - Share your pending bets as picks, with verified records, reactions (like, fire, lock, tail, fade), comments and share.
  - Tail opens the bet slip pre-filled with the pick.
- **Profiles and follows:** public profiles with your pick record, ROI, units, badges and performance chart. Follow bettors; teams and players you favorite in Stats now power injury alerts and your feed.
- **Activity feed:** picks, big wins, injury news, sharp line moves and headlines in one place.
- **Leaderboards:** global and friends, by units, ROI, win rate, props and sportsbook.
- **Badges, XP, levels and daily streaks** that reward research habits.
- **Notification center:** prop hits, bet results, injury updates, line moves, EV, arbitrage, new followers and activity on your picks, delivered live. Turn each type on or off in Settings.
- **Live game room:** chat, emoji reactions on the game and on individual plays, and your bets on that game tracked live.
- **Mobile:** a bottom navigation bar and a setup checklist for new accounts.

### Bug fixes
- The notification bell was a placeholder; it now shows real notifications.

### Performance improvements
- Feeds and leaderboards are single SQL queries. Headlines are cached for 10 minutes. Live updates arrive by push instead of polling.

### Breaking changes
- None. The new tables are created by migration `003` on startup.

### Known issues
- **Leaderboards and pick lists need users:** they fill in as people share picks, and rate leaderboards need 5–10 settled picks per bettor.
- **Verified records** need bets logged from the Odds screen (so start times are known) and automatic grading.
- **No avatar uploads:** profile photos are HTTPS URLs for now.
- **Not yet built:** groups/circles, web push, email digests, a dedicated news hub and a trade feed (see the roadmap in `docs/REAL_COMPETITIVE_ANALYSIS.md`).
- **Real-time** uses Server-Sent Events rather than WebSockets (see the realtime plan in the same doc).

## SharpStats Pro 1.5.0

**Version:** 1.5.0
**Release date:** 2026-11-09

### Features added
- **Live Game Tracker** (Stats → Live games):
  - NBA, NFL, MLB and NHL games updating every 15 seconds: score, clock, period or inning, possession, game status, win probability and live moneyline, spread and total.
  - Sport-specific detail: NBA timeouts and fouls; NFL down, distance and red zone; MLB count, outs, base runners and pitcher/batter; NHL shots and power plays.
  - Game view with box score, team stats, leaders, win probability chart, recent plays and a sportsbook comparison (opening, current and closing odds).
- **Live player tracker:** pick any player to see current stats, projected finish and the chance of clearing a prop line.
- **Injury Report** (Research → Injury report):
  - Every listed injury in the four leagues, with filters by team, position, status, update date and search.
  - Betting impact ratings for each injury, team health scores and a player page with history, news, practice participation and workload notes.
- **Odds impact:** see how a team's spread has moved since a key player's report. Injury alerts (ruled out, upgrades, downgrades, returns, line movement) appear in the Odds screen alert feed, and the Odds screen has a new "Injury impact" tab.

### Bug fixes
- None.

### Performance improvements
- Live and injury data are cached server-side (10 seconds and 5 minutes), so many open screens share one provider call.
- The live tracker never triggers extra paid odds refreshes. After a restart it shows ESPN's DraftKings line until the next scheduled refresh.

### Breaking changes
- None. The new database tables are created automatically by migration `002` on startup.

### Known issues
- **Impact ratings are estimates:** they're rules of thumb based on season statistics, not a trained model.
- **Spread movement after a report is correlation, not proof** the injury caused it. Reports older than line tracking are compared with the first tracked line instead.
- **Injury history starts with this release:** it shows the status changes SharpStats records from now on, plus ESPN's latest notes.
- **Practice participation and workload limits** are taken from report notes, so they only appear when the notes mention them (mostly NFL).
- **NHL win probability:** ESPN doesn't publish one for the NHL, so it uses the no-vig moneyline.
- **Possession and live lines:** ESPN doesn't publish NBA possession. Once a game starts, ESPN's line is DraftKings' closing line; in-game prices come from the multi-book board on its credit-paced schedule.
- **Quarter/period markets and player prop lines** load on request, because each load uses The Odds API credits. Caesars and Fanatics still have no prices from the provider.

## SharpStats Pro 1.4.1

**Version:** 1.4.1
**Release date:** 2026-11-08

### Features added
- **`GET /health` endpoint** for hosting health checks such as Railway. It returns `{ "status": "ok" }`. `/api/health` is unchanged.

### Bug fixes
- If `PORT` is empty or not a number, the API now uses port 4000 instead of failing to start. When the host assigns a port, the API uses it.

### Performance improvements
- None.

### Breaking changes
- None.

### Known issues
- `/health` responds only after database setup finishes on startup, so set the host's health-check timeout long enough for migrations to run.

## SharpStats Pro 1.4.0

**Version:** 1.4.0
**Release date:** 2026-11-08

### Features added
- **Credit pacing for The Odds API:** automatic refreshes are spaced so your plan's credits last until the monthly reset.
  - The league on screen gets the budget first, and background refresh pauses when the budget can't cover it.
  - Manual Refresh always works.
  - On large plans the normal 30-second cadence is unaffected.
- **Restart-safe quota tracking:** the last credit reading and refresh times survive restarts.

### Bug fixes
- The default refresh schedule could use up the 500-credit free plan in about a day.
- In-play games no longer flood alerts with steam, sharp and "+EV" signals caused by books updating at different speeds.

### Performance improvements
- Fewer provider calls: no background refresh when the budget can't afford it, and no refresh burst on restart.

### Breaking changes
- None.

### Known issues
- On the free plan (500 credits/month), a viewed league updates automatically every few hours. Manual Refresh costs about 3 credits per league. Real 30-second updates for one league during about 4 viewing hours a day need roughly 45,000 credits a month.
- As of 2026-11-08, The Odds API returns no Caesars (`williamhill_us`) or Fanatics prices in either US region. Both stay registered and appear automatically if coverage returns. PrizePicks and Underdog only list player props, so they appear on props, not game lines.

Suggested commit message: `feat(odds): pace The Odds API credits and limit signals to pregame markets`

## SharpStats Pro 1.3.0

**Version:** 1.3.0
**Release date:** 2026-11-08

### Features added
- **Provider selection:** `ODDS_PROVIDER=theoddsapi` makes The Odds API the primary source for DraftKings, FanDuel, BetMGM, Caesars, ESPN BET, Fanatics, BetRivers, PrizePicks and Underdog, with Pinnacle as the sharp reference. Without a key, the screen falls back to ESPN's DraftKings lines and shows a clear warning.
- **Line movement engine:** adds an estimated reverse line movement flag and alerts, alongside the existing steam moves, sharp-money indicators and biggest movers.
- **+EV scanner:** each edge now has a confidence rating from 0 to 100, with the reasons it was scored that way.
- **Line shopping:** worst price per selection; Edge and EV columns in the sportsbook comparison; a "Best vs worst" history chart with market average and fair value.
- **Filters:** a "Props only" toggle.
- **API:** `/api/odds/props` endpoint.
- **Database:** versioned SQL migrations, starting with `odds_selection_history`.

### Bug fixes
- Fixed outdated Market Lab paths in the API docs.
- Fixed the missing browser tab icon.

### Performance improvements
- Range history is written only when the best price, worst price or fair value changes, in batches of up to 500 rows.

### Breaking changes
- None. `/api/odds/player-props` still works alongside `/api/odds/props`.

### Known issues
- `ODDS_API_KEY` is still required for multi-book coverage. Without it, only DraftKings lines are available, and EV, arbitrage, props and the sharp reference stay inactive. The Odds API path is covered by fixture tests and has not been verified against a live key.
- Reverse line movement is an estimate: no provider publishes public betting splits. Large moves can also come from injury or lineup news.
- PointsBet remains retired (Fanatics, 2024). ESPN BET depends on The Odds API's coverage.

Suggested commit message: `feat(odds): add provider selection, reverse line movement, EV confidence and best/worst line history`

## SharpStats Pro 1.2.0

**Version:** 1.2.0
**Release date:** 2026-11-08

### Features added
- **Odds intelligence platform** (Research → Odds screen) for NBA, NFL, MLB and NHL:
  - market board with current/opening/best prices, market average, no-vig probability, EV, arbitrage, Kelly and recommended stake
  - line shopping across DraftKings, FanDuel, BetMGM, Caesars, ESPN BET, Fanatics, BetRivers, PrizePicks and Underdog
  - line-movement charts with steam and sharp-move signals
  - +EV and arbitrage scanners
  - player prop screener with L5/L10/season/home/away/opponent hit rates
  - live alerts with custom rules, a CLV tracker, global search, favorites and CSV export
  - 30-second refresh while open and live push updates over Server-Sent Events
- **Stats research center** (Research → Stats): league leaders, player and team tables, player and team profiles, splits, prop hit-rate research, trend charts, comparison and favorites. Data comes from ESPN and the MLB Stats API; no key is needed.
- **Release tooling:** ESLint, expanded CI, and new deploy, release, CodeQL and Dependabot automation.

### Bug fixes
- Fixed React hook dependencies that recomputed the dashboard's latest bets and the sportsbook comparison columns on every render.

### Performance improvements
- Odds refresh is demand-driven: every 30 seconds while someone is viewing, every 30 minutes otherwise, and slower when provider credits run low.
- Game and prop markets are fetched only when opened, then cached for 2–3 minutes.
- Stats responses are cached in memory and in PostgreSQL, with a stale-data fallback.

### Breaking changes
- Market Lab API paths changed: `GET /api/odds` → `GET /api/odds/scan`, and `GET /api/odds/movement` → `GET /api/odds/snapshots`. The bundled frontend is updated. Only external API clients are affected. Because the REST API is consumed only by the bundled frontend, this ships as a minor release.

### Known issues
- Without `ODDS_API_KEY`, only DraftKings full-game lines (from ESPN) are available. Other books, period and alternate markets, props, no-vig EV and arbitrage need the key. The Odds API integration is covered by fixture tests and has not been verified against a live key yet.
- Public betting percentages are not offered by the configured providers. The screen says so instead of estimating them.
- PointsBet is listed as retired (acquired by Fanatics in 2024). ESPN BET prices depend on what The Odds API still returns.
- Some prop markets (NBA minutes, NHL saves %, fantasy scores) may be rejected by The Odds API. They are marked "not offered" automatically.
- `npm audit` reports 28 low/moderate advisories, mostly through `exceljs` → `uuid`. None are high or critical.

Suggested commit message: `feat: add real-time sportsbook odds intelligence platform with line movement, player props, EV scanning, and arbitrage tracking`

## SharpStats Pro 1.1.1 — 2026-11-07

Fixes local-network frontend connectivity: the API base URL uses `VITE_API_URL` or the current browser host, failed requests log useful diagnostics, and Express permits the documented LAN development origins. Vite environment files remain local and excluded from Docker contexts.

Suggested commit message: `fix(connectivity): support LAN frontend API access`

## SharpStats Pro 1.1.0 — 2026-11-07

This release adds production-oriented authentication and application scaffolding to the market research platform. Sessions now use short-lived JWTs and rotating, hash-stored refresh tokens delivered through HTTP-only cookies. Prisma 7 models the core relational schema through the PostgreSQL driver adapter, while React Query and Zustand handle server-cache and client-auth state.

Bet history can now be exported as CSV, Excel, or PDF. The CSV exporter protects spreadsheet users from formula injection. Automated tests, CI checks, API/deployment documentation, and production Docker images are included.

Odds scanning remains provider-dependent and request-driven. This release does not claim independent game/player predictions, real-time guarantees, or guaranteed arbitrage execution.

### Suggested commit messages

- `feat(auth): add rotating refresh-token sessions`
- `feat(reports): add Excel and PDF bet exports`
- `build(ci): add Jest suites and GitHub Actions checks`
