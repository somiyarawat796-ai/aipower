export type InferredColumnType =
  | 'numeric_continuous'
  | 'numeric_discrete'
  | 'categorical'
  | 'boolean'
  | 'datetime'
  | 'identifier'
  | 'text';

export interface HistogramBin {
  label: string;
  start: number;
  end: number;
  count: number;
}

export interface CategoryFrequency {
  value: string;
  count: number;
  percentage: number;
}

export interface NumericStats {
  min: number;
  max: number;
  mean: number;
  median: number;
  stdDev: number;
  variance: number;
  q1: number;
  q3: number;
  iqr: number;
  skewness: number;
  zeroCount: number;
  negativeCount: number;
  outlierCount: number;
  outlierValues: number[];
  histogram: HistogramBin[];
}

export interface DatetimeStats {
  earliest: string;
  latest: string;
  spanDays: number;
  granularity: string;
}

export interface ColumnProfile {
  name: string;
  originalIndex: number;
  inferredType: InferredColumnType;
  nonNullCount: number;
  missingCount: number;
  missingPercentage: number;
  uniqueCount: number;
  cardinalityRatio: number;
  sampleValues: string[];
  mixedTypeCount: number;
  numericStats?: NumericStats;
  topCategories?: CategoryFrequency[];
  datetimeStats?: DatetimeStats;
  qualityFlags: string[];
}

export type IssueSeverity = 'critical' | 'warning' | 'info';

export interface DataQualityIssue {
  id: string;
  column: string;
  category:
    | 'missing_values'
    | 'duplicates'
    | 'outliers'
    | 'skewness'
    | 'high_cardinality'
    | 'zero_variance'
    | 'multicollinearity'
    | 'class_imbalance'
    | 'mixed_types'
    | 'sample_size';
  severity: IssueSeverity;
  title: string;
  detail: string;
  metricValue: string;
  suggestedPreprocessing: string;
}

export interface CorrelationPair {
  colA: string;
  colB: string;
  r: number;
}

export interface CorrelationMatrix {
  columns: string[];
  values: number[][];
  strongPairs: CorrelationPair[];
}

export interface DatasetProfile {
  fileName: string;
  fileSizeBytes: number;
  fileFormat: 'csv' | 'xlsx' | 'xls';
  sheetName?: string;
  availableSheets?: string[];
  rowCount: number;
  columnCount: number;
  totalCells: number;
  totalMissingCells: number;
  completenessPercentage: number;
  duplicateRowCount: number;
  duplicatePercentage: number;
  columns: ColumnProfile[];
  qualityIssues: DataQualityIssue[];
  correlationMatrix: CorrelationMatrix;
  previewRows: Record<string, string>[];
  records: Record<string, string>[];
  rawRowsCount: number;
  profiledAt: string;
}

export interface PreprocessingStep {
  stepOrder: number;
  targetColumns: string[];
  issueAddressed: string;
  technique: string;
  rationale: string;
  priority: 'High' | 'Medium' | 'Low';
}

export interface BusinessObjective {
  id: string;
  title: string;
  analyticalParadigm: string;
  businessRationale: string;
  candidateTargetVariable: string;
  targetRationale: string;
  candidateInputVariables: string[];
  excludedOrLeakageColumns: string[];
  expectedBusinessKpi: string;
}

export interface AlgorithmRecommendation {
  rank: number;
  algorithmName: string;
  paradigm: string;
  suitabilityTier: 'Primary Fit' | 'Strong Alternative' | 'Exploratory';
  fitScore: number;
  suitabilityExplanation: string;
  statisticalTechnique: string;
  targetVariable: string;
  inputVariables: string[];
  businessApplications: string[];
  expectedOutcomes: string;
  evaluationMetrics: string[];
  limitationsAndRisks: string[];
  preprocessingRequirements: string;
}

export interface ColumnGovernanceEntry {
  columnName: string;
  role: 'Target Variable' | 'Predictive Feature' | 'Temporal Index' | 'Excluded';
  category:
    | 'Primary Modeling Target'
    | 'Ordinary Predictive Feature'
    | 'Temporal / Time-Series Index'
    | 'Genuine Data Leakage'
    | 'Derived / Co-Target Outcome'
    | 'Identifier / Key'
    | 'Zero Variance'
    | 'Excessive Missingness';
  rationale: string;
}

export interface FeatureGovernancePolicy {
  primaryTargetVariable: string;
  targetRationale: string;
  canonicalInputVariables: string[];
  excludedColumns: string[];
  columnDecisions: ColumnGovernanceEntry[];
}

export interface GeminiAdvisorAnalysis {
  datasetDomain: string;
  executiveSummary: string;
  analyticalReadiness: string;
  dimensionalityAssessment: string;
  featureGovernance: FeatureGovernancePolicy;
  preprocessingPlan: PreprocessingStep[];
  businessObjectives: BusinessObjective[];
  recommendedAlgorithms: AlgorithmRecommendation[];
  strategicCaveats: string[];
  generatedAt: string;
  modelUsed: string;
}
