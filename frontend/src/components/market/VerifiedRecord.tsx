import type { VerifiedPerformance } from "../../lib/marketTypes";
import { signedPct } from "../../lib/oddsFormat";
import { ScrollTable } from "../ScrollTable";
import { ratio, units } from "../social/socialUi";

/** Verified results by access type, always with the sample size. Self-reported results are kept apart. */
export function VerifiedRecord({ performance }: { performance: VerifiedPerformance }) {
  const rows = [["All verified", performance.all], ["Free", performance.free], ["Premium", performance.premium]] as const;
  const { selfReported } = performance;
  const reported = selfReported.wins + selfReported.losses + selfReported.pushes;
  return <div>
    <ScrollTable label="Verified record"><table className="w-full min-w-[460px] text-xs tabular-nums"><thead><tr className="text-right text-[10px] tracking-wider text-muted"><th className="py-2 text-left">PICKS</th><th>SETTLED</th><th>W-L-P</th><th>UNITS</th><th>ROI</th><th>WIN %</th><th>AVG CLV</th></tr></thead><tbody>
      {rows.map(([label, line]) => <tr key={label} className="border-t border-line text-right"><td className="py-2.5 text-left font-semibold">{label}</td><td>{line.sample}</td><td>{line.wins}-{line.losses}-{line.pushes}</td><td>{units(line.units)}</td><td>{ratio(line.roi)}</td><td>{ratio(line.winRate)}</td><td>{line.avgClvPct === null ? "—" : signedPct(line.avgClvPct / 100)}</td></tr>)}
    </tbody></table></ScrollTable>
    <p className="mt-2 text-[11px] leading-relaxed text-muted">{performance.all.sample < 20 ? "A small sample: treat these numbers as noise for now. " : ""}Verified picks were published before the start and graded from the final score. Hidden picks still count.{reported > 0 && ` Not included: ${reported} self-reported result${reported === 1 ? "" : "s"} (${selfReported.wins}-${selfReported.losses}-${selfReported.pushes}).`}</p>
  </div>;
}
