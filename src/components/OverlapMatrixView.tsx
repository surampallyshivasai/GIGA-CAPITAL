import React, { useMemo, useState } from 'react';
import { BarChart2, Grid2x2 } from 'lucide-react';
import type { MutualFund, OverlapCell, PortfolioAnalytics } from '../types/portfolio';

interface OverlapMatrixViewProps {
  funds: MutualFund[];
  analytics: PortfolioAnalytics;
  onToggleFund: (fundId: string) => void;
}

function getCellColorClass(pct: number, isDiag: boolean): string {
  if (isDiag) return 'bg-white/[0.03] text-slate-500 border-white/[0.05]';
  if (pct >= 45) return 'bg-amber-500/20 text-amber-300 border-amber-500/35 font-semibold';
  if (pct >= 25) return 'bg-teal-500/25 text-teal-200 border-teal-400/35 font-medium';
  if (pct >= 12) return 'bg-teal-500/10 text-teal-300 border-teal-500/20';
  return 'bg-[#0D1118] text-slate-400 border-white/[0.06]';
}

export const OverlapMatrixView: React.FC<OverlapMatrixViewProps> = ({
  funds,
  analytics,
  onToggleFund,
}) => {
  const [viewMode, setViewMode] = useState<'matrix' | 'bars'>('matrix');
  const [hoverPair, setHoverPair] = useState<{ i: number; j: number } | null>(null);

  const topPairs = useMemo(() => {
    const pairs: (OverlapCell & { i: number; j: number })[] = [];
    for (let i = 0; i < funds.length; i++) {
      for (let j = i + 1; j < funds.length; j++) {
        pairs.push({ ...analytics.overlapMatrix[i][j], i, j });
      }
    }
    return pairs.sort((a, b) => b.overlapPct - a.overlapPct);
  }, [funds.length, analytics.overlapMatrix]);

  const [selectedPair, setSelectedPair] = useState<{ i: number; j: number }>(() => {
    let bestI = 0;
    let bestJ = 1;
    let bestVal = -1;
    for (let i = 0; i < funds.length; i++) {
      for (let j = i + 1; j < funds.length; j++) {
        const val = analytics.overlapMatrix[i][j]?.overlapPct ?? 0;
        if (val > bestVal) {
          bestVal = val;
          bestI = i;
          bestJ = j;
        }
      }
    }
    return { i: bestI, j: bestJ };
  });

  const activeCell: OverlapCell | undefined =
    analytics.overlapMatrix[selectedPair.i]?.[selectedPair.j];
  const fundA = funds[selectedPair.i];
  const fundB = funds[selectedPair.j];

  const hoveredCell: OverlapCell | undefined =
    hoverPair && hoverPair.i !== hoverPair.j
      ? analytics.overlapMatrix[hoverPair.i]?.[hoverPair.j]
      : undefined;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive Matrix or Ranked Overlap Bar Chart */}
        <section className="xl:col-span-7 bg-[#11151D] border border-white/[0.08] rounded-xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-white/[0.07]">
            <div>
              <h2 className="text-base font-semibold text-white">
                10 × 10 Pairwise Fund Overlap Matrix
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {hoveredCell
                  ? `${hoveredCell.fundACode} × ${hoveredCell.fundBCode}: ${hoveredCell.overlapPct.toFixed(
                      1
                    )}% overlap (${hoveredCell.sharedStocks.length} shared stocks)`
                  : 'Hover for crosshair preview or click any cell to inspect stock-level overlap'}
              </p>
            </div>
            <div className="flex items-center gap-3 self-start sm:self-auto">
              <span className="text-xs text-slate-300 font-mono tabular-nums whitespace-nowrap">
                Avg: <strong className="text-white">{analytics.avgPairwiseOverlapPct.toFixed(1)}%</strong>
              </span>
              <div className="flex items-center p-0.5 bg-[#090B10] border border-white/[0.07] rounded-md">
                <button
                  type="button"
                  onClick={() => setViewMode('matrix')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    viewMode === 'matrix'
                      ? 'bg-white/[0.12] text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Grid2x2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Matrix
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('bars')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    viewMode === 'bars'
                      ? 'bg-white/[0.12] text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <BarChart2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Ranked Bars
                </button>
              </div>
            </div>
          </div>

          {viewMode === 'matrix' ? (
            <div className="mt-4 overflow-x-auto" onMouseLeave={() => setHoverPair(null)}>
              <table className="w-full border-collapse text-[11px] font-mono tabular-nums">
                <thead>
                  <tr>
                    <th className="p-1.5 text-left text-slate-400 font-sans font-medium">Fund</th>
                    {funds.map((f, j) => {
                      const colHighlight = hoverPair?.j === j;
                      return (
                        <th
                          key={f.id}
                          className={`p-1.5 text-center font-medium transition-colors ${
                            colHighlight
                              ? 'text-teal-300'
                              : f.active
                              ? 'text-slate-300'
                              : 'text-slate-600'
                          }`}
                          title={f.name}
                        >
                          {f.code}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {funds.map((rowFund, i) => {
                    const rowHighlight = hoverPair?.i === i;
                    return (
                      <tr key={rowFund.id}>
                        <td
                          className={`p-1.5 pr-2 font-medium whitespace-nowrap transition-colors ${
                            rowHighlight
                              ? 'text-teal-300'
                              : rowFund.active
                              ? 'text-slate-200'
                              : 'text-slate-600'
                          }`}
                          title={rowFund.name}
                        >
                          {rowFund.code}
                        </td>
                        {funds.map((colFund, j) => {
                          const cell = analytics.overlapMatrix[i][j];
                          const isDiag = i === j;
                          const isSelected =
                            (selectedPair.i === i && selectedPair.j === j) ||
                            (selectedPair.i === j && selectedPair.j === i);
                          const isCrosshair =
                            !isDiag &&
                            hoverPair !== null &&
                            (hoverPair.i === i || hoverPair.j === j);
                          const dimmed = !rowFund.active || !colFund.active;

                          return (
                            <td key={colFund.id} className="p-0.5">
                              <button
                                type="button"
                                disabled={isDiag}
                                onMouseEnter={() => setHoverPair({ i, j })}
                                onClick={() => setSelectedPair({ i, j })}
                                title={
                                  isDiag
                                    ? rowFund.name
                                    : `${rowFund.code} vs ${colFund.code}: ${cell.overlapPct.toFixed(
                                        1
                                      )}% overlap`
                                }
                                className={`w-full h-9 rounded border text-center transition-all ${getCellColorClass(
                                  cell.overlapPct,
                                  isDiag
                                )} ${
                                  isSelected && !isDiag
                                    ? 'ring-2 ring-white border-white scale-[1.03]'
                                    : isCrosshair
                                    ? 'border-white/35 brightness-125'
                                    : ''
                                } ${dimmed && !isDiag ? 'opacity-30' : ''}`}
                              >
                                {isDiag ? '—' : `${cell.overlapPct.toFixed(0)}%`}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-4 space-y-2 max-h-[430px] overflow-y-auto pr-1">
              {topPairs.slice(0, 18).map((pair) => {
                const isSelected =
                  (selectedPair.i === pair.i && selectedPair.j === pair.j) ||
                  (selectedPair.i === pair.j && selectedPair.j === pair.i);
                const barColor =
                  pair.overlapPct >= 45
                    ? 'bg-amber-400'
                    : pair.overlapPct >= 25
                    ? 'bg-teal-400'
                    : 'bg-sky-400';
                return (
                  <button
                    key={`${pair.fundAId}-${pair.fundBId}`}
                    type="button"
                    onClick={() => setSelectedPair({ i: pair.i, j: pair.j })}
                    className={`w-full text-left flex items-center gap-3 px-2.5 py-1.5 rounded-lg transition-colors ${
                      isSelected ? 'bg-white/[0.07]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <span className="w-28 font-mono text-xs font-medium text-slate-100 shrink-0">
                      {pair.fundACode} × {pair.fundBCode}
                    </span>
                    <div className="flex-1 h-2.5 bg-white/[0.05] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${Math.min(100, pair.overlapPct * 1.4)}%` }}
                      />
                    </div>
                    <span className="w-20 text-right font-mono text-[11px] text-slate-400 shrink-0">
                      {pair.sharedStocks.length} stocks
                    </span>
                    <span className="w-14 text-right font-mono tabular-nums text-xs font-semibold text-white shrink-0">
                      {pair.overlapPct.toFixed(1)}%
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Legend */}
          <div className="mt-4 pt-3 border-t border-white/[0.07] flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs border border-white/[0.08] bg-[#0D1118] inline-block" />
              Low (&lt;12%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs border border-teal-500/30 bg-teal-500/15 inline-block" />
              Moderate (12–24%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs border border-teal-400/40 bg-teal-500/30 inline-block" />
              Elevated (25–44%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs border border-amber-500/40 bg-amber-500/25 inline-block" />
              High Redundancy (45%+)
            </span>
          </div>
        </section>

        {/* Right: Pairwise Stock Comparison Inspector + Highest Redundancy Pairs */}
        <div className="xl:col-span-5 space-y-6">
          {activeCell && fundA && fundB && (
            <section className="bg-[#11151D] border border-white/[0.08] rounded-xl p-5">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/[0.07]">
                <div>
                  <div className="text-xs text-slate-400">Pairwise Overlap Inspector</div>
                  <h3 className="text-base font-semibold text-white mt-0.5">
                    {fundA.code} × {fundB.code}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {fundA.name} vs {fundB.name}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-2xl font-semibold font-mono tabular-nums text-white">
                    {activeCell.overlapPct.toFixed(1)}%
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {activeCell.sharedStocks.length} shared stocks
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 pb-3 border-b border-white/[0.07] text-xs">
                <span className="text-slate-300">Test portfolio without {fundB.code}:</span>
                <button
                  type="button"
                  onClick={() => onToggleFund(fundB.id)}
                  className={`px-2.5 py-1 rounded border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    fundB.active
                      ? 'bg-white/[0.04] border-white/[0.12] text-slate-200 hover:bg-white/[0.09]'
                      : 'bg-teal-400 border-teal-400 text-slate-950 font-semibold hover:bg-teal-300'
                  }`}
                >
                  {fundB.active ? `Exclude ${fundB.code}` : `Re-include ${fundB.code}`}
                </button>
              </div>

              {activeCell.sharedStocks.length === 0 ? (
                <p className="py-6 text-xs text-slate-400 text-center">
                  Zero overlapping equity positions between these two funds.
                </p>
              ) : (
                <div className="mt-2 max-h-72 overflow-y-auto divide-y divide-white/[0.06]">
                  {activeCell.sharedStocks.map((st) => {
                    const maxW = Math.max(1, st.weightAPct, st.weightBPct);
                    return (
                      <div key={st.ticker} className="py-2.5 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-medium text-slate-100 truncate">{st.name}</div>
                            <div className="text-slate-400 font-mono text-[11px]">
                              {st.displaySymbol} · {st.sector}
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div className="text-teal-300 font-medium">
                              {st.minWeightPct.toFixed(2)}% min
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {st.weightAPct.toFixed(1)}% / {st.weightBPct.toFixed(1)}%
                            </div>
                          </div>
                        </div>
                        {/* Dual-Fund Weight Comparison Bars */}
                        <div className="grid grid-cols-2 gap-2">
                          <div className="h-1 bg-white/[0.05] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-teal-400 rounded-full"
                              style={{ width: `${(st.weightAPct / maxW) * 100}%` }}
                            />
                          </div>
                          <div className="h-1 bg-white/[0.05] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-sky-400 rounded-full"
                              style={{ width: `${(st.weightBPct / maxW) * 100}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Top 5 Highest Overlap Pairs */}
          <section className="bg-[#11151D] border border-white/[0.08] rounded-xl p-5">
            <h3 className="text-sm font-semibold text-white pb-2 border-b border-white/[0.07]">
              Highest Redundancy Fund Pairs
            </h3>
            <div className="divide-y divide-white/[0.06] mt-1">
              {topPairs.slice(0, 5).map((pair) => (
                <button
                  key={`${pair.fundAId}-${pair.fundBId}`}
                  type="button"
                  onClick={() => setSelectedPair({ i: pair.i, j: pair.j })}
                  className="w-full py-2.5 flex items-center justify-between text-xs text-left hover:bg-white/[0.04] px-1.5 rounded transition-colors"
                >
                  <div>
                    <span className="font-mono font-semibold text-slate-100">
                      {pair.fundACode} × {pair.fundBCode}
                    </span>
                    <span className="text-slate-400 ml-2">
                      {pair.sharedStocks.length} common equities
                    </span>
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-amber-300">
                    {pair.overlapPct.toFixed(1)}%
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
