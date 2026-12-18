/* Claudemotion director: one video out of several pages, each in its own style.
 *
 * Every segment is a complete Claudemotion page (any style, any kit) that runs in its own frame, so the
 * styles never touch each other's CSS, fonts or canvases. The director seeks the pages, plays the
 * transitions between them and collects their sounds. It is itself a pure seek(t) page.
 *
 *   window.DIRECTOR = {
 *     w: 1920, h: 1080, dur: 30, beat: 0.5,          frame, length in seconds, seconds per beat (or 1)
 *     segments: [{
 *       t: 0, page: 'scene1.html', query: 'style=paper',    start in the video, the page, its query
 *       from: 0, speed: 1,            local time of the page at t, and how fast it runs
 *       trans: 'lens', d: 0.8,        how it comes in, centered on t (first segment: none)
 *       at: [0.5, 0.5], dir: 'left', color: '#FFFFFF',      where / which way / which color
 *       style: 'paper', why: '...'    for autostyle.py check and the report
 *     }]
 *   };
 *   CM.director.mount(window.DIRECTOR)   builds the frames and sets T, B, LOOP, seek, ready, soundEvents
 *
 * Transitions: cut, lens, iris, card, fly, push, whip, zoom, dip, wipe, flood, melt.
 * An optional window.overlay(t) draws into #over, above all styles (one thing that stays through the video).
 * Rendering and previews need same-origin frames: render.py sets the flag; to look at the page by
 * hand, serve the folder (python -m http.server) instead of opening the file.
 */
