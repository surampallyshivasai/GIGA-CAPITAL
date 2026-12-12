import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { RefreshCw, Send, X } from 'lucide-react';
import type { AiAuditReport, LivePortfolioConfig, PortfolioAnalytics } from '../types/portfolio';

interface AiAuditDrawerProps {
  open: boolean;
  onClose: () => void;
  config: LivePortfolioConfig;
  analytics: PortfolioAnalytics;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export const AiAuditDrawer: React.FC<AiAuditDrawerProps> = ({
  open,
  onClose,
  config,
  analytics,
}) => {
  const [report, setReport] = useState<AiAuditReport | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  const snapshot = useMemo(() => {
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

    return {
      benchmark: config.benchmark.name,
      activeFundCount: analytics.activeFundCount,
      personalXirrPct: analytics.portfolioXirrPct,
      weightedExpenseRatioPct: analytics.weightedExpenseRatioPct,
      uniqueStockCount: analytics.uniqueStockCount,
      effectiveNumStocks: analytics.effectiveNumStocks,
      top10StockConcentrationPct: analytics.top10ConcentrationPct,
      avgPairwiseOverlapPct: analytics.avgPairwiseOverlapPct,
      activeSharePct: analytics.activeSharePct,
      riskMetrics: {
        cagr1YPct: analytics.portfolioReturns.cagr1YPct,
        cagr3YPct: analytics.portfolioReturns.cagr3YPct,
        benchmark3YPct: analytics.portfolioReturns.benchmark3YPct,
        volatilityPct: analytics.portfolioReturns.volatilityPct,
        beta: analytics.portfolioReturns.beta,
        alphaPct: analytics.portfolioReturns.alphaPct,
        sharpeRatio: analytics.portfolioReturns.sharpeRatio,
        maxDrawdownPct: analytics.portfolioReturns.maxDrawdownPct,
        upCapturePct: analytics.portfolioReturns.upCapturePct,
        downCapturePct: analytics.portfolioReturns.downCapturePct,
      },
      funds: activeFunds.map((f) => ({
        code: f.code,
        name: f.name,
        category: f.category,
        allocationPct: f.allocationPct,
        xirrPct: f.xirrPct,
        cagr3YPct: f.cagr3YPct,
        alphaPct: f.alphaPct,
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
      highestOverlapPairs: topOverlapPairs.slice(0, 6),
    };
  }, [config, analytics]);

  const runAudit = async () => {
    setLoadingAudit(true);
    setAuditError(null);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ portfolioSnapshot: snapshot }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate AI portfolio audit.');
      }
      setReport(data.report);
    } catch (err: unknown) {
      setAuditError(err instanceof Error ? err.message : 'Unable to reach analysis service.');
    } finally {
      setLoadingAudit(false);
    }
  };

  const handleAsk = async (e: React.FormEvent, presetQuestion?: string) => {
    e.preventDefault();
    const q = (presetQuestion ?? question).trim();
    if (!q || asking) return;

    setAskError(null);
    const nextHistory: ChatMessage[] = [...messages, { role: 'user', text: q }];
    setMessages(nextHistory);
    if (!presetQuestion) setQuestion('');
    setAsking(true);

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          portfolioSnapshot: snapshot,
          history: nextHistory,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to answer portfolio question.');
      }
      setMessages((prev) => [...prev, { role: 'assistant', text: data.answer }]);
    } catch (err: unknown) {
      setAskError(err instanceof Error ? err.message : 'Unable to answer question.');
    } finally {
      setAsking(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="AI Portfolio Audit and Q&A"
    >
      <motion.div
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="bg-[#11151D] border-l border-white/[0.1] w-full max-w-2xl h-full flex flex-col shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              AI Portfolio Look-Through Audit
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              Grounded in {analytics.activeFundCount} active funds · {analytics.uniqueStockCount}{' '}
              equities · Benchmark {config.benchmark.name}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={runAudit}
              disabled={loadingAudit || analytics.activeFundCount === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-teal-400 rounded-md hover:bg-teal-300 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingAudit ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {report ? 'Refresh Audit' : 'Generate Audit'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Audit panel"
              className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-white/[0.06] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {auditError && (
            <div className="p-3.5 bg-red-500/10 border border-red-500/25 rounded-lg text-xs text-red-300">
              <strong className="font-semibold text-red-200">Analysis Error:</strong> {auditError}
            </div>
          )}

          {!report && !loadingAudit && !auditError && (
            <div className="p-6 bg-[#0C1017] rounded-xl text-center">
              <h3 className="text-sm font-semibold text-white">
                Run Institutional Look-Through Audit
              </h3>
              <p className="text-xs text-slate-400 mt-1.5 max-w-md mx-auto leading-relaxed">
                Analyze real stock concentration, hidden fund overlaps, active sector bets, and
                downside capture across your {analytics.activeFundCount} mutual funds.
              </p>
              <button
                type="button"
                onClick={runAudit}
                disabled={analytics.activeFundCount === 0}
                className="mt-4 px-4 py-2 text-xs font-semibold text-slate-950 bg-teal-400 rounded-md hover:bg-teal-300 disabled:opacity-50 transition-colors"
              >
                Generate Audit Report
              </button>
            </div>
          )}

          {loadingAudit && (
            <div className="space-y-3 animate-pulse">
              <div className="h-4 bg-white/[0.08] rounded w-1/3" />
              <div className="h-20 bg-white/[0.05] rounded w-full" />
              <div className="h-28 bg-white/[0.05] rounded w-full" />
              <div className="h-24 bg-white/[0.05] rounded w-full" />
            </div>
          )}

          {report && !loadingAudit && (
            <div className="space-y-6">
              <div className="p-4 bg-[#0C1017] rounded-xl">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-semibold text-white">Executive Summary</span>
                  <span className="text-xs font-semibold text-teal-400">
                    {report.portfolioHealthLabel}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{report.executiveSummary}</p>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-white uppercase tracking-wider mb-1.5">
                  Risk-Adjusted Return Verdict
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">{report.riskReturnVerdict}</p>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-white uppercase tracking-wider mb-2">
                  Stock &amp; Sector Concentration Diagnostics
                </h3>
                <div className="divide-y divide-white/[0.06] bg-[#0C1017] rounded-xl">
                  {report.concentrationAlerts.map((alert, i) => (
                    <div key={i} className="p-3.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-100">{alert.title}</span>
                        <span
                          className={`font-medium ${
                            alert.severity === 'High'
                              ? 'text-red-400'
                              : alert.severity === 'Moderate'
                              ? 'text-amber-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {alert.severity}
                        </span>
                      </div>
                      <p className="text-slate-400 mt-1 leading-relaxed">{alert.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-white uppercase tracking-wider mb-2">
                  Fund Overlap &amp; Consolidation Notes
                </h3>
                <div className="divide-y divide-white/[0.06] bg-[#0C1017] rounded-xl">
                  {report.overlapRecommendations.map((item, i) => (
                    <div key={i} className="p-3.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-slate-100">
                          {item.fundPair}
                        </span>
                        <span className="font-mono tabular-nums text-amber-400 font-medium">
                          {item.overlapPct.toFixed(1)}% overlap
                        </span>
                      </div>
                      <p className="text-slate-400 mt-1 leading-relaxed">{item.recommendation}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-white uppercase tracking-wider mb-2">
                  Recommended Portfolio Actions
                </h3>
                <div className="divide-y divide-white/[0.06] bg-[#0C1017] rounded-xl">
                  {report.rebalanceActions.map((act, i) => (
                    <div key={i} className="p-3.5 text-xs">
                      <div className="font-semibold text-slate-100">
                        {i + 1}. {act.action}
                      </div>
                      <p className="text-slate-400 mt-1 leading-relaxed">{act.rationale}</p>
                      <div className="text-teal-400 font-medium mt-1.5">
                        Expected impact: {act.expectedImpact}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="pt-5 border-t border-white/[0.08]">
            <h3 className="text-xs font-semibold text-white mb-2.5">
              Ask About This Look-Through Portfolio
            </h3>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {[
                'Which funds drive my highest stock concentration?',
                'Which two funds should I consolidate first?',
                'Is my mid/small-cap tilt improving risk-adjusted alpha?',
              ].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={(e) => handleAsk(e, q)}
                  disabled={asking}
                  className="px-2.5 py-1.5 text-[11px] text-slate-300 bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] hover:text-white rounded-md transition-colors text-left"
                >
                  {q}
                </button>
              ))}
            </div>

            {messages.length > 0 && (
              <div className="space-y-2.5 mb-3">
                {messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-lg text-xs leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-teal-500/15 border border-teal-500/25 text-teal-100 ml-8'
                        : 'bg-[#0C1017] text-slate-200 mr-4'
                    }`}
                  >
                    {m.text}
                  </div>
                ))}
              </div>
            )}

            {asking && <div className="text-xs text-slate-400 mb-2">Analyzing live portfolio...</div>}
            {askError && <div className="text-xs text-red-400 mb-2">{askError}</div>}
          </div>
        </div>

        <form
          onSubmit={(e) => handleAsk(e)}
          className="p-4 border-t border-white/[0.08] bg-[#0C1017] flex items-center gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question about stocks, sectors, overlap, or risk..."
            className="flex-1 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 bg-[#090B10] border border-white/[0.1] rounded-md focus:border-teal-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            aria-label="Send question"
            className="px-3.5 py-2 text-xs font-semibold text-slate-950 bg-teal-400 rounded-md hover:bg-teal-300 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            Ask
          </button>
        </form>
      </motion.div>
    </div>
  );
};
