import type { Selection } from "../services/oddsAggregator.service";
import { duplicateIds } from "../services/signals/signalValidator";

/**
 * Signal Validation agent: audits a live board as served by the API. Every badge on the board must
 * carry a passing validation; anything else is a defect. Rejected candidates are summarised by reason
 * so tuning decisions rest on data.
 */

export type AuditSelection = Pick<Selection, "id" | "label" | "sport" | "market" | "tier" | "ev" | "signals" | "validation" | "best" | "updatedAt">;

export interface AuditDefect { id: string; label: string; problem: string }

export interface BoardAudit {
  sport: string;
  selections: number;
  evBadges: number;
  steamBadges: number;
  evCandidates: number;
  evRejected: number;
  steamCandidates: number;
  steamRejected: number;
  rejectionReasons: Record<string, number>;
  steamStatuses: Record<string, number>;
  defects: Array<AuditDefect>;
  ok: boolean;
}

const bump = (counts: Record<string, number>, key: string) => { counts[key] = (counts[key] ?? 0) + 1; };

export function auditBoard(sport: string, selections: Array<AuditSelection>): BoardAudit {
  const rejectionReasons: Record<string, number> = {};
  const steamStatuses: Record<string, number> = {};
  const defects: Array<AuditDefect> = [];
  let evBadges = 0;
  let steamBadges = 0;
  let evCandidates = 0;
  let evRejected = 0;
  let steamCandidates = 0;
  let steamRejected = 0;

  for (const id of duplicateIds(selections)) {
    defects.push({ id, label: selections.find((item) => item.id === id)?.label ?? id, problem: "Duplicate selection on the board" });
  }

  for (const selection of selections) {
    const ev = selection.validation?.ev ?? null;
    const steam = selection.validation?.steam ?? null;
    if (selection.signals.steamAssessment) { bump(steamStatuses, selection.signals.steamAssessment.status); }

    if (ev) {
      evCandidates += 1;
      if (!ev.valid) { evRejected += 1; for (const reason of ev.rejectedBy) { bump(rejectionReasons, `ev:${reason}`); } }
    }
    if (steam) {
      steamCandidates += 1;
      if (!steam.valid) { steamRejected += 1; for (const reason of steam.rejectedBy) { bump(rejectionReasons, `steam:${reason}`); } }
    }

    if (selection.tier) {
      evBadges += 1;
      if (!ev?.valid) { defects.push({ id: selection.id, label: selection.label, problem: "Positive EV badge without a passing validation" }); }
      if (selection.ev === null || selection.ev <= 0) { defects.push({ id: selection.id, label: selection.label, problem: `Positive EV badge with EV ${selection.ev}` }); }
    }
    if (selection.signals.steam) {
      steamBadges += 1;
      if (!steam?.valid) { defects.push({ id: selection.id, label: selection.label, problem: "Steam badge without a passing validation" }); }
      if (selection.signals.steamAssessment?.status !== "steam") {
        defects.push({ id: selection.id, label: selection.label, problem: `Steam badge but classifier says ${selection.signals.steamAssessment?.status ?? "nothing"}` });
      }
    }
  }

  return {
    sport, selections: selections.length, evBadges, steamBadges, evCandidates, evRejected, steamCandidates, steamRejected,
    rejectionReasons, steamStatuses, defects, ok: defects.length === 0,
  };
}

export function formatAudit(audit: BoardAudit): string {
  const lines = [
    `Signal audit · ${audit.sport.toUpperCase()} · ${audit.selections} selections`,
    `  Positive EV: ${audit.evBadges} badges shown, ${audit.evRejected}/${audit.evCandidates} candidates rejected`,
    `  Steam:       ${audit.steamBadges} badges shown, ${audit.steamRejected}/${audit.steamCandidates} candidates rejected`,
  ];
  const statuses = Object.entries(audit.steamStatuses).sort((a, b) => b[1] - a[1]);
  if (statuses.length) { lines.push(`  Movement classes: ${statuses.map(([status, count]) => `${status} ${count}`).join(", ")}`); }
  const reasons = Object.entries(audit.rejectionReasons).sort((a, b) => b[1] - a[1]);
  if (reasons.length) { lines.push(`  Rejections: ${reasons.map(([reason, count]) => `${reason} ${count}`).join(", ")}`); }
  lines.push(audit.ok ? "  Defects: none" : `  DEFECTS (${audit.defects.length}):`);
  for (const defect of audit.defects.slice(0, 25)) { lines.push(`    - ${defect.label}: ${defect.problem}`); }
  return lines.join("\n");
}
