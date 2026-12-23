/* Claudemotion swarm kit: one population of dots (1,000 to 1,000,000) that forms every picture of a film. Pure 2D.
 * The motion runs on the graphics card, so the number of dots costs almost nothing.
 *
 *   const S = CM.gpu.stage(1080, 1920), sw = CM.swarm(S, 100000, { seed: 7 });
 *   sw.add('word', sw.fill(g => { g.font = '800 420px Geist'; g.textAlign = 'center'; g.fillText('Hi', 540, 1000); }), { color: [0.05, 0.06, 0.05] });
 *   sw.add('ring', (i, n, r) => ({ x, y, d, color, l, a }));       a function per dot: place, size, color (optional)
 *   sw.ready();                                                    pairs the pictures: every dot takes a short way
 *   window.seek = t => S.film(t, (t, dst) => { S.bind(dst, [0.95, 0.94, 0.92, 1]); sw.draw(t, dst, PLAN, { cam: [0, 0, 1, 0] }); });
 *   const PLAN = [{ to: 'word', t: 0 }, { to: 'ring', t: 2.4, dur: 0.9, spread: 0.5, how: 'burst', from: [540, 960] }];
 *
 * how: 'sweep' (a front runs over the picture, `dir` in degrees), 'burst' (outward from `from`), 'swirl' (around
 *      `from`), 'rain' (each dot in its own time). `spread` = seconds between the first and the last dot.
 * Everything that lives between the changes is GLSL in `live`: it may move p, change d (size), c (color) and al:
 *   CM.swarm(S, n, { live: 'p.y += 6.*sin(t*2.+p.x*.01); d *= 1.+.3*sin(t*3.+r.x*6.28);' })
 *   available: p, d, c, al, t (film seconds), r (four random numbers of the dot), e (0..1 in the change), k0..k3 (your uniforms, vec4)
 * Dots in fast motion become streaks by themselves. Nothing here glows.
 */
