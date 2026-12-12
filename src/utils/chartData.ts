import type { ColumnProfile, DatasetProfile } from '../types/analytics';
import { formatCompactNum } from './dataProfiler';

export type ChartTypeId =
  | 'bar'
  | 'line'
  | 'area'
  | 'histogram'
  | 'scatter'
  | 'heatmap'
  | 'boxplot'
  | 'pie'
  | 'doughnut';

export type AggregationMode = 'count' | 'sum' | 'avg';

export interface ChartTypeMeta {
  id: ChartTypeId;
  label: string;
  shortDesc: string;
}

export const CHART_TYPE_LIST: ChartTypeMeta[] = [
  { id: 'bar', label: 'Bar Chart', shortDesc: 'Compare categories and values' },
  { id: 'line', label: 'Line Chart', shortDesc: 'Trends over time / period' },
  { id: 'area', label: 'Area Chart', shortDesc: 'Cumulative / volume trend' },
  { id: 'histogram', label: 'Histogram', shortDesc: 'Numerical distribution bins' },
  { id: 'scatter', label: 'Scatter Plot', shortDesc: 'Two-variable relationship' },
  { id: 'heatmap', label: 'Correlation Heatmap', shortDesc: 'Pairwise Pearson matrix' },
  { id: 'boxplot', label: 'Box Plot', shortDesc: 'Quartiles & 1.5×IQR outliers' },
  { id: 'pie', label: 'Pie Chart', shortDesc: 'Categorical proportions' },
  { id: 'doughnut', label: 'Doughnut Chart', shortDesc: 'Category share ring' },
];

export const POWER_BI_BLUE_PALETTE = [
  '#1d4ed8',
  '#3b82f6',
  '#0284c7',
  '#60a5fa',
  '#334155',
  '#64748b',
  '#93c5fd',
  '#94a3b8',
];

export function parseChartNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d{1,4}[-/]\d{1,2}[-/]\d{1,4}/.test(trimmed)) return null;
  let cleaned = trimmed.replace(/^[$€£¥₹]\s*/, '').replace(/%$/, '').replace(/,/g, '');
  if (/^\(\s*\d+(\.\d+)?\s*\)$/.test(cleaned)) {
    cleaned = '-' + cleaned.slice(1, -1).trim();
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(cleaned)) {
    return null;
  }
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function parseChartTimestamp(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.length < 6 || trimmed.length > 35) return null;
  const hasDateStructure =
    /^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(trimmed) ||
    /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/.test(trimmed) ||
    /^[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{2,4}/.test(trimmed) ||
    /^\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4}/.test(trimmed) ||
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed);
  if (!hasDateStructure) return null;
  const ts = Date.parse(trimmed);
  if (Number.isNaN(ts)) return null;
  const yr = new Date(ts).getUTCFullYear();
  return yr >= 1900 && yr <= 2100 ? ts : null;
}

export function getProfileRecords(profile: DatasetProfile): Record<string, string>[] {
  return profile.records && profile.records.length > 0 ? profile.records : profile.previewRows;
}

export interface DetectedChartColumns {
  numericCols: ColumnProfile[];
  scatterNumericCols: ColumnProfile[];
  categoricalCols: ColumnProfile[];
  pieCategoricalCols: ColumnProfile[];
  temporalCols: ColumnProfile[];
}

const TEMPORAL_NAME_REGEX = /^(date|day|week|month|quarter|year|period|timestamp|time|fiscal_year|cohort|signup_date|order_date|created_at)(_|$)/i;

