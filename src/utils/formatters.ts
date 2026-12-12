export function formatCurrency(amount: number, symbol: '₹' | '$'): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (symbol === '₹') {
    if (abs >= 10000000) {
      return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`;
    }
    if (abs >= 100000) {
      return `${sign}₹${(abs / 100000).toFixed(2)} L`;
    }
    return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
  }
  if (abs >= 1000000) {
    return `${sign}$${(abs / 1000000).toFixed(2)}M`;
  }
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
}

export function formatCurrencyFull(amount: number, symbol: '₹' | '$'): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (symbol === '₹') {
    return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
  }
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
}

export function formatPct(val: number | null | undefined, showPlus = false): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const sign = showPlus && val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2)}%`;
}
