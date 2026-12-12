import React from 'react';
import { Download, FileText, FileCode, Printer } from 'lucide-react';
import type { DatasetProfile, GeminiAdvisorAnalysis } from '../types/analytics';
import {
  generateHtmlReport,
  generateMarkdownReport,
  triggerFileDownload,
} from '../utils/reportGenerator';

interface ExportReportViewProps {
  profile: DatasetProfile;
  analysis: GeminiAdvisorAnalysis | null;
}

export const ExportReportView: React.FC<ExportReportViewProps> = ({ profile, analysis }) => {
  const baseName = profile.fileName.replace(/\.[^.]+$/, '') || 'dataset';

  const handleDownloadHtml = () => {
    const html = generateHtmlReport(profile, analysis);
    triggerFileDownload(html, `${baseName}_analytics_report.html`, 'text/html;charset=utf-8');
  };

  const handleDownloadMarkdown = () => {
    const md = generateMarkdownReport(profile, analysis);
    triggerFileDownload(md, `${baseName}_analytics_report.md`, 'text/markdown;charset=utf-8');
  };

  const handleDownloadJson = () => {
    const { records: _omitted, ...profileSummary } = profile;
    const payload = {
      exportedAt: new Date().toISOString(),
      datasetProfile: profileSummary,
      aiAdvisory: analysis,
    };
    triggerFileDownload(
      JSON.stringify(payload, null, 2),
      `${baseName}_analytics_report.json`,
      'application/json;charset=utf-8'
    );
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="pb-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Downloadable Analysis Reports</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Export complete statistical profiling, quality diagnostics, business objectives, and ML recommendations for{' '}
            <span className="font-mono text-slate-700">{profile.fileName}</span>
          </p>
        </div>

        {!analysis && (
          <div className="mt-4 p-3.5 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900">
            Note: Gemini ML recommendations have not been generated yet for this dataset. Reports exported now will
            include full statistical profiling and quality diagnostics only. Run the ML Advisor first to include
            algorithm rankings and business objectives.
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="text-left p-4 border border-slate-200 hover:border-blue-500 rounded-lg bg-slate-50/50 hover:bg-blue-50/30 transition-colors"
          >
            <div className="flex items-center gap-2 text-blue-700 font-semibold text-xs">
              <Download className="w-4 h-4" />
              Executive HTML Report
            </div>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Formatted, standalone HTML document ready for MBA presentation or browser PDF printing.
            </p>
          </button>

          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="text-left p-4 border border-slate-200 hover:border-blue-500 rounded-lg bg-slate-50/50 hover:bg-blue-50/30 transition-colors"
          >
            <div className="flex items-center gap-2 text-blue-700 font-semibold text-xs">
              <FileText className="w-4 h-4" />
              Markdown Report (.md)
            </div>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Structured Markdown with summary tables, preprocessing steps, and algorithm trade-offs.
            </p>
          </button>

          <button
            type="button"
            onClick={handleDownloadJson}
            className="text-left p-4 border border-slate-200 hover:border-blue-500 rounded-lg bg-slate-50/50 hover:bg-blue-50/30 transition-colors"
          >
            <div className="flex items-center gap-2 text-blue-700 font-semibold text-xs">
              <FileCode className="w-4 h-4" />
              Structured JSON (.json)
            </div>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Machine-readable dataset profile, correlation matrix, and Gemini recommendations payload.
            </p>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="text-left p-4 border border-slate-200 hover:border-blue-500 rounded-lg bg-slate-50/50 hover:bg-blue-50/30 transition-colors"
          >
            <div className="flex items-center gap-2 text-blue-700 font-semibold text-xs">
              <Printer className="w-4 h-4" />
              Print / Save as PDF
            </div>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Print the current view directly using browser print-to-PDF layout styles.
            </p>
          </button>
        </div>
      </div>

      {/* Live Markdown Preview */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Report Content Preview</h3>
          <span className="text-xs font-mono text-slate-500">{baseName}_analytics_report.md</span>
        </div>
        <pre className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-md text-xs font-mono text-slate-800 overflow-x-auto max-h-[520px] whitespace-pre-wrap leading-relaxed">
          {generateMarkdownReport(profile, analysis)}
        </pre>
      </div>
    </div>
  );
};
