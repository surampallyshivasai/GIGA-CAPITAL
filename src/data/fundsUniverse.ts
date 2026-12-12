import type { CashflowEntry, FundRegistryEntry } from '../types/portfolio';

export const BENCHMARK_SCHEME = {
  schemeCode: 147625,
  growwSearchId: 'motilal-oswal-nifty-500-index-fund-direct-growth',
  name: 'Nifty 500 Index (MO Nifty 500 Direct)',
  ticker: 'NIFTY500',
};

export const MONTH_LABELS: string[] = [
  'Jan 24', 'Feb 24', 'Mar 24', 'Apr 24', 'May 24', 'Jun 24',
  'Jul 24', 'Aug 24', 'Sep 24', 'Oct 24', 'Nov 24', 'Dec 24',
  'Jan 25', 'Feb 25', 'Mar 25', 'Apr 25', 'May 25', 'Jun 25',
  'Jul 25', 'Aug 25', 'Sep 25', 'Oct 25', 'Nov 25', 'Dec 25',
  'Jan 26', 'Feb 26', 'Mar 26', 'Apr 26', 'May 26', 'Jun 26',
  'Jul 26', 'Aug 26', 'Sep 26', 'Oct 26', 'Nov 26', 'Dec 26',
];

export const INDIA_FUND_REGISTRY: FundRegistryEntry[] = [
  {
    id: 'ppfas-flexi',
    schemeCode: 122639,
    growwSearchId: 'parag-parikh-long-term-value-fund-direct-growth',
    code: 'PPFAS',
    defaultName: 'Parag Parikh Flexi Cap Fund',
    category: 'Flexi Cap',
    defaultWeight: 10,
  },
  {
    id: 'hdfc-flexi',
    schemeCode: 118955,
    growwSearchId: 'hdfc-equity-fund-direct-growth',
    code: 'HDFCF',
    defaultName: 'HDFC Flexi Cap Fund',
    category: 'Flexi Cap',
    defaultWeight: 10,
  },
  {
    id: 'icici-bluechip',
    schemeCode: 120586,
    growwSearchId: 'icici-prudential-large-cap-fund-direct-growth',
    code: 'ICICB',
    defaultName: 'ICICI Prudential Large Cap (Bluechip) Fund',
    category: 'Large Cap',
    defaultWeight: 10,
  },
  {
    id: 'nippon-largecap',
    schemeCode: 118632,
    growwSearchId: 'nippon-india-large-cap-fund-direct-growth',
    code: 'NIPPL',
    defaultName: 'Nippon India Large Cap Fund',
    category: 'Large Cap',
    defaultWeight: 10,
  },
  {
    id: 'motilal-midcap',
    schemeCode: 127042,
    growwSearchId: 'motilal-oswal-most-focused-midcap-30-fund-direct-growth',
    code: 'MOTIL',
    defaultName: 'Motilal Oswal Midcap Fund',
    category: 'Mid Cap',
    defaultWeight: 10,
  },
  {
    id: 'hdfc-midcap',
    schemeCode: 118989,
    growwSearchId: 'hdfc-mid-cap-fund-direct-growth',
    code: 'HDFCM',
    defaultName: 'HDFC Mid Cap Fund',
    category: 'Mid Cap',
    defaultWeight: 10,
  },
  {
    id: 'trust-small',
    schemeCode: 152939,
    growwSearchId: 'trustmf-small-cap-fund-direct-growth',
    code: 'TRUST',
    defaultName: 'TRUSTMF Small Cap Fund',
    category: 'Small Cap',
    defaultWeight: 10,
  },
  {
    id: 'sbi-smallcap',
    schemeCode: 125497,
    growwSearchId: 'sbi-small-midcap-fund-direct-growth',
    code: 'SBISM',
    defaultName: 'SBI Small Cap Fund',
    category: 'Small Cap',
    defaultWeight: 10,
  },
  {
    id: 'quant-elss',
    schemeCode: 120847,
    growwSearchId: 'quant-elss-tax-saver-fund-direct-growth',
    code: 'QUANT',
    defaultName: 'Quant ELSS Tax Saver Fund',
    category: 'ELSS',
    defaultWeight: 10,
  },
  {
    id: 'hdfc-baf',
    schemeCode: 118968,
    growwSearchId: 'hdfc-balanced-advantage-fund-direct-growth',
    code: 'HDFCB',
    defaultName: 'HDFC Balanced Advantage Fund',
    category: 'Dynamic Asset Allocation',
    defaultWeight: 10,
  },
];

export function findNavOnOrBefore(
  dailyNavs: { date: string; nav: number }[],
  targetDate: string
): number {
  if (dailyNavs.length === 0) return 0;
  let lo = 0;
  let hi = dailyNavs.length - 1;
  let best = dailyNavs[0].nav;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (dailyNavs[mid].date <= targetDate) {
      best = dailyNavs[mid].nav;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

export function computeRealValueFromCashflows(
  cashflows: CashflowEntry[],
  dailyNavs: { date: string; nav: number }[],
  latestNav: number
): { investedAmount: number; currentValue: number } {
  if (cashflows.length === 0) {
    return { investedAmount: 0, currentValue: 0 };
  }
  let totalUnits = 0;
  let investedAmount = 0;
  for (const cf of cashflows) {
    const absAmt = Math.abs(cf.amount);
    investedAmount += cf.amount < 0 ? absAmt : -absAmt;
    const nav = findNavOnOrBefore(dailyNavs, cf.date);
    if (nav > 0) {
      totalUnits += cf.amount < 0 ? absAmt / nav : -(absAmt / nav);
    }
  }
  return {
    investedAmount: Math.round(investedAmount),
    currentValue: Math.max(0, Math.round(totalUnits * latestNav)),
  };
}
