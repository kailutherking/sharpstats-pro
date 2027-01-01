import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { League } from "../../lib/statsTypes";
import type { PreferredMarket } from "../../lib/marketTypes";
import type { MyProfile, NotificationType } from "../../lib/socialTypes";
import { QueryError } from "../QueryError";
import { useAccount } from "../../lib/useAccount";
import { inputClass, LoadingBlock } from "../stats/StatsUi";
import { SocialLinksEditor } from "./SocialLinksEditor";

const NOTIFICATION_LABELS: Array<[NotificationType, string, string]> = [
  ["prop_hit", "Player prop hits", "A tracked prop wins during the game or at the final score"],
  ["bet_result", "Bet results", "A bet settles"],
  ["injury", "Injury updates", "Players and teams you follow; injury alert rules"],
  ["line_move", "Line movement", "Matches for your line-move, steam and sharp rules"],
  ["odds_change", "Odds changes", "Best-price and CLV rule matches"],
  ["positive_ev", "Positive EV", "Matches for your +EV rules"],
  ["arbitrage", "Arbitrage", "Matches for your arbitrage rules"],
  ["following_pick", "Free picks", "People you follow publish a free pick"],
  ["premium_pick", "Premium picks", "Creators you subscribe to publish a premium pick"],
  ["pick_settled", "Pick results", "Your published picks and picks you saved settle"],
  ["subscription", "Subscriptions", "New subscribers, renewals and cancellations"],
  ["payment_failed", "Failed payments", ""],
  ["creator_status", "Creator account", "Application decisions"],
  ["comment_reply", "Creator replies", "A creator answers a discussion you joined"],
  ["follower", "New followers", ""],
  ["reaction", "Reactions on your picks", "Likes, tails, fades"],
  ["comment", "Comments on your picks", ""],
  ["streak", "Research streak", "Research streak milestones"],
  ["achievement", "Badges", "New badges and level-ups"],
];
type ProfileDraft = Pick<MyProfile, "handle" | "bio" | "avatarUrl" | "favoriteSports" | "preferredMarkets" | "isPublic">;
const EMPTY_PROFILE: ProfileDraft = { handle: "", bio: "", avatarUrl: null, favoriteSports: [], preferredMarkets: [], isPublic: true };
const MARKETS: Array<{ value: PreferredMarket; label: string }> = [{ value: "moneyline", label: "Moneyline" }, { value: "spread", label: "Spread" }, { value: "total", label: "Total" }, { value: "team_total", label: "Team total" }, { value: "player_prop", label: "Player props" }];
const SPORTS: Array<League> = ["nba", "nfl", "mlb", "nhl", "ncaab"];

