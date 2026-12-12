import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Layers,
  RefreshCw,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import type {
  AiAuditReport,
  LivePortfolioConfig,
  PortfolioAnalytics,
} from '../types/portfolio';

export interface AiChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

function parseInlineMarkdown(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*.*?\*\*|\*.*?\*|`.*?`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      const inner = token.slice(2, -2).trim();
      const isHeader = inner.endsWith(':');
      parts.push(
        <strong
          key={match.index}
          className={
            isHeader
              ? 'font-bold text-teal-300 mr-1'
              : 'font-semibold text-white'
          }
        >
          {inner}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={match.index} className="text-slate-200 italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={match.index}
          className="px-1.5 py-0.5 rounded bg-white/[0.08] text-teal-300 font-mono text-[11px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

const FormattedAiMessage: React.FC<{ content: string; isUser?: boolean }> = ({
  content,
  isUser,
}) => {
  if (isUser) {
    return <div className="leading-relaxed whitespace-pre-wrap">{content}</div>;
  }

  const rawLines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let currentList: { type: 'ul' | 'ol'; items: string[] } | null = null;

  const flushList = (key: number) => {
    if (!currentList) return;
    if (currentList.type === 'ul') {
      blocks.push(
        <ul key={`ul-${key}`} className="space-y-2.5 my-2 pl-0.5">
          {currentList.items.map((item, itemIdx) => (
            <li
              key={itemIdx}
              className="flex items-start gap-2.5 text-xs text-slate-300 leading-relaxed"
            >
              <span
                className="w-1.5 h-1.5 rounded-full bg-teal-400 mt-1.5 shrink-0 shadow-sm shadow-teal-400/50"
                aria-hidden="true"
              />
              <span className="flex-1 min-w-0">{parseInlineMarkdown(item)}</span>
            </li>
          ))}
        </ul>
      );
    } else {
      blocks.push(
        <ol key={`ol-${key}`} className="space-y-2.5 my-2 pl-0.5">
          {currentList.items.map((item, itemIdx) => (
            <li
              key={itemIdx}
              className="flex items-start gap-2 text-xs text-slate-300 leading-relaxed"
            >
              <span className="w-4 h-4 rounded-full bg-teal-400/20 text-teal-300 font-mono text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5 border border-teal-400/30">
                {itemIdx + 1}
              </span>
              <span className="flex-1 min-w-0">{parseInlineMarkdown(item)}</span>
            </li>
          ))}
        </ol>
      );
    }
    currentList = null;
  };

  rawLines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      flushList(idx);
      return;
    }

    if (trimmed.startsWith('#')) {
      flushList(idx);
      const cleanHeader = trimmed.replace(/^#+\s*/, '');
      blocks.push(
        <h5
          key={`h-${idx}`}
          className="text-xs font-bold text-teal-300 uppercase tracking-wider font-mono mt-3 mb-1"
        >
          {parseInlineMarkdown(cleanHeader)}
        </h5>
      );
      return;
    }

    const bulletMatch = trimmed.match(/^[\*\-\+•]\s+(.*)$/);
    if (bulletMatch) {
      if (!currentList || currentList.type !== 'ul') {
        flushList(idx);
        currentList = { type: 'ul', items: [] };
      }
      currentList.items.push(bulletMatch[1]);
      return;
    }

    const numberedMatch = trimmed.match(/^\d+\.\s+(.*)$/);
    if (numberedMatch) {
      if (!currentList || currentList.type !== 'ol') {
        flushList(idx);
        currentList = { type: 'ol', items: [] };
      }
      currentList.items.push(numberedMatch[1]);
      return;
    }

    flushList(idx);
    blocks.push(
      <p key={`p-${idx}`} className="text-xs text-slate-200 leading-relaxed mb-2 last:mb-0">
        {parseInlineMarkdown(trimmed)}
      </p>
    );
  });

  flushList(rawLines.length);

  return <div className="space-y-1">{blocks}</div>;
};

interface AiCopilotViewProps {
  config: LivePortfolioConfig;
  analytics: PortfolioAnalytics;
  report: AiAuditReport | null;
  loadingAudit: boolean;
  auditError: string | null;
  auditIsStale: boolean;
  onRunAudit: () => void;
  messages: AiChatMessage[];
  asking: boolean;
  askError: string | null;
  onAskQuestion: (question: string) => void;
}