export function detectChartColumns(profile: DatasetProfile): DetectedChartColumns {
  const numericCols = profile.columns.filter(
    (c) =>
      (c.inferredType === 'numeric_continuous' || c.inferredType === 'numeric_discrete') &&
      c.nonNullCount > 0 &&
      (c.numericStats ? c.numericStats.min < c.numericStats.max : c.uniqueCount > 1)
  );

  // Scatter works best on columns with >2 distinct values; fallback to all numericCols if needed
  const nonBinaryNumeric = numericCols.filter((c) => c.uniqueCount > 2);
  const scatterNumericCols = nonBinaryNumeric.length >= 2 ? nonBinaryNumeric : numericCols;

  const categoricalCols = profile.columns.filter(
    (c) =>
      (c.inferredType === 'categorical' || c.inferredType === 'boolean') &&
      c.uniqueCount >= 2 &&
      c.uniqueCount <= 30
  );

  // If a discrete numeric column has very few distinct values (e.g., 0/1 flags or 1-5 ratings) and no categorical columns exist
  const fallbackDiscreteCats =
    categoricalCols.length > 0
      ? categoricalCols
      : profile.columns.filter(
          (c) =>
            c.inferredType === 'numeric_discrete' &&
            c.uniqueCount >= 2 &&
            c.uniqueCount <= 12
        );

  const pieCategoricalCols = fallbackDiscreteCats.filter((c) => c.uniqueCount <= 20);

  // Only treat genuine datetime columns or explicit temporal index columns (>=3 unique points) as time axes
  const temporalCols = profile.columns.filter((c) => {
    if (c.inferredType === 'datetime' && c.uniqueCount >= 3) return true;
    if (
      (c.inferredType === 'numeric_discrete' || c.inferredType === 'categorical') &&
      TEMPORAL_NAME_REGEX.test(c.name.trim()) &&
      c.uniqueCount >= 3
    ) {
      return true;
    }
    return false;
  });

  return {
    numericCols,
    scatterNumericCols,
    categoricalCols: fallbackDiscreteCats,
    pieCategoricalCols,
    temporalCols,
  };
}

export interface ChartSuitabilityResult {
  suitable: boolean;
  reason?: string;
}

export function evaluateChartSuitability(
  chartType: ChartTypeId,
  profile: DatasetProfile,
  detected?: DetectedChartColumns
): ChartSuitabilityResult {
  const cols = detected ?? detectChartColumns(profile);
  const records = getProfileRecords(profile);

  if (records.length === 0) {
    return {
      suitable: false,
      reason: 'The uploaded dataset has 0 readable data rows.',
    };
  }

  switch (chartType) {
    case 'bar':
      if (cols.categoricalCols.length === 0) {
        return {
          suitable: false,
          reason:
            'No low-to-medium cardinality categorical or boolean columns (2–30 groups) were detected. High-cardinality IDs and continuous columns are excluded to prevent unreadable bars.',
        };
      }
      return { suitable: true };

    case 'pie':
    case 'doughnut':
      if (cols.pieCategoricalCols.length === 0) {
        return {
          suitable: false,
          reason:
            'Pie and Doughnut charts require a categorical or boolean column with 2–20 distinct groups for readable proportions. No qualifying grouping column was found in this dataset.',
        };
      }
      return { suitable: true };

    case 'line':
    case 'area':
      if (cols.temporalCols.length === 0) {
        return {
          suitable: false,
          reason:
            'No meaningful time or temporal period variable (such as a date, week, month, or year column with at least 3 periods) was detected. Connecting unordered cross-sectional rows as a line or area trend would create a misleading sequence.',
        };
      }
      if (cols.numericCols.length === 0 && records.length < 3) {
        return {
          suitable: false,
          reason: 'At least 3 temporal observations are required to render a meaningful trend chart.',
        };
      }
      return { suitable: true };

    case 'histogram':
      if (cols.numericCols.length === 0) {
        return {
          suitable: false,
          reason:
            'No non-constant numerical columns were detected for distribution binning.',
        };
      }
      return { suitable: true };

    case 'scatter':
      if (cols.scatterNumericCols.length < 2) {
        return {
          suitable: false,
          reason:
            'At least two non-constant numerical variables are required to plot a bivariate scatter relationship.',
        };
      }
      return { suitable: true };

    case 'heatmap':
      if (profile.correlationMatrix.columns.length < 2) {
        return {
          suitable: false,
          reason:
            'At least two non-constant numerical columns are required to compute a Pearson correlation matrix.',
        };
      }
      return { suitable: true };

    case 'boxplot':
      if (cols.numericCols.length === 0) {
        return {
          suitable: false,
          reason:
            'At least one non-constant numerical column is required to compute quartiles and 1.5×IQR outlier bounds.',
        };
      }
      return { suitable: true };

    default:
      return { suitable: true };
  }
}

