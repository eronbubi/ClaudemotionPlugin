/* Super Science: pure black, white things that glow, thin lines, color only for meaning
   (yellow and lavender spins, cyan +1, red -1). The real thing is the canvas kit
   (engine/sciencekit.js + templates/science.html); this style lets normal pages (shape and
   states) share the look: black panels with a white rim and a soft white glow. */
CM.defineStyle('science', {
  vars: {
    bg: '#000000', surface: '#07080B', ink: '#FFFFFF', muted: '#8C929C', soft: '#14161B', line: '#2C3038',
    accent: '#F2E27E', 'accent-ink': '#000000', accent2: '#9BA3FF', pos: '#4FD8EE', neg: '#FF5F57', dot: '#1B1E24',
  },
  font: { family: 'Geist', href: 'https://fonts.googleapis.com/css2?family=Geist:wght@400;500;700;800&family=Silkscreen&display=block', weights: ['400', '500', '700', '800'], body: 500, bold: 800 },
  morph: { w: 16, z: 0.84, cam: 8 },
  spring: { w: 26, z: 0.95 },
  pop: { w: 26, z: 0.8 },
  swap: { blur: 4, dy: 0, scale: 0.04, w: 24 },
  timeStep: 0,
  clip: { look: 'none' },
  css: `
    .pix { font-family: "Silkscreen", monospace; font-weight: 400; letter-spacing: 0.04em; }
    .label { font-weight: 800; color: #fff; -webkit-text-stroke: 0.06em rgba(0,0,0,0.9); paint-order: stroke fill; }
    .glow { text-shadow: 0 0 0.08em #fff, 0 0 0.4em rgba(255,255,255,0.55); }`,
  mount(els) {
    const c = encodeURIComponent(this.vars.dot);
    els.bg.style.backgroundImage = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='60'%3E%3Ccircle cx='30' cy='30' r='1.6' fill='${c}'/%3E%3C/svg%3E")`;
    els.cursor.innerHTML = `<path d="M3 2.5 L3 24 L8.6 18.9 L12.4 27.4 L16.1 25.8 L12.4 17.6 L20 17.4 Z" fill="#000" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>`;
    els.cursor.style.filter = 'drop-shadow(0 0 6px rgba(255,255,255,0.7))';
  },
  grid(bg, v) {
    const g = 60 * v.s;
    bg.style.backgroundSize = `${g}px ${g}px`;
    bg.style.backgroundPosition = `${v.x - g / 2}px ${v.y - g / 2}px`;
  },
  surface(el, m) {
    const v = this.vars, fill = CM.mix(CM.mix(CM.rgb(v.surface), CM.rgb(v.accent), m.a), CM.rgb(v.ink), m.k);
    el.style.background = CM.css(fill);
    el.style.boxShadow = `inset 0 0 0 2px rgba(255,255,255,0.85), 0 0 10px rgba(255,255,255,0.45), 0 0 46px rgba(255,255,255,0.16)`;
  },
});
