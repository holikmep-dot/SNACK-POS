import { db } from '../db/db.js';
import { rupiah, summarize, today } from '../domain/rules.js';

export async function dashboard(el) {
  const day = today(), month = day.slice(0, 7);
  const [sales, returns, products, batches] = await Promise.all(
    [db.transactions, db.returns, db.products, db.inventory_batches].map(t => t.toArray()));
  const inMonth = x => x.day.startsWith(month);
  const now = summarize(sales.filter(s => s.day === day), returns.filter(r => r.day === day), []);
  const mon = summarize(sales.filter(inMonth), returns.filter(inMonth), []);
  const qty = {};
  for (const b of batches) qty[b.productId] = (qty[b.productId] || 0) + b.qty;
  const low = products.filter(p => (qty[p.id] || 0) <= p.minStock).length;
  const soon = today(new Date(Date.now() + 30 * 864e5));
  const expired = batches.filter(b => b.qty && b.expiry && b.expiry < day).length;
  const near = batches.filter(b => b.qty && b.expiry >= day && b.expiry <= soon).length;
  const items = [
    ['Sales this month', rupiah(mon.net)], ['Transactions today', now.count],
    ['Gross profit this month', rupiah(mon.profit)], ['Receivables', rupiah(sales.filter(s => s.status !== 'cancelled').reduce((t, s) => t + (s.balance || 0), 0))],
    ['Products', products.length], ['Units in stock', batches.reduce((t, b) => t + b.qty, 0)],
    ['Stock value at cost', rupiah(batches.reduce((t, b) => t + b.qty * b.cost, 0))]];
  el.innerHTML = `<div class="hero">Sales today<b>${rupiah(now.net)}</b></div>
    <div class="grid">${items.map(([k, v]) => `<div>${k}<b>${v}</b></div>`).join('')}</div>
    <h2 class="h6">Stock alerts</h2>
    <p>${products.length ? `${low} low stock, ${expired} expired batches, ${near} expiring within 30 days` : 'No products yet. Product entry arrives in Phase 2.'}</p>`;
}

const FIELDS = { name: 'Business name', owner: 'Owner name', address: 'Address', phone: 'Phone' };

export async function settings(el) {
  el.innerHTML = `<h1 class="h5">Business profile</h1><form>${Object.entries(FIELDS).map(([k, label]) =>
    `<label class="form-label w-100">${label}<input class="form-control form-control-lg" name="${k}" ${k === 'name' ? 'required' : ''}></label>`).join('')}
    <button class="btn btn-primary btn-lg w-100">Save profile</button><p role="status" class="mt-2"></p></form>
    <p class="text-secondary">Currency IDR, time zone Asia/Jakarta.</p>`;
  const form = el.querySelector('form'), status = el.querySelector('[role=status]');
  for (const r of await db.business_settings.toArray()) if (form.elements[r.key]) form.elements[r.key].value = r.value;
  form.onsubmit = async e => {
    e.preventDefault();
    try {
      await db.business_settings.bulkPut(Object.keys(FIELDS).map(key => ({ key, value: form.elements[key].value.trim() })));
      status.textContent = 'Profile saved';
    } catch (err) { status.textContent = 'Profile not saved: ' + err.message; }
  };
}
