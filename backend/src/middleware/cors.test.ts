import request from "supertest";
import { app } from "../app";
import { clientOrigins, isAllowedOrigin, isVercelDeployment, vercelScope } from "./cors";

const scope = { project: "sharpstats", team: "sharpstats" };
const opts = { clientOrigins: clientOrigins("https://sharpstats.app, https://www.sharpstats.app/"), vercel: scope };

describe("isAllowedOrigin", () => {
  it("allows requests without an Origin header (curl, health checks, server-to-server)", () => {
    expect(isAllowedOrigin(undefined, opts)).toBe(true);
  });

  it.each(["https://sharpstats.app", "https://www.sharpstats.app", "https://SharpStats.app/"])("allows the CLIENT_ORIGIN entry %s", (origin) => {
    expect(isAllowedOrigin(origin, opts)).toBe(true);
  });

  it.each([
    "http://localhost:3000", "http://localhost:5173", "http://localhost:5175", "http://127.0.0.1:5173", "http://localhost", "http://[::1]:5173",
    "http://192.168.1.179:5175", "http://192.168.1.180:5177",
  ])("allows the development origin %s", (origin) => {
    expect(isAllowedOrigin(origin, opts)).toBe(true);
  });

  it.each([
    "https://sharpstats-hk9030pe7-sharpstats.vercel.app",
    "https://sharpstats-pqe0olug8-sharpstats.vercel.app",
    "https://sharpstats-git-develop-sharpstats.vercel.app",
    "https://sharpstats-git-feature-odds-board-sharpstats.vercel.app",
    "https://sharpstats.vercel.app",
  ])("allows the Vercel deployment %s", (origin) => {
    expect(isAllowedOrigin(origin, opts)).toBe(true);
  });

  it.each([
    "https://evil.com",
    "https://sharpstats.app.evil.com",
    "https://evilsharpstats.app",
    "http://sharpstats.app", // wrong scheme
    "https://localhost:5173", // localhost is HTTP only
    "http://localhost.evil.com",
    "http://192.168.1.50:5173",
    "https://evil.vercel.app", // someone else's Vercel project
    "https://sharpstats-evil.vercel.app", // no team suffix
    "https://evil-hk9030pe7-sharpstats.vercel.app", // another project
    "https://sharpstats-hk9030pe7-evil.vercel.app", // another team
    "https://sharpstats--sharpstats.vercel.app",
    "http://sharpstats-hk9030pe7-sharpstats.vercel.app", // HTTP
    "https://sharpstats-hk9030pe7-sharpstats.vercel.app:8443",
    "https://a.sharpstats-hk9030pe7-sharpstats.vercel.app",
    "https://sharpstats-hk9030pe7-sharpstats.vercel.app.evil.com",
    "null",
  ])("blocks %s", (origin) => {
    expect(isAllowedOrigin(origin, opts)).toBe(false);
  });

  it("stops allowing Vercel URLs when the Vercel scope is turned off", () => {
    expect(isVercelDeployment("https://sharpstats-hk9030pe7-sharpstats.vercel.app", null)).toBe(false);
    expect(vercelScope({ CORS_VERCEL_PROJECT: "off" })).toBeNull();
    expect(vercelScope({})).toEqual(scope);
    expect(vercelScope({ CORS_VERCEL_PROJECT: "SharpStats-Web", CORS_VERCEL_TEAM: "acme" })).toEqual({ project: "sharpstats-web", team: "acme" });
    expect(vercelScope({ CORS_VERCEL_TEAM: "bad.team" })).toBeNull();
  });
});

describe("CORS middleware", () => {
  const preflight = (origin: string) => request(app)
    .options("/api/bets")
    .set("Origin", origin)
    .set("Access-Control-Request-Method", "GET")
    .set("Access-Control-Request-Headers", "x-sharpstats-device");

  beforeEach(() => { process.env.CLIENT_ORIGIN = "https://sharpstats.app"; });
  afterEach(() => { delete process.env.CLIENT_ORIGIN; });

  it.each([
    "https://sharpstats.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://sharpstats-hk9030pe7-sharpstats.vercel.app",
  ])("answers the preflight from %s with its origin, credentials and the device header", async (origin) => {
    const response = await preflight(origin).expect(204);
    expect(response.headers["access-control-allow-origin"]).toBe(origin);
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
    expect(response.headers["access-control-allow-headers"]).toMatch(/x-sharpstats-device/i);
    expect(response.headers["access-control-max-age"]).toBe("600");
    expect(response.headers.vary).toMatch(/Origin/);
  });

  it("returns the allowed origin on real responses too", async () => {
    const origin = "https://sharpstats-pqe0olug8-sharpstats.vercel.app";
    const response = await request(app).get("/api/health").set("Origin", origin).expect(200);
    expect(response.headers["access-control-allow-origin"]).toBe(origin);
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
  });

  it.each(["https://evil.com", "https://evil.vercel.app"])("refuses %s with a 403 and no CORS headers", async (origin) => {
    for (const response of [await preflight(origin), await request(app).get("/api/health").set("Origin", origin)]) {
      expect(response.status).toBe(403);
      expect(response.body).toEqual({ error: "Origin not allowed" });
      expect(response.headers["access-control-allow-origin"]).toBeUndefined();
    }
  });

  it("picks up a new CLIENT_ORIGIN without a rebuild", async () => {
    process.env.CLIENT_ORIGIN = "https://sharpstats.app,https://beta.sharpstats.app";
    const response = await preflight("https://beta.sharpstats.app").expect(204);
    expect(response.headers["access-control-allow-origin"]).toBe("https://beta.sharpstats.app");
  });

  it("still serves requests without an Origin header", async () => {
    await request(app).get("/health").expect(200);
  });
});
