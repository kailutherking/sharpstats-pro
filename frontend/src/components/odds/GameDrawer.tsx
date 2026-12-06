import { useRefreshInterval } from "../../lib/autoRefresh";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { QueryError } from "../QueryError";
import { Modal, ModalCloseButton } from "../Modal";
import { api } from "../../lib/api";
import type { BookInfo, MarketCategory, OddsGame, OddsSport, Selection } from "../../lib/oddsTypes";
import { startTime } from "../../lib/oddsFormat";
import { LoadingBlock, Segmented } from "../stats/StatsUi";
import { BookComparison } from "./BookComparison";
import { LiveDot, Notice } from "./OddsUi";

const GROUPS: Array<{ value: MarketCategory | "all"; label: string }> = [
  { value: "all", label: "All" }, { value: "game", label: "Game" }, { value: "period", label: "Periods" }, { value: "team", label: "Team totals" },
  { value: "alternate", label: "Alternates" }, { value: "prop", label: "Player props" },
];

/** Every market for one game: full game, halves/quarters/periods, team totals, alternates and props. */
export function GameDrawer({ sport, gameId, books, keyless, onClose, onHistory }: { sport: OddsSport; gameId: string; books: Array<BookInfo>; keyless: boolean; onClose: () => void; onHistory: (selection: Selection) => void }) {
  const [group, setGroup] = useState<MarketCategory | "all">("all");
  const detail = useQuery({
    queryKey: ["odds-game", sport, gameId, group === "prop"],
    queryFn: () => api.oddsGame(sport, gameId, group === "prop"),
    refetchInterval: useRefreshInterval(60_000),
  });
  const data = detail.data;
  const selections = useMemo(() => (data?.markets ?? []).filter((market) => group === "all" || market.category === group).flatMap((market) => market.selections), [data, group]);
  const games = useMemo(() => new Map<string, OddsGame>(data ? [[data.game.id, data.game]] : []), [data]);
  return (
    <Modal aria-label="Game markets" onClose={onClose} className="modal-drawer w-full sm:w-[min(100%,1100px)] border-s border-line bg-canvas p-4 sm:p-6">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <p className="mb-1 text-[10px] font-bold tracking-[0.17em] text-accent">ALL MARKETS</p>
          <h3 className="flex items-center gap-2 font-display text-lg font-bold wrap-anywhere">{data?.game.label ?? "Game markets"}<LiveDot live={data?.game.status === "live"} /></h3>
          {data && <p className="mt-1 text-[11px] text-muted">{startTime(data.game.commenceTime)} · {data.markets.length} markets · {selections.length} selections</p>}
        </div>
        <ModalCloseButton onClose={onClose} />
      </div>
      <div className="mb-4"><Segmented label="Market group" value={group} onChange={setGroup} options={GROUPS} /></div>
      {keyless && group !== "game" && group !== "all" && <div className="mb-4"><Notice tone="warn">The current source covers full-game lines. Switch to Game to see available prices.</Notice></div>}
      {detail.isPending ? <LoadingBlock label="Loading game markets…" /> : detail.isError && !data ? <QueryError message="Couldn’t load markets for this game." onRetry={() => void detail.refetch()} /> : (
        <BookComparison title="Markets" selections={selections} games={games} books={data?.books ?? books} onHistory={onHistory} groupByGame={false} />
      )}
    </Modal>
  );
}
