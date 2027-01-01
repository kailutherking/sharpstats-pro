import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import betRoutes from "./routes/bets";
import analyticsRoutes from "./routes/analytics";
import gamesOfDayRoutes from "./routes/gamesOfDay.routes";
import rewardsRoutes from "./routes/rewards.routes";
import bankrollRoutes from "./routes/bankroll";
import oddsRoutes from "./routes/odds";
import oddsPlatformRoutes from "./routes/odds.routes";
import profileRoutes from "./routes/profile";
import statsRoutes from "./routes/stats.routes";
import liveGameRoutes from "./routes/liveGame.routes";
import injuryRoutes from "./routes/injury.routes";
import socialRoutes from "./routes/social.routes";
import notificationRoutes from "./routes/notifications.routes";
import realtimeRoutes from "./routes/realtime.routes";
import ncaaRoutes from "./routes/ncaa.routes";
import { betSlipRouter, openBetsRouter, simRouter } from "./routes/simBetting.routes";
import accountRoutes from "./routes/account.routes";
import adminRoutes from "./routes/admin.routes";
import { creatorsRouter, studioRouter, subscriptionsRouter } from "./routes/creators.routes";
import paymentsRoutes from "./routes/payments.routes";
import picksRoutes from "./routes/picks.routes";
import { errorHandler, notFound } from "./middleware/errors";
import { corsMiddleware } from "./middleware/cors";

/**
 * Proxy trust. Railway, Render, Vercel and Nginx put the client IP in X-Forwarded-For; trusting the
 * proxy hops in front of the API makes req.ip the real client, so rate limits are per visitor instead
 * of one shared bucket for the proxy. Default: 1 hop (Railway/Render/a single Nginx). Set TRUST_PROXY to
 * the hop count (e.g. 2 when a Vercel rewrite sits in front of Railway), a subnet list such as
 * "loopback, uniquelocal", or "false" when the API is exposed directly. `true` (trust everything) is
 * rejected because clients could then spoof their IP and bypass rate limits.
 */
export function trustProxySetting(raw = process.env.TRUST_PROXY): number | string | false {
  const value = raw?.trim().toLowerCase();
  if (!value) { return 1; }
  if (value === "false" || value === "0" || value === "off") { return false; }
  if (/^\d+$/.test(value)) { return Number(value); }
  if (value === "true") { return 1; }
  return value;
}

export const app = express();
app.set("trust proxy", trustProxySetting());
app.disable("x-powered-by");
app.use(helmet());
// Production (CLIENT_ORIGIN), localhost and this project's Vercel deployment URLs; see middleware/cors.ts.
app.use(corsMiddleware);
// Stripe webhooks need the raw body, so this router comes before the JSON parser.
app.use("/api/payments", paymentsRoutes);
app.use(express.json({ limit: "1mb" }));
// The API is public (accounts are optional), so every client IP gets a request budget (route limits still apply).
app.use("/api", rateLimit({ windowMs: 60 * 1000, limit: () => Number(process.env.API_RATE_LIMIT) || 1200, standardHeaders: true, legacyHeaders: false, message: { error: "Too many requests. Slow down and try again in a minute." } }));
// /health is for platform health checks (Railway); /api/health stays for existing clients.
app.get(["/health", "/api/health"], (_req, res) => res.json({ status: "ok", service: "sharpstats-backend" }));
app.use("/api/bets", betRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/bankroll", bankrollRoutes);
app.use("/api/rewards", rewardsRoutes);
app.use("/api/games-of-the-day", gamesOfDayRoutes);
app.use("/api/ncaa", ncaaRoutes);
app.use("/api/bet-slip", betSlipRouter);
app.use("/api/open-bets", openBetsRouter);
app.use("/api/sim", simRouter);
app.use("/api/odds", oddsPlatformRoutes);
app.use("/api", oddsRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/stats", statsRoutes);
app.use("/api/live-games", liveGameRoutes);
app.use("/api/injuries", injuryRoutes);
app.use("/api/social", socialRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/realtime", realtimeRoutes);
app.use("/api/account", accountRoutes);
app.use("/api/picks", picksRoutes);
app.use("/api/creators", creatorsRouter);
app.use("/api/creator-studio", studioRouter);
app.use("/api/subscriptions", subscriptionsRouter);
app.use("/api/admin", adminRoutes);
app.use(notFound);
app.use(errorHandler);
