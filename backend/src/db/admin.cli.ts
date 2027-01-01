import dotenv from "dotenv";

/** Grants or removes the admin role. Needs direct database access on purpose: no API route can create an admin. */
dotenv.config({ path: process.env.ENV_FILE ?? "../.env" });

async function main(): Promise<void> {
  const [email, flag] = process.argv.slice(2);
  if (!email) { throw new Error("Usage: npm run admin:grant -- <account email> [--revoke]"); }
  const { pool } = await import("./pool.js");
  try {
    const role = flag === "--revoke" ? "user" : "admin";
    const result = await pool.query("UPDATE users SET role=$2 WHERE email=$1 AND password_hash IS NOT NULL", [email.trim().toLowerCase(), role]);
    if (!result.rowCount) { throw new Error("No account uses that email. Create the account in the app first."); }
    console.info(`Role set to ${role}.`);
  } finally { await pool.end(); }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
