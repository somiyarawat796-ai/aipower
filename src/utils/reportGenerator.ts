import type { DatasetProfile, GeminiAdvisorAnalysis } from '../types/analytics';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateMarkdownReport(
  profile: DatasetProfile,
  analysis: GeminiAdvisorAnalysis | null
): string {
  const lines: string[] = [];
  lines.push(`# AI-Powered Data Analytics Advisor — Executive Analysis Report`);
  lines.push(`**Dataset:** ${profile.fileName}${profile.sheetName ? ` (${profile.sheetName})` : ''}`);
  lines.push(`**Generated:** ${new Date().toLocaleString()}`);
  lines.push('');

  lines.push(`## 1. Dataset Overview`);
  lines.push(`- **Rows:** ${profile.rowCount.toLocaleString()}`);
  lines.push(`- **Columns:** ${profile.columnCount}`);
  lines.push(`- **Completeness:** ${profile.completenessPercentage}% (${profile.totalMissingCells.toLocaleString()} missing cells)`);
  lines.push(`- **Duplicate Rows:** ${profile.duplicateRowCount.toLocaleString()} (${profile.duplicatePercentage}%)`);
  lines.push('');

  if (analysis) {
    lines.push(`## 2. Executive Assessment`);
    lines.push(`- **Inferred Domain:** ${analysis.datasetDomain}`);
    lines.push(`- **Summary:** ${analysis.executiveSummary}`);
    lines.push(`- **Analytical Readiness:** ${analysis.analyticalReadiness}`);
    lines.push(`- **Dimensionality Assessment:** ${analysis.dimensionalityAssessment}`);
    lines.push('');
  }

  lines.push(`## 3. Column Statistical Summary`);
  lines.push(`| Column | Type | Missing % | Unique | Mean / Top Value | Std Dev | Min – Max |`);
  lines.push(`| --- | --- | ---: | ---: | --- | ---: | --- |`);
  for (const col of profile.columns) {
    const center = col.numericStats
      ? col.numericStats.mean.toLocaleString()
      : col.topCategories?.[0]?.value ?? '—';
    const std = col.numericStats ? col.numericStats.stdDev.toLocaleString() : '—';
    const range = col.numericStats
      ? `${col.numericStats.min.toLocaleString()} – ${col.numericStats.max.toLocaleString()}`
      : col.datetimeStats
      ? `${col.datetimeStats.earliest} – ${col.datetimeStats.latest}`
      : '—';
    lines.push(
      `| ${col.name} | ${col.inferredType} | ${col.missingPercentage}% | ${col.uniqueCount} | ${center} | ${std} | ${range} |`
    );
  }
  lines.push('');

  lines.push(`## 4. Detected Data Quality Issues (${profile.qualityIssues.length})`);
  if (profile.qualityIssues.length === 0) {
    lines.push(`No significant automated data quality anomalies detected.`);
  } else {
    for (const issue of profile.qualityIssues) {
      lines.push(`- **[${issue.severity.toUpperCase()}] ${issue.column} — ${issue.title}** (${issue.metricValue}): ${issue.detail} *Suggested action:* ${issue.suggestedPreprocessing}`);
    }
  }
  lines.push('');

  if (analysis) {
    lines.push(`## 5. Recommended Preprocessing Plan`);
    for (const step of analysis.preprocessingPlan) {
      lines.push(
        `${step.stepOrder}. **[${step.priority} Priority] ${step.technique}** (Columns: ${step.targetColumns.join(', ')}) — *Addresses:* ${step.issueAddressed}. ${step.rationale}`
      );
    }
    lines.push('');

    if (analysis.featureGovernance) {
      lines.push(`## 6. Feature Governance & Column Inclusion Policy`);
      lines.push(`- **Primary Target Variable:** \`${analysis.featureGovernance.primaryTargetVariable}\` — ${analysis.featureGovernance.targetRationale}`);
      lines.push(`- **Consistent Predictive Inputs:** ${analysis.featureGovernance.canonicalInputVariables.map((v) => `\`${v}\``).join(', ') || 'None'}`);
      lines.push(`- **Consistent Excluded Columns:** ${analysis.featureGovernance.excludedColumns.map((v) => `\`${v}\``).join(', ') || 'None'}`);
      lines.push('');
      lines.push(`| Column | Role | Classification | Rationale |`);
      lines.push(`| --- | --- | --- | --- |`);
      for (const d of analysis.featureGovernance.columnDecisions) {
        lines.push(`| \`${d.columnName}\` | ${d.role} | ${d.category} | ${d.rationale} |`);
      }
      lines.push('');
    }

    lines.push(`## 7. Business Objectives & Variable Framing`);
    for (const obj of analysis.businessObjectives) {
      lines.push(`### ${obj.title} (${obj.analyticalParadigm})`);
      lines.push(`- **Business Rationale:** ${obj.businessRationale}`);
      lines.push(`- **Target Variable:** \`${obj.candidateTargetVariable}\` — ${obj.targetRationale}`);
      lines.push(`- **Input Variables:** ${obj.candidateInputVariables.map((v) => `\`${v}\``).join(', ')}`);
      if (obj.excludedOrLeakageColumns.length > 0) {
        lines.push(`- **Excluded / Leakage Columns:** ${obj.excludedOrLeakageColumns.map((v) => `\`${v}\``).join(', ')}`);
      }
      lines.push(`- **Expected KPI Impact:** ${obj.expectedBusinessKpi}`);
      lines.push('');
    }

    lines.push(`## 8. Dynamically Ranked Machine Learning Algorithms`);
    for (const algo of analysis.recommendedAlgorithms) {
      lines.push(`### #${algo.rank}. ${algo.algorithmName} — ${algo.paradigm} (${algo.suitabilityTier}, Fit Score: ${algo.fitScore}/100)`);
      lines.push(`- **Suitability Explanation:** ${algo.suitabilityExplanation}`);
      lines.push(`- **Statistical Technique:** ${algo.statisticalTechnique}`);
      lines.push(`- **Target & Inputs:** Target = \`${algo.targetVariable}\` | Inputs = ${algo.inputVariables.map((v) => `\`${v}\``).join(', ')}`);
      lines.push(`- **Business Applications:** ${algo.businessApplications.join('; ')}`);
      lines.push(`- **Expected Outcomes:** ${algo.expectedOutcomes}`);
      lines.push(`- **Evaluation Metrics:** ${algo.evaluationMetrics.join(', ')}`);
      lines.push(`- **Preprocessing Requirements:** ${algo.preprocessingRequirements}`);
      lines.push(`- **Limitations & Risks:** ${algo.limitationsAndRisks.join('; ')}`);
      lines.push('');
    }

    if (analysis.strategicCaveats.length > 0) {
      lines.push(`## 9. Strategic & Governance Caveats`);
      for (const caveat of analysis.strategicCaveats) {
        lines.push(`- ${caveat}`);
      }
    }
  }

  return lines.join('\n');
}

