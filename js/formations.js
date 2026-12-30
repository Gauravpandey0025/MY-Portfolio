// Every shape the pixels can take. Each builder places n pixels in a w × h box
// and may return a label(i) that says what pixel i stands for.
const TAU = Math.PI * 2;
const ICE = ['#dfe9ff', '#a9c3f5', '#7d9de0', '#f4f8ff', '#5c7cc4', '#c3d5f7'];
const SIGNAL = '#7ff0e4', HOT = '#ff7d5c', COBALT = '#3f6dff', NIGHT = '#14225a';

const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const rgb = (hex) => [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const ice = ICE.map(rgb), BLACK = [0, 0, 0];
const blend = (stops, t) => { let k = 1; while (k < stops.length - 1 && t > stops[k][0]) k++; const [a, from] = stops[k - 1], [b, to] = stops[k]; return mix(from, to, Math.min(1, Math.max(0, (t - a) / (b - a)))); };
const json = (path) => fetch(path).then((r) => { if (!r.ok) throw new Error(path); return r.json(); });

// Seeded, so shapes look the same on every visit.
function random(seed) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.around = () => next() + next() + next() - 1.5; // roughly normal, ±1.5
  return next;
}

// Quaternions. along: the long axis (x) points at (x, y, z). basis: x axis and outward face (z) both given.
function along(x, y, z) {
  const l = Math.hypot(x, y, z) || 1, w = 1 + x / l;
  if (w < 1e-4) return [0, 0, 1, 0];
  const n = Math.hypot(z / l, y / l, w);
  return [0, -z / l / n, y / l / n, w / n];
}
const FLAT = [0, 0, 0, 1], UP = along(0, 1, 0);
function basis([a, b, c], [h, i, j]) {
  const d = i * c - j * b, e = j * a - h * c, g = h * b - i * a, t = a + e + j;
  let s;
  if (t > 0) { s = Math.sqrt(t + 1) * 2; return [(g - i) / s, (h - c) / s, (b - d) / s, s / 4]; }
  if (a > e && a > j) { s = Math.sqrt(1 + a - e - j) * 2; return [s / 4, (d + b) / s, (h + c) / s, (g - i) / s]; }
  if (e > j) { s = Math.sqrt(1 + e - a - j) * 2; return [(d + b) / s, s / 4, (i + g) / s, (h - c) / s]; }
  s = Math.sqrt(1 + j - a - e) * 2;
  return [(h + c) / s, (i + g) / s, s / 4, (b - d) / s];
}
// A tile lying on a sphere, facing outward in direction d.
const outward = (d) => { const l = Math.hypot(d[0], d[2]) || 1; return basis([d[2] / l, 0, -d[0] / l], d); };
const spiral = (i, n) => { const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, s = Math.sqrt(1 - y * y); return [Math.cos(a) * s, y, Math.sin(a) * s]; };

function shape(n, opts) {
  const f = { p: new Float32Array(n * 3), q: new Float32Array(n * 4), s: new Float32Array(n * 2), c: new Float32Array(n * 3), w: 10, h: 6, pitch: 0, yaw: 0, spin: 0, push: 0, ...opts };
  for (let i = 0; i < n; i++) f.q[i * 4 + 3] = 1;
  f.set = (i, pos, len, girth, color, quat) => {
    f.p.set(pos, i * 3); f.q.set(quat, i * 4); f.s[i * 2] = len; f.s[i * 2 + 1] = girth; f.c.set(color, i * 3);
  };
  return f;
}

