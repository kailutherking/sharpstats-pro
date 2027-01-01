import { american } from "./oddsFormat";
import type { PostView } from "./socialTypes";

export interface ShareDetails { title: string; lines: Array<string>; status: string; text: string; url: string }

const RESULT = { pending: "PENDING", win: "WON", loss: "LOST", push: "PUSH", void: "VOID" } as const;
export const resultLabel = (result: keyof typeof RESULT) => RESULT[result];

/**
 * What a shared pick may say. A premium pick is always described as locked, even when the person sharing it can
 * read it: subscribers and creators would otherwise give away the paid selection.
 */
export function shareDetails(post: PostView, origin = window.location.origin): ShareDetails {
  const url = `${origin}/p/${post.id}`;
  const { pick } = post;
  if (!pick) { return { title: post.body.slice(0, 160), lines: [], status: "", text: `${post.author.name} on SharpStats Pro: ${post.body.slice(0, 160)}`, url }; }
  const league = pick.league || pick.sport || "Sports";
  const status = resultLabel(pick.result);
  if (post.access === "premium") { return { title: `Premium ${league} pick`, lines: ["Selection locked for subscribers"], status, text: `${post.author.name} published a premium ${league} pick on SharpStats Pro.`, url }; }
  const line = pick.line !== null && !pick.selection?.includes(String(Math.abs(pick.line))) ? ` ${pick.line > 0 && pick.betType === "Spread" ? "+" : ""}${pick.line}` : "";
  const odds = pick.american === null ? pick.odds?.toFixed(2) ?? "" : american(pick.american);
  const title = `${pick.selection ?? "Pick"}${line} ${odds}`.trim();
  return {
    title, status, url,
    lines: [pick.event, [league, pick.betType, pick.sportsbook, pick.units === null ? null : `${pick.units}u`].filter(Boolean).join(" · "), post.selfReported ? "Self-reported: odds not verified" : null].filter((item): item is string => Boolean(item)),
    text: `${post.author.name}'s free pick on SharpStats Pro: ${title}${pick.event ? ` (${pick.event})` : ""}`,
  };
}

function wrap(context: CanvasRenderingContext2D, text: string, width: number, maxLines: number): Array<string> {
  const lines: Array<string> = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (context.measureText(next).width <= width || !line) { line = next; continue; }
    lines.push(line);
    line = word;
  }
  lines.push(line);
  return lines.length > maxLines ? [...lines.slice(0, maxLines - 1), `${lines[maxLines - 1]}…`] : lines;
}

/** Draws the 1080×1080 card in the browser. Nothing is uploaded. */
export function drawShareCard(canvas: HTMLCanvasElement, post: PostView): void {
  const context = canvas.getContext("2d");
  if (!context) { return; }
  const details = shareDetails(post);
  canvas.width = 1080;
  canvas.height = 1080;
  const text = (value: string, x: number, y: number, font: string, color: string) => { context.font = font; context.fillStyle = color; context.fillText(value, x, y); };
  const face = "Manrope, Inter, system-ui, sans-serif";
  context.fillStyle = "#0b0f12";
  context.fillRect(0, 0, 1080, 1080);
  context.fillStyle = "#c5f467";
  context.fillRect(0, 0, 1080, 12);
  text("sharpstats pro", 80, 130, `800 44px ${face}`, "#eef2ed");
  context.fillStyle = "#11171b";
  context.strokeStyle = "#29343a";
  context.lineWidth = 2;
  context.beginPath();
  context.roundRect(80, 300, 920, 520, 32);
  context.fill();
  context.stroke();
  text(post.author.name.slice(0, 32), 80, 215, `700 40px ${face}`, "#eef2ed");
  text(`@${post.author.handle}`, 80, 262, `500 30px ${face}`, "#a0aeb2");
  text([post.access === "premium" ? "PREMIUM PICK" : post.kind === "pick" ? "FREE PICK" : "POST", details.status].filter(Boolean).join("   ·   "), 130, 380, `700 28px ${face}`, "#c5f467");
  context.font = `800 60px ${face}`;
  let y = 470;
  for (const line of wrap(context, details.title, 820, 3)) { text(line, 130, y, `800 60px ${face}`, "#eef2ed"); y += 72; }
  y += 8;
  for (const item of details.lines) {
    context.font = `500 32px ${face}`;
    for (const line of wrap(context, item, 820, 2)) { text(line, 130, y, `500 32px ${face}`, "#c9d2cf"); y += 44; }
  }
  text(`Published ${new Date(post.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`, 80, 890, `500 28px ${face}`, "#a0aeb2");
  text(details.url.replace(/^https?:\/\//, ""), 80, 940, `600 30px ${face}`, "#c5f467");
  text("Opinion, not a guarantee. Not a sportsbook. 21+  1-800-GAMBLER", 80, 1010, `500 24px ${face}`, "#a0aeb2");
}
