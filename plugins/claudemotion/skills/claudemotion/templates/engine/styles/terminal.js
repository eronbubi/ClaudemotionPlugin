/* Terminal: an old CRT. Phosphor text with a soft bloom, scanlines, a slow refresh band, dark
   glass towards the corners. Windows are thin boxes with square corners, and content is
   printed row by row. Nothing bounces.
   ?palette=  amber | ice | red (default: green)
   Text helpers: class "caret" is a blinking block, CM.style.type(el, text, k) types text. */
CM.defineStyle('terminal', {
  vars: {
    bg: '#040705', surface: '#08110B', ink: '#B4FFC6', muted: '#57A36E', soft: '#10251A', line: '#2C7F4A',
    accent: '#35F07C', 'accent-ink': '#03140A', accent2: '#FFB454', accent3: '#6FD3FF', accent4: '#FF6B6B',
  },
  palettes: {
    amber: { bg: '#080502', surface: '#130C04', ink: '#FFD79A', muted: '#B5813A', soft: '#2A1B08', line: '#8A5A1C', accent: '#FFB02E', 'accent-ink': '#1A0F00', accent2: '#7CF29A', accent3: '#6FD3FF', accent4: '#FF6B4A' },
    ice: { bg: '#03060A', surface: '#081019', ink: '#D4ECFF', muted: '#6C93B5', soft: '#12212F', line: '#37658C', accent: '#5CC3FF', 'accent-ink': '#02121E', accent2: '#FFB454', accent3: '#7CF29A', accent4: '#FF6B6B' },
    red: { bg: '#080303', surface: '#140707', ink: '#FFC4BC', muted: '#B0564C', soft: '#2B0F0D', line: '#8C2F27', accent: '#FF4D3D', 'accent-ink': '#1A0300', accent2: '#FFB454', accent3: '#7CF29A', accent4: '#6FD3FF' },
  },
  font: { family: 'JetBrains Mono', href: 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&display=block', weights: ['400', '500', '700'], body: 500, bold: 700 },
  morph: { w: 22, z: 1, cam: 11 },
  spring: { w: 30, z: 1 },
  pop: { w: 30, z: 1 },
  swap: { blur: 0, dy: 0, scale: 0, w: 13 },
  timeStep: 0,
  rows: 9,          // a swap prints the content in this many steps
  radius: 5,        // corners stay square whatever the state asks for
  flicker: 0.03,
  clip: { look: 'duotone', css: { borderRadius: '3px', boxShadow: '0 0 0 2px var(--line)' } },   // look: 'ascii' prints it in characters
  css: `
    #cam { text-shadow: 0 0 0.10em currentColor, 0 0 0.5em color-mix(in srgb, currentColor 45%, transparent); }
    #shape svg, #over svg { filter: drop-shadow(0 0 3px color-mix(in srgb, currentColor 60%, transparent)); }
    .caret { display: inline-block; width: 0.6em; height: 1.05em; vertical-align: -0.16em; margin-left: 0.08em; background: currentColor; opacity: var(--caret, 1); box-shadow: 0 0 0.4em currentColor; }`,
  mount(els) {
    const v = this.vars, a = CM.rgb(v.accent);
    els.bg.style.background = `radial-gradient(75% 70% at 50% 48%, ${CM.css(a, 0.11)} 0%, ${CM.css(a, 0.035)} 50%, rgba(0,0,0,0) 100%)`;
    this.band = CM.h('div', els.fx, { position: 'absolute', left: '0', top: '0', width: '100%', height: '34%', background: `linear-gradient(180deg, ${CM.css(a, 0)} 0%, ${CM.css(a, 0.028)} 60%, ${CM.css(a, 0.045)} 84%, ${CM.css(a, 0)} 100%)` });
    /* glass: scanlines and dark corners, above everything including the cursor */
    const s = Math.max(3, Math.round(CM.H / 300));
    this.glass = CM.h('div', els.stage, {
      position: 'absolute', inset: '0', pointerEvents: 'none',
      background: `repeating-linear-gradient(0deg, rgba(0,0,0,0.30) 0 ${s / 2}px, rgba(0,0,0,0) ${s / 2}px ${s}px), radial-gradient(115% 115% at 50% 50%, rgba(0,0,0,0) 58%, rgba(0,0,0,0.62) 100%)`,
    });
    els.cursor.innerHTML = `<path d="M3 2.5 L3 24 L8.6 18.9 L12.4 27.4 L16.1 25.8 L12.4 17.6 L20 17.4 Z" fill="${v.bg}" stroke="${v.accent}" stroke-width="2" stroke-linejoin="miter"/>`;
    els.cursor.style.filter = `drop-shadow(0 0 5px ${v.accent})`;
  },
  frame(t) {
    /* refresh band and caret run whole cycles per loop */
    const T = CM.loop ? CM.T : 6, n = CM.loop ? Math.max(1, Math.round(CM.T / 5)) : 1;
    const p = ((n * t) / T) % 1;
    this.band.style.transform = `translateY(${(-0.36 * CM.H + p * 1.4 * CM.H).toFixed(1)}px)`;
    const blinks = CM.loop ? Math.max(1, Math.round(CM.T / 1.06)) / CM.T : 1 / 1.06;
    document.documentElement.style.setProperty('--caret', (t * blinks) % 1 < 0.55 ? '1' : '0');
    this.glass.style.backgroundColor = `rgba(0,0,0,${(this.flicker * CM.rand(Math.floor(t * 30 + 1e-6), 8)).toFixed(4)})`;
    return {};
  },
  surface(el, m) {
    const v = this.vars, lw = 2 / Math.min(1, m.cam);
    const fill = CM.mix(CM.mix(CM.rgb(v.surface), CM.rgb(v.accent), m.a), CM.rgb(v.ink), m.k), hot = Math.max(m.a, m.k);
    el.style.borderRadius = Math.min(this.radius, m.w / 2, m.h / 2) + 'px';
    el.style.background = CM.css(fill);
    el.style.boxShadow = `inset 0 0 0 ${lw}px ${CM.css(CM.mix(CM.rgb(v.line), fill, hot))}, 0 0 ${14 + 26 * hot}px ${CM.css(CM.rgb(v.accent), 0.14 + 0.26 * hot)}`;
    /* dark text on a lit panel does not glow */
    el.style.textShadow = hot > 0.5 ? 'none' : '';
  },
  after() {
    /* swaps: printed from the top, row by row, with a bright head row */
    for (const name in CM.ST) {
      const r = CM.ST[name].root;
      if (r.style.display === 'none') continue;
      const k = Math.ceil(CM.c01(parseFloat(r.style.opacity) * 1.02) * this.rows) / this.rows;
      r.style.opacity = '1';
      r.style.clipPath = k >= 1 ? 'none' : `inset(0 -40px ${((1 - k) * 100).toFixed(2)}% -40px)`;
    }
  },
  /* Types text with a caret: k is the typed share, 0 -> 1. */
  type(el, text, k, caret = true) {
    const n = Math.floor(CM.c01(k) * text.length + 1e-6);
    el.textContent = text.slice(0, n);
    if (caret) CM.h('span', el).className = 'caret';
  },
});
