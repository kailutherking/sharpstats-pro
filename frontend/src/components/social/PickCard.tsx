import { useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Bookmark, Copy, Crown, Flag, Flame, Heart, History, Lock, MessageCircle, Share2, ThumbsDown, Trash2 } from "lucide-react";
import { api } from "../../lib/api";
import { american, signedPct } from "../../lib/oddsFormat";
import { resultLabel } from "../../lib/shareCard";
import type { PostView, Reaction } from "../../lib/socialTypes";
import { PickHistory, SelfGrade } from "../market/PickHistory";
import { ReportDialog } from "../market/ReportDialog";
import { ShareDialog } from "../market/ShareDialog";
import { usePremiumOpen } from "../../lib/useAccount";
import { SubscribeDialog } from "../market/SubscribeDialog";
import { primaryButton } from "../market/marketUi";
import { ConfirmAction } from "../ConfirmAction";
import { QueryError } from "../QueryError";
import { inputClass, LoadingBlock } from "../stats/StatsUi";
import { ago, UserChip, units } from "./socialUi";

const REACTIONS: Array<{ key: Reaction; label: string; icon: typeof Heart; active: string }> = [
  { key: "like", label: "Like", icon: Heart, active: "text-danger" },
  { key: "fire", label: "Fire", icon: Flame, active: "text-caution" },
  { key: "lock", label: "Lock", icon: Lock, active: "text-accent" },
  { key: "tail", label: "Tail", icon: Copy, active: "text-info" },
  { key: "fade", label: "Fade", icon: ThumbsDown, active: "text-special" },
];

const RESULT_STYLE = { pending: "bg-warning-subtle text-warning", win: "bg-accent-subtle text-accent", loss: "bg-danger-subtle text-danger", push: "bg-surface-muted text-secondary", void: "bg-surface-muted text-secondary" } as const;

function Comments({ postId }: { postId: number }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [posting, setPosting] = useState(false);
  const [posted, setPosted] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [commentToDelete, setCommentToDelete] = useState<number | null>(null);
  const query = useQuery({ queryKey: ["comments", postId], queryFn: () => api.comments(postId) });
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (posting || !draft.trim()) { return; }
    setError("");
    setPosting(true);
    setPosted(false);
    try {
      await api.addComment(postId, draft.trim());
      setDraft((current) => current === draft ? "" : current);
      setPosted(true);
      await queryClient.invalidateQueries({ queryKey: ["comments", postId] });
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : "Couldn’t post your comment. Try again.");
    } finally { setPosting(false); }
  }
  async function deleteComment(commentId: number) {
    setDeleteError("");
    try {
      await api.deleteComment(commentId);
      queryClient.setQueryData<typeof query.data>(["comments", postId], (current) => current
        ? { comments: current.comments.filter((comment) => comment.id !== commentId) } : current);
      void queryClient.invalidateQueries({ queryKey: ["comments", postId] });
      setCommentToDelete(null);
    } catch {
      setDeleteError("Couldn’t delete the comment. Try again.");
    }
  }
  return (
    <div className="mt-3 space-y-2 border-t border-line pt-3">
      {query.isLoading ? <LoadingBlock label="Loading comments…" /> : query.isError && !query.data ? (
        <QueryError message="Couldn’t load comments." onRetry={() => void query.refetch()} />
      ) : query.data?.comments.length ? query.data.comments.map((comment) => (
        <div key={comment.id} className="flex items-start justify-between gap-2 text-[11px]">
          <p className="min-w-0 [overflow-wrap:anywhere]"><span className="font-semibold text-foreground">{comment.author.name}</span> <span className="text-secondary">{comment.body}</span> <span className="text-[10px] text-muted">{ago(comment.createdAt)}</span></p>
          {comment.isMine && <button type="button" aria-label="Delete comment" onClick={() => { setDeleteError(""); setCommentToDelete(comment.id); }} className="rounded-md p-2 text-muted hover:text-danger"><Trash2 size={12} /></button>}
        </div>
      )) : <p className="text-xs text-muted">No comments yet. Add a comment below.</p>}
      <form onSubmit={(event) => void submit(event)} className="flex gap-2">
        <label className="min-w-0 flex-1 text-xs font-semibold">Comment
          <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={500} className={`${inputClass} mt-1 block w-full`} />
        </label>
        <button type="submit" aria-busy={posting} aria-disabled={posting || !draft.trim()} className="self-end rounded-lg bg-accent-solid px-3 py-2 text-xs font-bold text-on-accent aria-disabled:opacity-50">{posting ? "Posting…" : "Post comment"}</button>
      </form>
      <div role="status">{posted && <p className="text-xs text-muted">Comment posted.</p>}</div>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      {commentToDelete !== null && <ConfirmAction title="Delete this comment?" confirmLabel="Delete comment" onConfirm={() => deleteComment(commentToDelete)} onClose={() => setCommentToDelete(null)}>
        <p>This permanently removes your comment for everyone.</p>
        {deleteError && <p role="alert" className="mt-2 text-danger">{deleteError}</p>}
      </ConfirmAction>}
    </div>
  );
}

