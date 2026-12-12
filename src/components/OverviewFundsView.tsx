import React, { useMemo, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { LivePortfolioConfig, MutualFund, PortfolioAnalytics } from '../types/portfolio';
import { formatPct } from '../utils/formatters';

interface OverviewFundsViewProps {
  config: LivePortfolioConfig;
  funds: MutualFund[];
  analytics: PortfolioAnalytics;
  onToggleFund: (fundId: string) => void;
  onUpdateWeight: (fundId: string, newWeight: number) => void;
  onInspectFund: (fundId: string) => void;
}

export const OverviewFundsView: React.FC<OverviewFundsViewProps> = ({
  config,
  funds,
  analytics,
  onToggleFund,
  onUpdateWeight,
  onInspectFund,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftWeight, setDraftWeight] = useState<string>('');
  const [sparkHoverIdx, setSparkHoverIdx] = useState<number | null>(null);
  const [hoveredCapIdx, setHoveredCapIdx] = useState<number | null>(null);

  const { portfolioReturns: pr } = analytics;
  const cagrDelta = Number((pr.cagr3YPct - pr.benchmark3YPct).toFixed(2));

  const sparkData = useMemo(() => {
    const curve = pr.equityCurve;
    if (curve.length < 2) {
      return { port: '', area: '', bench: '', coords: [] as { x: number; y: number; by: number }[] };
    }
    const vals = curve.flatMap((c) => [c.portfolioIndex, c.benchmarkIndex]);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const span = Math.max(1, maxV - minV);
    const w = 132;
    const h = 44;
    const padY = 4;
    const toX = (i: number) => (i / (curve.length - 1)) * w;
    const toY = (v: number) => h - padY - ((v - minV) / span) * (h - padY * 2);

    const coords = curve.map((pt, i) => ({
      x: toX(i),
      y: toY(pt.portfolioIndex),
      by: toY(pt.benchmarkIndex),
    }));

    const port = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const bench = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.by.toFixed(1)}`)
      .join(' ');
    const area = `${port} L ${w.toFixed(1)} ${h} L 0 ${h} Z`;
    return { port, area, bench, coords };
  }, [pr.equityCurve]);

  const activeSparkIdx =
    sparkHoverIdx !== null
      ? Math.min(sparkHoverIdx, Math.max(0, pr.equityCurve.length - 1))
      : null;
  const activeSparkPt = activeSparkIdx !== null ? pr.equityCurve[activeSparkIdx] : null;
  const activeSparkCoord = activeSparkIdx !== null ? sparkData.coords[activeSparkIdx] : null;

  // Active share circular arc gauge geometry
  const gaugeRadius = 19;
  const gaugeCircumference = Math.PI * gaugeRadius;
  const activeShareFill = (Math.min(100, Math.max(0, analytics.activeSharePct)) / 100) * gaugeCircumference;
  const overlapFill = (Math.min(100, Math.max(0, analytics.avgPairwiseOverlapPct)) / 100) * gaugeCircumference;

  const commitWeight = (fundId: string) => {
    const parsed = Number(draftWeight.replace(/[^0-9.]/g, ''));
    if (Number.isFinite(parsed) && parsed > 0) {
      onUpdateWeight(fundId, Number(parsed.toFixed(2)));
    }
    setEditingId(null);
  };

  const hoveredCap = hoveredCapIdx !== null ? analytics.marketCaps[hoveredCapIdx] : null;

  return (
    <div className="space-y-6">
      {/* 4-Column Interactive Wealthcore Bento KPI Strip */}
      <section
        aria-label="Portfolio key metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-[#11151D] border border-white/[0.08] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-white/[0.07]"
      >
        {/* KPI 1: Interactive Scrubbable 3Y CAGR Sparkline */}
        <div className="p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-400">
                {activeSparkPt ? `Index (${activeSparkPt.month})` : 'Portfolio 3Y CAGR'}
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tracking-tight text-white font-mono tabular-nums">
                  {activeSparkPt
                    ? activeSparkPt.portfolioIndex.toFixed(1)
                    : formatPct(pr.cagr3YPct)}
                </span>
                {activeSparkPt ? (
                  <span
                    className={`text-xs font-medium font-mono tabular-nums ${
                      activeSparkPt.portfolioIndex >= activeSparkPt.benchmarkIndex
                        ? 'text-emerald-400'
                        : 'text-red-400'
                    }`}
                  >
                    vs {activeSparkPt.benchmarkIndex.toFixed(1)}
                  </span>
                ) : (
                  <span
                    className={`text-xs font-medium font-mono tabular-nums ${
                      cagrDelta >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {cagrDelta >= 0 ? '+' : ''}
                    {cagrDelta.toFixed(2)}%
                  </span>
                )}
              </div>
            </div>

            {sparkData.port && (
              <svg
                width="132"
                height="44"
                viewBox="0 0 132 44"
                className="shrink-0 mt-0.5 cursor-crosshair overflow-visible"
                aria-label="36-month growth sparkline"
                onMouseLeave={() => setSparkHoverIdx(null)}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const rel = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  const idx = Math.round(rel * (pr.equityCurve.length - 1));
                  setSparkHoverIdx(idx);
                }}
              >
                <defs>
                  <linearGradient id="overviewSparkFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={sparkData.area} fill="url(#overviewSparkFill)" />
                <path
                  d={sparkData.bench}
                  fill="none"
                  stroke="#64748b"
                  strokeWidth="1.25"
                  strokeDasharray="2 2"
                />
                <path
                  d={sparkData.port}
                  fill="none"
                  stroke="#2dd4bf"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                {activeSparkCoord && (
                  <g>
                    <line
                      x1={activeSparkCoord.x}
                      x2={activeSparkCoord.x}
                      y1={0}
                      y2={44}
                      stroke="rgba(255,255,255,0.22)"
                      strokeWidth="1"
                    />
                    <circle
                      cx={activeSparkCoord.x}
                      cy={activeSparkCoord.by}
                      r="2.5"
                      fill="#94a3b8"
                    />
                    <circle
                      cx={activeSparkCoord.x}
                      cy={activeSparkCoord.y}
                      r="3.5"
                      fill="#2dd4bf"
                      stroke="#090B10"
                      strokeWidth="1.5"
                    />
                  </g>
                )}
              </svg>
            )}
          </div>
          <div className="mt-3 text-xs text-slate-400 tabular-nums">
            1Y Return: <span className="text-slate-200">{formatPct(pr.cagr1YPct)}</span> · Nifty 500 3Y:{' '}
            <span className="text-slate-200">{formatPct(pr.benchmark3YPct)}</span>
          </div>
        </div>

        {/* KPI 2: Look-Through Stock Breadth + Interactive Cap Bar */}
        <div className="p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-400">
              <span>Look-Through Stock Breadth</span>
              {hoveredCap && (
                <span className="font-mono text-teal-300 tabular-nums">
                  {hoveredCap.tier}: {hoveredCap.portfolioPct.toFixed(1)}%
                </span>
              )}
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold tracking-tight text-white font-mono tabular-nums">
                {analytics.uniqueStockCount}
              </span>
              <span className="text-xs text-slate-400 tabular-nums">
                equities across {analytics.activeFundCount} funds
              </span>
            </div>
            <div
              className="mt-3 h-2 w-full bg-white/[0.06] rounded-full overflow-hidden flex gap-px"
              onMouseLeave={() => setHoveredCapIdx(null)}
            >
              {analytics.marketCaps.map((cap, idx) => {
                const colors = ['bg-slate-200', 'bg-teal-400', 'bg-sky-400', 'bg-slate-600'];
                const isHover = hoveredCapIdx === idx;
                return (
                  <div
                    key={cap.tier}
                    onMouseEnter={() => setHoveredCapIdx(idx)}
                    className={`${colors[idx] ?? 'bg-slate-500'} transition-opacity cursor-pointer ${
                      hoveredCapIdx !== null && !isHover ? 'opacity-45' : 'opacity-100'
                    }`}
                    style={{ width: `${Math.max(0, cap.portfolioPct)}%` }}
                    title={`${cap.tier}: ${cap.portfolioPct.toFixed(1)}% (Bench ${cap.benchmarkPct.toFixed(1)}%)`}
                  />
                );
              })}
            </div>
          </div>
          <div className="mt-3 text-xs text-slate-400 tabular-nums">
            Effective N: <span className="text-slate-200">{analytics.effectiveNumStocks}</span> · Top 10:{' '}
            <span className="text-slate-200">{analytics.top10ConcentrationPct.toFixed(1)}%</span>
          </div>
        </div>

        {/* KPI 3: Alpha & Capture Visual Bar */}
        <div className="p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-400">
              <span>Alpha &amp; Capture Profile</span>
              <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                Up {pr.upCapturePct.toFixed(0)}% / Dn {pr.downCapturePct.toFixed(0)}%
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2.5">
              <span
                className={`text-2xl font-semibold tracking-tight font-mono tabular-nums ${
                  pr.alphaPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {pr.alphaPct >= 0 ? '+' : ''}
                {pr.alphaPct.toFixed(2)}%
              </span>
              <span className="text-xs text-slate-300 font-mono tabular-nums">
                Sharpe {pr.sharpeRatio.toFixed(2)} · β {pr.beta.toFixed(2)}
              </span>
            </div>
            {/* Dual Capture Mini Bar */}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden" title={`Up Capture: ${pr.upCapturePct.toFixed(1)}%`}>
                <div
                  className="h-full bg-emerald-400 rounded-full"
                  style={{ width: `${Math.min(100, pr.upCapturePct * 0.75)}%` }}
                />
              </div>
              <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden" title={`Down Capture: ${pr.downCapturePct.toFixed(1)}%`}>
                <div
                  className="h-full bg-sky-400 rounded-full"
                  style={{ width: `${Math.min(100, pr.downCapturePct * 0.75)}%` }}
                />
              </div>
            </div>
          </div>
          <div className="mt-3 text-xs text-slate-400 tabular-nums">
            Volatility: <span className="text-slate-200">{pr.volatilityPct.toFixed(2)}%</span> · Max DD:{' '}
            <span className="text-red-400">{pr.maxDrawdownPct.toFixed(1)}%</span>
          </div>
        </div>

        {/* KPI 4: Pairwise Overlap & Active Share SVG Semi-Arc Gauge */}
        <div className="p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-slate-400">Pairwise Overlap &amp; Active Share</div>
              <div className="mt-1.5 flex items-baseline gap-2.5">
                <span className="text-2xl font-semibold tracking-tight text-white font-mono tabular-nums">
                  {analytics.avgPairwiseOverlapPct.toFixed(1)}%
                </span>
                <span className="text-xs text-teal-300 font-mono tabular-nums">
                  {analytics.activeSharePct.toFixed(0)}% active
                </span>
              </div>
            </div>
            <svg width="54" height="34" viewBox="0 0 54 34" className="shrink-0 mt-1" aria-hidden="true">
              <path
                d="M 8 28 A 19 19 0 0 1 46 28"
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <path
                d="M 8 28 A 19 19 0 0 1 46 28"
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={`${activeShareFill.toFixed(1)} ${gaugeCircumference.toFixed(1)}`}
              />
              <path
                d="M 8 28 A 19 19 0 0 1 46 28"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={`${overlapFill.toFixed(1)} ${gaugeCircumference.toFixed(1)}`}
              />
            </svg>
          </div>
          <div className="mt-3 text-xs text-slate-400 tabular-nums">
            Weighted TER: <span className="text-slate-200">{analytics.weightedExpenseRatioPct.toFixed(2)}%</span>
            {analytics.hasPersonalCashflows
              ? ` · Personal XIRR ${formatPct(analytics.portfolioXirrPct)}`
              : ''}
          </div>
        </div>
      </section>

      {/* 10-Fund Analyzer Table */}
      <section className="bg-[#11151D] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-base font-semibold text-white">
              10-Fund India Basket (Live AMFI NAVs &amp; SEBI Disclosures)
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Toggle funds on or off and click any analyzer weight to dynamically recompute all cuts and stress tests below.
            </p>
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
            Valued {config.valuationDate} · {analytics.activeFundCount}/{funds.length} active
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] bg-white/[0.02] text-[11px] font-medium text-slate-400">
                <th className="py-2.5 pl-5 pr-2 w-14">Use</th>
                <th className="py-2.5 px-3">Mutual Fund</th>
                <th className="py-2.5 px-3 text-right">Analyzer Weight</th>
                <th className="py-2.5 px-3 text-right">1Y Return</th>
                <th className="py-2.5 px-3 text-right">3Y CAGR</th>
                <th className="py-2.5 px-3 text-right">Volatility</th>
                <th className="py-2.5 px-3 text-right">Sharpe</th>
                <th className="py-2.5 px-3 text-right">Alpha</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Holdings &amp; XIRR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-sm">
              {funds.map((fund) => {
                const summary = analytics.fundSummaries.find((s) => s.fundId === fund.id)!;
                const isEditing = editingId === fund.id;

                return (
                  <tr
                    key={fund.id}
                    className={`transition-colors hover:bg-white/[0.03] ${
                      !fund.active ? 'opacity-45 bg-black/20' : ''
                    }`}
                  >
                    <td className="py-2.5 pl-5 pr-2">
                      <button
                        type="button"
                        role="switch"
                        onClick={() => onToggleFund(fund.id)}
                        aria-label={`Toggle ${fund.name}`}
                        aria-checked={fund.active}
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                          fund.active
                            ? 'bg-teal-400 border-teal-300'
                            : 'bg-white/[0.08] border-white/[0.15] hover:border-white/30'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                            fund.active
                              ? 'translate-x-[18px] bg-slate-950'
                              : 'translate-x-[3px] bg-slate-400'
                          }`}
                        />
                      </button>
                    </td>

                    <td className="py-2.5 px-3 min-w-[290px]">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-[11px] font-mono font-semibold text-teal-300 shrink-0">
                          {fund.code.slice(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium text-slate-100 leading-snug truncate">
                            {fund.name}
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5 tabular-nums truncate">
                            <span className="font-mono text-slate-300">{fund.code}</span>
                            <span aria-hidden="true"> · </span>
                            <span>AMFI {fund.schemeCode}</span>
                            <span aria-hidden="true"> · </span>
                            <span>NAV ₹{fund.latestNav.toFixed(2)}</span>
                            <span aria-hidden="true"> · </span>
                            <span>AUM {fund.aumDisplay}</span>
                            <span aria-hidden="true"> · </span>
                            <span>TER {fund.expenseRatio.toFixed(2)}%</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {isEditing ? (
                        <input
                          type="text"
                          value={draftWeight}
                          onChange={(e) => setDraftWeight(e.target.value)}
                          onBlur={() => commitWeight(fund.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitWeight(fund.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          autoFocus
                          aria-label={`Edit weight for ${fund.name}`}
                          className="w-20 px-2 py-1 text-right text-xs font-mono text-white bg-[#090B10] border border-teal-400 rounded focus:outline-none"
                        />
                      ) : (
                        <div className="inline-flex items-center justify-end gap-2">
                          <div className="w-14 h-1.5 bg-white/[0.08] rounded-full overflow-hidden hidden sm:block">
                            <div
                              className="h-full bg-teal-400 rounded-full transition-all duration-200"
                              style={{ width: `${Math.min(100, summary.allocationPct * 2.5)}%` }}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(fund.id);
                              setDraftWeight(String(summary.allocationPct.toFixed(1)));
                            }}
                            title="Click to edit portfolio allocation weight"
                            className="px-1.5 py-0.5 rounded hover:bg-white/[0.06] text-slate-100 font-mono tabular-nums font-medium underline decoration-white/25 decoration-dashed underline-offset-4 w-14 text-right"
                          >
                            {summary.allocationPct.toFixed(1)}%
                          </button>
                        </div>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200 whitespace-nowrap">
                      {formatPct(summary.cagr1YPct)}
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200 whitespace-nowrap">
                      {formatPct(summary.cagr3YPct)}
                      {summary.historyMonths > 0 && summary.historyMonths < 36 && (
                        <span className="ml-1 text-[10px] text-slate-400">
                          ({summary.historyMonths}M)
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                      {formatPct(summary.volatilityPct)}
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200 whitespace-nowrap">
                      {summary.sharpeRatio.toFixed(2)}
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={
                          summary.alphaPct >= 0 ? 'text-emerald-400 font-medium' : 'text-red-400 font-medium'
                        }
                      >
                        {summary.alphaPct >= 0 ? '+' : ''}
                        {summary.alphaPct.toFixed(2)}%
                      </span>
                    </td>

                    <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInspectFund(fund.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-white/[0.04] border border-white/[0.09] rounded-md hover:bg-white/[0.09] hover:border-white/20 transition-colors whitespace-nowrap shrink-0"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 text-teal-400" aria-hidden="true" />
                        Inspect ({fund.holdings.length})
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
