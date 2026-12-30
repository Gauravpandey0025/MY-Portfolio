// The pixel field: one instanced mesh behind the whole page. Whichever [data-form] element is
// nearest the middle of the screen decides which shape the pixels build.
import {
  WebGLRenderer, Scene, PerspectiveCamera, InstancedMesh, InstancedBufferAttribute, BoxGeometry,
  MeshStandardMaterial, MeshBasicMaterial, Mesh, Group, DirectionalLight, HemisphereLight, PMREMGenerator,
  Color, Vector3, FogExp2, PCFShadowMap, ACESFilmicToneMapping, DynamicDrawUsage, BackSide, FrontSide,
} from './vendor/three.min.js';
import { formation, random } from './formations.js';

const SWEEP = 0.75; // seconds a scan takes to cross a shape
const DIST = 14, FOV = 35, HALF = Math.tan((FOV * Math.PI) / 360); // HALF × distance = half the visible height
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createField({ canvas, boxes, still }) {
  // failIfMajorPerformanceCaveat sends software-rendered devices to the image fallback.
  const force = new URLSearchParams(location.search).has('gl');
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !force });
  const small = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  const modest = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  const N = small ? 2200 : modest ? 3000 : 4480;

  renderer.debug.checkShaderErrors = false; // the check makes the page wait for the graphics driver
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  let ratio = Math.min(devicePixelRatio, small ? 1.75 : 1.5);

  const scene = new Scene(), camera = new PerspectiveCamera(FOV, 1, 0.1, 60), group = new Group();
  camera.position.z = DIST;
  scene.fog = new FogExp2(0x05070b, 0.036);
  scene.environment = studio(renderer);
  scene.environmentIntensity = 0.75;
  scene.add(group, new HemisphereLight(0xbcd0ff, 0x0a0f2a, 0.5));
  const key = new DirectionalLight(0xf3f6ff, 3.1);
  key.position.set(5, 9, 6);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -9.5, right: 9.5, top: 9.5, bottom: -9.5, near: 0.5, far: 32 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.012;
  const rim = new DirectionalLight(0x5f8cff, 2.6);
  rim.position.set(-7, 2, -6);
  scene.add(key, rim);

  const mesh = new InstancedMesh(pixel(), new MeshStandardMaterial({ roughness: 0.32, metalness: 0.15 }), N);
  mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(N * 3).fill(0.5), 3);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.instanceColor.setUsage(DynamicDrawUsage);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);

  // Live state. Pixels start as a flat grid, the way an image starts, and ease toward the current shape.
  const r = random(1), P = new Float32Array(N * 3), Q = new Float32Array(N * 4), S = new Float32Array(N * 2).fill(0.02), C = mesh.instanceColor.array, M = mesh.instanceMatrix.array;
  const rate = new Float32Array(N), delay = new Float32Array(N), lit = new Uint8Array(N), cols = Math.ceil(Math.sqrt(N * 1.9));
  for (let i = 0; i < N; i++) {
    P.set([((i % cols) / cols - 0.5) * 22, (((i / cols) | 0) / (N / cols) - 0.5) * 11.5, -1], i * 3);
    Q[i * 4 + 3] = 1;
    rate[i] = 4.5 + r() * 3.5;
    C.set([0.06, 0.12, 0.4], i * 3);
    M[i * 16 + 15] = 1;
  }

  let form = null, wanted = '', override = '', stage = null, age = 0, blink = 1, blend = 1, time = 0, dirty = true, W = 1, H = 1;
  const pose = { x: 0, y: 0, z: 0, k: 1, pitch: 0.4, yaw: 0, roll: 0 }, from = { ...pose };
  const orbit = { yaw: 0, pitch: 0, vy: 0, drag: null }, pointer = { x: 0, y: 0, on: false, force: 0, sx: 0, sy: 0, at: -9 }, gaze = { x: 0, y: 0 };
  let spin = 0, frames = 0, slow = 0, tier = 0;
  const stages = [...document.querySelectorAll('[data-form]')];

  function resize() {
    W = innerWidth; H = innerHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    dirty = true;
  }

  function chooseStage() {
    let best = null, score = Infinity;
    for (const el of stages) {
      const b = el.getBoundingClientRect();
      if (!b.height) continue;
      const gap = b.top > H / 2 ? b.top - H / 2 : b.bottom < H / 2 ? H / 2 - b.bottom : 0;
      const d = gap * 10 + Math.abs(b.top + b.height / 2 - H / 2) * 0.01;
      if (d < score) { score = d; best = el; }
    }
    stage = best;
    const name = override || best?.dataset.form;
    if (!name || name === wanted) return;
    wanted = name;
    formation(name, N).then((f) => {
      if (wanted !== name) return;
      Object.assign(from, pose);
      blend = form ? 0 : 1; form = f; age = 0; dirty = true;
      const c = Math.cos(f.yaw), z = Math.sin(f.yaw);
      for (let i = 0; i < N; i++) { lit[i] = 0; delay[i] = f.viewport ? r() * SWEEP : clamp((f.p[i * 3] * c + f.p[i * 3 + 2] * z) / f.w + 0.5, 0, 1) * SWEEP + r() * 0.08; }
      orbit.yaw = orbit.pitch = orbit.vy = 0;
      canvas.dataset.shape = name;
    }).catch((e) => console.warn(`Shape “${name}” did not load`, e)); // the previous shape stays in place
  }

  function aim(dt) {
    const t = { x: 0, y: 0, z: 0, k: 1, pitch: form.pitch, yaw: form.yaw, roll: form.roll || 0 };
    const b = stage.getBoundingClientRect(), unit = (2 * HALF * DIST) / H; // world units per CSS pixel at z = 0
    if (override) {
      t.k = Math.min((W * unit * 0.86) / form.w, (H * unit * 0.6) / form.h);
    } else if (!form.viewport) {
      t.x = (b.left + b.width / 2 - W / 2) * unit;
      t.y = (H / 2 - b.top - b.height / 2) * unit;
      t.k = Math.min((b.width * unit) / form.w, (b.height * unit) / form.h);
      const tilt = stage.dataset.tilt?.split(',');
      if (tilt) { t.yaw += +tilt[0]; t.pitch += +tilt[1]; }
    }
    blend = Math.min(1, blend + dt / 1.1);
    const e = 1 - (1 - blend) ** 4;
    for (const k in pose) pose[k] = lerp(from[k], t[k], e);
    if (form.look) { // follow the cursor, or glance around when there is none
      const idle = time - pointer.at > 4, n = Math.floor(time / 2.4), x = idle ? Math.sin(n * 12.9898) * 0.32 : (pointer.x - b.left - b.width / 2) / W, y = idle ? Math.sin(n * 78.233) * 0.2 : (pointer.y - b.top - b.height / 2) / H, ease = still() ? 1 : 1 - Math.exp(-dt * 6);
      gaze.x = lerp(gaze.x, still() ? 0 : clamp(x * 1.5, -0.75, 0.75), ease); gaze.y = lerp(gaze.y, still() ? 0 : clamp(y * 1.1, -0.55, 0.55), ease);
      blink = Math.min(1, blink + dt / 0.32);
    }
    if (!orbit.drag) { orbit.yaw += orbit.vy * dt; orbit.vy *= Math.exp(-dt * 2.2); }
    if (form.spin) spin += form.spin * dt;
    group.position.set(pose.x, pose.y, pose.z);
    const look = form.look ? 1 : 0;
    group.scale.set(pose.k, pose.k * (look ? 1 - 0.94 * Math.sin(blink * Math.PI) : 1), pose.k);
    group.rotation.set(pose.pitch + orbit.pitch + gaze.y * look, pose.yaw + orbit.yaw + (form.spin ? spin : 0) + gaze.x * look, pose.roll);
    camera.position.x = lerp(camera.position.x, pointer.sx * 0.35, 1 - Math.exp(-dt * 3));
    camera.position.y = lerp(camera.position.y, -pointer.sy * 0.22, 1 - Math.exp(-dt * 3));
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    group.updateMatrixWorld();
  }

  const ray = new Vector3(), eye = new Vector3();
  function move(dt, snap) {
    const { p, q, s, c, push, flow } = form, reach = push ? 1.15 / pose.k : 0, slide = scrollY * ((2 * HALF * DIST) / H) * 0.32;
    pointer.force = lerp(pointer.force, pointer.on && push && !snap ? push : 0, 1 - Math.exp(-dt * 6));
    const pushing = pointer.force > 0.01;
    if (pushing) {
      ray.set((pointer.x / W) * 2 - 1, 1 - (pointer.y / H) * 2, 0.5).unproject(camera);
      eye.copy(camera.position); group.worldToLocal(eye); group.worldToLocal(ray); ray.sub(eye).normalize();
    }
    for (let i = 0; i < N; i++) {
      const i3 = i * 3, i4 = i * 4, i2 = i * 2, m = i * 16;
      let a = 1, ax = 1, az = 1, flash = 0;
      if (!snap) {
        if (age < delay[i]) a = ax = az = 0; // the scan has not reached this pixel yet
        else {
          if (!lit[i]) { lit[i] = 1; C[i3] = 0.25; C[i3 + 1] = 1.2; C[i3 + 2] = 1; }
          a = 1 - Math.exp(-rate[i] * dt); ax = 1 - Math.exp(-rate[i] * 1.7 * dt); az = 1 - Math.exp(-rate[i] * 0.75 * dt); // across, then up, then into depth
          flash = Math.max(0, 1 - (age - delay[i]) * 4) * 0.7;
        }
      }
      let ty = p[i3 + 1];
      if (flow) { // wrap around the screen as the page scrolls
        const span = flow[i];
        ty = ((((ty + slide * (DIST / (DIST - p[i3 + 2]))) / span + 0.5) % 1 + 1) % 1 - 0.5) * span;
        if (Math.abs(ty - P[i3 + 1]) > span * 0.6) P[i3 + 1] = ty;
      }
      P[i3] += (p[i3] - P[i3]) * ax; P[i3 + 1] += (ty - P[i3 + 1]) * a; P[i3 + 2] += (p[i3 + 2] - P[i3 + 2]) * az;
      C[i3] += (c[i3] - C[i3]) * a; C[i3 + 1] += (c[i3 + 1] - C[i3 + 1]) * a; C[i3 + 2] += (c[i3 + 2] - C[i3 + 2]) * a;
      S[i2] += (s[i2] - S[i2]) * a; S[i2 + 1] += (s[i2 + 1] - S[i2 + 1]) * a;
      const flip = Q[i4] * q[i4] + Q[i4 + 1] * q[i4 + 1] + Q[i4 + 2] * q[i4 + 2] + Q[i4 + 3] * q[i4 + 3] < 0 ? -1 : 1;
      let qx = Q[i4] + (q[i4] * flip - Q[i4]) * a, qy = Q[i4 + 1] + (q[i4 + 1] * flip - Q[i4 + 1]) * a, qz = Q[i4 + 2] + (q[i4 + 2] * flip - Q[i4 + 2]) * a, qw = Q[i4 + 3] + (q[i4 + 3] * flip - Q[i4 + 3]) * a;
      const l = 1 / Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw);
      Q[i4] = qx *= l; Q[i4 + 1] = qy *= l; Q[i4 + 2] = qz *= l; Q[i4 + 3] = qw *= l;

      let x = P[i3], y = P[i3 + 1], z = P[i3 + 2];
      if (pushing) {
        const vx = x - eye.x, vy = y - eye.y, vz = z - eye.z, d = vx * ray.x + vy * ray.y + vz * ray.z;
        const ox = vx - ray.x * d, oy = vy - ray.y * d, oz = vz - ray.z * d, o2 = ox * ox + oy * oy + oz * oz;
        if (o2 < reach * reach && o2 > 1e-8) { const o = Math.sqrt(o2), f = ((1 - o / reach) ** 2 * pointer.force * 0.55) / (o * pose.k); x += ox * f; y += oy * f; z += oz * f; }
      }
      const sx = S[i2] * (1 + flash), sy = S[i2 + 1] * (1 + flash);
      const xx = qx * qx, yy = qy * qy, zz = qz * qz, xy = qx * qy, xz = qx * qz, yz = qy * qz, wx = qw * qx, wy = qw * qy, wz = qw * qz;
      M[m] = (1 - 2 * (yy + zz)) * sx; M[m + 1] = 2 * (xy + wz) * sx; M[m + 2] = 2 * (xz - wy) * sx;
      M[m + 4] = 2 * (xy - wz) * sy; M[m + 5] = (1 - 2 * (xx + zz)) * sy; M[m + 6] = 2 * (yz + wx) * sy;
      M[m + 8] = 2 * (xz + wy) * sy; M[m + 9] = 2 * (yz - wx) * sy; M[m + 10] = (1 - 2 * (xx + yy)) * sy;
      M[m + 12] = x; M[m + 13] = y; M[m + 14] = z;
    }
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  }

  // The label box: on the opening eye it marks the visitor's cursor, elsewhere it reads the pixel under it.
  const box = document.createElement('div'), tag = document.createElement('span'), beam = document.createElement('div');
  box.className = 'box'; box.hidden = true; box.append(tag); beam.className = 'beam'; beam.hidden = true; boxes.append(box, beam);
  const v = new Vector3(), view = new Vector3();
  function place(x, y, hw, hh, label) {
    box.hidden = false;
    box.style.cssText = `transform:translate(${(x - hw).toFixed(1)}px,${(y - hh).toFixed(1)}px);width:${(hw * 2).toFixed(1)}px;height:${(hh * 2).toFixed(1)}px`;
    box.classList.toggle('left', x > W - 320);
    tag.textContent = label;
  }
  function detect() {
    box.hidden = true;
    if (!pointer.on || override || age < SWEEP + 0.4) return;
    if (form.look) { if (pointer.y < stage.getBoundingClientRect().bottom) place(pointer.x, pointer.y, 34, 34, `visitor at ${Math.round(pointer.x)}, ${Math.round(pointer.y)}`); return; }
    if (!form.label) return;
    const e = group.matrixWorld.elements, f = H / (2 * HALF);
    let best = null, score = Infinity;
    for (let i = 0; i < N; i++) {
      if (S[i * 2] < 0.004) continue;
      const m = i * 16, x = M[m + 12], y = M[m + 13], z = M[m + 14];
      view.set(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]).applyMatrix4(camera.matrixWorldInverse);
      if (view.z > -1) continue;
      const px = f / -view.z, sx = W / 2 + view.x * px, sy = H / 2 - view.y * px, d = Math.hypot(sx - pointer.x, sy - pointer.y);
      if (d < 34 && d - view.z * 7 < score) { score = d - view.z * 7; best = { i, sx, sy, px }; }
    }
    const label = best && form.label(best.i);
    if (!label) return;
    // Half extents of the turned pixel along the screen axes.
    const axis = [0, 4, 8].map((o) => { const m = best.i * 16 + o; v.set(M[m], M[m + 1], M[m + 2]); const l = v.length(); return v.transformDirection(group.matrixWorld).transformDirection(camera.matrixWorldInverse).clone().multiplyScalar(l * pose.k * best.px); });
    place(best.sx, best.sy, axis.reduce((s, a) => s + Math.abs(a.x), 5), axis.reduce((s, a) => s + Math.abs(a.y), 5), label);
  }

  // The visible edge of a scan.
  function scan(frozen) {
    beam.hidden = frozen || form.viewport || override || age > SWEEP;
    if (beam.hidden) return;
    const b = stage.getBoundingClientRect();
    beam.style.cssText = `transform:translate(${(b.left + b.width * (age / SWEEP)).toFixed(1)}px,${b.top.toFixed(1)}px);height:${b.height.toFixed(1)}px`;
  }

  // Step quality down if the device cannot hold a steady frame rate.
  function watch(ms) {
    if (ms > 200 || time < 4) return;
    frames++; if (ms > 26) slow++;
    if (frames < 90) return;
    if (slow > 45 && tier < 3) {
      tier++;
      if (tier === 1) { ratio = 1; resize(); }
      if (tier === 2) { key.castShadow = false; }
      if (tier === 3) { ratio = 0.75; resize(); }
      canvas.dataset.tier = tier;
    }
    frames = slow = 0;
  }

  let last = performance.now(), scroll = -1, first = true, front = false, compiled = false, onReady = () => {};
  function frame(now) {
    requestAnimationFrame(frame);
    const ms = now - last, dt = Math.min(ms / 1000, 0.05);
    last = now;
    chooseStage();
    if (!form || !compiled) return;
    const frozen = still();
    if (frozen && !dirty && scroll === scrollY && blend === 1) return;
    scroll = scrollY; dirty = false;
    if (frozen) { age = 9; blend = 1; blink = 1; } else { time += dt; age += dt; }
    if (front !== !!override) canvas.classList.toggle('front', front = !front); // spelled words sit in front of the page
    aim(dt);
    move(dt, frozen);
    detect();
    scan(frozen);
    renderer.render(scene, camera);
    if (!frozen) watch(ms);
    if (first) { first = false; onReady(); }
  }

  addEventListener('resize', resize);
  addEventListener('pointermove', (e) => {
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.at = time;
    pointer.sx = (e.clientX / W) * 2 - 1; pointer.sy = (e.clientY / H) * 2 - 1;
    pointer.on = e.pointerType === 'mouse' && !e.target.closest?.('a, button, input, select, textarea, dialog, .glass');
    if (orbit.drag) {
      const dx = e.clientX - orbit.drag.x, dy = e.clientY - orbit.drag.y;
      orbit.yaw += dx * 0.006; orbit.vy = dx * 0.25; orbit.pitch = clamp(orbit.pitch + dy * 0.003, -0.5, 0.7);
      orbit.drag = { x: e.clientX, y: e.clientY };
    }
    dirty = true;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pointer.on = false; dirty = true; });
  addEventListener('pointerdown', (e) => {
    if (!e.target.closest?.('[data-orbit]')) return;
    orbit.drag = { x: e.clientX, y: e.clientY };
    if (e.pointerType !== 'mouse') { pointer.x = e.clientX; pointer.y = e.clientY; pointer.on = true; dirty = true; }
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { orbit.drag = null; });

  resize();
  requestAnimationFrame(frame);
  // Shader compilation is the slow part, so do it without blocking the page.
  renderer.compileAsync(scene, camera).then(() => { compiled = true; });
  return {
    ready: new Promise((res) => { onReady = res; }),
    show: (name) => { override = name || ''; dirty = true; },
    blink: () => { blink = 0; },
    count: N,
    snapshot: (w, h, type, quality) => { // used once to make the fallback images
      camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setPixelRatio(1); renderer.setSize(w, h, false);
      renderer.render(scene, camera);
      const url = canvas.toDataURL(type, quality);
      resize();
      return url;
    },
  };
}

