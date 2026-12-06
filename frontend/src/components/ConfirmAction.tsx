import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Modal } from "./Modal";

export function ConfirmAction({ title, children, confirmLabel, cancelLabel = "Cancel", onConfirm, onClose }: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}) {
  const titleId = useId();
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const cancel = () => { if (!running.current) { onClose(); } };
  async function confirm() {
    if (running.current) { return; }
    running.current = true;
    setBusy(true);
    setFailed(false);
    try { await onConfirm(); }
    catch { setFailed(true); }
    finally {
      running.current = false;
      setBusy(false);
    }
  }
  return <Modal aria-labelledby={titleId} className="w-full max-w-sm rounded-2xl border border-line bg-panel p-5" onClose={cancel}>
    <h3 id={titleId} className="break-words font-display text-lg font-bold">{title}</h3>
    <div className="mt-2 text-sm leading-relaxed text-muted">{children}</div>
    {failed && <p role="alert" className="mt-2 text-sm text-danger">Couldn’t complete this action. Try again.</p>}
    {busy && <p role="status" className="mt-2 text-sm text-muted">Working…</p>}
    <div className="mt-5 flex flex-wrap justify-end gap-2">
      <button type="button" onClick={cancel} aria-disabled={busy} className="rounded-lg border border-line px-4 py-2 text-sm font-semibold aria-disabled:opacity-70">{cancelLabel}</button>
      <button type="button" onClick={() => void confirm()} aria-disabled={busy} className="rounded-lg border border-danger-border bg-danger-subtle px-4 py-2 text-sm font-semibold text-danger aria-disabled:opacity-70">{confirmLabel}</button>
    </div>
  </Modal>;
}