// An eye: fibres of an iris on the front of a ball. The scene turns it toward the cursor.
function eye(n) {
  const r = random(7), f = shape(n, { w: 7.9, h: 7.9, look: true }), R = 3.5, iris = Math.floor(n * 0.64), glint = 16, spokes = 120, pupil = [];
  for (let k = 0; k < 169; k++) { const x = ((k % 13) - 6) * 0.15, y = (((k / 13) | 0) - 6) * 0.15; if (Math.hypot(x, y) < 0.92) pupil.push([x, y, 2.95]); }
  const white = n - glint - pupil.length;
  const stops = [[0, rgb('#ffd2bf')], [0.12, rgb(HOT)], [0.3, rgb(SIGNAL)], [0.6, rgb(COBALT)], [0.84, rgb(COBALT)], [0.95, rgb(NIGHT)], [1, rgb(NIGHT)]];
  const fibre = Array.from({ length: spokes }, () => [r.around() * 0.09, 0.8 + r() * 0.5, r.around() * 0.012]);
  for (let i = 0; i < iris; i++) {
    const k = i % spokes, [shift, light, bend] = fibre[k], t = Math.min(1, (Math.floor(i / spokes) + 0.25 + r() * 0.5) / (iris / spokes));
    const a = (k / spokes) * TAU + bend * (1 + t * 3), th = 0.27 + t * 0.55, s = Math.sin(th), c = Math.cos(th), dish = R - 0.34 * (1 - t) ** 0.7;
    const d = [Math.cos(a) * s, Math.sin(a) * s, c], size = 0.5 * R * s * (TAU / spokes);
    f.set(i, d.map((v) => v * dish), 0.05 + r() * 0.03, Math.min(0.075, size * 0.92), blend(stops, t + shift * Math.sin(t * Math.PI)).map((v) => v * light * 1.25), basis([Math.cos(a) * c, Math.sin(a) * c, -s], d));
  }
  for (let i = iris; i < white; i++) { // the white of the eye, as an open lattice
    const v = spiral(i - iris, white - iris), y = 0.672 - ((1 - v[1]) / 2) * 1.672, s = Math.sqrt(1 - y * y), a = (i - iris) * 2.39996, d = [Math.cos(a) * s, Math.sin(a) * s, y];
    f.set(i, d.map((q) => q * R), 0.042, 0.042, mix(ice[(r() * 6) | 0], BLACK, 0.3), outward(d));
  }
  pupil.forEach((q, k) => f.set(white + k, q, 0.074, 0.074, [0.002, 0.003, 0.012], FLAT));
  for (let i = 0; i < glint; i++) { // a window reflected on the lens
    const x = ((i % 4) - 1.5) * 0.14 - 0.72, y = (1.5 - ((i / 4) | 0)) * 0.14 + 0.78, z = Math.sqrt(R * R - x * x - y * y);
    f.set(n - glint + i, [x, y, z + 0.1], 0.056, 0.03, [2.2, 2.3, 2.4], outward([x / R, y / R, z / R]));
  }
  return f;
}

// The portrait as an image really is: a grid of pixels. Brighter ones stand further out.
async function portrait(n) {
  const img = new Image();
  img.src = 'assets/portrait-grid.png';
  await img.decode();
  const rows = Math.floor(Math.sqrt(n * 1.25)), cols = Math.floor(n / rows), cell = 4 / cols;
  const ctx = Object.assign(document.createElement('canvas'), { width: cols, height: rows }).getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, cols, rows);
  const px = ctx.getImageData(0, 0, cols, rows).data, f = shape(n, { w: 4, h: 5, push: 0.35 });
  for (let i = 0; i < cols * rows; i++) {
    const o = i * 4, rgbs = [px[o], px[o + 1], px[o + 2]], light = (rgbs[0] * 0.299 + rgbs[1] * 0.587 + rgbs[2] * 0.114) / 255, size = px[o + 3] >= 128 ? cell * 0.46 : 0;
    f.set(i, [((i % cols) + 0.5) * cell - 2, 2.5 - ((((i / cols) | 0) + 0.5) / rows) * 5, light * 0.4], size, size, rgbs.map((v) => linear(v / 255) * 1.6 + 0.014), FLAT);
  }
  return f;
}

