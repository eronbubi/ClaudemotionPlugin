/* Liquid Glass: the shape is a piece of real glass (engine/glasskit.js, load it first). It bends the
   moving silk behind it at its rim, carries two light edges and throws a soft shadow.
   ?palette=  clear (colored silk, default) | dark (black, light edges) | light (white silk)
   class="lg" on any element inside a state turns its box into a second piece of glass on top
   (data-blur, data-tint="#RRGGBB", data-tinta="0.2", data-bevel set its look). */
CM.defineStyle('liquidglass', {
  vars: {
    bg: '#0A0F4A', surface: '#FFFFFF', ink: '#FFFFFF', muted: 'rgba(255,255,255,0.78)', soft: 'rgba(255,255,255,0.20)', line: 'rgba(255,255,255,0.34)',
    accent: '#0A84FF', 'accent-ink': '#FFFFFF', accent2: '#FF5FA2', accent3: '#FFC46B',
  },
  palettes: {
    clear: {},
    dark: { bg: '#020203', ink: '#FFFFFF', muted: 'rgba(255,255,255,0.64)', soft: 'rgba(255,255,255,0.12)', line: 'rgba(255,255,255,0.22)', accent: '#2E8BFF' },
    light: { bg: '#EEF1F6', surface: '#FFFFFF', ink: '#0B0C0F', muted: 'rgba(11,12,15,0.60)', soft: 'rgba(11,12,15,0.08)', line: 'rgba(11,12,15,0.14)', accent: '#0071E3', 'accent-ink': '#FFFFFF' },
  },
  font: { family: 'Inter', href: 'https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,500;14..32,600;14..32,700&display=block', weights: ['400', '500', '600', '700'], body: 500, bold: 600 },
  morph: { w: 11.5, z: 0.78, cam: 5.6 },
  spring: { w: 17, z: 0.95 },
  pop: { w: 17, z: 0.74 },
  swap: { blur: 9, dy: 0, scale: 0.05, w: 17 },
  timeStep: 0,
  css: `#shape { overflow: visible; } .st { overflow: visible; }`,
  /* look of the glass per tone; override in a page: Object.assign(CM.style.lens, { blur: 14 }) */
  lens: { bevel: 46, refract: 1, blur: 5, tintA: 0.06, shadow: 0.36, spec: 1, disp: 0.08 },
  wallSpeed: 0.16,          // radians per second of the backdrop outside of loops
  extra: null,              // t -> more shapes in screen px, drawn with the glass ({ x, y, w, h, r, group, merge, ... })
  content: null,            // a frame-sized 2D canvas behind the glass (redraw it in seek before CM.render)
  mount(els) {
    const pal = CM.paletteName || 'clear'; this.pal = CM.glass.palettes[pal] ? pal : 'clear';
    const c = document.createElement('canvas'); c.style.cssText = 'position:absolute;left:0;top:0'; els.bg.appendChild(c);
    this.G = CM.glass.stage(c, { w: CM.W, h: CM.H, palette: this.pal });
    const ink = this.pal === 'light' ? '#0B0C0F' : '#FFFFFF', rim = this.pal === 'light' ? '#FFFFFF' : 'rgba(10,12,30,0.5)';
    els.cursor.innerHTML = `<path d="M3 2.5 L3 24 L8.6 18.9 L12.4 27.4 L16.1 25.8 L12.4 17.6 L20 17.4 Z" fill="${ink}" stroke="${rim}" stroke-width="1.5" stroke-linejoin="round"/>`;
    els.cursor.style.filter = 'drop-shadow(0 4px 8px rgba(0,0,0,0.3))';
  },
  surface(el) { el.style.background = 'none'; el.style.boxShadow = 'none'; },
  after(t, m, els) {
    const v = CM.view, L = this.lens, light = this.pal === 'light', press = CM.pressAt ? CM.pressAt(t) : 1, s = v.s * press;
    const ac = CM.rgb(this.vars.accent).map(x => x / 255), white = [1, 1, 1], ink = light ? [0.043, 0.047, 0.059] : [1, 1, 1];
    const tint = CM.mix(CM.mix(white, ac, m.a), ink, m.k), dark = this.pal === 'dark', tintA = (dark ? 0.014 : L.tintA) + (light ? 0.10 : 0) + (dark ? 0.8 : 0.62) * m.a + (light ? 0.72 : dark ? 0.07 : 0.16) * m.k;
    const bevel = Math.min(L.bevel * Math.sqrt(Math.max(0.4, s)), Math.min(m.w, m.h) * s * 0.49);
    const shapes = m.w * s > 1 && m.h * s > 1 ? [{ x: v.x, y: v.y, w: m.w * s, h: m.h * s, r: Math.min(m.r, m.w / 2, m.h / 2) * s, rot: (v.rot || 0) * Math.PI / 180, ...L, bevel, tint, tintA, group: 1, shadow: L.shadow * (light ? 0.5 : 1) }] : [];
    for (const e of document.querySelectorAll('.lg')) {
      let op = 1, hid = false; for (let p = e; p && p !== els.stage; p = p.parentElement) { if (p.style.display === 'none') { hid = true; break; } if (p.style.opacity !== '') op *= +p.style.opacity; }
      if (hid || op < 0.01) continue; const r = e.getBoundingClientRect(), b = els.stage.getBoundingClientRect(); if (r.width < 2) continue; const d = e.dataset;
      const rad = (parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0) * (r.width / Math.max(1, e.offsetWidth));
      shapes.push({ x: r.left - b.left + r.width / 2, y: r.top - b.top + r.height / 2, w: r.width, h: r.height, r: rad, ...L, blur: +(d.blur ?? 3), bevel: Math.min(+(d.bevel ?? 22), Math.min(r.width, r.height) * 0.49), tint: d.tint || '#FFFFFF', tintA: +(d.tinta ?? (this.pal === 'dark' ? 0.03 : 0.10)), shadow: 0.2, group: 100 + shapes.length, layer: 1, opacity: op });
    }
    if (this.extra) shapes.push(...this.extra(t, m));
    const phase = CM.loop ? 2 * Math.PI * t / CM.T : t * this.wallSpeed;
    this.G.draw({ phase, shapes, content: this.content, cam: { x: (v.x - CM.W / 2) * 0.12, y: (v.y - CM.H / 2) * 0.12, s: 1 + 0.05 * Math.log2(Math.max(0.25, v.s)), rot: 0 } });
  },
});
CM.styles['liquid-glass'] = CM.styles.liquidglass;
