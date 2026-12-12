import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type {
  CategoryFrequency,
  ColumnProfile,
  CorrelationMatrix,
  CorrelationPair,
  DataQualityIssue,
  DatasetProfile,
  DatetimeStats,
  HistogramBin,
  InferredColumnType,
  NumericStats,
} from '../types/analytics';

const NULL_TOKENS = new Set(['', 'na', 'n/a', 'null', 'nan', 'none', 'nil', '-', '--', 'undefined']);

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB browser safety cap

export interface ParsedWorkbookResult {
  fileName: string;
  fileSizeBytes: number;
  fileFormat: 'csv' | 'xlsx' | 'xls';
  availableSheets: string[];
  selectedSheet: string;
  headers: string[];
  rows: Record<string, unknown>[];
}

function isMissingValue(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'number') return Number.isNaN(val);
  if (typeof val === 'string') {
    const trimmed = val.trim().toLowerCase();
    return NULL_TOKENS.has(trimmed);
  }
  return false;
}

function normalizeString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? '' : val.toISOString().split('T')[0];
  }
  return String(val).trim();
}

function parseNumericValue(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || NULL_TOKENS.has(trimmed.toLowerCase())) return null;

  // Reject things that look like dates with slashes or dashes in middle (e.g. 2024-01-05, 01/05/2024)
  if (/^\d{1,4}[-/]\d{1,2}[-/]\d{1,4}/.test(trimmed)) return null;

  // Strip currency symbols, thousands commas, and trailing percent sign
  let cleaned = trimmed.replace(/^[$€£¥₹]\s*/, '').replace(/%$/, '').replace(/,/g, '');
  // Handle accounting negatives like (123.45)
  if (/^\(\s*\d+(\.\d+)?\s*\)$/.test(cleaned)) {
    cleaned = '-' + cleaned.slice(1, -1).trim();
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(cleaned)) {
    return null;
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseDateValue(val: unknown): Date | null {
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length < 6 || trimmed.length > 35) return null;
  // Require date-like separators or month names so plain integers aren't misread as dates
  const hasDateStructure =
    /^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(trimmed) ||
    /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/.test(trimmed) ||
    /^[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{2,4}/.test(trimmed) ||
    /^\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4}/.test(trimmed) ||
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed);

  if (!hasDateStructure) return null;
  const timestamp = Date.parse(trimmed);
  if (Number.isNaN(timestamp)) return null;
  const d = new Date(timestamp);
  const year = d.getUTCFullYear();
  if (year < 1900 || year > 2100) return null;
  return d;
}

function isBooleanToken(val: unknown): boolean {
  if (typeof val === 'boolean') return true;
  if (typeof val === 'number') return val === 0 || val === 1;
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    return ['true', 'false', 'yes', 'no', 'y', 'n', '0', '1'].includes(s);
  }
  return false;
}

function sanitizeHeaders(rawHeaders: string[]): string[] {
  const seen = new Map<string, number>();
  return rawHeaders.map((h, idx) => {
    const base = (h ?? '').toString().trim() || `Column_${idx + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base} (${count + 1})`;
  });
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function buildHistogram(sorted: number[], binCount = 10): HistogramBin[] {
  if (sorted.length === 0) return [];
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  if (min === max) {
    return [
      {
        label: formatCompactNum(min),
        start: min,
        end: max,
        count: sorted.length,
      },
    ];
  }
  const actualBins = Math.min(binCount, Math.max(4, Math.ceil(Math.sqrt(sorted.length))));
  const width = (max - min) / actualBins;
  const bins: HistogramBin[] = Array.from({ length: actualBins }, (_, i) => {
    const start = min + i * width;
    const end = i === actualBins - 1 ? max : min + (i + 1) * width;
    return {
      label: `${formatCompactNum(start)}–${formatCompactNum(end)}`,
      start,
      end,
      count: 0,
    };
  });

  for (const val of sorted) {
    let idx = Math.floor((val - min) / width);
    if (idx >= actualBins) idx = actualBins - 1;
    if (idx < 0) idx = 0;
    bins[idx].count++;
  }
  return bins;
}

export function formatCompactNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  if (Number.isInteger(n)) return n.toString();
  if (abs < 1) return n.toFixed(2);
  return n.toFixed(1);
}

