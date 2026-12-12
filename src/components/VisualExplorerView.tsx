import React, { useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { Download, FileSpreadsheet, Info } from 'lucide-react';
import type { DatasetProfile } from '../types/analytics';
import { formatCompactNum } from '../utils/dataProfiler';
import {
  type AggregationMode,
  type BoxSummary,
  CHART_TYPE_LIST,
  type ChartTypeId,
  POWER_BI_BLUE_PALETTE,
  buildCategoryAggregation,
  buildDynamicHistogram,
  buildGroupedBoxPlots,
  buildScatterSeries,
  buildTimeSeriesData,
  detectChartColumns,
  downloadChartContainerSvg,
  downloadCsvData,
  evaluateChartSuitability,
} from '../utils/chartData';
import { CompletenessBarChart, CorrelationHeatmap, TypeCompositionChart } from './Charts';
import { BusinessAnalyticsSection } from './BusinessAnalyticsCharts';

interface CustomTooltipPayloadItem {
  name?: string | number;
  value?: string | number;
  color?: string;
  payload?: Record<string, unknown>;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string | number;
  unitLabel?: string;
}

const PowerBiTooltip: React.FC<CustomTooltipProps> = ({ active, payload, label, unitLabel }) => {
  if (!active || !payload || payload.length === 0) return null;
  const first = payload[0];
  const rawPayload = first.payload ?? {};

  return (
    <div className="bg-white border border-slate-200 rounded-md shadow-sm px-3 py-2 text-xs text-slate-800 max-w-[240px]">
      {label !== undefined && label !== '' && (
        <div className="font-semibold text-slate-900 mb-1 truncate">{String(label)}</div>
      )}
      {typeof rawPayload.rangeFull === 'string' && (
        <div className="font-semibold text-slate-900 mb-1">{rawPayload.rangeFull}</div>
      )}
      {payload.map((entry, i) => {
        const valNum = typeof entry.value === 'number' ? entry.value : Number(entry.value);
        const formatted = Number.isFinite(valNum) ? valNum.toLocaleString() : String(entry.value ?? '');
        return (
          <div key={i} className="flex items-center justify-between gap-3 py-0.5">
            <span className="flex items-center gap-1.5 text-slate-600 truncate">
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color || '#1d4ed8' }}
              />
              {String(entry.name || unitLabel || 'Value')}
            </span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {formatted}
              {typeof rawPayload.sharePct === 'number' ? ` (${rawPayload.sharePct}%)` : ''}
              {typeof rawPayload.pct === 'number' && typeof rawPayload.rangeFull === 'string'
                ? ` (${rawPayload.pct}%)`
                : ''}
            </span>
          </div>
        );
      })}
      {typeof rawPayload.count === 'number' && typeof rawPayload.rangeFull !== 'string' && (
        <div className="text-[11px] text-slate-500 mt-1 pt-1 border-t border-slate-100 font-mono tabular-nums">
          Observations: {rawPayload.count.toLocaleString()}
        </div>
      )}
    </div>
  );
};

