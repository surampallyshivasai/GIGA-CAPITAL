import React, { useMemo, useState } from 'react';
import { RotateCcw, ShieldAlert } from 'lucide-react';
import type {
  LivePortfolioConfig,
  MarketCapTier,
  MutualFund,
  PortfolioAnalytics,
  SectorName,
} from '../types/portfolio';

interface StressTestViewProps {
  config: LivePortfolioConfig;
  funds: MutualFund[];
  analytics: PortfolioAnalytics;
}

interface StressParams {
  marketShockPct: number;
  smidSpreadPct: number;
  financialsDeltaPct: number;
  techDeltaPct: number;
  industrialsDeltaPct: number;
  defensiveDeltaPct: number;
}

interface StressPreset {
  id: string;
  name: string;
  subtitle: string;
  params: StressParams;
}

const STRESS_PRESETS: StressPreset[] = [
  {
    id: 'mid-small-flush',
    name: 'Mid & Small-Cap Flush',
    subtitle: 'Broad -11%, SMID -14% extra spread',
    params: {
      marketShockPct: -11,
      smidSpreadPct: -14,
      financialsDeltaPct: 2,
      techDeltaPct: 1,
      industrialsDeltaPct: -6,
      defensiveDeltaPct: 4,
    },
  },
  {
    id: 'covid-2020',
    name: "COVID Crash (Mar '20)",
    subtitle: 'Broad -32%, Financials hit, Healthcare defensive',
    params: {
      marketShockPct: -32,
      smidSpreadPct: -8,
      financialsDeltaPct: -10,
      techDeltaPct: 6,
      industrialsDeltaPct: -7,
      defensiveDeltaPct: 12,
    },
  },
  {
    id: 'rate-it-2022',
    name: 'Rate Hike & IT Derating',
    subtitle: 'Broad -14%, Tech -16% selloff',
    params: {
      marketShockPct: -14,
      smidSpreadPct: -5,
      financialsDeltaPct: 3,
      techDeltaPct: -16,
      industrialsDeltaPct: -2,
      defensiveDeltaPct: 5,
    },
  },
  {
    id: 'credit-crunch',
    name: 'Banking & Credit Crunch',
    subtitle: 'Broad -18%, Financials -16% shock',
    params: {
      marketShockPct: -18,
      smidSpreadPct: -6,
      financialsDeltaPct: -16,
      techDeltaPct: 5,
      industrialsDeltaPct: -4,
      defensiveDeltaPct: 6,
    },
  },
  {
    id: 'oil-rupee',
    name: 'Oil Spike ($110+) & INR Slide',
    subtitle: 'Broad -15%, Cyclicals hit, IT export hedge',
    params: {
      marketShockPct: -15,
      smidSpreadPct: -5,
      financialsDeltaPct: -4,
      techDeltaPct: 14,
      industrialsDeltaPct: -6,
      defensiveDeltaPct: 4,
    },
  },
  {
    id: 'systemic-2008',
    name: '2008 Systemic Bear',
    subtitle: 'Severe -48% market drawdown',
    params: {
      marketShockPct: -48,
      smidSpreadPct: -12,
      financialsDeltaPct: -10,
      techDeltaPct: 6,
      industrialsDeltaPct: -12,
      defensiveDeltaPct: 14,
    },
  },
];

function computeHoldingShockPct(
  sector: SectorName,
  cap: MarketCapTier,
  params: StressParams
): number {
  if (sector === 'Cash, Debt & Hedges' || cap === 'Cash & Debt') {
    return 0.4; // Minimal positive carry from TREPS/G-Secs during equity drawdowns
  }

  let capMultiplier = 1.0;
  let extraCapShock = 0;
  if (cap === 'Mid Cap') {
    capMultiplier = 1.05;
    extraCapShock = params.smidSpreadPct * 0.75;
  } else if (cap === 'Small Cap') {
    capMultiplier = 1.1;
    extraCapShock = params.smidSpreadPct;
  }

  let sectorDelta = 0;
  if (sector === 'Financials') sectorDelta = params.financialsDeltaPct;
  else if (sector === 'Technology') sectorDelta = params.techDeltaPct;
  else if (
    sector === 'Industrials' ||
    sector === 'Real Estate' ||
    sector === 'Materials' ||
    sector === 'Consumer Discretionary'
  ) {
    sectorDelta = params.industrialsDeltaPct;
  } else if (sector === 'Healthcare' || sector === 'Consumer Staples') {
    sectorDelta = params.defensiveDeltaPct;
  } else if (sector === 'Energy & Utilities') {
    sectorDelta = params.defensiveDeltaPct * 0.35;
  }

  const raw = params.marketShockPct * capMultiplier + extraCapShock + sectorDelta;
  return Math.max(-85, Math.min(45, raw));
}

