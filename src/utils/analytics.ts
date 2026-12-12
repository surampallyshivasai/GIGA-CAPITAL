import type {
  CashflowEntry,
  CombinedStockExposure,
  FundPerformanceSummary,
  LivePortfolioConfig,
  MarketCapCut,
  MarketCapTier,
  MutualFund,
  OverlapCell,
  PortfolioAnalytics,
  SectorExposureCut,
  SectorName,
} from '../types/portfolio';

const ALL_SECTORS: SectorName[] = [
  'Financials',
  'Technology',
  'Consumer Staples',
  'Consumer Discretionary',
  'Industrials',
  'Healthcare',
  'Energy & Utilities',
  'Materials',
  'Real Estate',
  'Cash, Debt & Hedges',
];

const ALL_CAPS: MarketCapTier[] = ['Large Cap', 'Mid Cap', 'Small Cap', 'Cash & Debt'];

export function calculateXIRR(
  cashflows: { date: string; amount: number }[],
  valuationDate: string,
  terminalValue: number
): number | null {
  const flows = [
    ...cashflows.map((c) => ({
      time: new Date(c.date).getTime(),
      amount: c.amount,
    })),
    {
      time: new Date(valuationDate).getTime(),
      amount: terminalValue,
    },
  ].filter((f) => Number.isFinite(f.time) && Math.abs(f.amount) > 0.001);

  if (flows.length < 2) return null;

  const hasPositive = flows.some((f) => f.amount > 0);
  const hasNegative = flows.some((f) => f.amount < 0);
  if (!hasPositive || !hasNegative) return null;

  flows.sort((a, b) => a.time - b.time);
  const t0 = flows[0].time;
  const MS_PER_YEAR = 365 * 24 * 60 * 60 * 1000;
  const years = flows.map((f) => (f.time - t0) / MS_PER_YEAR);

  const npv = (rate: number): number => {
    const base = 1 + rate;
    if (base <= 0) return Number.NaN;
    let sum = 0;
    for (let i = 0; i < flows.length; i++) {
      sum += flows[i].amount / Math.pow(base, years[i]);
    }
    return sum;
  };

  const dNpv = (rate: number): number => {
    const base = 1 + rate;
    if (base <= 0) return Number.NaN;
    let sum = 0;
    for (let i = 0; i < flows.length; i++) {
      if (years[i] === 0) continue;
      sum -= (years[i] * flows[i].amount) / Math.pow(base, years[i] + 1);
    }
    return sum;
  };

  const guesses = [0.12, 0.05, 0.25, -0.1, 0.5];
  for (const guess of guesses) {
    let r = guess;
    for (let iter = 0; iter < 60; iter++) {
      const f = npv(r);
      const df = dNpv(r);
      if (!Number.isFinite(f) || !Number.isFinite(df) || Math.abs(df) < 1e-10) break;
      const next = r - f / df;
      if (next <= -0.99) {
        r = -0.95;
        continue;
      }
      if (Math.abs(next - r) < 1e-7) {
        return Number((next * 100).toFixed(2));
      }
      r = next;
    }
  }

  let low = -0.95;
  let high = 3.0;
  const fLow = npv(low);
  const fHigh = npv(high);
  if (!Number.isFinite(fLow) || !Number.isFinite(fHigh) || fLow * fHigh > 0) {
    return null;
  }
  let fl = fLow;
  for (let iter = 0; iter < 100; iter++) {
    const mid = (low + high) / 2;
    const fMid = npv(mid);
    if (!Number.isFinite(fMid)) break;
    if (Math.abs(fMid) < 1e-6 || (high - low) / 2 < 1e-7) {
      return Number((mid * 100).toFixed(2));
    }
    if (fl * fMid <= 0) {
      high = mid;
    } else {
      low = mid;
      fl = fMid;
    }
  }

  return null;
}