export function generateHtmlReport(
  profile: DatasetProfile,
  analysis: GeminiAdvisorAnalysis | null
): string {
  const colRows = profile.columns
    .map((col) => {
      const center = col.numericStats
        ? col.numericStats.mean.toLocaleString()
        : col.topCategories?.[0]?.value ?? '—';
      const std = col.numericStats ? col.numericStats.stdDev.toLocaleString() : '—';
      const range = col.numericStats
        ? `${col.numericStats.min.toLocaleString()} – ${col.numericStats.max.toLocaleString()}`
        : col.datetimeStats
        ? `${col.datetimeStats.earliest} – ${col.datetimeStats.latest}`
        : '—';
      return `<tr>
        <td><strong>${escapeHtml(col.name)}</strong></td>
        <td>${escapeHtml(col.inferredType)}</td>
        <td style="text-align:right">${col.missingPercentage}%</td>
        <td style="text-align:right">${col.uniqueCount}</td>
        <td>${escapeHtml(String(center))}</td>
        <td style="text-align:right">${escapeHtml(String(std))}</td>
        <td>${escapeHtml(String(range))}</td>
      </tr>`;
    })
    .join('');

  const issueRows = profile.qualityIssues
    .map(
      (i) => `<tr>
        <td><strong>${escapeHtml(i.severity.toUpperCase())}</strong></td>
        <td>${escapeHtml(i.column)}</td>
        <td>${escapeHtml(i.title)} (${escapeHtml(i.metricValue)})</td>
        <td>${escapeHtml(i.suggestedPreprocessing)}</td>
      </tr>`
    )
    .join('');

  const governanceHtml =
    analysis && analysis.featureGovernance
      ? `<h2>Feature Governance &amp; Column Inclusion Policy</h2>
         <p><strong>Primary Target Variable:</strong> <code>${escapeHtml(analysis.featureGovernance.primaryTargetVariable)}</code> — ${escapeHtml(analysis.featureGovernance.targetRationale)}</p>
         <p><strong>Consistent Excluded Columns:</strong> ${analysis.featureGovernance.excludedColumns.length > 0 ? analysis.featureGovernance.excludedColumns.map((v) => `<code>${escapeHtml(v)}</code>`).join(', ') : 'None'}</p>
         <table>
           <thead><tr><th>Column</th><th>Role</th><th>Classification</th><th>Rationale</th></tr></thead>
           <tbody>${analysis.featureGovernance.columnDecisions
             .map(
               (d) =>
                 `<tr><td><code>${escapeHtml(d.columnName)}</code></td><td><strong>${escapeHtml(d.role)}</strong></td><td>${escapeHtml(d.category)}</td><td>${escapeHtml(d.rationale)}</td></tr>`
             )
             .join('')}</tbody>
         </table>`
      : '';

  const algoHtml = analysis
    ? analysis.recommendedAlgorithms
        .map(
          (a) => `<div class="card">
            <div class="algo-header">
              <h3>#${a.rank}. ${escapeHtml(a.algorithmName)}</h3>
              <span class="meta">${escapeHtml(a.paradigm)} · ${escapeHtml(a.suitabilityTier)} · Fit ${a.fitScore}/100</span>
            </div>
            <p><strong>Why It Fits This Dataset:</strong> ${escapeHtml(a.suitabilityExplanation)}</p>
            <p><strong>Statistical Technique:</strong> ${escapeHtml(a.statisticalTechnique)}</p>
            <p><strong>Target &amp; Input Mapping:</strong> Target = <code>${escapeHtml(a.targetVariable)}</code> | Inputs = ${a.inputVariables.map((v) => `<code>${escapeHtml(v)}</code>`).join(', ')}</p>
            <p><strong>Business Applications:</strong> ${a.businessApplications.map(escapeHtml).join('; ')}</p>
            <p><strong>Expected Outcomes &amp; Metrics:</strong> ${escapeHtml(a.expectedOutcomes)} (${a.evaluationMetrics.map(escapeHtml).join(', ')})</p>
            <p><strong>Limitations &amp; Risks:</strong> ${a.limitationsAndRisks.map(escapeHtml).join('; ')}</p>
          </div>`
        )
        .join('')
    : '<p>AI advisory synthesis was not yet run when this report was exported.</p>';

  const objectivesHtml = analysis
    ? analysis.businessObjectives
        .map(
          (o) => `<div class="card">
            <h3>${escapeHtml(o.title)} <span class="meta">(${escapeHtml(o.analyticalParadigm)})</span></h3>
            <p>${escapeHtml(o.businessRationale)}</p>
            <p><strong>Target Variable:</strong> <code>${escapeHtml(o.candidateTargetVariable)}</code> — ${escapeHtml(o.targetRationale)}</p>
            <p><strong>Input Variables:</strong> ${o.candidateInputVariables.map((v) => `<code>${escapeHtml(v)}</code>`).join(', ')}</p>
            <p><strong>Excluded / Leakage Columns:</strong> ${o.excludedOrLeakageColumns.length > 0 ? o.excludedOrLeakageColumns.map((v) => `<code>${escapeHtml(v)}</code>`).join(', ') : 'None'}</p>
            <p><strong>Expected Business KPI:</strong> ${escapeHtml(o.expectedBusinessKpi)}</p>
          </div>`
        )
        .join('')
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Analytics Advisory Report — ${escapeHtml(profile.fileName)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #ffffff; max-width: 1024px; margin: 40px auto; padding: 0 24px; line-height: 1.55; }
  h1 { color: #1e3a8a; font-size: 26px; margin-bottom: 4px; }
  h2 { color: #1d4ed8; font-size: 18px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin-top: 32px; }
  h3 { margin: 0 0 8px 0; font-size: 16px; color: #0f172a; }
  .subtitle { color: #475569; font-size: 14px; margin-bottom: 24px; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 16px 0 24px; }
  .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px 16px; background: #f8fafc; }
  .kpi-label { font-size: 12px; color: #64748b; }
  .kpi-val { font-size: 22px; font-weight: 700; color: #0f172a; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13px; }
  th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
  th { background: #f1f5f9; font-weight: 600; color: #334155; }
  .card { border: 1px solid #cbd5e1; border-radius: 6px; padding: 16px; margin-bottom: 14px; background: #ffffff; }
  .algo-header { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px; }
  .meta { font-size: 12px; color: #1d4ed8; font-weight: 600; }
  code { background: #f1f5f9; padding: 1px 5px; border-radius: 3px; font-size: 12px; }
</style>
</head>
<body>
  <h1>AI-Powered Data Analytics Advisor Report</h1>
  <div class="subtitle">Dataset: <strong>${escapeHtml(profile.fileName)}</strong>${profile.sheetName ? ` · Sheet: ${escapeHtml(profile.sheetName)}` : ''} · Exported: ${escapeHtml(new Date().toLocaleString())}</div>

  <div class="kpi-grid">
    <div class="kpi"><div class="kpi-label">Total Rows</div><div class="kpi-val">${profile.rowCount.toLocaleString()}</div></div>
    <div class="kpi"><div class="kpi-label">Total Columns</div><div class="kpi-val">${profile.columnCount}</div></div>
    <div class="kpi"><div class="kpi-label">Completeness</div><div class="kpi-val">${profile.completenessPercentage}%</div></div>
    <div class="kpi"><div class="kpi-label">Duplicate Rows</div><div class="kpi-val">${profile.duplicateRowCount.toLocaleString()}</div></div>
  </div>

  ${
    analysis
      ? `<h2>Executive Assessment (${escapeHtml(analysis.datasetDomain)})</h2>
         <p>${escapeHtml(analysis.executiveSummary)}</p>
         <p><strong>Analytical Readiness:</strong> ${escapeHtml(analysis.analyticalReadiness)}</p>
         <p><strong>Dimensionality Assessment:</strong> ${escapeHtml(analysis.dimensionalityAssessment)}</p>`
      : ''
  }

  <h2>Column Statistical Profile</h2>
  <table>
    <thead><tr><th>Column</th><th>Inferred Type</th><th style="text-align:right">Missing %</th><th style="text-align:right">Unique</th><th>Mean / Top Value</th><th style="text-align:right">Std Dev</th><th>Range</th></tr></thead>
    <tbody>${colRows}</tbody>
  </table>

  <h2>Detected Data Quality Issues</h2>
  ${
    profile.qualityIssues.length === 0
      ? '<p>No major automated data quality issues flagged.</p>'
      : `<table><thead><tr><th>Severity</th><th>Column</th><th>Finding</th><th>Suggested Preprocessing</th></tr></thead><tbody>${issueRows}</tbody></table>`
  }

  ${governanceHtml}
  ${analysis ? `<h2>Business Objectives &amp; Variable Framing</h2>${objectivesHtml}` : ''}

  <h2>Dynamically Ranked Machine Learning Algorithms</h2>
  ${algoHtml}
</body>
</html>`;
}

export function triggerFileDownload(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
