---
name: signal-ops
description: Run the SharpStats Pro signal agent team. Use for "/signal-ops check" (daily health + validation audit + performance report), "/signal-ops tune" (evidence-based threshold review), "/signal-ops incident <symptom>" (triage a bad badge, stale odds or an outage), or "/signal-ops review" (pre-merge review of a change that touches Steam or Positive EV).
---

# Signal Ops: coordinating the SharpStats signal agents

The team lives in `.claude/agents/`. Subagents cannot call each other, so this session coordinates: dispatch in parallel where tasks are independent, then merge their reports into one answer.

| Agent | Owns |
|---|---|
| `steam-detection` | Steam classifier, line movement, steam thresholds |
| `positive-ev-analyst` | No-vig fair price, EV math, tiers |
| `odds-monitor` | Provider feeds, staleness, credits, missing markets |
| `market-intelligence` | Structured, timestamped research summaries |
| `signal-validator` | The validation gate and the live badge audit |
| `performance-analytics` | Closing line value, calibration, steam follow-through |
| `system-health` | Railway, Vercel, database, CORS, env vars, runtime errors |
| `signal-ux` | Badge UI and explanation dialogs |
| `signal-maintenance` | Tests, docs and env drift, history hygiene |

Shared CLI (read-only): `npm run agent -- <health|audit|performance> [--api URL] [--sport nba,nfl] [--days N] [--json]`. Against production, pass `--api` with the Railway backend URL; ask the user for it if it is not in `.env` as `AGENT_API_URL`.

## Modes

### check (default)
1. In parallel: `system-health` (full health), `signal-validator` (audit every league), `odds-monitor` (provider table), `performance-analytics` (last 14 days).
2. Merge into one report: overall status, then blockers (any audit defect or health FAIL), then warnings, then performance findings. Name the owning agent for each item.

### tune
1. `performance-analytics` for the last 30 days, by league, book and EV band.
2. Hand its findings to `steam-detection` (steam thresholds) and `positive-ev-analyst` (EV and validation limits). Each returns proposed changes with evidence.
3. `signal-validator` reviews the proposals: none may let unvalidated badges through.
4. Present the proposals to the user. Change env defaults or code only on their yes, with tests, following the release workflow.

### incident <symptom>
Route by symptom, then follow the evidence:
- Wrong or surprising badge: `signal-validator` (audit plus the selection's `validation` checks), then `steam-detection` or `positive-ev-analyst`.
- Stale or missing odds: `odds-monitor`, then `system-health`.
- Site or API down, CORS errors, 5xx: `system-health`.
Recovery follows the system-health policy: safe and reversible actions only; restarts, redeploys, env changes, migrations and deletions need the user's explicit yes.

### review
For a diff that touches `backend/src/services/signals`, `oddsAggregator`, `lineMovement`, `evCalculator`, `odds.service` or the odds UI: run `signal-validator` (gate coverage), plus `positive-ev-analyst` or `steam-detection` for the logic and `signal-ux` for UI changes. Block on any path that can show a badge without validation.

## Ground rules for every mode
- Research language only. Never describe movement as sharp money, and never present EV as a prediction or give betting advice.
- Do not call paid odds APIs directly; read through the app.
- Never print secret values.
- After code changes, follow the project's release workflow (branch, docs, version bump, local commit, and push and tag commands for the user to run).
