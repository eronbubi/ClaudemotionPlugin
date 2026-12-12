/* ASCII kit: pictures, 3D solids, landscapes and big words printed with 70 characters.
   Load it after engine.js and before styles/ascii.js. Works on a canvas in every style.

   const S = CM.ascii.screen(parent, { w, h, cell: 10, color: '#5AF682', bg: '#030805' });
   in seek(t):  S.clear();                         // 1. draw light (tone 0 to 1) in screen px
                S.text('HELLO', 540, 300, 160);    //    words, paths on S.g + S.ink(), fields, solids, terrain
                S.solid(CM.ascii.torus(3, 1.2), { x: 540, y: 960, scale: 90, rx: t, ry: t * 0.7 });
                S.cells();                         // 2. light becomes characters
                S.haze(t * 0.6, t * 0.4);          //    optional: drifting background
                S.put(4, 2, '@');                  //    optional: change single characters
                S.paint();                         // 3. characters become pixels

   Real ASCII has two colors, like a terminal: the background and one ink. Light and shadow come
   from the choice of character alone, so there is no glow and no tint; S.paint(true) swaps the two
   colors (reverse video) for a flash. `palettes` (a color or a list of stops each) and `bloom` exist
   for the rare case where the user asks for more colors.

   Every cell is sampled 2 x 4 times. Even areas take the character of their brightness from the
   whole ramp, edges take the character whose shape fits best, so outlines use / \ | _ ( ) on their own.
   Drive everything with CM.time(t): characters must hold for a moment, never blur. */
