import { useMemo } from "react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { Performance } from "../lib/types";

const money = (value: number) => `$${Math.abs(value).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

export function PerformanceChart({ performance, period }: { performance: Performance | null; period: "weekly" | "monthly" }) {
  const data = useMemo(() => {
    const values = period === "weekly" ? performance?.daily ?? [] : performance?.monthly ?? [];
    let running = 0;
    const points: Array<{ label: string; profit: number; balance: number }> = [];
    for (const point of values) {
      const profit = Number(point.profit_loss);
      running += profit;
      points.push({ label: "day" in point ? point.day : point.month, profit, balance: running });
    }
    return points;
  }, [performance, period]);
  return (
    <div className="h-[250px] w-full">
      {data.length ? (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart accessibilityLayer title="Cumulative profit and loss" desc="Use the left and right arrow keys to read each value." data={data} margin={{ top: 10, right: 4, left: -18, bottom: 0 }}>
            <defs><linearGradient id="profitFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--color-chart-primary)" stopOpacity={0.22} /><stop offset="100%" stopColor="var(--color-chart-primary)" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid strokeDasharray="3 5" vertical={false} />
            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--color-muted)", fontSize: 11 }} dy={10} />
            <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--color-muted)", fontSize: 11 }} tickFormatter={(value: number) => `${value < 0 ? "-" : ""}$${Math.abs(value)}`} />
            <Tooltip isAnimationActive={false} contentStyle={{ background: "var(--color-panel)", border: "1px solid var(--color-line)", borderRadius: 12, color: "var(--color-foreground)" }} formatter={(value: number) => [`${value >= 0 ? "+" : "-"}${money(value)}`, "Net P/L"]} labelStyle={{ color: "var(--color-secondary)" }} />
            <Area isAnimationActive={false} type="monotone" dataKey="balance" stroke="var(--color-chart-primary)" strokeWidth={2.5} fill="url(#profitFill)" activeDot={{ r: 4, fill: "var(--color-chart-primary)", stroke: "var(--color-panel)", strokeWidth: 2 }} />
          </AreaChart>
        </ResponsiveContainer>
      ) : <div className="flex h-full items-center justify-center text-sm text-muted">Your profit chart appears after your first graded bet.</div>}
    </div>
  );
}

/** A single-series curve in the same style as the performance chart (profit curve, bankroll curve). */
export function CurveChart({ points, name, empty, signed = false, id }: { points: Array<{ label: string; value: number }>; name: string; empty: string; signed?: boolean; id: string }) {
  const dollars = (value: number) => `${value < 0 ? "-" : signed && value > 0 ? "+" : ""}${money(value)}`;
  return (
    <div className="h-[230px] w-full">
      {points.length ? (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart accessibilityLayer title={name} desc="Use the left and right arrow keys to read each value." data={points} margin={{ top: 10, right: 4, left: -8, bottom: 0 }}>
            <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--color-chart-primary)" stopOpacity={0.22} /><stop offset="100%" stopColor="var(--color-chart-primary)" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid strokeDasharray="3 5" vertical={false} />
            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--color-muted)", fontSize: 11 }} dy={10} minTickGap={24} />
            <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--color-muted)", fontSize: 11 }} tickFormatter={dollars} domain={signed ? ["auto", "auto"] : ["dataMin", "dataMax"]} />
            <Tooltip isAnimationActive={false} contentStyle={{ background: "var(--color-panel)", border: "1px solid var(--color-line)", borderRadius: 12, color: "var(--color-foreground)" }} formatter={(value: number) => [dollars(value), name]} labelStyle={{ color: "var(--color-secondary)" }} />
            <Area isAnimationActive={false} type="monotone" dataKey="value" stroke="var(--color-chart-primary)" strokeWidth={2.5} fill={`url(#${id})`} activeDot={{ r: 4, fill: "var(--color-chart-primary)", stroke: "var(--color-panel)", strokeWidth: 2 }} />
          </AreaChart>
        </ResponsiveContainer>
      ) : <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted">{empty}</div>}
    </div>
  );
}
