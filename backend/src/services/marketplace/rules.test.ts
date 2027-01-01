import { accessUntil } from "./payments.service";
import { paymentsState, settingsSchema } from "./settings.service";
import { hashPassword, verifyPassword } from "./account.service";
import { safeSocialUrl } from "./socialLinks";
import { pickRecord } from "../social/pick.service";

describe("payment switches", () => {
  const keys = { STRIPE_WEBHOOK_SECRET: "whsec" };
  it("is off by default and needs every piece", () => {
    expect(paymentsState({}).enabled).toBe(false);
    expect(paymentsState({ STRIPE_SECRET_KEY: "sk_test_1", ...keys }).enabled).toBe(false);
    expect(paymentsState({ PAYMENTS_ENABLED: "true", STRIPE_SECRET_KEY: "sk_test_1" }).enabled).toBe(false);
    expect(paymentsState({ PAYMENTS_ENABLED: "true", STRIPE_SECRET_KEY: "sk_test_1", ...keys })).toMatchObject({ enabled: true, mode: "test" });
  });
  it("needs a separate approval for live keys", () => {
    expect(paymentsState({ PAYMENTS_ENABLED: "true", STRIPE_SECRET_KEY: "sk_live_1", ...keys }).enabled).toBe(false);
    expect(paymentsState({ PAYMENTS_ENABLED: "true", PAYMENTS_LIVE_APPROVED: "true", STRIPE_SECRET_KEY: "sk_live_1", ...keys })).toMatchObject({ enabled: true, mode: "live" });
  });
  it("defaults to a 15% commission", () => { expect(settingsSchema.parse({}).commissionPercent).toBe(15); });
});

describe("paid access", () => {
  const periodEnd = new Date("2027-02-01T00:00:00Z");
  const base = { periodEnd, pastDueSince: null, endedAt: null, graceDays: 3 };
  it("follows the subscription's real state", () => {
    expect(accessUntil({ ...base, status: "active" })).toEqual(periodEnd);
    expect(accessUntil({ ...base, status: "past_due", pastDueSince: new Date("2027-01-01T00:00:00Z") })).toEqual(new Date("2027-01-04T00:00:00Z"));
    for (const status of ["incomplete", "incomplete_expired", "unpaid", "canceled", "paused"]) { expect(accessUntil({ ...base, status })?.getTime()).toBe(0); }
  });
});

describe("social links", () => {
  it.each([
    ["website", "javascript:alert(1)"], ["website", "http://example.org"], ["website", "https://user:pass@site.com"], ["website", "https://127.0.0.1/x"], ["website", "https://localhost/x"], ["website", "https://xn--80ak6aa92e.com"], ["website", "data:text/html,x"],
    ["instagram", "https://instagram.com.evil.com/me"], ["instagram", "https://evil.com/instagram.com"], ["facebook", "https://facebook.com/l.php?u=https://evil.com"], ["youtube", "https://youtube.com/redirect?q=https://evil.com"], ["x", "https://x.com/"], ["discord", "https://discord.com/channels/1/2/3"],
  ] as const)("rejects %s %s", (platform, url) => { expect(() => safeSocialUrl(platform, url)).toThrow(); });
  it("accepts profile links and drops tracking parameters", () => {
    expect(safeSocialUrl("instagram", "https://www.instagram.com/me/?igsh=abc#x")).toBe("https://www.instagram.com/me/");
    expect(safeSocialUrl("discord", "https://discord.gg/sharp")).toBe("https://discord.gg/sharp");
    expect(safeSocialUrl("website", "https://my-site.co.uk/picks")).toBe("https://my-site.co.uk/picks");
  });
});

it("checks passwords and rejects hashes from before 3.0.0", async () => {
  const hash = await hashPassword("correct horse battery");
  expect(await verifyPassword("correct horse battery", hash)).toBe(true);
  expect(await verifyPassword("correct horse batterz", hash)).toBe(false);
  expect(await verifyPassword("anything", "$2b$10$legacybcrypthash")).toBe(false);
});

it("leaves voided picks out of wins, losses and units risked", () => {
  expect(pickRecord([{ result: "void", resultUnits: 0, units: 5 }, { result: "win", resultUnits: 1, units: 1 }])).toMatchObject({ wins: 1, losses: 0, pushes: 0, voids: 1, risked: 1, roi: 1 });
});
