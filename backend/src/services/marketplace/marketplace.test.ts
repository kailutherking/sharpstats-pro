import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import request from "supertest";
import { app } from "../../app";
import { pool } from "../../db/pool";
import { gradePublishedPicks } from "./pickGrading.service";
import { announcePremium } from "./launch";
import { runPayouts, setStripeClient } from "./payments.service";

/**
 * End-to-end marketplace tests: HTTP requests against a real Postgres database (DATABASE_URL, migrated).
 * Only the odds board, the scoreboard and Stripe's network client are replaced.
 */
const mockBoard: { games: Array<unknown>; selections: Array<unknown> } = { games: [], selections: [] };
const mockScores: { games: Array<unknown> } = { games: [] };
jest.mock("../odds.service", () => ({ ...jest.requireActual<object>("../odds.service"), oddsSnapshot: () => Promise.resolve(mockBoard) }));
jest.mock("../../providers/officialScores", () => ({ ...jest.requireActual<object>("../../providers/officialScores"), scoreboardForDate: () => Promise.resolve(mockScores.games) }));

const suite = process.env.DATABASE_URL ? describe : describe.skip;
const SECRET = "whsec_test_marketplace";
const START = new Date(Date.now() + 3 * 3_600_000).toISOString();
const run = randomUUID().slice(0, 8);
const SECRET_SELECTION = "Boston Celtics";
const SECRET_ANALYSIS = "Rest edge plus a mispriced total";

/** Response bodies are untyped; this names the shape a test is about to read. */
const listOf = <T>(value: unknown): Array<T> => (Array.isArray(value) ? value as Array<T> : []);
const typesIn = (value: unknown) => listOf<{ type: string }>(value).map((item) => item.type);
const leaks = (value: unknown) => {
  const text = JSON.stringify(value) ?? "";
  return [SECRET_SELECTION, SECRET_ANALYSIS, `prem-${run}`, "Miami Heat", "draftkings", "DraftKings"].filter((secret) => text.includes(secret));
};

interface Person { id: number; handle: string; auth: Record<string, string>; email: string }

function addGame(id: string, home = SECRET_SELECTION, away = "Miami Heat") {
  mockBoard.games.push({ id, sport: "nba", homeTeam: home, awayTeam: away, commenceTime: START, status: "pregame" });
  mockBoard.selections.push({ id: `${id}|h2h|home`, gameId: id, selection: home, participant: "", fair: null,
    books: [{ book: "draftkings", american: 150, decimal: 2.5, point: null, atLine: true, observedAt: new Date().toISOString(), lastSeenAt: new Date().toISOString() }] });
  return { source: "board", sport: "nba", gameId: id, selectionId: `${id}|h2h|home`, book: "draftkings", american: 150, units: 2, analysis: SECRET_ANALYSIS };
}
const finalScore = (home: number, away: number, homeName = SECRET_SELECTION, awayName = "Miami Heat") => ({
  id: "401999", league: "nba", status: "final", startTime: START, home: { name: homeName, score: home, linescores: [] }, away: { name: awayName, score: away, linescores: [] },
});
async function withoutTrigger(sql: string, value: string | number) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("ALTER TABLE posts DISABLE TRIGGER posts_immutable_pick_terms");
    await client.query(sql, [value]);
    await client.query("ALTER TABLE posts ENABLE TRIGGER posts_immutable_pick_terms");
    await client.query("COMMIT");
  } finally { client.release(); }
}
/** Moves a game into the past. The trigger that protects pick terms is lifted for this one statement. */
async function startGame(gameId: string) {
  await withoutTrigger("UPDATE posts SET event_start=NOW() - INTERVAL '3 hours' WHERE event_id=$1", gameId);
}

async function anonymous(name: string, ip: string): Promise<Person> {
  const auth = { "X-SharpStats-Device": randomUUID(), "X-Forwarded-For": ip };
  const profile = await request(app).get("/api/profile").set(auth).expect(200);
  const handle = `${name}_${run}`;
  await request(app).put("/api/social/me").set(auth).send({ handle }).expect(200);
  return { id: profile.body.user.id, handle, auth, email: `${handle}@example.com` };
}
async function account(name: string, ip: string): Promise<Person> {
  const person = await anonymous(name, ip);
  const created = await request(app).post("/api/account/register").set(person.auth).send({ email: person.email, password: "correct horse battery", over21: true }).expect(201);
  return { ...person, auth: { Authorization: `Bearer ${created.body.token}`, "X-Forwarded-For": ip } };
}

