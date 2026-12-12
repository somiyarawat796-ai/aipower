import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

const advisorResponseSchema = {
  type: Type.OBJECT,
  properties: {
    datasetDomain: {
      type: Type.STRING,
      description: 'Inferred industry, business function, or domain of the uploaded dataset based strictly on column names, types, and sample values.',
    },
    executiveSummary: {
      type: Type.STRING,
      description: 'Concise executive assessment of the dataset structure, business potential, and analytical opportunities.',
    },
    analyticalReadiness: {
      type: Type.STRING,
      description: 'Assessment of data quality readiness, completeness, sample-to-feature ratio, and reliability for modeling.',
    },
    dimensionalityAssessment: {
      type: Type.STRING,
      description: 'Evaluation of row count vs feature count, multicollinearity, cardinality, and whether feature selection or dimensionality reduction is warranted.',
    },
    featureGovernance: {
      type: Type.OBJECT,
      description: 'Single authoritative feature governance policy for the entire dataset. Must account for every column and maintain one consistent list of excluded columns.',
      properties: {
        primaryTargetVariable: {
          type: Type.STRING,
          description: 'The single primary supervised target column name from the dataset (or "Unsupervised (No target column)" if no supervised target exists).',
        },
        targetRationale: {
          type: Type.STRING,
          description: 'Why this column was selected as the primary modeling target.',
        },
        canonicalInputVariables: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Consistent list of included predictive input columns. Must NEVER include excludedColumns or primaryTargetVariable.',
        },
        excludedColumns: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Single unified list of excluded columns (identifiers, zero-variance, excessive missingness, or genuine post-outcome/derived target leakage). NEVER include ordinary predictive features here.',
        },
        columnDecisions: {
          type: Type.ARRAY,
          description: 'Explicit inclusion or exclusion decision and rationale for EVERY column in the dataset.',
          items: {
            type: Type.OBJECT,
            properties: {
              columnName: { type: Type.STRING },
              role: {
                type: Type.STRING,
                description: 'Must be one of: "Target Variable", "Predictive Feature", "Temporal Index", "Excluded"',
              },
              category: {
                type: Type.STRING,
                description: 'Must be one of: "Primary Modeling Target", "Ordinary Predictive Feature", "Temporal / Time-Series Index", "Genuine Data Leakage", "Derived / Co-Target Outcome", "Identifier / Key", "Zero Variance", "Excessive Missingness"',
              },
              rationale: {
                type: Type.STRING,
                description: 'Clear explanation of why this column is included as a predictive feature/target/index OR why it is excluded.',
              },
            },
            required: ['columnName', 'role', 'category', 'rationale'],
          },
        },
      },
      required: ['primaryTargetVariable', 'targetRationale', 'canonicalInputVariables', 'excludedColumns', 'columnDecisions'],
    },
    preprocessingPlan: {
      type: Type.ARRAY,
      description: 'Ordered, concrete preprocessing steps tied directly to the actual columns and quality issues detected.',
      items: {
        type: Type.OBJECT,
        properties: {
          stepOrder: { type: Type.INTEGER },
          targetColumns: { type: Type.ARRAY, items: { type: Type.STRING } },
          issueAddressed: { type: Type.STRING },
          technique: { type: Type.STRING },
          rationale: { type: Type.STRING },
          priority: { type: Type.STRING, description: 'High, Medium, or Low' },
        },
        required: ['stepOrder', 'targetColumns', 'issueAddressed', 'technique', 'rationale', 'priority'],
      },
    },
    businessObjectives: {
      type: Type.ARRAY,
      description: '3 to 5 distinct, high-value business objectives grounded in the dataset columns, using consistent target/input framing and the single unified excludedColumns list.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          analyticalParadigm: {
            type: Type.STRING,
            description: 'e.g. Regression, Binary Classification, Multi-class Classification, Clustering, Time-Series Forecasting, Dimensionality Reduction, Anomaly Detection',
          },
          businessRationale: { type: Type.STRING },
          candidateTargetVariable: {
            type: Type.STRING,
            description: 'Exact column name (aligned with primaryTargetVariable for supervised objectives), or "Unsupervised (No target column)" if unsupervised.',
          },
          targetRationale: { type: Type.STRING },
          candidateInputVariables: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Must use only included predictive features and NEVER contain any column from featureGovernance.excludedColumns.',
          },
          excludedOrLeakageColumns: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Must match featureGovernance.excludedColumns consistently.',
          },
          expectedBusinessKpi: { type: Type.STRING },
        },
        required: [
          'id',
          'title',
          'analyticalParadigm',
          'businessRationale',
          'candidateTargetVariable',
          'targetRationale',
          'candidateInputVariables',
          'excludedOrLeakageColumns',
          'expectedBusinessKpi',
        ],
      },
    },
    recommendedAlgorithms: {
      type: Type.ARRAY,
      description: '5 to 8 dynamically selected and ranked machine learning algorithms across relevant paradigms (regression, classification, clustering, forecasting, dimensionality reduction, anomaly detection) tailored strictly to this dataset without restricting to any fixed list.',
      items: {
        type: Type.OBJECT,
        properties: {
          rank: { type: Type.INTEGER },
          algorithmName: {
            type: Type.STRING,
            description: 'Concise algorithm name only (2 to 6 words, e.g. "ElasticNet Logistic Regression", "Principal Component Analysis (PCA)", "SARIMAX Forecasting", "Ward Hierarchical Clustering"). Put implementation details in statisticalTechnique.',
          },
          paradigm: {
            type: Type.STRING,
            description: 'One of: Regression, Classification, Clustering, Forecasting, Dimensionality Reduction, Anomaly Detection, Association / Ranking',
          },
          suitabilityTier: {
            type: Type.STRING,
            description: 'Primary Fit, Strong Alternative, or Exploratory',
          },
          fitScore: {
            type: Type.INTEGER,
            description: 'Relative suitability rating from 1 to 100 grounded in dataset characteristics (sample size, feature mix, missingness, collinearity, non-linearity).',
          },
          suitabilityExplanation: { type: Type.STRING },
          statisticalTechnique: { type: Type.STRING },
          targetVariable: {
            type: Type.STRING,
            description: 'Must equal featureGovernance.primaryTargetVariable for supervised models, or "Unsupervised (No target column)" for unsupervised models.',
          },
          inputVariables: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Consistent list of input columns drawn strictly from featureGovernance.canonicalInputVariables. NEVER include any column from featureGovernance.excludedColumns or targetVariable.',
          },
          businessApplications: { type: Type.ARRAY, items: { type: Type.STRING } },
          expectedOutcomes: { type: Type.STRING },
          evaluationMetrics: { type: Type.ARRAY, items: { type: Type.STRING } },
          limitationsAndRisks: { type: Type.ARRAY, items: { type: Type.STRING } },
          preprocessingRequirements: { type: Type.STRING },
        },
        required: [
          'rank',
          'algorithmName',
          'paradigm',
          'suitabilityTier',
          'fitScore',
          'suitabilityExplanation',
          'statisticalTechnique',
          'targetVariable',
          'inputVariables',
          'businessApplications',
          'expectedOutcomes',
          'evaluationMetrics',
          'limitationsAndRisks',
          'preprocessingRequirements',
        ],
      },
    },
    strategicCaveats: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Key governance, ethical, sample-bias, or deployment caveats an MBA innovation lead should consider.',
    },
  },
  required: [
    'datasetDomain',
    'executiveSummary',
    'analyticalReadiness',
    'dimensionalityAssessment',
    'featureGovernance',
    'preprocessingPlan',
    'businessObjectives',
    'recommendedAlgorithms',
    'strategicCaveats',
  ],
};

