import React, { useMemo, useState } from 'react';
import type {
  AlgorithmRecommendation,
  ColumnProfile,
  CorrelationMatrix,
  DatasetProfile,
  InferredColumnType,
} from '../types/analytics';
import { formatCompactNum } from '../utils/dataProfiler';

const TYPE_LABELS: Record<InferredColumnType, string> = {
  numeric_continuous: 'Numeric (Continuous)',
  numeric_discrete: 'Numeric (Discrete)',
  categorical: 'Categorical',
  boolean: 'Boolean',
  datetime: 'Datetime',
  identifier: 'Identifier / ID',
  text: 'Text / Freeform',
};

const TYPE_COLORS: Record<InferredColumnType, string> = {
  numeric_continuous: '#1d4ed8',
  numeric_discrete: '#3b82f6',
  categorical: '#0284c7',
  boolean: '#0ea5e9',
  datetime: '#4f46e5',
  identifier: '#64748b',
  text: '#94a3b8',
};

function parseNum(v: string | undefined): number | null {
  if (!v) return null;
  const cleaned = v.trim().replace(/^[$€£¥₹]\s*/, '').replace(/%$/, '').replace(/,/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export const NumericVsCategoricalChart: React.FC<{ profile: DatasetProfile }> = ({ profile }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const buckets = useMemo(() => {
    let numeric = 0;
    let categorical = 0;
    let datetime = 0;
    let other = 0;

    for (const c of profile.columns) {
      if (c.inferredType === 'numeric_continuous' || c.inferredType === 'numeric_discrete') numeric++;
      else if (c.inferredType === 'categorical' || c.inferredType === 'boolean') categorical++;
      else if (c.inferredType === 'datetime') datetime++;
      else other++;
    }

    const total = Math.max(1, profile.columnCount);
    return [
      { label: 'Numerical Columns', count: numeric, pct: (numeric / total) * 100, color: '#1d4ed8' },
      { label: 'Categorical & Boolean', count: categorical, pct: (categorical / total) * 100, color: '#60a5fa' },
      { label: 'Datetime / Temporal', count: datetime, pct: (datetime / total) * 100, color: '#0284c7' },
      { label: 'Identifiers & Text', count: other, pct: (other / total) * 100, color: '#94a3b8' },
    ].filter((b) => b.count > 0);
  }, [profile]);

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex items-baseline justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Numeric vs. Categorical Columns</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Feature type distribution across {profile.columnCount} columns
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500">{profile.columnCount} cols</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-6">
        <div className="sm:col-span-5 flex justify-center">
          <div className="relative w-36 h-36">
            <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90" role="img" aria-label="Numeric vs categorical columns chart">
              <circle cx="70" cy="70" r={radius} fill="none" stroke="#f1f5f9" strokeWidth="18" />
              {buckets.map((b, idx) => {
                const dashLen = (b.pct / 100) * circumference;
                const dashOffset = -cumulative;
                cumulative += dashLen;
                return (
                  <circle
                    key={b.label}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={b.color}
                    strokeWidth={hoveredIdx === idx ? 21 : 18}
                    strokeDasharray={`${dashLen} ${circumference - dashLen}`}
                    strokeDashoffset={dashOffset}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="transition-all cursor-pointer"
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
                {hoveredIdx !== null ? buckets[hoveredIdx].count : profile.columnCount}
              </span>
              <span className="text-[11px] text-slate-500 max-w-[82px] truncate">
                {hoveredIdx !== null ? buckets[hoveredIdx].label.split(' ')[0] : 'Total Cols'}
              </span>
            </div>
          </div>
        </div>

        <div className="sm:col-span-7 space-y-2.5">
          {buckets.map((b, idx) => (
            <div
              key={b.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`p-2 rounded-md transition-colors ${
                hoveredIdx === idx ? 'bg-slate-50' : ''
              }`}
            >
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="flex items-center gap-2 font-medium text-slate-800">
                  <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: b.color }} />
                  {b.label}
                </span>
                <span className="font-mono tabular-nums text-slate-900 font-semibold">
                  {b.count} ({b.pct.toFixed(1)}%)
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-100 rounded-xs overflow-hidden">
                <div className="h-full rounded-xs" style={{ width: `${b.pct}%`, backgroundColor: b.color }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const TypeCompositionChart: React.FC<{ profile: DatasetProfile }> = ({ profile }) => {
  const counts = useMemo(() => {
    const map = new Map<InferredColumnType, number>();
    for (const col of profile.columns) {
      map.set(col.inferredType, (map.get(col.inferredType) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [profile.columns]);

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex items-baseline justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Schema Composition by Inferred Type</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Granular type breakdown across {profile.columnCount} detected columns
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500">{profile.columnCount} total</span>
      </div>

      <div className="h-3 w-full rounded-sm overflow-hidden flex bg-slate-100 mb-5">
        {counts.map(([type, count]) => {
          const widthPct = (count / Math.max(1, profile.columnCount)) * 100;
          return (
            <div
              key={type}
              style={{ width: `${widthPct}%`, backgroundColor: TYPE_COLORS[type] }}
              title={`${TYPE_LABELS[type]}: ${count} columns (${widthPct.toFixed(1)}%)`}
              className="h-full transition-opacity hover:opacity-85 border-r border-white last:border-r-0"
            />
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
        {counts.map(([type, count]) => {
          const pct = ((count / Math.max(1, profile.columnCount)) * 100).toFixed(1);
          return (
            <div key={type} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-b-0">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: TYPE_COLORS[type] }}
                  aria-hidden="true"
                />
                <span className="text-slate-700 truncate">{TYPE_LABELS[type]}</span>
              </div>
              <span className="font-mono tabular-nums text-slate-900 font-medium shrink-0 ml-2">
                {count} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const CompletenessBarChart: React.FC<{ columns: ColumnProfile[]; rowCount?: number }> = ({
  columns,
  rowCount,
}) => {
  const [sortByMissing, setSortByMissing] = useState(true);
  const [hoveredCol, setHoveredCol] = useState<ColumnProfile | null>(null);

  const totalMissing = useMemo(() => columns.reduce((s, c) => s + c.missingCount, 0), [columns]);

  const displayed = useMemo(() => {
    const copy = [...columns];
    if (sortByMissing) {
      copy.sort((a, b) => b.missingPercentage - a.missingPercentage || a.originalIndex - b.originalIndex);
    }
    return copy.slice(0, 14);
  }, [columns, sortByMissing]);

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Missing Values &amp; Completeness</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {totalMissing === 0
              ? 'All columns are 100% populated (0 missing values)'
              : `${totalMissing.toLocaleString()} missing cells detected across ${
                  columns.filter((c) => c.missingCount > 0).length
                } columns`}
          </p>
        </div>
        <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md shrink-0">
          <button
            type="button"
            onClick={() => setSortByMissing(true)}
            className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap ${
              sortByMissing ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Most Missing
          </button>
          <button
            type="button"
            onClick={() => setSortByMissing(false)}
            className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap ${
              !sortByMissing ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Column Order
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        {displayed.map((col) => {
          const completePct = Number((100 - col.missingPercentage).toFixed(2));
          const hasMissing = col.missingCount > 0;
          return (
            <div
              key={col.name}
              onMouseEnter={() => setHoveredCol(col)}
              onMouseLeave={() => setHoveredCol(null)}
              className="grid grid-cols-12 items-center gap-3 text-xs py-0.5 rounded-sm hover:bg-slate-50"
            >
              <div className="col-span-4 truncate font-medium text-slate-700" title={col.name}>
                {col.name}
              </div>
              <div className="col-span-5 sm:col-span-6">
                <div className="h-2.5 w-full bg-slate-100 rounded-xs overflow-hidden flex">
                  <div className="h-full bg-blue-600 transition-all" style={{ width: `${completePct}%` }} />
                  {hasMissing && (
                    <div className="h-full bg-amber-500" style={{ width: `${col.missingPercentage}%` }} />
                  )}
                </div>
              </div>
              <div className="col-span-3 sm:col-span-2 text-right font-mono tabular-nums text-slate-700">
                {col.missingCount > 0 ? `${col.missingCount} (${col.missingPercentage}%)` : '100%'}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
        <div className="flex items-center gap-5">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-blue-600 rounded-xs inline-block" aria-hidden="true" />
            Populated
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-amber-500 rounded-xs inline-block" aria-hidden="true" />
            Missing / Null
          </span>
        </div>
        <span className="font-mono tabular-nums text-slate-600">
          {hoveredCol
            ? `${hoveredCol.name}: ${hoveredCol.nonNullCount.toLocaleString()} populated, ${hoveredCol.missingCount.toLocaleString()} missing${
                rowCount ? ` of ${rowCount.toLocaleString()}` : ''
              }`
            : 'Hover a row to inspect counts'}
        </span>
      </div>
    </div>
  );
};

export const CategoricalBarChart: React.FC<{ columns: ColumnProfile[] }> = ({ columns }) => {
  const catCols = useMemo(
    () =>
      columns.filter(
        (c) =>
          (c.inferredType === 'categorical' || c.inferredType === 'boolean') &&
          c.topCategories &&
          c.topCategories.length > 0
      ),
    [columns]
  );

  const [selectedName, setSelectedName] = useState<string>(catCols[0]?.name ?? '');
  const activeCol = catCols.find((c) => c.name === selectedName) ?? catCols[0];

  if (catCols.length === 0 || !activeCol || !activeCol.topCategories) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-slate-900">Categorical Feature Distribution</h3>
        <p className="text-xs text-slate-500 mt-2">
          No categorical or boolean columns were detected in this dataset.
        </p>
      </div>
    );
  }

  const cats = activeCol.topCategories;
  const maxCount = Math.max(1, ...cats.map((c) => c.count));

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Categorical Column Bar Chart</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Frequency across {activeCol.uniqueCount} unique categories in {activeCol.name}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="cat-col-select" className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Category:
          </label>
          <select
            id="cat-col-select"
            value={activeCol.name}
            onChange={(e) => setSelectedName(e.target.value)}
            className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-md px-3 py-1.5 max-w-[200px] focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {catCols.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.uniqueCount})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Vertical SVG / Responsive Bar Chart */}
      <div className="w-full h-56 bg-slate-50/70 border border-slate-200/80 rounded-md p-4 flex items-end gap-3">
        {cats.map((cat) => {
          const heightPct = Math.max(5, Math.round((cat.count / maxCount) * 100));
          return (
            <div key={cat.value} className="flex-1 h-full flex flex-col justify-end items-center group relative min-w-0">
              <div className="opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[11px] font-mono px-2 py-1 rounded-sm whitespace-nowrap z-10 shadow-sm">
                {cat.value || '(Empty)'}: {cat.count.toLocaleString()} ({cat.percentage}%)
              </div>
              <span className="text-[10px] font-mono tabular-nums text-slate-600 mb-1">
                {cat.count}
              </span>
              <div
                className="w-full max-w-[54px] bg-blue-600 hover:bg-blue-700 rounded-t-xs transition-colors"
                style={{ height: `${heightPct}%` }}
              />
              <span
                className="text-[11px] font-medium text-slate-700 mt-2 truncate max-w-full text-center"
                title={cat.value}
              >
                {cat.value || '(Empty)'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const NumericHistogramChart: React.FC<{ columns: ColumnProfile[] }> = ({ columns }) => {
  const numCols = useMemo(
    () =>
      columns.filter(
        (c) =>
          (c.inferredType === 'numeric_continuous' || c.inferredType === 'numeric_discrete') &&
          c.numericStats &&
          c.numericStats.histogram.length > 0
      ),
    [columns]
  );

  const [selectedName, setSelectedName] = useState<string>(numCols[0]?.name ?? '');
  const activeCol = numCols.find((c) => c.name === selectedName) ?? numCols[0];

  if (numCols.length === 0 || !activeCol || !activeCol.numericStats) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-slate-900">Numerical Distribution Histogram</h3>
        <p className="text-xs text-slate-500 mt-2">No numerical columns available for histogram plotting.</p>
      </div>
    );
  }

  const stats = activeCol.numericStats;
  const maxBinCount = Math.max(1, ...stats.histogram.map((b) => b.count));

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Numerical Distribution Histogram</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Mean {formatCompactNum(stats.mean)} · Median {formatCompactNum(stats.median)} · Skew {stats.skewness}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="hist-col-select" className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Numeric Column:
          </label>
          <select
            id="hist-col-select"
            value={activeCol.name}
            onChange={(e) => setSelectedName(e.target.value)}
            className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-md px-3 py-1.5 max-w-[210px] focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {numCols.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="w-full h-56 bg-slate-50/70 border border-slate-200/80 rounded-md p-3 flex items-end gap-1.5">
        {stats.histogram.map((bin, idx) => {
          const heightPct = Math.max(4, Math.round((bin.count / maxBinCount) * 100));
          return (
            <div key={idx} className="flex-1 h-full flex flex-col justify-end items-center group relative">
              <div className="opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[11px] font-mono px-2 py-1 rounded-sm whitespace-nowrap z-10 shadow-sm">
                {bin.label}: {bin.count} records
              </div>
              <span className="text-[10px] font-mono tabular-nums text-slate-500 mb-1">
                {bin.count > 0 ? bin.count : ''}
              </span>
              <div
                className="w-full bg-blue-600 hover:bg-blue-700 rounded-t-xs transition-colors"
                style={{ height: `${heightPct}%` }}
              />
              <span className="text-[10px] font-mono tabular-nums text-slate-500 mt-1.5 truncate max-w-full">
                {bin.label.split('–')[0]}
              </span>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
        {[
          { label: 'Min / Max', value: `${formatCompactNum(stats.min)} – ${formatCompactNum(stats.max)}` },
          { label: 'Q1 / Q3', value: `${formatCompactNum(stats.q1)} / ${formatCompactNum(stats.q3)}` },
          { label: 'Std Dev', value: formatCompactNum(stats.stdDev) },
          { label: 'IQR Outliers', value: `${stats.outlierCount} detected` },
        ].map((item) => (
          <div key={item.label} className="bg-slate-50 border border-slate-200/80 rounded-md px-3 py-2">
            <div className="text-[11px] text-slate-500">{item.label}</div>
            <div className="text-xs font-mono tabular-nums font-semibold text-slate-900 mt-0.5 truncate">
              {item.value}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const OutlierBoxPlotChart: React.FC<{ columns: ColumnProfile[] }> = ({ columns }) => {
  const numCols = useMemo(
    () =>
      columns.filter(
        (c) =>
          (c.inferredType === 'numeric_continuous' || c.inferredType === 'numeric_discrete') &&
          c.numericStats
      ),
    [columns]
  );

  const [mode, setMode] = useState<'normalized' | 'single'>('normalized');
  const [selectedName, setSelectedName] = useState<string>(numCols[0]?.name ?? '');
  const [hoveredCol, setHoveredCol] = useState<ColumnProfile | null>(null);

  if (numCols.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-slate-900">Box Plots &amp; Outlier Detection</h3>
        <p className="text-xs text-slate-500 mt-2">No numerical columns available for box plot outlier analysis.</p>
      </div>
    );
  }

  const singleCol = numCols.find((c) => c.name === selectedName) ?? numCols[0];
  const shownCols = mode === 'single' ? [singleCol] : numCols.slice(0, 10);

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Box Plots &amp; 1.5×IQR Outlier Detection</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Displays whisker bounds, Q1–Q3 interquartile box, median line, mean diamond, and flagged outlier points
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setMode('normalized')}
              className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap ${
                mode === 'normalized' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Normalized (0–100%)
            </button>
            <button
              type="button"
              onClick={() => setMode('single')}
              className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap ${
                mode === 'single' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Single Column Scale
            </button>
          </div>

          {mode === 'single' && (
            <select
              value={singleCol.name}
              onChange={(e) => setSelectedName(e.target.value)}
              aria-label="Select column for box plot"
              className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-md px-2.5 py-1.5 max-w-[200px]"
            >
              {numCols.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="space-y-3 bg-slate-50/60 border border-slate-200/80 rounded-md p-4">
        {shownCols.map((col) => {
          const s = col.numericStats!;
          const span = s.max - s.min;
          const toPct = (val: number) => (span === 0 ? 50 : ((val - s.min) / span) * 92 + 4);

          const lowerFence = s.iqr > 0 ? Math.max(s.min, s.q1 - 1.5 * s.iqr) : s.min;
          const upperFence = s.iqr > 0 ? Math.min(s.max, s.q3 + 1.5 * s.iqr) : s.max;

          const pLower = toPct(lowerFence);
          const pQ1 = toPct(s.q1);
          const pMed = toPct(s.median);
          const pMean = toPct(s.mean);
          const pQ3 = toPct(s.q3);
          const pUpper = toPct(upperFence);

          return (
            <div
              key={col.name}
              onMouseEnter={() => setHoveredCol(col)}
              onMouseLeave={() => setHoveredCol(null)}
              className="grid grid-cols-12 items-center gap-3 text-xs py-1"
            >
              <div className="col-span-4 sm:col-span-3 truncate font-medium text-slate-800" title={col.name}>
                {col.name}
                {s.outlierCount > 0 && (
                  <span className="ml-1.5 text-[11px] font-mono text-amber-700">({s.outlierCount})</span>
                )}
              </div>

              <div className="col-span-6 sm:col-span-7">
                <svg viewBox="0 0 400 32" className="w-full h-8 overflow-visible" role="img" aria-label={`Box plot for ${col.name}`}>
                  {/* Baseline grid */}
                  <line x1="16" y1="16" x2="384" y2="16" stroke="#e2e8f0" strokeWidth="1" strokeDasharray="2 2" />
                  {/* Whisker line */}
                  <line
                    x1={pLower * 4}
                    y1="16"
                    x2={pUpper * 4}
                    y2="16"
                    stroke="#475569"
                    strokeWidth="1.5"
                  />
                  {/* Lower whisker cap */}
                  <line x1={pLower * 4} y1="9" x2={pLower * 4} y2="23" stroke="#475569" strokeWidth="1.5" />
                  {/* Upper whisker cap */}
                  <line x1={pUpper * 4} y1="9" x2={pUpper * 4} y2="23" stroke="#475569" strokeWidth="1.5" />
                  {/* IQR Box */}
                  <rect
                    x={pQ1 * 4}
                    y="6"
                    width={Math.max(3, (pQ3 - pQ1) * 4)}
                    height="20"
                    rx="2"
                    fill="#dbeafe"
                    stroke="#1d4ed8"
                    strokeWidth="1.5"
                  />
                  {/* Median Line */}
                  <line x1={pMed * 4} y1="6" x2={pMed * 4} y2="26" stroke="#1e3a8a" strokeWidth="2.5" />
                  {/* Mean Marker */}
                  <circle cx={pMean * 4} cy="16" r="2.8" fill="#0284c7" />
                  {/* Outliers */}
                  {(s.outlierValues ?? []).slice(0, 20).map((ov, idx) => (
                    <circle
                      key={idx}
                      cx={toPct(ov) * 4}
                      cy="16"
                      r="3.2"
                      fill="#d97706"
                      stroke="#ffffff"
                      strokeWidth="1"
                    >
                      <title>{`${col.name} outlier: ${ov}`}</title>
                    </circle>
                  ))}
                </svg>
              </div>

              <div className="col-span-2 text-right font-mono tabular-nums text-[11px] text-slate-600 truncate">
                {formatCompactNum(s.min)}–{formatCompactNum(s.max)}
              </div>
            </div>
          );
        })}

        {mode === 'single' && singleCol.numericStats && (
          <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500 pt-2 border-t border-slate-200/70">
            <span>Min: {singleCol.numericStats.min.toLocaleString()}</span>
            <span>Q1: {singleCol.numericStats.q1.toLocaleString()}</span>
            <span>Median: {singleCol.numericStats.median.toLocaleString()}</span>
            <span>Q3: {singleCol.numericStats.q3.toLocaleString()}</span>
            <span>Max: {singleCol.numericStats.max.toLocaleString()}</span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-2.5 bg-blue-100 border border-blue-700 rounded-xs inline-block" />
            IQR Box (Q1–Q3)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-0.5 h-3 bg-blue-950 inline-block" />
            Median
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-600 inline-block" />
            Outlier (outside 1.5×IQR)
          </span>
        </div>
        <span className="font-mono tabular-nums text-slate-600">
          {hoveredCol?.numericStats
            ? `${hoveredCol.name}: Q1=${formatCompactNum(hoveredCol.numericStats.q1)}, Med=${formatCompactNum(
                hoveredCol.numericStats.median
              )}, Q3=${formatCompactNum(hoveredCol.numericStats.q3)}, Outliers=${hoveredCol.numericStats.outlierCount}`
            : 'Hover a row to inspect exact quartile bounds'}
        </span>
      </div>
    </div>
  );
};

export const CorrelationHeatmap: React.FC<{
  matrix: CorrelationMatrix;
  title?: string;
  onExportCsv?: () => void;
}> = ({ matrix, title = 'Pearson Correlation Heatmap', onExportCsv }) => {
  const [hoveredCell, setHoveredCell] = useState<{ a: string; b: string; r: number } | null>(null);

  if (matrix.columns.length < 2) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-slate-900">Numeric Correlation Matrix</h3>
        <p className="text-xs text-slate-500 mt-2">
          At least two non-constant numeric columns are required to compute a Pearson correlation matrix.
        </p>
      </div>
    );
  }

  function getCellStyle(r: number): { bg: string; text: string } {
    const abs = Math.abs(r);
    if (r === 1) return { bg: '#1e3a8a', text: '#ffffff' };
    if (r > 0) {
      if (abs >= 0.75) return { bg: '#1d4ed8', text: '#ffffff' };
      if (abs >= 0.45) return { bg: '#60a5fa', text: '#0f172a' };
      if (abs >= 0.2) return { bg: '#dbeafe', text: '#0f172a' };
      return { bg: '#f8fafc', text: '#475569' };
    } else {
      if (abs >= 0.75) return { bg: '#334155', text: '#ffffff' };
      if (abs >= 0.45) return { bg: '#94a3b8', text: '#0f172a' };
      if (abs >= 0.2) return { bg: '#e2e8f0', text: '#0f172a' };
      return { bg: '#f8fafc', text: '#475569' };
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Linear relationships across {matrix.columns.length} numeric variables (−1.0 to +1.0)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-xs font-mono tabular-nums text-slate-600 min-h-[20px]">
            {hoveredCell
              ? `${hoveredCell.a} × ${hoveredCell.b}: r = ${hoveredCell.r}`
              : matrix.strongPairs.length > 0
              ? `Strongest pair: ${matrix.strongPairs[0].colA} ↔ ${matrix.strongPairs[0].colB} (r = ${matrix.strongPairs[0].r})`
              : 'Hover a cell to inspect exact correlation'}
          </div>
          {onExportCsv && (
            <button
              type="button"
              onClick={onExportCsv}
              className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:border-blue-500 hover:text-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Export CSV
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="border-collapse text-xs w-full">
          <thead>
            <tr>
              <th className="p-2 text-left text-slate-500 font-medium min-w-[120px]">Feature</th>
              {matrix.columns.map((col) => (
                <th
                  key={col}
                  className="p-2 text-center text-slate-600 font-medium max-w-[90px] truncate"
                  title={col}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.columns.map((rowCol, i) => (
              <tr key={rowCol}>
                <td className="p-2 font-medium text-slate-700 truncate max-w-[140px]" title={rowCol}>
                  {rowCol}
                </td>
                {matrix.columns.map((colName, j) => {
                  const r = matrix.values[i][j];
                  const style = getCellStyle(r);
                  return (
                    <td
                      key={`${rowCol}-${colName}`}
                      onMouseEnter={() => setHoveredCell({ a: rowCol, b: colName, r })}
                      onMouseLeave={() => setHoveredCell(null)}
                      style={{ backgroundColor: style.bg, color: style.text }}
                      className="p-2 text-center font-mono tabular-nums border border-white cursor-default transition-opacity hover:opacity-90"
                    >
                      {r.toFixed(2)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-4 mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs inline-block bg-[#334155]" /> Strong Negative (−0.75 to −1.0)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs inline-block bg-[#f8fafc] border border-slate-200" /> Weak / Near Zero
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs inline-block bg-[#60a5fa]" /> Moderate Positive (+0.45+)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs inline-block bg-[#1d4ed8]" /> Strong Positive (+0.75+)
        </span>
      </div>
    </div>
  );
};

export const AlgorithmRankingChart: React.FC<{ algorithms: AlgorithmRecommendation[] }> = ({
  algorithms,
}) => {
  if (algorithms.length === 0) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex items-baseline justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Algorithm Suitability Comparison</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Relative dataset fit scores grounded in sample size, feature types, and statistical properties
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500">Scale 0–100</span>
      </div>

      <div className="space-y-3">
        {algorithms.map((algo) => (
          <div key={`${algo.rank}-${algo.algorithmName}`} className="grid grid-cols-12 items-center gap-3 text-xs group">
            <div className="col-span-5 sm:col-span-4 min-w-0">
              <div className="font-semibold text-slate-900 truncate" title={algo.algorithmName}>
                #{algo.rank}. {algo.algorithmName}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {algo.paradigm} · {algo.suitabilityTier}
              </div>
            </div>
            <div className="col-span-5 sm:col-span-7">
              <div className="h-3 w-full bg-slate-100 rounded-xs overflow-hidden">
                <div
                  className={`h-full rounded-xs transition-all ${
                    algo.suitabilityTier === 'Primary Fit'
                      ? 'bg-blue-700'
                      : algo.suitabilityTier === 'Strong Alternative'
                      ? 'bg-blue-500'
                      : 'bg-slate-400'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(5, algo.fitScore))}%` }}
                  title={`${algo.algorithmName}: Fit ${algo.fitScore}/100`}
                />
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1 text-right font-mono tabular-nums font-semibold text-slate-900">
              {algo.fitScore}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-4 mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-blue-700 rounded-xs inline-block" /> Primary Fit
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-blue-500 rounded-xs inline-block" /> Strong Alternative
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-slate-400 rounded-xs inline-block" /> Exploratory
        </span>
      </div>
    </div>
  );
};

export const AlgorithmParadigmRankingChart: React.FC<{ algorithms: AlgorithmRecommendation[] }> = ({
  algorithms,
}) => {
  const [hovered, setHovered] = useState<AlgorithmRecommendation | null>(null);

  if (algorithms.length === 0) return null;

  const sorted = [...algorithms].sort((a, b) => a.rank - b.rank);
  const w = 520;
  const h = Math.max(180, sorted.length * 36 + 32);
  const leftPad = 155;
  const rightPad = 42;
  const chartW = w - leftPad - rightPad;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Algorithm Ranking Matrix</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Ordered comparison across analytical paradigms ({sorted.length} models)
          </p>
        </div>
        <span className="text-xs font-mono text-slate-500">
          {hovered ? `${hovered.algorithmName}: Rank #${hovered.rank} · Fit ${hovered.fitScore}/100` : 'Hover nodes for details'}
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[420px] h-auto" role="img" aria-label="Algorithm ranking visualization">
          {[0, 25, 50, 75, 100].map((tick) => {
            const x = leftPad + (tick / 100) * chartW;
            return (
              <g key={tick}>
                <line x1={x} y1="14" x2={x} y2={h - 22} stroke="#e2e8f0" strokeDasharray="2 2" />
                <text x={x} y={h - 6} textAnchor="middle" fontSize="10" fill="#64748b" fontFamily="monospace">
                  {tick}
                </text>
              </g>
            );
          })}

          {sorted.map((algo, idx) => {
            const y = 26 + idx * 36;
            const xVal = leftPad + (Math.min(100, Math.max(0, algo.fitScore)) / 100) * chartW;
            const fill =
              algo.suitabilityTier === 'Primary Fit'
                ? '#1d4ed8'
                : algo.suitabilityTier === 'Strong Alternative'
                ? '#3b82f6'
                : '#64748b';
            return (
              <g
                key={`${algo.rank}-${algo.algorithmName}`}
                onMouseEnter={() => setHovered(algo)}
                onMouseLeave={() => setHovered(null)}
                className="cursor-pointer"
              >
                <text x="4" y={y + 4} fontSize="11" fontWeight="600" fill="#0f172a">
                  #{algo.rank} {algo.algorithmName.slice(0, 20)}
                  {algo.algorithmName.length > 20 ? '…' : ''}
                </text>
                <line x1={leftPad} y1={y} x2={xVal} y2={y} stroke={fill} strokeWidth="3" strokeOpacity="0.35" />
                <circle cx={xVal} cy={y} r={hovered?.rank === algo.rank ? 7 : 5.5} fill={fill} stroke="#ffffff" strokeWidth="1.5" />
                <text x={xVal + 10} y={y + 4} fontSize="10" fontWeight="600" fill="#334155" fontFamily="monospace">
                  {algo.fitScore}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export const TargetFeatureImportanceChart: React.FC<{
  profile: DatasetProfile;
  targetVariable: string;
  inputVariables: string[];
}> = ({ profile, targetVariable, inputVariables }) => {
  const colMap = useMemo(() => new Map(profile.columns.map((c) => [c.name, c])), [profile.columns]);
  const targetCol = colMap.get(targetVariable);
  const isUnsupervised = !targetCol || targetVariable.toLowerCase().includes('unsupervised');

  const featureScores = useMemo(() => {
    const records = profile.records && profile.records.length > 0 ? profile.records : profile.previewRows;
    const candidates = inputVariables.filter((name) => colMap.has(name) && name !== targetVariable);

    if (isUnsupervised) {
      // Unsupervised dispersion/signal proxy (normalized coefficient of variation or cardinality balance)
      return candidates
        .map((name) => {
          const col = colMap.get(name)!;
          let score = 0;
          let metricLabel = 'Dispersion';
          if (col.numericStats) {
            const meanAbs = Math.abs(col.numericStats.mean);
            const cv = meanAbs > 0 ? Math.min(1, col.numericStats.stdDev / meanAbs) : 0.4;
            score = Number(Math.max(0.15, cv).toFixed(3));
            metricLabel = 'Norm. Std/Mean';
          } else {
            score = Number(Math.min(0.9, col.uniqueCount / Math.max(2, profile.rowCount * 0.4)).toFixed(3));
            metricLabel = 'Category Spread';
          }
          return { name, score, metricLabel, detail: `${col.inferredType.replace('_', ' ')}` };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 12);
    }

    const targetIsNumeric =
      targetCol.inferredType === 'numeric_continuous' ||
      targetCol.inferredType === 'numeric_discrete' ||
      targetCol.inferredType === 'boolean';

    const targetNumericVals = records.map((r) => {
      const raw = r[targetVariable];
      if (targetCol.inferredType === 'boolean') {
        const s = (raw ?? '').trim().toLowerCase();
        if (['1', 'true', 'yes', 'y'].includes(s)) return 1;
        if (['0', 'false', 'no', 'n'].includes(s)) return 0;
        return null;
      }
      return parseNum(raw);
    });

    const computePearson = (xs: (number | null)[], ys: (number | null)[]): number => {
      const pairs: [number, number][] = [];
      for (let i = 0; i < xs.length; i++) {
        if (xs[i] !== null && ys[i] !== null) pairs.push([xs[i]!, ys[i]!]);
      }
      if (pairs.length < 3) return 0;
      const mx = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
      const my = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
      let num = 0;
      let dx = 0;
      let dy = 0;
      for (const [x, y] of pairs) {
        num += (x - mx) * (y - my);
        dx += (x - mx) ** 2;
        dy += (y - my) ** 2;
      }
      const den = Math.sqrt(dx * dy);
      return den > 0 ? Math.abs(num / den) : 0;
    };

    const computeEta = (cats: string[], ys: (number | null)[]): number => {
      const valid: { g: string; y: number }[] = [];
      for (let i = 0; i < cats.length; i++) {
        if (cats[i] && ys[i] !== null) valid.push({ g: cats[i], y: ys[i]! });
      }
      if (valid.length < 3) return 0;
      const overallMean = valid.reduce((s, v) => s + v.y, 0) / valid.length;
      const groups = new Map<string, number[]>();
      for (const v of valid) {
        const arr = groups.get(v.g) ?? [];
        arr.push(v.y);
        groups.set(v.g, arr);
      }
      let ssb = 0;
      let sst = 0;
      for (const arr of groups.values()) {
        const gMean = arr.reduce((s, v) => s + v, 0) / arr.length;
        ssb += arr.length * (gMean - overallMean) ** 2;
      }
      for (const v of valid) {
        sst += (v.y - overallMean) ** 2;
      }
      return sst > 0 ? Math.sqrt(Math.min(1, ssb / sst)) : 0;
    };

    return candidates
      .map((name) => {
        const col = colMap.get(name)!;
        const isNum = col.inferredType === 'numeric_continuous' || col.inferredType === 'numeric_discrete' || col.inferredType === 'boolean';
        let score = 0;
        let metricLabel = '|Pearson r|';

        if (targetIsNumeric && isNum) {
          const xs = records.map((r) => {
            if (col.inferredType === 'boolean') {
              const s = (r[name] ?? '').trim().toLowerCase();
              if (['1', 'true', 'yes', 'y'].includes(s)) return 1;
              if (['0', 'false', 'no', 'n'].includes(s)) return 0;
              return null;
            }
            return parseNum(r[name]);
          });
          score = computePearson(xs, targetNumericVals);
          metricLabel = '|Pearson r|';
        } else if (targetIsNumeric && !isNum) {
          const cats = records.map((r) => (r[name] ?? '').trim());
          score = computeEta(cats, targetNumericVals);
          metricLabel = 'Eta (η)';
        } else {
          // Fallback: group dispersion against categorical target
          const cats = records.map((r) => (r[targetVariable] ?? '').trim());
          if (isNum) {
            const xs = records.map((r) => parseNum(r[name]));
            score = computeEta(cats, xs);
            metricLabel = 'Eta (η)';
          } else {
            score = 0.25;
            metricLabel = 'Categorical';
          }
        }

        return {
          name,
          score: Number(score.toFixed(3)),
          metricLabel,
          detail: col.inferredType.replace('_', ' '),
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);
  }, [colMap, inputVariables, isUnsupervised, profile.previewRows, profile.records, profile.rowCount, targetCol, targetVariable]);

  if (featureScores.length === 0) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex items-baseline justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            {isUnsupervised
              ? 'Feature Variance & Signal Profile'
              : `Target Variable (${targetVariable}) — Feature Association`}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {isUnsupervised
              ? 'Relative dispersion across canonical predictive features (no supervised target)'
              : 'Empirical statistical association (|r| / η) computed from uploaded dataset across included features only'}
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500">0.00–1.00</span>
      </div>

      <div className="space-y-2.5">
        {featureScores.map((f) => {
          const widthPct = Math.max(4, Math.round(f.score * 100));
          return (
            <div key={f.name} className="grid grid-cols-12 items-center gap-3 text-xs">
              <div className="col-span-5 sm:col-span-4 min-w-0">
                <div className="font-mono font-medium text-slate-900 truncate" title={f.name}>
                  {f.name}
                </div>
                <div className="text-[11px] text-slate-500 truncate">{f.metricLabel}</div>
              </div>
              <div className="col-span-5 sm:col-span-7">
                <div className="h-3 w-full bg-slate-100 rounded-xs overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-xs transition-all"
                    style={{ width: `${widthPct}%` }}
                    title={`${f.name}: ${f.score} (${f.metricLabel})`}
                  />
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1 text-right font-mono tabular-nums font-semibold text-slate-900">
                {f.score.toFixed(2)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
