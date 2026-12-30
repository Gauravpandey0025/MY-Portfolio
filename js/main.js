const root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const EMAIL = 'rockaman1982@gmail.com';

/* ---------- Motion ---------- */
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let paused = store.get('motion') ? store.get('motion') === 'off' : reduced.matches;
const motion = $('#motion');
function setPaused(value) {
  paused = value;
  motion.setAttribute('aria-pressed', value);
  motion.title = $('.sr', motion).textContent = value ? 'Play motion' : 'Pause motion';
}
setPaused(paused);
const toggleMotion = () => { setPaused(!paused); store.set('motion', paused ? 'off' : 'on'); layoutSphere(); };
motion.addEventListener('click', toggleMotion);

let toastTimer;
function toast(message) {
  const t = $('#toast');
  t.textContent = message; t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
}

/* ---------- Pixel field ---------- */
let field = null;
const load = (v) => root.style.setProperty('--load', v);
load(0.1); // the name widens as the 3D engine loads

function useImages() {
  root.classList.replace('gl', 'no-gl');
  load(1);
  $$('.fallback').forEach((img) => { if (img.dataset.src) img.src = img.dataset.src; img.hidden = false; });
  showProject(current, true);
}
async function startField() {
  try {
    const { createField } = await import('./field.js');
    load(0.6);
    field = createField({ canvas: $('#field'), boxes: $('#boxes'), still: () => paused });
    await field.ready;
    load(1);
    root.classList.add('ready');
    if (new URLSearchParams(location.search).has('gl')) window.field = field;
  } catch (e) {
    console.info('3D view unavailable, showing images instead:', e.message);
    useImages();
  }
}
// Starting WebGL can block for a second, so the text is painted first.
Promise.race([
  new Promise((done) => { new PerformanceObserver(done).observe({ type: 'paint', buffered: true }); }),
  new Promise((done) => { setTimeout(done, 1500); }),
]).then(() => setTimeout(startField, 50));

/* ---------- Bar and menu ---------- */
const menu = $('#menu'), links = $$('#menu a');
menu.addEventListener('click', (e) => { if (e.target.closest('a') && menu.matches(':popover-open')) menu.hidePopover(); });
const seen = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) links.forEach((a) => { if (a.hash === `#${e.target.id}`) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
}), { rootMargin: '-45% 0px -50%' });
$$('main > section[id]').forEach((s) => seen.observe(s));

/* ---------- Explore my work ---------- */
const explore = $('#projects'), stage = $('#project-stage'), panels = $$('.panel'), rail = $$('.rail button');
let current = -1;
function showProject(i, force) {
  i = Math.max(0, i);
  if (i === current && !force) return;
  current = i;
  panels.forEach((p, k) => p.classList.toggle('on', k === i));
  rail.forEach((b, k) => b.setAttribute('aria-pressed', k === i));
  stage.dataset.form = panels[i].dataset.shape;
  if (root.classList.contains('no-gl')) $('#project-poster').src = `assets/posters/${panels[i].dataset.shape}.webp`;
}
const travel = () => explore.offsetHeight - innerHeight;
function goToProject(i) {
  scrollTo({ top: explore.offsetTop + ((i + 0.5) / panels.length) * travel(), behavior: paused ? 'auto' : 'smooth' });
}
rail.forEach((b, i) => b.addEventListener('click', () => goToProject(i)));
$('.rail').addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const next = clamp(rail.indexOf(document.activeElement) + step, 0, rail.length - 1);
  rail[next].focus({ preventScroll: true });
  goToProject(next);
});

