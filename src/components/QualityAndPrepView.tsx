import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle, ArrowRight } from 'lucide-react';
import type { DatasetProfile, GeminiAdvisorAnalysis, IssueSeverity } from '../types/analytics';

interface QualityAndPrepViewProps {
  profile: DatasetProfile;
  analysis: GeminiAdvisorAnalysis | null;
  isAnalyzing: boolean;
  onRunAnalysis: () => void;
}

export const QualityAndPrepView: React.FC<QualityAndPrepViewProps> = ({
  profile,
  analysis,
  isAnalyzing,
  onRunAnalysis,
}) => {
  const [severityFilter, setSeverityFilter] = useState<'all' | IssueSeverity>('all');

  const counts = useMemo(() => {
    let critical = 0;
    let warning = 0;
    let info = 0;
    for (const q of profile.qualityIssues) {
      if (q.severity === 'critical') critical++;
      else if (q.severity === 'warning') warning++;
      else info++;
    }
    return { critical, warning, info };
  }, [profile.qualityIssues]);

  const filteredIssues = useMemo(() => {
    if (severityFilter === 'all') return profile.qualityIssues;
    return profile.qualityIssues.filter((i) => i.severity === severityFilter);
  }, [profile.qualityIssues, severityFilter]);

  const renderSeverityLabel = (severity: IssueSeverity) => {
    if (severity === 'critical') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5" />
          Critical
        </span>
      );
    }
    if (severity === 'warning') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5" />
          Warning
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 whitespace-nowrap">
        <Info className="w-3.5 h-3.5" />
        Advisory
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Deterministic Quality Diagnostics */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Automated Data Quality Diagnostics</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {counts.critical} critical · {counts.warning} warnings · {counts.info} advisories detected across{' '}
              {profile.columnCount} columns
            </p>
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md shrink-0">
            {(
              [
                { id: 'all', label: `All (${profile.qualityIssues.length})` },
                { id: 'critical', label: `Critical (${counts.critical})` },
                { id: 'warning', label: `Warnings (${counts.warning})` },
                { id: 'info', label: `Advisory (${counts.info})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSeverityFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap ${
                  severityFilter === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredIssues.length === 0 ? (
          <div className="p-8 text-center">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-2" />
            <div className="text-sm font-semibold text-slate-900">
              {profile.qualityIssues.length === 0
                ? 'No Structural Data Quality Issues Detected'
                : 'No Issues Match Selected Severity Filter'}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {profile.qualityIssues.length === 0
                ? 'All inspected columns passed completeness, variance, skewness, and duplication thresholds.'
                : 'Switch filter tabs above to inspect other diagnostic categories.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-4 font-semibold w-28">Severity</th>
                  <th className="py-2.5 px-4 font-semibold w-44">Affected Column</th>
                  <th className="py-2.5 px-4 font-semibold">Diagnostic Finding</th>
                  <th className="py-2.5 px-4 font-semibold w-36 text-right">Measured Metric</th>
                  <th className="py-2.5 px-4 font-semibold">Suggested Preprocessing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredIssues.map((issue) => (
                  <tr key={issue.id} className="hover:bg-slate-50 align-top">
                    <td className="py-3 px-4">{renderSeverityLabel(issue.severity)}</td>
                    <td className="py-3 px-4 font-mono text-slate-900 font-medium">{issue.column}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{issue.title}</div>
                      <p className="text-slate-600 mt-0.5 leading-relaxed">{issue.detail}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {issue.metricValue}
                    </td>
                    <td className="py-3 px-4 text-slate-700 leading-relaxed max-w-sm">
                      {issue.suggestedPreprocessing}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Gemini Tailored Preprocessing Pipeline */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              AI-Recommended Preprocessing Pipeline
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ordered remediation sequence synthesized by Google Gemini specifically for {profile.fileName}
            </p>
          </div>
          {!analysis && (
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={onRunAnalysis}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded-md inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              {isAnalyzing ? 'Generating Plan...' : 'Run Gemini Analysis'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {isAnalyzing ? (
          <div className="py-6 space-y-4 animate-pulse">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-14 bg-slate-100 rounded-md" />
            ))}
          </div>
        ) : analysis ? (
          <div className="divide-y divide-slate-100">
            {analysis.preprocessingPlan.map((step) => (
              <div key={step.stepOrder} className="py-4 first:pt-4 last:pb-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-3">
                  <div className="text-xs font-semibold text-blue-700 font-mono tabular-nums">
                    Step 0{step.stepOrder} · {step.priority} Priority
                  </div>
                  <div className="text-sm font-semibold text-slate-900 mt-1">{step.technique}</div>
                  <div className="text-xs text-slate-500 mt-1 font-mono">
                    {step.targetColumns.join(', ')}
                  </div>
                </div>
                <div className="lg:col-span-4 text-xs text-slate-700">
                  <div className="font-semibold text-slate-900 mb-0.5">Issue Addressed</div>
                  <p className="leading-relaxed">{step.issueAddressed}</p>
                </div>
                <div className="lg:col-span-5 text-xs text-slate-700">
                  <div className="font-semibold text-slate-900 mb-0.5">Statistical Rationale</div>
                  <p className="leading-relaxed">{step.rationale}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-slate-500">
            Click &ldquo;Run Gemini Analysis&rdquo; to generate a prioritized, column-specific preprocessing sequence.
          </div>
        )}
      </div>
    </div>
  );
};