(function () {
  'use strict';
  const CM = (window.CM = window.CM || {});
  const rng = s => { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const HOW = { sweep: 0, burst: 1, swirl: 2, rain: 3 };
  /* place on a Hilbert curve: neighbours in the plane are neighbours in the list */
  function hilbert(x, y) { let d = 0; for (let s = 512; s > 0; s >>= 1) { const rx = (x & s) > 0 ? 1 : 0, ry = (y & s) > 0 ? 1 : 0; d += s * s * ((3 * rx) ^ ry); if (!ry) { if (rx) { x = 1023 - x; y = 1023 - y; } const q = x; x = y; y = q; } } return d; }

  CM.swarm = function (S, N, o = {}) {
    const { gl, W, H, D } = S, R = rng(o.seed || 1), L = {}, order = [];
    const sw = { N, layouts: L, rnd: new Float32Array(N * 4) }; for (let i = 0; i < N * 4; i++) sw.rnd[i] = R();

    /* exactly n points spread evenly in what draw(g) paints; also takes an image or canvas */
    sw.fill = (draw, q = {}) => {
      const n = q.n || N, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); if (typeof draw === 'function') draw(g); else g.drawImage(draw, 0, 0, W, H);
      const px = g.getImageData(0, 0, W, H).data, on = (x, y) => px[((y | 0) * W + (x | 0)) * 4 + 3] > 127; let area = 0; for (let i = 3; i < px.length; i += 4) area += px[i] > 127; if (!area) throw Error('swarm.fill: the picture is empty (is the font loaded?)');
      const lat = p => { const a = []; for (let y = p / 2, k = 0; y < H; y += p * 0.866, k++) for (let x = p / 2 + (k % 2) * p / 2; x < W; x += p) if (on(x, y)) a.push([x, y]); return a; };
      let p = Math.sqrt(area / n / 0.866), a = lat(p); while (a.length < n) { p *= 0.994; a = lat(p); }
      const r = rng((o.seed || 1) + 99); while (a.length > n) { const k = (r() * a.length) | 0; a[k] = a[a.length - 1]; a.pop(); }
      const j = p * (q.jitter ?? 0.35), out = a.map(([x, y]) => { const i = ((y | 0) * W + (x | 0)) * 4; return { x: x + (r() - 0.5) * j, y: y + (r() - 0.5) * j, d: p * (q.size ?? 1.35), color: q.keep ? [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255] : undefined }; }); out.pitch = p; return out;
    };
    sw.add = (name, src, q = {}) => {
      const A = { p: new Float32Array(N * 5), c: new Uint8Array(N * 4) }, base = q.color || o.color || [0, 0, 0], f = typeof src === 'function' ? src : i => src[i];
      for (let i = 0; i < N; i++) { const v = f(i, N, sw.rnd.subarray(i * 4, i * 4 + 4)), k = v.color || base; A.p.set([v.x, v.y, v.d ?? 3, v.l ?? 0, v.a ?? 0], i * 5); A.c.set([k[0] * 255, k[1] * 255, k[2] * 255, (v.al ?? 1) * 255], i * 4); }
      A.fixed = !!q.fixed; L[name] = A; order.push(name); return sw;
    };
    /* sliced transport brings the old picture over the new one, then both are read along one curve */
    const pair = (A, B) => {
      const n = N, X = new Float32Array(n), Y = new Float32Array(n), id = new Uint32Array(n), jd = new Uint32Array(n), ka = new Float64Array(n), kb = new Float64Array(n), r = rng(5);
      for (let i = 0; i < n; i++) { X[i] = A.p[i * 5]; Y[i] = A.p[i * 5 + 1]; }
      const sort = (K, I) => { for (let i = 0; i < n; i++) I[i] = i; I.sort((a, b) => K[a] - K[b]); };
      const rounds = n > 300000 ? 6 : n > 60000 ? 12 : 30;
      for (let q = 0; q < rounds; q++) { const th = r() * Math.PI, c = Math.cos(th), s = Math.sin(th); for (let i = 0; i < n; i++) { ka[i] = X[i] * c + Y[i] * s; kb[i] = B.p[i * 5] * c + B.p[i * 5 + 1] * s; } sort(ka, id); sort(kb, jd); for (let i = 0; i < n; i++) { const m = (kb[jd[i]] - ka[id[i]]) * 0.9; X[id[i]] += m * c; Y[id[i]] += m * s; } }
      const key = (x, y) => hilbert(Math.max(0, Math.min(1023, (x / W * 0.8 + 0.1) * 1023)) | 0, Math.max(0, Math.min(1023, (y / H * 0.8 + 0.1) * 1023)) | 0);
      for (let i = 0; i < n; i++) { ka[i] = key(X[i], Y[i]); kb[i] = key(B.p[i * 5], B.p[i * 5 + 1]); } sort(ka, id); sort(kb, jd);
      const P = new Float32Array(n * 5), C = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const a = id[i], b = jd[i]; P.set(B.p.subarray(b * 5, b * 5 + 5), a * 5); C.set(B.c.subarray(b * 4, b * 4 + 4), a * 4); } B.p = P; B.c = C;
    };
    const buf = (d, k = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, k); return b; };
    let pr, vao, quad, rb;
    sw.ready = () => {
      order.forEach((n, i) => { if (i && !L[n].fixed) pair(L[order[i - 1]], L[n]); }); order.forEach(n => { L[n].bp = buf(L[n].p); L[n].bc = buf(L[n].c); });
      quad = buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); rb = buf(sw.rnd); vao = gl.createVertexArray();
      pr = S.prog(`#version 300 es
in vec2 q; in vec3 a0, b0; in vec2 a1, b1; in vec4 ca, cb, r;
uniform float t, u, dur, spread, how, dir, D; uniform vec2 v, from; uniform vec4 cam, k0, k1, k2, k3;
out vec2 w; out vec2 z; out vec4 col;
float ez(float x){ x=clamp(x,0.,1.); return x*x*x*(x*(x*6.-15.)+10.); }
float eo(float x){ x=clamp(x,0.,1.); return 1.-pow(1.-x,3.4); }
float when(vec2 p){ float m=max(v.x,v.y); if(how<.5){ vec2 n=vec2(cos(dir),sin(dir)); float h=.5*(abs(n.x)*v.x+abs(n.y)*v.y); return clamp((dot(p-v*.5,n)+h)/(2.*h),0.,1.)*.75+.25*r.x; } if(how<1.5) return clamp(length(p-from)/m,0.,1.)*.7+.3*r.x; if(how<2.5) return clamp(length(p-from)/m,0.,1.)*.5+.5*r.x; return r.x; }
vec2 way(float x, out float e){ vec2 A=a0.xy, B=b0.xy, g=B-A; e=(how>.5&&how<1.5)?eo(x):ez(x); float s=4.*e*(1.-e); vec2 n=vec2(-g.y,g.x);
  float bend=(r.y-.5)*.26; if(how>1.5&&how<2.5) bend+=.34; vec2 p=mix(A,B,e)+n*bend*s*.6; if(how>.5&&how<1.5){ vec2 f=A-from; p+=f/(length(f)+1.)*s*110.*r.z; } return p; }
void main(){
  float e, e2, x=dur>0.?(u-when(a0.xy)*spread)/dur:1.; vec2 p=way(x,e), p2=way(x+.02,e2); vec2 vel=(p2-p)/.02/max(dur,.001);
  float d=mix(a0.z,b0.z,e), ln=mix(a1.x,b1.x,e), an=mix(a1.y,b1.y,e); vec4 cc=mix(ca,cb,e); vec3 c=cc.rgb; float al=cc.a;
  { ${o.live || ''} }
  float sp=length(vel)*.010; if(e>0.&&e<1.&&sp>d*.5){ ln=max(ln,sp); an=atan(vel.y,vel.x); }
  vec2 m=v*.5; p-=m+cam.xy; float cs=cos(cam.w), sn=sin(cam.w); p=vec2(p.x*cs-p.y*sn,p.x*sn+p.y*cs)*cam.z+m; d*=cam.z; ln*=cam.z; an+=cam.w;
  float R=max(d,1./D)*.5, hl=max(ln-d,0.)*.5; float thin=min(d*D,1.); col=vec4(c,al*thin*thin); vec2 s=vec2(hl+R+1./D,R+1./D); w=q*s; z=vec2(hl,R);
  cs=cos(an); sn=sin(an); vec2 o=p+vec2(w.x*cs-w.y*sn,w.x*sn+w.y*cs); gl_Position=vec4(o.x/v.x*2.-1.,1.-o.y/v.y*2.,0.,1.); }`, `#version 300 es
precision highp float; uniform float D; in vec2 w; in vec2 z; in vec4 col; out vec4 o;
void main(){ float d=length(vec2(max(abs(w.x)-z.x,0.),w.y))-z.y; float a=clamp(.5-d*D,0.,1.)*col.a; if(a<.002) discard; o=vec4(col.rgb,a); }`.replace('uniform float D', 'uniform highp float D'), { q: 0, a0: 1, a1: 2, b0: 3, b1: 4, ca: 5, cb: 6, r: 7 });
      return sw;
    };
    const attr = (b, l, n, ty, norm, st, off, div) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, ty, norm, st, off); gl.vertexAttribDivisor(l, div); };
    /* PLAN: [{ to, t, dur, spread, how, dir, from }] in order of time. count = how many dots are drawn */
    sw.draw = (t, dst, PLAN, q = {}) => {
      let k = 0; while (k + 1 < PLAN.length && t >= PLAN[k + 1].t) k++; const s = PLAN[k], B = L[s.to], A = k ? L[PLAN[k - 1].to] : B; if (!A || !B) throw Error('swarm: unknown picture ' + s.to);
      S.bind(dst); gl.useProgram(pr.p); gl.bindVertexArray(vao); attr(quad, 0, 2, gl.FLOAT, false, 0, 0, 0);
      [[A, 1, 2, 5], [B, 3, 4, 6]].forEach(([X, a, b, c]) => { attr(X.bp, a, 3, gl.FLOAT, false, 20, 0, 1); attr(X.bp, b, 2, gl.FLOAT, false, 20, 12, 1); attr(X.bc, c, 4, gl.UNSIGNED_BYTE, true, 0, 0, 1); }); attr(rb, 7, 4, gl.FLOAT, false, 0, 0, 1);
      S.set(pr, { t, u: t - s.t, dur: k ? s.dur ?? 0.9 : 0, spread: s.spread ?? 0.4, how: HOW[s.how || 'sweep'], dir: (s.dir ?? 90) * Math.PI / 180, D, v: [W, H], from: s.from || [W / 2, H / 2], cam: q.cam || [0, 0, 1, 0], k0: q.k0 || [0, 0, 0, 0], k1: q.k1 || [0, 0, 0, 0], k2: q.k2 || [0, 0, 0, 0], k3: q.k3 || [0, 0, 0, 0] });
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(N, q.count ?? N)); gl.disable(gl.BLEND); gl.bindVertexArray(null);
    };
    return sw;
  };
})();
