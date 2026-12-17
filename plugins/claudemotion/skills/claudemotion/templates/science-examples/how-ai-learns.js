/* Scenes written for this video: "How AI learns" (edit style, 14 chapters, simple to complex).
   Units: 1000 = the shorter side, (0, 0) = center. F.t shot time, F.d chapter length, F.a args, F.seed. */
(function () {
  const SC = CM.science, C = SC.C, { glow, line, ring, dot, pixel, rgba, rand, io, ioq, oute, c01, mix } = SC;
  const tallOf = F => F.hh > F.hw * 1.2;
  const D3 = ['01110', '10001', '00001', '00110', '00001', '00001', '10001', '01110'];   // a "3" in a 5x8 grid

  /* 1 problem: a picture is only numbers */
  SC.scene('pixels', F => {
    const { g, t } = F, cs = 96, W5 = 5, H8 = 8, x0 = -cs * W5 / 2, y0 = -cs * H8 / 2;
    const val = (c, r) => { if (D3[r] && D3[r][c] === '1') return 1; let s = 0; for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (D3[r + dr] && D3[r + dr][c + dc] === '1') s += 0.18; return Math.min(0.6, s); };
    for (let r = 0; r < H8; r++) for (let c = 0; c < W5; c++) {
      const v = val(c, r), i = r * W5 + c, show = c01((t - 0.9 - i * 0.045) / 0.15), x = x0 + c * cs, y = y0 + r * cs;
      g.fillStyle = rgba(C.ink, v * (1 - 0.75 * show)); g.fillRect(x + 4, y + 4, cs - 8, cs - 8);
      g.strokeStyle = rgba(C.ink, 0.18); g.lineWidth = 2; g.strokeRect(x + 4, y + 4, cs - 8, cs - 8);
      if (show > 0) pixel(g, v.toFixed(1), x + cs / 2, y + cs / 2, 26, v > 0.5 ? C.up : C.mut, 'center', show);
    }
  }, { box: () => [620, 900] });

  /* 2 drop: a real neuron fires */
  function tree(R, x, y, ang, len, depth, out) { const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len; out.push([x, y, x2, y2, depth]); if (depth > 0) for (const s of [-1, 1]) tree(R, x2, y2, ang + s * R.range(0.25, 0.6), len * R.range(0.62, 0.78), depth - 1, out); return out; }
  SC.scene('spark', F => {
    const { g, t } = F, R = SC.rng(F.seed || 3), br = tree(R, 0, 60, -Math.PI / 2, 210, 5, []), e = io(t / 0.4);
    for (const [x1, y1, x2, y2, dp] of br) line(g, x1, y1, x2, y2, C.ink, 2 + dp * 1.3, 0.35 + 0.1 * dp, 0.5);
    br.filter(b => b[4] === 0).forEach((b, i) => { const ph = ((t * 1.4 + rand(i, 4)) % 1); if (ph < 0.6) { const u = ph / 0.6; glow(g, mix(b[2], b[0], u), mix(b[3], b[1], u), 34, C.up, 0.9 * e); } });
    const fire = (t * 1.6) % 1, k = Math.exp(-fire * 6);
    glow(g, 0, 60, 200, C.ink, 0.35 + 0.6 * k); ring(g, 0, 60, 52, C.ink, 7, 1, 0.3 + 0.7 * k);
    line(g, 0, 112, 0, 660, C.ink, 6, 0.7, 0.8); for (const s of [-1, 0, 1]) line(g, 0, 660, s * 90, 760, C.ink, 4, 0.6);
    const ap = c01(fire / 0.45); if (ap < 1) glow(g, 0, mix(112, 660, ap), 90, C.up, 1);
  }, { box: () => [900, 1500], spots: () => [[0, 100, 1], [0, -230, 1.6], [0, 620, 1.7]] });

  /* 3 the connection between two neurons */
  SC.scene('synapse', F => {
    const { g, t } = F, e = io(t / 0.4);
    g.strokeStyle = rgba(C.ink, 0.9 * e); g.lineWidth = 6; g.beginPath(); g.moveTo(-60, -520); g.lineTo(-60, -260); g.bezierCurveTo(-60, -60, -320, -120, -320, -40); g.lineTo(320, -40); g.bezierCurveTo(320, -120, 60, -60, 60, -260); g.lineTo(60, -520); g.stroke();
    g.beginPath(); g.moveTo(-360, 140); g.quadraticCurveTo(0, 60, 360, 140); g.stroke();
    for (let i = 0; i < 7; i++) { const x = -230 + i * 76; g.fillStyle = C.pos; g.fillRect(x - 10, 102 + Math.abs(x) * 0.08, 20, 34); }
    for (let i = 0; i < 9; i++) { const x = -200 + (i % 5) * 100 + (i > 4 ? 50 : 0), y = -200 + Math.floor(i / 5) * 70; ring(g, x, y, 24, C.ink, 4, e, 0.15); }
    for (let i = 0; i < 26; i++) { const ph = ((t * 0.9 + rand(i, 2)) % 1), x = mix(-200 + rand(i, 3) * 400, -230 + Math.floor(rand(i, 5) * 7) * 76, ph), y = mix(-40, 100, ph); dot(g, x, y, 7, C.up, e * (1 - ph * 0.4)); glow(g, x, y, 24, C.up, 0.4 * e); }
    pixel(g, 'w = +0.8', 380, 40, 34, C.pos, 'left', e);
  }, { box: () => [1000, 1150], spots: () => [[0, -60, 1], [0, 60, 1.7]] });

  /* 4 the artificial version: inputs, weights, a sum, an activation */
  SC.scene('perceptron', F => {
    const { g, t } = F, tall = tallOf(F), P = (x, y) => (tall ? [y, x] : [x, y]), e = io(t / 0.35), xs = [0.9, 0.2, 0.7], ws = [0.8, -1.2, 0.5];
    const IN = [-1, 0, 1].map(i => P(-420, i * 190)), S = P(-60, 0), A = P(240, 0), O = P(500, 0);
    IN.forEach((p, i) => { line(g, p[0], p[1], S[0], S[1], ws[i] > 0 ? C.pos : C.neg, 2 + Math.abs(ws[i]) * 3, 0.85, 0.8); const ph = ((t * 1.3 - i * 0.12) % 1); if (ph < 0.5) glow(g, mix(p[0], S[0], ph * 2), mix(p[1], S[1], ph * 2), 30, ws[i] > 0 ? C.pos : C.neg, 1);
      ring(g, p[0], p[1], 40, C.ink, 6, e, xs[i]); pixel(g, xs[i].toFixed(1), p[0] + (tall ? 0 : -70), p[1] + (tall ? -70 : 0), 30, C.ink, tall ? 'center' : 'right', e); pixel(g, (ws[i] > 0 ? '+' : '') + ws[i], mix(p[0], S[0], 0.45) + (tall ? 30 : 0), mix(p[1], S[1], 0.45) - (tall ? 0 : 24), 24, ws[i] > 0 ? C.pos : C.neg, 'center', e); });
    line(g, S[0], S[1], A[0], A[1], C.ink, 4, 0.8); line(g, A[0], A[1], O[0], O[1], C.ink, 4, 0.8);
    ring(g, S[0], S[1], 62, C.ink, 7, e, 0); g.font = '700 64px "Geist"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = C.ink; g.fillText('Σ', S[0], S[1] + 2);
    g.strokeStyle = rgba(C.ink, 0.6); g.lineWidth = 3; g.strokeRect(A[0] - 100, A[1] - 80, 200, 160);
    SC.plot(g, x => 1 / (1 + Math.exp(-x)), { x0: -6, x1: 6, y0: 0, y1: 1, w: 160, h: 120, cx: A[0], cy: A[1], prog: c01(t / 0.8), axes: false, lw: 4 });
    ring(g, O[0], O[1], 44, C.ink, 6, e, 0.84 * c01((t - 0.6) / 0.3)); pixel(g, '0.84', O[0] + (tall ? 0 : 70), O[1] + (tall ? 75 : 0), 30, C.up, tall ? 'center' : 'left', c01((t - 0.6) / 0.3));
  }, { box: (a, tall) => (tall ? [760, 1180] : [1180, 760]), spots: (a, tall) => (tall ? [[0, 0, 1], [0, -380, 1.6], [0, 240, 1.7]] : [[0, 0, 1], [-380, 0, 1.6], [240, 0, 1.7]]) });

  /* 5 learning means turning knobs: every weight is a dial */
  SC.scene('dials', F => {
    const { g, t } = F, tall = tallOf(F), cols = tall ? 3 : 4, rows = tall ? 4 : 3, gap = 230, R = SC.rng(F.seed || 5);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = (c - (cols - 1) / 2) * gap, y = (r - (rows - 1) / 2) * gap, i = r * cols + c, a0 = R.range(-2.4, 2.4), a1 = R.range(-2.4, 2.4), hi = i === 5;
      const an = mix(a0, a1, ioq((t - i * 0.05) / 0.9)) + 0.05 * Math.sin(t * 9 + i) * (1 - c01(t / 1.2));
      ring(g, x, y, 70, hi ? C.up : C.ink, 5, 1, 0); for (let k = 0; k <= 10; k++) { const q = -2.4 + k * 0.48; line(g, x + Math.sin(q) * 82, y - Math.cos(q) * 82, x + Math.sin(q) * 92, y - Math.cos(q) * 92, C.mut, 2, 0.8); }
      line(g, x, y, x + Math.sin(an) * 58, y - Math.cos(an) * 58, hi ? C.up : C.ink, 6, 1, 1); dot(g, x, y, 9, C.ink);
      const v = an / 2.4; pixel(g, (v >= 0 ? '+' : '') + v.toFixed(2), x, y + 112, 24, v >= 0 ? C.pos : C.neg, 'center', 1);
    }
  }, { box: (a, tall) => (tall ? [760, 1000] : [1000, 760]), spots: () => [[0, 0, 1], [0, 0, 1.9]] });

  /* 6 a line learns to separate two kinds of points */
  SC.scene('scatter', F => {
    const { g, t } = F, R = SC.rng(F.seed || 6), pts = [...Array(70)].map((_, i) => { const k = i % 2; return [R.range(-1, 1) * 300 + (k ? 160 : -160), R.range(-1, 1) * 300 + (k ? -120 : 120), k]; });
    const an = mix(R.range(0.2, 1.4), Math.atan2(-280, 320), ioq(t / Math.max(0.8, F.d * 0.8))), nx = -Math.sin(an), ny = Math.cos(an);
    line(g, -450, 450, 450, 450, C.mut, 2.5, 0.7); line(g, -450, 450, -450, -450, C.mut, 2.5, 0.7);
    line(g, -Math.cos(an) * 700, -Math.sin(an) * 700, Math.cos(an) * 700, Math.sin(an) * 700, C.up, 5, 1, 1.2);
    for (const [x, y, k] of pts) { const side = x * nx + y * ny > 0 ? 1 : 0, ok = side === k; const col = k ? C.pos : C.neg; if (ok) { dot(g, x, y, 11, col); glow(g, x, y, 36, col, 0.5); } else ring(g, x, y, 12, col, 3, 1, 0); }
  }, { box: () => [1000, 1000], spots: () => [[0, 0, 1], [0, 0, 1.7], [0, 0, 0.95]] });

  /* 7 the loss over time */
  SC.scene('curve', F => {
    const { g, t } = F, R = SC.rng(F.seed || 7), fn = x => 2.3 * Math.exp(-3.2 * x) + 0.06 + 0.05 * Math.sin(x * 40 + R() * 6) * Math.exp(-2 * x);
    const hd = SC.plot(g, fn, { x0: 0, x1: 1, y0: 0, y1: 2.5, w: 760, h: 520, prog: c01(t / Math.max(0.6, F.d * 0.9)), col: C.up });
    pixel(g, 'epoch', 380, 300, 26, C.mut, 'right'); pixel(g, 'loss', -380, -300, 26, C.mut, 'left');
    if (hd) pixel(g, fn(c01(t / Math.max(0.6, F.d * 0.9))).toFixed(2), hd[0] + 30, hd[1] - 40, 34, C.ink, 'left');
  }, { box: () => [900, 760] });

  /* 8 the loss as a landscape; the weights roll downhill */
  const LOSS = (x, y) => 0.55 * (x * x + y * y) - 0.3 * Math.exp(-((x - 0.35) ** 2 + (y + 0.3) ** 2) * 7) + 0.12 * Math.sin(3 * x) * Math.cos(3 * y);
  const GRAD = (x, y, h = 1e-3) => [(LOSS(x + h, y) - LOSS(x - h, y)) / (2 * h), (LOSS(x, y + h) - LOSS(x, y - h)) / (2 * h)];
  SC.scene('valley', F => {
    const { g, t } = F, ry = 0.6 + t * 0.25, rx = 1.0, S = 430, N = 22, P = (x, y) => SC.proj(x * S, -LOSS(x, y) * S * 0.9, y * S, ry, rx, 1800);
    for (let i = 0; i <= N; i++) for (const dir of [0, 1]) { const pts = []; for (let j = 0; j <= N; j++) { const u = -1 + 2 * i / N, v = -1 + 2 * j / N; const p = dir ? P(u, v) : P(v, u); pts.push([p[0], p[1]]); } SC.trail(g, pts, C.ink, 1.6, 0.32); }
    let x = 0.92, y = 0.85; const path = [[x, y]]; for (let k = 0; k < 70; k++) { const [gx, gy] = GRAD(x, y); x -= 0.09 * gx; y -= 0.09 * gy; path.push([x, y]); }
    const m = Math.min(path.length - 1, Math.floor(c01(t / Math.max(0.8, F.d * 0.85)) * (path.length - 1))), tr = path.slice(0, m + 1).map(([u, v]) => { const p = P(u, v); return [p[0], p[1] - 10]; });
    SC.trail(g, tr, C.up, 5, 1); const hd = tr[tr.length - 1]; glow(g, hd[0], hd[1], 90, C.up, 1); dot(g, hd[0], hd[1], 15, C.ink);
  }, { box: () => [1100, 900], spots: () => [[0, 0, 1], [60, 60, 1.6], [0, 40, 0.92]] });

  /* 9 the same landscape seen from above: every point knows its way down */
  SC.scene('flow', F => {
    const { g, t } = F, sc = 520, fn = (x, y) => { const [gx, gy] = GRAD(x / sc, y / sc); return [-gx, -gy]; };
    SC.filings(g, F, fn, { spacing: 30, len: 16, align: io(t / 0.6), seed: F.seed, gain: 1.4, floor: 2.2 });
    for (let i = 0; i < 8; i++) { const an = i / 8 * Math.PI * 2 + 0.3; SC.streamline(g, fn, Math.cos(an) * 640, Math.sin(an) * 640, { n: 140, h: 7, prog: c01(t / 0.9), col: C.up, w: 3.5, alpha: 0.85 }); }
    const m = [0.35 * sc, -0.3 * sc]; glow(g, m[0], m[1], 140, C.up, 0.8); ring(g, m[0], m[1], 22, C.ink, 5, 1, 1);
  }, { spots: () => [[0, 0, 1], [180, -150, 1.7]] });

  /* 10 the error runs backwards through the network */
  SC.scene('backprop', F => {
    const { g, t } = F, tall = tallOf(F), Ls = [3, 5, 5, 2], span = 900, gap = 130, P = (l, i, n) => (tall ? [(i - (n - 1) / 2) * gap, span / 2 - l * span / 3] : [-span / 2 + l * span / 3, (i - (n - 1) / 2) * gap]);
    const N = Ls.map((n, l) => [...Array(n)].map((_, i) => P(l, i, n))), wave = 3 - ((t * 2.2) % 3.6);
    for (let l = 0; l < 3; l++) for (const [i, p] of N[l].entries()) for (const [j, q] of N[l + 1].entries()) {
      const near = c01(1 - Math.abs(wave - l - 0.5) / 0.6), pos = rand(l * 91 + i * 7 + j + (wave < l ? 50 : 0), 3) > 0.5;
      line(g, p[0], p[1], q[0], q[1], near > 0.05 ? C.neg : pos ? C.pos : C.neg, 2.2 + 3 * near, 0.35 + 0.6 * near, near);
    }
    N.forEach((L, l) => L.forEach(([x, y]) => ring(g, x, y, 24, l === 3 ? C.neg : C.ink, 5, 1, c01(1 - Math.abs(wave - l) / 0.5) * 0.8)));
    const o = N[3][0]; pixel(g, 'error', o[0] + (tall ? 0 : 70), o[1] + (tall ? -60 : -50), 28, C.neg, tall ? 'center' : 'left');
  }, { box: (a, tall) => (tall ? [760, 1100] : [1100, 760]), spots: (a, tall) => (tall ? [[0, 0, 1], [0, -300, 1.6], [0, 200, 1.6]] : [[0, 0, 1], [300, 0, 1.6], [-200, 0, 1.6]]) });

  /* 11 again and again: a tunnel of epochs */
  SC.scene('tunnel', F => {
    const { g, t } = F, gap = 260, n = 9;
    for (let i = n; i >= 0; i--) { const z = ((i * gap - t * 900) % (n * gap) + n * gap) % (n * gap) + 120, k = 900 / z, a = c01(1.4 - z / (n * gap)), ep = Math.floor((t * 900 + (n * gap - z)) / gap) * 3 + 1;
      g.save(); g.setLineDash([14 * k, 10 * k]); g.strokeStyle = rgba(C.ink, a * 0.8); g.lineWidth = Math.max(1.5, 5 * k); g.beginPath(); g.arc(0, 0, 330 * k, 0, 7); g.stroke(); g.restore();
      if (k > 0.45) pixel(g, `epoch ${ep}  loss ${(2.3 * Math.exp(-ep / 40) + 0.04).toFixed(2)}`, 0, -330 * k - 30 * k, Math.max(14, 30 * k), ep % 2 ? C.up : C.ink, 'center', a); }
    glow(g, 0, 0, 260, C.ink, 0.25);
  }, { spots: () => [[0, 0, 1], [0, 0, 1.5]] });

  /* 12 attention: every word looks at every other word */
  SC.scene('attention', F => {
    const { g, t } = F, W = ['how', 'does', 'a', 'machine', 'learn', 'to', 'see', '?'], n = W.length, R = 380, q = Math.floor(t / 0.45) % n, P = i => [Math.cos(i / n * Math.PI * 2 - Math.PI / 2) * R, Math.sin(i / n * Math.PI * 2 - Math.PI / 2) * R];
    for (let j = 0; j < n; j++) { if (j === q) continue; const w = rand(q * 13 + j + F.seed, 5) ** 2, a = P(q), b = P(j), e = io((t % 0.45) / 0.25);
      g.strokeStyle = rgba(C.pos, (0.2 + 0.8 * w) * e); g.lineWidth = 2 + 10 * w; g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(0, 0, b[0], b[1]); g.stroke(); }
    W.forEach((s, i) => { const [x, y] = P(i); pixel(g, s, x * 1.25, y * 1.18, 34, i === q ? C.up : C.ink, 'center'); ring(g, x, y, 16, i === q ? C.up : C.ink, 4, 1, i === q ? 1 : 0.2); });
  }, { box: () => [1150, 1100], spots: () => [[0, 0, 1], [0, 0, 1.25]] });

  /* 13 billions of weights: a galaxy of plus and minus */
  SC.scene('weights', F => {
    const { g, t } = F, N = 1500;
    for (let i = 0; i < N; i++) { const arm = i % 3, r = 30 + 700 * Math.pow(rand(i, 1), 0.7), an = arm * 2.094 + Math.log(r) * 1.6 + t * (0.9 - r / 1200) + (rand(i, 2) - 0.5) * 0.5, x = Math.cos(an) * r, y = Math.sin(an) * r * 0.62;
      dot(g, x, y, 2 + 3 * rand(i, 3), rand(i, 4) > 0.5 ? C.pos : C.neg, 0.35 + 0.6 * rand(i, 5)); }
    glow(g, 0, 0, 300, C.ink, 0.7); glow(g, 0, 0, 120, C.up, 0.8);
  }, { spots: () => [[0, 0, 1], [0, 0, 1.6]] });

  /* 14 the answer: the network reads the 3 */
  SC.scene('answer', F => {
    const { g, t } = F, tall = tallOf(F), probs = [0.01, 0.02, 0.04, 0.97, 0.01, 0.06, 0.01, 0.08, 0.05, 0.03], ox = tall ? 0 : -430, oy = tall ? -420 : 0, cs = 34;
    D3.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === '1') { g.fillStyle = C.ink; g.fillRect(ox - 85 + c * cs, oy - 136 + r * cs, cs - 4, cs - 4); } }));
    const bx = tall ? -330 : -170, by = tall ? 420 : 250, bw = 62;
    probs.forEach((p, i) => { const h = 480 * p * ioq((t - 0.1 - i * 0.03) / 0.5), x = bx + i * (bw + 12), hi = i === 3; g.fillStyle = rgba(hi ? C.up : C.ink, hi ? 1 : 0.55); g.fillRect(x, by - h, bw, h); if (hi) glow(g, x + bw / 2, by - h, 120, C.up, 0.8);
      pixel(g, String(i), x + bw / 2, by + 32, 26, hi ? C.up : C.mut); });
    pixel(g, '0.97', bx + 3 * (bw + 12) + bw / 2, by - 480 * 0.97 * ioq((t - 0.19) / 0.5) - 34, 32, C.up, 'center', c01((t - 0.5) / 0.2));
  }, { box: (a, tall) => (tall ? [820, 1100] : [1200, 700]), spots: (a, tall) => (tall ? [[0, 0, 1], [0, 140, 1.2]] : [[0, 0, 1], [80, 0, 1.2]]) });
})();
