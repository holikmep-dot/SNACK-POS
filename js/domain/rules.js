const whole = (n, min = 0) => { if (!Number.isSafeInteger(n) || n < min) throw new Error('Invalid number: ' + n); return n; };

export const today = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(d);
export const rupiah = n => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);
export const toBase = (qty, factor) => whole(whole(qty, 1) * whole(factor, 1));

export function allocateFEFO(batches, qty, day) {
  let left = whole(qty, 1);
  const out = [];
  const usable = batches.filter(b => b.qty > 0 && (!b.expiry || b.expiry >= day))
    .sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999') || a.id - b.id);
  for (const b of usable) {
    const take = Math.min(left, b.qty);
    out.push({ batchId: b.id, qty: take, cost: take * b.cost });
    if (!(left -= take)) return out;
  }
  throw new Error('Not enough sellable stock');
}

export function summarize(sales, returns, expenses) {
  const sum = (a, f) => a.reduce((t, x) => t + (f(x) || 0), 0);
  const valid = sales.filter(s => !['draft', 'cancelled'].includes(s.status));
  const net = sum(valid, s => s.gross - s.discount) - sum(returns, r => r.refund);
  const profit = net - sum(valid, s => s.cogs) + sum(returns, r => r.restockedCost);
  return { net, profit, netProfit: profit - sum(expenses, e => e.amount), count: valid.length };
}
