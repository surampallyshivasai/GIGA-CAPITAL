import type { LivePortfolioConfig, MutualFund, PortfolioAnalytics } from '../types/portfolio';

export function buildPortfolioSnapshot(
  config: LivePortfolioConfig,
  analytics: PortfolioAnalytics,
  funds?: MutualFund[]
) {
  const topOverlapPairs: { pair: string; overlapPct: number }[] = [];
  const activeFunds = analytics.fundSummaries.filter((f) => f.active);
  for (let i = 0; i < analytics.overlapMatrix.length; i++) {
    for (let j = i + 1; j < analytics.overlapMatrix[i].length; j++) {
      const cell = analytics.overlapMatrix[i][j];
      if (
        activeFunds.some((f) => f.fundId === cell.fundAId) &&
        activeFunds.some((f) => f.fundId === cell.fundBId)
      ) {
        topOverlapPairs.push({
          pair: `${cell.fundACode} × ${cell.fundBCode}`,
          overlapPct: cell.overlapPct,
        });
      }
    }
  }
  topOverlapPairs.sort((a, b) => b.overlapPct - a.overlapPct);

  const fundCashMap = new Map<string, number>();
  if (funds) {
    for (const f of funds) {
      const cash = f.holdings
        .filter((h) => h.sector === 'Cash, Debt & Hedges' || h.marketCap === 'Cash & Debt')
        .reduce((s, h) => s + h.weightPct, 0);
      fundCashMap.set(f.id, Number(cash.toFixed(1)));
    }
  }

  return {
    valuationDate: config.valuationDate,
    benchmark: config.benchmark.name,
    activeFundCount: analytics.activeFundCount,
    personalXirrPct: analytics.portfolioXirrPct,
    weightedExpenseRatioPct: analytics.weightedExpenseRatioPct,
    uniqueStockCount: analytics.uniqueStockCount,
    effectiveNumStocks: analytics.effectiveNumStocks,
    top5StockConcentrationPct: analytics.top5ConcentrationPct,
    top10StockConcentrationPct: analytics.top10ConcentrationPct,
    avgPairwiseOverlapPct: analytics.avgPairwiseOverlapPct,
    activeSharePct: analytics.activeSharePct,
    riskMetrics: {
      cagr1YPct: analytics.portfolioReturns.cagr1YPct,
      cagr3YPct: analytics.portfolioReturns.cagr3YPct,
      benchmark1YPct: analytics.portfolioReturns.benchmark1YPct,
      benchmark3YPct: analytics.portfolioReturns.benchmark3YPct,
      volatilityPct: analytics.portfolioReturns.volatilityPct,
      benchmarkVolatilityPct: analytics.portfolioReturns.benchmarkVolatilityPct,
      beta: analytics.portfolioReturns.beta,
      alphaPct: analytics.portfolioReturns.alphaPct,
      sharpeRatio: analytics.portfolioReturns.sharpeRatio,
      sortinoRatio: analytics.portfolioReturns.sortinoRatio,
      maxDrawdownPct: analytics.portfolioReturns.maxDrawdownPct,
      benchmarkMaxDrawdownPct: analytics.portfolioReturns.benchmarkMaxDrawdownPct,
      upCapturePct: analytics.portfolioReturns.upCapturePct,
      downCapturePct: analytics.portfolioReturns.downCapturePct,
    },
    funds: activeFunds.map((f) => ({
      code: f.code,
      name: f.name,
      category: f.category,
      allocationPct: f.allocationPct,
      historyMonths: f.historyMonths,
      cashBufferPct: fundCashMap.get(f.fundId) ?? undefined,
      xirrPct: f.xirrPct,
      cagr1YPct: f.cagr1YPct,
      cagr3YPct: f.cagr3YPct,
      volatilityPct: f.volatilityPct,
      sharpeRatio: f.sharpeRatio,
      beta: f.beta,
      alphaPct: f.alphaPct,
      maxDrawdownPct: f.maxDrawdownPct,
    })),
    top15Stocks: analytics.stocks.slice(0, 15).map((s) => ({
      ticker: s.displaySymbol,
      name: s.name,
      sector: s.sector,
      marketCap: s.marketCap,
      weightPct: s.portfolioWeightPct,
      heldInFunds: s.fundCount,
    })),
    sectorTilts: analytics.sectors.map((s) => ({
      sector: s.sector,
      portfolioPct: s.portfolioPct,
      benchmarkPct: s.benchmarkPct,
      activeDeltaPct: s.activeDeltaPct,
    })),
    marketCaps: analytics.marketCaps.map((c) => ({
      tier: c.tier,
      portfolioPct: c.portfolioPct,
      benchmarkPct: c.benchmarkPct,
      activeDeltaPct: c.activeDeltaPct,
    })),
    highestOverlapPairs: topOverlapPairs.slice(0, 8),
  };
}
