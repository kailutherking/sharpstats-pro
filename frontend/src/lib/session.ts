/**
 * Optional account session. Without one, requests use this browser's anonymous device ID (see device.ts).
 * The token only identifies the account: what it can see or do is always decided by the API.
 */
const SESSION_KEY = "sharpstats:session";
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
let memoryToken: string | null = null;

export function sessionToken(): string | null {
  try {
    const saved = localStorage.getItem(SESSION_KEY);
    return saved && TOKEN.test(saved) ? saved : memoryToken;
  } catch { return memoryToken; }
}

export function setSession(token: string | null): void {
  memoryToken = token;
  try {
    if (token) { localStorage.setItem(SESSION_KEY, token); } else { localStorage.removeItem(SESSION_KEY); }
  } catch { /* storage unavailable: the session lasts until this tab closes */ }
}

/** Loads the app again as whoever is now signed in, so nothing cached for the previous person remains. */
export function restartAs(token: string | null, path: string): void {
  setSession(token);
  window.location.assign(path);
}

/** The token in an emailed link (/account#verify=… or #reset=…), read once before the router tidies the URL. */
export function readAccountLink(hash: string): { purpose: "verify" | "reset"; token: string } | null {
  const match = /^#(verify|reset)=([A-Za-z0-9_-]{43})$/.exec(hash);
  return match ? { purpose: match[1] === "reset" ? "reset" : "verify", token: match[2] } : null;
}
export const accountLink = readAccountLink(window.location.hash);
