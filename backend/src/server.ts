import dotenv from "dotenv";
import { readFile } from "node:fs/promises";
import path from "node:path";
dotenv.config({ path: process.env.ENV_FILE ?? "../.env" });

// Railway (and most hosts) assign the port through PORT; 4000 is the local default.
const PORT = Number(process.env.PORT) || 4000;

async function start(): Promise<void> {
  const [{ app }, { pool }, { runMigrations }, { prisma }, { startStatsRefreshScheduler }, { startOddsScheduler }, { startInjuryScheduler }, { startLiveBetScanner }, { startSocialMaintenance }, { startNcaaSync }, { startSimGradingScheduler }, { startPickGrading }, { startPayouts }, { announcePremium }] = await Promise.all([
    import("./app.js"),
    import("./db/pool.js"),
    import("./db/migrate.js"),
    import("./db/prisma.js"),
    import("./services/stats.service.js"),
    import("./services/odds.service.js"),
    import("./services/injury.service.js"),
    import("./services/social/liveBetTracker.service.js"),
    import("./services/social/maintenance.js"),
    import("./services/ncaa.service.js"),
    import("./services/simBetting.service.js"),
    import("./services/marketplace/pickGrading.service.js"),
    import("./services/marketplace/payments.service.js"),
    import("./services/marketplace/launch.js"),
  ]);
  const schemaPath = path.join(process.cwd(), "src", "db", "schema.sql");
  const seedPath = path.join(process.cwd(), "src", "db", "seed.sql");
  await pool.query(await readFile(schemaPath, "utf8"));
  const migrated = await runMigrations(pool);
  if (migrated.length) { console.info(`Applied database migrations: ${migrated.join(", ")}`); }
  await pool.query(await readFile(seedPath, "utf8"));
  await pool.query("SELECT 1");
  const server = app.listen(PORT, () => {
    console.log(`SharpStats API listening on ${PORT}`);
  });
  const stopStatsRefresh = startStatsRefreshScheduler();
  const stopOddsRefresh = startOddsScheduler();
  const stopInjuryRefresh = startInjuryScheduler();
  const stopLiveBets = startLiveBetScanner();
  const stopSocial = startSocialMaintenance();
  const stopNcaaSync = startNcaaSync();
  const stopSimGrading = startSimGradingScheduler();
  const stopPickGrading = startPickGrading();
  const stopPayouts = startPayouts();
  void announcePremium().catch((error: unknown) => console.error("Premium announcement failed", error instanceof Error ? error.message : error));
  const shutdown = () => server.close(() => {
    stopStatsRefresh();
    stopOddsRefresh();
    stopInjuryRefresh();
    stopLiveBets();
    stopSocial();
    stopNcaaSync();
    stopSimGrading();
    stopPickGrading();
    stopPayouts();
    void Promise.all([pool.end(), prisma.$disconnect()]).then(() => process.exit(0));
  });
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

start().catch((error: unknown) => {
  console.error("Unable to start SharpStats API", error);
  process.exitCode = 1;
});
