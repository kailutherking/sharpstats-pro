# SharpStats Pro application audit (1.8.0)

**Date:** 2026-11-14
**Scope:** every navigation page, the API (97 routes), auth, database migrations, mobile layout and the betting workflows, checked against the running app (local Postgres, The Odds API configured).
**Method:** read the frontend shell and feature pages; called every `GET` endpoint as the demo user; ran edit, settle, delete, parlay, theme, search and navigation flows in headless Chrome at desktop (1440 px) and phone (390 px) widths; ran lint, typecheck, the 155 tests and the production build.

## Summary

The app is broadly complete. Every menu item opens a working page, all 59 `GET` endpoints checked return 200 with live data (stats, odds, injuries, live games, NCAA, social) and the baseline lint, typecheck, test and build all passed. The audit found **one data-loss bug**, **one save failure**, **two workflows the UI never exposed** and a set of dead or misleading controls. All of those are fixed in 1.8.0. What remains open is mostly consolidation and scale work, listed at the end with recommendations.

**Status key:** ✅ fixed in 1.8.0 · ⏳ open

Complexity is relative: **S** under a day, **M** one to three days, **L** a week or more.

## Broken features

| # | Item | Description | Impact | UX impact | Complexity | Recommendation | Status |
|---|---|---|---|---|---|---|---|
| B1 | Settling a bet wiped its details | `PATCH /api/bets/:id` parsed with `betSchema.partial()`. Zod 4 applies `.default()` inside `.partial()`, so a request carrying only `{ result: "win" }` reset `bet_date` to now, `bet_type` to Moneyline, `market_key` to h2h, and blanked league, pick, selection, line and notes. Reproduced on the live API. | **Critical.** The Win/Loss dropdown is the main way bets get settled. Analytics by type and league, CLV, auto-grading inputs and dates were corrupted for every manually settled bet. | Silent. Records looked fine until users checked a bet's details or charts. | S | Parse, then keep only the keys the client sent (`parseBetPatch`). Regression tests added. | ✅ |
| B2 | Favorite sports could not save all five leagues | `PUT /api/social/me` capped `favoriteSports` at 4. NCAAB made the list five long, so selecting all five failed with "Too big: expected array to have <=4 items". | Medium | Raw validation error shown in Settings. | S | Cap at `LEAGUES.length`. | ✅ |
| B3 | Tailed picks lost their attribution | Tailing a community pick set `notes: "Tailed @handle"`, but the bet form never displayed the draft's notes, closing odds, result or date. | Medium | Attribution and prefilled data silently dropped. | S | Prefill every field from the draft. | ✅ |
| B4 | Footer "Help center" did nothing | Button without a handler. | Low | Dead control. | S | Opens a Help center panel with page guides, shortcuts and responsible-gambling resources. | ✅ |
| B5 | ⌘K hint without a shortcut | The header search showed a ⌘K badge that did nothing. | Low | Misleading. | S | ⌘K / Ctrl+K focuses bet search (or opens the Bet tracker on phone). | ✅ |

## Partially completed features