/* ---------- Fake Stripe: remembers objects the way the real API would return them ---------- */
const db = { subscriptions: new Map<string, object>(), invoices: new Map<string, object>(), intents: new Map<string, object>(), charges: new Map<string, object>(), payouts: new Map<string, object>() };
const calls: Array<{ method: string; args: Array<unknown> }> = [];
const record = <T>(method: string, result: (...args: Array<never>) => T) => (...args: Array<never>) => { calls.push({ method, args }); return Promise.resolve(result(...args)); };
const lastCall = (method: string) => calls.filter((call) => call.method === method).at(-1)?.args;
const fake = {
  accounts: { create: record("accounts.create", () => ({ id: `acct_${run}` })), retrieve: record("accounts.retrieve", (id: string) => ({ id, payouts_enabled: true, capabilities: { transfers: "active" } })) },
  accountLinks: { create: record("accountLinks.create", () => ({ url: "https://connect.stripe.test/onboard" })) },
  customers: { create: record("customers.create", () => ({ id: `cus_${run}` })) },
  checkout: { sessions: { create: record("checkout.create", () => ({ url: "https://checkout.stripe.test/session" })) } },
  billingPortal: { sessions: { create: record("portal.create", () => ({ url: "https://billing.stripe.test/portal" })) } },
  subscriptions: {
    retrieve: record("subscriptions.retrieve", (id: string) => db.subscriptions.get(id)),
    update: record("subscriptions.update", (id: string, changes: object) => { db.subscriptions.set(id, { ...db.subscriptions.get(id), ...changes }); return db.subscriptions.get(id); }),
    cancel: record("subscriptions.cancel", (id: string) => { db.subscriptions.set(id, { ...db.subscriptions.get(id), status: "canceled", ended_at: Math.floor(Date.now() / 1000) - 1, canceled_at: Math.floor(Date.now() / 1000) - 1 }); }),
  },
  invoices: { retrieve: record("invoices.retrieve", (id: string) => db.invoices.get(id)) },
  paymentIntents: { retrieve: record("intents.retrieve", (id: string) => db.intents.get(id)) },
  charges: { retrieve: record("charges.retrieve", (id: string) => db.charges.get(id)) },
  refunds: { create: record("refunds.create", () => ({ id: "re_1" })) },
  balance: { retrieve: record("balance.retrieve", () => ({ available: [{ currency: "usd", amount: 5000 }] })) },
  payouts: { create: record("payouts.create", () => ({ id: `po_${run}` })), retrieve: record("payouts.retrieve", (id: string) => db.payouts.get(id)) },
};

let eventNumber = 0;
function webhook(type: string, object: object, options: { secret?: string; id?: string; livemode?: boolean; account?: string } = {}) {
  eventNumber += 1;
  const payload = JSON.stringify({ id: options.id ?? `evt_${run}_${eventNumber}`, object: "event", type, livemode: options.livemode ?? false, account: options.account, data: { object } });
  return request(app).post("/api/payments/webhook").set("Content-Type", "application/json")
    .set("Stripe-Signature", Stripe.webhooks.generateTestHeaderString({ payload, secret: options.secret ?? SECRET })).send(payload);
}