const timeline = $('.timeline');
function onScroll() {
  root.classList.toggle('scrolled', scrollY > 40);
  const p = clamp((scrollY - explore.offsetTop) / travel(), 0, 0.9999) * panels.length;
  showProject(Math.floor(p));
  rail.forEach((b, i) => b.style.setProperty('--p', clamp(p - i, 0, 1)));
  const t = timeline.getBoundingClientRect();
  timeline.style.setProperty('--p', paused ? 1 : clamp((innerHeight * 0.68 - t.top) / t.height, 0, 1));
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
onScroll();

/* ---------- Case studies: #case-… opens a dialog, so each one has its own link ---------- */
function route() {
  const target = location.hash.startsWith('#case-') ? document.getElementById(location.hash.slice(1)) : null;
  $$('dialog.case[open]').forEach((d) => { if (d !== target) { d.dataset.routed = '1'; d.close(); } });
  if (target && !target.open) { target.showModal(); target.scrollTop = 0; $('h2', target).focus({ preventScroll: true }); }
}
$$('dialog.case').forEach((d) => {
  d.addEventListener('close', () => {
    if (d.dataset.routed) { delete d.dataset.routed; return; }
    history.replaceState(null, '', `${location.pathname}${location.search}#projects`); // no scroll jump
  });
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
});
addEventListener('hashchange', route);
route();

/* ---------- Identity card ---------- */
const card = $('#id-card'), photo = $('#portrait-stage');
$('.card-space').addEventListener('pointermove', (e) => {
  if (paused || e.pointerType !== 'mouse') return;
  const b = card.getBoundingClientRect(), x = clamp((e.clientX - b.left) / b.width - 0.5, -0.5, 0.5), y = clamp((e.clientY - b.top) / b.height - 0.5, -0.5, 0.5);
  card.style.setProperty('--ry', `${x * 9}deg`); card.style.setProperty('--rx', `${y * -7}deg`);
  photo.dataset.tilt = `${x * 0.5},${y * 0.4}`; // the pixels turn further than the card, which reads as depth
});
$('.card-space').addEventListener('pointerleave', () => { card.style.setProperty('--ry', '0deg'); card.style.setProperty('--rx', '0deg'); photo.dataset.tilt = '0,0'; });
$('#photo-toggle').addEventListener('click', (e) => {
  const on = photo.classList.toggle('photo');
  e.currentTarget.setAttribute('aria-pressed', on);
  e.currentTarget.textContent = on ? 'Show pixels' : 'Show photo';
});

/* ---------- Skills ---------- */
const sphere = $('#sphere'), nodes = $$('li', sphere), evidence = $('#evidence');
const spots = nodes.map((_, i) => { const y = 1 - (2 * (i + 0.5)) / nodes.length, a = i * 2.39996, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; });
const spin = { yaw: 0, pitch: -0.2, vy: 0.12, toYaw: null, drag: null, over: false, seen: false };
const wide = matchMedia('(min-width: 58.01rem)');
function pick(button) {
  $$('button', sphere).forEach((b) => b.setAttribute('aria-pressed', b === button));
  const { note, to } = button.dataset, link = document.createElement('a');
  evidence.replaceChildren(Object.assign(document.createElement('h3'), { textContent: button.textContent }), Object.assign(document.createElement('p'), { textContent: note }));
  if (to) { link.href = to; link.className = 'link'; link.textContent = 'See where'; evidence.append(link); }
}
sphere.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pick(b); });
sphere.addEventListener('focusin', (e) => { // bring a tabbed-to skill to the front
  const i = nodes.indexOf(e.target.closest('li'));
  if (i >= 0 && !paused && e.target.matches(':focus-visible')) { spin.toYaw = Math.atan2(spots[i][0], spots[i][2]); drawSphere(0); }
});
$('.cats').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  $$('.cats button').forEach((x) => x.setAttribute('aria-pressed', x === b));
  nodes.forEach((li) => li.classList.toggle('dim', !!b.dataset.cat && li.firstElementChild.dataset.cat !== b.dataset.cat));
});
sphere.addEventListener('pointerenter', () => { spin.over = true; });
sphere.addEventListener('pointerleave', () => { spin.over = false; });
sphere.addEventListener('pointerdown', (e) => { spin.drag = [e.clientX, e.clientY]; spin.toYaw = null; });
addEventListener('pointerup', () => { spin.drag = null; });
addEventListener('pointercancel', () => { spin.drag = null; });
addEventListener('pointermove', (e) => {
  if (!spin.drag || !wide.matches || paused) return;
  const dx = e.clientX - spin.drag[0], dy = e.clientY - spin.drag[1];
  spin.yaw += dx * 0.006; spin.pitch = clamp(spin.pitch - dy * 0.005, -1.1, 1.1); spin.drag = [e.clientX, e.clientY];
  drawSphere(0);
});
function drawSphere(dt) {
  if (spin.toYaw !== null) {
    const d = Math.atan2(Math.sin(-spin.toYaw - spin.yaw), Math.cos(-spin.toYaw - spin.yaw));
    spin.yaw += d * (dt && !paused ? 1 - Math.exp(-dt * 5) : 1);
  } else if (!spin.over && !spin.drag && !paused) spin.yaw += spin.vy * dt;
  sphere.dataset.tilt = `${spin.yaw},${spin.pitch}`; // the 3D arcs follow the labels
  const R = sphere.clientWidth * 0.39, cy = Math.cos(spin.yaw), sy = Math.sin(spin.yaw), cp = Math.cos(spin.pitch), sp = Math.sin(spin.pitch);
  nodes.forEach((li, i) => {
    const [x, y, z] = spots[i], x1 = x * cy + z * sy, z1 = z * cy - x * sy, y1 = y * cp - z1 * sp, z2 = z1 * cp + y * sp, d = (z2 + 1) / 2;
    li.style.transform = `translate(${(x1 * R).toFixed(1)}px,${(-y1 * R).toFixed(1)}px) scale(${(0.7 + d * 0.38).toFixed(3)})`;
    li.style.opacity = (0.1 + d ** 1.6 * 0.9).toFixed(2);
    li.style.zIndex = Math.round(d * 100);
    li.style.pointerEvents = d < 0.35 ? 'none' : ''; // labels at the back must not steal clicks
  });
}
function layoutSphere() { // a still globe would hide the skills at the back, so paused motion gets a plain list
  const round = wide.matches && !paused;
  sphere.classList.toggle('round', round);
  sphere.dataset.form = round ? 'globe' : 'rest'; // the arcs only make sense between labels on the sphere
  if (!round) sphere.dataset.tilt = '0,0';
  if (round) drawSphere(0); else nodes.forEach((li) => li.removeAttribute('style'));
}
wide.addEventListener('change', layoutSphere);
addEventListener('resize', layoutSphere);
layoutSphere();
new IntersectionObserver(([e]) => {
  spin.seen = e.isIntersecting;
  if (!spin.seen) return;
  let last = performance.now();
  const loop = (now) => {
    if (!spin.seen) return;
    if (wide.matches && !paused) drawSphere(Math.min(0.05, (now - last) / 1000));
    last = now;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}).observe(sphere);

/* ---------- Live model: loaded when the section is close ---------- */
new IntersectionObserver(([e], o) => {
  if (!e.isIntersecting) return;
  o.disconnect();
  import('./lab.js').catch(() => { $('#sales-status').textContent = 'The model could not load. Reload the page to try again.'; });
}, { rootMargin: '60% 0px' }).observe($('#lab'));

/* ---------- GitHub ---------- */
new IntersectionObserver(async ([e], o) => {
  if (!e.isIntersecting) return;
  o.disconnect();
  try {
    const res = await fetch('https://api.github.com/users/Gauravpandey0025/repos?sort=pushed&per_page=30');
    if (!res.ok) throw new Error(res.status);
    const repos = (await res.json()).filter((r) => !r.fork && r.name !== 'image-classifier-model').slice(0, 6);
    if (!repos.length) return;
    const ago = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
    const since = (iso) => { const d = Math.round((Date.parse(iso) - Date.now()) / 864e5); return Math.abs(d) < 31 ? ago.format(d, 'day') : ago.format(Math.round(d / 30.4), 'month'); };
    $('#repos').replaceChildren(...repos.map((r) => {
      const li = document.createElement('li'), a = Object.assign(document.createElement('a'), { href: r.html_url, target: '_blank', rel: 'noopener' });
      a.append(Object.assign(document.createElement('b'), { textContent: r.name.replace(/^-/, '') }), Object.assign(document.createElement('span'), { textContent: [r.language, `updated ${since(r.pushed_at)}`].filter(Boolean).join(', ') }));
      li.append(a);
      return li;
    }));
    $('#gh-status').textContent = 'Live from the GitHub API.';
  } catch { /* offline or rate-limited: the list in the HTML stays */ }
}, { rootMargin: '40% 0px' }).observe($('#github'));

/* ---------- Contact ---------- */
async function copyEmail() {
  try { await navigator.clipboard.writeText(EMAIL); toast('Email address copied'); } catch { toast(EMAIL); }
}
$('#copy-email').addEventListener('click', copyEmail);

const form = $('#contact-form'), status = $('#form-status'), nameField = $('#name');
let nameTimer;
nameField.addEventListener('input', () => { // the pixels greet you by name
  clearTimeout(nameTimer);
  nameTimer = setTimeout(() => {
    const first = nameField.value.trim().split(/\s+/)[0].replace(/[^\p{L}\p{M}'’-]/gu, '').slice(0, 10);
    $('#hello').dataset.form = `text:${first ? `Hi ${first}` : 'Say hello'}`;
  }, 350);
});
$('.intents').addEventListener('click', (e) => {
  const b = e.target.closest('button'), box = $('#message');
  if (!b) return;
  if (!box.value || $$('.intents button').some((x) => x.dataset.text === box.value)) box.value = b.dataset.text;
  box.focus();
});
function say(kind, message, link) {
  status.className = `status ${kind}`;
  status.textContent = message;
  if (link) status.append(' ', Object.assign(document.createElement('a'), link));
}
form.noValidate = false;
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = $('[type=submit]', form), data = Object.fromEntries(['name', 'email', 'message'].map((k) => [k, form.elements[k].value.trim()]));
  if (!data.name || !data.message) { say('bad', 'Add your name and a message first.'); return; }
  button.disabled = true;
  say('', 'Sending…');
  try {
    // The same EmailJS service and template as the previous site. These IDs are public by design.
    const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ service_id: 'rockaman1982', template_id: 'template_aw951z5', user_id: 'Y_ionb72BW3jHTLli', template_params: data }),
    });
    if (!res.ok) throw new Error(await res.text());
    form.reset();
    say('good', 'Sent. I’ll reply to your email address.');
    $('#hello').dataset.form = 'text:Thank you';
  } catch {
    const body = encodeURIComponent(`${data.message}\n\n${data.name}\n${data.email}`);
    say('bad', 'That didn’t send. Your message is still here.', { href: `mailto:${EMAIL}?subject=${encodeURIComponent('Hello from your portfolio')}&body=${body}`, textContent: 'Send it from your email app' });
  } finally { button.disabled = false; }
});

