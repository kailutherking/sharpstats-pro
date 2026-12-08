import { useId, useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import { Check, Flame, X } from "lucide-react";
import { Modal, ModalCloseButton } from "../Modal";
import type { SideSignals, SignalValidation, SteamStatus } from "../../lib/oddsTypes";
import { american, pct, signedPoint, timeAgo } from "../../lib/oddsFormat";

/**
 * Explains a Steam or Positive EV badge: the evidence behind it, the math, and every check the
 * Signal Validation gate ran. Badges become buttons that open this dialog.
 */

export const STEAM_STATUS_LABEL: Record<SteamStatus, string> = {
  steam: "Steam detected",
  possible_steam: "Possible steam",
  market_adjustment: "Market-wide adjustment",
  injury_related: "Injury-related movement",
  price_move: "Confirmed price move",
  unverified: "Unverified movement",
  none: "No recent movement",
};

const CHECK_LABEL = new Map<string, string>([
  ["market_available", "Market available"],
  ["sportsbook_source", "Sportsbook source"],
  ["line_consistency", "Same line"],
  ["odds_format", "Odds format"],
  ["freshness", "Data freshness"],
  ["event_timing", "Event start time"],
  ["player_identity", "Player identity"],
  ["selection_direction", "Selection direction"],
  ["probability", "Probability estimate"],
  ["fair_source", "Fair price source"],
  ["ev_math", "EV calculation"],
  ["ev_threshold", "EV threshold"],
  ["plausibility", "Plausibility"],
  ["steam_evidence", "Steam evidence"],
]);

/** `spread` shows lines signed (+3.5); totals and props show them plain (15.5). */
export interface SteamExplain { title: string; subtitle?: string; signals: SideSignals; validation?: SignalValidation | null; spread?: boolean }

export interface EvExplain {
  title: string;
  subtitle?: string;
  book: string;
  american: number;
  decimal: number;
  fairProbability: number | null;
  fairSource: string | null;
  ev: number | null;
  validation?: SignalValidation | null;
}

function Checks({ validation }: { validation?: SignalValidation | null }) {
  if (!validation) { return <p className="text-xs text-muted">No validation details were returned for this signal.</p>; }
  return (
    <ul className="grid gap-1.5" aria-label="Validation checks">
      {validation.checks.map((check) => (
        <li key={check.check} className="flex items-start gap-2 text-xs">
          {check.pass
            ? <Check size={14} className="mt-0.5 shrink-0 text-accent" aria-label="Passed" />
            : <X size={14} className="mt-0.5 shrink-0 text-danger" aria-label="Failed" />}
          <span><span className="font-semibold text-foreground">{CHECK_LABEL.get(check.check) ?? check.check}</span> <span className="text-muted">{check.detail}</span></span>
        </li>
      ))}
    </ul>
  );
}

function Dialog({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode }) {
  const titleId = useId();
  return (
    <Modal aria-labelledby={titleId} onClose={onClose} className="modal-sheet w-full rounded-t-2xl border border-line bg-panel p-5 sm:w-[min(34rem,calc(100%-2rem))] sm:rounded-2xl">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={titleId} className="break-words font-display text-lg font-bold">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
        <ModalCloseButton onClose={onClose} />
      </div>
      <div className="mt-4 grid gap-4 text-sm">{children}</div>
    </Modal>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return <div><dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</dt><dd className="mt-0.5 font-medium tabular-nums text-foreground">{value}</dd></div>;
}

const linePrice = (value: number, point: number | null, spread: boolean) => `${point === null ? "" : `${spread ? signedPoint(point) : point} `}${american(value)}`;

export function SteamDetails({ explain, onClose }: { explain: SteamExplain; onClose: () => void }) {
  const assessment = explain.signals.steamAssessment;
  return (
    <Dialog title={assessment ? STEAM_STATUS_LABEL[assessment.status] : "Steam"} subtitle={[explain.title, explain.subtitle].filter(Boolean).join(" · ")} onClose={onClose}>
      {assessment ? (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Fact label="Direction" value={assessment.direction === 1 ? "Toward this side" : assessment.direction === -1 ? "Away from this side" : "Mixed"} />
            <Fact label="Books moved" value={`${assessment.books.length}${assessment.opposingBooks.length ? ` (${assessment.opposingBooks.length} against)` : ""}`} />
            <Fact label="Median move" value={assessment.medianCents === null ? "—" : `${assessment.medianCents}¢`} />
            <Fact label="Window" value={`${assessment.windowMinutes} min`} />
          </dl>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <caption className="sr-only">Price moves by sportsbook</caption>
              <thead><tr className="text-left text-[10px] uppercase tracking-wide text-muted"><th className="py-1 pe-3 font-semibold">Book</th><th className="py-1 pe-3 font-semibold">Previous</th><th className="py-1 pe-3 font-semibold">Current</th><th className="py-1 pe-3 font-semibold">Move</th><th className="py-1 font-semibold">When</th></tr></thead>
              <tbody>
                {assessment.moves.map((move) => (
                  <tr key={move.book} className="border-t border-line">
                    <td className="py-1.5 pe-3 font-medium">{move.book}</td>
                    <td className="py-1.5 pe-3 tabular-nums">{linePrice(move.fromAmerican, move.fromPoint, explain.spread === true)}</td>
                    <td className="py-1.5 pe-3 tabular-nums">{linePrice(move.toAmerican, move.toPoint, explain.spread === true)}</td>
                    <td className={`py-1.5 pe-3 tabular-nums ${assessment.books.includes(move.book) ? "text-foreground" : "text-danger"}`}>{move.cents}¢ {move.direction === 1 ? "toward" : "away"}</td>
                    <td className="py-1.5 tabular-nums text-muted"><time dateTime={move.lastAt}>{timeAgo(move.lastAt)}</time>{move.observedGapMinutes !== undefined && <span className="block text-[10px]">{move.observedGapMinutes === null ? "gap unknown" : `seen ${move.observedGapMinutes} min apart`}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {assessment.reasons.length > 0 && <ul className="list-disc ps-5 text-xs text-secondary">{assessment.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>}
        </>
      ) : <p className="text-xs text-muted">No movement evidence was returned for this side.</p>}
      <section aria-label="Validation"><h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Validation</h4><Checks validation={explain.validation} /></section>
      <p className="text-[11px] leading-relaxed text-muted">Line movement shows where prices went, not who bet. SharpStats does not assume a move means sharp money: injury news and game-wide re-pricing are labelled separately, and the Steam badge appears only when several books move the same way, far enough, within the window.</p>
    </Dialog>
  );
}

export function EvDetails({ explain, onClose }: { explain: EvExplain; onClose: () => void }) {
  const p = explain.fairProbability;
  const profit = explain.decimal - 1;
  const ev = p === null ? null : p * profit - (1 - p);
  return (
    <Dialog title="Positive EV" subtitle={[explain.title, explain.subtitle].filter(Boolean).join(" · ")} onClose={onClose}>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Fact label="Price" value={`${american(explain.american)} · ${explain.book}`} />
        <Fact label="Implied" value={pct(1 / explain.decimal)} />
        <Fact label="Fair probability" value={pct(p)} />
        <Fact label="Expected value" value={ev === null ? "—" : `${ev >= 0 ? "+" : ""}${pct(ev, 2)}`} />
      </dl>
      {p !== null && ev !== null && (
        <div className="rounded-lg bg-surface-muted p-3 text-xs">
          <p className="font-semibold text-foreground">EV = P(win) × net profit − P(lose) × stake</p>
          <p className="mt-1 tabular-nums text-secondary">= {pct(p)} × {profit.toFixed(3)} − {pct(1 - p)} × 1 = {ev >= 0 ? "+" : ""}{pct(ev, 2)} per unit staked</p>
          {explain.fairSource && <p className="mt-1 text-muted">Fair probability: {explain.fairSource} (bookmaker margin removed)</p>}
        </div>
      )}
      <section aria-label="Validation"><h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Validation</h4><Checks validation={explain.validation} /></section>
      <p className="text-[11px] leading-relaxed text-muted">Expected value is a long-run average per unit staked, estimated from the no-vig market price. It is not a prediction that this bet wins, and a better price at one book is not +EV unless it beats the fair price.</p>
    </Dialog>
  );
}

/** A badge that opens its explanation. Stops propagation so it works inside clickable rows. */
export function ExplainButton({ label, className, children, render }: { label: string; className: string; children: ReactNode; render: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const toggle = (event: MouseEvent) => { event.stopPropagation(); setOpen(true); };
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={label} title={label} onClick={toggle} className={`${className} cursor-pointer hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1`}>{children}</button>
      {open && <span onClick={(event) => event.stopPropagation()}>{render(() => setOpen(false))}</span>}
    </>
  );
}

export function SteamButton({ explain }: { explain: SteamExplain }) {
  return (
    <ExplainButton label="Steam move: show the evidence" className="inline-flex items-center gap-0.5 rounded-md bg-caution-subtle px-1.5 py-0.5 text-[9px] font-bold text-caution" render={(close) => <SteamDetails explain={explain} onClose={close} />}>
      <Flame size={10} aria-hidden="true" />STEAM
    </ExplainButton>
  );
}
