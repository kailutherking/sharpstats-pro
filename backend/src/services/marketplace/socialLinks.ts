import { z } from "zod";
import { pool } from "../../db/pool";
import { AppError } from "../../middleware/errors";

export const PLATFORMS = ["instagram", "x", "discord", "tiktok", "youtube", "twitch", "facebook", "threads", "website"] as const;
export type Platform = typeof PLATFORMS[number];

/** Links must stay on the platform's own hosts, so an "Instagram" icon can't lead somewhere else. */
const HOSTS: Record<Exclude<Platform, "website">, Array<string>> = {
  instagram: ["instagram.com"], x: ["x.com", "twitter.com"], discord: ["discord.gg", "discord.com"], tiktok: ["tiktok.com"],
  youtube: ["youtube.com", "youtu.be"], twitch: ["twitch.tv"], facebook: ["facebook.com", "fb.com"], threads: ["threads.net", "threads.com"],
};
/** Paths on those hosts that forward to any address. */
const REDIRECT_PATHS = /^\/(l\.php|redirect|away|share\/url|login|oauth2|i\/redirect|linkshim)\b/i;

export function safeSocialUrl(platform: Platform, raw: string): string {
  let url: URL;
  try { url = new URL(raw.trim()); } catch { throw new AppError("Enter a full link, starting with https://"); }
  if (url.protocol !== "https:") { throw new AppError("Links must start with https://"); }
  if (url.username || url.password || url.port) { throw new AppError("That link isn't allowed."); }
  const host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
  if (platform === "website") {
    // Public domain names only: no IP addresses, localhost or lookalike (punycode) hosts.
    if (!/^([a-z0-9-]+\.)+[a-z]{2,24}$/.test(host) || host.includes("xn--") || /\.(local|localhost|internal|test|invalid|example)$/.test(host)) { throw new AppError("Enter a public website address."); }
  } else {
    if (!HOSTS[platform].includes(host)) { throw new AppError(`That isn't a ${platform === "x" ? "X" : platform} link.`); }
    if (url.pathname === "/" || REDIRECT_PATHS.test(url.pathname)) { throw new AppError("Link to your own profile page."); }
    if (platform === "discord" && !/^\/(invite\/)?[A-Za-z0-9-]{2,32}\/?$/.test(url.pathname)) { throw new AppError("Use a Discord invite link, such as https://discord.gg/yourserver"); }
    // Profile links don't need parameters, which can carry redirects or tracking.
    url.search = "";
  }
  url.hash = "";
  const result = url.toString();
  if (result.length > 300) { throw new AppError("That link is too long."); }
  return result;
}

export const socialLinksSchema = z.object({
  links: z.array(z.object({
    platform: z.enum(PLATFORMS),
    url: z.string().trim().max(300).default(""),
    username: z.string().trim().max(40).regex(/^[\w.#-]*$/, "Usernames use letters, numbers, dots, dashes and underscores").default(""),
    isPublic: z.boolean().default(true),
  })).max(PLATFORMS.length),
});

export interface SocialLink { platform: Platform; url: string; username: string; isPublic: boolean }

export async function socialLinks(userId: number, publicOnly: boolean): Promise<Array<SocialLink>> {
  const result = await pool.query<{ platform: Platform; url: string; username: string; is_public: boolean }>(
    "SELECT platform, url, username, is_public FROM social_links WHERE user_id=$1 AND (is_public OR NOT $2) ORDER BY platform", [userId, publicOnly]);
  return result.rows.map((row) => ({ platform: row.platform, url: row.url, username: row.username, isPublic: row.is_public }));
}

/** Replaces the whole set, so removing a link is leaving it out. */
export async function saveSocialLinks(userId: number, input: z.infer<typeof socialLinksSchema>["links"]): Promise<Array<SocialLink>> {
  const links = input.map((link) => ({ ...link, url: link.url ? safeSocialUrl(link.platform, link.url) : "" }));
  if (new Set(links.map((link) => link.platform)).size !== links.length) { throw new AppError("Add one link per platform."); }
  // A Discord username on its own is fine; everywhere else the link is what makes the entry useful.
  if (links.some((link) => !link.url && !(link.platform === "discord" && link.username))) { throw new AppError("Enter a link for each platform."); }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM social_links WHERE user_id=$1", [userId]);
    for (const link of links) { await client.query("INSERT INTO social_links(user_id, platform, url, username, is_public) VALUES($1,$2,$3,$4,$5)", [userId, link.platform, link.url, link.username, link.isPublic]); }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
  return socialLinks(userId, false);
}
