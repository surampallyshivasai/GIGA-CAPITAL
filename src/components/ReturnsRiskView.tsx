import React, { useMemo, useState } from 'react';
import type { FundPerformanceSummary, LivePortfolioConfig, PortfolioAnalytics } from '../types/portfolio';
import { formatPct } from '../utils/formatters';

interface ReturnsRiskViewProps {
  config: LivePortfolioConfig;
  analytics: PortfolioAnalytics;
}

export const ReturnsRiskView: React.FC<ReturnsRiskViewProps> = ({ config, analytics }) => {
  const [chartMode, setChartMode] = useState<'growth' | 'drawdown' | 'alpha'>('growth');
  const [timeframe, setTimeframe] = useState<'3Y' | '2Y' | '1Y'>('3Y');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoveredFund, setHoveredFund] = useState<FundPerformanceSummary | null>(null);
  const [selectedFundId, setSelectedFundId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'cagr3YPct' | 'cagr1YPct' | 'alphaPct' | 'sharpeRatio'>('cagr3YPct');

  const pr = analytics.portfolioReturns;

  // Rebase curve cleanly when user switches 1Y / 2Y / 3Y
  const curve = useMemo(() => {
    const raw = pr.equityCurve;
    const monthsCount = timeframe === '1Y' ? 12 : timeframe === '2Y' ? 24 : raw.length;
    const sliced = raw.slice(-Math.min(raw.length, monthsCount));
    if (sliced.length === 0) return [];
    if (timeframe === '3Y') return sliced;

    const baseP = sliced[0].portfolioIndex / (1 + sliced[0].portfolioMonthlyPct / 100);
    const baseB = sliced[0].benchmarkIndex / (1 + sliced[0].benchmarkMonthlyPct / 100);
    let pPeak = 100;
    let bPeak = 100;
    return sliced.map((pt) => {
      const pIdx = (pt.portfolioIndex / baseP) * 100;
      const bIdx = (pt.benchmarkIndex / baseB) * 100;
      if (pIdx > pPeak) pPeak = pIdx;
      if (bIdx > bPeak) bPeak = bIdx;
      return {
        ...pt,
        portfolioIndex: Number(pIdx.toFixed(2)),
        benchmarkIndex: Number(bIdx.toFixed(2)),
        portfolioDrawdownPct: Number((((pIdx - pPeak) / pPeak) * 100).toFixed(2)),
        benchmarkDrawdownPct: Number((((bIdx - bPeak) / bPeak) * 100).toFixed(2)),
      };
    });
  }, [pr.equityCurve, timeframe]);

  const chartDims = { width: 760, height: 280, padL: 52, padR: 20, padT: 18, padB: 28 };
  const plotW = chartDims.width - chartDims.padL - chartDims.padR;
  const plotH = chartDims.height - chartDims.padT - chartDims.padB;

  const { minVal, maxVal, portPath, areaPath, benchPath, zeroY, yTicks, barItems } = useMemo(() => {
    if (curve.length === 0) {
      return {
        minVal: 0,
        maxVal: 100,
        portPath: '',
        areaPath: '',
        benchPath: '',
        zeroY: chartDims.padT + plotH / 2,
        yTicks: [] as { value: number; y: number }[],
        barItems: [] as { x: number; y: number; h: number; w: number; val: number }[],
      };
    }

    const vals =
      chartMode === 'growth'
        ? curve.flatMap((d) => [d.portfolioIndex, d.benchmarkIndex])
        : chartMode === 'drawdown'
        ? curve.flatMap((d) => [d.portfolioDrawdownPct, d.benchmarkDrawdownPct, 0])
        : curve.flatMap((d) => [d.excessMonthlyPct, 0]);

    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const pad = Math.max(1.5, (rawMax - rawMin) * 0.14);
    const minV = chartMode === 'alpha' ? Math.min(-2, Math.floor(rawMin - pad)) : Math.floor(rawMin - pad);
    const maxV =
      chartMode === 'growth'
        ? Math.ceil(rawMax + pad)
        : chartMode === 'drawdown'
        ? 0
        : Math.max(2, Math.ceil(rawMax + pad));

    const toX = (i: number) => chartDims.padL + (i / Math.max(1, curve.length - 1)) * plotW;
    const toY = (v: number) =>
      chartDims.padT + ((maxV - v) / Math.max(1, maxV - minV)) * plotH;

    const pPts = curve.map((d, i) =>
      `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(
        chartMode === 'growth' ? d.portfolioIndex : d.portfolioDrawdownPct
      ).toFixed(1)}`
    );
    const bPts = curve.map((d, i) =>
      `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(
        chartMode === 'growth' ? d.benchmarkIndex : d.benchmarkDrawdownPct
      ).toFixed(1)}`
    );

    const baseY = (chartMode === 'growth' ? chartDims.padT + plotH : toY(0)).toFixed(1);
    const lastX = toX(Math.max(0, curve.length - 1)).toFixed(1);
    const firstX = toX(0).toFixed(1);
    const areaD =
      curve.length > 1 && chartMode !== 'alpha'
        ? `${pPts.join(' ')} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`
        : '';

    const zY = toY(0);
    const barW = Math.max(6, Math.min(18, (plotW / Math.max(1, curve.length)) * 0.64));
    const bars = curve.map((d, i) => {
      const cx = toX(i);
      const val = d.excessMonthlyPct;
      const yVal = toY(val);
      return {
        x: cx - barW / 2,
        y: val >= 0 ? yVal : zY,
        h: Math.max(2, Math.abs(yVal - zY)),
        w: barW,
        val,
      };
    });

    const ticks = Array.from({ length: 5 }, (_, idx) => {
      const v = minV + ((maxV - minV) * idx) / 4;
      return { value: v, y: toY(v) };
    });

    return {
      minVal: minV,
      maxVal: maxV,
      portPath: pPts.join(' '),
      areaPath: areaD,
      benchPath: bPts.join(' '),
      zeroY: zY,
      yTicks: ticks,
      barItems: bars,
    };
  }, [curve, chartMode, plotW, plotH]);

  const safeHoverIdx = hoverIdx !== null ? Math.min(hoverIdx, Math.max(0, curve.length - 1)) : null;
  const activePoint = safeHoverIdx !== null ? curve[safeHoverIdx] : curve[curve.length - 1];
  const activeX =
    safeHoverIdx !== null
      ? chartDims.padL + (safeHoverIdx / Math.max(1, curve.length - 1)) * plotW
      : null;

  // Risk-Return Scatter Plot geometry
  const scatter = useMemo(() => {
    const items = analytics.fundSummaries.filter((f) => f.active);
    const vols = [...items.map((f) => f.volatilityPct), pr.volatilityPct, pr.benchmarkVolatilityPct];
    const cagrs = [...items.map((f) => f.cagr3YPct), pr.cagr3YPct, pr.benchmark3YPct];
    const minVol = Math.max(4, Math.floor(Math.min(...vols) - 2));
    const maxVol = Math.ceil(Math.max(...vols) + 2);
    const minRet = Math.floor(Math.min(...cagrs) - 3);
    const maxRet = Math.ceil(Math.max(...cagrs) + 3);
    const w = 680;
    const h = 255;
    const pL = 48;
    const pR = 24;
    const pT = 18;
    const pB = 34;
    const toX = (vol: number) => pL + ((vol - minVol) / Math.max(1, maxVol - minVol)) * (w - pL - pR);
    const toY = (ret: number) => pT + ((maxRet - ret) / Math.max(1, maxRet - minRet)) * (h - pT - pB);
    return { items, minVol, maxVol, minRet, maxRet, w, h, pL, pR, pT, pB, toX, toY };
  }, [analytics.fundSummaries, pr]);

  const sortedFunds = useMemo(() => {
    return analytics.fundSummaries
      .slice()
      .sort((a, b) => (b[sortBy] ?? -999) - (a[sortBy] ?? -999));
  }, [analytics.fundSummaries, sortBy]);

  return (
    <div className="space-y-6">
      {/* Row 1: Interactive Multi-Mode Performance Chart + Risk Scorecard */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-7 bg-[#11151D] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-white/[0.07]">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Performance, Drawdown &amp; Monthly Alpha vs {config.benchmark.name}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Scrub across months for live return spread from official AMFI daily/monthly NAVs
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start">
                <div className="flex items-center p-0.5 bg-[#090B10] border border-white/[0.07] rounded-md">
                  {(['1Y', '2Y', '3Y'] as const).map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setTimeframe(tf)}
                      className={`px-2 py-1 text-[11px] font-mono font-medium rounded transition-colors ${
                        timeframe === tf
                          ? 'bg-white/[0.12] text-white'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
                <div className="flex items-center p-0.5 bg-[#090B10] border border-white/[0.07] rounded-md">
                  {[
                    { id: 'growth', label: 'Growth' },
                    { id: 'drawdown', label: 'Drawdown' },
                    { id: 'alpha', label: 'Monthly Alpha' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setChartMode(m.id as 'growth' | 'drawdown' | 'alpha')}
                      className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                        chartMode === m.id
                          ? 'bg-white/[0.12] text-white'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {activePoint && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs bg-[#0C1017] px-3 py-2 rounded-lg">
                <div className="font-mono text-slate-400">
                  Month: <strong className="text-white">{activePoint.month}</strong>
                </div>
                <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                  <span className="inline-flex items-center gap-1.5 text-teal-300">
                    <span className="w-2.5 h-0.5 bg-teal-400 inline-block" />
                    Port:{' '}
                    <strong className="text-white">
                      {chartMode === 'growth'
                        ? activePoint.portfolioIndex.toFixed(1)
                        : chartMode === 'drawdown'
                        ? `${activePoint.portfolioDrawdownPct.toFixed(2)}%`
                        : `${activePoint.portfolioMonthlyPct >= 0 ? '+' : ''}${activePoint.portfolioMonthlyPct.toFixed(
                            2
                          )}%`}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-400">
                    <span className="w-2.5 h-0.5 bg-sky-400 inline-block" />
                    {config.benchmark.ticker}:{' '}
                    <strong className="text-slate-200">
                      {chartMode === 'growth'
                        ? activePoint.benchmarkIndex.toFixed(1)
                        : chartMode === 'drawdown'
                        ? `${activePoint.benchmarkDrawdownPct.toFixed(2)}%`
                        : `${activePoint.benchmarkMonthlyPct >= 0 ? '+' : ''}${activePoint.benchmarkMonthlyPct.toFixed(
                            2
                          )}%`}
                    </strong>
                  </span>
                  <span
                    className={`font-semibold ${
                      (chartMode === 'growth'
                        ? activePoint.portfolioIndex - activePoint.benchmarkIndex
                        : activePoint.excessMonthlyPct) >= 0
                        ? 'text-emerald-400'
                        : 'text-red-400'
                    }`}
                  >
                    Spread:{' '}
                    {chartMode === 'growth'
                      ? `${activePoint.portfolioIndex - activePoint.benchmarkIndex >= 0 ? '+' : ''}${(
                          activePoint.portfolioIndex - activePoint.benchmarkIndex
                        ).toFixed(1)}`
                      : `${activePoint.excessMonthlyPct >= 0 ? '+' : ''}${activePoint.excessMonthlyPct.toFixed(
                          2
                        )}%`}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="mt-3 w-full">
            <svg
              viewBox={`0 0 ${chartDims.width} ${chartDims.height}`}
              className="w-full h-auto overflow-visible select-none cursor-crosshair"
              onMouseLeave={() => setHoverIdx(null)}
              onMouseMove={(e) => {
                if (curve.length === 0) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = ((e.clientX - rect.left) / rect.width) * chartDims.width;
                const clamped = Math.max(
                  chartDims.padL,
                  Math.min(chartDims.width - chartDims.padR, relX)
                );
                const idx = Math.round(((clamped - chartDims.padL) / plotW) * (curve.length - 1));
                setHoverIdx(Math.max(0, Math.min(curve.length - 1, idx)));
              }}
            >
              <defs>
                <linearGradient id="portAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="ddAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity="0.02" />
                  <stop offset="100%" stopColor="#ef4444" stopOpacity="0.32" />
                </linearGradient>
              </defs>

              {yTicks.map((t, i) => (
                <g key={i}>
                  <line
                    x1={chartDims.padL}
                    x2={chartDims.width - chartDims.padR}
                    y1={t.y}
                    y2={t.y}
                    stroke="rgba(255,255,255,0.07)"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={chartDims.padL - 8}
                    y={t.y + 3.5}
                    textAnchor="end"
                    className="fill-slate-400 text-[10px] font-mono"
                  >
                    {chartMode === 'growth' ? t.value.toFixed(0) : `${t.value.toFixed(1)}%`}
                  </text>
                </g>
              ))}

              {curve.map((pt, i) => {
                const step = curve.length <= 13 ? 2 : 5;
                if (i % step !== 0 && i !== curve.length - 1) return null;
                const x = chartDims.padL + (i / Math.max(1, curve.length - 1)) * plotW;
                return (
                  <text
                    key={pt.month}
                    x={x}
                    y={chartDims.height - 6}
                    textAnchor="middle"
                    className="fill-slate-400 text-[10px] font-mono"
                  >
                    {pt.month}
                  </text>
                );
              })}

              {chartMode === 'alpha' ? (
                <g>
                  <line
                    x1={chartDims.padL}
                    x2={chartDims.width - chartDims.padR}
                    y1={zeroY}
                    y2={zeroY}
                    stroke="rgba(255,255,255,0.28)"
                    strokeWidth="1"
                  />
                  {barItems.map((b, i) => (
                    <rect
                      key={i}
                      x={b.x}
                      y={b.y}
                      width={b.w}
                      height={b.h}
                      rx="2"
                      fill={b.val >= 0 ? '#10b981' : '#ef4444'}
                      opacity={safeHoverIdx === null || safeHoverIdx === i ? 0.9 : 0.35}
                    />
                  ))}
                </g>
              ) : (
                <>
                  {areaPath && (
                    <path
                      d={areaPath}
                      fill={chartMode === 'growth' ? 'url(#portAreaGrad)' : 'url(#ddAreaGrad)'}
                    />
                  )}
                  <path
                    d={benchPath}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="1.75"
                    strokeDasharray="4 3"
                  />
                  <path
                    d={portPath}
                    fill="none"
                    stroke={chartMode === 'growth' ? '#2dd4bf' : '#f87171'}
                    strokeWidth="2.35"
                  />
                </>
              )}

              {activeX !== null && activePoint && (
                <g>
                  <line
                    x1={activeX}
                    x2={activeX}
                    y1={chartDims.padT}
                    y2={chartDims.height - chartDims.padB}
                    stroke="rgba(255,255,255,0.28)"
                    strokeWidth="1"
                  />
                  {chartMode !== 'alpha' && (
                    <>
                      <circle
                        cx={activeX}
                        cy={
                          chartDims.padT +
                          ((maxVal -
                            (chartMode === 'growth'
                              ? activePoint.benchmarkIndex
                              : activePoint.benchmarkDrawdownPct)) /
                            Math.max(1, maxVal - minVal)) *
                            plotH
                        }
                        r="3.5"
                        fill="#38bdf8"
                        stroke="#090B10"
                        strokeWidth="1.5"
                      />
                      <circle
                        cx={activeX}
                        cy={
                          chartDims.padT +
                          ((maxVal -
                            (chartMode === 'growth'
                              ? activePoint.portfolioIndex
                              : activePoint.portfolioDrawdownPct)) /
                            Math.max(1, maxVal - minVal)) *
                            plotH
                        }
                        r="5"
                        fill={chartMode === 'growth' ? '#2dd4bf' : '#f87171'}
                        stroke="#090B10"
                        strokeWidth="2"
                      />
                    </>
                  )}
                </g>
              )}
            </svg>
          </div>
        </section>

        <section className="xl:col-span-5 bg-[#11151D] border border-white/[0.08] rounded-xl p-5">
          <div className="pb-3 border-b border-white/[0.07]">
            <h2 className="text-base font-semibold text-white">
              Risk &amp; Return vs {config.benchmark.name}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Risk-free rate baseline: {config.riskFreeRatePct.toFixed(2)}% p.a.
            </p>
          </div>

          <div className="mt-3 divide-y divide-white/[0.06] text-xs">
            {[
              {
                label: 'Personal XIRR (Optional)',
                port: analytics.hasPersonalCashflows ? formatPct(analytics.portfolioXirrPct) : '—',
                bench: analytics.hasPersonalCashflows
                  ? `${formatPct(pr.benchmark3YPct)} (3Y)`
                  : 'Add in Inspect',
                highlight: analytics.hasPersonalCashflows,
              },
              {
                label: 'Trailing 1Y Return',
                port: formatPct(pr.cagr1YPct),
                bench: formatPct(pr.benchmark1YPct),
                highlight: pr.cagr1YPct >= pr.benchmark1YPct,
              },
              {
                label: '3Y Annualized CAGR',
                port: formatPct(pr.cagr3YPct),
                bench: formatPct(pr.benchmark3YPct),
                highlight: pr.cagr3YPct >= pr.benchmark3YPct,
              },
              {
                label: 'Annualized Volatility (σ)',
                port: formatPct(pr.volatilityPct),
                bench: formatPct(pr.benchmarkVolatilityPct),
              },
              {
                label: 'Portfolio Beta (β)',
                port: pr.beta.toFixed(2),
                bench: '1.00',
              },
              {
                label: "Jensen's Alpha (α)",
                port: formatPct(pr.alphaPct, true),
                bench: '0.00%',
                highlight: pr.alphaPct >= 0,
              },
              {
                label: 'Sharpe / Sortino Ratio',
                port: `${pr.sharpeRatio.toFixed(2)} / ${pr.sortinoRatio.toFixed(2)}`,
                bench: '—',
              },
              {
                label: 'Tracking Error / Info Ratio',
                port: `${pr.trackingErrorPct.toFixed(2)}% / ${pr.informationRatio.toFixed(2)}`,
                bench: '0.00%',
              },
              {
                label: 'Max Drawdown (36M)',
                port: formatPct(pr.maxDrawdownPct),
                bench: formatPct(pr.benchmarkMaxDrawdownPct),
              },
              {
                label: 'Up / Down Capture Ratio',
                port: `${pr.upCapturePct.toFixed(1)}% / ${pr.downCapturePct.toFixed(1)}%`,
                bench: '100% / 100%',
              },
            ].map((row) => (
              <div key={row.label} className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-slate-400">{row.label}</span>
                <div className="flex items-center gap-4 font-mono tabular-nums text-right">
                  <span
                    className={`font-semibold ${
                      row.highlight ? 'text-emerald-400' : 'text-white'
                    }`}
                  >
                    {row.port}
                  </span>
                  <span className="text-slate-400 w-24 text-right">{row.bench}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Interactive Fund Risk–Return Scatter Plot */}
      <section className="bg-[#11151D] border border-white/[0.08] rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-white/[0.07]">
          <div>
            <h2 className="text-base font-semibold text-white">
              Fund Risk–Return Efficiency Map (Volatility vs CAGR)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Bubble size reflects analyzer weight · Green = positive alpha, Red = negative alpha · Click any bubble to highlight row
            </p>
          </div>
          {hoveredFund && (
            <div className="px-3 py-1.5 bg-[#0C1017] rounded-lg text-xs font-mono tabular-nums text-slate-200 flex items-center gap-3 shrink-0">
              <span className="text-teal-300 font-semibold">{hoveredFund.code}</span>
              <span>CAGR {formatPct(hoveredFund.cagr3YPct)}</span>
              <span>σ {hoveredFund.volatilityPct.toFixed(1)}%</span>
              <span className={hoveredFund.alphaPct >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                α {hoveredFund.alphaPct >= 0 ? '+' : ''}
                {hoveredFund.alphaPct.toFixed(1)}%
              </span>
            </div>
          )}
        </div>

        <div className="mt-4 w-full">
          <svg
            viewBox={`0 0 ${scatter.w} ${scatter.h}`}
            className="w-full h-auto max-h-[290px] overflow-visible select-none"
          >
            {/* Benchmark Quadrants Crosshair */}
            <line
              x1={scatter.toX(pr.benchmarkVolatilityPct)}
              x2={scatter.toX(pr.benchmarkVolatilityPct)}
              y1={scatter.pT}
              y2={scatter.h - scatter.pB}
              stroke="rgba(56,189,248,0.35)"
              strokeDasharray="4 3"
            />
            <line
              x1={scatter.pL}
              x2={scatter.w - scatter.pR}
              y1={scatter.toY(pr.benchmark3YPct)}
              y2={scatter.toY(pr.benchmark3YPct)}
              stroke="rgba(56,189,248,0.35)"
              strokeDasharray="4 3"
            />
            <text
              x={scatter.w - scatter.pR}
              y={scatter.toY(pr.benchmark3YPct) - 6}
              textAnchor="end"
              className="fill-sky-400 text-[10px] font-mono"
            >
              Nifty 500 ({pr.benchmark3YPct.toFixed(1)}%)
            </text>

            {/* Axis Labels & Ticks */}
            {Array.from({ length: 4 }, (_, i) => {
              const v = scatter.minRet + ((scatter.maxRet - scatter.minRet) * i) / 3;
              const y = scatter.toY(v);
              return (
                <g key={`ry-${i}`}>
                  <line
                    x1={scatter.pL}
                    x2={scatter.w - scatter.pR}
                    y1={y}
                    y2={y}
                    stroke="rgba(255,255,255,0.05)"
                  />
                  <text
                    x={scatter.pL - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-400 text-[10px] font-mono"
                  >
                    {v.toFixed(0)}%
                  </text>
                </g>
              );
            })}

            {Array.from({ length: 5 }, (_, i) => {
              const v = scatter.minVol + ((scatter.maxVol - scatter.minVol) * i) / 4;
              const x = scatter.toX(v);
              return (
                <text
                  key={`vx-${i}`}
                  x={x}
                  y={scatter.h - 10}
                  textAnchor="middle"
                  className="fill-slate-400 text-[10px] font-mono"
                >
                  σ {v.toFixed(0)}%
                </text>
              );
            })}

            {/* Blended Portfolio Diamond */}
            <g
              transform={`translate(${scatter.toX(pr.volatilityPct)}, ${scatter.toY(pr.cagr3YPct)})`}
            >
              <polygon
                points="0,-8 8,0 0,8 -8,0"
                fill="#2dd4bf"
                stroke="#090B10"
                strokeWidth="2"
              />
              <text
                y={-12}
                textAnchor="middle"
                className="fill-teal-300 text-[10px] font-mono font-semibold"
              >
                PORTFOLIO
              </text>
            </g>

            {/* Fund Bubbles */}
            {scatter.items.map((f) => {
              const cx = scatter.toX(f.volatilityPct);
              const cy = scatter.toY(f.cagr3YPct);
              const r = Math.max(8, Math.min(20, 7 + f.allocationPct * 0.65));
              const isSelected = selectedFundId === f.fundId;
              const isHover = hoveredFund?.fundId === f.fundId;
              const color = f.alphaPct >= 0 ? '#10b981' : '#ef4444';
              return (
                <g
                  key={f.fundId}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredFund(f)}
                  onMouseLeave={() => setHoveredFund(null)}
                  onClick={() =>
                    setSelectedFundId(isSelected ? null : f.fundId)
                  }
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHover || isSelected ? r + 3 : r}
                    fill={color}
                    fillOpacity={isHover || isSelected ? 0.35 : 0.2}
                    stroke={isSelected ? '#ffffff' : color}
                    strokeWidth={isSelected ? 2 : 1.5}
                    className="transition-all duration-150"
                  />
                  <text
                    x={cx}
                    y={cy + 3.5}
                    textAnchor="middle"
                    className="fill-white text-[10px] font-mono font-semibold pointer-events-none"
                  >
                    {f.code}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Fund-Level Attribution Table */}
      <section className="bg-[#11151D] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              Fund-Level XIRR, CAGR &amp; Risk Attribution
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Compare individual mutual funds on risk-adjusted return and downside resilience
            </p>
          </div>
          <div className="flex items-center gap-1 p-0.5 bg-[#090B10] border border-white/[0.07] rounded-md self-start">
            {(
              [
                { id: 'cagr3YPct', label: 'Sort: 3Y CAGR' },
                { id: 'cagr1YPct', label: '1Y Return' },
                { id: 'alphaPct', label: 'Alpha' },
                { id: 'sharpeRatio', label: 'Sharpe' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  sortBy === opt.id
                    ? 'bg-white/[0.12] text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] bg-white/[0.02] text-[11px] font-medium text-slate-400">
                <th className="py-2.5 pl-5 pr-3">Fund</th>
                <th className="py-2.5 px-3 text-right">Weight</th>
                <th className="py-2.5 px-3 text-right">XIRR</th>
                <th className="py-2.5 px-3 text-right">1Y Return</th>
                <th className="py-2.5 px-3 text-right">3Y CAGR</th>
                <th className="py-2.5 px-3 text-right">Volatility</th>
                <th className="py-2.5 px-3 text-right">Sharpe</th>
                <th className="py-2.5 px-3 text-right">Beta</th>
                <th className="py-2.5 px-3 text-right">Alpha</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Max DD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-sm">
              {sortedFunds.map((f) => {
                const isHighlighted = selectedFundId === f.fundId;
                return (
                  <tr
                    key={f.fundId}
                    onClick={() => setSelectedFundId(isHighlighted ? null : f.fundId)}
                    className={`cursor-pointer transition-colors ${
                      !f.active
                        ? 'opacity-40'
                        : isHighlighted
                        ? 'bg-teal-500/10'
                        : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <td className="py-2.5 pl-5 pr-3">
                      <div className="font-medium text-slate-100">{f.name}</div>
                      <div className="text-xs text-slate-400">
                        <span className="font-mono text-teal-300">{f.code}</span> · {f.category}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                      {f.allocationPct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400">
                      {f.xirrPct !== null ? formatPct(f.xirrPct) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                      {formatPct(f.cagr1YPct)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                      {formatPct(f.cagr3YPct)}
                      {f.historyMonths > 0 && f.historyMonths < 36 && (
                        <span className="ml-1 text-[10px] text-slate-400">({f.historyMonths}M)</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400">
                      {formatPct(f.volatilityPct)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                      {f.sharpeRatio.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400">
                      {f.beta.toFixed(2)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                        f.alphaPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {f.alphaPct >= 0 ? '+' : ''}
                      {f.alphaPct.toFixed(2)}%
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums text-red-400">
                      {formatPct(f.maxDrawdownPct)}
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
