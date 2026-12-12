/* Claudemotion edit mode: real footage, cut and finished as code.
 *
 * Load after engine.js and footage/footage.js (written by scripts/footage.py).
 * Clips are numbered JPEG frames, so the frame for any source time is a plain
 * image and the page stays a pure function of t. The renderer awaits
 * CM.settle() after every seek, so a new frame is decoded before the shot.
 *
 *   const cut = CM.edl([
 *     { clip: 'talk', in: 3.2, out: 9.8, zoom: [1, 1.12], focus: [0.5, 0.4] },  // slow push-in
 *     { clip: 'broll', in: 20, out: 24, speed: 0.5, trans: { type: 'whip', dur: 0.35 } },
 *     { clip: 'talk', in: 12, out: 15, speed: [1, 2.5], hold: 0.8, trans: { type: 'fade', dur: 0.5 } },
 *   ]);
 *   const player = new CM.Cutter(cut);          // full-frame footage under the motion graphics
 *   ...in seek(t): player.render(t);
 *
 * Segment fields
 *   clip, in, out      source range in seconds of the original file
 *   speed              number (0.5 = half speed) or [from, to] for a linear speed ramp
 *   hold               seconds to freeze on the last frame
 *   trans              transition into this segment: { type, dur } with type
 *                      cut | fade | dip | wipe | whip | zoom | circle (dip takes color)
 *   zoom, focus        punch-in / Ken Burns: zoom number or [from, to]; focus [x, y] in 0..1
 *                      or [[x0, y0], [x1, y1]]
 *   gain, mute         sound of this segment (scripts/edit_audio.py)
 *
 * Clips inside a motion graphic, in the look of the style
 *   const c = CM.clip(ST.card, 'waves', { x, y, w, h, r, in: 2, speed: 1, zoom: [1, 1.1], dur: 4 });
 *   const bg = CM.clip(null, 'waves', { full: true });      // full frame behind the shape
 *   ...in seek(t): c.at(t, t0)                              // source time `in` plays at timeline time t0
 *   look               none | dither | duotone | ascii | edges | halftone | print; default: the
 *                      style's own (pixel dither, terminal duotone, neon duotone, blueprint edges,
 *                      paper print). data-look="none" on <html> keeps the original colors of all
 *                      clips. new CM.Cutter(cut, { look }) does the same for a whole cut.
 *   Looks read pixels: render.py allows that for file pages; a plain browser shows the raw clip.
 */
