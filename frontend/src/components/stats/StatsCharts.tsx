import { useId } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { StatFormat } from "../../lib/statsTypes";
import { formatStat } from "../../lib/statsFormat";
import { EmptyState } from "./StatsUi";

const PRIMARY_SERIES = "var(--color-chart-primary)";
const ALLOWED_SERIES = "var(--color-chart-5)";
export const SERIES_COLORS = ["var(--color-chart-primary)", "var(--color-chart-2)", "var(--color-chart-3)", "var(--color-chart-4)"];
const SERIES_DASHES = [undefined, "6 4", "2 3", "8 3 2 3"];
const axis = { axisLine: false, tickLine: false, tick: { fill: "var(--color-muted)", fontSize: 10 } };
const tooltipStyle = { background: "var(--color-panel)", border: "1px solid var(--color-line)", borderRadius: 12, color: "var(--color-foreground)", fontSize: 12 };

function opponentLabel(label: string, point: unknown): string {
  if (typeof point === "object" && point !== null && "opponent" in point && typeof point.opponent === "string" && point.opponent) {
    return `${label} · ${point.opponent}`;
  }
  return label;
}

export interface TrendPoint {
  label: string;
  value: number | null;
  rolling: number | null;
  opponent: string;
}

/** Game-by-game values against the chosen line, with a rolling five-game average. */
export function PropTrendChart({ points, line, direction, format, label }: { points: Array<TrendPoint>; line: number | null; direction: "over" | "under"; format: StatFormat; label: string }) {
  const missedLine = useId();
  if (!points.some((point) => point.value !== null)) { return <EmptyState>No games logged in this window.</EmptyState>; }
  const hit = (value: number | null) => value !== null && line !== null && (direction === "over" ? value >= line : value <= line);
  return (
    <figure>
      <ResponsiveContainer width="100%" height={260}>
        <ComposedChart accessibilityLayer title={`${label} by game`} desc="Use the left and right arrow keys to read each game." data={points} margin={{ top: 10, right: 6, left: -18, bottom: 0 }}>
          <defs>
            <pattern id={missedLine} patternUnits="userSpaceOnUse" width="6" height="6">
              <rect width="6" height="6" fill="var(--color-panel)" />
              <path d="M-1 1 1-1 M0 6 6 0 M5 7 7 5" stroke="var(--color-danger)" strokeWidth="2" />
            </pattern>
          </defs>
          <CartesianGrid strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="label" {...axis} dy={8} interval="preserveStartEnd" minTickGap={12} />
          <YAxis {...axis} allowDecimals={format !== "int"} />
          <Tooltip
            isAnimationActive={false}
            contentStyle={tooltipStyle}
            labelStyle={{ color: "var(--color-secondary)" }}
            cursor={{ fill: "color-mix(in srgb, var(--color-foreground) 5%, transparent)" }}
            formatter={(value: number, name: string) => [formatStat(value, name === "rolling" ? (format === "int" ? "dec1" : format) : format), name === "rolling" ? "5-game avg" : label]}
            labelFormatter={(text: string, payload) => opponentLabel(text, payload?.[0]?.payload)}
          />
          {line !== null && <ReferenceLine y={line} stroke="var(--color-chart-3)" strokeDasharray="4 4" label={{ value: `Line ${formatStat(line, format)}`, fill: "var(--color-chart-3)", fontSize: 10, position: "insideTopRight" }} />}
          <Bar isAnimationActive={false} dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={26}>
            {points.map((point, index) => <Cell key={index} fill={line === null || hit(point.value) ? PRIMARY_SERIES : `url(#${missedLine})`} />)}
          </Bar>
          <Line isAnimationActive={false} dataKey="rolling" type="monotone" stroke="var(--color-chart-2)" strokeWidth={2} dot={false} connectNulls />
        </ComposedChart>
      </ResponsiveContainer>
      {line !== null && <figcaption className="text-center text-xs text-muted">Solid bars meet the line. Striped bars miss it.</figcaption>}
    </figure>
  );
}