/** Email copies of a few notification types, for signed-in accounts on servers that can send email. */
function EmailSettings() {
  const queryClient = useQueryClient();
  const account = useAccount();
  const available = account.data?.signedIn === true && account.data.features.email;
  const prefs = useQuery({ queryKey: ["email-preferences"], queryFn: api.emailPreferences, enabled: available });
  const [error, setError] = useState("");
  async function toggle(type: NotificationType, value: boolean) {
    setError("");
    try { queryClient.setQueryData(["email-preferences"], await api.setEmailPreferences({ [type]: value })); }
    catch { setError("Couldn’t save this email preference. Try again."); }
  }
  return <div className="rounded-2xl border border-line bg-panel p-5">
    <h3 className="text-sm font-semibold">Email</h3>
    <p className="mt-1 text-xs text-muted">{available ? account.data?.emailVerified ? "Also send these by email. Emails about premium picks never include the pick." : "Confirm your email address to start receiving these." : account.data?.signedIn ? "This server can’t send email yet." : "Create an account to get notifications by email."}</p>
    {available && (prefs.isError ? <QueryError message="Couldn’t load email preferences." onRetry={() => void prefs.refetch()} /> : <div className="mt-3 divide-y divide-line">{NOTIFICATION_LABELS.map(([type, label]) => prefs.data && type in prefs.data.preferences && <label key={type} className="flex min-h-[44px] items-center justify-between gap-3 py-2 text-xs">{label}<input type="checkbox" checked={prefs.data?.preferences[type] ?? false} onChange={(event) => void toggle(type, event.target.checked)} className="h-4 w-4 shrink-0 accent-checked" /></label>)}</div>)}
    {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
  </div>;
}

/** Public profile (handle, bio, favorite sports, visibility) and notification switches. */
export function SocialSettings() {
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: ["social-me"], queryFn: api.socialMe });
  const prefs = useQuery({ queryKey: ["notification-preferences"], queryFn: api.notificationPreferences });
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const form = draft ?? (me.data ? {
    handle: me.data.handle, bio: me.data.bio, avatarUrl: me.data.avatarUrl, favoriteSports: me.data.favoriteSports, preferredMarkets: me.data.preferredMarkets, isPublic: me.data.isPublic,
  } : EMPTY_PROFILE);
  const [message, setMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [handleError, setHandleError] = useState("");
  const [notificationError, setNotificationError] = useState<{ type: NotificationType; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingNotification, setPendingNotification] = useState<NotificationType | null>(null);
  async function save() {
    if (saving || !draft) { return; }
    setMessage("");
    setProfileError("");
    setHandleError("");
    const handle = form.handle.trim();
    if (!/^[a-z0-9_]{3,30}$/.test(handle)) {
      setHandleError("Use 3–30 lowercase letters, numbers or underscores.");
      return;
    }
    setSaving(true);
    try {
      const next = await api.updateSocialMe({ ...form, handle, avatarUrl: form.avatarUrl?.trim() || null });
      await queryClient.cancelQueries({ queryKey: ["social-me"] });
      queryClient.setQueryData<MyProfile>(["social-me"], next);
      setDraft((current) => current === draft ? null : current);
      void queryClient.invalidateQueries({ queryKey: ["profile"] });
      setMessage("Profile saved.");
    } catch (error) {
      if (error instanceof Error && error.message === "That handle is taken.") {
        setHandleError("That handle is taken. Choose a different handle.");
      } else {
        setProfileError(error instanceof Error ? error.message : "Couldn’t save your profile. Try again.");
      }
    } finally {
      setSaving(false);
    }
  }
  async function toggle(type: NotificationType, value: boolean) {
    if (pendingNotification) { return; }
    setPendingNotification(type);
    setNotificationError(null);
    try {
      const result = await api.setNotificationPreferences({ [type]: value });
      queryClient.setQueryData(["notification-preferences"], result);
    } catch {
      setNotificationError({ type, message: "Couldn’t save this notification preference. Try again." });
    } finally {
      setPendingNotification(null);
    }
  }
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-line bg-panel p-5">
        <h3 className="text-sm font-semibold">Community profile</h3>
        <p className="mt-1 text-xs text-muted">How you appear on picks, leaderboards and your public profile. Your bet history and dollar amounts are never shown.</p>
        {me.isLoading ? <LoadingBlock label="Loading community profile…" /> : me.isError && !me.data ? <QueryError message="Couldn’t load your community profile." onRetry={() => void me.refetch()} /> : <>
        <label className="mt-4 block text-xs text-muted">Handle
          <span className="mt-2 flex items-center rounded-lg border border-control bg-surface-sunken px-3 focus-within:border-focus"><span aria-hidden="true" className="text-sm text-muted">@</span><input value={form.handle} onChange={(event) => { setHandleError(""); setDraft({ ...form, handle: event.target.value.toLowerCase() }); }} aria-describedby={handleError ? "profile-handle-help profile-handle-error" : "profile-handle-help"} aria-invalid={Boolean(handleError)} maxLength={30} autoComplete="username" placeholder="court_reader" className="w-full bg-transparent px-1 py-2.5 text-sm text-foreground" /></span>
        </label>
        <p id="profile-handle-help" className="mt-1 text-xs text-muted">Use 3–30 lowercase letters, numbers or underscores.</p>
        {handleError && <p id="profile-handle-error" role="alert" className="mt-1 text-xs text-danger">{handleError}</p>}
        <label className="mt-3 block text-xs text-muted">Bio<textarea value={form.bio} onChange={(event) => setDraft({ ...form, bio: event.target.value })} maxLength={280} rows={2} className={`${inputClass} mt-2 w-full resize-none`} /></label>
        <label className="mt-3 block text-xs text-muted">Profile picture link (https)<input type="url" value={form.avatarUrl ?? ""} onChange={(event) => setDraft({ ...form, avatarUrl: event.target.value })} maxLength={500} placeholder="https://…" className={`${inputClass} mt-2 w-full`} /></label>
        <p className="mt-3 text-xs text-muted">Favorite sports</p>
        <div className="mt-2 flex flex-wrap gap-1.5">{SPORTS.map((sport) => {
          const on = form.favoriteSports.includes(sport);
          return <button key={sport} type="button" aria-pressed={on} onClick={() => setDraft({ ...form, favoriteSports: on ? form.favoriteSports.filter((item) => item !== sport) : [...form.favoriteSports, sport] })} className={`min-h-[36px] rounded-lg border px-3 text-xs font-bold ${on ? "border-selection-edge bg-accent-subtle text-accent" : "border-line text-muted"}`}>{sport.toUpperCase()}</button>;
        })}</div>
        <p className="mt-3 text-xs text-muted">Preferred markets</p>
        <div className="mt-2 flex flex-wrap gap-1.5">{MARKETS.map((market) => {
          const on = form.preferredMarkets.includes(market.value);
          return <button key={market.value} type="button" aria-pressed={on} onClick={() => setDraft({ ...form, preferredMarkets: on ? form.preferredMarkets.filter((item) => item !== market.value) : [...form.preferredMarkets, market.value] })} className={`min-h-[36px] rounded-lg border px-3 text-xs font-bold ${on ? "border-selection-edge bg-accent-subtle text-accent" : "border-line text-muted"}`}>{market.label}</button>;
        })}</div>
        <label className="mt-4 flex items-center justify-between gap-3 text-xs"><span><span className="block text-foreground">Show public profile</span><span className="text-muted">Lets others see your profile and eligible picks, including on leaderboards.</span></span><input type="checkbox" checked={form.isPublic} onChange={(event) => setDraft({ ...form, isPublic: event.target.checked })} className="h-4 w-4 shrink-0 accent-checked" /></label>
        <button type="button" onClick={() => void save()} aria-busy={saving} aria-disabled={saving || !draft} className="mt-4 rounded-lg bg-accent-solid px-4 py-2.5 text-xs font-bold text-on-accent aria-disabled:opacity-60">{saving ? "Saving profile…" : "Save profile"}</button>
        <div role="status">{message && <p className="mt-2 text-xs text-muted">{message}{draft && " You have unsaved changes."}</p>}</div>
        {profileError && <p role="alert" className="mt-2 text-xs text-danger">{profileError}</p>}
        </>}
      </div>
      <div className="rounded-2xl border border-line bg-panel p-5">
        <h3 className="text-sm font-semibold">Notifications</h3>
        <p className="mt-1 text-xs text-muted">Choose what reaches your notification center. Odds alerts follow your rules on the Odds screen.</p>
        {prefs.isLoading ? <LoadingBlock label="Loading notification preferences…" /> : prefs.isError && !prefs.data ? <QueryError message="Couldn’t load notification preferences." onRetry={() => void prefs.refetch()} /> : <div className="mt-4 divide-y divide-line">
          {NOTIFICATION_LABELS.map(([type, label, hint]) => (
            <div key={type}>
              <label className="flex min-h-[44px] items-center justify-between gap-3 py-2 text-xs">
                <span><span className="block text-foreground">{label}</span>{hint && <span className="text-[11px] text-muted">{hint}</span>}</span>
                <input type="checkbox" checked={prefs.data?.preferences[type] ?? true} disabled={pendingNotification !== null} onChange={(event) => void toggle(type, event.target.checked)} className="h-4 w-4 shrink-0 accent-checked" />
              </label>
              {pendingNotification === type && <p role="status" className="pb-2 text-xs text-muted">Saving preference…</p>}
              {notificationError?.type === type && <p role="alert" className="pb-2 text-xs text-danger">{notificationError.message}</p>}
            </div>
          ))}
        </div>}
      </div>
      <SocialLinksEditor />
      <EmailSettings />
    </div>
  );
}
