/**
 * Anonymous local profile. An account is optional (session.ts): on first visit the browser creates a random
 * device ID and keeps it in localStorage. The API creates a profile ($500 bankroll) for it on the first
 * request, and the ID is what keeps the bankroll, bets, favorites and preferences across visits.
 */
const DEVICE_KEY = "sharpstats:device";
let memoryId: string | null = null;

function randomId(): string {
  // randomUUID needs a secure context (HTTPS or localhost); a phone on the LAN uses getRandomValues.
  if (typeof crypto.randomUUID === "function") { return crypto.randomUUID(); }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** True when the ID can't be saved (private window, blocked storage): data lasts only for this tab. */
export let deviceIsEphemeral = false;

export function deviceId(): string {
  if (memoryId) { return memoryId; }
  try {
    const saved = localStorage.getItem(DEVICE_KEY);
    if (saved && /^[A-Za-z0-9_-]{22,64}$/.test(saved)) { return (memoryId = saved); }
    const created = randomId();
    localStorage.setItem(DEVICE_KEY, created);
    return (memoryId = created);
  } catch {
    deviceIsEphemeral = true;
    return (memoryId ??= randomId());
  }
}

/** Reset Application Data: forget this browser's profile and every SharpStats preference. */
export function clearLocalData(): void {
  memoryId = null;
  try {
    for (const key of Object.keys(localStorage)) { if (key.startsWith("sharpstats")) { localStorage.removeItem(key); } }
  } catch { /* storage unavailable */ }
}
