import { db } from './db/db.js';
import { allocateFEFO, today } from './domain/rules.js';
const atomic = fn => db.transaction('rw', db.tables, fn);
const log = (action, refId) => db.audit_logs.add({ day: today(), action, refId });
const int = (n, min = 0) => { if (!Number.isSafeInteger(n) || n < min) throw new Error('Angka tidak valid'); return n; };
const move = (b, qty, type, refId, day) => db.stock_movements.add({ productId: b.productId, batchId: b.id, qty, type, refId, day });

export const stockIn = (productId, qty, cost, expiry = '', type = 'masuk', day = today()) => atomic(async () => {
  if (!await db.products.get(productId)) throw new Error('Produk tidak ditemukan');
  const b = { productId, qty: int(qty, 1), cost: int(cost), expiry };
  b.id = await db.inventory_batches.add({ ...b });
  await move(b, qty, type, b.id, day); await log(type, b.id);
});
async function take(productId, qty, day, type, refId, when) {
  const batches = await db.inventory_batches.where({ productId }).toArray();
  const used = allocateFEFO(batches, qty, day);
  for (const u of used) {
    const b = batches.find(x => x.id === u.batchId);
    await db.inventory_batches.update(b.id, { qty: b.qty - u.qty });
    await move(b, -u.qty, type, refId, when);
  }
  return used;
}
// day '' also takes expired batches (disposal and stock count)
export const stockOut = (productId, qty, reason) => atomic(async () => {
  await take(productId, qty, ['Kedaluwarsa', 'Rusak'].includes(reason) ? '' : today(), reason, 0, today()); await log('keluar', productId);
});
export const opname = (productId, physical) => atomic(async () => {
  int(physical);
  const batches = await db.inventory_batches.where({ productId }).toArray();
  const system = batches.reduce((t, b) => t + b.qty, 0), diff = physical - system;
  const sessionId = await db.stock_opname_sessions.add({ day: today(), status: 'selesai' });
  await db.stock_opname_items.add({ sessionId, productId, system, physical, diff });
  if (diff > 0) await stockIn(productId, diff, batches.at(-1)?.cost ?? (await db.products.get(productId)).cost, '', 'opname');
  if (diff < 0) await take(productId, -diff, '', 'opname', sessionId, today());
  return diff;
});
export const checkout = ({ items, discount = 0, paid, method, customer = '', requestId, day = today() }) => atomic(async () => {
  if (!items.length) throw new Error('Keranjang kosong');
  const gross = items.reduce((t, i) => t + int(i.qty, 1) * int(i.price), 0);
  if (int(discount) > gross) throw new Error('Diskon melebihi total');
  const total = gross - discount, got = Math.min(int(paid), total), balance = total - got;
  customer = customer.trim();
  if (balance && !customer) throw new Error('Isi nama pelanggan untuk transaksi belum lunas');
  const customerId = customer ? (await db.customers.where({ name: customer }).first())?.id ?? await db.customers.add({ name: customer }) : 0;
  const n = ((await db.counters.get(day))?.value || 0) + 1;
  await db.counters.put({ key: day, value: n });
  const number = `SP-${day.replaceAll('-', '')}-${String(n).padStart(4, '0')}`;
  const id = await db.transactions.add({ number, requestId, day, customer, customerId, gross, discount, total, paid: got, balance, method, cogs: 0, status: balance ? (got ? 'sebagian' : 'belum lunas') : 'completed' });
  let cogs = 0;
  for (const i of items) {
    const used = await take(i.productId, i.qty, day, 'jual', id, day), cost = used.reduce((t, u) => t + u.cost, 0);
    cogs += cost;
    await db.transaction_items.add({ transactionId: id, productId: i.productId, name: i.name, qty: i.qty, price: i.price, cost, used });
  }
  await db.transactions.update(id, { cogs });
  if (got) await db.payments.add({ requestId, transactionId: id, day, method, amount: got });
  await log('jual', id);
  return id;
});
export const pay = (id, amount, method = 'Tunai') => atomic(async () => {
  const s = await db.transactions.get(id);
  if (!s || s.status === 'cancelled' || int(amount, 1) > s.balance) throw new Error('Pembayaran tidak valid');
  const balance = s.balance - amount;
  await db.transactions.update(id, { paid: s.paid + amount, balance, status: balance ? 'sebagian' : 'completed' });
  await db.payments.add({ requestId: crypto.randomUUID(), transactionId: id, day: today(), method, amount }); await log('bayar', id);
});
export const cancel = id => atomic(async () => {
  const s = await db.transactions.get(id);
  if (!s || s.status === 'cancelled') throw new Error('Sudah dibatalkan');
  for (const i of await db.transaction_items.where({ transactionId: id }).toArray())
    for (const u of i.used) {
      const b = await db.inventory_batches.get(u.batchId);
      await db.inventory_batches.update(b.id, { qty: b.qty + u.qty });
      await move(b, u.qty, 'batal', id, today());
    }
  if (s.paid) await db.payments.add({ requestId: crypto.randomUUID(), transactionId: id, day: today(), method: s.method, amount: -s.paid });
  await db.transactions.update(id, { status: 'cancelled', paid: 0, balance: 0 }); await log('batal', id);
});
export async function integrity() {
  const [P, B, M, S, I, Y] = await Promise.all(['products', 'inventory_batches', 'stock_movements', 'transactions', 'transaction_items', 'payments'].map(t => db[t].toArray()));
  const bad = [], sum = (a, k) => a.reduce((t, x) => t + x[k], 0);
  for (const b of B) if (b.qty < 0 || b.qty !== sum(M.filter(m => m.batchId === b.id), 'qty') || !P.some(p => p.id === b.productId)) bad.push('Batch ' + b.id);
  for (const s of S) {
    const items = I.filter(i => i.transactionId === s.id), moved = -sum(M.filter(m => m.refId === s.id && ['jual', 'batal'].includes(m.type)), 'qty');
    const off = s.status === 'cancelled';
    if (!items.length || s.paid !== sum(Y.filter(y => y.transactionId === s.id), 'amount') || (!off && s.total !== s.paid + s.balance) || s.gross - s.discount !== s.total || s.cogs !== sum(items, 'cost') || moved !== (off ? 0 : sum(items, 'qty'))) bad.push(s.number);
  }
  for (const i of I) if (!S.some(s => s.id === i.transactionId) || !P.some(p => p.id === i.productId)) bad.push('Item ' + i.id);
  return bad;
}
export const backup = async () => ({ app: 'snackpos', version: 1, at: new Date().toISOString(), data: Object.fromEntries(await Promise.all(db.tables.map(async t => [t.name, await t.toArray()]))) });
export const restore = file => atomic(async () => {
  if (file?.app !== 'snackpos' || file.version !== 1 || !db.tables.every(t => Array.isArray(file.data?.[t.name]))) throw new Error('File cadangan tidak valid');
  for (const t of db.tables) { await t.clear(); await t.bulkAdd(file.data[t.name]); }
});
export const wipe = () => atomic(async () => { for (const t of db.tables) if (!['categories', 'business_settings'].includes(t.name)) await t.clear(); });
export const seed = () => atomic(async () => {
  if (await db.products.count()) throw new Error('Data contoh hanya untuk database tanpa produk');
  const ago = n => today(new Date(Date.now() - n * 864e5)), P = [];
  const list = [['Keripik Singkong', 8000, 12000, 40], ['Kerupuk Udang', 10000, 15000, 30], ['Biskuit Kelapa', 6000, 9000, 35], ['Permen Jahe', 4000, 7000, 50], ['Cokelat Batang', 9000, 13000, 25], ['Teh Botol', 3000, 5000, 48], ['Kacang Bawang', 11000, 16000, 20], ['Rengginang', 12000, 18000, 6]];
  for (const [k, [name, cost, price, qty]] of list.entries()) {
    const p = { name, cost, price, sku: 'SNK-' + (k + 1), barcode: '89900000000' + (10 + k), minStock: 10, unit: 'PCS' };
    p.id = await db.products.add({ ...p }); P.push(p);
    await stockIn(p.id, qty, cost, ago(k === 2 ? -14 : -120), 'masuk', ago(7));
  }
  for (let d = 6; d >= 0; d--) {
    const items = [P[d], P[(d + 2) % 7]].map((p, j) => ({ productId: p.id, name: p.name, price: p.price, qty: 2 + ((d + j) % 3) }));
    const total = items.reduce((t, i) => t + i.qty * i.price, 0);
    await checkout({ items, paid: d === 1 ? 10000 : total, method: ['Tunai', 'Transfer', 'QRIS'][d % 3], customer: d === 1 ? 'Toko Bu Sari' : '', requestId: 'contoh' + d, day: ago(d) });
  }
  await db.expenses.add({ day: today(), category: 'Transportasi', amount: 25000 });
});
