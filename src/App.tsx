import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  BarChart3,
  BrainCircuit,
  Download,
  Grid2x2,
  PieChart,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  BENCHMARK_SCHEME,
  computeRealValueFromCashflows,
  INDIA_FUND_REGISTRY,
  MONTH_LABELS,
} from './data/fundsUniverse';
import type {
  AiAuditReport,
  CashflowEntry,
  LivePortfolioConfig,
  MutualFund,
  StockHolding,
} from './types/portfolio';
import { analyzePortfolio } from './utils/analytics';
import { buildPortfolioSnapshot } from './utils/aiSnapshot';
import { FundBasketTable, PortfolioKpiStrip } from './components/OverviewFundsView';
import { AiCopilotView, type AiChatMessage } from './components/AiCopilotView';
import { StockLookThroughView } from './components/StockLookThroughView';
import { SectorCapCutsView } from './components/SectorCapCutsView';
import { OverlapMatrixView } from './components/OverlapMatrixView';
import { ReturnsRiskView } from './components/ReturnsRiskView';
import { StressTestView } from './components/StressTestView';
import { FundInspectorModal } from './components/FundInspectorModal';

type AnalysisTabId = 'ai' | 'stocks' | 'sectors' | 'overlap' | 'risk' | 'stress';

interface StoredOverrides {
  active?: Record<string, boolean>;
  customWeights?: Record<string, number>;
  customCashflows?: Record<string, CashflowEntry[]>;
  customHoldings?: Record<string, StockHolding[]>;
}

interface LiveApiFundPayload {
  id: string;
  schemeCode: number;
  growwSearchId: string;
  code: string;
  name: string;
  amc: string;
  isin: string;
  category: string;
  expenseRatio: number;
  aumCrores: number;
  aumDisplay: string;
  latestNav: number;
  latestNavDate: string;
  portfolioDate: string;
  monthlyReturns: (number | null)[];
  dailyNavs: { date: string; nav: number }[];
  holdings: StockHolding[];
}

interface LiveApiResponse {
  syncedAt: string;
  valuationDate: string;
  monthLabels?: string[];
  benchmark: LivePortfolioConfig['benchmark'];
  funds: LiveApiFundPayload[];
}

const STORAGE_KEY = 'meridian_india_analyzer_v5';

const ANALYSIS_TABS: { id: AnalysisTabId; label: string; icon: typeof BarChart3 }[] = [
  { id: 'stocks', label: 'Stock Look-Through', icon: BarChart3 },
  { id: 'sectors', label: 'Sector & Cap Cuts', icon: PieChart },
  { id: 'overlap', label: 'Fund Overlap Matrix', icon: Grid2x2 },
  { id: 'risk', label: 'Returns & Risk', icon: TrendingUp },
  { id: 'stress', label: 'Stress Test', icon: ShieldAlert },
  { id: 'ai', label: 'AI Portfolio Analyst', icon: BrainCircuit },
];

const QUICK_AI_PROMPTS = [
  { label: 'Cut Overlap', q: 'Which two funds have the highest redundant stock overlap and should I trim one?' },
  { label: 'Crash Risk', q: 'How resilient is my current basket under a mid and small-cap drawdown?' },
  { label: 'Weight Optimizer', q: 'Suggest specific fund weight adjustments to improve Sharpe and lower concentration.' },
];

function readStoredOverrides(): StoredOverrides {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as StoredOverrides;
  } catch {
    // ignore storage errors
  }
  return {};
}