export interface CategoryPoint {
  name: string;
  value: number;
  count: number;
  sharePct: number;
}

export function buildCategoryAggregation(
  profile: DatasetProfile,
  categoryCol: string,
  metricCol: string,
  aggMode: AggregationMode,
  maxSlices = 12,
  groupTailAsOther = false
): CategoryPoint[] {
  const records = getProfileRecords(profile);
  const map = new Map<string, { name: string; sum: number; count: number }>();

  for (const r of records) {
    const key = (r[categoryCol] ?? '').trim() || '(Missing)';
    if (aggMode === 'count' || !metricCol) {
      const prev = map.get(key) ?? { name: key, sum: 0, count: 0 };
      prev.count += 1;
      prev.sum += 1;
      map.set(key, prev);
    } else {
      const val = parseChartNumber(r[metricCol]);
      if (val === null) continue;
      const prev = map.get(key) ?? { name: key, sum: 0, count: 0 };
      prev.sum += val;
      prev.count += 1;
      map.set(key, prev);
    }
  }

  const rows = Array.from(map.values())
    .map((item) => {
      const rawVal =
        aggMode === 'count'
          ? item.count
          : aggMode === 'sum'
          ? item.sum
          : item.sum / Math.max(1, item.count);
      return {
        name: item.name,
        value: Number(rawVal.toFixed(2)),
        count: item.count,
      };
    })
    .sort((a, b) => b.value - a.value);

  let finalRows = rows;
  if (groupTailAsOther && rows.length > maxSlices) {
    const head = rows.slice(0, maxSlices - 1);
    const tail = rows.slice(maxSlices - 1);
    const tailCount = tail.reduce((s, x) => s + x.count, 0);
    const tailVal =
      aggMode === 'avg'
        ? tail.reduce((s, x) => s + x.value * x.count, 0) / Math.max(1, tailCount)
        : tail.reduce((s, x) => s + x.value, 0);
    finalRows = [
      ...head,
      { name: 'Other', value: Number(tailVal.toFixed(2)), count: tailCount },
    ];
  } else {
    finalRows = rows.slice(0, maxSlices);
  }

  const total = finalRows.reduce((s, x) => s + Math.max(0, x.value), 0);
  return finalRows.map((x) => ({
    ...x,
    sharePct: total > 0 ? Number(((Math.max(0, x.value) / total) * 100).toFixed(1)) : 0,
  }));
}

export interface TimeSeriesPoint {
  label: string;
  sortKey: number;
  value: number;
  count: number;
}

export interface TimeSeriesResult {
  points: TimeSeriesPoint[];
  granularityLabel: string;
}

