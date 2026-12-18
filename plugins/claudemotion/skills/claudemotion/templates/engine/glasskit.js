/* Claudemotion glass kit: real refracting glass in WebGL2 (the Liquid Glass look).
 *
 * Each piece of glass is a distance field: it bends what lies behind it at its rim, splits the
 * colors a little, carries two light edges and a soft shadow, and pieces of the same group flow
 * into each other like drops. No CSS blur, no glow.
 *
 *   const G = CM.glass.stage(canvas, { palette: 'clear' });      clear | dark | light
 *   G.draw({
 *     phase: t * 0.25,            motion of the backdrop in radians (loops: 2 * PI * t / T)
 *     wall: 1,                    strength of the built-in silk backdrop (0: black)
 *     cam: { x, y, s, rot },      moves the backdrop only (parallax), in px of the frame
 *     content: canvas2d,          a frame-sized 2D canvas lying BEHIND the glass: the glass bends it
 *     content2: canvas2d,         a second world: glass with world: 1 shows this one instead (a lens into what comes next)
 *     light: -2.2,                direction of the key light (radians, screen space)
 *     shapes: [{ x, y, w, h, r,   center, size and corner radius in px of the frame
 *       rot, group, merge,        shapes with the same group melt together within `merge` px
 *       bevel, refract, mag,      rim width, bending strength (1 = glass), magnification of the middle
 *       blur, tint, tintA, sat,   frosting in px, color and its strength, vibrancy
 *       shadow, spec, disp, opacity, layer, world }]   layer 1 lies on layer 0 and bends it too
 *   });
 *
 * Text inside the glass goes on top as HTML or on a second canvas; text that the glass should
 * bend goes into `content`. Everything is a pure function of its arguments.
 */