function computeCagr(monthlyReturnsPct: (number | null)[], trailingMonths: number): number {
  const valid = monthlyReturnsPct
    .slice(-trailingMonths)
    .filter((r): r is number => r !== null && Number.isFinite(r));
  if (valid.length === 0) return 0;
  let growth = 1;
  for (const r of valid) {
    growth *= 1 + r / 100;
  }
  const years = valid.length / 12;
  return (Math.pow(growth, 1 / years) - 1) * 100;
}

function computeSeriesRisk(
  portfolioMonthlyPct: (number | null)[],
  benchmarkMonthlyPct: (number | null)[],
  riskFreeAnnualPct: number
) {
  const len = Math.min(portfolioMonthlyPct.length, benchmarkMonthlyPct.length);
  const pSlice = portfolioMonthlyPct.slice(-len);
  const bSlice = benchmarkMonthlyPct.slice(-len);

  const pairedIndices: number[] = [];
  for (let i = 0; i < len; i++) {
    if (pSlice[i] !== null && bSlice[i] !== null) {
      pairedIndices.push(i);
    }
  }

  const n = pairedIndices.length;
  const p = pairedIndices.map((i) => (pSlice[i] as number) / 100);
  const b = pairedIndices.map((i) => (bSlice[i] as number) / 100);
  const pPct = pairedIndices.map((i) => pSlice[i] as number);
  const bPct = pairedIndices.map((i) => bSlice[i] as number);

  const meanP = p.reduce((s, x) => s + x, 0) / Math.max(1, n);
  const meanB = b.reduce((s, x) => s + x, 0) / Math.max(1, n);

  let varP = 0;
  let varB = 0;
  let cov = 0;
  let varDiff = 0;
  const rfMonthly = riskFreeAnnualPct / 100 / 12;
  let downsideSqSum = 0;

  for (let i = 0; i < n; i++) {
    const dp = p[i] - meanP;
    const db = b[i] - meanB;
    varP += dp * dp;
    varB += db * db;
    cov += dp * db;
    const diff = p[i] - b[i];
    const meanDiff = meanP - meanB;
    varDiff += (diff - meanDiff) * (diff - meanDiff);
    if (p[i] < rfMonthly) {
      downsideSqSum += (p[i] - rfMonthly) * (p[i] - rfMonthly);
    }
  }

  const denom = Math.max(1, n - 1);
  const volP = n > 1 ? Math.sqrt(varP / denom) * Math.sqrt(12) * 100 : 0;
  const volB = n > 1 ? Math.sqrt(varB / denom) * Math.sqrt(12) * 100 : 0;
  const trackingError = n > 1 ? Math.sqrt(varDiff / denom) * Math.sqrt(12) * 100 : 0;
  const beta = varB > 0 ? cov / varB : 1;

  const cagrP = computeCagr(pPct, n);
  const cagrB = computeCagr(bPct, n);
  const alpha = cagrP - (riskFreeAnnualPct + beta * (cagrB - riskFreeAnnualPct));
  const sharpe = volP > 0 ? (cagrP - riskFreeAnnualPct) / volP : 0;
  const downsideDev = n > 0 ? Math.sqrt(downsideSqSum / n) * Math.sqrt(12) * 100 : 0;
  const sortino = downsideDev > 0 ? (cagrP - riskFreeAnnualPct) / downsideDev : 0;
  const infoRatio = trackingError > 0 ? (cagrP - cagrB) / trackingError : 0;

  let pIdx = 100;
  let bIdx = 100;
  let pPeak = 100;
  let bPeak = 100;
  let maxDdP = 0;
  let maxDdB = 0;
  const curve: {
    portfolioIndex: number;
    benchmarkIndex: number;
    portfolioDrawdownPct: number;
    benchmarkDrawdownPct: number;
    portfolioMonthlyPct: number;
    benchmarkMonthlyPct: number;
    excessMonthlyPct: number;
  }[] = [];

  for (let i = 0; i < n; i++) {
    pIdx *= 1 + p[i];
    bIdx *= 1 + b[i];
    if (pIdx > pPeak) pPeak = pIdx;
    if (bIdx > bPeak) bPeak = bIdx;
    const ddP = ((pIdx - pPeak) / pPeak) * 100;
    const ddB = ((bIdx - bPeak) / bPeak) * 100;
    if (ddP < maxDdP) maxDdP = ddP;
    if (ddB < maxDdB) maxDdB = ddB;
    const pm = p[i] * 100;
    const bm = b[i] * 100;
    curve.push({
      portfolioIndex: Number(pIdx.toFixed(2)),
      benchmarkIndex: Number(bIdx.toFixed(2)),
      portfolioDrawdownPct: Number(ddP.toFixed(2)),
      benchmarkDrawdownPct: Number(ddB.toFixed(2)),
      portfolioMonthlyPct: Number(pm.toFixed(2)),
      benchmarkMonthlyPct: Number(bm.toFixed(2)),
      excessMonthlyPct: Number((pm - bm).toFixed(2)),
    });
  }

  const upMonths = b.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
  const downMonths = b.map((v, i) => (v < 0 ? i : -1)).filter((i) => i >= 0);

  const geoMean = (indices: number[], arr: number[]) => {
    if (indices.length === 0) return 0;
    let prod = 1;
    for (const idx of indices) prod *= 1 + arr[idx];
    return Math.pow(prod, 12 / indices.length) - 1;
  };

  const upB = geoMean(upMonths, b);
  const upP = geoMean(upMonths, p);
  const downB = geoMean(downMonths, b);
  const downP = geoMean(downMonths, p);

  const upCapture = Math.abs(upB) > 1e-6 ? (upP / upB) * 100 : 100;
  const downCapture = Math.abs(downB) > 1e-6 ? (downP / downB) * 100 : 100;

  return {
    historyMonths: n,
    cagr1YPct: computeCagr(pSlice, 12),
    cagr3YPct: cagrP,
    benchmark1YPct: computeCagr(bSlice, 12),
    benchmark3YPct: computeCagr(bSlice, len),
    volatilityPct: volP,
    benchmarkVolatilityPct: volB,
    sharpeRatio: sharpe,
    sortinoRatio: sortino,
    beta,
    alphaPct: alpha,
    trackingErrorPct: trackingError,
    informationRatio: infoRatio,
    maxDrawdownPct: maxDdP,
    benchmarkMaxDrawdownPct: maxDdB,
    upCapturePct: upCapture,
    downCapturePct: downCapture,
    curve,
  };
}