// Krishi Mitra: one real tree from the trained random forest. Splits are branches, predictions are tips.
const CROPS = { apple: '#c8453a', banana: '#f2d24b', blackgram: '#6f6660', chickpea: '#dcb377', coconut: '#a8714a', coffee: '#8f5636', cotton: '#f4f1ea', grapes: '#7a5fb0', jute: '#a88d4e', kidneybeans: '#a63a35', lentil: '#d9743a', maize: '#f4bd37', mango: '#f29b38', mothbeans: '#b08a55', mungbean: '#7f9b45', muskmelon: '#e9b36c', orange: '#ef7f2d', papaya: '#ee8a55', pigeonpeas: '#c9a05c', pomegranate: '#d0385a', rice: '#efe6cf', watermelon: '#4f9f5a' };
async function tree(n) {
  const nodes = await json('assets/lab/forest-tree.json'), f = shape(n, { w: 9.6, h: 7.4, pitch: 0.2, spin: 0.07 }), tips = nodes.filter((d) => d.length === 2).length, info = [], at = [];
  let tip = 0, deepest = 0;
  const angle = (k, depth) => { // a node sits midway between its children
    const d = nodes[k]; deepest = Math.max(deepest, depth);
    const a = d.length === 2 ? (tip++ / tips) * TAU * 0.96 : (angle(d[2], depth + 1) + angle(d[3], depth + 1)) / 2;
    at[k] = { a, depth }; return a;
  };
  angle(0, 0);
  for (const p of at) { const t = p.depth / deepest, rad = 3.9 * t ** 0.75; p.pos = [Math.cos(p.a) * rad, -3 + t ** 0.85 * 5.8, Math.sin(p.a) * rad]; }
  const edges = nodes.flatMap((d, k) => d.slice(2).map((to) => ({ k, to, len: Math.hypot(...at[k].pos.map((v, i) => v - at[to].pos[i])) })));
  const each = 26, bark = n - tips * each, total = edges.reduce((s, e) => s + e.len, 0), low = rgb('#3d5fd0'), high = rgb('#dfe9ff');
  let i = 0, run = 0;
  for (const e of edges) {
    const a = at[e.k].pos, b = at[e.to].pos, end = Math.round(((run += e.len) / total) * bark), count = end - i, girth = 0.022 + 0.075 * Math.sqrt(nodes[e.to][1] / nodes[0][1]);
    for (let k = 0; i < end; k++, i++) {
      const t = (k + 0.5) / count, sag = Math.sin(t * Math.PI) * 0.12 * e.len;
      f.set(i, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag, a[2] + (b[2] - a[2]) * t], (e.len / count) * 0.44, girth, mix(low, high, (a[1] + (b[1] - a[1]) * t + 3) / 6), along(b[0] - a[0], b[1] - a[1] - Math.cos(t * Math.PI) * Math.PI * 0.12 * e.len, b[2] - a[2]));
      info[i] = `${nodes[e.k][0]}? ${nodes[e.k][2] === e.to ? 'yes' : 'no'}`;
    }
  }
  nodes.forEach((d, k) => {
    if (d.length > 2) return;
    const c = rgb(CROPS[d[0]] || HOT), rad = 0.1 + Math.sqrt(d[1]) * 0.03;
    for (let m = 0; m < each && i < n; m++, i++) { const v = spiral(m, each); f.set(i, at[k].pos.map((q, x) => q + v[x] * rad), rad * 0.3, rad * 0.3, c, outward(v)); info[i] = `${d[0]}, from ${d[1]} training samples`; }
  });
  f.label = (k) => info[k] ?? null;
  return f;
}

