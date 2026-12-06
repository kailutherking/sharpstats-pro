import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";

export function StatCard({ title, value, note, icon, positive }: { title: string; value: string; note: string; icon: ReactNode; positive?: boolean }) {
  return (
    <div className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <div className="flex items-start justify-between">
        <div className="min-w-0"><p className="text-xs font-medium text-muted">{title}</p><p className="mt-3 font-display text-2xl font-bold tracking-[-0.02em] tabular-nums text-foreground sm:text-[1.6875rem]">{value}</p></div>
        <div className="rounded-xl border border-line bg-surface-muted p-2.5 text-accent">{icon}</div>
      </div>
      <div className="mt-4 flex items-center gap-1.5 text-xs leading-normal text-muted">
        {positive !== undefined && <span className={positive ? "text-accent" : "text-danger"}>{positive ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}</span>}
        <span>{note}</span>
      </div>
    </div>
  );
}