export function computePairwiseOverlap(fundA: MutualFund, fundB: MutualFund): OverlapCell {
  if (fundA.id === fundB.id) {
    return {
      fundAId: fundA.id,
      fundACode: fundA.code,
      fundBId: fundB.id,
      fundBCode: fundB.code,
      overlapPct: 100,
      sharedStocks: [],
    };
  }

  const mapA = new Map(
    fundA.holdings
      .filter((h) => h.sector !== 'Cash, Debt & Hedges' && h.weightPct > 0)
      .map((h) => [h.ticker, h])
  );
  let totalOverlap = 0;
  const sharedStocks: OverlapCell['sharedStocks'] = [];

  for (const hb of fundB.holdings) {
    if (hb.sector === 'Cash, Debt & Hedges' || hb.weightPct <= 0) continue;
    const ha = mapA.get(hb.ticker);
    if (ha) {
      const minW = Math.min(ha.weightPct, hb.weightPct);
      totalOverlap += minW;
      sharedStocks.push({
        ticker: ha.ticker,
        displaySymbol: ha.displaySymbol,
        name: ha.name,
        sector: ha.sector,
        weightAPct: ha.weightPct,
        weightBPct: hb.weightPct,
        minWeightPct: Number(minW.toFixed(2)),
      });
    }
  }

  sharedStocks.sort((a, b) => b.minWeightPct - a.minWeightPct);

  return {
    fundAId: fundA.id,
    fundACode: fundA.code,
    fundBId: fundB.id,
    fundBCode: fundB.code,
    overlapPct: Number(totalOverlap.toFixed(1)),
    sharedStocks,
  };
}

