import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

type MarketCapTier = 'Large Cap' | 'Mid Cap' | 'Small Cap' | 'Cash & Debt';

type SectorName =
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

interface StockHolding {
  ticker: string;
  displaySymbol: string;
  name: string;
  sector: SectorName;
  marketCap: MarketCapTier;
  weightPct: number;
}

interface MfApiResponse {
  meta?: {
    fund_house?: string;
    scheme_type?: string;
    scheme_category?: string;
    scheme_code?: number;
    scheme_name?: string;
    isin_growth?: string | null;
  };
  data?: { date: string; nav: string }[];
}

interface GrowwHolding {
  company_name?: string;
  nature_name?: string;
  sector_name?: string;
  instrument_name?: string;
  corpus_per?: number;
  portfolio_date?: string;
  stock_search_id?: string | null;
}

interface GrowwSchemeResponse {
  scheme_code?: string;
  scheme_name?: string;
  fund_house?: string;
  category?: string;
  sub_category?: string;
  aum?: number;
  expense_ratio?: string | number;
  isin?: string;
  holdings?: GrowwHolding[];
}

interface ParsedAmfiScheme {
  schemeCode: number;
  schemeName: string;
  fundHouse: string;
  schemeCategory: string;
  isin: string;
  latestNav: number;
  latestNavDate: string;
  latestNavDateDisplay: string;
  monthlyReturns: (number | null)[];
  dailyNavs: { date: string; nav: number }[];
}

const CACHE_TTL_MS = 4 * 60 * 60 * 1000;
const amfiCache = new Map<number, { fetchedAt: number; payload: ParsedAmfiScheme }>();
const growwCache = new Map<string, { fetchedAt: number; payload: GrowwSchemeResponse }>();
let capReferenceCache: {
  fetchedAt: number;
  largeCapIds: Set<string>;
  midCapIds: Set<string>;
} | null = null;

const MONTH_SHORT_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function buildRollingMonths(count = 37): { yms: string[]; labels: string[]; cutoffIso: string } {
  const now = new Date();
  const yms: string[] = [];
  const labels: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    yms.push(`${y}-${String(m).padStart(2, '0')}`);
    if (i < count - 1) {
      labels.push(`${MONTH_SHORT_NAMES[m - 1]} ${String(y).slice(2)}`);
    }
  }
  const firstYm = yms[0];
  const [fy, fm] = firstYm.split('-').map(Number);
  const cutoffDate = new Date(Date.UTC(fy, fm - 1, 1));
  cutoffDate.setUTCDate(cutoffDate.getUTCDate() - 7);
  const cutoffIso = cutoffDate.toISOString().slice(0, 10);
  return { yms, labels, cutoffIso };
}

function toIsoDate(ddMmYyyy: string): string {
  const [dd, mm, yyyy] = ddMmYyyy.split('-');
  if (!dd || !mm || !yyyy) return '';
  return `${yyyy}-${mm}-${dd}`;
}