suite("creator marketplace", () => {
  let creator: Person;
  let subscriber: Person;
  let stranger: Person;
  let admin: Person;
  let premiumId = 0;
  let planId = 0;
  const env = { ...process.env };
  let settings: { settings: object } | undefined;
  const subscriptionId = `sub_${run}`;

  const canRead = async () => (await request(app).get(`/api/social/posts/${premiumId}`).set(subscriber.auth).expect(200)).body.post.unlocked === true;

  beforeAll(async () => {
    Object.assign(process.env, { ACCOUNTS_WITHOUT_EMAIL: "true", PREMIUM_PICKS_ENABLED: "true" });
    settings = (await pool.query<{ settings: object }>("SELECT settings FROM platform_settings")).rows[0];
    await pool.query("UPDATE platform_settings SET settings='{}'");
    [creator, subscriber, admin] = [await account("creator", "198.18.0.1"), await account("subscriber", "198.18.0.2"), await account("admin", "198.18.0.3")];
    stranger = await anonymous("stranger", "198.18.0.4");
    await pool.query("UPDATE users SET role='admin' WHERE id=$1", [admin.id]);
    await pool.query("UPDATE users SET created_at=NOW() - INTERVAL '30 days' WHERE id=$1", [creator.id]);
    const client: unknown = fake;
    setStripeClient(client as Stripe);
  });
  afterAll(async () => {
    process.env = env;
    await pool.query("UPDATE platform_settings SET settings=$1", [settings?.settings ?? {}]);
    setStripeClient(null);
    await pool.query("DELETE FROM users WHERE id = ANY($1::int[])", [[creator, subscriber, stranger, admin].map((person) => person.id)]);
    await pool.query("DELETE FROM payment_events WHERE stripe_event_id LIKE $1", [`evt_${run}%`]);
    await pool.end();
  });

  describe("accounts", () => {
    it("keeps the profile on sign-up and stops the device ID from opening it", async () => {
      const person = await anonymous("upgrade", "198.18.0.5");
      const created = await request(app).post("/api/account/register").set(person.auth).send({ email: person.email.toUpperCase(), password: "correct horse battery", over21: true }).expect(201);
      const signedIn = await request(app).get("/api/profile").set("Authorization", `Bearer ${created.body.token}`).expect(200);
      expect(signedIn.body.user.id).toBe(person.id);
      const device = await request(app).get("/api/profile").set(person.auth).expect(200);
      expect(device.body.user.id).not.toBe(person.id);
      await request(app).post("/api/account/login").set("X-Forwarded-For", "198.18.0.5").send({ email: person.email, password: "wrong password" }).expect(401);
      const login = await request(app).post("/api/account/login").set("X-Forwarded-For", "198.18.0.5").send({ email: person.email, password: "correct horse battery" }).expect(200);
      await request(app).post("/api/account/logout").set("Authorization", `Bearer ${login.body.token}`).expect(204);
      await request(app).get("/api/profile").set("Authorization", `Bearer ${login.body.token}`).expect(401);
      await pool.query("DELETE FROM users WHERE id = ANY($1::int[])", [[person.id, device.body.user.id]]);
    });

    it("stores no plain passwords or session tokens", async () => {
      const row = await pool.query<{ password_hash: string }>("SELECT password_hash FROM users WHERE id=$1", [creator.id]);
      expect(row.rows[0]?.password_hash).toMatch(/^scrypt\$/);
      const sessions = await pool.query("SELECT 1 FROM account_sessions WHERE token_hash=$1", [creator.auth.Authorization?.slice(7)]);
      expect(sessions.rowCount).toBe(0);
    });

    it("refuses under-21 sign-ups, duplicate emails and forged sessions", async () => {
      await request(app).post("/api/account/register").set(stranger.auth).send({ email: "x@example.com", password: "correct horse battery", over21: false }).expect(400);
      await request(app).post("/api/account/register").set(stranger.auth).send({ email: creator.email, password: "correct horse battery", over21: true }).expect(409);
      await request(app).get("/api/profile").set("Authorization", `Bearer ${"a".repeat(43)}`).expect(401);
    });
  });

  describe("free launch", () => {
    it("limits new profiles per IPv6 subnet, not per address", async () => {
      const made: Array<number> = [];
      const statuses = new Set<number>();
      for (let n = 1; n <= 31; n += 1) {
        const response = await request(app).get("/api/profile").set({ "X-SharpStats-Device": randomUUID(), "X-Forwarded-For": `2001:db8:0:1::${n.toString(16)}` });
        statuses.add(response.status);
        if (response.status === 200) { made.push(response.body.user.id); }
      }
      expect(made).toHaveLength(30);
      expect(statuses).toEqual(new Set([200, 429]));
      await pool.query("DELETE FROM users WHERE id = ANY($1::int[])", [made]);
    });

    afterEach(() => { Object.assign(process.env, { ACCOUNTS_WITHOUT_EMAIL: "true", PREMIUM_PICKS_ENABLED: "true" }); delete process.env.RESEND_API_KEY; delete process.env.EMAIL_FROM; jest.restoreAllMocks(); });

    it("keeps sign-up closed until password recovery works, without locking out existing accounts", async () => {
      delete process.env.ACCOUNTS_WITHOUT_EMAIL;
      const body = { email: `closed_${run}@example.com`, password: "correct horse battery", over21: true };
      await request(app).post("/api/account/register").set(stranger.auth).send(body).expect(503);
      const status = await request(app).get("/api/account").set(stranger.auth).expect(200);
      expect(status.body.features).toMatchObject({ registration: false, email: false });
      await request(app).post("/api/account/login").set("X-Forwarded-For", "198.18.0.6").send({ email: subscriber.email, password: "correct horse battery" }).expect(200);
    });

    it("emails a one-time reset link, then warns about the change", async () => {
      Object.assign(process.env, { RESEND_API_KEY: "test", EMAIL_FROM: "SharpStats <test@example.com>" });
      const sent: Array<{ to: Array<string>; subject: string; text: string }> = [];
      jest.spyOn(globalThis, "fetch").mockImplementation((_url, init) => { sent.push(JSON.parse(String(init?.body))); return Promise.resolve(new Response("{}", { status: 200 })); });
      const person = await account("reset", "198.18.0.7");
      await request(app).post("/api/account/forgot").set("X-Forwarded-For", "198.18.0.7").send({ email: `nobody_${run}@example.com` }).expect(202);
      await request(app).post("/api/account/forgot").set("X-Forwarded-For", "198.18.0.7").send({ email: person.email }).expect(202);
      for (let tries = 0; tries < 50 && !sent.some((mail) => mail.subject.startsWith("Reset")); tries += 1) { await new Promise((resolve) => { setTimeout(resolve, 20); }); }
      expect(sent.map((mail) => mail.to[0])).toEqual([person.email, person.email]);
      const token = /#reset=([\w-]{43})/.exec(sent.find((mail) => mail.subject.startsWith("Reset"))?.text ?? "")?.[1];
      const reset = await request(app).post("/api/account/reset").set("X-Forwarded-For", "198.18.0.7").send({ token, password: "a different password" }).expect(200);
      await request(app).get("/api/profile").set(person.auth).expect(401);
      await request(app).get("/api/profile").set("Authorization", `Bearer ${reset.body.token}`).expect(200);
      await request(app).post("/api/account/reset").set("X-Forwarded-For", "198.18.0.7").send({ token, password: "a third password" }).expect(410);
      expect(sent.at(-1)?.subject).toBe("Your SharpStats password was changed");
      await pool.query("DELETE FROM users WHERE id=$1", [person.id]);
    });

    it("refuses every premium and payment action while premium is coming soon, even with payments on", async () => {
      await pool.query("INSERT INTO creators(user_id, headline, application, terms_accepted_at, status) VALUES($1,'Gate check','Checks the launch gate','2026-01-01','approved')", [creator.id]);
      Object.assign(process.env, { PREMIUM_PICKS_ENABLED: "false", PAYMENTS_ENABLED: "true", STRIPE_SECRET_KEY: "sk_test_x", STRIPE_WEBHOOK_SECRET: SECRET });
      const before = calls.length;
      await request(app).post("/api/picks").set(creator.auth).send({ ...addGame(`soon-${run}`), access: "premium" }).expect(503);
      await request(app).post("/api/creator-studio/apply").set(subscriber.auth).send({ headline: "NBA sides", application: "I model NBA rest and travel spots and publish every pick.", acceptTerms: true }).expect(503);
      await request(app).put("/api/creator-studio/plan").set(creator.auth).send({ plan: { name: "Monthly", priceCents: 1999 } }).expect(503);
      await request(app).post("/api/creator-studio/grants").set(creator.auth).send({ handle: stranger.handle, days: 7 }).expect(503);
      await request(app).post("/api/creator-studio/payout-account").set(creator.auth).expect(503);
      await request(app).post("/api/subscriptions/checkout").set(subscriber.auth).send({ planId: 1, acceptRecurring: true }).expect(503);
      expect(calls).toHaveLength(before);
      for (const key of ["PAYMENTS_ENABLED", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]) { delete process.env[key]; }
      await pool.query("DELETE FROM creators WHERE user_id=$1", [creator.id]);
    });

    it("tells people who asked when premium opens, once", async () => {
      await request(app).put("/api/creators/premium-interest").set(stranger.auth).send({ interested: true }).expect(200, { interested: true });
      process.env.PREMIUM_PICKS_ENABLED = "false";
      expect(await announcePremium()).toBe(0);
      await request(app).get("/api/creators/premium-interest").set(stranger.auth).expect(200, { interested: true });
      process.env.PREMIUM_PICKS_ENABLED = "true";
      expect(await announcePremium()).toBeGreaterThan(0);
      const inbox = await request(app).get("/api/notifications").set(stranger.auth).expect(200);
      expect(typesIn(inbox.body.notifications)).toContain("premium_pick");
      // Later tests check that this person never hears about premium picks.
      await pool.query("DELETE FROM notifications WHERE user_id=$1 AND dedupe_key='premium-open'", [stranger.id]);
      await request(app).get("/api/creators/premium-interest").set(stranger.auth).expect(200, { interested: false });
    });
  });

  describe("following", () => {
    it("counts a repeated follow once and refuses to follow yourself", async () => {
      for (let times = 0; times < 2; times += 1) { await request(app).put(`/api/social/follows/${subscriber.handle}`).set(stranger.auth).send({ following: true }).expect(200); }
      const profile = await request(app).get(`/api/social/profiles/${subscriber.handle}`).set(stranger.auth).expect(200);
      expect(profile.body.followers).toBe(1);
      const self = await request(app).put(`/api/social/follows/${subscriber.handle}`).set(subscriber.auth).send({ following: true });
      expect(self.body).toEqual({ following: false });
      await request(app).put(`/api/social/follows/${subscriber.handle}`).set(stranger.auth).send({ following: false }).expect(200);
    });

    it("follows, notifies and unfollows", async () => {
      await request(app).put(`/api/social/follows/${creator.handle}`).set(stranger.auth).send({ following: true }).expect(200, { following: true });
      const profile = await request(app).get(`/api/social/profiles/${creator.handle}`).set(stranger.auth).expect(200);
      expect(profile.body).toMatchObject({ followers: 1, isFollowing: true });
      const inbox = await request(app).get("/api/notifications").set(creator.auth).expect(200);
      expect(typesIn(inbox.body.notifications)).toContain("follower");
      await request(app).put(`/api/social/follows/${creator.handle}`).set(stranger.auth).send({ following: false }).expect(200, { following: false });
      const after = await request(app).get(`/api/social/profiles/${creator.handle}/followers`).set(stranger.auth).expect(200);
      expect(after.body.profiles).toHaveLength(0);
      await request(app).put(`/api/social/follows/${creator.handle}`).set(stranger.auth).send({ following: true }).expect(200);
    });
  });

  describe("free picks", () => {
    it("publishes at the board's price, shows it to everyone and rejects stale prices", async () => {
      const pick = addGame(`free-${run}`);
      const moved = await request(app).post("/api/picks").set(creator.auth).send({ ...pick, american: 200 }).expect(409);
      expect(moved.body.error).toMatch(/price moved to \+150/);
      const created = await request(app).post("/api/picks").set(creator.auth).send(pick).expect(201);
      expect(created.body.post).toMatchObject({ access: "free", unlocked: true, selfReported: false, pick: { selection: SECRET_SELECTION, american: 150, odds: 2.5, units: 2, locked: true, result: "pending" } });
      await request(app).post("/api/picks").set(creator.auth).send(pick).expect(409);
      const feed = await request(app).get("/api/picks?access=free&scope=following").set(stranger.auth).expect(200);
      expect(listOf<{ id: number }>(feed.body.picks).map((item) => item.id)).toContain(created.body.post.id);
      const saved = await request(app).put(`/api/picks/${created.body.post.id}/save`).set(stranger.auth).send({ saved: true }).expect(200);
      expect(saved.body.post.saved).toBe(true);
    });

    it("never lets the original terms change, even in SQL", async () => {
      await expect(pool.query("UPDATE posts SET odds=9 WHERE event_id=$1", [`free-${run}`])).rejects.toThrow(/cannot be changed/);
      await expect(pool.query("UPDATE posts SET selection='Miami Heat' WHERE event_id=$1", [`free-${run}`])).rejects.toThrow(/cannot be changed/);
    });

    it("keeps an edit history for the analysis", async () => {
      const id = (await pool.query<{ id: string }>("SELECT id FROM posts WHERE event_id=$1", [`free-${run}`])).rows[0]?.id;
      await request(app).post(`/api/picks/${id}/revisions`).set(stranger.auth).send({ analysis: "Hacked", reason: "because" }).expect(404);
      await request(app).post(`/api/picks/${id}/revisions`).set(creator.auth).send({ analysis: "Injury update added", reason: "New injury news" }).expect(200);
      const history = await request(app).get(`/api/picks/${id}/revisions`).set(stranger.auth).expect(200);
      expect(history.body.revisions).toEqual([expect.objectContaining({ previous: SECRET_ANALYSIS, next: "Injury update added", reason: "New injury news" })]);
    });

    it("grades from the final score and keeps a hidden loss in the verified record", async () => {
      await startGame(`free-${run}`);
      mockScores.games = [finalScore(90, 110)];
      // The fake board's game time differs from the moved start, so both team names must match.
      expect(await gradePublishedPicks()).toBeGreaterThanOrEqual(1);
      const id = (await pool.query<{ id: string }>("SELECT id FROM posts WHERE event_id=$1", [`free-${run}`])).rows[0]?.id;
      const post = await request(app).get(`/api/social/posts/${id}`).set(stranger.auth).expect(200);
      expect(post.body.post.pick).toMatchObject({ result: "loss", resultUnits: -2, autoGraded: true });
      expect(post.body.post.pick.settlementSource).toMatch(/Final score/);
      await request(app).delete(`/api/social/posts/${id}`).set(creator.auth).expect(204);
      await request(app).get(`/api/social/posts/${id}`).set(stranger.auth).expect(404);
      const profile = await request(app).get(`/api/social/profiles/${creator.handle}`).set(stranger.auth).expect(200);
      expect(profile.body.verified.all).toMatchObject({ sample: 1, losses: 1, units: -2, roi: -1 });
    });

    it("labels hand-entered picks and keeps them out of the verified record", async () => {
      const manual = { source: "manual", sport: "other", event: "Local derby", market: "Winner", selection: "Reds", sportsbook: "Elsewhere", american: 500, units: 10, eventStart: START };
      const created = await request(app).post("/api/picks").set(creator.auth).send(manual).expect(201);
      expect(created.body.post).toMatchObject({ selfReported: true, access: "free", pick: { locked: false } });
      const { id } = created.body.post;
      await request(app).post(`/api/picks/${id}/result`).set(creator.auth).send({ result: "win" }).expect(409);
      await withoutTrigger("UPDATE posts SET event_start=NOW() - INTERVAL '1 hour' WHERE id=$1", id);
      await request(app).post(`/api/picks/${id}/result`).set(creator.auth).send({ result: "win" }).expect(200);
      const profile = await request(app).get(`/api/social/profiles/${creator.handle}`).set(stranger.auth).expect(200);
      expect(profile.body.verified).toMatchObject({ all: { sample: 1, wins: 0 }, selfReported: { wins: 1 } });
    });
  });

  describe("becoming a creator", () => {
    it("needs an account, eligibility and approval by someone else", async () => {
      await request(app).get("/api/creator-studio").set(stranger.auth).expect(401);
      await request(app).post("/api/picks").set(creator.auth).send({ ...addGame(`early-${run}`), access: "premium" }).expect(403);
      const application = { headline: "NBA sides and totals", application: "I model NBA rest and travel spots and publish every pick.", acceptTerms: true };
      await request(app).post("/api/creator-studio/apply").set(creator.auth).send(application).expect(403);
      await request(app).put("/api/admin/settings").set(admin.auth).send({ eligibility: { minAccountAgeDays: 14, minVerifiedPicks: 1 } }).expect(200);
      const applied = await request(app).post("/api/creator-studio/apply").set(creator.auth).send(application).expect(201);
      expect(applied.body.status).toBe("pending");
      await request(app).post("/api/picks").set(creator.auth).send({ ...addGame(`pending-${run}`), access: "premium" }).expect(403);
      await request(app).put(`/api/admin/creators/${creator.id}/status`).set(admin.auth).send({ status: "approved" }).expect(204);
    });

    it("only accepts prices inside the platform limits", async () => {
      await request(app).put("/api/creator-studio/plan").set(creator.auth).send({ plan: { name: "Monthly", priceCents: 1 } }).expect(400);
      const plan = await request(app).put("/api/creator-studio/plan").set(creator.auth).send({ plan: { name: "Monthly", priceCents: 1999, trialDays: 0 } }).expect(200);
      planId = plan.body.plan.id;
      expect(plan.body.plan.priceCents).toBe(1999);
    });
  });

  describe("premium paywall", () => {
    it("sends non-subscribers nothing but the preview, on every route that returns picks", async () => {
      const created = await request(app).post("/api/picks").set(creator.auth).send({ ...addGame(`prem-${run}`), access: "premium" }).expect(201);
      premiumId = created.body.post.id;
      expect(created.body.post.pick.selection).toBe(SECRET_SELECTION);
      await pool.query("INSERT INTO comments(post_id, user_id, body) VALUES($1,$2,$3)", [premiumId, creator.id, SECRET_ANALYSIS]);
      await request(app).put(`/api/social/posts/${premiumId}/reactions`).set(stranger.auth).send({ reaction: "like", enabled: true }).expect(200);
      await request(app).put(`/api/picks/${premiumId}/save`).set(stranger.auth).send({ saved: true }).expect(200);
      for (const viewer of [stranger, subscriber]) {
        for (const path of ["/api/picks?access=premium", "/api/picks?access=premium&sort=popular", "/api/picks?scope=saved", "/api/picks?scope=following", "/api/social/picks?sort=recent", "/api/social/picks?sort=popular", "/api/social/picks?sort=tailed",
          "/api/social/feed?scope=following&filter=picks", "/api/social/feed?filter=picks", `/api/social/posts/${premiumId}`, `/api/picks/${premiumId}/revisions`, "/api/notifications", "/api/creators"]) {
          const response = await request(app).get(path).set(viewer.auth).expect(200);
          const items = listOf<{ id?: number; post?: { id: number } }>(response.body.picks ?? response.body.items).filter((item) => (item.post?.id ?? item.id) === premiumId);
          // Other picks in these lists are free ones on the same teams, so only the premium pick is searched.
          expect({ path, leaked: leaks([response.body.post, response.body.revisions, items]) }).toEqual({ path, leaked: [] });
        }
        const profile = await request(app).get(`/api/social/profiles/${creator.handle}`).set(viewer.auth).expect(200);
        expect(leaks(listOf<{ id: number }>(profile.body.recentPicks).filter((item) => item.id === premiumId))).toEqual([]);
        await request(app).get(`/api/social/posts/${premiumId}/comments`).set(viewer.auth).expect(403);
        await request(app).post(`/api/social/posts/${premiumId}/comments`).set(viewer.auth).send({ body: "What is it?" }).expect(403);
      }
      const locked = await request(app).get(`/api/social/posts/${premiumId}`).set(stranger.auth).expect(200);
      expect(locked.body.post).toMatchObject({ access: "premium", unlocked: false, body: "", pick: { league: "NBA", betType: "Moneyline", selection: null, line: null, odds: null, american: null, event: null, tail: null } });
    });

    it("doesn't let a market filter reveal a market the creator hid", async () => {
      const created = await request(app).post("/api/picks").set(creator.auth).send({ ...addGame(`hidden-${run}`), access: "premium", previewFields: [] }).expect(201);
      const filtered = await request(app).get("/api/picks?access=premium&market=Moneyline").set(stranger.auth).expect(200);
      const ids = listOf<{ id: number }>(filtered.body.picks).map((item) => item.id);
      expect(ids).toContain(premiumId);
      expect(ids).not.toContain(created.body.post.id);
    });

    it("ignores any payment status the client claims", async () => {
      const response = await request(app).get(`/api/social/posts/${premiumId}?unlocked=true&subscribed=true`).set(subscriber.auth).set("X-Subscription-Status", "active").expect(200);
      expect(response.body.post.unlocked).toBe(false);
    });

    it("opens and closes with promotional access", async () => {
      await request(app).post("/api/creator-studio/grants").set(creator.auth).send({ handle: stranger.handle, days: 7 }).expect(201);
      const open = await request(app).get(`/api/social/posts/${premiumId}`).set(stranger.auth).expect(200);
      expect(open.body.post).toMatchObject({ unlocked: true, body: SECRET_ANALYSIS, pick: { selection: SECRET_SELECTION } });
      await request(app).delete(`/api/creator-studio/grants/${stranger.handle}`).set(creator.auth).expect(204);
      const closed = await request(app).get(`/api/social/posts/${premiumId}`).set(stranger.auth).expect(200);
      expect(closed.body.post.unlocked).toBe(false);
    });
  });

  describe("payments", () => {
    const now = Math.floor(Date.now() / 1000);
    const setSubscription = (changes: object = {}) => db.subscriptions.set(subscriptionId, {
      id: subscriptionId, status: "active", currency: "usd", application_fee_percent: 15, cancel_at_period_end: false, cancel_at: null, canceled_at: null, ended_at: null,
      metadata: { subscriberId: String(subscriber.id), creatorId: String(creator.id), planId: String(planId) }, items: { data: [{ current_period_end: now + 30 * 86_400, price: { unit_amount: 1999 } }] }, ...changes,
    });

    it("stays off without the flag, and live keys need approval", async () => {
      await request(app).post("/api/subscriptions/checkout").set(subscriber.auth).send({ planId, acceptRecurring: true }).expect(503);
      await webhook("invoice.paid", { id: "in_x" }).expect(503);
      Object.assign(process.env, { PAYMENTS_ENABLED: "true", STRIPE_SECRET_KEY: "sk_live_x", STRIPE_WEBHOOK_SECRET: SECRET });
      const blocked = await request(app).post("/api/subscriptions/checkout").set(subscriber.auth).send({ planId, acceptRecurring: true }).expect(503);
      expect(blocked.body.error).toMatch(/approval/);
      process.env.STRIPE_SECRET_KEY = "sk_test_x";
    });

    it("onboards the creator and opens checkout with the server's price and commission", async () => {
      await request(app).post("/api/subscriptions/checkout").set(stranger.auth).send({ planId, acceptRecurring: true }).expect(401);
      await request(app).post("/api/subscriptions/checkout").set(subscriber.auth).send({ planId, acceptRecurring: true }).expect(409);
      await request(app).post("/api/creator-studio/payout-account").set(creator.auth).expect(200);
      await webhook("account.updated", { id: `acct_${run}` }).expect(200);
      await request(app).post("/api/subscriptions/checkout").set(subscriber.auth).send({ planId }).expect(400);
      await request(app).post("/api/subscriptions/checkout").set(subscriber.auth).send({ planId, acceptRecurring: true, priceCents: 1 }).expect(200, { url: "https://checkout.stripe.test/session" });
      expect(lastCall("checkout.create")?.[0]).toMatchObject({ mode: "subscription", line_items: [{ price_data: { unit_amount: 1999 } }], subscription_data: { application_fee_percent: 15, transfer_data: { destination: `acct_${run}` } } });
      expect(await canRead()).toBe(false);
    });

    it("rejects unsigned, wrongly signed and wrong-mode events", async () => {
      setSubscription();
      await request(app).post("/api/payments/webhook").set("Content-Type", "application/json").send(JSON.stringify({ type: "customer.subscription.created" })).expect(400);
      await webhook("customer.subscription.created", { id: subscriptionId }, { secret: "whsec_attacker" }).expect(400);
      await webhook("customer.subscription.created", { id: subscriptionId }, { livemode: true }).expect(400);
      expect(await canRead()).toBe(false);
    });

    it("unlocks premium picks after a verified event and records the split once", async () => {
      db.invoices.set("in_1", { id: `in_${run}`, amount_paid: 1999, currency: "usd", billing_reason: "subscription_create", status_transitions: { paid_at: now }, parent: { subscription_details: { subscription: subscriptionId } }, payments: { data: [{ payment: { type: "payment_intent", payment_intent: `pi_${run}` } }] } });
      db.intents.set(`pi_${run}`, { id: `pi_${run}`, application_fee_amount: 300, latest_charge: { id: "ch_1", amount_refunded: 0, balance_transaction: { fee: 88 } } });
      await webhook("invoice.paid", { id: "in_1" }, { id: `evt_${run}_paid` }).expect(200, { status: "processed" });
      await webhook("invoice.paid", { id: "in_1" }, { id: `evt_${run}_paid` }).expect(200, { status: "duplicate" });
      expect(await canRead()).toBe(true);
      const earnings = await request(app).get("/api/creator-studio/earnings").set(creator.auth).expect(200);
      expect(earnings.body.earnings).toEqual([expect.objectContaining({ grossCents: 1999, platformFeeCents: 300, creatorCents: 1699 })]);
      const revenue = await request(app).get("/api/admin/revenue").set(admin.auth).expect(200);
      expect(revenue.body).toMatchObject({ payments: { mode: "test" } });
      const mine = await pool.query<{ net: number }>("SELECT platform_fee_cents - processing_fee_cents AS net FROM creator_earnings WHERE creator_id=$1", [creator.id]);
      expect(mine.rows).toEqual([{ net: 212 }]);
      await request(app).post("/api/subscriptions/checkout").set(subscriber.auth).send({ planId, acceptRecurring: true }).expect(409);
      expect((await request(app).get(`/api/social/posts/${premiumId}`).set(stranger.auth).expect(200)).body.post.unlocked).toBe(false);
    });

    it("announces premium picks without their contents", async () => {
      await request(app).post("/api/picks").set(creator.auth).send({ ...addGame(`announce-${run}`), access: "premium" }).expect(201);
      let found: Array<{ type: string; title: string; body: string }> = [];
      for (let attempt = 0; attempt < 40 && !found.length; attempt += 1) {
        const inbox = await request(app).get("/api/notifications").set(subscriber.auth).expect(200);
        found = listOf<{ type: string; title: string; body: string }>(inbox.body.notifications).filter((item) => item.type === "premium_pick");
        if (!found.length) { await new Promise((resolve) => { setTimeout(resolve, 50); }); }
      }
      expect(found).toHaveLength(1);
      expect(JSON.stringify(found)).not.toMatch(/Celtics|Heat|150|mispriced/);
      const others = await request(app).get("/api/notifications").set(stranger.auth).expect(200);
      expect(typesIn(others.body.notifications)).not.toContain("premium_pick");
    });

    it("cancels at period end, keeps paid time, and can be resumed", async () => {
      const list = await request(app).get("/api/subscriptions").set(subscriber.auth).expect(200);
      const { id } = list.body.subscriptions[0];
      await request(app).put(`/api/subscriptions/${id}/cancellation`).set(creator.auth).send({ cancel: true }).expect(404);
      const cancelled = await request(app).put(`/api/subscriptions/${id}/cancellation`).set(subscriber.auth).send({ cancel: true }).expect(200);
      expect(cancelled.body.subscriptions[0]).toMatchObject({ cancelling: true, hasAccess: true });
      const resumed = await request(app).put(`/api/subscriptions/${id}/cancellation`).set(subscriber.auth).send({ cancel: false }).expect(200);
      expect(resumed.body.subscriptions[0].cancelling).toBe(false);
      await request(app).delete("/api/profile").set(subscriber.auth).expect(409);
      await request(app).delete("/api/profile").set(creator.auth).expect(409);
    });

    it("allows a short grace period after a failed payment, then locks", async () => {
      setSubscription({ status: "past_due" });
      await webhook("invoice.payment_failed", { id: "in_2", parent: { subscription_details: { subscription: subscriptionId } } }).expect(200);
      expect(await canRead()).toBe(true);
      const inbox = await request(app).get("/api/notifications").set(subscriber.auth).expect(200);
      expect(typesIn(inbox.body.notifications)).toContain("payment_failed");
      await pool.query("UPDATE creator_subscriptions SET past_due_since=NOW() - INTERVAL '4 days' WHERE stripe_subscription_id=$1", [subscriptionId]);
      await webhook("customer.subscription.updated", { id: subscriptionId }).expect(200);
      expect(await canRead()).toBe(false);
      setSubscription();
      await webhook("customer.subscription.updated", { id: subscriptionId }).expect(200);
      expect(await canRead()).toBe(true);
    });

    it("retries a failed event instead of losing it", async () => {
      const errors = jest.spyOn(console, "error").mockImplementation(() => undefined);
      const saved = db.subscriptions.get(subscriptionId);
      db.subscriptions.delete(subscriptionId);
      await webhook("customer.subscription.updated", { id: subscriptionId }, { id: `evt_${run}_retry` }).expect(500);
      db.subscriptions.set(subscriptionId, saved ?? {});
      await webhook("customer.subscription.updated", { id: subscriptionId }, { id: `evt_${run}_retry` }).expect(200, { status: "processed" });
      errors.mockRestore();
    });

    it("pays creators out and records the payout", async () => {
      expect(await runPayouts()).toBeGreaterThanOrEqual(1);
      expect(lastCall("payouts.create")).toEqual([{ amount: 5000, currency: "usd" }, expect.objectContaining({ stripeAccount: `acct_${run}` })]);
      db.payouts.set(`po_${run}`, { id: `po_${run}`, amount: 5000, currency: "usd", status: "paid", arrival_date: now, failure_message: null });
      await webhook("payout.paid", { id: `po_${run}` }, { account: `acct_${run}` }).expect(200);
      const earnings = await request(app).get("/api/creator-studio/earnings").set(creator.auth).expect(200);
      expect(earnings.body.payouts).toEqual([expect.objectContaining({ amountCents: 5000, status: "paid" })]);
    });

    it("refunds through admin, reverses both shares and ends access", async () => {
      const id = (await pool.query<{ id: string }>("SELECT id FROM creator_earnings WHERE creator_id=$1", [creator.id])).rows[0]?.id;
      await request(app).post(`/api/admin/payments/${id}/refund`).set(subscriber.auth).send({ reason: "Please" }).expect(404);
      await request(app).post(`/api/admin/payments/${id}/refund`).set(admin.auth).send({ amountCents: 5000, reason: "Too much" }).expect(400);
      await request(app).post(`/api/admin/payments/${id}/refund`).set(admin.auth).send({ endAccess: true, reason: "Charged in error" }).expect(204);
      expect(lastCall("refunds.create")?.[0]).toMatchObject({ amount: 1999, reverse_transfer: true, refund_application_fee: true });
      expect(await canRead()).toBe(false);
    });
  });

  describe("administration", () => {
    const routes = ["/revenue", "/users", "/creators", "/reports", "/picks", "/payments", "/settings", "/audit"];
    it.each(routes)("hides GET /api/admin%s from everyone else", async (path) => {
      await request(app).get(`/api/admin${path}`).set(creator.auth).expect(404);
      await request(app).get(`/api/admin${path}`).set(stranger.auth).expect(404);
      await request(app).get(`/api/admin${path}`).set(admin.auth).expect(200);
    });

    it("handles reports, restricts accounts and logs it", async () => {
      await request(app).post("/api/social/reports").set(subscriber.auth).send({ targetType: "post", targetId: premiumId, reason: "misleading" }).expect(201);
      const reports = await request(app).get("/api/admin/reports").set(admin.auth).expect(200);
      const report = listOf<{ id: number; targetId: number }>(reports.body.reports).find((item) => item.targetId === premiumId);
      await request(app).post(`/api/admin/reports/${report?.id}/resolve`).set(admin.auth).send({ action: "remove_content", note: "Guaranteed-win claim" }).expect(204);
      await request(app).get(`/api/social/posts/${premiumId}`).set(subscriber.auth).expect(404);
      await request(app).put(`/api/admin/users/${stranger.id}/restriction`).set(admin.auth).send({ reason: "Spam" }).expect(204);
      await request(app).post("/api/social/posts").set(stranger.auth).send({ body: "Buy now" }).expect(403);
      const audit = await request(app).get("/api/admin/audit").set(admin.auth).expect(200);
      expect(listOf<{ action: string }>(audit.body.entries).map((entry) => entry.action)).toEqual(expect.arrayContaining(["restrict_user", "report_remove_content", "refund", "creator_approved"]));
    });

    it("corrects a wrong grade in public view", async () => {
      const id = (await pool.query<{ id: string }>("SELECT id FROM posts WHERE event_id=$1", [`free-${run}`])).rows[0]?.id;
      await request(app).post(`/api/admin/picks/${id}/result`).set(admin.auth).send({ result: "win", reason: "Score feed error" }).expect(204);
      const row = await pool.query("SELECT result, result_units::float AS units FROM posts WHERE id=$1", [id]);
      expect(row.rows).toEqual([{ result: "win", units: 3 }]);
    });
  });

  describe("discovery and social links", () => {
    it("lists creators with verified numbers and their sample size", async () => {
      const found = await request(app).get(`/api/creators?q=${creator.handle}&category=premium&sort=roi`).set(subscriber.auth).expect(200);
      expect(found.body.creators).toEqual([expect.objectContaining({ handle: creator.handle, premium: true, priceCents: 1999, verified: expect.objectContaining({ sample: 1 }) })]);
    });

    it("shows only public links on a profile", async () => {
      await request(app).put("/api/social/links").set(creator.auth).send({ links: [{ platform: "website", url: "javascript:alert(1)" }] }).expect(400);
      await request(app).put("/api/social/links").set(creator.auth).send({ links: [{ platform: "x", url: "https://x.com/creator" }, { platform: "discord", username: "creator.dc", isPublic: false }] }).expect(200);
      const profile = await request(app).get(`/api/social/profiles/${creator.handle}`).set(subscriber.auth).expect(200);
      expect(profile.body.socialLinks).toEqual([{ platform: "x", url: "https://x.com/creator", username: "", isPublic: true }]);
    });
  });
});