| # | Item | Description | Impact | UX impact | Complexity | Recommendation | Status |
|---|---|---|---|---|---|---|---|
| P1 | No way to edit or delete a bet | `PATCH` and `DELETE /api/bets/:id` and `api.deleteBet` existed, but no screen used them. A typo meant a permanently wrong record. | High | Users could not correct mistakes. | S | Edit (pencil) and Delete (trash, with confirm) on each manual bet in the Bet tracker. The form reopens in edit mode with every field filled. Simulated wagers show "SIM" and stay read-only. | ✅ |
| P2 | Parlay builder was a dead end | It calculated odds and payout but couldn't save the parlay anywhere. | Medium | Users had to retype the parlay in the bet form. | S | "Log parlay to bet tracker" opens the bet form with combined odds, stake, legs as the event and a per-leg breakdown in notes. Blocks combined odds above the tracker's 1000.00 cap. | ✅ |
| P3 | Light mode only partly themed | The toggle overrode about a third of the hardcoded dark colors. Pills, cards, icon tiles and secondary text stayed dark, and lime text was unreadable on white. The choice reset on every visit. | Medium | Light mode looked broken. | S | Covered every remaining surface, border and text color, darkened lime text on light backgrounds, and saved the choice. | ✅ |
| P4 | No URL routing | The current page lived only in React state. Refresh always returned to Overview, Back left the app, and pages couldn't be bookmarked or shared. | High | Lost place on every refresh. | S | The page is now kept in the URL hash (`#bet-tracker`), with deep links (kept through sign-in), refresh, Back/Forward and safe fallback for unknown hashes. | ✅ |
| P5 | Bankroll form could save placeholders | The form copied the summary only on first render. Opening Bankroll before the summary loaded showed $1,000 / $25, and Save wrote those over the real values. | Medium | Could overwrite a user's bankroll. | S | The form syncs to the saved values once they load, until the user edits. | ✅ |
| P6 | Header search did nothing outside the tracker | It filtered bets but stayed on the current page, so typing on Stats showed no result. | Low | Looked broken. | S | Typing jumps to the Bet tracker with results. | ✅ |
| P7 | Odds search covers only cached games | `/api/odds/search` matches games and teams already on a loaded board. Teams not playing today (for example "lakers") and player names return nothing. | Medium | Search looks empty for valid queries. | M | Index teams from the stats cache and players from the props cache. Say "no game today" for known teams. | ⏳ |
| P8 | Bet form is decimal-only | The Odds screen speaks American odds; the bet form and Pick analysis accept only decimal. | Medium | Manual conversion when logging from a sportsbook ticket. | S–M | Add an odds-format toggle (American/decimal) to the bet form, with a saved preference in Settings. | ⏳ |
| P9 | Account management | Settings covers display name, sportsbooks and community profile. There's no password change, forgot-password flow or account deletion. | Medium (security and compliance) | Users who forget a password are locked out. | M | Add password change first (S), then email reset (needs an email provider) and self-serve deletion. | ⏳ |

## Placeholder features

No placeholder pages, lorem text or mock data were found in shipped screens. Each scanner reports honestly when a provider returns no data. Three fixed strings were stale or misleading and are now fixed:

| # | Item | Description | Impact | Complexity | Status |
|---|---|---|---|---|---|
| PH1 | "Good morning" at all hours | Overview greeting ignored the clock. | Low | S | ✅ follows the time of day |
| PH2 | "© 2025" | Hardcoded year. | Low | S | ✅ current year |
| PH3 | "all-time profit" when losing | Sidebar showed a green up arrow and "profit" for negative totals. | Low | S | ✅ red down arrow and "loss" when negative |

## Unused features

| # | Item | Description | Impact | Complexity | Recommendation | Status |
|---|---|---|---|---|---|---|
| U1 | Unused API routes | `GET /api/ncaa/players`, `/ncaa/teams`, `/ncaa/live-games`, `/api/odds/props` and `/api/odds/status` have no frontend caller. All return valid data. | Low (maintenance) | S | Keep `ncaa/players` (paged; see S1) and wire it in. Document the rest as public API or remove them. | ⏳ |
| U2 | `api.deleteBet` | Client method with no caller. | — | — | Now used by Delete in the Bet tracker. | ✅ |

## Duplicate features

| # | Item | Description | Impact | UX impact | Complexity | Recommendation | Status |
|---|---|---|---|---|---|---|---|
| D1 | Market lab vs Odds screen | Both offer best odds, +EV, arbitrage, player props and line movement, from different endpoints (`/odds/scan` vs `/odds/*`) with different math and filters. | Medium | Two answers to the same question, and users can't tell which to trust. | M | Keep the Odds screen as the single market view. Move Market lab's unique parts (calibration model, auto-grade, portfolio caps) into Odds screen tabs, then retire the page. Needs a product decision. | ⏳ |
| D2 | Parlay builder vs simulated bet slip | The slip builds parlays from live prices; the builder takes typed odds. | Low | Mild overlap, but they serve different jobs (live simulation vs any ticket). | — | Keep both. The builder now logs to the tracker and points to the slip for live prices. | ✅ clarified |
| D3 | Kelly calculator twice | Pick analysis and the Bankroll page both compute fractional Kelly with separate inputs. | Low | Minor | S | Make Bankroll's Kelly mode link to Pick analysis, or share one component. | ⏳ |

