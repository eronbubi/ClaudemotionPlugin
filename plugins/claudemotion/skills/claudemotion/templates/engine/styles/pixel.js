/* Pixel: 8-bit, with real pixels. The whole stage goes through a mosaic filter that takes one
   sample per cell, so shapes, text and cursor share one grid, and nothing is anti-aliased.
   Text uses the bundled 5x7 font and is moved onto the grid once (prepare), content swaps
   with an ordered dither instead of a fade, and the sky behind is dithered too.
   Needs engine/pixelkit.js.

   ?px=5        screen px per pixel (default: 4 at 1080, 5 at 1440)
   ?palette=    gameboy | mono | arcade | candy | forest (default: night)
   ?crt=1       scanlines and a soft vignette on top */
CM.defineStyle('pixel', {
  vars: {
    bg: '#1B1B3F', bg2: '#4A2F6E', star: '#F7F1D5', surface: '#F7F1D5', ink: '#14122B', muted: '#6B6486', soft: '#DCD3B4',
    line: '#14122B', accent: '#F2453D', 'accent-ink': '#FFFFFF', accent2: '#2FA8FF', accent3: '#3CC46B', accent4: '#FFC83D', shadow: '#0E0D24',
  },
  palettes: {
    gameboy: { bg: '#8BAC0F', bg2: '#9BBC0F', star: '#306230', surface: '#9BBC0F', ink: '#0F380F', muted: '#306230', soft: '#8BAC0F', line: '#0F380F', accent: '#306230', 'accent-ink': '#9BBC0F', accent2: '#306230', accent3: '#306230', accent4: '#0F380F', shadow: '#306230' },
    mono: { bg: '#FFFFFF', bg2: '#000000', star: '#000000', surface: '#FFFFFF', ink: '#000000', muted: '#000000', soft: '#FFFFFF', line: '#000000', accent: '#000000', 'accent-ink': '#FFFFFF', accent2: '#000000', accent3: '#000000', accent4: '#FFFFFF', shadow: '#000000' },
    arcade: { bg: '#05030F', bg2: '#1A0838', star: '#FF3DA5', surface: '#14102E', ink: '#F4F0FF', muted: '#9A8FD0', soft: '#2B2358', line: '#29E7FF', accent: '#FF2E88', 'accent-ink': '#FFFFFF', accent2: '#29E7FF', accent3: '#7CFF4F', accent4: '#FFE14A', shadow: '#000000' },
    candy: { bg: '#FFD1E3', bg2: '#BFE6FF', star: '#FFFFFF', surface: '#FFFDF8', ink: '#4A2A55', muted: '#9A6FA5', soft: '#FFE6F0', line: '#4A2A55', accent: '#FF6FA8', 'accent-ink': '#FFFFFF', accent2: '#5CC8F5', accent3: '#7ED6A0', accent4: '#FFD166', shadow: '#D98FB5' },
    forest: { bg: '#BFE3C0', bg2: '#F3F7DC', star: '#FFFFFF', surface: '#FFFFFF', ink: '#10261A', muted: '#4E7A5E', soft: '#DDF2DF', line: '#10261A', accent: '#1FA855', 'accent-ink': '#FFFFFF', accent2: '#2D7FF0', accent3: '#8FD14F', accent4: '#FFC83D', shadow: '#6FAF83' },
  },
  font: { family: CM.pixel.family, css: CM.pixel.fontCss, weights: ['400', '700'], body: 400, bold: 700 },
  morph: { w: 17, z: 0.8, cam: 9 },
  spring: { w: 26, z: 0.9 },
  pop: { w: 26, z: 0.6 },
  swap: { blur: 0, dy: 0, scale: 0, w: 16 },
  timeStep: 1 / 30,   // two 60 fps frames per step ...
  stepPhase: 0.25,    // ... that change between two frames: all subframes agree, motion blur never softens a pixel
  steady: true,       // everything moves on these steps, so render.py captures each step once
  cell: 0,            // screen px per pixel, 0 = automatic
  crt: false,
  clip: { look: 'dither' },   // footage in the palette, one cell per pixel (CM.clip in edit.js)
  stars: 70,
  shake: 2,           // cells, on CM.impacts
  bursts: [],         // [{ t, x, y, c? }] in seconds and world units: square sparks
  css: `
    #cam, #cam * { text-rendering: geometricPrecision; }
    #shape canvas, #over canvas { image-rendering: pixelated; }`,
  mount(els) {
    const { W, H } = CM;
    const P = (this.P = CM.pixel.cell = Math.round(+CM.Q.get('px') || this.cell || Math.max(2, Math.min(W, H) / 270)));
    /* mosaic: keep the middle pixel of every cell, then grow it by doubling until it fills the cell */
    const c = P >> 1;
    let grow = '', size = 1, last = 'm0', id = 0;
    while (size < P) {
      const d = Math.min(size, P - size), x = `x${id}`, y = `m${++id}`;
      grow += `<feOffset in="${last}" dx="${d}" dy="0" result="${x}o"/><feMerge result="${x}"><feMergeNode in="${last}"/><feMergeNode in="${x}o"/></feMerge>
        <feOffset in="${x}" dx="0" dy="${d}" result="${y}o"/><feMerge result="${y}"><feMergeNode in="${x}"/><feMergeNode in="${y}o"/></feMerge>`;
      size += d; last = y;
    }
    const defs = CM.svg('svg', document.body, { width: 0, height: 0 });
    defs.style.position = 'absolute';
    defs.innerHTML = `<filter id="cm-mosaic" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}" color-interpolation-filters="sRGB">
      <feFlood x="${c}" y="${c}" width="1" height="1" flood-color="#000" result="dot"/>
      <feComposite in="dot" in2="dot" operator="over" x="0" y="0" width="${P}" height="${P}" result="cell"/>
      <feTile in="cell" x="0" y="0" width="${W}" height="${H}" result="dots"/>
      <feComposite in="SourceGraphic" in2="dots" operator="in" result="pick"/>
      <feOffset in="pick" dx="${-c}" dy="${-c}" result="m0"/>${grow}</filter>`;
    els.stage.style.filter = 'url(#cm-mosaic)';
    /* the sky */
    this.sky = CM.pixel.canvas(els.bg, W, H, P);
    this.paintSky();
    if (this.crt || CM.Q.get('crt') === '1') CM.h('div', document.body, {
      position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px', pointerEvents: 'none',
      background: `repeating-linear-gradient(0deg, rgba(0,0,0,0.26) 0 ${Math.max(1, P / 2)}px, rgba(0,0,0,0) ${Math.max(1, P / 2)}px ${P}px), radial-gradient(120% 120% at 50% 50%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.5) 100%)`,
    });
    /* the arrow cursor, one art pixel per cell */
    const arrow = ['X.......', 'XX......', 'XoX.....', 'XooX....', 'XoooX...', 'XooooX..', 'XoooooX.', 'XoooXXXX', 'XoXoX...', 'XX.XoX..', 'X..XoX..', '....X...'];
    const u = P / 1.3, v = this.vars;
    els.cursor.innerHTML = arrow.map((r, y) => [...r].map((ch, x) => (ch === '.' ? '' : `<rect x="${(3 + x * u).toFixed(3)}" y="${(2.5 + y * u).toFixed(3)}" width="${(u + 0.02).toFixed(3)}" height="${(u + 0.02).toFixed(3)}" fill="${ch === 'X' ? v.line : v.surface}"/>`)).join('')).join('');
    this.sparks = Array.from({ length: 22 }, (_, i) => CM.h('div', els.fx, { position: 'absolute', left: '0', top: '0', width: P * (1 + (i % 2)) + 'px', height: P * (1 + (i % 2)) + 'px', display: 'none' }));
  },
  /* bg at the top, bg2 at the bottom, mixed only through the dither pattern */
  paintSky() {
    const { w, h } = this.sky, o = document.createElement('canvas');
    o.width = w; o.height = h;
    const g = o.getContext('2d'), B = CM.pixel.bayer;
    g.fillStyle = this.vars.bg; g.fillRect(0, 0, w, h);
    g.fillStyle = this.vars.bg2;
    const mono = CM.paletteName === 'mono';
    for (let y = 0; y < h; y++) {
      const k = mono ? 0.3 * Math.max(0, (y / h - 0.45) / 0.55) : CM.smooth((y / h - 0.15) / 0.85) * 1.02;
      for (let x = 0; x < w; x++) if ((B[((y >> 1) % 4) * 4 + ((x >> 1) % 4)] + 0.5) / 16 < k) g.fillRect(x, y, 1, 1);
    }
    this.skyImg = o;
  },
  /* Once, after the fonts are in: round every text in every state to whole font pixels at the
     zoom the state rests at, and shift it onto the grid. Pages keep their normal layout code. */
  prepare(els) {
    const P = this.P, { cam, shape } = els, EM = 10;
    const keep = [cam.style.transform, shape.style.cssText];
    const roots = Object.values(CM.ST || {});
    roots.forEach(S => { S.root.style.display = 'none'; });
    for (const S of roots) {
      const z = S.z, cell = P / z;
      cam.style.transform = `translate(${CM.W / 2}px,${CM.H / 2}px) scale(${z})`;
      Object.assign(shape.style, { left: -S.w / 2 + 'px', top: -S.h / 2 + 'px', width: S.w + 'px', height: S.h + 'px', transform: 'none' });
      S.root.style.display = 'block';
      S.root.style.setProperty('--lw', cell + 'px');
      const texts = [...S.root.querySelectorAll('*')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && !e.closest('svg'));
      for (const e of texts) {
        const cs = getComputedStyle(e), fs = parseFloat(cs.fontSize), k = Math.max(1, Math.round((fs * z) / (EM * P))), nf = EM * k * cell;
        const lh = cs.lineHeight === 'normal' ? 1.2 * fs : parseFloat(cs.lineHeight), nl = Math.round((lh / fs) * EM) * k * cell;
        /* absolutely placed text keeps its middle where it was */
        if (cs.position === 'absolute' && e.style.top) e.style.top = parseFloat(cs.top) + (lh - nl) / 2 + 'px';
        Object.assign(e.style, { fontSize: nf + 'px', lineHeight: nl + 'px', letterSpacing: '0px', wordSpacing: '0px' });
      }
      for (const e of [...texts, ...S.root.querySelectorAll('canvas[data-px]')]) this.snap(e, z);
      S.root.style.display = 'none';
    }
    [cam.style.transform, shape.style.cssText] = keep;
  },
  /* Shift one resting element onto the grid: text by its baseline, anything else by its corner. */
  snap(e, z) {
    const P = this.P;
    let x, y;
    if (e.tagName === 'CANVAS') { const r = e.getBoundingClientRect(); x = r.left; y = r.top; } else {
      const m = document.createElement('span');
      Object.assign(m.style, { display: 'inline-block', width: '0', height: '0' });
      e.insertBefore(m, e.firstChild);
      const r = m.getBoundingClientRect(); x = r.left; y = r.bottom;
      m.remove();
    }
    e.style.translate = `${((Math.round(x / P) * P - x) / z).toFixed(4)}px ${((Math.round(y / P) * P - y) / z).toFixed(4)}px`;
  },
  snapView(x, y) { const P = this.P; return [Math.round(x / P) * P, Math.round(y / P) * P]; },
  frame(t) {
    this.now = t;
    let sh = 0;
    for (const ti of CM.impacts) for (const tt of CM.loop ? [t, t + CM.T] : [t]) { const x = tt - ti; if (x >= 0 && x < 0.3) sh = Math.max(sh, 1 - x / 0.3); }
    const n = Math.floor(t * 30), a = Math.ceil(this.shake * sh) * this.P;
    return sh > 0 ? { shakeX: a * Math.sign(CM.rand(n, 3) - 0.5), shakeY: a * Math.sign(CM.rand(n, 5) - 0.5) } : {};
  },
  grid(bg, v) {
    /* stars: they drift behind the camera and twinkle; whole cycles per loop */
    const { g, w, h } = this.sky, P = this.P, t = this.now || 0;
    const ox = (v.x - CM.W / 2) / P * 0.35, oy = (v.y - CM.H / 2) / P * 0.35;
    g.drawImage(this.skyImg, 0, 0);
    g.fillStyle = this.vars.star;
    for (let i = 0; i < this.stars; i++) {
      const d = 0.4 + 0.6 * CM.rand(i, 4), cyc = 1 + (i % 3), T = CM.loop ? CM.T : 6;
      const x = Math.floor((((CM.rand(i, 1) * w + ox * d) % w) + w) % w), y = Math.floor((((CM.rand(i, 2) * h + oy * d) % h) + h) % h);
      const on = Math.sin(2 * Math.PI * (cyc * t / T + CM.rand(i, 3)));
      if (on < -0.55) continue;
      g.fillRect(x, y, 1, 1);
      if (on > 0.8 && i % 4 === 0) { g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); }
    }
  },
  surface(el, m) {
    const v = this.vars, u = this.P / m.cam;
    const fill = CM.mix(CM.mix(CM.rgb(v.surface), CM.rgb(v.accent), m.a), CM.rgb(v.ink), m.k);
    const flat = CM.paletteName === 'mono' || CM.paletteName === 'gameboy';
    const hi = CM.css(flat ? fill : CM.mix(fill, [255, 255, 255], 0.5)), lo = CM.css(flat ? fill : CM.mix(fill, [0, 0, 0], 0.22));
    const px = n => (n * u).toFixed(3) + 'px';
    el.style.background = CM.css(fill);
    el.style.boxShadow = `inset 0 0 0 ${px(1)} ${v.line}, inset ${px(2)} ${px(2)} 0 0 ${hi}, inset ${px(-2)} ${px(-2)} 0 0 ${lo}, ${px(2)} ${px(2)} 0 0 ${v.shadow}`;
  },
  after(t) {
    /* swaps: the presence opacity becomes a dither level */
    for (const name in CM.ST) {
      const r = CM.ST[name].root;
      if (r.style.display === 'none') continue;
      const lvl = Math.round(CM.c01(parseFloat(r.style.opacity)) * 16);
      r.style.opacity = '1';
      if (lvl >= 16) { r.style.maskImage = 'none'; continue; }
      const cell = (4 * this.P) / CM.view.s;
      Object.assign(r.style, { maskImage: CM.pixel.mask(lvl), maskSize: `${cell}px ${cell}px`, maskRepeat: 'repeat' });
    }
    /* the cursor sits on the grid; a click moves it one cell instead of scaling it */
    const cur = CM.cursorAt ? CM.cursorAt(t) : null;
    if (cur) {
      const G = this.P, V = CM.view, dn = (cur[2] ?? 1) < 0.96 ? G : 0;
      CM.els.cursor.style.transform = `translate(${Math.round((V.x + V.s * cur[0]) / G) * G + dn - 3}px,${Math.round((V.y + V.s * cur[1]) / G) * G + dn - 2.5}px) scale(1.3)`;
    }
    /* sparks: ballistic, square, stepping out when they end */
    const v = CM.view, P = this.P, cols = [this.vars.accent4, this.vars.accent, this.vars.accent2, this.vars.accent3];
    this.sparks.forEach(s => { s.style.display = 'none'; });
    for (const b of this.bursts) {
      const x0 = t - b.t;
      if (x0 < 0 || x0 > 0.9) continue;
      this.sparks.forEach((s, i) => {
        if (x0 > 0.45 + 0.45 * CM.rand(i, 14)) return;
        const a = 2 * Math.PI * (i / this.sparks.length) + CM.rand(i, 11), sp = 260 + 420 * CM.rand(i, 12);
        const X = v.x + v.s * b.x + Math.cos(a) * sp * x0, Y = v.y + v.s * b.y + Math.sin(a) * sp * x0 + 700 * x0 * x0;
        Object.assign(s.style, { display: 'block', background: b.c || cols[i % 4], transform: `translate(${Math.round(X / P) * P}px,${Math.round(Y / P) * P}px)` });
      });
    }
  },
});