(function () {
  'use strict';
  const { c01, smooth } = CM;
  /* read lazily: footage/footage.js may load after this file */
  Object.defineProperty(CM, 'FOOTAGE', { get: () => window.FOOTAGE || { clips: {} } });
  let pending = [];
  CM.settle = () => { const p = pending; pending = []; return Promise.all(p).then(() => true); };

  CM.frameURL = (id, src) => {
    const c = CM.FOOTAGE.clips[id];
    if (!c) throw new Error('unknown clip ' + id + ' (run scripts/footage.py add)');
    const k = Math.min(c.frames, Math.max(1, Math.floor((src - c.start) * c.fps + 1e-6) + 1));
    return `${c.dir}/f${String(k).padStart(6, '0')}.jpg`;
  };

  /* pages without the morphing shape */
  CM.noShape = function () {
    CM.M = { at: t => ({ w: 0, h: 0, r: 0, a: 0, k: 0, cam: 1, t }) };
    CM.WIN = []; CM.ST = {};
    CM.els.shape.style.display = 'none';
  };

  /* ---------------- the edit decision list ---------------- */
  CM.edl = function (list, opt = {}) {
    let t = opt.start || 0;
    const segs = list.map((s, i) => {
      const seg = { ...s, i, trans: s.trans || { type: 'cut', dur: 0 } };
      const len = s.out - s.in;
      if (Array.isArray(s.speed)) { seg.v0 = s.speed[0]; seg.v1 = s.speed[1]; seg.play = 2 * len / (seg.v0 + seg.v1); }
      else { seg.v0 = seg.v1 = s.speed || 1; seg.play = len / seg.v0; }
      seg.hold = s.hold || 0;
      seg.start = i ? t - seg.trans.dur : t;
      seg.end = seg.start + seg.play + seg.hold;
      t = seg.end;
      return seg;
    });
    const srcAt = (seg, local) => {
      const x = Math.min(Math.max(local, 0), seg.play);
      return seg.in + seg.v0 * x + (seg.v1 - seg.v0) * x * x / (2 * seg.play);
    };
    const E = {
      segs, end: t,
      srcAt,
      /* segments on screen at t: the incoming one last, with transition progress p */
      at(t) {
        const on = [];
        for (const s of segs) if (t >= s.start && t < s.end + (s === segs[segs.length - 1] ? 1e9 : 0)) {
          const p = s.trans.dur > 0 ? c01((t - s.start) / s.trans.dur) : 1;
          on.push({ seg: s, local: t - s.start, src: srcAt(s, t - s.start), p });
        }
        return on;
      },
      /* timeline time at which a source moment of a clip plays (first match), or null */
      timeOf(clip, src) {
        for (const s of segs) {
          if (s.clip !== clip || src < s.in || src > s.out) continue;
          const d = src - s.in, a = (s.v1 - s.v0) / (2 * s.play);
          const x = Math.abs(a) < 1e-9 ? d / s.v0 : (-s.v0 + Math.sqrt(s.v0 * s.v0 + 4 * a * d)) / (2 * a);
          return s.start + x;
        }
        return null;
      },
      /* words of the transcript (scripts/transcribe.py), on the timeline */
      words(clips) {
        const out = [];
        for (const s of segs) {
          if (clips && !clips.includes(s.clip)) continue;
          const c = CM.FOOTAGE.clips[s.clip];
          for (const w of (c && c.words) || []) {
            if (w.a < s.in || w.b > s.out) continue;
            const a = E.timeOf(s.clip, w.a), b = E.timeOf(s.clip, w.b);
            if (a != null && b != null && a >= s.start + s.trans.dur * 0.5) out.push({ w: w.w, a, b });
          }
        }
        return out.sort((x, y) => x.a - y.a);
      },
      /* for scripts/edit_audio.py */
      audio() {
        return segs.map((s, i) => ({
          clip: s.clip, in: s.in, out: s.out, start: s.start, play: s.play, hold: s.hold,
          speed: (s.v0 + s.v1) / 2, ramp: s.v0 !== s.v1, fadeIn: s.trans.dur,
          fadeOut: i + 1 < segs.length ? segs[i + 1].trans.dur : 0, gain: s.gain ?? 1, mute: !!s.mute,
        }));
      },
    };
    return E;
  };

  /* ---------------- one footage layer ---------------- */
  class Layer {
    constructor(parent, w, h, fit, o = {}) {
      this.w = w; this.h = h;
      this.look = CM.looks[o.look] || null;
      this.box = CM.h('div', parent, { position: 'absolute', left: '0', top: '0', width: w + 'px', height: h + 'px', overflow: 'hidden', display: 'none' });
      this.img = CM.h('img', this.box, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', objectFit: fit, transformOrigin: '50% 50%' });
      this.img.decoding = 'sync';
      this.url = '';
      if (this.look) {
        /* the image only loads; a small canvas is read, a second one is shown */
        this.img.style.visibility = 'hidden';
        const k = o.z || 1, size = this.look.size(w * k, h * k);
        this.small = document.createElement('canvas'); [this.small.width, this.small.height] = size.slice(0, 2).map(v => Math.max(1, Math.round(v)));
        this.sg = this.small.getContext('2d', { willReadFrequently: true });
        this.cv = CM.h('canvas', this.box, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', imageRendering: this.look.pixelated ? 'pixelated' : 'auto' });
        [this.cv.width, this.cv.height] = size[2] ? [Math.round(size[2]), Math.round(size[3])] : [this.small.width, this.small.height];
        if (this.look.pixelated) this.cv.dataset.px = '1';
        this.g = this.cv.getContext('2d');
      }
    }
    /* z, fx, fy: zoom and focus of the punch-in */
    show(url, z = 1, fx = 0.5, fy = 0.5) {
      this.box.style.display = 'block';
      if (this.look) {
        const key = [url, z.toFixed(4), fx.toFixed(4), fy.toFixed(4)].join();
        if (key === this.key) return;
        this.key = key;
        if (url !== this.url) { this.url = url; this.img.src = url; }
        pending.push(this.img.decode().then(() => this.paint(z, fx, fy)).catch(() => {}));
        return;
      }
      this.img.style.transformOrigin = `${(fx * 100).toFixed(2)}% ${(fy * 100).toFixed(2)}%`;
      this.img.style.transform = `scale(${z.toFixed(5)})`;
      if (url !== this.url) {
        this.url = url; this.img.src = url;
        pending.push(this.img.decode().catch(() => {}));
      }
    }
    paint(z, fx, fy) {
      const iw = this.img.naturalWidth, ih = this.img.naturalHeight, W = this.small.width, H = this.small.height;
      const s = Math.max(this.w / iw, this.h / ih) * z, sw = this.w / s, sh = this.h / s;   // cover, then zoom
      this.sg.drawImage(this.img, (iw - sw) * fx, (ih - sh) * fy, sw, sh, 0, 0, W, H);
      let im;
      try { im = this.sg.getImageData(0, 0, W, H); } catch (_) { this.img.style.visibility = 'visible'; this.cv.style.display = 'none'; return; }
      this.look.paint(this.g, im, this.cv.width, this.cv.height, this);
    }
    hide() { this.box.style.display = 'none'; }
  }
  CM.Layer = Layer;

  /* ---------------- looks: footage in the material of the style ---------------- */
  const vars = () => CM.style.vars;
  const hex = (...names) => names.map(n => vars()[n]).filter(v => /^#[0-9a-f]{6}$/i.test(v || '')).map(CM.rgb);
  const lum = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  /* dark and bright end of the clip, measured once by footage.py: a range per frame would flicker */
  const levels = L => L.levels || [0, 255];
  const ramp = stops => Array.from({ length: 256 }, (_, i) => { const u = (i / 255) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(u)); return CM.mix(stops[k], stops[k + 1], u - k); });
  const half = (w, h) => { const k = Math.min(1, 960 / Math.max(w, h)); return [w * k, h * k]; };
  CM.looks = {
    /* the style's palette with an ordered dither, one cell per pixel */
    dither: {
      pixelated: true,
      size: (w, h) => { const P = (CM.pixel && CM.pixel.cell) || 4; return [w / P, h / P]; },
      paint(g, im, W, H, L) {
        const d = im.data, B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
        const pal = hex('line', 'bg', 'bg2', 'surface', 'ink', 'muted', 'soft', 'accent', 'accent2', 'accent3', 'accent4'), few = new Set(pal.map(String)).size <= 5;
        if (!few) pal.push([255, 255, 255], [0, 0, 0]);
        const [lo, hi] = levels(L), spread = few ? 110 : 62, k = 255 / (hi - lo);
        for (let i = 0, p = 0; i < d.length; i += 4, p++) {
          const o = ((B[(Math.floor(p / W) % 4) * 4 + (p % W % 4)] + 0.5) / 16 - 0.5) * spread;
          let r = (d[i] - lo) * k + o, gr = (d[i + 1] - lo) * k + o, b = (d[i + 2] - lo) * k + o, best = 1e12, c = pal[0];
          if (few) r = gr = b = 0.299 * r + 0.587 * gr + 0.114 * b;
          for (const q of pal) {
            const e = few ? (lum(q, 0) - r) ** 2 : 0.3 * (q[0] - r) ** 2 + 0.59 * (q[1] - gr) ** 2 + 0.11 * (q[2] - b) ** 2;
            if (e < best) { best = e; c = q; }
          }
          d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2];
        }
        g.putImageData(im, 0, 0);
      },
    },
    /* dark, middle and light tone of the style */
    duotone: {
      size: half,
      paint(g, im, W, H, L) {
        const d = im.data, v = vars(), [lo, hi] = levels(L);
        /* on dark styles the middle tones stay low, so a gray sky does not become a wall of color */
        const night = lum(CM.rgb(v.bg), 0) < 110, gam = night ? 1.75 : 1;
        if (!this.map) {
          const st = hex(...(CM.style.tones || [night ? 'bg' : 'ink', 'accent', night ? 'ink' : 'surface']));
          /* an accent that equals the dark tone (standard) would swallow the shadows */
          this.map = ramp(st.filter((c, i) => i !== 1 || Math.abs(lum(c, 0) - lum(st[0], 0)) > 24));
        }
        const map = this.map;
        for (let i = 0; i < d.length; i += 4) { const c = map[Math.round(255 * c01((lum(d, i) - lo) / (hi - lo)) ** gam)]; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; }
        g.putImageData(im, 0, 0);
      },
    },
    /* characters instead of pixels */
    ascii: {
      cell: 16,
      size(w, h) { const c = Math.max(8, this.cell * Math.min(CM.W, CM.H) / 1080); return [w / (c * 0.6), h / c, w, h]; },
      paint(g, im, W, H, L) {
        const d = im.data, v = vars(), chars = CM.styleName === 'ascii' ? CM.ascii.order() : " .,:;-=+*oahkX#%@", cw = W / im.width, ch = H / im.height, [lo, hi] = levels(L);
        const tone = this.tone || (this.tone = ramp(hex('line', 'accent', 'ink', 'ink')).map(c => CM.css(c)));
        g.fillStyle = v.bg; g.fillRect(0, 0, W, H);
        g.font = `700 ${(ch * 1.06).toFixed(2)}px "JetBrains Mono", "${CM.style.font.family}", monospace`; g.textBaseline = 'middle'; g.textAlign = 'center';
        for (let y = 0, i = 0; y < im.height; y++) for (let x = 0; x < im.width; x++, i += 4) {
          const l = c01((lum(d, i) - lo) / (hi - lo)) ** 0.8, c = chars[Math.min(chars.length - 1, Math.floor(l * chars.length))];
          if (c !== ' ') { g.fillStyle = tone[Math.round(l * 255)]; g.fillText(c, (x + 0.5) * cw, (y + 0.5) * ch); }
        }
      },
    },
    /* contours drawn as lines, over a faint tone */
    edges: {
      size: half,
      paint(g, im, W, H, L) {
        const d = im.data, v = vars(), G = new Float32Array(W * H), out = g.createImageData(W, H), o = out.data, [lo, hi] = levels(L);
        for (let i = 0, p = 0; i < d.length; i += 4, p++) G[p] = c01((lum(d, i) - lo) / (hi - lo));
        const base = CM.rgb(v.surface), lite = CM.rgb(v.soft), line = CM.rgb(v.line);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const a = Math.max(0, x - 1), b = Math.min(W - 1, x + 1), t = Math.max(0, y - 1) * W, m = y * W, n = Math.min(H - 1, y + 1) * W, p = m + x;
          const gx = G[t + b] + 2 * G[m + b] + G[n + b] - G[t + a] - 2 * G[m + a] - G[n + a], gy = G[n + a] + 2 * G[n + x] + G[n + b] - G[t + a] - 2 * G[t + x] - G[t + b];
          const e = smooth((Math.hypot(gx, gy) - 0.16) / 0.55), c = CM.mix(CM.mix(base, lite, 0.8 * G[p]), line, e);
          o[p * 4] = c[0]; o[p * 4 + 1] = c[1]; o[p * 4 + 2] = c[2]; o[p * 4 + 3] = 255;
        }
        g.putImageData(out, 0, 0);
      },
    },
    /* one ink on paper, dots on a grid turned by 45 degrees */
    halftone: {
      dot: 9,
      size(w, h) { const c = this.dot * Math.min(CM.W, CM.H) / 1080; return [w / c, h / c, w, h]; },
      paint(g, im, W, H, L) {
        const d = im.data, v = vars(), [lo, hi] = levels(L), cw = W / im.width, ch = H / im.height;
        g.fillStyle = v.surface; g.fillRect(0, 0, W, H); g.fillStyle = v.accent; g.beginPath();
        for (let y = 0; y < im.height; y++) for (let x = y % 2; x < im.width; x += 2) {
          const l = c01((lum(d, (y * im.width + x) * 4) - lo) / (hi - lo)), r = 0.98 * cw * (1 - l) ** 0.95;
          if (r > 0.4) { g.moveTo((x + 0.5) * cw + r, (y + 0.5) * ch); g.arc((x + 0.5) * cw, (y + 0.5) * ch, r, 0, 6.2832); }
        }
        g.fill();
      },
    },
    /* a photo printed on the style's stock: softer colors, blacks become ink */
    print: {
      size: half,
      paint(g, im, W, H, L) {
        const d = im.data, v = vars(), ink = CM.rgb(v.ink), pap = CM.rgb(v.surface), dark = lum(pap, 0) < lum(ink, 0), A = dark ? pap : ink, B = dark ? ink : pap;
        for (let i = 0; i < d.length; i += 4) { const l = lum(d, i); for (let c = 0; c < 3; c++) { const s = l + (d[i + c] - l) * 0.74; d[i + c] = A[c] + (B[c] - A[c]) * c01((s - 6) / 240); } }
        g.putImageData(im, 0, 0);
      },
    },
  };
  /* o.look, then ?look= or data-look on <html> (data-look="none": original colors everywhere), then the style */
  const lookOf = o => o.look ?? (CM.Q.get('look') || document.documentElement.dataset.look || (CM.style.clip && CM.style.clip.look));

  /* ---------------- the player: footage + transitions ---------------- */
  const lerp = (a, b, k) => a + (b - a) * k;
  const pick = (v, k, d) => (v == null ? d : Array.isArray(v) ? lerp(v[0], v[1], k) : v);
  const pickXY = (v, k) => (!v ? [0.5, 0.5] : Array.isArray(v[0]) ? [lerp(v[0][0], v[1][0], k), lerp(v[0][1], v[1][1], k)] : v);

  CM.Cutter = class {
    constructor(edit, o = {}) {
      this.edit = edit;
      this.w = o.w || CM.W; this.h = o.h || CM.H;
      const parent = o.parent || (() => {
        const d = CM.h('div', null, { position: 'absolute', left: '0', top: '0', width: CM.W + 'px', height: CM.H + 'px', overflow: 'hidden', background: o.background || '#000' });
        CM.els.stage.insertBefore(d, CM.els.cam);
        CM.els.footage = d;
        return d;
      })();
      this.root = parent;
      this.layers = [0, 1].map(() => new Layer(parent, this.w, this.h, o.fit || 'cover', { look: lookOf({ look: o.look === undefined ? 'none' : o.look === true ? undefined : o.look }) }));
      this.veil = CM.h('div', parent, { position: 'absolute', inset: '0', opacity: '0', pointerEvents: 'none' });
    }
    /* returns the segments on screen; style hooks: this.layers[k].box / .img */
    render(t) {
      const on = this.edit.at(t);
      const used = new Set();
      this.veil.style.opacity = '0';
      on.forEach((a, n) => {
        const L = this.layers[a.seg.i % 2];
        used.add(L);
        const s = a.seg, k = c01(a.local / Math.max(1e-6, s.play + s.hold));
        const z = pick(s.zoom, smooth(k), 1), [fx, fy] = pickXY(s.focus, smooth(k));
        L.levels = CM.FOOTAGE.clips[s.clip].levels;
        L.show(CM.frameURL(s.clip, a.src), z, fx, fy);
        let box = { op: 1, tf: '', clip: 'none', filter: 'none' };
        const incoming = n === on.length - 1 && on.length > 1;
        const outgoing = on.length > 1 && n === 0;
        const p = smooth(on[on.length - 1].p), type = on[on.length - 1].seg.trans.type;
        if (incoming || outgoing) box = this.trans(type, p, incoming, on[on.length - 1].seg.trans);
        L.box.style.zIndex = n;
        L.box.style.opacity = box.op.toFixed(4);
        L.box.style.transform = box.tf;
        L.box.style.clipPath = box.clip;
        L.box.style.filter = box.filter;
      });
      for (const L of this.layers) if (!used.has(L)) L.hide();
      return on;
    }
    trans(type, p, incoming, tr) {
      const W = this.w, H = this.h, r = { op: 1, tf: '', clip: 'none', filter: 'none' };
      const bell = Math.sin(Math.PI * p);
      switch (type) {
        case 'fade': if (incoming) r.op = p; break;
        case 'dip': {
          this.veil.style.background = tr.color || '#000';
          this.veil.style.zIndex = 5;
          this.veil.style.opacity = (1 - Math.abs(2 * p - 1)).toFixed(4);
          r.op = incoming ? (p >= 0.5 ? 1 : 0) : (p < 0.5 ? 1 : 0);
          break;
        }
        case 'wipe': if (incoming) r.clip = `inset(0 ${((1 - p) * 100).toFixed(3)}% 0 0)`; break;
        case 'circle': if (incoming) r.clip = `circle(${(p * Math.hypot(W, H) * 0.5).toFixed(1)}px at 50% 50%)`; break;
        case 'whip': {
          const dx = incoming ? (1 - p) * W : -p * W;
          r.tf = `translateX(${dx.toFixed(1)}px)`;
          r.filter = bell > 0.05 ? `blur(${(14 * bell).toFixed(2)}px)` : 'none';
          break;
        }
        case 'zoom': {
          if (incoming) { r.op = c01(p * 1.6); r.tf = `scale(${(0.82 + 0.18 * p).toFixed(4)})`; }
          else { r.tf = `scale(${(1 + 0.5 * p).toFixed(4)})`; r.filter = bell > 0.05 ? `blur(${(8 * p).toFixed(2)}px)` : 'none'; }
          break;
        }
        default: break;
      }
      return r;
    }
  };

  /* ---------------- a clip inside a motion graphic ---------------- */
  /* st: a state (position in state coordinates, centered at x, y; default: the whole state) or
     null with full: true (the whole frame, behind the shape). */
  CM.clip = function (st, id, o = {}) {
    const c = CM.FOOTAGE.clips[id];
    if (!c) throw new Error('unknown clip ' + id + ' (run scripts/clips.py get or scripts/footage.py add)');
    const full = !st, z = full ? 1 : st.z || 1, P = lookOf(o) === 'dither' && CM.pixel ? CM.pixel.cell / z : 0;
    let w = o.w || (full ? CM.W : st.w), h = o.h || (full ? CM.H : st.h);
    if (P && !full) { w = Math.round(w / P) * P; h = Math.round(h / P) * P; }
    const deco = (CM.style.clip && CM.style.clip.css) || {};
    const el = full ? CM.h('div', null, { position: 'absolute', left: '0', top: '0', width: w + 'px', height: h + 'px', overflow: 'hidden' })
      : CM.at(st, o.x || 0, o.y || 0, w, h, { borderRadius: (o.r ?? (o.w ? 12 : 0)) + 'px', overflow: 'hidden', ...(o.w ? deco : {}) }, o.parent);
    if (full) { CM.els.stage.insertBefore(el, CM.els.cam); if (CM.style.dims) CM.style.dims = false; }   // blueprint: no dimension lines over footage
    const L = new Layer(el, w, h, o.fit || 'cover', { look: lookOf(o), z });
    L.levels = c.levels;
    const a = o.in ?? c.start, end = Math.min(o.out ?? c.end, c.end), sp = o.speed || 1, dur = o.dur || (end - a) / sp;
    return {
      el, layer: L, dur,
      /* before t0 it holds the first frame, after the end the last one (loop: true starts again) */
      at(t, t0 = 0) {
        let x = Math.max(0, t - t0);
        if (o.loop) x %= (end - a) / sp;
        const k = smooth(c01((t - t0) / dur)), [fx, fy] = pickXY(o.focus, k);
        L.show(CM.frameURL(id, Math.min(end - 0.5 / c.fps, a + x * sp)), pick(o.zoom, k, 1), fx, fy);
      },
    };
  };

  /* ---------------- word-by-word captions ---------------- */
  /* words: [{w, a, b}] on the timeline (cut.words()). Groups of up to `max`
     words, broken at pauses and sentence ends; the spoken word is marked. */
  CM.captions = function (words, o = {}) {
    const max = o.max || 4, size = o.size || 64, y = o.y ?? CM.H * 0.8;
    const groups = [];
    let g = [];
    words.forEach((w, i) => {
      g.push(w);
      const next = words[i + 1];
      if (!next || g.length >= max || /[.!?,;:]$/.test(w.w) || next.a - w.b > 0.45) { groups.push(g); g = []; }
    });
    const root = CM.h('div', o.parent || CM.els.fx, { position: 'absolute', left: '0', width: CM.W + 'px', top: (y - size * 0.7) + 'px', height: size * 1.4 + 'px', ...CM.flexC, pointerEvents: 'none' });
    const G = groups.map(ws => {
      const line = CM.h('div', root, { position: 'absolute', display: 'flex', gap: (size * 0.22) + 'px', alignItems: 'center', whiteSpace: 'nowrap',
        fontSize: size + 'px', fontWeight: o.weight || CM.style.font.bold || 700, letterSpacing: '-0.02em', color: o.color || '#FFFFFF',
        textShadow: o.shadow ?? '0 3px 14px rgba(0,0,0,0.45)' });
      const els = ws.map(w => CM.h('span', line, { display: 'inline-block', padding: `0 ${size * 0.14}px`, borderRadius: (size * 0.18) + 'px' }, w.w.replace(/[,]$/, '')));
      return { ws, line, els, a: ws[0].a, b: ws[ws.length - 1].b };
    });
    const hl = o.highlight || 'var(--accent)';
    return {
      groups: G,
      render(t) {
        G.forEach((g, i) => {
          const until = i + 1 < G.length ? Math.min(G[i + 1].a, g.b + 0.35) : g.b + 0.35;
          const vis = t >= g.a - 0.05 && t < until;
          g.line.style.display = vis ? 'flex' : 'none';
          if (!vis) return;
          g.els.forEach((e, k) => {
            CM.popIn(e, g.ws[k].a - 0.04, t, 0.7);
            const now = t >= g.ws[k].a && t < g.ws[k].b + 0.05;
            e.style.background = now ? hl : 'transparent';
          });
        });
      },
    };
  };
})();
