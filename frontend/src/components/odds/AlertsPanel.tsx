import { useId, useState } from "react";
import type { FormEvent } from "react";
import { Bell, Trash2 } from "lucide-react";
import type { AlertRule, AlertRuleInput, AlertType, BookInfo, MarketInfo, OddsAlert, OddsSport } from "../../lib/oddsTypes";
import { timeAgo } from "../../lib/oddsFormat";
import { EmptyState, inputClass, Panel, Segmented } from "../stats/StatsUi";

export const ALERT_LABELS: Record<AlertType, string> = {
  line_move: "Line movement",
  steam: "Steam move",
  sharp: "Sharp action",
  reverse_move: "Reverse line move",
  positive_ev: "Positive EV",
  arbitrage: "Arbitrage",
  best_price: "Best available price",
  clv: "CLV opportunity",
  injury_out: "Player ruled out",
  injury_upgrade: "Injury upgrade",
  injury_downgrade: "Injury downgrade",
  injury_return: "Return announcement",
  injury_line: "Injury line movement",
};

const SEVERITY = { info: "border-line", notice: "border-accent-border", high: "border-warning-border" } as const;
const ALERTS_WITHOUT_VALUES = new Set<AlertType>(["sharp", "reverse_move"]);
const PERCENT_TYPES = new Set<AlertType>(["positive_ev", "arbitrage", "line_move", "best_price"]);
const VALUE_HINT: Partial<Record<AlertType, string>> = {
  positive_ev: "Expected value in percent. Enter 3 for 3%.",
  arbitrage: "Estimated profit in percent. Enter 1 for 1%.",
  line_move: "Change in implied probability in percentage points. Enter 3 for 3 points.",
  best_price: "Implied probability difference from the market average, in percentage points.",
  steam: "Minimum number of price moves.",
  clv: "Minimum number of sportsbooks moving the price.",
  injury_out: "Minimum player importance score.",
  injury_upgrade: "Minimum player importance score.",
  injury_downgrade: "Minimum player importance score.",
  injury_return: "Minimum player importance score.",
  injury_line: "Minimum change in the spread, in points.",
};

