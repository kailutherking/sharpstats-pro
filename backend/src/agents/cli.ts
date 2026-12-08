import dotenv from "dotenv";
import { z } from "zod";
import { auditBoard, formatAudit } from "./signalAudit";
import type { AuditSelection, BoardAudit } from "./signalAudit";
import { describeError, envChecks, formatHealth, overall, probe } from "./healthCheck";
import type { HealthCheck } from "./healthCheck";
import { agentDeviceId } from "./deviceId";
import { formatReport, loadReport } from "./signalPerformance";

/**
 * Entry point the SharpStats agents run (see .claude/agents). Every command is read-only.
 *
 *   npm run agent -- health       [--api URL] [--frontend URL] [--origin URL] [--json]
 *   npm run agent -- audit        [--api URL] [--sport nba,nfl] [--json]
 *   npm run agent -- performance  [--days 14] [--json]
 *
 * Exit code 1 means the agent found a failure (health fail or audit defect).
 */

dotenv.config({ path: process.env.ENV_FILE ?? "../.env" });

const SPORTS = ["nba", "nfl", "mlb", "nhl", "ncaab"];

function flag(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index > 0 ? process.argv[index + 1] : undefined;
}

const json = process.argv.includes("--json");
const apiUrl = (flag("api") ?? process.env.AGENT_API_URL ?? `http://localhost:${process.env.PORT ?? 4000}`).replace(/\/$/, "");
const sports = (flag("sport") ?? SPORTS.join(",")).split(",").map((sport) => sport.trim()).filter((sport) => SPORTS.includes(sport));
/** The API requires a device header; the agents use one stable anonymous profile. */
const apiHeaders = { "X-SharpStats-Device": agentDeviceId() };
/** Prints the human report, or the JSON form with --json. */
const print = (asJson: () => string, text: string) => console.log(json ? asJson() : text);

/** The board response carries full selections; the audit checks the fields it reads exist. */
const boardSchema = z.object({
  selections: z.array(z.custom<AuditSelection>((value) => typeof value === "object" && value !== null && "id" in value && "signals" in value)).default([]),
});

async function health(): Promise<number> {
  const checks: Array<HealthCheck> = envChecks(process.env);
  if (process.env.DATABASE_URL) {
    const started = Date.now();
    const { pool } = await import("../db/pool.js");
    try {
      await pool.query("SELECT 1");
      checks.push({ name: "database", status: "pass", detail: "connected", ms: Date.now() - started });
    } catch (error) {
      checks.push({ name: "database", status: "fail", detail: describeError(error), ms: Date.now() - started });
    } finally {
      await pool.end();
    }
  }
  const origin = flag("origin") ?? process.env.AGENT_FRONTEND_ORIGIN ?? process.env.CLIENT_ORIGIN?.split(",")[0]?.trim();
  checks.push(...await probe({ apiUrl, frontendUrl: flag("frontend") ?? process.env.AGENT_FRONTEND_URL ?? origin, origin, sports, fetch, apiHeaders }));
  print(() => JSON.stringify({ overall: overall(checks), checks }, null, 2), formatHealth(checks));
  return overall(checks) === "fail" ? 1 : 0;
}

async function audit(): Promise<number> {
  const audits: Array<BoardAudit> = [];
  for (const sport of sports) {
    const response = await fetch(`${apiUrl}/api/odds?sport=${sport}&limit=4000`, { headers: apiHeaders, signal: AbortSignal.timeout(30_000) });
    if (!response.ok) {
      audits.push({ ...auditBoard(sport, []), ok: false, defects: [{ id: "", label: sport, problem: `Board request failed: HTTP ${response.status}` }] });
      continue;
    }
    audits.push(auditBoard(sport, boardSchema.parse(await response.json()).selections));
  }
  print(() => JSON.stringify(audits, null, 2), audits.map(formatAudit).join("\n\n"));
  return audits.every((item) => item.ok) ? 0 : 1;
}

async function performance(): Promise<number> {
  const days = Math.max(1, Math.min(90, Number(flag("days") ?? 14) || 14));
  const { pool } = await import("../db/pool.js");
  try {
    const report = await loadReport(pool, days).catch((error: unknown) => {
      throw new Error(`Cannot read signal history from DATABASE_URL: ${describeError(error)}`, { cause: error });
    });
    print(() => JSON.stringify(report, null, 2), formatReport(report));
  } finally {
    await pool.end();
  }
  return 0;
}

const commands = { health, audit, performance };
const isCommand = (value: string | undefined): value is keyof typeof commands => value !== undefined && Object.hasOwn(commands, value);

const command = process.argv[2];
if (isCommand(command)) {
  commands[command]().then((code) => { process.exitCode = code; }, (error: unknown) => {
    console.error(describeError(error));
    process.exitCode = 1;
  });
} else {
  console.error(`Usage: npm run agent -- <${Object.keys(commands).join("|")}> [--json]`);
  process.exitCode = 2;
}
