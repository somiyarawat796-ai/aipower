import React, { useState } from 'react';
import {
  Upload,
  Table2,
  ShieldAlert,
  BarChart3,
  BrainCircuit,
  FileDown,
  Menu,
  X,
  ArrowRight,
} from 'lucide-react';
import type { DatasetProfile, GeminiAdvisorAnalysis } from './types/analytics';
import {
  buildGeminiPayload,
  parseUploadedFile,
  profileParsedDataset,
} from './utils/dataProfiler';
import { UploadView } from './components/UploadView';
import { DataProfilingView } from './components/DataProfilingView';
import { QualityAndPrepView } from './components/QualityAndPrepView';
import { VisualExplorerView } from './components/VisualExplorerView';
import { MlAdvisorView } from './components/MlAdvisorView';
import { ExportReportView } from './components/ExportReportView';

type NavSection = 'overview' | 'profiling' | 'quality' | 'visuals' | 'advisor' | 'export';

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Upload & Overview', icon: Upload },
  { id: 'profiling', label: 'Data Profiling', icon: Table2 },
  { id: 'quality', label: 'Quality & Prep', icon: ShieldAlert },
  { id: 'visuals', label: 'Visual Explorer', icon: BarChart3 },
  { id: 'advisor', label: 'ML Advisor', icon: BrainCircuit },
  { id: 'export', label: 'Export Report', icon: FileDown },
];

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [currentFile, setCurrentFile] = useState<File | null>(null);
  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [analysis, setAnalysis] = useState<GeminiAdvisorAnalysis | null>(null);
  const [businessContext, setBusinessContext] = useState('');

  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const handleFileSelected = async (file: File, requestedSheet?: string) => {
    setIsParsing(true);
    setParseError(null);
    setAnalysisError(null);
    try {
      const parsed = await parseUploadedFile(file, requestedSheet);
      const profiled = profileParsedDataset(parsed);
      setCurrentFile(file);
      setProfile(profiled);
      setAnalysis(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to parse uploaded file.';
      setParseError(message);
    } finally {
      setIsParsing(false);
    }
  };

  const handleSheetChange = async (sheetName: string) => {
    if (!currentFile) return;
    await handleFileSelected(currentFile, sheetName);
  };

  const handleRunAnalysis = async () => {
    if (!profile) return;
    setIsAnalyzing(true);
    setAnalysisError(null);
    setActiveNav('advisor');

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileSummary: buildGeminiPayload(profile),
          businessContext,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || `Analysis request failed with status ${response.status}.`);
      }

      setAnalysis(data as GeminiAdvisorAnalysis);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach analytics advisory service.';
      setAnalysisError(message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeNav)?.label ?? 'Overview';

  const renderMainContent = () => {
    if (!profile && activeNav !== 'overview') {
      return (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
          <h2 className="text-base font-semibold text-slate-900">No Dataset Uploaded Yet</h2>
          <p className="text-xs text-slate-600 mt-1.5 max-w-md mx-auto">
            Upload a CSV or Excel dataset first to unlock automated profiling, quality diagnostics, visual charts, and dynamic ML recommendations.
          </p>
          <button
            type="button"
            onClick={() => setActiveNav('overview')}
            className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md inline-flex items-center gap-2"
          >
            Go to Upload &amp; Overview
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      );
    }

    switch (activeNav) {
      case 'overview':
        return (
          <UploadView
            profile={profile}
            businessContext={businessContext}
            onBusinessContextChange={setBusinessContext}
            onFileSelected={(file) => handleFileSelected(file)}
            onSheetChange={handleSheetChange}
            onRunAnalysis={() => void handleRunAnalysis()}
            isParsing={isParsing}
            isAnalyzing={isAnalyzing}
            parseError={parseError}
            onNavigate={(tab) => setActiveNav(tab)}
          />
        );
      case 'profiling':
        return profile ? <DataProfilingView profile={profile} /> : null;
      case 'quality':
        return profile ? (
          <QualityAndPrepView
            profile={profile}
            analysis={analysis}
            isAnalyzing={isAnalyzing}
            onRunAnalysis={() => void handleRunAnalysis()}
          />
        ) : null;
      case 'visuals':
        return profile ? <VisualExplorerView profile={profile} /> : null;
      case 'advisor':
        return profile ? (
          <MlAdvisorView
            profile={profile}
            analysis={analysis}
            businessContext={businessContext}
            onBusinessContextChange={setBusinessContext}
            onRunAnalysis={() => void handleRunAnalysis()}
            isAnalyzing={isAnalyzing}
            analysisError={analysisError}
          />
        ) : null;
      case 'export':
        return profile ? <ExportReportView profile={profile} analysis={analysis} /> : null;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center">
          <span className="text-base font-bold tracking-tight text-slate-900 font-display whitespace-nowrap">
            Analytics Advisor
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            const isDisabled = !profile && item.id !== 'overview';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav(item.id);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-50 text-blue-700 font-semibold'
                    : isDisabled
                    ? 'text-slate-400 hover:text-slate-600 hover:bg-slate-50'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {profile && (
          <div className="p-4 border-t border-slate-200 bg-slate-50/70 text-xs">
            <div className="text-slate-500">Active Dataset</div>
            <div className="font-semibold text-slate-900 truncate mt-0.5" title={profile.fileName}>
              {profile.fileName}
            </div>
            <div className="font-mono tabular-nums text-slate-600 mt-1">
              {profile.rowCount.toLocaleString()} rows · {profile.columnCount} cols
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('overview')}
              className="mt-3 w-full py-1.5 px-3 text-xs font-medium text-blue-700 bg-white border border-slate-300 hover:border-blue-500 rounded-md transition-colors whitespace-nowrap"
            >
              Change Dataset
            </button>
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-white border-r border-slate-200 flex flex-col z-50">
            <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-base font-bold tracking-tight text-slate-900 font-display whitespace-nowrap">
                Analytics Advisor
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
                aria-label="Close navigation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium whitespace-nowrap ${
                      isActive ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-semibold text-slate-900 whitespace-nowrap shrink-0 lg:hidden">
                Analytics Advisor
              </span>
              <span className="text-slate-300 lg:hidden" aria-hidden="true">/</span>
              <span className="text-slate-500 whitespace-nowrap hidden sm:inline">
                {profile ? profile.fileName : 'Workspace'}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 truncate">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {profile && (
              <button
                type="button"
                onClick={() => setActiveNav('export')}
                className="hidden sm:inline-flex px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap shrink-0"
              >
                Export Report
              </button>
            )}
            <button
              type="button"
              disabled={!profile || isAnalyzing}
              onClick={() => {
                if (!profile) setActiveNav('overview');
                else void handleRunAnalysis();
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {isAnalyzing ? 'Analyzing...' : profile ? 'Run AI Advisor' : 'Upload Dataset'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
          {renderMainContent()}
        </main>
      </div>
    </div>
  );
}
