import { useCallback, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { formatGlucose, getGlucoseStatus, mgdlToMmol, type GlucoseUnit } from '../lib/units';

interface GlucoseDialProps {
  value: number; // integer 40–600 mg/dL
  onChange: (nextValue: number) => void;
  min?: number;
  max?: number;
  step?: number;
  size?: number;
  unit?: GlucoseUnit;
  eyebrow?: string;
  subtitle?: string;
  targetLow?: number;
  targetHigh?: number;
  showControls?: boolean;
}

// 270-degree sweep from 135° (bottom-left) clockwise to 405° (bottom-right)
const START_ANGLE = 135;
const SWEEP_ANGLE = 270;

function polar(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polar(cx, cy, r, endAngle);
  const end = polar(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? 0 : 1;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

/**
 * Interactive draggable circular rotary dial cloned directly from Forma #81 "Dial" (softui).
 * Supports pointer drag, touch drag, -/+ buttons, and arrow keys.
 */
export function GlucoseDial({
  value,
  onChange,
  min = 40,
  max = 600,
  step = 1,
  size = 330,
  unit = 'mg/dL',
  eyebrow = 'GLUCOSE READING',
  subtitle,
  targetLow = 70,
  targetHigh = 180,
  showControls = true,
}: GlucoseDialProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const clamped = Math.max(min, Math.min(max, Math.round(value)));
  const ratio = (clamped - min) / (max - min);
  const currentAngle = START_ANGLE + ratio * SWEEP_ANGLE;
  const status = getGlucoseStatus(clamped, targetLow, targetHigh);

  const arcColor =
    status.key === 'low'
      ? 'var(--low)'
      : status.key === 'critical'
        ? 'var(--high)'
        : status.key === 'high'
          ? 'var(--acc)'
          : 'var(--ok)';

  const cx = 150;
  const cy = 150;
  const tickOuter = 112;
  const tickInnerMajor = 96;
  const tickInnerMinor = 102;
  const arcRadius = 116;

  const updateFromClientXY = useCallback(
    (clientX: number, clientY: number) => {
      const el = svgRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const dx = clientX - centerX;
      const dy = clientY - centerY;
      // Compute angle where 0° is top (12 o'clock), increasing clockwise
      let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
      if (deg < 0) deg += 360;

      // Map 135°..360° and 0°..45° (with bottom deadzone snapping cleanly to 40/600)
      let rel = deg - START_ANGLE;
      if (rel < 0) rel += 360;
      if (rel > SWEEP_ANGLE) {
        const distToMax = rel - SWEEP_ANGLE;
        const distToMin = 360 - rel;
        rel = distToMax < distToMin ? SWEEP_ANGLE : 0;
      }

      const nextRatio = Math.max(0, Math.min(1, rel / SWEEP_ANGLE));
      const nextVal = Math.round((min + nextRatio * (max - min)) / step) * step;
      onChange(Math.max(min, Math.min(max, nextVal)));
    },
    [min, max, step, onChange],
  );

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientXY(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    updateFromClientXY(e.clientX, e.clientY);
  };

  const handlePointerUp = () => setDragging(false);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const bigStep = e.shiftKey ? 10 : step;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(Math.min(max, clamped + bigStep));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(Math.max(min, clamped - bigStep));
    }
  };

  const ticks = Array.from({ length: 37 }, (_, i) => {
    const frac = i / 36;
    const angle = START_ANGLE + frac * SWEEP_ANGLE;
    const major = i % 6 === 0;
    const active = frac <= ratio;
    const p1 = polar(cx, cy, tickOuter, angle);
    const p2 = polar(cx, cy, major ? tickInnerMajor : tickInnerMinor, angle);
    return { i, p1, p2, major, active };
  });

  const thumb = polar(cx, cy, arcRadius - 18, currentAngle);
  const labelMid = polar(cx, cy, 138, START_ANGLE + SWEEP_ANGLE * 0.5);
  const labelMin = polar(cx, cy, 138, START_ANGLE);
  const labelMax = polar(cx, cy, 138, START_ANGLE + SWEEP_ANGLE);

  const mid = Math.round((min + max) / 2);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: showControls ? 18 : 0,
        userSelect: 'none',
      }}
    >
      <div
        role="slider"
        tabIndex={0}
        aria-label="Glucose value rotary dial"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clamped}
        onKeyDown={handleKeyDown}
        style={{
          position: 'relative',
          width: size,
          height: size,
          maxWidth: '100%',
          aspectRatio: '1',
          borderRadius: '50%',
          background: 'var(--surface)',
          boxShadow: 'var(--nm-out-lg)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          outline: 'none',
        }}
      >
        {/* Subtle recessed inner moat */}
        <div
          style={{
            position: 'absolute',
            inset: '11%',
            borderRadius: '50%',
            background: 'var(--surface)',
            boxShadow: 'var(--nm-in)',
            pointerEvents: 'none',
          }}
        />

        {/* Raised center cap */}
        <div
          style={{
            position: 'absolute',
            inset: '27%',
            borderRadius: '50%',
            background: 'var(--surface)',
            boxShadow: 'var(--nm-out)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            padding: 12,
            pointerEvents: 'none',
          }}
        >
          <span
            style={{
              fontSize: Math.max(8, size * 0.028),
              fontWeight: 700,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: 'var(--ink2)',
            }}
          >
            {eyebrow}
          </span>
          <span
            className="t-num"
            style={{
              fontSize: Math.max(28, size * 0.165),
              fontWeight: 800,
              color: 'var(--ink)',
              marginTop: 3,
              marginBottom: 4,
            }}
          >
            {formatGlucose(clamped, unit)}
          </span>
          <span
            style={{
              fontSize: Math.max(7.5, size * 0.024),
              fontWeight: 700,
              letterSpacing: '0.07em',
              textTransform: 'uppercase',
              color: arcColor,
              whiteSpace: 'nowrap',
            }}
          >
            {subtitle ?? (unit === 'mmol/L' ? status.label : `${status.label} · ${mgdlToMmol(clamped).toFixed(1)}`)}
          </span>
        </div>

        {/* Interactive SVG Dial Overlay */}
        <svg
          ref={svgRef}
          viewBox="0 0 300 300"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            cursor: dragging ? 'grabbing' : 'grab',
            touchAction: 'none',
          }}
        >
          {/* Scale labels */}
          <text x={labelMin.x} y={labelMin.y + 4} textAnchor="middle" fill="var(--ink3)" fontSize="11" fontWeight="700">
            {formatGlucose(min, unit)}
          </text>
          <text x={labelMid.x} y={labelMid.y + 2} textAnchor="middle" fill="var(--ink3)" fontSize="11" fontWeight="700">
            {formatGlucose(mid, unit)}
          </text>
          <text x={labelMax.x} y={labelMax.y + 4} textAnchor="middle" fill="var(--ink3)" fontSize="11" fontWeight="700">
            {formatGlucose(max, unit)}
          </text>

          {/* Inactive track arc */}
          <path
            d={describeArc(cx, cy, arcRadius, START_ANGLE, START_ANGLE + SWEEP_ANGLE)}
            fill="none"
            stroke="var(--line2)"
            strokeWidth="5"
            strokeLinecap="round"
          />

          {/* Active progress arc */}
          {ratio > 0.005 && (
            <path
              d={describeArc(cx, cy, arcRadius, START_ANGLE, currentAngle)}
              fill="none"
              stroke={arcColor}
              strokeWidth="6"
              strokeLinecap="round"
            />
          )}

          {/* Radial calibrated tick marks */}
          {ticks.map((t) => (
            <line
              key={t.i}
              x1={t.p1.x}
              y1={t.p1.y}
              x2={t.p2.x}
              y2={t.p2.y}
              stroke={t.active ? arcColor : 'var(--ink3)'}
              strokeOpacity={t.active ? 0.9 : 0.42}
              strokeWidth={t.major ? 2 : 1.2}
              strokeLinecap="round"
            />
          ))}

          {/* Draggable sculpted indicator dot */}
          <circle
            cx={thumb.x}
            cy={thumb.y}
            r={dragging ? 12 : 10}
            fill={arcColor}
            stroke="var(--surface)"
            strokeWidth="3"
            style={{
              filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.2))',
              transition: dragging ? 'none' : 'r 140ms ease',
            }}
          />
        </svg>
      </div>

      {showControls && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <button
            type="button"
            aria-label="Decrease glucose reading"
            className="nm-icon-btn"
            onClick={() => onChange(Math.max(min, clamped - 5))}
          >
            <Minus size={16} strokeWidth={2.4} />
          </button>
          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--ink2)' }}>
            Drag the ring, or use the arrow keys
          </span>
          <button
            type="button"
            aria-label="Increase glucose reading"
            className="nm-icon-btn"
            onClick={() => onChange(Math.min(max, clamped + 5))}
          >
            <Plus size={16} strokeWidth={2.4} />
          </button>
        </div>
      )}
    </div>
  );
}
