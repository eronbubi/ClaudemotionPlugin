/* Anime: the cel look for normal pages (shape and states). Deep plum ink instead of black, flat
   two-tone cel shading with a hard edge, halftone dots, a rounded subtitle font, drawings held on
   twos. The real thing, with characters, backgrounds and effects, is templates/anime.html. */
CM.defineStyle('anime', {
  vars: {
    bg: '#BFE3F7', surface: '#FFFFFF', ink: '#2A1B33', muted: '#6E5C78', soft: '#EAF4FB', line: '#2A1B33',
    accent: '#FF5B6E', 'accent-ink': '#FFFFFF', accent2: '#FFC83C', shade: '#D8D3EC', dot: '#A5D3EE',
  },
  palettes: {
    sunset: { bg: '#FFB894', soft: '#FFEBDD', shade: '#F0C9D0', dot: '#FF9F86', accent: '#E8436F', accent2: '#FFD65A' },
    night: { bg: '#27306A', surface: '#F4F2FF', soft: '#DDDCF5', shade: '#B9B4E4', dot: '#333E82', accent: '#FFC83C', 'accent-ink': '#2A1B33', accent2: '#69D2FF' },
  },
  font: { family: 'M PLUS Rounded 1c', href: 'https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c:wght@500;700;800&family=Dela+Gothic+One&display=block', weights: ['500', '700', '800'], body: 700, bold: 800 },
  morph: { w: 19, z: 0.68, cam: 9 },
  spring: { w: 28, z: 0.8 },
  pop: { w: 28, z: 0.6 },
  swap: { blur: 0, dy: 12, scale: 0.12, w: 30 },
  timeStep: 1 / 24,
  clip: { look: 'none', css: { boxShadow: '0 0 0 5px var(--line)', filter: 'saturate(1.25) contrast(1.06)' } },
  css: `
    #bg { background-repeat: repeat; }
    .title { font-family: "Dela Gothic One", sans-serif; font-weight: 400; letter-spacing: 0; }
    .cel { color: #fff; -webkit-text-stroke: 0.16em var(--ink); paint-order: stroke fill; }`,
  mount(els) {
    const c = encodeURIComponent(this.vars.dot);
    els.bg.style.backgroundImage = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32'%3E%3Cg fill='${c}'%3E%3Ccircle cx='8' cy='8' r='3.4'/%3E%3Ccircle cx='24' cy='24' r='3.4'/%3E%3C/g%3E%3C/svg%3E")`;
    els.cursor.innerHTML = `<path d="M3 2.5 L3 24 L8.6 18.9 L12.4 27.4 L16.1 25.8 L12.4 17.6 L20 17.4 Z" fill="#FFFFFF" stroke="${this.vars.ink}" stroke-width="2.4" stroke-linejoin="round"/>`;
  },
  grid(bg, v) {
    const g = 32 * v.s;
    bg.style.backgroundSize = `${g}px ${g}px`;
    bg.style.backgroundPosition = `${v.x - g / 2}px ${v.y - g / 2}px`;
  },
  surface(el, m) {
    const v = this.vars, ink = CM.rgb(v.ink), fill = CM.mix(CM.mix(CM.rgb(v.surface), CM.rgb(v.accent), m.a), ink, m.k);
    const shade = CM.mix(CM.mix(CM.rgb(v.shade), CM.mix(CM.rgb(v.accent), ink, 0.28), m.a), ink, m.k);
    /* one hard edge between light and shade, like paint on a cel */
    el.style.background = `linear-gradient(to top, ${CM.css(shade)} 0, ${CM.css(shade)} 16px, ${CM.css(fill)} 16px)`;
    el.style.boxShadow = `0 0 0 5px ${v.ink}, 9px 11px 0 5px rgba(42,27,51,0.28)`;
  },
});