const STRATEGY_PROMPTS = [
  {
    label: 'Consolidate Overlap',
    prompt: 'Which two active funds have the most redundant stock overlap and what weight split should I use instead?',
  },
  {
    label: 'Crash & Beta Critique',
    prompt: 'Evaluate my downside capture, portfolio beta, and mid/small-cap exposure during a market correction.',
  },
  {
    label: 'Weight Rebalance Plan',
    prompt: 'Propose specific percentage weight adjustments across my active funds to improve Sharpe ratio and reduce top-10 concentration.',
  },
  {
    label: 'Sector Conviction Audit',
    prompt: 'Are my active sector overweights and underweights vs Nifty 500 intentional alpha bets or unintended crowding?',
  },
];

export const AiCopilotView: React.FC<AiCopilotViewProps> = ({
  config,
  analytics,
  report,
  loadingAudit,
  auditError,
  auditIsStale,
  onRunAudit,
  messages,
  asking,
  askError,
  onAskQuestion,
}) => {
  const [draftQuestion, setDraftQuestion] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = draftQuestion.trim();
    if (!q || asking) return;
    setDraftQuestion('');
    onAskQuestion(q);
  };

  // Quantitative live signal diagnostics computed directly from active holdings & AMFI metrics
  const overlapStatus =
    analytics.avgPairwiseOverlapPct >= 30
      ? { label: 'High Redundancy', tone: 'text-amber-300' }
      : analytics.avgPairwiseOverlapPct >= 20
      ? { label: 'Moderate Overlap', tone: 'text-teal-300' }
      : { label: 'Well Separated', tone: 'text-emerald-400' };

  const captureSpread = Number(
    (
      analytics.portfolioReturns.upCapturePct - analytics.portfolioReturns.downCapturePct
    ).toFixed(1)
  );

  return (
    <div className="space-y-6">
      {/* Live AI Diagnostic Header Strip */}
      <section className="bg-[#11151D] border border-white/[0.08] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-teal-400/15 border border-teal-400/30 flex items-center justify-center text-teal-300 shrink-0">
            <BrainCircuit className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-semibold text-white">
                GIGA AI Portfolio Strategist
              </h2>
              {report?.portfolioHealthLabel && (
                <span className="text-xs font-mono font-semibold text-teal-300">
                  · {report.portfolioHealthLabel}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              Analyzing {analytics.activeFundCount} active funds, {analytics.uniqueStockCount}{' '}
              underlying equities, and {config.benchmark.name} risk ratios in real time
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {auditIsStale && report && (
            <span className="text-xs text-amber-300 font-medium">
              Basket weights changed — refresh recommended
            </span>
          )}
          <button
            type="button"
            onClick={onRunAudit}
            disabled={loadingAudit || analytics.activeFundCount === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-teal-400 rounded-md hover:bg-teal-300 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingAudit ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {loadingAudit
              ? 'Running AI Portfolio Audit...'
              : report
              ? 'Re-Analyze Basket with AI'
              : 'Generate AI Portfolio Audit'}
          </button>
        </div>
      </section>

      {/* Main 12-Col AI Intelligence Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Structured AI Executive Audit & Rebalance Plan */}
        <div className="xl:col-span-7 space-y-6">
          {/* Quantitative Readiness Signals */}
          <section className="grid grid-cols-2 sm:grid-cols-4 bg-[#11151D] border border-white/[0.08] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-white/[0.07]">
            <div className="p-4">
              <div className="text-[11px] text-slate-400">Overlap Signal</div>
              <div className={`mt-1 text-sm font-semibold ${overlapStatus.tone}`}>
                {overlapStatus.label}
              </div>
              <div className="text-xs font-mono text-slate-400 mt-0.5">
                {analytics.avgPairwiseOverlapPct.toFixed(1)}% avg
              </div>
            </div>
            <div className="p-4">
              <div className="text-[11px] text-slate-400">Capture Spread</div>
              <div
                className={`mt-1 text-sm font-mono font-semibold ${
                  captureSpread >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {captureSpread >= 0 ? '+' : ''}
                {captureSpread.toFixed(1)}%
              </div>
              <div className="text-xs font-mono text-slate-400 mt-0.5">
                Up {analytics.portfolioReturns.upCapturePct.toFixed(0)} / Dn{' '}
                {analytics.portfolioReturns.downCapturePct.toFixed(0)}
              </div>
            </div>
            <div className="p-4">
              <div className="text-[11px] text-slate-400">Top-10 Crowding</div>
              <div className="mt-1 text-sm font-mono font-semibold text-white">
                {analytics.top10ConcentrationPct.toFixed(1)}%
              </div>
              <div className="text-xs font-mono text-slate-400 mt-0.5">
                Eff. N = {analytics.effectiveNumStocks}
              </div>
            </div>
            <div className="p-4">
              <div className="text-[11px] text-slate-400">Weighted Fee</div>
              <div className="mt-1 text-sm font-mono font-semibold text-white">
                {analytics.weightedExpenseRatioPct.toFixed(2)}%
              </div>
              <div className="text-xs font-mono text-slate-400 mt-0.5">Direct TER blend</div>
            </div>
          </section>

          {auditError && (
            <section className="bg-[#11151D] border border-red-500/30 rounded-xl p-5 text-xs text-red-300 space-y-2">
              <div className="font-semibold text-red-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                AI Portfolio Audit Error
              </div>
              <p className="leading-relaxed">{auditError}</p>
              <button
                type="button"
                onClick={onRunAudit}
                className="px-3 py-1.5 text-xs font-semibold text-slate-950 bg-teal-400 rounded-md hover:bg-teal-300 transition-colors"
              >
                Retry AI Audit
              </button>
            </section>
          )}

          {loadingAudit && (
            <section className="bg-[#11151D] border border-white/[0.08] rounded-xl p-6 space-y-4 animate-pulse">
              <div className="flex items-center gap-2 text-xs text-teal-300 font-medium">
                <Sparkles className="w-4 h-4 animate-spin" aria-hidden="true" />
                Synthesizing live AMFI NAV risk, SEBI stock weights, and pairwise overlaps...
              </div>
              <div className="h-4 bg-white/[0.08] rounded w-1/3" />
              <div className="h-20 bg-white/[0.05] rounded w-full" />
              <div className="h-28 bg-white/[0.05] rounded w-full" />
              <div className="h-24 bg-white/[0.05] rounded w-full" />
            </section>
          )}

          {!report && !loadingAudit && !auditError && (
            <section className="bg-[#11151D] border border-white/[0.08] rounded-xl p-8 text-center">
              <Sparkles className="w-7 h-7 text-teal-400 mx-auto mb-3" aria-hidden="true" />
              <h3 className="text-base font-semibold text-white">
                Ready to Audit Your {analytics.activeFundCount}-Fund Portfolio
              </h3>
              <p className="text-xs text-slate-400 mt-1.5 max-w-md mx-auto leading-relaxed">
                Generate an institutional-grade AI diagnostic covering stock concentration, hidden
                fund duplication, downside resilience, and prioritized rebalance moves.
              </p>
              <button
                type="button"
                onClick={onRunAudit}
                disabled={analytics.activeFundCount === 0}
                className="mt-4 px-4 py-2 text-xs font-semibold text-slate-950 bg-teal-400 rounded-md hover:bg-teal-300 disabled:opacity-50 transition-colors"
              >
                Generate Full AI Audit
              </button>
            </section>
          )}

          {report && !loadingAudit && (
            <div className="space-y-6">
              {/* Executive Verdict + Risk Verdict */}
              <section className="bg-[#11151D] border border-white/[0.08] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.07]">
                  <span className="text-sm font-semibold text-white">
                    AI Executive Thesis
                  </span>
                  <span className="text-xs font-mono font-semibold text-teal-300">
                    {report.portfolioHealthLabel}
                  </span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">{report.executiveSummary}</p>

                <div className="pt-3 border-t border-white/[0.07]">
                  <div className="text-xs font-semibold text-slate-300 mb-1">
                    Risk-Adjusted Return &amp; Capture Verdict
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {report.riskReturnVerdict}
                  </p>
                </div>
              </section>

              {/* Concentration & Overlap Diagnostics */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <section className="bg-[#11151D] border border-white/[0.08] rounded-xl p-5">
                  <div className="flex items-center gap-2 pb-3 border-b border-white/[0.07]">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    <h3 className="text-sm font-semibold text-white">
                      Concentration Diagnostics
                    </h3>
                  </div>
                  <div className="divide-y divide-white/[0.06] mt-1">
                    {report.concentrationAlerts.map((alert, i) => (
                      <div key={i} className="py-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-100">{alert.title}</span>
                          <span
                            className={`font-mono font-semibold shrink-0 ${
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
                </section>

                <section className="bg-[#11151D] border border-white/[0.08] rounded-xl p-5">
                  <div className="flex items-center gap-2 pb-3 border-b border-white/[0.07]">
                    <Layers className="w-4 h-4 text-teal-400 shrink-0" />
                    <h3 className="text-sm font-semibold text-white">
                      Overlap &amp; Consolidation
                    </h3>
                  </div>
                  <div className="divide-y divide-white/[0.06] mt-1">
                    {report.overlapRecommendations.map((item, i) => (
                      <div key={i} className="py-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-slate-100">
                            {item.fundPair}
                          </span>
                          <span className="font-mono tabular-nums text-amber-300 font-semibold shrink-0">
                            {item.overlapPct.toFixed(1)}%
                          </span>
                        </div>
                        <p className="text-slate-400 mt-1 leading-relaxed">{item.recommendation}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Prioritized AI Rebalance Actions */}
              <section className="bg-[#11151D] border border-white/[0.08] rounded-xl p-5">
                <div className="flex items-center gap-2 pb-3 border-b border-white/[0.07]">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <h3 className="text-sm font-semibold text-white">
                    Prioritized AI Rebalance Actions
                  </h3>
                </div>
                <div className="divide-y divide-white/[0.06] mt-1">
                  {report.rebalanceActions.map((act, i) => (
                    <div key={i} className="py-3.5 text-xs">
                      <div className="font-semibold text-white">
                        {i + 1}. {act.action}
                      </div>
                      <p className="text-slate-400 mt-1 leading-relaxed">{act.rationale}</p>
                      <div className="text-teal-300 font-medium mt-1.5 inline-flex items-center gap-1">
                        <ArrowRight className="w-3 h-3 shrink-0" />
                        Expected impact: {act.expectedImpact}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>

        {/* Right 5 Cols: Always-On AI Strategist Console */}
        <section className="xl:col-span-5 bg-[#11151D] border border-white/[0.08] rounded-xl flex flex-col overflow-hidden xl:sticky xl:top-20">
          <div className="px-5 py-4 border-b border-white/[0.07]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">
                Interactive AI Portfolio Console
              </h3>
              <span className="text-[11px] font-mono text-teal-300">Live Grounded</span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Ask about weight tweaks, hidden overlap, crash vulnerability, or fund selection
            </p>
          </div>

          <div className="p-4 border-b border-white/[0.07] bg-[#0C1017]">
            <div className="text-[11px] font-medium text-slate-400 mb-2">
              One-Click Strategy Prompts
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {STRATEGY_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  disabled={asking}
                  onClick={() => onAskQuestion(item.prompt)}
                  className="text-left px-2.5 py-2 text-xs text-slate-200 bg-white/[0.04] border border-white/[0.08] rounded-md hover:bg-teal-500/15 hover:border-teal-400/35 hover:text-white disabled:opacity-50 transition-colors"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-4 space-y-3 min-h-[260px] max-h-[420px] overflow-y-auto flex-1">
            {messages.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                Select a strategy prompt above or type your own question below to interrogate your{' '}
                {analytics.activeFundCount}-fund basket.
              </div>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`p-3.5 rounded-xl text-xs leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-teal-500/15 border border-teal-500/30 text-teal-100 ml-8 shadow-sm'
                      : 'bg-[#10141e] border border-white/[0.08] text-slate-200 mr-2 shadow-md'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1.5 text-[10px] font-mono text-slate-400 uppercase tracking-wider">
                    {m.role === 'user' ? (
                      <span className="flex items-center gap-1 text-teal-300 font-semibold">
                        <User className="w-3 h-3 text-teal-400" />
                        You
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-teal-300 font-semibold">
                        <Sparkles className="w-3 h-3 text-teal-400" />
                        GIGA AI Analyst
                      </span>
                    )}
                  </div>
                  <FormattedAiMessage content={m.text} isUser={m.role === 'user'} />
                </div>
              ))
            )}

            {asking && (
              <div className="text-xs text-teal-300 flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                Analyzing live holdings &amp; risk ratios...
              </div>
            )}
            {askError && <div className="text-xs text-red-400">{askError}</div>}
          </div>

          <form
            onSubmit={handleSubmit}
            className="p-3.5 border-t border-white/[0.08] bg-[#0C1017] flex items-center gap-2"
          >
            <input
              type="text"
              value={draftQuestion}
              onChange={(e) => setDraftQuestion(e.target.value)}
              placeholder="Ask AI about any fund, stock, overlap, or rebalance..."
              className="flex-1 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 bg-[#090B10] border border-white/[0.1] rounded-md focus:border-teal-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={asking || !draftQuestion.trim()}
              aria-label="Send question to AI"
              className="px-3.5 py-2 text-xs font-semibold text-slate-950 bg-teal-400 rounded-md hover:bg-teal-300 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              Ask AI
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
