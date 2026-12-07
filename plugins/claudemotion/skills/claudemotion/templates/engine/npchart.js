/* Claudemotion NeonPlot charts - pure code, drawn from the package data only.
   NP_CHART.make(opts) returns { draw(ctx, x, t), focus(x), leader(x), style }:
     x  chart progress 0..1 (NeonPlot's time axis), t  video seconds (springs, pulses, drifting backgrounds).
   opts: { w, h, tall, data: package summary, look: neon|glass|clean|retro|news, light (neon only), lang, start }
   Each look restyles the chart itself (background art, type, strokes, bars, labels, title) and hands
   matching tokens for the overlays (style.ui). This is the starting point for every video: adapt
   motion and layout to the concept, always from the data, never from NeonPlot's renderer. */
(() => {
  'use strict';
  const c01 = v => Math.max(0, Math.min(1, v));
  const sm = v => { v = c01(v); return v * v * (3 - 2 * v); };
  const S = (x, w, z) => { if (x <= 0) return 0; const wd = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * x) * (Math.cos(wd * x) + (z * w / wd) * Math.sin(wd * x)); };
  const hexRgb = hex => { const n = parseInt(hex.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgba = (hex, a) => `rgba(${hexRgb(hex).join(',')},${a})`;
  const mix = (hex, to, k) => { const a = hexRgb(hex), b = hexRgb(to); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join(''); };

  const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Instrument+Serif&family=Orbitron:wght@600;800&family=Oswald:wght@500;700&display=block';
  const GEIST = 'Geist';

  /* ---------------- the looks ---------------- */
  const STYLES = {
    /* Claudemotion's standard look: warm-gray dotted canvas, the chart on a white card, black ink,
       the user's colours exactly as chosen, soft shadows, no glow */
    motion: {
      fonts: { title: [600, GEIST], ui: [500, GEIST], bold: [600, GEIST] }, ready: [],
      ink: '#111111', muted: '#6F6B66', grid: '#E2DFDA', axis: '#BDB8B0', dash: [],
      glow: 0, lineW: 5, area: 0.12, label: 'card', bar: 'solid', color: c => c, bloom: 0, grain: 0, card: true, hole: '#FFFFFF',
      bg(ctx, W, H) {
        ctx.fillStyle = '#ECEAE6'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#D6D2CB'; for (let y = 14; y < H; y += 28) for (let x = 14; x < W; x += 28) { ctx.beginPath(); ctx.arc(x, y, 1.05, 0, 7); ctx.fill(); }
      },
      ui: { panel: '#FFFFFF', border: 'rgba(0,0,0,0.06)', ink: '#111111', muted: '#6F6B66', radius: 24, font: GEIST, weight: 600, upper: false, veil: 'rgba(236,234,230,0.92)', caption: 'rgba(17,17,17,0.9)', shadow: '0 1px 2px rgba(0,0,0,0.06), 0 14px 36px rgba(0,0,0,0.1)' },
    },
    neon: {
      fonts: { title: [600, GEIST], ui: [500, GEIST], bold: [600, GEIST] }, ready: [],
      ink: '#F1F4FA', muted: '#8C97AA', grid: 'rgba(255,255,255,0.07)', axis: 'rgba(255,255,255,0.22)', dash: [],
      glow: 26, lineW: 6, area: 0.22, label: 'pill', bar: 'pill', color: c => c, bloom: 0.8,
      bg(ctx, W, H, t, cols) {
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
        const g = ctx.createRadialGradient(W * 0.2, H * 0.1, 0, W * 0.2, H * 0.1, W * 0.7); g.addColorStop(0, rgba(cols[0] || '#53FFD1', 0.09)); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      },
      ui: { panel: 'rgba(10,12,18,0.86)', border: 'accent', ink: '#F4F6FA', muted: '#A3ADBD', radius: 26, font: GEIST, weight: 600, upper: false, veil: 'rgba(3,4,7,0.74)', caption: 'rgba(0,0,0,0.8)' },
    },
    neonLight: {
      fonts: { title: [600, GEIST], ui: [500, GEIST], bold: [600, GEIST] }, ready: [],
      ink: '#0F172A', muted: '#55627A', grid: '#E3E8EF', axis: '#9AA9BB', dash: [],
      glow: 14, lineW: 6, area: 0.14, label: 'pill', bar: 'pill', color: c => mix(c, '#000000', 0.18), bloom: 0,
      bg(ctx, W, H) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H); },
      ui: { panel: 'rgba(255,255,255,0.94)', border: 'accent', ink: '#0F172A', muted: '#55627A', radius: 26, font: GEIST, weight: 600, upper: false, veil: 'rgba(255,255,255,0.78)', caption: 'rgba(15,23,42,0.86)' },
    },
    glass: {
      fonts: { title: [600, GEIST], ui: [500, GEIST], bold: [600, GEIST] }, ready: [],
      ink: '#FFFFFF', muted: 'rgba(255,255,255,0.62)', grid: 'rgba(255,255,255,0.1)', axis: 'rgba(255,255,255,0.3)', dash: [6, 10],
      animated: true, glow: 12, lineW: 5, area: 0.3, label: 'frost', bar: 'glass', color: c => mix(c, '#FFFFFF', 0.08), bloom: 0.35,
      bg(ctx, W, H, t, cols) {
        const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0A0F22'); g.addColorStop(1, '#161C3D');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        const orbs = [[0.18, 0.2, cols[0] || '#53FFD1'], [0.82, 0.78, cols[1] || '#B58AFF'], [0.7, 0.12, cols[2] || '#FF5EA8']];
        orbs.forEach(([x, y, c], i) => {
          const ox = W * (x + 0.04 * Math.sin(t * 0.35 + i * 2)), oy = H * (y + 0.04 * Math.cos(t * 0.3 + i)), r = Math.max(W, H) * 0.42;
          const rg = ctx.createRadialGradient(ox, oy, 0, ox, oy, r); rg.addColorStop(0, rgba(c, 0.38)); rg.addColorStop(1, rgba(c, 0));
          ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
        });
      },
      panel: true,
      ui: { panel: 'rgba(255,255,255,0.14)', border: 'rgba(255,255,255,0.38)', ink: '#FFFFFF', muted: 'rgba(255,255,255,0.7)', radius: 30, font: GEIST, weight: 600, upper: false, veil: 'rgba(10,15,34,0.55)', caption: 'rgba(255,255,255,0.16)', blur: 22 },
    },
    clean: {
      fonts: { title: [400, 'Instrument Serif'], ui: [500, GEIST], bold: [600, GEIST] }, ready: ['400 Instrument Serif'],
      ink: '#161513', muted: '#6E675C', grid: '#DCD5C8', axis: '#161513', dash: [],
      glow: 0, lineW: 4.5, area: 0.1, label: 'plain', bar: 'flat', color: c => mix(c, '#000000', 0.34), bloom: 0, kicker: true,
      bg(ctx, W, H) { ctx.fillStyle = '#F5F1EA'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = 'rgba(0,0,0,0.035)'; for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 1); },
      ui: { panel: '#FFFFFF', border: '#161513', ink: '#161513', muted: '#6E675C', radius: 4, font: 'Instrument Serif', weight: 400, upper: false, veil: 'rgba(245,241,234,0.9)', caption: 'rgba(22,21,19,0.9)', serif: true },
    },
    retro: {
      fonts: { title: [800, 'Orbitron'], ui: [600, 'Orbitron'], bold: [800, 'Orbitron'] }, ready: ['600 Orbitron', '800 Orbitron'],
      ink: '#FDF2FF', muted: '#C9A6E8', grid: 'rgba(255,41,117,0.2)', axis: 'rgba(255,41,117,0.6)', dash: [],
      animated: true, glow: 30, lineW: 7, area: 0.18, label: 'block', bar: 'chrome', color: c => mix(c, '#FFFFFF', 0.12), bloom: 0.9,
      bg(ctx, W, H, t) {
        const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0D0221'); g.addColorStop(0.55, '#2A0845'); g.addColorStop(1, '#4A0F4F');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        const cx = W / 2, cy = H * 0.5, r = Math.min(W, H) * 0.3;
        ctx.save(); ctx.globalAlpha = 0.42; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
        const sg = ctx.createLinearGradient(0, cy - r, 0, cy + r); sg.addColorStop(0, '#FFD319'); sg.addColorStop(0.55, '#FF2975'); sg.addColorStop(1, '#8C1EFF');
        ctx.fillStyle = sg; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
        ctx.fillStyle = '#2A0845'; for (let i = 0; i < 7; i++) { const y = cy + r * (0.1 + i * 0.13); ctx.fillRect(cx - r, y, 2 * r, 4 + i * 2.2); }
        ctx.restore();
        const hz = H * 0.8; ctx.strokeStyle = 'rgba(255,41,117,0.45)'; ctx.lineWidth = 2;
        for (let i = -14; i <= 14; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 40, hz); ctx.lineTo(cx + i * 260, H); ctx.stroke(); }
        for (let k = 0; k < 9; k++) { const f = ((k + (t * 0.8) % 1) / 9) ** 2, y = hz + (H - hz) * f; ctx.globalAlpha = 0.25 + 0.6 * f; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
        ctx.globalAlpha = 1;
      },
      ui: { panel: 'rgba(20,2,40,0.86)', border: '#FF2975', ink: '#FDF2FF', muted: '#C9A6E8', radius: 6, font: 'Orbitron', weight: 800, upper: true, veil: 'rgba(13,2,33,0.78)', caption: 'rgba(13,2,33,0.88)', glow: '#FF2975' },
    },
    news: {
      fonts: { title: [700, 'Oswald'], ui: [500, 'Oswald'], bold: [700, 'Oswald'] }, ready: ['500 Oswald', '700 Oswald'],
      ink: '#FFFFFF', muted: '#9FB0CC', grid: 'rgba(255,255,255,0.12)', axis: 'rgba(255,255,255,0.5)', dash: [],
      glow: 0, lineW: 6, area: 0.14, label: 'block', bar: 'block', color: c => c, bloom: 0, banner: true,
      bg(ctx, W, H) {
        const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0A1A3A'); g.addColorStop(1, '#050C1D');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(255,255,255,0.025)'; ctx.lineWidth = 18; for (let x = -H; x < W; x += 60) { ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + H, 0); ctx.stroke(); }
      },
      ui: { panel: '#FFFFFF', border: '#C8102E', ink: '#0A1A3A', muted: '#475569', radius: 2, font: 'Oswald', weight: 700, upper: true, veil: 'rgba(5,12,29,0.82)', veilInk: '#FFFFFF', caption: 'rgba(5,12,29,0.92)', bar: '#C8102E' },
    },
  };

  /* monotone cubic (Fritsch-Carlson): smooth, never overshoots the data */
  function curve(points) {
    const n = points.length, m = new Array(n).fill(0);
    if (n < 2) return { at: x => (n ? points[0][1] : null), m };
    const d = []; for (let i = 0; i < n - 1; i++) d.push((points[i + 1][1] - points[i][1]) / Math.max(1e-9, points[i + 1][0] - points[i][0]));
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
      const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
      if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
    }
    const at = x => {
      if (x < points[0][0] - 1e-9) return null;
      if (x >= points[n - 1][0]) return points[n - 1][1];
      let i = 0, hi = n - 2; while (i < hi) { const m = (i + hi) >> 1; if (x > points[m + 1][0]) i = m + 1; else hi = m; }
      const h = points[i + 1][0] - points[i][0], u = (x - points[i][0]) / h, u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * points[i][1] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * points[i + 1][1] + (u3 - u2) * h * m[i + 1];
    };
    return { at, m };
  }
  function niceTicks(lo, hi, n) {
    const span = Math.max(1e-9, hi - lo), raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => span / s <= n) || 10 * mag;
    const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  }

  function make(o) {
    const { w: W, h: H, tall: TALL, data: D } = o;
    const look = o.look === 'neon' && o.light ? 'neonLight' : (STYLES[o.look] ? o.look : 'motion');
    const ST = STYLES[look];
    const F = (spec, px) => `${spec[0]} ${px}px "${spec[1]}", system-ui, sans-serif`;
    const up = s => (ST.ui.upper ? String(s).toUpperCase() : String(s));
    const NUMF = new Intl.NumberFormat(o.lang || 'de-DE', { maximumFractionDigits: 1 });
    const fmt = v => o.unit ? NUMF.format(Math.round(v)) : (Math.abs(v) >= 1e6 ? NUMF.format(v / 1e6) + ' M' : Math.abs(v) >= 1e4 ? NUMF.format(Math.round(v)) : NUMF.format(+v.toPrecision(4)));
    const series = (D.series || []).map(s => { const points = (s.points || []).slice().sort((a, b) => a[0] - b[0]); return { ...s, color: ST.color(s.color || '#53FFD1'), points, cv: curve(points) }; });
    const cols = series.map(s => s.color);
    const mode = D.chart || 'line';
    const [vLo, vHi] = D.valueRange || [0, 1];
    const t0 = o.start || 0;
    const hasTitle = D.title;
    const top = hasTitle ? (TALL ? 360 : ST.kicker ? 240 : 200) : (TALL ? 260 : 130);
    const P = TALL ? { l: ST.card ? 160 : 130, r: W - ((D.chart || 'line') === 'line' ? 250 : ST.card ? 110 : 90), t: top, b: H - 340 } : { l: ST.card ? 190 : 160, r: W - 250, t: top, b: H - 150 };
    const valueAt = (s, x) => s.cv.at(x);
    const val = (s, x) => (s.pieValue > 0 && (mode === 'pie' || mode === 'donut') ? s.pieValue : valueAt(s, x));
    const leader = x => series.reduce((b, s) => { const v = valueAt(s, x); return v !== null && (!b || v > b.v) ? { s, v } : b; }, null);
    const glow = (c, k = 1) => { if (ST.glow) { ctx_.shadowColor = c; ctx_.shadowBlur = ST.glow * k; } };
    let ctx_ = null;

    /* labels in the style's own shape */
    function label(ctx, txt, x, y, col, opts = {}) {
      const px = opts.px || (TALL ? 30 : 26), font = opts.font || ST.fonts.bold;
      ctx.font = F(font, px); const tw = ctx.measureText(txt).width, padX = 14, hgt = px + 22;
      const boxW = tw + 2 * padX + (ST.label === 'card' ? 22 : 0), edge = W - (ST.card ? 70 : 30);
      const bx = x + boxW <= edge ? x : Math.max(20, x - 48 - boxW), by = y - hgt / 2;   /* no room on the right: sit left of the point */
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      if (ST.label === 'pill') { ctx.fillStyle = look === 'neonLight' ? 'rgba(255,255,255,0.95)' : 'rgba(8,10,16,0.88)'; ctx.beginPath(); ctx.roundRect(bx, by, tw + 2 * padX, hgt, 14); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = ST.ink; }
      else if (ST.label === 'frost') { ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.roundRect(bx, by, tw + 2 * padX, hgt, hgt / 2); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = '#FFFFFF'; }
      else if (ST.label === 'card') {
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.12)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
        ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.roundRect(bx, by, tw + 2 * padX + 22, hgt, hgt / 2); ctx.fill(); ctx.restore();
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(bx + padX + 6, y, 7, 0, 7); ctx.fill();
        ctx.fillStyle = ST.ink; ctx.fillText(up(txt), bx + padX + 22, y + 1); return tw;
      }
      else if (ST.label === 'block') { ctx.fillStyle = col; ctx.fillRect(bx, by, tw + 2 * padX, hgt); const lum = hexRgb(col).reduce((a, v, i) => a + v * [0.299, 0.587, 0.114][i], 0); ctx.fillStyle = lum > 120 ? (look === 'retro' ? '#12002B' : '#0A1A3A') : '#FFFFFF'; }
      else { ctx.fillStyle = col; }
      ctx.fillText(up(txt), bx + (ST.label === 'plain' ? 0 : padX), y + 1);
      return tw;
    }

    function title(ctx, t) {
      if (!hasTitle) return;
      const k = S(t - t0 + 0.25, 11, 0.8), a = c01(k * 1.3), dy = 26 * (1 - k);
      const cx = TALL ? W / 2 : P.l, align = TALL ? 'center' : 'left';
      ctx.globalAlpha = a; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
      if (ST.kicker) {
        ctx.fillStyle = cols[0] || ST.ink; ctx.font = F(ST.fonts.bold, TALL ? 26 : 22);
        const kick = ((D.yAxis && D.yAxis.title) || (D.xAxis && D.xAxis.title) || 'Data').toUpperCase().split('').join(' ');
        ctx.fillText(kick, cx, (TALL ? 190 : 92) + dy);
        ctx.fillStyle = ST.ink; ctx.font = F(ST.fonts.title, TALL ? 100 : 92); ctx.fillText(D.title, cx, (TALL ? 290 : 176) + dy);
        ctx.fillRect(TALL ? 130 : P.l, (TALL ? 320 : 200), (TALL ? W - 260 : P.r - P.l + 120) * sm((t - t0) / 1.2), 2);
      } else if (ST.banner) {
        ctx.font = F(ST.fonts.title, TALL ? 64 : 58); const tw = ctx.measureText(up(D.title)).width, bh = TALL ? 96 : 88;
        const bx = TALL ? (W - tw) / 2 - 34 : P.l - 34, by = (TALL ? 150 : 52) + dy, wv = (tw + 68) * sm((t - t0 + 0.2) / 0.5);
        ctx.fillStyle = '#C8102E'; ctx.fillRect(bx, by, wv, bh);
        ctx.save(); ctx.beginPath(); ctx.rect(bx, by, wv, bh); ctx.clip();
        ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(up(D.title), bx + 34, by + bh / 2 + 3); ctx.restore();
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(bx, by + bh, wv * 0.35, 8);
      } else {
        ctx.font = F(ST.fonts.title, TALL ? 66 : 58);
        if (look === 'retro') {
          const tw = ctx.measureText(up(D.title)).width, x0 = TALL ? W / 2 - tw / 2 : P.l;
          const g = ctx.createLinearGradient(x0, 0, x0 + tw, 0); g.addColorStop(0, '#2DE2E6'); g.addColorStop(1, '#FF2975');
          ctx.fillStyle = g; ctx.shadowColor = '#FF2975'; ctx.shadowBlur = 24;
        } else ctx.fillStyle = ST.ink;
        ctx.fillText(up(D.title), cx, (TALL ? 220 : 112) + dy); ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
    }

    /* ---------------- line ---------------- */
    /* auto-scaling y axis (o.autoY): the top follows the highest value reached so far, so the
       lines always fill the plot and a late surge visibly pushes the axis up */
    let yTop = vHi;
    const RUN = (() => { const a = []; let m = 0; for (let k = 0; k <= 1000; k++) { const xx = k / 1000; for (const s of series) { const v = s.cv.at(xx); if (v != null && v > m) m = v; } a.push(m); } return a; })();
    const autoTop = x => { const f = c01(x) * 1000, i = Math.floor(f), v = RUN[i] + (RUN[Math.min(1000, i + 1)] - RUN[i]) * (f - i); return Math.max(o.autoY.min || 1, v * (o.autoY.pad || 1.2)); };
    const Y = v => P.b - (v - vLo) / Math.max(1e-9, yTop - vLo) * (P.b - P.t);
    const STEPS = [];
    for (let e = -2; e <= 9; e++) [1, 2, 2.5, 5].forEach(k => STEPS.push(k * Math.pow(10, e)));
    /* ticks of the current nice step, plus the finer previous step fading out as the range grows */
    function yTickList() {
      const per = (yTop - vLo) / 5, i = Math.max(1, STEPS.findIndex(st => st >= per)), s1 = STEPS[i], s0 = STEPS[i - 1];
      const q = c01((per - s0) / (s1 - s0)), out = [];
      for (let v = Math.ceil(vLo / s0) * s0; v <= yTop + 1e-9; v += s0) { const major = Math.abs(v / s1 - Math.round(v / s1)) < 1e-6; out.push([+v.toFixed(6), major ? 1 : 1 - q]); }
      return out;
    }
    const X = x => P.l + x * (P.r - P.l);
    function axes(ctx, t, withX = true) {
      const g = sm((t - t0 + 0.3) / 0.9);
      ctx.lineWidth = look === 'clean' ? 1 : 1.5; ctx.setLineDash(ST.dash); ctx.font = F(ST.fonts.ui, TALL ? 26 : 22); ctx.textBaseline = 'middle';
      yTickList().forEach(([v, al], i) => {
        if (al < 0.02) return;
        const k = sm(g * 1.6 - i * 0.12), y = Y(v);
        ctx.globalAlpha = k * al; ctx.strokeStyle = ST.grid;
        ctx.beginPath(); ctx.moveTo(P.l, y); ctx.lineTo(P.l + (P.r - P.l) * k, y); ctx.stroke();
        ctx.fillStyle = ST.muted; ctx.textAlign = 'right'; ctx.fillText(fmt(v), P.l - 18, y);
      });
      ctx.setLineDash([]);
      if (withX) {
        const xs = (D.xAxis && D.xAxis.values) || [], stepX = Math.ceil(xs.length / (TALL ? 5 : 8)), last = xs.length - 1;
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        xs.forEach((lab, i) => { if (xs.length > 1 && ((i % stepX === 0 && last - i >= stepX / 2) || i === last)) { ctx.globalAlpha = sm(g * 1.5 - i / xs.length * 0.5); ctx.fillText(up(lab), X(i / last), P.b + 18); } });
        ctx.globalAlpha = g;
        if (D.xAxis && D.xAxis.title) ctx.fillText(up(D.xAxis.title), (P.l + P.r) / 2, P.b + 62);
        if (D.yAxis && D.yAxis.title) { ctx.save(); ctx.translate(P.l - (TALL ? 96 : 112), (P.t + P.b) / 2); ctx.rotate(-Math.PI / 2); ctx.textBaseline = 'middle'; ctx.fillText(up(D.yAxis.title), 0, 0); ctx.restore(); }
        ctx.strokeStyle = ST.axis; ctx.lineWidth = look === 'clean' ? 2 : 1.5; ctx.beginPath(); ctx.moveTo(P.l, P.b); ctx.lineTo(P.l + (P.r - P.l) * g, P.b); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    function trace(ctx, s, x) {
      const P0 = s.points, hv = valueAt(s, x);
      if (hv === null) return null;
      let n = 0, hi = P0.length;   /* points up to x: a binary search, they are sorted */
      while (n < hi) { const m = (n + hi) >> 1; if (P0[m][0] <= x) n = m + 1; else hi = m; }
      ctx.moveTo(X(P0[0][0]), Y(P0[0][1]));
      for (let k = 1; k < n; k++) {
        const [x0, y0] = P0[k - 1], [x1, y1] = P0[k], h = x1 - x0;
        ctx.bezierCurveTo(X(x0 + h / 3), Y(y0 + s.cv.m[k - 1] * h / 3), X(x1 - h / 3), Y(y1 - s.cv.m[k] * h / 3), X(x1), Y(y1));
      }
      const lx = P0[n - 1][0];
      for (let j = 1; j <= 14 && x > lx; j++) { const xx = lx + (x - lx) * j / 14; ctx.lineTo(X(xx), Y(valueAt(s, xx))); }
      return { x: X(Math.min(x, 1)), y: Y(hv), v: hv, lastX: X(lx) };
    }
    function line(ctx, x, t) {
      axes(ctx, t);
      const heads = [];
      series.forEach((s, si) => {
        ctx.beginPath(); const hd = trace(ctx, s, x); if (!hd) return;
        const col = s.color;
        /* area */
        ctx.save(); ctx.lineTo(hd.x, P.b); ctx.lineTo(X(s.points[0][0]), P.b); ctx.closePath();
        const grad = ctx.createLinearGradient(0, P.t, 0, P.b); grad.addColorStop(0, rgba(col, ST.area)); grad.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = grad; ctx.fill(); ctx.restore();
        /* stroke */
        ctx.beginPath(); trace(ctx, s, x);
        ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx_ = ctx; glow(col);
        if (look === 'retro') { ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = ST.lineW + 4; ctx.globalAlpha = 0.25; ctx.stroke(); ctx.globalAlpha = 1; }
        const sg = ctx.createLinearGradient(P.l, 0, hd.x, 0); sg.addColorStop(0, rgba(col, look === 'clean' ? 1 : 0.55)); sg.addColorStop(1, col);
        ctx.strokeStyle = sg; ctx.lineWidth = ST.lineW * (TALL ? 1.15 : 1); ctx.stroke(); ctx.shadowBlur = 0;
        if (look === 'clean' && s.points.length < 200) s.points.filter(p => p[0] <= x).forEach(p => { ctx.fillStyle = '#F5F1EA'; ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), 5.5, 0, 7); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke(); });
        heads.push({ s, si, ...hd });
      });
      heads.sort((a, b) => a.y - b.y);
      const gapY = TALL ? 60 : 54;
      heads.forEach((hd, i) => { hd.ly = i ? Math.max(hd.y, heads[i - 1].ly + gapY) : hd.y; });
      heads.forEach(hd => {
        const pulse = 0.5 + 0.5 * Math.sin(t * 6 + hd.si);
        if (ST.glow) { ctx.fillStyle = rgba(hd.s.color, 0.25 * pulse); ctx.beginPath(); ctx.arc(hd.x, hd.y, 18 + 8 * pulse, 0, 7); ctx.fill(); }
        ctx.fillStyle = hd.s.color; ctx.beginPath(); ctx.arc(hd.x, hd.y, look === 'clean' ? 7 : 9, 0, 7); ctx.fill();
        if (look === 'news') { ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(hd.x, hd.y, 4, 0, 7); ctx.fill(); }
        label(ctx, `${hd.s.name}  ${fmt(hd.v)}${o.unit || ''}`, hd.x + 24, hd.ly, hd.s.color);
      });
    }

    /* ---------------- race ---------------- */
    function bar(ctx, x0, y, len, hgt, col) {
      ctx_ = ctx;
      if (ST.bar === 'pill' || ST.bar === 'chrome') {
        glow(col); const gr = ctx.createLinearGradient(x0, 0, x0 + len, 0); gr.addColorStop(0, rgba(col, 0.7)); gr.addColorStop(1, col);
        ctx.fillStyle = gr; ctx.beginPath(); ctx.roundRect(x0, y, len, hgt, ST.bar === 'chrome' ? 6 : hgt / 2.6); ctx.fill(); ctx.shadowBlur = 0;
        if (ST.bar === 'chrome') { const hl = ctx.createLinearGradient(0, y, 0, y + hgt); hl.addColorStop(0, 'rgba(255,255,255,0.65)'); hl.addColorStop(0.45, 'rgba(255,255,255,0)'); hl.addColorStop(1, 'rgba(0,0,0,0.25)'); ctx.fillStyle = hl; ctx.fill(); }
      } else if (ST.bar === 'glass') {
        ctx.fillStyle = rgba(col, 0.5); ctx.beginPath(); ctx.roundRect(x0, y, len, hgt, hgt / 2); ctx.fill();
        const hl = ctx.createLinearGradient(0, y, 0, y + hgt); hl.addColorStop(0, 'rgba(255,255,255,0.45)'); hl.addColorStop(0.5, 'rgba(255,255,255,0.05)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = hl; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
      } else if (ST.bar === 'flat') { ctx.fillStyle = col; ctx.fillRect(x0, y, len, hgt); }
      else if (ST.bar === 'solid') { ctx.save(); ctx.shadowColor = rgba(col, 0.35); ctx.shadowBlur = 18; ctx.shadowOffsetY = 6; ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x0, y, len, hgt, Math.min(18, hgt / 2)); ctx.fill(); ctx.restore(); }
      else { ctx.fillStyle = col; ctx.fillRect(x0, y, len, hgt); ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x0, y + hgt * 0.78, len, hgt * 0.22); }
    }
    function race(ctx, x, t) {
      const live = series.map(s => ({ s, v: valueAt(s, x) })).filter(r => r.v !== null);
      const rankAt = xx => { const r = series.map(s => ({ s, v: valueAt(s, xx) ?? -Infinity })).sort((a, b) => b.v - a.v); const m = new Map(); r.forEach((e, i) => m.set(e.s, i)); return m; };
      const samples = [0, 0.006, 0.012, 0.018, 0.024].map(d => rankAt(Math.max(0, x - d)));
      const n = Math.max(1, series.length), rowH = (P.b - P.t) / n, barH = Math.min(TALL ? 92 : 72, rowH * (TALL ? 0.56 : 0.7));
      const maxV = Math.max(1e-9, ...live.map(r => r.v)) * 1.1;
      const L = TALL ? 70 : 300, R = TALL ? W - 120 : W - 160;
      live.forEach(({ s, v }) => {
        const rank = samples.reduce((a, m) => a + m.get(s), 0) / samples.length;
        const join = s.points.length ? s.points[0][0] : 0, k = S((x - join) * 18, 8, 0.8);
        const y = P.t + rank * rowH + (rowH - barH) / 2 + (TALL ? 30 : 0);
        const len = Math.max(barH * 0.4, (R - L) * c01(v / maxV) * k);
        bar(ctx, L, y, len, barH, s.color);
        ctx.globalAlpha = c01(k * 1.5); ctx.textBaseline = 'middle';
        ctx.fillStyle = ST.ink; ctx.font = F(ST.fonts.bold, TALL ? 34 : 30);
        if (TALL) { ctx.textAlign = 'left'; ctx.fillText(up(s.name), L + 4, y - 28); } else { ctx.textAlign = 'right'; ctx.fillText(up(s.name), L - 24, y + barH / 2); }
        if (look === 'news') { ctx.font = F(ST.fonts.bold, TALL ? 34 : 30); const tx = fmt(v), tw = ctx.measureText(tx).width; ctx.fillStyle = '#FFD319'; ctx.fillRect(L + len + 10, y + barH / 2 - 24, tw + 24, 48); ctx.fillStyle = '#0A1A3A'; ctx.textAlign = 'left'; ctx.fillText(tx, L + len + 22, y + barH / 2 + 2); }
        else { ctx.font = F(ST.fonts.bold, TALL ? 36 : 32); ctx.textAlign = 'left'; ctx.fillStyle = ST.ink; ctx.fillText(fmt(v), L + len + 16, y + barH / 2); }
        ctx.globalAlpha = 1;
      });
      if (D.xAxis && D.xAxis.values && D.xAxis.values.length > 1) {
        const xs = D.xAxis.values, lab = xs[Math.min(xs.length - 1, Math.floor(x * (xs.length - 1) + 1e-6))];
        ctx.font = F(ST.fonts.title, TALL ? 130 : 150); ctx.fillStyle = look === 'clean' ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.12)'; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
        ctx.fillText(up(lab), R + (TALL ? 50 : 100), P.b + (TALL ? 140 : 50));
      }
    }

    /* ---------------- pie / donut ---------------- */
    function pie(ctx, x, t, donut) {
      const vals = series.map(s => Math.max(0, val(s, Math.max(x, 1e-6)) ?? 0));
      const sum = vals.reduce((a, b) => a + b, 0) || 1;
      const cx = TALL ? W / 2 : W * 0.38, cy = TALL ? H * 0.47 : (P.t + P.b) / 2 + 10, R = TALL ? 370 : 320;
      const sweep = sm((t - t0) / 1.4) * Math.PI * 2;
      let a = -Math.PI / 2;
      vals.forEach((v, i) => {
        const s = series[i], da = v / sum * sweep; if (da <= 0) return;
        const mid = a + da / 2, pop = look === 'clean' || look === 'motion' ? 0 : 8;
        ctx.save(); ctx.translate(Math.cos(mid) * pop, Math.sin(mid) * pop); ctx_ = ctx; glow(s.color, 0.8);
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a, a + da); ctx.closePath();
        ctx.fillStyle = ST.bar === 'glass' ? rgba(s.color, 0.62) : s.color; ctx.fill(); ctx.shadowBlur = 0;
        if (ST.bar === 'glass' || ST.bar === 'chrome') { const hl = ctx.createLinearGradient(0, cy - R, 0, cy + R); hl.addColorStop(0, 'rgba(255,255,255,0.35)'); hl.addColorStop(0.6, 'rgba(255,255,255,0)'); ctx.fillStyle = hl; ctx.fill(); }
        if (look === 'clean' || look === 'news' || look === 'motion') { ctx.strokeStyle = look === 'clean' ? '#F5F1EA' : look === 'motion' ? '#FFFFFF' : '#0A1A3A'; ctx.lineWidth = 4; ctx.stroke(); }
        ctx.restore();
        const share = v / sum;
        if (share > 0.03 && sweep > 6) {
          const lr = R + (TALL ? 64 : 70), lx = cx + Math.cos(mid) * lr, ly = cy + Math.sin(mid) * lr;
          ctx.globalAlpha = sm((t - t0 - 1.2) / 0.5);
          ctx.fillStyle = ST.ink; ctx.font = F(ST.fonts.bold, TALL ? 32 : 28); ctx.textAlign = Math.cos(mid) >= 0 ? 'left' : 'right'; ctx.textBaseline = 'middle';
          ctx.fillText(`${up(s.name)} ${Math.round(share * 1000) / 10} %`, lx, ly);
          ctx.globalAlpha = 1;
        }
        a += da;
      });
      if (donut) {
        ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.56, 0, 7); ctx.fill(); ctx.restore();
        ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R * 0.56, 0, 7); ctx.clip(); if (ST.hole) { ctx.fillStyle = ST.hole; ctx.fillRect(0, 0, W, H); } else ST.bg(ctx, W, H, t, cols); ctx.restore();
        ctx.fillStyle = ST.ink; ctx.font = F(ST.fonts.title, TALL ? 88 : 80); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(fmt(sum), cx, cy - 10);
        ctx.fillStyle = ST.muted; ctx.font = F(ST.fonts.ui, 26); ctx.fillText(up(D.yAxis && D.yAxis.title ? D.yAxis.title : 'Total'), cx, cy + 54);
      }
      if (!TALL) {
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        series.forEach((s, i) => {
          const y = P.t + 50 + i * 66, k = sm((t - t0 - 0.3 - i * 0.08) / 0.4);
          ctx.globalAlpha = k; ctx.fillStyle = s.color; ctx.beginPath(); ctx.roundRect(W * 0.7, y - 14, 28, 28, ST.ui.radius > 10 ? 8 : 2); ctx.fill();
          ctx.fillStyle = ST.ink; ctx.font = F(ST.fonts.bold, 30); ctx.fillText(up(s.name), W * 0.7 + 46, y);
          const nw = ctx.measureText(up(s.name)).width;
          ctx.fillStyle = ST.muted; ctx.font = F(ST.fonts.ui, 26); ctx.fillText(fmt(vals[i]), W * 0.7 + 64 + nw, y);
          ctx.globalAlpha = 1;
        });
      }
    }

    /* ---------------- heatmap ---------------- */
    function heatmap(ctx, x, t) {
      const cols = TALL ? 8 : 14, n = Math.max(1, series.length);
      const L = TALL ? 70 : 280, R = W - (TALL ? 70 : 110), cw = (R - L) / cols, ch = Math.min(112, (P.b - P.t) / n);
      series.forEach((s, r) => {
        ctx.fillStyle = ST.ink; ctx.font = F(ST.fonts.bold, 28); ctx.textBaseline = 'middle';
        if (TALL) { ctx.textAlign = 'left'; ctx.fillText(up(s.name), L, P.t + r * ch - 4); } else { ctx.textAlign = 'right'; ctx.fillText(up(s.name), L - 22, P.t + r * ch + ch / 2); }
        for (let c = 0; c < cols; c++) {
          const cx0 = (c + 0.5) / cols; if (cx0 > x + 1e-6) continue;
          const v = valueAt(s, cx0); if (v === null) continue;
          const k = S((x - cx0) * 25, 9, 0.75), q = c01((v - vLo) / Math.max(1e-9, vHi - vLo)), y = P.t + r * ch + (TALL ? 16 : 0), sz = 0.88 * k;
          ctx.fillStyle = rgba(s.color, 0.1 + 0.9 * q);
          ctx.beginPath(); ctx.roundRect(L + c * cw + cw * (1 - sz) / 2, y + ch * (1 - sz) / 2, cw * sz - 6, ch * sz - 8, ST.ui.radius > 10 ? 12 : 2); ctx.fill();
          if (ST.bar === 'glass') { ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.stroke(); }
        }
      });
    }

    /* ---------------- treemap ---------------- */
    function treemap(ctx, x, t) {
      const items = series.map(s => ({ s, v: Math.max(0, valueAt(s, Math.max(x, 1e-6)) ?? 0) })).filter(i => i.v > 0).sort((a, b) => b.v - a.v);
      const L = TALL ? 60 : 110, R = W - (TALL ? 60 : 110), k = sm((t - t0) / 0.9);
      (function split(list, x0, y0, x1, y1) {
        if (!list.length) return;
        if (list.length === 1) {
          const { s, v } = list[0], g = 6, w = (x1 - x0) * k, hgt = (y1 - y0) * k;
          ctx.save(); ctx.beginPath(); ctx.roundRect(x0 + g, y0 + g, Math.max(0, w - 2 * g), Math.max(0, hgt - 2 * g), ST.ui.radius > 10 ? 18 : 2); ctx.clip();
          bar(ctx, x0 + g, y0 + g, Math.max(0, w - 2 * g), Math.max(0, hgt - 2 * g), s.color); ctx.restore();
          if (w > 150 && hgt > 90) { ctx.fillStyle = ST.bar === 'glass' || look === 'news' ? '#FFFFFF' : look === 'motion' ? (hexRgb(s.color).reduce((a, v, i) => a + v * [0.299, 0.587, 0.114][i], 0) > 150 ? '#111111' : '#FFFFFF') : '#0B0D12'; ctx.font = F(ST.fonts.bold, 32); ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(up(s.name), x0 + 26, y0 + 24); ctx.font = F(ST.fonts.ui, 28); ctx.fillText(fmt(v), x0 + 26, y0 + 66); }
          return;
        }
        const tot = list.reduce((a, i) => a + i.v, 0); let acc = 0, cut = 1;
        for (; cut < list.length; cut++) { acc += list[cut - 1].v; if (acc >= tot / 2) break; }
        const a = list.slice(0, cut), b = list.slice(cut), f = a.reduce((p, i) => p + i.v, 0) / tot;
        if (x1 - x0 >= y1 - y0) { const xm = x0 + (x1 - x0) * f; split(a, x0, y0, xm, y1); split(b, xm, y0, x1, y1); }
        else { const ym = y0 + (y1 - y0) * f; split(a, x0, y0, x1, ym); split(b, x0, ym, x1, y1); }
      })(items, L, P.t, R, P.b);
    }

    /* ---------------- radar ---------------- */
    function radar(ctx, x, t) {
      const n = series.length; if (n < 3) return line(ctx, x, t);
      const cx = W / 2, cy = (P.t + P.b) / 2 + (TALL ? 0 : 20), R = Math.min(P.b - P.t, P.r - P.l) * 0.42, g = sm((t - t0) / 0.8);
      ctx.strokeStyle = ST.grid; ctx.lineWidth = 1.5; ctx.setLineDash(ST.dash);
      [0.25, 0.5, 0.75, 1].forEach(r => { ctx.beginPath(); for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + i / n * Math.PI * 2; ctx.lineTo(cx + Math.cos(a) * R * r * g, cy + Math.sin(a) * R * r * g); } ctx.stroke(); });
      ctx.setLineDash([]);
      const pts = series.map((s, i) => { const a = -Math.PI / 2 + i / n * Math.PI * 2, v = c01(((valueAt(s, Math.max(x, 1e-6)) ?? vLo) - vLo) / Math.max(1e-9, vHi - vLo)); return [cx + Math.cos(a) * R * v * g, cy + Math.sin(a) * R * v * g, a, s]; });
      const col = cols[0];
      ctx.fillStyle = rgba(col, 0.25); ctx.strokeStyle = col; ctx.lineWidth = ST.lineW; ctx_ = ctx; glow(col);
      ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0;
      pts.forEach(([px, py, a, s]) => {
        ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(px, py, 9, 0, 7); ctx.fill();
        ctx.fillStyle = ST.ink; ctx.font = F(ST.fonts.bold, TALL ? 30 : 28); ctx.textAlign = Math.abs(Math.cos(a)) < 0.2 ? 'center' : Math.cos(a) > 0 ? 'left' : 'right'; ctx.textBaseline = 'middle';
        ctx.globalAlpha = g; ctx.fillText(up(s.name), cx + Math.cos(a) * (R + 46), cy + Math.sin(a) * (R + 40)); ctx.globalAlpha = 1;
      });
    }

    /* ---------------- boxplot ---------------- */
    function boxplot(ctx, x, t) {
      axes(ctx, t, false);
      const n = Math.max(1, series.length), cw = (P.r - P.l) / n;
      series.forEach((s, i) => {
        const vs = s.points.filter(p => p[0] <= x).map(p => p[1]).sort((a, b) => a - b), cx = P.l + cw * (i + 0.5);
        ctx.fillStyle = ST.ink; ctx.font = F(ST.fonts.bold, TALL ? 28 : 26); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(up(s.name), cx, P.b + 20);
        if (vs.length < 2) return;
        const q = p => { const k = (vs.length - 1) * p, lo = Math.floor(k); return vs[lo] + (vs[Math.min(vs.length - 1, lo + 1)] - vs[lo]) * (k - lo); };
        const bw = Math.min(150, cw * 0.5);
        ctx.strokeStyle = s.color; ctx.lineWidth = 4; ctx_ = ctx; glow(s.color, 0.6);
        ctx.beginPath(); ctx.moveTo(cx, Y(q(0))); ctx.lineTo(cx, Y(q(1))); ctx.moveTo(cx - bw / 4, Y(q(0))); ctx.lineTo(cx + bw / 4, Y(q(0))); ctx.moveTo(cx - bw / 4, Y(q(1))); ctx.lineTo(cx + bw / 4, Y(q(1))); ctx.stroke();
        ctx.fillStyle = rgba(s.color, look === 'clean' ? 0.18 : 0.32); ctx.beginPath(); ctx.roundRect(cx - bw / 2, Y(q(0.75)), bw, Y(q(0.25)) - Y(q(0.75)), ST.ui.radius > 10 ? 10 : 1); ctx.fill(); ctx.stroke();
        ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(cx - bw / 2, Y(q(0.5))); ctx.lineTo(cx + bw / 2, Y(q(0.5))); ctx.stroke(); ctx.shadowBlur = 0;
      });
    }

    let bgCache = null;
    function paintBack(ctx, t) {
      ST.bg(ctx, W, H, t, cols);
      if (ST.card) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.1)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18; ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.roundRect(TALL ? 40 : 56, TALL ? 60 : 44, W - (TALL ? 80 : 112), H - (TALL ? 120 : 88), 32); ctx.fill(); ctx.restore(); }
    }
    const draw = { line, race, pie: (c, x, t) => pie(c, x, t, false), donut: (c, x, t) => pie(c, x, t, true), heatmap, treemap, radar, boxplot }[mode] || line;
    return {
      P, X, Y, leader, style: ST, look, colors: cols, fmt,
      draw(ctx, x, t) {
        if (o.autoY && mode === 'line') yTop = autoTop(x);
        ctx_ = ctx;
        /* static looks: background and card are painted once into a cache (the dot grid and the big soft shadow cost ~40 ms a frame) */
        if (ST.static !== false && !ST.animated) {
          if (!bgCache) {
            bgCache = document.createElement('canvas'); bgCache.width = ctx.canvas.width; bgCache.height = ctx.canvas.height;
            const c2 = bgCache.getContext('2d'); c2.setTransform(ctx.getTransform()); paintBack(c2, t);
          }
          ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bgCache, 0, 0); ctx.restore();
        } else paintBack(ctx, t);
        if (ST.panel) { ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(TALL ? 40 : 60, TALL ? 60 : 50, W - (TALL ? 80 : 120), H - (TALL ? 120 : 100), 36); ctx.fill(); ctx.stroke(); }
        title(ctx, t); draw(ctx, c01(x), t);
      },
      /* the spot the camera should look at for a moment at progress x, as a frame fraction */
      focus(x) {
        const ld = leader(c01(x));
        if (mode === 'line' && ld) return [X(c01(x)) / W, Y(ld.v) / H];
        if (mode === 'race') return [0.5, (P.t + (P.b - P.t) / Math.max(1, series.length)) / H];
        return [0.5, (P.t + P.b) / 2 / H];
      },
    };
  }
  window.NP_CHART = { make, STYLES, FONT_HREF, niceTicks, curve };
})();
