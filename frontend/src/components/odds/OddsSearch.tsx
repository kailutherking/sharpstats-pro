import { useEffect, useState } from "react";
import { SearchCombobox } from "../SearchCombobox";
import { api } from "../../lib/api";
import type { SearchResult } from "../../lib/oddsTypes";

const KIND_LABELS: Record<SearchResult["kind"], string> = { game: "Game", team: "Team", player: "Player", prop: "Prop", market: "Market", sportsbook: "Sportsbook" };

/** Global search across games, teams, players, props, markets and sportsbooks in every loaded league. */
export function OddsSearch({ value, onChange, onPick }: { value: string; onChange: (value: string) => void; onPick: (result: SearchResult) => void }) {
  const [response, setResponse] = useState<{ value: string; results: Array<SearchResult>; failed: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const q = value.trim();
    if (q.length < 2) { return; }
    let cancelled = false;
    const timer = setTimeout(() => {
      api.oddsSearch(q).then(
        (data) => { if (!cancelled) { setResponse({ value, results: data.results, failed: false }); } },
        () => { if (!cancelled) { setResponse({ value, results: [], failed: true }); } },
      );
    }, 200);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [value, attempt]);

  const current = response?.value === value ? response : null;
  const status = !current ? "Searching odds…" : current.failed ? "Could not search odds." : "No matching odds results.";
  return <SearchCombobox
    value={value}
    onChange={(nextValue) => { setResponse(null); onChange(nextValue); }}
    label="Search games, players, teams, markets, sportsbooks and props"
    placeholder="Search game, player, team, market, book…"
    className="sm:w-80"
    status={status}
    onRetry={current?.failed ? () => { setResponse(null); setAttempt((previous) => previous + 1); } : undefined}
    options={(current?.results ?? []).map((result, index) => ({
      id: `${result.kind}-${result.label}-${result.gameId ?? ""}-${result.market ?? ""}-${index}`,
      result,
      title: result.label,
      detail: result.detail,
      kind: KIND_LABELS[result.kind],
    }))}
    onSelect={onPick}
  />;
}