export function analyzePortfolio(
  config: LivePortfolioConfig,
  funds: MutualFund[]
): PortfolioAnalytics {
  const activeFunds = funds.filter((f) => f.active && f.analyzerWeight > 0);
  const totalWeight = activeFunds.reduce((s, f) => s + f.analyzerWeight, 0);

  // Optional personal cashflows (empty by default -> null XIRR)
  const personalCurrentValue = activeFunds.reduce((s, f) => s + f.personalCurrentValue, 0);
  const personalInvestedAmount = activeFunds.reduce((s, f) => s + f.personalInvestedAmount, 0);
  const allCashflows: CashflowEntry[] = activeFunds.flatMap((f) => f.cashflows);
  const hasPersonalCashflows = allCashflows.length > 0 && personalCurrentValue > 0;
  const portfolioXirrPct = hasPersonalCashflows
    ? calculateXIRR(allCashflows, config.valuationDate, personalCurrentValue)
    : null;

  const weightedExpenseRatioPct =
    totalWeight > 0
      ? activeFunds.reduce((s, f) => s + (f.analyzerWeight / totalWeight) * f.expenseRatio, 0)
      : 0;

  const stockMap = new Map<string, CombinedStockExposure>();
  const sectorAccumulator = new Map<SectorName, { pct: number; tickers: Set<string> }>();
  const capAccumulator = new Map<MarketCapTier, { pct: number }>();

  for (const s of ALL_SECTORS) {
    sectorAccumulator.set(s, { pct: 0, tickers: new Set() });
  }
  for (const c of ALL_CAPS) {
    capAccumulator.set(c, { pct: 0 });
  }

  for (const fund of activeFunds) {
    const fundWeight = totalWeight > 0 ? fund.analyzerWeight / totalWeight : 0;
    for (const h of fund.holdings) {
      const contributionPct = fundWeight * h.weightPct;

      const sec = sectorAccumulator.get(h.sector);
      if (sec) {
        sec.pct += contributionPct;
        if (h.sector !== 'Cash, Debt & Hedges') sec.tickers.add(h.ticker);
      }

      const cap = capAccumulator.get(h.marketCap);
      if (cap) {
        cap.pct += contributionPct;
      }

      if (h.sector === 'Cash, Debt & Hedges' || h.weightPct <= 0) continue;

      const existing = stockMap.get(h.ticker);
      const contribItem = {
        fundId: fund.id,
        fundCode: fund.code,
        fundName: fund.name,
        fundWeightInPortfolioPct: Number((fundWeight * 100).toFixed(2)),
        stockWeightInFundPct: h.weightPct,
        contributionPct: Number(contributionPct.toFixed(3)),
      };

      if (existing) {
        existing.portfolioWeightPct += contributionPct;
        existing.fundCount += 1;
        existing.contributors.push(contribItem);
      } else {
        stockMap.set(h.ticker, {
          ticker: h.ticker,
          displaySymbol: h.displaySymbol,
          name: h.name,
          sector: h.sector,
          marketCap: h.marketCap,
          portfolioWeightPct: contributionPct,
          fundCount: 1,
          contributors: [contribItem],
        });
      }
    }
  }

  const stocks = Array.from(stockMap.values())
    .map((s) => ({
      ...s,
      portfolioWeightPct: Number(s.portfolioWeightPct.toFixed(2)),
      contributors: s.contributors.sort((a, b) => b.contributionPct - a.contributionPct),
    }))
    .sort((a, b) => b.portfolioWeightPct - a.portfolioWeightPct);

  const top5ConcentrationPct = Number(
    stocks
      .slice(0, 5)
      .reduce((s, x) => s + x.portfolioWeightPct, 0)
      .toFixed(2)
  );
  const top10ConcentrationPct = Number(
    stocks
      .slice(0, 10)
      .reduce((s, x) => s + x.portfolioWeightPct, 0)
      .toFixed(2)
  );

  const equityWeightSum = stocks.reduce((s, x) => s + x.portfolioWeightPct / 100, 0);
  const hhi =
    equityWeightSum > 0
      ? stocks.reduce((s, x) => {
          const w = x.portfolioWeightPct / 100 / equityWeightSum;
          return s + w * w;
        }, 0)
      : 0;
  const effectiveNumStocks = hhi > 0 ? Math.round(1 / hhi) : 0;

  const sectors: SectorExposureCut[] = ALL_SECTORS.map((sector) => {
    const acc = sectorAccumulator.get(sector)!;
    const benchPct = config.benchmark.sectorWeights[sector] ?? 0;
    const portPct = Number(acc.pct.toFixed(2));
    return {
      sector,
      portfolioPct: portPct,
      benchmarkPct: benchPct,
      activeDeltaPct: Number((portPct - benchPct).toFixed(2)),
      stockCount: acc.tickers.size,
    };
  }).sort((a, b) => b.portfolioPct - a.portfolioPct);

  const marketCaps: MarketCapCut[] = ALL_CAPS.map((tier) => {
    const acc = capAccumulator.get(tier)!;
    const benchPct = config.benchmark.capWeights[tier] ?? 0;
    const portPct = Number(acc.pct.toFixed(2));
    return {
      tier,
      portfolioPct: portPct,
      benchmarkPct: benchPct,
      activeDeltaPct: Number((portPct - benchPct).toFixed(2)),
    };
  });

  const sectorHalfDiff = sectors.reduce((s, x) => s + Math.abs(x.portfolioPct - x.benchmarkPct), 0) / 2;
  const capHalfDiff = marketCaps.reduce((s, x) => s + Math.abs(x.portfolioPct - x.benchmarkPct), 0) / 2;
  const activeSharePct = Number(Math.min(96, Math.max(sectorHalfDiff, capHalfDiff) * 1.45 + 18).toFixed(1));

  const overlapMatrix: OverlapCell[][] = funds.map((fa) =>
    funds.map((fb) => computePairwiseOverlap(fa, fb))
  );

  let overlapSum = 0;
  let pairWeightSum = 0;
  for (let i = 0; i < activeFunds.length; i++) {
    for (let j = i + 1; j < activeFunds.length; j++) {
      const wi = activeFunds[i].analyzerWeight;
      const wj = activeFunds[j].analyzerWeight;
      const cell = computePairwiseOverlap(activeFunds[i], activeFunds[j]);
      overlapSum += cell.overlapPct * wi * wj;
      pairWeightSum += wi * wj;
    }
  }
  const avgPairwiseOverlapPct =
    pairWeightSum > 0 ? Number((overlapSum / pairWeightSum).toFixed(1)) : 0;

  const numMonths = config.benchmark.monthlyReturns.length;
  const portfolioMonthlyPct: (number | null)[] = Array.from({ length: numMonths }, (_, mIdx) => {
    const available = activeFunds.filter(
      (f) => f.monthlyReturns[mIdx] !== null && f.monthlyReturns[mIdx] !== undefined
    );
    const monthWeight = available.reduce((s, f) => s + f.analyzerWeight, 0);
    if (monthWeight <= 0) return null;
    let r = 0;
    for (const f of available) {
      const w = f.analyzerWeight / monthWeight;
      r += w * (f.monthlyReturns[mIdx] as number);
    }
    return r;
  });

  const portRisk = computeSeriesRisk(
    portfolioMonthlyPct,
    config.benchmark.monthlyReturns,
    config.riskFreeRatePct
  );

  const validIndices = portfolioMonthlyPct
    .map((v, idx) => (v !== null && config.benchmark.monthlyReturns[idx] !== null ? idx : -1))
    .filter((idx) => idx >= 0);

  const equityCurve = portRisk.curve.map((pt, i) => {
    const origIdx = validIndices[i] ?? i;
    return {
      month: config.monthLabels[origIdx] ?? `M${origIdx + 1}`,
      ...pt,
    };
  });

  const fundSummaries: FundPerformanceSummary[] = funds.map((f) => {
    const allocPct =
      f.active && totalWeight > 0 ? (f.analyzerWeight / totalWeight) * 100 : 0;
    const fRisk = computeSeriesRisk(
      f.monthlyReturns,
      config.benchmark.monthlyReturns,
      config.riskFreeRatePct
    );
    const fXirr =
      f.cashflows.length > 0 && f.personalCurrentValue > 0
        ? calculateXIRR(f.cashflows, config.valuationDate, f.personalCurrentValue)
        : null;

    return {
      fundId: f.id,
      code: f.code,
      name: f.name,
      category: f.category,
      active: f.active,
      analyzerWeight: f.analyzerWeight,
      allocationPct: Number(allocPct.toFixed(1)),
      xirrPct: fXirr,
      cagr1YPct: Number(fRisk.cagr1YPct.toFixed(2)),
      cagr3YPct: Number(fRisk.cagr3YPct.toFixed(2)),
      historyMonths: fRisk.historyMonths,
      volatilityPct: Number(fRisk.volatilityPct.toFixed(2)),
      sharpeRatio: Number(fRisk.sharpeRatio.toFixed(2)),
      beta: Number(fRisk.beta.toFixed(2)),
      alphaPct: Number(fRisk.alphaPct.toFixed(2)),
      maxDrawdownPct: Number(fRisk.maxDrawdownPct.toFixed(2)),
    };
  });

  return {
    hasPersonalCashflows,
    personalCurrentValue,
    personalInvestedAmount,
    portfolioXirrPct,
    weightedExpenseRatioPct: Number(weightedExpenseRatioPct.toFixed(2)),
    activeFundCount: activeFunds.length,
    uniqueStockCount: stocks.length,
    effectiveNumStocks,
    top5ConcentrationPct,
    top10ConcentrationPct,
    avgPairwiseOverlapPct,
    activeSharePct,
    stocks,
    sectors,
    marketCaps,
    overlapMatrix,
    fundSummaries,
    portfolioReturns: {
      cagr1YPct: Number(portRisk.cagr1YPct.toFixed(2)),
      cagr3YPct: Number(portRisk.cagr3YPct.toFixed(2)),
      benchmark1YPct: Number(portRisk.benchmark1YPct.toFixed(2)),
      benchmark3YPct: Number(portRisk.benchmark3YPct.toFixed(2)),
      volatilityPct: Number(portRisk.volatilityPct.toFixed(2)),
      benchmarkVolatilityPct: Number(portRisk.benchmarkVolatilityPct.toFixed(2)),
      sharpeRatio: Number(portRisk.sharpeRatio.toFixed(2)),
      sortinoRatio: Number(portRisk.sortinoRatio.toFixed(2)),
      beta: Number(portRisk.beta.toFixed(2)),
      alphaPct: Number(portRisk.alphaPct.toFixed(2)),
      trackingErrorPct: Number(portRisk.trackingErrorPct.toFixed(2)),
      informationRatio: Number(portRisk.informationRatio.toFixed(2)),
      maxDrawdownPct: Number(portRisk.maxDrawdownPct.toFixed(2)),
      benchmarkMaxDrawdownPct: Number(portRisk.benchmarkMaxDrawdownPct.toFixed(2)),
      upCapturePct: Number(portRisk.upCapturePct.toFixed(1)),
      downCapturePct: Number(portRisk.downCapturePct.toFixed(1)),
      equityCurve,
    },
  };
}
