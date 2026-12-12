/* Paper: an editorial page made of cut paper. Warm stock with visible grain, a serif face,
   sheets that lie on each other with soft contact shadows, large cut-out shapes in the
   background, and content that unfolds like a card. Calm, no overshoot.
   ?palette=  clay | ocean | plum | night (default: green) */
CM.defineStyle('paper', {
  vars: {
    bg: '#F8F5EC', surface: '#FFFDF8', ink: '#1C1B17', muted: '#78736A', soft: '#EBE5D6', line: '#D5CDBA',
    accent: '#1F7A4D', 'accent-ink': '#FFFDF8', accent2: '#8CC3A0', accent3: '#E3B23C', accent4: '#C8553D', cut1: '#E3EBDD', cut2: '#E9E2D0', shade: '60,48,28',
  },
  palettes: {
    clay: { accent: '#C2603F', accent2: '#E5A88C', accent3: '#5B7B6F', accent4: '#E0B04A', cut1: '#F0DDD0', cut2: '#E9E2D0' },
    ocean: { accent: '#23598F', accent2: '#8DB4D6', accent3: '#E0A23C', accent4: '#C8553D', cut1: '#DAE4EA', cut2: '#E9E2D0' },
    plum: { accent: '#7A3B69', accent2: '#CBA0BF', accent3: '#D99A3C', accent4: '#4F7C6B', cut1: '#EBDDE4', cut2: '#E9E2D0' },
    night: { bg: '#1E1F1B', surface: '#3C3D34', ink: '#F4EFE2', muted: '#A9A493', soft: '#4C4D42', line: '#66675A', accent: '#7FC79A', 'accent-ink': '#16211A', accent2: '#4F8B68', accent3: '#E3B23C', accent4: '#E0765D', cut1: '#272D26', cut2: '#2B2922', shade: '0,0,0' },
  },
  font: { family: 'Newsreader', href: 'https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600&display=block', weights: ['400', '500', '600'], body: 500, bold: 600 },
  morph: { w: 12, z: 0.94, cam: 6.5 },
  spring: { w: 18, z: 1 },
  pop: { w: 19, z: 0.86 },
  swap: { blur: 0, dy: 0, scale: 0, w: 15 },
  timeStep: 0,
  fold: 64,         // degrees the content unfolds from
  clip: { look: 'print', css: { boxShadow: '0 0 0 7px var(--surface), 0 1px 2px 7px rgba(60,48,28,0.25), 0 12px 24px rgba(60,48,28,0.20)', borderRadius: '2px' } },
  drift: 1,         // movement of the background sheets, 0 = still
  css: `
    #shape { perspective: 1400px; }
    .cut { filter: drop-shadow(0 1px 1px rgba(60,48,28,0.20)) drop-shadow(0 7px 9px rgba(60,48,28,0.14)); }`,
  /* A seamless tile of paper grain, baked into a bitmap once (a live SVG noise filter costs half
     a second per frame). sx, sy: cells per tile of the coarsest layer; long cells make fibres. */
  grain(alpha, sx, sy, size, seed, rgb = '92,77,51') {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'), im = g.createImageData(size, size), [r, gr, b] = rgb.split(',').map(Number);
    const layer = (x, y, nx, ny, s) => {
      const u = (x / size) * nx, v = (y / size) * ny, x0 = Math.floor(u), y0 = Math.floor(v), fx = CM.smooth(u - x0), fy = CM.smooth(v - y0);
      const q = (i, j) => CM.rand((i % nx) + (j % ny) * nx, s);
      return (q(x0, y0) * (1 - fx) + q(x0 + 1, y0) * fx) * (1 - fy) + (q(x0, y0 + 1) * (1 - fx) + q(x0 + 1, y0 + 1) * fx) * fy;
    };
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
      const n = 0.5 * layer(x, y, sx, sy, seed) + 0.3 * layer(x, y, sx * 2, sy * 2, seed + 1) + 0.2 * CM.rand(x + y * size, seed + 2);
      im.data[i] = r; im.data[i + 1] = gr; im.data[i + 2] = b; im.data[i + 3] = 255 * CM.c01(alpha * (1 + 2 * (n - 0.5)));
    }
    g.putImageData(im, 0, 0);
    return `url(${c.toDataURL()})`;
  },
  mount(els) {
    const v = this.vars, { W, H } = CM;
    this.tooth = this.grain(0.034, 150, 150, 300, 4);
    els.bg.style.backgroundImage = `${this.tooth}, ${this.grain(0.022, 5, 110, 400, 9)}`;
    /* three big sheets with a hand-cut edge, outside the area where the story happens; each one is
       painted once, with its shadow, and only moved afterwards */
    const D = Math.max(W, H), N = 72, m = 40;
    this.sheets = [
      { c: v.cut1, x: 0.02, y: 0.98, r: 0.42, p: 0.3, n: 3 }, { c: v.cut2, x: 1.0, y: 0.04, r: 0.36, p: 2.1, n: 4 }, { c: v.accent2, x: 1.04, y: 1.02, r: 0.17, p: 4.0, n: 3 },
    ].map((s, i) => {
      const R = Math.ceil(s.r * D * 1.14) + m, el = CM.h('canvas', els.bg, { position: 'absolute', left: s.x * W - R + 'px', top: s.y * H - R + 'px' }), g = el.getContext('2d');
      el.width = el.height = 2 * R;
      g.beginPath();
      for (let a = 0; a < N; a++) {
        const th = (2 * Math.PI * a) / N, rr = s.r * D * (1 + 0.10 * Math.sin(s.n * th + s.p) + 0.035 * Math.sin((s.n + 4) * th + s.p * 2) + 0.004 * CM.rand(a, 31 + i));
        g.lineTo(R + rr * Math.cos(th), R + rr * Math.sin(th));
      }
      g.closePath();
      g.fillStyle = s.c;
      for (const [blur, dy, al] of [[18, 7, 0.16], [2, 1, 0.22]]) { g.shadowColor = `rgba(${v.shade},${al})`; g.shadowBlur = blur; g.shadowOffsetY = dy; g.fill(); }
      return { el, ...s };
    });
    /* the same grain lies over the sheets, so nothing looks printed on plastic */
    CM.h('div', els.bg, { position: 'absolute', inset: '0', backgroundImage: this.tooth });
    els.cursor.innerHTML = `<path d="M3 2.5 L3 24 L8.6 18.9 L12.4 27.4 L16.1 25.8 L12.4 17.6 L20 17.4 Z" fill="${v.ink}" stroke="${v.surface}" stroke-width="1.8" stroke-linejoin="round"/>`;
    els.cursor.style.filter = 'drop-shadow(0 3px 3px rgba(60,48,28,0.28))';
  },
  frame(t) {
    this.sheets.forEach((s, i) => {
      const ph = (CM.loop ? (2 * Math.PI * t) / CM.T : 0.35 * t) + s.p, k = this.drift * CM.W * 0.008;
      s.ph = [k * Math.sin(ph), k * Math.cos(ph), 1.4 * this.drift * Math.sin(ph + i)];
    });
    return {};
  },
  grid(bg, v) {
    this.sheets.forEach((s, i) => {
      const par = 0.10 + 0.08 * i, x = (v.x - CM.W / 2) * par + s.ph[0], y = (v.y - CM.H / 2) * par + s.ph[1];
      s.el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${s.ph[2].toFixed(3)}deg)`;
    });
  },
  surface(el, m) {
    const v = this.vars, f = CM.css(CM.mix(CM.mix(CM.rgb(v.surface), CM.rgb(v.accent), m.a), CM.rgb(v.ink), m.k));
    el.style.background = `${this.tooth} 0 0 / 180px, ${f}`;
    const dark = v.shade === '0,0,0', sh = a => `rgba(${v.shade},${dark ? Math.min(0.6, a * 2.6) : a})`;
    el.style.boxShadow = `inset 0 1px 0 rgba(255,255,255,${dark ? 0.1 : 0.45}), 0 1px 1px ${sh(0.22)}, 0 3px 5px ${sh(0.1)}, 0 18px 34px ${sh(0.15)}`;
  },
  after() {
    /* swaps: the content unfolds from its top edge */
    for (const name in CM.ST) {
      const r = CM.ST[name].root;
      if (r.style.display === 'none') continue;
      const k = CM.c01(parseFloat(r.style.opacity));
      r.style.transformOrigin = '50% 0%';
      r.style.transform = k > 0.999 ? 'none' : `rotateX(${(-this.fold * (1 - k)).toFixed(2)}deg)`;
      r.style.opacity = CM.smooth(k * 1.6).toFixed(3);
    }
  },
  /* A pen stroke under a word: const u = CM.style.underline(st, x, y, w); in seek: u.draw(k) with k 0 -> 1 */
  underline(st, x, y, w, { color = 'var(--accent)', width = 5, parent, seed = 1 } = {}) {
    const el = CM.svg('svg', parent || st.root, { width: w, height: 24, viewBox: `0 0 ${w} 24` });
    el.style.cssText = `position:absolute;overflow:visible;left:${x - w / 2 + st.w / 2}px;top:${y - 12 + st.h / 2}px`;
    const q = i => (CM.rand(i, seed) - 0.5) * 7;
    const p = CM.svg('path', el, { d: `M2 ${13 + q(1)} C ${w * 0.25} ${8 + q(2)}, ${w * 0.42} ${17 + q(3)}, ${w * 0.6} ${11 + q(4)} S ${w * 0.9} ${9 + q(5)}, ${w - 2} ${12 + q(6)}`, pathLength: 1, fill: 'none', 'stroke-linecap': 'round' });
    p.style.stroke = color; p.style.strokeWidth = width;
    return { el, draw(k) { k = CM.c01(k); el.style.visibility = k > 0.001 ? 'visible' : 'hidden'; p.style.strokeDasharray = k > 0.999 ? 'none' : '1 1'; p.style.strokeDashoffset = (1 - k).toFixed(4); } };
  },
});