/** A locked premium pick. The API sent no selection, line or analysis, so there is nothing here to uncover. */
function LockedPick({ post, onSubscribe }: { post: PostView; onSubscribe: () => void }) {
  const { pick } = post;
  const premiumOpen = usePremiumOpen();
  if (!pick) { return null; }
  const preview = [pick.event, pick.eventStart && startLabel(pick.eventStart), pick.american !== null && american(pick.american), pick.units !== null && `${pick.units}u`, pick.sportsbook].filter(Boolean).join(" · ");
  return <div className="mt-1.5">
    <p className="flex items-center gap-1.5 text-sm font-bold text-foreground"><Lock size={14} className="text-accent" />Locked</p>
    {preview && <p className="mt-1 text-[11px] text-muted wrap-anywhere">{preview}</p>}
    <p className="mt-1 text-[11px] text-muted">{premiumOpen ? <>The selection, line and analysis are for {post.author.name}&apos;s subscribers.</> : "Premium Picks are coming soon."}</p>
    {premiumOpen && <button type="button" onClick={onSubscribe} className={`${primaryButton} mt-3`}><Crown size={13} />Subscribe to creator</button>}
  </div>;
}

const startLabel = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** A shared pick or post with reactions (like, fire, lock, tail, fade), comments and share. */
export function PickCard({ post, onProfile, onTail, onChanged }: { post: PostView; onProfile?: (handle: string) => void; onTail?: (post: PostView) => void; onChanged?: (post: PostView | null) => void }) {
  const queryClient = useQueryClient();
  const [current, setCurrent] = useState(post);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const pick = current.pick;
  async function toggle(reaction: Reaction) {
    const enabled = !current.mine.includes(reaction);
    setError("");
    try {
      const { post: next } = await api.react(current.id, reaction, enabled);
      setCurrent(next);
      onChanged?.(next);
      if (reaction === "tail" && enabled && onTail && pick?.result === "pending") { onTail(next); }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t update your reaction. Try again.");
    }
  }
  const [dialog, setDialog] = useState<"share" | "report" | "subscribe" | null>(null);
  const [openedAt] = useState(Date.now);
  const [history, setHistory] = useState(false);
  const change = (next: PostView) => { setCurrent(next); onChanged?.(next); };
  async function toggleSaved() {
    setError("");
    try { change((await api.savePick(current.id, !current.saved)).post); }
    catch (error_) { setError(error_ instanceof Error ? error_.message : "Couldn’t save this pick. Try again."); }
  }
  async function deletePost() {
    setDeleteError("");
    try {
      await api.deletePost(current.id);
      setDeleted(true);
      onChanged?.(null);
      for (const queryKey of ["feed", "social-picks", "shared-bets", "profile", "leaderboard", "leaderboard-books"]) {
        void queryClient.invalidateQueries({ queryKey: [queryKey] });
      }
    } catch {
      setDeleteError(pick ? "Couldn’t delete the shared pick. Try again." : "Couldn’t delete the post. Try again.");
    }
  }
  if (deleted) { return null; }
  return (
    <article className="rounded-2xl border border-line bg-panel p-4">
      <div className="flex items-start justify-between gap-2">
        <UserChip name={current.author.name} handle={current.author.handle} avatarUrl={current.author.avatarUrl} onOpen={onProfile} sub={ago(current.createdAt)} />
        <div className="flex items-center gap-1.5">
          {pick && current.access === "premium" && <span className="inline-flex items-center gap-1 rounded-md bg-accent-subtle px-1.5 py-0.5 text-[9px] font-bold text-accent"><Crown size={10} />PREMIUM</span>}
          {current.visibility !== "public" && <span className="rounded-md bg-surface-muted px-1.5 py-0.5 text-[9px] text-muted">{current.visibility === "followers" ? "Followers" : "Private"}</span>}
          {current.isMine && <button type="button" aria-label={pick ? "Delete shared pick" : "Delete post"} onClick={() => { setDeleteError(""); setConfirmDelete(true); }} className="rounded-md p-2 text-muted hover:text-danger"><Trash2 size={13} /></button>}
        </div>
      </div>
      {pick && (
        <div className="mt-3 rounded-xl border border-line bg-surface-inset p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] uppercase tracking-wider text-muted">{[pick.league || pick.sport, pick.betType].filter(Boolean).join(" · ")}</p>
            <div className="flex items-center gap-1.5">
              {current.selfReported && <span title="Typed in by the author. SharpStats didn’t check the odds or the result." className="rounded-md bg-warning-subtle px-1.5 py-0.5 text-[9px] font-bold text-warning">SELF-REPORTED</span>}
              {pick.locked && pick.autoGraded && <span title="Shared before the game started and graded from the final score" className="inline-flex items-center gap-0.5 rounded-md bg-info-subtle px-1.5 py-0.5 text-[9px] font-bold text-info"><BadgeCheck size={10} />VERIFIED</span>}
              {pick.locked && !pick.autoGraded && <span title="Shared before the game started" className="rounded-md bg-surface-muted px-1.5 py-0.5 text-[9px] font-bold text-secondary">LOCKED PRE-GAME</span>}
              <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold ${RESULT_STYLE[pick.result]}`}>{resultLabel(pick.result)}{pick.resultUnits !== null ? ` ${units(pick.resultUnits)}` : ""}</span>
            </div>
          </div>
          {current.unlocked ? <>
          <p className="mt-1.5 text-sm font-bold text-foreground [overflow-wrap:anywhere]">{pick.selection}{pick.line !== null ? ` ${pick.line > 0 ? "+" : ""}${pick.line}` : ""} <span className="text-accent">@ {pick.american === null ? pick.odds?.toFixed(2) : american(pick.american)}</span></p>
          <p className="mt-0.5 text-[11px] text-muted [overflow-wrap:anywhere]">{pick.event} · {pick.units}u · {pick.sportsbook}{pick.eventStart ? ` · ${startLabel(pick.eventStart)}` : ""}</p>
          <p className="mt-1 text-[10px] text-muted">{current.selfReported ? "Current market data could not be verified for these odds." : pick.priceSeenAt ? `${pick.sportsbook} price seen ${new Date(pick.priceSeenAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : ""}{pick.clvPct !== null ? `${pick.priceSeenAt ? " · " : ""}Closing line value ${signedPct(pick.clvPct / 100)}` : ""}{pick.settlementSource ? ` · ${pick.settlementSource}` : ""}</p>
          </> : <LockedPick post={current} onSubscribe={() => setDialog("subscribe")} />}
          {current.isMine && current.selfReported && pick.result === "pending" && pick.eventStart && Date.parse(pick.eventStart) < openedAt && <SelfGrade post={current} onChanged={change} />}
        </div>
      )}
      {current.body && <p className="mt-3 whitespace-pre-wrap text-[13px] leading-relaxed text-secondary [overflow-wrap:anywhere]">{current.body}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-1">
        {REACTIONS.filter((item) => (pick && current.unlocked) || (item.key !== "tail" && item.key !== "fade")).map((item) => {
          const active = current.mine.includes(item.key);
          const Icon = item.icon;
          return (
            <button key={item.key} type="button" onClick={() => void toggle(item.key)} aria-pressed={active} title={item.key === "tail" ? "Tail: bet the same side (opens the bet slip)" : item.key === "fade" ? "Fade: bet against it" : item.label}
              className={`flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[11px] hover:bg-surface-hover ${active ? item.active : "text-muted"}`}>
              <Icon size={13} className={active && item.key !== "tail" && item.key !== "fade" ? "fill-current" : ""} />{item.label}{current.reactions[item.key] ? <span className="tabular-nums">{current.reactions[item.key]}</span> : null}
            </button>
          );
        })}
        {current.unlocked && <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[11px] text-muted hover:bg-surface-hover"><MessageCircle size={13} />{open ? "Hide comments" : "Show comments"}{current.comments ? <span>({current.comments})</span> : null}</button>}
        {pick && <button type="button" onClick={() => void toggleSaved()} aria-pressed={current.saved} className={`flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[11px] hover:bg-surface-hover ${current.saved ? "text-accent" : "text-muted"}`}><Bookmark size={13} className={current.saved ? "fill-current" : ""} />{current.saved ? "Saved" : "Save"}</button>}
        {pick && (current.isMine || current.revisions > 0) && <button type="button" onClick={() => setHistory(!history)} aria-expanded={history} className="flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[11px] text-muted hover:bg-surface-hover"><History size={13} />{current.revisions ? `Edited (${current.revisions})` : "Edit"}</button>}
        {!current.isMine && <button type="button" onClick={() => setDialog("report")} aria-label="Report" title="Report" className="flex min-h-[32px] items-center rounded-lg px-2.5 text-muted hover:bg-surface-hover"><Flag size={13} /></button>}
        <button type="button" onClick={() => setDialog("share")} className="ms-auto flex min-h-8 items-center gap-1 rounded-lg px-2.5 text-xs text-muted hover:bg-surface-hover"><Share2 size={13} />Share</button>
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-danger">{error}</p>}
      {history && <PickHistory post={current} onChanged={change} />}
      {dialog === "share" && <ShareDialog post={current} onClose={() => setDialog(null)} />}
      {dialog === "report" && <ReportDialog target={{ targetType: "post", targetId: current.id }} subject={pick ? "this pick" : "this post"} onClose={() => setDialog(null)} />}
      {dialog === "subscribe" && <SubscribeDialog handle={current.author.handle} name={current.author.name} onClose={() => setDialog(null)} />}
      {open && <Comments postId={current.id} />}
      {confirmDelete && <ConfirmAction title={pick ? "Delete this shared pick?" : "Delete this post?"} confirmLabel={pick ? "Delete shared pick" : "Delete post"} onConfirm={deletePost} onClose={() => setConfirmDelete(false)}>
        <p>{pick ? pick.locked && current.visibility !== "private" ? "The pick and its comments disappear from SharpStats, but it still settles and counts in your record. Published picks can’t be erased, win or lose." : "This permanently removes the shared pick and its comments. The original bet stays in your bet history." : "This permanently removes the post and its comments for everyone."}</p>
        {deleteError && <p role="alert" className="mt-2 text-danger">{deleteError}</p>}
      </ConfirmAction>}
    </article>
  );
}