(function () {
  'use strict';
  const CM = (window.CM = window.CM || {});
  const c01 = v => Math.max(0, Math.min(1, v)), mix = (a, b, e) => a + (b - a) * e;
  const ioq = v => { v = c01(v); return v * v * v * (v * (v * 6 - 15) + 10); };
  const out5 = v => 1 - Math.pow(1 - c01(v), 5), in3 = v => Math.pow(c01(v), 3);
  /* heavy start, long settle: most of the way in the first half, no overshoot */
  const glide = v => { v = c01(v); return v < 0.32 ? 0.42 * Math.pow(v / 0.32, 2.4) : 1 - 0.58 * Math.pow(1 - (v - 0.32) / 0.68, 3.6); };
  const D = (CM.director = { ease: { ioq, out5, in3, glide } });

  D.mount = function (plan) {
    const W = plan.w || 1920, H = plan.h || 1080, diag = Math.hypot(W, H), el = (p, css) => { const e = document.createElement('div'); e.style.cssText = css; p.appendChild(e); return e; };
    document.documentElement.style.cssText = document.body.style.cssText = `margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#000`;
    const stage = el(document.body, `position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;background:#000`);
    const segs = plan.segments.slice().sort((a, b) => a.t - b.t);
    segs.forEach((s, i) => {
      s.end = i + 1 < segs.length ? segs[i + 1].t : plan.dur; s.d = i ? (s.trans === 'cut' || !s.trans ? 0 : s.d ?? 0.8) : 0; s.from = s.from || 0; s.speed = s.speed || 1;
      s.box = el(stage, `position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;visibility:hidden;transform-origin:0 0`);
      const f = document.createElement('iframe'); f.width = W; f.height = H; f.style.cssText = `border:0;display:block;width:${W}px;height:${H}px`; f.scrolling = 'no';
      const beat = s.beat || plan.beat; f.src = `${s.page}?mode=long&w=${W}&h=${H}${beat && !/beat=/.test(s.query || '') ? '&beat=' + beat : ''}${s.query ? '&' + s.query : ''}`;
      s.load = new Promise(res => { f.onload = res; }); s.box.appendChild(f); s.frame = f;
    });
    const veil = el(stage, 'position:absolute;inset:0;opacity:0;z-index:90'), ring = el(stage, 'position:absolute;border-radius:50%;opacity:0;z-index:91;pointer-events:none');
    const over = el(stage, 'position:absolute;inset:0;z-index:95;pointer-events:none'); over.id = 'over'; D.over = over;
    const vec = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

    function put(s, o = {}) {
      const { x = 0, y = 0, k = 1, px = W / 2, py = H / 2, op = 1, clip = 'none', z = 1, blur = 0, dim = 1, r = 0, sh = 0 } = o, b = s.box.style;
      b.visibility = op > 0.002 ? 'visible' : 'hidden'; b.zIndex = z; b.opacity = op; b.clipPath = clip;
      b.transform = `translate(${(x + px - px * k).toFixed(3)}px,${(y + py - py * k).toFixed(3)}px) scale(${k.toFixed(5)})`;
      b.borderRadius = r ? r / k + 'px' : '0'; b.boxShadow = sh ? `0 ${40 * sh / k}px ${120 * sh / k}px rgba(0,0,0,${0.5 * sh})` : 'none';
      b.filter = blur > 0.1 || dim < 0.999 ? `${blur > 0.1 ? `blur(${blur.toFixed(2)}px)` : ''}${dim < 0.999 ? ` brightness(${dim.toFixed(3)})` : ''}` : 'none';
    }
    const at = s => [(s.at ? s.at[0] : 0.5) * W, (s.at ? s.at[1] : 0.5) * H];
    const T = {
      cut(a, b, e) { put(a, { op: e < 0.5 ? 1 : 0 }); put(b, { op: e < 0.5 ? 0 : 1, z: 2 }); },
      iris(a, b, e) { const [x, y] = at(b), g = glide(e); put(a, { k: 1 + 0.06 * g, px: x, py: y, dim: 1 - 0.35 * g }); put(b, { z: 2, k: mix(1.22, 1, out5(e)), px: x, py: y, clip: `circle(${(g * diag).toFixed(1)}px at ${x}px ${y}px)` }); },
      /* a round glass opens, the next world already inside and magnified, and grows past the frame */
      lens(a, b, e) {
        const [x, y] = at(b), o = out5(c01(e / 0.34)), g = in3(c01((e - 0.26) / 0.74)), R = mix(0, Math.min(W, H) * 0.23, o) + g * diag, k = mix(1.55, 1, ioq(c01((e - 0.2) / 0.8)));
        put(a, { k: 1 + 0.10 * g, px: x, py: y }); put(b, { z: 2, k, px: x, py: y, clip: `circle(${(R / k).toFixed(2)}px at ${x}px ${y}px)` });
        const w = Math.max(3, R * 0.045), al = c01(1 - (R - Math.min(W, H) * 0.5) / (diag * 0.35)) * c01(R / 12);
        Object.assign(ring.style, { left: x - R + 'px', top: y - R + 'px', width: 2 * R + 'px', height: 2 * R + 'px', opacity: al, boxSizing: 'border-box',
          boxShadow: `0 ${R * 0.12}px ${R * 0.35}px rgba(0,0,0,0.38), inset 0 0 ${w * 2.4}px rgba(255,255,255,0.35), inset ${w * 0.25}px ${w * 0.3}px ${w * 0.5}px rgba(255,255,255,0.85), inset ${-w * 0.2}px ${-w * 0.25}px ${w * 0.5}px rgba(255,255,255,0.5), 0 0 0 1px rgba(255,255,255,0.55)` });
      },
      card(a, b, e) { const g = glide(e), k = mix(0.16, 1, g), [x, y] = at(b); put(a, { k: mix(1, 0.92, g), dim: mix(1, 0.35, g), blur: 10 * g }); put(b, { z: 2, k, px: x, py: y, r: mix(64, 0, ioq(c01((e - 0.45) / 0.55))), sh: 1 - g, op: c01(e / 0.08) }); },
      fly(a, b, e) { const v = vec[b.dir || 'up'], s = ioq(c01(e / 0.42)), f = in3(c01((e - 0.34) / 0.66)); put(b, { k: mix(1.14, 1, out5(c01((e - 0.12) / 0.88))), dim: mix(0.45, 1, ioq(e)) }); put(a, { z: 2, k: mix(1, 0.62, s), r: 44 * s, sh: s, x: v[0] * W * 1.1 * f, y: v[1] * H * 1.1 * f }); },
      push(a, b, e) { const v = vec[b.dir || 'left'], g = glide(e); put(a, { x: v[0] * W * 0.34 * g, y: v[1] * H * 0.34 * g, dim: 1 - 0.5 * g }); put(b, { z: 2, x: -v[0] * W * (1 - g), y: -v[1] * H * (1 - g), sh: 0.6 * (1 - g) }); },
      whip(a, b, e) { const v = vec[b.dir || 'left'], g = ioq(e); put(a, { x: v[0] * W * g, y: v[1] * H * g }); put(b, { z: 2, x: -v[0] * W * (1 - g), y: -v[1] * H * (1 - g) }); },
      zoom(a, b, e) { const [x, y] = at(b), g = in3(c01(e / 0.62)); put(a, { z: 2, k: 1 + 9 * g, px: x, py: y, op: 1 - ioq(c01((e - 0.34) / 0.26)) }); put(b, { k: mix(0.84, 1, out5(c01(e / 0.66))), px: x, py: y, op: c01((e - 0.2) / 0.1) }); },
      dip(a, b, e) { put(a, { op: e < 0.5 ? 1 : 0, k: 1 + 0.03 * ioq(e * 2) }); put(b, { z: 2, op: e < 0.5 ? 0 : 1, k: mix(1.04, 1, out5(e * 2 - 1)) }); veil.style.background = b.color || '#FFFFFF'; veil.style.opacity = e < 0.5 ? Math.pow(e * 2, 2.2) : Math.pow(1 - (e * 2 - 1), 2.6); },
      wipe(a, b, e) { const v = vec[b.dir || 'left'], g = glide(e), sl = 0.16, hor = v[0] !== 0; put(a, { x: v[0] * W * 0.12 * g, y: v[1] * H * 0.12 * g, dim: 1 - 0.3 * g });
        const p = mix(-sl, 1 + sl, g) * 100, q = sl * 100; let poly; if (hor) poly = v[0] < 0 ? `${100 - p - q}% 0,100% 0,100% 100%,${100 - p + q}% 100%` : `0 0,${p - q}% 0,${p + q}% 100%,0 100%`; else poly = v[1] < 0 ? `0 ${100 - p + q}%,100% ${100 - p - q}%,100% 100%,0 100%` : `0 0,100% 0,100% ${p - q}%,0 ${p + q}%`;
        put(b, { z: 2, x: -v[0] * W * 0.12 * (1 - g), y: -v[1] * H * 0.12 * (1 - g), clip: `polygon(${poly})`, k: 1.14 - 0.14 * g }); },
      /* a shape of the old scene (at, color = background of the next one) grows over everything */
      flood(a, b, e) { const [x, y] = at(b), g = in3(c01(e / 0.55)); put(a, { k: 1 + 0.08 * g, px: x, py: y }); veil.style.background = b.color || '#000000'; veil.style.opacity = 1 - ioq(c01((e - 0.6) / 0.4)); veil.style.clipPath = `circle(${(g * diag + 2).toFixed(1)}px at ${x}px ${y}px)`; put(b, { z: 2, op: e > 0.55 ? 1 : 0, k: mix(1.06, 1, out5((e - 0.55) / 0.45)) }); },
      melt(a, b, e) { const g = ioq(e); put(a, { blur: 34 * g, k: 1 + 0.05 * g, op: 1 }); put(b, { z: 2, blur: 34 * (1 - g), k: 1.05 - 0.05 * g, op: ioq(c01((e - 0.15) / 0.6)) }); },
    };
    D.transitions = Object.keys(T);

    const win = s => s.frame.contentWindow, local = (s, t) => { const w = win(s), L = w.T ?? 1e9; return Math.max(0, Math.min(L - 1e-4, s.from + (t - s.t) * s.speed)); };
    let used = [];
    function seek(t) {
      t = Math.max(0, Math.min(plan.dur, t)); veil.style.opacity = 0; veil.style.clipPath = 'none'; ring.style.opacity = 0;
      let i = 0; while (i + 1 < segs.length && t >= segs[i + 1].t - segs[i + 1].d / 2) i++;
      const b = segs[i], a = segs[i - 1], x = a && b.d > 0 ? (t - (b.t - b.d / 2)) / b.d : 1;
      segs.forEach(s => { if (s !== a && s !== b) s.box.style.visibility = 'hidden'; });
      used = x < 1 ? [a, b] : [b]; for (const s of used) win(s).seek(local(s, t));
      if (x < 1) (T[b.trans] || T.cut)(a, b, c01(x)); else { if (a) a.box.style.visibility = 'hidden'; put(b); }
      if (window.overlay) window.overlay(t);
    }
    CM.settle = () => Promise.all(used.map(s => (win(s).CM && win(s).CM.settle ? win(s).CM.settle() : 0))).then(() => true);
    const SND = { lens: ['lens', 0.8], iris: ['air', 0.6], card: ['air', 0.7], fly: ['air', 0.7], push: ['whoosh', 0.5], whip: ['whoosh', 0.8], zoom: ['air', 0.8], dip: ['rev', 0.6], wipe: ['swish', 0.6], flood: ['rev', 0.6], melt: ['air', 0.4] };
    function soundEvents() {
      const ev = [], B = plan.beat || 1;
      segs.forEach((s, i) => {
        const w = win(s), n = segs[i + 1], a = s.t - s.d / 2, z = s.end + (n ? n.d / 2 : 0);
        for (const e of typeof w.soundEvents === 'function' ? w.soundEvents() : []) { const t = s.t + (e.t - s.from) / s.speed; if (t >= a - 1e-6 && t <= z + 1e-6 && t >= 0) ev.push({ ...e, t, beat: t / B }); }
        if (i && SND[s.trans] && s.sound !== false) { const [ty, g] = SND[s.trans], v = vec[s.dir] ? vec[s.dir][0] : 0; ev.push({ t: s.t, beat: s.t / B, type: ty, gain: g, pan: -0.6 * v, panTo: 0.6 * v, space: 0.35 }); }
      });
      if (window.overlaySounds) ev.push(...window.overlaySounds());
      return ev.sort((p, q) => p.t - q.t);
    }
    Object.assign(window, { T: plan.dur, B: plan.beat || 1, LOOP: false, seek, soundEvents });
    window.editAudio = undefined;
    window.ready = Promise.all(segs.map(s => s.load.then(() => win(s).ready))).then(r => { seek(+(new URLSearchParams(location.search).get('t') || 0)); return r.every(Boolean) && (!window.overlayReady || window.overlayReady); });
    D.segments = segs; return D;
  };
})();
