import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { EmptyState } from "../stats/StatsUi";

/** One series over time, in the same style as the app's other curves. */
export function TrendChart({ name, points, format, empty }: { name: string; points: Array<{ label: string; value: number }>; format: (value: number) => string; empty: string }) {
  if (points.length < 2) { return <EmptyState>{empty}</EmptyState>; }
  return <div className="h-[210px] w-full"><ResponsiveContainer width="100%" height="100%">
    <AreaChart accessibilityLayer title={name} desc="Use the left and right arrow keys to read each value." data={points} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 5" vertical={false} />
      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--color-muted)", fontSize: 11 }} dy={8} minTickGap={24} />
      <YAxis axisLine={false} tickLine={false} width={64} tick={{ fill: "var(--color-muted)", fontSize: 11 }} tickFormatter={format} />
      <Tooltip isAnimationActive={false} contentStyle={{ background: "var(--color-panel)", border: "1px solid var(--color-line)", borderRadius: 12, color: "var(--color-foreground)", fontSize: 12 }} formatter={(value: number) => [format(value), name]} labelStyle={{ color: "var(--color-secondary)" }} />
      <Area isAnimationActive={false} type="linear" dataKey="value" stroke="var(--color-chart-primary)" strokeWidth={2} fill="var(--color-chart-primary)" fillOpacity={0.12} />
    </AreaChart>
  </ResponsiveContainer></div>;
}
