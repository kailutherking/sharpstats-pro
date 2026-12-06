import { useRefreshInterval, useUpdatesPaused } from "../../lib/autoRefresh";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, Users } from "lucide-react";
import { api } from "../../lib/api";
import type { League } from "../../lib/statsTypes";
import type { ChatMessage, GameChat, LiveBet, LiveReaction } from "../../lib/socialTypes";
import { useRealtime } from "../../lib/useRealtime";
import { ConfirmAction } from "../ConfirmAction";
import { QueryError } from "../QueryError";
import { EmptyState, inputClass, Panel } from "../stats/StatsUi";

export const LIVE_EMOJI: Record<LiveReaction, string> = { fire: "🔥", money: "💰", shock: "😱", clap: "👏", cold: "🥶", lock: "🔒" };
const REACTIONS = Object.keys(LIVE_EMOJI) as Array<LiveReaction>;
const chatKey = (league: League, gameId: string) => ["game-chat", league, gameId];

const BET_STYLE: Record<LiveBet["status"], string> = { hit: "text-accent", winning: "text-accent", losing: "text-danger", busted: "text-danger", unknown: "text-muted" };
const BET_LABEL: Record<LiveBet["status"], string> = { hit: "CASHED", winning: "WINNING", losing: "TRAILING", busted: "BUSTED", unknown: "PENDING" };

/** Reaction buttons on a single play, sharing the chat query's counts. */
export function PlayReactions({ league, gameId, playId }: { league: League; gameId: string; playId: string }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  // Subscribes to the chat query that LiveGameChat keeps fresh, so counts update live.
  const { data } = useQuery({ queryKey: chatKey(league, gameId), queryFn: () => api.gameChat(league, gameId), enabled: false });
  const counts = data?.playReactions[playId] ?? {};
  const mine = new Set((data?.mine ?? []).filter((item) => item.playId === playId).map((item) => item.reaction));
  return (
    <span className="ml-2 inline-flex flex-wrap items-center gap-0.5">
      {(["fire", "shock", "clap"] as Array<LiveReaction>).map((reaction) => {
        const count = counts[reaction] ?? 0;
        return (
          <button key={reaction} type="button" disabled={mine.has(reaction)} onClick={() => {
            setError("");
            void api.reactLive(league, gameId, reaction, playId)
              .then(() => queryClient.invalidateQueries({ queryKey: chatKey(league, gameId) }))
              .catch(() => setError("Couldn’t react to this play. Try again."));
          }} className={`min-h-6 min-w-6 rounded-sm px-1 text-xs ${mine.has(reaction) ? "bg-accent-subtle" : "hover:bg-surface-hover"}`}
            aria-pressed={mine.has(reaction)} aria-label={`React ${reaction} to this play (${count})`}>
            {LIVE_EMOJI[reaction]}{count ? <span className="ml-0.5 tabular-nums text-muted">{count}</span> : null}
          </button>
        );
      })}
      {error && <span role="alert" className="text-xs text-danger">{error}</span>}
    </span>
  );
}

