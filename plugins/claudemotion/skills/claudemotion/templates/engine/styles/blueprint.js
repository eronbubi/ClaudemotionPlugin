/* Blueprint: a technical drawing that measures itself. Drafting blue with a two-step grid, thin
   white lines, hatched accents, center lines, and dimension lines whose numbers are the real
   size of the shape while it morphs. Content is plotted from left to right. Precise motion.
   ?palette=  white | board | cad (default: blue) */
CM.defineStyle('blueprint', {
  vars: {
    bg: '#0F4580', surface: '#0D3D72', ink: '#F2F8FF', muted: '#A9C8EA', soft: '#1B568F', line: '#CFE4FA',
    accent: '#FFD447', 'accent-ink': '#0B2D54', accent2: '#7FD4FF', accent3: '#8CF0B5', accent4: '#FF8A70', grid: '#9CC8F5',
  },
  palettes: {
    white: { bg: '#F4F7FB', surface: '#FFFFFF', ink: '#143B73', muted: '#6C87AD', soft: '#E3ECF7', line: '#2B5EA8', accent: '#1D4FA0', 'accent-ink': '#FFFFFF', accent2: '#D8452F', accent3: '#1F8F5A', accent4: '#E0A100', grid: '#5F8FD0' },
    board: { bg: '#17402F', surface: '#143829', ink: '#F0F7EE', muted: '#A3C7B0', soft: '#22543F', line: '#D3E8D8', accent: '#F4D35E', 'accent-ink': '#12301F', accent2: '#8FD3C8', accent3: '#B9E769', accent4: '#F28F79', grid: '#9CCFB0' },
    cad: { bg: '#15181C', surface: '#1B1F24', ink: '#E9EEF2', muted: '#8D99A5', soft: '#2A3037', line: '#C2CCD6', accent: '#22C55E', 'accent-ink': '#06170C', accent2: '#38BDF8', accent3: '#FACC15', accent4: '#F87171', grid: '#6B7A89' },
  },
  font: { family: 'IBM Plex Mono', href: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&display=block', weights: ['400', '500', '600'], body: 500, bold: 600 },
  morph: { w: 15, z: 1, cam: 7.5 },
  spring: { w: 24, z: 1 },
  pop: { w: 22, z: 1 },
  swap: { blur: 0, dy: 0, scale: 0, w: 14 },
  timeStep: 0,
  dims: true,       // dimension lines around the shape
  clip: { look: 'edges', css: { borderRadius: '0', boxShadow: '0 0 0 2px var(--line)' } },
  sheet: true,      // the drawing frame with zone marks
  radius: 14,       // corners never get rounder than this
  mount(els) {
    const v = this.vars, g = CM.rgb(v.grid), { W, H } = CM;
    this.lines = CM.h('div', els.bg, { position: 'absolute', inset: '0', backgroundImage: [0.34, 0.34, 0.13, 0.13].map((a, i) => `linear-gradient(${i % 2 ? 0 : 90}deg, ${CM.css(g, a)} 0 1.5px, transparent 1.5px)`).join(',') });
    if (this.sheet) {
      /* frame, ticks and zone marks, fixed to the screen */
      const s = CM.svg('svg', els.fx, { width: W, height: H, viewBox: `0 0 ${W} ${H}` }), a = Math.round(Math.min(W, H) * 0.022), b = Math.round(a * 2.3), f = Math.round(a * 0.78);
      const nx = Math.max(4, Math.round(W / 240)), ny = Math.max(4, Math.round(H / 240)), L = (d, w) => CM.svg('path', s, { d, fill: 'none', stroke: v.line, 'stroke-width': w, opacity: 0.75 });
      L(`M${a} ${a}H${W - a}V${H - a}H${a}Z`, 1.5); L(`M${b} ${b}H${W - b}V${H - b}H${b}Z`, 2.5);
      const T = (x, y, c) => { CM.svg('text', s, { x, y, fill: v.muted, 'font-size': f, 'text-anchor': 'middle', 'dominant-baseline': 'central' }).textContent = c; };
      for (let i = 0; i < nx; i++) { const x = b + ((W - 2 * b) * (i + 0.5)) / nx, t = b + ((W - 2 * b) * (i + 1)) / nx; T(x, (a + b) / 2, i + 1); T(x, H - (a + b) / 2, i + 1); if (i < nx - 1) L(`M${t} ${a}V${b}M${t} ${H - a}V${H - b}`, 1.5); }
      for (let i = 0; i < ny; i++) { const y = b + ((H - 2 * b) * (i + 0.5)) / ny, t = b + ((H - 2 * b) * (i + 1)) / ny, c = String.fromCharCode(65 + i); T((a + b) / 2, y, c); T(W - (a + b) / 2, y, c); if (i < ny - 1) L(`M${a} ${t}H${b}M${W - a} ${t}H${W - b}`, 1.5); }
    }
    /* center lines behind the shape, dimension lines on top; both in world units */
    const layer = before => { const s = CM.svg('svg', null, { width: 1, height: 1 }); s.style.cssText = 'position:absolute;left:0;top:0;overflow:visible'; els.cam.insertBefore(s, before); return s; };
    this.axis = CM.svg('path', layer(els.shape), { fill: 'none', stroke: v.muted, 'stroke-dasharray': '22 6 4 6' });
    const top = layer(els.over);
    this.dim = CM.svg('path', top, { fill: 'none', stroke: v.line });
    this.arrows = CM.svg('path', top, { fill: v.line });
    this.tags = [0, 1].map(() => CM.svg('text', top, { fill: v.ink, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-weight': 500 }));
    const hair = 'd="M3 -9 V14 M-8.5 2.5 H14.5" fill="none"';
    els.cursor.innerHTML = `<path ${hair} stroke="${v.surface}" stroke-width="5.5"/><circle cx="3" cy="2.5" r="5" fill="none" stroke="${v.surface}" stroke-width="5.5"/><path ${hair} stroke="${v.accent}" stroke-width="2"/><circle cx="3" cy="2.5" r="5" fill="none" stroke="${v.accent}" stroke-width="2"/>`;
  },
  grid(bg, v) {
    const g = 28 * v.s, G = 140 * v.s, o = k => `${(v.x - k / 2).toFixed(2)}px ${(v.y - k / 2).toFixed(2)}px`;
    this.lines.style.backgroundSize = `${G}px ${G}px, ${G}px ${G}px, ${g}px ${g}px, ${g}px ${g}px`;
    this.lines.style.backgroundPosition = [o(G), o(G), o(g), o(g)].join(',');
  },
  surface(el, m) {
    const v = this.vars, u = 1 / m.cam, hatch = CM.rgb(v['accent-ink']);
    const fill = CM.mix(CM.mix(CM.rgb(v.surface), CM.rgb(v.accent), m.a), CM.rgb(v.ink), m.k);
    el.style.borderRadius = Math.min(this.radius, m.r, m.w / 2, m.h / 2) + 'px';
    el.style.background = `repeating-linear-gradient(-45deg, ${CM.css(hatch, (0.13 * m.a).toFixed(3))} 0 ${2 * u}px, transparent ${2 * u}px ${13 * u}px), ${CM.css(fill)}`;
    el.style.boxShadow = `inset 0 0 0 ${3 * u}px ${v.line}`;
  },
  after(t, m) {
    /* swaps: plotted from left to right */
    for (const name in CM.ST) {
      const r = CM.ST[name].root;
      if (r.style.display === 'none') continue;
      const k = CM.smooth(parseFloat(r.style.opacity));
      r.style.opacity = '1';
      r.style.clipPath = k > 0.995 ? 'none' : `inset(-20px ${((1 - k) * 100).toFixed(2)}% -20px -20px)`;
    }
    /* drawn at a constant size on screen, so divide by the zoom */
    const u = 1 / CM.view.s, w = m.w / 2, h = m.h / 2, gap = 14 * u, off = 58 * u, ext = 74 * u, a = 15 * u, b = 5 * u, f = 27 * u, n = x => x.toFixed(2);
    this.axis.setAttribute('d', `M${n(-w - 110 * u)} 0H${n(w + 20 * u)}M0 ${n(-h - 70 * u)}V${n(h + 34 * u)}`);
    this.axis.setAttribute('stroke-width', 1.6 * u); this.axis.setAttribute('stroke-dasharray', [26, 8, 5, 8].map(x => n(x * u)).join(' '));
    const show = this.dims && m.w > 4 && m.h > 4;
    [this.dim, this.arrows, ...this.tags].forEach(e => { e.style.display = show ? '' : 'none'; });
    if (!show) return;
    const tw = (String(Math.round(m.w)).length * 0.6 + 1) * f, th = 1.5 * f, y = h + off, x = w + off;
    this.dim.setAttribute('d', `M${n(-w)} ${n(h + gap)}V${n(h + ext)}M${n(w)} ${n(h + gap)}V${n(h + ext)}M${n(w + gap)} ${n(-h)}H${n(w + ext)}M${n(w + gap)} ${n(h)}H${n(w + ext)}`
      + `M${n(-w)} ${n(y)}H${n(-tw / 2)}M${n(tw / 2)} ${n(y)}H${n(w)}M${n(x)} ${n(-h)}V${n(Math.min(-th / 2, 0))}M${n(x)} ${n(th / 2)}V${n(h)}`);
    this.dim.setAttribute('stroke-width', 1.8 * u);
    this.arrows.setAttribute('d', `M${n(-w)} ${n(y)}l${n(a)} ${n(-b)}v${n(2 * b)}ZM${n(w)} ${n(y)}l${n(-a)} ${n(-b)}v${n(2 * b)}ZM${n(x)} ${n(-h)}l${n(-b)} ${n(a)}h${n(2 * b)}ZM${n(x)} ${n(h)}l${n(-b)} ${n(-a)}h${n(2 * b)}Z`);
    [[0, y, m.w], [x, 0, m.h]].forEach(([tx, ty, val], i) => { const e = this.tags[i]; e.setAttribute('x', n(tx)); e.setAttribute('y', n(ty)); e.setAttribute('font-size', n(f)); e.textContent = Math.round(val); });
  },
});
