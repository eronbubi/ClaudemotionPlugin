/* Claudemotion film kit: motion and type with weight, for films that must not look generated.
 *
 *   CM.film.spring(t, response, bounce)     Apple-style spring: response in seconds, bounce 0..0.4
 *   CM.film.ramp(t, t0, t1, shape)          0..1 with a heavy start and a long settle ('move'), or
 *                                           'in' (leaves), 'out' (arrives), 'inout' (camera), 'linear'
 *   CM.film.path(t, [[time, value, shape], ...])   keyframes, numbers or arrays; speed never jumps at a hold
 *   CM.film.rig({ x, y, s, r, ... })        a camera from keyframe lists: rig.at(t) -> { x, y, s, r }
 *   CM.film.drift(t, seed, amp, speed)      slow organic drift (two incommensurate waves), never a jitter
 *   CM.film.type(parent, text, style)       big type, split into lines, words and letters
 *       .rise(t, t0, o)    letters rise out of their own line, masked, overlapping each other
 *       .leave(t, t0, o)   and leave upward, faster than they came
 *       .track(v)          letter spacing in em       .weight(w)  variable weight 100..900
 *       .light(x, o)       a soft key light travels across the letters (x 0..1)
 *   CM.film.fit(el, width, max)             font size so that the text fills `width` px
 *
 * Pure functions of t. Nothing here glows.
 */
