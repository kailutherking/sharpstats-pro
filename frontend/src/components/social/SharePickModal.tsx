import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Modal, ModalCloseButton } from "../Modal";
import { api } from "../../lib/api";
import type { Bet } from "../../lib/types";
import type { Visibility } from "../../lib/socialTypes";
import { inputClass } from "../stats/StatsUi";

/** Shares a pending simulated bet as a pick. Size is shown in units; dollar stakes stay private. */
export function SharePickModal({ bet, profilePublic, checkingProfile, onRetryProfile, onClose, onShared }: { bet: Bet; profilePublic?: boolean; checkingProfile: boolean; onRetryProfile: () => void; onClose: () => void; onShared: (postId: number, visibility: Visibility) => void }) {
  const composer = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("public");
  const [error, setError] = useState("");
  const [pendingAudience, setPendingAudience] = useState<Visibility | null>(null);
  const busy = pendingAudience !== null;
  const privateOnly = profilePublic !== true;
  const audience = pendingAudience ?? (privateOnly ? "private" : visibility);
  const close = () => { if (!busy) { onClose(); } };
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) { return; }
    setError("");
    setVisibility(audience);
    setPendingAudience(audience);
    try {
      const { post } = await api.sharePick(bet.id, body.trim(), audience);
      onShared(post.id, post.visibility);
      onClose();
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : "Could not share this pick");
    } finally {
      setPendingAudience(null);
    }
  }
  return (
    <Modal aria-label="Share pick" onClose={close} className="modal-sheet w-full sm:w-[min(28rem,calc(100%-2rem))] rounded-t-2xl border border-line bg-panel p-5 sm:rounded-2xl">
      <form onSubmit={(event) => void submit(event)}>
        <div className="flex items-start justify-between gap-3">
          <div><p className="mb-1 text-[10px] font-bold tracking-[0.17em] text-accent">SHARE PICK</p><h3 className="font-display text-lg font-bold">{bet.selection || bet.team_player || bet.event}</h3><p className="mt-0.5 text-[11px] text-muted">{bet.event} · {Number(bet.odds).toFixed(2)} · {bet.sportsbook}</p></div>
          <ModalCloseButton onClose={close} disabled={busy} />
        </div>
        <label className="mt-4 block text-xs text-muted">Why you like it (optional)
          <textarea ref={composer} readOnly={busy} value={body} onChange={(event) => {
            if (privateOnly) { setVisibility("private"); }
            setBody(event.target.value);
          }} maxLength={500} rows={3} className={`${inputClass} mt-1.5 w-full resize-none`} placeholder="Matchup edge, injury angle, line value…" />
        </label>
        <label className="mt-3 block text-xs text-muted">Who can see it
          <select disabled={busy || privateOnly} value={audience} onChange={(event) => setVisibility(event.target.value as Visibility)} className={`${inputClass} mt-1.5 w-full`}>
            <option value="public">Public: feed, profile and leaderboards</option>
            <option value="followers">Followers only</option>
            <option value="private">Only me</option>
          </select>
        </label>
        <div role="status">
          {profilePublic === false && audience === "private" && <p className="mt-2 text-xs text-muted">Your profile is private. Only you can see this pick.</p>}
          {profilePublic === undefined && <p className="mt-2 text-xs text-muted">{checkingProfile ? "Checking profile visibility. You can save this pick for yourself." : "Couldn’t load profile visibility. You can save this pick for yourself."}</p>}
        </div>
        {profilePublic === undefined && !checkingProfile && <button type="button" disabled={busy} onClick={() => { composer.current?.focus(); onRetryProfile(); }} className="mt-1 rounded-sm text-xs font-semibold text-accent underline">Retry profile check</button>}
        <p className="mt-3 text-[10px] leading-relaxed text-muted">Picks show size in units, never dollars. A pick shared before the game starts is marked locked; it becomes verified when the result is graded from the final score. Only public picks count toward leaderboards.</p>
        <p role="alert" className="text-[11px] text-danger">{error}</p>
        <button type="submit" aria-busy={busy} aria-disabled={busy} className="mt-4 w-full rounded-xl bg-accent-solid py-3 text-sm font-bold text-on-accent aria-disabled:opacity-60">{audience === "private" ? (busy ? "Saving…" : "Save privately") : busy ? "Sharing…" : "Share pick"}</button>
      </form>
    </Modal>
  );
}
