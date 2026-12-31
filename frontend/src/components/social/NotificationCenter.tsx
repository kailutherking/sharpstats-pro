import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, X } from "lucide-react";
import { api } from "../../lib/api";
import { useRefreshInterval } from "../../lib/autoRefresh";
import type { AppNotification, NotificationLink } from "../../lib/socialTypes";
import { useRealtime } from "../../lib/useRealtime";
import { QueryError } from "../QueryError";
import { ago } from "./socialUi";

const TYPE_DOT: Record<string, string> = {
  prop_hit: "bg-accent", bet_result: "bg-accent", injury: "bg-danger", line_move: "bg-info", odds_change: "bg-info", positive_ev: "bg-positive", arbitrage: "bg-positive",
  follower: "bg-special", following_pick: "bg-special", reaction: "bg-caution", comment: "bg-caution", streak: "bg-warning", achievement: "bg-warning", news: "bg-muted",
  premium_pick: "bg-accent", pick_settled: "bg-accent", comment_reply: "bg-caution", subscription: "bg-positive", payment_failed: "bg-danger", creator_status: "bg-special",
};

export function NotificationCenter({ onNavigate }: { onNavigate: (link: NotificationLink) => void }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<AppNotification | null>(null);
  const [marking, setMarking] = useState(false);
  const [error, setError] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const query = useQuery({ queryKey: ["notifications"], queryFn: () => api.notifications(30), refetchInterval: useRefreshInterval(120_000) });

  useRealtime(null, {
    reward: (data) => {
      for (const key of ["rewards", "summary", "bankroll-history", "open-bets", "sim-analytics", "achievements", "social-me"]) { void queryClient.invalidateQueries({ queryKey: [key] }); }
      // XP and badges update shortly after the credit.
      setTimeout(() => { for (const key of ["achievements", "social-me", "rewards"]) { void queryClient.invalidateQueries({ queryKey: [key] }); } }, 2500);
      window.dispatchEvent(new CustomEvent("sharpstats:reward", { detail: data }));
    },
    notification: (data) => {
      const item = data as AppNotification;
      const current = queryClient.getQueryData<typeof query.data>(["notifications"]);
      if (current?.notifications.some((existing) => existing.id === item.id)) { return; }
      if (current) {
        queryClient.setQueryData(["notifications"], {
          notifications: [item, ...current.notifications].slice(0, 30),
          unread: current.unread + Number(!item.readAt),
        });
      } else {
        void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      }
      setPreview(item);
      if (item.type === "achievement") { void queryClient.invalidateQueries({ queryKey: ["achievements"] }); }
    },
  });

  useEffect(() => {
    if (!open) { return; }
    const closeOutside = (event: MouseEvent) => { if (container.current && !container.current.contains(event.target as Node)) { setOpen(false); } };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        if (container.current?.contains(document.activeElement)) {
          event.preventDefault();
          trigger.current?.focus();
        }
      }
    };
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const unread = query.data?.unread ?? 0;
  const markButton = useRef<HTMLButtonElement>(null);
  const panelHeading = useRef<HTMLHeadingElement>(null);
  async function markAll() {
    if (marking) { return; }
    setError("");
    setMarking(true);
    try {
      await api.markNotificationsRead("all");
      if (document.activeElement === markButton.current) { panelHeading.current?.focus({ preventScroll: true }); }
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch {
      setError("Couldn’t mark notifications as read. Try again.");
    } finally {
      setMarking(false);
    }
  }

  function openItem(item: AppNotification) {
    if (!item.readAt) {
      setError("");
      void api.markNotificationsRead([item.id]).then(
        () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        () => setError("Couldn’t mark the notification as read. Reopen it or mark all as read to try again."),
      );
    }
    trigger.current?.focus();
    setOpen(false);
    setPreview(null);
    onNavigate(item.link);
  }

  return (
    <div className="lg:relative" ref={container}>
      <button ref={trigger} type="button" onClick={() => setOpen(!open)} className="relative grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-hover hover:text-foreground" aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`} aria-expanded={open} aria-controls={open ? "notification-panel" : undefined}>
        <Bell size={17} />
        {unread > 0 && <span aria-hidden="true" className="absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-solid px-1 text-[9px] font-bold text-on-accent">{unread > 99 ? "99+" : unread}</span>}
      </button>
      <p role="status" className="sr-only">{preview && `New notification: ${preview.title}`}</p>
      {error && !open && <p role="alert" className="sr-only">{error}</p>}
      {open && (
        <section id="notification-panel" aria-labelledby="notification-heading" className="elevated-popover absolute inset-x-2 top-full z-40 mt-2 flex max-h-[min(70dvh,32rem,calc(100dvh_-_6rem_-_env(safe-area-inset-top)))] flex-col overflow-hidden rounded-2xl border border-transparent bg-panel lg:inset-s-auto lg:end-0 lg:w-[380px]">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div><h2 id="notification-heading" ref={panelHeading} tabIndex={-1} className="text-sm font-semibold">Notifications</h2>{query.data && <p className="text-xs text-muted">{unread ? `${unread} unread` : "No unread notifications"}</p>}</div>
            {unread > 0 && <button ref={markButton} type="button" onClick={() => void markAll()} aria-busy={marking} aria-disabled={marking} className="flex min-h-8 items-center gap-1 rounded-sm text-xs text-accent"><CheckCheck size={13} />{marking ? "Marking as read…" : "Mark all as read"}</button>}
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain">
            {error && <p role="alert" className="px-4 py-2 text-xs text-danger">{error}</p>}
            {query.isLoading ? <p role="status" className="p-4 text-sm text-muted">Loading notifications…</p> : query.isError && !query.data ? (
              <div className="p-3"><QueryError message="Couldn’t load notifications." onRetry={() => void query.refetch()} /></div>
            ) : query.data?.notifications.length ? query.data.notifications.map((item) => (
              <button key={item.id} type="button" onClick={() => openItem(item)} className={`flex w-full gap-3 border-b border-line/60 px-4 py-3 text-start last:border-0 hover:bg-surface-hover focus-visible:outline-offset-[-2px] ${item.readAt ? "" : "bg-accent-subtle"}`}>
                <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.readAt ? "bg-accent-selected" : TYPE_DOT[item.type] ?? "bg-accent"}`} />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="block text-xs font-semibold text-foreground">{item.title}</span>
                  {item.body && <span className="mt-0.5 block text-xs leading-relaxed text-muted">{item.body}</span>}
                  <span className="mt-0.5 block text-xs text-muted">{!item.readAt && "Unread · "}<time dateTime={item.createdAt}>{ago(item.createdAt)}</time></span>
                </span>
              </button>
            )) : <div className="px-4 py-8 text-center"><p className="text-sm font-semibold">No notifications yet</p><p className="mt-1 text-xs text-muted">Prop hits, injury news, line moves and activity on your picks show up here.</p></div>}
          </div>
        </section>
      )}
      {preview && !open && (
        <div className="elevated-popover fixed bottom-[calc(8rem+env(safe-area-inset-bottom))] end-4 z-60 flex w-[min(340px,calc(100vw-2rem))] items-start gap-2 rounded-xl border border-transparent bg-panel p-3 lg:bottom-20">
          <button type="button" onClick={() => openItem(preview)} className="min-w-0 flex-1 rounded-sm p-1 text-start [overflow-wrap:anywhere]">
            <span className="block text-xs font-semibold text-foreground">{preview.title}</span>
            {preview.body && <span className="mt-0.5 line-clamp-3 block text-xs text-muted">{preview.body}</span>}
          </button>
          <button type="button" aria-label="Dismiss notification preview" onClick={() => { setPreview(null); trigger.current?.focus(); }} className="rounded-md p-2 text-muted hover:bg-surface-hover hover:text-foreground"><X size={15} /></button>
        </div>
      )}
    </div>
  );
}
