import React, { useMemo, useState } from 'react';
import { BarChart2, ChevronDown, ChevronRight, LayoutGrid, Search } from 'lucide-react';
import type { CombinedStockExposure, MarketCapTier, PortfolioAnalytics, SectorName } from '../types/portfolio';

interface StockLookThroughViewProps {
  analytics: PortfolioAnalytics;
}

function getCapFill(cap: MarketCapTier): { bar: string; block: string; text: string } {
  if (cap === 'Large Cap') {
    return {
      bar: 'bg-teal-400',
      block: 'bg-teal-500/18 border-teal-400/35 hover:bg-teal-500/28 hover:border-teal-300',
      text: 'text-teal-300',
    };
  }
  if (cap === 'Mid Cap') {
    return {
      bar: 'bg-sky-400',
      block: 'bg-sky-500/18 border-sky-400/35 hover:bg-sky-500/28 hover:border-sky-300',
      text: 'text-sky-300',
    };
  }
  return {
    bar: 'bg-amber-400',
    block: 'bg-amber-500/18 border-amber-400/35 hover:bg-amber-500/28 hover:border-amber-300',
    text: 'text-amber-300',
  };
}

export const StockLookThroughView: React.FC<StockLookThroughViewProps> = ({ analytics }) => {
  const [search, setSearch] = useState('');
  const [sectorFilter, setSectorFilter] = useState<'All' | SectorName>('All');
  const [capFilter, setCapFilter] = useState<'All' | MarketCapTier>('All');
  const [minFunds, setMinFunds] = useState<number>(1);
  const [chartMode, setChartMode] = useState<'treemap' | 'bars'>('treemap');
  const [hoveredStock, setHoveredStock] = useState<CombinedStockExposure | null>(null);
  const [expandedTicker, setExpandedTicker] = useState<string | null>(
    analytics.stocks[0]?.ticker ?? null
  );

  const sectors = useMemo(
    () => Array.from(new Set(analytics.stocks.map((s) => s.sector))).sort(),
    [analytics.stocks]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return analytics.stocks.filter((s) => {
      if (
        q &&
        !s.name.toLowerCase().includes(q) &&
        !s.displaySymbol.toLowerCase().includes(q) &&
        !s.ticker.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (sectorFilter !== 'All' && s.sector !== sectorFilter) return false;
      if (capFilter !== 'All' && s.marketCap !== capFilter) return false;
      if (s.fundCount < minFunds) return false;
      return true;
    });
  }, [analytics.stocks, search, sectorFilter, capFilter, minFunds]);

  const topVisualStocks = useMemo(() => filtered.slice(0, 15), [filtered]);
  const maxStockWeight = useMemo(
    () => Math.max(0.5, ...topVisualStocks.map((s) => s.portfolioWeightPct)),
    [topVisualStocks]
  );

  const multiFundCount = useMemo(
    () => analytics.stocks.filter((s) => s.fundCount >= 3).length,
    [analytics.stocks]
  );

  const filteredWeightSum = useMemo(
    () => filtered.reduce((sum, s) => sum + s.portfolioWeightPct, 0),
    [filtered]
  );

  const inspectStock = hoveredStock ?? topVisualStocks[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Top 5 KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-5 bg-[#11151D] border border-white/[0.08] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-white/[0.07]">
        <div className="p-4">
          <div className="text-xs text-slate-400">Unique Equities</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-white">
            {analytics.uniqueStockCount}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-400">Effective N (1 / HHI)</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-white">
            {analytics.effectiveNumStocks}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-400">Top 5 Concentration</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-white">
            {analytics.top5ConcentrationPct.toFixed(1)}%
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-400">Top 10 Concentration</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-white">
            {analytics.top10ConcentrationPct.toFixed(1)}%
          </div>
        </div>
        <div className="p-4 col-span-2 lg:col-span-1">
          <div className="text-xs text-slate-400">Held in 3+ Funds</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-teal-400">
            {multiFundCount} stocks
          </div>
        </div>
      </section>

      {/* Interactive Top-15 Equity Weight Graphic */}
      {topVisualStocks.length > 0 && (
        <section className="bg-[#11151D] border border-white/[0.08] rounded-xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-white/[0.07]">
            <div>
              <h2 className="text-base font-semibold text-white">
                Top {topVisualStocks.length} Look-Through Equity Concentration Map
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Hover any holding to inspect fund overlap attribution, or click to highlight and expand in the table below
              </p>
            </div>
            <div className="flex items-center gap-3 self-start sm:self-auto">
              <div className="hidden md:flex items-center gap-3 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-teal-400 inline-block" /> Large Cap
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-sky-400 inline-block" /> Mid Cap
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-400 inline-block" /> Small Cap
                </span>
              </div>
              <div className="flex items-center p-0.5 bg-[#090B10] border border-white/[0.07] rounded-md">
                <button
                  type="button"
                  onClick={() => setChartMode('treemap')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    chartMode === 'treemap'
                      ? 'bg-white/[0.12] text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                  Blocks
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('bars')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    chartMode === 'bars'
                      ? 'bg-white/[0.12] text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <BarChart2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Pareto Bars
                </button>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            <div className="xl:col-span-8">
              {chartMode === 'treemap' ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2">
                  {topVisualStocks.map((st, idx) => {
                    const style = getCapFill(st.marketCap);
                    const isSelected = expandedTicker === st.ticker;
                    const isLargeTile = idx < 2;
                    return (
                      <button
                        key={st.ticker}
                        type="button"
                        onMouseEnter={() => setHoveredStock(st)}
                        onClick={() => setExpandedTicker(st.ticker)}
                        className={`text-left p-3 rounded-lg border transition-all flex flex-col justify-between min-h-[82px] ${
                          style.block
                        } ${isLargeTile ? 'sm:col-span-2' : ''} ${
                          isSelected ? 'ring-1 ring-white' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-white truncate">
                            {st.displaySymbol}
                          </span>
                          <span className="font-mono text-[11px] text-slate-300 shrink-0">
                            {st.fundCount}F
                          </span>
                        </div>
                        <div className="mt-2">
                          <div className="text-[11px] text-slate-300 truncate">{st.name}</div>
                          <div className="text-base font-semibold font-mono tabular-nums text-white mt-0.5">
                            {st.portfolioWeightPct.toFixed(2)}%
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2">
                  {topVisualStocks.map((st) => {
                    const style = getCapFill(st.marketCap);
                    const widthPct = (st.portfolioWeightPct / maxStockWeight) * 100;
                    const isSelected = expandedTicker === st.ticker;
                    return (
                      <button
                        key={st.ticker}
                        type="button"
                        onMouseEnter={() => setHoveredStock(st)}
                        onClick={() => setExpandedTicker(st.ticker)}
                        className={`w-full text-left flex items-center gap-3 px-2 py-1 rounded transition-colors ${
                          isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        <span className="w-24 font-mono text-xs font-medium text-slate-200 truncate shrink-0">
                          {st.displaySymbol}
                        </span>
                        <div className="flex-1 h-3 bg-white/[0.05] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${style.bar}`}
                            style={{ width: `${Math.max(4, widthPct)}%` }}
                          />
                        </div>
                        <span className="w-10 text-right font-mono text-[11px] text-slate-400 shrink-0">
                          {st.fundCount}F
                        </span>
                        <span className="w-14 text-right font-mono tabular-nums text-xs font-semibold text-white shrink-0">
                          {st.portfolioWeightPct.toFixed(2)}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Live Stock Attribution Spotlight */}
            <div className="xl:col-span-4 bg-[#0C1017] rounded-xl p-4 flex flex-col justify-between">
              {inspectStock ? (
                <>
                  <div>
                    <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/[0.07]">
                      <div className="min-w-0">
                        <div className="text-[11px] font-mono text-teal-400">
                          {inspectStock.displaySymbol} · {inspectStock.marketCap}
                        </div>
                        <div className="text-sm font-semibold text-white mt-0.5 truncate">
                          {inspectStock.name}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">{inspectStock.sector}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xl font-semibold font-mono tabular-nums text-white">
                          {inspectStock.portfolioWeightPct.toFixed(2)}%
                        </div>
                        <div className="text-[11px] text-slate-400">
                          in {inspectStock.fundCount}/{analytics.activeFundCount} funds
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 space-y-2 max-h-56 overflow-y-auto pr-1">
                      {inspectStock.contributors.map((c) => {
                        const shareOfStock =
                          inspectStock.portfolioWeightPct > 0
                            ? (c.contributionPct / inspectStock.portfolioWeightPct) * 100
                            : 0;
                        return (
                          <div key={c.fundId} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-mono text-slate-200">
                                {c.fundCode}{' '}
                                <span className="text-slate-500">
                                  ({c.stockWeightInFundPct.toFixed(1)}% weight)
                                </span>
                              </span>
                              <span className="font-mono tabular-nums text-teal-300 font-medium">
                                +{c.contributionPct.toFixed(2)}%
                              </span>
                            </div>
                            <div className="h-1.5 bg-white/[0.05] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-teal-400 rounded-full"
                                style={{ width: `${Math.min(100, shareOfStock)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-white/[0.07] text-[11px] text-slate-400">
                    Click any block or bar to expand full attribution row below.
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </section>
      )}

      {/* Filterable Stock Look-Through Table */}
      <section className="bg-[#11151D] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-white/[0.07] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search symbol or company name..."
              className="w-full pl-9 pr-3 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 bg-[#090B10] border border-white/[0.09] rounded-md focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sectorFilter}
              onChange={(e) => setSectorFilter(e.target.value as 'All' | SectorName)}
              aria-label="Filter by sector"
              className="px-2.5 py-1.5 text-xs font-medium bg-[#090B10] border border-white/[0.09] rounded-md text-slate-200 focus:border-teal-400 focus:outline-none"
            >
              <option value="All">All Sectors</option>
              {sectors.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>

            <div className="flex items-center p-0.5 bg-[#090B10] border border-white/[0.07] rounded-md">
              {(['All', 'Large Cap', 'Mid Cap', 'Small Cap'] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setCapFilter(tier)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    capFilter === tier
                      ? 'bg-white/[0.12] text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {tier === 'All' ? 'All Caps' : tier.replace(' Cap', '')}
                </button>
              ))}
            </div>

            <div className="flex items-center p-0.5 bg-[#090B10] border border-white/[0.07] rounded-md">
              {[
                { label: '1+ Funds', val: 1 },
                { label: '3+ Funds', val: 3 },
                { label: '5+ Funds', val: 5 },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setMinFunds(opt.val)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    minFunds === opt.val
                      ? 'bg-white/[0.12] text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="px-5 py-2.5 bg-white/[0.02] border-b border-white/[0.07] flex items-center justify-between text-xs text-slate-400">
          <span>
            Showing <span className="font-mono font-medium text-slate-200">{filtered.length}</span>{' '}
            stocks (click any row to expand fund-level attribution)
          </span>
          <span className="font-mono tabular-nums">
            Filtered exposure: <strong className="text-slate-100">{filteredWeightSum.toFixed(2)}%</strong>
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-200">No stocks match your active filters.</p>
            <p className="text-xs text-slate-400 mt-1">
              Clear your search query or reset the sector/market-cap filter to inspect all look-through holdings.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSectorFilter('All');
                setCapFilter('All');
                setMinFunds(1);
              }}
              className="mt-4 px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-teal-400 rounded-md hover:bg-teal-300 transition-colors"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.07] text-[11px] font-medium text-slate-400 bg-white/[0.02]">
                  <th className="py-2.5 pl-5 pr-2 w-8" />
                  <th className="py-2.5 px-3">Stock &amp; Symbol</th>
                  <th className="py-2.5 px-3">Sector · Market Cap</th>
                  <th className="py-2.5 px-3 text-right">Funds Holding</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Combined Weight</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {filtered.map((stock) => {
                  const isExpanded = expandedTicker === stock.ticker;
                  const capStyle = getCapFill(stock.marketCap);
                  return (
                    <React.Fragment key={stock.ticker}>
                      <tr
                        onClick={() =>
                          setExpandedTicker(isExpanded ? null : stock.ticker)
                        }
                        className={`cursor-pointer transition-colors hover:bg-white/[0.03] ${
                          isExpanded ? 'bg-white/[0.04]' : ''
                        }`}
                      >
                        <td className="py-2.5 pl-5 pr-2 text-slate-400">
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4 text-teal-400" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="w-4 h-4" aria-hidden="true" />
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-medium text-slate-100">{stock.name}</span>
                          <span className="ml-2 font-mono text-xs text-slate-400">
                            {stock.displaySymbol}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-400">
                          {stock.sector} · <span className={capStyle.text}>{stock.marketCap}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                          {stock.fundCount} / {analytics.activeFundCount}
                        </td>
                        <td className="py-2.5 pl-3 pr-5 text-right">
                          <div className="inline-flex items-center justify-end gap-2.5">
                            <div className="w-24 h-1.5 bg-white/[0.08] rounded-full overflow-hidden hidden sm:block">
                              <div
                                className={`h-full rounded-full ${capStyle.bar}`}
                                style={{
                                  width: `${Math.min(100, (stock.portfolioWeightPct / maxStockWeight) * 100)}%`,
                                }}
                              />
                            </div>
                            <span className="font-mono tabular-nums font-semibold text-white w-14 text-right">
                              {stock.portfolioWeightPct.toFixed(2)}%
                            </span>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-[#0D1118]">
                          <td colSpan={5} className="px-10 py-3.5 border-t border-white/[0.06]">
                            <div className="text-xs font-medium text-slate-300 mb-2.5">
                              Fund-by-Fund Look-Through Attribution for {stock.name}
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-8 gap-y-2">
                              {stock.contributors.map((c) => (
                                <div
                                  key={c.fundId}
                                  className="flex items-center justify-between py-1.5 border-b border-white/[0.06] text-xs"
                                >
                                  <div className="min-w-0 pr-2">
                                    <span className="font-mono font-medium text-teal-300">
                                      {c.fundCode}
                                    </span>{' '}
                                    <span className="text-slate-400 truncate">
                                      ({c.stockWeightInFundPct.toFixed(2)}% in fund)
                                    </span>
                                  </div>
                                  <div className="font-mono tabular-nums text-slate-100 shrink-0">
                                    +{c.contributionPct.toFixed(2)}%
                                  </div>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
