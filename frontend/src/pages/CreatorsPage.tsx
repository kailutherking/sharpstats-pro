import { useDeferredValue, useState } from "react";
import type { DiscoverCategory, DiscoverSort, PreferredMarket } from "../lib/marketTypes";
import type { OddsSport } from "../lib/oddsTypes";
import { CreatorGrid } from "../components/market/CreatorGrid";
import { SPORT_OPTIONS } from "../components/market/PublishPickModal";
import { PicksDisclosure } from "../components/market/marketUi";
import { inputClass, Segmented } from "../components/stats/StatsUi";
import { PageHeading } from "../components/WorkspacePage";

const CATEGORIES: Array<{ value: DiscoverCategory; label: string }> = [
  { value: "all", label: "All" }, { value: "trending", label: "Trending" }, { value: "new", label: "New" }, { value: "free", label: "Free picks" }, { value: "premium", label: "Premium" }, { value: "followed", label: "Most followed" },
];
const SORTS: Array<{ value: DiscoverSort; label: string }> = [
  { value: "trending", label: "Trending" }, { value: "followers", label: "Followers" }, { value: "picks", label: "Number of picks" }, { value: "roi", label: "Verified ROI" }, { value: "price", label: "Lowest price" }, { value: "recent", label: "Recent activity" },
];
export const MARKET_OPTIONS: Array<{ value: PreferredMarket; label: string }> = [
  { value: "moneyline", label: "Moneyline" }, { value: "spread", label: "Spread" }, { value: "total", label: "Total" }, { value: "team_total", label: "Team total" }, { value: "player_prop", label: "Player props" },
];
const PRICES = [999, 1999, 2999];

export function CreatorsPage({ onProfile }: { onProfile: (handle: string) => void }) {
  const [category, setCategory] = useState<DiscoverCategory>("all");
  const [sort, setSort] = useState<DiscoverSort | undefined>();
  const [sport, setSport] = useState<OddsSport | undefined>();
  const [market, setMarket] = useState<PreferredMarket | undefined>();
  const [maxPriceCents, setMaxPrice] = useState<number | undefined>();
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim()) || undefined;
  return <section>
    <PageHeading eyebrow="CREATORS" title="Discover Creators" subtitle="Compare creators by verified results, sample size and price." />
    <div className="mb-3"><Segmented label="Category" value={category} onChange={setCategory} options={CATEGORIES} /></div>
    <div className="mb-4 flex flex-wrap gap-2">
      <input type="search" aria-label="Search creators" placeholder="Name or handle" value={search} onChange={(event) => setSearch(event.target.value)} maxLength={40} className={`${inputClass} w-full sm:w-52`} />
      <select aria-label="Sport" value={sport ?? ""} onChange={(event) => setSport(SPORT_OPTIONS.find((item) => item.value === event.target.value)?.value)} className={inputClass}><option value="">All sports</option>{SPORT_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
      <select aria-label="Market" value={market ?? ""} onChange={(event) => setMarket(MARKET_OPTIONS.find((item) => item.value === event.target.value)?.value)} className={inputClass}><option value="">All markets</option>{MARKET_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
      <select aria-label="Price" value={maxPriceCents ?? ""} onChange={(event) => setMaxPrice(Number(event.target.value) || undefined)} className={inputClass}><option value="">Any price</option>{PRICES.map((price) => <option key={price} value={price}>Up to ${(price / 100).toFixed(2)}/mo</option>)}</select>
      <select aria-label="Sort" value={sort ?? ""} onChange={(event) => setSort(SORTS.find((item) => item.value === event.target.value)?.value)} className={inputClass}><option value="">Default order</option>{SORTS.map((item) => <option key={item.value} value={item.value}>Sort: {item.label}</option>)}</select>
    </div>
    <p className="mb-4 text-xs text-muted">A verified record counts only picks published before the game and graded from the final score, including ones a creator later hid. Creators with fewer than 20 results aren&apos;t ranked by ROI.</p>
    <CreatorGrid query={{ category, sort, sport, market, maxPriceCents, q }} onProfile={onProfile} />
    <div className="mt-6"><PicksDisclosure paid /></div>
  </section>;
}
