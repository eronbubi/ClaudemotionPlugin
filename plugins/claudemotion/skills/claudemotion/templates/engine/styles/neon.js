/* Neon: glowing tubes at night. Dark haze, a faint grid that follows the camera, panels outlined
   with a tube that flickers on with every new state and lights its surroundings.
   Headlines get class "glow". This is the only style where glows are the point.
   ?palette=  green | gold | ice (default: pink and cyan) */
CM.defineStyle('neon', {
  vars: {
    bg: '#07051A', surface: '#100B2C', ink: '#F6F2FF', muted: '#9B92C8', soft: '#21184A', line: '#4A3C8C',
    accent: '#FF2E93', 'accent-ink': '#FFFFFF', accent2: '#22E1FF', accent3: '#A6FF4D', accent4: '#FFC53D', grid: '#5B3FE0',
  },
  palettes: {
    green: { bg: '#030A07', surface: '#07170F', ink: '#EFFFF5', muted: '#83B79A', soft: '#0F2C1D', line: '#1F6B43', accent: '#22E06A', 'accent-ink': '#02140A', accent2: '#B6FF3C', accent3: '#2CF0D0', accent4: '#FFE14A', grid: '#16A34A' },
    gold: { bg: '#0B0703', surface: '#1A1207', ink: '#FFF8E8', muted: '#C2A775', soft: '#33240E', line: '#7A5A20', accent: '#FFB020', 'accent-ink': '#1A0F00', accent2: '#FF5A36', accent3: '#FFE98A', accent4: '#FF2E93', grid: '#B8741A' },
    ice: { bg: '#03081A', surface: '#081534', ink: '#F0F7FF', muted: '#8AA6D6', soft: '#12275A', line: '#2C57A8', accent: '#2E9BFF', 'accent-ink': '#FFFFFF', accent2: '#7CF3FF', accent3: '#B58CFF', accent4: '#FF7AC6', grid: '#2E6BFF' },
  },
  font: { family: 'Outfit', href: 'https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&display=block', weights: ['400', '500', '600', '700'], body: 500, bold: 600 },
  morph: { w: 15, z: 0.86, cam: 7.5 },
  spring: { w: 24, z: 1 },
  pop: { w: 24, z: 0.78 },
  swap: { blur: 7, dy: 0, scale: 0.02, w: 22 },
  timeStep: 0,
  clip: { look: 'duotone' },
  tones: ['bg', 'accent', 'accent2'],
  tube: 3,          // tube width in world px
  css: `
    .glow { text-shadow: 0 0 0.04em #FFFFFF, 0 0 0.18em currentColor, 0 0 0.55em var(--accent), 0 0 1.3em var(--accent); }
    .glow2 { text-shadow: 0 0 0.04em #FFFFFF, 0 0 0.18em currentColor, 0 0 0.55em var(--accent2), 0 0 1.3em var(--accent2); }`,
  mount(els) {
    const v = this.vars, g = CM.rgb(v.grid);
    this.lines = CM.h('div', els.bg, { position: 'absolute', inset: '0', opacity: '0.62', backgroundImage: `linear-gradient(90deg, ${CM.css(g, 0.75)} 0 1.5px, transparent 1.5px), linear-gradient(0deg, ${CM.css(g, 0.75)} 0 1.5px, transparent 1.5px)`, maskImage: 'radial-gradient(72% 72% at 50% 50%, #000 0%, rgba(0,0,0,0.35) 55%, transparent 100%)' });
    this.haze = CM.h('div', els.bg, { position: 'absolute', inset: '0' });
    els.cursor.innerHTML = `<path d="M3 2.5 L3 24 L8.6 18.9 L12.4 27.4 L16.1 25.8 L12.4 17.6 L20 17.4 Z" fill="${v.bg}" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>`;
    els.cursor.style.filter = `drop-shadow(0 0 4px ${v.accent2}) drop-shadow(0 0 10px ${v.accent2})`;
  },
  grid(bg, v) {
    const g = 64 * v.s;
    this.lines.style.backgroundSize = `${g}px ${g}px`;
    this.lines.style.backgroundPosition = `${v.x}px ${v.y}px`;
  },
  /* 0..1: how bright the tube burns. It stutters for a third of a second after each morph starts. */
  power(t) {
    let x = 9;
    for (const w of CM.WIN) for (const tt of CM.loop ? [t, t + CM.T] : [t]) if (tt >= w.a && tt < w.z && !(w.a <= 0 && !CM.loop)) x = Math.min(x, tt - w.a);
    const hum = 0.96 + 0.04 * Math.sin(2 * Math.PI * (CM.loop ? Math.round(CM.T * 3) / CM.T : 3) * t);
    if (x > 0.36) return hum;
    const n = Math.floor(x * 26);
    return n === 0 ? 0.25 : CM.rand(n, 17) < 0.45 ? 0.3 : 0.75 + 0.6 * x;
  },
  surface(el, m, t) {
    const v = this.vars, p = this.power(t), u = this.tube;
    /* surface panels burn in accent2, accent panels in accent, light panels in white */
    const col = CM.mix(CM.mix(CM.rgb(v.accent2), CM.rgb(v.accent), m.a), [255, 255, 255], m.k);
    const fill = CM.mix(CM.mix(CM.rgb(v.surface), CM.mix(CM.rgb(v.accent), CM.rgb(v.bg), 0.28 * (1 - p)), m.a), CM.mix(CM.rgb(v.ink), CM.rgb(v.bg), 0.3 * (1 - p)), m.k);
    const core = CM.mix(col, [255, 255, 255], 0.62 * p);
    el.style.background = CM.css(fill);
    el.style.boxShadow = [
      `inset 0 0 0 ${u}px ${CM.css(CM.mix(CM.rgb(v.line), core, p))}`, `inset 0 0 ${9 * u}px ${CM.css(col, 0.30 * p)}`,
      `0 0 ${2.2 * u}px ${CM.css(col, 0.95 * p)}`, `0 0 ${7 * u}px ${CM.css(col, 0.60 * p)}`, `0 0 ${24 * u}px ${CM.css(col, 0.38 * p)}`,
    ].join(',');
    /* the room takes the color of the tube */
    const rx = (34 + 22 * Math.min(1, (m.w * m.cam) / CM.W)).toFixed(1), ry = (30 + 24 * Math.min(1, (m.h * m.cam) / CM.H)).toFixed(1);
    this.haze.style.background = `radial-gradient(${rx}% ${ry}% at 50% 50%, ${CM.css(col, (0.20 * p).toFixed(3))} 0%, ${CM.css(col, (0.07 * p).toFixed(3))} 55%, rgba(0,0,0,0) 100%)`;
  },
});
