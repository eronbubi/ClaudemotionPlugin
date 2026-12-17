/* Claudemotion science kit: the "Super Science" look on a canvas.
 *
 * Pure black, everything glows white; color only carries meaning: yellow and lavender for spin up
 * and down, cyan for +1 and positive weights, red for -1 and negative weights, orange for the one
 * hand-drawn figure. Thin lines, dashed field lines, rings for nodes, a pixel font for values,
 * bold white labels with a dark outline. Simple ideas are drawn as complex systems.
 *
 *   const P = CM.science.player(plan, canvas)   plan: see templates/science.html
 *   P.draw(t)                                   one frame at video second t (pure)
 *   CM.science.scenes                           the scene library (name -> draw(F))
 *   CM.science.ready()                          loads the fonts
 *
 * A scene draws in units: 1000 units are the shorter side of the frame, (0, 0) is the center,
 * F.hw and F.hh are half the visible width and height in units. F.t is the shot time in seconds,
 * F.d the shot length, F.k the video time, F.a the shot's args, F.pulse 0..1 on every beat.
 */
(function () {
  'use strict';
  const CM = (window.CM = window.CM || {});
  const SC = (CM.science = {});
  const C = (SC.C = { bg: '#000000', ink: '#FFFFFF', mut: '#8C929C', dim: '#3A3F47', up: '#F2E27E', down: '#9BA3FF', pos: '#4FD8EE', neg: '#FF5F57', warm: '#FF9A3C', nuc: '#B46BE0' });
  const LABEL = '"Geist"', PIX = '"Silkscreen"';
  SC.fontHref = 'https://fonts.googleapis.com/css2?family=Geist:wght@500;700;800&family=Silkscreen&display=block';

  /* ---------- math ---------- */
  const c01 = v => Math.max(0, Math.min(1, v));
  const io = v => { v = c01(v); return v * v * (3 - 2 * v); };
  const ioq = v => { v = c01(v); return v * v * v * (v * (v * 6 - 15) + 10); };
  const oute = v => (v <= 0 ? 0 : v >= 1 ? 1 : 1 - Math.pow(2, -10 * v));
  const mix = (a, b, e) => a + (b - a) * e;
  const rand = (i, s = 0) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
  const hit = (x, d = 0.25) => (x < 0 ? 0 : Math.exp(-x / d));
  Object.assign(SC, { c01, io, ioq, oute, mix, rand, hit });
  /* smooth value noise in 3D, about -1..1 */
  function vn(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
    const s = v => v * v * (3 - 2 * v), u = s(xf), v = s(yf), w = s(zf);
    const h = (a, b, c) => rand(a * 57.1 + b * 13.7 + c * 91.3, 7) * 2 - 1;
    const l = (c) => mix(mix(h(xi, yi, c), h(xi + 1, yi, c), u), mix(h(xi, yi + 1, c), h(xi + 1, yi + 1, c), u), v);
    return mix(l(zi), l(zi + 1), w);
  }
  SC.noise = (x, y, z) => vn(x, y, z) * 0.62 + vn(x * 2.1 + 5, y * 2.1 + 3, z * 1.3) * 0.28 + vn(x * 4.3 + 9, y * 4.3 + 1, z * 1.7) * 0.1;

  /* ---------- drawing helpers (in the current transform) ---------- */
  const sprites = {};
  function sprite(col) {
    if (sprites[col]) return sprites[col];
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const q = c.getContext('2d'), n = parseInt(col.slice(1), 16), rgb = `${n >> 16},${(n >> 8) & 255},${n & 255}`;
    const r = q.createRadialGradient(128, 128, 0, 128, 128, 128);
    r.addColorStop(0, `rgba(${rgb},1)`); r.addColorStop(0.15, `rgba(${rgb},0.55)`); r.addColorStop(0.4, `rgba(${rgb},0.16)`); r.addColorStop(1, `rgba(${rgb},0)`);
    q.fillStyle = r; q.fillRect(0, 0, 256, 256); return (sprites[col] = c);
  }
  function glow(g, x, y, r, col = C.ink, a = 1) {
    if (a <= 0.004 || r <= 0) return; const a0 = g.globalAlpha, op = g.globalCompositeOperation;
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = a0 * Math.min(1, a); g.drawImage(sprite(col), x - r, y - r, r * 2, r * 2); g.globalAlpha = a0; g.globalCompositeOperation = op;
  }
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  function line(g, x1, y1, x2, y2, col, w, a = 1, gl = 0) {
    if (a <= 0.004) return;
    if (gl) { g.strokeStyle = rgba(col, 0.16 * a * gl); g.lineWidth = w * 5; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
    g.strokeStyle = rgba(col, a); g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  }
  function ring(g, x, y, r, col = C.ink, w = 5, a = 1, fill = 0) {
    if (a <= 0.004) return; glow(g, x, y, r * 3.2, col, 0.3 * a + 0.5 * a * fill);
    if (fill > 0) { g.fillStyle = rgba(col, a * fill); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.fillStyle = rgba('#000000', a * (1 - fill) * 0.85); if (fill < 1) { g.beginPath(); g.arc(x, y, r - w / 2, 0, 7); g.fill(); }
    g.strokeStyle = rgba(col, a); g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
  }
  function dot(g, x, y, r, col = C.ink, a = 1) { if (a <= 0.004) return; g.fillStyle = rgba(col, a); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  /* a thick block arrow (spin, field direction), base at (x, y), pointing at angle ang */
  function arrow(g, x, y, len, ang, col, w = 34, a = 1) {
    if (a <= 0.004) return; g.save(); g.translate(x, y); g.rotate(ang); g.globalAlpha *= a;
    glow(g, len * 0.5, 0, len * 0.9, col, 0.5);
    g.fillStyle = col; g.beginPath(); g.moveTo(0, -w / 4); g.lineTo(len - w * 0.95, -w / 4); g.lineTo(len - w * 0.95, -w / 2 - w * 0.1); g.lineTo(len, 0); g.lineTo(len - w * 0.95, w / 2 + w * 0.1); g.lineTo(len - w * 0.95, w / 4); g.lineTo(0, w / 4); g.closePath(); g.fill();
    g.restore();
  }
  function pixel(g, s, x, y, size, col = C.ink, al = 'center', a = 1) {
    if (a <= 0.004) return; g.font = `400 ${size}px ${PIX}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillStyle = rgba(col, a); g.fillText(s, x, y);
  }
  function label(g, s, x, y, size, a = 1, col = C.ink) {
    if (a <= 0.004 || !s) return; g.font = `800 ${size}px ${LABEL}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = `rgba(0,0,0,${0.55 * a})`; g.lineWidth = size * 0.32; g.strokeText(s, x, y);
    g.strokeStyle = `rgba(0,0,0,${0.9 * a})`; g.lineWidth = size * 0.14; g.strokeText(s, x, y); g.fillStyle = rgba(col, a); g.fillText(s, x, y);
  }
  /* a field line of a dipole: r = L sin^2(th), drawn on both sides of the axis */
  function dipole(g, L, col, w, a, dash, off = 0, prog = 1, rot = 0) {
    if (a <= 0.004) return; g.save(); g.rotate(rot); g.strokeStyle = rgba(col, a); g.lineWidth = w; if (dash) { g.setLineDash(dash); g.lineDashOffset = off; }
    for (const sd of [-1, 1]) { g.beginPath(); const n = 90; for (let i = 0; i <= n * prog; i++) { const th = 0.12 + (Math.PI - 0.24) * i / n, r = L * Math.sin(th) ** 2; const px = sd * r * Math.sin(th), py = -r * Math.cos(th); i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }
    g.setLineDash([]); g.restore();
  }
  Object.assign(SC, { glow, line, ring, dot, arrow, pixel, label, dipole, rgba, sprite });

  /* ---------- building blocks for new scenes ----------
     Every video gets its own scenes, written for its topic in science/scenes.js and registered with
     CM.science.scene(name, draw, { box, spots }). These helpers keep them in the look. */
  /* a deterministic random generator: const R = SC.rng(seed); R() in [0, 1), R.range(a, b), R.pick(list) */
  SC.rng = seed => { let x = (Math.floor(seed * 9973) ^ 0x9E3779B9) >>> 0; const f = () => { x = (x + 0x6D2B79F5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.range = (a, b) => a + (b - a) * f(); f.pick = l => l[Math.floor(f() * l.length)]; f.sign = () => (f() < 0.5 ? -1 : 1); return f; };
  /* 3D: rotate a point around y (ry) then x (rx) and project it; returns [x, y, scale, depth] */
  SC.proj = (x, y, z, ry = 0, rx = 0, f = 1600) => {
    const cy = Math.cos(ry), sy = Math.sin(ry), x1 = x * cy + z * sy, z1 = -x * sy + z * cy, cx = Math.cos(rx), sx = Math.sin(rx), y2 = y * cx - z1 * sx, z2 = y * sx + z1 * cx, k = f / (f + z2);
    return [x1 * k, y2 * k, k, z2];
  };
  /* iron-filing look for any vector field fn(x, y) -> [vx, vy]: short dashes along the field,
     brighter where it is strong; align 0..1 turns them from random into the field */
  SC.filings = (g, F, fn, o = {}) => {
    const sp = o.spacing || 26, len = o.len || 13, col = o.col || C.ink, al = o.align ?? 1, R = SC.rng(o.seed || 1);
    for (let y = -Math.ceil(F.hh / sp) * sp; y <= F.hh; y += sp) for (let x = -Math.ceil(F.hw / sp) * sp; x <= F.hw; x += sp) {
      const jx = x + (R() - 0.5) * sp * 0.8, jy = y + (R() - 0.5) * sp * 0.8, [vx, vy] = fn(jx, jy), m = Math.hypot(vx, vy); if (!(m > 1e-9)) continue;
      const an = mix(R() * Math.PI * 2, Math.atan2(vy, vx), al), a = c01((o.gain || 1) * (Math.log10(m) + (o.floor ?? 6)) / 3) * (o.alpha ?? 0.85);
      if (a < 0.03) continue; const dx = Math.cos(an) * len / 2, dy = Math.sin(an) * len / 2; line(g, jx - dx, jy - dy, jx + dx, jy + dy, col, o.w || 2.4, a);
    }
  };
  /* a field line: follows fn from (x, y) for n steps of h; prog 0..1 draws it on */
  SC.streamline = (g, fn, x, y, o = {}) => {
    const n = o.n || 120, h = o.h || 8, pts = [[x, y]]; for (let i = 0; i < n; i++) { const [vx, vy] = fn(x, y), m = Math.hypot(vx, vy) || 1; x += vx / m * h * (o.dir || 1); y += vy / m * h * (o.dir || 1); pts.push([x, y]); }
    SC.trail(g, pts.slice(0, Math.max(2, Math.floor(pts.length * (o.prog ?? 1)))), o.col || C.ink, o.w || 2.5, o.alpha ?? 0.7, o.dash, o.off); return pts;
  };
  /* a polyline; fade: older points fainter */
  SC.trail = (g, pts, col, w = 3, a = 1, dash, off = 0, fade = false) => {
    if (pts.length < 2 || a <= 0.004) return; g.save(); g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'round'; if (dash) { g.setLineDash(dash); g.lineDashOffset = off; }
    if (!fade) { g.strokeStyle = rgba(col, a); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
    else for (let i = 1; i < pts.length; i++) { g.strokeStyle = rgba(col, a * i / pts.length); g.beginPath(); g.moveTo(...pts[i - 1]); g.lineTo(...pts[i]); g.stroke(); }
    g.restore();
  };
  /* a function plot fn(x) on [x0, x1] mapped to a w x h box at (cx, cy); prog draws it on; returns the head */
  SC.plot = (g, fn, o = {}) => {
    const { x0 = 0, x1 = 1, y0 = 0, y1 = 1, w = 700, h = 400, cx = 0, cy = 0, prog = 1, col = C.up, axes = true } = o, X = v => cx - w / 2 + (v - x0) / (x1 - x0) * w, Y = v => cy + h / 2 - (v - y0) / (y1 - y0) * h;
    if (axes) { line(g, cx - w / 2, cy + h / 2, cx + w / 2 + 20, cy + h / 2, C.mut, 2.5, 0.8); line(g, cx - w / 2, cy + h / 2, cx - w / 2, cy - h / 2 - 20, C.mut, 2.5, 0.8); }
    const pts = []; const n = 160; for (let i = 0; i <= n * c01(prog); i++) { const v = x0 + (x1 - x0) * i / n; pts.push([X(v), Y(fn(v))]); }
    SC.trail(g, pts, col, o.lw || 4, 1); const hd = pts[pts.length - 1]; if (hd && o.head !== false) { glow(g, hd[0], hd[1], 60, col, 0.9); dot(g, hd[0], hd[1], 8, C.ink); } return hd;
  };
  /* nodes [[x, y], ...] and edges [[i, j, weight], ...]: cyan for positive, red for negative weights; e builds it up */
  SC.graph = (g, nodes, edges, o = {}) => {
    const e = o.e ?? 1; for (const [i, j, w] of edges) { const p = nodes[i], q = nodes[j], sh = c01(e * 1.5 - (i + j) / (2 * nodes.length)); line(g, p[0], p[1], mix(p[0], q[0], sh), mix(p[1], q[1], sh), w >= 0 ? C.pos : C.neg, o.w || 3, Math.min(1, 0.25 + Math.abs(w)) * (o.alpha ?? 0.85), o.glow ?? 0.6); }
    nodes.forEach(([x, y], i) => ring(g, x, y, o.r || 22, C.ink, o.rw || 5, e, o.fill ? o.fill(i) : 0));
  };
  /* register a scene; box: (args, tall) => [w, h] units it needs (zoomed to fill), spots: (args, tall) => [[x, y, zoom], ...] */
  SC.scene = (name, draw, o = {}) => { SN[name] = draw; if (o.box) SC.boxes[name] = o.box; if (o.spots) SC.spots[name] = o.spots; };

  /* an atom: nucleus and dotted shells */
  function atom(g, x, y, s, t, a = 1, seed = 0) {
    glow(g, x, y, 95 * s, C.nuc, 0.5 * a); dot(g, x, y, 13 * s, C.nuc, a); dot(g, x, y, 5.5 * s, C.ink, a); glow(g, x, y, 30 * s, C.ink, 0.7 * a);
    for (const [r, n, sp, col] of [[40, 8, 0.6, C.up], [70, 16, -0.35, C.up], [98, 22, 0.22, C.down]]) for (let i = 0; i < n; i++) { const an = i / n * Math.PI * 2 + t * sp + seed; dot(g, x + Math.cos(an) * r * s, y + Math.sin(an) * r * s, 3.2 * s, col, a * (0.55 + 0.4 * Math.sin(an * 3 + t * 2))); }
  }
  SC.atom = atom;

  /* ---------- scenes ---------- */
  const SN = (SC.scenes = {});
  const ap = (F, d = 0.5) => io(F.t / d);

  /* a crystal lattice of atoms, optionally with spins */
  SN.lattice = F => {
    const { g, t, a } = F, R = SC.rng(F.seed), kind = a.v || R.pick(['hex', 'square', 'depth']), sp = a.spacing || R.range(220, 300), dir = R.range(0, 6.28), sx = Math.cos(dir) * 16, sy = Math.sin(dir) * 16;
    if (kind === 'depth') { for (const [z, al] of [[0.55, 0.35], [1, 0.8]]) { g.save(); g.scale(z, z); SN.lattice({ ...F, hw: F.hw / z, hh: F.hh / z, t: t * z, seed: F.seed + 1, a: { ...a, v: 'hex', spacing: sp } }); g.restore(); if (z < 1) { g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(-F.hw, -F.hh, F.hw * 2, F.hh * 2); } } return; }
    const ox = ((t * sx) % sp + sp) % sp, oy = ((t * sy) % sp + sp) % sp, nx = Math.ceil(F.hw / sp) + 1, ny = Math.ceil(F.hh / sp) + 1;
    for (let i = -nx; i <= nx; i++) for (let j = -ny; j <= ny; j++) {
      const x = i * sp + ox - (kind === 'hex' ? sp / 2 * (j & 1) : 0), y = j * sp * (kind === 'hex' ? 0.92 : 1) + oy, d = Math.hypot(x, y), e = io((F.t * 2.2 - d / 700));
      atom(g, x, y, d < 160 && a.focus ? 1.5 : 1.05, t, e * (d < 160 && a.focus ? 1 : 0.8), i * 3 + j);
      if (a.spins) { const up = rand(i * 31 + j, 5) > 0.5; arrow(g, x, y + (up ? 28 : -28), 56, up ? -Math.PI / 2 : Math.PI / 2, up ? C.up : C.down, 16, e * 0.9); }
    }
  };
  /* one spin and its field; a.pair adds an opposite spin */
  SN.spin = F => {
    const { g, t, a } = F, pair = a.pair, flip = a.flip ? Math.floor(F.k / (F.beat * 2 || 1)) % 2 : 0;
    const one = (x, up, col, delay) => {
      const e = io((t - delay) / 0.4); if (e <= 0) return;
      for (let i = 0; i < 4; i++) dipole(g, (120 + i * 70) * e, col, 3, 0.7 - i * 0.12, i > 1 ? [10, 9] : null, -t * 40, 1, 0);
      atom(g, 0, 0, 1.15, t, e); arrow(g, 0, up ? 150 : -150, 300, up ? -Math.PI / 2 : Math.PI / 2, col, 48, e);
    };
    const tall = F.hh > F.hw * 1.2, dx = pair && !tall ? 280 : 0, dy = pair && tall ? 330 : 0;
    g.save(); g.translate(-dx, -dy); one(0, !flip, flip ? C.down : C.up, 0); g.restore();
    if (pair) { g.save(); g.translate(dx, dy); one(0, !!flip, flip ? C.up : C.down, 0.35); g.restore(); }
  };
  /* many spins as colored cells; domains grow while the shot runs */
  SN.ising = F => {
    const { g, t, a } = F, s = a.cell || 22, f0 = a.from ?? 0.09, f1 = a.to ?? 0.035, fr = mix(f0, f1, io(t / Math.max(1, F.d))), z = t * (a.speed ?? 0.35);
    const box = a.box ? a.box * io(t / 0.4 + 0.2) : 0, hw = box ? box / 2 : F.hw + s, hh = box ? box / 2 : F.hh + s;
    if (box) { glow(g, 0, 0, box, C.down, 0.12); g.fillStyle = '#05060A'; g.fillRect(-hw - 10, -hh - 10, hw * 2 + 20, hh * 2 + 20); }
    for (let y = -Math.ceil(hh / s) * s; y < hh; y += s) for (let x = -Math.ceil(hw / s) * s; x < hw; x += s) {
      const v = SC.noise(x * fr / 10 + 40, y * fr / 10 + 20, z) + (a.bias || 0), up = v > 0;
      g.fillStyle = up ? '#E4DC8A' : '#8D93EC'; g.fillRect(x + 1.5, y + 1.5, s - 3, s - 3);
      if (s > 16) { g.fillStyle = up ? 'rgba(90,80,20,0.55)' : 'rgba(30,30,90,0.55)'; g.fillRect(x + s / 2 - 2, y + s / 2 - 2, 4, 4); }
    }
  };
  /* a magnetized block with its field; a.poles brings in a magnet */
  SN.magnet = F => {
    const { g, t, a } = F, b = a.size || 380, e = ap(F, 0.45), off = -t * 30;
    for (let i = 0; i < 5; i++) dipole(g, (260 + i * 150) * mix(0.6, 1, e), C.ink, 3, 0.55 * e, [14, 12], off, 1);
    g.save(); g.strokeStyle = rgba(C.ink, 0.5 * e); g.setLineDash([14, 12]); g.lineDashOffset = off; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -F.hh); g.lineTo(0, -b / 2 - 140); g.moveTo(0, b / 2 + 140); g.lineTo(0, F.hh); g.stroke(); g.restore();
    const lv = c01((t - 0.3) / Math.max(0.5, F.d - 0.4));
    arrow(g, 0, b / 2 + 150, b + 300, -Math.PI / 2, mix(0.5, 1, lv) > 0.8 ? C.ink : '#B9BEC6', 60, e);
    g.fillStyle = `rgba(${Math.round(mix(205, 120, lv))},${Math.round(mix(205, 124, lv))},${Math.round(mix(180, 132, lv))},${e})`; g.fillRect(-b / 2, -b / 2, b, b);
    if (a.fill === 'ising') { g.save(); g.beginPath(); g.rect(-b / 2, -b / 2, b, b); g.clip(); SN.ising({ ...F, a: { cell: 18, from: 0.16, to: 0.05, bias: mix(0, 1.4, lv) } }); g.restore(); }
    else { const n = 9, c = b / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = -b / 2 + c * (i + 0.5), y = -b / 2 + c * (j + 0.5), q = c01(lv * 1.6 - rand(i * 9 + j, 2) * 0.6); dot(g, x, y, 3, C.ink, 0.5 * e); if (q > 0) arrow(g, x, y + 10, 20, -Math.PI / 2 + (1 - q) * rand(i + j * 7, 3) * 6, C.ink, 7, q * e * 0.8); } }
    g.strokeStyle = rgba(C.ink, 0.8 * e); g.lineWidth = 3; g.strokeRect(-b / 2, -b / 2, b, b); glow(g, 0, 0, b, C.ink, 0.12 * e);
    if (a.poles) { const px = mix(F.hw + 200, b / 2 + 230, ioq((t - 0.2) / 0.7)); for (const sy of [-1, 1]) { g.fillStyle = '#F4F4F6'; g.fillRect(px, sy * 150 - 60, 110, 120); g.fillStyle = C.neg; g.fillRect(px + 110, sy * 150 - 60, 300, 120); glow(g, px + 160, sy * 150, 220, C.neg, 0.35); }
      for (let i = 0; i < 5; i++) { g.strokeStyle = rgba(C.ink, 0.5); g.setLineDash([12, 10]); g.lineDashOffset = off; g.beginPath(); g.moveTo(px, -150 + (i - 2) * 22); g.bezierCurveTo(px - 160 - i * 30, -150, px - 160 - i * 30, 150, px, 150 + (i - 2) * 22); g.stroke(); } g.setLineDash([]); }
  };
  /* an artificial neuron as a fully connected ring (a Hopfield-style network) */
  SN.neuron = F => {
    const { g, t, a } = F, n = a.n || 6 + Math.floor(SC.rng(F.seed)() * 5), R = a.r || 300, e = ap(F, 0.6), step = Math.floor(F.k / (F.beat || 0.5)), sd = F.seed * 31;
    const P = [...Array(n)].map((_, i) => [Math.cos(i / n * Math.PI * 2 - Math.PI / 2 + Math.PI / n) * R, Math.sin(i / n * Math.PI * 2 - Math.PI / 2 + Math.PI / n) * R]);
    g.save(); g.setLineDash([6, 8]); for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { g.strokeStyle = rgba(C.ink, 0.22 * e); g.lineWidth = 1.6; g.beginPath(); g.moveTo(P[i][0] * 0.98, P[i][1] * 0.98); g.lineTo(P[j][0] * 0.98, P[j][1] * 0.98); g.stroke(); } g.restore();
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { if (rand(i * 17 + j + sd, 4) < 0.45) continue; const pos = rand(i * 7 + j * 3 + sd, 1) > 0.5, lit = rand(i + j * 5 + step, 8) > 0.6 ? 1 : 0.55, q = c01(e * 1.6 - (i + j) / (2 * n));
      line(g, P[i][0], P[i][1], mix(P[i][0], P[j][0], q), mix(P[i][1], P[j][1], q), pos ? C.pos : C.neg, 4, 0.75 * lit, 1); }
    for (let i = 0; i < n; i++) { const on = rand(i * 13 + step, 9) > 0.5; ring(g, P[i][0], P[i][1], 34, C.ink, 6, e, on ? 1 : 0); }
    if (a.caption) pixel(g, a.caption, 0, R + 150, 36, C.mut, 'center', e * 0.8);
  };
  /* one connection, zoomed: its weight flips between +1, 0 and -1 */
  SN.weight = F => {
    const { g, t, a } = F, all = a.values || ['+1', '0', '-1'], vals = all.slice(0, Math.max(1, Math.min(all.length, Math.floor(F.d / 0.42)))), i = Math.min(vals.length - 1, Math.floor(t / (F.d / vals.length))), v = vals[i], ti = t - i * F.d / vals.length;
    for (let j = 0; j < 7; j++) { const x = (rand(j, 2) - 0.5) * 1400, y = (rand(j, 3) - 0.5) * 1000; ring(g, x, y, 34, C.dim, 4, 0.6); if (j) line(g, x, y, (rand(j - 1, 2) - 0.5) * 1400, (rand(j - 1, 3) - 0.5) * 1000, j % 2 ? C.pos : C.neg, 2, 0.18); }
    const POSE = [[[-240, -200], [240, 200]], [[-80, -300], [-240, 280]], [[-260, 240], [260, -200]]], g2 = i ? ioq(ti / 0.34) : 1, P0 = POSE[Math.max(0, i - 1) % 3], P1 = POSE[i % 3];
    const A = [mix(P0[0][0], P1[0][0], g2), mix(P0[0][1], P1[0][1], g2)], B = [mix(P0[1][0], P1[1][0], g2), mix(P0[1][1], P1[1][1], g2)], e = io((ti - (i ? 0.16 : 0)) / 0.2);
    const col = v.startsWith('-') ? C.neg : v === '0' ? C.mut : C.pos;
    if (i && g2 < 1) { const pv = vals[i - 1], pc = pv.startsWith('-') ? C.neg : pv === '0' ? C.mut : C.pos; line(g, A[0], A[1], B[0], B[1], pc, 5, 0.8 * (1 - g2)); pixel(g, pv, (A[0] + B[0]) / 2 + 60, (A[1] + B[1]) / 2 - 40, 64, pc, 'center', 1 - g2); }
    if (v === '0') { g.save(); g.setLineDash([12, 12]); line(g, A[0], A[1], mix(A[0], B[0], e), mix(A[1], B[1], e), C.mut, 4, 0.8); g.restore(); }
    else line(g, A[0], A[1], mix(A[0], B[0], e), mix(A[1], B[1], e), col, 6, 1, 1.2);
    ring(g, A[0], A[1], 46, C.ink, 7, 1, 1); ring(g, B[0], B[1], 42, C.ink, 7, 1, v === '0' ? 0 : 0.15);
    const mx = (A[0] + B[0]) / 2 + 60, my = (A[1] + B[1]) / 2 - 40; pixel(g, v, mx, my, 64, col, 'center', e);
  };
  /* a layered network; signals run through it */
  SN.network = F => {
    const { g, t, a } = F, RL = SC.rng(F.seed), Ls = a.layers || [4, ...[...Array(RL.pick([2, 2, 3]))].map(() => RL.pick([4, 5, 6])), RL.pick([2, 3])], span = a.width || 900, gapL = span / (Ls.length - 1), gp = a.gap || 120, e = ap(F, 0.5), wave = (t * 1.25) % 1.6;
    const vert = F.hh > F.hw * 1.2, pt = (l, i, n) => vert ? [(i - (n - 1) / 2) * gp * 1.1, -span / 2 + l * gapL] : [-span / 2 + l * gapL, (i - (n - 1) / 2) * gp];
    const P = Ls.map((n, l) => [...Array(n)].map((_, i) => pt(l, i, n)));
    for (let l = 0; l < Ls.length - 1; l++) for (const [i, p] of P[l].entries()) for (const [j, q] of P[l + 1].entries()) {
      const pos = rand(l * 97 + i * 13 + j + F.seed * 17, 6) > 0.5, w = 0.35 + 0.5 * rand(l * 31 + i + j * 7 + F.seed * 5, 2), sh = c01(e * 1.6 - l * 0.25);
      line(g, p[0], p[1], mix(p[0], q[0], sh), mix(p[1], q[1], sh), pos ? C.pos : C.neg, 2.4, w * 0.8);
      const ph = wave - l * 0.32; if (ph > 0 && ph < 0.32) { const u = ph / 0.32; glow(g, mix(p[0], q[0], u), mix(p[1], q[1], u), 18, pos ? C.pos : C.neg, w); }
      if (a.weights && l === 1 && j === i) pixel(g, ((pos ? 1 : -1) * w).toFixed(2), mix(p[0], q[0], 0.3), mix(p[1], q[1], 0.3) - 10, 18, C.mut, 'center', e * 0.8);
    }
    P.forEach((L, l) => L.forEach(([x, y], i) => { const lit = c01(1 - Math.abs(wave - l * 0.32 - 0.05) / 0.25) * (rand(l * 5 + i, 3) > 0.35 ? 1 : 0.3); ring(g, x, y, 24, C.ink, 5, e, lit); }));
    const inp = a.inputs || ['-0.76', '0.52', '1.00', '-0.26'], outp = a.outputs, nL = Ls.length - 1;
    P[0].forEach(([x, y], i) => inp[i] != null && pixel(g, inp[i], vert ? x : x - 50, vert ? y - 62 : y, vert ? 26 : 30, C.ink, vert ? 'center' : 'right', e));
    if (outp) P[nL].forEach(([x, y], i) => outp[i] != null && pixel(g, outp[i], vert ? x : x + 50, vert ? y + 62 : y, 30, C.ink, vert ? 'center' : 'left', e * c01(wave / 1.3)));
    if (a.letters) a.letters.forEach((s_, i) => pixel(g, s_, vert ? (i - (a.letters.length - 1) / 2) * 260 : -span / 2 - 260, vert ? -span / 2 - 230 : (i - (a.letters.length - 1) / 2) * 260, 96, C.ink, 'center', e));
  };
  /* a simple sum, written out until the screen floods with ones */
  SN.flood = F => {
    const { g, t, a } = F, mx = a.max || 1600, n = Math.floor(4 * Math.pow(mx / 4, c01(t / Math.max(0.3, Math.min(F.d * 0.9, a.fill || 2.6))))), cs = 46, cols = Math.ceil(F.hw * 2 / cs) + 4, rows = Math.ceil(F.hh * 2 / 44) + 2;
    g.font = `500 40px ${LABEL}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < n; i++) {
      const cell = Math.floor(rand(i, 9) * cols * rows), col = cell % cols, row = Math.floor(cell / cols), x = -F.hw - 60 + col * cs + (row % 2) * 14 + row * 9 - rows * 4.5, y = -F.hh + 20 + row * 44;
      const sgn = rand(i, 4) < 0.12, b = io((t - i / n * t) / 0.12 + 0.3);
      g.fillStyle = rgba(C.ink, (sgn ? 0.45 : 0.9) * b); g.save(); g.translate(x, y); g.transform(1, 0, -0.32, 1, 0, 0); g.fillText(sgn ? '+' : '1', 0, 0); g.restore();
    }
    glow(g, 0, 0, 1100, C.ink, Math.min(0.3, n / 5000));
    const eq = a.eq || ['4', '2+1+1'], e = ap(F, 0.3); const ex = -60, ey = a.eqY ?? 230; g.fillStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.ellipse(ex + 40, ey - 10, 260, 150, 0, 0, 7); g.fill();
    g.font = `500 120px ${LABEL}`; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = rgba(C.ink, e); g.fillText(eq[0], ex, ey + 10);
    g.font = `500 54px ${LABEL}`; g.textAlign = 'left'; g.fillText(eq[1], ex + 8, ey - 58);
    if (a.figure !== false) figure(g, ex + 150, ey + 20, t, e);
  };
  /* a plain stick figure that writes */
  function figure(g, x, y, t, a) {
    g.save(); g.translate(x, y); g.globalAlpha *= a; g.strokeStyle = C.warm; g.lineWidth = 7; g.lineCap = 'round'; glow(g, 0, 0, 120, C.warm, 0.35);
    const arm = Math.sin(t * 18) * 0.25; g.beginPath(); g.arc(0, -70, 18, 0, 7); g.moveTo(0, -52); g.lineTo(0, 10); g.lineTo(-18, 70); g.moveTo(0, 10); g.lineTo(16, 70);
    g.moveTo(0, -36); g.lineTo(30 + 8 * Math.cos(arm), -48 + 12 * arm); g.moveTo(0, -36); g.lineTo(-24, -6); g.stroke(); g.lineCap = 'butt'; g.restore();
  }
  SC.figure = figure;
  /* the atom close up: nucleus and electrons on orbits */
  SN.orbit = F => {
    const { g, t, a } = F, e = ap(F, 0.6), n = a.nucleons || 12;
    for (let i = 0; i < 3; i++) { const rot = i * Math.PI / 3 + t * 0.05; g.save(); g.rotate(rot); g.strokeStyle = rgba(C.ink, 0.45 * e); g.lineWidth = 3; g.beginPath(); g.ellipse(0, 0, 360, 120, 0, 0, Math.PI * 2 * e); g.stroke();
      for (let k = 0; k < (a.electrons || 1); k++) { const an = t * (1.6 + i * 0.4) + i * 2 + k * Math.PI; const x = Math.cos(an) * 360, y = Math.sin(an) * 120; glow(g, x, y, 60, C.pos, 0.8 * e); dot(g, x, y, 11, C.ink, e); } g.restore(); }
    for (let i = 0; i < n; i++) { const r = 24 * Math.sqrt(i), an = i * 2.399 + t * 0.3; const x = Math.cos(an) * r, y = Math.sin(an) * r; glow(g, x, y, 46, i % 2 ? C.up : C.down, 0.5 * e); dot(g, x, y, 21, i % 2 ? C.up : C.down, e); dot(g, x - 6, y - 6, 6, C.ink, 0.6 * e); }
  };
  /* two point sources and their interference on a field of dots */
  SN.wave = F => {
    const { g, t, a } = F, sp = a.spacing || 34, S = a.sources || [[-200, 0], [200, 0]], e = ap(F, 0.5);
    for (let y = -Math.ceil(F.hh / sp) * sp; y <= F.hh; y += sp) for (let x = -Math.ceil(F.hw / sp) * sp; x <= F.hw; x += sp) {
      let z = 0; for (const [sx, sy] of S) { const r = Math.hypot(x - sx, y - sy); z += Math.sin(r * 0.045 - t * 5) / (1 + r * 0.004); }
      z /= S.length; const b = c01(0.5 + z * 0.8) * e * c01(t * 1.6 - Math.hypot(x, y) / 900); dot(g, x, y + z * 9, 2 + 5 * b, b > 0.75 ? C.pos : C.ink, 0.15 + 0.75 * b);
    }
    for (const [sx, sy] of S) { ring(g, sx, sy, 22, C.ink, 5, e, 1); for (let i = 0; i < 3; i++) { const r = ((t * 140 + i * 160) % 480); g.strokeStyle = rgba(C.pos, 0.5 * (1 - r / 480) * e); g.lineWidth = 3; g.setLineDash([8, 10]); g.beginPath(); g.arc(sx, sy, r, 0, 7); g.stroke(); g.setLineDash([]); } }
  };
  /* gradient descent on a loss landscape */
  SN.loss = F => {
    const { g, t, a } = F, e = ap(F, 0.5), rot = -0.5;
    g.save(); g.rotate(rot); for (let i = 1; i <= 10; i++) { g.strokeStyle = rgba(i < 4 ? C.pos : C.ink, (0.22 + 0.06 * (10 - i)) * e); g.lineWidth = 2.5; g.setLineDash(i % 2 ? [] : [10, 9]); g.beginPath(); g.ellipse(60, 30, i * 52, i * 25, 0, 0, 7); g.stroke(); } g.setLineDash([]); g.restore();
    const N = 26, path = [...Array(N)].map((_, i) => { const q = Math.pow(0.84, i), z = (i % 2 ? -1 : 1) * 0.55 * q; return [60 + Math.cos(rot) * (430 * q) - Math.sin(rot) * (190 * z), 30 + Math.sin(rot) * (430 * q) + Math.cos(rot) * (190 * z)]; });
    const m = Math.min(N - 1, (t / Math.max(0.6, F.d * 0.85)) * (N - 1)), mi = Math.floor(m);
    g.strokeStyle = rgba(C.up, 0.9); g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= mi; i++) i ? g.lineTo(...path[i]) : g.moveTo(...path[i]); const hx = mix(path[mi][0], path[Math.min(N - 1, mi + 1)][0], m - mi), hy = mix(path[mi][1], path[Math.min(N - 1, mi + 1)][1], m - mi); g.lineTo(hx, hy); g.stroke();
    for (let i = 0; i <= mi; i++) dot(g, path[i][0], path[i][1], 5, C.up, 0.8); glow(g, hx, hy, 80, C.up, 1); dot(g, hx, hy, 12, C.ink);
    const lv = (2.31 * Math.pow(0.86, m) + 0.04).toFixed(2); pixel(g, `${a.name || 'loss'} ${lv}`, -F.hw + 80, -F.hh + 110, 40, C.ink, 'left', e); pixel(g, 'w1', 300, 380, 28, C.mut, 'center', e); pixel(g, 'w2', -600, 60, 28, C.mut, 'center', e);
  };
  /* matrix times matrix, one cell at a time */
  SN.matrix = F => {
    const { g, t, a } = F, n = a.n || 4, c = 62, e = ap(F, 0.4), step = Math.min(n * n - 1, Math.floor(t / Math.max(0.12, (F.d - 0.3) / (n * n))));
    const val = (m, i, j) => ((rand(m * 100 + i * n + j, 5) * 2 - 1)).toFixed(1), ri = Math.floor(step / n), cj = step % n;
    const draw = (m, ox, hiR, hiC, res) => { g.strokeStyle = rgba(C.ink, 0.8 * e); g.lineWidth = 4; const w = n * c, h = n * c;
      for (const sd of [-1, 1]) { const x = ox + (sd < 0 ? -12 : w + 12); g.beginPath(); g.moveTo(x - sd * 14, -h / 2 - 8); g.lineTo(x, -h / 2 - 8); g.lineTo(x, h / 2 + 8); g.lineTo(x - sd * 14, h / 2 + 8); g.stroke(); }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = ox + c * (j + 0.5), y = -h / 2 + c * (i + 0.5), on = (hiR === i) || (hiC === j); if (on) { g.fillStyle = rgba(res ? C.up : C.pos, 0.16); g.fillRect(x - c / 2 + 2, y - c / 2 + 2, c - 4, c - 4); }
        if (!res || i * n + j <= step) pixel(g, res ? (i * n + j === step ? '?' : val(9, i, j)) : val(m, i, j), x, y, 22, on ? (res ? C.up : C.pos) : C.ink, 'center', e * (res ? 1 : on ? 1 : 0.6)); } };
    if (F.hh > F.hw * 1.2) { const hgt = n * c + 110; [[1, ri, -1], [2, -1, cj], [3, ri, cj, true]].forEach(([m, r_, c_, res], q) => { g.save(); g.translate(0, (q - 1) * hgt); draw(m, -n * c / 2, r_, c_, res); g.restore(); if (q < 2) pixel(g, q ? '=' : 'x', 0, (q - 0.5) * hgt, 44, C.mut, 'center', e); }); }
    else { draw(1, -c * n * 1.75 - 70, ri, -1); pixel(g, 'x', -c * n * 0.75 - 35, 0, 40, C.mut, 'center', e); draw(2, -c * n * 0.5 - 0, -1, cj); pixel(g, '=', c * n * 0.5 + 35, 0, 40, C.mut, 'center', e); draw(3, c * n * 0.5 + 70, ri, cj, true); }
  };
  /* gas in a box: particles bounce, one takes a random walk */
  SN.particles = F => {
    const { g, t, a } = F, B = a.box || 380, N = a.n || 110, e = ap(F, 0.4), tri = v => { const m = ((v % (4 * B)) + 4 * B) % (4 * B); return m < 2 * B ? m - B : 3 * B - m; };
    g.strokeStyle = rgba(C.ink, 0.7 * e); g.lineWidth = 4; g.strokeRect(-B - 12, -B - 12, 2 * B + 24, 2 * B + 24);
    for (let i = 0; i < N; i++) { const vx = (rand(i, 1) - 0.5) * 520, vy = (rand(i, 2) - 0.5) * 520, x0 = rand(i, 3) * 4 * B, y0 = rand(i, 4) * 4 * B, sp = Math.hypot(vx, vy) / 370;
      const x = tri(x0 + vx * t), y = tri(y0 + vy * t), px = tri(x0 + vx * (t - 0.06)), py = tri(y0 + vy * (t - 0.06)); if (Math.abs(px - x) < 60 && Math.abs(py - y) < 60) line(g, px, py, x, y, sp > 0.8 ? C.up : C.ink, 3, 0.35 * e); dot(g, x, y, 6, sp > 0.8 ? C.up : C.ink, 0.85 * e); }
    g.strokeStyle = rgba(C.pos, 0.9 * e); g.lineWidth = 3; g.beginPath(); let x = 0, y = 0; const m = Math.floor(t * 30); g.moveTo(0, 0); for (let i = 0; i < m; i++) { x = Math.max(-B, Math.min(B, x + (rand(i, 7) - 0.5) * 60)); y = Math.max(-B, Math.min(B, y + (rand(i, 8) - 0.5) * 60)); g.lineTo(x, y); } g.stroke(); glow(g, x, y, 60, C.pos, e); dot(g, x, y, 9, C.ink, e);
  };
  /* an equation whose symbols light up one by one; a.tex: array of strings (one per line) */
  SN.formula = F => {
    const { g, t, a } = F, lines = a.tex || ['f(x) = σ( Σ wᵢ xᵢ + b )'], size = a.size || 84, e = ap(F, 0.3);
    for (let i = -6; i <= 6; i++) for (let j = -10; j <= 10; j++) dot(g, i * 120, j * 120, 2, C.ink, 0.18 * e);
    lines.forEach((s, li) => { g.font = `500 ${size}px ${LABEL}`; const w = g.measureText(s).width; let x = -w / 2; const y = (li - (lines.length - 1) / 2) * size * 1.5;
      [...s].forEach((ch, i) => { const cw = g.measureText(ch).width, b = io((t * 9 - i - li * 6) / 3); if (b > 0) { if (ch.trim()) glow(g, x + cw / 2, y, size * 0.9, /[Σσ∫∂λ]/.test(ch) ? C.up : C.ink, 0.25 * b); g.fillStyle = rgba(/[Σσ∫∂λ]/.test(ch) ? C.up : C.ink, b); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(ch, x, y + 20 * (1 - b)); } x += cw; }); });
  };
  /* a plain word, but spelled by an orbiting cloud of letters that lock into place */
  SN.letters = F => { const { g, a } = F; if (a.under) SN[a.under]({ ...F, a: a.underArgs || {} }); letters(g, a.word || 'solution', F.t, F.d, a.size || 64); };
  function letters(g, word, t, d, size) {
    const ch = [...word], lock = c01((t - d * 0.55) / (d * 0.35)); g.font = `800 ${size}px ${LABEL}`; const w = g.measureText(word).width; let x0 = -w / 2;
    ch.forEach((c, i) => { const cw = g.measureText(c).width, tx = x0 + cw / 2; x0 += cw; const an = rand(i, 3) * 7 + t * (0.4 + rand(i, 4)), r = 220 + rand(i, 5) * 260;
      const x = mix(Math.cos(an) * r, tx, ioq(lock)), y = mix(Math.sin(an) * r * 0.7, 0, ioq(lock)); g.save(); g.translate(x, y); g.rotate((1 - ioq(lock)) * (rand(i, 6) * 6 - 3)); label(g, c, 0, 0, size * mix(0.7, 1, lock)); g.restore(); });
  }
  SC.letters = letters;

  /* the size a framed scene needs, in units; full-frame scenes have none */
  const BOX = (SC.boxes = {
    spin: (a, tall) => a.pair ? (tall ? [640, 1420] : [1150, 760]) : [620, 760], magnet: a => a.poles ? [1300, 1000] : [1000, 1000], neuron: () => [760, 900], weight: () => [760, 760],
    network: (a, tall) => tall ? [Math.max(...(a.layers || [4, 6, 6, 3])) * (a.gap || 120) * 1.1 + 80, (a.width || 900) + (a.letters ? 560 : 220)] : [(a.width || 900) + (a.letters ? 640 : 260), Math.max(...(a.layers || [4, 6, 6, 3])) * (a.gap || 120) + 60], orbit: () => [820, 820], loss: () => [1080, 760],
    matrix: (a, tall) => tall ? [(a.n || 4) * 62 + 80, ((a.n || 4) * 62 + 110) * 3] : [(a.n || 4) * 62 * 3 + 520, (a.n || 4) * 62 + 60], particles: a => [(a.box || 380) * 2 + 80, (a.box || 380) * 2 + 80],
  });
  SC.names = Object.keys(SN);

  /* points of interest per scene, [x, y, zoom]: a run of 'glide' shots moves the camera from one to the next */
  const SPOTS = (SC.spots = {
    lattice: () => [[0, 0, 1], [0, 0, 1.9], [260, 0, 1.7], [130, 240, 1.7]],
    orbit: () => [[0, 0, 1], [0, 0, 1.7], [220, 0, 1.4]],
    spin: (a, tall) => a.pair ? (tall ? [[0, -330, 1.45], [0, 0, 1], [0, 330, 1.45]] : [[-280, 0, 1.5], [0, 0, 1], [280, 0, 1.5]]) : [[0, 0, 1], [0, -60, 1.45]],
    ising: () => [[0, 0, 1.45], [0, 0, 1.05], [0, 0, 0.72]],
    magnet: () => [[0, 0, 1.35], [0, 0, 1], [0, -160, 1.3]],
    neuron: a => { const R = a.r || 300, n = a.n || 8, P = i => [Math.cos(i / n * Math.PI * 2 - Math.PI / 2 + Math.PI / n) * R, Math.sin(i / n * Math.PI * 2 - Math.PI / 2 + Math.PI / n) * R]; return [[0, 0, 1], [...P(0), 2.1], [...P(3), 2.1], [0, 0, 0.92]]; },
    network: (a, tall) => tall ? [[0, 0, 1], [-60, -300, 1.8], [60, 0, 1.8], [0, 300, 1.6]] : [[0, 0, 1], [-300, -60, 1.8], [0, 60, 1.8], [300, 0, 1.6]],
    loss: () => [[0, 0, 1], [60, 30, 1.8], [0, 0, 0.92]],
    matrix: (a, tall) => tall ? [[0, 0, 1], [0, -260, 1.5], [0, 260, 1.5]] : [[0, 0, 1], [-200, 0, 1.4], [260, 0, 1.4]],
    particles: () => [[0, 0, 1], [0, 0, 1.7]], wave: () => [[0, 0, 1], [-200, 0, 1.6], [200, 0, 1.6]],
    flood: () => [[0, 0, 1], [0, 0, 0.82]], formula: () => [[0, 0, 1], [0, 0, 1.35]],
  });

  /* ---------- the player ----------
     Transitions (shot.trans), after a frame-by-frame look at the reference: most beats are not cuts.
       glide  same scene, the camera glides to its next point of interest (SC.spots) in about 0.4 s; the scene keeps running
       dip    the old shot burns out to white in 0.11 s, the new one appears out of the white (0.06 s decay); also 'flash'
       lens   a magnifier appears in the middle with the next scene inside and grows past the frame in 0.16 s, before the beat
       pull   the new scene starts close up and pulls back (0.55 s), as if the old picture was a detail of it
       zoom   zoom through the old shot into the new one (0.24 s)
       punch  the new shot lands slightly too big (0.3 s)
       cut    a hard cut */
  SC.player = function (plan, canvas) {
    const W = canvas.width, H = canvas.height, g = canvas.getContext('2d', { alpha: false }), u0 = Math.min(W, H) / 1000, tall = H > W * 1.2;
    const shots = plan.shots.slice().sort((p, q) => p.t - q.t), dur = plan.dur;
    let lab = null; shots.forEach((s, i) => { s.end = i + 1 < shots.length ? shots[i + 1].t : dur; if (s.label === undefined) s.label = lab; lab = s.label; });
    /* a glide always continues the scene before it (its own scene field is ignored) */
    shots.forEach((s, i) => { const p = shots[i - 1]; if (p && s.trans === 'glide') { s.run = p.run; s.step = p.step + 1; s.scene = p.scene; } else { s.run = i; s.step = 0; } });
    shots.forEach(s => { shots[s.run].runEnd = s.end; });
    const beats = plan.beats || [], spb = plan.beat || 0;
    const lastBeat = k => { let lo = 0, hi = beats.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (beats[m] <= k) { r = m; lo = m + 1; } else hi = m - 1; } return r < 0 ? -9 : beats[r]; };
    const at = k => { let i = 0; while (i + 1 < shots.length && shots[i + 1].t <= k) i++; return i; };
    const edit = plan.mode !== 'serious';
    const DIP = 0.11, LENS = 0.16, PULL = 0.55, ZOOM = 0.24, GLIDE = 0.42;

    function spot(s, j) {
      const r = shots[s.run], sh = shots[s.run + j];
      if (sh && sh.run === s.run && (sh.focus || sh.zoom)) return [(sh.focus || [0, 0])[0], (sh.focus || [0, 0])[1], sh.zoom || 1];
      const L = SPOTS[r.scene] ? SPOTS[r.scene](r.args || {}, tall) : [[0, 0, 1]];
      return L[j % L.length];
    }
    function camera(s, k) {
      const c1 = spot(s, s.step); if (!s.step) return c1;
      const c0 = spot(s, s.step - 1), e = ioq((k - s.t) / Math.min(GLIDE, 0.85 * (s.end - s.t)));
      return [mix(c0[0], c1[0], e), mix(c0[1], c1[1], e), c0[2] * Math.pow(c1[2] / c0[2], e)];
    }
    function scene(s, k, zoomExtra = 1) {
      /* a scene that comes in with a transition is already built (as in the reference); a cut or the first shot builds up */
      const r = shots[s.run], sp = r.speed || 1, pre = r.pre ?? (r.trans === 'dip' || r.trans === 'flash' ? 0.3 : ['lens', 'zoom', 'pull', 'glide'].includes(r.trans) ? 0.5 : 0), tt = (k - r.t) * sp + pre, d = (r.runEnd - r.t) * sp + pre, push = r.push ?? (edit ? 0.08 : 0.06), args = r.args || {};
      const sb = plan.subs ? 1 : 0, hw0 = W / u0 / 2, hh0 = H / u0 / 2 * (1 - 0.2 * sb), bx = BOX[r.scene] && BOX[r.scene](args, hh0 > hw0 * 1.2), fit = bx ? Math.max(0.55, Math.min(1.9, Math.min(hw0 * 2 / bx[0], hh0 * 2 / bx[1]) * 0.94)) : 1;
      const c = camera(s, k), z = fit * c[2] * (1 + push * io(tt / Math.max(0.5, d)) * (r.pull ? -0.6 : 1)) * zoomExtra * (1 + (edit ? 0.022 * hit(k - lastBeat(k), 0.12) : 0));
      g.save(); g.translate(W / 2, H / 2 - (bx ? H * 0.08 * sb : 0)); g.rotate((r.tilt || 0) * io(tt / Math.max(0.5, d))); g.scale(u0 * z, u0 * z); g.translate(-c[0], -c[1]);
      const F = { g, seed: args.seed ?? (s.run * 7.31 + (plan.seed || 0) * 13.7), t: Math.max(0, tt), d, k, a: args, hw: W / u0 / z / 2, hh: H / u0 / z / 2, beat: spb, pulse: hit(k - lastBeat(k), 0.12) };
      g.lineCap = 'butt'; g.lineJoin = 'miter'; g.setLineDash([]); (SN[r.scene] || SN.lattice)(F); g.restore();
    }
    function frameOf(i, k, zoomExtra) { g.fillStyle = C.bg; g.fillRect(0, 0, W, H); scene(shots[i], k, zoomExtra); }
    const isDip = s => s && (s.trans === 'dip' || s.trans === 'flash');

    function draw(k) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      const i = at(k), s = shots[i], n = shots[i + 1], x = k - s.t;
      /* a short shake on drops */
      let sx = 0, sy = 0; const sh = (s.drop || (s.fx || []).includes('shake')) ? hit(x, 0.16) * (s.drop ? 16 : 10) : 0; if (sh) { sx = Math.sin(x * 83) * sh; sy = Math.sin(x * 61 + 1) * sh * 0.8; }
      g.save(); g.translate(sx, sy);
      if (s.trans === 'zoom' && i > 0 && x < ZOOM) {        /* zoom through the old shot into the new one */
        const e = ioq(x / ZOOM); frameOf(i - 1, k, 1 + 3.5 * e); g.fillStyle = `rgba(0,0,0,${0.7 * e})`; g.fillRect(0, 0, W, H); g.globalAlpha = e; scene(s, k, 0.55 + 0.45 * e); g.globalAlpha = 1;
      } else if (s.trans === 'pull' && i > 0 && x < PULL) frameOf(i, k, mix(2.7, 1, 1 - Math.pow(1 - x / PULL, 3)));
      else if (s.trans === 'punch' && i > 0 && x < 0.3) frameOf(i, k, 1 + 0.32 * (1 - oute(x / 0.3)));
      else frameOf(i, k);
      if (n && n.trans === 'lens' && n.t - k < LENS) {     /* the lens opens in the middle, the next scene inside, and grows past the frame */
        const e = c01(1 - (n.t - k) / LENS), R = mix(Math.min(W, H) * 0.17, Math.hypot(W, H) * 0.62, Math.pow(e, 2.2));
        g.save(); g.beginPath(); g.arc(W / 2, H / 2, R, 0, 7); g.clip(); g.fillStyle = C.bg; g.fillRect(0, 0, W, H); scene(n, k, mix(1.8, 1, e)); g.fillStyle = `rgba(255,255,255,${0.22 * (1 - e)})`; g.fillRect(0, 0, W, H); g.restore(); lens(W / 2, H / 2, R, 1 - Math.pow(e, 4));
      }
      g.restore();
      /* floating letters that stay across shots */
      for (const fl of plan.floaters || []) { const a = io((k - fl.t0) / 0.3) * (1 - io((k - fl.t1 + 0.3) / 0.3)); if (a > 0.01) { g.save(); g.translate(W / 2, H * (plan.labelY ?? 0.5)); g.scale(u0, u0); g.globalAlpha = a; floaters(fl.word, k - fl.t0, fl.size || 46); g.restore(); } }
      /* label and caption */
      const lb = s.label, la = lb ? (n && n.label !== lb ? 1 - io((k - (n.t - 0.08)) / 0.08) : 1) : 0;
      if (lb) { const p = s.label !== (shots[i - 1] || {}).label ? oute(x / 0.25) : 1; g.save(); g.translate(W / 2, H * (s.labelY ?? plan.labelY ?? 0.5)); g.scale(u0 * mix(1.25, 1, p), u0 * mix(1.25, 1, p)); label(g, lb, 0, 0, plan.labelSize || 72, la * c01(p * 2)); g.restore(); }
      if (s.caption) { g.save(); g.translate(W / 2, H * (plan.captionY ?? (edit ? 0.8 : 0.1))); g.scale(u0, u0); pixel(g, s.caption, 0, 0, 34, C.mut, 'center', io((shots[s.run].caption === s.caption ? k - shots[s.run].t : x) / 0.3)); g.restore(); }
      if (plan.subs) subs(k);
      /* dip to white: burn out before the beat, the new shot comes out of the white */
      const wIn = isDip(n) ? Math.pow(c01((k - (n.t - DIP)) / DIP), 2) : 0, wOut = isDip(s) && i > 0 ? Math.exp(-x / 0.06) : 0, wh = Math.max(wIn, wOut);
      if (wh > 0.004) { g.globalCompositeOperation = 'screen'; g.fillStyle = `rgba(255,255,255,${Math.min(1, wh * 1.05)})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
      if ((s.fx || []).includes('invert') && x < 0.18) { g.globalCompositeOperation = 'difference'; g.fillStyle = '#E8EAEE'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
      const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
      if (plan.fadeOut) { const f = c01((k - (dur - plan.fadeOut)) / plan.fadeOut); if (f > 0) { g.fillStyle = `rgba(0,0,0,${f})`; g.fillRect(0, 0, W, H); } }
    }
    function floaters(word, t, size) {
      [...word].forEach((c, i) => { const an = rand(i, 3) * 7 + t * (0.25 + 0.3 * rand(i, 4)), rx = 300 + rand(i, 5) * 220, ry = 220 + rand(i, 8) * 260;
        g.save(); g.translate(Math.cos(an) * rx, Math.sin(an) * ry); g.rotate(rand(i, 6) * 6 + t * (rand(i, 7) - 0.5)); label(g, c, 0, 0, size); g.restore(); });
    }
    function lens(x, y, R, a) {
      if (a <= 0.01) return; g.save(); g.globalAlpha = a; const w = R * 0.11;
      g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = w * 2.4; g.beginPath(); g.arc(x, y, R, 0, 7); g.stroke();
      g.strokeStyle = '#F4F5F7'; g.lineWidth = w; g.beginPath(); g.arc(x, y, R, 0, 7); g.stroke();
      g.lineCap = 'round'; g.strokeStyle = '#C9CDD3'; g.lineWidth = w * 1.6; g.beginPath(); g.moveTo(x + R * 0.75, y + R * 0.75); g.lineTo(x + R * 1.45, y + R * 1.45); g.stroke(); g.lineCap = 'butt';
      g.fillStyle = 'rgba(255,255,255,0.06)'; g.beginPath(); g.arc(x - R * 0.3, y - R * 0.35, R * 0.4, 0, 7); g.fill(); g.restore();
    }
    function subs(k) {
      const sb = plan.subs.find(q => k >= q.t && k < q.t + q.d); if (!sb) return; const a = io((k - sb.t) / 0.2) * (1 - io((k - sb.t - sb.d + 0.2) / 0.2));
      const size = plan.subSize || 40, maxW = W / u0 * 0.82; g.save(); g.translate(W / 2, H * (plan.subY ?? 0.88)); g.scale(u0, u0); g.font = `500 ${size}px ${LABEL}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const rows = []; for (const wd of sb.text.split(' ')) { const tr = rows.length ? rows[rows.length - 1] + ' ' + wd : wd; if (rows.length && g.measureText(tr).width > maxW) rows.push(wd); else if (rows.length) rows[rows.length - 1] = tr; else rows.push(wd); }
      if (rows.length === 2 && g.measureText(rows[1]).width < maxW * 0.35) { const all = sb.text.split(' '), h = Math.ceil(all.length / 2); rows[0] = all.slice(0, h).join(' '); rows[1] = all.slice(h).join(' '); }
      const lh = size * 1.3, tw = Math.max(...rows.map(q => g.measureText(q).width)), y0 = -(rows.length - 1) * lh;
      g.fillStyle = `rgba(0,0,0,${0.62 * a})`; g.beginPath(); g.roundRect(-tw / 2 - 26, y0 - size * 0.85, tw + 52, (rows.length - 1) * lh + size * 1.7, 14); g.fill();
      g.fillStyle = rgba(C.ink, a); rows.forEach((q, i) => g.fillText(q, 0, y0 + i * lh + 2)); g.restore();
    }
    return { draw, shots, W, H, at };
  };

  SC.ready = () => Promise.all(['500 40px "Geist"', '700 40px "Geist"', '800 40px "Geist"', '400 40px "Silkscreen"'].map(f => document.fonts.load(f, 'solution: 0.52 -1 +'))).then(r => r.every(x => x.length > 0));
})();