/** Live game room: chat, reactions, who's watching, and your own bets on this game tracked live. */
export function LiveGameChat({ league, gameId, live }: { league: League; gameId: string; live: boolean }) {
  const queryClient = useQueryClient();
  const updatesPaused = useUpdatesPaused();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const messageInput = useRef<HTMLInputElement>(null);
  const deleteButton = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const followMessages = useRef(true);
  const chat = useQuery({ queryKey: chatKey(league, gameId), queryFn: () => api.gameChat(league, gameId), refetchInterval: useRefreshInterval(60_000) });
  const bets = useQuery({ queryKey: ["my-live-bets", league, gameId], queryFn: () => api.myLiveBets(league, gameId), refetchInterval: useRefreshInterval(live ? 15_000 : false) });
  const update = (fn: (current: GameChat) => GameChat) => queryClient.setQueryData<GameChat>(chatKey(league, gameId), (current) => (current ? fn(current) : current));
  useRealtime(`game:${league}:${gameId}`, {
    chat: (data) => update((current) => ({ ...current, messages: [...current.messages.filter((item) => item.id !== (data as ChatMessage).id), data as ChatMessage].slice(-120) })),
    presence: (data) => update((current) => ({ ...current, viewers: (data as { viewers: number }).viewers })),
    chat_deleted: (data) => update((current) => ({ ...current, messages: current.messages.filter((item) => item.id !== (data as { id: number }).id) })),
    reaction: (data) => {
      const { reaction, playId } = data as { reaction: LiveReaction; playId: string | null };
      update((current) => playId
        ? { ...current, playReactions: { ...current.playReactions, [playId]: { ...current.playReactions[playId], [reaction]: (current.playReactions[playId]?.[reaction] ?? 0) + 1 } } }
        : { ...current, reactions: { ...current.reactions, [reaction]: (current.reactions[reaction] ?? 0) + 1 } });
    },
  });
  const latestMessageId = chat.data?.messages.at(-1)?.id;
  useEffect(() => {
    if (followMessages.current && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [latestMessageId]);
  async function send(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) { return; }
    setSending(true);
    setError("");
    try {
      const { message } = await api.sendChat(league, gameId, body);
      setDraft((current) => current === draft ? "" : current);
      followMessages.current = true;
      update((current) => ({ ...current, messages: [...current.messages.filter((item) => item.id !== message.id), message] }));
    } catch {
      setError("Couldn’t send your message. Try again.");
    } finally {
      setSending(false);
    }
  }
  async function deleteMessage(id: number) {
    await api.deleteChat(id);
    setConfirmDeleteId(null);
    update((current) => ({ ...current, messages: current.messages.filter((item) => item.id !== id) }));
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active === deleteButton.current || active === document.body || active?.hasAttribute("data-route-focus")) {
        messageInput.current?.focus({ preventScroll: true });
      }
    });
  }
  async function react(reaction: LiveReaction) {
    setError("");
    try {
      const result = await api.reactLive(league, gameId, reaction);
      if (result.added) {
        update((current) => ({ ...current, mine: [...current.mine, { playId: null, reaction }] }));
        if (updatesPaused) { await chat.refetch(); }
      }
    } catch {
      setError("Couldn’t send your reaction. Try again.");
    }
  }
  const data = chat.data;
  const mine = new Set((data?.mine ?? []).filter((item) => item.playId === null).map((item) => item.reaction));
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Panel title="Game chat" subtitle={updatesPaused ? "Auto-refresh paused" : live ? "Talk through the game in real time" : "Chat stays open after the game"} action={
        updatesPaused ? <button type="button" onClick={() => void chat.refetch()} disabled={chat.isFetching} className="rounded-md border border-line px-2 py-1.5 text-xs disabled:opacity-60">{chat.isFetching ? "Refreshing…" : "Refresh chat"}</button>
          : <span className="flex items-center gap-1 text-xs text-muted"><Users size={12} aria-hidden="true" />{data?.viewers ?? 0} watching</span>
      } flush>
        <div>
          <div ref={listRef} role="log" aria-label="Game chat messages" tabIndex={0} onScroll={(event) => {
            const list = event.currentTarget;
            followMessages.current = list.scrollHeight - list.scrollTop - list.clientHeight < 24;
          }} className="h-[280px] space-y-2 overflow-y-auto px-4 py-3">
            {data?.messages.length ? data.messages.map((message) => (
              <div key={message.id} className="flex items-start gap-2 text-sm">
                <p className="min-w-0 flex-1 wrap-anywhere"><span className={`font-semibold ${message.isMine ? "text-accent" : "text-foreground"}`}>{message.author.name}</span> <span className="text-secondary">{message.body}</span></p>
                {message.isMine && <button type="button" onClick={(event) => {
                  deleteButton.current = event.currentTarget;
                  setConfirmDeleteId(message.id);
                }} className="inline-flex min-h-6 shrink-0 items-center gap-1 rounded-sm px-1 text-xs text-muted hover:text-danger">
                  <Trash2 size={12} aria-hidden="true" />Delete<span className="sr-only"> message</span>
                </button>}
              </div>
            )) : chat.isPending ? <EmptyState>Loading chat…</EmptyState> : chat.isError ? (
              <QueryError message="Couldn’t load chat." onRetry={() => void chat.refetch()} />
            ) : <EmptyState>{live ? "No messages yet. Start the conversation." : "No messages for this game."}</EmptyState>}
          </div>
          <div className="flex flex-wrap gap-1 border-t border-line px-3 py-2">
            {REACTIONS.map((reaction) => (
              <button key={reaction} type="button" onClick={() => void react(reaction)} disabled={mine.has(reaction)} className={`flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-sm ${mine.has(reaction) ? "bg-accent-subtle" : "hover:bg-surface-hover"}`} aria-pressed={mine.has(reaction)} aria-label={`React ${reaction} (${data?.reactions[reaction] ?? 0})`}>
                {LIVE_EMOJI[reaction]}<span className="text-[10px] tabular-nums text-muted">{data?.reactions[reaction] ?? 0}</span>
              </button>
            ))}
          </div>
          <form onSubmit={(event) => void send(event)} className="flex gap-2 border-t border-line p-3">
            <input ref={messageInput} value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={280} placeholder="Great save in the second period" aria-label="Chat message" className={`${inputClass} min-w-0 flex-1 py-2.5`} />
            <button type="submit" disabled={!draft.trim() || sending} className="rounded-lg bg-accent-solid px-4 text-xs font-bold text-on-accent disabled:opacity-50">{sending ? "Sending…" : "Send"}</button>
          </form>
          {error && <p role="alert" className="px-3 pb-2 text-xs text-danger">{error}</p>}
          {!!data?.messages.length && chat.isRefetchError && <p role="alert" className="px-3 pb-2 text-xs text-danger">Couldn’t refresh chat. Try again.</p>}
        </div>
      </Panel>
      <Panel title="Your bets on this game" subtitle={updatesPaused ? "Auto-refresh paused" : "Your pending bets on this game"} action={updatesPaused && (
        <button type="button" onClick={() => void bets.refetch()} disabled={bets.isFetching} className="rounded-md border border-line px-2 py-1.5 text-xs disabled:opacity-60">{bets.isFetching ? "Refreshing…" : "Refresh bets"}</button>
      )}>
        {bets.data?.bets.length ? (
          <ul className="space-y-2">
            {bets.data.bets.map((bet) => (
              <li key={bet.betId} className="rounded-xl border border-line bg-surface-inset p-3">
                <div className="flex items-center justify-between gap-2"><p className="text-xs wrap-anywhere font-semibold text-foreground">{bet.selection}{bet.line !== null && !/over|under/i.test(bet.selection) ? ` ${bet.line}` : bet.line !== null ? ` ${bet.line}` : ""}</p><span className={`text-[9px] font-bold ${BET_STYLE[bet.status]}`}>{BET_LABEL[bet.status]}</span></div>
                <p className="mt-0.5 text-[10px] text-muted">{bet.detail} · {bet.odds.toFixed(2)} at {bet.sportsbook}</p>
              </li>
            ))}
          </ul>
        ) : bets.isPending ? <EmptyState>Loading your bets…</EmptyState> : bets.isError ? (
          <QueryError message="Couldn’t load your bets." onRetry={() => void bets.refetch()} />
        ) : <EmptyState>No pending bets linked to this game. Bets logged from the Odds screen are linked automatically.</EmptyState>}
        {!!bets.data?.bets.length && bets.isRefetchError && <p role="alert" className="mt-3 text-xs text-danger">Couldn’t refresh your bets. Try again.</p>}
      </Panel>
      {confirmDeleteId !== null && (
        <ConfirmAction title="Delete message?" confirmLabel="Delete message" onConfirm={() => deleteMessage(confirmDeleteId)} onClose={() => setConfirmDeleteId(null)}>
          This removes the message for everyone.
        </ConfirmAction>
      )}
    </div>
  );
}
