import type { ReactNode } from "react";

export function MetricTile({ label, value, icon, note }: { label: string; value: string; icon: ReactNode; note?: string }) {
  return <div className="min-w-0 rounded-2xl border border-line bg-panel p-5"><div className="flex justify-between gap-2 text-muted"><span className="min-w-0 text-xs wrap-anywhere">{label}</span><span className="shrink-0 text-accent">{icon}</span></div><p className="mt-4 font-display text-2xl font-bold wrap-anywhere tabular-nums">{value}</p>{note && <p className="mt-1 text-xs wrap-anywhere text-muted">{note}</p>}</div>;
}
export function PageHeading({ eyebrow, title, subtitle, action }: { eyebrow: string; title: string; subtitle: string; action?: ReactNode }) {
  return <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-[10px] font-bold tracking-[0.17em] text-accent">{eyebrow}</p><h2 className="font-display text-2xl font-extrabold">{title}</h2><p className="mt-1.5 text-sm text-muted">{subtitle}</p></div>{action}</div>;
}
