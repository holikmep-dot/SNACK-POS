import { dashboard, settings } from './ui/views.js';
const view = document.querySelector('#view'), nav = document.querySelector('nav');
const tabs = { home: 'Home', products: 'Products', sales: 'Sales', stock: 'Stock', reports: 'Reports', settings: 'Settings' };
const later = { products: 2, sales: 3, stock: 4, reports: 6 };

async function route() {
  const tab = tabs[location.hash.slice(1)] ? location.hash.slice(1) : 'home';
  nav.innerHTML = Object.entries(tabs).map(([k, v]) => `<a href="#${k}" class="${k === tab ? 'on' : ''}">${v}</a>`).join('');
  const el = document.createElement('div');
  view.replaceChildren(el);
  try {
    if (tab === 'home') await dashboard(el);
    else if (tab === 'settings') await settings(el);
    else el.textContent = `${tabs[tab]} is not built yet. It arrives in Phase ${later[tab]}.`;
  } catch (err) { el.textContent = 'Could not read the database: ' + err.message; }
}
const setTheme = t => document.documentElement.dataset.bsTheme = t;
try { setTheme(localStorage.theme || 'light'); } catch {}
document.querySelector('#theme').onclick = () => {
  const t = document.documentElement.dataset.bsTheme === 'dark' ? 'light' : 'dark';
  setTheme(t); try { localStorage.theme = t; } catch {}
};
addEventListener('hashchange', route);
route();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
navigator.storage?.persist?.();
