// The live demo. The model file is only downloaded when someone runs it.
import { FAMILIES, parseModel, predictSales } from './sales-model.js';

const $ = (s) => document.querySelector(s);
const once = (make) => { let p; return () => (p ??= make().catch((e) => { p = undefined; throw e; })); };
const download = (path) => fetch(path).then((r) => { if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.arrayBuffer(); });
const loadSales = once(async () => parseModel(await download('assets/lab/sales_model.bin')));

/* ---------- Store sales ---------- */
const form = $('#sales-form'), status = $('#sales-status'), chart = $('#sales-chart');
const title = (s) => s.charAt(0) + s.slice(1).toLowerCase().replace(/\bi+\b/g, (m) => m.toUpperCase()).replace(/,/g, ', ');
const stores = await fetch('assets/lab/stores.json').then((r) => r.json());
form.elements.store.append(...stores.map(([n, city]) => new Option(`${n}, ${city}`, n, n === 44, n === 44)));
form.elements.family.append(...FAMILIES.map((f) => new Option(title(f), f, f === 'PRODUCE', f === 'PRODUCE')));

const number = (v) => (v > 0 && v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('en-US'));
const day = (iso, add) => new Date(Date.parse(iso) + add * 864e5).toISOString().slice(0, 10);
const nice = (iso) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
let trees = null, series = [];

function forecast() {
  const el = form.elements;
  if (!trees || !el.date.validity.valid) return;
  const [store, city, type, cluster, transactions] = stores.find((s) => s[0] === +el.store.value);
  const input = { store, city, type, cluster, transactions, family: el.family.value, promo: +el.promo.value, oil: 48 };
  const start = performance.now();
  // The holiday applies to the chosen day only.
  series = Array.from({ length: 30 }, (_, i) => { const date = day(el.date.value, i); return { date, units: predictSales(trees, { ...input, date, holiday: i === 0 && el.holiday.checked }) }; });
  const ms = performance.now() - start;
  $('#sales-number').textContent = number(series[0].units);
  status.textContent = `30 days forecast in ${ms.toFixed(0)} ms on your device.`;
  drawChart(0);
}

const X = (i) => 46 + (i / 29) * 584;
function drawChart(at) {
  const top = Math.max(...series.map((d) => d.units), 1) * 1.12, Y = (v) => 206 - (v / top) * 176;
  const line = series.map((d, i) => `${X(i).toFixed(1)},${Y(d.units).toFixed(1)}`).join(' ');
  const p = series[at], x = X(at), end = x > 420;
  chart.innerHTML = `<defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ff7d5c" stop-opacity=".32"/><stop offset="1" stop-color="#ff7d5c" stop-opacity="0"/></linearGradient></defs>
    ${[0, 0.5, 1].map((t) => `<line class="grid" x1="46" x2="630" y1="${206 - t * 157}" y2="${206 - t * 157}"/><text x="38" y="${210 - t * 157}" text-anchor="end">${number((top / 1.12) * t)}</text>`).join('')}
    ${[0, 10, 20, 29].map((i) => `<text x="${X(i)}" y="230" text-anchor="${i === 29 ? 'end' : i ? 'middle' : 'start'}">${nice(series[i].date).replace(/^\w+,? /, '')}</text>`).join('')}
    <polygon class="area" points="46,206 ${line} 630,206"/><polyline class="line" points="${line}"/>
    <line class="grid" x1="${x}" x2="${x}" y1="22" y2="206"/><circle class="mark" cx="${x}" cy="${Y(p.units)}" r="5"/>
    <text class="tip" x="${x + (end ? -10 : 10)}" y="16" text-anchor="${end ? 'end' : 'start'}">${nice(p.date)}: ${number(p.units)} units</text>`;
  chart.setAttribute('aria-label', `Forecast for 30 days from ${nice(series[0].date)}. Lowest ${number(Math.min(...series.map((d) => d.units)))}, highest ${number(Math.max(...series.map((d) => d.units)))} units.`);
}
chart.addEventListener('pointermove', (e) => {
  if (!series.length) return;
  const b = chart.getBoundingClientRect();
  drawChart(Math.min(29, Math.max(0, Math.round((((e.clientX - b.left) / b.width) * 640 - 46) / 584 * 29))));
});
chart.addEventListener('pointerleave', () => { if (series.length) drawChart(0); });

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!trees) {
    status.textContent = 'Downloading the model…';
    try { trees = await loadSales(); } catch { status.textContent = 'The model didn’t download. Check your connection and run it again.'; return; }
  }
  forecast();
});
form.addEventListener('input', () => { form.elements.promoOut.value = form.elements.promo.value; forecast(); });

// Start the demo when it scrolls into view, unless that would spend someone's mobile data.
if (!navigator.connection?.saveData && matchMedia('(pointer: fine)').matches) new IntersectionObserver(([e], o) => {
  if (!e.isIntersecting) return;
  o.disconnect();
  if (!series.length) form.requestSubmit();
}, { rootMargin: '-20% 0px' }).observe($('#lab-sales'));