(function () {
  'use strict';
  const A = (CM.ascii = {});
  /* dark to light, the last one is the space; nothing else is ever printed */
  A.RAMP = '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,"^`\'. ';
  const N = A.RAMP.length - 1, BLANK = N, STEPS = 32;
  const c01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const FONT = '"JetBrains Mono"';
  const noise = (i, s) => CM.rand(i, s);
  /* fast repeatable random number per cell and step */
  const hash = (x, y, z) => { let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(z + 1, 1103515245); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  A.hash = hash;

  /* A palette: one flat color, or a list of stops from dark to bright. */
  function shades(p) {
    if (!Array.isArray(p)) return Array(STEPS).fill(p);
    const stops = p.map(c => (c[0] === '#' ? CM.rgb(c) : c.match(/[\d.]+/g).map(Number)));
    return Array.from({ length: STEPS }, (_, i) => { const x = (i / (STEPS - 1)) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(x)); return CM.css(CM.mix(stops[k], stops[Math.min(stops.length - 1, k + 1)], x - k)); });
  }

  /* Measures every character: how much of the 2 x 4 samples of a cell does it cover? */
  const measured = {}, loaded = () => [...document.fonts].some(f => f.status === 'loaded' && +f.weight === 700 && f.family.includes('JetBrains Mono'));
  function measure(cw, ch, size) {
    const key = `${cw}|${ch}|${size}`;
    if (measured[key]) return measured[key];
    const q = 4, c = document.createElement('canvas'); c.width = cw * q; c.height = ch * q;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.font = `700 ${size * q}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    const vec = [], cover = [];
    for (let n = 0; n < N; n++) {
      g.clearRect(0, 0, c.width, c.height); g.fillText(A.RAMP[n], c.width / 2, c.height * 0.52);
      const d = g.getImageData(0, 0, c.width, c.height).data, v = new Float32Array(8);
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) v[Math.min(3, (y * 4 / c.height) | 0) * 2 + Math.min(1, (x * 2 / c.width) | 0)] += d[(y * c.width + x) * 4 + 3];
      vec.push(v); cover.push(v.reduce((a, b) => a + b, 0));
    }
    for (let i = 0; i < 8; i++) { const m = Math.max(...vec.map(v => v[i])) || 1; vec.forEach(v => { v[i] /= m; }); }
    /* brightness: all characters, sorted by the ink they really have in this font */
    const order = cover.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
    const M = { vec, order, fit: new Uint8Array(65536).fill(255) };
    return loaded() ? (measured[key] = M) : M;
  }
  /* the ramp as a string, light to dark as this font really prints it, starting with the space */
  A.order = (cw = 10) => ' ' + measure(cw, cw * 2, (cw / 0.6) * 1.14).order.map(i => A.RAMP[i]).join('');
  /* the character whose ink lies closest to the light in the cell (4 levels per sample) */
  function fit(M, code) {
    let best = 0, dist = 1e9;
    for (let n = 0; n < N; n++) { const v = M.vec[n]; let d = 0; for (let i = 0; i < 8; i++) { const e = ((code >> (i * 2)) & 3) / 3 - v[i]; d += e * e; } if (d < dist) { dist = d; best = n; } }
    return (M.fit[code] = best);
  }

  class Screen {
    /* cell: width of a character in px, its height is twice that. color and bg: the two colors.
       palettes (optional): more inks; the number of a palette is the `p` of the drawing calls. */
    constructor(parent, o = {}) {
      this.w = o.w || CM.W; this.h = o.h || CM.H; this.bg = o.bg || '#030805';
      this.cw = o.cell || 10; this.ch = this.cw * 2; this.u = this.cw / 2;   // u: px per sample
      this.cols = Math.ceil(this.w / this.cw); this.rows = Math.ceil(this.h / this.ch);
      this.sw = this.cols * 2; this.sh = this.rows * 4;
      this.L = new Float32Array(this.sw * this.sh); this.P = new Uint8Array(this.sw * this.sh); this.Z = new Float32Array(this.sw * this.sh);
      const n = this.cols * this.rows;
      this.C = new Uint8Array(n); this.V = new Uint8Array(n); this.Q = new Uint8Array(n);
      this.bloom = o.bloom || 0; this.clearBg = o.transparent !== true;
      this.palettes = [...(o.palettes || [o.color || '#5AF682']), this.bg]; this.ink2 = this.palettes.length - 1; this.fat = o.fat || 1.14;
      this.el = CM.h('canvas', parent || null, { position: 'absolute', left: '0', top: '0', width: this.w + 'px', height: this.h + 'px' });
      this.el.width = this.w; this.el.height = this.h; this.out = this.el.getContext('2d');
      const s = (this.src = document.createElement('canvas')); s.width = this.sw; s.height = this.sh;
      this.g = s.getContext('2d', { willReadFrequently: true }); this.reset();
      this.small = document.createElement('canvas'); this.small.width = Math.ceil(this.w / 12); this.small.height = Math.ceil(this.h / 12);
    }
    /* everything back to default: no alpha, width or blend mode may survive into the next frame */
    reset() { const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, this.sw, this.sh); g.setTransform(1 / this.u, 0, 0, 1 / this.u, 0, 0); g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = this.cw; g.lineCap = 'butt'; g.lineJoin = 'miter'; g.setLineDash([]); }
    clear() { this.reset(); this.L.fill(0); this.P.fill(0); this.Z.fill(0); }
    /* characters are cut once per palette and brightness; after the fonts are in */
    atlas() {
      const size = (this.cw / 0.6) * this.fat, rows = this.palettes.length * STEPS, c = document.createElement('canvas');
      c.width = N * this.cw; c.height = rows * this.ch;
      const g = c.getContext('2d'); g.font = `700 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      this.palettes.forEach((p, k) => shades(p).forEach((col, s) => {
        g.fillStyle = col;
        for (let n = 0; n < N; n++) { g.save(); g.beginPath(); g.rect(n * this.cw, (k * STEPS + s) * this.ch, this.cw, this.ch); g.clip(); g.fillText(A.RAMP[n], (n + 0.5) * this.cw, (k * STEPS + s + 0.52) * this.ch); g.restore(); }
      }));
      this.A = c; this.M = measure(this.cw, this.ch, size); this.sure = loaded();   // cut again if the font was not in yet
    }

    /* ---------- light ---------- */
    /* One sample: the nearer one wins if z is given, otherwise the brighter one. */
    dot(x, y, v, p = 0, r = 0) {
      const X = Math.floor(x / this.u), Y = Math.floor(y / this.u);
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const a = X + i, b = Y + j; if (a < 0 || b < 0 || a >= this.sw || b >= this.sh) continue; const k = b * this.sw + a; if (v > this.L[k]) { this.L[k] = v; this.P[k] = p; } }
    }
    /* Takes over what was drawn on this.g (screen px, white = full light) and empties it.
       over: covers what is below instead of adding light. */
    ink(p = 0, gain = 1, over = false) {
      const d = this.g.getImageData(0, 0, this.sw, this.sh).data, { L, P } = this;
      for (let k = 0, i = 0; k < L.length; k++, i += 4) {
        const a = d[i + 3]; if (!a) continue;
        const v = (d[i] / 255) * (over ? 1 : a / 255) * gain;
        if (over) { L[k] += (v - L[k]) * (a / 255); if (a > 127) P[k] = p; } else if (v > L[k]) { L[k] = v; P[k] = p; }
      }
      this.reset();
    }
    /* A big word out of characters. size: font size in px; letters need about 8 cells of width. */
    text(str, x, y, size, o = {}) {
      const g = this.g; g.save(); g.font = `${o.w || 800} ${size}px ${o.font || FONT}`; g.textAlign = o.al || 'center'; g.textBaseline = 'middle'; if (o.ls) g.letterSpacing = o.ls + 'px';
      g.fillText(str, x, y); g.restore(); this.ink(o.p || 0, o.v ?? 1, o.over);
    }
    /* fn(x, y) -> tone, or [tone, palette], for every sample; x and y in px. */
    field(fn) {
      const { sw, sh, u, L, P } = this;
      for (let y = 0, k = 0; y < sh; y++) for (let x = 0; x < sw; x++, k++) { const r = fn((x + 0.5) * u, (y + 0.5) * u); if (!r) continue; const v = r.length ? r[0] : r; if (v > L[k]) { L[k] = v; P[k] = r.length ? r[1] : 0; } }
    }
    /* A solid (CM.ascii.surface and friends), lit and sorted by depth.
       x, y: center in px; scale: px per unit; rx, ry, rz: turns; light: direction to the lamp;
       persp: 0 flat, 1 strong; shade(tone, u, v, part) -> tone changes the light on the surface. */
    solid(S, o = {}) {
      const { x = this.w / 2, y = this.h / 2, scale = 100, rx = 0, ry = 0, rz = 0, amb = 0.1, spec = 0.5, persp = 0.35, fog = 0.35, shade, p } = o;
      const ls = o.light || [-0.5, -0.7, 0.75], ll = Math.hypot(...ls), lx = ls[0] / ll, ly = ls[1] / ll, lz = ls[2] / ll;
      const [ox, oy, oz] = o.pivot || [0, 0, 0], cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
      const { sw, sh, u, L, P, Z } = this, D = S.d, R = S.size || 1, cam = (R * 2) / Math.max(0.01, persp);
      const r = Math.max(0, Math.ceil((S.step * scale) / u / 2 - 0.5));
      for (let i = 0; i < D.length; i += 9) {
        let a = D[i + 3], b = D[i + 4], c = D[i + 5], t;                           // normal first: most points face away
        t = a * cy + c * sy; c = c * cy - a * sy; a = t; t = b * cx - c * sx; c = b * sx + c * cx; b = t;
        if (c <= -0.25) continue;
        t = a * cz - b * sz; b = a * sz + b * cz; a = t;
        let X = D[i] - ox, Y = D[i + 1] - oy, W = D[i + 2] - oz;
        t = X * cy + W * sy; W = W * cy - X * sy; X = t; t = Y * cx - W * sx; W = Y * sx + W * cx; Y = t; t = X * cz - Y * sz; Y = X * sz + Y * cz; X = t;
        const q = cam / (cam - W); if (q <= 0 || a * X + b * Y - c * (cam - W) > 0) continue;
        const px = Math.floor((x + X * q * scale) / u), py = Math.floor((y + Y * q * scale) / u), z = q * 1000 + 1;
        if (px < -r || py < -r || px >= sw + r || py >= sh + r) continue;
        const dif = Math.max(0, a * lx + b * ly + c * lz), hl = Math.max(0, 2 * dif * c - lz);
        let v = amb + 0.75 * dif + spec * hl * hl * hl * hl * hl * hl; v *= 1 - fog * c01(0.5 - W / (2 * R));
        if (shade) v = shade(v, D[i + 6], D[i + 7], D[i + 8]);
        v = v < 0.03 ? 0.03 : v > 1 ? 1 : v;
        for (let m = -r; m <= r; m++) for (let n = -r; n <= r; n++) { const e = px + n, f = py + m; if (e < 0 || f < 0 || e >= sw || f >= sh) continue; const k = f * sw + e; if (z > Z[k]) { Z[k] = z; L[k] = v; P[k] = p ?? D[i + 8]; } }
      }
    }
    /* A landscape flown over: height(x, z) -> 0 to 1, `rise` units high. x, z, y: the camera;
       horizon: its height in px; far: how far it sees; sun: direction of the light;
       shade(tone, x, z, height) -> tone, for snow, forest or contour lines. */
    terrain(height, o = {}) {
      const { x = 0, z = 0, y = 3, horizon = this.h * 0.5, far = 26, zoom = 1, rise = 6, p = 0, sun = [-0.75, 0.6, -0.25], gain = 1, shade } = o, { sw, sh, u, L, P, Z } = this;
      const f = this.w * 0.9 * zoom, sl = Math.hypot(...sun), H = (a, b) => height(a, b) * rise;
      for (let c = 0; c < sw; c++) {
        let top = sh; const dir = ((c + 0.5) * u - this.w / 2) / f;
        for (let d = 0.8; d < far && top > 0; d *= 1.011) {
          const wx = x + dir * d, wz = z + d, h = H(wx, wz), sy = Math.floor((horizon + ((y - h) * f) / d) / u);
          if (sy >= top) continue;
          const e = 0.05 + d * 0.012, nx = -(H(wx + e, wz) - h) / e, nz = -(H(wx, wz + e) - h) / e, n = Math.hypot(nx, 1, nz);
          const lit = Math.max(0, (nx * sun[0] + sun[1] + nz * sun[2]) / n / sl), base = c01((0.06 + 1.05 * lit * lit) * gain), v = Math.max(0.04, (shade ? c01(shade(base, wx, wz, h / rise)) : base) * Math.pow(1 - d / far, 0.45));
          for (let r = Math.max(0, sy); r < top; r++) { const k = r * sw + c; L[k] = v; P[k] = p; Z[k] = 1000 / d; }
          top = Math.max(0, sy);
        }
      }
    }

    /* ---------- characters ---------- */
    cells() {
      if (!this.A || !this.sure) this.atlas();
      const { cols, rows, sw, L, P, C, V, Q, M } = this, T = M.order;
      for (let r = 0, n = 0; r < rows; r++) for (let c = 0; c < cols; c++, n++) {
        const k = r * 4 * sw + c * 2; let mx = 0, mn = 1, sum = 0, at = k;
        for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) { const q = k + j * sw + i, v = L[q]; sum += v; if (v > mx) { mx = v; at = q; } if (v < mn) mn = v; }
        if (mx < 0.025) { C[n] = BLANK; continue; }
        Q[n] = P[at];
        if (mx - mn < 0.2) { const v = sum / 8; C[n] = T[Math.min(N - 1, (v * N) | 0)]; V[n] = Math.min(STEPS - 1, (Math.sqrt(c01(v)) * STEPS) | 0); continue; }
        /* faint outlines get lighter characters, but stay readable */
        const sq = Math.sqrt(mx); let code = 0; for (let j = 0, b = 0; j < 4; j++) for (let i = 0; i < 2; i++, b += 2) code |= Math.min(3, Math.round((L[k + j * sw + i] / sq) * 3)) << b;
        C[n] = M.fit[code] === 255 ? fit(M, code) : M.fit[code]; V[n] = Math.min(STEPS - 1, (Math.sqrt(c01(mx)) * STEPS) | 0);
      }
    }
    /* One character at a cell; s may be a whole string (spaces are skipped). */
    put(col, row, s, v = 1, p = 0) {
      for (let i = 0; i < s.length; i++) { const c = col + i, k = A.RAMP.indexOf(s[i]); if (k < 0) throw new Error(`not in the ASCII ramp: ${s[i]}`); if (k === BLANK || c < 0 || row < 0 || c >= this.cols || row >= this.rows) continue; const n = row * this.cols + c; this.C[n] = k; this.V[n] = Math.min(STEPS - 1, (c01(v) * STEPS) | 0); this.Q[n] = p; }
    }
    /* fn(col, row, char, brightness 0-1, palette) -> null = keep, false = blank, or [char, brightness, palette] */
    map(fn) {
      const { C, V, Q, cols, rows } = this;
      for (let r = 0, n = 0; r < rows; r++) for (let c = 0; c < cols; c++, n++) { const a = fn(c, r, A.RAMP[C[n]], V[n] / (STEPS - 1), Q[n]); if (a == null) continue; if (a === false) { C[n] = BLANK; continue; } C[n] = typeof a[0] === 'number' ? a[0] : A.RAMP.indexOf(a[0]); if (a[1] != null) V[n] = Math.round(c01(a[1]) * (STEPS - 1)); if (a[2] != null) Q[n] = a[2]; }
    }
    /* Small characters drift through the empty cells. a, b: two phases in radians that run with the
       time (whole turns per loop); amt: how much is covered; dx, dy: cells the camera has moved. */
    haze(a, b, amt = 0.5, dx = 0, dy = 0) {
      const { C, V, Q, cols, rows } = this, T = this.M.order;
      for (let r = 0, n = 0; r < rows; r++) for (let c = 0; c < cols; c++, n++) {
        if (C[n] !== BLANK || (c + r * 2) % 3) continue;
        const X = (c + dx) * 0.075, Y = (r + dy) * 0.15, f = 0.5 + 0.25 * Math.sin(X + 2.2 * Math.sin(Y * 0.7 + b) + a) + 0.25 * Math.sin(Y * 1.3 - 1.7 * Math.sin(X * 0.6 - a) + b);
        const q = f * f * f * (0.7 + 0.3 * hash(c, r, 1)) * 2 * amt; if (q < 0.2) continue;
        C[n] = T[Math.min(14, ((q - 0.2) * 18) | 0)]; V[n] = STEPS - 1; Q[n] = 0;
      }
    }
    /* Characters come in (k 0 to 1) in random order and spin through the ramp before they settle. */
    decode(k, t, o = {}) {
      if (k >= 1) return; const f = Math.floor(t * 20), soft = o.soft ?? 0.35, seed = o.seed || 0;
      this.map((c, r, ch, v) => { if (ch === ' ') return null; const e = (c01(k) * (1 + soft) - hash(c, r, seed) * (o.wave ? 0.4 : 1) - (o.wave ? 0.6 * o.wave(c / this.cols, r / this.rows) : 0)) / soft; return e <= 0 ? false : e < 1 ? [(hash(c, r, f) * N) | 0, Math.min(1, v + 0.5 * (1 - e))] : null; });
    }
    /* invert: reverse video, the background takes the color and the characters go dark */
    paint(invert = false) {
      const { out, cols, rows, cw, ch, C, V, Q, A: at } = this, one = invert ? this.ink2 * STEPS * ch : -1;
      if (this.clearBg || invert) { out.fillStyle = invert ? [].concat(this.palettes[0]).pop() : this.bg; out.fillRect(0, 0, this.w, this.h); } else out.clearRect(0, 0, this.w, this.h);
      for (let r = 0, n = 0; r < rows; r++) for (let c = 0; c < cols; c++, n++) if (C[n] !== BLANK) out.drawImage(at, C[n] * cw, one >= 0 ? one : (Math.min(Q[n], this.ink2 - 1) * STEPS + V[n]) * ch, cw, ch, c * cw, r * ch, cw, ch);
      if (this.bloom > 0) { const q = this.small.getContext('2d'); q.globalCompositeOperation = 'copy'; q.imageSmoothingQuality = 'high'; q.drawImage(this.el, 0, 0, this.small.width, this.small.height); out.save(); out.globalCompositeOperation = 'lighter'; out.globalAlpha = this.bloom; out.imageSmoothingEnabled = true; out.imageSmoothingQuality = 'high'; out.drawImage(this.small, 0, 0, this.w, this.h); out.restore(); }
    }
  }
  A.screen = (parent, o) => new Screen(parent, o);

  /* ---------- solids ---------- */
  /* fn(u, v) -> [x, y, z] for u, v in 0 to 1 (y points down, z to the viewer); part: palette number.
     Points carry position, normal, u, v and part. */
  A.surface = (fn, nu, nv, part = 0, flip = 1) => {
    const d = new Float32Array(nu * nv * 9), e = 1e-3; let i = 0, size = 0, step = 0;
    for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) {
      const u = (a + 0.5) / nu, v = (b + 0.5) / nv, p = fn(u, v), q = fn(u + e, v), r = fn(u, v + e);
      const ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2], bx = r[0] - p[0], by = r[1] - p[1], bz = r[2] - p[2];
      let n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]; const l = (Math.hypot(...n) || 1) * flip;
      d.set([p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, u, v, part], i); i += 9; size = Math.max(size, Math.hypot(...p));
      step = Math.max(step, Math.hypot(ax, ay, az) / e / nu, Math.hypot(bx, by, bz) / e / nv);
    }
    return { d, size, step };
  };
  A.join = list => { const d = new Float32Array(list.reduce((s, q) => s + q.d.length, 0)); let i = 0; for (const q of list) { d.set(q.d, i); i += q.d.length; } return { d, size: Math.max(...list.map(q => q.size)), step: Math.max(...list.map(q => q.step)) }; };
  A.torus = (R = 2, r = 0.8, part = 0, q = 1) => A.surface((u, v) => { const a = u * 2 * Math.PI, b = v * 2 * Math.PI; return [(R + r * Math.cos(b)) * Math.cos(a), (R + r * Math.cos(b)) * Math.sin(a), r * Math.sin(b)]; }, Math.round(420 * q), Math.round(170 * q), part);
  A.sphere = (r = 1, part = 0, x = 0, y = 0, z = 0, q = 1) => A.surface((u, v) => { const a = u * 2 * Math.PI, b = (0.0005 + v * 0.999) * Math.PI; return [x + r * Math.sin(b) * Math.cos(a), y - r * Math.cos(b), z + r * Math.sin(b) * Math.sin(a)]; }, Math.round(300 * q), Math.round(150 * q), part, -1);
  /* A round tube along a path: path(u) -> [x, y, z] */
  A.tube = (path, r, part = 0, nu = 700, nv = 64) => A.surface((u, v) => {
    const p = path(u), q = path(u + 1e-3), t = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...t) || 1; t.forEach((_, i) => { t[i] /= l; });
    const up = Math.abs(t[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], a = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]], m = Math.hypot(...a); a.forEach((_, i) => { a[i] /= m; });
    const b = [t[1] * a[2] - t[2] * a[1], t[2] * a[0] - t[0] * a[2], t[0] * a[1] - t[1] * a[0]], R = typeof r === 'function' ? r(u) : r, c = Math.cos(v * 2 * Math.PI) * R, s = Math.sin(v * 2 * Math.PI) * R;
    return [p[0] + a[0] * c + b[0] * s, p[1] + a[1] * c + b[1] * s, p[2] + a[2] * c + b[2] * s];
  }, nu, nv, part, -1);

  /* ---------- the Convergent logo ---------- */
  /* Three open rings that run into two nodes. `rows` is the simple drawing, one character per
     cell (99 x 51); `solid()` the same shape in 3D, in the same units (1 unit = 1 row = 2 columns,
     center at 0, 0). Parts: 0 outer ring, 1 middle ring, 2 inner ring, 3 nodes. */
  const half = [
    [37, 'ooooooooooooooooooooooooo'],
    [31, 'ooooooooooooooooooooooooooooooooooooo'],
    [27, 'oooooooooooooooooooooooooooooooooooooooooooooo'],
    [23, 'oooooooooooooooooooo              oooooooooooooooooooo'],
    [20, 'ooooooooooooooo              oooooOOOOOOOOOOOOOOOOOOOOoooooo  ooo'],
    [18, 'oooooooooooo               ooOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOO#@@@@@@#O'],
    [16, 'ooooooooooo              ooOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOO#@@@@@@@@@@@o'],
    [14, 'oooooooooo              ooOOOOOOOOOOOoooo         ooOO########@@@@@@@@@@@@@#'],
    [12, 'ooooooooo              ooOOOOOOOOOooo          ooOO#############@@@@@@@@@@@@@@'],
    [10, 'ooooooooo              oOOOOOOOOoo            oO############OOOOooO@@@@@@@@@@@@O'],
    [9, 'oooooooo              oOOOOOOOOo             oO#########Ooo         o#@@@@@@@@#O'],
    [7, 'oooooooo              oOOOOOOOoo             O########Oo                oOO##OOo'],
    [6, 'oooooooo              oOOOOOOoo             O#######Oo'],
    [5, 'oooooooo             oOOOOOOOo             o#######O'],
    [4, 'ooooooo              oOOOOOOo              O######o'],
    [3, 'ooooooo              oOOOOOOo             o######Oo'],
    [2, 'ooooooo              oOOOOOOo             o######o'],
    [2, 'ooooooo              OOOOOOo              ######o'],
    [1, 'ooooooo              oOOOOOo              O#####o'],
    [1, 'oooooo              oOOOOOo              o#####O'],
    [0, 'ooooooo              oOOOOOo              #####O'],
    [0, 'ooooooo              OOOOOo              o#####o'],
    [0, 'oooooo              oOOOOOo              O#####'],
    [0, 'oooooo              oOOOOOo              ######'],
    [0, 'oooooo              oOOOOOo              ######'],
    [0, 'oooooo              oOOOOOo              #####O'],
  ].map(([n, s]) => ' '.repeat(n) + s);
  const NX = 40.3, NY = 17.3, RINGS = [[24.75, 23.3, 1.55], [31.2, 19.5, 1.65], [39.3, 17.3, 1.55]];
  A.convergent = {
    rows: [...half, ...half.slice(0, -1).reverse()], cols: 99,
    color: '#5AF682',
    /* in one color the parts differ by density, as in the drawing: o, O, # and @ */
    weight: [0.62, 0.78, 0.95, 1.1],
    node: [NX - 24.75, NY],
    /* the middle line of ring i; u 0 = upper node, 1 = lower node, the way round the left side */
    path: (i, u, dz = 0) => { const [cx, R] = RINGS[i], a0 = Math.atan2(NY, NX - cx), a = -a0 - u * (2 * Math.PI - 2 * a0); return [cx - 24.75 + R * Math.cos(a), R * Math.sin(a), dz]; },
    /* depth: how far the rings stand apart in z; q: density of the points */
    solid(q = 1, depth = 0) {
      const p = this.path;
      return A.join([...RINGS.map((r, i) => A.tube(u => { const w = p(i, u); w[2] = depth * (1 - i) * Math.sin(Math.PI * c01(u)); return w; }, r[2], i, Math.round(1150 * q), Math.round(76 * q))), A.sphere(3.7, 3, NX - 24.75, -NY, 0, q * 0.8), A.sphere(3.7, 3, NX - 24.75, NY, 0, q * 0.8)]);
    },
  };
})();
