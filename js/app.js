import { views } from './ui/views.js';
const main = document.querySelector('#view'), nav = document.querySelector('nav');
const tabs = { home: 'Beranda', products: 'Produk', sales: 'Kasir', stock: 'Stok', reports: 'Laporan', settings: 'Atur' };
async function route() {
  const tab = tabs[location.hash.slice(1)] ? location.hash.slice(1) : 'home';
  nav.innerHTML = Object.entries(tabs).map(([k, v]) => `<a href="#${k}" class="${k === tab ? 'on' : ''}">${v}</a>`).join('');
  const el = document.createElement('div'); main.replaceChildren(el);
  try { await views[tab](el); } catch (err) { el.textContent = 'Gagal memuat: ' + err.message; }
}
const root = document.documentElement;
try { root.dataset.bsTheme = localStorage.theme || 'light'; } catch {}
document.querySelector('#theme').onclick = () => { const t = root.dataset.bsTheme === 'dark' ? 'light' : 'dark'; root.dataset.bsTheme = t; try { localStorage.theme = t; } catch {} };
addEventListener('hashchange', route); route();
navigator.serviceWorker?.register('sw.js');
navigator.storage?.persist?.();
