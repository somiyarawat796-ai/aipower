import React, { useMemo, useState } from 'react';
import type { ColumnProfile, DatasetProfile } from '../types/analytics';
import { formatCompactNum } from '../utils/dataProfiler';

function parseNum(v: string | undefined): number | null {
  if (!v) return null;
  const cleaned = v.trim().replace(/^[$€£¥₹]\s*/, '').replace(/%$/, '').replace(/,/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function parseIsoTime(v: string | undefined): number | null {
  if (!v) return null;
  const t = Date.parse(v.trim());
  return Number.isNaN(t) ? null : t;
}

function isBinaryOutcomeCol(col: ColumnProfile, records: Record<string, string>[]): boolean {
  if (col.inferredType === 'boolean') return true;
  if (col.uniqueCount === 2 && col.inferredType === 'numeric_discrete') {
    const vals = new Set(records.map((r) => (r[col.name] ?? '').trim()).filter(Boolean));
    return vals.size === 2 && vals.has('0') && vals.has('1');
  }
  if (
    col.uniqueCount === 2 &&
    col.inferredType === 'categorical' &&
    /(churn|retain|attrition|cancel|status|target|label|default|converted)/i.test(col.name)
  ) {
    return true;
  }
  return false;
}

function isPositiveBinaryLabel(raw: string, colName: string): boolean {
  const s = raw.trim().toLowerCase();
  if (['1', 'true', 'yes', 'y', 'churned', 'churn', 'attrited', 'canceled', 'cancelled'].includes(s)) {
    return true;
  }
  if (['0', 'false', 'no', 'n', 'retained', 'active'].includes(s)) {
    return false;
  }
  if (/retain/i.test(colName)) return false;
  return s === '1';
}

/* -------------------------------------------------------------------------- */
/* 1. RETAIL / TIME-SERIES CHARTS                                             */
/* -------------------------------------------------------------------------- */

const WeeklySalesTrendChart: React.FC<{
  records: Record<string, string>[];
  dateCol: string;
  numericCols: ColumnProfile[];
}> = ({ records, dateCol, numericCols }) => {
  const preferredMetric =
    numericCols.find((c) => /(revenue|sales|units|qty|quantity|amount|volume)/i.test(c.name))?.name ??
    numericCols[0]?.name ??
    '';
  const [selectedMetric, setSelectedMetric] = useState(preferredMetric);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const metricName = numericCols.some((c) => c.name === selectedMetric) ? selectedMetric : preferredMetric;

  const series = useMemo(() => {
    const map = new Map<string, { label: string; ts: number; sum: number; count: number }>();
    for (const r of records) {
      const rawDate = r[dateCol];
      const ts = parseIsoTime(rawDate);
      const val = parseNum(r[metricName]);
      if (ts === null || val === null) continue;
      const key = new Date(ts).toISOString().split('T')[0];
      const prev = map.get(key);
      if (prev) {
        prev.sum += val;
        prev.count += 1;
      } else {
        map.set(key, { label: key, ts, sum: val, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.ts - b.ts);
  }, [records, dateCol, metricName]);

  if (series.length < 2 || !metricName) return null;

  const w = 560;
  const h = 230;
  const padL = 56;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;

  const values = series.map((d) => d.sum);
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const yMin = Math.max(0, minV - (maxV - minV) * 0.15);
  const yMax = maxV + Math.max(1, (maxV - yMin) * 0.1);
  const ySpan = Math.max(1e-6, yMax - yMin);

  const getX = (i: number) => padL + (i / Math.max(1, series.length - 1)) * chartW;
  const getY = (v: number) => padT + chartH - ((v - yMin) / ySpan) * chartH;

  const linePath = series.map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(d.sum).toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${getX(series.length - 1).toFixed(1)} ${(padT + chartH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padT + chartH).toFixed(1)} Z`;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Weekly / Temporal Performance Trend</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {metricName} over {series.length} chronological periods ({series[0].label} to {series[series.length - 1].label})
          </p>
        </div>
        <select
          value={metricName}
          onChange={(e) => setSelectedMetric(e.target.value)}
          aria-label="Select trend metric"
          className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-md px-2.5 py-1.5 max-w-[200px]"
        >
          {numericCols.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[380px] h-auto" role="img" aria-label="Weekly sales trend chart">
          <defs>
            <linearGradient id="trendAreaBlue" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const val = yMin + t * ySpan;
            const y = getY(val);
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#e2e8f0" strokeDasharray="2 2" />
                <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="10" fill="#64748b" fontFamily="monospace">
                  {formatCompactNum(val)}
                </text>
              </g>
            );
          })}

          <path d={areaPath} fill="url(#trendAreaBlue)" />
          <path d={linePath} fill="none" stroke="#1d4ed8" strokeWidth="2.25" />

          {series.map((pt, i) => {
            const x = getX(i);
            const y = getY(pt.sum);
            const isHov = hoveredIdx === i;
            const showXTick =
              i === 0 || i === series.length - 1 || i === Math.floor(series.length / 2);
            return (
              <g key={pt.label} onMouseEnter={() => setHoveredIdx(i)} onMouseLeave={() => setHoveredIdx(null)} className="cursor-pointer">
                <circle cx={x} cy={y} r={isHov ? 5.5 : 3.2} fill={isHov ? '#1e3a8a' : '#2563eb'} stroke="#ffffff" strokeWidth="1.5" />
                {showXTick && (
                  <text x={x} y={h - 10} textAnchor="middle" fontSize="10" fill="#64748b" fontFamily="monospace">
                    {pt.label.slice(5)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 font-mono tabular-nums">
        <span>
          {hoveredIdx !== null
            ? `${series[hoveredIdx].label}: ${series[hoveredIdx].sum.toLocaleString()} (${series[hoveredIdx].count} obs)`
            : 'Hover data points for period values'}
        </span>
        <span>Total: {formatCompactNum(values.reduce((a, b) => a + b, 0))}</span>
      </div>
    </div>
  );
};

const CategoryMetricComparisonChart: React.FC<{
  records: Record<string, string>[];
  catCols: ColumnProfile[];
  numericCols: ColumnProfile[];
  defaultCatPattern: RegExp;
  title: string;
  subtitle: string;
  horizontal?: boolean;
}> = ({ records, catCols, numericCols, defaultCatPattern, title, subtitle, horizontal = false }) => {
  const defaultCat = catCols.find((c) => defaultCatPattern.test(c.name))?.name ?? catCols[0]?.name ?? '';
  const defaultNum =
    numericCols.find((c) => /(revenue|sales|units|qty|amount|mrr|value)/i.test(c.name))?.name ??
    numericCols[0]?.name ??
    '';

  const [catName, setCatName] = useState(defaultCat);
  const [numName, setNumName] = useState(defaultNum);
  const [aggMode, setAggMode] = useState<'sum' | 'avg'>('sum');

  const activeCat = catCols.some((c) => c.name === catName) ? catName : defaultCat;
  const activeNum = numericCols.some((c) => c.name === numName) ? numName : defaultNum;

  const grouped = useMemo(() => {
    const map = new Map<string, { label: string; sum: number; count: number }>();
    for (const r of records) {
      const key = (r[activeCat] ?? '').trim() || '(Empty)';
      const val = parseNum(r[activeNum]);
      if (val === null) continue;
      const prev = map.get(key);
      if (prev) {
        prev.sum += val;
        prev.count += 1;
      } else {
        map.set(key, { label: key, sum: val, count: 1 });
      }
    }
    return Array.from(map.values())
      .map((g) => ({ ...g, value: aggMode === 'sum' ? g.sum : g.sum / Math.max(1, g.count) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [records, activeCat, activeNum, aggMode]);

  if (!activeCat || !activeNum || grouped.length === 0) return null;

  const maxVal = Math.max(1e-6, ...grouped.map((g) => g.value));
  const grandTotal = grouped.reduce((s, g) => s + g.value, 0);

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {subtitle} ({aggMode === 'sum' ? 'Total' : 'Mean'} {activeNum} by {activeCat})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {catCols.length > 1 && (
            <select
              value={activeCat}
              onChange={(e) => setCatName(e.target.value)}
              aria-label="Select grouping column"
              className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-md px-2 py-1.5 max-w-[140px]"
            >
              {catCols.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          <select
            value={activeNum}
            onChange={(e) => setNumName(e.target.value)}
            aria-label="Select metric column"
            className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-md px-2 py-1.5 max-w-[150px]"
          >
            {numericCols.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setAggMode('sum')}
              className={`px-2 py-1 text-[11px] font-medium rounded-sm ${
                aggMode === 'sum' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Sum
            </button>
            <button
              type="button"
              onClick={() => setAggMode('avg')}
              className={`px-2 py-1 text-[11px] font-medium rounded-sm ${
                aggMode === 'avg' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Avg
            </button>
          </div>
        </div>
      </div>

      {horizontal ? (
        <div className="space-y-3">
          {grouped.map((item) => {
            const widthPct = Math.max(4, Math.round((item.value / maxVal) * 100));
            const sharePct = grandTotal > 0 ? ((item.value / grandTotal) * 100).toFixed(1) : '0.0';
            return (
              <div key={item.label} className="grid grid-cols-12 items-center gap-3 text-xs group">
                <div className="col-span-4 sm:col-span-3 truncate font-medium text-slate-800" title={item.label}>
                  {item.label}
                </div>
                <div className="col-span-5 sm:col-span-6">
                  <div className="h-5 w-full bg-slate-100 rounded-xs overflow-hidden">
                    <div
                      className="h-full bg-blue-600 hover:bg-blue-700 rounded-xs transition-all"
                      style={{ width: `${widthPct}%` }}
                      title={`${item.label}: ${item.value.toLocaleString()} (${item.count} records)`}
                    />
                  </div>
                </div>
                <div className="col-span-3 text-right font-mono tabular-nums text-slate-700">
                  {formatCompactNum(item.value)} ({sharePct}%)
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="w-full h-56 bg-slate-50/70 border border-slate-200/80 rounded-md p-4 flex items-end gap-3">
          {grouped.map((item) => {
            const heightPct = Math.max(6, Math.round((item.value / maxVal) * 100));
            return (
              <div key={item.label} className="flex-1 h-full flex flex-col justify-end items-center group relative min-w-0">
                <div className="opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[11px] font-mono px-2 py-1 rounded-sm whitespace-nowrap z-10 shadow-sm">
                  {item.label}: {formatCompactNum(item.value)} ({item.count} obs)
                </div>
                <span className="text-[10px] font-mono tabular-nums text-slate-600 mb-1">
                  {formatCompactNum(item.value)}
                </span>
                <div
                  className="w-full max-w-[60px] bg-blue-700 hover:bg-blue-800 rounded-t-xs transition-colors"
                  style={{ height: `${heightPct}%` }}
                />
                <span className="text-[11px] font-medium text-slate-700 mt-2 truncate max-w-full text-center" title={item.label}>
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const DemandForecastChart: React.FC<{
  records: Record<string, string>[];
  dateCol: string;
  numericCols: ColumnProfile[];
}> = ({ records, dateCol, numericCols }) => {
  const defaultTarget =
    numericCols.find((c) => /(units|demand|sales|revenue|qty|quantity)/i.test(c.name))?.name ??
    numericCols[0]?.name ??
    '';
  const [targetMetric, setTargetMetric] = useState(defaultTarget);
  const [hoveredPoint, setHoveredPoint] = useState<{ label: string; value: number; kind: string } | null>(null);

  const metric = numericCols.some((c) => c.name === targetMetric) ? targetMetric : defaultTarget;

  const forecastData = useMemo(() => {
    const map = new Map<string, { label: string; ts: number; sum: number }>();
    for (const r of records) {
      const ts = parseIsoTime(r[dateCol]);
      const val = parseNum(r[metric]);
      if (ts === null || val === null) continue;
      const key = new Date(ts).toISOString().split('T')[0];
      const prev = map.get(key);
      if (prev) prev.sum += val;
      else map.set(key, { label: key, ts, sum: val });
    }
    const historical = Array.from(map.values()).sort((a, b) => a.ts - b.ts);
    if (historical.length < 4) return null;

    // OLS linear trend + residual std error for exploratory 4-period projection
    const n = historical.length;
    const xs = historical.map((_, i) => i);
    const ys = historical.map((d) => d.sum);
    const mx = (n - 1) / 2;
    const my = ys.reduce((a, b) => a + b, 0) / n;
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      num += (xs[i] - mx) * (ys[i] - my);
      den += (xs[i] - mx) ** 2;
    }
    const slope = den > 0 ? num / den : 0;
    const intercept = my - slope * mx;
    const fitted = xs.map((x) => intercept + slope * x);
    const residuals = ys.map((y, i) => y - fitted[i]);
    const rmse = Math.sqrt(residuals.reduce((s, r) => s + r * r, 0) / Math.max(1, n - 2));

    const avgStepMs =
      n > 1 ? (historical[n - 1].ts - historical[0].ts) / (n - 1) : 7 * 24 * 60 * 60 * 1000;

    const horizon = 4;
    const projected = Array.from({ length: horizon }, (_, k) => {
      const idx = n + k;
      const ts = historical[n - 1].ts + (k + 1) * avgStepMs;
      const label = new Date(ts).toISOString().split('T')[0];
      const point = Math.max(0, intercept + slope * idx);
      const band = 1.64 * rmse * Math.sqrt(1 + (k + 1) * 0.15);
      return {
        label,
        value: point,
        lower: Math.max(0, point - band),
        upper: point + band,
      };
    });

    return { historical, fitted, projected, slope };
  }, [records, dateCol, metric]);

  if (!forecastData) return null;

  const { historical, fitted, projected, slope } = forecastData;
  const totalPts = historical.length + projected.length;
  const allVals = [
    ...historical.map((d) => d.sum),
    ...projected.map((p) => p.upper),
    ...projected.map((p) => p.lower),
  ];
  const minV = Math.min(...allVals);
  const maxV = Math.max(...allVals);
  const yMin = Math.max(0, minV - (maxV - minV) * 0.1);
  const yMax = maxV + Math.max(1, (maxV - yMin) * 0.1);
  const ySpan = Math.max(1e-6, yMax - yMin);

  const w = 560;
  const h = 230;
  const padL = 56;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;

  const getX = (i: number) => padL + (i / Math.max(1, totalPts - 1)) * chartW;
  const getY = (v: number) => padT + chartH - ((v - yMin) / ySpan) * chartH;

  const actualPath = historical
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(d.sum).toFixed(1)}`)
    .join(' ');
  const trendPath = fitted
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(v).toFixed(1)}`)
    .join(' ');

  const lastHistIdx = historical.length - 1;
  const forecastPath = [
    `M ${getX(lastHistIdx).toFixed(1)} ${getY(historical[lastHistIdx].sum).toFixed(1)}`,
    ...projected.map((p, k) => `L ${getX(historical.length + k).toFixed(1)} ${getY(p.value).toFixed(1)}`),
  ].join(' ');

  const bandPolygon = [
    `${getX(lastHistIdx).toFixed(1)},${getY(historical[lastHistIdx].sum).toFixed(1)}`,
    ...projected.map((p, k) => `${getX(historical.length + k).toFixed(1)},${getY(p.upper).toFixed(1)}`),
    ...[...projected]
      .reverse()
      .map((p, k) => `${getX(historical.length + projected.length - 1 - k).toFixed(1)},${getY(p.lower).toFixed(1)}`),
  ].join(' ');

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Demand Forecasting Projection (4-Period Horizon)</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Exploratory OLS trend &amp; 90% prediction band from historical {metric} ({slope >= 0 ? '+' : ''}
            {formatCompactNum(slope)}/period)
          </p>
        </div>

        <select
          value={metric}
          onChange={(e) => setTargetMetric(e.target.value)}
          aria-label="Select forecast target metric"
          className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-md px-2.5 py-1.5 max-w-[180px]"
        >
          {numericCols.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[380px] h-auto" role="img" aria-label="Demand forecasting chart">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const val = yMin + t * ySpan;
            const y = getY(val);
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#e2e8f0" strokeDasharray="2 2" />
                <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="10" fill="#64748b" fontFamily="monospace">
                  {formatCompactNum(val)}
                </text>
              </g>
            );
          })}

          {/* Forecast horizon divider */}
          <line
            x1={getX(lastHistIdx)}
            y1={padT}
            x2={getX(lastHistIdx)}
            y2={padT + chartH}
            stroke="#94a3b8"
            strokeDasharray="3 3"
          />

          <polygon points={bandPolygon} fill="#93c5fd" fillOpacity="0.28" />
          <path d={trendPath} fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="3 3" />
          <path d={actualPath} fill="none" stroke="#1d4ed8" strokeWidth="2.25" />
          <path d={forecastPath} fill="none" stroke="#0284c7" strokeWidth="2.25" strokeDasharray="5 3" />

          {historical.map((d, i) => (
            <circle
              key={d.label}
              cx={getX(i)}
              cy={getY(d.sum)}
              r="3"
              fill="#1d4ed8"
              onMouseEnter={() => setHoveredPoint({ label: d.label, value: d.sum, kind: 'Actual' })}
              onMouseLeave={() => setHoveredPoint(null)}
              className="cursor-pointer"
            />
          ))}

          {projected.map((p, k) => (
            <g key={p.label}>
              <circle
                cx={getX(historical.length + k)}
                cy={getY(p.value)}
                r="4"
                fill="#0284c7"
                stroke="#ffffff"
                strokeWidth="1.5"
                onMouseEnter={() => setHoveredPoint({ label: p.label, value: p.value, kind: 'Forecast' })}
                onMouseLeave={() => setHoveredPoint(null)}
                className="cursor-pointer"
              />
              {(k === 0 || k === projected.length - 1) && (
                <text x={getX(historical.length + k)} y={h - 10} textAnchor="middle" fontSize="10" fill="#0284c7" fontFamily="monospace">
                  {p.label.slice(5)}
                </text>
              )}
            </g>
          ))}

          <text x={getX(0)} y={h - 10} textAnchor="middle" fontSize="10" fill="#64748b" fontFamily="monospace">
            {historical[0].label.slice(5)}
          </text>
          <text x={getX(lastHistIdx)} y={h - 10} textAnchor="middle" fontSize="10" fill="#64748b" fontFamily="monospace">
            {historical[lastHistIdx].label.slice(5)}
          </text>
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-blue-700 inline-block" /> Historical Actual
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-sky-600 inline-block border-b border-dashed" /> Projected Forecast
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-2.5 bg-blue-300/50 inline-block rounded-xs" /> 90% Prediction Band
          </span>
        </div>
        <span className="font-mono tabular-nums text-slate-700">
          {hoveredPoint
            ? `${hoveredPoint.kind} (${hoveredPoint.label}): ${formatCompactNum(hoveredPoint.value)}`
            : `Next period forecast: ${formatCompactNum(projected[0].value)}`}
        </span>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. CUSTOMER RETENTION / CHURN ANALYTICS CHARTS                             */
/* -------------------------------------------------------------------------- */

const ChurnDoughnutChart: React.FC<{
  records: Record<string, string>[];
  binaryCol: ColumnProfile;
}> = ({ records, binaryCol }) => {
  const [hovered, setHovered] = useState<'retained' | 'churned' | null>(null);

  const counts = useMemo(() => {
    let positive = 0;
    let negative = 0;
    for (const r of records) {
      const raw = (r[binaryCol.name] ?? '').trim();
      if (!raw) continue;
      if (isPositiveBinaryLabel(raw, binaryCol.name)) positive++;
      else negative++;
    }
    const total = Math.max(1, positive + negative);
    return {
      churned: positive,
      retained: negative,
      total,
      churnPct: (positive / total) * 100,
      retainPct: (negative / total) * 100,
    };
  }, [records, binaryCol]);

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const retainArc = (counts.retainPct / 100) * circumference;
  const churnArc = (counts.churnPct / 100) * circumference;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex items-baseline justify-between mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Churn vs. Retained Customers</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Binary distribution for <span className="font-mono">{binaryCol.name}</span> ({counts.total.toLocaleString()} records)
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-amber-700 font-semibold">
          {counts.churnPct.toFixed(1)}% churn
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-6">
        <div className="sm:col-span-5 flex justify-center">
          <div className="relative w-40 h-40">
            <svg viewBox="0 0 150 150" className="w-full h-full -rotate-90" role="img" aria-label="Churn vs retained doughnut chart">
              <circle cx="75" cy="75" r={radius} fill="none" stroke="#f1f5f9" strokeWidth="20" />
              <circle
                cx="75"
                cy="75"
                r={radius}
                fill="none"
                stroke="#1d4ed8"
                strokeWidth={hovered === 'retained' ? 23 : 20}
                strokeDasharray={`${retainArc} ${circumference - retainArc}`}
                strokeDashoffset={0}
                onMouseEnter={() => setHovered('retained')}
                onMouseLeave={() => setHovered(null)}
                className="transition-all cursor-pointer"
              />
              <circle
                cx="75"
                cy="75"
                r={radius}
                fill="none"
                stroke="#94a3b8"
                strokeWidth={hovered === 'churned' ? 23 : 20}
                strokeDasharray={`${churnArc} ${circumference - churnArc}`}
                strokeDashoffset={-retainArc}
                onMouseEnter={() => setHovered('churned')}
                onMouseLeave={() => setHovered(null)}
                className="transition-all cursor-pointer"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
                {hovered === 'retained'
                  ? counts.retained
                  : hovered === 'churned'
                  ? counts.churned
                  : counts.total}
              </span>
              <span className="text-[11px] text-slate-500">
                {hovered === 'retained' ? 'Retained' : hovered === 'churned' ? 'Churned' : 'Total'}
              </span>
            </div>
          </div>
        </div>

        <div className="sm:col-span-7 space-y-3">
          <div
            onMouseEnter={() => setHovered('retained')}
            onMouseLeave={() => setHovered(null)}
            className="p-3 rounded-md bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
          >
            <span className="flex items-center gap-2 font-semibold text-slate-800">
              <span className="w-3 h-3 rounded-xs bg-blue-700 inline-block" />
              Retained (0 / Active)
            </span>
            <span className="font-mono tabular-nums text-slate-900 font-semibold">
              {counts.retained.toLocaleString()} ({counts.retainPct.toFixed(1)}%)
            </span>
          </div>

          <div
            onMouseEnter={() => setHovered('churned')}
            onMouseLeave={() => setHovered(null)}
            className="p-3 rounded-md bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
          >
            <span className="flex items-center gap-2 font-semibold text-slate-800">
              <span className="w-3 h-3 rounded-xs bg-slate-400 inline-block" />
              Churned (1 / At-Risk)
            </span>
            <span className="font-mono tabular-nums text-slate-900 font-semibold">
              {counts.churned.toLocaleString()} ({counts.churnPct.toFixed(1)}%)
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

const ChurnByPlanChart: React.FC<{
  records: Record<string, string>[];
  binaryCol: ColumnProfile;
  catCols: ColumnProfile[];
}> = ({ records, binaryCol, catCols }) => {
  const defaultPlanCol =
    catCols.find((c) => /(plan|tier|subscription|segment|package)/i.test(c.name))?.name ??
    catCols[0]?.name ??
    '';
  const [groupCol, setGroupCol] = useState(defaultPlanCol);
  const activeCol = catCols.some((c) => c.name === groupCol) ? groupCol : defaultPlanCol;

  const breakdown = useMemo(() => {
    const map = new Map<string, { label: string; retained: number; churned: number }>();
    for (const r of records) {
      const groupVal = (r[activeCol] ?? '').trim() || '(Empty)';
      const rawTarget = (r[binaryCol.name] ?? '').trim();
      if (!rawTarget) continue;
      const isChurned = isPositiveBinaryLabel(rawTarget, binaryCol.name);
      const prev = map.get(groupVal) ?? { label: groupVal, retained: 0, churned: 0 };
      if (isChurned) prev.churned += 1;
      else prev.retained += 1;
      map.set(groupVal, prev);
    }
    return Array.from(map.values())
      .map((item) => {
        const total = item.retained + item.churned;
        return {
          ...item,
          total,
          churnRate: total > 0 ? (item.churned / total) * 100 : 0,
        };
      })
      .sort((a, b) => b.churnRate - a.churnRate)
      .slice(0, 8);
  }, [records, activeCol, binaryCol.name]);

  if (!activeCol || breakdown.length === 0) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Churn by Subscription Plan / Segment</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Retained vs. churned account breakdown grouped by <span className="font-mono">{activeCol}</span>
          </p>
        </div>

        {catCols.length > 1 && (
          <select
            value={activeCol}
            onChange={(e) => setGroupCol(e.target.value)}
            aria-label="Select segment column"
            className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-md px-2.5 py-1.5 max-w-[180px]"
          >
            {catCols.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="space-y-3">
        {breakdown.map((row) => {
          const retainPct = row.total > 0 ? (row.retained / row.total) * 100 : 0;
          const churnPct = row.total > 0 ? (row.churned / row.total) * 100 : 0;
          return (
            <div key={row.label} className="space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800 truncate">{row.label}</span>
                <span className="font-mono tabular-nums text-slate-600">
                  {row.churned} churned / {row.total} total ({row.churnRate.toFixed(1)}%)
                </span>
              </div>
              <div
                className="h-4 w-full bg-slate-100 rounded-xs overflow-hidden flex"
                title={`${row.label}: ${row.retained} retained, ${row.churned} churned (${row.churnRate.toFixed(1)}% churn rate)`}
              >
                <div className="h-full bg-blue-700" style={{ width: `${retainPct}%` }} />
                <div className="h-full bg-slate-400" style={{ width: `${churnPct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-5 mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-blue-700 rounded-xs inline-block" /> Retained
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-slate-400 rounded-xs inline-block" /> Churned
        </span>
      </div>
    </div>
  );
};

const EngagementComparisonChart: React.FC<{
  records: Record<string, string>[];
  binaryCol: ColumnProfile;
  numericCols: ColumnProfile[];
}> = ({ records, binaryCol, numericCols }) => {
  const candidates = useMemo(() => {
    return numericCols
      .filter((c) => c.name !== binaryCol.name)
      .slice(0, 6);
  }, [numericCols, binaryCol.name]);

  const metrics = useMemo(() => {
    return candidates.map((col) => {
      let retSum = 0;
      let retN = 0;
      let chSum = 0;
      let chN = 0;
      for (const r of records) {
        const rawT = (r[binaryCol.name] ?? '').trim();
        const val = parseNum(r[col.name]);
        if (!rawT || val === null) continue;
        if (isPositiveBinaryLabel(rawT, binaryCol.name)) {
          chSum += val;
          chN += 1;
        } else {
          retSum += val;
          retN += 1;
        }
      }
      const retMean = retN > 0 ? retSum / retN : 0;
      const chMean = chN > 0 ? chSum / chN : 0;
      const maxMean = Math.max(1e-6, retMean, chMean);
      return {
        name: col.name,
        retMean,
        chMean,
        retPct: (retMean / maxMean) * 100,
        chPct: (chMean / maxMean) * 100,
      };
    });
  }, [candidates, records, binaryCol.name]);

  if (metrics.length === 0) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex items-baseline justify-between mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Customer Engagement Comparison</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Mean behavioral &amp; financial metrics: Retained vs. Churned accounts (normalized per metric)
          </p>
        </div>
        <span className="text-xs font-mono text-slate-500">Group Means</span>
      </div>

      <div className="space-y-4">
        {metrics.map((m) => (
          <div key={m.name} className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono font-medium text-slate-800 truncate">{m.name}</span>
              <span className="font-mono tabular-nums text-slate-600">
                Retained: {formatCompactNum(m.retMean)} · Churned: {formatCompactNum(m.chMean)}
              </span>
            </div>
            <div className="space-y-1">
              <div className="h-2.5 w-full bg-slate-100 rounded-xs overflow-hidden">
                <div
                  className="h-full bg-blue-700 rounded-xs"
                  style={{ width: `${Math.max(4, m.retPct)}%` }}
                  title={`Retained avg ${m.name}: ${m.retMean.toFixed(2)}`}
                />
              </div>
              <div className="h-2.5 w-full bg-slate-100 rounded-xs overflow-hidden">
                <div
                  className="h-full bg-slate-400 rounded-xs"
                  style={{ width: `${Math.max(4, m.chPct)}%` }}
                  title={`Churned avg ${m.name}: ${m.chMean.toFixed(2)}`}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-5 mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-blue-700 rounded-xs inline-block" /> Retained Avg
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-slate-400 rounded-xs inline-block" /> Churned Avg
        </span>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. INTERACTIVE SCATTER / SEGMENTATION CHART (RETAIL & CHURN & GENERAL)     */
/* -------------------------------------------------------------------------- */

const InteractiveScatterChart: React.FC<{
  records: Record<string, string>[];
  numericCols: ColumnProfile[];
  colorCols: ColumnProfile[];
  title: string;
  subtitle: string;
}> = ({ records, numericCols, colorCols, title, subtitle }) => {
  const usableNums = useMemo(
    () => numericCols.filter((c) => c.uniqueCount > 2),
    [numericCols]
  );

  const defaultX =
    usableNums.find((c) => /(mrr|revenue|spend|traffic|price|seats|users)/i.test(c.name))?.name ??
    usableNums[0]?.name ??
    '';
  const defaultY =
    usableNums.find((c) => c.name !== defaultX && /(adoption|nps|units|sold|score|revenue)/i.test(c.name))?.name ??
    usableNums[1]?.name ??
    usableNums[0]?.name ??
    '';
  const defaultColor = colorCols[0]?.name ?? '';

  const [xCol, setXCol] = useState(defaultX);
  const [yCol, setYCol] = useState(defaultY);
  const [colorCol, setColorCol] = useState(defaultColor);
  const [hoveredPt, setHoveredPt] = useState<{ x: number; y: number; group: string } | null>(null);

  const axX = usableNums.some((c) => c.name === xCol) ? xCol : defaultX;
  const axY = usableNums.some((c) => c.name === yCol) ? yCol : defaultY;
  const axC = colorCols.some((c) => c.name === colorCol) ? colorCol : defaultColor;

  const { points, groups } = useMemo(() => {
    const pts: { x: number; y: number; group: string }[] = [];
    const grpCounts = new Map<string, number>();
    for (const r of records.slice(0, 600)) {
      const xv = parseNum(r[axX]);
      const yv = parseNum(r[axY]);
      if (xv === null || yv === null) continue;
      const g = axC ? (r[axC] ?? '').trim() || 'Other' : 'All Records';
      pts.push({ x: xv, y: yv, group: g });
      grpCounts.set(g, (grpCounts.get(g) ?? 0) + 1);
    }
    const topGroups = Array.from(grpCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name]) => name);
    return { points: pts, groups: topGroups };
  }, [records, axX, axY, axC]);

  if (usableNums.length < 2 || points.length === 0) return null;

  const palette = ['#1d4ed8', '#64748b', '#0284c7', '#4f46e5', '#94a3b8'];
  const groupColor = (g: string) => {
    const idx = groups.indexOf(g);
    return idx >= 0 ? palette[idx % palette.length] : '#cbd5e1';
  };

  const w = 540;
  const h = 235;
  const padL = 54;
  const padR = 16;
  const padT = 16;
  const padB = 34;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);
  const xSpan = Math.max(1e-6, xMax - xMin);
  const ySpan = Math.max(1e-6, yMax - yMin);

  const px = (v: number) => padL + ((v - xMin) / xSpan) * chartW;
  const py = (v: number) => padT + chartH - ((v - yMin) / ySpan) * chartH;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={axX}
            onChange={(e) => setXCol(e.target.value)}
            aria-label="X axis metric"
            className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-md px-2 py-1.5 max-w-[135px]"
          >
            {usableNums.map((c) => (
              <option key={c.name} value={c.name}>
                X: {c.name}
              </option>
            ))}
          </select>
          <select
            value={axY}
            onChange={(e) => setYCol(e.target.value)}
            aria-label="Y axis metric"
            className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-md px-2 py-1.5 max-w-[135px]"
          >
            {usableNums.map((c) => (
              <option key={c.name} value={c.name}>
                Y: {c.name}
              </option>
            ))}
          </select>
          {colorCols.length > 0 && (
            <select
              value={axC}
              onChange={(e) => setColorCol(e.target.value)}
              aria-label="Color segment column"
              className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-md px-2 py-1.5 max-w-[135px]"
            >
              {colorCols.map((c) => (
                <option key={c.name} value={c.name}>
                  Color: {c.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[380px] h-auto" role="img" aria-label={title}>
          {[0, 0.5, 1].map((t) => {
            const yVal = yMin + t * ySpan;
            const xVal = xMin + t * xSpan;
            const y = py(yVal);
            const x = px(xVal);
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#e2e8f0" strokeDasharray="2 2" />
                <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="10" fill="#64748b" fontFamily="monospace">
                  {formatCompactNum(yVal)}
                </text>
                <text x={x} y={h - 10} textAnchor="middle" fontSize="10" fill="#64748b" fontFamily="monospace">
                  {formatCompactNum(xVal)}
                </text>
              </g>
            );
          })}

          {points.map((pt, i) => (
            <circle
              key={i}
              cx={px(pt.x)}
              cy={py(pt.y)}
              r="4.5"
              fill={groupColor(pt.group)}
              fillOpacity="0.82"
              stroke="#ffffff"
              strokeWidth="1"
              onMouseEnter={() => setHoveredPt(pt)}
              onMouseLeave={() => setHoveredPt(null)}
              className="cursor-pointer"
            />
          ))}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-3">
          {groups.map((g) => (
            <span key={g} className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: groupColor(g) }} />
              {axC ? `${axC}=${g}` : g}
            </span>
          ))}
        </div>
        <span className="font-mono tabular-nums text-slate-700">
          {hoveredPt
            ? `${axX}=${formatCompactNum(hoveredPt.x)}, ${axY}=${formatCompactNum(hoveredPt.y)} (${hoveredPt.group})`
            : 'Hover points to inspect coordinates'}
        </span>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* MASTER BUSINESS ANALYTICS SUITE ORCHESTRATOR                               */
/* -------------------------------------------------------------------------- */

export const BusinessAnalyticsSection: React.FC<{ profile: DatasetProfile }> = ({ profile }) => {
  const records = profile.records && profile.records.length > 0 ? profile.records : profile.previewRows;

  const datetimeCols = useMemo(
    () => profile.columns.filter((c) => c.inferredType === 'datetime'),
    [profile.columns]
  );
  const numericCols = useMemo(
    () =>
      profile.columns.filter(
        (c) => c.inferredType === 'numeric_continuous' || c.inferredType === 'numeric_discrete'
      ),
    [profile.columns]
  );
  const catCols = useMemo(
    () =>
      profile.columns.filter(
        (c) => (c.inferredType === 'categorical' || c.inferredType === 'boolean') && c.uniqueCount >= 2
      ),
    [profile.columns]
  );
  const binaryCols = useMemo(
    () => profile.columns.filter((c) => isBinaryOutcomeCol(c, records)),
    [profile.columns, records]
  );

  // Determine whether uploaded dataset fits Retention/Churn vs Time-Series/Retail Sales vs General
  const churnBinaryCol =
    binaryCols.find((c) => /(churn|retain|attrition|cancel)/i.test(c.name)) ?? null;

  const hasTimeSeriesDemand =
    datetimeCols.length > 0 &&
    numericCols.some((c) => /(units|sales|revenue|demand|qty|quantity|amount|order)/i.test(c.name));

  const hasRetentionProfile = Boolean(churnBinaryCol) || (binaryCols.length > 0 && !hasTimeSeriesDemand);
  const primaryBinaryCol = churnBinaryCol ?? binaryCols[0] ?? null;

  const hasDateCol = datetimeCols.length > 0;

  if (records.length === 0 || (numericCols.length === 0 && catCols.length === 0)) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-base font-semibold text-slate-900">Business Analytics &amp; Domain Intelligence</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          {hasRetentionProfile
            ? `Customer retention, churn drivers, engagement gaps, and account segmentation computed from ${profile.rowCount.toLocaleString()} records`
            : hasDateCol
            ? `Time-series sales trends, category and regional performance, and demand forecasting computed from ${profile.rowCount.toLocaleString()} records`
            : `Cross-dimensional categorical performance and numeric relationship explorer across ${profile.rowCount.toLocaleString()} records`}
        </p>
      </div>

      {hasRetentionProfile && primaryBinaryCol ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <ChurnDoughnutChart records={records} binaryCol={primaryBinaryCol} />
          <ChurnByPlanChart records={records} binaryCol={primaryBinaryCol} catCols={catCols} />
          <EngagementComparisonChart
            records={records}
            binaryCol={primaryBinaryCol}
            numericCols={numericCols}
          />
          <InteractiveScatterChart
            records={records}
            numericCols={numericCols}
            colorCols={[primaryBinaryCol, ...catCols.filter((c) => c.name !== primaryBinaryCol.name)]}
            title="Customer Segmentation Chart"
            subtitle="2D account distribution across engagement, revenue, and retention cohorts"
          />
        </div>
      ) : hasDateCol && numericCols.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <WeeklySalesTrendChart
            records={records}
            dateCol={datetimeCols[0].name}
            numericCols={numericCols}
          />
          <DemandForecastChart
            records={records}
            dateCol={datetimeCols[0].name}
            numericCols={numericCols}
          />
          {catCols.length > 0 && (
            <CategoryMetricComparisonChart
              records={records}
              catCols={catCols}
              numericCols={numericCols}
              defaultCatPattern={/(category|product|sku|line|segment)/i}
              title="Product Category Comparison"
              subtitle="Volume and revenue distribution by category"
            />
          )}
          {catCols.length > 0 && (
            <CategoryMetricComparisonChart
              records={records}
              catCols={catCols}
              numericCols={numericCols}
              defaultCatPattern={/(region|store|market|branch|territory|city|country)/i}
              title="Regional Sales Comparison"
              subtitle="Performance breakdown across territories or segments"
              horizontal
            />
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {catCols.length > 0 && numericCols.length > 0 && (
            <CategoryMetricComparisonChart
              records={records}
              catCols={catCols}
              numericCols={numericCols}
              defaultCatPattern={/.*/}
              title="Category Performance Comparison"
              subtitle="Aggregated numeric metrics across categorical segments"
            />
          )}
          {numericCols.length >= 2 && (
            <InteractiveScatterChart
              records={records}
              numericCols={numericCols}
              colorCols={catCols}
              title="Multidimensional Segmentation Scatter"
              subtitle="Pairwise relationship across numeric variables and categories"
            />
          )}
        </div>
      )}
    </div>
  );
};