export const StressTestView: React.FC<StressTestViewProps> = ({
  config,
  funds,
  analytics,
}) => {
  const [selectedPresetId, setSelectedPresetId] = useState<string>('mid-small-flush');
  const [params, setParams] = useState<StressParams>(STRESS_PRESETS[0].params);
  const [hoverBridgeIdx, setHoverBridgeIdx] = useState<number | null>(null);

  const selectPreset = (preset: StressPreset) => {
    setSelectedPresetId(preset.id);
    setParams({ ...preset.params });
  };

  const updateParam = <K extends keyof StressParams>(key: K, val: number) => {
    setSelectedPresetId('custom');
    setParams((prev) => ({ ...prev, [key]: val }));
  };

  const stressResult = useMemo(() => {
    const activeFunds = funds.filter((f) => f.active && f.analyzerWeight > 0);
    const totalWeight = activeFunds.reduce((s, f) => s + f.analyzerWeight, 0);

    // Benchmark shock based on Nifty 500 cap + sector weights
    let benchShock = 0;
    const allSectors = Object.entries(config.benchmark.sectorWeights) as [SectorName, number][];
    const largePct = config.benchmark.capWeights['Large Cap'] ?? 70;
    const midPct = config.benchmark.capWeights['Mid Cap'] ?? 18;
    const smallPct = config.benchmark.capWeights['Small Cap'] ?? 12;
    const benchCapBase =
      (largePct / 100) * params.marketShockPct +
      (midPct / 100) * (params.marketShockPct * 1.05 + params.smidSpreadPct * 0.75) +
      (smallPct / 100) * (params.marketShockPct * 1.1 + params.smidSpreadPct);

    let benchSectorAdj = 0;
    for (const [sec, wPct] of allSectors) {
      if (sec === 'Financials') benchSectorAdj += (wPct / 100) * params.financialsDeltaPct;
      else if (sec === 'Technology') benchSectorAdj += (wPct / 100) * params.techDeltaPct;
      else if (
        sec === 'Industrials' ||
        sec === 'Real Estate' ||
        sec === 'Materials' ||
        sec === 'Consumer Discretionary'
      ) {
        benchSectorAdj += (wPct / 100) * params.industrialsDeltaPct;
      } else if (sec === 'Healthcare' || sec === 'Consumer Staples') {
        benchSectorAdj += (wPct / 100) * params.defensiveDeltaPct;
      } else if (sec === 'Energy & Utilities') {
        benchSectorAdj += (wPct / 100) * (params.defensiveDeltaPct * 0.35);
      }
    }
    benchShock = benchCapBase + benchSectorAdj;

    // Decompose Portfolio Impact across buckets & per fund
    let largeImpact = 0;
    let midImpact = 0;
    let smallImpact = 0;
    let sectorTiltImpact = 0;
    let cashBufferImpact = 0;
    let cashTotalPct = 0;

    const fundImpacts = activeFunds.map((fund) => {
      const allocFrac = totalWeight > 0 ? fund.analyzerWeight / totalWeight : 0;
      const summary = analytics.fundSummaries.find((s) => s.fundId === fund.id);
      const fundBeta = summary?.beta ?? 1;

      let rawFundShock = 0;
      let cashPct = 0;
      for (const h of fund.holdings) {
        const hShock = computeHoldingShockPct(h.sector, h.marketCap, params);
        rawFundShock += (h.weightPct / 100) * hShock;
        if (h.sector === 'Cash, Debt & Hedges' || h.marketCap === 'Cash & Debt') {
          cashPct += h.weightPct;
        }
      }

      // Blend holdings-driven shock (75%) with empirical AMFI beta scaling (25%)
      const betaAdjustment = 0.75 + 0.25 * Math.max(0.45, Math.min(1.45, fundBeta));
      const fundShockPct = Math.max(-85, Math.min(45, rawFundShock * betaAdjustment));
      const portContribPct = allocFrac * fundShockPct;

      cashTotalPct += allocFrac * cashPct;

      return {
        fundId: fund.id,
        code: fund.code,
        name: fund.name,
        category: fund.category,
        allocPct: allocFrac * 100,
        beta: fundBeta,
        cashPct,
        fundShockPct: Number(fundShockPct.toFixed(2)),
        portContribPct: Number(portContribPct.toFixed(2)),
      };
    });

    // Compute exact holding-level bridge components
    for (const fund of activeFunds) {
      const allocFrac = totalWeight > 0 ? fund.analyzerWeight / totalWeight : 0;
      const summary = analytics.fundSummaries.find((s) => s.fundId === fund.id);
      const betaMult = 0.75 + 0.25 * Math.max(0.45, Math.min(1.45, summary?.beta ?? 1));

      for (const h of fund.holdings) {
        const pw = allocFrac * (h.weightPct / 100);
        if (h.sector === 'Cash, Debt & Hedges' || h.marketCap === 'Cash & Debt') {
          cashBufferImpact += pw * 0.4 * betaMult;
          continue;
        }
        const totalStockShock = computeHoldingShockPct(h.sector, h.marketCap, params) * betaMult;
        const capOnlyShock =
          (h.marketCap === 'Mid Cap'
            ? params.marketShockPct * 1.05 + params.smidSpreadPct * 0.75
            : h.marketCap === 'Small Cap'
            ? params.marketShockPct * 1.1 + params.smidSpreadPct
            : params.marketShockPct) * betaMult;

        const secPart = totalStockShock - capOnlyShock;
        sectorTiltImpact += pw * secPart;

        if (h.marketCap === 'Large Cap') largeImpact += pw * capOnlyShock;
        else if (h.marketCap === 'Mid Cap') midImpact += pw * capOnlyShock;
        else smallImpact += pw * capOnlyShock;
      }
    }

    const totalPortImpact =
      largeImpact + midImpact + smallImpact + sectorTiltImpact + cashBufferImpact;

    // Top 10 stressed underlying stocks
    const stockStressList = analytics.stocks
      .map((st) => {
        const shockPct = computeHoldingShockPct(st.sector, st.marketCap, params);
        const contribPct = (st.portfolioWeightPct / 100) * shockPct;
        return {
          ...st,
          shockPct: Number(shockPct.toFixed(1)),
          contribPct: Number(contribPct.toFixed(2)),
        };
      })
      .sort((a, b) => a.contribPct - b.contribPct)
      .slice(0, 10);

    // Recovery horizon estimate at trailing 3Y CAGR
    const annualRate = Math.max(0.06, analytics.portfolioReturns.cagr3YPct / 100);
    const recoveryMonths =
      totalPortImpact < -0.5
        ? Math.round((Math.log(1 / (1 + Math.max(-0.85, totalPortImpact / 100))) / Math.log(1 + annualRate)) * 12)
        : 0;

    fundImpacts.sort((a, b) => a.fundShockPct - b.fundShockPct);

    return {
      totalPortImpact: Number(totalPortImpact.toFixed(2)),
      benchShock: Number(benchShock.toFixed(2)),
      relativeBuffer: Number((totalPortImpact - benchShock).toFixed(2)),
      cashTotalPct: Number(cashTotalPct.toFixed(1)),
      recoveryMonths,
      bridge: [
        { label: 'Large Cap Shock', value: Number(largeImpact.toFixed(2)) },
        { label: 'Mid Cap Shock', value: Number(midImpact.toFixed(2)) },
        { label: 'Small Cap Shock', value: Number(smallImpact.toFixed(2)) },
        { label: 'Sector Tilt Adj', value: Number(sectorTiltImpact.toFixed(2)) },
        { label: 'Cash & Debt Buffer', value: Number(cashBufferImpact.toFixed(2)) },
        { label: 'Net Portfolio', value: Number(totalPortImpact.toFixed(2)), isTotal: true },
      ],
      fundImpacts,
      stockStressList,
    };
  }, [funds, config, analytics, params]);

  // SVG Waterfall geometry
  const wf = useMemo(() => {
    const w = 680;
    const h = 250;
    const padL = 48;
    const padR = 20;
    const padT = 22;
    const padB = 34;
    const items = stressResult.bridge;

    const runningVals: number[] = [0];
    let acc = 0;
    for (let i = 0; i < items.length - 1; i++) {
      acc += items[i].value;
      runningVals.push(acc);
    }
    const allY = [...runningVals, stressResult.benchShock, 2, -5];
    const minY = Math.min(...allY) - 4;
    const maxY = Math.max(...allY) + 4;
    const toY = (v: number) => padT + ((maxY - v) / Math.max(1, maxY - minY)) * (h - padT - padB);
    const stepW = (w - padL - padR) / items.length;
    const barW = Math.min(54, stepW * 0.58);

    let cum = 0;
    const bars = items.map((item, idx) => {
      const start = item.isTotal ? 0 : cum;
      const end = item.isTotal ? item.value : cum + item.value;
      if (!item.isTotal) cum = end;
      const yTop = toY(Math.max(start, end));
      const yBot = toY(Math.min(start, end));
      const x = padL + idx * stepW + (stepW - barW) / 2;
      return {
        ...item,
        x,
        y: yTop,
        barH: Math.max(3, yBot - yTop),
        barW,
        cx: x + barW / 2,
      };
    });

    return { w, h, padL, padR, padT, padB, minY, maxY, toY, bars };
  }, [stressResult]);

  const maxFundAbsImpact = Math.max(
    10,
    ...stressResult.fundImpacts.map((f) => Math.abs(f.fundShockPct)),
    Math.abs(stressResult.benchShock)
  );

  return (
    <div className="space-y-6">
      {/* Stress Summary KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-[#11151D] border border-white/[0.08] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-white/[0.07]">
        <div className="p-5">
          <div className="text-xs text-slate-400">Estimated Portfolio Impact</div>
          <div className="mt-1.5 flex items-baseline gap-2.5">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                stressResult.totalPortImpact >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {stressResult.totalPortImpact >= 0 ? '+' : ''}
              {stressResult.totalPortImpact.toFixed(1)}%
            </span>
            <span
              className={`text-xs font-mono tabular-nums font-medium ${
                stressResult.relativeBuffer >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {stressResult.relativeBuffer >= 0 ? '+' : ''}
              {stressResult.relativeBuffer.toFixed(1)}% vs Nifty 500
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-400 font-mono tabular-nums">
            Nifty 500 shock: {stressResult.benchShock >= 0 ? '+' : ''}
            {stressResult.benchShock.toFixed(1)}%
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-400">Portfolio Cash &amp; Debt Cushion</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-teal-400">
              {stressResult.cashTotalPct.toFixed(1)}%
            </span>
            <span className="text-xs text-slate-400">TREPS / Debt / Arb</span>
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Absorbs shock via non-equity holdings
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-400">Est. Recovery Horizon</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-white">
              {stressResult.recoveryMonths > 0 ? `~${stressResult.recoveryMonths} mo` : '0 mo'}
            </span>
            <span className="text-xs text-slate-400">at trailing CAGR</span>
          </div>
          <div className="mt-2 text-xs text-slate-400 tabular-nums">
            Portfolio β {analytics.portfolioReturns.beta.toFixed(2)} · 36M Max DD{' '}
            {analytics.portfolioReturns.maxDrawdownPct.toFixed(1)}%
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-400">Most Vulnerable Fund</div>
          {stressResult.fundImpacts[0] ? (
            <>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-2xl font-semibold font-mono tabular-nums text-white">
                  {stressResult.fundImpacts[0].code}
                </span>
                <span className="text-sm font-mono tabular-nums font-semibold text-red-400">
                  {stressResult.fundImpacts[0].fundShockPct.toFixed(1)}%
                </span>
              </div>
              <div className="mt-2 text-xs text-slate-400 truncate">
                {stressResult.fundImpacts[0].name}
              </div>
            </>
          ) : null}
        </div>
      </section>

      {/* Scenario Selector + Custom Shock Sliders */}
      <section className="bg-[#11151D] border border-white/[0.08] rounded-xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-white/[0.07]">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-teal-400 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-white">
                Macro Scenario Library &amp; Custom Factor Sandbox
              </h2>
              <p className="text-xs text-slate-400">
                Select a historical stress regime or drag factor sliders to stress-test live SEBI holdings and beta
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => selectPreset(STRESS_PRESETS[0])}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/[0.04] border border-white/[0.09] rounded-md hover:bg-white/[0.08] self-start transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            Reset Scenario
          </button>
        </div>

        {/* Preset Scenario Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {STRESS_PRESETS.map((preset) => {
            const active = selectedPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectPreset(preset)}
                className={`text-left p-3 rounded-lg border transition-colors ${
                  active
                    ? 'bg-teal-500/12 border-teal-400/50 text-white'
                    : 'bg-[#0C1017] border-white/[0.06] text-slate-300 hover:bg-white/[0.04] hover:border-white/[0.15]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">{preset.name}</span>
                  <span className="text-[11px] font-mono tabular-nums text-red-400">
                    {preset.params.marketShockPct}%
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1">{preset.subtitle}</div>
              </button>
            );
          })}
        </div>

        {/* Custom Interactive Sliders */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 pt-2 border-t border-white/[0.07]">
          {[
            {
              key: 'marketShockPct' as const,
              label: 'Broad Market Shock (Nifty 500)',
              min: -55,
              max: 20,
              val: params.marketShockPct,
            },
            {
              key: 'smidSpreadPct' as const,
              label: 'Mid & Small-Cap Extra Spread',
              min: -25,
              max: 15,
              val: params.smidSpreadPct,
            },
            {
              key: 'financialsDeltaPct' as const,
              label: 'Financials Sector Shock Delta',
              min: -25,
              max: 15,
              val: params.financialsDeltaPct,
            },
            {
              key: 'techDeltaPct' as const,
              label: 'IT / Technology Sector Delta',
              min: -25,
              max: 20,
              val: params.techDeltaPct,
            },
            {
              key: 'industrialsDeltaPct' as const,
              label: 'Industrials & Cyclicals Delta',
              min: -25,
              max: 15,
              val: params.industrialsDeltaPct,
            },
            {
              key: 'defensiveDeltaPct' as const,
              label: 'Healthcare & Staples Buffer',
              min: -15,
              max: 20,
              val: params.defensiveDeltaPct,
            },
          ].map((sl) => (
            <div key={sl.key} className="p-3 bg-[#0C1017] rounded-lg">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-slate-300 font-medium">{sl.label}</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    sl.val >= 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {sl.val >= 0 ? '+' : ''}
                  {sl.val}%
                </span>
              </div>
              <input
                type="range"
                min={sl.min}
                max={sl.max}
                step={1}
                value={sl.val}
                onChange={(e) => updateParam(sl.key, Number(e.target.value))}
                className="w-full accent-teal-400 cursor-pointer"
              />
            </div>
          ))}
        </div>
      </section>

      {/* Waterfall Bridge + Per-Fund Vulnerability */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Stress Decomposition Waterfall SVG */}
        <section className="xl:col-span-6 bg-[#11151D] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-between">
          <div className="pb-3 border-b border-white/[0.07]">
            <h2 className="text-base font-semibold text-white">
              Stress Drawdown Decomposition Bridge
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              How market-cap tiers, active sector tilts, and cash cushion combine into net impact vs Nifty 500
            </p>
          </div>

          <div className="mt-4 w-full">
            <svg
              viewBox={`0 0 ${wf.w} ${wf.h}`}
              className="w-full h-auto overflow-visible select-none"
              onMouseLeave={() => setHoverBridgeIdx(null)}
            >
              {/* Zero line */}
              <line
                x1={wf.padL}
                x2={wf.w - wf.padR}
                y1={wf.toY(0)}
                y2={wf.toY(0)}
                stroke="rgba(255,255,255,0.25)"
                strokeWidth="1"
              />

              {/* Nifty 500 Reference Line */}
              <line
                x1={wf.padL}
                x2={wf.w - wf.padR}
                y1={wf.toY(stressResult.benchShock)}
                y2={wf.toY(stressResult.benchShock)}
                stroke="#38bdf8"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
              <text
                x={wf.w - wf.padR}
                y={wf.toY(stressResult.benchShock) - 6}
                textAnchor="end"
                className="fill-sky-400 text-[10px] font-mono"
              >
                Nifty 500 ({stressResult.benchShock.toFixed(1)}%)
              </text>

              {/* Y Ticks */}
              {Array.from({ length: 5 }, (_, i) => {
                const v = wf.minY + ((wf.maxY - wf.minY) * i) / 4;
                const y = wf.toY(v);
                return (
                  <text
                    key={i}
                    x={wf.padL - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-400 text-[10px] font-mono"
                  >
                    {v.toFixed(0)}%
                  </text>
                );
              })}

              {/* Waterfall Bars */}
              {wf.bars.map((b, idx) => {
                const isHover = hoverBridgeIdx === idx;
                const fill = b.isTotal
                  ? '#2dd4bf'
                  : b.value >= 0
                  ? '#10b981'
                  : '#ef4444';
                return (
                  <g
                    key={b.label}
                    onMouseEnter={() => setHoverBridgeIdx(idx)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={b.x}
                      y={b.y}
                      width={b.barW}
                      height={b.barH}
                      rx="4"
                      fill={fill}
                      fillOpacity={isHover ? 0.95 : 0.78}
                      stroke={isHover ? '#ffffff' : 'none'}
                      strokeWidth="1"
                    />
                    <text
                      x={b.cx}
                      y={b.value >= 0 && !b.isTotal ? b.y - 6 : b.y + b.barH + 13}
                      textAnchor="middle"
                      className="fill-white text-[10px] font-mono font-semibold"
                    >
                      {b.value >= 0 ? '+' : ''}
                      {b.value.toFixed(1)}%
                    </text>
                    <text
                      x={b.cx}
                      y={wf.h - 8}
                      textAnchor="middle"
                      className="fill-slate-400 text-[9.5px] font-sans"
                    >
                      {b.label.replace(' Shock', '').replace(' Buffer', '')}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        {/* Per-Fund Vulnerability Ranking */}
        <section className="xl:col-span-6 bg-[#11151D] border border-white/[0.08] rounded-xl p-5">
          <div className="pb-3 border-b border-white/[0.07]">
            <h2 className="text-base font-semibold text-white">
              Per-Fund Stress Impact &amp; Drawdown Resilience
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Ranked from highest drawdown sensitivity to most defensive cushion
            </p>
          </div>

          <div className="mt-4 space-y-2.5">
            {stressResult.fundImpacts.map((f) => {
              const barPct = (Math.abs(f.fundShockPct) / maxFundAbsImpact) * 100;
              const isPos = f.fundShockPct >= 0;
              const beatsBench = f.fundShockPct > stressResult.benchShock;
              return (
                <div key={f.fundId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="truncate pr-3">
                      <span className="font-mono font-semibold text-teal-300">{f.code}</span>
                      <span className="text-slate-200 ml-2">{f.name}</span>
                      <span className="text-slate-500 ml-1.5 font-mono text-[11px]">
                        ({f.allocPct.toFixed(1)}% wt · β {f.beta.toFixed(2)})
                      </span>
                    </div>
                    <div className="font-mono tabular-nums shrink-0 flex items-center gap-3">
                      <span className="text-[11px] text-slate-400">
                        contrib {f.portContribPct >= 0 ? '+' : ''}
                        {f.portContribPct.toFixed(2)}%
                      </span>
                      <span
                        className={`font-semibold w-14 text-right ${
                          isPos
                            ? 'text-emerald-400'
                            : beatsBench
                            ? 'text-amber-300'
                            : 'text-red-400'
                        }`}
                      >
                        {isPos ? '+' : ''}
                        {f.fundShockPct.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="h-2 bg-white/[0.06] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isPos
                          ? 'bg-emerald-400'
                          : beatsBench
                          ? 'bg-amber-400'
                          : 'bg-red-500'
                      }`}
                      style={{ width: `${Math.min(100, barPct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Worst-Hit Underlying Equities Under This Scenario */}
      <section className="bg-[#11151D] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07]">
          <h2 className="text-base font-semibold text-white">
            Top 10 Most Exposed Look-Through Holdings Under Active Scenario
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Ranked by estimated portfolio drawdown contribution based on your combined stock weight, cap tier, and sector
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.07] bg-white/[0.02] text-[11px] font-medium text-slate-400">
                <th className="py-2.5 pl-5 pr-3">Security</th>
                <th className="py-2.5 px-3">Sector · Cap Tier</th>
                <th className="py-2.5 px-3 text-right">Portfolio Weight</th>
                <th className="py-2.5 px-3 text-right">Scenario Shock</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Portfolio Drawdown Impact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-sm">
              {stressResult.stockStressList.map((st) => (
                <tr key={st.ticker} className="hover:bg-white/[0.03]">
                  <td className="py-2.5 pl-5 pr-3">
                    <span className="font-medium text-slate-100">{st.name}</span>
                    <span className="ml-2 font-mono text-xs text-slate-400">
                      {st.displaySymbol}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-400">
                    {st.sector} · {st.marketCap}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                    {st.portfolioWeightPct.toFixed(2)}%
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                      st.shockPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {st.shockPct >= 0 ? '+' : ''}
                    {st.shockPct.toFixed(1)}%
                  </td>
                  <td
                    className={`py-2.5 pl-3 pr-5 text-right font-mono tabular-nums font-semibold ${
                      st.contribPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {st.contribPct >= 0 ? '+' : ''}
                    {st.contribPct.toFixed(2)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
