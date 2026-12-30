/* Claudemotion anime kit: original 2D anime drawn as code. Every picture is a pure function of time.
 *
 *   CM.anime.character({...})            a character sheet: face, eyes, hair, outfit, colors
 *     .draw(g, pose, F)                  draws it; pose = { x, y, s, flip, yaw, pitch, roll, expr, mouth, look, ... } + a body pose
 *   CM.anime.pose.<name>(phase)          body poses (stand, walk, run, dash, guard, punch, kick, charge, jump, fall, land, sit, cast, slash, reach)
 *   CM.anime.pose.seq(t, [[t, pose, shape], ...])   from key pose to key pose, with the shapes of a key animator (snap, ease, settle)
 *   CM.anime.on(t, n)                    hold drawings: on ones, twos, threes at 24 fps
 *   CM.anime.fx.*                        focus lines, speed lines, impact frames, aura, slash, dust, lightning, petals, rain ...
 *   CM.anime.text.*                      subtitles, title cards, attack names, vertical text
 *   CM.anime.puppet / .img               the user's own drawings as layers (engine side of scripts/anime.py layers)
 *   attach: { back, body, neck, head, face, front, gripN, gripF, armN, armF, legN, legF }     own drawing on a figure (see "own parts" below)
 *   CM.anime.gear.*                      saw, blade, staff, claws, chain: things to hold or to grow out of an arm
 *   CM.anime.scene(name, draw)           a scene of this film, written in anime/scenes.js
 *   CM.anime.player(plan)                cuts, camera, transitions, subtitles, lip sync, compositing
 *   CM.anime.world.*                     painted backgrounds (engine/animeworld.js)
 *
 * Units: 1080 = the shorter side of the frame, (0, 0) = its middle, y down. A head is 200 units high at s = 1.
 */
