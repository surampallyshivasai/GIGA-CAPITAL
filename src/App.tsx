import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  BarChart3,
  BookOpen,
  BrainCircuit,
  Download,
  ExternalLink,
  Grid2x2,
  Linkedin,
  PieChart,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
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
import { InteractiveReadmeModal } from './components/InteractiveReadmeModal';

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

const ANALYSIS_TABS: { id: AnalysisTabId; label: string; icon: typeof BarChart3; badge?: string }[] = [
  { id: 'stocks', label: 'Stock Look-Through', icon: BarChart3 },
  { id: 'sectors', label: 'Sector & Cap Cuts', icon: PieChart },
  { id: 'overlap', label: 'Fund Overlap Matrix', icon: Grid2x2 },
  { id: 'risk', label: 'Returns & Risk', icon: TrendingUp },
  { id: 'stress', label: 'Stress Test', icon: ShieldAlert },
  { id: 'ai', label: 'AI Portfolio Analyst', icon: BrainCircuit, badge: 'AI' },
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
  const [showReadmeModal, setShowReadmeModal] = useState(false);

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

  // Generate live AI Portfolio Audit when user visits the AI tab
  useEffect(() => {
    if (
      activeTab !== 'ai' ||
      autoAuditedRef.current ||
      !aiSnapshot ||
      !analytics ||
      analytics.activeFundCount === 0 ||
      loadingAudit ||
      aiReport
    ) {
      return;
    }
    autoAuditedRef.current = true;
    void runAiAudit();
  }, [activeTab, aiSnapshot, analytics, loadingAudit, aiReport, runAiAudit]);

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
          <div className="max-w-[1320px] mx-auto h-full flex items-center justify-between gap-4">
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

              {/* 3. Segmented Analysis Navigation Deck */}
              <div ref={tabsAnchorRef} className="scroll-mt-16 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 px-0.5">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-teal-400 font-mono flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-pulse" />
                      Portfolio Analysis Lenses &amp; Tools
                    </span>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Switch views to inspect look-through stock weights, sector tilts, overlap duplication, return simulations, or run AI audits.
                    </p>
                  </div>
                  <span className="hidden sm:inline-block text-[11px] text-slate-500 font-mono">
                    Active: {ANALYSIS_TABS.find((t) => t.id === activeTab)?.label}
                  </span>
                </div>

                <nav
                  role="tablist"
                  aria-label="Portfolio analysis lenses and tools"
                  className="bg-[#10141D] border border-white/[0.12] rounded-xl p-1.5 shadow-2xl flex items-center gap-1.5 overflow-x-auto"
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
                        className={`relative group flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 border ${
                          isSelected
                            ? 'bg-gradient-to-r from-teal-500/20 to-teal-400/10 text-white border-teal-400/60 shadow-lg shadow-teal-950/50 ring-1 ring-teal-400/40 font-semibold'
                            : 'bg-[#151B26]/80 text-slate-300 border-white/[0.08] hover:bg-[#1E2638] hover:text-white hover:border-white/[0.18]'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 transition-colors ${
                            isSelected ? 'text-teal-300' : 'text-slate-400 group-hover:text-teal-300'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{tab.label}</span>
                        {tab.badge && (
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-bold rounded tracking-wide font-mono ${
                              isSelected
                                ? 'bg-teal-400 text-slate-950 font-bold shadow-sm'
                                : 'bg-teal-400/15 text-teal-300 border border-teal-400/30'
                            }`}
                          >
                            {tab.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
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

        {/* Footer */}
        <footer className="mt-16 border-t border-white/[0.08] bg-[#090C12]/90 backdrop-blur-sm py-8 px-4 sm:px-6">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Made by</span>
              <a
                href="https://www.linkedin.com/in/shivasaisurampally/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-teal-400 hover:text-teal-300 transition-colors group"
              >
                <Linkedin className="w-3.5 h-3.5 text-teal-400 group-hover:scale-110 transition-transform" aria-hidden="true" />
                <span className="underline decoration-teal-400/40 underline-offset-4 group-hover:decoration-teal-300">
                  Shiva Sai Surampally
                </span>
                <ExternalLink className="w-3 h-3 opacity-70 group-hover:opacity-100" aria-hidden="true" />
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-slate-500 font-mono text-[11px]">
              <span>GIGA Capital · India Mutual Fund Look-Through</span>
              <span>•</span>
              <span>SEBI Monthly Disclosures &amp; AMFI Daily NAVs</span>
            </div>
          </div>
        </footer>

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
