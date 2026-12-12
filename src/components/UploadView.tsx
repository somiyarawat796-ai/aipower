import React, { useRef, useState } from 'react';
import { Upload, FileSpreadsheet, AlertCircle, ArrowRight, CheckCircle2 } from 'lucide-react';
import type { DatasetProfile } from '../types/analytics';
import { SAMPLE_RETAIL_DEMAND_CSV, SAMPLE_SAAS_CHURN_CSV } from '../utils/sampleDatasets';
import { NumericVsCategoricalChart, TypeCompositionChart } from './Charts';

interface UploadViewProps {
  profile: DatasetProfile | null;
  businessContext: string;
  onBusinessContextChange: (val: string) => void;
  onFileSelected: (file: File) => Promise<void>;
  onSheetChange: (sheetName: string) => Promise<void>;
  onRunAnalysis: () => void;
  isParsing: boolean;
  isAnalyzing: boolean;
  parseError: string | null;
  onNavigate: (tab: 'profiling' | 'quality' | 'visuals' | 'advisor' | 'export') => void;
}

export const UploadView: React.FC<UploadViewProps> = ({
  profile,
  businessContext,
  onBusinessContextChange,
  onFileSelected,
  onSheetChange,
  onRunAnalysis,
  isParsing,
  isAnalyzing,
  parseError,
  onNavigate,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    await onFileSelected(files[0]);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    await handleFiles(e.dataTransfer.files);
  };

  const handleLoadTestCsv = async (csvText: string, fileName: string) => {
    const file = new File([csvText], fileName, { type: 'text/csv' });
    await onFileSelected(file);
  };

  return (
    <div className="space-y-6">
      {/* Main Upload Panel */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 lg:p-8">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight text-balance">
            Upload Your Dataset for Automated Profiling &amp; ML Advisory
          </h1>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Upload any CSV or Excel workbook (<span className="font-mono text-xs">.csv</span>,{' '}
            <span className="font-mono text-xs">.xlsx</span>,{' '}
            <span className="font-mono text-xs">.xls</span>). The workspace profiles rows, columns,
            distributions, missingness, duplicates, and correlations locally, then sends the statistical
            profile to Google Gemini to formulate tailored business objectives and ranked machine learning algorithms.
          </p>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`mt-6 border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
            isDragging
              ? 'border-blue-600 bg-blue-50/70'
              : 'border-slate-300 bg-slate-50/60 hover:border-blue-500 hover:bg-blue-50/30'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.tsv,.txt,.xlsx,.xls"
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />

          <div className="mx-auto w-11 h-11 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 mb-3">
            <Upload className="w-5 h-5" />
          </div>

          <p className="text-sm font-semibold text-slate-900">
            {isParsing ? 'Parsing and profiling dataset...' : 'Drop a CSV or Excel file here, or click to browse'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Supports UTF-8 CSV, TSV, Excel (.xlsx, .xls) up to 25 MB · Multi-sheet workbooks supported
          </p>
        </div>

        {/* Optional quick-test raw datasets */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-2">
            <span>Need a test file? Load a raw CSV into the live pipeline:</span>
            <button
              type="button"
              disabled={isParsing}
              onClick={() => void handleLoadTestCsv(SAMPLE_SAAS_CHURN_CSV, 'b2b_saas_retention.csv')}
              className="text-blue-700 hover:text-blue-800 font-medium underline underline-offset-2 whitespace-nowrap"
            >
              b2b_saas_retention.csv
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              disabled={isParsing}
              onClick={() => void handleLoadTestCsv(SAMPLE_RETAIL_DEMAND_CSV, 'retail_weekly_demand.csv')}
              className="text-blue-700 hover:text-blue-800 font-medium underline underline-offset-2 whitespace-nowrap"
            >
              retail_weekly_demand.csv
            </button>
          </div>
        </div>

        {parseError && (
          <div
            role="alert"
            className="mt-4 p-4 rounded-md bg-red-50 border border-red-200 flex items-start gap-3 text-xs text-red-800"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Unable to Process File</div>
              <p className="mt-0.5">{parseError}</p>
            </div>
          </div>
        )}

        {/* Business Context & Trigger */}
        <div className="mt-6 pt-6 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-9">
            <label htmlFor="biz-context" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Optional MBA Business Context or Decision Goal
            </label>
            <input
              id="biz-context"
              type="text"
              value={businessContext}
              onChange={(e) => onBusinessContextChange(e.target.value)}
              placeholder="e.g. Identify churn drivers and segment high-LTV enterprise accounts for Q3 expansion..."
              className="w-full text-sm bg-white border border-slate-300 rounded-md px-3.5 py-2 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="lg:col-span-3">
            <button
              type="button"
              disabled={!profile || isAnalyzing || isParsing}
              onClick={onRunAnalysis}
              className="w-full py-2.5 px-4 rounded-md text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
            >
              {isAnalyzing ? 'Analyzing with Gemini...' : 'Generate ML Recommendations'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Loaded Dataset Summary Strip + Quick Navigation */}
      {profile ? (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-md bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 shrink-0">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-slate-900 truncate">{profile.fileName}</h2>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Profiled
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {(profile.fileSizeBytes / 1024).toFixed(1)} KB · {profile.fileFormat.toUpperCase()}
                    {profile.sheetName ? ` · Sheet: ${profile.sheetName}` : ''}
                  </p>
                </div>
              </div>

              {profile.availableSheets && profile.availableSheets.length > 1 && (
                <div className="flex items-center gap-2 shrink-0">
                  <label htmlFor="sheet-select" className="text-xs font-medium text-slate-600">
                    Worksheet:
                  </label>
                  <select
                    id="sheet-select"
                    value={profile.sheetName}
                    onChange={(e) => void onSheetChange(e.target.value)}
                    className="text-xs bg-slate-50 border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
                  >
                    {profile.availableSheets.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* 4-column Power BI KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
              <div className="bg-slate-50/70 border border-slate-200 rounded-md p-4">
                <div className="text-xs font-medium text-slate-500">Total Records</div>
                <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                  {profile.rowCount.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                  {profile.totalCells.toLocaleString()} total cells
                </div>
              </div>
              <div className="bg-slate-50/70 border border-slate-200 rounded-md p-4">
                <div className="text-xs font-medium text-slate-500">Total Columns</div>
                <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                  {profile.columnCount}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                  {profile.columns.filter((c) => c.inferredType.startsWith('numeric')).length} numeric ·{' '}
                  {profile.columns.filter((c) => c.inferredType === 'categorical' || c.inferredType === 'boolean').length} categorical
                </div>
              </div>
              <div className="bg-slate-50/70 border border-slate-200 rounded-md p-4">
                <div className="text-xs font-medium text-slate-500">Missing Values</div>
                <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                  {profile.totalMissingCells.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                  {profile.completenessPercentage}% completeness
                </div>
              </div>
              <div className="bg-slate-50/70 border border-slate-200 rounded-md p-4">
                <div className="text-xs font-medium text-slate-500">Duplicate Records</div>
                <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                  {profile.duplicateRowCount.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                  {profile.duplicatePercentage}% of dataset
                </div>
              </div>
            </div>
          </div>

          {/* Numeric vs Categorical & Schema Breakdown Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <NumericVsCategoricalChart profile={profile} />
            <TypeCompositionChart profile={profile} />
          </div>

          {/* Workflow shortcuts */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => onNavigate('profiling')}
              className="text-left bg-white border border-slate-200 hover:border-blue-400 rounded-lg p-5 transition-colors group"
            >
              <div className="text-xs font-medium text-blue-700">Step 01 · Schema &amp; Stats</div>
              <div className="text-sm font-semibold text-slate-900 mt-1 group-hover:text-blue-700">
                Inspect Column Statistical Profile
              </div>
              <p className="text-xs text-slate-500 mt-1.5">
                Review inferred data types, min/max, quartiles, skewness, and raw rows.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('quality')}
              className="text-left bg-white border border-slate-200 hover:border-blue-400 rounded-lg p-5 transition-colors group"
            >
              <div className="text-xs font-medium text-blue-700">
                Step 02 · {profile.qualityIssues.length} Issues Detected
              </div>
              <div className="text-sm font-semibold text-slate-900 mt-1 group-hover:text-blue-700">
                Review Data Quality &amp; Prep Plan
              </div>
              <p className="text-xs text-slate-500 mt-1.5">
                Examine outliers, multicollinearity, leakage flags, and preprocessing steps.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('advisor')}
              className="text-left bg-white border border-slate-200 hover:border-blue-400 rounded-lg p-5 transition-colors group"
            >
              <div className="text-xs font-medium text-blue-700">Step 03 · Gemini Strategy</div>
              <div className="text-sm font-semibold text-slate-900 mt-1 group-hover:text-blue-700">
                View Business Objectives &amp; ML Rankings
              </div>
              <p className="text-xs text-slate-500 mt-1.5">
                Explore target/input variable framing and dynamically ranked ML models.
              </p>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <h2 className="text-sm font-semibold text-slate-900">What This Advisor Produces From Your Data</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mt-4 pt-4 border-t border-slate-100">
            <div>
              <div className="text-xs font-semibold text-blue-700">01. Automated Profiling</div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Computes exact row/column counts, missingness, duplicates, quartiles, skewness, and Pearson correlations.
              </p>
            </div>
            <div>
              <div className="text-xs font-semibold text-blue-700">02. Quality &amp; Preprocessing</div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Flags outliers, high-cardinality IDs, class imbalance, multicollinearity, and prescribes ordered fixes.
              </p>
            </div>
            <div>
              <div className="text-xs font-semibold text-blue-700">03. MBA Objective Framing</div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Identifies business goals, candidate target variables, input features, and leakage exclusions via Gemini.
              </p>
            </div>
            <div>
              <div className="text-xs font-semibold text-blue-700">04. Dynamic ML Ranking</div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Ranks tailored algorithms across regression, classification, clustering, forecasting, and PCA with risks.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
