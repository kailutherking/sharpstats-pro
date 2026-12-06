import { useQuery } from "@tanstack/react-query";
import { Flame } from "lucide-react";
import { api } from "../../lib/api";
import { QueryError } from "../QueryError";
import { LoadingBlock, Panel } from "../stats/StatsUi";
import { BadgeIcon, XpBar } from "./socialUi";

/** Research level, XP, research streak and every badge (research, betting, community) with progress. */
export function AchievementsPanel({ compact = false }: { compact?: boolean }) {
  const query = useQuery({ queryKey: ["achievements"], queryFn: api.achievements });
  const data = query.data;
  if (query.isLoading) { return <LoadingBlock label="Loading badges and progress…" />; }
  if (!data) { return <QueryError message="Couldn’t load badges and progress." onRetry={() => void query.refetch()} />; }
  return (
    <Panel title="Research level & badges" subtitle={`Level ${data.level.level} ${data.level.rank} · ${data.xp.toLocaleString()} XP total · ${data.badges.filter((badge) => badge.earned).length}/${data.badges.length} badges`}>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <XpBar current={data.level.current} next={data.level.next} level={data.level.level} />
        <span className="flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-[11px] text-muted"><Flame size={13} className="text-caution" />{data.streak.days}-day research streak · best {data.streak.best}</span>
      </div>
      <div className={`mt-4 grid gap-2 ${compact ? "grid-cols-1" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
        {(compact
          // Sidebar: earned badges, then the four closest to being earned.
          ? [...data.badges.filter((badge) => badge.earned), ...data.badges.filter((badge) => !badge.earned).sort((a, b) => b.progress / b.target - a.progress / a.target).slice(0, 4)]
          : data.badges).map((badge) => (
          <div key={badge.key} className={`rounded-xl border p-3 ${badge.earned ? "border-accent-border bg-accent-subtle" : "border-line bg-surface-inset"}`}>
            <div className="flex items-center gap-2">
              <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${badge.earned ? "bg-accent-solid text-on-accent" : "bg-surface-muted text-muted"}`}><BadgeIcon icon={badge.icon} /></span>
              <div className="min-w-0"><p className={`text-xs font-semibold ${badge.earned ? "text-accent" : "text-foreground"}`}>{badge.name}</p><p className="text-[10px] text-muted">+{badge.xp} XP{badge.earnedAt ? ` · ${new Date(badge.earnedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : ""}</p></div>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-secondary">{badge.description}</p>
            {!badge.earned && <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-muted"><div className="h-full bg-accent" style={{ width: `${(badge.progress / badge.target) * 100}%` }} /></div>}
            <p className="mt-1 text-[10px] text-muted">{badge.detail}</p>
          </div>
        ))}
      </div>
      {!compact && <p className="mt-3 text-[10px] text-muted">XP: 5 per bet tracked, 5 per settled bet, +10 per win, 10 per pick shared, 2 per reaction or comment received, 5 per day visited, plus badge bonuses. Levels need 100, 300, 600… XP.</p>}
    </Panel>
  );
}