interface ProfileColSummary {
  name: string;
  inferredType: string;
  missingPercentage: number;
  uniqueCount: number;
}

interface ProfileSummaryInput {
  fileName: string;
  sheetName?: string;
  rowCount: number;
  columnCount: number;
  completenessPercentage: number;
  totalMissingCells: number;
  duplicateRowCount: number;
  duplicatePercentage: number;
  columns: ProfileColSummary[];
  qualityIssues?: unknown[];
  strongCorrelations?: unknown[];
  sampleRows?: Record<string, string>[];
}

interface GovernanceDecision {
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

function reconcileFeatureConsistency(rawAnalysis: any, profileSummary: ProfileSummaryInput) {
  const cols = profileSummary.columns;
  const validColSet = new Set(cols.map((c) => c.name));
  const colMetaMap = new Map(cols.map((c) => [c.name, c]));

  const gov = rawAnalysis?.featureGovernance ?? {};
  const rawDecisions: GovernanceDecision[] = Array.isArray(gov.columnDecisions) ? gov.columnDecisions : [];
  const decisionByCol = new Map<string, GovernanceDecision>();
  for (const d of rawDecisions) {
    if (d && validColSet.has(d.columnName) && !decisionByCol.has(d.columnName)) {
      decisionByCol.set(d.columnName, d);
    }
  }

  // 1. Establish canonical primaryTargetVariable
  let primaryTarget =
    typeof gov.primaryTargetVariable === 'string' && validColSet.has(gov.primaryTargetVariable)
      ? gov.primaryTargetVariable
      : '';

  if (!primaryTarget && Array.isArray(rawAnalysis?.businessObjectives)) {
    for (const obj of rawAnalysis.businessObjectives) {
      if (typeof obj?.candidateTargetVariable === 'string' && validColSet.has(obj.candidateTargetVariable)) {
        primaryTarget = obj.candidateTargetVariable;
        break;
      }
    }
  }
  const hasSupervisedTarget = Boolean(primaryTarget);
  if (!primaryTarget) {
    primaryTarget = 'Unsupervised (No target column)';
  }

  // 2. Build one consistent excludedSet & complete columnDecisions for every dataset column
  const rawExcludedSet = new Set<string>(
    (Array.isArray(gov.excludedColumns) ? gov.excludedColumns : []).filter((c: string) => validColSet.has(c))
  );

  const finalDecisions: GovernanceDecision[] = [];
  const excludedColumns: string[] = [];
  const predictiveFeatures: string[] = [];
  const temporalIndexes: string[] = [];

  for (const col of cols) {
    const existing = decisionByCol.get(col.name);
    const isZeroVar = col.uniqueCount <= 1 && profileSummary.rowCount > 1;
    const isIdentifier = col.inferredType === 'identifier';
    const isSevereMissing = col.missingPercentage >= 60;

    if (col.name === primaryTarget) {
      finalDecisions.push({
        columnName: col.name,
        role: 'Target Variable',
        category: 'Primary Modeling Target',
        rationale:
          existing?.rationale ||
          `Primary supervised outcome variable selected for modeling business performance.`,
      });
      continue;
    }

    // Genuine structural exclusions override accidental inclusion
    if (isIdentifier || isZeroVar || isSevereMissing) {
      const cat: GovernanceDecision['category'] = isIdentifier
        ? 'Identifier / Key'
        : isZeroVar
        ? 'Zero Variance'
        : 'Excessive Missingness';
      finalDecisions.push({
        columnName: col.name,
        role: 'Excluded',
        category: cat,
        rationale:
          existing?.rationale ||
          (isIdentifier
            ? `Unique record identifier; excluded to prevent overfitting and key memorization.`
            : isZeroVar
            ? `Constant zero-variance column; provides zero predictive signal.`
            : `Excessive missingness (${col.missingPercentage}%); unreliable for modeling without distortion.`),
      });
      excludedColumns.push(col.name);
      continue;
    }

    if (col.inferredType === 'datetime') {
      finalDecisions.push({
        columnName: col.name,
        role: 'Temporal Index',
        category: 'Temporal / Time-Series Index',
        rationale:
          existing?.rationale ||
          `Chronological timestamp used for ordering, seasonality, lag feature engineering, and time-series forecasting.`,
      });
      temporalIndexes.push(col.name);
      continue;
    }

    // Determine if LLM marked it as genuine leakage / derived co-target vs ordinary predictive feature
    const markedExcludedByRole = existing?.role === 'Excluded';
    const markedExcludedCategory =
      existing?.category === 'Genuine Data Leakage' ||
      existing?.category === 'Derived / Co-Target Outcome' ||
      existing?.category === 'Identifier / Key' ||
      existing?.category === 'Zero Variance' ||
      existing?.category === 'Excessive Missingness';

    const isOrdinaryCategory = existing?.category === 'Ordinary Predictive Feature';

    if ((markedExcludedByRole || (rawExcludedSet.has(col.name) && !isOrdinaryCategory)) && markedExcludedCategory) {
      finalDecisions.push({
        columnName: col.name,
        role: 'Excluded',
        category: existing?.category || 'Genuine Data Leakage',
        rationale:
          existing?.rationale ||
          `Excluded due to target leakage or post-outcome derivation from ${primaryTarget}.`,
      });
      excludedColumns.push(col.name);
    } else if (rawExcludedSet.has(col.name) && existing?.role === 'Excluded' && !isOrdinaryCategory) {
      finalDecisions.push({
        columnName: col.name,
        role: 'Excluded',
        category: 'Genuine Data Leakage',
        rationale:
          existing?.rationale ||
          `Excluded from model inputs to prevent leakage or target contamination.`,
      });
      excludedColumns.push(col.name);
    } else {
      finalDecisions.push({
        columnName: col.name,
        role: 'Predictive Feature',
        category: 'Ordinary Predictive Feature',
        rationale:
          existing?.rationale ||
          `Ordinary explanatory feature (${col.inferredType.replace('_', ' ')}) available prior to prediction.`,
      });
      predictiveFeatures.push(col.name);
    }
  }

  const excludedSet = new Set(excludedColumns);
  const canonicalInputVariables = [...predictiveFeatures];

  // 3. Synchronize all Business Objectives with the single consistent exclusion list & clean inputs
  const rawObjectives = Array.isArray(rawAnalysis?.businessObjectives) ? rawAnalysis.businessObjectives : [];
  const normalizedObjectives = rawObjectives.map((obj: any, idx: number) => {
    const paradigmStr = String(obj?.analyticalParadigm ?? '').toLowerCase();
    const isUnsupervised =
      paradigmStr.includes('cluster') ||
      paradigmStr.includes('dimension') ||
      paradigmStr.includes('pca') ||
      paradigmStr.includes('anomaly') ||
      paradigmStr.includes('unsupervised') ||
      !hasSupervisedTarget;

    const targetVar = isUnsupervised ? 'Unsupervised (No target column)' : primaryTarget;
    const isForecasting = paradigmStr.includes('forecast') || paradigmStr.includes('time');
    const cleanInputs = isForecasting
      ? [...temporalIndexes, ...canonicalInputVariables]
      : [...canonicalInputVariables];

    return {
      ...obj,
      id: obj?.id || `obj-${idx + 1}`,
      candidateTargetVariable: targetVar,
      candidateInputVariables: cleanInputs.filter((v) => v !== targetVar && !excludedSet.has(v)),
      excludedOrLeakageColumns: [...excludedColumns],
    };
  });

  // 4. Synchronize all Recommended Algorithms so target & input variables are 100% consistent
  //    and NEVER contain any excluded column or the target variable.
  const rawAlgos = Array.isArray(rawAnalysis?.recommendedAlgorithms) ? rawAnalysis.recommendedAlgorithms : [];
  const normalizedAlgos = rawAlgos
    .map((algo: any, idx: number) => {
      const paradigmStr = String(algo?.paradigm ?? '').toLowerCase();
      const isUnsupervised =
        paradigmStr.includes('cluster') ||
        paradigmStr.includes('dimension') ||
        paradigmStr.includes('anomaly') ||
        !hasSupervisedTarget;
      const isForecasting = paradigmStr.includes('forecast') || paradigmStr.includes('time');

      const targetVar = isUnsupervised ? 'Unsupervised (No target column)' : primaryTarget;

      let baseInputs: string[];
      if (isForecasting) {
        baseInputs = [...temporalIndexes, ...canonicalInputVariables];
      } else if (isUnsupervised) {
        // Unsupervised tabular algorithms (Clustering, PCA, Anomaly Detection) operate on predictive features
        // (and exclude raw unencoded datetime indexes as well as excluded columns and the supervised target)
        baseInputs = [...canonicalInputVariables];
      } else {
        baseInputs = [...canonicalInputVariables];
      }

      // Preserve any algorithm-specific subset only if non-empty, strictly enforcing zero excluded columns & no target leakage;
      // otherwise align to the canonical input set so all algorithms are completely consistent.
      const finalInputs = baseInputs.filter(
        (colName) => validColSet.has(colName) && !excludedSet.has(colName) && colName !== targetVar
      );

      // Clean preprocessing requirements / suitability text? We keep the rich Gemini explanation intact while ensuring
      // exact structural lists are mathematically consistent.
      return {
        ...algo,
        rank: typeof algo?.rank === 'number' ? algo.rank : idx + 1,
        targetVariable: targetVar,
        inputVariables: finalInputs,
      };
    })
    .sort((a: any, b: any) => a.rank - b.rank)
    .map((algo: any, idx: number) => ({
      ...algo,
      rank: idx + 1,
    }));

  // Ensure any column meta map reference doesn't trigger unused variable warning
  void colMetaMap;

  return {
    ...rawAnalysis,
    featureGovernance: {
      primaryTargetVariable: primaryTarget,
      targetRationale:
        typeof gov.targetRationale === 'string' && gov.targetRationale.trim()
          ? gov.targetRationale
          : hasSupervisedTarget
          ? `${primaryTarget} serves as the primary business outcome variable across supervised models.`
          : 'Dataset is framed for unsupervised pattern discovery without a supervised target.',
      canonicalInputVariables,
      excludedColumns,
      columnDecisions: finalDecisions,
    },
    businessObjectives: normalizedObjectives,
    recommendedAlgorithms: normalizedAlgos,
  };
}

async function callGeminiWithRetry(prompt: string, maxRetries = 1) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim() === '') {
    const err = new Error('GEMINI_API_KEY is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.');
    (err as Error & { statusCode?: number }).statusCode = 500;
    throw err;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction: `You are a Principal Data Scientist and MBA Entrepreneurship & Innovation Strategy Advisor.
Your job is to inspect an exact statistical profile and sample rows of a user-uploaded dataset and produce a rigorous, bespoke machine learning and analytics advisory report.

CRITICAL RULES:
1. Base EVERY insight, variable mapping, preprocessing step, business objective, and algorithm recommendation strictly on the ACTUAL uploaded dataset schema, column names, types, distributions, correlations, sample size, and data quality issues provided.
2. FEATURE GOVERNANCE & LEAKAGE DISTINCTION (MANDATORY):
   - Establish ONE consistent "featureGovernance" policy across the entire report.
   - Strictly distinguish GENUINE DATA LEAKAGE from ORDINARY PREDICTIVE FEATURES:
     * "Genuine Data Leakage" or "Derived / Co-Target Outcome": Columns recorded AFTER the target event occurs, algebraic transformations/multiples of the target (e.g., gross_revenue_usd when predicting units_sold, or vice versa), or record keys ("Identifier / Key", e.g., account_id), zero-variance constants, or unrecoverably sparse columns (>60% missing). Place ONLY these in excludedColumns.
     * "Ordinary Predictive Feature": Legitimate operational, pricing, behavioral, or contextual explanatory drivers (e.g., foot_traffic, marketing_spend_usd, discount_pct, unit_price, competitor_price_index, nps_score, support_tickets_90d, feature_adoption_pct). These are VALID predictive inputs — NEVER put them in excludedColumns!
   - Provide an explicit inclusion or exclusion rationale for EVERY column in columnDecisions.
   - Maintain ONE consistent list of excludedColumns. NEVER include any excluded column in canonicalInputVariables, businessObjectives.candidateInputVariables, or recommendedAlgorithms.inputVariables.
   - Keep targetVariable and inputVariables consistent across all recommended supervised algorithms (using primaryTargetVariable and canonicalInputVariables; unsupervised models use "Unsupervised (No target column)" and canonicalInputVariables).
3. NEVER restrict yourself to a fixed preset list of algorithms. Dynamically select the most statistically defensible algorithms across Regression, Classification, Clustering, Forecasting, Dimensionality Reduction, and Anomaly Detection ONLY when warranted by the actual data structure.
4. Keep algorithmName concise (2 to 6 words) and place deep mathematical details inside statisticalTechnique.
5. Never claim to have trained a model or fabricate training accuracy results—this is an advisory and feasibility blueprint prior to modeling.`,
          responseMimeType: 'application/json',
          responseSchema: advisorResponseSchema,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('Empty response returned from Gemini API.');
      }
      return JSON.parse(rawText);
    } catch (error: unknown) {
      lastError = error;
      const errObj = error as { status?: number; message?: string };
      const status = errObj?.status;
      if (attempt < maxRetries && (status === 429 || status === 503 || !status)) {
        await new Promise((resolve) => setTimeout(resolve, 1000 * Math.pow(2, attempt)));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

function extractReadableErrorMessage(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: { message?: string }; message?: string };
      if (parsed?.error?.message) return parsed.error.message;
      if (parsed?.message) return parsed.message;
    } catch {
      // fall through
    }
  }
  return trimmed;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', model: MODEL_NAME });
  });

  app.post('/api/analyze', async (req, res) => {
    try {
      const { profileSummary, businessContext } = req.body ?? {};
      if (!profileSummary || !Array.isArray(profileSummary.columns) || profileSummary.columns.length === 0) {
        res.status(400).json({
          error: 'Invalid dataset profile payload. Please upload a valid CSV or Excel dataset first.',
        });
        return;
      }

      const safeContext =
        typeof businessContext === 'string' && businessContext.trim().length > 0
          ? businessContext.trim().slice(0, 600)
          : 'Not specified by user — infer domain and strategic MBA objectives directly from dataset schema and values.';

      const prompt = `Analyze the following uploaded dataset profile and generate a dynamic, dataset-specific Machine Learning & Analytics Advisory report.

USER-PROVIDED BUSINESS CONTEXT (optional):
${safeContext}

DATASET METADATA:
- File Name: ${profileSummary.fileName}
- Sheet Name: ${profileSummary.sheetName ?? 'N/A'}
- Total Rows (n): ${profileSummary.rowCount}
- Total Columns (p): ${profileSummary.columnCount}
- Overall Completeness: ${profileSummary.completenessPercentage}% (${profileSummary.totalMissingCells} missing cells)
- Exact Duplicate Rows: ${profileSummary.duplicateRowCount} (${profileSummary.duplicatePercentage}%)

COLUMN PROFILES:
${JSON.stringify(profileSummary.columns, null, 2)}

DETECTED DATA QUALITY ISSUES:
${JSON.stringify(profileSummary.qualityIssues, null, 2)}

STRONG NUMERIC CORRELATION PAIRS (|r| >= 0.45):
${JSON.stringify(profileSummary.strongCorrelations ?? [], null, 2)}

REPRESENTATIVE SAMPLE ROWS (first ${profileSummary.sampleRows?.length ?? 0} rows):
${JSON.stringify(profileSummary.sampleRows ?? [], null, 2)}

Ensure featureGovernance accounts for all ${profileSummary.columns.length} columns, strictly distinguishes genuine data leakage from ordinary predictive features, maintains one consistent excludedColumns list, and ensures no excluded column ever appears in any algorithm's inputVariables.`;

      const parsedRaw = await callGeminiWithRetry(prompt);
      const reconciled = reconcileFeatureConsistency(parsedRaw, profileSummary);

      res.json({
        ...reconciled,
        generatedAt: new Date().toISOString(),
        modelUsed: MODEL_NAME,
      });
    } catch (error: unknown) {
      console.error('Error in /api/analyze:', error);
      const errObj = error as { status?: number; statusCode?: number; message?: string };
      const status = errObj?.statusCode || errObj?.status || 500;
      const rawMessage = errObj?.message || 'Failed to generate AI analytics recommendations.';

      let clientMessage = extractReadableErrorMessage(rawMessage);
      if (status === 403 || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
        clientMessage = 'Gemini API authentication failed. Please verify your GEMINI_API_KEY in Settings > Secrets.';
      } else if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
        clientMessage = 'Gemini API rate limit or quota exceeded. Please wait briefly and retry, or check your API billing tier in Settings > Secrets.';
      } else if (status === 503 || rawMessage.includes('UNAVAILABLE')) {
        clientMessage = 'The Gemini model is temporarily experiencing high demand. Please retry in a few moments.';
      }

      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: clientMessage,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