export function AlertsPanel({ alerts, rules, sport, markets, books, mine, onMine, onCreate, onToggle, onDelete, onOpen }: {
  alerts: Array<OddsAlert>;
  rules: Array<AlertRule>;
  sport: OddsSport;
  markets: Array<MarketInfo>;
  books: Array<BookInfo>;
  mine: boolean;
  onMine: (value: boolean) => void;
  onCreate: (rule: AlertRuleInput) => Promise<void>;
  onToggle: (rule: AlertRule) => void;
  onDelete: (rule: AlertRule) => void;
  onOpen: (alert: OddsAlert) => void;
}) {
  const [type, setType] = useState<AlertType | "all">("all");
  const [showAll, setShowAll] = useState(false);
  const [draft, setDraft] = useState({ name: "", type: "positive_ev" as AlertType, market: "", book: "", query: "", minValue: "", allSports: false });
  const [error, setError] = useState("");
  const [thresholdError, setThresholdError] = useState("");
  const [saving, setSaving] = useState(false);
  const thresholdId = useId();
  const visible = alerts.filter((alert) => type === "all" || alert.type === type);
  const displayed = showAll ? visible : visible.slice(0, 10);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) { return; }
    setError("");
    setThresholdError("");
    const raw = ALERTS_WITHOUT_VALUES.has(draft.type) || draft.minValue.trim() === "" ? null : Number(draft.minValue);
    if (raw !== null && (!Number.isFinite(raw) || raw < 0)) { setThresholdError("Enter a number of 0 or more."); return; }
    setSaving(true);
    try {
      await onCreate({
        name: draft.name.trim() || `${ALERT_LABELS[draft.type]}${draft.query ? ` · ${draft.query}` : ""}`,
        type: draft.type,
        sport: draft.allSports ? null : sport,
        market: draft.market || null,
        book: draft.book || null,
        query: draft.query.trim() || null,
        minValue: raw === null ? null : PERCENT_TYPES.has(draft.type) ? raw / 100 : raw,
      });
      setDraft((current) => current === draft ? { ...current, name: "", query: "", minValue: "" } : current);
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : "Couldn’t save the alert rule. Try again.");
    } finally { setSaving(false); }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Panel title="Real-time alerts" subtitle="Line moves, steam, sharp action, +EV, arbitrage, best prices and CLV — pushed live as prices change"
        action={<Segmented label="Alert scope" value={mine ? "mine" : "all"} onChange={(value) => { setShowAll(false); onMine(value === "mine"); }} options={[{ value: "all", label: "All alerts" }, { value: "mine", label: "Matching my rules" }]} />}>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {(["all", ...Object.keys(ALERT_LABELS)] as Array<AlertType | "all">).map((key) => (
            <button key={key} type="button" onClick={() => { setType(key); setShowAll(false); }} aria-pressed={type === key} className={`rounded-lg border px-2.5 py-1 text-[10px] ${type === key ? "border-selection-edge bg-accent-subtle text-accent" : "border-line text-muted hover:text-foreground"}`}>
              {key === "all" ? "All" : ALERT_LABELS[key]} {key !== "all" && <span className="text-muted">{alerts.filter((alert) => alert.type === key).length}</span>}
            </button>
          ))}
        </div>
        {!visible.length ? <EmptyState>{type === "all" ? (mine ? "No alerts matched your rules in the last 24 hours." : "No alerts in the last 24 hours.") : <>No alerts of this type. <button type="button" onClick={() => { setType("all"); setShowAll(false); }} className="font-semibold text-accent underline">Show all types</button></>}</EmptyState> : <>
          <ul className="space-y-2">
            {displayed.map((alert) => (
              <li key={alert.id}>
                <button type="button" onClick={() => onOpen(alert)} className={`w-full rounded-xl border bg-surface-inset px-3.5 py-3 text-start hover:bg-surface-hover ${SEVERITY[alert.severity]}`}>
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="shrink-0 rounded-md bg-surface-muted px-1.5 py-0.5 text-[9px] font-bold uppercase text-secondary">{ALERT_LABELS[alert.type]}</span>
                      <span className="wrap-anywhere text-xs font-semibold text-foreground">{alert.title}</span>
                      {alert.severity !== "info" && <span className="rounded-sm bg-surface-muted px-1.5 py-0.5 text-xs text-secondary">{alert.severity === "high" ? "High priority" : "Notice"}</span>}
                    </span>
                    <span className="shrink-0 text-[10px] text-muted">{timeAgo(alert.createdAt)}</span>
                  </span>
                  <span className="mt-1 block text-[11px] leading-relaxed text-secondary">{alert.message}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-muted">{alert.game}{alert.matchedRules?.length ? <span className="flex items-center gap-1 text-accent"><Bell size={10} />Matches {alert.matchedRules.length} rule{alert.matchedRules.length === 1 ? "" : "s"}</span> : null}</span>
                </button>
              </li>
            ))}
          </ul>
          {visible.length > 10 && <button type="button" onClick={() => setShowAll(!showAll)} aria-expanded={showAll} className="mt-3 rounded-lg border border-line px-3 py-2 text-xs text-muted hover:text-foreground">{showAll ? "Show fewer alerts" : `Show ${visible.length - 10} more alerts`}</button>}
        </>}
      </Panel>
      <div className="space-y-4">
        <Panel title="Custom alerts" subtitle="Get notified (in-app, live) when an alert matches">
          <form onSubmit={(event) => void submit(event)} className="grid gap-2.5">
            <input aria-label="Rule name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Rule name (optional)" maxLength={60} className={inputClass} />
            <div className="grid grid-cols-2 gap-2.5">
              <select aria-label="Alert type" value={draft.type} onChange={(event) => {
                const type = event.target.value as AlertType;
                setThresholdError("");
                setDraft({ ...draft, type, minValue: "" });
              }} className={inputClass}>
                {(Object.keys(ALERT_LABELS) as Array<AlertType>).map((key) => <option key={key} value={key}>{ALERT_LABELS[key]}</option>)}
              </select>
              <select aria-label="Market" value={draft.market} onChange={(event) => setDraft({ ...draft, market: event.target.value })} className={inputClass}>
                <option value="">Any market</option>
                {markets.map((market) => <option key={market.key} value={market.key}>{market.label}</option>)}
              </select>
              <select aria-label="Sportsbook" value={draft.book} onChange={(event) => setDraft({ ...draft, book: event.target.value })} className={inputClass}>
                <option value="">Any sportsbook</option>
                {books.filter((book) => !book.retired).map((book) => <option key={book.key} value={book.key}>{book.name}</option>)}
              </select>
            </div>
            {!ALERTS_WITHOUT_VALUES.has(draft.type) && <>
            <label className="block text-xs text-muted">Minimum value (optional)
              <input value={draft.minValue} onChange={(event) => { setThresholdError(""); setDraft({ ...draft, minValue: event.target.value }); }} aria-invalid={!!thresholdError}
                aria-describedby={thresholdError ? `${thresholdId} ${thresholdId}-error` : thresholdId} inputMode="decimal" className={`mt-1 w-full ${inputClass}`} />
            </label>
            <p id={thresholdId} className="text-xs text-muted">{VALUE_HINT[draft.type] ?? "Matches alerts with a recorded value at or above this threshold. Leave blank for all alerts of this type."}</p>
            {thresholdError && <p role="alert" id={`${thresholdId}-error`} className="text-xs text-danger">{thresholdError}</p>}
            </>}
            <input aria-label="Team, player or keyword" value={draft.query} onChange={(event) => setDraft({ ...draft, query: event.target.value })} placeholder="Team, player or keyword (optional)" maxLength={60} className={inputClass} />
            <label className="flex items-center gap-2 text-[11px] text-muted"><input type="checkbox" checked={draft.allSports} onChange={(event) => setDraft({ ...draft, allSports: event.target.checked })} className="accent-checked" />All sports (otherwise {sport.toUpperCase()} only)</label>
            {error && <p role="alert" className="text-xs text-danger">{error}</p>}
            <button type="submit" aria-busy={saving} aria-disabled={saving} className="rounded-lg bg-accent-solid px-4 py-2 text-xs font-bold text-on-accent aria-disabled:opacity-60">{saving ? "Creating…" : "Create alert"}</button>
          </form>
        </Panel>
        <Panel title="Your alert rules" flush>
          {!rules.length ? <EmptyState>No custom alerts yet.</EmptyState> : (
            <ul className="divide-y divide-line">
              {rules.map((rule) => (
                <li key={rule.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0">
                    <p className="wrap-anywhere text-xs font-semibold text-foreground">{rule.name}</p>
                    <p className="mt-0.5 wrap-anywhere text-[10px] text-muted">{ALERT_LABELS[rule.type]} · {rule.sport?.toUpperCase() ?? "All sports"}{rule.market ? ` · ${markets.find((market) => market.key === rule.market)?.label ?? rule.market}` : ""}{rule.book ? ` · ${books.find((book) => book.key === rule.book)?.name ?? rule.book}` : ""}{rule.query ? ` · “${rule.query}”` : ""}{rule.minValue !== null ? ` · ≥ ${PERCENT_TYPES.has(rule.type) ? `${(rule.minValue * 100).toFixed(1)}%` : rule.minValue}` : ""}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button type="button" role="switch" aria-checked={rule.active} aria-label={rule.name} onClick={() => onToggle(rule)} className={`h-6 w-10 rounded-full border p-0.5 ${rule.active ? "border-accent bg-accent" : "border-control bg-surface-muted"}`}><span className={`block size-[18px] rounded-full forced-colors:bg-[ButtonText] ${rule.active ? "translate-x-4 bg-panel rtl:-translate-x-4" : "bg-foreground"}`} /></button>
                    <button type="button" onClick={() => onDelete(rule)} aria-label={`Delete ${rule.name}`} className="rounded-md p-1.5 text-muted hover:text-danger"><Trash2 size={13} /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
