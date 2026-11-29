// Single-series bar chart (SVG). One validated hue (--chart-1), hairline grid,
// ≤24px bars with 4px rounded data-ends and a square baseline, ≥2px gap between bars,
// and a hover / keyboard-focus tooltip per bar. The page shows the same data as a table.
import { useEffect, useRef, useState } from 'react';

// Round axis step (1, 2 or 5 × 10ⁿ) giving about 4 gridlines
function niceStep(max) {
  if (max <= 0) return 1;
  const raw = max / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

// Bar path: rounded top corners (data-end), square bottom (baseline)
function barPath(x, top, w, base) {
  const h = base - top;
  const r = Math.min(4, w / 2, h);
  return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${base}Z`;
}

export default function BarChart({ data, value, axisFormat, label, tooltip, title, height = 240 }) {
  const wrap = useRef(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  const m = { top: 14, right: 6, bottom: 28, left: 54 };
  const iw = Math.max(40, width - m.left - m.right);
  const ih = height - m.top - m.bottom;
  const values = data.map(value);
  const step = niceStep(Math.max(0, ...values));
  const max = Math.max(step, Math.ceil(Math.max(0, ...values) / step) * step);
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const band = iw / Math.max(1, data.length);
  const bw = Math.max(1, Math.min(24, band - 2)); // keep a ≥2px surface gap between bars
  const y = (v) => m.top + ih - (v / max) * ih;
  const base = m.top + ih;
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(iw / 70))));
  const empty = values.every((v) => !v);

  const tip = hover != null ? data[hover] : null;
  const tipX = hover != null ? Math.min(Math.max(m.left + band * hover + band / 2, 90), width - 90) : 0;
  const tipY = hover != null ? y(values[hover]) : 0;

  return (
    <div className="chart" ref={wrap} onMouseLeave={() => setHover(null)}>
      <svg width={width} height={height} role="img" aria-label={title}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="chart-grid" x1={m.left} x2={m.left + iw} y1={y(t)} y2={y(t)} />
            <text className="chart-axis" x={m.left - 8} y={y(t)} dy="0.32em" textAnchor="end">
              {axisFormat(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const v = values[i];
          const x = m.left + band * i + (band - bw) / 2;
          return (
            <g key={i}>
              {v > 0 && (
                <path
                  className={`chart-bar ${hover != null && hover !== i ? 'faded' : ''}`}
                  d={barPath(x, Math.min(y(v), base - 1), bw, base)}
                />
              )}
              {i % labelEvery === 0 && (
                <text className="chart-axis" x={m.left + band * i + band / 2} y={base + 18} textAnchor="middle">
                  {label(d)}
                </text>
              )}
              {/* hit target: the whole band, bigger than the bar */}
              <rect
                className="chart-hit"
                x={m.left + band * i}
                y={m.top}
                width={band}
                height={ih}
                tabIndex={0}
                aria-label={tooltip(d).join(', ')}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
              />
            </g>
          );
        })}
        <line className="chart-baseline" x1={m.left} x2={m.left + iw} y1={base} y2={base} />
      </svg>
      {empty && <div className="chart-empty">No data in this range</div>}
      {tip && (
        <div className="chart-tip" style={{ left: tipX, top: tipY }}>
          {tooltip(tip).map((line, i) => (
            <div key={i} className={i === 0 ? 'tip-title' : ''}>{line}</div>
          ))}
        </div>
      )}
    </div>
  );
}
