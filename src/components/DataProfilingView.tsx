import React, { useMemo, useState } from 'react';
import { Search, ChevronLeft, ChevronRight, ArrowUpDown } from 'lucide-react';
import type { ColumnProfile, DatasetProfile, InferredColumnType } from '../types/analytics';

const TYPE_DISPLAY: Record<InferredColumnType, string> = {
  numeric_continuous: 'Numeric (Cont.)',
  numeric_discrete: 'Numeric (Int)',
  categorical: 'Categorical',
  boolean: 'Boolean',
  datetime: 'Datetime',
  identifier: 'Identifier',
  text: 'Text',
};

export const DataProfilingView: React.FC<{ profile: DatasetProfile }> = ({ profile }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [sortField, setSortField] = useState<'index' | 'missing' | 'unique'>('index');
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedCol, setSelectedCol] = useState<ColumnProfile | null>(profile.columns[0] ?? null);

  // Raw data preview pagination & search
  const [rowSearch, setRowSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const filteredColumns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = profile.columns.filter((c) => {
      const matchesSearch = !q || c.name.toLowerCase().includes(q);
      const matchesType =
        typeFilter === 'all' ||
        (typeFilter === 'numeric' && (c.inferredType === 'numeric_continuous' || c.inferredType === 'numeric_discrete')) ||
        c.inferredType === typeFilter;
      return matchesSearch && matchesType;
    });

    list.sort((a, b) => {
      let diff = 0;
      if (sortField === 'index') diff = a.originalIndex - b.originalIndex;
      else if (sortField === 'missing') diff = a.missingPercentage - b.missingPercentage;
      else if (sortField === 'unique') diff = a.uniqueCount - b.uniqueCount;
      return sortAsc ? diff : -diff;
    });
    return list;
  }, [profile.columns, searchQuery, typeFilter, sortField, sortAsc]);

  const filteredPreviewRows = useMemo(() => {
    const q = rowSearch.trim().toLowerCase();
    if (!q) return profile.previewRows;
    return profile.previewRows.filter((row) =>
      Object.values(row).some((v) => v.toLowerCase().includes(q))
    );
  }, [profile.previewRows, rowSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredPreviewRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = filteredPreviewRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (field: 'index' | 'missing' | 'unique') => {
    if (sortField === field) setSortAsc(!sortAsc);
    else {
      setSortField(field);
      setSortAsc(field === 'index');
    }
  };

  return (
    <div className="space-y-6">
      {/* Column Profiling Grid */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Column Statistical Summary</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {profile.columnCount} columns profiled across {profile.rowCount.toLocaleString()} observations
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter columns..."
                className="text-xs pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
              {[
                { id: 'all', label: 'All' },
                { id: 'numeric', label: 'Numeric' },
                { id: 'categorical', label: 'Categorical' },
                { id: 'datetime', label: 'Datetime' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTypeFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap ${
                    typeFilter === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-semibold">
                  <button type="button" onClick={() => toggleSort('index')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Column Name <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 font-semibold">Inferred Type</th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort('missing')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Missing % <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort('unique')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Unique <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 font-semibold text-right">Mean / Mode</th>
                <th className="py-2.5 px-4 font-semibold text-right">Std Dev</th>
                <th className="py-2.5 px-4 font-semibold">Min – Max / Span</th>
                <th className="py-2.5 px-4 font-semibold">Flags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredColumns.map((col) => {
                const isSelected = selectedCol?.name === col.name;
                const centerVal = col.numericStats
                  ? col.numericStats.mean.toLocaleString()
                  : col.topCategories?.[0]?.value ?? '—';
                const stdVal = col.numericStats ? col.numericStats.stdDev.toLocaleString() : '—';
                const rangeVal = col.numericStats
                  ? `${col.numericStats.min.toLocaleString()} – ${col.numericStats.max.toLocaleString()}`
                  : col.datetimeStats
                  ? `${col.datetimeStats.earliest} to ${col.datetimeStats.latest}`
                  : '—';

                return (
                  <tr
                    key={col.name}
                    onClick={() => setSelectedCol(col)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-4 font-medium text-slate-900">{col.name}</td>
                    <td className="py-2.5 px-4 text-slate-600">{TYPE_DISPLAY[col.inferredType]}</td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                        col.missingPercentage >= 20
                          ? 'text-red-700 font-semibold'
                          : col.missingPercentage > 0
                          ? 'text-amber-700'
                          : 'text-slate-600'
                      }`}
                    >
                      {col.missingPercentage}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {col.uniqueCount.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 max-w-[140px] truncate">
                      {centerVal}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {stdVal}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {rangeVal}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500">
                      {col.qualityFlags.length > 0 ? col.qualityFlags.join(' · ') : 'Clean'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Selected column inspection strip */}
        {selectedCol && (
          <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-slate-900">Selected: {selectedCol.name}</span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="text-slate-600">
                Sample values:{' '}
                <span className="font-mono text-slate-800">
                  {selectedCol.sampleValues.length > 0 ? selectedCol.sampleValues.join(', ') : 'None'}
                </span>
              </span>
            </div>
            {selectedCol.numericStats && (
              <div className="font-mono tabular-nums text-slate-600">
                IQR: {selectedCol.numericStats.iqr} · Skew: {selectedCol.numericStats.skewness} · Outliers: {selectedCol.numericStats.outlierCount}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Raw Data Preview Table */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Dataset Sample Preview</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing first {profile.previewRows.length.toLocaleString()} of {profile.rowCount.toLocaleString()} uploaded rows
            </p>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={rowSearch}
              onChange={(e) => {
                setRowSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search preview rows..."
              className="text-xs pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-3 font-mono text-slate-400 w-12">#</th>
                {profile.columns.map((c) => (
                  <th key={c.name} className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    {c.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={profile.columns.length + 1} className="py-8 text-center text-slate-500">
                    No preview rows match your search filter.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row, idx) => {
                  const rowNum = (safePage - 1) * pageSize + idx + 1;
                  return (
                    <tr key={rowNum} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-400">{rowNum}</td>
                      {profile.columns.map((c) => {
                        const val = row[c.name];
                        const isNum =
                          c.inferredType === 'numeric_continuous' || c.inferredType === 'numeric_discrete';
                        return (
                          <td
                            key={c.name}
                            className={`py-2 px-3 max-w-[220px] truncate ${
                              isNum ? 'font-mono tabular-nums' : ''
                            } ${val === '' ? 'text-slate-400 italic' : 'text-slate-800'}`}
                            title={val}
                          >
                            {val === '' ? 'null' : val}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span className="font-mono tabular-nums">
            Page {safePage} of {totalPages} ({filteredPreviewRows.length} matching rows)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
