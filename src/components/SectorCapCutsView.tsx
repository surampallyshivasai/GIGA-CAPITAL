import React, { useMemo, useState } from 'react';
import type {
  LivePortfolioConfig,
  MarketCapTier,
  MutualFund,
  PortfolioAnalytics,
  SectorName,
} from '../types/portfolio';

interface SectorCapCutsViewProps {
  config: LivePortfolioConfig;
  funds: MutualFund[];
  analytics: PortfolioAnalytics;
}

const CAP_COLORS: Record<MarketCapTier, { stroke: string; bg: string; text: string }> = {
  'Large Cap': { stroke: '#e2e8f0', bg: 'bg-slate-200', text: 'text-slate-200' },
  'Mid Cap': { stroke: '#2dd4bf', bg: 'bg-teal-400', text: 'text-teal-300' },
  'Small Cap': { stroke: '#38bdf8', bg: 'bg-sky-400', text: 'text-sky-300' },
  'Cash & Debt': { stroke: '#475569', bg: 'bg-slate-600', text: 'text-slate-400' },
};

function buildDonutArcs(
  items: { tier: MarketCapTier; pct: number }[],
  radius: number
): { tier: MarketCapTier; pct: number; dasharray: string; dashoffset: number }[] {
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;
  return items.map((item) => {
    const length = (Math.max(0, item.pct) / 100) * circumference;
    const offset = -cumulative;
    cumulative += length;
    return {
      tier: item.tier,
      pct: item.pct,
      dasharray: `${length.toFixed(2)} ${circumference.toFixed(2)}`,
      dashoffset: Number(offset.toFixed(2)),
    };
  });
}

