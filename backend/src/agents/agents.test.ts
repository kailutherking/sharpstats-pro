import { auditBoard } from "./signalAudit";
import type { AuditSelection } from "./signalAudit";
import { describeError, envChecks, overall, probe } from "./healthCheck";
import { buildReport, closingEv } from "./signalPerformance";
import { agentDeviceId } from "./deviceId";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { EvSignalRow } from "./signalPerformance";

const passing = { kind: "ev" as const, valid: true, checks: [], rejectedBy: [], checkedAt: "" };
const failing = (reason: string) => ({ kind: "ev" as const, valid: false, checks: [], rejectedBy: [reason], checkedAt: "" });

function sel(partial: Partial<AuditSelection> & Pick<AuditSelection, "id">): AuditSelection {
  return {
    label: partial.id, sport: "nba", market: "h2h", tier: null, ev: null, best: null, updatedAt: "",
    signals: { steam: false, sharp: false, reverse: false, moves: 0, lastMoveAt: null },
    validation: { ev: null, steam: null }, ...partial,
  };
}

describe("signal audit", () => {
  it("passes a board where every badge is validated", () => {
    const audit = auditBoard("nba", [
      sel({ id: "a", tier: "strong", ev: 0.04, validation: { ev: passing, steam: null } }),
      sel({ id: "b", ev: 0.3, validation: { ev: failing("plausibility"), steam: null } }),
    ]);
    expect(audit.ok).toBe(true);
    expect(audit.evBadges).toBe(1);
    expect(audit.evRejected).toBe(1);
    expect(audit.rejectionReasons).toEqual({ "ev:plausibility": 1 });
  });

  it("flags badges that skipped validation, steam without evidence and duplicates", () => {
    const audit = auditBoard("nba", [
      sel({ id: "a", tier: "positive", ev: 0.01 }),
      sel({ id: "b", signals: { steam: true, sharp: false, reverse: false, moves: 1, lastMoveAt: null } }),
      sel({ id: "b" }),
    ]);
    expect(audit.ok).toBe(false);
    expect(audit.defects.map((defect) => defect.problem)).toEqual(expect.arrayContaining([
      "Duplicate selection on the board",
      "Positive EV badge without a passing validation",
      "Steam badge without a passing validation",
    ]));
  });
});

interface FakeResponse { status: number; body?: object; headers?: Map<string, string> }

describe("system health", () => {
  it("reports missing variables by name only", () => {
    const checks = envChecks({ DATABASE_URL: "postgres://secret" });
    expect(checks.find((check) => check.name === "env:DATABASE_URL")).toMatchObject({ status: "pass", detail: "set" });
    expect(checks.find((check) => check.name === "env:ODDS_API_KEY")?.status).toBe("warn");
    expect(JSON.stringify(checks)).not.toContain("secret");
    expect(overall(envChecks({}))).toBe("fail");
  });

  it("probes the backend, provider status, CORS and the frontend", async () => {
    const responses = new Map<string, FakeResponse>([
      ["GET http://api/health", { status: 200 }],
      ["GET http://api/api/odds/status?sport=nba", { status: 200, body: { label: "The Odds API", connected: true, lastSuccessAt: new Date().toISOString(), lastError: null } }],
      ["GET http://api/api/odds/status?sport=nfl", { status: 200, body: { label: "The Odds API", connected: false, lastSuccessAt: null, lastError: "HTTP 401" } }],
      ["OPTIONS http://api/api/odds/status?sport=nba", { status: 204, headers: new Map([["access-control-allow-origin", "https://sharpstats.app"]]) }],
      ["GET https://sharpstats.app", { status: 200 }],
    ]);
    const fakeFetch = async (url: string, init?: { method?: string }) => {
      const hit = responses.get(`${init?.method ?? "GET"} ${url}`) ?? { status: 404 };
      return { ok: hit.status < 400, status: hit.status, headers: { get: (name: string) => hit.headers?.get(name) ?? null }, json: async () => hit.body ?? null };
    };
    const checks = await probe({ apiUrl: "http://api/", origin: "https://sharpstats.app", frontendUrl: "https://sharpstats.app", sports: ["nba", "nfl"], fetch: fakeFetch });
    const byName = Object.fromEntries(checks.map((check) => [check.name, check.status]));
    expect(byName).toEqual({ "backend:/health": "pass", "odds:nba:status": "pass", "odds:nfl:status": "fail", "cors:preflight": "pass", frontend: "pass" });
  });
});

function row(peakEv: number, american: number, closeFair: number | null): EvSignalRow {
  return { sport: "nba", book: "draftkings", market: "h2h", american, peakEv, openFair: 0.5, closeFair, durationSeconds: 600 };
}

describe("CLI errors", () => {
  it("names the cause when pg throws an error with an empty message", () => {
    // pg surfaces a refused connection as an AggregateError whose message is "" and whose code is ECONNREFUSED.
    const refused = Object.assign(new AggregateError([new Error("connect ECONNREFUSED 127.0.0.1:5432")], ""), { code: "ECONNREFUSED" });
    expect(describeError(refused)).toBe("ECONNREFUSED");
    expect(describeError(new Error(`Cannot read signal history: ${describeError(refused)}`, { cause: refused }))).toBe("Cannot read signal history: ECONNREFUSED");
    expect(describeError(new Error("fetch failed", { cause: Object.assign(new Error(""), { code: "ENOTFOUND" }) }))).toBe("fetch failed: ENOTFOUND");
  });
});

describe("signal performance", () => {
  it("measures closing line value, not win rate", () => {
    expect(closingEv(row(0.1, 120, 0.5))).toBeCloseTo(0.1);
    expect(closingEv(row(0.1, 120, 0.4))).toBeCloseTo(-0.12);
    expect(closingEv(row(0.1, 120, null))).toBeNull();
  });

  it("flags optimistic bands and weak steam follow-through", () => {
    const evRows = Array.from({ length: 25 }, () => row(0.12, 120, 0.42));
    const steamRows = Array.from({ length: 25 }, (_, index) => ({ sport: "nba", fairAtSignal: 0.5, fairAtClose: index < 8 ? 0.55 : 0.48 }));
    const report = buildReport(14, evRows, steamRows);
    expect(report.ev.byBand["10%+"].closed).toBe(25);
    expect(report.ev.overall.beatClosePct).toBe(0);
    expect(report.steam.followThroughPct).toBeCloseTo(8 / 25);
    expect(report.findings.join(" ")).toMatch(/do not survive to close/);
    expect(report.findings.join(" ")).toMatch(/Steam follow-through 32%/);
  });
});

describe("agent device id", () => {
  it("prefers AGENT_DEVICE_ID, otherwise generates one id and reuses it", () => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), "agent-")), ".agent-device-id");
    expect(agentDeviceId({ AGENT_DEVICE_ID: "configured_device_id_0123" }, file)).toBe("configured_device_id_0123");
    const first = agentDeviceId({}, file);
    expect(first).toMatch(/^[A-Za-z0-9_-]{22,64}$/);
    expect(agentDeviceId({}, file)).toBe(first);
    expect(readFileSync(file, "utf8").trim()).toBe(first);
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });
});