/* ---------- Résumé ---------- */
// Without a built-in PDF viewer, a phone may hand the file to Word, which breaks the layout. Show a picture of the page there.
if (navigator.pdfViewerEnabled === false) $$('a[type="application/pdf"]').forEach((a) => { a.href = 'assets/Gaurav_Pandey_Resume.webp'; a.removeAttribute('type'); });

/* ---------- Command palette ---------- */
const palette = $('#palette'), input = $('#palette-input'), list = $('#palette-list');
const jump = (hash) => () => { location.hash = hash; };
const open = (url) => () => window.open(url, '_blank', 'noopener');
const commands = [
  ['Explore my work', 'Section', jump('#projects')],
  ...panels.map((p, i) => [$('h3', p).textContent, 'Case study', jump(p.id.replace('panel', '#case')), i]),
  ['Run the sales forecaster', 'Live model', jump('#lab')],
  ['Experience and education', 'Section', jump('#experience')],
  ['Skills', 'Section', jump('#skills')],
  ['Certificates', 'Section', jump('#certificates')],
  ['Contact me', 'Section', jump('#contact')],
  ['View résumé', 'PDF', () => $('a[href*="Pandey_Resume"]').click()],
  ['Copy email address', EMAIL, copyEmail],
  ['Open LinkedIn', 'New tab', open('https://www.linkedin.com/in/gaurav-pandey-1a155b2a3/')],
  ['Open GitHub', 'New tab', open('https://github.com/Gauravpandey0025')],
  ['Pause or play motion', 'Setting', toggleMotion],
];
let matches = [], active = 0, spellTimer;
function spell(words) {
  if (!field) return;
  field.show(`text:${words}`);
  clearTimeout(spellTimer);
  spellTimer = setTimeout(() => field.show(''), 6500);
}
const plain = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
function search() {
  const q = plain(input.value.trim()), word = input.value.match(/^\s*spell\s+(.{1,24})/i)?.[1].trim();
  matches = word && field ? [[`Spell “${word}” in pixels`, 'Try your company', () => spell(word)]] : commands.filter(([a, b]) => q.split(/\s+/).every((t) => plain(`${a} ${b}`).includes(t)));
  active = 0;
  draw();
}
function draw() {
  list.replaceChildren(...matches.map(([a, b], i) => {
    const li = document.createElement('li');
    Object.assign(li, { id: `cmd-${i}`, role: 'option' });
    li.setAttribute('role', 'option'); li.setAttribute('aria-selected', i === active);
    li.append(a, Object.assign(document.createElement('span'), { textContent: b }));
    li.addEventListener('click', () => run(i));
    li.addEventListener('pointermove', () => { if (active !== i) { active = i; mark(); } });
    return li;
  }));
  if (!matches.length) list.append(Object.assign(document.createElement('li'), { textContent: 'No match. Try “work”, “email” or “spell hello”.' }));
  mark();
}
function mark() {
  [...list.children].forEach((li, i) => li.setAttribute('aria-selected', matches.length > 0 && i === active));
  if (matches.length) { input.setAttribute('aria-activedescendant', `cmd-${active}`); list.children[active].scrollIntoView({ block: 'nearest' }); } else input.removeAttribute('aria-activedescendant');
}
function run(i) { const action = matches[i]?.[2]; if (!action) return; palette.close(); action(); }
function openPalette() {
  if (palette.open) return;
  $$('dialog.case[open]').forEach((d) => d.close());
  input.value = ''; search(); palette.showModal(); input.focus();
}
$('#open-palette').addEventListener('click', openPalette);
if (/Mac|iPhone|iPad/.test(navigator.userAgent)) $('#open-palette kbd').textContent = '⌘ K';
input.addEventListener('input', search);
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); run(active); }
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (step && matches.length) { e.preventDefault(); active = (active + step + matches.length) % matches.length; mark(); }
});
palette.addEventListener('click', (e) => { if (e.target === palette) palette.close(); });
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); } });

/* ---------- For the curious ---------- */
$('#eye').addEventListener('click', () => field?.blink());
console.info('%cYou read consoles. We should talk: %s', 'font-size:14px;color:#ff7d5c', EMAIL, '\nTry Ctrl K, then “spell” and your company’s name.');
