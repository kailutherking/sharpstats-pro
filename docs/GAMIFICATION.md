# Research progression (gamification) design

**Version:** 3.2.0 · **Date:** 2026-11-29

SharpStats Pro's gamification exists to build a research habit. The message to the user is *"you become a better researcher by doing the work"*, not *"you're playing a game"*. Every reward points at a real research step a sharp bettor would take before placing a bet.

## 1. Audit (before 3.2.0)

| Element | Verdict | Why |
|---|---|---|
| Server-granted credits, daily caps, one credit per item per day | **Real product** | Credits can't be faked from the browser; limits are clear and fair. |
| Live-game check (must be today's game or in progress) | **Real product** | Ties the reward to genuine research. |
| Bankroll ledger, bankroll curve, slip stake reservation | **Real product** | Every dollar has an audit trail, like a brokerage statement. |
| "Simulated bankroll", "game currency" | **Demo feel** | Signals a toy. It doesn't say *why* the money exists (to test your research). |
| "Daily missions", "Today's rewards", "Rewards earned" | **Demo feel** | Video-game vocabulary; nothing connects them to research quality. |
| Missions: "View 3 live games", "Check the Odds Screen" | **Unfinished** | Page visits, not research steps. Line movement, price comparison and team trends, core sharp workflows, earned nothing. |
| Log labels: "Stats page viewed", "Odds screen used" | **Demo feel** | Describes clicks, not work done. |
| Two disconnected progressions: research rewards (bankroll) and Community XP/levels/badges | **Unfinished** | Research earned no XP; the daily streak counted *app opens*, so the streak rewarded showing up, not researching. |
| Ranks "Rookie, Contender, Pro, Sharp, Legend" | **Mixed** | Generic sports-game ranks; "Sharp" fits, the rest don't speak to research. |
| Badges | **Mixed** | Good betting and community badges; none for research itself. |
| Toasts "+$25 · Stats page viewed" | **Demo feel** | A coin sound with no context. |

## 2. Benchmarks and what we took from each

| Product | What makes its progression legitimate | Applied in SharpStats |
|---|---|---|
| **Duolingo** | Streaks with a visible week row; a clear daily goal; streak milestones. | Research streak with a 7-day row; milestone credits at 3/7/14/30/60/100 days; six daily objectives with a progress bar. |
| **Strava** | Rewards real effort, logged as a record of work; personal bests. | Research log with dated actions ("Line movement analysis · NBA · 7:04 PM"); best streak. |
| **Chess.com** | Ratings and titles that mean skill; puzzles as daily training. | Research level and rank titles (Scout → Master Analyst); objectives framed as daily training for bets. |
| **Robinhood / Coinbase Learn & Earn** | Credits for learning, tied to the product's core value; money never trivialized. | Research credits fund the Research Bankroll, where users track how their reads perform; "no real money" stated everywhere money appears. |
| **DraftKings Dynasty** | Tiers that unlock status over time. | Rank thresholds at levels 5/10/15/25 with "next rank" shown. |
| **Yahoo Fantasy / PrizePicks** | Social proof and records that people care about. | Badges and levels shown on Community profiles; picks graded from final scores only. |

## 3. Naming conventions

| Before | After | Notes |
|---|---|---|
| Simulated bankroll | **Research Bankroll** | Positioned as decision tracking; "no real money" stated where money moves (slip, footer, Help). The word "practice" is not used (3.2.1). |
| Research reward | **Research credit** | Unit of value earned by research. |
| Rewards earned | **Research credits** / **Research progress** | |
| Daily missions | **Daily research objectives** | |
| Mission complete | **Objective complete** | |
| (none) | **Research session complete** | All six objectives: +$100 bonus. |
| Daily streak (app opens) | **Research streak** | Days with at least one research action. |
| Reward history | **Research log** | |
| Daily visit | **Daily check-in** | Not research; doesn't build the streak. |
| Achievements | **Research level & badges** | |
| Rookie / Contender / Pro / Sharp / Legend | **Scout / Analyst / Strategist / Sharp / Master Analyst** | Levels 1 / 5 / 10 / 15 / 25. |
| Simulated wager / bet | **Bet** | Slip header "RESEARCH BANKROLL · NO REAL MONEY". |
| "Stats page viewed", "Odds screen used"… | "League stats review", "Odds board check", "Line movement analysis", "Sportsbook price comparison", "Team trend review"… | Labels name the research action. |

## 4. Research credits (what earns what)

| Research action | Recorded when | Credit | Limit |
|---|---|---|---|
| Live game review | A game feed for today's game (or one in progress) loads | $100 | 5 a day |
| Injury report review | The injury report loads | $25 | 1 a day |
| Line movement analysis | Line movement, or a game line's price history, loads | $25 | 1 a day |
| Sportsbook price comparison | A game opens on the Odds screen (every book side by side) | $25 | 1 a day |
| Team trend review | A team page loads in Stats (or a team's injuries) | $25 | 1 a day |
| League stats review, Player research, Prop research, Odds board check, Market scan | The data loads | $25 each | 1 a day each |
| Watchlist addition | Star a team or player | $10 | once per item, 5 a day |
| Daily check-in | First visit of the day (not on a profile's first day) | $50 | 1 a day |

## 5. Daily research objectives (the session)

1. Review the injury report (+$25)
2. Analyze line movement (+$25)
3. Compare sportsbook prices on 3 games (+$50)
4. Review 2 teams' trends (+$25)
5. Review 3 live games (+$75)
6. Research 2 player props (+$50)

All six: **Research session complete** (+$100). Progress counts distinct games, teams and props. Days reset at midnight US Eastern.

## 6. Streak system

- A research day is any day with at least one research action. The check-in, objective bonuses and streak bonuses don't count, so the streak can't be kept by opening the app.
- The streak survives until the end of the next day (shown as "Research today to keep your streak").
- Milestones: 3 days +$50, 7 +$100, 14 +$150, 30 +$300, 60 +$500, 100 +$1,000, each with a notification.
- Best streak is kept. 3.2.0 restarted every streak, because the old streak measured app opens.

## 7. Progression system (research level)

One level for everything: research, bets and community. XP: research action 2, objective 10, full session 25, research day 5, plus the existing betting and community XP and badge XP. Level n needs 50·n·(n−1) XP. Rank titles: Scout (1), Analyst (5), Strategist (10), Sharp (15), Master Analyst (25). The level card shows XP to the next level and the next rank.

## 8. Achievement system (research badges)

| Badge | Requirement | XP |
|---|---|---|
| First Session | Complete a daily research objective | 25 |
| On a Roll | 7-day research streak | 100 |
| Injury Analyst | Review the injury report on 10 days | 75 |
| Line Watcher | 10 line movement analyses | 75 |
| Price Shopper | Compare prices on 25 games | 100 |
| Film Room | Review 25 live games | 100 |
| Prop Scout | Research 25 player props | 100 |
| Trend Spotter | 15 team trend reviews | 75 |
| Full Desk | Complete every objective on 5 days | 200 |
| Centurion | 100 research actions | 150 |
| Iron Researcher | 30-day research streak | 300 |

Betting and community badges (First Pick, Hot Streak, ROI King, Sharp Bettor…) are unchanged.

## 9. UX principles

- **Explain the why next to every number:** credits fund the Research Bankroll that tracks your bets; objectives are a pre-game workflow.
- **Show progress, not only totals:** objective bars, XP to next level, days to next streak milestone, badge progress.
- **Make it a record:** the research log reads like a work journal, with time and league.
- **Never trivialize money:** "no real money" wherever money moves (slip, footer, Help center); results only from final scores.
- **Quiet celebration:** toasts say what happened ("Research logged", "Objective complete", "Streak milestone") and what it earned.

### Simulated money and creator earnings

Research credits and the bankroll are virtual. Creator earnings are real payments held by Stripe and stored in separate tables. No code path converts one to the other, and subscribing or selling earns no credits.

## 10. Code map

- `backend/src/services/rewards.service.ts`: credit rules, objectives, session bonus, streak milestones, research summary (objectives, session, streak, progression).
- `backend/src/services/social/gamification.service.ts`: ranks, research facts, research XP and badge progress.
- `backend/src/services/social/profile.service.ts`: `recordResearchDay` (research streak).
- `backend/src/db/migrations/008_research_progression.sql`: research badges, streak reset.
- Routes recording the new actions: `odds.routes.ts` (movement, history, game), `stats.routes.ts` and `injury.routes.ts` (team pages).
- `frontend/src/components/economy/Economy.tsx`: objectives, streak card, level card, session summary, research log, toasts.
- `frontend/src/pages/ResearchPage.tsx`: research hub. `App.tsx`: dashboard, sidebar, bankroll and help copy.