export async function parseUploadedFile(file: File, requestedSheet?: string): Promise<ParsedWorkbookResult> {
  if (!file) {
    throw new Error('No file was provided.');
  }
  if (file.size === 0) {
    throw new Error(`The file "${file.name}" is empty (0 bytes).`);
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(`File "${file.name}" exceeds the 25 MB upload limit.`);
  }

  const lowerName = file.name.toLowerCase();
  const isCsv = lowerName.endsWith('.csv') || lowerName.endsWith('.tsv') || lowerName.endsWith('.txt');
  const isXlsx = lowerName.endsWith('.xlsx');
  const isXls = lowerName.endsWith('.xls');

  if (!isCsv && !isXlsx && !isXls) {
    throw new Error('Unsupported file format. Please upload a .csv, .xlsx, or .xls file.');
  }

  if (isCsv) {
    const text = await file.text();
    if (!text.trim()) {
      throw new Error(`The CSV file "${file.name}" contains no readable text.`);
    }

    const parsed = Papa.parse<string[]>(text, {
      header: false,
      skipEmptyLines: 'greedy',
      dynamicTyping: false,
    });

    if (parsed.errors && parsed.errors.length > 0 && (!parsed.data || parsed.data.length === 0)) {
      throw new Error(`CSV parsing failed: ${parsed.errors[0].message}`);
    }

    const matrix = parsed.data.filter((row) => Array.isArray(row) && row.some((cell) => normalizeString(cell) !== ''));
    if (matrix.length < 2) {
      throw new Error('The CSV file must contain a header row and at least 1 data row.');
    }

    const headers = sanitizeHeaders(matrix[0].map((h) => String(h ?? '')));
    if (headers.length === 0) {
      throw new Error('No columns could be detected in the CSV header row.');
    }

    const rows: Record<string, unknown>[] = [];
    for (let i = 1; i < matrix.length; i++) {
      const rawRow = matrix[i];
      const obj: Record<string, unknown> = {};
      for (let c = 0; c < headers.length; c++) {
        obj[headers[c]] = rawRow[c] !== undefined ? rawRow[c] : '';
      }
      rows.push(obj);
    }

    return {
      fileName: file.name,
      fileSizeBytes: file.size,
      fileFormat: 'csv',
      availableSheets: ['CSV Data'],
      selectedSheet: 'CSV Data',
      headers,
      rows,
    };
  }

  // Excel parsing (.xlsx / .xls)
  const buffer = await file.arrayBuffer();
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  } catch {
    throw new Error(`Unable to read "${file.name}" as a valid Excel workbook. The file may be corrupted or password-protected.`);
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error(`The Excel workbook "${file.name}" contains no worksheets.`);
  }

  const sheetName =
    requestedSheet && workbook.SheetNames.includes(requestedSheet)
      ? requestedSheet
      : workbook.SheetNames[0];

  const worksheet = workbook.Sheets[sheetName];
  if (!worksheet) {
    throw new Error(`Worksheet "${sheetName}" could not be loaded.`);
  }

  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  const matrix = rawMatrix.filter((row) => Array.isArray(row) && row.some((cell) => normalizeString(cell) !== ''));
  if (matrix.length < 2) {
    throw new Error(`Worksheet "${sheetName}" must contain a header row and at least 1 data row.`);
  }

  const maxCols = matrix.reduce((max, r) => Math.max(max, r.length), 0);
  const rawHeaderRow = Array.from({ length: maxCols }, (_, i) => normalizeString(matrix[0][i]));
  const headers = sanitizeHeaders(rawHeaderRow);

  const rows: Record<string, unknown>[] = [];
  for (let i = 1; i < matrix.length; i++) {
    const rawRow = matrix[i];
    const obj: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = rawRow[c] !== undefined ? rawRow[c] : '';
    }
    rows.push(obj);
  }

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    fileFormat: isXlsx ? 'xlsx' : 'xls',
    availableSheets: workbook.SheetNames,
    selectedSheet: sheetName,
    headers,
    rows,
  };
}

