export const cents = (value: number, currency = "usd") => (value / 100).toLocaleString(undefined, { style: "currency", currency: currency.toUpperCase() });
export const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
export const monthLabel = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString(undefined, { month: "short", year: "2-digit" });
/** "19.99" to 1999; null when it isn't a price. */
export function toCents(text: string): number | null {
  const value = Number(text);
  return text.trim() && Number.isFinite(value) && value > 0 ? Math.round(value * 100) : null;
}
export const errorText = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);
