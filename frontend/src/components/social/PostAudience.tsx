import { useRef, useState } from "react";
import type { Visibility } from "../../lib/socialTypes";

type PostKind = "post" | "pick";
type Submission = { body: string; audience: Visibility };

export function usePostComposer(profilePublic: boolean | undefined) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  const [selectedAudience, selectAudience] = useState<Visibility>("public");
  const [submittedAudience, setSubmittedAudience] = useState<Visibility | null>(null);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const busy = submittedAudience !== null;
  const privateOnly = profilePublic !== true;
  const audience = submittedAudience ?? (privateOnly ? "private" : selectedAudience);

  function editDraft(value: string) {
    if (privateOnly) { selectAudience("private"); }
    setDraft(value);
  }

  function clearSubmittedDraft() {
    setDraft((current) => current === draft ? "" : current);
  }

  async function submit(save: (submission: Submission) => Promise<void>, failureMessage: string) {
    if (saving.current) { return; }
    saving.current = true;
    // Keep the submitted audience selected even if the profile check resolves before a retry.
    selectAudience(audience);
    setSubmittedAudience(audience);
    setError("");
    try {
      await save({ body: draft.trim(), audience });
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : failureMessage);
    } finally {
      saving.current = false;
      setSubmittedAudience(null);
    }
  }

  return { input, draft, editDraft, clearSubmittedDraft, audience, selectAudience, audienceLocked: privateOnly || busy, busy, error, submit };
}

const AUDIENCES = ["public", "followers", "private"] as const;
const AUDIENCE_LABELS: Record<PostKind, Record<Visibility, string>> = {
  post: { public: "Public", followers: "Followers", private: "Only me" },
  pick: { public: "Public: feed, profile and leaderboards", followers: "Followers only", private: "Only me" },
};

export function AudienceSelect({ kind, value, onChange, disabled, className }: {
  kind: PostKind; value: Visibility; onChange: (audience: Visibility) => void; disabled: boolean; className: string;
}) {
  return <select aria-label={kind === "post" ? "Visibility" : undefined} value={value} disabled={disabled} className={className}
    onChange={(event) => {
      const audience = AUDIENCES.find((option) => option === event.currentTarget.value);
      if (audience) { onChange(audience); }
    }}>
    {AUDIENCES.map((audience) => <option key={audience} value={audience}>{AUDIENCE_LABELS[kind][audience]}</option>)}
  </select>;
}

export function AudienceStatus({ kind, profilePublic, audience, checking, retryDisabled, onRetry }: {
  kind: PostKind; profilePublic: boolean | undefined; audience: Visibility; checking: boolean; retryDisabled?: boolean; onRetry: () => void;
}) {
  return <>
    <div role="status">
      {profilePublic === false && audience === "private" && <p className="mt-2 text-xs text-muted">
        {kind === "pick" ? "Your profile is private. Only you can see this pick." : "Your profile is private. Only you can see posts you publish."}
      </p>}
      {profilePublic === undefined && <p className="mt-2 text-xs text-muted">
        {checking ? "Checking profile visibility." : "Couldn’t load profile visibility."} You can save this {kind} for yourself.
      </p>}
    </div>
    {profilePublic === undefined && !checking && <button type="button" disabled={retryDisabled} onClick={onRetry}
      className="mt-1 rounded-sm text-xs font-semibold text-accent underline">Retry profile check</button>}
  </>;
}

export function publishLabel(kind: PostKind, audience: Visibility, busy: boolean): string {
  if (audience === "private") { return busy ? "Saving…" : "Save privately"; }
  if (kind === "pick") { return busy ? "Sharing…" : "Share pick"; }
  return busy ? "Posting…" : "Publish post";
}