export function profileParsedDataset(parsed: ParsedWorkbookResult): DatasetProfile {
  const { headers, rows, fileName, fileSizeBytes, fileFormat, selectedSheet, availableSheets } = parsed;
  const rowCount = rows.length;
  const columnCount = headers.length;
  const totalCells = rowCount * columnCount;

  // Duplicate row detection
  const seenRowSignatures = new Set<string>();
  let duplicateRowCount = 0;
  for (const row of rows) {
    const sig = headers.map((h) => normalizeString(row[h])).join('\u0001');
    if (seenRowSignatures.has(sig)) {
      duplicateRowCount++;
    } else {
      seenRowSignatures.add(sig);
    }
  }
  const duplicatePercentage = rowCount > 0 ? Number(((duplicateRowCount / rowCount) * 100).toFixed(2)) : 0;

  let totalMissingCells = 0;
  const columns: ColumnProfile[] = [];
  const numericColumnVectors = new Map<string, (number | null)[]>();

  for (let colIdx = 0; colIdx < headers.length; colIdx++) {
    const name = headers[colIdx];
    const rawValues = rows.map((r) => r[name]);

    let missingCount = 0;
    const nonNullStrings: string[] = [];
    const uniqueSet = new Set<string>();

    let numericMatches = 0;
    let integerMatches = 0;
    let dateMatches = 0;
    let boolMatches = 0;
    const parsedNums: number[] = [];
    const parsedVector: (number | null)[] = [];
    const parsedDates: Date[] = [];

    for (const val of rawValues) {
      if (isMissingValue(val)) {
        missingCount++;
        parsedVector.push(null);
        continue;
      }

      const str = normalizeString(val);
      nonNullStrings.push(str);
      uniqueSet.add(str);

      const d = parseDateValue(val);
      if (d !== null) {
        dateMatches++;
        parsedDates.push(d);
      }

      const num = parseNumericValue(val);
      if (num !== null) {
        numericMatches++;
        if (Number.isInteger(num)) integerMatches++;
        parsedNums.push(num);
        parsedVector.push(num);
      } else {
        parsedVector.push(null);
      }

      if (isBooleanToken(val)) {
        boolMatches++;
      }
    }

    totalMissingCells += missingCount;
    const nonNullCount = rowCount - missingCount;
    const missingPercentage = rowCount > 0 ? Number(((missingCount / rowCount) * 100).toFixed(2)) : 0;
    const uniqueCount = uniqueSet.size;
    const cardinalityRatio = nonNullCount > 0 ? Number((uniqueCount / nonNullCount).toFixed(4)) : 0;

    // Infer column type
    let inferredType: InferredColumnType = 'categorical';
    let mixedTypeCount = 0;

    const nonNullRatio = (count: number) => (nonNullCount > 0 ? count / nonNullCount : 0);
    const nameLooksLikeId = /(^|_|\s)(id|uuid|guid|sku|code|key|index|row_num|customer_id|user_id|order_id|transaction_id)($|_|\s)/i.test(
      name
    );

    if (nonNullCount === 0) {
      inferredType = 'text';
    } else if (nonNullRatio(boolMatches) >= 0.95 && uniqueCount <= 2) {
      inferredType = 'boolean';
      mixedTypeCount = nonNullCount - boolMatches;
    } else if (nonNullRatio(dateMatches) >= 0.85) {
      inferredType = 'datetime';
      mixedTypeCount = nonNullCount - dateMatches;
    } else if (nonNullRatio(numericMatches) >= 0.85) {
      mixedTypeCount = nonNullCount - numericMatches;
      if (nameLooksLikeId && cardinalityRatio >= 0.9 && uniqueCount > 15) {
        inferredType = 'identifier';
      } else if (integerMatches === numericMatches) {
        inferredType = 'numeric_discrete';
      } else {
        inferredType = 'numeric_continuous';
      }
    } else if (nameLooksLikeId && cardinalityRatio >= 0.85 && uniqueCount > 10) {
      inferredType = 'identifier';
    } else {
      const avgLength =
        nonNullStrings.reduce((sum, s) => sum + s.length, 0) / Math.max(1, nonNullStrings.length);
      if (cardinalityRatio > 0.75 && uniqueCount > 25 && avgLength > 24) {
        inferredType = 'text';
      } else if (cardinalityRatio >= 0.96 && uniqueCount > 30 && avgLength >= 6) {
        inferredType = 'identifier';
      } else {
        inferredType = 'categorical';
      }
    }

    let numericStats: NumericStats | undefined;
    let topCategories: CategoryFrequency[] | undefined;
    let datetimeStats: DatetimeStats | undefined;
    const qualityFlags: string[] = [];

    if (inferredType === 'numeric_continuous' || inferredType === 'numeric_discrete') {
      numericColumnVectors.set(name, parsedVector);
      const sorted = [...parsedNums].sort((a, b) => a - b);
      const n = sorted.length;
      if (n > 0) {
        const min = sorted[0];
        const max = sorted[n - 1];
        const mean = sorted.reduce((acc, v) => acc + v, 0) / n;
        const median = quantile(sorted, 0.5);
        const q1 = quantile(sorted, 0.25);
        const q3 = quantile(sorted, 0.75);
        const iqr = q3 - q1;
        const variance = n > 1 ? sorted.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (n - 1) : 0;
        const stdDev = Math.sqrt(variance);

        let skewness = 0;
        if (n > 2 && stdDev > 0) {
          const m3 = sorted.reduce((acc, v) => acc + Math.pow((v - mean) / stdDev, 3), 0) / n;
          skewness = Number(m3.toFixed(3));
        }

        const lowerFence = q1 - 1.5 * iqr;
        const upperFence = q3 + 1.5 * iqr;
        const outlierArr = iqr > 0 ? sorted.filter((v) => v < lowerFence || v > upperFence) : [];
        const outlierCount = outlierArr.length;
        const zeroCount = sorted.filter((v) => v === 0).length;
        const negativeCount = sorted.filter((v) => v < 0).length;

        numericStats = {
          min: Number(min.toFixed(4)),
          max: Number(max.toFixed(4)),
          mean: Number(mean.toFixed(4)),
          median: Number(median.toFixed(4)),
          stdDev: Number(stdDev.toFixed(4)),
          variance: Number(variance.toFixed(4)),
          q1: Number(q1.toFixed(4)),
          q3: Number(q3.toFixed(4)),
          iqr: Number(iqr.toFixed(4)),
          skewness,
          zeroCount,
          negativeCount,
          outlierCount,
          outlierValues: outlierArr.slice(0, 50).map((v) => Number(v.toFixed(4))),
          histogram: buildHistogram(sorted, 10),
        };

        if (outlierCount > Math.max(2, n * 0.03)) {
          qualityFlags.push('Outliers detected');
        }
        if (Math.abs(skewness) > 1.5) {
          qualityFlags.push('Highly skewed');
        }
      }
    }

    if (inferredType === 'datetime' && parsedDates.length > 0) {
      const timestamps = parsedDates.map((d) => d.getTime()).sort((a, b) => a - b);
      const minT = timestamps[0];
      const maxT = timestamps[timestamps.length - 1];
      const spanDays = Math.round((maxT - minT) / (1000 * 60 * 60 * 24));
      let granularity = 'Daily / Irregular';
      if (spanDays >= 730) granularity = 'Multi-year';
      else if (spanDays >= 60) granularity = 'Monthly / Weekly';
      else if (spanDays <= 2) granularity = 'Intraday / Hourly';

      datetimeStats = {
        earliest: new Date(minT).toISOString().split('T')[0],
        latest: new Date(maxT).toISOString().split('T')[0],
        spanDays,
        granularity,
      };
    }

    if (
      inferredType === 'categorical' ||
      inferredType === 'boolean' ||
      inferredType === 'text' ||
      inferredType === 'identifier'
    ) {
      const freqMap = new Map<string, number>();
      for (const s of nonNullStrings) {
        freqMap.set(s, (freqMap.get(s) ?? 0) + 1);
      }
      topCategories = Array.from(freqMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([value, count]) => ({
          value,
          count,
          percentage: nonNullCount > 0 ? Number(((count / nonNullCount) * 100).toFixed(2)) : 0,
        }));
    }

    if (missingPercentage > 0) {
      qualityFlags.push(`${missingPercentage}% missing`);
    }
    if (uniqueCount <= 1 && rowCount > 1) {
      qualityFlags.push('Constant value');
    }
    if (mixedTypeCount > 0) {
      qualityFlags.push(`${mixedTypeCount} non-conforming values`);
    }

    columns.push({
      name,
      originalIndex: colIdx,
      inferredType,
      nonNullCount,
      missingCount,
      missingPercentage,
      uniqueCount,
      cardinalityRatio,
      sampleValues: Array.from(uniqueSet).slice(0, 5),
      mixedTypeCount,
      numericStats,
      topCategories,
      datetimeStats,
      qualityFlags,
    });
  }

  const completenessPercentage =
    totalCells > 0 ? Number((((totalCells - totalMissingCells) / totalCells) * 100).toFixed(2)) : 100;

  // Pearson correlation matrix for up to 12 numeric columns
  const numericCols = columns
    .filter((c) => (c.inferredType === 'numeric_continuous' || c.inferredType === 'numeric_discrete') && (c.numericStats?.stdDev ?? 0) > 0)
    .slice(0, 12);

  const corrCols = numericCols.map((c) => c.name);
  const corrValues: number[][] = Array.from({ length: corrCols.length }, () => Array(corrCols.length).fill(0));
  const strongPairs: CorrelationPair[] = [];

  for (let i = 0; i < corrCols.length; i++) {
    corrValues[i][i] = 1;
    const vecA = numericColumnVectors.get(corrCols[i]) ?? [];
    for (let j = i + 1; j < corrCols.length; j++) {
      const vecB = numericColumnVectors.get(corrCols[j]) ?? [];
      const pairedA: number[] = [];
      const pairedB: number[] = [];
      for (let k = 0; k < rowCount; k++) {
        const a = vecA[k];
        const b = vecB[k];
        if (a !== null && a !== undefined && b !== null && b !== undefined) {
          pairedA.push(a);
          pairedB.push(b);
        }
      }
      let r = 0;
      if (pairedA.length >= 3) {
        const meanA = pairedA.reduce((s, v) => s + v, 0) / pairedA.length;
        const meanB = pairedB.reduce((s, v) => s + v, 0) / pairedB.length;
        let num = 0;
        let denA = 0;
        let denB = 0;
        for (let k = 0; k < pairedA.length; k++) {
          const da = pairedA[k] - meanA;
          const db = pairedB[k] - meanB;
          num += da * db;
          denA += da * da;
          denB += db * db;
        }
        const denom = Math.sqrt(denA * denB);
        r = denom > 0 ? Number((num / denom).toFixed(3)) : 0;
      }
      corrValues[i][j] = r;
      corrValues[j][i] = r;
      if (Math.abs(r) >= 0.45) {
        strongPairs.push({ colA: corrCols[i], colB: corrCols[j], r });
      }
    }
  }
  strongPairs.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));

  // Automated Data Quality Issue Detection
  const qualityIssues: DataQualityIssue[] = [];
  let issueIdx = 1;

  if (duplicateRowCount > 0) {
    qualityIssues.push({
      id: `dq-${issueIdx++}`,
      column: 'Dataset-wide',
      category: 'duplicates',
      severity: duplicatePercentage > 5 ? 'critical' : 'warning',
      title: 'Exact Duplicate Records Detected',
      detail: `${duplicateRowCount} duplicate rows (${duplicatePercentage}% of dataset) have identical values across all columns.`,
      metricValue: `${duplicateRowCount} rows (${duplicatePercentage}%)`,
      suggestedPreprocessing: 'Deduplicate rows prior to train/test splitting to prevent data leakage and inflated validation metrics.',
    });
  }

  if (rowCount < 50) {
    qualityIssues.push({
      id: `dq-${issueIdx++}`,
      column: 'Dataset-wide',
      category: 'sample_size',
      severity: 'warning',
      title: 'Small Sample Size',
      detail: `Only ${rowCount} observations are present. High-variance non-linear or deep models are prone to overfitting.`,
      metricValue: `n = ${rowCount} rows`,
      suggestedPreprocessing: 'Prefer regularized linear models, shallow trees, k-fold cross-validation, or collect additional observations.',
    });
  } else if (columnCount / rowCount > 0.3) {
    qualityIssues.push({
      id: `dq-${issueIdx++}`,
      column: 'Dataset-wide',
      category: 'sample_size',
      severity: 'warning',
      title: 'High Feature-to-Sample Ratio',
      detail: `${columnCount} features across ${rowCount} rows creates a high-dimensional space vulnerable to the curse of dimensionality.`,
      metricValue: `p/n = ${(columnCount / rowCount).toFixed(2)}`,
      suggestedPreprocessing: 'Apply feature selection (L1 Lasso, mutual information) or dimensionality reduction (PCA) before modeling.',
    });
  }

  for (const col of columns) {
    if (col.missingPercentage >= 20) {
      qualityIssues.push({
        id: `dq-${issueIdx++}`,
        column: col.name,
        category: 'missing_values',
        severity: 'critical',
        title: 'Severe Missingness',
        detail: `${col.missingCount} of ${rowCount} values (${col.missingPercentage}%) are missing in "${col.name}".`,
        metricValue: `${col.missingPercentage}% missing`,
        suggestedPreprocessing:
          col.missingPercentage > 60
            ? 'Consider dropping this column unless domain knowledge confirms missingness itself is predictive (add missingness indicator flag).'
            : 'Apply model-based imputation (KNN or MICE) or group-wise median/mode imputation paired with a missing-value indicator.',
      });
    } else if (col.missingPercentage > 0) {
      qualityIssues.push({
        id: `dq-${issueIdx++}`,
        column: col.name,
        category: 'missing_values',
        severity: 'warning',
        title: 'Missing Values Present',
        detail: `${col.missingCount} values (${col.missingPercentage}%) are missing in "${col.name}".`,
        metricValue: `${col.missingPercentage}% missing`,
        suggestedPreprocessing:
          col.inferredType === 'numeric_continuous' || col.inferredType === 'numeric_discrete'
            ? 'Impute missing numeric values using median (if skewed) or mean, or use tree-based models with native missing handling.'
            : 'Impute missing categories with mode or an explicit "Unknown" category.',
      });
    }

    if (col.uniqueCount <= 1 && rowCount > 1) {
      qualityIssues.push({
        id: `dq-${issueIdx++}`,
        column: col.name,
        category: 'zero_variance',
        severity: 'warning',
        title: 'Zero-Variance / Constant Column',
        detail: `"${col.name}" contains only ${col.uniqueCount} unique non-null value and carries no predictive signal.`,
        metricValue: `${col.uniqueCount} unique`,
        suggestedPreprocessing: 'Drop this zero-variance column from feature inputs before modeling.',
      });
    }

    if (col.mixedTypeCount > 0) {
      qualityIssues.push({
        id: `dq-${issueIdx++}`,
        column: col.name,
        category: 'mixed_types',
        severity: 'warning',
        title: 'Mixed or Non-Conforming Data Types',
        detail: `${col.mixedTypeCount} non-null entries in "${col.name}" do not match the inferred ${col.inferredType.replace('_', ' ')} type.`,
        metricValue: `${col.mixedTypeCount} anomalies`,
        suggestedPreprocessing: 'Standardize formatting, strip stray text/symbols, or coerce invalid tokens to NaN prior to imputation.',
      });
    }

    if (col.inferredType === 'identifier') {
      qualityIssues.push({
        id: `dq-${issueIdx++}`,
        column: col.name,
        category: 'high_cardinality',
        severity: 'info',
        title: 'Identifier / Leakage Candidate',
        detail: `"${col.name}" has ${col.uniqueCount} unique values (${(col.cardinalityRatio * 100).toFixed(1)}% uniqueness) and behaves as a record key.`,
        metricValue: `${col.uniqueCount} unique IDs`,
        suggestedPreprocessing: 'Exclude identifier columns from ML training inputs to avoid memorization and data leakage.',
      });
    } else if (col.inferredType === 'categorical' && col.uniqueCount > 25 && col.cardinalityRatio > 0.3) {
      qualityIssues.push({
        id: `dq-${issueIdx++}`,
        column: col.name,
        category: 'high_cardinality',
        severity: 'warning',
        title: 'High-Cardinality Categorical Feature',
        detail: `"${col.name}" has ${col.uniqueCount} distinct categories, which will explode feature dimensions under naive one-hot encoding.`,
        metricValue: `${col.uniqueCount} levels`,
        suggestedPreprocessing: 'Group rare categories into "Other", or use target encoding / CatBoost / frequency encoding.',
      });
    }

    if (col.inferredType === 'categorical' && col.topCategories && col.topCategories.length >= 2) {
      const topPct = col.topCategories[0].percentage;
      if (topPct >= 82 && col.uniqueCount <= 10) {
        qualityIssues.push({
          id: `dq-${issueIdx++}`,
          column: col.name,
          category: 'class_imbalance',
          severity: 'warning',
          title: 'Skewed Category / Potential Class Imbalance',
          detail: `Dominant value "${col.topCategories[0].value}" accounts for ${topPct}% of "${col.name}".`,
          metricValue: `${topPct}% dominant`,
          suggestedPreprocessing: 'If used as a classification target, apply stratified splitting, class weights, or SMOTE and evaluate with PR-AUC / F1.',
        });
      }
    }

    if (col.numericStats) {
      const outlierPct = col.nonNullCount > 0 ? (col.numericStats.outlierCount / col.nonNullCount) * 100 : 0;
      if (col.numericStats.outlierCount > 0 && outlierPct >= 3) {
        qualityIssues.push({
          id: `dq-${issueIdx++}`,
          column: col.name,
          category: 'outliers',
          severity: outlierPct > 10 ? 'critical' : 'warning',
          title: 'Statistical Outliers (1.5×IQR Rule)',
          detail: `${col.numericStats.outlierCount} observations (${outlierPct.toFixed(1)}%) in "${col.name}" fall outside [Q1−1.5·IQR, Q3+1.5·IQR].`,
          metricValue: `${col.numericStats.outlierCount} outliers (${outlierPct.toFixed(1)}%)`,
          suggestedPreprocessing: 'Verify domain validity; apply winsorization/capping, RobustScaler, or tree-based algorithms resilient to extremes.',
        });
      }
      if (Math.abs(col.numericStats.skewness) > 1.5) {
        qualityIssues.push({
          id: `dq-${issueIdx++}`,
          column: col.name,
          category: 'skewness',
          severity: 'info',
          title: 'Strong Distributional Skewness',
          detail: `"${col.name}" exhibits skewness of ${col.numericStats.skewness}, violating normality assumptions of linear/distance models.`,
          metricValue: `skew = ${col.numericStats.skewness}`,
          suggestedPreprocessing: 'Apply log1p, Box-Cox, or Yeo-Johnson power transformation before linear regression, k-means, or PCA.',
        });
      }
    }
  }

  for (const pair of strongPairs) {
    if (Math.abs(pair.r) >= 0.85) {
      qualityIssues.push({
        id: `dq-${issueIdx++}`,
        column: `${pair.colA} ↔ ${pair.colB}`,
        category: 'multicollinearity',
        severity: 'warning',
        title: 'High Multicollinearity Between Numeric Features',
        detail: `Strong linear correlation (r = ${pair.r}) between "${pair.colA}" and "${pair.colB}" can destabilize linear regression coefficients.`,
        metricValue: `r = ${pair.r}`,
        suggestedPreprocessing: 'Remove one redundant feature, inspect VIF, or apply Ridge/ElasticNet regularization or PCA.',
      });
    }
  }

  // Full normalized records (capped at 25,000 rows for smooth in-browser interactive charting)
  const records = rows.slice(0, 25000).map((row) => {
    const out: Record<string, string> = {};
    for (const h of headers) {
      out[h] = normalizeString(row[h]);
    }
    return out;
  });

  const previewRows = records.slice(0, 100);

  return {
    fileName,
    fileSizeBytes,
    fileFormat,
    sheetName: selectedSheet,
    availableSheets,
    rowCount,
    columnCount,
    totalCells,
    totalMissingCells,
    completenessPercentage,
    duplicateRowCount,
    duplicatePercentage,
    columns,
    qualityIssues,
    correlationMatrix: {
      columns: corrCols,
      values: corrValues,
      strongPairs,
    },
    previewRows,
    records,
    rawRowsCount: rows.length,
    profiledAt: new Date().toISOString(),
  };
}

