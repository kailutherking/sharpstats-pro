import { z } from "zod";

/**
 * System Health agent: read-only probes of the analytics pipeline. Nothing here changes state; the
 * agent decides what (if anything) to do with a failure, and production changes need approval.
 */

export type HealthStatus = "pass" | "warn" | "fail";
export interface HealthCheck { name: string; status: HealthStatus; detail: string; ms?: number }

/** Variables the backend cannot run without, and ones whose absence degrades a feature. */
export const REQUIRED_ENV = ["DATABASE_URL"] as const;
export const RECOMMENDED_ENV = ["CLIENT_ORIGIN", "ODDS_API_KEY", "ODDS_SHARP_BOOK", "TRUST_PROXY"] as const;

/** Reports which variables are set, never their values. */
export function envChecks(env: Record<string, string | undefined>): Array<HealthCheck> {
  const checks: Array<HealthCheck> = [];
  for (const name of REQUIRED_ENV) {
    checks.push({ name: `env:${name}`, status: env[name] ? "pass" : "fail", detail: env[name] ? "set" : "missing (required)" });
  }
  for (const name of RECOMMENDED_ENV) {
    const detail = name === "ODDS_API_KEY" ? "missing: odds fall back to ESPN (DraftKings game lines only; no props, no multi-book EV)" : "missing";
    checks.push({ name: `env:${name}`, status: env[name] ? "pass" : "warn", detail: env[name] ? "set" : detail });
  }
  return checks;
}

type Fetch = (url: string, init?: { method?: string; headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; headers: { get(name: string): string | null }; json(): Promise<object | null> }>;

/** The fields of /api/odds/status (ProviderStatus) the probe reads. */
const providerStatusSchema = z.object({
  label: z.string().optional(),
  connected: z.boolean().optional(),
  lastSuccessAt: z.string().nullable().optional(),
  lastError: z.string().nullable().optional(),
  warning: z.string().nullable().optional(),
});

function errorCode(value: unknown): string | null {
  return typeof value === "object" && value !== null && "code" in value && typeof value.code === "string" ? value.code : null;
}

/** A readable reason for a failure: Node's fetch and pg often hide the real cause (ECONNREFUSED, ENOTFOUND) one level down. */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) { return String(error); }
  const cause = error.cause instanceof Error ? error.cause.message || errorCode(error.cause) : errorCode(error.cause);
  const message = error.message || errorCode(error) || error.name;
  return cause && !message.includes(cause) ? `${message}: ${cause}` : message;
}

async function timed(name: string, run: () => Promise<Omit<HealthCheck, "name" | "ms">>): Promise<HealthCheck> {
  const started = Date.now();
  try {
    return { name, ...(await run()), ms: Date.now() - started };
  } catch (error) {
    return { name, status: "fail", detail: describeError(error), ms: Date.now() - started };
  }
}

export interface ProbeOptions {
  apiUrl: string;
  frontendUrl?: string;
  /** Origin to test CORS with: the production frontend. */
  origin?: string;
  sports: Array<string>;
  fetch: Fetch;
  /** Sent on every /api request (the API requires X-SharpStats-Device). */
  apiHeaders?: Record<string, string>;
  timeoutMs?: number;
}

/** HTTP probes: backend health, provider status per league, board freshness, CORS and the frontend. */
export async function probe(options: ProbeOptions): Promise<Array<HealthCheck>> {
  const timeout = () => AbortSignal.timeout(options.timeoutMs ?? 15_000);
  const api = options.apiUrl.replace(/\/$/, "");
  const checks: Array<HealthCheck> = [];

  checks.push(await timed("backend:/health", async () => {
    const response = await options.fetch(`${api}/health`, { signal: timeout() });
    return { status: response.ok ? "pass" : "fail", detail: `HTTP ${response.status}` };
  }));

  for (const sport of options.sports) {
    checks.push(await timed(`odds:${sport}:status`, async () => {
      const response = await options.fetch(`${api}/api/odds/status?sport=${sport}`, { headers: options.apiHeaders, signal: timeout() });
      if (!response.ok) { return { status: "fail", detail: `HTTP ${response.status}` }; }
      // /api/odds/status returns ProviderStatus. It never triggers a fetch, so an idle league is not an outage.
      const status = providerStatusSchema.parse(await response.json());
      const label = status.label ?? "provider";
      if (status.lastError) { return { status: "fail", detail: `${label}: ${status.lastError}` }; }
      if (!status.lastSuccessAt) { return { status: "warn", detail: `${label}: no fetch yet (league idle since restart)` }; }
      const age = Math.round((Date.now() - Date.parse(status.lastSuccessAt)) / 60_000);
      if (status.warning) { return { status: "warn", detail: `${label}: ${status.warning}` }; }
      if (!status.connected) { return { status: "warn", detail: `${label}: last success ${age} min ago (stale or idle)` }; }
      return { status: "pass", detail: `${label}, last success ${age} min ago` };
    }));
  }

  const { origin, frontendUrl } = options;
  if (origin) {
    checks.push(await timed("cors:preflight", async () => {
      const response = await options.fetch(`${api}/api/odds/status?sport=nba`, {
        method: "OPTIONS", headers: { Origin: origin, "Access-Control-Request-Method": "GET" }, signal: timeout(),
      });
      const allowed = response.headers.get("access-control-allow-origin");
      return allowed === origin || allowed === "*"
        ? { status: "pass", detail: `${origin} allowed` }
        : { status: "fail", detail: `${origin} not allowed (got ${allowed ?? "no header"}, HTTP ${response.status})` };
    }));
  }

  if (frontendUrl) {
    checks.push(await timed("frontend", async () => {
      const response = await options.fetch(frontendUrl, { signal: timeout() });
      return { status: response.ok ? "pass" : "fail", detail: `HTTP ${response.status}` };
    }));
  }
  return checks;
}

export function overall(checks: Array<HealthCheck>): HealthStatus {
  return checks.some((check) => check.status === "fail") ? "fail" : checks.some((check) => check.status === "warn") ? "warn" : "pass";
}

export function formatHealth(checks: Array<HealthCheck>): string {
  const icon = { pass: "PASS", warn: "WARN", fail: "FAIL" } as const;
  return [`System health: ${icon[overall(checks)]}`, ...checks.map((check) => `  [${icon[check.status]}] ${check.name}: ${check.detail}${check.ms === undefined ? "" : ` (${check.ms} ms)`}`)].join("\n");
}