(function () {
  'use strict';
  const CM = (window.CM = window.CM || {});
  const GL = (CM.glass = {});
  const MAX = 24;

  GL.palettes = {
    /* silk: from the far sheet to the near one; each entry [edge color, depth color] */
    clear: { base: ['#1B2CC1', '#0A0F4A'], silk: [['#4F7BFF', '#1B2CC1'], ['#8C5BFF', '#3A1FB8'], ['#FF5FA2', '#8F2BD8'], ['#FF8A4C', '#E0336E'], ['#FFC46B', '#F0563A'], ['#57C8FF', '#2B62F0']], shade: 0.42, rim: 0.16, ink: '#FFFFFF' },
    dark: { base: ['#0B0C10', '#020203'], silk: [['#1B1E27', '#08090C'], ['#15171E', '#050608'], ['#262B3A', '#0A0B10'], ['#1A1C23', '#060709'], ['#2E2A33', '#0B0A0D'], ['#14161C', '#040506']], shade: 0.7, rim: 0.11, ink: '#FFFFFF' },
    light: { base: ['#FFFFFF', '#E6EAF1'], silk: [['#FFFFFF', '#DCE3EE'], ['#F6F8FC', '#D3DCEA'], ['#FFFFFF', '#E7E3EE'], ['#FDFBFA', '#E9DFDC'], ['#FFFFFF', '#DDE7EE'], ['#F9FAFD', '#D6DEEB']], shade: 0.16, rim: 0.05, ink: '#0B0C0F' },
  };

  const VS = `#version 300 es
  in vec2 p; out vec2 uv; void main(){ uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
  const HEAD = `#version 300 es
  precision highp float; in vec2 uv; out vec4 o; uniform vec2 R;
  vec3 lin(vec3 c){ return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
  vec3 enc(vec3 c){ c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
  float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`;

  /* backdrop: sheets of silk, each lit along its edge and throwing a soft shadow on the one behind */
  const WALL = HEAD + `
  uniform vec3 B0, B1, S[12]; uniform float PH, SH, RIM, WK, HASC; uniform vec4 CAM; uniform sampler2D C;
  vec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c) * p; }
  void main(){
    vec2 px = vec2(uv.x, 1. - uv.y) * R, q0 = (px - .5 * R - CAM.xy) / CAM.z; q0 = rot(q0, CAM.w);
    float u = min(R.x, R.y); vec2 p = q0 / u;
    float span = R.y / u;
    vec3 col = mix(lin(B0), lin(B1), smoothstep(-.6 * span, .7 * span, p.y + .25 * p.x));
    for (int i = 0; i < 6; i++) {
      float f = float(i), a = -.42 + .16 * sin(f * 2.1 + .4); vec2 q = rot(p, a);
      float k1 = mod(f, 2.) < .5 ? 1. : -1.;
      float w = .19 * sin(q.x * 1.45 + f * 1.9 + PH * k1) + .075 * sin(q.x * 3.1 - f * 2.4 - PH * k1) + .03 * sin(q.x * 5.3 + f * 4.1 + PH * 2.);
      float dw = .2755 * cos(q.x * 1.45 + f * 1.9 + PH * k1) + .2325 * cos(q.x * 3.1 - f * 2.4 - PH * k1) + .159 * cos(q.x * 5.3 + f * 4.1 + PH * 2.);
      float y = (mix(-.56, .58, f / 5.) * span + w) - q.y;              /* > 0: above the sheet */
      y /= sqrt(1. + dw * dw);
      float e = smoothstep(1.2 / (u * CAM.z), -1.2 / (u * CAM.z), y);
      col *= 1. - SH * (1. - e) * exp(-max(y, 0.) * 7.5);
      float dep = -y, bend = .5 + .5 * sin(q.x * 2.2 + f * 1.3 + dep * 3.2 + PH * k1);
      vec3 c = mix(lin(S[i * 2]), lin(S[i * 2 + 1]), smoothstep(-.02, .62, dep + .22 * bend - .1));
      c *= .86 + .3 * smoothstep(-.6, .7, -dw) + .14 * bend * exp(-dep * 2.2);
      c += lin(S[i * 2]) * RIM * 3. * exp(-dep * 34.);
      col = mix(col, c, e);
    }
    col *= WK;
    if (HASC > .5) { vec4 t = texture(C, vec2(uv.x, 1. - uv.y)); vec3 tc = t.a > 0. ? lin(t.rgb / t.a) : vec3(0.); col = mix(col, tc, t.a); }
    o = vec4(col, 1.);
  }`;

  const GLASS = HEAD + `
  uniform sampler2D T, T2; uniform int N; uniform vec4 A[${MAX}], B[${MAX}], K[${MAX}], D[${MAX}], E[${MAX}], F[${MAX}]; float WD; uniform float DPR, LA; uniform vec4 INK;
  float box(vec2 p, vec2 b, float r, float a){
    float c = cos(a), s = sin(a); p = mat2(c, -s, s, c) * p; float m = min(b.x, b.y); r = min(r, m);
    vec2 q = abs(p) - b + r, z = max(q, 0.); float n = mix(2.9, 2., smoothstep(.62, .98, r / m));   /* continuous corners, round ends */
    return min(max(q.x, q.y), 0.) + pow(pow(z.x, n) + pow(z.y, n) + 1e-9, 1. / n) - r;
  }
  float smin(float a, float b, float k){ if (k < .5) return min(a, b); float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * h * k / 6.; }
  float grp(vec2 p, int i0, int i1){ float d = 1e6; for (int i = i0; i < i1; i++) if (E[i].w > .001) d = smin(d, box(p - A[i].xy, A[i].zw, B[i].x, B[i].y), B[i].z); return d; }
  vec3 tap(vec2 px, float bl){
    vec2 q = clamp(px / R, vec2(.0015), vec2(.9985)); q.y = 1. - q.y;
    if (bl < .6) return WD > .5 ? texture(T2, q).rgb : texture(T, q).rgb;
    float lod = max(0., log2(bl * DPR * .55)); vec3 c = vec3(0.); float ws = 0.;
    for (int i = 0; i < 12; i++) { float f = float(i) + .5, r = sqrt(f / 12.), a = f * 2.39996; vec2 of = vec2(cos(a), sin(a)) * r * bl / R; float w = exp(-1.6 * r * r); c += (WD > .5 ? textureLod(T2, clamp(q + of, .0, 1.), lod).rgb : textureLod(T, clamp(q + of, .0, 1.), lod).rgb) * w; ws += w; }
    return c / ws;
  }
  void main(){
    vec2 p = vec2(uv.x, 1. - uv.y) * R; vec3 col = texture(T, uv).rgb; vec2 L = vec2(cos(LA), sin(LA));
    int i = 0;
    for (int guard = 0; guard < ${MAX}; guard++) {
      if (i >= N) break; int j = i + 1; while (j < N && B[j].w == B[i].w) j++;
      float d = grp(p, i, j);
      if (d < 150.) {
        /* properties: the nearest piece counts most, so colors flow where pieces merge */
        vec4 k = vec4(0.), t = vec4(0.), e = vec4(0.); float bv = 0., ws = 0.; vec2 ct = vec2(0.); WD = F[i].x;
        for (int m = i; m < j; m++) { float dm = box(p - A[m].xy, A[m].zw, B[m].x, B[m].y), w = exp(-clamp(dm, -60., 400.) / max(14., B[m].z * .4)) * step(.001, E[m].w); k += K[m] * w; t += D[m] * w; e += E[m] * w; ct += A[m].xy * w; bv += min(K[m].x, min(A[m].z, A[m].w) * .98) * w; ws += w; }
        if (ws > 0.) { k /= ws; t /= ws; e /= ws; ct /= ws; bv = max(1., bv / ws); } else { i = j; continue; }
        float op = e.w;
        /* shadow: a tight contact edge and a wide soft one, below the glass */
        float ds = grp(p - vec2(0., 10. + bv * .3), i, j); float sh = e.x * (.55 * exp(-max(ds, 0.) / 26.) + .45 * exp(-max(d, 0.) / 7.)) * smoothstep(-1., 1.5, d);
        col *= 1. - sh * op;
        float aa = .75 / DPR, in_ = smoothstep(aa, -aa, d);
        if (in_ > 0.) {
          float ep = .9; vec2 n = vec2(grp(p + vec2(ep, 0.), i, j) - grp(p - vec2(ep, 0.), i, j), grp(p + vec2(0., ep), i, j) - grp(p - vec2(0., ep), i, j)); n /= max(length(n), 1e-5);
          float x = clamp(-d / bv, 0., 1.), ix = 1. - x, ix3 = ix * ix * ix;
          float h = pow(max(1. - ix3 * ix, 1e-4), .25), sl = min(ix3 / max(h * h * h, .02), 7.);       /* convex squircle rim */
          float ti = atan(sl), tt = asin(sin(ti) / 1.5), dis = tan(ti - tt) * (h * bv + bv * .35) * k.y;
          vec2 q = ct + (p - ct) * (1. - k.z); vec2 of = -n * dis; float bl = k.w;
          vec3 c; if (e.z > .001 && bl < .6) {                       /* clear glass: a smooth spectrum along the bend */
            vec3 cs = vec3(0.), wt = vec3(0.);
            for (int m = 0; m < 9; m++) { float f = float(m) / 8.; vec3 w = vec3(exp(-12. * (f - .12) * (f - .12)), exp(-12. * (f - .5) * (f - .5)), exp(-12. * (f - .88) * (f - .88))); cs += tap(q + of * (1. + e.z * (f * 2. - 1.)), 0.) * w; wt += w; }
            c = cs / wt;
          } else c = e.z > .001 ? vec3(tap(q + of * (1. - e.z), bl).r, tap(q + of, bl).g, tap(q + of * (1. + e.z), bl).b) : tap(q + of, bl);
          float lu = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(lu), c, 1.25), 0.);
          c = mix(c, t.rgb, t.a);
          /* light: two opposite edges of the key light, a soft bounce on the inside, a sheen from above */
          float nl = dot(n, L), rim = smoothstep(-2.4, -.7, d) * (1. - smoothstep(-.7, .6, d)), face = pow(abs(nl), 2.2);
          c += e.y * rim * (.10 + (nl > 0. ? 1.15 : .7) * face);
          c += e.y * .30 * pow(max(nl, 0.), 2.) * exp(d / (bv * .30)) * (1. - x);
          c += e.y * .10 * pow(max(-nl, 0.), 3.) * exp(d / (bv * .45));
          c *= 1. - .10 * ix3 * (1. - max(nl, 0.));
          col = mix(col, c, in_ * op);
        }
      }
      i = j;
    }
    o = vec4(col, 1.);
  }`;

  const OUT = HEAD + `uniform sampler2D T; uniform float SEED, EXPO; void main(){ vec3 c = enc(texture(T, uv).rgb * EXPO); float n = h12(gl_FragCoord.xy + SEED) + h12(gl_FragCoord.xy + SEED + 71.) - 1.; o = vec4(c + n / 255., 1.); }`;

  const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
  const toLin = c => c.map(v => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  const DEF = { r: 40, rot: 0, group: 0, merge: 0, bevel: 34, refract: 1, mag: 0, blur: 0, tint: '#FFFFFF', tintA: 0.05, shadow: 0.34, spec: 1, disp: 0.07, opacity: 1, layer: 0 };
  GL.defaults = DEF;

  GL.stage = function (canvas, o = {}) {
    const W = o.w || CM.W || canvas.clientWidth, H = o.h || CM.H || canvas.clientHeight, dpr = o.dpr || window.devicePixelRatio || 1;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('Liquid Glass needs WebGL2: render with --gl gpu');
    gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float');
    const prog = fs => {
      const p = gl.createProgram();
      for (const [t, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('glasskit: ' + gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
      gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('glasskit: ' + gl.getProgramInfoLog(p));
      const loc = {}; return { p, u: n => (n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(p, n))) };
    };
    const pw = prog(WALL), pg = prog(GLASS), po = prog(OUT);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const levels = Math.floor(Math.log2(Math.max(canvas.width, canvas.height))) + 1;
    const target = () => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA16F, canvas.width, canvas.height);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f };
    };
    const tg = [target(), target(), target()], ct = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, ct); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const go = (pr, fb) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, canvas.width, canvas.height); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const S = { canvas, gl, W, H, dpr, palette: typeof o.palette === 'object' ? o.palette : GL.palettes[o.palette] || GL.palettes.clear };

    S.draw = function (q = {}) {
      const pal = typeof q.palette === 'object' ? q.palette : GL.palettes[q.palette] || S.palette, cam = { x: 0, y: 0, s: 1, rot: 0, ...q.cam };
      /* 1: backdrop and content */
      gl.useProgram(pw.p); gl.uniform2f(pw.u('R'), W, H); gl.uniform3fv(pw.u('B0'), rgb(pal.base[0])); gl.uniform3fv(pw.u('B1'), rgb(pal.base[1]));
      gl.uniform3fv(pw.u('S'), new Float32Array(pal.silk.flatMap(([a, b]) => [...rgb(a), ...rgb(b)])));
      gl.uniform1f(pw.u('PH'), q.phase || 0); gl.uniform1f(pw.u('SH'), pal.shade); gl.uniform1f(pw.u('RIM'), pal.rim); gl.uniform1f(pw.u('WK'), q.wall ?? 1); gl.uniform4f(pw.u('CAM'), cam.x, cam.y, cam.s, cam.rot);
      gl.uniform1f(pw.u('HASC'), q.content ? 1 : 0); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(pw.u('C'), 0); gl.bindTexture(gl.TEXTURE_2D, ct);
      gl.uniform1f(pw.u('WK'), q.wall ?? 1);
      if (q.content) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, q.content); }
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      go(pw, tg[0].f); let cur = 0;
      /* the second world, for glass with world: 1 */
      const two = q.content2 && (q.shapes || []).some(s => s.world);
      if (two) { gl.uniform1f(pw.u('HASC'), 1); gl.uniform1f(pw.u('WK'), q.wall2 ?? 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, q.content2); go(pw, tg[2].f); gl.bindTexture(gl.TEXTURE_2D, tg[2].t); gl.generateMipmap(gl.TEXTURE_2D); }
      /* 2: the glass, layer by layer */
      const deep = { ...DEF, tintA: pal.ink === '#FFFFFF' && pal.base[1] === '#020203' ? 0.014 : DEF.tintA };
      const sh = (q.shapes || []).map(s => ({ ...deep, ...s })).filter(s => s.opacity > 0.001 && s.w > 0.5 && s.h > 0.5);
      const la = q.light ?? -2.2;
      for (const ly of [...new Set(sh.map(s => s.layer))].sort((a, b) => a - b)) {
        const L = sh.filter(s => s.layer === ly).sort((a, b) => a.group - b.group).slice(0, MAX), n = L.length;
        const a = new Float32Array(MAX * 4), b = new Float32Array(MAX * 4), k = new Float32Array(MAX * 4), d = new Float32Array(MAX * 4), e = new Float32Array(MAX * 4), w = new Float32Array(MAX * 4);
        L.forEach((s, i) => { a.set([s.x, s.y, s.w / 2, s.h / 2], i * 4); b.set([s.r, -s.rot, s.merge, s.group], i * 4); k.set([s.bevel, s.refract, s.mag, s.blur], i * 4); d.set([...toLin(typeof s.tint === 'string' ? rgb(s.tint) : s.tint), s.tintA], i * 4); e.set([s.shadow, s.spec, s.disp, Math.min(1, s.opacity)], i * 4); w.set([s.world ? 1 : 0, 0, 0, 0], i * 4); });
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, two ? tg[2].t : tg[cur].t); gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tg[cur].t); gl.generateMipmap(gl.TEXTURE_2D);
        gl.useProgram(pg.p); gl.uniform1i(pg.u('T2'), 1); gl.uniform4fv(pg.u('F'), w); gl.uniform2f(pg.u('R'), W, H); gl.uniform1i(pg.u('T'), 0); gl.uniform1i(pg.u('N'), n); gl.uniform1f(pg.u('DPR'), dpr); gl.uniform1f(pg.u('LA'), la);
        gl.uniform4fv(pg.u('A'), a); gl.uniform4fv(pg.u('B'), b); gl.uniform4fv(pg.u('K'), k); gl.uniform4fv(pg.u('D'), d); gl.uniform4fv(pg.u('E'), e);
        go(pg, tg[1 - cur].f); cur = 1 - cur;
      }
      /* 3: to the screen, with a trace of noise against banding */
      gl.bindTexture(gl.TEXTURE_2D, tg[cur].t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.useProgram(po.p); gl.uniform1i(po.u('T'), 0); gl.uniform1f(po.u('SEED'), 3.7); gl.uniform1f(po.u('EXPO'), q.exposure ?? 1); go(po, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.flush();
    };
    return S;
  };
})();
