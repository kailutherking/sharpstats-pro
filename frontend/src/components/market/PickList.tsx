import { useState } from "react";
import type { ReactNode } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { PicksQuery } from "../../lib/marketTypes";
import type { OddsSport } from "../../lib/oddsTypes";
import type { PostView } from "../../lib/socialTypes";
import { PickCard } from "../social/PickCard";
import { QueryError } from "../QueryError";
import { EmptyState, inputClass, LoadingBlock } from "../stats/StatsUi";
import { SPORT_OPTIONS } from "./PublishPickModal";
import { quietButton } from "./marketUi";

const MARKETS = ["Moneyline", "Spread", "Total", "Team total", "Player prop"];

/** Published picks with sport, market, status and sort filters, loaded a page at a time. */
export function PickList({ base, empty, onProfile, onTail }: { base: Pick<PicksQuery, "access" | "scope">; empty: ReactNode; onProfile: (handle: string) => void; onTail?: (post: PostView) => void }) {
  const [sport, setSport] = useState<OddsSport | undefined>();
  const [market, setMarket] = useState("");
  const [status, setStatus] = useState<PicksQuery["status"]>();
  const [sort, setSort] = useState<"recent" | "popular">("recent");
  const filters: PicksQuery = { ...base, sport, market: market || undefined, status, sort };
  const list = useInfiniteQuery({ queryKey: ["published-picks", filters], queryFn: ({ pageParam }) => api.publishedPicks({ ...filters, offset: pageParam }), initialPageParam: 0, getNextPageParam: (page) => page.nextOffset });
  const seen = new Set<number>();
  // A pick published while someone scrolls shifts the pages, so the same one can arrive twice.
  const picks = (list.data?.pages ?? []).flatMap((page) => page.picks).filter((pick) => !seen.has(pick.id) && seen.add(pick.id));
  const filtered = Boolean(sport ?? status) || Boolean(market);
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2">
      <select aria-label="Sport" value={sport ?? ""} onChange={(event) => setSport(SPORT_OPTIONS.find((item) => item.value === event.target.value)?.value)} className={inputClass}><option value="">All sports</option>{SPORT_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
      <select aria-label="Market" value={market} onChange={(event) => setMarket(event.target.value)} className={inputClass}><option value="">All markets</option>{MARKETS.map((item) => <option key={item}>{item}</option>)}</select>
      <select aria-label="Status" value={status ?? ""} onChange={(event) => { const { value } = event.target; setStatus(value === "pending" || value === "settled" ? value : undefined); }} className={inputClass}><option value="">Any status</option><option value="pending">Pending</option><option value="settled">Settled</option></select>
      <select aria-label="Sort" value={sort} onChange={(event) => setSort(event.target.value === "popular" ? "popular" : "recent")} className={inputClass}><option value="recent">Newest first</option><option value="popular">Most popular</option></select>
    </div>
    {list.isPending ? <LoadingBlock label="Loading picks…" /> : list.isError && !picks.length ? <QueryError message="Couldn’t load picks." onRetry={() => void list.refetch()} />
      : picks.length ? <div className="grid items-start gap-3 lg:grid-cols-2">{picks.map((post) => <PickCard key={`${post.id}-${post.unlocked}`} post={post} onProfile={onProfile} onTail={onTail} />)}</div>
        : <div className="rounded-2xl border border-line bg-panel"><EmptyState><div>{filtered ? "No picks match these filters." : empty}</div></EmptyState></div>}
    {list.hasNextPage && <button type="button" onClick={() => void list.fetchNextPage()} aria-busy={list.isFetchingNextPage} disabled={list.isFetchingNextPage} className={`${quietButton} w-full`}>{list.isFetchingNextPage ? "Loading…" : "Show more picks"}</button>}
  </div>;
}