// A pixel: a cube with softly rounded edges.
function pixel() {
  const g = new BoxGeometry(2, 2, 2, 3, 3, 3), p = g.attributes.position, m = g.attributes.normal, round = 0.24, v = new Vector3(), n = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const core = [v.x, v.y, v.z].map((c) => Math.sign(c) * (1 - round)); // move the inner cuts out to where the rounding starts
    n.set(...[v.x, v.y, v.z].map((c, k) => (Math.abs(c) > 0.9 ? c - core[k] : 0))).normalize();
    p.setXYZ(i, core[0] + n.x * round, core[1] + n.y * round, core[2] + n.z * round);
    m.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}

// Softboxes in a dark room, baked to an environment map: the product-photography look.
function studio(renderer) {
  const room = new Scene(), box = new BoxGeometry();
  const add = (color, k, pos, size, side = FrontSide) => {
    const m = new Mesh(box, new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k), side }));
    m.position.set(...pos); m.scale.set(...size); room.add(m);
  };
  add('#070b18', 1, [0, 0, 0], [30, 30, 30], BackSide);
  add('#eef3ff', 13, [4, 12, 2], [12, 0.2, 7]);
  add('#4f7dff', 12, [-13, 2, -3], [0.2, 9, 6]);
  add('#ff8f70', 5, [12, -1, 6], [0.2, 5, 9]);
  const pmrem = new PMREMGenerator(renderer), map = pmrem.fromScene(room, 0.05).texture;
  pmrem.dispose();
  return map;
}
