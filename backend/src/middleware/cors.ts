import cors from 'cors';
import type { CorsOptions } from 'cors';

/**
 * CORS allowlist for the SharpStats API.
 *
 * A browser origin is allowed when it is one of:
 *
 * 1. **Production**: every origin listed in `CLIENT_ORIGIN` (comma-separated, exact match, e.g.
 *    `https://sharpstats.app,https://www.sharpstats.app`). Trailing slashes and letter case are ignored.
 * 2. **Local development**: `http://localhost`, `http://127.0.0.1` or `http://[::1]` on any port, plus the
 *    fixed LAN addresses used for phone testing (`LAN_DEV_ORIGINS`).
 * 3. **Vercel deployments of this project**: Vercel gives every deployment its own URL, e.g.
 *    `https://sharpstats-hk9030pe7-sharpstats.vercel.app` (`<project>-<hash>-<team>.vercel.app`), and branch
 *    aliases such as `https://sharpstats-git-develop-sharpstats.vercel.app`. A new one appears on every push,
 *    so they can't be listed ahead of time and must be matched by pattern. The pattern is pinned to this
 *    project and team (`CORS_VERCEL_PROJECT` / `CORS_VERCEL_TEAM`, both `sharpstats` by default). A bare
 *    `origin.endsWith(".vercel.app")` check would also allow every other Vercel customer's site, because
 *    anyone can deploy to `*.vercel.app`.
 *
 * Requests without an `Origin` header (curl, Railway health checks, server-to-server calls) are allowed:
 * CORS is a browser protection and does not apply to them. Every other origin gets `403 Origin not allowed`.
 *
 * Adding a domain later:
 * - A new production or custom domain: append it to `CLIENT_ORIGIN` on Railway and redeploy. No code change.
 * - Vercel project or team renamed: set `CORS_VERCEL_PROJECT` / `CORS_VERCEL_TEAM`. Set
 *   `CORS_VERCEL_PROJECT=off` to stop allowing Vercel URLs, e.g. once production has a custom domain and
 *   previews should no longer reach the production API.
 * - Any other pattern: add a rule to `isAllowedOrigin` below and a test case in `cors.test.ts`.
 */

/** Phone-testing origins on the home LAN (Vite dev ports 5173/5175/5177). */
const LAN_DEV_ORIGINS = new Set(
  ["192.168.1.179", "192.168.1.180"].flatMap((host) => [5173, 5175, 5177].map((port) => `http://${host}:${port}`)),
);

const LOCALHOST = /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/;
/** One DNS label: lowercase letters, digits and inner hyphens. */
const SLUG = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

/** Lowercases and strips trailing slashes so `https://App.example.com/` matches `https://app.example.com`. */
export function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, "").toLowerCase();
}

export function clientOrigins(raw = process.env.CLIENT_ORIGIN): Set<string> {
  return new Set((raw ?? "").split(",").map(normalizeOrigin).filter(Boolean));
}

export interface VercelScope { project: string; team: string }

/** The Vercel project/team whose deployment URLs are allowed, or null when Vercel URLs are turned off. */
export function vercelScope(env: NodeJS.ProcessEnv = process.env): VercelScope | null {
  const project = (env.CORS_VERCEL_PROJECT ?? "sharpstats").trim().toLowerCase();
  const team = (env.CORS_VERCEL_TEAM ?? "sharpstats").trim().toLowerCase();
  if (["", "off", "false", "0"].includes(project) || !SLUG.test(project) || !SLUG.test(team)) { return null; }
  return { project, team };
}

/**
 * True for this project's Vercel URLs: the production alias `https://<project>.vercel.app` and every
 * deployment or branch URL `https://<project>-<anything>-<team>.vercel.app`. Only HTTPS on the default port.
 */
export function isVercelDeployment(origin: string, scope: VercelScope | null): boolean {
  if (!scope) { return false; }
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password || url.pathname !== "/" || url.search) { return false; }
  if (!url.hostname.endsWith(".vercel.app")) { return false; }
  const label = url.hostname.slice(0, -".vercel.app".length);
  if (label.includes(".") || !SLUG.test(label)) { return false; }
  if (label === scope.project) { return true; }
  const prefix = `${scope.project}-`;
  const suffix = `-${scope.team}`;
  return label.startsWith(prefix) && label.endsWith(suffix) && label.length > prefix.length + suffix.length;
}

export function isAllowedOrigin(
  origin: string | undefined,
  options: { clientOrigins?: Set<string>; vercel?: VercelScope | null } = {},
): boolean {
  if (!origin) { return true; }
  const normalized = normalizeOrigin(origin);
  if ((options.clientOrigins ?? clientOrigins()).has(normalized)) { return true; }
  if (LOCALHOST.test(normalized) || LAN_DEV_ORIGINS.has(normalized)) { return true; }
  return isVercelDeployment(normalized, options.vercel === undefined ? vercelScope() : options.vercel);
}

/** Raised for a disallowed origin; `errorHandler` turns it into a 403 rather than a 500. */
export class CorsError extends Error {
  readonly status = 403;
  constructor(readonly origin: string) {
    super(`CORS blocked origin: ${origin}`);
    this.name = "CorsError";
  }
}

const corsOptions: CorsOptions = {
  // Read the environment on every request so tests (and a changed CLIENT_ORIGIN) take effect without a rebuild.
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) { callback(null, true); }
    else { callback(new CorsError(origin!)); }
  },
  // Lets the browser send credentials. Today the API identifies browsers by the X-SharpStats-Device header
  // rather than cookies; this keeps cookie-based auth possible without another CORS change.
  credentials: true,
  // Cache preflight results for 10 minutes, so the custom device header doesn't add an OPTIONS round trip
  // before every request.
  maxAge: 600,
};

export const corsMiddleware = cors(corsOptions);
