import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

/**
 * Every /api request needs an X-SharpStats-Device header (see middleware/profile.ts). The agents use one
 * stable anonymous profile: AGENT_DEVICE_ID when set, otherwise a random ID generated once and kept in
 * a gitignored file, so runs never create a new profile each time and no ID is committed.
 */

/** Same format middleware/profile.ts accepts (not imported, to keep the CLI free of the database pool). */
const DEVICE_ID = /^[A-Za-z0-9_-]{22,64}$/;
export const AGENT_DEVICE_FILE = ".agent-device-id";

export function agentDeviceId(env: Record<string, string | undefined> = process.env, file = AGENT_DEVICE_FILE): string {
  const configured = env.AGENT_DEVICE_ID?.trim();
  if (configured && DEVICE_ID.test(configured)) { return configured; }
  if (existsSync(file)) {
    const saved = readFileSync(file, "utf8").trim();
    if (DEVICE_ID.test(saved)) { return saved; }
  }
  const generated = randomBytes(24).toString("base64url");
  writeFileSync(file, `${generated}\n`, { mode: 0o600 });
  return generated;
}
