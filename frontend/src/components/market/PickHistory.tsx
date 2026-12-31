import { useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { PostView } from "../../lib/socialTypes";
import { useAction } from "../../lib/useAction";
import { QueryError } from "../QueryError";
import { inputClass } from "../stats/StatsUi";
import { ActionStatus, labelClass, primaryButton, quietButton } from "./marketUi";

/** Every change made after publishing, with the original text. Authors can add one here. */
export function PickHistory({ post, onChanged }: { post: PostView; onChanged: (post: PostView) => void }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["pick-revisions", post.id], queryFn: () => api.pickRevisions(post.id) });
  const [analysis, setAnalysis] = useState(post.body);
  const [reason, setReason] = useState("");
  const action = useAction();
  function submit(event: FormEvent) {
    event.preventDefault();
    void action.run(async () => {
      const result = await api.revisePick(post.id, analysis.trim(), reason.trim());
      onChanged(result.post);
      setReason("");
      await queryClient.invalidateQueries({ queryKey: ["pick-revisions", post.id] });
      return "Analysis updated. The earlier version stays in the history.";
    });
  }
  return <div className="mt-3 space-y-3 border-t border-line pt-3 text-xs">
    <p className="text-muted">Published {new Date(post.createdAt).toLocaleString()}. The selection, line, odds and units can&apos;t be changed.</p>
    {query.isError ? <QueryError message="Couldn’t load the edit history." onRetry={() => void query.refetch()} /> : query.data?.revisions.length ? <ol className="space-y-2">{query.data.revisions.map((item) => <li key={`${item.at}-${item.field}`} className="rounded-lg border border-line p-3">
      <p className="font-semibold text-foreground">{item.by === "admin" ? "SharpStats changed the result" : "Author edited the analysis"} · {new Date(item.at).toLocaleString()}</p>
      {item.reason === null ? <p className="mt-1 text-muted">The text is part of the premium pick.</p> : <><p className="mt-1 text-muted">Reason: {item.reason}</p><p className="mt-1 wrap-anywhere text-secondary">Before: {item.previous || "(empty)"}</p></>}
    </li>)}</ol> : <p className="text-muted">{query.isPending ? "Loading history…" : "No changes since publishing."}</p>}
    {post.isMine && <form onSubmit={submit} className="space-y-2">
      <label className={labelClass}>Analysis<textarea value={analysis} onChange={(event) => setAnalysis(event.target.value)} rows={3} maxLength={500} className={`${inputClass} mt-1.5 w-full resize-none`} /></label>
      <label className={labelClass}>Reason for the change<input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={300} required minLength={3} className={`${inputClass} mt-1.5 w-full`} /></label>
      <button type="submit" aria-disabled={action.busy} className={quietButton}>{action.busy ? "Saving…" : "Update analysis"}</button>
      <ActionStatus action={action} />
    </form>}
  </div>;
}

/** Hand-entered picks have no score feed, so their author records the result. It stays labelled self-reported. */
export function SelfGrade({ post, onChanged }: { post: PostView; onChanged: (post: PostView) => void }) {
  const [result, setResult] = useState<"win" | "loss" | "push" | "void">("win");
  const action = useAction();
  return <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
    <label className="text-muted">Result <select value={result} onChange={(event) => { const { value } = event.target; if (value === "win" || value === "loss" || value === "push" || value === "void") { setResult(value); } }} className={inputClass}><option value="win">Won</option><option value="loss">Lost</option><option value="push">Push</option><option value="void">Void</option></select></label>
    <button type="button" aria-disabled={action.busy} onClick={() => void action.run(async () => { onChanged((await api.gradeOwnPick(post.id, result)).post); })} className={primaryButton}>Save result</button>
    <ActionStatus action={action} />
  </div>;
}