export function buildGeminiPayload(profile: DatasetProfile) {
  return {
    fileName: profile.fileName,
    sheetName: profile.sheetName,
    rowCount: profile.rowCount,
    columnCount: profile.columnCount,
    completenessPercentage: profile.completenessPercentage,
    totalMissingCells: profile.totalMissingCells,
    duplicateRowCount: profile.duplicateRowCount,
    duplicatePercentage: profile.duplicatePercentage,
    columns: profile.columns.map((c) => ({
      name: c.name,
      inferredType: c.inferredType,
      nonNullCount: c.nonNullCount,
      missingCount: c.missingCount,
      missingPercentage: c.missingPercentage,
      uniqueCount: c.uniqueCount,
      cardinalityRatio: c.cardinalityRatio,
      sampleValues: c.sampleValues,
      numericStats: c.numericStats
        ? {
            min: c.numericStats.min,
            max: c.numericStats.max,
            mean: c.numericStats.mean,
            median: c.numericStats.median,
            stdDev: c.numericStats.stdDev,
            q1: c.numericStats.q1,
            q3: c.numericStats.q3,
            skewness: c.numericStats.skewness,
            outlierCount: c.numericStats.outlierCount,
          }
        : undefined,
      topCategories: c.topCategories?.slice(0, 5),
      datetimeStats: c.datetimeStats,
      qualityFlags: c.qualityFlags,
    })),
    qualityIssues: profile.qualityIssues.slice(0, 25).map((q) => ({
      column: q.column,
      category: q.category,
      severity: q.severity,
      title: q.title,
      metricValue: q.metricValue,
    })),
    strongCorrelations: profile.correlationMatrix.strongPairs.slice(0, 15),
    sampleRows: profile.previewRows.slice(0, 12),
  };
}