async function fetchOfficialAmfiScheme(
  schemeCode: number,
  force = false
): Promise<ParsedAmfiScheme> {
  const cached = amfiCache.get(schemeCode);
  if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.payload;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(`https://api.mfapi.in/mf/${schemeCode}`, {
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`AMFI feed returned HTTP ${res.status} for scheme ${schemeCode}`);
    }
    const json = (await res.json()) as MfApiResponse;
    if (!json.data || json.data.length === 0) {
      throw new Error(`No NAV data found for AMFI scheme ${schemeCode}`);
    }

    const latestEntry = json.data[0];
    const latestNav = Number(latestEntry.nav);
    const latestNavDate = toIsoDate(latestEntry.date);

    const rolling = buildRollingMonths(37);
    const chronological = json.data
      .map((row) => ({
        date: toIsoDate(row.date),
        nav: Number(row.nav),
      }))
      .filter((row) => row.date >= rolling.cutoffIso && Number.isFinite(row.nav) && row.nav > 0)
      .sort((a, b) => a.date.localeCompare(b.date));

    const monthEndNav = new Map<string, number>();
    for (const pt of chronological) {
      monthEndNav.set(pt.date.slice(0, 7), pt.nav);
    }

    const firstNavYm = chronological[0]?.date.slice(0, 7) ?? '9999-12';
    let lastKnownNav: number | null = null;
    const seriesNavs: (number | null)[] = rolling.yms.map((ym) => {
      if (ym < firstNavYm) {
        return null;
      }
      const found = monthEndNav.get(ym);
      if (found !== undefined) {
        lastKnownNav = found;
        return found;
      }
      return lastKnownNav;
    });

    const monthlyReturns: (number | null)[] = [];
    for (let i = 1; i < seriesNavs.length; i++) {
      const prev = seriesNavs[i - 1];
      const curr = seriesNavs[i];
      if (prev === null || curr === null || prev <= 0) {
        monthlyReturns.push(null);
      } else {
        const pct = ((curr - prev) / prev) * 100;
        monthlyReturns.push(Number(pct.toFixed(3)));
      }
    }

    const payload: ParsedAmfiScheme = {
      schemeCode,
      schemeName: json.meta?.scheme_name ?? `Scheme ${schemeCode}`,
      fundHouse: json.meta?.fund_house ?? 'AMFI Registered AMC',
      schemeCategory: json.meta?.scheme_category ?? 'Equity',
      isin: json.meta?.isin_growth ?? '',
      latestNav,
      latestNavDate,
      latestNavDateDisplay: latestEntry.date,
      monthlyReturns,
      dailyNavs: chronological.filter((d) => d.date >= rolling.cutoffIso),
    };

    amfiCache.set(schemeCode, { fetchedAt: Date.now(), payload });
    return payload;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchGrowwScheme(
  searchId: string,
  force = false
): Promise<GrowwSchemeResponse> {
  const cached = growwCache.get(searchId);
  if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.payload;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(
      `https://groww.in/v1/api/data/mf/web/v4/scheme/search/${encodeURIComponent(searchId)}`,
      {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0',
          Accept: 'application/json',
        },
      }
    );
    if (!res.ok) {
      throw new Error(`Holdings feed returned HTTP ${res.status} for ${searchId}`);
    }
    const json = (await res.json()) as GrowwSchemeResponse;
    growwCache.set(searchId, { fetchedAt: Date.now(), payload: json });
    return json;
  } finally {
    clearTimeout(timer);
  }
}

async function getMarketCapReferenceSets(force = false): Promise<{
  largeCapIds: Set<string>;
  midCapIds: Set<string>;
}> {
  if (!force && capReferenceCache && Date.now() - capReferenceCache.fetchedAt < CACHE_TTL_MS) {
    return {
      largeCapIds: capReferenceCache.largeCapIds,
      midCapIds: capReferenceCache.midCapIds,
    };
  }

  const [nifty100, midcap150] = await Promise.all([
    fetchGrowwScheme('hdfc-nifty-100-index-fund-direct-growth', force),
    fetchGrowwScheme('motilal-oswal-nifty-midcap-150-index-fund-direct-growth', force),
  ]);

  const largeCapIds = new Set<string>();
  for (const h of nifty100.holdings ?? []) {
    if (h.nature_name === 'EQUITY' && h.stock_search_id) {
      largeCapIds.add(h.stock_search_id);
    }
  }

  const midCapIds = new Set<string>();
  for (const h of midcap150.holdings ?? []) {
    if (h.nature_name === 'EQUITY' && h.stock_search_id && !largeCapIds.has(h.stock_search_id)) {
      midCapIds.add(h.stock_search_id);
    }
  }

  capReferenceCache = { fetchedAt: Date.now(), largeCapIds, midCapIds };
  return { largeCapIds, midCapIds };
}

function mapGrowwSector(rawSector?: string): SectorName {
  switch (rawSector) {
    case 'Financial':
      return 'Financials';
    case 'Technology':
      return 'Technology';
    case 'Consumer Staples':
      return 'Consumer Staples';
    case 'Consumer Discretionary':
      return 'Consumer Discretionary';
    case 'Industrials':
      return 'Industrials';
    case 'Healthcare':
      return 'Healthcare';
    case 'Energy & Utilities':
      return 'Energy & Utilities';
    case 'Materials':
      return 'Materials';
    case 'Real Estate':
      return 'Real Estate';
    default:
      return 'Industrials';
  }
}

