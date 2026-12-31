import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, RotateCcw, Trash2 } from "lucide-react";
import { QueryError } from "../components/QueryError";
import { SocialSettings } from "../components/social/SocialSettings";
import { PageHeading } from "../components/WorkspacePage";
import { api } from "../lib/api";
import { useSetUpdatesPaused, useUpdatesPaused } from "../lib/autoRefresh";
import type { User } from "../lib/types";
import { useAccount } from "../lib/useAccount";

function DisplayName({ username }: { username?: string }) {
  const queryClient = useQueryClient();
  const [draftName, setDraftName] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const name = draftName ?? username ?? "";
  const trimmedName = name.trim();
  const canSave = !saving && trimmedName.length >= 2 && trimmedName !== username;
  async function saveName() {
    if (!canSave) { return; }
    setSaving(true);
    setMessage("");
    try {
      const { user } = await api.saveProfile(trimmedName);
      await queryClient.cancelQueries({ queryKey: ["profile"], exact: true });
      queryClient.setQueryData(["profile"], { user });
      setDraftName(null);
      setMessage("Display name saved.");
    } catch { setMessage("Couldn’t save your display name. Try again."); }
    finally { setSaving(false); }
  }

  return <div className="rounded-2xl border border-line bg-panel p-5">
    <h3 className="text-sm font-semibold">Display name</h3>
    <p className="mt-1 text-xs text-muted">Shown on your bets and picks.</p>
    <label className="mt-5 block text-xs text-muted">Name
      <input value={name} onChange={(event) => setDraftName(event.target.value)} disabled={saving} autoComplete="name" maxLength={40}
        aria-describedby="display-name-hint" className="mt-2 w-full rounded-lg border border-line bg-surface-sunken px-3 py-2.5 text-sm text-foreground outline-hidden focus:border-focus" />
    </label>
    <p id="display-name-hint" className="mt-1 text-xs text-muted">Use 2–40 characters.</p>
    <button type="button" onClick={() => void saveName()} aria-busy={saving} aria-disabled={!canSave}
      className="mt-5 rounded-lg bg-accent-solid px-4 py-2 text-xs font-bold text-on-accent aria-disabled:opacity-50">{saving ? "Saving…" : "Save name"}</button>
    <p role="status" className="mt-3 text-xs text-muted">{message}</p>
  </div>;
}

const SPORTSBOOKS_KEY = ["settings-sportsbooks"];

function FavoriteSportsbooks() {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const booksQuery = useQuery({ queryKey: SPORTSBOOKS_KEY, queryFn: api.sportsbooks });
  const books = booksQuery.data?.sportsbooks ?? [];

  async function toggle(book: typeof books[number]) {
    if (saving) { return; }
    setSaving(true);
    setMessage("");
    try {
      const { favorite } = await api.favorite(book.id, !book.favorite);
      await queryClient.cancelQueries({ queryKey: SPORTSBOOKS_KEY });
      queryClient.setQueryData<typeof booksQuery.data>(SPORTSBOOKS_KEY, (current) => current && {
        ...current, sportsbooks: current.sportsbooks.map((item) => item.id === book.id ? { ...item, favorite } : item),
      });
    } catch { setMessage("Couldn’t update your favorite sportsbook. Try again."); }
    finally { setSaving(false); }
  }

  return <div className="min-w-0 rounded-2xl border border-line bg-panel p-5">
    <h3 className="text-sm font-semibold">Favorite sportsbooks</h3>
    <p className="mt-1 text-xs text-muted">Choose books to prioritize in your research.</p>
    <div className="mt-4 space-y-2">
      {books.length ? books.map((book) => <button key={book.id} type="button" onClick={() => void toggle(book)}
        aria-disabled={saving} aria-pressed={book.favorite} className="flex min-w-0 w-full items-center justify-between gap-2 text-start rounded-lg border border-line bg-surface-sunken px-3 py-2.5 text-xs">
        <span className="min-w-0 wrap-anywhere">{book.name}</span>
        <Bookmark size={15} className={book.favorite ? "shrink-0 fill-current text-accent" : "shrink-0 text-muted"} />
      </button>) : booksQuery.isError ? <QueryError message="Couldn’t load sportsbooks." onRetry={() => void booksQuery.refetch()} />
        : <p role="status" className="text-xs text-muted">{booksQuery.isPending ? "Loading sportsbooks…" : "No sportsbooks are available."}</p>}
      <p role="status" className="text-xs text-muted">{message}</p>
    </div>
  </div>;
}

export function SettingsPage({ user, onResetBankroll, onResetAll }: { user: User | null; onResetBankroll: () => void; onResetAll: () => void }) {
  const paused = useUpdatesPaused();
  const setPaused = useSetUpdatesPaused();
  const signedIn = useAccount().data?.signedIn ?? false;

  return <section><PageHeading eyebrow="PREFERENCES" title="Settings" subtitle="Your display name, favorite sportsbooks, community profile and data." />
    <div className="grid gap-4 lg:grid-cols-2">
      <DisplayName username={user?.username} />
      <FavoriteSportsbooks />
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-panel p-5">
      <div><h3 className="text-sm font-semibold">Automatic updates</h3><p id="auto-update-hint" className="mt-1 text-xs text-muted">Pause live scores, odds, notifications, and other automatic updates. Manual refresh stays available.</p></div>
      <label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" checked={!paused} onChange={(event) => setPaused(!event.target.checked)} aria-describedby="auto-update-hint" />Update automatically</label>
    </div>
    <div id="preferences" tabIndex={-1} className="scroll-mt-4"><SocialSettings /></div>
    <div className="mt-4 rounded-2xl border border-line bg-panel p-5"><h3 className="text-sm font-semibold">Your data</h3><p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">{signedIn ? "You’re signed in, so your Research Bankroll, bets, research log, favorites and preferences follow your account to any device." : "This browser keeps a private ID that links it to your anonymous profile: Research Bankroll, bets, research log, favorites and preferences. Clearing site data or using another browser starts a new profile. Create an account to keep it."}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface-inset p-4"><p className="text-xs font-semibold text-foreground">Reset Bankroll</p><p className="mt-1 text-[11px] leading-relaxed text-muted">Back to $500. Deletes your bets (open ones too), bankroll history and research credits. Research level, streak, badges, favorites and preferences stay. Shared picks stay published and lose their link to the original bets.</p><button type="button" onClick={onResetBankroll} className="mt-3 flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs hover:border-accent-border"><RotateCcw size={13} />Reset Bankroll</button></div>
        <div className="rounded-xl border border-danger-border bg-danger-subtle p-4"><p className="text-xs font-semibold text-foreground">Reset Application Data</p><p className="mt-1 text-[11px] leading-relaxed text-muted">Deletes your whole profile{signedIn ? " and account" : ""}, including your community profile and picks, and starts a new $500 profile. End any creator subscriptions first.</p><button type="button" onClick={onResetAll} className="mt-3 flex items-center gap-2 rounded-lg border border-danger-border px-3 py-2 text-xs text-danger hover:bg-danger-subtle"><Trash2 size={13} />Reset Application Data</button></div>
      </div>
    </div>
  </section>;
}
