import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatGlucose, formatShortDate, type GlucoseUnit } from '../lib/units';
import type { ReportSummary } from '../lib/types';

interface TrendChartProps {
  series: ReportSummary['dailySeries'];
  targetLow: number;
  targetHigh: number;
  unit: GlucoseUnit;
  height?: number;
}

export function GlucoseTrendChart({
  series,
  targetLow,
  targetHigh,
  unit,
  height = 250,
}: TrendChartProps) {
  if (series.length === 0) {
    return (
      <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink3)', fontSize: '0.86rem' }}>
        No readings recorded in this period yet.
      </div>
    );
  }

  const data = series.map((d) => ({
    label: formatShortDate(d.date),
    average: d.average,
    highest: d.highest,
    lowest: d.lowest,
  }));

  const maxData = Math.max(targetHigh + 20, ...data.map((d) => d.highest));
  const minData = Math.min(targetLow - 10, ...data.map((d) => d.lowest));
  const niceMin = Math.max(40, Math.floor((minData - 5) / 20) * 20);
  const niceMax = Math.min(600, Math.ceil((maxData + 5) / 20) * 20);

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 24, left: -12, bottom: 4 }}>
          <defs>
            <linearGradient id="dialAccGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--acc)" stopOpacity={0.3} />
              <stop offset="95%" stopColor="var(--acc)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 5" stroke="var(--line2)" vertical={false} />
          <ReferenceArea y1={targetLow} y2={targetHigh} fill="var(--ok)" fillOpacity={0.09} />
          <ReferenceLine y={targetHigh} stroke="var(--ok)" strokeOpacity={0.4} strokeDasharray="4 4" />
          <ReferenceLine y={targetLow} stroke="var(--ok)" strokeOpacity={0.4} strokeDasharray="4 4" />
          <XAxis
            dataKey="label"
            minTickGap={30}
            interval="preserveStartEnd"
            tick={{ fontFamily: 'Plus Jakarta Sans', fontSize: 11, fill: 'var(--ink2)' }}
            axisLine={{ stroke: 'var(--line2)' }}
            tickLine={false}
          />
          <YAxis
            domain={[niceMin, niceMax]}
            tickCount={5}
            tickFormatter={(v) => formatGlucose(v, unit)}
            tick={{ fontFamily: 'JetBrains Mono', fontSize: 10, fill: 'var(--ink2)' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              background: '#1f2433',
              color: '#f2f5fa',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: 14,
              fontFamily: 'Plus Jakarta Sans',
              fontSize: 12,
              fontWeight: 600,
              boxShadow: '0 14px 30px -10px rgba(0,0,0,0.4)',
            }}
            itemStyle={{ color: '#f2f5fa' }}
            labelStyle={{ color: '#d9a4c4', fontWeight: 700, marginBottom: 4 }}
            formatter={(val: unknown, name: string) => [
              `${formatGlucose(Number(val), unit)} ${unit}`,
              name.toUpperCase(),
            ]}
          />
          <Area type="monotone" dataKey="highest" stroke="var(--ink3)" strokeWidth={1.2} strokeDasharray="3 3" fill="none" name="high" />
          <Area
            type="monotone"
            dataKey="average"
            stroke="var(--acc)"
            strokeWidth={2.5}
            fill="url(#dialAccGrad)"
            activeDot={{ r: 5, fill: 'var(--acc)', stroke: 'var(--surface)', strokeWidth: 2.5 }}
            name="avg"
          />
          <Area type="monotone" dataKey="lowest" stroke="var(--ok)" strokeOpacity={0.7} strokeWidth={1.2} strokeDasharray="3 3" fill="none" name="low" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

interface SlotBarChartProps {
  slots: ReportSummary['slots'];
  unit: GlucoseUnit;
  height?: number;
}