## Features that don't match the UI

| # | Item | Description | Status |
|---|---|---|---|
| M1 | ⌘K badge | Badge promised a shortcut that didn't exist. | ✅ |
| M2 | "Help center" | Looked like a link and did nothing. | ✅ |
| M3 | Bankroll "Flat / Kelly" toggle | Looks like a saved setting but only changes the on-page suggestion and resets on reload. | ⏳ label it a calculator, or save it with the bankroll |
| M4 | "Bankroll growth" bar | Width is `current / starting × 60%`, an arbitrary scale with no axis. | ⏳ show a labelled range (for example −50% to +100%) |

## Features that need polish

| # | Item | Description | Complexity | Status |
|---|---|---|---|---|
| X1 | Bet slip button covered the footer | The floating "Bet slip" button covered the footer links on desktop. | S | ✅ footer padding |
| X2 | Help and dialogs keyboard support | The new Help center closes on Esc and has dialog semantics. The Bet form doesn't close on Esc yet. | S | ⏳ add Esc to BetModal |
| X3 | Bet tracker scale | No sorting or pagination, so every bet renders. Fine for hundreds of bets, slow for thousands. | M | ⏳ server paging and column sort |

## Performance, security and deployment

| # | Item | Description | Impact | Complexity | Recommendation | Status |
|---|---|---|---|---|---|---|
| S1 | NCAAB stats payload | `GET /api/stats/ncaab` returns 3.6 MB (about 5,500 players). It's already noted in 1.7.0 known issues. | High on mobile data | M | Have the Stats page request paged players from `/api/ncaa/players` and trim the league payload to leaders and teams. | ⏳ |
| S2 | Frontend main chunk over 500 kB | Vite warns at build time. Heavy pages are already lazy-loaded; charts and the app shell aren't. | Medium (first load) | S | Split `recharts` and the social components into lazy chunks. | ⏳ |
| S3 | Auth and API hardening | Spot-checked, not a full security review: JWT access tokens with rotating httpOnly refresh cookies, Helmet, CORS allowlist, rate limits on auth and social writes, Zod validation and parameterised SQL in the routes read, per-user scoping on bet queries. No issues found in what was read. | — | M | Run `/security-review` or a dedicated pass before a public launch. | ⏳ spot-checked |
| S4 | Hardcoded LAN origins | `app.ts` allows `192.168.1.179/180` origins for phone testing. Harmless in production, since requests also need a valid token, but environment-specific. | Low | S | Move them to `CLIENT_ORIGIN` in local `.env`. | ⏳ |
| S5 | Stale `VITE_API_URL` | A local `frontend/.env.local` pinned the API to an old LAN IP and blocked sign-in once the IP changed. The default (page hostname) works on localhost and any LAN IP. | — | S | Fixed locally; `docs/DEVELOPMENT.md` should warn not to pin an IP. | ✅ local |

## Data note

Bets settled through the Win/Loss dropdown **before 1.8.0** may already have lost their league, bet type, date, selection, line or notes (B1). That data can't be rebuilt automatically. Spot-check older settled bets with the new Edit button, especially if analytics by type or league look skewed.

## Recommended next steps

1. **D1** Consolidate Market lab into the Odds screen (product decision first).
2. **S1** Page NCAAB player data. Largest performance win on phones.
3. **P9** Password change and reset.
4. **P8** American-odds entry in the bet form.
5. **P7** Wider search index (all teams and players).
