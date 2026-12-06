import request from "supertest";
import { app, trustProxySetting } from "./app";
import { allowCreate, isDeviceId } from "./middleware/profile";

const PRIVATE_ROUTES = [
  "/api/bets", "/api/analytics/summary", "/api/bankroll", "/api/rewards", "/api/profile",
  "/api/stats/nba", "/api/stats/player/3945274?league=nba", "/api/stats/favorites",
  "/api/odds?sport=nba", "/api/odds/ev", "/api/odds/history?sideId=abc", "/api/odds/stream",
  "/api/live-games?league=nba", "/api/live-games/401?league=nba", "/api/injuries?league=nfl",
  "/api/social/me", "/api/social/feed", "/api/notifications", "/api/realtime/stream",
];

describe("HTTP API", () => {
  it.each(["/health", "/api/health"])("exposes a health check at %s", async (path) => {
    await request(app).get(path).expect(200, { status: "ok", service: "sharpstats-backend" });
  });

  it("trusts one proxy hop by default and never trusts every hop", () => {
    expect(app.get("trust proxy")).toBe(1);
    expect(trustProxySetting(undefined)).toBe(1);
    expect(trustProxySetting("2")).toBe(2);
    expect(trustProxySetting("false")).toBe(false);
    expect(trustProxySetting("true")).toBe(1);
    expect(trustProxySetting("loopback, uniquelocal")).toBe("loopback, uniquelocal");
  });

  it("has no sign-in routes", async () => {
    for (const path of ["/api/auth/login", "/api/auth/register", "/api/auth/refresh", "/api/auth/logout"]) { await request(app).post(path).send({}).expect(404); }
    await request(app).get("/api/auth/me").expect(404);
  });

  it.each(PRIVATE_ROUTES)("needs a browser device ID (never a login) for %s", async (path) => {
    const response = await request(app).get(path).expect(400);
    expect(response.body.error).toMatch(/X-SharpStats-Device/);
    await request(app).get(path).set("X-SharpStats-Device", "short").expect(400);
  });

  it("accepts random device IDs and rejects anything else", () => {
    expect(isDeviceId("3f9b6c1e-8d2a-4b7f-9e41-0c5d2a7b8e19")).toBe(true);
    expect(isDeviceId("x".repeat(22))).toBe(true);
    expect(isDeviceId("x".repeat(21))).toBe(false);
    expect(isDeviceId("x".repeat(65))).toBe(false);
    expect(isDeviceId("bad id with spaces and more chars")).toBe(false);
    expect(isDeviceId(undefined)).toBe(false);
  });

  it("caps new anonymous profiles per network per hour", () => {
    const now = Date.now();
    const results = Array.from({ length: 31 }, () => allowCreate("203.0.113.50", now));
    expect(results.slice(0, 30).every(Boolean)).toBe(true);
    expect(results[30]).toBe(false);
    expect(allowCreate("198.51.100.50", now)).toBe(true);
    expect(allowCreate("203.0.113.50", now + 60 * 60 * 1000 + 1)).toBe(true);
  });

  it("rate limits behind a proxy without X-Forwarded-For validation errors, keyed per client IP", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      // API_RATE_LIMIT requests per minute per client (1200 by default): one client hits the limit, another is unaffected.
      process.env.API_RATE_LIMIT = "40";
      for (let i = 0; i < 40; i += 1) { await request(app).get("/api/bets").set("X-Forwarded-For", "203.0.113.7"); }
      await request(app).get("/api/bets").set("X-Forwarded-For", "203.0.113.7").expect(429);
      const other = await request(app).get("/api/bets").set("X-Forwarded-For", "198.51.100.9");
      expect(other.status).toBe(400);
      expect(errors.mock.calls.flat().map(String).join(" ")).not.toMatch(/ERR_ERL_/);
    } finally {
      delete process.env.API_RATE_LIMIT;
      errors.mockRestore();
    }
  });

  it.each(["http://localhost:5175", "http://localhost:5177", "http://192.168.1.180:5175", "http://192.168.1.180:5177", "http://192.168.1.179:5175"])(
    "allows the frontend origin %s",
    async (origin) => {
      await request(app)
        .options("/api/bets")
        .set("Origin", origin)
        .set("Access-Control-Request-Method", "GET")
        .set("Access-Control-Request-Headers", "x-sharpstats-device")
        .expect("Access-Control-Allow-Origin", origin)
        .expect(204);
    },
  );

  it("returns JSON not-found errors for unknown routes", async () => {
    await request(app).get("/unknown").expect(404, { error: "Route not found" });
  });
});