export function HistoryChart({ data, format, label }: { data: Array<{ label: string; value: number | null }>; format: StatFormat; label: string }) {
  if (!data.some((point) => point.value !== null)) { return <EmptyState>No historical seasons available for this stat.</EmptyState>; }
  return (
    <div className="h-[240px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart accessibilityLayer title={`${label} by season`} desc="Use the left and right arrow keys to read each season." data={data} margin={{ top: 10, right: 6, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="label" {...axis} dy={8} />
          <YAxis {...axis} />
          <Tooltip isAnimationActive={false} contentStyle={tooltipStyle} cursor={{ fill: "color-mix(in srgb, var(--color-foreground) 5%, transparent)" }} formatter={(value: number) => [formatStat(value, format), label]} />
          <Bar isAnimationActive={false} dataKey="value" radius={[5, 5, 0, 0]} maxBarSize={38}>
            {data.map((_, index) => <Cell key={index} fill={PRIMARY_SERIES} fillOpacity={index === data.length - 1 ? 1 : 0.8} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TeamScoringChart({ data, pointsLabel }: { data: Array<{ label: string; pointsFor: number; pointsAgainst: number; opponent: string }>; pointsLabel: string }) {
  if (!data.length) { return <EmptyState>No completed games yet this season.</EmptyState>; }
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart accessibilityLayer title={`${pointsLabel} scored and allowed by game`} desc="Use the left and right arrow keys to read each game." data={data} margin={{ top: 10, right: 6, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="label" {...axis} dy={8} interval="preserveStartEnd" minTickGap={12} />
          <YAxis {...axis} />
          <Tooltip isAnimationActive={false} contentStyle={tooltipStyle} labelFormatter={(text: string, payload) => opponentLabel(text, payload?.[0]?.payload)} />
          <Legend wrapperStyle={{ fontSize: 11, color: "var(--color-muted)" }} />
          <Line isAnimationActive={false} name={`${pointsLabel} scored`} dataKey="pointsFor" type="monotone" stroke={PRIMARY_SERIES} strokeWidth={2.5} dot={{ r: 2.5 }} />
          <Line isAnimationActive={false} name={`${pointsLabel} allowed`} dataKey="pointsAgainst" type="monotone" stroke={ALLOWED_SERIES} strokeWidth={2} strokeDasharray="6 4" dot={{ r: 2.5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** One line per compared entity, game index on the x-axis (most recent on the right). */
export function CompareTrendChart({ series, format, label }: { series: Array<{ name: string; values: Array<number | null> }>; format: StatFormat; label: string }) {
  const length = Math.max(0, ...series.map((item) => item.values.length));
  if (!length) { return <EmptyState>No recent games to chart.</EmptyState>; }
  const data = Array.from({ length }, (_, index) => {
    const row: Record<string, number | string | null> = { label: index === length - 1 ? "Latest" : `G-${length - 1 - index}` };
    series.forEach((item) => { row[item.name] = item.values[item.values.length - length + index] ?? null; });
    return row;
  });
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart accessibilityLayer title={`${label} comparison by game`} desc="Use the left and right arrow keys to read each game." data={data} margin={{ top: 10, right: 6, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="label" {...axis} dy={8} />
          <YAxis {...axis} />
          <Tooltip isAnimationActive={false} contentStyle={tooltipStyle} formatter={(value: number, name: string) => [formatStat(value, format), `${name} · ${label}`]} />
          <Legend wrapperStyle={{ fontSize: 11, color: "var(--color-muted)" }} />
          {series.map((item, index) => <Line isAnimationActive={false} key={item.name} dataKey={item.name} type="monotone" stroke={SERIES_COLORS[index % SERIES_COLORS.length]} strokeWidth={2} strokeDasharray={SERIES_DASHES[index % SERIES_DASHES.length]} dot={{ r: 2.5 }} connectNulls />)}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CompareBarChart({ data, format, label }: { data: Array<{ name: string; value: number | null }>; format: StatFormat; label: string }) {
  if (!data.some((item) => item.value !== null)) { return <EmptyState>No values to compare for this stat.</EmptyState>; }
  return (
    <div className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart accessibilityLayer title={`${label} comparison`} desc="Use the left and right arrow keys to read each value." data={data} margin={{ top: 10, right: 6, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="name" {...axis} dy={8} />
          <YAxis {...axis} />
          <Tooltip isAnimationActive={false} contentStyle={tooltipStyle} cursor={{ fill: "color-mix(in srgb, var(--color-foreground) 5%, transparent)" }} formatter={(value: number) => [formatStat(value, format), label]} />
          <Bar isAnimationActive={false} dataKey="value" radius={[5, 5, 0, 0]} maxBarSize={48}>
            {data.map((_, index) => <Cell key={index} fill={SERIES_COLORS[index % SERIES_COLORS.length]} fillOpacity={0.85} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
