import { db } from '../db/db.js';
import { rupiah as rp, summarize, today } from '../domain/rules.js';
import * as S from '../services.js';
const esc = v => String(v ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const refresh = () => dispatchEvent(new Event('hashchange'));
const field = (name, label, type = 'text', extra = 'required') => `<label>${label}<input class="form-control" name="${name}" type="${type}" ${extra}></label>`;
const card = (title, body) => `<section><h2>${title}</h2>${body}</section>`;
const row = (a, b, c = '') => `<div class="row-item"><div>${a}<small>${b}</small></div><div>${c}</div></div>`;
const btn = (act, id, text, style = 'outline-primary') => `<button type="button" class="btn btn-sm btn-${style}" data-a="${act}" data-id="${id}">${text}</button>`;
const data = async () => {
  const [p, b, s, e] = await Promise.all(['products', 'inventory_batches', 'transactions', 'expenses'].map(t => db[t].toArray()));
  for (const x of p) x.stock = b.filter(y => y.productId === x.id).reduce((t, y) => t + y.qty, 0);
  return { p, b, s, e };
};
const picker = p => `<label>Produk<select class="form-select" name="product">${p.map(x => `<option value="${x.id}">${esc(x.name)} (stok ${x.stock})</option>`).join('')}</select></label>`;
// Delegated handlers: errors are shown, never swallowed
function wire(el, clicks = {}, forms = {}) {
  const run = async fn => { try { await fn(); } catch (err) { alert(err.message); } };
  el.onclick = e => { const t = e.target.closest('[data-a]'); if (t) run(() => clicks[t.dataset.a](t.dataset.id, t)); };
  el.onsubmit = e => { e.preventDefault(); const f = e.target, b = f.querySelector('button:not([type=button])'); b.disabled = true;
    run(() => forms[f.getAttribute('id')](Object.fromEntries(new FormData(f)), f)).finally(() => b.disabled = false); };
}
async function scan(onCode) {
  const box = document.createElement('div'); box.className = 'scanner';
  box.innerHTML = '<video playsinline muted></video><p>Arahkan ke barcode</p><button class="btn btn-light">Tutup</button>';
  document.body.append(box);
  const reader = new ZXing.BrowserMultiFormatReader(); let last = '', at = 0;
  const close = () => { reader.reset(); box.remove(); };
  box.querySelector('button').onclick = close; addEventListener('hashchange', close, { once: true });
  try {
    await reader.decodeFromConstraints({ video: { facingMode: 'environment' } }, box.querySelector('video'), r => {
      if (!r || (r.getText() === last && Date.now() - at < 2000)) return;
      last = r.getText(); at = Date.now(); navigator.vibrate?.(80);
      box.querySelector('p').textContent = onCode(last, close) || last;
    });
  } catch { close(); alert('Kamera tidak tersedia atau izin ditolak. Ketik barcode secara manual.'); }
}

async function home(el) {
  const { p, b, s, e } = await data(), day = today();
  const month = summarize(s.filter(x => x.day.startsWith(day.slice(0, 7))), [], e.filter(x => x.day.startsWith(day.slice(0, 7))));
  const week = [6, 5, 4, 3, 2, 1, 0].map(n => { const d = today(new Date(Date.now() - n * 864e5)); return [d.slice(8), summarize(s.filter(x => x.day === d), [], []).net]; });
  const max = Math.max(1, ...week.map(w => w[1]));
  const alerts = [...p.filter(x => x.stock <= x.minStock).map(x => row(esc(x.name), 'Stok menipis', x.stock)),
    ...b.filter(x => x.qty && x.expiry && x.expiry <= today(new Date(Date.now() + 30 * 864e5))).map(x => row(esc(p.find(y => y.id === x.productId)?.name), x.expiry < day ? 'Kedaluwarsa' : 'Segera kedaluwarsa', x.expiry))];
  el.innerHTML = `<div class="hero">Penjualan hari ini<b>${rp(week[6][1])}</b><a href="#sales">Transaksi baru</a><a href="#stock">Stok masuk</a></div>
  <div class="grid">${[['Penjualan bulan ini', rp(month.net)], ['Laba bersih bulan ini', rp(month.netProfit)], ['Piutang', rp(s.reduce((t, x) => t + x.balance, 0))], ['Nilai stok', rp(b.reduce((t, x) => t + x.qty * x.cost, 0))]].map(([k, v]) => `<div>${k}<b>${v}</b></div>`).join('')}</div>
  ${card('7 hari terakhir', `<div class="chart">${week.map(([d, v]) => `<div title="${rp(v)}"><i style="height:${v / max * 90}px"></i>${d}</div>`).join('')}</div>`)}
  ${card('Perlu perhatian', alerts.join('') || 'Tidak ada peringatan.')}`;
}
async function products(el) {
  const { p } = await data();
  el.innerHTML = card('Tambah / ubah produk', `<form id="product"><input type="hidden" name="id">${field('name', 'Nama')}${field('sku', 'SKU')}${field('barcode', 'Barcode (opsional)', 'text', '')}${btn('scan', 0, 'Pindai barcode')}${field('cost', 'Harga beli', 'number')}${field('price', 'Harga jual', 'number')}${field('minStock', 'Stok minimum', 'number')}<button class="btn btn-primary">Simpan produk</button></form>`)
    + card('Daftar produk', `<input class="form-control" id="q" placeholder="Cari nama, SKU, barcode">` + p.map(x => `<div data-find="${esc([x.name, x.sku, x.barcode].join(' ').toLowerCase())}">${row(esc(x.name), `${rp(x.price)}, stok ${x.stock}`, btn('edit', x.id, 'Ubah'))}</div>`).join(''));
  el.oninput = e => { if (e.target.id === 'q') el.querySelectorAll('[data-find]').forEach(d => d.hidden = !d.dataset.find.includes(e.target.value.toLowerCase())); };
  const f = el.querySelector('form');
  wire(el, { scan: () => scan((code, close) => { f.barcode.value = code; close(); }),
    edit: id => { const x = p.find(y => y.id === +id); for (const k of ['id', 'name', 'sku', 'barcode', 'cost', 'price', 'minStock']) f.elements[k].value = x[k] ?? ''; f.scrollIntoView(); } },
  { product: async v => {
    const x = { name: v.name.trim(), sku: v.sku.trim(), cost: +v.cost, price: +v.price, minStock: +v.minStock, unit: 'PCS' };
    if ([x.cost, x.price, x.minStock].some(n => !Number.isSafeInteger(n) || n < 0)) throw new Error('Angka harus bulat dan tidak negatif');
    if (v.barcode.trim()) x.barcode = v.barcode.trim();
    if (v.id) await db.products.where({ id: +v.id }).modify(o => { delete o.barcode; Object.assign(o, x); }); else await db.products.add(x);
    refresh(); } });
}
let cart = [], requestId = crypto.randomUUID();
async function sales(el) {
  const { p, s } = await data();
  el.innerHTML = card('Kasir', `${picker(p)}${btn('add', 0, 'Tambah', 'primary')} ${btn('scan', 0, 'Pindai barcode')}<div id="cart"></div>
    <form id="pay">${field('customer', 'Pelanggan (wajib jika utang)', 'text', '')}${field('discount', 'Diskon (Rp)', 'number', 'value="0" min="0"')}<label>Metode<select class="form-select" name="method"><option>Tunai</option><option>Transfer</option><option>QRIS</option><option>Kredit</option></select></label>${field('paid', 'Dibayar (Rp)', 'number', 'required min="0"')}<button class="btn btn-success btn-lg">Selesaikan transaksi</button></form>`)
    + card('Riwayat', s.reverse().slice(0, 30).map(x => row(x.number, `${x.day}, ${x.status === 'completed' ? 'lunas' : x.status}`, `${rp(x.total)}<br>${btn('receipt', x.id, 'Struk')} ${x.balance ? btn('settle', x.id, 'Lunasi') : ''} ${x.status !== 'cancelled' ? btn('cancel', x.id, 'Batal', 'outline-danger') : ''}`)).join('') || 'Belum ada transaksi.');
  const draw = () => el.querySelector('#cart').innerHTML = cart.map((i, k) => row(esc(i.name), rp(i.price), `${btn('less', k, '−')} ${i.qty} ${btn('more', k, '+')}`)).join('') + `<p class="total">Subtotal ${rp(cart.reduce((t, i) => t + i.qty * i.price, 0))}</p>`;
  const add = x => { if (!x) return 'Produk belum terdaftar'; const i = cart.find(c => c.productId === x.id); i ? i.qty++ : cart.push({ productId: x.id, name: x.name, price: x.price, qty: 1 }); draw(); return x.name + ' ditambahkan'; };
  draw();
  wire(el, { add: () => add(p.find(x => x.id === +el.querySelector('[name=product]').value)), scan: () => scan(code => add(p.find(x => x.barcode === code))),
    more: k => { cart[k].qty++; draw(); }, less: k => { if (!--cart[k].qty) cart.splice(k, 1); draw(); },
    settle: async id => { const x = s.find(y => y.id === +id); if (confirm(`Terima pelunasan ${rp(x.balance)} secara tunai?`)) { await S.pay(x.id, x.balance); refresh(); } },
    cancel: async id => { if (confirm('Batalkan transaksi, kembalikan stok, dan catat pengembalian uang?')) { await S.cancel(+id); refresh(); } },
    receipt: async id => {
      const x = s.find(y => y.id === +id), items = await db.transaction_items.where({ transactionId: x.id }).toArray();
      const shop = Object.fromEntries((await db.business_settings.toArray()).map(r => [r.key, r.value]));
      const d = document.createElement('dialog'); d.className = 'receipt';
      d.innerHTML = `<h2>${esc(shop.name || 'Snack POS')}</h2><p>${esc(shop.address)} ${esc(shop.phone)}<br>${x.number}, ${x.day}<br>${esc(x.customer || 'Umum')}</p>${items.map(i => row(esc(i.name), `${i.qty} x ${rp(i.price)}`, rp(i.qty * i.price))).join('')}<p>Diskon ${rp(x.discount)}<br><b>Total ${rp(x.total)}</b><br>Dibayar ${rp(x.paid)}, sisa ${rp(x.balance)}<br>${x.status === 'cancelled' ? 'DIBATALKAN' : 'Terima kasih'}</p><button class="btn btn-primary" onclick="print()">Cetak</button> <button class="btn btn-light" onclick="this.parentNode.remove()">Tutup</button>`;
      document.body.append(d); d.showModal(); } },
  { pay: async v => {
    await S.checkout({ items: cart, discount: +v.discount, paid: +v.paid, method: v.method, customer: v.customer, requestId });
    const change = +v.paid - (cart.reduce((t, i) => t + i.qty * i.price, 0) - +v.discount);
    cart = []; requestId = crypto.randomUUID(); alert(change > 0 ? 'Tersimpan. Kembalian ' + rp(change) : 'Transaksi tersimpan'); refresh(); } });
}
async function stock(el) {
  const { p } = await data(), m = await db.stock_movements.reverse().limit(30).toArray();
  el.innerHTML = card('Stok masuk', `<form id="in">${picker(p)}${field('qty', 'Jumlah', 'number')}${field('cost', 'Harga beli satuan', 'number')}${field('expiry', 'Kedaluwarsa', 'date', '')}<button class="btn btn-primary">Tambah stok</button></form>`)
    + card('Stok keluar', `<form id="out">${picker(p)}${field('qty', 'Jumlah', 'number')}<label>Alasan<select class="form-select" name="reason"><option>Rusak</option><option>Kedaluwarsa</option><option>Pemakaian</option></select></label><button class="btn btn-warning">Keluarkan</button></form>`)
    + card('Stok opname', `<form id="count">${picker(p)}${field('qty', 'Jumlah fisik', 'number')}<button class="btn btn-outline-primary">Sesuaikan stok</button></form>`)
    + card('Kartu stok terbaru', m.map(x => row(esc(p.find(y => y.id === x.productId)?.name), `${x.day}, ${x.type}`, (x.qty > 0 ? '+' : '') + x.qty)).join('') || 'Belum ada pergerakan.');
  wire(el, {}, { in: async v => { await S.stockIn(+v.product, +v.qty, +v.cost, v.expiry); refresh(); }, out: async v => { await S.stockOut(+v.product, +v.qty, v.reason); refresh(); },
    count: async v => { if (confirm('Terapkan hasil hitung fisik?')) { alert('Selisih: ' + await S.opname(+v.product, +v.qty)); refresh(); } } });
}
const download = (name, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text])); a.download = name; a.click(); };
async function reports(el) {
  const { s, e } = await data(), month = today().slice(0, 7);
  const show = (from, to) => { const inr = x => x.day >= from && x.day <= to, list = s.filter(inr), r = summarize(list, [], e.filter(inr));
    el.querySelector('#result').innerHTML = [['Transaksi', r.count], ['Penjualan bersih', rp(r.net)], ['Laba kotor', rp(r.profit)], ['Biaya', rp(r.profit - r.netProfit)], ['Laba bersih', rp(r.netProfit)]].map(([k, v]) => row(k, '', v)).join(''); return list; };
  el.innerHTML = card('Laporan', `<form id="range">${field('from', 'Dari', 'date', `value="${month}-01"`)}${field('to', 'Sampai', 'date', `value="${today()}"`)}<button class="btn btn-primary">Tampilkan</button></form><div id="result"></div>${btn('csv', 0, 'Ekspor CSV')}`)
    + card('Catat biaya', `<form id="expense">${field('category', 'Kategori')}${field('amount', 'Jumlah', 'number', 'required min="1" step="1"')}<button class="btn btn-outline-primary">Simpan biaya</button></form>`);
  let list = show(month + '-01', today());
  wire(el, { csv: () => download('penjualan.csv', ['Nomor,Tanggal,Status,Total,Dibayar,Sisa', ...list.map(x => [x.number, x.day, x.status, x.total, x.paid, x.balance].join())].join('\n')) },
    { range: v => { list = show(v.from, v.to); }, expense: async v => { await db.expenses.add({ day: today(), category: v.category, amount: +v.amount }); refresh(); } });
}
async function settings(el) {
  el.innerHTML = card('Profil usaha', `<form id="shop">${field('name', 'Nama usaha')}${field('owner', 'Pemilik', 'text', '')}${field('address', 'Alamat', 'text', '')}${field('phone', 'Telepon', 'tel', '')}<button class="btn btn-primary">Simpan profil</button></form>`)
    + card('Data', `${btn('seed', 0, 'Isi data contoh')} ${btn('check', 0, 'Cek database')} ${btn('backup', 0, 'Unduh cadangan')}<label>Pulihkan dari cadangan<input type="file" id="file" class="form-control" accept=".json"></label>${btn('wipe', 0, 'Hapus semua data', 'outline-danger')}`);
  const f = el.querySelector('form');
  for (const r of await db.business_settings.toArray()) if (f.elements[r.key]) f.elements[r.key].value = r.value;
  wire(el, { seed: async () => { await S.seed(); location.hash = 'home'; }, check: async () => { const bad = await S.integrity(); alert(bad.length ? 'Tidak konsisten: ' + bad.join(', ') : 'Database konsisten'); },
    backup: async () => download(`snackpos-${today()}.json`, JSON.stringify(await S.backup())),
    wipe: async () => { if (prompt('Ketik HAPUS untuk menghapus produk, transaksi, dan stok') === 'HAPUS') { await S.wipe(); cart = []; refresh(); } } },
  { shop: async v => { await db.business_settings.bulkPut(Object.entries(v).map(([key, value]) => ({ key, value }))); alert('Profil tersimpan'); } });
  el.querySelector('#file').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text());
    if (confirm(`Ganti semua data dengan cadangan ${j.at}?`)) { await S.restore(j); alert('Data dipulihkan'); refresh(); } } catch (err) { alert(err.message); } };
}
export const views = { home, products, sales, stock, reports, settings };