export function buildTimeSeriesData(
  profile: DatasetProfile,
  timeCol: string,
  metricCol: string,
  aggMode: AggregationMode
): TimeSeriesResult {
  const records = getProfileRecords(profile);
  const colProfile = profile.columns.find((c) => c.name === timeCol);
  const isDatetime = colProfile?.inferredType === 'datetime';

  if (isDatetime) {
    // Check number of distinct days; if > 40 distinct dates, bucket by YYYY-MM so line/area stays clean
    const daySet = new Set<string>();
    const parsedEntries: { ts: number; dayKey: string; monthKey: string; val: number }[] = [];

    for (const r of records) {
      const ts = parseChartTimestamp(r[timeCol]);
      if (ts === null) continue;
      let val = 1;
      if (aggMode !== 'count' && metricCol) {
        const num = parseChartNumber(r[metricCol]);
        if (num === null) continue;
        val = num;
      }
      const iso = new Date(ts).toISOString().split('T')[0];
      daySet.add(iso);
      parsedEntries.push({
        ts,
        dayKey: iso,
        monthKey: iso.slice(0, 7),
        val,
      });
    }

    const bucketByMonth = daySet.size > 40;
    const grouped = new Map<string, { label: string; sortKey: number; sum: number; count: number }>();

    for (const entry of parsedEntries) {
      const key = bucketByMonth ? entry.monthKey : entry.dayKey;
      const sortKey = bucketByMonth
        ? Date.parse(`${entry.monthKey}-01T00:00:00Z`)
        : Date.parse(`${entry.dayKey}T00:00:00Z`);
      const prev = grouped.get(key) ?? { label: key, sortKey, sum: 0, count: 0 };
      prev.sum += entry.val;
      prev.count += 1;
      grouped.set(key, prev);
    }

    const points = Array.from(grouped.values())
      .sort((a, b) => a.sortKey - b.sortKey)
      .map((item) => ({
        label: item.label,
        sortKey: item.sortKey,
        count: item.count,
        value: Number(
          (aggMode === 'count'
            ? item.count
            : aggMode === 'sum'
            ? item.sum
            : item.sum / Math.max(1, item.count)
          ).toFixed(2)
        ),
      }));

    return {
      points,
      granularityLabel: bucketByMonth ? 'Monthly Cohort / Period Buckets' : 'Exact Date Sequence',
    };
  }

  // Numeric or ordered temporal period column (e.g., year, month, week)
  const grouped = new Map<string, { label: string; sortKey: number; sum: number; count: number }>();
  for (const r of records) {
    const rawT = (r[timeCol] ?? '').trim();
    if (!rawT) continue;
    let val = 1;
    if (aggMode !== 'count' && metricCol) {
      const num = parseChartNumber(r[metricCol]);
      if (num === null) continue;
      val = num;
    }
    const numT = parseChartNumber(rawT);
    const sortKey = numT !== null ? numT : rawT.localeCompare('');
    const prev = grouped.get(rawT) ?? { label: rawT, sortKey, sum: 0, count: 0 };
    prev.sum += val;
    prev.count += 1;
    grouped.set(rawT, prev);
  }

  const points = Array.from(grouped.values())
    .sort((a, b) => a.sortKey - b.sortKey || a.label.localeCompare(b.label))
    .slice(0, 60)
    .map((item) => ({
      label: item.label,
      sortKey: item.sortKey,
      count: item.count,
      value: Number(
        (aggMode === 'count'
          ? item.count
          : aggMode === 'sum'
          ? item.sum
          : item.sum / Math.max(1, item.count)
        ).toFixed(2)
      ),
    }));

  return {
    points,
    granularityLabel: `Ordered by ${timeCol}`,
  };
}

export interface DynamicHistogramBin {
  label: string;
  rangeFull: string;
  start: number;
  end: number;
  count: number;
  pct: number;
}