export default function App() {
  const [config, setConfig] = useState<LivePortfolioConfig | null>(null);
  const [funds, setFunds] = useState<MutualFund[]>([]);
  const [loadingLive, setLoadingLive] = useState<boolean>(true);
  const [liveError, setLiveError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AnalysisTabId>('stocks');
  const [inspectedFundId, setInspectedFundId] = useState<string | null>(null);

  // Shared AI Portfolio Intelligence State
  const [aiReport, setAiReport] = useState<AiAuditReport | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditIsStale, setAuditIsStale] = useState(false);

  const [aiMessages, setAiMessages] = useState<AiChatMessage[]>([]);
  const [askingAi, setAskingAi] = useState(false);
  const [askAiError, setAskAiError] = useState<string | null>(null);
  const [commandQuery, setCommandQuery] = useState('');

  const fetchedOnceRef = useRef(false);
  const autoAuditedRef = useRef(false);
  const tabsAnchorRef = useRef<HTMLDivElement | null>(null);

  const loadLivePortfolio = useCallback(async (force = false, ignoreOverrides = false) => {
    setLoadingLive(true);
    setLiveError(null);
    try {
      const res = await fetch('/api/portfolio/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          funds: INDIA_FUND_REGISTRY.map((f) => ({
            id: f.id,
            schemeCode: f.schemeCode,
            growwSearchId: f.growwSearchId,
            code: f.code,
          })),
          benchmark: {
            schemeCode: BENCHMARK_SCHEME.schemeCode,
            growwSearchId: BENCHMARK_SCHEME.growwSearchId,
          },
          force,
        }),
      });
      const data = (await res.json()) as LiveApiResponse & { error?: string };
      if (!res.ok || !data.funds || !data.benchmark) {
        throw new Error(data.error || 'Failed to load live AMFI & SEBI portfolio data.');
      }

      const overrides: StoredOverrides = ignoreOverrides ? {} : readStoredOverrides();

      const hydratedFunds: MutualFund[] = data.funds.map((lf) => {
        const reg = INDIA_FUND_REGISTRY.find((r) => r.id === lf.id)!;
        const cashflows = overrides.customCashflows?.[lf.id] ?? [];
        const personalVal = computeRealValueFromCashflows(
          cashflows,
          lf.dailyNavs,
          lf.latestNav
        );
        const customWeight = overrides.customWeights?.[lf.id];
        const customHoldings = overrides.customHoldings?.[lf.id];

        return {
          id: lf.id,
          schemeCode: lf.schemeCode,
          growwSearchId: lf.growwSearchId,
          isin: lf.isin,
          code: lf.code,
          name: lf.name,
          amc: lf.amc,
          category: reg.category,
          expenseRatio: lf.expenseRatio,
          aumCrores: lf.aumCrores,
          aumDisplay: lf.aumDisplay,
          latestNav: lf.latestNav,
          latestNavDate: lf.latestNavDate,
          portfolioDate: lf.portfolioDate,
          holdingsSource: customHoldings ? 'amc-imported' : 'sebi-disclosure',
          analyzerWeight: customWeight !== undefined ? customWeight : reg.defaultWeight,
          active: overrides.active?.[lf.id] ?? true,
          monthlyReturns: lf.monthlyReturns,
          dailyNavs: lf.dailyNavs,
          cashflows,
          personalInvestedAmount: personalVal.investedAmount,
          personalCurrentValue: personalVal.currentValue,
          holdings: customHoldings ?? lf.holdings,
        };
      });

      setConfig({
        valuationDate: data.valuationDate,
        riskFreeRatePct: 6.5,
        monthLabels: data.monthLabels && data.monthLabels.length > 0 ? data.monthLabels : MONTH_LABELS,
        benchmark: data.benchmark,
      });
      setFunds(hydratedFunds);
    } catch (err: unknown) {
      setLiveError(
        err instanceof Error ? err.message : 'Unable to reach live AMFI & SEBI portfolio feeds.'
      );
    } finally {
      setLoadingLive(false);
    }
  }, []);

  useEffect(() => {
    if (fetchedOnceRef.current) return;
    fetchedOnceRef.current = true;
    void loadLivePortfolio(false, false);
  }, [loadLivePortfolio]);

  const persistOverrides = useCallback((nextFunds: MutualFund[]) => {
    try {
      const active: Record<string, boolean> = {};
      const customHoldings: Record<string, StockHolding[]> = {};
      const customCashflows: Record<string, CashflowEntry[]> = {};
      const customWeights: Record<string, number> = {};

      for (const f of nextFunds) {
        active[f.id] = f.active;
        customWeights[f.id] = f.analyzerWeight;
        if (f.cashflows.length > 0) {
          customCashflows[f.id] = f.cashflows;
        }
        if (f.holdingsSource === 'amc-imported') {
          customHoldings[f.id] = f.holdings;
        }
      }
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ active, customWeights, customCashflows, customHoldings })
      );
    } catch {
      // ignore storage errors
    }
  }, []);

  const analytics = useMemo(() => {
    if (!config || funds.length === 0) return null;
    return analyzePortfolio(config, funds);
  }, [config, funds]);

  const aiSnapshot = useMemo(() => {
    if (!config || !analytics) return null;
    return buildPortfolioSnapshot(config, analytics, funds);
  }, [config, analytics, funds]);

  const runAiAudit = useCallback(async () => {
    if (!aiSnapshot || loadingAudit) return;
    setLoadingAudit(true);
    setAuditError(null);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ portfolioSnapshot: aiSnapshot }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate AI portfolio audit.');
      }
      setAiReport(data.report);
      setAuditIsStale(false);
    } catch (err: unknown) {
      setAuditError(err instanceof Error ? err.message : 'Unable to reach analysis service.');
    } finally {
      setLoadingAudit(false);
    }
  }, [aiSnapshot, loadingAudit]);

  // Auto-generate initial live AI Portfolio Audit once live data hydrates
  useEffect(() => {
    if (
      autoAuditedRef.current ||
      !aiSnapshot ||
      !analytics ||
      analytics.activeFundCount === 0 ||
      loadingAudit
    ) {
      return;
    }
    autoAuditedRef.current = true;
    void runAiAudit();
  }, [aiSnapshot, analytics, loadingAudit, runAiAudit]);

  const askAiQuestion = useCallback(
    async (q: string) => {
      const trimmed = q.trim();
      if (!trimmed || askingAi || !aiSnapshot) return;

      setAskAiError(null);
      const nextHistory: AiChatMessage[] = [...aiMessages, { role: 'user', text: trimmed }];
      setAiMessages(nextHistory);
      setAskingAi(true);

      try {
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: trimmed,
            portfolioSnapshot: aiSnapshot,
            history: nextHistory,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to answer portfolio question.');
        }
        setAiMessages((prev) => [...prev, { role: 'assistant', text: data.answer }]);
      } catch (err: unknown) {
        setAskAiError(err instanceof Error ? err.message : 'Unable to answer question.');
      } finally {
        setAskingAi(false);
      }
    },
    [aiMessages, askingAi, aiSnapshot]
  );

  const handleCommandBarSubmit = (e: React.FormEvent, preset?: string) => {
    e.preventDefault();
    const q = (preset ?? commandQuery).trim();
    if (!q || !analytics) return;
    if (!preset) setCommandQuery('');
    setActiveTab('ai');
    void askAiQuestion(q);
    tabsAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleToggleFund = (fundId: string) => {
    setAuditIsStale(true);
    setFunds((prev) => {
      const next = prev.map((f) => (f.id === fundId ? { ...f, active: !f.active } : f));
      persistOverrides(next);
      return next;
    });
  };

  const handleUpdateWeight = (fundId: string, newWeight: number) => {
    setAuditIsStale(true);
    setFunds((prev) => {
      const next = prev.map((f) =>
        f.id === fundId ? { ...f, analyzerWeight: newWeight } : f
      );
      persistOverrides(next);
      return next;
    });
  };

  const handleUpdateFund = (updated: MutualFund) => {
    setAuditIsStale(true);
    setFunds((prev) => {
      const next = prev.map((f) => (f.id === updated.id ? updated : f));
      persistOverrides(next);
      return next;
    });
  };

  const handleResetDefaults = () => {
    setAuditIsStale(true);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    void loadLivePortfolio(false, true);
  };

  const handleRestoreAllFunds = () => {
    setAuditIsStale(true);
    setFunds((prev) => {
      const next = prev.map((f) => ({ ...f, active: true }));
      persistOverrides(next);
      return next;
    });
  };

  const handleExportCsv = () => {
    if (!analytics) return;
    const header = [
      'Symbol',
      'Company',
      'Sector',
      'MarketCap',
      'FundsHolding',
      'CombinedWeightPct',
    ];
    const rows = analytics.stocks.map((s) => [
      s.displaySymbol,
      `"${s.name.replace(/"/g, '""')}"`,
      `"${s.sector}"`,
      s.marketCap,
      String(s.fundCount),
      s.portfolioWeightPct.toFixed(2),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'giga-capital-live-lookthrough.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const inspectedFund = inspectedFundId
    ? funds.find((f) => f.id === inspectedFundId) ?? null
    : null;
  const inspectedSummary =
    inspectedFund && analytics
      ? analytics.fundSummaries.find((s) => s.fundId === inspectedFund.id)
      : undefined;

  const latestNavDate = funds[0]?.latestNavDate ?? '';
  const latestPortfolioDate = funds[0]?.portfolioDate ?? '';

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#090B10] bg-[radial-gradient(ellipse_80%_40%_at_50%_-10%,rgba(20,184,166,0.11),transparent)] text-slate-100 flex flex-col">
        {/* Top Header */}
        <header className="h-14 bg-[#090B10]/85 backdrop-blur-md border-b border-white/[0.08] px-4 sm:px-6 sticky top-0 z-30">
          <div className="max-w-[1320px] mx-auto h-full flex items-center justify-between gap-8">
            <span className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              GIGA Capital
            </span>
          </div>
        </header>

        {/* Workspace Toolbar */}
        <div className="px-4 sm:px-6 pt-5 pb-1 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 max-w-[1320px] w-full mx-auto">
          <div className="text-xs text-slate-400 tabular-nums leading-relaxed">
            {loadingLive && !config ? (
              <span>Fetching live AMFI NAVs &amp; SEBI monthly portfolio disclosures...</span>
            ) : config ? (
              <>
                <span className="font-medium text-slate-200">
                  Live AMFI NAVs ({latestNavDate})
                </span>
                <span aria-hidden="true"> · </span>
                <span>SEBI Monthly Holdings ({latestPortfolioDate})</span>
                <span aria-hidden="true"> · </span>
                <span>Benchmark: {config.benchmark.name} (Rf 6.50%)</span>
              </>
            ) : (
              <span className="text-red-400 font-medium">Live data unavailable</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => void loadLivePortfolio(true, false)}
              disabled={loadingLive}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-300 bg-teal-500/10 border border-teal-500/25 rounded-md hover:bg-teal-500/20 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingLive ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {loadingLive ? 'Refreshing Live Feeds...' : 'Refresh Live Data'}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!analytics || analytics.activeFundCount === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/[0.04] border border-white/[0.09] rounded-md hover:bg-white/[0.08] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              Export Stock CSV
            </button>
            <button
              type="button"
              onClick={handleResetDefaults}
              disabled={loadingLive}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/[0.04] border border-white/[0.09] rounded-md hover:bg-white/[0.08] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              Reset Weights
            </button>
          </div>
        </div>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1320px] w-full mx-auto space-y-6">
          {loadingLive && !analytics ? (
            <div className="space-y-6">
              <div className="bg-[#11151D] border border-white/[0.08] rounded-xl p-5 space-y-3 animate-pulse">
                <div className="h-4 bg-white/[0.08] rounded w-64" />
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div key={idx} className="h-9 bg-white/[0.04] rounded w-full" />
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-[#11151D] border border-white/[0.08] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-white/[0.07]">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="p-5 animate-pulse space-y-3">
                    <div className="h-3 bg-white/[0.08] rounded w-28" />
                    <div className="h-7 bg-white/[0.1] rounded w-36" />
                    <div className="h-3 bg-white/[0.05] rounded w-44" />
                  </div>
                ))}
              </div>
            </div>
          ) : liveError && !analytics ? (
            <div className="bg-[#11151D] border border-red-500/30 rounded-xl p-8 text-center">
              <h2 className="text-base font-semibold text-white">
                Unable to Fetch Live AMFI / SEBI Portfolio Data
              </h2>
              <p className="text-xs text-red-400 mt-1.5 max-w-lg mx-auto">{liveError}</p>
              <button
                type="button"
                onClick={() => void loadLivePortfolio(true, false)}
                className="mt-4 px-4 py-2 text-xs font-semibold text-slate-950 bg-teal-400 rounded-md hover:bg-teal-300 transition-colors"
              >
                Retry Live Sync
              </button>
            </div>
          ) : analytics && config ? (
            <div className="space-y-6">
              {/* 1. 10-Fund Basket Selection at the Very Top */}
              <FundBasketTable
                config={config}
                funds={funds}
                analytics={analytics}
                onToggleFund={handleToggleFund}
                onUpdateWeight={handleUpdateWeight}
                onInspectFund={(id) => setInspectedFundId(id)}
              />

              {/* 2. Overall Portfolio KPIs & Sparkline Strip */}
              <PortfolioKpiStrip analytics={analytics} />

              {/* 3. AI Portfolio Intelligence Command Bar */}
              <section
                aria-label="AI Portfolio Command Bar"
                className="bg-[#11151D] border border-teal-400/25 rounded-xl p-4 sm:p-5"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-teal-400/15 border border-teal-400/30 flex items-center justify-center text-teal-300 shrink-0">
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-white">
                          AI Portfolio Intelligence
                        </span>
                        {aiReport?.portfolioHealthLabel && (
                          <span className="text-xs font-mono text-teal-300">
                            · {aiReport.portfolioHealthLabel}
                          </span>
                        )}
                        {loadingAudit && (
                          <span className="text-xs text-teal-300">· Auditing live portfolio...</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">
                        {aiReport
                          ? aiReport.executiveSummary
                          : 'Ask anything about stock crowding, fund overlap, downside risk, or rebalancing across your 10 Indian mutual funds.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {QUICK_AI_PROMPTS.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        disabled={askingAi}
                        onClick={(e) => handleCommandBarSubmit(e, item.q)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-white/[0.04] border border-white/[0.09] rounded-md hover:bg-teal-500/15 hover:border-teal-400/35 hover:text-white transition-colors whitespace-nowrap shrink-0"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <form
                  onSubmit={(e) => handleCommandBarSubmit(e)}
                  className="mt-3.5 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={commandQuery}
                    onChange={(e) => setCommandQuery(e.target.value)}
                    placeholder="Ask GIGA AI: e.g. 'Which funds should I consolidate to drop overlap below 20%?' or 'Audit my small-cap crash risk'"
                    className="flex-1 px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 bg-[#090B10] border border-white/[0.1] rounded-md focus:border-teal-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={askingAi || !commandQuery.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-teal-400 rounded-md hover:bg-teal-300 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    Analyze
                  </button>
                </form>
              </section>

              {/* Section Tabs Directly Under Funds Selection */}
              <div
                ref={tabsAnchorRef}
                className="border-b border-white/[0.08] flex items-center gap-1 overflow-x-auto scroll-mt-16"
                role="tablist"
                aria-label="Look-through analysis sections"
              >
                {ANALYSIS_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const isSelected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative inline-flex items-center gap-2 px-4 py-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 rounded-t-md ${
                        isSelected
                          ? 'text-teal-300 bg-[#11151D]'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.03]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{tab.label}</span>
                      {isSelected && (
                        <motion.span
                          layoutId="activeAnalysisTab"
                          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                          className="absolute left-0 right-0 bottom-0 h-0.5 bg-teal-400"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Active Analysis Cut */}
              {analytics.activeFundCount === 0 ? (
                <section className="bg-[#11151D] border border-white/[0.08] rounded-xl p-10 text-center">
                  <h2 className="text-base font-semibold text-white">
                    No Active Mutual Funds Selected
                  </h2>
                  <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                    Enable at least one mutual fund above to compute combined stock look-through,
                    sector/cap tilts, pairwise overlap, and AI portfolio diagnostics.
                  </p>
                  <button
                    type="button"
                    onClick={handleRestoreAllFunds}
                    className="mt-4 px-4 py-2 text-xs font-semibold text-slate-950 bg-teal-400 rounded-md hover:bg-teal-300 transition-colors"
                  >
                    Restore All 10 Funds
                  </button>
                </section>
              ) : (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeTab}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  >
                    {activeTab === 'ai' && (
                      <AiCopilotView
                        config={config}
                        analytics={analytics}
                        report={aiReport}
                        loadingAudit={loadingAudit}
                        auditError={auditError}
                        auditIsStale={auditIsStale}
                        onRunAudit={() => void runAiAudit()}
                        messages={aiMessages}
                        asking={askingAi}
                        askError={askAiError}
                        onAskQuestion={(q) => void askAiQuestion(q)}
                      />
                    )}
                    {activeTab === 'stocks' && <StockLookThroughView analytics={analytics} />}
                    {activeTab === 'sectors' && (
                      <SectorCapCutsView config={config} funds={funds} analytics={analytics} />
                    )}
                    {activeTab === 'overlap' && (
                      <OverlapMatrixView
                        funds={funds}
                        analytics={analytics}
                        onToggleFund={handleToggleFund}
                      />
                    )}
                    {activeTab === 'risk' && (
                      <ReturnsRiskView config={config} analytics={analytics} />
                    )}
                    {activeTab === 'stress' && (
                      <StressTestView config={config} funds={funds} analytics={analytics} />
                    )}
                  </motion.div>
                </AnimatePresence>
              )}
            </div>
          ) : null}
        </main>

        {inspectedFund && config && (
          <FundInspectorModal
            fund={inspectedFund}
            config={config}
            summary={inspectedSummary}
            onClose={() => setInspectedFundId(null)}
            onUpdateFund={handleUpdateFund}
          />
        )}
      </div>
    </MotionConfig>
  );
}
