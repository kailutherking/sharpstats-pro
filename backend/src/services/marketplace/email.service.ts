/** Transactional email through Resend's HTTP API. Without RESEND_API_KEY and EMAIL_FROM nothing is sent. */
export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
export const appUrl = () => (process.env.APP_URL ?? process.env.CLIENT_ORIGIN?.split(",")[0] ?? "http://localhost:5173").trim().replace(/\/+$/, "");

export async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  if (!emailConfigured()) { return false; }
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject: subject.replaceAll(/[\r\n]+/g, " ").slice(0, 200), text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) { console.warn(`Email provider refused a message (${response.status})`); }
    return response.ok;
  } catch (error) {
    console.warn("Email send failed", error instanceof Error ? error.message : error);
    return false;
  }
}