(function () {
  'use strict';
  const CM = (window.CM = window.CM || {}), F = (CM.film = {});
  const c01 = v => Math.max(0, Math.min(1, v)), mix = (a, b, e) => a + (b - a) * e;
  F.c01 = c01; F.mix = mix;

  F.spring = function (t, response = 0.6, bounce = 0) {
    if (t <= 0) return 0; const w = 2 * Math.PI / response, z = 1 - bounce;
    if (z >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
    const d = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + (z * w / d) * Math.sin(d * t));
  };
  const SHAPE = {
    linear: v => v,
    move: v => (v < 0.3 ? 0.36 * Math.pow(v / 0.3, 2.3) : 1 - 0.64 * Math.pow(1 - (v - 0.3) / 0.7, 3.01)),   /* speed is continuous where the halves meet */
    inout: v => v * v * v * (v * (v * 6 - 15) + 10),
    out: v => 1 - Math.pow(1 - v, 4.2),
    in: v => Math.pow(v, 3.2),
    soft: v => v * v * (3 - 2 * v),
  };
  F.shape = (v, s = 'move') => (typeof s === 'function' ? s : SHAPE[s] || SHAPE.move)(c01(v));
  F.ramp = (t, t0, t1, s = 'move') => F.shape((t - t0) / Math.max(1e-6, t1 - t0), s);
  F.path = function (t, K) {
    if (t <= K[0][0]) return K[0][1]; const n = K.length; if (t >= K[n - 1][0]) return K[n - 1][1];
    let i = 0; while (t >= K[i + 1][0]) i++; const a = K[i], b = K[i + 1], e = F.shape((t - a[0]) / (b[0] - a[0]), b[2] || 'move');
    return Array.isArray(a[1]) ? a[1].map((v, j) => mix(v, b[1][j], e)) : mix(a[1], b[1], e);
  };
  F.rig = K => ({ at: t => { const o = {}; for (const k in K) { const v = K[k]; if (!Array.isArray(v)) o[k] = v; else if (k === 's') o[k] = Math.exp(F.path(t, v.map(([u, q, s]) => [u, Math.log(q), s]))); else o[k] = F.path(t, v); } return o; } });
  F.drift = (t, seed = 0, amp = 1, speed = 0.12) => amp * (0.62 * Math.sin(2 * Math.PI * speed * t + seed * 1.7) + 0.38 * Math.sin(2 * Math.PI * speed * 1.618 * t + seed * 3.1));

  F.type = function (parent, text, css = {}) {
    const root = document.createElement('div'); Object.assign(root.style, { position: 'absolute', whiteSpace: 'nowrap', lineHeight: '1.04', letterSpacing: '-0.035em', fontWeight: 600, ...css }); parent.appendChild(root);
    const L = text.split('\n').map(line => {
      const m = document.createElement('div'); Object.assign(m.style, { overflow: 'hidden', padding: '0.16em 0.12em 0.22em', margin: '-0.16em -0.12em -0.22em' }); root.appendChild(m);
      const words = line.split(' ').map((w, i, all) => {
        const s = document.createElement('span'); s.style.cssText = 'display:inline-block;white-space:pre'; m.appendChild(s);
        const ch = [...w].map(c => { const e = document.createElement('span'); e.style.cssText = 'display:inline-block;will-change:auto'; e.textContent = c; s.appendChild(e); return e; });
        if (i < all.length - 1) m.appendChild(document.createTextNode(' ')); return { el: s, ch };
      });
      return { el: m, words };
    });
    const letters = L.flatMap((l, li) => l.words.flatMap((w, wi) => w.ch.map((e, ci) => ({ e, li, wi, ci })))); letters.forEach((q, i) => { q.i = i; });
    const perLine = L.map((_, li) => letters.filter(q => q.li === li));
    const T = { el: root, lines: L, letters, _in: null, _out: null };
    const draw = () => { for (const q of letters) { const a = T._in ? T._in(q) : { y: 0, r: 0 }, b = T._out ? T._out(q) : { y: 0, r: 0 }, y = a.y + b.y, r = a.r + b.r; q.e.style.transform = Math.abs(y) < 0.0005 && Math.abs(r) < 0.005 ? 'none' : `translateY(${(y * 100).toFixed(3)}%) rotate(${r.toFixed(3)}deg)`; q.e.style.visibility = y > 1.28 || y < -1.28 ? 'hidden' : 'visible'; } };
    /* o: each (seconds between letters), line (between lines), dur (response of the spring), tilt */
    T.rise = (t, t0, o = {}) => { const each = o.each ?? 0.022, ln = o.line ?? 0.11, du = o.dur ?? 0.75; T._in = q => { const k = perLine[q.li].indexOf(q), s = F.spring(t - t0 - q.li * ln - k * each, du, o.bounce ?? 0.08); return { y: 1.3 * (1 - s), r: (o.tilt ?? 5) * (1 - s) }; }; draw(); return T; };
    T.leave = (t, t0, o = {}) => { const each = o.each ?? 0.010, ln = o.line ?? 0.05, du = o.dur ?? 0.42; T._out = q => { const k = perLine[q.li].indexOf(q), e = F.ramp(t, t0 + q.li * ln + k * each, t0 + q.li * ln + k * each + du, 'in'); return { y: -1.3 * e, r: 0 }; }; draw(); return T; };
    T.track = v => { root.style.letterSpacing = v + 'em'; return T; };
    T.weight = w => { root.style.fontVariationSettings = `"wght" ${w.toFixed(1)}`; return T; };
    T.light = (x, o = {}) => { const a = o.base || 'rgba(255,255,255,0.34)', b = o.lit || '#FFFFFF', w = (o.width ?? 0.22) * 100, c = x * (100 + 2 * w) - w; const bg = `linear-gradient(${o.angle ?? 100}deg, ${a} ${(c - w).toFixed(2)}%, ${b} ${c.toFixed(2)}%, ${o.after || a} ${(c + w).toFixed(2)}%)`;
      const box = root.getBoundingClientRect(), k = box.width / Math.max(1, root.offsetWidth); for (const q of letters) { const r = q.e.getBoundingClientRect(); Object.assign(q.e.style, { backgroundImage: bg, backgroundSize: `${root.offsetWidth}px ${root.offsetHeight}px`, backgroundPosition: `${-(r.left - box.left) / k}px 0`, webkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }); } return T; };
    return T;
  };
  F.fit = function (el, width, max = 1e4) { const s0 = parseFloat(getComputedStyle(el).fontSize), s = Math.min(max, s0 * width / Math.max(1, el.offsetWidth)); el.style.fontSize = s.toFixed(2) + 'px'; return s; };
})();
