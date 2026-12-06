import { useRefreshInterval } from "../../lib/autoRefresh";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ReceiptText, Trash2 } from "lucide-react";
import { api } from "../../lib/api";
import { useBetSlip } from "../../lib/betSlipStore";
import { american } from "../../lib/oddsFormat";
import { ConfirmAction } from "../ConfirmAction";
import { Modal, ModalCloseButton } from "../Modal";
import { QueryError } from "../QueryError";
import type { SlipLeg, SlipQuote, SlipRequest } from "../../lib/simTypes";

const usd = (value: number) => `${value < 0 ? "-" : ""}$${Math.abs(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** Plain-language risk level from the share of the bankroll at stake. */
export function riskLevel(stake: number, bankroll: number): { label: string; tone: string } {
  const pct = bankroll > 0 ? stake / bankroll * 100 : 100;
  if (pct <= 2) { return { label: "Low", tone: "text-accent" }; }
  if (pct <= 5) { return { label: "Moderate", tone: "text-info" }; }
  if (pct <= 10) { return { label: "High", tone: "text-warning" }; }
  return { label: "Very high", tone: "text-danger" };
}
const stakeOf = (text: string) => { const value = Number(text); return Number.isFinite(value) && value > 0 ? value : undefined; };

function toRequest(legs: Array<SlipLeg>, mode: "single" | "parlay", parlayStake: string): SlipRequest {
  return {
    mode,
    stake: mode === "parlay" ? stakeOf(parlayStake) : undefined,
    legs: legs.map((leg) => leg.kind === "future"
      ? { kind: "future" as const, marketId: leg.marketId ?? "", outcome: leg.outcome ?? "", american: leg.american, stake: mode === "single" ? stakeOf(leg.stake) : undefined }
      : { kind: "market" as const, sport: leg.sport, gameId: leg.gameId ?? "", selectionId: leg.selectionId ?? "", book: leg.book, american: leg.american, stake: mode === "single" ? stakeOf(leg.stake) : undefined }),
  };
}

/** Queries that change when a simulated wager is placed, cancelled or graded. */
export const SIM_QUERY_KEYS = ["summary", "performance", "bets", "open-bets", "sim-bets", "sim-analytics", "bankroll-history", "rewards"];

/** Floating bet slip for simulated wagers. Stakes come out of the simulated bankroll; no real money is involved. */
export function BetSlip() {
  const { legs, mode, parlayStake, open, remove, setStake, setPrices, setParlayStake, setMode, setOpen, clear } = useBetSlip();
  const queryClient = useQueryClient();
  const [placed, setPlaced] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const heading = useRef<HTMLParagraphElement>(null);
  const placing = useRef(false);
  const [reviewedQuote, setReviewedQuote] = useState<SlipQuote | null>(null);
  const balance = useQuery({ queryKey: ["open-bets"], queryFn: api.openBets, enabled: open, staleTime: 15_000 });
  const effectiveMode = legs.length < 2 ? "single" : mode;
  const request = useMemo(() => toRequest(legs, effectiveMode, parlayStake), [legs, effectiveMode, parlayStake]);
  // Typing a stake should not fire a request per keystroke.
  const [debounced, setDebounced] = useState(request);
  useEffect(() => { const timer = setTimeout(() => setDebounced(request), 400); return () => clearTimeout(timer); }, [request]);
  // Closing or editing the slip requires a new review.
  useEffect(() => { setReviewedQuote(null); setError(""); }, [open, request]);
  const quoteQuery = useQuery({
    queryKey: ["slip-quote", debounced],
    queryFn: () => api.quoteSlip(debounced),
    enabled: open && request === debounced && debounced.legs.length > 0,
    refetchInterval: useRefreshInterval(30_000),
    retry: false,
  });
  const currentRequest = request === debounced;
  const quote = open && legs.length && currentRequest && quoteQuery.isSuccess ? quoteQuery.data : undefined;
  const quoteError = open && legs.length > 0 && currentRequest && quoteQuery.isError;
  const confirming = Boolean(quote && reviewedQuote === quote);
  const updating = legs.length > 0 && (!currentRequest || quoteQuery.isFetching);
  const pricedLegs = quote?.wagers.flatMap((wager) => wager.legs) ?? [];
  const changed = pricedLegs.filter((leg) => leg.changed);

  const place = useMutation({
    mutationFn: (slip: SlipRequest) => api.placeSlip(slip),
    onSuccess: (result) => {
      setPlaced(`${result.wagerIds.length === 1 ? "Wager" : `${result.wagerIds.length} wagers`} placed · ${usd(result.quote.totalStake)} staked to win ${usd(result.quote.totalPayout - result.quote.totalStake)}. ${usd(result.bankroll.available)} available.`);
      setError("");
      setReviewedQuote(null);
      clear();
      requestAnimationFrame(() => heading.current?.focus());
      for (const key of SIM_QUERY_KEYS) { void queryClient.invalidateQueries({ queryKey: [key] }); }
    },
    onSettled: () => { placing.current = false; },
    onError: (issue) => { setReviewedQuote(null); setError(issue instanceof Error ? issue.message : "Couldn’t place the bet. Try again."); void quoteQuery.refetch(); },
  });

  function acceptPrices() {
    if (!quote || updating || place.isPending) { return; }
    setPrices(pricedLegs.map((leg) => ({ key: legs[leg.index]?.key ?? "", american: leg.american })));
    setError("");
  }

  const bankroll = quote?.bankroll ?? balance.data?.bankroll;
  const risk = quote ? riskLevel(quote.totalStake, quote.bankroll.currentBankroll) : null;
  const ready = Boolean(quote && !quote.problems.length && !changed.length && !updating && quote.totalStake > 0);
  const closeSlip = () => { if (!placing.current) { setOpen(false); } };
  const count = legs.length;
  const action = effectiveMode === "parlay" ? "parlay" : count === 1 ? "bet" : "bets";
  const actionLabel = place.isPending ? "Placing…" : updating ? "Updating quote…" : quoteError ? "Quote unavailable"
    : !quote || quote.totalStake <= 0 ? "Enter a stake"
      : confirming ? `Confirm ${action} · ${usd(quote.totalStake)}` : `Place ${action} · ${usd(quote.totalStake)}`;
  return <>
    <button type="button" onClick={() => { setOpen(true); setPlaced(null); }} aria-label={`Open bet slip (${count} selection${count === 1 ? "" : "s"})`}
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] end-4 z-30 flex items-center gap-2 rounded-full border border-accent-border bg-accent-subtle px-4 py-3 text-xs font-bold text-accent shadow-2xl hover:bg-accent-selected lg:bottom-6 lg:end-6">
      <ReceiptText size={16} absoluteStrokeWidth strokeWidth={2.5} />Bet slip{count > 0 && <span className="rounded-full bg-accent-solid px-1.5 py-0.5 text-[10px] text-on-accent">{count}</span>}
    </button>
    {open && <Modal onClose={closeSlip} aria-label="Bet slip" className="modal-drawer w-full max-w-[420px] border-s border-line bg-surface-raised text-foreground shadow-2xl">
      <div className="flex h-full flex-col overflow-y-auto overscroll-contain">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div><p ref={heading} tabIndex={-1} className="text-sm font-semibold">Bet slip</p><p className="mt-0.5 text-[10px] font-bold tracking-wider text-warning">RESEARCH BANKROLL · NO REAL MONEY</p></div>
          <ModalCloseButton onClose={closeSlip} label="Close bet slip" disabled={place.isPending} />
        </div>
        {bankroll && <div className="grid grid-cols-2 border-b border-line text-xs">
          <div className="border-e border-line px-5 py-3"><p className="text-[10px] text-muted">Current bankroll</p><p className="mt-0.5 font-display text-base font-bold tabular-nums">{usd(bankroll.currentBankroll)}</p></div>
          <div className="px-5 py-3"><p className="text-[10px] text-muted">Available funds</p><p className="mt-0.5 font-display text-base font-bold tabular-nums text-accent">{usd(bankroll.available)}</p></div>
        </div>}
        <div className="min-h-32 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          <div role="status">{placed && <div className="mb-4 flex gap-2 rounded-xl border border-accent-border bg-accent-subtle p-3 text-xs text-secondary"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-accent" /><span>{placed} Follow it under Make A Bet → Pending bets.</span></div>}</div>
          {!count && !placed && <p className="rounded-xl border border-dashed border-line p-6 text-center text-xs leading-relaxed text-muted">Your slip is empty. On Make A Bet or the Odds screen, tap a price to add a selection, then set a stake here.</p>}
          {count > 0 && <>
            <div className="mb-4 grid grid-cols-2 gap-1 rounded-[11px] border border-line bg-surface-sunken p-1 text-xs">
              {(["single", "parlay"] as const).map((value) => <button key={value} type="button" disabled={place.isPending || (value === "parlay" && count < 2)} onClick={() => setMode(value)} aria-pressed={effectiveMode === value}
                className={`rounded-md py-2 font-semibold disabled:opacity-40 ${effectiveMode === value ? "bg-accent-selected text-accent underline underline-offset-2" : "text-muted hover:text-foreground"}`}>{value === "single" ? `Singles (${count})` : quote?.slipType === "sgp" && effectiveMode === "parlay" ? "Same game parlay" : "Parlay"}</button>)}
            </div>
            <ul className="space-y-2">{legs.map((leg, index) => {
              const priced = pricedLegs.find((item) => item.index === index);
              const wager = effectiveMode === "single" ? quote?.wagers[index] : undefined;
              return <li key={leg.key} className="rounded-xl border border-line bg-surface-inset p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><p className="text-xs leading-normal font-semibold wrap-anywhere">{leg.label}</p><p className="mt-1 text-xs wrap-anywhere text-muted">{leg.event}</p><p className="mt-0.5 text-[10px] text-muted">{leg.bookName}{priced?.live ? " · live price" : ""}</p></div>
                  <div className="flex shrink-0 items-center gap-2"><span className="font-display text-sm font-bold tabular-nums">{american(leg.american)}</span><button type="button" onClick={() => remove(leg.key)} disabled={place.isPending} aria-label={`Remove ${leg.label}`} className="grid size-8 place-items-center rounded-md text-muted hover:bg-surface-hover hover:text-danger"><Trash2 size={13} /></button></div>
                </div>
                {priced?.changed && <p className="mt-2 text-[10px] text-warning">Price moved to {american(priced.american)}.</p>}
                {effectiveMode === "single" && <div className="mt-3 flex flex-wrap items-center gap-2">
                  <label className="flex min-w-40 flex-1 items-center gap-2 rounded-lg border border-control bg-surface-sunken px-3 py-2 text-xs text-muted focus-within:border-focus"><span className="whitespace-nowrap">Stake $</span><input disabled={place.isPending} inputMode="decimal" value={leg.stake} onChange={(event) => setStake(leg.key, event.target.value)} placeholder="0.00" aria-label={`Stake for ${leg.label}`} className="min-w-0 w-full bg-transparent text-end text-sm tabular-nums text-foreground outline-hidden" /></label>
                  <div className="w-[104px] text-right text-[10px] text-muted">To win<p className="text-sm font-semibold tabular-nums text-foreground">{wager && wager.stake > 0 ? usd(wager.profit) : "—"}</p></div>
                </div>}
              </li>;
            })}</ul>
            {effectiveMode === "parlay" && <label className="mt-3 flex items-center gap-2 rounded-lg border border-control bg-surface-sunken px-3 py-2.5 text-xs text-muted focus-within:border-focus"><span className="whitespace-nowrap">Parlay stake $</span><input disabled={place.isPending} inputMode="decimal" value={parlayStake} onChange={(event) => setParlayStake(event.target.value)} placeholder="0.00" aria-label="Parlay stake" className="min-w-0 w-full bg-transparent text-end text-sm tabular-nums text-foreground outline-hidden" /></label>}
            {quote && <div className="mt-4 space-y-2 rounded-xl border border-line bg-surface-inset p-4 text-xs">
              {effectiveMode === "parlay" && quote.wagers[0] && <Row label={`${quote.wagers[0].legs.length}-leg odds`} value={american(quote.wagers[0].american)} />}
              <Row label="Wager" value={usd(quote.totalStake)} />
              <Row label="Potential profit" value={quote.totalStake > 0 ? `+${usd(quote.totalPayout - quote.totalStake)}` : "—"} />
              <Row label="Potential payout" value={usd(quote.totalPayout)} strong />
              {risk && quote.totalStake > 0 && <div className="flex items-center justify-between gap-3"><span className="text-muted">Risk level</span><span className={`font-semibold ${risk.tone}`}>{risk.label}</span></div>}
              <Row label="Bankroll at risk" value={`${(quote.bankroll.currentBankroll > 0 ? quote.totalStake / quote.bankroll.currentBankroll * 100 : 0).toFixed(1)}% of bankroll · ${(quote.totalStake / quote.bankroll.unitSize).toFixed(2)}u`} />
              {quote.wagers.length === 1 && quote.wagers[0].evPct !== null && <Row label="Expected value" value={`${quote.wagers[0].evPct >= 0 ? "+" : ""}${quote.wagers[0].evPct.toFixed(1)}% vs no-vig price`} />}
              <Row label="Available bankroll" value={`${usd(quote.bankroll.available)} → ${usd(Math.max(0, quote.availableAfter))}`} />
              {quote.notes.map((note) => <p key={note} className="pt-1 text-[10px] leading-relaxed text-muted">{note}</p>)}
            </div>}
            {changed.length > 0 && <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-warning-border bg-warning-subtle p-3 text-xs text-warning"><span>Odds changed on {changed.length} selection{changed.length === 1 ? "" : "s"}.</span><button type="button" onClick={acceptPrices} disabled={updating || place.isPending} className="rounded-md border border-warning-border px-2.5 py-1.5 font-semibold hover:bg-warning-subtle">Accept new odds</button></div>}
            {quoteError && <div className="mt-3"><QueryError message="Couldn’t get current odds for this slip." onRetry={() => void quoteQuery.refetch()} /></div>}
            {[...(quote?.problems ?? []), error].filter((text, index, all) => text && all.indexOf(text) === index && !(text.startsWith("Enter a stake") && !quote?.totalStake)).map((text) => <p key={text} role="alert" className="mt-3 rounded-lg border border-danger-border bg-danger-subtle px-3 py-2 text-xs text-danger">{text}</p>)}
          </>}
        </div>
        {count > 0 && <div className="border-t border-line px-5 py-4">
          {confirming && quote && <p className="mb-2 text-center text-xs text-muted">Stake {usd(quote.totalStake)} from your Research Bankroll. Potential payout if {action === "bets" ? "all bets win" : "it wins"}: {usd(quote.totalPayout)}.</p>}
          <button type="button" aria-busy={place.isPending || updating} aria-disabled={!ready || place.isPending} onClick={() => {
            if (!ready || !quote || placing.current) { return; }
            if (!confirming) { setReviewedQuote(quote); return; }
            placing.current = true;
            place.mutate(request);
          }} className="w-full rounded-xl bg-accent-solid py-3 text-sm font-bold text-on-accent aria-disabled:opacity-50">{actionLabel}</button>
          {confirming && <button type="button" onClick={() => setReviewedQuote(null)} disabled={place.isPending} className="mt-2 w-full py-1.5 text-xs text-muted hover:text-foreground">Back</button>}
          <button type="button" onClick={() => setConfirmClear(true)} disabled={place.isPending} className="mt-2 w-full py-1.5 text-xs text-muted hover:text-foreground">Clear slip</button>
        </div>}
      </div>
    </Modal>}
    {open && confirmClear && <ConfirmAction title="Clear this bet slip?" confirmLabel="Clear slip" onClose={() => setConfirmClear(false)}
      onConfirm={() => {
        clear();
        setConfirmClear(false);
        requestAnimationFrame(() => heading.current?.focus());
      }}>
      <p>This removes all selections and stakes from the slip. It won’t affect bets you’ve placed.</p>
    </ConfirmAction>}
  </>;
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <div className="flex items-center justify-between gap-3"><span className="text-muted">{label}</span><span className={`text-end tabular-nums ${strong ? "font-display text-base font-bold text-accent" : "font-semibold"}`}>{value}</span></div>;
}
