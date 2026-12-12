export type MarketCapTier = 'Large Cap' | 'Mid Cap' | 'Small Cap' | 'Cash & Debt';

export type SectorName =
  | 'Financials'
  | 'Technology'
  | 'Consumer Staples'
  | 'Consumer Discretionary'
  | 'Industrials'
  | 'Healthcare'
  | 'Energy & Utilities'
  | 'Materials'
  | 'Real Estate'
  | 'Cash, Debt & Hedges';

export interface StockHolding {
  ticker: string;
  displaySymbol: string;
  name: string;
  sector: SectorName;
  marketCap: MarketCapTier;
  weightPct: number;
}

export interface CashflowEntry {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number; // Negative = outflow/investment, Positive = redemption
  type: 'SIP' | 'Lump Sum';
}

export interface FundRegistryEntry {
  id: string;
  schemeCode: number;
  growwSearchId: string;
  code: string;
  defaultName: string;
  category: string;
  defaultWeight: number; // Equal-weight analyzer default (10)
}

export interface MutualFund {
  id: string;
  schemeCode: number;
  growwSearchId: string;
  isin: string;
  code: string;
  name: string;
  amc: string;
  category: string;
  expenseRatio: number;
  aumCrores: number;
  aumDisplay: string;
  latestNav: number;
  latestNavDate: string;
  portfolioDate: string;
  holdingsSource: 'sebi-disclosure' | 'amc-imported';
  analyzerWeight: number; // Relative allocation weight in analyzer (defaults to 10 -> 10.0% across 10 funds)
  active: boolean;
  monthlyReturns: (number | null)[]; // 36 official monthly slots from AMFI (null before fund inception)
  dailyNavs: { date: string; nav: number }[];
  cashflows: CashflowEntry[]; // Empty by default (zero dummy SIPs); optional user input for personal XIRR
  personalInvestedAmount: number;
  personalCurrentValue: number;
  holdings: StockHolding[];
}

export interface BenchmarkData {
  name: string;
  ticker: string;
  schemeCode: number;
  latestNav: number;
  latestNavDate: string;
  portfolioDate: string;
  monthlyReturns: (number | null)[];
  sectorWeights: Record<SectorName, number>;
  capWeights: Record<MarketCapTier, number>;
}

export interface LivePortfolioConfig {
  valuationDate: string; // YYYY-MM-DD
  riskFreeRatePct: number;
  monthLabels: string[]; // 36 labels
  benchmark: BenchmarkData;
}

export interface CombinedStockExposure {
  ticker: string;
  displaySymbol: string;
  name: string;
  sector: SectorName;
  marketCap: MarketCapTier;
  portfolioWeightPct: number;
  fundCount: number;
  contributors: {
    fundId: string;
    fundCode: string;
    fundName: string;
    fundWeightInPortfolioPct: number;
    stockWeightInFundPct: number;
    contributionPct: number;
  }[];
}

export interface SectorExposureCut {
  sector: SectorName;
  portfolioPct: number;
  benchmarkPct: number;
  activeDeltaPct: number;
  stockCount: number;
}

export interface MarketCapCut {
  tier: MarketCapTier;
  portfolioPct: number;
  benchmarkPct: number;
  activeDeltaPct: number;
}

export interface OverlapCell {
  fundAId: string;
  fundACode: string;
  fundBId: string;
  fundBCode: string;
  overlapPct: number;
  sharedStocks: {
    ticker: string;
    displaySymbol: string;
    name: string;
    sector: SectorName;
    weightAPct: number;
    weightBPct: number;
    minWeightPct: number;
  }[];
}

export interface FundPerformanceSummary {
  fundId: string;
  code: string;
  name: string;
  category: string;
  active: boolean;
  analyzerWeight: number;
  allocationPct: number;
  xirrPct: number | null;
  cagr1YPct: number;
  cagr3YPct: number;
  historyMonths: number;
  volatilityPct: number;
  sharpeRatio: number;
  beta: number;
  alphaPct: number;
  maxDrawdownPct: number;
}

export interface PortfolioAnalytics {
  hasPersonalCashflows: boolean;
  personalCurrentValue: number;
  personalInvestedAmount: number;
  portfolioXirrPct: number | null;
  weightedExpenseRatioPct: number;
  activeFundCount: number;
  uniqueStockCount: number;
  effectiveNumStocks: number;
  top5ConcentrationPct: number;
  top10ConcentrationPct: number;
  avgPairwiseOverlapPct: number;
  activeSharePct: number;
  stocks: CombinedStockExposure[];
  sectors: SectorExposureCut[];
  marketCaps: MarketCapCut[];
  overlapMatrix: OverlapCell[][];
  fundSummaries: FundPerformanceSummary[];
  portfolioReturns: {
    cagr1YPct: number;
    cagr3YPct: number;
    benchmark1YPct: number;
    benchmark3YPct: number;
    volatilityPct: number;
    benchmarkVolatilityPct: number;
    sharpeRatio: number;
    sortinoRatio: number;
    beta: number;
    alphaPct: number;
    trackingErrorPct: number;
    informationRatio: number;
    maxDrawdownPct: number;
    benchmarkMaxDrawdownPct: number;
    upCapturePct: number;
    downCapturePct: number;
    equityCurve: {
      month: string;
      portfolioIndex: number;
      benchmarkIndex: number;
      portfolioDrawdownPct: number;
      benchmarkDrawdownPct: number;
      portfolioMonthlyPct: number;
      benchmarkMonthlyPct: number;
      excessMonthlyPct: number;
    }[];
  };
}

export interface AiAuditReport {
  executiveSummary: string;
  portfolioHealthLabel: string;
  concentrationAlerts: {
    title: string;
    detail: string;
    severity: 'High' | 'Moderate' | 'Low';
  }[];
  overlapRecommendations: {
    fundPair: string;
    overlapPct: number;
    recommendation: string;
  }[];
  riskReturnVerdict: string;
  rebalanceActions: {
    action: string;
    rationale: string;
    expectedImpact: string;
  }[];
}

export interface AiAllocationChange {
  fundId: string;
  code: string;
  name: string;
  prevActive: boolean;
  prevWeightPct: number;
  active: boolean;
  weightPct: number;
  reason: string;
}

export interface AiEditProposal {
  instruction: string;
  headline: string;
  rationale: string;
  allocations: AiAllocationChange[];
}