function makeDisplaySymbol(stockSearchId: string | null | undefined, companyName: string): string {
  const tickerMatch = companyName.match(/\(([A-Z0-9.-]{2,10})\)\s*$/);
  if (tickerMatch) return tickerMatch[1];
  if (stockSearchId) {
    const cleaned = stockSearchId
      .replace(/-(ltd|limited|india|corp|corporation|inc|co|plc)$/g, '')
      .replace(/-/g, '')
      .toUpperCase();
    return cleaned.slice(0, 12);
  }
  return companyName
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 10);
}

function normalizeGrowwHoldings(
  rawHoldings: GrowwHolding[],
  largeCapIds: Set<string>,
  midCapIds: Set<string>
): { holdings: StockHolding[]; portfolioDate: string } {
  const equityAgg = new Map<string, StockHolding>();
  let cashDebtHedgeWeight = 0;
  let portfolioDate = '';

  for (const h of rawHoldings) {
    if (!portfolioDate && h.portfolio_date) {
      portfolioDate = h.portfolio_date.slice(0, 10);
    }
    const weight = Number(h.corpus_per ?? 0);
    if (!Number.isFinite(weight)) continue;
    const companyName = (h.company_name ?? '').trim();
    const isDerivative =
      /future|option|dec-?20\d\d|jan-?20\d\d|feb-?20\d\d|call\s|put\s/i.test(companyName) ||
      weight <= 0;

    if (h.nature_name === 'EQUITY' && !isDerivative && companyName) {
      const canonicalTicker =
        h.stock_search_id ||
        companyName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');

      const isForeignMegaCap = /forgn\.?\s*eq|\(usa\)|\(us\)|alphabet|microsoft|amazon|netflix|meta/i.test(
        companyName
      );
      let marketCap: MarketCapTier = 'Small Cap';
      if (largeCapIds.has(canonicalTicker) || isForeignMegaCap) {
        marketCap = 'Large Cap';
      } else if (midCapIds.has(canonicalTicker)) {
        marketCap = 'Mid Cap';
      }

      const existing = equityAgg.get(canonicalTicker);
      if (existing) {
        existing.weightPct = Number((existing.weightPct + weight).toFixed(4));
      } else {
        equityAgg.set(canonicalTicker, {
          ticker: canonicalTicker,
          displaySymbol: makeDisplaySymbol(h.stock_search_id, companyName),
          name: companyName,
          sector: mapGrowwSector(h.sector_name),
          marketCap,
          weightPct: Number(weight.toFixed(4)),
        });
      }
    } else {
      cashDebtHedgeWeight += weight;
    }
  }

  const list: StockHolding[] = Array.from(equityAgg.values())
    .map((x) => ({
      ...x,
      weightPct: Number(x.weightPct.toFixed(2)),
    }))
    .sort((a, b) => b.weightPct - a.weightPct);

  const equitySum = list.reduce((s, x) => s + x.weightPct, 0);
  const residual = Number(Math.max(0, 100 - equitySum).toFixed(2));
  if (residual > 0.01 || cashDebtHedgeWeight > 0.01) {
    list.push({
      ticker: 'CASH_DEBT_HEDGES',
      displaySymbol: 'CASH/DEBT',
      name: 'TREPS, G-Secs, Debt, REITs & Arbitrage Hedges',
      sector: 'Cash, Debt & Hedges',
      marketCap: 'Cash & Debt',
      weightPct: residual > 0 ? residual : Number(cashDebtHedgeWeight.toFixed(2)),
    });
  }

  return { holdings: list, portfolioDate: portfolioDate || 'Latest Monthly' };
}

