import React, { useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';
import type { DatasetProfile, GeminiAdvisorAnalysis } from '../types/analytics';
import {
  AlgorithmParadigmRankingChart,
  AlgorithmRankingChart,
  TargetFeatureImportanceChart,
} from './Charts';

interface MlAdvisorViewProps {
  profile: DatasetProfile;
  analysis: GeminiAdvisorAnalysis | null;
  businessContext: string;
  onBusinessContextChange: (val: string) => void;
  onRunAnalysis: () => void;
  isAnalyzing: boolean;
  analysisError: string | null;
}

export const MlAdvisorView: React.FC<MlAdvisorViewProps> = ({
  profile,
  analysis,
  businessContext,
  onBusinessContextChange,
  onRunAnalysis,
  isAnalyzing,
  analysisError,
}) => {
  const [paradigmFilter, setParadigmFilter] = useState<string>('All');
  const [governanceFilter, setGovernanceFilter] = useState<'all' | 'included' | 'excluded'>('all');
  const [expandedRank, setExpandedRank] = useState<number | null>(1);

  const paradigms = useMemo(() => {
    if (!analysis) return ['All'];
    const set = new Set<string>();
    for (const a of analysis.recommendedAlgorithms) {
      if (a.paradigm) set.add(a.paradigm);
    }
    return ['All', ...Array.from(set)];
  }, [analysis]);

  const filteredGovernanceRows = useMemo(() => {
    const decisions = analysis?.featureGovernance?.columnDecisions ?? [];
    if (governanceFilter === 'all') return decisions;
    if (governanceFilter === 'excluded') return decisions.filter((d) => d.role === 'Excluded');
    return decisions.filter((d) => d.role !== 'Excluded');
  }, [analysis, governanceFilter]);

  const filteredAlgorithms = useMemo(() => {
    if (!analysis) return [];
    const sorted = [...analysis.recommendedAlgorithms].sort((a, b) => a.rank - b.rank);
    if (paradigmFilter === 'All') return sorted;
    return sorted.filter((a) => a.paradigm.toLowerCase() === paradigmFilter.toLowerCase());
  }, [analysis, paradigmFilter]);

  return (
    <div className="space-y-6">
      {/* Control & Context Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex-1">
            <label htmlFor="advisor-context" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Business Objective Refinement (Optional Context for Gemini)
            </label>
            <input
              id="advisor-context"
              type="text"
              value={businessContext}
              onChange={(e) => onBusinessContextChange(e.target.value)}
              placeholder="Specify startup goal, KPI priority, or target outcome (leave blank for purely data-driven discovery)..."
              className="w-full text-sm bg-slate-50 border border-slate-300 rounded-md px-3.5 py-2 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={onRunAnalysis}
            className="px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded-md inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            {isAnalyzing ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Analyzing Dataset...
              </>
            ) : analysis ? (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                Regenerate Advisory
              </>
            ) : (
              <>
                Generate ML Recommendations
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>

        {analysisError && (
          <div
            role="alert"
            className="mt-4 p-4 rounded-md bg-red-50 border border-red-200 flex items-start justify-between gap-4 text-xs text-red-800"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Gemini Advisory Request Failed</div>
                <p className="mt-0.5">{analysisError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRunAnalysis}
              className="px-3 py-1.5 bg-white border border-red-300 text-red-800 font-semibold rounded-sm hover:bg-red-100 whitespace-nowrap shrink-0"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {/* Loading State */}
      {isAnalyzing && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="text-sm font-semibold text-slate-900">
            Evaluating {profile.fileName} ({profile.rowCount.toLocaleString()} rows × {profile.columnCount} columns) with Google Gemini...
          </div>
          <p className="text-xs text-slate-500">
            Inferring domain context, framing target/input variables, and dynamically ranking algorithms across relevant ML paradigms.
          </p>
          <div className="space-y-3 pt-2 animate-pulse">
            <div className="h-20 bg-slate-100 rounded-md" />
            <div className="h-32 bg-slate-100 rounded-md" />
            <div className="h-40 bg-slate-100 rounded-md" />
          </div>
        </div>
      )}

      {/* Empty State before first run */}
      {!isAnalyzing && !analysis && !analysisError && (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
          <h2 className="text-base font-semibold text-slate-900">Ready to Formulate ML Strategy</h2>
          <p className="text-xs text-slate-600 mt-1.5 max-w-xl mx-auto leading-relaxed">
            Your dataset <span className="font-mono font-medium">{profile.fileName}</span> has been profiled.
            Run the Gemini Advisor above to identify business objectives, target and input variables, and dynamically ranked ML algorithms tailored strictly to these columns.
          </p>
          <button
            type="button"
            onClick={onRunAnalysis}
            className="mt-5 px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md inline-flex items-center gap-2"
          >
            Run Gemini ML Advisor
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Populated Gemini Analysis */}
      {!isAnalyzing && analysis && (
        <>
          {/* Executive Assessment */}
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <div className="text-xs font-medium text-blue-700">
                  Inferred Domain · {analysis.datasetDomain}
                </div>
                <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
                  Executive Analytical Assessment
                </h2>
              </div>
              <span className="text-xs text-slate-500 font-mono">
                Advisory Blueprint · No Models Trained
              </span>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed mt-4">{analysis.executiveSummary}</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-5 pt-5 border-t border-slate-100">
              <div>
                <h3 className="text-xs font-semibold text-slate-900">Analytical Readiness</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{analysis.analyticalReadiness}</p>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-900">Dimensionality &amp; Sample Structure</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{analysis.dimensionalityAssessment}</p>
              </div>
            </div>
          </div>

          {/* Unified Feature Governance & Leakage Audit */}
          {analysis.featureGovernance && (
            <div className="bg-white border border-slate-200 rounded-lg">
              <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Feature Governance &amp; Column Inclusion Policy
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Single consistent separation of target variable, ordinary predictive inputs, and genuine leakage or excluded columns
                  </p>
                </div>

                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md shrink-0">
                  {(
                    [
                      { id: 'all', label: `All (${analysis.featureGovernance.columnDecisions.length})` },
                      {
                        id: 'included',
                        label: `Included (${
                          analysis.featureGovernance.columnDecisions.filter((d) => d.role !== 'Excluded').length
                        })`,
                      },
                      {
                        id: 'excluded',
                        label: `Excluded (${analysis.featureGovernance.excludedColumns.length})`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setGovernanceFilter(tab.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap ${
                        governanceFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-5 border-b border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs bg-slate-50/70">
                <div>
                  <div className="font-semibold text-slate-800">Primary Supervised Target</div>
                  <div className="font-mono text-blue-700 font-medium mt-1">
                    {analysis.featureGovernance.primaryTargetVariable}
                  </div>
                  <p className="text-slate-500 mt-1 leading-relaxed">
                    {analysis.featureGovernance.targetRationale}
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-slate-800">
                    Consistent Predictive Inputs ({analysis.featureGovernance.canonicalInputVariables.length})
                  </div>
                  <div className="font-mono text-slate-700 mt-1 leading-relaxed">
                    {analysis.featureGovernance.canonicalInputVariables.length > 0
                      ? analysis.featureGovernance.canonicalInputVariables.join(', ')
                      : 'None'}
                  </div>
                </div>
                <div>
                  <div className="font-semibold text-slate-800">
                    Consistent Excluded Columns ({analysis.featureGovernance.excludedColumns.length})
                  </div>
                  <div className="font-mono text-slate-700 mt-1 leading-relaxed">
                    {analysis.featureGovernance.excludedColumns.length > 0
                      ? analysis.featureGovernance.excludedColumns.join(', ')
                      : 'None'}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2.5 px-4 font-semibold w-48">Column</th>
                      <th className="py-2.5 px-4 font-semibold w-36">Role</th>
                      <th className="py-2.5 px-4 font-semibold w-52">Classification</th>
                      <th className="py-2.5 px-4 font-semibold">Inclusion / Exclusion Rationale</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredGovernanceRows.map((entry) => (
                      <tr key={entry.columnName} className="hover:bg-slate-50 align-top">
                        <td className="py-2.5 px-4 font-mono font-medium text-slate-900">
                          {entry.columnName}
                        </td>
                        <td
                          className={`py-2.5 px-4 font-medium whitespace-nowrap ${
                            entry.role === 'Excluded'
                              ? 'text-red-700'
                              : entry.role === 'Target Variable'
                              ? 'text-blue-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {entry.role}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">{entry.category}</td>
                        <td className="py-2.5 px-4 text-slate-600 leading-relaxed">{entry.rationale}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Business Objectives & Variable Framing */}
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="pb-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                Identified Business Objectives &amp; Variable Framing
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Strategic MBA opportunities mapped to consistent target, input, and excluded columns in {profile.fileName}
              </p>
            </div>

            <div className="divide-y divide-slate-200">
              {analysis.businessObjectives.map((obj, idx) => (
                <div key={obj.id || idx} className="py-5 first:pt-5 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      0{idx + 1}. {obj.title}
                    </h3>
                    <span className="text-xs font-medium text-blue-700">
                      {obj.analyticalParadigm} · KPI: {obj.expectedBusinessKpi}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{obj.businessRationale}</p>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4 text-xs bg-slate-50 border border-slate-200/80 rounded-md p-3.5">
                    <div>
                      <div className="font-semibold text-slate-800">Target Variable</div>
                      <div className="font-mono text-blue-700 font-medium mt-1">
                        {obj.candidateTargetVariable}
                      </div>
                      <p className="text-slate-500 mt-1 leading-relaxed">{obj.targetRationale}</p>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-800">Input Feature Variables</div>
                      <div className="font-mono text-slate-700 mt-1 leading-relaxed">
                        {obj.candidateInputVariables.join(', ')}
                      </div>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-800">Excluded / Leakage Columns</div>
                      <div className="font-mono text-slate-600 mt-1 leading-relaxed">
                        {obj.excludedOrLeakageColumns.length > 0
                          ? obj.excludedOrLeakageColumns.join(', ')
                          : 'None identified'}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ML Visualizations: Suitability Bars, Ranking Matrix & Feature Importance */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <AlgorithmRankingChart algorithms={filteredAlgorithms} />
            <AlgorithmParadigmRankingChart algorithms={filteredAlgorithms} />
          </div>

          {analysis.featureGovernance && (
            <TargetFeatureImportanceChart
              profile={profile}
              targetVariable={analysis.featureGovernance.primaryTargetVariable}
              inputVariables={analysis.featureGovernance.canonicalInputVariables}
            />
          )}

          {/* Dynamically Ranked Algorithms List */}
          <div className="bg-white border border-slate-200 rounded-lg">
            <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Dynamically Ranked Machine Learning Algorithms
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Selected dynamically for this dataset&apos;s schema, size, and statistical profile
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                {paradigms.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setParadigmFilter(p)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap ${
                      paradigmFilter === p ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-200">
              {filteredAlgorithms.map((algo) => {
                const isExpanded = expandedRank === algo.rank;
                return (
                  <div key={`${algo.rank}-${algo.algorithmName}`} className="p-5">
                    <button
                      type="button"
                      onClick={() => setExpandedRank(isExpanded ? null : algo.rank)}
                      className="w-full text-left flex items-start justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mb-1">
                          <span className="font-mono font-semibold text-blue-700">Rank #{algo.rank}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-slate-700">{algo.paradigm}</span>
                          <span aria-hidden="true">·</span>
                          <span>{algo.suitabilityTier}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-slate-800">
                            Fit {algo.fitScore}/100
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-slate-900">{algo.algorithmName}</h3>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed line-clamp-2">
                          {algo.suitabilityExplanation}
                        </p>
                      </div>
                      <span className="text-slate-400 shrink-0 mt-1">
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="mt-5 pt-5 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
                        <div className="space-y-4">
                          <div>
                            <div className="font-semibold text-slate-900">Why It Fits This Dataset</div>
                            <p className="text-slate-700 mt-1 leading-relaxed">{algo.suitabilityExplanation}</p>
                          </div>

                          <div>
                            <div className="font-semibold text-slate-900">Statistical &amp; Mathematical Technique</div>
                            <p className="text-slate-700 mt-1 leading-relaxed">{algo.statisticalTechnique}</p>
                          </div>

                          <div>
                            <div className="font-semibold text-slate-900">Target &amp; Feature Mapping</div>
                            <p className="text-slate-700 mt-1">
                              Target: <span className="font-mono text-blue-700">{algo.targetVariable}</span>
                            </p>
                            <p className="text-slate-600 mt-1 font-mono leading-relaxed">
                              Inputs: {algo.inputVariables.join(', ')}
                            </p>
                          </div>

                          <div>
                            <div className="font-semibold text-slate-900">Required Preprocessing</div>
                            <p className="text-slate-700 mt-1 leading-relaxed">{algo.preprocessingRequirements}</p>
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div>
                            <div className="font-semibold text-slate-900">MBA &amp; Business Applications</div>
                            <ul className="mt-1 space-y-1 text-slate-700 list-disc pl-4">
                              {algo.businessApplications.map((app, i) => (
                                <li key={i} className="leading-relaxed">{app}</li>
                              ))}
                            </ul>
                          </div>

                          <div>
                            <div className="font-semibold text-slate-900">Expected Outcomes &amp; Evaluation Metrics</div>
                            <p className="text-slate-700 mt-1 leading-relaxed">{algo.expectedOutcomes}</p>
                            <p className="text-slate-600 mt-1 font-mono">
                              Metrics: {algo.evaluationMetrics.join(' · ')}
                            </p>
                          </div>

                          <div>
                            <div className="font-semibold text-slate-900">Limitations, Assumptions &amp; Risks</div>
                            <ul className="mt-1 space-y-1 text-slate-700 list-disc pl-4">
                              {algo.limitationsAndRisks.map((risk, i) => (
                                <li key={i} className="leading-relaxed">{risk}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Strategic Caveats */}
          {analysis.strategicCaveats.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg p-6">
              <h2 className="text-sm font-semibold text-slate-900">
                Governance, Sample Bias &amp; Deployment Caveats
              </h2>
              <ul className="mt-3 space-y-2 text-xs text-slate-700 list-disc pl-4">
                {analysis.strategicCaveats.map((c, idx) => (
                  <li key={idx} className="leading-relaxed">{c}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
};