export function SlotBarChart({ slots, unit, height = 250 }: SlotBarChartProps) {
  const data = slots.map((s) => ({
    name: s.shortLabel,
    avg: s.average ?? 0,
    count: s.count,
  }));
  const peakIdx = data.reduce((best, cur, i, arr) => (cur.avg > arr[best].avg ? i : best), 0);

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 12, right: 8, left: -14, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 5" stroke="var(--line2)" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fontFamily: 'Plus Jakarta Sans', fontSize: 11, fontWeight: 700, fill: 'var(--ink)' }}
            axisLine={{ stroke: 'var(--line2)' }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v) => formatGlucose(v, unit)}
            tick={{ fontFamily: 'JetBrains Mono', fontSize: 10, fill: 'var(--ink2)' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: 'var(--acc-soft)' }}
            contentStyle={{
              background: '#1f2433',
              color: '#f2f5fa',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: 14,
              fontFamily: 'Plus Jakarta Sans',
              fontSize: 12,
              fontWeight: 600,
            }}
            itemStyle={{ color: '#f2f5fa' }}
            labelStyle={{ color: '#d9a4c4', fontWeight: 700, marginBottom: 4 }}
            formatter={(val: unknown, _name, item) => [
              `${formatGlucose(Number(val), unit)} ${unit} (n=${(item?.payload as { count: number })?.count ?? 0})`,
              'AVG',
            ]}
          />
          <Bar dataKey="avg" radius={[12, 12, 6, 6]} maxBarSize={52}>
            {data.map((_, idx) => (
              <Cell key={idx} fill={idx === peakIdx ? 'var(--acc)' : 'var(--ink3)'} fillOpacity={idx === peakIdx ? 1 : 0.35} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

interface TirBarProps {
  tir: ReportSummary['stats']['timeInRange'];
  targetLow: number;
  targetHigh: number;
}

export function TimeInRangeBar({ tir, targetLow, targetHigh }: TirBarProps) {
  const total = tir.lowCount + tir.inRangeCount + tir.highCount;
  if (total === 0) {
    return (
      <div style={{ fontSize: '0.84rem', color: 'var(--ink3)' }}>
        Log readings to compute Time in Range ({targetLow}–{targetHigh} mg/dL).
      </div>
    );
  }
  const lowPct = Math.round((tir.lowCount / total) * 1000) / 10;
  const highPct = Math.round((tir.highCount / total) * 1000) / 10;
  const inRangePct = Math.max(0, Math.round((100 - lowPct - highPct) * 10) / 10);

  return (
    <div>
      <div
        style={{
          display: 'flex',
          gap: 4,
          padding: 4,
          borderRadius: 999,
          background: 'var(--surface-soft)',
          boxShadow: 'var(--nm-in-sm)',
          height: 20,
        }}
      >
        {lowPct > 0 && <div style={{ width: `${lowPct}%`, background: 'var(--low)', borderRadius: 999 }} title={`Low: ${lowPct}%`} />}
        {inRangePct > 0 && <div style={{ width: `${inRangePct}%`, background: 'var(--ok)', borderRadius: 999 }} title={`In Range: ${inRangePct}%`} />}
        {highPct > 0 && <div style={{ width: `${highPct}%`, background: 'var(--acc)', borderRadius: 999 }} title={`High: ${highPct}%`} />}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, marginTop: 10, fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink2)' }}>
        <span>
          <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: 'var(--low)', marginRight: 6 }} />
          Low &lt;{targetLow}: <strong style={{ color: 'var(--ink)' }}>{lowPct}%</strong> ({tir.lowCount})
        </span>
        <span>
          <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: 'var(--ok)', marginRight: 6 }} />
          In range {targetLow}–{targetHigh}: <strong style={{ color: 'var(--ink)' }}>{inRangePct}%</strong> ({tir.inRangeCount})
        </span>
        <span>
          <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: 'var(--acc)', marginRight: 6 }} />
          High &gt;{targetHigh}: <strong style={{ color: 'var(--ink)' }}>{highPct}%</strong> ({tir.highCount})
        </span>
      </div>
    </div>
  );
}

interface HeatmapProps {
  items: Array<{ date: string; count: number; average: number | null }>;
  unit: GlucoseUnit;
}

export function ConsistencyHeatmap({ items, unit }: HeatmapProps) {
  const lastIdx = items.length - 1;
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 8 }}>
        {items.map((item, idx) => {
          const isToday = idx === lastIdx;
          const bg =
            item.count === 0
              ? 'var(--surface-soft)'
              : item.count === 1
                ? 'var(--acc-soft)'
                : item.count === 2
                  ? 'color-mix(in srgb, var(--acc) 40%, var(--surface))'
                  : item.count === 3
                    ? 'color-mix(in srgb, var(--acc) 72%, var(--surface))'
                    : 'var(--acc)';
          return (
            <div
              key={item.date}
              title={`${item.date}: ${item.count}/4 slots${item.average ? ` · avg ${formatGlucose(item.average, unit)} ${unit}` : ''}`}
              style={{
                aspectRatio: '1',
                borderRadius: '50%',
                background: bg,
                boxShadow: isToday
                  ? '0 0 0 2px var(--surface), 0 0 0 4px var(--ok)'
                  : item.count === 0
                    ? 'var(--nm-in-sm)'
                    : 'var(--nm-out-sm)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.62rem',
                fontWeight: 700,
                color: item.count >= 3 ? 'var(--on-acc)' : 'var(--ink2)',
              }}
            >
              {item.count > 0 ? item.count : ''}
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 14, fontSize: '0.7rem', fontWeight: 600, color: 'var(--ink3)' }}>
        <span>{items[0]?.date ? formatShortDate(items[0].date) : ''}</span>
        <span>0–4 daily slots · Green ring = today</span>
        <span>{items[lastIdx]?.date ? formatShortDate(items[lastIdx].date) : ''}</span>
      </div>
    </div>
  );
}