export function buildDynamicHistogram(
  profile: DatasetProfile,
  numericCol: string,
  requestedBins = 10
): {
  bins: DynamicHistogramBin[];
  count: number;
  min: number;
  max: number;
  mean: number;
  median: number;
} {
  const records = getProfileRecords(profile);
  const vals: number[] = [];
  for (const r of records) {
    const v = parseChartNumber(r[numericCol]);
    if (v !== null) vals.push(v);
  }
  vals.sort((a, b) => a - b);

  if (vals.length === 0) {
    return { bins: [], count: 0, min: 0, max: 0, mean: 0, median: 0 };
  }

  const min = vals[0];
  const max = vals[vals.length - 1];
  const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
  const mid = Math.floor(vals.length / 2);
  const median = vals.length % 2 === 0 ? (vals[mid - 1] + vals[mid]) / 2 : vals[mid];

  if (min === max) {
    return {
      bins: [
        {
          label: formatCompactNum(min),
          rangeFull: `${min}`,
          start: min,
          end: max,
          count: vals.length,
          pct: 100,
        },
      ],
      count: vals.length,
      min,
      max,
      mean,
      median,
    };
  }

  const actualBins = Math.max(4, Math.min(20, requestedBins));
  const width = (max - min) / actualBins;

  const rawBins = Array.from({ length: actualBins }, (_, i) => {
    const start = min + i * width;
    const end = i === actualBins - 1 ? max : min + (i + 1) * width;
    return {
      label: formatCompactNum(start),
      rangeFull: `${formatCompactNum(start)} – ${formatCompactNum(end)}`,
      start,
      end,
      count: 0,
    };
  });

  for (const v of vals) {
    let idx = Math.floor((v - min) / width);
    if (idx >= actualBins) idx = actualBins - 1;
    if (idx < 0) idx = 0;
    rawBins[idx].count += 1;
  }

  return {
    bins: rawBins.map((b) => ({
      ...b,
      pct: Number(((b.count / vals.length) * 100).toFixed(1)),
    })),
    count: vals.length,
    min,
    max,
    mean,
    median,
  };
}

export interface ScatterGroupSeries {
  groupName: string;
  color: string;
  points: { x: number; y: number; group: string; rowIdx: number }[];
}

export function buildScatterSeries(
  profile: DatasetProfile,
  xCol: string,
  yCol: string,
  colorCol?: string
): {
  series: ScatterGroupSeries[];
  totalPoints: number;
  pearsonR: number | null;
} {
  const records = getProfileRecords(profile);
  const rawPts: { x: number; y: number; group: string; rowIdx: number }[] = [];
  const groupCounts = new Map<string, number>();

  const maxPts = 1500;
  const step = records.length > maxPts ? Math.ceil(records.length / maxPts) : 1;

  for (let i = 0; i < records.length; i += step) {
    const r = records[i];
    const x = parseChartNumber(r[xCol]);
    const y = parseChartNumber(r[yCol]);
    if (x === null || y === null) continue;
    const g = colorCol ? (r[colorCol] ?? '').trim() || '(Missing)' : 'All Observations';
    rawPts.push({ x, y, group: g, rowIdx: i + 1 });
    groupCounts.set(g, (groupCounts.get(g) ?? 0) + 1);
  }

  let pearsonR: number | null = null;
  if (rawPts.length >= 3) {
    const mx = rawPts.reduce((s, p) => s + p.x, 0) / rawPts.length;
    const my = rawPts.reduce((s, p) => s + p.y, 0) / rawPts.length;
    let num = 0;
    let dx = 0;
    let dy = 0;
    for (const p of rawPts) {
      num += (p.x - mx) * (p.y - my);
      dx += (p.x - mx) ** 2;
      dy += (p.y - my) ** 2;
    }
    const den = Math.sqrt(dx * dy);
    pearsonR = den > 0 ? Number((num / den).toFixed(3)) : 0;
  }

  const topGroups = Array.from(groupCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([g]) => g);

  const groupMap = new Map<string, { x: number; y: number; group: string; rowIdx: number }[]>();
  for (const pt of rawPts) {
    const bucket = topGroups.includes(pt.group) ? pt.group : 'Other';
    const arr = groupMap.get(bucket) ?? [];
    arr.push(pt);
    groupMap.set(bucket, arr);
  }

  const orderedNames = [...topGroups, ...(groupMap.has('Other') ? ['Other'] : [])];
  const series: ScatterGroupSeries[] = orderedNames
    .filter((name) => (groupMap.get(name)?.length ?? 0) > 0)
    .map((name, idx) => ({
      groupName: colorCol ? `${colorCol}: ${name}` : name,
      color: POWER_BI_BLUE_PALETTE[idx % POWER_BI_BLUE_PALETTE.length],
      points: groupMap.get(name) ?? [],
    }));

  return {
    series,
    totalPoints: rawPts.length,
    pearsonR,
  };
}

