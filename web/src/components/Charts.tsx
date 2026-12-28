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
  height = 280,
}: TrendChartProps) {
  if (series.length === 0) {
    return (
      <div
        className="mono"
        style={{
          height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: 0.55,
          fontSize: '0.8rem',
        }}
      >
        No readings recorded in this period yet.
      </div>
    );
  }

  const data = series.map((d) => ({
    label: formatShortDate(d.date),
    rawDate: d.date,
    average: d.average,
    highest: d.highest,
    lowest: d.lowest,
    count: d.count,
  }));

  const maxData = Math.max(targetHigh + 20, ...data.map((d) => d.highest));
  const minData = Math.min(targetLow - 10, ...data.map((d) => d.lowest));

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 26, left: -12, bottom: 4 }}>
          <defs>
            <linearGradient id="sweetyOrangeGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#ff7a2f" stopOpacity={0.42} />
              <stop offset="95%" stopColor="#ff7a2f" stopOpacity={0.04} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(22,13,18,0.12)" vertical={false} />
          <ReferenceArea y1={targetLow} y2={targetHigh} fill="#7be0b0" fillOpacity={0.22} />
          <ReferenceLine y={targetHigh} stroke="#15804d" strokeDasharray="4 4" strokeOpacity={0.55} />
          <ReferenceLine y={targetLow} stroke="#15804d" strokeDasharray="4 4" strokeOpacity={0.55} />
          <XAxis
            dataKey="label"
            minTickGap={30}
            interval="preserveStartEnd"
            tick={{ fontFamily: 'JetBrains Mono', fontSize: 10, fill: '#160d12', opacity: 0.72 }}
            axisLine={{ stroke: 'rgba(22,13,18,0.22)' }}
            tickLine={false}
          />
          <YAxis
            domain={[Math.max(40, Math.floor(minData - 10)), Math.min(600, Math.ceil(maxData + 15))]}
            tickFormatter={(v) => formatGlucose(v, unit)}
            tick={{ fontFamily: 'JetBrains Mono', fontSize: 10, fill: '#160d12', opacity: 0.65 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              background: '#0d0b10',
              color: '#f3eee4',
              border: '2px solid #f3eee4',
              borderRadius: 10,
              fontFamily: 'JetBrains Mono',
              fontSize: 11,
              boxShadow: '4px 4px 0 #ff9ed8',
            }}
            itemStyle={{ color: '#f3eee4', fontWeight: 600 }}
            labelStyle={{ color: '#ff9ed8', fontWeight: 700, marginBottom: 4 }}
            formatter={(val: unknown, name: string) => [
              `${formatGlucose(Number(val), unit)} ${unit}`,
              name.toUpperCase(),
            ]}
          />
          <Area
            type="monotone"
            dataKey="highest"
            stroke="#ff9ed8"
            strokeWidth={1.5}
            strokeDasharray="4 4"
            fill="none"
            name="high"
          />
          <Area
            type="monotone"
            dataKey="average"
            stroke="#160d12"
            strokeWidth={2.5}
            fill="url(#sweetyOrangeGrad)"
            activeDot={{ r: 5, fill: '#ff7a2f', stroke: '#160d12', strokeWidth: 2 }}
            name="avg"
          />
          <Area
            type="monotone"
            dataKey="lowest"
            stroke="#15804d"
            strokeWidth={1.4}
            strokeDasharray="3 3"
            fill="none"
            name="low"
          />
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

const SLOT_COLORS = ['#2a1830', '#ff7a2f', '#e12d4b', '#15804d'];

