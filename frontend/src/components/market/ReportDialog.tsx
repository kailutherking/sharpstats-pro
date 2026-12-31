import { useState } from "react";
import type { FormEvent } from "react";
import { api } from "../../lib/api";
import type { ReportInput, ReportReason } from "../../lib/marketTypes";
import { useAction } from "../../lib/useAction";
import { Modal, ModalCloseButton } from "../Modal";
import { inputClass } from "../stats/StatsUi";
import { ActionStatus, labelClass, primaryButton, sheetClass } from "./marketUi";

export const REPORT_REASONS: Array<{ value: ReportReason; label: string }> = [
  { value: "misleading", label: "Guaranteed-win or misleading claims" }, { value: "fraud", label: "Scam or fraud" }, { value: "impersonation", label: "Pretending to be someone else" },
  { value: "harassment", label: "Harassment" }, { value: "spam", label: "Spam" }, { value: "other", label: "Something else" },
];

export function ReportDialog({ target, subject, onClose }: { target: Pick<ReportInput, "targetType" | "targetId">; subject: string; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason>("misleading");
  const [details, setDetails] = useState("");
  const action = useAction();
  function submit(event: FormEvent) {
    event.preventDefault();
    void action.run(async () => { await api.report({ ...target, reason, details: details.trim() }); return "Thanks. A moderator will review it."; });
  }
  return <Modal aria-label={`Report ${subject}`} onClose={onClose} className={sheetClass}>
    <form onSubmit={submit}>
      <div className="flex items-start justify-between gap-3"><h3 className="font-display text-lg font-bold">Report {subject}</h3><ModalCloseButton onClose={onClose} /></div>
      <label className={`${labelClass} mt-4`}>Reason
        <select value={reason} onChange={(event) => { const next = REPORT_REASONS.find((item) => item.value === event.target.value); if (next) { setReason(next.value); } }} className={`${inputClass} mt-1.5 w-full`}>{REPORT_REASONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
      </label>
      <label className={`${labelClass} mt-3`}>Details (optional)<textarea value={details} onChange={(event) => setDetails(event.target.value)} rows={3} maxLength={500} className={`${inputClass} mt-1.5 w-full resize-none`} /></label>
      <ActionStatus action={action} />
      {!action.done && <button type="submit" aria-busy={action.busy} aria-disabled={action.busy} className={`${primaryButton} mt-4 w-full`}>{action.busy ? "Sending…" : "Send report"}</button>}
    </form>
  </Modal>;
}