export interface BoxSummary {
  label: string;
  count: number;
  min: number;
  lowerWhisker: number;
  q1: number;
  median: number;
  mean: number;
  q3: number;
  upperWhisker: number;
  max: number;
  outliers: number[];
}

function calcQuantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return sorted[base + 1] !== undefined
    ? sorted[base] + rest * (sorted[base + 1] - sorted[base])
    : sorted[base];
}

export function buildGroupedBoxPlots(
  profile: DatasetProfile,
  numericCol: string,
  groupCol: string
): BoxSummary[] {
  const records = getProfileRecords(profile);
  const groups = new Map<string, number[]>();

  for (const r of records) {
    const val = parseChartNumber(r[numericCol]);
    if (val === null) continue;
    const key = groupCol ? (r[groupCol] ?? '').trim() || '(Missing)' : numericCol;
    const arr = groups.get(key) ?? [];
    arr.push(val);
    groups.set(key, arr);
  }

  return Array.from(groups.entries())
    .filter(([, arr]) => arr.length >= 2)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 8)
    .map(([label, arr]) => {
      const sorted = [...arr].sort((a, b) => a - b);
      const min = sorted[0];
      const max = sorted[sorted.length - 1];
      const q1 = calcQuantile(sorted, 0.25);
      const median = calcQuantile(sorted, 0.5);
      const q3 = calcQuantile(sorted, 0.75);
      const mean = sorted.reduce((s, v) => s + v, 0) / sorted.length;
      const iqr = q3 - q1;
      const lowerFence = q1 - 1.5 * iqr;
      const upperFence = q3 + 1.5 * iqr;
      const inliers = sorted.filter((v) => v >= lowerFence && v <= upperFence);
      const outliers = iqr > 0 ? sorted.filter((v) => v < lowerFence || v > upperFence) : [];

      return {
        label,
        count: sorted.length,
        min,
        lowerWhisker: inliers.length > 0 ? inliers[0] : min,
        q1,
        median,
        mean,
        q3,
        upperWhisker: inliers.length > 0 ? inliers[inliers.length - 1] : max,
        max,
        outliers: outliers.slice(0, 30),
      };
    });
}

export function downloadCsvData(
  filename: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadChartContainerSvg(
  containerEl: HTMLElement | null,
  filename: string
): boolean {
  if (!containerEl) return false;
  const svgs = Array.from(containerEl.querySelectorAll('svg'));
  // Pick the largest SVG in the container (avoids small Lucide button icons)
  const targetSvg = svgs.sort((a, b) => {
    const ar = a.getBoundingClientRect();
    const br = b.getBoundingClientRect();
    return br.width * br.height - ar.width * ar.height;
  })[0];

  if (!targetSvg) return false;

  const clone = targetSvg.cloneNode(true) as SVGSVGElement;
  const rect = targetSvg.getBoundingClientRect();
  const width = Math.max(400, Math.round(rect.width || 640));
  const height = Math.max(240, Math.round(rect.height || 320));

  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  if (!clone.getAttribute('viewBox')) {
    clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  }
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));

  // Inject crisp white canvas background rect so exported SVG renders nicely everywhere
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg.setAttribute('width', '100%');
  bg.setAttribute('height', '100%');
  bg.setAttribute('fill', '#ffffff');
  clone.insertBefore(bg, clone.firstChild);

  const serializer = new XMLSerializer();
  const svgStr = '<?xml version="1.0" encoding="UTF-8"?>\n' + serializer.serializeToString(clone);
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return true;
}
