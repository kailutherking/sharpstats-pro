import { ScrollTable } from "../ScrollTable";
import type { InjuryRow } from "../../lib/injuryTypes";
import { Avatar, EmptyState, thClass } from "../stats/StatsUi";
import { shortDate, StatusPill, TierBadge, updatedAgo } from "./injuryUi";

/** Player, team, position, injury, status, expected return, last updated, source and impact. */
export function InjuryTable({ rows, onPlayer }: { rows: Array<InjuryRow>; onPlayer: (row: InjuryRow) => void }) {
  if (!rows.length) { return <EmptyState>No injuries match these filters.</EmptyState>; }
  return (
    <ScrollTable label="Player injury table">
      <table className="w-full min-w-[920px] text-xs">
        <thead>
          <tr className={`${thClass} border-b border-line text-start`}>
            <th scope="col" className="px-4 py-3 text-start">PLAYER</th><th scope="col" className="px-3 py-3 text-start">TEAM</th><th scope="col" className="px-3 py-3 text-start">POS</th><th scope="col" className="px-3 py-3 text-start">INJURY</th><th scope="col" className="px-3 py-3 text-start">STATUS</th>
            <th scope="col" className="px-3 py-3 text-start">EXPECTED RETURN</th><th scope="col" className="px-3 py-3 text-start">IMPACT</th><th scope="col" className="px-3 py-3 text-start">LAST UPDATED</th><th scope="col" className="px-3 py-3 text-start">SOURCE</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.teamId}-${row.athleteId}`} onClick={() => onPlayer(row)} className="cursor-pointer border-b border-line/60 last:border-0 hover:bg-surface-hover">
              <td className="px-4 py-2.5">
                <div className="flex items-center gap-2.5">
                  <Avatar src={row.headshot} name={row.name} size={30} />
                  <div className="min-w-0">
                    <button type="button" className="wrap-anywhere text-start font-semibold text-foreground underline underline-offset-2 hover:text-accent" onClick={(event) => { event.stopPropagation(); onPlayer(row); }}>{row.name}</button>
                    <p className="max-w-[260px] wrap-anywhere text-[10px] text-muted">{row.shortComment}</p>
                  </div>
                </div>
              </td>
              <td className="px-3 py-2.5"><span className="flex items-center gap-1.5"><Avatar src={row.teamLogo} name={row.teamAbbr} size={18} square /><span className="text-secondary">{row.teamAbbr}</span></span></td>
              <td className="px-3 py-2.5 text-secondary">{row.position || "—"}</td>
              <td className="px-3 py-2.5 text-secondary">{row.injury}</td>
              <td className="px-3 py-2.5"><StatusPill status={row.status} /></td>
              <td className="px-3 py-2.5 tabular-nums text-secondary">{row.returnDate ? shortDate(row.returnDate) : row.status === "Active" ? "Cleared" : "TBD"}</td>
              <td className="px-3 py-2.5"><TierBadge tier={row.impact.tier} score={row.impact.importance} /></td>
              <td className="px-3 py-2.5 text-muted" title={new Date(row.reportedAt).toLocaleString()}>{updatedAgo(row.reportedAt)}</td>
              <td className="px-3 py-2.5 text-muted">{row.source}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollTable>
  );
}
