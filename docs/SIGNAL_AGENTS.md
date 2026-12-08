# Run the Steam and Positive EV signal agents

SharpStats uses a team of Claude Code agents to monitor, test and improve its Steam and Positive EV signals. The agents are defined in `.claude/agents/` and coordinated by the `/signal-ops` skill in `.claude/skills/signal-ops/`. They work through two pieces of code that run inside the product itself: a steam classifier and a signal validation gate. They also use one read-only command-line tool, `npm run agent`.

For what the badges mean to a user, see [Steam and Positive EV badges](./LEARN.md#steam-and-positive-ev-badges).

## The agent team

| Agent | Responsibility |
|---|---|
| `steam-detection` | Classifies line movement. Owns `backend/src/services/signals/steamClassifier.ts` and `signalsFor` in `lineMovement.service.ts`. |
| `positive-ev-analyst` | No-vig fair prices, EV math and tiers. Owns `evCalculator.service.ts` and the fair-value logic in `oddsAggregator.service.ts`. |
| `odds-monitor` | Provider availability, stale or missing markets, credits and rate limits. Read-only. |
| `market-intelligence` | Structured, timestamped research summaries per market. Read-only. |
| `signal-validator` | The validation gate (`signalValidator.ts`) and the live badge audit. |
| `performance-analytics` | Closing line value, calibration by EV band, steam follow-through. Read-only. |
| `system-health` | Railway, Vercel, database, CORS, environment and runtime errors. Recovery limited to safe, reversible actions. |
| `signal-ux` | Badge UI and the evidence dialogs (`frontend/src/components/odds/SignalExplainer.tsx`). |
| `signal-maintenance` | Tests, docs and env drift, history table hygiene. |

In Claude Code, type `/signal-ops check` for a combined health, audit and performance report. The other modes are `/signal-ops tune`, `/signal-ops incident <symptom>` and `/signal-ops review`. You can also call one agent directly, for example "ask the signal-validator agent to audit NBA".

## Steam classification

Every recorded price change is a move. For each side, `classifySteam` takes the moves inside the window, collapses them to one net move per book, and assigns one status:

| Status | Meaning | Badge |
|---|---|---|
| `steam` | At least `ODDS_STEAM_MIN_BOOKS` books moved the same way, at least the cents threshold (or the line moved), with few books against | Yes, if validation passes |
| `possible_steam` | Same-direction moves at 2 or more books, but below the book or size threshold | No |
| `market_adjustment` | The moving books re-priced most of this game's markets at once | No |
| `injury_related` | An injury status change for the team or player landed within the lookback | No |
| `price_move` | One book moved | No |
| `unverified` | Books moved in conflicting directions | No |

SharpStats only sees a price when it refreshes, so a move is timed by the two snapshots it was seen between. If any book in the steam group was last seen more than the window before its new price (or never), the side is `unverified`: the move may have happened at any point in that gap, so it cannot be placed inside the window. The dialog shows each move's snapshot gap.

Signals and validation are recomputed at least every `SIGNAL_RECHECK_SECONDS` (default 60), even when no new prices arrive, so a badge that ages past the freshness limit or a game that reaches its start time loses the badge without waiting for the next paid refresh. Freshness uses when SharpStats last received the price; a price restored from the database after a restart keeps its original receive time.

Movement is measured in cents of American odds, with -100 and +100 as the same point. In the example below, the median move is 25 cents, so the side is classified `steam`:

```text
Dillon Brooks · Points Over 15.5 · window 10 min
  DraftKings  -110 → -145  35¢ toward   12:02
  FanDuel     -115 → -140  25¢ toward   12:06
  BetMGM      -110 → -135  25¢ toward   12:09
```

In-play markets never get a Steam badge. Thresholds are listed in the [configuration reference](./CONFIGURATION.md#odds_steam_min_cents).

## Signal validation gate

`applyValidation` in `oddsAggregator.service.ts` runs on every selection. The result is stored on `selection.validation` (`ev` and `steam`, each with every check, pass or fail, and a plain-language detail). When validation fails, `tier` is cleared and `signals.steam` is false. The EV scanner, EV history and +EV alerts only use prices that passed (`hasValidEv`).

Positive EV checks:

- `market_available`: a comparable priced book at the market line.
- `sportsbook_source`: a bettable sportsbook, not a reference or DFS price.
- `line_consistency`: the book's line matches the selection's line. Over 15.5 is never compared with Over 17.5.
- `odds_format`: the American and decimal odds agree.
- `freshness`: the price was seen recently, and the sportsbook updated it recently.
- `event_timing`: the game is not final, and is not past its start time while still reported as pregame.
- `player_identity` and `selection_direction`: the prop has a player, and the side is Over/Under, Yes/No or a team in the game.
- `probability` and `fair_source`: the fair probability is usable and comes from the sharp book or at least `SIGNAL_MIN_FAIR_BOOKS` books.
- `ev_math`, `ev_threshold` and `plausibility`: EV = P(win) × net profit − P(lose) × stake, recomputed and matched; at least 0.5%; at most `SIGNAL_MAX_PLAUSIBLE_EV`.

Steam checks are `steam_evidence`, `event_timing` (pregame only), `player_identity`, `selection_direction`, `freshness` of the last move, `line_consistency` across the moving books, and `odds_format`. See the [signal validation settings](./CONFIGURATION.md#signal_max_seen_age_seconds).

## Agent commands

Each command is read-only and exits with code 1 when it finds a failure.

Check the local API (start it first with `npm run dev`):

```bash
npm run agent -- health
```

Audit every league's board for badges that skipped validation, and count rejections by reason:

```bash
npm run agent -- audit --sport nba,nfl
```

Measure signals against the closing market over the last 14 days (needs `DATABASE_URL`):

```bash
npm run agent -- performance --days 14
```

The report reads the database directly, not through the API, so `--api` doesn't apply. For production, run it with production's `DATABASE_URL`, for example through `railway run` from `backend/`. If it can't connect, it exits 1 with the cause, such as `Cannot read signal history from DATABASE_URL: ECONNREFUSED`.

Check production. Replace the placeholder URLs with your deployment's:

```bash
npm run agent -- health --api https://your-backend.example --origin https://your-frontend.example
```

Add `--json` to any command for machine-readable output. [`AGENT_API_URL`](./CONFIGURATION.md#agent_api_url) sets the default backend.

## How performance is measured

Short-run win rates say little about expected value, so the performance report measures each signal against the closing market:

- Closing EV is the closing no-vig fair probability × the signal's decimal price − 1. A positive value means the signal beat the close.
- Calibration compares estimated EV with closing EV by band (0.5–3%, 3–6%, 6–10%, 10%+). Large estimated edges that close negative usually mean stale lines, not value.
- Steam follow-through is the share of steam sides whose fair probability kept rising until the start.

Results from fewer than about 30 closed signals are reported as provisional. Threshold changes are proposed with evidence and applied only after review.

## Safety rules

- Agents never describe line movement as sharp money, never present EV as a prediction, and never give betting advice.
- Agents read odds through the SharpStats API and never call paid odds providers directly.
- Secret values are never printed. Environment variables are reported by name only.
- Production changes need the user's explicit approval. That includes restarts, redeploys, environment or CORS changes, database migrations, deletions, and paid refreshes.
