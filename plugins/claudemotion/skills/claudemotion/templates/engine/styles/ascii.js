/* ASCII: two colors, like a terminal, and 70 characters (asciikit.js). A field of small characters
   drifts behind the camera, the shape is a window with a frame and a shadow made of characters,
   plain colored elements (bars, knobs, dots) become blocks of characters, and swaps arrive cell by
   cell. Nothing is shaded or tinted: what has to stand out gets a denser character or reverse video.
   For pictures, 3D and big words use the kit: CM.ascii.screen. Needs engine/asciikit.js.

   ?palette=  amber | ice | white | paper (default: Convergent green on black)
   ?cell=10   width of a character in px (height is twice that) */
(function () {
  const two = (bg, ink) => ({ bg, surface: bg, ink, muted: ink, soft: bg, line: ink, accent: ink, 'accent-ink': bg, accent2: ink, accent3: ink, accent4: ink });
CM.defineStyle('ascii', {
  vars: two('#030805', '#5AF682'),
  palettes: { amber: two('#080502', '#FFB02E'), ice: two('#03070C', '#6CCBFF'), white: two('#000000', '#FFFFFF'), paper: two('#FFFFFF', '#0F5A26') },
  font: { family: 'JetBrains Mono', href: 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700;800&display=block', weights: ['500', '700', '800'], body: 500, bold: 800 },
  morph: { w: 18, z: 1, cam: 10 },
  spring: { w: 28, z: 1 },
  pop: { w: 28, z: 1 },
  swap: { blur: 0, dy: 0, scale: 0, w: 14 },
  timeStep: 1 / 30,   // characters hold for two 60 fps frames ...
  stepPhase: 0.25,    // ... and change between two frames, so motion blur never smears them
  steady: true,       // render.py captures each step once
  cell: 0,            // character width in px, 0 = automatic
  field: 0.5,         // how much of the background the drifting characters cover, 0 = off
  clip: { look: 'ascii' },
  css: `#shape svg, #over svg { stroke-linecap: butt; stroke-linejoin: miter; }`,
  mount(els) {
    const v = this.vars;
    this.P = Math.round(+CM.Q.get('cell') || this.cell || Math.max(4, 2 * Math.round(Math.min(CM.W, CM.H) / 216)));
    const S = (this.S = CM.ascii.screen(els.bg, { cell: this.P, bg: v.bg, color: v.ink }));
    S.clear(); this.n = CM.ascii.RAMP;
    els.cursor.innerHTML = `<path d="M3 2.5 L3 24 L8.6 18.9 L12.4 27.4 L16.1 25.8 L12.4 17.6 L20 17.4 Z" fill="${v.bg}" stroke="${v.accent}" stroke-width="2" stroke-linejoin="miter"/>`;
  },
  /* one character in the ink color, repeated as a background */
  tile(ch) {
    this.tiles = this.tiles || {};
    if (!this.tiles[ch]) {
      const c = document.createElement('canvas'); c.width = 40; c.height = 80;
      const g = c.getContext('2d'); g.fillStyle = this.vars.ink; g.font = '800 74px "JetBrains Mono"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 20, 42);
      this.tiles[ch] = `url(${c.toDataURL()})`;
    }
    return this.tiles[ch];
  },
  /* Once, after the fonts are in: colored elements without text will be printed as blocks of
     characters (see blocks). data-ch="%" on an element fixes the character, data-ch="" leaves it alone. */
  prepare() {
    this.list = [];
    for (const st of Object.values(CM.ST || {})) for (const e of st.root.querySelectorAll('div, span')) {
      if (e.textContent.trim() || e.dataset.ch === '' || e.querySelector('svg, canvas, img')) continue;
      const c = getComputedStyle(e).backgroundColor.match(/[\d.]+/g);
      if (c && !(c.length > 3 && +c[3] < 0.05)) this.list.push({ e, st, set: '', d: 1 });
    }
  },
  /* The color a page gives an element becomes the density of its characters: soft = dots, accent = # */
  blocks() {
    const bg = CM.rgb(this.vars.bg), span = Math.hypot(...CM.rgb(this.vars.ink).map((v, i) => v - bg[i]));
    for (const b of this.list || []) {
      if (b.st.root.style.display === 'none') continue;
      const s = b.e.style;
      if (!b.set || s.backgroundColor !== b.set) { s.backgroundImage = 'none'; const c = getComputedStyle(b.e).backgroundColor.match(/[\d.]+/g).map(Number); b.d = CM.c01(Math.hypot(...bg.map((v, i) => c[i] - v)) / span); }
      const u = this.P / CM.view.s, ch = b.e.dataset.ch || ':+x8#'[Math.min(4, Math.floor(b.d * 5))];
      Object.assign(s, { borderRadius: '0', boxShadow: 'none', backgroundColor: CM.css(bg), backgroundImage: this.tile(ch), backgroundSize: `${u}px ${2 * u}px`, backgroundRepeat: 'repeat' });
      b.set = s.backgroundColor;
    }
  },
  frame(t) { this.now = t; return {}; },
  snapView(x, y) { const P = this.P; return [Math.round(x / P) * P, Math.round(y / P) * P]; },
  surface(el, m) {
    const v = this.vars, P = this.P, V = CM.view, s = V.s;
    const fill = CM.mix(CM.mix(CM.rgb(v.surface), CM.rgb(v.accent), m.a), CM.rgb(v.ink), m.k);
    /* the window covers whole characters */
    const x0 = Math.round((V.x - (s * m.w) / 2) / P), x1 = Math.round((V.x + (s * m.w) / 2) / P), y0 = Math.round((V.y - (s * m.h) / 2) / (2 * P)), y1 = Math.round((V.y + (s * m.h) / 2) / (2 * P));
    this.box = [x0, y0, x1, y1, m.a, m.k];
    Object.assign(el.style, { left: (x0 * P - V.x) / s + 'px', top: (y0 * 2 * P - V.y) / s + 'px', width: ((x1 - x0) * P) / s + 'px', height: ((y1 - y0) * 2 * P) / s + 'px', borderRadius: '0', boxShadow: 'none', background: CM.css(fill) });
  },
  after(t) {
    const S = this.S, [x0, y0, x1, y1, a, k] = this.box, T = CM.loop ? CM.T : 8, w = (2 * Math.PI * t) / T, V = CM.view;
    const n1 = CM.loop ? Math.max(1, Math.round(T / 5)) : 1.6, n2 = CM.loop ? Math.max(1, Math.round(T / 7)) : 1.1, dx = -(V.x - CM.W / 2) / this.P * 0.4, dy = -(V.y - CM.H / 2) / this.P * 0.2;
    S.cells();   // empties the grid: the kit draws no light here
    const hot = Math.max(a, k);
    S.map((c, r) => {
      const inX = c >= x0 && c < x1, inY = r >= y0 && r < y1;
      if (inX && inY) return null;
      /* frame: one row above and below, two columns at the sides, with a light running round it */
      const fx = c >= x0 - 2 && c < x1 + 2, fy = r >= y0 - 1 && r < y1 + 1;
      if (fx && fy && x1 > x0 && y1 > y0) {
        const side = !inX, ang = Math.atan2(r - (y0 + y1) / 2, (c - (x0 + x1) / 2) / 2) / (2 * Math.PI) + 0.5, d = (((ang - n1 * (t / T)) % 1) + 1) % 1, g = Math.exp(-d * 9);
        return [g > 0.55 ? '@' : g > 0.3 ? '%' : side && !inY ? '+' : side ? (hot > 0.5 ? '#' : '|') : hot > 0.5 ? '#' : '-', 1, 0];
      }
      /* shadow, two cells down and right */
      if (c >= x0 && c < x1 + 4 && r >= y0 + 1 && r < y1 + 2) return [(c + r) % 2 ? ':' : '.', 1, 0];
      return null;
    });
    if (this.field) S.haze(n1 * w, n2 * w, this.field, dx, dy);
    /* no drifting characters behind the window */
    S.map((c, r) => (c >= x0 && c < x1 && r >= y0 && r < y1 ? false : null));
    S.paint(); this.blocks();
    /* swaps: the content arrives and leaves cell by cell */
    for (const name in CM.ST) {
      const r = CM.ST[name].root; if (r.style.display === 'none') continue;
      const lvl = Math.round(CM.c01(parseFloat(r.style.opacity)) * 16); r.style.opacity = '1';
      if (lvl >= 16) { r.style.maskImage = 'none'; continue; }
      Object.assign(r.style, { maskImage: this.holes(lvl), maskSize: `${(24 * this.P) / V.s}px ${(24 * this.P) / V.s}px`, maskRepeat: 'repeat' });
    }
  },
  holes(lvl) {
    this.hm = this.hm || [];
    if (!this.hm[lvl]) {
      const c = document.createElement('canvas'); c.width = 96; c.height = 96; const g = c.getContext('2d');
      for (let y = 0; y < 12; y++) for (let x = 0; x < 24; x++) if (CM.ascii.hash(x, y, 5) * 16 < lvl) g.fillRect(x * 4, y * 8, 4, 8);
      this.hm[lvl] = `url(${c.toDataURL()})`;
    }
    return this.hm[lvl];
  },
});
})();
