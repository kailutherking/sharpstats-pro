import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { PostView } from "../lib/socialTypes";
import { communityTarget, normalizePath, routes } from "../lib/appRoutes";
import { useNavStore } from "../lib/navStore";
import { Avatar, EmptyState, LoadingBlock, Segmented } from "../components/stats/StatsUi";
import { ActivityFeed } from "../components/social/ActivityFeed";
import { PickCard } from "../components/social/PickCard";
import { Leaderboards } from "../components/social/Leaderboards";
import { ProfileView } from "../components/social/ProfileView";
import { AchievementsPanel } from "../components/social/AchievementsPanel";
import { SearchCombobox } from "../components/SearchCombobox";
import { QueryError } from "../components/QueryError";

type Tab = "feed" | "picks" | "leaderboards" | "profile";
type PickSort = "popular" | "tailed" | "props" | "sharp" | "winners" | "recent";
const PICK_SORTS: Array<{ value: PickSort; label: string }> = [
  { value: "popular", label: "Popular" }, { value: "tailed", label: "Most tailed" }, { value: "props", label: "Trending props" },
  { value: "sharp", label: "Sharp bettors" }, { value: "winners", label: "Top winners" }, { value: "recent", label: "Latest" },
];

function PeopleSearch({ onProfile }: { onProfile: (handle: string) => void }) {
  const [q, setQ] = useState("");
  const term = q.trim();
  const results = useQuery({ queryKey: ["profile-search", term], queryFn: () => api.searchProfiles(term), enabled: term.length >= 2 });
  const options = (results.data?.profiles ?? []).map((profile) => ({
    id: String(profile.userId),
    result: profile,
    title: profile.name,
    detail: `@${profile.handle} · Level ${profile.level}`,
    kind: "Profile",
    image: <Avatar src={profile.avatarUrl} name={profile.name} size={26} />,
  }));
  return <SearchCombobox value={q} onChange={setQ} options={options} className="sm:w-64"
    label="Find bettors" placeholder="Name or handle" maxLength={40}
    status={term.length < 2 ? "Enter at least two characters." : results.isError ? "Couldn’t find bettors." : results.isPending ? "Searching for bettors…" : "No bettors match. Try a different name or handle."}
    onRetry={term.length >= 2 && results.isError ? () => void results.refetch() : undefined}
    onSelect={(profile) => { setQ(""); onProfile(profile.handle); }} />;

}

/** What the address bar asks for: /u/handle, /p/123, or the feed. */
function fromLocation(): { tab: Tab; handle: string | null; postId: number | null } {
  const target = communityTarget(window.location.pathname);
  return { tab: target && "handle" in target ? "profile" : "feed", handle: target && "handle" in target ? target.handle : null, postId: target && "postId" in target ? target.postId : null };
}

