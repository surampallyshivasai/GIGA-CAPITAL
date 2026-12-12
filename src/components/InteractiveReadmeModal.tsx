import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BookOpen,
  Calculator,
  Cpu,
  Database,
  HelpCircle,
  Info,
  Layers,
  Search,
  Sparkles,
  X,
  ExternalLink,
  Linkedin,
  ShieldCheck,
  TrendingUp,
  CheckCircle2,
  ArrowRight,
  ChevronRight,
  Copy,
  Check,
  Compass,
  Zap,
} from 'lucide-react';
import { INDIA_FUND_REGISTRY } from '../data/fundsUniverse';

interface InteractiveReadmeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type TabKey = 'quickstart' | 'architecture' | 'math' | 'universe' | 'faqs' | 'author';

export const InteractiveReadmeModal: React.FC<InteractiveReadmeModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<TabKey>('quickstart');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedFormula, setCopiedFormula] = useState<string | null>(null);

  // Interactive Sandbox Simulator State
  const [simFundsCount, setSimFundsCount] = useState<number>(3);
  const [simWeightConcentration, setSimWeightConcentration] = useState<number>(60); // % in top 2 stocks

  if (!isOpen) return null;

  const handleCopy = (formulaKey: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedFormula(formulaKey);
    setTimeout(() => setCopiedFormula(null), 2000);
  };

  // Compute live sandbox interactive values
  const simulatedHhi = (
    (simWeightConcentration / 2 / 100) ** 2 * 2 +
    ((100 - simWeightConcentration) / (simFundsCount * 15) / 100) ** 2 * (simFundsCount * 15)
  ).toFixed(4);
  const simulatedEffectiveN = Math.round(1 / parseFloat(simulatedHhi));

  const filteredFunds = INDIA_FUND_REGISTRY.filter(
    (f) =>
      f.defaultName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      f.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      f.code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/85 backdrop-blur-md"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-5xl bg-[#0C1017] border border-white/[0.14] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] z-10"
        >
          {/* Top Bar */}
          <div className="px-5 py-4 border-b border-white/[0.08] bg-[#101520] flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-400/15 border border-teal-400/30 flex items-center justify-center text-teal-300">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
                    GIGA Capital Interactive README &amp; System Guide
                  </h2>
                  <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-teal-400/20 text-teal-300 border border-teal-400/30 rounded">
                    v5.2 LIVE
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Institutional Look-Through Engine, SEBI Portfolio Sync, AMFI NAV Feeds &amp; AI Intelligence
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/[0.06] transition-colors"
              aria-label="Close README Modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Tabs Bar */}
          <div className="px-5 py-2.5 bg-[#0e121a] border-b border-white/[0.06] flex items-center gap-1.5 overflow-x-auto scrollbar-thin">
            {[
              { id: 'quickstart', label: '1. Quick Tour', icon: Compass },
              { id: 'architecture', label: '2. Live Architecture', icon: Cpu },
              { id: 'math', label: '3. Look-Through Math & Simulator', icon: Calculator },
              { id: 'universe', label: '4. 10-Fund Registry', icon: Database },
              { id: 'faqs', label: '5. Methodology & FAQs', icon: HelpCircle },
              { id: 'author', label: '6. Made by Shiva Sai', icon: Linkedin },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as TabKey)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-2 transition-all border ${
                    isActive
                      ? 'bg-teal-500/15 text-teal-300 border-teal-400/40 font-semibold shadow-sm'
                      : 'bg-white/[0.02] text-slate-400 border-white/[0.05] hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Modal Content Body */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6 text-slate-300 text-xs sm:text-sm leading-relaxed">
            {/* TAB 1: QUICK START */}
            {activeTab === 'quickstart' && (
              <div className="space-y-6">
                <div className="p-4 rounded-xl bg-gradient-to-r from-teal-950/40 to-slate-900 border border-teal-400/25 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-teal-300" />
                      What is GIGA Capital Look-Through?
                    </h3>
                    <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-normal">
                      Most Indian investors hold 5 to 10 mutual funds believing they are diversified. In reality, multiple AMCs buy the same HDFC Bank, ICICI Bank, Infosys, and Reliance shares, creating severe hidden stock crowding and false diversification.
                    </p>
                  </div>
                  <div className="px-3 py-2 rounded-lg bg-teal-400/10 border border-teal-400/30 text-teal-300 font-mono text-xs whitespace-nowrap">
                    100% Real Live Feeds
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl bg-[#121622] border border-white/[0.08]">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mb-3">
                      <Layers className="w-4 h-4" />
                    </div>
                    <h4 className="font-semibold text-white text-sm">1. Toggle &amp; Re-weight Funds</h4>
                    <p className="text-xs text-slate-400 mt-1.5">
                      Use the switches in the 10-Fund Basket table to test what happens if you drop redundant funds or adjust target SIP weights.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#121622] border border-white/[0.08]">
                    <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 mb-3">
                      <Calculator className="w-4 h-4" />
                    </div>
                    <h4 className="font-semibold text-white text-sm">2. 6 Dedicated Analysis Lenses</h4>
                    <p className="text-xs text-slate-400 mt-1.5">
                      Inspect 400+ aggregated stocks, Market-Cap (Large/Mid/Small) distribution, Pairwise Overlap Matrix, and Historical Drawdown Stress Tests.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#121622] border border-white/[0.08]">
                    <div className="w-8 h-8 rounded-lg bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-300 mb-3">
                      <Zap className="w-4 h-4" />
                    </div>
                    <h4 className="font-semibold text-white text-sm">3. AI Portfolio Analyst</h4>
                    <p className="text-xs text-slate-400 mt-1.5">
                      Audits your active allocation with Gemini 2.5 Flash: stock crowding, redundant fee drag, Sharpe enhancement, and natural language Q&amp;A.
                    </p>
                  </div>
                </div>

                {/* Step-by-Step Flow */}
                <div className="p-5 rounded-xl bg-[#10141e] border border-white/[0.07] space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-teal-400 font-mono">
                    How to Get the Most Out of the Workspace
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-300">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-white">Check Pairwise Overlap:</strong> Click the "Fund Overlap Matrix" tab. If two funds share &gt; 35% overlap, you are paying double AMC expense ratios for identical holdings.
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-white">Inspect Individual Funds:</strong> Click "Inspect Holdings" on any fund in the basket to see all underlying 40–80 equities, SEBI disclosures, and add custom SIP cashflows.
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-white">Run Stress Tests:</strong> See how your combined portfolio would have performed during the 2020 COVID Crash (-38%), 2022 Inflation Hike, or 2024 Midcap Selloff.
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-white">Run AI Health Audit:</strong> Go to "AI Portfolio Analyst" to receive a tailored executive diagnosis, health score, and actionable rebalance plan.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: ARCHITECTURE & DATA FLOW */}
            {activeTab === 'architecture' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-white mb-2">Live Real-World Data Pipeline</h3>
                  <p className="text-xs text-slate-400">
                    GIGA Capital operates with zero dummy data. All metrics, NAVs, and portfolio disclosures are ingested through live institutional endpoints.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#090C12] border border-white/[0.09] font-mono text-xs overflow-x-auto text-slate-300">
                  <div className="text-teal-400 font-semibold mb-2"># ARCHITECTURE TOPOLOGY</div>
                  <pre className="text-[11px] leading-relaxed">
{`+---------------------------------------------------------------------------------+
| AMFI Official Nav Feed               SEBI Monthly AMC Disclosures (Groww Proxy) |
| (Daily NAVs @ ~9:00 PM IST)          (Full Portfolio Holdings & Monthly Ret)    |
+--------------------------+------------------------------------------------------+
                           |
                           v
            +-------------------------------+
            | Express Backend Server (:3000)|
            |  - Memory LRU Cache (6 hrs)   |
            |  - Retry logic & JSON sanit   |
            |  - Live Fund Aggregator       |
            +---------------+---------------+
                            |
           [ POST /api/portfolio/live ]
                            |
                            v
            +-------------------------------+
            | Vite + React 19 Client Engine |
            |  - Look-Through Aggregator    |
            |  - Real-time HHI & Overlap    |
            |  - 10 Live Funds + Nifty 500  |
            +---------------+---------------+
                            |
           [ POST /api/audit  /api/ask ]
                            |
                            v
            +-------------------------------+
            | Google Gemini 2.5 Flash SDK   |
            |  - Portfolio Audit Engine     |
            |  - Rebalancing Optimization   |
            +-------------------------------+`}
                  </pre>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-[#121622] border border-white/[0.08] space-y-2">
                    <span className="text-teal-300 font-semibold text-xs font-mono uppercase flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-teal-400 animate-pulse" />
                      Daily NAV Updates
                    </span>
                    <p className="text-xs text-slate-400 leading-normal">
                      Every trading day around 9:00 PM to 11:00 PM IST, AMCs upload NAV figures to the AMFI India master database. The server fetches the latest NAV and historical daily NAV curve for rolling returns and Sharpe ratios.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#121622] border border-white/[0.08] space-y-2">
                    <span className="text-sky-300 font-semibold text-xs font-mono uppercase flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-sky-400" />
                      Monthly SEBI Disclosures
                    </span>
                    <p className="text-xs text-slate-400 leading-normal">
                      Under SEBI regulations, mutual fund houses must disclose full portfolio stock holdings by the 10th of every calendar month. GIGA Capital ingests these disclosures to map 400+ underlying stocks, market caps, and sectors.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: MATHEMATICAL MODELS & LIVE SIMULATOR */}
            {activeTab === 'math' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-white mb-1">
                    Look-Through Quantitative Formulation
                  </h3>
                  <p className="text-xs text-slate-400">
                    Exact formulas implemented in client-side TypeScript for real-time mathematical accuracy.
                  </p>
                </div>

                {/* Formula Cards */}
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-[#121622] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-mono font-semibold text-teal-400">
                        1. Consolidated Stock Look-Through Weight
                      </span>
                      <p className="text-xs text-slate-300 mt-1 font-mono">
                        W(stock s) = &Sigma; [ W_fund(i) &times; w_holding(i, s) ]
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Sum across all active funds of the fund's normalized portfolio weight multiplied by the stock's holding weight within that fund.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy('f1', 'W(s) = sum(W_fund(i) * w_holding(i, s))')}
                      className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 text-xs flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
                    >
                      {copiedFormula === 'f1' ? <Check className="w-3.5 h-3.5 text-teal-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>Copy</span>
                    </button>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#121622] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-mono font-semibold text-teal-400">
                        2. Pairwise Mutual Fund Overlap Matrix
                      </span>
                      <p className="text-xs text-slate-300 mt-1 font-mono">
                        Overlap(Fund A, Fund B) = &Sigma; min( w_A(s), w_B(s) )
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Minimum common stock weight between two funds. If Fund A has 8% Infosys and Fund B has 5%, common overlap is 5%.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy('f2', 'Overlap(A, B) = sum(min(w_A(s), w_B(s)))')}
                      className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 text-xs flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
                    >
                      {copiedFormula === 'f2' ? <Check className="w-3.5 h-3.5 text-teal-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>Copy</span>
                    </button>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#121622] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-mono font-semibold text-teal-400">
                        3. Herfindahl-Hirschman Index (HHI) &amp; Effective N
                      </span>
                      <p className="text-xs text-slate-300 mt-1 font-mono">
                        HHI = &Sigma; [ W(s) ]&sup2; &nbsp;|&nbsp; Effective N = 1 / HHI
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Measures true diversification. A portfolio with 400 nominal stocks where 5 stocks make up 40% will have an Effective N of only ~70-100.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy('f3', 'HHI = sum(W(s)^2), Effective_N = 1 / HHI')}
                      className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 text-xs flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
                    >
                      {copiedFormula === 'f3' ? <Check className="w-3.5 h-3.5 text-teal-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>Copy</span>
                    </button>
                  </div>
                </div>

                {/* Interactive Sandbox Simulator */}
                <div className="p-5 rounded-xl bg-[#10141f] border border-teal-400/30 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white uppercase tracking-wider font-mono flex items-center gap-1.5">
                      <Calculator className="w-4 h-4 text-teal-300" />
                      Live Interactive Math Sandbox
                    </span>
                    <span className="text-[11px] text-teal-300 font-mono">Real-time reactive calculation</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs text-slate-300 block mb-1">
                        Number of Active Funds: <span className="font-bold text-teal-300">{simFundsCount}</span>
                      </label>
                      <input
                        type="range"
                        min="1"
                        max="10"
                        value={simFundsCount}
                        onChange={(e) => setSimFundsCount(Number(e.target.value))}
                        className="w-full accent-teal-400"
                      />
                    </div>

                    <div>
                      <label className="text-xs text-slate-300 block mb-1">
                        Concentration in Top 2 Stocks: <span className="font-bold text-teal-300">{simWeightConcentration}%</span>
                      </label>
                      <input
                        type="range"
                        min="10"
                        max="90"
                        value={simWeightConcentration}
                        onChange={(e) => setSimWeightConcentration(Number(e.target.value))}
                        className="w-full accent-teal-400"
                      />
                    </div>
                  </div>

                  {/* Simulator Output */}
                  <div className="p-3.5 rounded-lg bg-[#0a0d14] border border-white/[0.08] flex items-center justify-around text-center">
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-mono block">Simulated HHI</span>
                      <span className="text-base sm:text-lg font-bold font-mono text-teal-400">{simulatedHhi}</span>
                    </div>
                    <div className="w-px h-8 bg-white/[0.08]" />
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-mono block">Effective N (Real Equities)</span>
                      <span className="text-base sm:text-lg font-bold font-mono text-white">{simulatedEffectiveN} stocks</span>
                    </div>
                    <div className="w-px h-8 bg-white/[0.08]" />
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-mono block">Diversification Quality</span>
                      <span className={`text-xs font-bold font-mono ${simulatedEffectiveN > 50 ? 'text-emerald-400' : 'text-amber-400'}`}>
                        {simulatedEffectiveN > 70 ? 'Optimal' : simulatedEffectiveN > 30 ? 'Moderate' : 'Crowded'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: 10-FUND UNIVERSE */}
            {activeTab === 'universe' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">The 10 Direct Growth Mutual Funds</h3>
                    <p className="text-xs text-slate-400">
                      Curated across India's top flexi-cap, large-cap, mid-cap, small-cap, and value categories.
                    </p>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search funds or AMCs..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-8 pr-3 py-1.5 text-xs bg-[#121622] border border-white/[0.1] rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-400"
                    />
                  </div>
                </div>

                <div className="border border-white/[0.08] rounded-xl overflow-hidden">
                  <div className="max-h-[380px] overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#121622] text-slate-400 font-mono text-[11px] sticky top-0 border-b border-white/[0.08]">
                        <tr>
                          <th className="py-2.5 px-3">Fund Scheme</th>
                          <th className="py-2.5 px-3">Code</th>
                          <th className="py-2.5 px-3">Category</th>
                          <th className="py-2.5 px-3 text-right">AMFI Code</th>
                          <th className="py-2.5 px-3 text-right">Groww ID</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05] bg-[#0c1017]">
                        {filteredFunds.map((f) => (
                          <tr key={f.id} className="hover:bg-white/[0.02]">
                            <td className="py-2.5 px-3 font-medium text-white">
                              {f.defaultName}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-300">{f.code}</td>
                            <td className="py-2.5 px-3">
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-teal-500/10 text-teal-300 border border-teal-500/20">
                                {f.category}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-400">
                              {f.schemeCode}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-500 text-[11px]">
                              {f.growwSearchId}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-[#10141e] border border-white/[0.06] text-slate-400 text-xs flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0" />
                  <span>
                    Benchmark: <strong>NIFTY 500 Total Return Index (Scheme 147625)</strong> used for Beta, Alpha, and active share calculations.
                  </span>
                </div>
              </div>
            )}

            {/* TAB 5: METHODOLOGY & FAQS */}
            {activeTab === 'faqs' && (
              <div className="space-y-4">
                <div className="space-y-3">
                  {[
                    {
                      q: 'Why does my basket show 400+ stocks but only Effective N of 102?',
                      a: 'Mutual funds hold a long tail of small positions (<0.10% each) that do not protect you in a crash. Effective N uses the inverse of HHI to give the equivalent number of equally-weighted stocks. If your top 10 stocks make up 30% of the basket, your true diversification is concentrated around ~100 stocks.',
                    },
                    {
                      q: 'What is an acceptable overlap percentage between two funds?',
                      a: 'An overlap below 20% indicates strong diversification. 20% to 35% is normal between large-cap/flexi-cap funds. Anything above 40% means severe duplication—you are paying management fees twice for virtually the same portfolio.',
                    },
                    {
                      q: 'How does the AI Portfolio Analyst work?',
                      a: 'The AI engine compiles a complete live mathematical snapshot of your current portfolio (weights, top 15 stocks, sector tilts, active share, overlap pairs, Sharpe, and stress test drawdowns) and submits it to Google Gemini 2.5 Flash with prompt-engineered institutional guidelines.',
                    },
                    {
                      q: 'Can I add my real SIP cashflows and custom stocks?',
                      a: 'Yes! Click "Inspect Holdings" on any fund card in the 10-Fund Basket. You can add historical SIP dates and amounts to calculate your personal real-time XIRR based on official AMFI historical NAVs.',
                    },
                  ].map((faq, i) => (
                    <div key={i} className="p-4 rounded-xl bg-[#121622] border border-white/[0.08] space-y-1.5">
                      <h4 className="text-white font-semibold text-xs sm:text-sm flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-teal-400/15 text-teal-300 flex items-center justify-center font-mono text-[10px] shrink-0">
                          {i + 1}
                        </span>
                        {faq.q}
                      </h4>
                      <p className="text-xs text-slate-400 pl-7 leading-relaxed">{faq.a}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 6: MADE BY SHIVA SAI SURAMPALLY */}
            {activeTab === 'author' && (
              <div className="space-y-6">
                <div className="p-6 rounded-2xl bg-gradient-to-br from-[#121824] to-[#0A0D14] border border-teal-400/30 flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
                  <div className="w-20 h-20 rounded-2xl bg-teal-400/15 border-2 border-teal-400/40 flex items-center justify-center text-teal-300 text-2xl font-bold font-mono shadow-xl shrink-0">
                    SS
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <h3 className="text-base sm:text-lg font-bold text-white">
                        Shiva Sai Surampally
                      </h3>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-teal-400/20 text-teal-300 border border-teal-400/30">
                        Creator &amp; Engineer
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 max-w-xl leading-relaxed">
                      Built GIGA Capital to solve the pervasive problem of mutual fund overlap and hidden portfolio risk for retail and institutional Indian investors.
                    </p>
                    <div className="pt-2">
                      <a
                        href="https://www.linkedin.com/in/shivasaisurampally/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0077B5] hover:bg-[#006097] text-white text-xs font-semibold shadow-lg transition-all"
                      >
                        <Linkedin className="w-4 h-4" />
                        <span>Connect on LinkedIn</span>
                        <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                      </a>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-[#10141e] border border-white/[0.08] space-y-2">
                    <span className="text-xs font-mono font-bold text-teal-400 uppercase">
                      Technology Stack
                    </span>
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      <li>• <strong>Frontend:</strong> React 19, TypeScript, Tailwind CSS, Motion</li>
                      <li>• <strong>Backend:</strong> Node.js, Express, TSX, LRU Cache</li>
                      <li>• <strong>AI Engine:</strong> Google Gemini 2.5 Flash via @google/genai</li>
                      <li>• <strong>Financial Feeds:</strong> AMFI Official NAV API &amp; SEBI Disclosures</li>
                    </ul>
                  </div>

                  <div className="p-4 rounded-xl bg-[#10141e] border border-white/[0.08] space-y-2">
                    <span className="text-xs font-mono font-bold text-teal-400 uppercase">
                      Core Values
                    </span>
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      <li>• <strong>Zero Mock Data:</strong> Every number corresponds to real AMFI / SEBI filings.</li>
                      <li>• <strong>Privacy First:</strong> Cashflows and overrides persist strictly in local storage.</li>
                      <li>• <strong>Institutional Rigor:</strong> Quantitative HHI, XIRR, and Sharpe calculations.</li>
                      <li>• <strong>Actionable AI:</strong> Context-grounded recommendations without generic fluff.</li>
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="px-5 py-3 border-t border-white/[0.08] bg-[#101520] flex items-center justify-between text-xs text-slate-400">
            <span className="font-mono text-[11px]">
              GIGA Capital · Interactive System Guide
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-teal-400 hover:bg-teal-300 text-slate-950 font-semibold transition-colors"
            >
              Back to Portfolio
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
