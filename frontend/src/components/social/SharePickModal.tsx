import type { FormEvent } from "react";
import { Modal, ModalCloseButton } from "../Modal";
import { api } from "../../lib/api";
import type { Bet } from "../../lib/types";
import type { Visibility } from "../../lib/socialTypes";
import { inputClass } from "../stats/StatsUi";
import { AudienceSelect, AudienceStatus, publishLabel, usePostComposer } from "./PostAudience";

/** Shares a pending simulated bet as a pick. Size is shown in units; dollar stakes stay private. */
export function SharePickModal({ bet, profilePublic, checkingProfile, onRetryProfile, onClose, onShared }: { bet: Bet; profilePublic?: boolean; checkingProfile: boolean; onRetryProfile: () => void; onClose: () => void; onShared: (postId: number, visibility: Visibility) => void }) {
  const composer = usePostComposer(profilePublic);
  const { audience, busy } = composer;
  const close = () => { if (!busy) { onClose(); } };
  function submit(event: FormEvent) {
    event.preventDefault();
    void composer.submit(async ({ body, audience }) => {
      const { post } = await api.sharePick(bet.id, body, audience);
      onShared(post.id, post.visibility);
      onClose();
    }, "Could not share this pick");
  }
  return (
    <Modal aria-label="Share pick" onClose={close} className="modal-sheet w-full sm:w-[min(28rem,calc(100%-2rem))] rounded-t-2xl border border-line bg-panel p-5 sm:rounded-2xl">
      <form onSubmit={submit}>
        <div className="flex items-start justify-between gap-3">
          <div><p className="mb-1 text-[10px] font-bold tracking-[0.17em] text-accent">SHARE PICK</p><h3 className="font-display text-lg font-bold">{bet.selection || bet.team_player || bet.event}</h3><p className="mt-0.5 text-[11px] text-muted">{bet.event} · {Number(bet.odds).toFixed(2)} · {bet.sportsbook}</p></div>
          <ModalCloseButton onClose={close} disabled={busy} />
        </div>
        <label className="mt-4 block text-xs text-muted">Why you like it (optional)
          <textarea ref={composer.input} readOnly={busy} value={composer.draft} onChange={(event) => composer.editDraft(event.target.value)}
            maxLength={500} rows={3} className={`${inputClass} mt-1.5 w-full resize-none`} placeholder="Matchup edge, injury angle, line value…" />
        </label>
        <label className="mt-3 block text-xs text-muted">Who can see it
          <AudienceSelect kind="pick" value={audience} onChange={composer.selectAudience} disabled={composer.audienceLocked} className={`${inputClass} mt-1.5 w-full`} />
        </label>
        <AudienceStatus kind="pick" profilePublic={profilePublic} audience={audience} checking={checkingProfile} retryDisabled={busy}
          onRetry={() => { composer.input.current?.focus(); onRetryProfile(); }} />
        <p className="mt-3 text-[10px] leading-relaxed text-muted">Picks show size in units, never dollars. A pick shared before the game starts is marked locked; it becomes verified when the result is graded from the final score. Only public picks count toward leaderboards.</p>
        <p role="alert" className="text-[11px] text-danger">{composer.error}</p>
        <button type="submit" aria-busy={busy} aria-disabled={busy} className="mt-4 w-full rounded-xl bg-accent-solid py-3 text-sm font-bold text-on-accent aria-disabled:opacity-60">{publishLabel("pick", audience, busy)}</button>
      </form>
    </Modal>
  );
}
