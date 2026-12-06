import { useQuery } from "@tanstack/react-query";
import { Modal, ModalCloseButton } from "../Modal";
import { api } from "../../lib/api";
import type { InjuryRow } from "../../lib/injuryTypes";
import type { League } from "../../lib/statsTypes";
import { Avatar, EmptyState, LoadingBlock, Panel } from "../stats/StatsUi";
import { QueryError } from "../QueryError";
import { ImpactBreakdown, LineImpactCard } from "./InjuryImpactPanel";
import { shortDate, StatusPill } from "./injuryUi";

const PRACTICE_TONE = { Full: "text-accent", Limited: "text-warning", "Did not practice": "text-danger" } as const;

/** Full injury details, timeline, news, practice participation, workload notes and betting impact for one player. */
export function PlayerInjuryProfile({ league, row, onClose }: { league: League; row: InjuryRow; onClose: () => void }) {
  const query = useQuery({ queryKey: ["injury-player", league, row.athleteId], queryFn: () => api.injuryPlayer(league, row.athleteId) });
  const data = query.data;
  const injury = data?.injury ?? row;
  const facts: Array<[string, string]> = [
    ["Status", injury.status === "Active" ? "Returning (listed active)" : injury.status],
    ["Type of injury", [injury.injuryType, injury.detail && injury.detail !== injury.injuryType ? injury.detail : null].filter(Boolean).join(" · ") || "Undisclosed"],
    ["Body part", [injury.side, injury.location].filter(Boolean).join(" ") || "—"],
    ["Date injured", data?.dateInjured ? `${shortDate(data.dateInjured)} (first reported)` : shortDate(injury.firstReportedAt)],
    ["Expected return", injury.returnDate ? shortDate(injury.returnDate) : "TBD"],
    ["Last updated", new Date(injury.reportedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })],
  ];
  return (
    <Modal aria-label={`${row.name} injury details`} onClose={onClose} className="modal-drawer w-full sm:w-[min(100%,860px)] border-s border-line bg-canvas p-4 sm:p-6">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar src={row.headshot} name={row.name} size={56} />
          <div>
            <p className="mb-1 text-[10px] font-bold tracking-[0.17em] text-accent">INJURY REPORT</p>
            <h3 className="font-display text-lg font-bold wrap-anywhere">{row.name}</h3>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted">{row.teamName} · {row.positionName || row.position} <StatusPill status={injury.status} /></p>
          </div>
        </div>
        <ModalCloseButton onClose={onClose} />
      </div>
      <div className="space-y-4">
        <Panel title="Injury details">
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
            {facts.map(([label, value]) => <div key={label}><p className="text-[9px] uppercase tracking-wider text-muted">{label}</p><p className="mt-0.5 text-xs font-semibold text-foreground">{value}</p></div>)}
          </div>
          {(injury.shortComment || injury.longComment) && (
            <div className="mt-4 space-y-1.5 rounded-xl bg-surface-inset p-3 text-[11px] leading-relaxed">
              {injury.shortComment && <p className="font-semibold text-foreground">{injury.shortComment}</p>}
              {injury.longComment && injury.longComment !== injury.shortComment && <p className="text-secondary">{injury.longComment}</p>}
              <p className="text-[10px] text-muted">Source: {injury.source}</p>
            </div>
          )}
        </Panel>
        <Panel title="Betting impact"><ImpactBreakdown impact={injury.impact} status={injury.status} /></Panel>
        {query.isPending ? <LoadingBlock label="Loading history and news…" /> : query.isError && !data ? <QueryError message="Couldn’t load additional injury details." onRetry={() => void query.refetch()} /> : data ? (
          <>
            <Panel title="Odds impact" subtitle="Spread on this team's next game, before vs. now"><LineImpactCard line={data.line} /></Panel>
            <div className="grid gap-4 lg:grid-cols-2">
              <Panel title="Practice participation">
                {data.practice.length ? <ul className="space-y-2">{data.practice.map((note) => <li key={note.note} className="text-[11px] leading-relaxed"><span className={`mr-1.5 font-bold ${PRACTICE_TONE[note.level]}`}>{note.level}</span><span className="text-secondary">{note.note}</span></li>)}</ul>
                  : <EmptyState>No practice report in the latest notes{league === "nfl" ? "" : " (practice reports are mainly an NFL feature)"}.</EmptyState>}
              </Panel>
              <Panel title="Workload restrictions">
                {data.workload.length ? <ul className="space-y-2">{data.workload.map((note) => <li key={note} className="text-[11px] leading-relaxed text-secondary">{note}</li>)}</ul> : <EmptyState>No minutes, snap or pitch-count limits mentioned.</EmptyState>}
              </Panel>
            </div>
            <Panel title="Recent news">
              {data.news.length ? <ul className="space-y-3">{data.news.map((item) => <li key={`${item.headline}-${item.published}`}><p className="text-xs font-semibold text-foreground">{item.headline}</p>{item.story && <p className="mt-0.5 text-[11px] leading-relaxed text-secondary">{item.story}</p>}<p className="mt-0.5 text-[10px] text-muted">{item.source}{item.published ? ` · ${shortDate(item.published)}` : ""}</p></li>)}</ul> : <EmptyState>No recent news for this player.</EmptyState>}
            </Panel>
            <Panel title="Injury history" subtitle={data.historyNote}>
              {data.pastInjuries.length > 0 && <div className="mb-3 flex flex-wrap gap-1.5">{data.pastInjuries.map((past) => <span key={past.injury} className="rounded-md border border-line px-2 py-1 text-[10px] text-secondary">{past.injury} · {shortDate(past.firstSeen)}–{shortDate(past.lastSeen)}</span>)}</div>}
              {data.timeline.length ? (
                <ol className="space-y-2 border-l border-line pl-4">
                  {data.timeline.map((item) => (
                    <li key={`${item.recordedAt}-${item.status}`} className="text-[11px]">
                      <p className="font-semibold text-foreground">{item.previousStatus ? `${item.previousStatus} → ` : ""}{item.status}{item.injury ? ` · ${item.injury}` : ""} <span className="font-normal text-muted">{shortDate(item.recordedAt)}</span></p>
                      {item.comment && <p className="mt-0.5 leading-relaxed text-muted">{item.comment}</p>}
                    </li>
                  ))}
                </ol>
              ) : <EmptyState>No earlier status changes recorded yet.</EmptyState>}
            </Panel>
          </>
        ) : null}
      </div>
    </Modal>
  );
}
