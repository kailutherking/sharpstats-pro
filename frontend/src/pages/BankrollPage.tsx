import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, BarChart3, Coins, Wallet } from "lucide-react";
import { useRewards } from "../components/economy/Economy";
import { BankrollLedger } from "../components/sim/SimAnalytics";
import { MetricTile, PageHeading } from "../components/WorkspacePage";
import { api } from "../lib/api";
import { currency } from "../lib/currency";
import type { Summary } from "../lib/types";

export function BankrollPage({ summary, refresh }: { summary: Summary | null; refresh: () => Promise<void> }) {
  const queryClient = useQueryClient();
  const [draftUnit, setDraftUnit] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [savingUnit, setSavingUnit] = useState(false);
  const rewards = useRewards();
  const balance = rewards.data?.bankroll;
  const savedUnit = balance?.unitSize ?? summary?.bankroll.unit_size;
  const unit = draftUnit ?? (savedUnit === undefined ? "" : String(savedUnit));
  const unitAmount = Number(unit);
  const validUnit = Number.isFinite(unitAmount) && unitAmount >= 0.01 && unitAmount <= 1_000_000;
  const canSave = !savingUnit && savedUnit !== undefined && draftUnit !== null && validUnit && Number(savedUnit) !== unitAmount;
  async function save() {
    if (!canSave) { return; }
    setSavingUnit(true);
    setMessage("");
    try {
      const { bankroll } = await api.saveBankroll({ unit_size: unit });
      const { unit_size: saved } = bankroll;
      await Promise.all([
        queryClient.cancelQueries({ queryKey: ["summary"] }),
        queryClient.cancelQueries({ queryKey: ["rewards"] }),
      ]);
      queryClient.setQueryData<Summary>(["summary"], (current) => current && { ...current, bankroll: { ...current.bankroll, unit_size: saved } });
      queryClient.setQueryData<ReturnType<typeof useRewards>["data"]>(["rewards"], (current) => current && {
        ...current, bankroll: { ...current.bankroll, unitSize: Number(saved) },
      });
      setDraftUnit(null);
      setMessage("Unit size saved.");
      void refresh();
    } catch { setMessage("Couldn’t save the unit size. Try again."); }
    finally { setSavingUnit(false); }
  }
  return <section><PageHeading eyebrow="MONEY MANAGEMENT" title="Research Bankroll" subtitle="Track how your research-backed decisions perform: a $500 start, plus research credits and bet results. A virtual balance: no real money is ever at risk." />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricTile label="Current bankroll" value={balance ? currency(balance.currentBankroll) : "—"} icon={<Wallet size={17} />} note={balance ? `${currency(balance.available)} available` : ""} />
      <MetricTile label="Starting bankroll" value={currency(balance?.startingBankroll ?? 500)} icon={<ArrowUpRight size={17} />} note="Every profile starts here" />
      <MetricTile label="Research credits" value={summary ? currency(summary.rewards_earned) : "—"} icon={<Coins size={17} />} note="Earned through research, all time" />
      <MetricTile label="Betting P/L" value={summary ? currency(summary.total_pl) : "—"} icon={<BarChart3 size={17} />} note={balance ? (balance.exposure ? `${currency(balance.exposure)} in open bets` : "No open bets") : undefined} />
    </div>
    <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
      <div className="rounded-2xl border border-line bg-panel p-5">
        <h3 className="text-sm font-semibold">Unit size</h3>
        <p className="mt-1 text-xs text-muted">The amount that counts as one unit in your betting results.</p>
        <label className="mt-5 block text-xs text-muted">Unit size ($)
          <input value={unit} onChange={(event) => setDraftUnit(event.target.value)} disabled={savedUnit === undefined || savingUnit}
            type="number" min="0.01" max="1000000" step="any" aria-invalid={draftUnit !== null && !validUnit}
            aria-describedby="unit-size-hint" className={"mt-2 min-w-0 w-full rounded-lg border border-control bg-surface-sunken px-3 py-2.5 text-sm text-foreground"} />
        </label>
        <p id="unit-size-hint" className="mt-2 text-xs text-muted">Enter an amount from $0.01 to $1,000,000.</p>
        {savedUnit === undefined && <p role="status" className="mt-2 text-xs text-muted">{rewards.isError ? "Saved unit size unavailable." : "Loading saved unit size…"}</p>}
        {balance && validUnit && <p className="mt-2 text-xs text-muted">{(unitAmount / Math.max(balance.currentBankroll, 1) * 100).toFixed(1)}% of your current bankroll</p>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <span role="status" className="text-xs text-muted">{message}</span>
          <button type="button" onClick={() => void save()} aria-busy={savingUnit} aria-disabled={!canSave} className="rounded-lg bg-accent-solid px-4 py-2 text-xs font-bold text-on-accent aria-disabled:opacity-50">{savingUnit ? "Saving…" : "Save unit size"}</button>
        </div>
      </div>
      <div className="rounded-2xl border border-line bg-panel p-5"><h3 className="text-sm font-semibold">How your bankroll moves</h3><ul className="mt-3 space-y-2 text-[11px] leading-relaxed text-muted"><li>• <span className="text-foreground">Research credits</span> add funds as you complete research: live games, injury reports, line movement, price comparisons, team trends and props (see Research).</li><li>• <span className="text-foreground">Placing a bet</span> reserves the stake; it shows as open exposure until graded.</li><li>• <span className="text-foreground">Grading</span> pays winnings (stake plus profit), returns pushes and keeps losses, from final scores.</li><li>• Bets that can&apos;t be graded can be refunded. Results can&apos;t be entered by hand.</li></ul><p className="mt-4 text-[10px] text-muted">Keep single wagers to a small share of the bankroll; Pick analysis suggests Kelly-based sizes.</p></div>
    </div>
    <BankrollLedger />
  </section>;
}