// Store sales: one bar per product family and day, from the model's held-out predictions for store 44.
async function terrain(n) {
  const d = await json('assets/lab/sales-terrain.json'), fams = d.families.length, step = Math.ceil((fams * d.days) / n), days = Math.floor((d.days - 1) / step) + 1;
  const f = shape(n, { w: 12.3, h: 8.8, pitch: 0.42, yaw: -0.62 }), top = Math.sqrt(Math.max(...d.predicted));
  const stops = [[0, rgb('#22388f')], [0.35, rgb(COBALT)], [0.75, rgb('#bcd0ff')], [1, rgb('#ffffff')]], miss = rgb(HOT);
  for (let i = 0; i < fams * days; i++) {
    const fam = (i / days) | 0, day = (i % days) * step, k = fam * d.days + day;
    const t = Math.sqrt(d.predicted[k]) / top, tall = 0.05 + t * 3.4; // square root, so small families stay visible
    const off = Math.min(1, Math.max(0, Math.abs(Math.log1p(d.predicted[k]) - Math.log1p(d.actual[k])) - 0.25) / 0.6);
    f.set(i, [(day / (d.days - 1) - 0.5) * 10, tall / 2 - 1.3, (fam / (fams - 1) - 0.5) * 6.2], tall / 2, 0.033 * Math.sqrt(step), mix(blend(stops, t), miss, off), UP);
  }
  f.label = (i) => {
    if (i >= fams * days) return null;
    const fam = (i / days) | 0, day = (i % days) * step, k = fam * d.days + day;
    const date = new Date(Date.parse(d.start) + day * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    return `${d.families[fam].toLowerCase()}, ${date}: predicted ${d.predicted[k].toLocaleString('en-US')}, sold ${d.actual[k].toLocaleString('en-US')}`;
  };
  return f;
}

// Netflix analysis: title counts per genre, from the cleaned dataset in the notebook.
const GENRES = { Action: 857, Comedy: 692, Drama: 663, Adventure: 641, Thriller: 603, Animation: 544, Family: 488, Fantasy: 474, 'Science fiction': 410, Horror: 392, Crime: 265, Romance: 260, Mystery: 173, History: 59, War: 56, Music: 44, 'TV movie': 38, Documentary: 32, Western: 22 };
function genres(n) {
  const names = Object.keys(GENRES), total = Object.values(GENRES).reduce((a, b) => a + b), owner = [];
  const f = shape(n, { w: 11.5, h: 6.2, pitch: 0.3, yaw: 0.34 }), layer = 4.3 / Math.ceil((GENRES.Action * n) / total / 16);
  const stops = [[0, rgb(HOT)], [0.16, rgb('#ffd2bf')], [0.4, rgb('#a9c3ff')], [1, rgb(COBALT)]];
  let i = 0;
  names.forEach((name, j) => { // a square tower for each genre, 4 × 4 pixels per floor
    const a = (j / 18 - 0.5) * 2.5, count = Math.max(1, Math.floor((GENRES[name] * n) / total)), c = Math.cos(a), s = Math.sin(a), quat = [0, -Math.sin(a / 2), 0, Math.cos(a / 2)];
    for (let k = 0; k < count && i < n; k++, i++) {
      const u = ((k % 4) - 1.5) * 0.112, w = (((k >> 2) % 4) - 1.5) * 0.112;
      f.set(i, [s * 5 + u * c - w * s, Math.floor(k / 16) * layer - 2.3, c * -3.4 + 1.6 + u * s + w * c], 0.049, 0.049, blend(stops, j / 18), quat);
      owner[i] = j;
    }
  });
  f.label = (k) => (owner[k] === undefined ? null : `${names[owner[k]]}: ${GENRES[names[owner[k]]]} titles`);
  return f;
}

// Foreign matter detector: every labelled object in the validation images, where it sat in its image. One sheet per class.
async function detections(n) {
  const classes = await json('assets/lab/detections.json'), colors = [COBALT, '#a884ff', HOT, '#ffc46b', '#f4f8ff', SIGNAL].map(rgb), info = [];
  const total = classes.reduce((s, c) => s + c.boxes.length / 4, 0), step = Math.ceil(total / (n * 0.9)) * 4; // phones have fewer pixels, so they get an even sample
  const edge = Math.floor((n - classes.reduce((s, c) => s + Math.ceil(c.boxes.length / step), 0)) / classes.length), facing = along(0, 0, 1);
  const f = shape(n, { w: 11.9, h: 7.8, pitch: 0.2, yaw: -0.72 }), W = 6.4, H = 4; // images are 1920 × 1200
  let i = 0;
  classes.forEach(({ name, map, boxes }, k) => {
    const z = (k - 2.5) * 1.75, count = boxes.length / 4, dim = mix(colors[k], BLACK, 0.45);
    for (let b = 0; b < boxes.length; b += step, i++) {
      const [x, y, w, h] = boxes.slice(b, b + 4).map((v) => v / 1000);
      f.set(i, [(x - 0.5) * W, (0.5 - y) * H, z], 0.03, Math.max(0.026, Math.sqrt(w * W * h * H) * 0.42), colors[k].map((v) => v * 1.7), facing); // facing away from the key light, so lifted
      info[i] = `${name}: one of ${count}, mAP ${map}`;
    }
    for (let e = 0; e < edge; e++, i++) { // the border of the image
      const d = ((e + 0.5) / edge) * 2 * (W + H), top = d < W || (d > W + H && d < 2 * W + H), s = d < W ? d : d < W + H ? d - W : d < 2 * W + H ? d - W - H : d - 2 * W - H, long = (W + H) / edge;
      f.set(i, top ? [s - W / 2, d < W ? H / 2 : -H / 2, z] : [d < W + H ? W / 2 : -W / 2, s - H / 2, z], long * 0.8, 0.012, dim, top ? FLAT : UP);
    }
  });
  f.label = (k) => info[k] ?? null;
  return f;
}

// Skills: arcs join the labels of the same family. The page turns this in step with the labels.
const FAMILY = { lang: '#dfe9ff', model: '#5f86ff', vision: SIGNAL, data: HOT, ship: '#ffc46b' };
function globe(n) {
  const f = shape(n, { w: 10, h: 10 }), skills = [...document.querySelectorAll('#sphere button')].map((b) => b.dataset.cat), spots = skills.map((_, i) => spiral(i, skills.length));
  const arcs = [], shell = Math.floor(n * 0.3);
  spots.forEach((a, i) => { if (skills[i + 1] === skills[i]) arcs.push({ a, b: spots[i + 1], w: Math.acos(a.reduce((s, v, k) => s + v * spots[i + 1][k], 0)), color: rgb(FAMILY[skills[i]] || ICE[0]) }); });
  const total = arcs.reduce((s, e) => s + e.w, 0);
  let i = 0, run = 0;
  for (const { a, b, w, color } of arcs) {
    const from = i, end = Math.round(((run += w) / total) * (n - shell));
    for (; i < end; i++) {
      const t = (i - from + 0.5) / (end - from), p = Math.sin((1 - t) * w) / Math.sin(w), q = Math.sin(t * w) / Math.sin(w), d = a.map((v, k) => v * p + b[k] * q), dir = a.map((v, k) => -v * Math.cos((1 - t) * w) + b[k] * Math.cos(t * w)), l = Math.hypot(...dir);
      f.set(i, d.map((v) => v * 3.9), 0.032, 0.024, color, basis(dir.map((v) => v / l), d));
    }
  }
  for (let k = 0; i < n; i++, k++) { const d = spiral(k, shell); f.set(i, d.map((v) => v * 3.86), 0.02, 0.02, mix(ice[4], BLACK, 0.55), outward(d)); }
  return f;
}

// Reading sections: dim pixels far behind the text that pass at different speeds as you scroll.
function rest(n) {
  const r = random(11), f = shape(n, { viewport: true, flow: new Float32Array(n) });
  for (let i = 0; i < n; i++) {
    const z = -2 - r() ** 0.7 * 15, half = (14 - z) * 0.3153 * 1.08, size = i % 5 < 2 ? 0.014 + r() ** 5 * 0.05 : 0; // most pixels rest, so text stays easy to read
    f.flow[i] = half * 2;
    f.set(i, [(r() - 0.5) * half * 4.6, (r() - 0.5) * half * 2, z], size, size, mix(r() < 0.04 ? rgb(HOT) : r() < 0.08 ? rgb(SIGNAL) : ice[(r() * 6) | 0], BLACK, 0.68), FLAT);
  }
  return f;
}

// Words as extruded pixel letters.
async function text(n, words) {
  const font = '800 100px "Mona Sans"';
  await document.fonts.load(font);
  const lines = words.toUpperCase().split(/\s+/).reduce((out, w) => {
    const last = out.at(-1);
    if (last && last.length + w.length < 11) out[out.length - 1] = `${last} ${w}`; else out.push(w);
    return out;
  }, []).slice(0, 3);
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.font = font;
  cv.width = Math.ceil(Math.max(...lines.map((l) => ctx.measureText(l).width))) + 20;
  cv.height = lines.length * 96 + 14;
  ctx.font = font; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  lines.forEach((l, i) => ctx.fillText(l, cv.width / 2, 86 + i * 96));
  const px = ctx.getImageData(0, 0, cv.width, cv.height).data;
  let spots, cell = 3;
  do { // the finest grid that leaves enough pixels for two layers
    spots = []; cell += 0.5;
    for (let y = cell / 2; y < cv.height; y += cell) for (let x = cell / 2; x < cv.width; x += cell) if (px[((y | 0) * cv.width + (x | 0)) * 4 + 3] > 128) spots.push([x, y]);
  } while (spots.length * 2 > n);
  const k = 10 / cv.width, f = shape(n, { w: 10, h: cv.height * k, yaw: -0.22, pitch: 0.08, push: 0.5 }), front = ['#ffffff', '#c9d8ff'].map((c) => rgb(c).map((v) => v * 2)), back = rgb(COBALT);
  for (let i = 0; i < Math.min(n, spots.length * 3); i++) {
    const [x, y] = spots[i % spots.length], layer = (i / spots.length) | 0;
    f.set(i, [(x - cv.width / 2) * k, (cv.height / 2 - y) * k, -layer * cell * k], cell * k * 0.45, cell * k * 0.45, layer ? back : mix(front[0], front[1], y / cv.height), FLAT);
  }
  return f;
}

const BUILD = { eye, portrait, tree, terrain, genres, detections, globe, rest };
const cache = new Map();
export function formation(name, n) {
  if (name.startsWith('text:')) return text(n, name.slice(5));
  if (!cache.has(name)) cache.set(name, Promise.resolve(BUILD[name](n)).catch((e) => { cache.delete(name); throw e; }));
  return cache.get(name);
}
export { random };