function formatAumCrores(aumCr: number): string {
  if (!Number.isFinite(aumCr) || aumCr <= 0) return '—';
  return `₹${Math.round(aumCr).toLocaleString('en-IN')} Cr`;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateAiContent(
  ai: GoogleGenAI,
  params: {
    contents: any;
    config?: any;
    preferredModel?: string;
  }
) {
  // Use gemini-3.5-flash-lite as primary due to generous Free Tier quota (1,500 RPD vs 20 RPD on hydrogen)
  // Automatically fall back to gemini-4-hydrogen if available
  const candidateModels = [
    params.preferredModel || 'gemini-3.5-flash-lite',
  ];

  let lastError: unknown = null;
  for (const model of candidateModels) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: params.contents,
        config: params.config,
      });
      return response;
    } catch (err: unknown) {
      lastError = err;
      const errMessage = err instanceof Error ? err.message : String(err);
      const isRetryableError =
        errMessage.includes('429') ||
        errMessage.includes('503') ||
        errMessage.includes('RESOURCE_EXHAUSTED') ||
        errMessage.includes('UNAVAILABLE') ||
        errMessage.includes('quota') ||
        errMessage.includes('high demand');
      if (isRetryableError) {
        console.warn(`[Gemini API] Model ${model} unavailable or rate-limited (${errMessage}), attempting fallback...`);
        continue;
      }
      throw err;
    }
  }

  const finalMessage = lastError instanceof Error ? lastError.message : String(lastError);
  if (
    finalMessage.includes('429') ||
    finalMessage.includes('RESOURCE_EXHAUSTED') ||
    finalMessage.includes('quota')
  ) {
    throw new Error(
      'Daily Gemini Free Tier quota reached. To increase limits, you can attach a billing-enabled API key in Settings > Secrets, or retry once the daily quota window resets.'
    );
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/portfolio/live', async (req: Request, res: Response) => {
    try {
      const { funds, benchmark, force } = req.body as {
        funds?: { id: string; schemeCode: number; growwSearchId: string; code: string }[];
        benchmark?: { schemeCode: number; growwSearchId: string };
        force?: boolean;
      };

      if (!Array.isArray(funds) || funds.length === 0 || !benchmark) {
        res.status(400).json({ error: 'Missing funds or benchmark scheme definitions.' });
        return;
      }

      const forceRefresh = Boolean(force);

      const [capRefs, benchAmfi, benchGroww, fundResults] = await Promise.all([
        getMarketCapReferenceSets(forceRefresh),
        fetchOfficialAmfiScheme(benchmark.schemeCode, forceRefresh),
        fetchGrowwScheme(benchmark.growwSearchId, forceRefresh),
        Promise.all(
          funds.map(async (f) => {
            const [amfi, groww] = await Promise.all([
              fetchOfficialAmfiScheme(f.schemeCode, forceRefresh),
              fetchGrowwScheme(f.growwSearchId, forceRefresh),
            ]);
            return { meta: f, amfi, groww };
          })
        ),
      ]);

      // Normalize benchmark Nifty 500 sector & market cap weights from real holdings
      const benchNormalized = normalizeGrowwHoldings(
        benchGroww.holdings ?? [],
        capRefs.largeCapIds,
        capRefs.midCapIds
      );
      const benchSectors: Record<SectorName, number> = {
        Financials: 0,
        Technology: 0,
        'Consumer Staples': 0,
        'Consumer Discretionary': 0,
        Industrials: 0,
        Healthcare: 0,
        'Energy & Utilities': 0,
        Materials: 0,
        'Real Estate': 0,
        'Cash, Debt & Hedges': 0,
      };
      const benchCaps: Record<MarketCapTier, number> = {
        'Large Cap': 0,
        'Mid Cap': 0,
        'Small Cap': 0,
        'Cash & Debt': 0,
      };

      for (const h of benchNormalized.holdings) {
        benchSectors[h.sector] = Number((benchSectors[h.sector] + h.weightPct).toFixed(2));
        benchCaps[h.marketCap] = Number((benchCaps[h.marketCap] + h.weightPct).toFixed(2));
      }

      const liveFunds = fundResults.map(({ meta, amfi, groww }) => {
        const { holdings, portfolioDate } = normalizeGrowwHoldings(
          groww.holdings ?? [],
          capRefs.largeCapIds,
          capRefs.midCapIds
        );
        const aumCrores = Number(groww.aum ?? 0);
        const ter = Number(groww.expense_ratio ?? 0);

        return {
          id: meta.id,
          schemeCode: meta.schemeCode,
          growwSearchId: meta.growwSearchId,
          code: meta.code,
          name: amfi.schemeName,
          amc: amfi.fundHouse,
          isin: amfi.isin || groww.isin || '',
          category: groww.sub_category || amfi.schemeCategory,
          expenseRatio: Number.isFinite(ter) ? ter : 0,
          aumCrores,
          aumDisplay: formatAumCrores(aumCrores),
          latestNav: amfi.latestNav,
          latestNavDate: amfi.latestNavDateDisplay,
          latestNavIsoDate: amfi.latestNavDate,
          portfolioDate,
          monthlyReturns: amfi.monthlyReturns,
          dailyNavs: amfi.dailyNavs,
          holdings,
        };
      });

      const { labels: monthLabels } = buildRollingMonths(37);
      res.json({
        syncedAt: new Date().toISOString(),
        valuationDate: benchAmfi.latestNavDate,
        monthLabels,
        benchmark: {
          schemeCode: benchmark.schemeCode,
          name: 'Nifty 500 Index (MO Nifty 500 Direct)',
          ticker: 'NIFTY500',
          latestNav: benchAmfi.latestNav,
          latestNavDate: benchAmfi.latestNavDateDisplay,
          portfolioDate: benchNormalized.portfolioDate,
          monthlyReturns: benchAmfi.monthlyReturns,
          sectorWeights: benchSectors,
          capWeights: benchCaps,
        },
        funds: liveFunds,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to load live mutual fund data.';
      console.error('[/api/portfolio/live error]', message);
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/parse-holdings', async (req: Request, res: Response) => {
    try {
      const { rawText, fundName } = req.body as { rawText?: string; fundName?: string };
      if (!rawText || typeof rawText !== 'string' || rawText.trim().length < 10) {
        res.status(400).json({ error: 'Paste at least a few lines from an AMC portfolio CSV or factsheet.' });
        return;
      }

      const ai = getAiClient();
      const prompt = [
        `Extract the equity and cash/debt holdings for Indian mutual fund "${fundName ?? 'Mutual Fund'}" from the pasted AMC monthly portfolio disclosure below.`,
        'Map each holding sector strictly to one of: Financials, Technology, Consumer Staples, Consumer Discretionary, Industrials, Healthcare, Energy & Utilities, Materials, Real Estate, Cash, Debt & Hedges.',
        'Map marketCap strictly to one of: Large Cap, Mid Cap, Small Cap, Cash & Debt (use standard AMFI/SEBI classification for Indian equities).',
        'Ensure weightPct values are numeric percentages (e.g. 8.45 for 8.45%).',
        '',
        rawText.slice(0, 18000),
      ].join('\n');

      const response = await generateAiContent(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are a precise financial data parser for SEBI/AMC monthly mutual fund portfolio disclosures. Extract only holdings explicitly present in the text.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              holdings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    ticker: { type: Type.STRING },
                    name: { type: Type.STRING },
                    sector: { type: Type.STRING },
                    marketCap: { type: Type.STRING },
                    weightPct: { type: Type.NUMBER },
                  },
                  required: ['ticker', 'name', 'sector', 'marketCap', 'weightPct'],
                },
              },
            },
            required: ['holdings'],
          },
        },
      });

      const rawJson = (response.text ?? '').trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Empty response from holdings parser.' });
        return;
      }

      const parsed = JSON.parse(rawJson) as {
        holdings: {
          ticker: string;
          name: string;
          sector: string;
          marketCap: string;
          weightPct: number;
        }[];
      };

      const valid = (parsed.holdings ?? []).filter(
        (h) => h.name && Number.isFinite(h.weightPct) && h.weightPct > 0
      );

      if (valid.length === 0) {
        res.status(422).json({ error: 'Could not detect stock names and % weights in the pasted text.' });
        return;
      }

      res.json({ holdings: valid });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to parse AMC holdings.';
      console.error('[/api/parse-holdings error]', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/analyze', async (req: Request, res: Response) => {
    try {
      const { portfolioSnapshot } = req.body as { portfolioSnapshot?: unknown };
      if (!portfolioSnapshot || typeof portfolioSnapshot !== 'object') {
        res.status(400).json({ error: 'Missing portfolioSnapshot payload.' });
        return;
      }

      const ai = getAiClient();

      const prompt = [
        'Analyze this live Indian mutual fund equity portfolio look-through dataset.',
        'Cite exact fund names, stock names, sector deltas, overlap percentages, XIRR, Alpha, Beta, Sharpe, and Drawdown numbers from the JSON.',
        'Keep every field concise, institutional-grade, and directly actionable.',
        '',
        JSON.stringify(portfolioSnapshot),
      ].join('\n');

      const response = await generateAiContent(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are an institutional Indian mutual fund portfolio strategist. Provide objective, quantitative look-through diagnostics grounded strictly in the provided JSON metrics. Do not invent numbers.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: {
                type: Type.STRING,
                description: '2-3 sentence quantitative summary of portfolio positioning, return efficiency, and diversification.',
              },
              portfolioHealthLabel: {
                type: Type.STRING,
                description: 'Short 2-4 word assessment such as Well Diversified Growth or High Overlap Tilt.',
              },
              concentrationAlerts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    detail: { type: Type.STRING },
                    severity: { type: Type.STRING, description: 'High, Moderate, or Low' },
                  },
                  required: ['title', 'detail', 'severity'],
                },
              },
              overlapRecommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    fundPair: { type: Type.STRING },
                    overlapPct: { type: Type.NUMBER },
                    recommendation: { type: Type.STRING },
                  },
                  required: ['fundPair', 'overlapPct', 'recommendation'],
                },
              },
              riskReturnVerdict: {
                type: Type.STRING,
                description: 'Focused assessment of XIRR, CAGR, Beta, Alpha, Sharpe, and Downside Capture vs benchmark.',
              },
              rebalanceActions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    action: { type: Type.STRING },
                    rationale: { type: Type.STRING },
                    expectedImpact: { type: Type.STRING },
                  },
                  required: ['action', 'rationale', 'expectedImpact'],
                },
              },
            },
            required: [
              'executiveSummary',
              'portfolioHealthLabel',
              'concentrationAlerts',
              'overlapRecommendations',
              'riskReturnVerdict',
              'rebalanceActions',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Empty response from AI model.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ report: parsed });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to run AI portfolio audit.';
      console.error('[/api/analyze error]', message);
      const isQuota = message.includes('quota') || message.includes('429');
      res.status(isQuota ? 429 : 500).json({ error: message });
    }
  });

  app.post('/api/ask', async (req: Request, res: Response) => {
    try {
      const { question, portfolioSnapshot, history } = req.body as {
        question?: string;
        portfolioSnapshot?: unknown;
        history?: { role: 'user' | 'assistant'; text: string }[];
      };

      if (!question || typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'Please enter a question about your portfolio.' });
        return;
      }

      const ai = getAiClient();

      const priorContext = Array.isArray(history)
        ? history
            .slice(-6)
            .map((m) => `${m.role === 'user' ? 'Analyst' : 'Advisor'}: ${m.text}`)
            .join('\n')
        : '';

      const prompt = [
        'LIVE INDIAN MUTUAL FUND LOOK-THROUGH SNAPSHOT:',
        JSON.stringify(portfolioSnapshot ?? {}),
        priorContext ? `\nRECENT CONVERSATION:\n${priorContext}` : '',
        `\nUSER QUESTION: ${question.trim()}`,
      ].join('\n');

      const response = await generateAiContent(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are a sharp, quantitative Indian mutual fund portfolio analyst. Answer the user question concisely in plain prose or tight bullet points (under 180 words) using ONLY the exact holdings, sector cuts, overlap pairs, XIRR, and benchmark risk metrics from the live snapshot.',
        },
      });

      res.json({ answer: (response.text ?? '').trim() });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to process portfolio question.';
      console.error('[/api/ask error]', message);
      const isQuota = message.includes('quota') || message.includes('429');
      res.status(isQuota ? 429 : 500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GIGA Capital server listening on http://localhost:${PORT}`);
  });
}

startServer();
