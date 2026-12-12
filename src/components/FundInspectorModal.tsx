import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Plus, Trash2, Upload, X } from 'lucide-react';
import type {
  CashflowEntry,
  FundPerformanceSummary,
  LivePortfolioConfig,
  MarketCapTier,
  MutualFund,
  SectorName,
  StockHolding,
} from '../types/portfolio';
import { computeRealValueFromCashflows } from '../data/fundsUniverse';
import { calculateXIRR } from '../utils/analytics';
import { formatCurrencyFull, formatPct } from '../utils/formatters';

interface FundInspectorModalProps {
  fund: MutualFund;
  config: LivePortfolioConfig;
  summary?: FundPerformanceSummary;
  onClose: () => void;
  onUpdateFund: (updated: MutualFund) => void;
}

const VALID_SECTORS: SectorName[] = [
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

const VALID_CAPS: MarketCapTier[] = ['Large Cap', 'Mid Cap', 'Small Cap', 'Cash & Debt'];

export const FundInspectorModal: React.FC<FundInspectorModalProps> = ({
  fund,
  config,
  summary,
  onClose,
  onUpdateFund,
}) => {
  const [tab, setTab] = useState<'holdings' | 'cashflows'>('holdings');
  const [newDate, setNewDate] = useState('2025-01-10');
  const [newAmount, setNewAmount] = useState('10000');
  const [newType, setNewType] = useState<'SIP' | 'Lump Sum'>('SIP');

  const [showImport, setShowImport] = useState(false);
  const [rawImportText, setRawImportText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const allocationPct = summary?.allocationPct ?? 0;
  const xirr =
    fund.cashflows.length > 0 && fund.personalCurrentValue > 0
      ? calculateXIRR(fund.cashflows, config.valuationDate, fund.personalCurrentValue)
      : null;

  const applyCashflows = (nextCashflows: CashflowEntry[]) => {
    const { investedAmount, currentValue } = computeRealValueFromCashflows(
      nextCashflows,
      fund.dailyNavs,
      fund.latestNav
    );
    onUpdateFund({
      ...fund,
      cashflows: nextCashflows,
      personalInvestedAmount: investedAmount,
      personalCurrentValue: currentValue,
    });
  };

  const handleAddCashflow = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.abs(Number(newAmount));
    if (!Number.isFinite(amt) || amt <= 0 || !newDate) return;

    const entry: CashflowEntry = {
      id: `${fund.id}-cf-${Date.now()}`,
      date: newDate,
      amount: -Math.round(amt),
      type: newType,
    };

    const nextCashflows = [...fund.cashflows, entry].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    applyCashflows(nextCashflows);
  };

  const handleRemoveCashflow = (cfId: string) => {
    const nextCashflows = fund.cashflows.filter((c) => c.id !== cfId);
    applyCashflows(nextCashflows);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawImportText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleParseAndApplyHoldings = async () => {
    if (!rawImportText.trim() || importing) return;
    setImporting(true);
    setImportError(null);
    try {
      const res = await fetch('/api/parse-holdings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: rawImportText,
          fundName: fund.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to parse AMC holdings.');
      }

      const rawHoldings = (data.holdings ?? []) as {
        ticker: string;
        name: string;
        sector: string;
        marketCap: string;
        weightPct: number;
      }[];

      const cleaned: StockHolding[] = rawHoldings.map((h) => {
        const sym = h.ticker.trim().toUpperCase();
        return {
          ticker: h.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
          displaySymbol: sym,
          name: h.name.trim(),
          sector: VALID_SECTORS.includes(h.sector as SectorName)
            ? (h.sector as SectorName)
            : 'Industrials',
          marketCap: VALID_CAPS.includes(h.marketCap as MarketCapTier)
            ? (h.marketCap as MarketCapTier)
            : 'Large Cap',
          weightPct: Number(h.weightPct.toFixed(2)),
        };
      });

      const sum = cleaned.reduce((s, h) => s + h.weightPct, 0);
      if (sum < 99.5) {
        cleaned.push({
          ticker: 'CASH_DEBT_HEDGES',
          displaySymbol: 'CASH/DEBT',
          name: 'TREPS, G-Secs, Debt & Residual',
          sector: 'Cash, Debt & Hedges',
          marketCap: 'Cash & Debt',
          weightPct: Number((100 - sum).toFixed(2)),
        });
      }

      onUpdateFund({
        ...fund,
        holdings: cleaned,
        holdingsSource: 'amc-imported',
      });
      setShowImport(false);
      setRawImportText('');
    } catch (err: unknown) {
      setImportError(err instanceof Error ? err.message : 'Unable to parse holdings.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${fund.name} details`}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.985, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="bg-[#11151D] border border-white/[0.1] rounded-xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs text-slate-400 tabular-nums">
              <span className="font-mono font-medium text-teal-300">AMFI {fund.schemeCode}</span>
              {fund.isin ? ` · ISIN ${fund.isin}` : ''} · {fund.amc} · AUM {fund.aumDisplay} · TER{' '}
              {fund.expenseRatio.toFixed(2)}%
            </div>
            <h2 className="text-lg font-semibold text-white mt-0.5 truncate">{fund.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-white/[0.06] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-3.5 bg-[#0C1017] border-b border-white/[0.08] grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-slate-500">Analyzer Weight</span>
            <div className="font-mono tabular-nums font-semibold text-white mt-0.5">
              {allocationPct.toFixed(1)}%
            </div>
          </div>
          <div>
            <span className="text-slate-500">Official AMFI NAV</span>
            <div className="font-mono tabular-nums font-semibold text-white mt-0.5">
              ₹{fund.latestNav.toFixed(2)}{' '}
              <span className="text-slate-500 font-normal">({fund.latestNavDate})</span>
            </div>
          </div>
          <div>
            <span className="text-slate-500">
              {summary && summary.historyMonths < 36
                ? `${summary.historyMonths}M CAGR / 1Y`
                : '3Y CAGR / 1Y Return'}
            </span>
            <div className="font-mono tabular-nums font-semibold mt-0.5">
              {summary ? (
                <>
                  <span className={summary.cagr3YPct >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                    {formatPct(summary.cagr3YPct)}
                  </span>
                  <span className="text-slate-600 mx-1">/</span>
                  <span className={summary.cagr1YPct >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                    {formatPct(summary.cagr1YPct)}
                  </span>
                </>
              ) : (
                <span className="text-slate-400">—</span>
              )}
            </div>
          </div>
          <div>
            <span className="text-slate-500">Portfolio Disclosure</span>
            <div className="font-medium text-slate-200 mt-0.5">
              {fund.holdingsSource === 'amc-imported'
                ? 'Custom AMC CSV'
                : `SEBI Monthly (${fund.portfolioDate})`}
            </div>
          </div>
        </div>

        <div className="px-6 pt-3 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setTab('holdings')}
              className={`pb-2.5 text-xs font-medium border-b-2 transition-colors ${
                tab === 'holdings'
                  ? 'border-teal-400 text-teal-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Underlying Holdings ({fund.holdings.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('cashflows')}
              className={`pb-2.5 text-xs font-medium border-b-2 transition-colors ${
                tab === 'cashflows'
                  ? 'border-teal-400 text-teal-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Personal XIRR Calculator ({fund.cashflows.length})
            </button>
          </div>

          {tab === 'holdings' && (
            <button
              type="button"
              onClick={() => setShowImport((v) => !v)}
              className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-teal-300 bg-teal-500/10 border border-teal-500/25 rounded-md hover:bg-teal-500/20 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              {showImport ? 'Cancel Override' : 'Override with AMC CSV'}
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'holdings' ? (
            <div className="space-y-4">
              {showImport && (
                <div className="p-4 bg-[#0C1017] rounded-lg space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-white">
                        Override with Newer AMC Monthly Portfolio CSV or Text
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Upload a CSV or paste rows from the AMC monthly Excel/PDF disclosure.
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-white/[0.04] border border-white/[0.1] rounded-md cursor-pointer hover:bg-white/[0.08] whitespace-nowrap shrink-0">
                      <Upload className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      Choose CSV / TXT
                      <input
                        type="file"
                        accept=".csv,.txt"
                        onChange={handleFileUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <textarea
                    rows={5}
                    value={rawImportText}
                    onChange={(e) => setRawImportText(e.target.value)}
                    placeholder="HDFC Bank Ltd, Banks, 8.42%&#10;ICICI Bank Ltd, Banks, 6.15%"
                    className="w-full p-2.5 text-xs font-mono text-slate-100 placeholder:text-slate-600 bg-[#090B10] border border-white/[0.1] rounded-md focus:border-teal-400 focus:outline-none"
                  />

                  {importError && <div className="text-xs text-red-400">{importError}</div>}

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleParseAndApplyHoldings}
                      disabled={importing || !rawImportText.trim()}
                      className="px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-teal-400 rounded-md hover:bg-teal-300 disabled:opacity-50 transition-colors"
                    >
                      {importing ? 'Parsing Holdings...' : 'Parse & Apply Holdings'}
                    </button>
                  </div>
                </div>
              )}

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-slate-400 text-[11px] uppercase tracking-wider">
                    <th className="py-2 pr-3 font-medium">Security</th>
                    <th className="py-2 px-3 font-medium">Sector</th>
                    <th className="py-2 px-3 font-medium">Cap Tier</th>
                    <th className="py-2 px-3 text-right font-medium">Weight in Fund</th>
                    <th className="py-2 pl-3 text-right font-medium">Portfolio Contribution</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {fund.holdings.map((h) => (
                    <tr
                      key={`${h.ticker}-${h.name}`}
                      className="hover:bg-white/[0.025] transition-colors"
                    >
                      <td className="py-2.5 pr-3">
                        <span className="font-medium text-slate-100">{h.name}</span>
                        <span className="ml-1.5 font-mono text-[11px] text-slate-500">
                          {h.displaySymbol}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-400">{h.sector}</td>
                      <td className="py-2.5 px-3 text-slate-400">{h.marketCap}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-white">
                        {h.weightPct.toFixed(2)}%
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-teal-300">
                        {((allocationPct * h.weightPct) / 100).toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="p-3.5 bg-[#0C1017] rounded-lg text-xs text-slate-400 leading-relaxed">
                No default or dummy SIP transactions are loaded. Optionally enter your actual SIP or
                lump-sum investments below to calculate personal XIRR and valuation using official
                AMFI historical daily NAVs.
              </div>

              {fund.cashflows.length > 0 && (
                <div className="grid grid-cols-3 divide-x divide-white/[0.07] py-3 bg-[#0C1017] rounded-lg text-xs">
                  <div className="px-4">
                    <div className="text-slate-500">Net Invested</div>
                    <div className="font-mono tabular-nums font-semibold text-white mt-0.5">
                      {formatCurrencyFull(fund.personalInvestedAmount, '₹')}
                    </div>
                  </div>
                  <div className="px-4">
                    <div className="text-slate-500">AMFI NAV Valuation</div>
                    <div className="font-mono tabular-nums font-semibold text-white mt-0.5">
                      {formatCurrencyFull(fund.personalCurrentValue, '₹')}
                    </div>
                  </div>
                  <div className="px-4">
                    <div className="text-slate-500">Personal XIRR</div>
                    <div
                      className={`font-mono tabular-nums font-semibold mt-0.5 ${
                        xirr !== null && xirr < 0 ? 'text-red-400' : 'text-emerald-400'
                      }`}
                    >
                      {formatPct(xirr)}
                    </div>
                  </div>
                </div>
              )}

              <form
                onSubmit={handleAddCashflow}
                className="flex flex-wrap items-end gap-3 p-4 bg-[#0C1017] rounded-lg"
              >
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Transaction Date
                  </label>
                  <input
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    max={config.valuationDate}
                    className="px-2.5 py-1.5 text-xs text-slate-100 bg-[#090B10] border border-white/[0.1] rounded-md focus:border-teal-400 focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Amount (₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                    className="w-32 px-2.5 py-1.5 text-xs text-slate-100 bg-[#090B10] border border-white/[0.1] rounded-md focus:border-teal-400 focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">Type</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as 'SIP' | 'Lump Sum')}
                    className="px-2.5 py-1.5 text-xs text-slate-100 bg-[#090B10] border border-white/[0.1] rounded-md focus:border-teal-400 focus:outline-none"
                  >
                    <option value="Lump Sum">Lump Sum</option>
                    <option value="SIP">SIP</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-teal-400 rounded-md hover:bg-teal-300 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Cashflow
                </button>
              </form>

              {fund.cashflows.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  No personal cashflows recorded for {fund.code}.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-slate-400 text-[11px] uppercase tracking-wider">
                      <th className="py-2 pr-3 font-medium">Date</th>
                      <th className="py-2 px-3 font-medium">Type</th>
                      <th className="py-2 px-3 text-right font-medium">Cashflow</th>
                      <th className="py-2 pl-3 text-right font-medium w-12">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {fund.cashflows
                      .slice()
                      .reverse()
                      .map((cf) => (
                        <tr key={cf.id} className="hover:bg-white/[0.025] transition-colors">
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-300">
                            {cf.date}
                          </td>
                          <td className="py-2.5 px-3 text-slate-400">{cf.type}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-white">
                            {formatCurrencyFull(cf.amount, '₹')}
                          </td>
                          <td className="py-2.5 pl-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemoveCashflow(cf.id)}
                              aria-label={`Remove cashflow on ${cf.date}`}
                              className="p-1 text-slate-500 hover:text-red-400 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