(function () {
  'use strict';
  const CM = (window.CM = window.CM || {}), A = (CM.anime = {});
  const c01 = v => Math.max(0, Math.min(1, v)), mix = (a, b, e) => a + (b - a) * e, TAU = Math.PI * 2, RAD = Math.PI / 180;
  A.c01 = c01; A.mix = mix;

  /* ---------- time ---------- */
  A.FPS = 24;
  A.on = (t, n = 2) => Math.floor(t * A.FPS / n + 1e-4) * n / A.FPS;
  const SHAPE = {
    linear: v => v, hold: v => (v < 1 ? 0 : 1),
    ease: v => v * v * (3 - 2 * v),
    in: v => v * v * v, out: v => 1 - Math.pow(1 - v, 3),
    snap: v => 1 - Math.pow(1 - v, 6),                                             /* there almost at once, then settles */
    settle: v => 1 - Math.exp(-6.2 * v) * Math.cos(8.6 * v) * (1 - v * v * v),      /* overshoots once */
    antic: v => (v < 0.35 ? -0.12 * Math.sin(v / 0.35 * Math.PI) : 1 - Math.pow(1 - (v - 0.35) / 0.65, 4)),   /* small wind-up, then goes */
  };
  A.shape = (v, s = 'ease') => (typeof s === 'function' ? s : SHAPE[s] || SHAPE.ease)(c01(v));
  A.ramp = (t, a, b, s = 'ease') => A.shape((t - a) / Math.max(1e-6, b - a), s);
  A.path = function (t, K) {
    if (t <= K[0][0]) return K[0][1]; const n = K.length; if (t >= K[n - 1][0]) return K[n - 1][1];
    let i = 0; while (t >= K[i + 1][0]) i++; const a = K[i], b = K[i + 1], e = A.shape((t - a[0]) / (b[0] - a[0]), b[2]);
    return Array.isArray(a[1]) ? a[1].map((v, j) => mix(v, b[1][j], e)) : mix(a[1], b[1], e);
  };
  A.pulse = (t, t0, up, down) => (t < t0 ? 0 : t < t0 + up ? (t - t0) / up : Math.exp(-(t - t0 - up) / down));

  /* ---------- chance and noise, always the same for the same seed ---------- */
  A.rng = function (seed) { let s = (seed * 2654435761 >>> 0) || 1; const R = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; for (let i = 0; i < 4; i++) R(); R.range = (a, b) => a + (b - a) * R(); R.pick = l => l[Math.floor(R() * l.length)]; return R; };
  const h2 = (x, y, s) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
  A.noise = (x, y = 0, s = 0) => { const i = Math.floor(x), j = Math.floor(y), u = SHAPE.ease(x - i), v = SHAPE.ease(y - j); return mix(mix(h2(i, j, s), h2(i + 1, j, s), u), mix(h2(i, j + 1, s), h2(i + 1, j + 1, s), u), v); };

  /* ---------- color and light ---------- */
  const hex = c => { if (Array.isArray(c)) return c; const s = c.replace('#', ''), f = s.length === 3 ? [...s].map(x => x + x).join('') : s; return [0, 2, 4].map(i => parseInt(f.slice(i, i + 2), 16)); };
  const css = (c, a = 1) => { const [r, g, b] = hex(c).map(v => Math.round(Math.max(0, Math.min(255, v)))); return a >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`; };
  const mul = (c, m) => hex(c).map((v, i) => v * m[i]), lerpC = (a, b, e) => { const x = hex(a), y = hex(b); return x.map((v, i) => mix(v, y[i], e)); };
  Object.assign(A, { hex, css, mul, lerpC });
  /* key: multiplies lit colors, shade: multiplies shadow colors, rim: color of the edge light, dir: where the key light comes from (-1 left, 1 right) */
  A.lights = {
    day:     { key: [1, 1, 1], shade: [0.80, 0.73, 0.86], rim: null, dir: -1 },
    indoor:  { key: [0.97, 0.95, 0.94], shade: [0.76, 0.70, 0.80], rim: null, dir: -1 },
    sunset:  { key: [1, 0.90, 0.80], shade: [0.74, 0.54, 0.62], rim: '#FFD28A', dir: 1, rimW: 5 },
    dusk:    { key: [0.80, 0.74, 0.90], shade: [0.52, 0.46, 0.70], rim: '#FFB0A0', dir: 1, rimW: 4 },
    night:   { key: [0.58, 0.66, 0.90], shade: [0.34, 0.39, 0.64], rim: '#BFE0FF', dir: -1, rimW: 4 },
    neon:    { key: [0.74, 0.66, 0.92], shade: [0.40, 0.32, 0.62], rim: '#FF6FB8', dir: 1, rimW: 6 },
    fire:    { key: [1, 0.86, 0.72], shade: [0.62, 0.32, 0.34], rim: '#FFE08A', dir: 1, rimW: 7 },
    storm:   { key: [0.66, 0.72, 0.80], shade: [0.40, 0.44, 0.56], rim: '#EAF6FF', dir: -1, rimW: 4 },
  };
  const light = l => (typeof l === 'string' ? A.lights[l] : l) || A.lights.day;
  A.light = light;
  const tones = (c, L) => ({ b: css(mul(c, L.key)), s: css(mul(c, L.shade)), d: css(mul(mul(c, L.shade), [0.78, 0.72, 0.82])), i: css(mul(mul(c, L.shade), [0.36, 0.30, 0.38])) });
  A.tones = tones;

  /* ---------- drawing ---------- */
  /* smooth curve through points; a third value 1 makes the point a sharp corner */
  function curve(pts, closed = true, into) {
    const p = into || new Path2D(), n = pts.length, at = i => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))]; p.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const b = at(i), c = at(i + 1), a = b[2] ? b : at(i - 1), d = c[2] ? c : at(i + 2);
      p.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
    }
    if (closed) p.closePath(); return p;
  }
  function sample(pts, k = 8) {
    const o = [], n = pts.length, at = i => pts[Math.max(0, Math.min(n - 1, i))];
    for (let i = 0; i < n - 1; i++) { const b = at(i), c = at(i + 1), a = b[2] ? b : at(i - 1), d = c[2] ? c : at(i + 2); for (let j = 0; j < k; j++) { const u = j / k, u2 = u * u, u3 = u2 * u; o.push([0, 1].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u3))); } }
    o.push(pts[n - 1].slice(0, 2)); return o;
  }
  /* a shape along a line with a width at every point: limbs, ribbons, ink */
  function tube(pts, w, k = 8, round = true) {
    const S = sample(pts, k), n = S.length, L = [], R = [], W = i => { const u = i / (n - 1); if (typeof w === 'function') return w(u); const x = u * (w.length - 1), j = Math.min(w.length - 2, Math.floor(x)); return mix(w[j], w[j + 1], SHAPE.ease(x - j)); };
    let ax = 0, ay = 0, bx = 0, by = 0;
    for (let i = 0; i < n; i++) { const a = S[Math.max(0, i - 1)], b = S[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, r = W(i) / 2, nx = -dy / l * r, ny = dx / l * r; L.push([S[i][0] + nx, S[i][1] + ny]); R.push([S[i][0] - nx, S[i][1] - ny]); if (!i) { ax = dx / l; ay = dy / l; } if (i === n - 1) { bx = dx / l; by = dy / l; } }
    const p = new Path2D(), r0 = W(0) / 2, r1 = W(n - 1) / 2; p.moveTo(...L[0]); for (let i = 1; i < n; i++) p.lineTo(...L[i]);
    if (round && r1 > 0.4) p.arc(S[n - 1][0], S[n - 1][1], r1, Math.atan2(bx, -by), Math.atan2(-bx, by), true);
    for (let i = n - 1; i >= 0; i--) p.lineTo(...R[i]);
    if (round && r0 > 0.4) p.arc(S[0][0], S[0][1], r0, Math.atan2(-ax, ay), Math.atan2(ax, -ay), true);
    p.closePath(); return p;
  }
  /* an ink line that swells and tapers like a pen */
  A.ink = (g, pts, w = 4, color = '#2A1A26', o = {}) => { if (!o.raw) w *= 0.35 + 0.65 * LW; const a = o.a ?? 0.1, b = o.b ?? 0.1, m = o.m ?? 0.5; g.fillStyle = color; g.fill(tube(pts, u => w * (u < m ? mix(a, 1, SHAPE.ease(u / m)) : mix(1, b, SHAPE.ease((u - m) / (1 - m)))), o.k || 8, false)); };
  Object.assign(A, { curve, tube, sample });
  let LW = 1;   /* line weight: thinner in close-ups, set per figure */
  const clip = (g, p, f) => { g.save(); g.clip(p); f(); g.restore(); };
  /* line around a shape, a little heavier on the side away from the light */
  const outline = (g, p, col, w, L) => { g.strokeStyle = col; g.lineJoin = 'round'; g.lineCap = 'round'; w *= LW; g.lineWidth = w * 2; g.stroke(p); g.save(); g.translate(-L.dir * w * 0.34, w * 0.4); g.stroke(p); g.restore(); };
  function part(g, p, T, L, o = {}) {
    if (o.line !== 0) outline(g, p, o.ink || T.i, o.line || 2.6, L); g.fillStyle = T.b; g.fill(p);
    if (o.shade) clip(g, p, () => { g.fillStyle = T.s; o.shade(); });
  }

  /* ---------- characters ---------- */
  const EXPR = {
    neutral:    { brow: 0, lift: 0, open: 1, low: 0, mouth: 'close', smile: 0.15 },
    happy:      { brow: -0.1, lift: 5, open: 0.92, low: 0.28, mouth: 'smile', smile: 1, blush: 0.5 },
    laugh:      { brow: -0.15, lift: 7, open: 0, arc: 1, low: 0, mouth: 'laugh', smile: 1, blush: 0.7 },
    soft:       { brow: -0.2, lift: 2, open: 0.8, low: 0.12, mouth: 'close', smile: 0.7, blush: 0.35 },
    sad:        { brow: -0.75, lift: 1, open: 0.78, low: 0, mouth: 'close', smile: -0.6 },
    cry:        { brow: -0.95, lift: 0, open: 0.62, low: 0.3, mouth: 'wobble', smile: -0.9, tears: 1, blush: 0.4 },
    angry:      { brow: 1, lift: -6, open: 0.84, low: 0.1, mouth: 'close', smile: -0.7, iris: 0.92 },
    shout:      { brow: 1.1, lift: -7, open: 0.96, low: 0.12, mouth: 'shout', smile: -0.2, iris: 0.82 },
    grit:       { brow: 1.05, lift: -7, open: 0.7, low: 0.32, mouth: 'grit', smile: -0.3, iris: 0.9 },
    determined: { brow: 0.7, lift: -4, open: 0.86, low: 0.08, mouth: 'close', smile: 0.05, iris: 0.96 },
    smirk:      { brow: 0.55, lift: -2, open: 0.74, low: 0.2, mouth: 'smirk', smile: 0.8 },
    shock:      { brow: -0.3, lift: 13, open: 1.16, low: -0.1, mouth: 'o', smile: 0, iris: 0.62 },
    calm:       { brow: -0.05, lift: 0, open: 0.62, low: 0.05, mouth: 'close', smile: 0.1 },
    asleep:     { brow: -0.1, lift: 0, open: 0, low: 0, mouth: 'close', smile: 0.2 },
    shy:        { brow: -0.5, lift: 3, open: 0.74, low: 0.12, mouth: 'wobble', smile: 0.2, blush: 1 },
  };
  A.expressions = Object.keys(EXPR);
  const mixE = (a, b, e) => { const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[k], y = b[k]; o[k] = typeof (x ?? y) === 'number' ? mix(x ?? (k === 'iris' ? 1 : 0), y ?? (k === 'iris' ? 1 : 0), e) : e < 0.5 ? x : y; } return o; };
  /* expr: a name, or [from, to, 0..1] */
  const expr = e => (Array.isArray(e) ? mixE(EXPR[e[0]] || EXPR.neutral, EXPR[e[1]] || EXPR.neutral, c01(e[2])) : EXPR[e] || EXPR.neutral);

  /* hair: tips of the fringe [u, v] from the character's right (screen left) to the left, side strands [u, length, width], what hangs behind */
  const HAIR = {
    /* [u, v of the tip, v of the notch after it]; the last value of a style is the way the strands fall */
    fringe: {
      swept:  [[-66, 18, -34], [-47, 0, -22], [-24, 13, -48], [3, -3, -30], [22, 9, -52], [43, -8, -26], [64, 24, 0]],
      blunt:  [[-68, 14, -20], [-50, 1, -12], [-33, 3, -34], [-16, 1, -10], [1, 4, -36], [18, 1, -12], [35, 3, -30], [51, 1, -16], [68, 14, 0]],
      parted: [[-72, 40, 0], [-60, 22, -20], [-42, -4, -58], [2, -40, -66], [30, -14, -44], [54, 12, -8], [70, 38, 0]],
      wild:   [[-70, 26, -24], [-50, 0, -38], [-30, 20, -52], [-8, -6, -40], [10, 24, -56], [32, -4, -34], [50, 14, -20], [70, 24, 0]],
      up:     [[-72, 4, -44], [-48, -34, -70], [-20, -50, -76], [8, -40, -74], [32, -52, -66], [54, -30, -40], [72, 4, 0]],
    },
    fall: { swept: 6, blunt: 1, parted: 3, wild: 5, up: 4 },
    side: { none: [], short: [[76, 50, 22]], long: [[77, 128, 21], [70, 84, 12]], full: [[78, 72, 28], [68, 108, 15]] },
    back: { short: 0, bob: 120, medium: 190, long: 380, ponytail: 0, twin: 0, spiky: 0 },
  };
  const deep = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' ? deep(a[k], b[k]) : b[k]; return o; };
  const DEF = {
    name: '', build: 'slim', skin: '#FFE3D3', ink: '#33202C', seed: 1,
    face: { jaw: 1, eye: 1, chin: 1 },
    eyes: { color: '#4A78C8', shape: 'round', lash: 1 },
    hair: { color: '#4A3340', style: 'bob', fringe: 'swept', side: 'short', ahoge: false, spikes: 9, volume: 1, shine: 0.32, tie: '#D8495B' },
    outfit: { top: 'blazer', color: '#2F3A5C', shirt: '#F6F4F2', trim: '#C94A55', bottom: 'skirt', bottomColor: '#39456B', shoes: '#4A342E', socks: '#2A2D3A', scarf: null, cape: null, glove: null },
  };
  /* build: head-to-body proportions; hip height, shoulder and waist half widths, limb widths */
  const BUILD = {
    slim:  { sh: 78, chest: 60, waist: 46, hip: 60, torso: 256, up: 134, fore: 128, thigh: 232, shin: 236, arm: [39, 31, 24], leg: [66, 44, 31], neck: 34 },
    male:  { sh: 114, chest: 92, waist: 70, hip: 68, torso: 304, up: 166, fore: 156, thigh: 274, shin: 276, arm: [58, 47, 36], leg: [84, 61, 45], neck: 52 },
    heavy: { sh: 150, chest: 128, waist: 106, hip: 92, torso: 336, up: 180, fore: 166, thigh: 270, shin: 270, arm: [82, 68, 52], leg: [108, 80, 58], neck: 76 },
    child: { sh: 56, chest: 46, waist: 42, hip: 46, torso: 178, up: 86, fore: 80, thigh: 122, shin: 122, arm: [32, 27, 22], leg: [48, 38, 30], neck: 30 },
  };

  /* ---------- own parts: attach in the character sheet, or in a pose (null there takes a part off) ----------
     Every part is a function (g, K); K = { C, P, L, J, B, t, pr, tones, part, ink, curve, tube, clip, css, mul }.
     back    behind everything, origin at the neck              body    on the torso, origin at the hip, up is negative, leans with it
     neck    over torso and scarf, origin at the neck           head    instead of face and hair, origin at the middle of the head
     face    on the face, under the fringe                      front   over the hair, both like head; K.pr(u, v, z) turns a point with the head
     gripN/F under the fingers of a hand, armN/F over the sleeve and hand: origin at the wrist, x runs on along the forearm
     legN/F  at the ankle, y runs on along the shin */
  const own = (C, P, name) => (P.attach && name in P.attach ? P.attach[name] : C.attach && C.attach[name]);
  function hook(name, g, C, B, P, J, L, x = {}) {
    const f = own(C, P, name); if (!f) return false; g.save();
    f(g, { C, B, P, J, L, t: P.t, curve, tube, css, mul, tones: c => tones(c, L), clip: (p, fn) => clip(g, p, fn), part: (p, c, o) => part(g, p, typeof c === 'string' ? tones(c, L) : c, L, o), ink: (pts, w, c, o) => A.ink(g, pts, w, c, o), ...x }); g.restore(); return true;
  }

  A.character = function (def) {
    const C = deep(DEF, def), B = { ...(BUILD[C.build] || BUILD.slim), ...(C.body || {}) };   /* body: own proportions on top of the build */
     let layer = null;
    const api = { def: C, build: B };
    api.joints = p => fk(p, B);
    /* own canvas first: the edge light needs the silhouette of the whole figure */
    api.draw = function (g, pose, F = {}) {
      LW = Math.max(0.5, Math.min(1.7, Math.pow(pose.s || 1, -0.45)));
      const L0 = light(pose.light || F.light), L = pose.flip ? { ...L0, dir: -L0.dir } : L0, cv = g.canvas, P = { t: 0, x: 0, y: 0, s: 1, yaw: 0, pitch: 0, roll: 0, wind: 0.3, look: [0, 0], alpha: 1, ...pose }; if (pose.t === undefined && F.t !== undefined) P.t = F.t;
      if (P.flat) { g.save(); place(g, P); figure(g, C, B, P, L, F); g.restore(); return api; }
      if (!layer || layer.width !== cv.width || layer.height !== cv.height) { layer = document.createElement('canvas'); layer.width = cv.width; layer.height = cv.height; }
      const q = layer.getContext('2d'); q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, layer.width, layer.height); q.setTransform(g.getTransform()); place(q, P); figure(q, C, B, P, L, F);
      const k = Math.abs(q.getTransform().d) || 1;
      if (L0.rim && P.rim !== 0) edge(layer, L0.rim, (P.rimW || L0.rimW || 4) * LW * k, L0.dir, P.rim ?? 0.9, 2.7 * LW * k);
      if (P.fill) { q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-atop'; q.fillStyle = P.fill; q.globalAlpha = P.fillA ?? 1; q.fillRect(0, 0, layer.width, layer.height); q.globalCompositeOperation = 'source-over'; q.globalAlpha = 1; }
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha *= P.alpha; if (P.op) g.globalCompositeOperation = P.op; if (P.blur) g.filter = `blur(${P.blur * k}px)`; g.drawImage(layer, 0, 0); g.restore(); return api;
    };
    return api;
  };
  function place(g, P) { g.translate(P.x, P.y); g.rotate((P.turn || 0) * RAD); g.scale(P.s * (P.flip ? -1 : 1) * (P.sx || 1), P.s * (P.sy || 1)); }
  let _e1 = null;
  /* light along the edges that face the lamp: the figure minus itself moved away from the light */
  function edge(cv, color, w, dir, a, skip = 0) {
    if (!_e1 || _e1.width !== cv.width || _e1.height !== cv.height) { _e1 = document.createElement('canvas'); _e1.width = cv.width; _e1.height = cv.height; }
    const q = _e1.getContext('2d'); q.globalCompositeOperation = 'copy'; q.drawImage(cv, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = color; q.fillRect(0, 0, cv.width, cv.height); q.globalCompositeOperation = 'destination-in'; q.drawImage(cv, -dir * skip, skip * 0.7); q.globalCompositeOperation = 'destination-out'; q.drawImage(cv, -dir * (w + skip), (w + skip) * 0.6); q.globalCompositeOperation = 'source-over'; const m = Math.ceil(w + skip) + 1; q.clearRect(0, 0, cv.width, m); q.clearRect(dir > 0 ? cv.width - m : 0, 0, m, cv.height);
    const o = cv.getContext('2d'); o.save(); o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-atop'; o.globalAlpha = a; o.drawImage(_e1, 0, 0); o.restore();
  }

  /* ---------- the skeleton: angles in degrees, 0 = hanging down, positive = to the front (the way the figure looks) ---------- */
  function fk(P, B) {
    const J = {}, dir = a => [Math.sin(a * RAD), Math.cos(a * RAD)], add = (p, d, l) => [p[0] + d[0] * l, p[1] + d[1] * l], lean = P.lean || 0, up = [Math.sin(lean * RAD), -Math.cos(lean * RAD)], side = [Math.cos(lean * RAD), Math.sin(lean * RAD)], b = Math.cos((P.body ?? 0.5) * 0.9);
    J.hip = [P.hx || 0, P.hy || 0]; J.neck = add(J.hip, up, B.torso * (1 - (P.crouch || 0) * 0.04)); J.up = up; J.side = side; J.b = b;
    const shy = add(J.neck, up, -20 - B.arm[0] * 0.5), sw = B.sh * b * 0.84, rs = P.shrug || 0;
    J.shN = add(add(shy, side, -sw + (P.reachN || 0)), up, rs * 14); J.shF = add(add(shy, side, sw * 0.9 + (P.reachF || 0)), up, rs * 14);
    const aN = P.armN || [-8, 10], aF = P.armF || [8, 10];
    J.elN = add(J.shN, dir(aN[0] + lean * 0.4), B.up); J.haN = add(J.elN, dir(aN[0] + aN[1] + lean * 0.4), B.fore); J.wN = aN[0] + aN[1] + lean * 0.4;
    J.elF = add(J.shF, dir(aF[0] + lean * 0.4), B.up); J.haF = add(J.elF, dir(aF[0] + aF[1] + lean * 0.4), B.fore); J.wF = aF[0] + aF[1] + lean * 0.4;
    const hw = B.hip * 0.5 * b, lN = P.legN || [-4, 0], lF = P.legF || [5, 0];
    J.hiN = add(J.hip, side, -hw); J.hiF = add(J.hip, side, hw); J.knN = add(J.hiN, dir(lN[0]), B.thigh); J.anN = add(J.knN, dir(lN[0] - lN[1]), B.shin); J.knF = add(J.hiF, dir(lF[0]), B.thigh); J.anF = add(J.knF, dir(lF[0] - lF[1]), B.shin);
    const h = add(J.neck, [Math.sin((lean * 0.5 + (P.nod || 0)) * RAD), -Math.cos((lean * 0.5 + (P.nod || 0)) * RAD)], 118); J.head = h; return J;
  }
  A.fk = fk;

  /* wind that travels down through hair and cloth: 0 at the root, growing to the tip */
  const blow = (P, C, k = 1) => (x, y, root, len, ph = 0) => {
    const d = Math.max(0, (y - root) / len), t = P.t, w = P.wind || 0, a = Math.pow(d, 1.5) * k, g = Math.sin(TAU * (0.55 * t - d * 0.42) + C.seed + ph) * 0.6 + Math.sin(TAU * (0.93 * t - d * 0.75) + C.seed * 2.1 + ph * 1.7) * 0.4, lag = (P.lagX || 0) * a * 0.9;
    return [x + a * (w * 150 + (14 + Math.abs(w) * 44) * g) + lag, y - a * (Math.abs(w) * 62 + Math.abs(w) * 16 * g) + (P.lagY || 0) * a * 0.9];
  };
  A.blow = blow;

  function figure(g, C, B, P, L, F) {
    const J = fk(P, B), bust = P.crop === 'bust' || P.crop === 'head';
    if (P.anchor === 'head' || (bust && P.anchor !== 'hip')) g.translate(-J.head[0], -J.head[1]); else if (P.anchor === 'feet') g.translate(0, -Math.max(J.anN[1], J.anF[1]) - 26);
    const breathe = Math.sin(TAU * 0.27 * P.t + C.seed) * (P.breath ?? 1), sk = tones(C.skin, L), O = C.outfit, bl = blow(P, C);
    J.head = [J.head[0], J.head[1] - breathe * 1.6];
    g.save(); g.translate(...J.neck); hook('back', g, C, B, P, J, L); g.restore();
    if (O.cape) cape(g, C, B, P, J, L);
    const masked = !!own(C, P, 'head'); if (!masked) hairBack(g, C, P, J, L);
    if (P.crop !== 'head') {
      if (O.top === 'coat' && !bust) tails(g, C, B, P, J, L, 0);
      if (!P.armFfront) arm(g, C, B, P, J, L, 'F', sk);
      if (!bust) { leg(g, C, B, P, J, L, 'F', sk); leg(g, C, B, P, J, L, 'N', sk); }
      if (O.top === 'coat' && !bust) tails(g, C, B, P, J, L, 1);
      torso(g, C, B, P, J, L, sk, breathe, bl);
      g.save(); g.translate(...J.hip); g.rotate((P.lean || 0) * RAD); hook('body', g, C, B, P, J, L); g.restore();
    } else neck(g, C, B, P, J, L, sk);
    if (O.scarf) scarf(g, C, B, P, J, L);
    if (P.crop !== 'head' && P.armNback) arm(g, C, B, P, J, L, 'N', sk);
    g.save(); g.translate(...J.neck); hook('neck', g, C, B, P, J, L); g.restore();
    g.save(); g.translate(J.head[0], J.head[1]); g.rotate((P.roll || 0) * RAD + (P.lean || 0) * 0.35 * RAD);
    if (masked) hook('head', g, C, B, P, J, L, { pr: proj(P) }); else head(g, C, P, L, sk, B, J);
    hook('front', g, C, B, P, J, L, { pr: proj(P) }); g.restore();
    if (P.crop !== 'head') { if (P.armFfront) arm(g, C, B, P, J, L, 'F', sk); if (!P.armNback) arm(g, C, B, P, J, L, 'N', sk); }
  }

  /* ---------- body ---------- */
  /* a limb of two straight bones with a short bend at the joint */
  const bone = (a, j, b) => { const m = (p, q, u) => [mix(p[0], q[0], u), mix(p[1], q[1], u)]; return [a, m(a, j, 0.45), m(a, j, 0.86), m(j, b, 0.14), m(j, b, 0.5), b]; }, bw = (w, calf = 1) => [w[0], mix(w[0], w[1], 0.4), w[1] * 1.02, w[1], mix(w[1], w[2], 0.42) * calf, w[2]];
  function neck(g, C, B, P, J, L, sk) {
    const n = J.neck, h = J.head, w = B.neck, x = mix(h[0], n[0], 0.2) + (P.yaw || 0) * -6, p = curve([[x - w * 0.5, h[1] + 58, 1], [x - w * 0.5, h[1] + 96], [n[0] - w * 0.86, n[1] + 14, 1], [n[0] + w * 0.86, n[1] + 14, 1], [x + w * 0.5, h[1] + 96], [x + w * 0.5, h[1] + 58, 1]]);
    part(g, p, sk, L, { ink: C.ink, line: 2.2, shade: () => { g.fill(curve([[x - w, h[1] + 40, 1], [x + w, h[1] + 40, 1], [x + w, h[1] + 100], [x + 4 - L.dir * 8, h[1] + 122], [x - w, h[1] + 104]])); } });
  }
  function torso(g, C, B, P, J, L, sk, br, bl) {
    const O = C.outfit, T = tones(O.color, L), S = tones(O.shirt, L), R = tones(O.trim, L), b = J.b, y = u => -B.torso + u, turn = (P.body ?? 0.5) * 16;   /* local: origin hip, up is negative */
    neck(g, C, B, P, J, L, sk);
    g.save(); g.translate(...J.hip); g.rotate((P.lean || 0) * RAD); const ch = br * 1.5, sh = B.sh * b;
    const loose = O.top === 'hoodie' ? 14 : O.top === 'coat' ? 8 : 4, hem = O.top === 'hoodie' ? 22 : O.top === 'coat' ? 18 : 20;
    const body = curve([[-B.neck * 0.72 - 3, y(0), 1], [-sh * 0.62, y(12)], [-sh - 2, y(32)], [-B.chest * b - loose - ch, y(92)], [-B.waist * b - loose, y(B.torso * 0.66)], [-B.hip * b - loose, hem, 1], [B.hip * b * 0.94 + loose, hem, 1], [B.waist * b * 0.94 + loose, y(B.torso * 0.66)], [B.chest * b * 0.96 + loose + ch, y(92)], [sh * 0.94, y(32)], [sh * 0.6, y(12)], [B.neck * 0.72 + 3, y(0), 1]]);
    part(g, body, T, L, { shade: () => {
      const d = -L.dir; g.fill(curve([[d * B.chest * 0.34, y(40)], [d * B.waist * 0.42, y(B.torso * 0.62)], [d * B.hip * 0.36, hem + 8, 1], [d * 220, hem + 8, 1], [d * 220, y(-10), 1], [d * B.sh * 0.72, y(14)]]));
          } });
    const line = (pts, w = 2.6) => A.ink(g, pts, w, T.i), cx = turn;
    if (O.top === 'blazer' || O.top === 'coat') {
      const v = O.top === 'coat' ? 118 : 96, sp = curve([[-B.neck * 0.72, y(-4), 1], [cx * 0.45, y(24), 1], [B.neck * 0.74, y(-4), 1], [cx, y(v), 1]]); g.fillStyle = S.b; g.fill(sp);
      clip(g, sp, () => { g.fillStyle = S.s; g.fill(curve([[-60, y(-10), 1], [60, y(-10), 1], [40, y(26)], [-L.dir * 6, y(46)], [-40, y(26)]])); });
      g.fillStyle = sk.s; g.fill(curve([[-B.neck * 0.6, y(-6), 1], [B.neck * 0.6, y(-6), 1], [cx * 0.45, y(26), 1]]));
      for (const s of [-1, 1]) part(g, curve([[s * B.neck * 0.62, y(-16), 1], [s * B.neck * 1.02, y(-4), 1], [s * B.neck * 0.78 + cx * 0.3, y(34), 1], [cx * 0.45, y(20), 1]]), S, L, { line: 1.8, ink: css(mul(C.ink, L.key)) });
      if (O.trim) {
        if (O.tie === 'ribbon') { const q = [[cx * 0.6, y(28)]], z = q[0]; for (const s of [-1, 1]) part(g, curve([[z[0], z[1], 1], [z[0] + s * 26, z[1] - 13], [z[0] + s * 30, z[1] + 13], [z[0], z[1] + 5, 1]]), R, L, { line: 1.8 }); for (const s of [-1, 1]) part(g, tube([[z[0], z[1]], [z[0] + s * 10, z[1] + 22], [z[0] + s * 13, z[1] + 44]], [7, 11, 9], 6, false), R, L, { line: 1.6 }); part(g, curve([[z[0] - 7, z[1] - 6], [z[0] + 7, z[1] - 6], [z[0] + 6, z[1] + 8], [z[0] - 6, z[1] + 8]]), R, L, { line: 1.6 }); }
        else { part(g, curve([[cx * 0.45 - 8, y(8), 1], [cx * 0.45 + 8, y(8), 1], [cx * 0.52 + 6, y(24), 1], [cx * 0.52 - 6, y(24), 1]]), R, L, { line: 1.6 }); part(g, curve([[cx * 0.52 - 6, y(24), 1], [cx * 0.52 + 6, y(24), 1], [cx + 9, y(v - 14), 1], [cx, y(v + 2), 1], [cx - 9, y(v - 14), 1]]), R, L, { line: 1.6 }); }
      }
      for (const s of [-1, 1]) { const e = s < 0 ? 1 : 0.92, lap = curve([[s * B.neck * 0.62, y(-8), 1], [s * B.neck * 1.24 * e, y(10), 1], [s * B.chest * 0.72 * e + cx * 0.2, y(58), 1], [s * B.chest * 0.5 * e + cx * 0.3, y(62), 1], [cx, y(v + 4), 1]]); part(g, lap, { ...T, b: s === -L.dir ? T.s : T.b }, L, { line: 2 }); }
      line([[cx, y(v + 4)], [cx + 3, y(B.torso * 0.66)], [cx + 1, hem]], 3);
      g.fillStyle = R.b; for (const q of [0.62, 0.78]) { g.beginPath(); g.arc(cx + 10, y(B.torso * q), 4.2, 0, TAU); g.fill(); }
      if (O.top === 'coat') { const by = y(B.torso * 0.74), bw = B.waist * b + loose + 8, belt = curve([[-bw, by, 1], [0, by + 7], [bw, by - 1, 1], [bw, by + 19, 1], [0, by + 27], [-bw, by + 20, 1]]); clip(g, body, () => { part(g, belt, R, L, { line: 2 }); }); part(g, curve([[cx - 13, by + 1, 1], [cx + 13, by + 1, 1], [cx + 13, by + 29, 1], [cx - 13, by + 29, 1]]), tones('#E3C46A', L), L, { line: 2 }); }
    } else if (O.top === 'hoodie') {
      part(g, curve([[-B.neck * 1.5, y(6)], [-B.neck * 1.1, y(-20)], [0, y(4)], [B.neck * 1.1, y(-20)], [B.neck * 1.5, y(6)], [B.neck * 0.8, y(36)], [cx * 0.5, y(46), 1], [-B.neck * 0.8, y(36)]]), T, L, { shade: () => { g.fill(curve([[-B.neck, y(-18), 1], [B.neck, y(-18), 1], [B.neck * 0.7, y(16)], [cx * 0.5, y(30)], [-B.neck * 0.7, y(16)]])); } });
      for (const s of [-1, 1]) { const sw = Math.sin(TAU * 0.6 * P.t + s) * 3 + (P.lagX || 0) * 0.1; A.ink(g, [[cx * 0.5 + s * 15, y(38)], [cx * 0.5 + s * 17 + sw * 0.5, y(62)], [cx * 0.5 + s * 16 + sw, y(88)]], 5, S.b, { a: 1, b: 1 }); }
      const po = curve([[-B.waist * 0.62 + cx, y(B.torso * 0.68), 1], [B.waist * 0.62 + cx, y(B.torso * 0.68), 1], [B.waist * 0.86 + cx, y(B.torso * 0.9), 1], [-B.waist * 0.86 + cx, y(B.torso * 0.9), 1]]); g.strokeStyle = T.i; g.lineWidth = 2.4; g.stroke(po);
      if (O.trim) { g.fillStyle = R.b; clip(g, body, () => g.fillRect(-200, y(B.torso * 0.44), 400, 16)); }
    } else {   /* stand collar with one row of buttons, or a plain shirt */
      const co = curve([[-B.neck * 0.8, y(-22), 1], [cx * 0.4, y(-4)], [B.neck * 0.8, y(-22), 1], [B.neck * 0.94, y(8), 1], [cx * 0.5, y(26)], [-B.neck * 0.94, y(8), 1]]); part(g, co, T, L, { line: 2.2 }); line([[cx * 0.5, y(24)], [cx + 2, y(120)], [cx + 1, hem]], 2.6);
      g.fillStyle = R.b; for (let q = 0.18; q < 0.98; q += 0.19) { g.beginPath(); g.arc(cx * 0.9 - 9, y(B.torso * q), 4.6, 0, TAU); g.fill(); }
    }
    line([[-B.chest * b * 0.92, y(88)], [-B.chest * b * 0.62, y(104)], [-B.chest * b * 0.42, y(100)]], 2.4); line([[B.waist * b * 0.9, y(B.torso * 0.6)], [B.waist * b * 0.56, y(B.torso * 0.66)], [B.waist * b * 0.4, y(B.torso * 0.64)]], 2.2);
    g.restore();
    if (O.bottom === 'skirt' && P.crop !== 'bust') skirt(g, C, B, P, J, L);
  }
  function skirt(g, C, B, P, J, L) {
    const T = tones(C.outfit.bottomColor, L), w = B.hip * J.b + 7, len = C.outfit.skirt || 118, bl = blow(P, C, 0.55), h = J.hip, n = 7, top = [[h[0] - w * 0.86, h[1] - 12, 1], [h[0] + w * 0.84, h[1] - 12, 1]], bot = [], sp = Math.abs((P.legN || [0])[0] - (P.legF || [0])[0]) * 0.5;
    for (let i = n; i >= 0; i--) { const u = i / n * 2 - 1, q = bl(h[0] + u * (w * 1.5 + sp), h[1] + len + (1 - u * u) * 9, h[1], len, u * 1.4); bot.push([q[0], q[1] + (i % 2 ? 5 : -3), 1]); }
    const p = curve([...top, ...bot]); part(g, p, T, L, { shade: () => { for (let i = 0; i < n; i += 2) { const a = bot[i], b = bot[i + 1], u = i / n * 2 - 1; g.fill(curve([[h[0] - u * w * 0.8, h[1] - 12, 1], [a[0], a[1], 1], [mix(a[0], b[0], 0.72), mix(a[1], b[1], 0.72), 1]])); } } });
    for (let i = 1; i < n; i++) { const u = 1 - i / n * 2; A.ink(g, [[h[0] + u * w * 0.8, h[1] - 6], [mix(h[0] + u * w * 0.8, bot[i][0], 0.5), h[1] + len * 0.48], [bot[i][0], bot[i][1]]], 2.4, T.i, { a: 0.3, b: 0.6 }); }
  }
  function arm(g, C, B, P, J, L, k, sk) {
    const O = C.outfit, s = J['sh' + k], e = J['el' + k], h = J['ha' + k], far = k === 'F', T0 = tones(O.color, L), T = far ? { ...T0, b: css(lerpC(hex2(T0.b), hex2(T0.s), 0.55)) } : T0, loose = O.top === 'hoodie' ? 1.24 : O.top === 'coat' ? 1.16 : 1.06, w = B.arm.map(v => v * loose);
    const d = [h[0] - e[0], h[1] - e[1]], l = Math.hypot(...d) || 1, cuff = [h[0] - d[0] / l * 12, h[1] - d[1] / l * 12];
    const at = n => { g.save(); g.translate(...h); g.rotate(Math.atan2(d[1], d[0])); hook(n + k, g, C, B, P, J, L, { far }); g.restore(); }; at('grip');
    if (P['hand' + k] !== 'none') hand(g, C, P, L, h, Math.atan2(d[1], d[0]), (P['hand' + k] || 'relax'), sk, B.arm[2] * 1.02, far);
    const q = tube(bone(s, e, cuff), bw([w[0], w[1] * 1.03, w[2] * 1.18]), 6), io = far ? -1 : 1, jx = s[0] + J.side[0] * io * w[0] * 0.46 + J.up[0] * w[0] * 0.2, jy = s[1] + J.side[1] * io * w[0] * 0.46 + J.up[1] * w[0] * 0.2;
    g.save(); const hole = new Path2D(); hole.rect(-4000, -4000, 8000, 8000); hole.arc(jx, jy, w[0] * 0.44, 0, TAU); g.clip(hole, 'evenodd'); outline(g, q, T.i, 2.6, L); g.restore();
    part(g, q, T, L, { line: 0, shade: () => { const o = -L.dir * w[0] * 0.34; g.fill(tube(bone([s[0] + o, s[1] + 14], [e[0] + o, e[1] + 6], [cuff[0] + o * 0.8, cuff[1] + 6]), bw([w[0] * 0.86, w[1] * 0.8, w[2] * 0.8]), 6)); } });
    if (O.top === 'coat' || O.top === 'blazer') { const nx = -d[1] / l, ny = d[0] / l, r = w[2] * 0.6, c = [cuff[0] - d[0] / l * 8, cuff[1] - d[1] / l * 8]; A.ink(g, [[c[0] + nx * r, c[1] + ny * r], [c[0] + d[0] / l * 3, c[1] + d[1] / l * 3], [c[0] - nx * r, c[1] - ny * r]], O.top === 'coat' ? 7 : 3, O.top === 'coat' ? tones(O.trim, L).b : T.i, { a: 0.9, b: 0.9 }); }
    const m = [e[0] - (h[0] - s[0]) / 40, e[1]]; A.ink(g, [[m[0] - w[1] * 0.3, m[1] - 9], [m[0] + 1, m[1] - 1], [m[0] + w[1] * 0.22, m[1] - 6]], 2.4, T.i); A.ink(g, [[m[0] - w[1] * 0.22, m[1] + 8], [m[0] + 5, m[1] + 9], [m[0] + w[1] * 0.3, m[1] + 2]], 2, T.i);
    at('arm');
  }
  const hex2 = c => (c[0] === '#' ? hex(c) : c.match(/[\d.]+/g).slice(0, 3).map(Number));
  function hand(g, C, P, L, h, ang, kind, sk, w, far) {
    const G = C.outfit.glove ? tones(C.outfit.glove, L) : sk, T = far ? { ...G, b: css(lerpC(hex2(G.b), hex2(G.s), 0.45)) } : G, ink = C.outfit.glove ? G.i : C.ink, u = w / 26; g.save(); g.translate(...h); g.rotate(ang); g.scale(u, u * (far ? -1 : 1));
    const fin = (pts, r) => tube(pts, r, 6), draw = L2 => { for (const p of L2) outline(g, p, ink, 1.9, L); g.fillStyle = T.b; for (const p of L2) g.fill(p); };
    if (kind === 'fist') { const p = curve([[-8, -13], [14, -17], [31, -13], [35, 2], [29, 15], [8, 16], [-8, 12]]); draw([p]); clip(g, p, () => { g.fillStyle = T.s; g.fill(curve([[2, 6], [20, 4], [40, 6], [36, 24, 1], [-10, 24, 1]])); }); for (const x of [14, 21, 28]) A.ink(g, [[x, -14], [x + 2, -6], [x + 1, 2]], 1.8, ink); draw([fin([[6, 12], [17, 12], [25, 7]], [11, 11, 8])]); }
    else if (kind === 'open') { draw([curve([[-8, -11], [8, -15], [24, -13], [26, 11], [8, 14], [-8, 11]]), fin([[20, -11], [36, -20], [50, -25]], [9, 8, 5]), fin([[23, -5], [42, -9], [58, -10]], [9.5, 8.5, 5]), fin([[24, 2], [43, 3], [58, 5]], [9.5, 8.5, 5]), fin([[22, 9], [37, 14], [48, 19]], [9, 7.5, 5]), fin([[4, 11], [14, 25], [26, 32]], [11, 9, 6])]); }
    else if (kind === 'point') { draw([curve([[-8, -13], [14, -15], [28, -12], [30, 12], [8, 15], [-8, 12]]), fin([[20, -9], [42, -11], [62, -12]], [10, 9, 6])]); for (const x of [16, 23]) A.ink(g, [[x, 0], [x + 9, 1], [x + 11, 7]], 1.8, ink); }
    else if (kind === 'sign') { draw([curve([[-8, -13], [14, -16], [28, -13], [31, 8], [24, 15], [6, 15], [-8, 12]]), fin([[18, -10], [42, -13], [66, -13]], [10.5, 9.5, 6.5]), fin([[21, -3], [44, -6], [70, -15]], [10.5, 9.5, 6]), fin([[8, 13], [24, 12], [34, 5]], [11, 10, 7])]); for (const x of [18, 25]) A.ink(g, [[x, 4], [x + 8, 6], [x + 9, 12]], 1.8, ink); }   /* two crossed fingers up, the rest folded */
    else if (kind === 'flick') { draw([curve([[-8, -12], [12, -15], [27, -12], [30, 10], [8, 14], [-8, 12]]), fin([[20, -9], [38, -20], [46, -8]], [10, 9, 6]), fin([[8, 12], [26, 8], [44, -4]], [11, 10, 7]), fin([[24, 2], [42, 8], [56, 14]], [9.5, 8.5, 5]), fin([[22, 9], [36, 18], [48, 26]], [9, 7.5, 5])]); }
    else if (kind === 'grip') { draw([curve([[-8, -13], [12, -17], [28, -14], [31, 4], [24, 15], [6, 15], [-8, 12]])]); for (const x of [10, 18, 25]) A.ink(g, [[x, -15], [x + 2, -4], [x + 1, 8]], 1.8, ink); }
    else { draw([curve([[-8, -11], [10, -14], [26, -12], [30, 0], [24, 11], [8, 12], [-8, 11]]), fin([[20, -9], [36, -9], [46, -3]], [9, 8.5, 5]), fin([[23, -3], [40, -2], [50, 4]], [9.5, 8.5, 5]), fin([[23, 3], [38, 5], [46, 11]], [9.5, 8, 5]), fin([[6, 9], [18, 16], [29, 17]], [10, 8.5, 5.5])]); }
    g.restore();
  }
  function leg(g, C, B, P, J, L, k, sk) {
    const O = C.outfit, a = J['hi' + k], n = J['kn' + k], f = J['an' + k], far = k === 'F', w = B.leg, sh = tones(O.shoes, L), dim = T => (far ? { ...T, b: css(lerpC(hex2(T.b), hex2(T.s), 0.6)) } : T), d = [f[0] - n[0], f[1] - n[1]], l = Math.hypot(...d) || 1, ang = Math.atan2(d[1], d[0]) - Math.PI / 2, fa = P['foot' + k] ?? (Math.abs(ang) > 0.9 ? ang * 0.75 : ang * 0.25);
    const shade = (T, W) => () => { const o = -L.dir * W[0] * 0.3; g.fill(tube(bone([a[0] + o, a[1] - 4], [n[0] + o, n[1]], [f[0] + o, f[1] + 8]), bw(W.map(v => v * 0.84), 1.08), 6)); };
    if (O.bottom === 'pants') { const T = dim(tones(O.bottomColor, L)), W = [w[0] * 1.08, w[1] * 1.12, w[2] * 1.16]; part(g, tube(bone(a, n, f), bw(W), 6), T, L, { shade: shade(T, W) }); A.ink(g, [[n[0] - W[1] * 0.3, n[1] - 8], [n[0] + 3, n[1]], [n[0] + W[1] * 0.34, n[1] - 5]], 2.6, T.i); A.ink(g, [[n[0] - W[1] * 0.2, n[1] + 10], [n[0] + 6, n[1] + 12]], 2.2, T.i); }
    else { const T = dim(sk); part(g, tube(bone(a, n, f), bw(w, 1.14), 6), T, L, { ink: C.ink, line: 2.3, shade: shade(T, w) }); if (O.socks) { const S = dim(tones(O.socks, L)), top = O.sockTop ?? 0.25, q = [n[0] + d[0] * top, n[1] + d[1] * top]; part(g, tube([q, [mix(q[0], f[0], 0.5), mix(q[1], f[1], 0.5)], f], [w[1] * 0.98, w[1] * 0.86, w[2] * 1.02], 8), S, L, { shade: () => { const o = -L.dir * w[1] * 0.32; g.fill(tube([[q[0] + o, q[1]], [f[0] + o, f[1]]], [w[1] * 0.7, w[2] * 0.8], 6)); } }); } }
    g.save(); g.translate(...f); g.rotate(fa); g.scale(w[2] / 32, w[2] / 32); const boot = O.boots, p = curve([[-19, boot ? -46 : -13, 1], [19, boot ? -46 : -13, 1], [20, 2], [40, 12], [52, 22], [52, 32, 1], [-20, 32, 1], [-23, 10]]); part(g, p, dim(sh), L, { shade: () => g.fill(curve([[-30, 14, 1], [10, 12], [60, 26, 1], [60, 40, 1], [-30, 40, 1]])) }); g.fillStyle = sh.i; g.fillRect(-21, 29, 74, 6); g.restore();
    g.save(); g.translate(...f); g.rotate(ang); hook('leg' + k, g, C, B, P, J, L, { far }); g.restore();
  }
  /* cloth that hangs from the waist of a coat, a scarf, a cape */
  function tails(g, C, B, P, J, L, front) {
    const T = tones(C.outfit.color, L), h = J.hip, w = B.hip * J.b + 14, len = C.outfit.coatLength || 360, wl = J.up, top = u => [h[0] + J.side[0] * u * w + wl[0] * 50, h[1] + J.side[1] * u * w + wl[1] * 50];
    const spread = Math.max(0, ((P.legF || [0])[0] - (P.legN || [0])[0]) / 60);
    const panel = (u0, u1, k, ph, TT) => {
      const bl = blow(P, C, 1.1), n = 3, bot = []; for (let i = n; i >= 0; i--) { const u = mix(u0, u1, i / n), q = bl(h[0] + u * w * (1.45 + spread * 0.5), h[1] + len * k + (i % 2 ? 10 : -8), h[1], len, u + ph); bot.push([q[0], q[1], 1]); }
      const m1 = bl(h[0] + u1 * w * 1.2, h[1] + len * 0.5 * k, h[1], len, u1 + ph), m0 = bl(h[0] + u0 * w * 1.2, h[1] + len * 0.5 * k, h[1], len, u0 + ph), a = top(u0), b = top(u1);
      part(g, curve([[...a, 1], [...b, 1], m1, ...bot, m0]), TT, L, { shade: () => { g.fill(curve([[...a, 1], [mix(a[0], b[0], 0.35), a[1], 1], bot[n - 1], bot[n], m0])); g.fill(curve([[mix(a[0], b[0], 0.72), b[1] + 40, 1], bot[1], [mix(bot[1][0], bot[0][0], 0.5), mix(bot[1][1], bot[0][1], 0.5), 1]])); } });
      A.ink(g, [[mix(a[0], b[0], 0.5), h[1] + 20], [mix(m0[0], m1[0], 0.5), mix(m0[1], m1[1], 0.5)], [mix(bot[1][0], bot[2][0], 0.5), mix(bot[1][1], bot[2][1], 0.5) - 30]], 2.6, T.i, { b: 0.1 });
    };
    if (!front) panel(-1.02, 1.02, 1, 0, { b: T.s, s: T.d, i: T.i }); else { panel(0.46, 1.0, 0.9, 0.8, { ...T, b: css(lerpC(hex2(T.b), hex2(T.s), 0.5)) }); panel(-1.0, -0.2, 0.94, -0.4, T); }
  }
  function cape(g, C, B, P, J, L) {
    const T = tones(C.outfit.cape, L), n0 = J.neck, w = B.sh * J.b + 10, len = C.outfit.capeLength || 560, bl = blow(P, C, 1.5), bot = [], n = 7;
    for (let i = n; i >= 0; i--) { const u = i / n * 2 - 1, q = bl(n0[0] + u * w * 1.5, n0[1] + len + (i % 2 ? 18 : -10), n0[1], len, u); bot.push([...q, 1]); }
    part(g, curve([[n0[0] - w * 0.5, n0[1] - 4], [n0[0] + w * 0.5, n0[1] - 4], [n0[0] + w, n0[1] + 34], bl(n0[0] + w * 1.2, n0[1] + len * 0.5, n0[1], len, 0.6), ...bot, bl(n0[0] - w * 1.2, n0[1] + len * 0.5, n0[1], len, -0.6), [n0[0] - w, n0[1] + 34]]), T, L, { shade: () => { for (let i = 0; i < n; i += 2) g.fill(curve([[n0[0] + (0.5 - i / n) * w, n0[1] + 20, 1], bot[i], bot[i + 1]])); } });
  }
  function scarf(g, C, B, P, J, L) {
    const T = tones(C.outfit.scarf, L), n = J.neck, w = B.neck * 1.32, k = P.wind || 0, dir = k >= 0 ? 1 : -1;
    for (const [j, len] of [[0, 270], [1, 205]]) {
      const pts = [], N = 9; for (let i = 0; i <= N; i++) { const u = i / N, a = Math.min(1.45, Math.abs(k) * 1.5), ph = TAU * (0.8 * P.t * (1 + Math.abs(k) * 0.6) - u * 0.85) + j * 1.3, sw = Math.sin(ph) * u * (12 + 26 * Math.abs(k)); pts.push([n[0] - dir * w * 0.5 + dir * Math.sin(a) * len * u - Math.cos(a) * sw + (P.lagX || 0) * u * 0.8 - (1 - Math.abs(dir * Math.sin(a))) * j * 14, n[1] - 4 + j * 9 + Math.cos(a) * len * u + Math.sin(a) * sw + u * u * 22 * (1 - Math.min(1, Math.abs(k))) + (P.lagY || 0) * u * 0.8]); }
      const p = tube(pts, u => 30 + 16 * u, 5, false); part(g, p, j ? T : { ...T, b: T.s, s: T.d }, L, { shade: () => g.fill(tube(pts.map(([x, y]) => [x, y + 15]), u => 18 + 8 * u, 5, false)) });
    }
    part(g, curve([[n[0] - w * 1.06, n[1] - 10], [n[0] - w * 0.72, n[1] - 36], [n[0], n[1] - 24], [n[0] + w * 0.74, n[1] - 38], [n[0] + w * 1.06, n[1] - 10], [n[0] + w * 0.8, n[1] + 14], [n[0], n[1] + 27], [n[0] - w * 0.8, n[1] + 14]]), T, L, { shade: () => g.fill(curve([[n[0] - w * 1.2, n[1] - 44, 1], [n[0] + w * 1.2, n[1] - 44, 1], [n[0] + w * 0.9, n[1] - 12], [n[0], n[1] - 1], [n[0] - w * 0.9, n[1] - 12]])) });
    A.ink(g, [[n[0] - w * 0.8, n[1] - 4], [n[0] - 4, n[1] + 11], [n[0] + w * 0.6, n[1] + 3]], 2.6, T.i);
  }

  /* ---------- head ---------- */
  const TURN = 0.62;   /* radians at yaw = 1 */
  const proj = P => (u, v, z) => { const a = (P.yaw || 0) * TURN, p = (P.pitch || 0) * 0.42, x = u * Math.cos(a) + z * Math.sin(a), zz = -u * Math.sin(a) + z * Math.cos(a); return [x, v * Math.cos(p) - zz * Math.sin(p), zz]; };
  const FRONT = [[-73, -30], [-76, 4], [-70, 34], [-53, 63], [-27, 86], [0, 98], [27, 86], [53, 63], [70, 34], [76, 4], [73, -30]];
  const THREE = [[-76, -30], [-73, 6], [-62, 38], [-40, 67], [-8, 89], [23, 100], [43, 90], [57, 66], [66, 38], [59, 9], [68, -30]];
  function faceShape(C, P) {
    const y = P.yaw || 0, a = Math.min(1, Math.abs(y)), s = y < 0 ? -1 : 1, j = C.face.jaw, ch = C.face.chin, pt = P.pitch || 0;
    return FRONT.map((f, i) => { const q = THREE[i], v = mix(f[1], q[1], a), wide = v > 30 ? mix(1, j, (v - 30) / 60) : 1; return [s * mix(s < 0 ? -FRONT[i][0] * -1 : f[0], q[0], a) * wide, (v > 60 ? 60 + (v - 60) * ch : v) - (v > 20 ? pt * 13 * (v / 100) : 0)]; });
  }
  function head(g, C, P, L, sk, B, J) {
    const pr = proj(P), E = { ...expr(P.expr) }; for (const k of ['brow', 'lift', 'open', 'low', 'smile', 'blush', 'tears', 'iris']) if (P[k] !== undefined) E[k] = P[k];
    const y = P.yaw || 0, face = curve(faceShape(C, P)), near = y >= 0 ? -1 : 1, H = tones(C.hair.color, L);
    const ear = s => { const q = pr(s * 77, 20, -6), w = 13 * (0.45 + 0.55 * Math.abs(Math.sin((y * TURN) + (s < 0 ? -1.1 : 1.1)))), p = curve([[q[0] - s * w * 0.5, q[1] - 20], [q[0] + s * w, q[1] - 22], [q[0] + s * w * 1.15, q[1] - 2], [q[0] + s * w * 0.4, q[1] + 19], [q[0] - s * w * 0.5, q[1] + 16]]); part(g, p, sk, L, { ink: C.ink, line: 2, shade: () => { g.beginPath(); g.ellipse(q[0] + s * w * 0.3, q[1], w * 0.5, 13, 0, 0, TAU); g.fill(); } }); };
    ear(-near);
    if (Math.abs(y) < 0.25) ear(near);
    part(g, face, sk, L, { ink: C.ink, line: 2.5, shade: () => {
      const d = -L.dir; g.fill(curve([[d * 58 + y * 16, -60, 1], [d * 62 + y * 16, 0], [d * 56 + y * 14, 40], [d * 26 + y * 22, 82], [y * 20 - d * 6, 106, 1], [d * 130, 106, 1], [d * 130, -60, 1]]));
      g.save(); g.translate(-L.dir * 3, 13); g.fill(fringePath(C, P, pr)); g.restore();   /* the fringe throws a shadow on the forehead */
    } });
    if (Math.abs(y) >= 0.25) ear(near);
    /* blush, nose, mouth */
    if (E.blush) for (const s of [-1, 1]) { const q = pr(s * 45, 45, 34), f = 0.62 + 0.38 * Math.cos(y * TURN + s * 0.5); g.save(); g.translate(q[0], q[1]); g.scale(f, 1); clipFace(g, face, q, f, () => { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 20); gr.addColorStop(0, css(mul('#FF6E78', L.key), 0.55 * E.blush)); gr.addColorStop(1, css(mul('#FF6E78', L.key), 0)); g.scale(1.25, 0.72); g.fillStyle = gr; g.fillRect(-22, -22, 44, 44); }); if (E.blush > 0.6) for (const k of [-1, 0, 1]) A.ink(g, [[k * 8 + 3, -6], [k * 8 - 3, 6]], 2, css(mul('#E8545E', L.key), 0.75)); g.restore(); }
    const n = pr(0, 44, 68), nb = pr(0, 26, 50), sd = Math.abs(y) < 0.12 ? -L.dir : Math.sign(y);
    if (Math.abs(y) < 0.3) { g.fillStyle = sk.s; g.fill(curve([[n[0] - 1, n[1] - 5, 1], [n[0] + sd * 6, n[1] + 1], [n[0], n[1] + 4, 1]])); A.ink(g, [[n[0] - 3, n[1] + 3], [n[0], n[1] + 4.6], [n[0] + 3, n[1] + 3]], 1.8, C.ink); }
    else { g.fillStyle = sk.s; g.fill(curve([[mix(nb[0], n[0], 0.5), mix(nb[1], n[1], 0.4), 1], [n[0] - sd * 1, n[1] - 1], [n[0] - sd * 7, n[1] + 5, 1], [n[0] - sd * 9, n[1] + 1]])); A.ink(g, [[n[0] - sd * 3.4, n[1] - 9], [n[0], n[1]], [n[0] - sd * 5, n[1] + 4]], 2.3, C.ink, { a: 0.1, b: 0.3, m: 0.6 }); }
    mouth(g, C, P, L, sk, E, pr);
    for (const s of [near, -near]) eye(g, C, P, L, s, E, pr, face, sk);
    const covered = C.eyewear && C.eyewear.kind === 'blindfold' && (P.lift || 0) < 0.5;
    hook('face', g, C, B, P, J, L, { pr }); if (C.eyewear && P.eyewear !== false) eyewear(g, C, P, L, pr);
    hairFront(g, C, P, L, pr, H);
    if (!covered) {   /* eyes and brows show through the fringe */
      g.save(); g.clip(fringePath(C, P, pr)); g.globalAlpha *= 0.3; for (const s of [near, -near]) eye(g, C, P, L, s, E, pr, face, sk, true); g.restore();
      for (const s of [-1, 1]) brow(g, C, P, L, s, E, pr);
    }
    if (E.tears) tears(g, C, P, pr, E);
    if (P.sweat) { const q = pr(near * 62, -26 + (P.t * 14) % 16, 40), p = curve([[q[0], q[1] - 15, 1], [q[0] + 8, q[1] + 3], [q[0], q[1] + 11], [q[0] - 8, q[1] + 3]]); part(g, p, { b: '#DDF2FF', s: '#A9D4F2', i: '#4B7FA6' }, L, { line: 1.8 }); }
    if (P.shadowEyes) clip(g, face, () => { const gr = g.createLinearGradient(0, -40, 0, 48); gr.addColorStop(0, css('#1A1226', 0.92 * P.shadowEyes)); gr.addColorStop(0.72, css('#1A1226', 0.72 * P.shadowEyes)); gr.addColorStop(1, css('#1A1226', 0)); g.fillStyle = gr; g.fillRect(-120, -80, 240, 140); });
  }
  /* eyewear: { kind: 'blindfold' | 'glasses' | 'shades' | 'patch', color, lens, round, side }; pose lift 0..1 pushes it up to the forehead */
  function eyewear(g, C, P, L, pr) {
    const W = C.eyewear, T = tones(W.color || '#1B1A22', L), up = (P.lift || 0) * 62, y = P.yaw || 0, z = u => Math.sqrt(Math.max(0, 80 * 80 - u * u)) * 0.62, row = (v, us) => us.map(u => { const q = pr(u, v, z(u)); return [q[0], q[1] - up]; });
    if (W.kind === 'blindfold') {
      const us = [-79, -60, -34, 0, 34, 60, 79], a = row(-15, us), b = row(35, us); a.forEach((p, i) => { p[1] -= 3 * Math.cos((i - 3) / 3 * 1.4); }); b[3][1] -= 5;   /* it follows the bridge of the nose */
      const p = curve([[...a[0], 1], ...a.slice(1, -1), [...a[6], 1], [...b[6], 1], ...b.slice(1, -1).reverse(), [...b[0], 1]]);
      part(g, p, T, L, { line: 2.4, shade: () => { const d = -L.dir; g.fill(curve([[d * 26 + y * 16, -40 - up, 1], [d * 40 + y * 16, 10 - up], [d * 24 + y * 18, 50 - up, 1], [d * 130, 50 - up, 1], [d * 130, -40 - up, 1]])); } });
      for (const [v, l] of [[4, 0.9], [18, 0.7]]) { const q = row(v, [-70, -46, -20]).map(([x, w]) => [x, w]); A.ink(g, L.dir < 0 ? q : row(v, [70, 46, 20]), 2.4 * l, css(lerpC(hex2(T.b), [255, 255, 255], 0.22))); }
      return;
    }
    if (W.kind === 'patch') { const s = W.side || 1, c = pr(s * 35, 17, 46); part(g, curve([[c[0] - 24, c[1] - 20 - up], [c[0] + 24, c[1] - 20 - up], [c[0] + 20, c[1] + 20 - up], [c[0], c[1] + 28 - up], [c[0] - 20, c[1] + 20 - up]]), T, L); A.ink(g, row(-22, [-78, -30, 10, 50, 80]).map(([x, v], i) => [x, v + s * (i - 2) * 6]), 6, T.b, { a: 1, b: 1 }); return; }
    const dark = W.kind === 'shades', lens = W.lens || (dark ? '#14141C' : '#DDF0FF');
    for (const s of [-1, 1]) {
      const c = pr(s * 35, 19, 50), f = mix(1, Math.cos(y * TURN + s * 0.44) / Math.cos(0.44), 0.7), r = W.round ? [24, 24] : [28, 20], p = new Path2D(); p.ellipse(c[0], c[1] - up, r[0] * f, r[1], 0, 0, TAU);
      g.fillStyle = css(mul(lens, L.key), dark ? 0.93 : 0.28); g.fill(p); clip(g, p, () => { g.fillStyle = `rgba(255,255,255,${dark ? 0.3 : 0.55})`; g.fill(curve([[c[0] - 14 * f, c[1] - 26 - up, 1], [c[0] - 2 * f, c[1] - 26 - up, 1], [c[0] - 16 * f, c[1] + 26 - up, 1], [c[0] - 26 * f, c[1] + 26 - up, 1]])); });
      g.strokeStyle = T.b; g.lineWidth = 4.2 * LW; g.stroke(p); const e = pr(s * 78, 12, 0); A.ink(g, [[c[0] + s * r[0] * f, c[1] - 4 - up], [e[0], e[1] - up]], 4, T.b, { a: 1, b: 0.8 });
    }
    const a = pr(-10, 16, 60), b = pr(10, 16, 60); A.ink(g, [[a[0], a[1] - up], [(a[0] + b[0]) / 2, a[1] - 5 - up], [b[0], b[1] - up]], 4.4, T.b, { a: 1, b: 1 });
  }
  const clipFace = (g, face, q, f, fn) => { fn(); };

  function eye(g, C, P, L, s, E, pr, face, sk, ghost) {
    const Y = C.eyes, k = C.face.eye, c = pr(s * 35, 17, 40), y = P.yaw || 0, fs = mix(1, Math.cos(y * TURN + s * 0.44) / Math.cos(0.44), 0.62), sharp = Y.shape === 'sharp', soft = Y.shape === 'soft';
    const wx = (sharp ? 1.06 : 1) * k * fs * s, hy = k * (sharp ? 0.80 : soft ? 0.92 : 1), op = Math.max(0, E.open * (P.blink === undefined ? 1 : 1 - P.blink)), lk = P.look || [0, 0];
    const up0 = sharp ? [[-20, 5], [-11, -12], [2, -18], [14, -15], [23, -4]] : soft ? [[-20, 6], [-11, -14], [1, -21], [13, -14], [22, 4]] : [[-19, 6], [-12, -14], [0, -22], [12, -17], [21, -1]], lo0 = sharp ? [[23, -4], [15, 12], [0, 16], [-13, 12], [-20, 5]] : [[21, -1], [16, 14], [1, 20], [-13, 15], [-19, 6]];
    const lowY = x => 17 - (x * x) / 34, sh = v => v * hy, X = x => c[0] + x * wx, Yy = v => c[1] + sh(v);
    const lid = up0.map(([x, v]) => [x, mix(lowY(x) * 0.62, v, Math.min(1.2, op))]), low = lo0.map(([x, v]) => [x, v - E.low * 9 * (1 - Math.abs(x) / 26)]);
    const ink = css(mul(lerpC(C.ink, C.hair.color, 0.12), [L.key[0] * 0.8, L.key[1] * 0.75, L.key[2] * 0.85])), W = Math.abs(wx);
    if (op < 0.12) {
      const arc = E.arc ? [[-20, 9], [-9, -3], [2, -6], [12, -2], [21, 10]] : [[-20, 3], [-9, 11], [2, 13], [12, 10], [22, 1]], q = arc.map(([x, v]) => [X(x), Yy(v)]); A.ink(g, q, 6.4 * k, ink, { a: 0.3, b: 0.35, m: 0.62 }); if (!E.arc && Y.lash) { A.ink(g, [[X(17), Yy(6)], [X(25), Yy(9)]], 4 * k, ink, { a: 1, m: 0.05 }); A.ink(g, [[X(10), Yy(11)], [X(15), Yy(17)]], 3.4 * k, ink, { a: 1, m: 0.05 }); } return;
    }
    const white = curve([...lid.map(([x, v]) => [X(x), Yy(v)]), ...low.slice(1, -1).map(([x, v]) => [X(x), Yy(v)])].map((p, i) => (i === 0 || i === 4 ? [...p, 1] : p)));
    if (!ghost) { g.fillStyle = css(mul('#FFFFFF', lerpC2(L.key, [1, 1, 1], 0.35))); g.fill(white); }
    if (!ghost) clip(g, white, () => {
      const ir = (E.iris ?? 1), rx = (sharp ? 12.4 : 14.6) * ir * k * mix(1, Math.abs(fs), 0.85), ry = (sharp ? 16.5 : 20) * ir * k * (sharp ? 0.94 : 1), ix = c[0] + (lk[0] * 7.5 + y * 2.4) * k, iy = c[1] + (lk[1] * 6 - (P.pitch || 0) * 2 + (sharp ? -1 : 0)) * k, col = mul(Y.color, lerpC2(L.key, [1, 1, 1], 0.4));
      g.fillStyle = css(mul(col, [0.34, 0.30, 0.42])); g.beginPath(); g.ellipse(ix, iy, rx + 1.8, ry + 1.8, 0, 0, TAU); g.fill();
      const ip = new Path2D(); ip.ellipse(ix, iy, rx, ry, 0, 0, TAU);
      clip(g, ip, () => {
        const gr = g.createLinearGradient(0, iy - ry, 0, iy + ry); gr.addColorStop(0, css(mul(col, [0.36, 0.32, 0.46]))); gr.addColorStop(0.42, css(mul(col, [0.72, 0.68, 0.78]))); gr.addColorStop(0.66, css(col)); gr.addColorStop(1, css(lerpC(col, '#FFFFFF', 0.42))); g.fillStyle = gr; g.fillRect(ix - rx, iy - ry, rx * 2, ry * 2);
        g.fillStyle = css(lerpC(col, '#FFFFFF', 0.55), 0.8); g.beginPath(); g.ellipse(ix, iy + ry * 1.12, rx * 0.86, ry * 0.52, 0, 0, TAU); g.fill();
        g.fillStyle = css(mul(col, [0.16, 0.13, 0.22])); g.beginPath(); g.ellipse(ix, iy + ry * 0.02, rx * 0.44, ry * 0.46, 0, 0, TAU); g.fill();
        g.fillStyle = css(mul(col, [0.22, 0.18, 0.32]), 0.62); g.beginPath(); g.ellipse(ix, iy - ry * 1.02, rx * 1.3, ry * 0.74, 0, 0, TAU); g.fill();
      });
      g.fillStyle = css(mul('#8E86B4', L.key), 0.42); g.fill(curve([[X(-26), Yy(-34), 1], [X(28), Yy(-34), 1], ...lid.slice().reverse().map(([x, v]) => [X(x), Yy(v + 8)])]));   /* the lid throws a shadow */
      const tw = 1 + 0.06 * Math.sin(P.t * 9 + s), hx = ix + L.dir * rx * 0.40; g.fillStyle = '#FFFFFF'; g.beginPath(); g.ellipse(hx, iy - ry * 0.40, rx * 0.36 * tw, ry * 0.27 * tw, -0.35 * L.dir, 0, TAU); g.fill(); g.beginPath(); g.ellipse(ix - L.dir * rx * 0.42, iy + ry * 0.46, rx * 0.17, ry * 0.12, 0, 0, TAU); g.fill();
      if (E.tears) { g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.ellipse(c[0], Yy(17), W * 17, 5 * k, 0, 0, TAU); g.fill(); }
    });
    /* lashes: one heavy stroke that grows to the outside, with flicks */
    const pt = lid.map(([x, v]) => [X(x), Yy(v - 1.6)]), lw = (sharp ? 7.2 : 8) * k * (Y.lash ? 1 : 0.82); A.ink(g, [...pt, [X(sharp ? 29 : 25), Yy(lid[4][1] + (sharp ? -4 : 2))]], lw, ink, { a: 0.28, b: 0.06, m: 0.74 });
    if (Y.lash > 0) { const [ox, oy] = lid[4], [px, py] = lid[3]; A.ink(g, [[X(ox - 4), Yy(oy - 5)], [X(ox + 4), Yy(oy - 7)], [X(ox + 9), Yy(oy - 12)]], 5 * k * Y.lash, ink, { a: 1, m: 0.05 }); A.ink(g, [[X(px + 1), Yy(py - 2)], [X(px + 8), Yy(py - 9)]], 4 * k * Y.lash, ink, { a: 1, m: 0.05 }); }
    A.ink(g, [low[1], low[2], [low[3][0] + 4, low[3][1]]].map(([x, v]) => [X(x), Yy(v + 1)]), 2.5 * k, ink, { a: 0.7, b: 0.05, m: 0.2 });
    if (op > 0.45) A.ink(g, [[X(-12), Yy(lid[1][1] - 9)], [X(2), Yy(lid[2][1] - 9)], [X(17), Yy(lid[3][1] - 7)]], 2 * k, sk.d === undefined ? ink : css(mul(C.ink, L.key), 0.55));
  }
  const lerpC2 = (a, b, e) => a.map((v, i) => mix(v, b[i], e));
  function brow(g, C, P, L, s, E, pr) {
    const k = C.face.eye, lift = E.lift + (P['brow' + (s < 0 ? 'R' : 'L')] || 0), c = pr(s * 36, -18 - lift, 44), y = P.yaw || 0, f = mix(1, Math.cos(y * TURN + s * 0.44) / Math.cos(0.44), 0.62) * s, a = E.brow * 11, w = C.build === 'slim' || C.build === 'child' ? 5 : 8, col = css(mul(lerpC(C.hair.color, C.ink, 0.7), L.key));
    A.ink(g, [[c[0] - 19 * f, c[1] + a * 0.85 + 2], [c[0] - 3 * f, c[1] - 3 - Math.min(0, a) * 0.2], [c[0] + 20 * f, c[1] - a * 0.6 + 3]], w * k, col, { a: 0.55, b: 0.08, m: 0.34 });
    if (E.brow > 0.85) A.ink(g, [[pr(s * 7, -12, 48)[0], c[1] + 6], [pr(s * 5, 0, 48)[0], c[1] + 16]], 2.2, css(mul(C.ink, L.key), 0.7));
  }
  function mouth(g, C, P, L, sk, E, pr) {
    let m = P.mouth && P.mouth !== 'auto' ? P.mouth : E.mouth; const c = pr(0, 68, 50), y = P.yaw || 0, f = mix(1, Math.cos(y * TURN), 0.75), sm = E.smile, ink = css(mul(C.ink, L.key)), X = x => c[0] + x * f + (x * x) * 0.004 * -Math.sign(y) * Math.abs(y), Y = v => c[1] + v, IN = css(mul('#7A2A38', L.key)), TG = css(mul('#E8737C', L.key)), WH = css(mul('#FFFDFB', L.key));
    const line = (w, d, t = 3) => A.ink(g, [[X(-w), Y(-d)], [X(-w * 0.4), Y(d * 0.5)], [X(w * 0.4), Y(d * 0.5)], [X(w), Y(-d)]], t, ink, { a: 0.35, b: 0.35 });
    const open = (pts, tongue, teeth) => { const p = curve(pts.map(q => [X(q[0]), Y(q[1]), q[2]])); outline(g, p, ink, 1.7, L); g.fillStyle = IN; g.fill(p); clip(g, p, () => { if (tongue) { g.fillStyle = TG; g.beginPath(); g.ellipse(X(0), Y(tongue[0]), tongue[1] * f, tongue[2], 0, 0, TAU); g.fill(); } if (teeth) { g.fillStyle = WH; g.fillRect(X(-40) - 10, Y(-40), 120, 40 + teeth); } }); };
    if (m === 'close') line(12, sm * 3.6);
    else if (m === 'smile') { line(18, 5.4 * sm, 3.2); }
    else if (m === 'smirk') A.ink(g, [[X(-12), Y(2)], [X(2), Y(3)], [X(12), Y(0)], [X(19), Y(-7)]], 3.2, ink, { a: 0.3, b: 0.3 });
    else if (m === 'laugh') open([[-22, -8, 1], [0, -4], [22, -8, 1], [15, 11], [0, 18], [-15, 11]], [15, 13, 8], -2);
    else if (m === 'a') open([[-13, -7, 1], [0, -9], [13, -7, 1], [12, 8], [0, 15], [-12, 8]], [13, 9, 6], -5);
    else if (m === 'i') open([[-15, -3, 1], [0, -4], [15, -3, 1], [10, 5], [0, 6], [-10, 5]], null, 1);
    else if (m === 'u') open([[-6, 0], [0, -5], [6, 0], [0, 6]], null, 0);
    else if (m === 'e') open([[-13, -4, 1], [0, -6], [13, -4, 1], [9, 6], [0, 9], [-9, 6]], [9, 7, 4], -3);
    else if (m === 'o') open([[-8, 1], [0, -9], [8, 1], [0, 13]], [12, 5, 4], 0);
    else if (m === 'shout') open([[-20, -11, 1], [0, -14], [20, -11, 1], [18, 12], [0, 25], [-18, 12]], [22, 13, 9], -8);
    else if (m === 'grit') { const p = curve([[-19, -6, 1], [0, -8], [19, -6, 1], [17, 8, 1], [0, 9], [-17, 8, 1]].map(q => [X(q[0]), Y(q[1]), q[2]])); outline(g, p, ink, 1.8, L); g.fillStyle = WH; g.fill(p); A.ink(g, [[X(-17), Y(1)], [X(0), Y(0)], [X(17), Y(1)]], 2, ink, { a: 1, b: 1 }); for (const x of [-10, -3, 4, 11]) A.ink(g, [[X(x), Y(-7)], [X(x), Y(8)]], 1.4, ink, { a: 1, b: 1 }); }
    else if (m === 'wobble') A.ink(g, [[X(-13), Y(1)], [X(-6), Y(-3)], [X(0), Y(1)], [X(6), Y(-3)], [X(13), Y(1)]], 3, ink, { a: 0.4, b: 0.4 });
    if (m === 'close' || m === 'smile') { g.fillStyle = css(mul(C.skin, L.shade), 0.8); g.beginPath(); g.ellipse(X(0), Y(10), 7 * f, 1.8, 0, 0, TAU); g.fill(); }
  }
  function tears(g, C, P, pr, E) { for (const s of [-1, 1]) { const u = (P.t * 0.6 + (s > 0 ? 0.35 : 0)) % 1, a = pr(s * 43, 36, 36), b = pr(s * 46, 82, 28), x = mix(a[0], b[0], u), y = mix(a[1], b[1], u * u); g.fillStyle = `rgba(214,238,255,${0.9 * E.tears})`; g.fill(tube([a, [mix(a[0], b[0], u * 0.5), mix(a[1], b[1], u * 0.5)], [x, y]], [3, 5, 9], 6)); g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 1.6, y - 1, 1.9, 0, TAU); g.fill(); } }

  /* ---------- hair ---------- */
  const LAST = { tips: [], notches: [] };
  function fringePath(C, P, pr) {
    const H = C.hair, own = Array.isArray(H.fringe), tips = own ? H.fringe : HAIR.fringe[H.fringe] || HAIR.fringe.swept, fall = H.fall ?? (own ? 4 : HAIR.fall[H.fringe] ?? 4), vol = H.volume, bl = blow(P, C, 0.16), Z = u => Math.sqrt(Math.max(0, 92 * 92 - u * u)) * 0.56, y = P.yaw || 0, back = -13 * y, pts = [], pt = P.pitch || 0;
    const top = [[-91, -8], [-92, -44], [-72, -90], [-36, -116], [4, -122], [42, -115], [76, -88], [93, -44], [91, -8]].map(([x, v]) => [x * (v < -30 ? vol : 1) + back * (v < -20 ? 1 : 0.6), v * (v < -60 ? vol : 1) - pt * (v < -60 ? -5 : 6)]); pts.push(...top.slice().reverse());   /* from the left over the crown to the right */
    const P2 = [], add = (u, v, z, ph, tip) => { const q = pr(u, v, z), w = tip ? bl(q[0], q[1], -90, 110, ph) : q; P2.push([w[0], w[1], 1]); };
    LAST.notches = []; LAST.tips = [];
    /* the hair in front of the ears closes the gap between crown and fringe */
    add(-90, 30, -4, 7, true); add(-84, -2, 4, 7, false); add(-80, 44, 12, 8, true); add(-74, -14, 20, 8, false);
    tips.forEach(([u, v, nv], i) => { add(u, v, Z(u), i * 0.9, true); LAST.tips.push(P2[P2.length - 1]); if (i < tips.length - 1) { const m = (u + tips[i + 1][0]) / 2; add(m, nv, Z(m), 0, false); LAST.notches.push([...P2[P2.length - 1].slice(0, 2), m]); } });
    add(74, -14, 20, 8, false); add(80, 42, 12, 8, true); add(84, -2, 4, 7, false); add(90, 28, -4, 7, true);
    const all = [pts[pts.length - 1], ...P2, pts[0]], o = [...pts];
    for (let i = 1; i < all.length; i++) { const a = all[i - 1], b = all[i], down = b[1] > a[1]; o.push([(a[0] + b[0]) / 2 + fall + (down ? -2.4 : 2.4), (a[1] + b[1]) / 2 + 2]); if (i < all.length - 1) o.push(b); }
    return curve(o);
  }
  const lock = (g, pts, w, H, L, line = 2.4) => part(g, tube(pts, w, 8, false), H, L, { line });

  function hairBack(g, C, P, J, L) {
    const H = C.hair, T0 = tones(H.color, L), T = { b: T0.s, s: T0.d, i: T0.i }, len = Array.isArray(H.back) ? 0 : H.length ?? HAIR.back[H.style] ?? 0, y = P.yaw || 0, r = (P.roll || 0) * RAD + (P.lean || 0) * 0.35 * RAD, h = J.head, rot = (x, v) => [h[0] + x * Math.cos(r) - v * Math.sin(r), h[1] + x * Math.sin(r) + v * Math.cos(r)], bk = -16 * y;
    if (H.style === 'spiky') return spikes(g, C, P, L, T, rot, bk);
    const skull = [[-92 + bk, -20], [-74 + bk, -88], [0 + bk, -120], [74 + bk, -88], [92 + bk, -20]];
    if (len > 0) {
      const bl = blow(P, C), n = Math.max(6, Math.round(len / 34)), w = H.volume * (len > 250 ? 1.16 : 1.08), side = s => [0.32, 0.66].map(u => { const q = rot(s * mix(94, 98 * w, u) + bk, mix(0, len, u) + 10); return bl(q[0], q[1], h[1], len, s * 0.5); }), bot = [];
      for (let i = n; i >= 0; i--) { const u = i / n * 2 - 1, tip = i % 2 === 0, q = rot(u * (len > 250 ? 96 : 92) * w + bk, len - Math.pow(Math.abs(u), 2) * len * 0.10 + (tip ? 14 : -26 - len * 0.05)), z = bl(q[0], q[1], h[1], len, u * 1.5); bot.push([z[0], z[1], 1]); }
      const p = curve([...skull.map(([x, v]) => rot(x, v)), ...side(1), ...bot, ...side(-1).reverse()]);
      part(g, p, T, L, { shade: () => { for (let i = 1; i < bot.length - 1; i += 2) { const a = rot((1 - i / n * 2) * 60 + bk, 0); g.fill(tube([[a[0], a[1]], [mix(a[0], bot[i][0], 0.5) + 6, mix(a[1], bot[i][1], 0.5)], bot[i + 1] || bot[i]], [30, 26, 4], 8, false)); } } });
      for (let i = 1; i < bot.length - 1; i += 2) { const a = rot((1 - i / n * 2) * 74 + bk, 30); A.ink(g, [a, [mix(a[0], bot[i][0], 0.55), mix(a[1], bot[i][1], 0.55)], bot[i]], 2.4, T.i, { a: 0.05, b: 0.7, m: 0.8 }); }
    } else { part(g, curve([...skull.map(([x, v]) => rot(x, v)), rot(84 + bk, 44), rot(58 + bk, 78), rot(30 + bk, 66), rot(0 + bk, 86), rot(-30 + bk, 66), rot(-58 + bk, 80), rot(-84 + bk, 44)].map((q, i) => (i === 6 || i === 8 || i === 10 ? [...q, 1] : q))), T, L); }
    const tail = (bx, by, L0, ang, w, ph) => {
      const b = rot(bx, by), k = P.wind || 0, pts = [], N = 10; for (let i = 0; i <= N; i++) { const u = i / N, a = ang * RAD + k * 1.15 * u, f = Math.sin(TAU * (0.6 * P.t - u * 0.7) + ph) * u * (10 + 26 * Math.abs(k)); pts.push([b[0] + Math.sin(a) * L0 * u + f + Math.sin(ang * RAD) * 40 * Math.sin(u * Math.PI) + (P.lagX || 0) * u * 0.9, b[1] + Math.cos(a) * L0 * u - Math.sin(u * Math.PI) * 18 * Math.abs(Math.sin(ang * RAD)) + (P.lagY || 0) * u * 0.9]); }
      const W = u => w * (u < 0.35 ? mix(0.5, 1, SHAPE.ease(u / 0.35)) : mix(1, 0.03, Math.pow((u - 0.35) / 0.65, 1.5))); lock(g, pts, W, { ...T, b: T0.b }, L); clip(g, tube(pts, W, 8, false), () => { g.fillStyle = T.b; g.fill(tube(pts.map(([x, v]) => [x - L.dir * w * 0.32, v + 4]), u => W(u) * 0.6, 8, false)); }); for (const o of [-0.2, 0.16]) A.ink(g, pts.slice(1, 9).map(([x, v], i) => [x + o * w * (1 - i / 10), v]), 2.2, T.i); part(g, curve([rotp(b, -13, -7, ang), rotp(b, 13, -7, ang), rotp(b, 14, 9, ang), rotp(b, -14, 9, ang)]), tones(H.tie, L), L, { line: 2 });
    };
    if (H.style === 'ponytail') tail(-52 * (y >= 0 ? 1 : -1) * (0.35 + Math.abs(y) * 0.65) + bk, -84, H.length || 260, (y >= 0 ? -1 : 1) * 24, 74, 0);
    if (H.style === 'twin') { tail(-88 + bk, -44, H.length || 290, -14, 62, 0); tail(88 + bk, -44, H.length || 290, 14, 62, 1.6); }
  }
  const rotp = (b, x, y, a) => [b[0] + x * Math.cos(-a * RAD) - y * Math.sin(-a * RAD), b[1] + x * Math.sin(-a * RAD) + y * Math.cos(-a * RAD)];
  /* hair that stands up: strands around the skull, each with its own bend */
  function spikes(g, C, P, L, T, rot, bk) {
    const H = C.hair, R = A.rng(C.seed * 13 + 5), n = H.spikes, all = [], k = P.wind || 0, lift = P.power || 0;
    for (let i = 0; i < n; i++) { const u = i / (n - 1), a = mix(-205, 25, u) * RAD, l = (62 + R() * 34) * H.volume * (1 - 0.32 * Math.abs(u - 0.5) * 2 * 0.6) * (1 + lift * 0.35), b = a + (R() - 0.5) * 0.4 + (u < 0.5 ? -0.12 : 0.12) * (1 - lift), wob = (Math.sin(TAU * (0.7 + lift * 2.2) * P.t + i * 1.7) * (0.05 + Math.abs(k) * 0.08 + lift * 0.07)) + k * 0.4; const root = [Math.cos(a) * 62 + bk, Math.sin(a) * 76 - 24], end = a + (b - a) + wob - lift * 0.4 * Math.sin(a + Math.PI / 2); all.push([rot(...root), rot(root[0] + Math.cos((a + end) / 2) * l * 0.62, root[1] + Math.sin((a + end) / 2) * l * 0.62), rot(root[0] + Math.cos(end) * l * 1.28, root[1] + Math.sin(end) * l * 1.28)]); }
    const paths = all.map(q => tube(q, u => 62 * Math.pow(1 - u, 0.85) + 1, 8, false)), base = curve([[-90, -10], [-78, -84], [0, -118], [78, -84], [90, -10], [70, 60], [36, 84], [0, 70], [-36, 84], [-70, 60]].map(([x, v]) => rot(x + bk, v)));
    for (const p of [...paths, base]) outline(g, p, T.i, 2.7, L); g.fillStyle = T.b; for (const p of [...paths, base]) g.fill(p);
    paths.forEach((p, i) => clip(g, p, () => { g.fillStyle = T.s; const q = all[i]; g.fill(tube(q.map(([x, v]) => [x - L.dir * 15, v + 11]), u => 42 * (1 - u) + 1, 6, false)); }));
    all.forEach(q => A.ink(g, [[mix(q[0][0], q[1][0], 0.4), mix(q[0][1], q[1][1], 0.4)], q[1], [mix(q[1][0], q[2][0], 0.7), mix(q[1][1], q[2][1], 0.7)]], 2, T.i));
  }
  /* strands in front of the ears may blow away from the face, not across it */
  const keep = (r, q, s) => { const d = q[0] - r[0]; return s * d >= 0 ? q : [r[0] + s * -1 * 13 * (1 - Math.exp(-Math.abs(d) / 13)), mix(r[1], q[1], 0.4)]; };
  function hairFront(g, C, P, L, pr, H) {
    const D = C.hair, y = P.yaw || 0, bl = blow(P, C, 0.7), bk = -13 * y, near = y >= 0 ? -1 : 1, all = [];
    const side = HAIR.side[D.side] || D.side || []; const strands = s => side.map(([u, len, w], i) => { const a = pr(s * (u - 20), -78, 30), b = pr(s * (u + 6), 4, 26), e = pr(s * (u - 5 + i * 3), len, 26), m = keep(b, bl(b[0], b[1], -40, 200, s + i), s), z = keep(e, bl(e[0], e[1], -40, 200, s + i), s); return tube([a, m, z], q => w * (q < 0.45 ? mix(0.15, 1, SHAPE.out(q / 0.45)) : mix(1, 0.02, Math.pow((q - 0.45) / 0.55, 1.4))), 10, false); });
    const F = fringePath(C, P, pr); all.push(...strands(near), ...strands(-near), F);
    if (D.style === 'spiky') { const R = A.rng(C.seed * 7 + 3), lift = P.power || 0; for (let i = 0; i < 7; i++) { const q = i / 6, x = mix(-62, 62, q) + R.range(-7, 7), a = (mix(-158, -26, q) + R.range(-13, 13) + (D.lean ?? 10)) * RAD * (1) + (P.wind || 0) * 0.4 + Math.sin(P.t * 5 + i * 1.9) * (0.03 + lift * 0.05), l = (30 + R() * 44) * D.volume * (1 + lift * 0.4), cu = (D.lean ?? 10) * 0.012; all.push(tube([[x * 0.8 + bk, -58], [x + bk + Math.cos(a) * l * 0.7, -80 + Math.sin(a) * l * 0.7], [x + bk + Math.cos(a + cu) * l * 1.35, -84 + Math.sin(a + cu) * l * 1.3]], u => (46 + R() * 0 + (i % 3) * 8) * Math.pow(1 - u, 0.9) + 1, 8, false)); } }
    if (D.ahoge) { const w = Math.sin(TAU * 0.8 * P.t) * 8 + (P.wind || 0) * 26 + (P.lagX || 0) * 0.3; all.push(tube([[2 + bk, -106], [-8 + bk + w * 0.4, -146], [26 + bk + w, -160], [44 + bk + w * 1.3, -138]], u => 15 * Math.sin(Math.PI * Math.min(1, 0.22 + u * 0.8)), 8, false)); }
    for (const p of all) outline(g, p, H.i, 2.5, L); g.fillStyle = H.b; for (const p of all) g.fill(p);
    /* shadow side, shine band, strands */
    for (const p of all) clip(g, p, () => {
      g.fillStyle = H.s; const d = -L.dir; g.fill(curve([[d * 44 + bk, -130, 1], [d * 64 + bk, -70], [d * 60 + bk * 0.5, -10], [d * 66, 200, 1], [d * 190, 200, 1], [d * 190, -130, 1]]));
      if (D.shine > 0) { g.fillStyle = css(mul(lerpC(mul(D.color, [1.45, 1.4, 1.5]).map(v => Math.min(255, v)), '#FFFFFF', D.shine), L.key)); const pts = [], yy = -70 - (P.pitch || 0) * 16, N = 11, X0 = L.dir > 0 ? -0.12 : -0.93, X1 = L.dir > 0 ? 0.93 : 0.12, th = i => 9 * Math.sin(Math.PI * (0.08 + 0.84 * i / N)); for (let i = 0; i <= N; i++) { const u = mix(X0, X1, i / N); pts.push([u * 84 + bk + y * 12, yy + u * u * 30 + (i % 2 ? 4 + h2(i, 1, C.seed) * 9 : -2), 1]); } for (let i = N; i >= 0; i--) { const u = mix(X0, X1, i / N); pts.push([u * 84 + bk + y * 12, yy + u * u * 30 - th(i) + (i % 2 ? -3 - h2(i, 2, C.seed) * 7 : 2), 1]); } g.fill(curve(pts)); }
    });
    clip(g, F, () => LAST.notches.forEach(([x, v, u], i) => {   /* a few strands run up from the notches, no two of the same length */
      const k = [0.34, 0.78, 0.24, 0.6, 0.4, 0.86, 0.3][i % 7], r = [u * 0.30 + bk + 4, -110], m = [mix(x, r[0], k * 0.5) + u * 0.10, mix(v, r[1], k * 0.52)], e = [mix(x, r[0], k) + u * 0.05, mix(v, r[1], k)]; A.ink(g, [[x + 2.5, v + 11], [x + 0.6, v], m, e], 3.2, H.i, { a: 0.35, b: 0.02, m: 0.14 });
      if (i % 2) A.ink(g, [[x + 9, v - 6], [m[0] + 8, m[1] - 2], [mix(m[0], e[0], 0.4) + 7, mix(m[1], e[1], 0.4)]], 1.8, H.i, { a: 0.5, b: 0.02, m: 0.2 });
    }));
  }

  /* ---------- body poses ---------- */
  const N = { lean: 0, nod: 0, body: 0.5, armN: [-8, 12], armF: [10, 14], legN: [-4, 2], legF: [5, 3], hx: 0, hy: 0, shrug: 0 };
  const S = Math.sin, PO = (A.pose = {
    stand: () => ({ ...N }),
    relaxed: () => ({ ...N, lean: -2, armN: [-12, 20], armF: [6, 26], legN: [-7, 2], legF: [8, 6] }),
    proud: () => ({ ...N, lean: -4, armN: [-46, 92], armF: [44, -84], handN: 'fist', handF: 'fist', legN: [-13, 0], legF: [13, 0] }),
    walk: p => { const a = TAU * p; return { ...N, lean: 3, armN: [-24 * S(a), 20], armF: [24 * S(a), 20], legN: [24 * S(a), 8 + 34 * Math.max(0, -Math.cos(a))], legF: [-24 * S(a), 8 + 34 * Math.max(0, Math.cos(a))], hy: -7 * Math.abs(S(a)) }; },
    run: p => { const a = TAU * p; return { ...N, lean: 19, nod: -10, armN: [-58 * S(a) - 6, 88], armF: [58 * S(a) - 6, 88], handN: 'fist', handF: 'fist', legN: [54 * S(a) + 8, 24 + 76 * Math.max(0, -Math.cos(a))], legF: [-54 * S(a) + 8, 24 + 76 * Math.max(0, Math.cos(a))], hy: -20 * Math.abs(Math.cos(a)) }; },
    dash: () => ({ ...N, lean: 48, nod: -34, armN: [-104, 14], armF: [-88, 10], handN: 'open', handF: 'open', legN: [-46, 34], legF: [62, 88] }),
    guard: () => ({ ...N, lean: 8, body: 0.75, armN: [22, 104], armF: [48, 84], handN: 'fist', handF: 'fist', legN: [-34, -4], legF: [36, 32], hy: 26 }),
    windup: () => ({ ...N, lean: -14, body: 0.85, armN: [-88, 78], armF: [54, 62], handN: 'fist', handF: 'open', legN: [-34, 44], legF: [36, 18], hy: 34, reachN: -14 }),
    punch: () => ({ ...N, lean: 26, nod: -14, body: 0.3, armN: [88, 2], armF: [-42, 104], handN: 'fist', handF: 'fist', legN: [-48, 8], legF: [44, 52], hy: 36, reachN: 60 }),
    kick: () => ({ ...N, lean: -36, nod: 20, body: 0.4, armN: [-46, 50], armF: [44, 60], handN: 'fist', handF: 'fist', legN: [-6, 10], legF: [98, 4], footF: -1.2 }),
    charge: () => ({ ...N, lean: 5, nod: 4, body: 0.35, armN: [-46, 44], armF: [46, -44], handN: 'fist', handF: 'fist', legN: [-31, -22], legF: [31, 24], hy: 28, shrug: 0.7 }),
    cast: () => ({ ...N, lean: 10, body: 0.4, armN: [84, 6], armF: [76, 12], handN: 'open', handF: 'open', legN: [-36, 14], legF: [32, 34], hy: 26, reachN: 40, reachF: 10 }),
    slashUp: () => ({ ...N, lean: -12, body: 0.7, armN: [-168, -20], armF: [-172, 26], handN: 'grip', handF: 'grip', legN: [-32, 28], legF: [32, 20], hy: 26, reachN: 30 }),
    slashDown: () => ({ ...N, lean: 32, nod: -16, body: 0.35, armN: [58, 6], armF: [50, 18], handN: 'grip', handF: 'grip', legN: [-52, 14], legF: [50, 62], hy: 56, reachN: 46 }),
    jump: () => ({ ...N, lean: 10, nod: -8, armN: [-118, -18], armF: [122, 20], handN: 'open', handF: 'open', legN: [-24, 62], legF: [48, 92] }),
    fall: () => ({ ...N, lean: -20, nod: 10, armN: [-132, -14], armF: [136, 14], handN: 'open', handF: 'open', legN: [-14, 26], legF: [34, 52] }),
    land: () => ({ ...N, lean: 40, nod: -26, armN: [12, 8], armF: [-64, -22], handN: 'open', handF: 'open', legN: [-6, 112], legF: [82, 118], hy: 172 }),
    sit: () => ({ ...N, lean: -4, armN: [16, 44], armF: [26, 40], legN: [84, 88], legF: [88, 82] }),
    reach: () => ({ ...N, lean: 14, nod: -4, body: 0.35, armN: [-16, 22], armF: [94, 4], handF: 'open', reachF: 26 }),
    /* for heroes and duels */
    pockets: () => ({ ...N, lean: -5, nod: 2, armN: [-28, 44], armF: [30, -38], legN: [-9, 0], legF: [11, 4], shrug: 0.25 }),
    sign: () => ({ ...N, lean: -2, body: 0.35, armN: [18, 122], armF: [10, 8], handN: 'sign', legN: [-9, 0], legF: [10, 3] }),
    palm: () => ({ ...N, lean: 2, body: 0.35, armN: [82, 6], armF: [-10, 18], handN: 'open', legN: [-14, 2], legF: [15, 5], reachN: 24 }),
    lunge: () => ({ ...N, lean: 38, nod: -26, body: 0.3, armN: [76, 4], armF: [58, -6], handN: 'grip', handF: 'grip', legN: [-58, 12], legF: [58, 74], hy: 74, reachN: 40 }),
    crossed: () => ({ ...N, lean: 14, nod: -4, body: 0.7, armN: [40, 98], armF: [30, 112], armFfront: true, handN: 'fist', handF: 'fist', legN: [-30, 10], legF: [32, 34], hy: 30 }),
    hang: () => ({ ...N, lean: 8, nod: 16, armN: [4, 4], armF: [10, 4], legN: [-8, 14], legF: [10, 20], shrug: 0.2 }),
    knocked: () => ({ ...N, lean: -52, nod: 26, body: 0.6, armN: [56, -24], armF: [78, -20], handN: 'open', handF: 'open', legN: [44, 20], legF: [66, 34] }),
    kneel: () => ({ ...N, lean: 16, nod: 12, armN: [20, 24], armF: [34, 40], legN: [-6, 96], legF: [84, 92], hy: 210 }),
    /* close combat: extremes to move through, never to stand in */
    ready: () => ({ ...N, lean: 14, nod: -6, body: 0.7, armN: [34, 96], armF: [56, 74], handN: 'fist', handF: 'fist', legN: [-34, 22], legF: [38, 46] }),
    duck: () => ({ ...N, lean: 46, nod: -30, body: 0.6, armN: [36, 96], armF: [62, 80], handN: 'fist', handF: 'fist', legN: [16, 112], legF: [84, 116] }),
    dodge: () => ({ ...N, lean: -40, nod: 20, body: 0.5, armN: [-34, 56], armF: [44, 60], handN: 'open', handF: 'open', legN: [-6, 44], legF: [52, 34] }),
    block: () => ({ ...N, lean: -9, nod: 8, body: 0.8, armN: [74, 104], armF: [62, 108], armFfront: true, handN: 'fist', handF: 'fist', legN: [-34, 14], legF: [42, 44] }),
    swingUp: () => ({ ...N, lean: -20, nod: 6, body: 0.95, armN: [-158, -34], armF: [66, 40], handN: 'grip', handF: 'open', legN: [-30, 40], legF: [34, 18] }),
    swing: () => ({ ...N, lean: 32, nod: -18, body: 0.15, armN: [84, 2], armF: [-52, 70], handN: 'grip', handF: 'fist', legN: [-54, 10], legF: [46, 56], reachN: 46 }),
    swingLow: () => ({ ...N, lean: 24, nod: -12, body: 0.9, armN: [-62, 20], armF: [58, 60], handN: 'grip', handF: 'open', legN: [-14, 84], legF: [66, 90] }),
    uppercut: () => ({ ...N, lean: -16, nod: 4, body: 0.1, armN: [146, 16], armF: [-46, 60], handN: 'grip', handF: 'fist', legN: [-22, 0], legF: [20, 8], reachN: 30 }),
    kickHigh: () => ({ ...N, lean: -46, nod: 26, body: 0.3, armN: [-70, 40], armF: [30, 74], handN: 'fist', handF: 'fist', legN: [-10, 8], legF: [116, 4], footF: -1.3 }),
    knee: () => ({ ...N, lean: -10, body: 0.5, armN: [-30, 80], armF: [70, 60], handN: 'fist', handF: 'fist', legN: [-8, 6], legF: [96, 116] }),
    hitHead: () => ({ ...N, lean: -32, nod: -34, body: 0.5, armN: [-48, 16], armF: [72, 26], handN: 'open', handF: 'open', legN: [-26, 14], legF: [34, 26] }),
    hitBody: () => ({ ...N, lean: 46, nod: 22, body: 0.6, armN: [66, 40], armF: [84, 30], handN: 'open', handF: 'open', legN: [26, 34], legF: [50, 24] }),
    tuck: () => ({ ...N, lean: 44, nod: 12, body: 0.6, armN: [58, 70], armF: [72, 70], handN: 'fist', handF: 'fist', legN: [98, 128], legF: [112, 132] }),
    surf: () => ({ ...N, lean: 8, nod: -4, body: 0.25, armN: [-86, 14], armF: [92, 12], handN: 'open', handF: 'open', legN: [-34, 40], legF: [52, 72] }),
    throwBack: () => ({ ...N, lean: -26, nod: 14, body: 0.95, armN: [-128, -26], armF: [74, 18], handN: 'grip', handF: 'open', legN: [-20, 50], legF: [44, 10] }),
    throwOut: () => ({ ...N, lean: 38, nod: -22, body: 0.1, armN: [98, 0], armF: [-66, 40], handN: 'open', handF: 'fist', legN: [-56, 8], legF: [48, 60], reachN: 56 }),
    hold: () => ({ ...N, armN: [18, 104], armF: [-2, 112], armFfront: true }),
    think: () => ({ ...N, body: 0.45, armN: [14, 96], armF: [36, 128], armFfront: true, handF: 'fist' }),
  });
  const mixP = (a, b, e) => { const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[k], y = b[k]; o[k] = Array.isArray(x) && Array.isArray(y) ? x.map((v, i) => mix(v, y[i], e)) : typeof x === 'number' || typeof y === 'number' ? mix(x ?? N[k] ?? 0, y ?? N[k] ?? 0, e) : e < 0.5 ? x : y; } return o; };
  const asPose = p => (typeof p === 'string' ? PO[p](0) : p);
  PO.mix = (a, b, e) => mixP(asPose(a), asPose(b), e);
  PO.seq = (t, K) => { if (t <= K[0][0]) return asPose(K[0][1]); const n = K.length; if (t >= K[n - 1][0]) return asPose(K[n - 1][1]); let i = 0; while (t >= K[i + 1][0]) i++; return mixP(asPose(K[i][1]), asPose(K[i + 1][1]), A.shape((t - K[i][0]) / (K[i + 1][0] - K[i][0]), K[i + 1][2] || 'snap')); };
  /* how far hair and cloth lag behind a moving body: pass the position as a function of time */
  A.lag = (fn, t, k = 0.11, tau = 0.16) => { let x = 0, y = 0; const p = fn(t); for (let i = 1; i <= 8; i++) { const q = fn(t - i * tau / 4), w = Math.exp(-i / 4) * 0.28; x += (q[0] - p[0]) * w; y += (q[1] - p[1]) * w; } const c = v => Math.max(-150, Math.min(150, v * k * 9)); return { lagX: c(x), lagY: c(y) }; };
  /* ---------- movement: a fight is one continuous motion, not a row of poses ----------
     A.move([{ t, p, v, z, x, up, turn, yaw, flip, expr, jump: [height, seconds], spin: [degrees, seconds], squash, rate, ... }, ...], { ground, s, seed, life })
       t  when the body starts for this key     p  pose name, pose object, or a cycle (run, walk) with rate = cycles a second
       v  speed in Hz (2 slow, 4 normal, 8 a blow); xv the same for x alone (1 for somebody who is thrown)     z  0.5 swings past the goal, 1 does not
     Every joint is a spring with its own delay: hips lead, chest follows, shoulder, elbow and head come last, so limbs whip and
     nothing ever stops dead. path(t) => [x, up] is added on top (a run in a straight line, a ride), warp(x, t) bends the ground.
     Returns M; M(t) is a ready pose (origin at the hip), M.at(t, joint) the place of a joint in the scene. */
  const stepR = (q, w, z) => { if (q <= 0) return 0; if (z >= 0.995) return 1 - Math.exp(-w * q) * (1 + w * q); const d = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * q) * (Math.cos(d * q) + z * w / d * Math.sin(d * q)); };
  const LATE = { lean: 0.012, body: 0, nod: 0.075, legN: [0, 0.02], legF: [0.01, 0.03], armN: [0.022, 0.060], armF: [0.034, 0.075], reachN: 0.03, reachF: 0.04, shrug: 0.03 }, ROOT = { x: 0, up: 0, turn: 0, yaw: 0.45, pitch: 0, roll: 0, wind: 0.2, power: 0 };
  A.move = function (who, K, o = {}) {
    const C = who.def ? who : (window.CAST || {})[who], B = C.build, S0 = o.s || 0.62, gr = o.ground ?? 372, sd = o.seed || C.def.seed || 1, life = o.life ?? 1, cyc = p => p === 'run' || p === 'walk';
    const poseAt = (k, t) => (cyc(k.p) ? PO[k.p]((t - k.t) * (k.rate || 2.6) + (k.phase || 0)) : asPose(k.p || 'ready')), Z = K.map((k, i) => ({ v: 3.6, z: 0.62, ...k, p: k.p || (K.slice(0, i).reverse().find(q => q.p) || {}).p || 'ready' }));
    const M = function (t) {
      const live = []; for (let i = 0; i < Z.length; i++) if (i === 0 || t > Z[i].t) live.push(Z[i]); const P = live.map(k => poseAt(k, t)), last = live[live.length - 1], out = {};
      const track = (get, dl, vk = 1, zz, own) => { let v = get(0); for (let i = 1; i < live.length; i++) v += (get(i) - get(i - 1)) * stepR(t - live[i].t - dl, ((own && live[i][own]) || live[i].v * vk) * TAU, zz ?? live[i].z); return v; };
      for (const f of ['lean', 'nod', 'body', 'reachN', 'reachF', 'shrug']) out[f] = track(i => P[i][f] ?? N[f] ?? 0, LATE[f] || 0); for (const f of ['armN', 'armF', 'legN', 'legF']) out[f] = [0, 1].map(j => track(i => (P[i][f] || N[f])[j], LATE[f][j], 1, f[0] === 'l' ? 0.82 : undefined));
      for (const k of ['legN', 'legF']) out[k][1] = Math.max(-6, out[k][1]);
      for (const f in ROOT) { let c = ROOT[f]; const V = live.map(k => (k[f] !== undefined ? (c = k[f]) : c)); out[f] = track(i => V[i], 0, f === 'x' || f === 'up' ? 0.55 : 1, f === 'x' || f === 'up' ? 0.92 : 0.8, f === 'x' ? 'xv' : 0); }
      if (o.path) { const q = [].concat(o.path(t)); out.x += q[0] || 0; out.up += q[1] || 0; } if (o.warp) out.x = o.warp(out.x, t); let up = out.up, spin = 0, sq = 0; for (const k of live) { const q = t - k.t; if (k.jump) { const u = q / k.jump[1]; if (u > 0 && u < 1) up += 4 * k.jump[0] * u * (1 - u); } if (k.spin) spin += k.spin[0] * SHAPE.ease(c01(q / k.spin[1])); if (k.squash) sq += k.squash * Math.exp(-q * 13) * Math.cos(q * 26); }
      const b = live.map(k => k.flip).filter(v => v !== undefined), e = live.map(k => k.expr).filter(Boolean), pp = P[P.length - 1]; for (const f of ['handN', 'handF', 'armFfront', 'armNback', 'footN', 'footF']) if (pp[f] !== undefined) out[f] = pp[f]; for (const f of ['attach', 'light', 'eyewear', 'look', 'mouth', 'reel', 'blink']) for (const k of live) if (k[f] !== undefined) out[f] = k[f];
      /* the weight shifts from foot to foot, the arms are never quite still */
      const w = life * (cyc(last.p) ? 0.2 : 1), a = Math.sin(TAU * 1.55 * t + sd), c = Math.sin(TAU * 1.05 * t + sd * 2.3); out.lean += 1.7 * a * w; out.armN[0] += 3.5 * c * w; out.armN[1] += 5 * a * w; out.armF[0] -= 3 * a * w; out.armF[1] += 5 * c * w; out.nod -= 1.5 * a * w; const dip = (0.5 + 0.5 * a) * 7 * w; out.legN[1] += dip; out.legF[0] += dip * 0.5; out.legF[1] += dip;
      const J = fk(out, B), stand = B.thigh + B.shin + 20, foot = Math.max(J.anN[1], J.anF[1]) + 26, air = c01(up / 70), s = S0; out.turn = out.turn + spin; out.sy = 1 - sq; out.sx = 1 + sq * 0.8; const fy = mix(foot, stand * 0.94, air); out.up = up; out.ground = gr;
      return { ...out, t, s, y: gr - up - fy * s * out.sy, flip: b.length ? b[b.length - 1] : false, expr: e.length ? e[e.length - 1] : 'determined', anchor: 'hip' };
    };
    M.who = C; M.place = (P, j) => { const q = fk(P, B)[j] || [0, 0], r = (P.turn || 0) * RAD, x = q[0] * P.s * (P.flip ? -1 : 1) * (P.sx || 1), y = q[1] * P.s * (P.sy || 1); return [P.x + x * Math.cos(r) - y * Math.sin(r), P.y + x * Math.sin(r) + y * Math.cos(r)]; };
    M.at = (t, j) => M.place(M(t), j); return M;
  };
  /* a camera or a prop that follows with a delay: the mean of the last moments of fn (numbers or arrays) */
  A.follow = (fn, t, tau = 0.16) => { let S1 = null, W = 0; for (let i = 0; i < 10; i++) { const w = Math.exp(-i / 4), v = [].concat(fn(t - i * tau / 4)); S1 = S1 ? S1.map((a, j) => a + v[j] * w) : v.map(a => a * w); W += w; } return S1.map(a => a / W); };
  /* hit-stop: the action holds its breath when a blow lands. stops = [[time in the action, seconds], ...] */
  A.stop = (t, stops) => { let o = 0; for (const [a, d] of stops) { if (t <= a + o) break; if (t < a + o + d) return a; o += d; } return t - o; };
  A.film = (a, stops) => a + stops.reduce((s, [q, d]) => s + (q < a - 1e-6 ? d : 0), 0);
  /* blinks at irregular times: 0 open, 1 closed */
  A.blink = (t, seed = 1, every = 3.4) => { let v = 0; const k = Math.floor(t / every); for (let i = k - 1; i <= k; i++) { const b = (i + 0.25 + 0.6 * h2(i, 3, seed)) * every; for (const d of h2(i, 9, seed) > 0.75 ? [0, 0.26] : [0]) { const u = t - b - d; if (u >= 0 && u < 0.17) v = Math.max(v, u < 0.05 ? 0.6 : u < 0.125 ? 1 : 0.5); } } return v; };

  /* ---------- things in a hand or on an arm: x runs forward from the wrist, K comes from an attach part ---------- */
  const GR = (A.gear = {});
  /* a chainsaw blade: a bar whose teeth run around it. o = { x, len, w, color, chain, tooth, run (0 still, 1 full), n } */
  GR.saw = function (g, K, o = {}) {
    const x0 = o.x || 0, len = o.len || 260, w = (o.w || 62) / 2, r = o.run ?? 1, L = K.L, n = o.n || Math.round((len * 2 + Math.PI * w) / 25), per = 2 * len + Math.PI * w, off = (K.t * 24 * 0.43 * r) % 1, jit = r * (Math.floor(K.t * 24) % 2 ? 1.6 : -1.6);
    const at = d => { d = ((d % per) + per) % per; if (d < len) return [x0 + d, -w, 0, -1]; if (d < len + Math.PI * w) { const a = (d - len) / w - Math.PI / 2; return [x0 + len + Math.cos(a) * w, Math.sin(a) * w, Math.cos(a), Math.sin(a)]; } return [x0 + len - (d - len - Math.PI * w), w, 0, 1]; };
    g.translate(0, jit); const teeth = new Path2D(), s = o.size || 15;
    for (let i = 0; i < n; i++) { const d = (i + off) / n * per, a = at(d), b = at(d + s * 1.1), c = at(d + s * 1.0); teeth.moveTo(a[0], a[1]); teeth.lineTo(c[0] + c[2] * s, c[1] + c[3] * s); teeth.lineTo(b[0], b[1]); teeth.closePath(); }
    const TT = K.tones(o.tooth || '#E9EBF0'), bar = q => { const p = new Path2D(); p.moveTo(x0, -q); p.lineTo(x0 + len, -q); p.arc(x0 + len, 0, q, -Math.PI / 2, Math.PI / 2); p.lineTo(x0, q); p.closePath(); return p; };
    outline(g, teeth, TT.i, 2, L); g.fillStyle = TT.b; g.fill(teeth); part(g, bar(w), K.tones(o.chain || '#3A3A44'), L, { line: 2.4 });
    part(g, bar(w - 9), K.tones(o.color || '#C9CED8'), L, { line: 1.6, shade: () => g.fillRect(x0 - 10, L.dir * 0 + 2, len + w + 20, w) });
    if (r > 0.3) { g.fillStyle = 'rgba(255,255,255,0.55)'; for (let i = 0; i < 3; i++) { const u = ((K.t * 6 + i / 3) % 1) * len; g.fill(tube([[x0 + u, -w * 0.4], [x0 + Math.min(len, u + 70), -w * 0.4]], [1, 5], 4)); } }
  };
  /* a sword: o = { len, w, bend, color, guard, hilt } */
  GR.blade = function (g, K, o = {}) { const l = o.len || 420, w = o.w || 24, b = o.bend ?? 20, L = K.L; g.translate(12, 0); part(g, tube([[-70, 0], [26, 0]], [15, 15], 4), K.tones(o.hilt || '#2A2230'), L, { line: 2 }); part(g, curve([[30, -w / 2, 1], [30 + l * 0.6, -w / 2 - b * 0.4], [30 + l, -b - w * 0.1, 1], [30 + l * 0.6, w / 2 - b * 0.3], [30, w / 2, 1]]), K.tones(o.color || '#DCE4F0'), L, { line: 2.2, shade: () => g.fill(curve([[30, 0, 1], [30 + l * 0.6, -b * 0.35], [30 + l, -b, 1], [30 + l * 0.6, w], [30, w, 1]])) }); part(g, curve([[22, -w * 0.95], [34, -w * 0.95], [34, w * 0.95], [22, w * 0.95]]), K.tones(o.guard || '#C9A347'), L, { line: 2 }); };
  GR.staff = function (g, K, o = {}) { const l = o.len || 620; part(g, tube([[-l * 0.45, 0], [l * 0.55, 0]], [o.w || 15, o.w || 15], 4), K.tones(o.color || '#8A4B34'), K.L, { line: 2.2 }); for (const e of [-0.45, 0.55]) part(g, tube([[l * e - 26, 0], [l * e + 26, 0]], [(o.w || 15) + 6, (o.w || 15) + 6], 4), K.tones(o.cap || '#D9A441'), K.L, { line: 2 }); };
  GR.claws = function (g, K, o = {}) { for (const i of [-1, 0, 1]) part(g, curve([[14, i * 11 - 5, 1], [(o.len || 120) * 0.6, i * 17 - 9], [o.len || 120, i * 21 + 8, 1], [(o.len || 120) * 0.55, i * 15 + 4], [14, i * 11 + 5, 1]]), K.tones(o.color || '#E6E2DA'), K.L, { line: 2 }); };
  /* a chain between two points, in any space: slack 0 is tight */
  GR.chain = function (g, a, b, o = {}) { const L = light(o.light), T = tones(o.color || '#8B909C', L), sl = o.slack || 0, l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(3, Math.round((l + sl) / (o.link || 26))), P = i => { const u = i / n; return [mix(a[0], b[0], u), mix(a[1], b[1], u) + Math.sin(Math.PI * u) * sl + (o.wave || 0) * Math.sin(u * 9 - (o.t || 0) * 30) * Math.sin(Math.PI * u)]; }; for (let i = 0; i < n; i++) { const p = P(i), q = P(i + 1), an = Math.atan2(q[1] - p[1], q[0] - p[0]), s = (o.link || 26); g.save(); g.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); g.rotate(an); g.strokeStyle = T.i; g.lineWidth = s * 0.42; const k = i % 2 ? 0.12 : 0.30; g.beginPath(); g.ellipse(0, 0, s * 0.62, s * k, 0, 0, TAU); g.stroke(); g.strokeStyle = T.b; g.lineWidth = s * 0.2; g.stroke(); g.restore(); } };

  /* ---------- the user's own drawings ---------- */
  const IMG = {}; A.images = IMG;
  A.load = list => Promise.all(Object.entries(list).map(([k, src]) => new Promise((ok, no) => { const i = new Image(); i.onload = () => { IMG[k] = i; ok(); }; i.onerror = () => no(new Error('image not found: ' + src)); i.src = src; })));
  A.img = (g, name, x, y, h, o = {}) => { const i = IMG[name]; if (!i) return; const w = h * i.width / i.height; g.save(); g.translate(x, y); g.rotate((o.rot || 0) * RAD); g.scale(o.flip ? -1 : 1, 1); g.globalAlpha *= o.alpha ?? 1; g.drawImage(i, -w * (o.px ?? 0.5), -h * (o.py ?? 0.5), w, h); g.restore(); };
  /* A flat drawing that lives: a grid of triangles bends it. sheet = { base, parts: { name: { src, x, y, w, h } }, sway: [{ x, y, w, h, amp, from: 'top' }], breath, mouth, eyes }
     (all numbers as shares of the base picture; scripts/anime.py layers writes the sheet) */
  A.puppet = function (sheet) {
    const nx = 14, ny = 18; return { sheet, draw(g, P, F = {}) {
      const im = IMG[sheet.base]; if (!im) return; const t = P.t ?? F.t ?? 0, h = P.h || 900, w = h * im.width / im.height, wind = P.wind ?? 0.3;
      const move = (u, v) => { let dx = 0, dy = 0; const br = Math.sin(TAU * 0.25 * t) * (sheet.breath ?? 0.004); dy -= br * c01(1 - v) * (v > 0.05 ? 1 : 0.8); dx += br * 0.5 * (u - 0.5); for (const s of sheet.sway || []) { const a = (u - s.x) / s.w, b = (v - s.y) / s.h; if (a < 0 || a > 1 || b < 0 || b > 1) continue; const d = s.from === 'bottom' ? 1 - b : s.from === 'left' ? a : s.from === 'right' ? 1 - a : b, e = Math.pow(d, 1.6) * Math.min(1, Math.min(a, 1 - a) * 7) * (s.from === 'bottom' ? Math.min(1, b * 6) : 1), q = Math.sin(TAU * (0.5 * t - d * 0.45) + (s.ph || 0)) * 0.6 + Math.sin(TAU * (0.83 * t - d * 0.7) + (s.ph || 0) * 2) * 0.4; dx += e * (s.amp ?? 0.02) * (q * (0.5 + Math.abs(wind)) + wind); dy += e * (s.amp ?? 0.02) * 0.25 * q; } const hd = sheet.head; if (hd && (P.nod || P.tilt)) { const e = SHAPE.ease(c01((hd.y - v) / (hd.soft || 0.08))); dx += e * (P.tilt || 0) * 0.01 * (hd.y - v) * 4; dy += e * (P.nod || 0) * 0.004; } return [(u + dx) * w, (v + dy) * h]; };
      g.save(); g.translate(P.x || 0, P.y || 0); g.rotate((P.roll || 0) * RAD); g.scale((P.flip ? -1 : 1) * (P.s || 1), P.s || 1); g.translate(-w * (sheet.px ?? 0.5), -h * (sheet.py ?? 0.5)); g.globalAlpha *= P.alpha ?? 1;
      mesh(g, im, nx, ny, move);
      const put = q => { if (!q || !IMG[q.src]) return; const m = [move(q.x, q.y), move(q.x + q.w, q.y), move(q.x, q.y + q.h)]; g.save(); g.transform((m[1][0] - m[0][0]), (m[1][1] - m[0][1]), (m[2][0] - m[0][0]), (m[2][1] - m[0][1]), m[0][0], m[0][1]); g.drawImage(IMG[q.src], 0, 0, 1, 1); g.restore(); }, X = sheet.parts || {};
      const say = P.who && F.say ? F.say(P.who) : null, mo = P.mouth || (say && say.on ? say.mouth : 'close'), NEAR = { i: ['e', 'a'], e: ['a', 'i'], a: ['e', 'o'], o: ['u', 'a'], u: ['o', 'a'], shout: ['a', 'o'] };
      if ((P.blink ?? A.blink(t, sheet.seed || 1)) > 0.45) put(X.eyes_closed); else if (P.eyes) put(X['eyes_' + P.eyes]); if (mo !== 'close') { const near = [mo, ...(NEAR[mo] || [])].map(m => X['mouth_' + m]).find(Boolean); put(X['mouth_' + mo] || X.mouth_open || near); } for (const k of P.parts || []) put(X[k]); g.restore();
    } };
  };
  function mesh(g, im, nx, ny, move) {
    const V = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) V.push(move(i / nx, j / ny)); const W = im.width, H = im.height;
    const tri = (a, b, c, s) => { const [x0, y0] = a, [x1, y1] = b, [x2, y2] = c, [u0, v0, u1, v1, u2, v2] = s, mx = (x0 + x1 + x2) / 3, my = (y0 + y1 + y2) / 3, gr = p => { const dx = p[0] - mx, dy = p[1] - my, l = Math.hypot(dx, dy) || 1; return [p[0] + dx / l * 1.1, p[1] + dy / l * 1.1]; }, D = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0); g.save(); g.beginPath(); g.moveTo(...gr(a)); g.lineTo(...gr(b)); g.lineTo(...gr(c)); g.closePath(); g.clip(); const A1 = ((x1 - x0) * (v2 - v0) - (x2 - x0) * (v1 - v0)) / D, B1 = ((y1 - y0) * (v2 - v0) - (y2 - y0) * (v1 - v0)) / D, C1 = ((x2 - x0) * (u1 - u0) - (x1 - x0) * (u2 - u0)) / D, D1 = ((y2 - y0) * (u1 - u0) - (y1 - y0) * (u2 - u0)) / D; g.transform(A1, B1, C1, D1, x0 - A1 * u0 - C1 * v0, y0 - B1 * u0 - D1 * v0); g.drawImage(im, 0, 0); g.restore(); };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i, a = V[k], b = V[k + 1], c = V[k + nx + 1], d = V[k + nx + 2], u0 = i / nx * W, u1 = (i + 1) / nx * W, v0 = j / ny * H, v1 = (j + 1) / ny * H; tri(a, b, c, [u0, v0, u1, v0, u0, v1]); tri(b, d, c, [u1, v0, u1, v1, u0, v1]); }
  }
})();