export function SlotBarChart({ slots, unit, height = 240 }: SlotBarChartProps) {
  const data = slots.map((s) => ({
    name: s.shortLabel,
    fullLabel: s.label,
    avg: s.average ?? 0,
    high: s.highest ?? 0,
    low: s.lowest ?? 0,
    count: s.count,
  }));

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 12, right: 8, left: -14, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(22,13,18,0.12)" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fontFamily: 'JetBrains Mono', fontSize: 11, fontWeight: 700, fill: '#160d12' }}
            axisLine={{ stroke: '#160d12', strokeWidth: 1.5 }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v) => formatGlucose(v, unit)}
            tick={{ fontFamily: 'JetBrains Mono', fontSize: 10, fill: '#160d12', opacity: 0.65 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: 'rgba(255, 122, 47, 0.1)' }}
            contentStyle={{
              background: '#0d0b10',
              color: '#f3eee4',
              border: '2px solid #f3eee4',
              borderRadius: 10,
              fontFamily: 'JetBrains Mono',
              fontSize: 11,
              boxShadow: '4px 4px 0 #ff9ed8',
            }}
            itemStyle={{ color: '#7be0b0', fontWeight: 600 }}
            labelStyle={{ color: '#ff9ed8', fontWeight: 700, marginBottom: 4 }}
            formatter={(val: unknown, _name, item) => [
              `${formatGlucose(Number(val), unit)} ${unit} (n=${(item?.payload as { count: number })?.count ?? 0})`,
              'AVG',
            ]}
          />
          <Bar dataKey="avg" radius={[7, 7, 0, 0]} maxBarSize={58}>
            {data.map((_, idx) => (
              <Cell key={idx} fill={SLOT_COLORS[idx % SLOT_COLORS.length]} stroke="#160d12" strokeWidth={1.5} />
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
      <div className="mono" style={{ fontSize: '0.78rem', opacity: 0.6 }}>
        Log readings to calculate Time in Range ({targetLow}–{targetHigh} mg/dL).
      </div>
    );
  }

  return (
    <div>
      <div
        style={{
          display: 'flex',
          width: '100%',
          height: 22,
          borderRadius: 99,
          overflow: 'hidden',
          border: '2px solid var(--coal)',
        }}
      >
        {tir.lowPct > 0 && (
          <div
            style={{ width: `${tir.lowPct}%`, background: '#ff9ed8' }}
            title={`Low: ${tir.lowPct}% (${tir.lowCount})`}
          />
        )}
        {tir.inRangePct > 0 && (
          <div
            style={{ width: `${tir.inRangePct}%`, background: '#7be0b0' }}
            title={`In Range: ${tir.inRangePct}% (${tir.inRangeCount})`}
          />
        )}
        {tir.highPct > 0 && (
          <div
            style={{ width: `${tir.highPct}%`, background: '#ff7a2f' }}
            title={`High: ${tir.highPct}% (${tir.highCount})`}
          />
        )}
      </div>
      <div
        className="mono"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: 10,
          marginTop: 10,
          fontSize: '0.72rem',
          fontWeight: 700,
        }}
      >
        <span>
          <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: '50%', background: '#ff9ed8', border: '1px solid #160d12', marginRight: 6 }} />
          LOW &lt;{targetLow}: {tir.lowPct}% ({tir.lowCount})
        </span>
        <span>
          <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: '50%', background: '#7be0b0', border: '1px solid #160d12', marginRight: 6 }} />
          IN RANGE {targetLow}–{targetHigh}: {tir.inRangePct}% ({tir.inRangeCount})
        </span>
        <span>
          <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: '50%', background: '#ff7a2f', border: '1px solid #160d12', marginRight: 6 }} />
          HIGH &gt;{targetHigh}: {tir.highPct}% ({tir.highCount})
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
  const getCellBg = (count: number) => {
    if (count === 0) return 'rgba(22, 13, 18, 0.08)';
    if (count === 1) return '#ffe3d1';
    if (count === 2) return '#ffb380';
    if (count === 3) return '#ff7a2f';
    return '#7be0b0';
  };

  return (
    <div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(15px, 1fr))',
          gap: 5,
        }}
      >
        {items.map((item) => (
          <div
            key={item.date}
            title={`${item.date}: ${item.count}/4 slots${item.average ? ` · avg ${formatGlucose(item.average, unit)} ${unit}` : ''}`}
            style={{
              aspectRatio: '1',
              borderRadius: 4,
              background: getCellBg(item.count),
              border: item.count === 4 ? '1.5px solid #160d12' : '1px solid rgba(22,13,18,0.14)',
              transition: 'transform 100ms ease',
            }}
          />
        ))}
      </div>
      <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, fontSize: '0.67rem', opacity: 0.65 }}>
        <span>{items[0]?.date ? formatShortDate(items[0].date) : ''}</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          0
          {[0, 1, 2, 3, 4].map((c) => (
            <span
              key={c}
              style={{
                width: 10,
                height: 10,
                borderRadius: 2,
                background: getCellBg(c),
                border: '1px solid rgba(22,13,18,0.2)',
                display: 'inline-block',
              }}
            />
          ))}
          4/4 slots
        </span>
        <span>{items[items.length - 1]?.date ? formatShortDate(items[items.length - 1].date) : ''}</span>
      </div>
    </div>
  );
}