const ScatterTooltip: React.FC<CustomTooltipProps & { xLabel: string; yLabel: string }> = ({
  active,
  payload,
  xLabel,
  yLabel,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = (payload[0]?.payload ?? {}) as { x?: number; y?: number; group?: string; rowIdx?: number };
  if (typeof pt.x !== 'number' || typeof pt.y !== 'number') return null;

  return (
    <div className="bg-white border border-slate-200 rounded-md shadow-sm px-3 py-2 text-xs text-slate-800">
      {pt.group && <div className="font-semibold text-blue-700 mb-1">{pt.group}</div>}
      <div className="flex justify-between gap-4">
        <span className="text-slate-500">{xLabel}:</span>
        <span className="font-mono tabular-nums font-semibold text-slate-900">{pt.x.toLocaleString()}</span>
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-slate-500">{yLabel}:</span>
        <span className="font-mono tabular-nums font-semibold text-slate-900">{pt.y.toLocaleString()}</span>
      </div>
      {pt.rowIdx && (
        <div className="text-[11px] text-slate-400 mt-1 font-mono">Row #{pt.rowIdx}</div>
      )}
    </div>
  );
};

const SuitabilityNotice: React.FC<{
  chartTitle: string;
  reason: string;
  suggestion?: string;
}> = ({ chartTitle, reason, suggestion }) => (
  <div className="bg-slate-50 border border-slate-200 rounded-md p-5 flex items-start gap-3 text-xs">
    <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
    <div className="space-y-1">
      <div className="font-semibold text-slate-900">{chartTitle} Not Statistically Suitable for This Dataset</div>
      <p className="text-slate-600 leading-relaxed">{reason}</p>
      {suggestion && <p className="text-blue-700 font-medium pt-0.5">{suggestion}</p>}
    </div>
  </div>
);

const ChartExportButtons: React.FC<{
  onExportCsv: () => void;
  onExportSvg?: () => void;
  disableSvg?: boolean;
}> = ({ onExportCsv, onExportSvg, disableSvg = false }) => (
  <div className="flex items-center gap-1.5 shrink-0">
    <button
      type="button"
      onClick={onExportCsv}
      title="Download plotted chart data as CSV"
      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:border-blue-500 hover:text-blue-700 rounded-md transition-colors whitespace-nowrap"
    >
      <FileSpreadsheet className="w-3 h-3" />
      CSV
    </button>
    {onExportSvg && !disableSvg && (
      <button
        type="button"
        onClick={onExportSvg}
        title="Download chart graphic as SVG"
        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:border-blue-500 hover:text-blue-700 rounded-md transition-colors whitespace-nowrap"
      >
        <Download className="w-3 h-3" />
        SVG
      </button>
    )}
  </div>
);

/* -------------------------------------------------------------------------- */
/* REUSABLE BOX PLOT VISUAL (ACROSS NUMERIC COLUMNS OR GROUPED BY CATEGORY)   */
/* -------------------------------------------------------------------------- */

const InteractiveBoxPlotSvg: React.FC<{
  boxes: BoxSummary[];
  unitTitle: string;
  defaultNormalized?: boolean;
}> = ({ boxes, unitTitle, defaultNormalized = false }) => {
  const [hovered, setHovered] = useState<BoxSummary | null>(null);
  const [normalized, setNormalized] = useState(defaultNormalized);

  if (boxes.length === 0) return null;

  const globalMin = Math.min(...boxes.map((b) => b.min));
  const globalMax = Math.max(...boxes.map((b) => b.max));

  return (
    <div className="space-y-3">
      {boxes.length > 1 && (
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500">Comparing {boxes.length} distributions ({unitTitle})</span>
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setNormalized(false)}
              className={`px-2 py-0.5 text-[11px] font-medium rounded-sm ${
                !normalized ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Shared Scale
            </button>
            <button
              type="button"
              onClick={() => setNormalized(true)}
              className={`px-2 py-0.5 text-[11px] font-medium rounded-sm ${
                normalized ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Normalized 0–100%
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2.5 bg-slate-50/70 border border-slate-200/80 rounded-md p-4">
        {boxes.map((b) => {
          const minRef = normalized ? b.min : globalMin;
          const maxRef = normalized ? b.max : globalMax;
          const span = maxRef - minRef;
          const toPct = (v: number) => (span === 0 ? 50 : ((v - minRef) / span) * 90 + 5);

          const pLow = toPct(b.lowerWhisker);
          const pQ1 = toPct(b.q1);
          const pMed = toPct(b.median);
          const pMean = toPct(b.mean);
          const pQ3 = toPct(b.q3);
          const pHigh = toPct(b.upperWhisker);

          return (
            <div
              key={b.label}
              onMouseEnter={() => setHovered(b)}
              onMouseLeave={() => setHovered(null)}
              className="grid grid-cols-12 items-center gap-3 text-xs py-1 rounded-sm hover:bg-white/80 px-1"
            >
              <div className="col-span-4 sm:col-span-3 truncate font-medium text-slate-800" title={b.label}>
                {b.label}
                {b.outliers.length > 0 && (
                  <span className="ml-1 text-[11px] font-mono text-amber-700">({b.outliers.length})</span>
                )}
              </div>

              <div className="col-span-6 sm:col-span-7">
                <svg viewBox="0 0 400 32" className="w-full h-8 overflow-visible" role="img" aria-label={`Box plot for ${b.label}`}>
                  <line x1="20" y1="16" x2="380" y2="16" stroke="#e2e8f0" strokeWidth="1" strokeDasharray="2 2" />
                  <line x1={pLow * 4} y1="16" x2={pHigh * 4} y2="16" stroke="#475569" strokeWidth="1.5" />
                  <line x1={pLow * 4} y1="9" x2={pLow * 4} y2="23" stroke="#475569" strokeWidth="1.5" />
                  <line x1={pHigh * 4} y1="9" x2={pHigh * 4} y2="23" stroke="#475569" strokeWidth="1.5" />
                  <rect
                    x={pQ1 * 4}
                    y="6"
                    width={Math.max(4, (pQ3 - pQ1) * 4)}
                    height="20"
                    rx="2"
                    fill="#dbeafe"
                    stroke="#1d4ed8"
                    strokeWidth="1.5"
                  />
                  <line x1={pMed * 4} y1="6" x2={pMed * 4} y2="26" stroke="#1e3a8a" strokeWidth="2.5" />
                  <circle cx={pMean * 4} cy="16" r="2.8" fill="#0284c7" />
                  {b.outliers.map((ov, idx) => (
                    <circle
                      key={idx}
                      cx={toPct(ov) * 4}
                      cy="16"
                      r="3.2"
                      fill="#d97706"
                      stroke="#ffffff"
                      strokeWidth="1"
                    >
                      <title>{`${b.label} outlier: ${ov}`}</title>
                    </circle>
                  ))}
                </svg>
              </div>

              <div className="col-span-2 text-right font-mono tabular-nums text-[11px] text-slate-600 truncate">
                {formatCompactNum(b.min)}–{formatCompactNum(b.max)}
              </div>
            </div>
          );
        })}

        {!normalized && (
          <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500 pt-2 border-t border-slate-200/70">
            <span>Min: {formatCompactNum(globalMin)}</span>
            <span>Mid: {formatCompactNum((globalMin + globalMax) / 2)}</span>
            <span>Max: {formatCompactNum(globalMax)}</span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-2.5 bg-blue-100 border border-blue-700 rounded-xs inline-block" /> IQR (Q1–Q3)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-0.5 h-3 bg-blue-950 inline-block" /> Median
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-sky-600 inline-block" /> Mean
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-600 inline-block" /> Outliers (1.5×IQR)
          </span>
        </div>
        <span className="font-mono tabular-nums text-slate-700">
          {hovered
            ? `${hovered.label} (n=${hovered.count}): Q1=${formatCompactNum(hovered.q1)}, Med=${formatCompactNum(
                hovered.median
              )}, Q3=${formatCompactNum(hovered.q3)}, Outliers=${hovered.outliers.length}`
            : 'Hover row to inspect quartiles'}
        </span>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 1. INTERACTIVE CHART BUILDER STUDIO (SWITCH BETWEEN ALL 9 CHART TYPES)     */
/* -------------------------------------------------------------------------- */

const InteractiveChartStudio: React.FC<{ profile: DatasetProfile }> = ({ profile }) => {
  const studioRef = useRef<HTMLDivElement>(null);
  const detected = useMemo(() => detectChartColumns(profile), [profile]);

  const [chartType, setChartType] = useState<ChartTypeId>('bar');
  const [categoryCol, setCategoryCol] = useState<string>(detected.categoricalCols[0]?.name ?? '');
  const [timeCol, setTimeCol] = useState<string>(detected.temporalCols[0]?.name ?? '');
  const [metricCol, setMetricCol] = useState<string>(detected.numericCols[0]?.name ?? '');
  const [aggMode, setAggMode] = useState<AggregationMode>('count');
  const [xNumericCol, setXNumericCol] = useState<string>(detected.scatterNumericCols[0]?.name ?? '');
  const [yNumericCol, setYNumericCol] = useState<string>(
    detected.scatterNumericCols[1]?.name ?? detected.scatterNumericCols[0]?.name ?? ''
  );
  const [colorCol, setColorCol] = useState<string>(detected.categoricalCols[0]?.name ?? '');
  const [histBins, setHistBins] = useState<number>(10);
  const [boxGroupCol, setBoxGroupCol] = useState<string>(detected.categoricalCols[0]?.name ?? '');

  // Safe active column fallbacks
  const activeCat = detected.categoricalCols.some((c) => c.name === categoryCol)
    ? categoryCol
    : detected.categoricalCols[0]?.name ?? '';
  const activePieCat = detected.pieCategoricalCols.some((c) => c.name === categoryCol)
    ? categoryCol
    : detected.pieCategoricalCols[0]?.name ?? '';
  const activeTime = detected.temporalCols.some((c) => c.name === timeCol)
    ? timeCol
    : detected.temporalCols[0]?.name ?? '';
  const activeMetric = detected.numericCols.some((c) => c.name === metricCol)
    ? metricCol
    : detected.numericCols[0]?.name ?? '';
  const activeXNum = detected.scatterNumericCols.some((c) => c.name === xNumericCol)
    ? xNumericCol
    : detected.scatterNumericCols[0]?.name ?? '';
  const activeYNum = detected.scatterNumericCols.some((c) => c.name === yNumericCol)
    ? yNumericCol
    : detected.scatterNumericCols[1]?.name ?? detected.scatterNumericCols[0]?.name ?? '';
  const activeColor = detected.categoricalCols.some((c) => c.name === colorCol) ? colorCol : '';
  const activeBoxGroup = detected.categoricalCols.some((c) => c.name === boxGroupCol) ? boxGroupCol : '';

  const suitability = useMemo(
    () => evaluateChartSuitability(chartType, profile, detected),
    [chartType, profile, detected]
  );

  // Compute data for active chart
  const categoryData = useMemo(() => {
    if (!activeCat) return [];
    const isPieLike = chartType === 'pie' || chartType === 'doughnut';
    return buildCategoryAggregation(
      profile,
      isPieLike ? activePieCat : activeCat,
      activeMetric,
      aggMode,
      isPieLike ? 8 : 12,
      isPieLike
    );
  }, [profile, activeCat, activePieCat, activeMetric, aggMode, chartType]);

  const timeData = useMemo(() => {
    if (!activeTime) return { points: [], granularityLabel: '' };
    return buildTimeSeriesData(profile, activeTime, activeMetric, aggMode);
  }, [profile, activeTime, activeMetric, aggMode]);

  const histData = useMemo(() => {
    if (!activeMetric) return { bins: [], count: 0, min: 0, max: 0, mean: 0, median: 0 };
    return buildDynamicHistogram(profile, activeMetric, histBins);
  }, [profile, activeMetric, histBins]);

  const scatterData = useMemo(() => {
    if (!activeXNum || !activeYNum) return { series: [], totalPoints: 0, pearsonR: null };
    return buildScatterSeries(profile, activeXNum, activeYNum, activeColor);
  }, [profile, activeXNum, activeYNum, activeColor]);

  const boxData = useMemo(() => {
    if (!activeMetric) return [];
    return buildGroupedBoxPlots(profile, activeMetric, activeBoxGroup);
  }, [profile, activeMetric, activeBoxGroup]);

  const baseName = profile.fileName.replace(/\.[^.]+$/, '');

  const handleExportCsv = () => {
    switch (chartType) {
      case 'bar':
      case 'pie':
      case 'doughnut':
        downloadCsvData(
          `${baseName}_${chartType}_${activeCat}.csv`,
          [activeCat, aggMode === 'count' ? 'Record_Count' : `${aggMode.toUpperCase()}_${activeMetric}`, 'Share_Pct'],
          categoryData.map((d) => [d.name, d.value, `${d.sharePct}%`])
        );
        break;
      case 'line':
      case 'area':
        downloadCsvData(
          `${baseName}_${chartType}_${activeTime}.csv`,
          [activeTime, aggMode === 'count' ? 'Record_Count' : `${aggMode.toUpperCase()}_${activeMetric}`, 'Observations'],
          timeData.points.map((p) => [p.label, p.value, p.count])
        );
        break;
      case 'histogram':
        downloadCsvData(
          `${baseName}_histogram_${activeMetric}.csv`,
          ['Bin_Range', 'Bin_Start', 'Bin_End', 'Count', 'Share_Pct'],
          histData.bins.map((b) => [b.rangeFull, b.start, b.end, b.count, `${b.pct}%`])
        );
        break;
      case 'scatter':
        downloadCsvData(
          `${baseName}_scatter_${activeXNum}_vs_${activeYNum}.csv`,
          [activeXNum, activeYNum, activeColor || 'Group', 'Row_Index'],
          scatterData.series.flatMap((s) => s.points.map((p) => [p.x, p.y, p.group, p.rowIdx]))
        );
        break;
      case 'boxplot':
        downloadCsvData(
          `${baseName}_boxplot_${activeMetric}.csv`,
          ['Group', 'Count', 'Min', 'Lower_Whisker', 'Q1', 'Median', 'Mean', 'Q3', 'Upper_Whisker', 'Max', 'Outliers'],
          boxData.map((b) => [
            b.label,
            b.count,
            b.min,
            b.lowerWhisker,
            b.q1,
            b.median,
            Number(b.mean.toFixed(3)),
            b.q3,
            b.upperWhisker,
            b.max,
            b.outliers.length,
          ])
        );
        break;
      case 'heatmap':
        downloadCsvData(
          `${baseName}_correlation_matrix.csv`,
          ['Feature', ...profile.correlationMatrix.columns],
          profile.correlationMatrix.columns.map((col, idx) => [col, ...profile.correlationMatrix.values[idx]])
        );
        break;
    }
  };

  const handleExportSvg = () => {
    downloadChartContainerSvg(studioRef.current, `${baseName}_${chartType}_chart.svg`);
  };

  const metricLabel =
    aggMode === 'count' ? 'Record Count' : `${aggMode === 'sum' ? 'Total' : 'Average'} ${activeMetric}`;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Interactive Chart Studio</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Switch visualization types and customize X-axis, Y-axis, and categorical breakdowns directly from{' '}
            <span className="font-mono">{profile.fileName}</span>
          </p>
        </div>
        <ChartExportButtons
          onExportCsv={handleExportCsv}
          onExportSvg={handleExportSvg}
          disableSvg={chartType === 'heatmap' || !suitability.suitable}
        />
      </div>

      {/* Chart Type Switcher */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-md" role="tablist" aria-label="Chart type selector">
        {CHART_TYPE_LIST.map((ct) => {
          const isActive = chartType === ct.id;
          const check = evaluateChartSuitability(ct.id, profile, detected);
          return (
            <button
              key={ct.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setChartType(ct.id)}
              title={check.suitable ? ct.shortDesc : check.reason}
              className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-blue-700 text-white shadow-xs'
                  : check.suitable
                  ? 'text-slate-700 hover:bg-white hover:text-slate-900'
                  : 'text-slate-400 hover:bg-white/60 hover:text-slate-600'
              }`}
            >
              {ct.label}
            </button>
          );
        })}
      </div>

      {/* Dynamic Axis & Column Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50/80 border border-slate-200/80 rounded-md p-3.5 text-xs">
        {(chartType === 'bar' || chartType === 'pie' || chartType === 'doughnut') && (
          <>
            <div>
              <label htmlFor="studio-cat-col" className="block font-medium text-slate-600 mb-1">
                {chartType === 'bar' ? 'X-Axis (Category)' : 'Category Column'}
              </label>
              <select
                id="studio-cat-col"
                value={chartType === 'bar' ? activeCat : activePieCat}
                onChange={(e) => setCategoryCol(e.target.value)}
                disabled={detected.categoricalCols.length === 0}
                className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
              >
                {(chartType === 'bar' ? detected.categoricalCols : detected.pieCategoricalCols).map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name} ({c.uniqueCount})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="studio-agg" className="block font-medium text-slate-600 mb-1">
                Aggregation
              </label>
              <select
                id="studio-agg"
                value={aggMode}
                onChange={(e) => setAggMode(e.target.value as AggregationMode)}
                className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
              >
                <option value="count">Record Count</option>
                {detected.numericCols.length > 0 && <option value="avg">Average (Mean)</option>}
                {detected.numericCols.length > 0 && <option value="sum">Sum (Total)</option>}
              </select>
            </div>
            <div>
              <label htmlFor="studio-y-metric" className="block font-medium text-slate-600 mb-1">
                Y-Axis / Value Metric
              </label>
              <select
                id="studio-y-metric"
                value={activeMetric}
                disabled={aggMode === 'count' || detected.numericCols.length === 0}
                onChange={(e) => setMetricCol(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
              >
                {detected.numericCols.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {(chartType === 'line' || chartType === 'area') && (
          <>
            <div>
              <label htmlFor="studio-time-col" className="block font-medium text-slate-600 mb-1">
                X-Axis (Time / Period)
              </label>
              <select
                id="studio-time-col"
                value={activeTime}
                disabled={detected.temporalCols.length === 0}
                onChange={(e) => setTimeCol(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900 disabled:bg-slate-100"
              >
                {detected.temporalCols.length === 0 ? (
                  <option value="">No temporal column detected</option>
                ) : (
                  detected.temporalCols.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label htmlFor="studio-time-agg" className="block font-medium text-slate-600 mb-1">
                Aggregation
              </label>
              <select
                id="studio-time-agg"
                value={aggMode}
                onChange={(e) => setAggMode(e.target.value as AggregationMode)}
                className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
              >
                <option value="count">Record Count</option>
                {detected.numericCols.length > 0 && <option value="sum">Sum (Total)</option>}
                {detected.numericCols.length > 0 && <option value="avg">Average (Mean)</option>}
              </select>
            </div>
            <div>
              <label htmlFor="studio-time-y" className="block font-medium text-slate-600 mb-1">
                Y-Axis (Metric)
              </label>
              <select
                id="studio-time-y"
                value={activeMetric}
                disabled={aggMode === 'count' || detected.numericCols.length === 0}
                onChange={(e) => setMetricCol(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
              >
                {detected.numericCols.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {chartType === 'histogram' && (
          <>
            <div>
              <label htmlFor="studio-hist-col" className="block font-medium text-slate-600 mb-1">
                Numeric Column
              </label>
              <select
                id="studio-hist-col"
                value={activeMetric}
                onChange={(e) => setMetricCol(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
              >
                {detected.numericCols.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="studio-hist-bins" className="block font-medium text-slate-600 mb-1">
                Histogram Bins
              </label>
              <select
                id="studio-hist-bins"
                value={histBins}
                onChange={(e) => setHistBins(Number(e.target.value))}
                className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
              >
                {[6, 8, 10, 12, 16].map((b) => (
                  <option key={b} value={b}>
                    {b} bins
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {chartType === 'scatter' && (
          <>
            <div>
              <label htmlFor="studio-x-num" className="block font-medium text-slate-600 mb-1">
                X-Axis (Numeric)
              </label>
              <select
                id="studio-x-num"
                value={activeXNum}
                onChange={(e) => setXNumericCol(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
              >
                {detected.scatterNumericCols.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="studio-y-num" className="block font-medium text-slate-600 mb-1">
                Y-Axis (Numeric)
              </label>
              <select
                id="studio-y-num"
                value={activeYNum}
                onChange={(e) => setYNumericCol(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
              >
                {detected.scatterNumericCols.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="studio-color-cat" className="block font-medium text-slate-600 mb-1">
                Color by Category
              </label>
              <select
                id="studio-color-cat"
                value={activeColor}
                onChange={(e) => setColorCol(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
              >
                <option value="">None (All Points)</option>
                {detected.categoricalCols.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {chartType === 'boxplot' && (
          <>
            <div>
              <label htmlFor="studio-box-num" className="block font-medium text-slate-600 mb-1">
                Numeric Distribution
              </label>
              <select
                id="studio-box-num"
                value={activeMetric}
                onChange={(e) => setMetricCol(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
              >
                {detected.numericCols.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="studio-box-grp" className="block font-medium text-slate-600 mb-1">
                Compare Across Category
              </label>
              <select
                id="studio-box-grp"
                value={activeBoxGroup}
                onChange={(e) => setBoxGroupCol(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
              >
                <option value="">Overall Single Column</option>
                {detected.categoricalCols.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name} ({c.uniqueCount})
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {chartType === 'heatmap' && (
          <div className="sm:col-span-2 lg:col-span-4 flex items-center text-slate-600">
            Showing Pearson linear correlations across {profile.correlationMatrix.columns.length} non-constant numeric variables.
          </div>
        )}
      </div>

      {/* Rendered Studio Canvas */}
      <div ref={studioRef} className="pt-1">
        {!suitability.suitable ? (
          <SuitabilityNotice
            chartTitle={CHART_TYPE_LIST.find((c) => c.id === chartType)?.label ?? 'Chart'}
            reason={suitability.reason ?? 'Required columns are missing.'}
            suggestion="Try switching to Bar Chart, Histogram, Scatter Plot, Box Plot, Pie, or Doughnut Chart above."
          />
        ) : chartType === 'bar' ? (
          <div className="w-full h-[300px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} margin={{ top: 12, right: 20, left: 10, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => formatCompactNum(Number(v))}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<PowerBiTooltip unitLabel={metricLabel} />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="value" name={metricLabel} fill="#1d4ed8" radius={[3, 3, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : chartType === 'line' ? (
          <div className="space-y-2">
            <div className="text-[11px] text-slate-500">
              {timeData.granularityLabel} · {timeData.points.length} plotted points
            </div>
            <div className="w-full h-[290px] min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={timeData.points} margin={{ top: 12, right: 20, left: 10, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickFormatter={(v) => formatCompactNum(Number(v))}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<PowerBiTooltip unitLabel={metricLabel} />} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line
                    type="monotone"
                    dataKey="value"
                    name={metricLabel}
                    stroke="#1d4ed8"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#1d4ed8', stroke: '#ffffff', strokeWidth: 1.5 }}
                    activeDot={{ r: 5.5, fill: '#1e3a8a' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : chartType === 'area' ? (
          <div className="space-y-2">
            <div className="text-[11px] text-slate-500">
              {timeData.granularityLabel} · {timeData.points.length} plotted points
            </div>
            <div className="w-full h-[290px] min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timeData.points} margin={{ top: 12, right: 20, left: 10, bottom: 20 }}>
                  <defs>
                    <linearGradient id="studioAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1d4ed8" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#1d4ed8" stopOpacity={0.03} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickFormatter={(v) => formatCompactNum(Number(v))}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<PowerBiTooltip unitLabel={metricLabel} />} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="value"
                    name={metricLabel}
                    stroke="#1d4ed8"
                    strokeWidth={2.25}
                    fill="url(#studioAreaFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : chartType === 'histogram' ? (
          <div className="space-y-2">
            <div className="text-[11px] font-mono tabular-nums text-slate-500">
              n = {histData.count.toLocaleString()} · Mean {formatCompactNum(histData.mean)} · Median{' '}
              {formatCompactNum(histData.median)} · Range {formatCompactNum(histData.min)}–{formatCompactNum(histData.max)}
            </div>
            <div className="w-full h-[285px] min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={histData.bins} margin={{ top: 12, right: 20, left: 10, bottom: 20 }} barCategoryGap="4%">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<PowerBiTooltip unitLabel="Frequency" />} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="count" name={`${activeMetric} Frequency`} fill="#2563eb" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : chartType === 'scatter' ? (
          <div className="space-y-2">
            <div className="text-[11px] font-mono tabular-nums text-slate-500">
              {scatterData.totalPoints.toLocaleString()} observations · Pearson r ={' '}
              {scatterData.pearsonR !== null ? scatterData.pearsonR : 'N/A'}
            </div>
            <div className="w-full h-[290px] min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 12, right: 20, left: 10, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    type="number"
                    dataKey="x"
                    name={activeXNum}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickFormatter={(v) => formatCompactNum(Number(v))}
                    label={{ value: activeXNum, position: 'insideBottom', offset: -10, fontSize: 11, fill: '#64748b' }}
                  />
                  <YAxis
                    type="number"
                    dataKey="y"
                    name={activeYNum}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickFormatter={(v) => formatCompactNum(Number(v))}
                  />
                  <ZAxis range={[45, 45]} />
                  <Tooltip content={<ScatterTooltip xLabel={activeXNum} yLabel={activeYNum} />} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  {scatterData.series.map((s) => (
                    <Scatter key={s.groupName} name={s.groupName} data={s.points} fill={s.color} />
                  ))}
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : chartType === 'boxplot' ? (
          <InteractiveBoxPlotSvg
            key={activeBoxGroup || 'overall'}
            boxes={boxData}
            unitTitle={activeMetric}
            defaultNormalized={false}
          />
        ) : chartType === 'heatmap' ? (
          <CorrelationHeatmap
            matrix={profile.correlationMatrix}
            title="Correlation Heatmap"
            onExportCsv={handleExportCsv}
          />
        ) : (
          /* Pie or Doughnut */
          <div className="w-full h-[300px] min-w-0 relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="46%"
                  innerRadius={chartType === 'doughnut' ? 54 : 0}
                  outerRadius={88}
                  paddingAngle={chartType === 'doughnut' ? 2 : 1}
                  label={({ name, percent }) =>
                    `${String(name ?? '').slice(0, 14)} ${((percent ?? 0) * 100).toFixed(0)}%`
                  }
                  labelLine={{ stroke: '#94a3b8' }}
                >
                  {categoryData.map((entry, idx) => (
                    <Cell key={entry.name} fill={POWER_BI_BLUE_PALETTE[idx % POWER_BI_BLUE_PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip content={<PowerBiTooltip unitLabel={metricLabel} />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
            {chartType === 'doughnut' && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-8">
                <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                  {formatCompactNum(categoryData.reduce((s, d) => s + d.value, 0))}
                </span>
                <span className="text-[11px] text-slate-500">
                  {aggMode === 'count' ? 'Records' : aggMode === 'avg' ? 'Sum of Means' : 'Total'}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. DEDICATED CHART SUITE CARDS (ALL 9 TYPES DIRECTLY VISIBLE & INTERACTIVE) */
/* -------------------------------------------------------------------------- */

const BarChartCard: React.FC<{ profile: DatasetProfile }> = ({ profile }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const detected = useMemo(() => detectChartColumns(profile), [profile]);
  const [catCol, setCatCol] = useState(detected.categoricalCols[0]?.name ?? '');
  const [metricCol, setMetricCol] = useState(detected.numericCols[0]?.name ?? '');
  const [aggMode, setAggMode] = useState<AggregationMode>('count');

  const activeCat = detected.categoricalCols.some((c) => c.name === catCol)
    ? catCol
    : detected.categoricalCols[0]?.name ?? '';
  const activeMetric = detected.numericCols.some((c) => c.name === metricCol)
    ? metricCol
    : detected.numericCols[0]?.name ?? '';

  const suitability = evaluateChartSuitability('bar', profile, detected);
  const data = useMemo(
    () => (activeCat ? buildCategoryAggregation(profile, activeCat, activeMetric, aggMode, 10) : []),
    [profile, activeCat, activeMetric, aggMode]
  );

  const yLabel = aggMode === 'count' ? 'Record Count' : `${aggMode === 'sum' ? 'Total' : 'Avg'} ${activeMetric}`;

  return (
    <div ref={cardRef} className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">1. Bar Chart — Category Comparison</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {suitability.suitable ? `${yLabel} grouped by ${activeCat}` : 'Categorical comparison'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {suitability.suitable && (
            <>
              <select
                value={activeCat}
                onChange={(e) => setCatCol(e.target.value)}
                aria-label="Bar chart category column"
                className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-slate-900 max-w-[130px]"
              >
                {detected.categoricalCols.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={aggMode}
                onChange={(e) => setAggMode(e.target.value as AggregationMode)}
                aria-label="Bar chart metric aggregation"
                className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-slate-900"
              >
                <option value="count">Count</option>
                {detected.numericCols.length > 0 && <option value="avg">Avg</option>}
                {detected.numericCols.length > 0 && <option value="sum">Sum</option>}
              </select>
              {aggMode !== 'count' && detected.numericCols.length > 0 && (
                <select
                  value={activeMetric}
                  onChange={(e) => setMetricCol(e.target.value)}
                  aria-label="Bar chart value column"
                  className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-slate-900 max-w-[130px]"
                >
                  {detected.numericCols.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
              <ChartExportButtons
                onExportCsv={() =>
                  downloadCsvData(
                    `${profile.fileName.replace(/\.[^.]+$/, '')}_bar_${activeCat}.csv`,
                    [activeCat, yLabel, 'Share_Pct'],
                    data.map((d) => [d.name, d.value, `${d.sharePct}%`])
                  )
                }
                onExportSvg={() =>
                  downloadChartContainerSvg(
                    cardRef.current,
                    `${profile.fileName.replace(/\.[^.]+$/, '')}_bar_${activeCat}.svg`
                  )
                }
              />
            </>
          )}
        </div>
      </div>

      {!suitability.suitable ? (
        <SuitabilityNotice chartTitle="Bar Chart" reason={suitability.reason!} />
      ) : (
        <div className="w-full h-[260px] min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 10, right: 14, left: 4, bottom: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} />
              <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={(v) => formatCompactNum(Number(v))} axisLine={false} tickLine={false} />
              <Tooltip content={<PowerBiTooltip unitLabel={yLabel} />} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar dataKey="value" name={yLabel} fill="#1d4ed8" radius={[3, 3, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};

const PieOrDoughnutCard: React.FC<{
  profile: DatasetProfile;
  variant: 'pie' | 'doughnut';
  numberBadge: string;
}> = ({ profile, variant, numberBadge }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const detected = useMemo(() => detectChartColumns(profile), [profile]);
  // Pick secondary categorical column for doughnut by default when available so pie & doughnut show distinct views immediately
  const defaultCat =
    variant === 'doughnut' && detected.pieCategoricalCols.length > 1
      ? detected.pieCategoricalCols[1].name
      : detected.pieCategoricalCols[0]?.name ?? '';

  const [catCol, setCatCol] = useState(defaultCat);
  const [aggMode, setAggMode] = useState<AggregationMode>('count');
  const [metricCol, setMetricCol] = useState(detected.numericCols[0]?.name ?? '');

  const activeCat = detected.pieCategoricalCols.some((c) => c.name === catCol) ? catCol : defaultCat;
  const activeMetric = detected.numericCols.some((c) => c.name === metricCol)
    ? metricCol
    : detected.numericCols[0]?.name ?? '';

  const suitability = evaluateChartSuitability(variant, profile, detected);
  const data = useMemo(
    () => (activeCat ? buildCategoryAggregation(profile, activeCat, activeMetric, aggMode, 7, true) : []),
    [profile, activeCat, activeMetric, aggMode]
  );

  const metricLabel = aggMode === 'count' ? 'Count' : `${aggMode.toUpperCase()} ${activeMetric}`;

  return (
    <div ref={cardRef} className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            {numberBadge}. {variant === 'pie' ? 'Pie Chart — Categorical Proportions' : 'Doughnut Chart — Category Share'}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {suitability.suitable ? `${metricLabel} share across ${activeCat}` : 'Proportional share'}
          </p>
        </div>

        {suitability.suitable && (
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={activeCat}
              onChange={(e) => setCatCol(e.target.value)}
              aria-label={`${variant} category column`}
              className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-slate-900 max-w-[130px]"
            >
              {detected.pieCategoricalCols.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={aggMode}
              onChange={(e) => setAggMode(e.target.value as AggregationMode)}
              aria-label={`${variant} metric mode`}
              className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-slate-900"
            >
              <option value="count">Count</option>
              {detected.numericCols.length > 0 && <option value="sum">Sum</option>}
            </select>
            {aggMode !== 'count' && detected.numericCols.length > 0 && (
              <select
                value={activeMetric}
                onChange={(e) => setMetricCol(e.target.value)}
                aria-label={`${variant} metric column`}
                className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-slate-900 max-w-[120px]"
              >
                {detected.numericCols.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            <ChartExportButtons
              onExportCsv={() =>
                downloadCsvData(
                  `${profile.fileName.replace(/\.[^.]+$/, '')}_${variant}_${activeCat}.csv`,
                  [activeCat, metricLabel, 'Share_Pct'],
                  data.map((d) => [d.name, d.value, `${d.sharePct}%`])
                )
              }
              onExportSvg={() =>
                downloadChartContainerSvg(
                  cardRef.current,
                  `${profile.fileName.replace(/\.[^.]+$/, '')}_${variant}_${activeCat}.svg`
                )
              }
            />
          </div>
        )}
      </div>

      {!suitability.suitable ? (
        <SuitabilityNotice chartTitle={variant === 'pie' ? 'Pie Chart' : 'Doughnut Chart'} reason={suitability.reason!} />
      ) : (
        <div className="w-full h-[260px] min-w-0 relative">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="46%"
                innerRadius={variant === 'doughnut' ? 46 : 0}
                outerRadius={76}
                paddingAngle={variant === 'doughnut' ? 2 : 1}
                label={({ percent }) => `${((percent ?? 0) * 100).toFixed(0)}%`}
              >
                {data.map((entry, idx) => (
                  <Cell key={entry.name} fill={POWER_BI_BLUE_PALETTE[idx % POWER_BI_BLUE_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip content={<PowerBiTooltip unitLabel={metricLabel} />} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
            </PieChart>
          </ResponsiveContainer>
          {variant === 'doughnut' && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-8">
              <span className="text-base font-bold font-mono tabular-nums text-slate-900">
                {formatCompactNum(data.reduce((s, d) => s + d.value, 0))}
              </span>
              <span className="text-[10px] text-slate-500">{activeCat}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const TrendChartCard: React.FC<{
  profile: DatasetProfile;
  variant: 'line' | 'area';
  numberBadge: string;
}> = ({ profile, variant, numberBadge }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const detected = useMemo(() => detectChartColumns(profile), [profile]);
  const [timeCol, setTimeCol] = useState(detected.temporalCols[0]?.name ?? '');
  const [aggMode, setAggMode] = useState<AggregationMode>(detected.numericCols.length > 0 ? 'avg' : 'count');
  const [metricCol, setMetricCol] = useState(
    detected.numericCols[variant === 'area' && detected.numericCols.length > 1 ? 1 : 0]?.name ?? ''
  );

  const activeTime = detected.temporalCols.some((c) => c.name === timeCol)
    ? timeCol
    : detected.temporalCols[0]?.name ?? '';
  const activeMetric = detected.numericCols.some((c) => c.name === metricCol)
    ? metricCol
    : detected.numericCols[0]?.name ?? '';

  const suitability = evaluateChartSuitability(variant, profile, detected);
  const { points, granularityLabel } = useMemo(
    () =>
      suitability.suitable && activeTime
        ? buildTimeSeriesData(profile, activeTime, activeMetric, aggMode)
        : { points: [], granularityLabel: '' },
    [suitability.suitable, profile, activeTime, activeMetric, aggMode]
  );

  const yLabel = aggMode === 'count' ? 'Records' : `${aggMode === 'sum' ? 'Sum' : 'Avg'} ${activeMetric}`;

  return (
    <div ref={cardRef} className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            {numberBadge}. {variant === 'line' ? 'Line Chart — Temporal Trend' : 'Area Chart — Trend Volume'}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {suitability.suitable
              ? `${yLabel} over ${activeTime} (${granularityLabel})`
              : 'Requires meaningful temporal variable'}
          </p>
        </div>

        {suitability.suitable && (
          <div className="flex flex-wrap items-center gap-1.5">
            {detected.temporalCols.length > 1 && (
              <select
                value={activeTime}
                onChange={(e) => setTimeCol(e.target.value)}
                aria-label={`${variant} time column`}
                className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-slate-900 max-w-[120px]"
              >
                {detected.temporalCols.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            <select
              value={aggMode}
              onChange={(e) => setAggMode(e.target.value as AggregationMode)}
              aria-label={`${variant} aggregation`}
              className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-slate-900"
            >
              <option value="avg">Avg</option>
              <option value="sum">Sum</option>
              <option value="count">Count</option>
            </select>
            {aggMode !== 'count' && detected.numericCols.length > 0 && (
              <select
                value={activeMetric}
                onChange={(e) => setMetricCol(e.target.value)}
                aria-label={`${variant} metric`}
                className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-slate-900 max-w-[130px]"
              >
                {detected.numericCols.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            <ChartExportButtons
              onExportCsv={() =>
                downloadCsvData(
                  `${profile.fileName.replace(/\.[^.]+$/, '')}_${variant}_${activeTime}.csv`,
                  [activeTime, yLabel, 'Observations'],
                  points.map((p) => [p.label, p.value, p.count])
                )
              }
              onExportSvg={() =>
                downloadChartContainerSvg(
                  cardRef.current,
                  `${profile.fileName.replace(/\.[^.]+$/, '')}_${variant}_${activeTime}.svg`
                )
              }
            />
          </div>
        )}
      </div>

      {!suitability.suitable ? (
        <SuitabilityNotice
          chartTitle={variant === 'line' ? 'Line Chart' : 'Area Chart'}
          reason={suitability.reason!}
          suggestion="Use Bar Chart, Histogram, Scatter Plot, or Box Plot for cross-sectional datasets without time stamps."
        />
      ) : variant === 'line' ? (
        <div className="w-full h-[260px] min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 10, right: 14, left: 4, bottom: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} />
              <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={(v) => formatCompactNum(Number(v))} axisLine={false} tickLine={false} />
              <Tooltip content={<PowerBiTooltip unitLabel={yLabel} />} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Line
                type="monotone"
                dataKey="value"
                name={yLabel}
                stroke="#1d4ed8"
                strokeWidth={2.25}
                dot={{ r: 3, fill: '#1d4ed8', stroke: '#ffffff', strokeWidth: 1.5 }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="w-full h-[260px] min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 10, right: 14, left: 4, bottom: 16 }}>
              <defs>
                <linearGradient id={`areaBlueGrad-${numberBadge}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0284c7" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#0284c7" stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} />
              <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={(v) => formatCompactNum(Number(v))} axisLine={false} tickLine={false} />
              <Tooltip content={<PowerBiTooltip unitLabel={yLabel} />} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Area
                type="monotone"
                dataKey="value"
                name={yLabel}
                stroke="#0284c7"
                strokeWidth={2.25}
                fill={`url(#areaBlueGrad-${numberBadge})`}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};

const HistogramCard: React.FC<{ profile: DatasetProfile }> = ({ profile }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const detected = useMemo(() => detectChartColumns(profile), [profile]);
  const [numCol, setNumCol] = useState(detected.numericCols[0]?.name ?? '');
  const [binsCount, setBinsCount] = useState(10);

  const activeCol = detected.numericCols.some((c) => c.name === numCol)
    ? numCol
    : detected.numericCols[0]?.name ?? '';

  const suitability = evaluateChartSuitability('histogram', profile, detected);
  const hist = useMemo(
    () => (activeCol ? buildDynamicHistogram(profile, activeCol, binsCount) : { bins: [], count: 0, min: 0, max: 0, mean: 0, median: 0 }),
    [profile, activeCol, binsCount]
  );

  return (
    <div ref={cardRef} className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">4. Histogram — Numerical Distribution</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {suitability.suitable
              ? `Mean ${formatCompactNum(hist.mean)} · Median ${formatCompactNum(hist.median)} · n = ${hist.count}`
              : 'Numeric binning'}
          </p>
        </div>

        {suitability.suitable && (
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={activeCol}
              onChange={(e) => setNumCol(e.target.value)}
              aria-label="Histogram numeric column"
              className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-slate-900 max-w-[140px]"
            >
              {detected.numericCols.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={binsCount}
              onChange={(e) => setBinsCount(Number(e.target.value))}
              aria-label="Histogram bin count"
              className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-slate-900"
            >
              {[6, 8, 10, 12, 16].map((b) => (
                <option key={b} value={b}>
                  {b} bins
                </option>
              ))}
            </select>
            <ChartExportButtons
              onExportCsv={() =>
                downloadCsvData(
                  `${profile.fileName.replace(/\.[^.]+$/, '')}_histogram_${activeCol}.csv`,
                  ['Bin_Range', 'Bin_Start', 'Bin_End', 'Count', 'Share_Pct'],
                  hist.bins.map((b) => [b.rangeFull, b.start, b.end, b.count, `${b.pct}%`])
                )
              }
              onExportSvg={() =>
                downloadChartContainerSvg(
                  cardRef.current,
                  `${profile.fileName.replace(/\.[^.]+$/, '')}_histogram_${activeCol}.svg`
                )
              }
            />
          </div>
        )}
      </div>

      {!suitability.suitable ? (
        <SuitabilityNotice chartTitle="Histogram" reason={suitability.reason!} />
      ) : (
        <div className="w-full h-[260px] min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={hist.bins} margin={{ top: 10, right: 14, left: 4, bottom: 16 }} barCategoryGap="4%">
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} />
              <YAxis tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
              <Tooltip content={<PowerBiTooltip unitLabel="Count" />} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <ReferenceLine x={hist.bins[Math.floor(hist.bins.length / 2)]?.label} stroke="#94a3b8" strokeDasharray="3 3" />
              <Bar dataKey="count" name={`${activeCol} Frequency`} fill="#2563eb" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};

const ScatterPlotCard: React.FC<{ profile: DatasetProfile }> = ({ profile }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const detected = useMemo(() => detectChartColumns(profile), [profile]);
  const [xCol, setXCol] = useState(detected.scatterNumericCols[0]?.name ?? '');
  const [yCol, setYCol] = useState(
    detected.scatterNumericCols[1]?.name ?? detected.scatterNumericCols[0]?.name ?? ''
  );
  const [colorCol, setColorCol] = useState(detected.categoricalCols[0]?.name ?? '');

  const activeX = detected.scatterNumericCols.some((c) => c.name === xCol)
    ? xCol
    : detected.scatterNumericCols[0]?.name ?? '';
  const activeY = detected.scatterNumericCols.some((c) => c.name === yCol)
    ? yCol
    : detected.scatterNumericCols[1]?.name ?? detected.scatterNumericCols[0]?.name ?? '';
  const activeC = detected.categoricalCols.some((c) => c.name === colorCol) ? colorCol : '';

  const suitability = evaluateChartSuitability('scatter', profile, detected);
  const scatter = useMemo(
    () => (suitability.suitable ? buildScatterSeries(profile, activeX, activeY, activeC) : { series: [], totalPoints: 0, pearsonR: null }),
    [suitability.suitable, profile, activeX, activeY, activeC]
  );

  return (
    <div ref={cardRef} className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">5. Scatter Plot — Variable Relationships</h3>
          <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
            {suitability.suitable
              ? `${activeX} vs ${activeY} · Pearson r = ${scatter.pearsonR ?? 'N/A'} (${scatter.totalPoints} pts)`
              : 'Bivariate numeric scatter'}
          </p>
        </div>

        {suitability.suitable && (
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={activeX}
              onChange={(e) => setXCol(e.target.value)}
              aria-label="Scatter X axis"
              className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-slate-900 max-w-[115px]"
            >
              {detected.scatterNumericCols.map((c) => (
                <option key={c.name} value={c.name}>
                  X: {c.name}
                </option>
              ))}
            </select>
            <select
              value={activeY}
              onChange={(e) => setYCol(e.target.value)}
              aria-label="Scatter Y axis"
              className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-slate-900 max-w-[115px]"
            >
              {detected.scatterNumericCols.map((c) => (
                <option key={c.name} value={c.name}>
                  Y: {c.name}
                </option>
              ))}
            </select>
            {detected.categoricalCols.length > 0 && (
              <select
                value={activeC}
                onChange={(e) => setColorCol(e.target.value)}
                aria-label="Scatter color group"
                className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-slate-900 max-w-[115px]"
              >
                <option value="">No Group</option>
                {detected.categoricalCols.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            <ChartExportButtons
              onExportCsv={() =>
                downloadCsvData(
                  `${profile.fileName.replace(/\.[^.]+$/, '')}_scatter_${activeX}_${activeY}.csv`,
                  [activeX, activeY, activeC || 'Group', 'Row_Index'],
                  scatter.series.flatMap((s) => s.points.map((p) => [p.x, p.y, p.group, p.rowIdx]))
                )
              }
              onExportSvg={() =>
                downloadChartContainerSvg(
                  cardRef.current,
                  `${profile.fileName.replace(/\.[^.]+$/, '')}_scatter_${activeX}_${activeY}.svg`
                )
              }
            />
          </div>
        )}
      </div>

      {!suitability.suitable ? (
        <SuitabilityNotice chartTitle="Scatter Plot" reason={suitability.reason!} />
      ) : (
        <div className="w-full h-[270px] min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 10, right: 16, left: 4, bottom: 18 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                type="number"
                dataKey="x"
                name={activeX}
                tick={{ fontSize: 11, fill: '#475569' }}
                tickFormatter={(v) => formatCompactNum(Number(v))}
                label={{ value: activeX, position: 'insideBottom', offset: -10, fontSize: 11, fill: '#64748b' }}
              />
              <YAxis
                type="number"
                dataKey="y"
                name={activeY}
                tick={{ fontSize: 11, fill: '#475569' }}
                tickFormatter={(v) => formatCompactNum(Number(v))}
              />
              <ZAxis range={[42, 42]} />
              <Tooltip content={<ScatterTooltip xLabel={activeX} yLabel={activeY} />} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              {scatter.series.map((s) => (
                <Scatter key={s.groupName} name={s.groupName} data={s.points} fill={s.color} />
              ))}
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};

const BoxPlotCard: React.FC<{ profile: DatasetProfile }> = ({ profile }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const detected = useMemo(() => detectChartColumns(profile), [profile]);
  const [mode, setMode] = useState<'all' | 'grouped'>(detected.categoricalCols.length > 0 ? 'grouped' : 'all');
  const [numCol, setNumCol] = useState(detected.numericCols[0]?.name ?? '');
  const [groupCol, setGroupCol] = useState(detected.categoricalCols[0]?.name ?? '');

  const activeNum = detected.numericCols.some((c) => c.name === numCol)
    ? numCol
    : detected.numericCols[0]?.name ?? '';
  const activeGroup = detected.categoricalCols.some((c) => c.name === groupCol)
    ? groupCol
    : detected.categoricalCols[0]?.name ?? '';

  const suitability = evaluateChartSuitability('boxplot', profile, detected);

  const boxes: BoxSummary[] = useMemo(() => {
    if (!suitability.suitable) return [];
    if (mode === 'grouped' && activeNum && activeGroup) {
      return buildGroupedBoxPlots(profile, activeNum, activeGroup);
    }
    return detected.numericCols.slice(0, 8).map((c) => buildGroupedBoxPlots(profile, c.name, '')[0]).filter(Boolean);
  }, [suitability.suitable, mode, profile, activeNum, activeGroup, detected.numericCols]);

  return (
    <div ref={cardRef} className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">7. Box Plot — Outliers &amp; Quartile Comparison</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {mode === 'grouped' && activeGroup
              ? `${activeNum} quartiles and 1.5×IQR outliers across ${activeGroup}`
              : 'All numeric columns compared via Q1, median, Q3, and outliers'}
          </p>
        </div>

        {suitability.suitable && (
          <div className="flex flex-wrap items-center gap-1.5">
            {detected.categoricalCols.length > 0 && (
              <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md">
                <button
                  type="button"
                  onClick={() => setMode('grouped')}
                  className={`px-2 py-1 text-[11px] font-medium rounded-sm ${
                    mode === 'grouped' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  By Category
                </button>
                <button
                  type="button"
                  onClick={() => setMode('all')}
                  className={`px-2 py-1 text-[11px] font-medium rounded-sm ${
                    mode === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  All Columns
                </button>
              </div>
            )}
            {mode === 'grouped' && (
              <>
                <select
                  value={activeNum}
                  onChange={(e) => setNumCol(e.target.value)}
                  aria-label="Box plot numeric metric"
                  className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-slate-900 max-w-[120px]"
                >
                  {detected.numericCols.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={activeGroup}
                  onChange={(e) => setGroupCol(e.target.value)}
                  aria-label="Box plot grouping column"
                  className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-slate-900 max-w-[115px]"
                >
                  {detected.categoricalCols.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </>
            )}
            <ChartExportButtons
              onExportCsv={() =>
                downloadCsvData(
                  `${profile.fileName.replace(/\.[^.]+$/, '')}_boxplot.csv`,
                  ['Label', 'Count', 'Min', 'Lower_Whisker', 'Q1', 'Median', 'Mean', 'Q3', 'Upper_Whisker', 'Max', 'Outliers'],
                  boxes.map((b) => [
                    b.label,
                    b.count,
                    b.min,
                    b.lowerWhisker,
                    b.q1,
                    b.median,
                    Number(b.mean.toFixed(3)),
                    b.q3,
                    b.upperWhisker,
                    b.max,
                    b.outliers.length,
                  ])
                )
              }
              onExportSvg={() =>
                downloadChartContainerSvg(cardRef.current, `${profile.fileName.replace(/\.[^.]+$/, '')}_boxplot.svg`)
              }
            />
          </div>
        )}
      </div>

      {!suitability.suitable ? (
        <SuitabilityNotice chartTitle="Box Plot" reason={suitability.reason!} />
      ) : (
        <InteractiveBoxPlotSvg
          key={mode}
          boxes={boxes}
          unitTitle={mode === 'grouped' ? `${activeNum} by ${activeGroup}` : 'Numeric Features'}
          defaultNormalized={mode === 'all'}
        />
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* MAIN VISUAL EXPLORER VIEW                                                  */
/* -------------------------------------------------------------------------- */

export const VisualExplorerView: React.FC<{ profile: DatasetProfile }> = ({ profile }) => {
  const baseName = profile.fileName.replace(/\.[^.]+$/, '');

  return (
    <div key={`${profile.fileName}-${profile.sheetName ?? ''}-${profile.profiledAt}`} className="space-y-8">
      {/* 1. Interactive Custom Chart Studio */}
      <InteractiveChartStudio profile={profile} />

      {/* 2. Domain-Specific Business Analytics Intelligence */}
      <BusinessAnalyticsSection profile={profile} />

      {/* 3. Full 9-Chart Visual Explorer Gallery */}
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Complete Visual Explorer Suite (9 Statistical &amp; Distribution Charts)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Dynamically generated from <span className="font-mono">{profile.fileName}</span> with automatic column matching, suitability checks, and CSV/SVG downloads
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <BarChartCard profile={profile} />
          <TrendChartCard profile={profile} variant="line" numberBadge="2" />
          <TrendChartCard profile={profile} variant="area" numberBadge="3" />
          <HistogramCard profile={profile} />
          <ScatterPlotCard profile={profile} />
          <BoxPlotCard profile={profile} />
        </div>

        <CorrelationHeatmap
          matrix={profile.correlationMatrix}
          title="6. Correlation Heatmap — Numeric Linear Matrix"
          onExportCsv={
            profile.correlationMatrix.columns.length >= 2
              ? () =>
                  downloadCsvData(
                    `${baseName}_correlation_matrix.csv`,
                    ['Feature', ...profile.correlationMatrix.columns],
                    profile.correlationMatrix.columns.map((col, idx) => [
                      col,
                      ...profile.correlationMatrix.values[idx],
                    ])
                  )
              : undefined
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <PieOrDoughnutCard profile={profile} variant="pie" numberBadge="8" />
          <PieOrDoughnutCard profile={profile} variant="doughnut" numberBadge="9" />
        </div>
      </div>

      {/* 4. Schema & Missingness Quality Visuals */}
      <div className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Schema Composition &amp; Missingness Visuals</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Inferred column types and completeness audit across {profile.columnCount} columns
          </p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <TypeCompositionChart profile={profile} />
          <CompletenessBarChart columns={profile.columns} rowCount={profile.rowCount} />
        </div>
      </div>
    </div>
  );
};