export const SectorCapCutsView: React.FC<SectorCapCutsViewProps> = ({
  config,
  funds,
  analytics,
}) => {
  const [hoveredSector, setHoveredSector] = useState<SectorName | null>(null);
  const [hoveredCap, setHoveredCap] = useState<MarketCapTier | null>(null);
  const [hoveredFundId, setHoveredFundId] = useState<string | null>(null);

  const equitySectors = analytics.sectors.filter((s) => s.sector !== 'Cash, Debt & Hedges');
  const maxAbsDelta = Math.max(5, ...equitySectors.map((s) => Math.abs(s.activeDeltaPct)));
  const maxSectorPct = Math.max(
    10,
    ...analytics.sectors.map((s) => Math.max(s.portfolioPct, s.benchmarkPct))
  );

  const fundCapRows = useMemo(
    () =>
      funds.map((f) => {
        const sums: Record<MarketCapTier, number> = {
          'Large Cap': 0,
          'Mid Cap': 0,
          'Small Cap': 0,
          'Cash & Debt': 0,
        };
        for (const h of f.holdings) {
          sums[h.marketCap] += h.weightPct;
        }
        return { fund: f, sums };
      }),
    [funds]
  );

  const outerArcs = useMemo(
    () =>
      buildDonutArcs(
        analytics.marketCaps.map((c) => ({ tier: c.tier, pct: c.portfolioPct })),
        72
      ),
    [analytics.marketCaps]
  );

  const innerArcs = useMemo(
    () =>
      buildDonutArcs(
        analytics.marketCaps.map((c) => ({ tier: c.tier, pct: c.benchmarkPct })),
        50
      ),
    [analytics.marketCaps]
  );

  const focusedCap = hoveredCap
    ? analytics.marketCaps.find((c) => c.tier === hoveredCap) ?? analytics.marketCaps[0]
    : analytics.marketCaps[0];

  return (
    <div className="space-y-6">
      {/* Row 1: Interactive Diverging Sector Tilts + Dual-Bar Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-5 bg-[#11151D] border border-white/[0.08] rounded-xl p-5">
          <div className="pb-3 border-b border-white/[0.07]">
            <h2 className="text-base font-semibold text-white">
              Active Sector Tilt vs {config.benchmark.name}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Hover any sector bar to cross-highlight exposure: overweight (green, +) vs underweight (red, −)
            </p>
          </div>

          <div className="mt-4 space-y-3">
            {equitySectors.map((s) => {
              const barPct = (Math.abs(s.activeDeltaPct) / maxAbsDelta) * 50;
              const isOver = s.activeDeltaPct >= 0;
              const isFocused = hoveredSector === s.sector;
              return (
                <div
                  key={s.sector}
                  onMouseEnter={() => setHoveredSector(s.sector)}
                  onMouseLeave={() => setHoveredSector(null)}
                  className={`p-1.5 -mx-1.5 rounded-lg transition-colors cursor-pointer ${
                    isFocused ? 'bg-white/[0.05]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-200 truncate pr-2">
                      {s.sector}
                      {isFocused && (
                        <span className="ml-2 font-mono text-[11px] text-slate-400">
                          ({s.portfolioPct.toFixed(1)}% vs {s.benchmarkPct.toFixed(1)}%)
                        </span>
                      )}
                    </span>
                    <span
                      className={`font-mono tabular-nums font-semibold shrink-0 ${
                        isOver ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {isOver ? '+' : ''}
                      {s.activeDeltaPct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="relative h-3 bg-white/[0.06] rounded-full overflow-hidden">
                    <div
                      className="absolute top-0 bottom-0 w-px bg-white/35 left-1/2 z-10"
                      aria-hidden="true"
                    />
                    {isOver ? (
                      <div
                        className="absolute top-0 bottom-0 bg-emerald-500 rounded-r-full transition-all duration-300"
                        style={{ left: '50%', width: `${barPct}%` }}
                      />
                    ) : (
                      <div
                        className="absolute top-0 bottom-0 bg-red-500 rounded-l-full transition-all duration-300"
                        style={{ left: `${50 - barPct}%`, width: `${barPct}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="xl:col-span-7 bg-[#11151D] border border-white/[0.08] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-white/[0.07] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">
                Portfolio vs {config.benchmark.name} Sector Comparison
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Dual-track sector exposure with benchmark tick markers
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-400 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2 rounded-xs bg-teal-400 inline-block" /> Portfolio
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2 rounded-xs bg-slate-500 inline-block" /> Nifty 500
              </span>
            </div>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.07] bg-white/[0.02] text-[11px] font-medium text-slate-400">
                  <th className="py-2.5 pl-5 pr-3">Sector</th>
                  <th className="py-2.5 px-3 w-44 hidden sm:table-cell">Exposure vs Bench</th>
                  <th className="py-2.5 px-3 text-right">Portfolio %</th>
                  <th className="py-2.5 px-3 text-right">Nifty 500 %</th>
                  <th className="py-2.5 px-3 text-right">Active Tilt</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Stocks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {analytics.sectors.map((s) => {
                  const isFocused = hoveredSector === s.sector;
                  const portBar = (s.portfolioPct / maxSectorPct) * 100;
                  const benchBar = (s.benchmarkPct / maxSectorPct) * 100;
                  return (
                    <tr
                      key={s.sector}
                      onMouseEnter={() => setHoveredSector(s.sector)}
                      onMouseLeave={() => setHoveredSector(null)}
                      className={`transition-colors ${
                        isFocused ? 'bg-white/[0.05]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="py-2.5 pl-5 pr-3 font-medium text-slate-100">{s.sector}</td>
                      <td className="py-2.5 px-3 hidden sm:table-cell">
                        <div className="space-y-1">
                          <div className="h-1.5 bg-white/[0.05] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-teal-400 rounded-full"
                              style={{ width: `${Math.min(100, portBar)}%` }}
                            />
                          </div>
                          <div className="h-1 bg-white/[0.04] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-slate-500 rounded-full"
                              style={{ width: `${Math.min(100, benchBar)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-100">
                        {s.portfolioPct.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400">
                        {s.benchmarkPct.toFixed(2)}%
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                          s.activeDeltaPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {s.activeDeltaPct >= 0 ? '+' : ''}
                        {s.activeDeltaPct.toFixed(2)}%
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums text-slate-400">
                        {s.sector === 'Cash, Debt & Hedges' ? '—' : s.stockCount}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Row 2: Interactive Dual-Ring Cap Donut + Interactive Per-Fund Drift */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-5 bg-[#11151D] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-between">
          <div className="pb-3 border-b border-white/[0.07]">
            <h2 className="text-base font-semibold text-white">
              SEBI Market-Cap Dual Ring vs Nifty 500
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Outer ring: Portfolio allocation · Inner ring: Nifty 500 baseline (hover to inspect)
            </p>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            {/* Dual-Ring SVG Donut */}
            <div className="sm:col-span-6 flex items-center justify-center">
              <svg width="196" height="196" viewBox="0 0 196 196" className="select-none">
                <g transform="translate(98, 98) rotate(-90)">
                  {/* Outer Ring: Portfolio */}
                  {outerArcs.map((arc) => {
                    const isHover = hoveredCap === arc.tier;
                    const dimmed = hoveredCap !== null && !isHover;
                    return (
                      <circle
                        key={`out-${arc.tier}`}
                        r={72}
                        cx={0}
                        cy={0}
                        fill="transparent"
                        stroke={CAP_COLORS[arc.tier].stroke}
                        strokeWidth={isHover ? 19 : 15}
                        strokeDasharray={arc.dasharray}
                        strokeDashoffset={arc.dashoffset}
                        opacity={dimmed ? 0.35 : 1}
                        className="transition-all duration-200 cursor-pointer"
                        onMouseEnter={() => setHoveredCap(arc.tier)}
                        onMouseLeave={() => setHoveredCap(null)}
                      />
                    );
                  })}
                  {/* Inner Ring: Nifty 500 */}
                  {innerArcs.map((arc) => {
                    const isHover = hoveredCap === arc.tier;
                    const dimmed = hoveredCap !== null && !isHover;
                    return (
                      <circle
                        key={`in-${arc.tier}`}
                        r={50}
                        cx={0}
                        cy={0}
                        fill="transparent"
                        stroke={CAP_COLORS[arc.tier].stroke}
                        strokeWidth={isHover ? 11 : 8}
                        strokeDasharray={arc.dasharray}
                        strokeDashoffset={arc.dashoffset}
                        opacity={dimmed ? 0.2 : 0.55}
                        className="transition-all duration-200 cursor-pointer"
                        onMouseEnter={() => setHoveredCap(arc.tier)}
                        onMouseLeave={() => setHoveredCap(null)}
                      />
                    );
                  })}
                </g>

                {focusedCap && (
                  <g textAnchor="middle">
                    <text x="98" y="84" className="fill-slate-400 text-[10px] font-medium">
                      {focusedCap.tier}
                    </text>
                    <text x="98" y="105" className="fill-white text-[18px] font-bold font-mono">
                      {focusedCap.portfolioPct.toFixed(1)}%
                    </text>
                    <text
                      x="98"
                      y="122"
                      className={`text-[10px] font-mono font-semibold ${
                        focusedCap.activeDeltaPct >= 0 ? 'fill-emerald-400' : 'fill-red-400'
                      }`}
                    >
                      {focusedCap.activeDeltaPct >= 0 ? '+' : ''}
                      {focusedCap.activeDeltaPct.toFixed(1)}% vs bench
                    </text>
                  </g>
                )}
              </svg>
            </div>

            {/* Interactive Cap Legend Rows */}
            <div className="sm:col-span-6 divide-y divide-white/[0.06]">
              {analytics.marketCaps.map((cap) => {
                const isHover = hoveredCap === cap.tier;
                const colors = CAP_COLORS[cap.tier];
                return (
                  <div
                    key={cap.tier}
                    onMouseEnter={() => setHoveredCap(cap.tier)}
                    onMouseLeave={() => setHoveredCap(null)}
                    className={`py-2.5 px-2 -mx-2 rounded-md cursor-pointer transition-colors ${
                      isHover ? 'bg-white/[0.05]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 font-medium text-slate-100">
                        <span className={`w-2.5 h-2.5 rounded-xs ${colors.bg}`} />
                        {cap.tier}
                      </span>
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          cap.activeDeltaPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {cap.activeDeltaPct >= 0 ? '+' : ''}
                        {cap.activeDeltaPct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400 mt-1 pl-4">
                      <span>Port: {cap.portfolioPct.toFixed(1)}%</span>
                      <span>Bench: {cap.benchmarkPct.toFixed(1)}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="xl:col-span-7 bg-[#11151D] border border-white/[0.08] rounded-xl p-5">
          <div className="pb-3 border-b border-white/[0.07] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">
                Per-Fund Underlying Market-Cap Drift
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Hover any fund bar or cap tier to highlight true exposure across SEBI disclosures
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-300 whitespace-nowrap shrink-0">
              {(['Large Cap', 'Mid Cap', 'Small Cap', 'Cash & Debt'] as MarketCapTier[]).map(
                (tier) => (
                  <button
                    key={tier}
                    type="button"
                    onMouseEnter={() => setHoveredCap(tier)}
                    onMouseLeave={() => setHoveredCap(null)}
                    className={`inline-flex items-center gap-1.5 transition-opacity ${
                      hoveredCap && hoveredCap !== tier ? 'opacity-40' : 'opacity-100'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-xs ${CAP_COLORS[tier].bg} inline-block`} />
                    {tier.replace(' Cap', '')}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {fundCapRows.map(({ fund, sums }) => {
              const isHoveredFund = hoveredFundId === fund.id;
              return (
                <div
                  key={fund.id}
                  onMouseEnter={() => setHoveredFundId(fund.id)}
                  onMouseLeave={() => setHoveredFundId(null)}
                  className={`p-1.5 -mx-1.5 rounded-lg transition-colors ${
                    !fund.active ? 'opacity-35' : isHoveredFund ? 'bg-white/[0.04]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <div className="truncate pr-3">
                      <span className="font-mono font-medium text-teal-300">{fund.code}</span>
                      <span className="text-slate-200 ml-2">{fund.name}</span>
                    </div>
                    <div className="font-mono tabular-nums text-[11px] text-slate-300 shrink-0">
                      {isHoveredFund
                        ? `L ${sums['Large Cap'].toFixed(1)}% · M ${sums['Mid Cap'].toFixed(
                            1
                          )}% · S ${sums['Small Cap'].toFixed(1)}% · C ${sums[
                            'Cash & Debt'
                          ].toFixed(1)}%`
                        : `${sums['Large Cap'].toFixed(0)} / ${sums['Mid Cap'].toFixed(
                            0
                          )} / ${sums['Small Cap'].toFixed(0)} / ${sums['Cash & Debt'].toFixed(0)}`}
                    </div>
                  </div>
                  <div className="h-3 w-full bg-white/[0.06] rounded-full overflow-hidden flex gap-px">
                    {(['Large Cap', 'Mid Cap', 'Small Cap', 'Cash & Debt'] as MarketCapTier[]).map(
                      (tier) => (
                        <div
                          key={tier}
                          onMouseEnter={() => setHoveredCap(tier)}
                          onMouseLeave={() => setHoveredCap(null)}
                          className={`h-full transition-opacity ${CAP_COLORS[tier].bg} ${
                            hoveredCap && hoveredCap !== tier ? 'opacity-35' : 'opacity-100'
                          }`}
                          style={{ width: `${sums[tier]}%` }}
                          title={`${fund.code} ${tier}: ${sums[tier].toFixed(1)}%`}
                        />
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
