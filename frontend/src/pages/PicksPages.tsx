import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { api } from "../lib/api";
import { useAccount } from "../lib/useAccount";
import type { PostView } from "../lib/socialTypes";
import { FeedItemView } from "../components/social/ActivityFeed";
import { CreatorGrid } from "../components/market/CreatorGrid";
import { PickList } from "../components/market/PickList";
import { PremiumComingSoon } from "../components/market/PremiumComingSoon";
import { PublishPickModal } from "../components/market/PublishPickModal";
import { PicksDisclosure, primaryButton } from "../components/market/marketUi";
import { QueryError } from "../components/QueryError";
import { EmptyState, LoadingBlock, Segmented } from "../components/stats/StatsUi";
import { PageHeading } from "../components/WorkspacePage";

interface PageProps { onProfile: (handle: string) => void; onTail: (post: PostView) => void; onGo: (page: string) => void }
const linkButton = "font-semibold text-accent underline";

/** Whether the signed-in account is an approved creator, without asking when nobody is signed in. */
function useCanSell() {
  const account = useAccount();
  const studio = useQuery({ queryKey: ["studio"], queryFn: api.studio, enabled: account.data?.signedIn === true });
  return account.data?.features.premium === true && studio.data?.status === "approved";
}

/** Everything from the people you follow, and their picks on their own. */
export function FollowingPage({ onProfile, onTail, onGo }: PageProps) {
  const [view, setView] = useState<"activity" | "free" | "premium">("activity");
  const premium = useAccount().data?.features.premium === true;
  const feed = useQuery({ queryKey: ["feed", "following", "all"], queryFn: () => api.feed("following", "all"), enabled: view === "activity" });
  const discover = <>Nothing from people you follow yet. <button type="button" onClick={() => onGo("Discover Creators")} className={linkButton}>Discover creators</button></>;
  return <section>
    <PageHeading eyebrow="CREATORS" title="Following" subtitle="New picks, posts and results from the creators you follow." />
    <div className="mb-4"><Segmented label="Following view" value={view} onChange={setView} options={[{ value: "activity", label: "All activity" }, { value: "free", label: "Free picks" }, ...(premium ? [{ value: "premium" as const, label: "Premium picks" }] : [])]} /></div>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-3">
        {view !== "activity" ? <PickList key={view} base={{ access: view, scope: "following" }} empty={discover} onProfile={onProfile} onTail={onTail} />
          : feed.isPending ? <LoadingBlock label="Loading your feed…" /> : feed.isError && !feed.data ? <QueryError message="Couldn’t load your feed." onRetry={() => void feed.refetch()} />
            : feed.data?.items.length ? feed.data.items.map((item) => <FeedItemView key={`${item.kind}-${item.kind === "post" ? item.post.id : item.kind === "event" ? item.event.id : item.news.id}`} item={item} onProfile={onProfile} onTail={onTail} />)
              : <div className="rounded-2xl border border-line bg-panel"><EmptyState><div>{discover}</div></EmptyState></div>}
      </div>
      <aside aria-label="Popular creators"><p className="mb-3 text-sm font-semibold">Popular creators</p><CreatorGrid query={{ category: "followed" }} limit={4} compact onProfile={onProfile} /></aside>
    </div>
  </section>;
}

export function FreePicksPage({ onProfile, onTail }: PageProps) {
  const [scope, setScope] = useState<"all" | "following" | "saved" | "mine">("all");
  const [publishing, setPublishing] = useState(false);
  const canSell = useCanSell();
  return <section>
    <PageHeading eyebrow="CREATORS" title="Free Picks" subtitle="Open to everyone. Picks from the odds board are graded from final scores." action={<button type="button" onClick={() => setPublishing(true)} className={primaryButton}><Plus size={14} />Publish a pick</button>} />
    <div className="mb-4"><Segmented label="Whose picks" value={scope} onChange={setScope} options={[{ value: "all", label: "Everyone" }, { value: "following", label: "Following" }, { value: "saved", label: "Saved" }, { value: "mine", label: "My picks" }]} /></div>
    <PickList key={scope} base={{ access: "free", scope }} onProfile={onProfile} onTail={onTail}
      empty={scope === "saved" ? "Save a pick to find it here." : scope === "following" ? "No free picks from people you follow." : <>No free picks yet. <button type="button" onClick={() => setPublishing(true)} className={linkButton}>Publish the first one</button></>} />
    <div className="mt-6"><PicksDisclosure /></div>
    {publishing && <PublishPickModal access="free" canSell={canSell} onClose={() => setPublishing(false)} onPublished={() => setScope("mine")} />}
  </section>;
}

export function PremiumPicksPage({ onProfile, onTail, onGo }: PageProps) {
  const [scope, setScope] = useState<"all" | "following" | "saved">("all");
  const account = useAccount();
  const payments = account.data?.features.payments;
  if (account.isPending) { return <LoadingBlock label="Loading Premium Picks…" />; }
  // Closed unless the server says otherwise, including when it can't be reached.
  if (!account.data?.features.premium) {
    return <section>
      <PageHeading eyebrow="CREATORS" title="Premium Picks" subtitle="Nothing is on sale yet. Free picks are open to everyone." />
      <PremiumComingSoon />
      <section aria-label="Creators to follow" className="mt-6"><div className="mb-3 flex items-center justify-between"><p className="text-sm font-semibold">Creators to follow</p><button type="button" onClick={() => onGo("Discover Creators")} className="text-xs font-semibold text-accent">See all</button></div><CreatorGrid query={{ category: "followed" }} limit={3} onProfile={onProfile} /></section>
      <div className="mt-6"><PicksDisclosure /></div>
    </section>;
  }
  return <section>
    <PageHeading eyebrow="CREATORS" title="Premium Picks" subtitle="Picks from approved creators. Subscribe to a creator to read them." />
    {payments && !payments.enabled && <p className="mb-4 rounded-xl border border-info-border bg-info-subtle px-4 py-3 text-xs text-info">{payments.reason} Creators can still give followers free promotional access.</p>}
    <section aria-label="Premium creators" className="mb-6"><div className="mb-3 flex items-center justify-between"><p className="text-sm font-semibold">Premium creators</p><button type="button" onClick={() => onGo("Discover Creators")} className="text-xs font-semibold text-accent">See all</button></div><CreatorGrid query={{ category: "premium" }} limit={3} onProfile={onProfile} /></section>
    <div className="mb-4"><Segmented label="Whose picks" value={scope} onChange={setScope} options={[{ value: "all", label: "All creators" }, { value: "following", label: "Following" }, { value: "saved", label: "Saved" }]} /></div>
    <PickList key={scope} base={{ access: "premium", scope }} empty="No premium picks here yet." onProfile={onProfile} onTail={onTail} />
    <div className="mt-6"><PicksDisclosure paid /></div>
  </section>;
}