/** Workspace → Community: feed, social picks, leaderboards and profiles (yours and others'). */
export function CommunityPage({ myHandle, onTail }: { myHandle: string | null; onTail: (post: PostView) => void }) {
  const [initial] = useState(fromLocation);
  const [tab, setTab] = useState<Tab>(initial.tab);
  const [sort, setSort] = useState<PickSort>("popular");
  const [viewing, setViewing] = useState<string | null>(initial.handle);
  const profileRegion = useRef<HTMLElement>(null);
  const pickFilters = useRef<HTMLDivElement>(null);
  const [focusPost, setFocusPost] = useState<number | null>(initial.postId);
  const target = useNavStore((state) => state.community);
  const consume = useNavStore((state) => state.consumeCommunity);
  useEffect(() => {
    if (!target) { return; }
    if (target.handle) { setViewing(target.handle); setTab("profile"); }
    if (target.postId) { setFocusPost(target.postId); setViewing(null); setTab("feed"); }
    if (target.tab) { setTab(target.tab); setViewing(null); setFocusPost(null); }
    consume();
  }, [target, consume]);
  // Profiles and single posts have their own address, so they can be shared, reloaded and reached with Back.
  useEffect(() => {
    if (target) { return; }
    const path = tab === "profile" && viewing ? `/u/${viewing}` : tab === "feed" && focusPost !== null ? `/p/${focusPost}` : routes.Community.path;
    if (normalizePath(window.location.pathname).toLowerCase() !== path) { window.history.pushState(null, "", path); }
  }, [tab, viewing, focusPost, target]);
  useEffect(() => {
    const onPop = () => {
      const next = fromLocation();
      setTab(next.tab);
      setViewing(next.handle);
      setFocusPost(next.postId);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const picks = useQuery({ queryKey: ["social-picks", sort], queryFn: () => api.picks(sort), enabled: tab === "picks" });
  const focused = useQuery({ queryKey: ["post", focusPost], queryFn: () => api.post(focusPost!), enabled: focusPost !== null });
  const ownProfile = useQuery({ queryKey: ["social-me"], queryFn: api.socialMe, enabled: tab === "profile" && !viewing && !myHandle, staleTime: 60_000 });
  const focusProfile = () => {
    requestAnimationFrame(() => {
      profileRegion.current?.focus({ preventScroll: true });
      profileRegion.current?.scrollIntoView({ block: "start" });
    });
  };
  const openProfile = (handle: string) => {
    setViewing(handle);
    setTab("profile");
    focusProfile();
  };
  const profileHandle = viewing ?? myHandle ?? ownProfile.data?.handle;
  return (
    <section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-[10px] font-bold tracking-[0.17em] text-accent">WORKSPACE</p>
          <h2 className="font-display text-2xl font-extrabold">Community</h2>
          <p className="mt-1.5 text-sm text-muted">Picks, leaderboards and activity from bettors you follow.</p>
        </div>
        <PeopleSearch onProfile={openProfile} />
      </div>
      <div className="mb-4">
        <Segmented<Tab> label="Community view" value={tab} onChange={(next) => { setTab(next); if (next === "profile") { setViewing(null); } }} options={[
          { value: "feed", label: "Feed" }, { value: "picks", label: "Picks" }, { value: "leaderboards", label: "Leaderboards" }, { value: "profile", label: viewing && viewing !== myHandle ? `@${viewing}` : "My profile" },
        ]} />
      </div>
      {tab === "feed" && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-3">
            {focusPost !== null && (focused.isLoading ? <LoadingBlock label="Loading post…" /> : focused.isError && !focused.data
              ? <QueryError message="Couldn’t open this post. It may be private or removed." onRetry={() => void focused.refetch()} />
              : focused.data && <div className="space-y-1"><div className="flex items-center justify-between"><p className="text-[10px] font-bold tracking-wider text-accent">OPENED FROM A LINK</p><button type="button" onClick={() => setFocusPost(null)} className="text-xs font-semibold text-accent">Close</button></div><PickCard key={focusPost} post={focused.data.post} onProfile={openProfile} onTail={onTail} onChanged={(post) => { if (!post) { setFocusPost(null); } }} /></div>)}
            <ActivityFeed onProfile={openProfile} onTail={onTail} />
          </div>
          <div className="hidden xl:block"><AchievementsPanel compact /></div>
        </div>
      )}
      {tab === "picks" && (
        <div className="space-y-3">
          <div ref={pickFilters}><Segmented label="Pick lists" value={sort} onChange={setSort} options={PICK_SORTS} /></div>
          {picks.isLoading ? <LoadingBlock label="Loading picks…" /> : picks.isError && !picks.data ? (
            <QueryError message="Couldn’t load community picks." onRetry={() => void picks.refetch()} />
          ) : picks.data?.picks.length ? (
            <div className="grid gap-3 lg:grid-cols-2">{picks.data.picks.map((post) => <PickCard key={post.id} post={post} onProfile={openProfile} onTail={onTail} />)}</div>
          ) : <div className="rounded-2xl border border-line bg-panel"><EmptyState>{sort === "sharp" ? "No pending picks yet from bettors with at least 10 settled picks and a winning record." : "No picks in this list yet."}{sort !== "recent" && <> <button type="button" onClick={() => {
            setSort("recent");
            requestAnimationFrame(() => pickFilters.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus());
          }} className="font-semibold text-accent underline">Show latest picks</button></>}</EmptyState></div>}
        </div>
      )}
      {tab === "leaderboards" && <Leaderboards onProfile={openProfile} />}
      {tab === "profile" && <section ref={profileRegion} tabIndex={-1} aria-label={viewing && viewing !== myHandle ? `Profile for @${viewing}` : "My profile"} className="space-y-4 [overflow-anchor:none]">
        {profileHandle ? <>
          <ProfileView key={profileHandle} handle={profileHandle} onBack={viewing && viewing !== myHandle ? () => { setViewing(null); focusProfile(); } : undefined} onProfile={openProfile} onTail={onTail} />
          {(!viewing || viewing === myHandle) && <AchievementsPanel />}
        </> : ownProfile.isError ? <QueryError message="Couldn’t load your profile." onRetry={() => void ownProfile.refetch()} /> : <LoadingBlock label="Loading your profile…" />}
      </section>}

    </section>
  );
}
