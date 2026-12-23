/* Claudemotion liquid kit: draws a simulation of scripts/liquid.py as one glossy liquid, lit by one studio. Pure 2D.
 *
 *   <script src="engine/gpufilm.js"></script><script src="engine/liquidkit.js"></script><script src="liquid/scene.js"></script>
 *   const S = CM.gpu.stage(1080, 1920), L = CM.liquid(S, 'liquid/', 'scene', { look: 'ice' });
 *   window.ready = L.ready;
 *   window.seek = t => S.film(t, (t, dst) => L.draw(t, dst, { cam: [0, 0, 1], ground: [[0.96, 0.98, 1], [0.8, 0.88, 0.96]] }));
 *
 * looks: ice, chrome, gold, ink, berry, or your own { lo, md, hi, band, rim } (dark side, middle, sky side, dark horizon, edge tint)
 * draw options: cam [x, y, zoom], ground [inner, outer color], look, offset (film second at which the simulation starts),
 *   ripple { x, y, t, power } (a ring that runs over the surface after a hit), flash (0..1), shine (0..1, a light that passes over)
 * A target word is drawn from its exact outline once the liquid has arrived, so letters end up sharp.
 */
(function () {
  'use strict';
  const CM = (window.CM = window.CM || {}), c01 = v => Math.max(0, Math.min(1, v)), io = v => { v = c01(v); return v * v * (3 - 2 * v); };
  const LOOKS = {
    ice: { lo: [0.09, 0.33, 0.66], md: [0.50, 0.80, 0.985], hi: [0.80, 0.945, 1], band: [0.13, 0.43, 0.78], rim: [0.02, 0.16, 0.16] },
    chrome: { lo: [0.05, 0.06, 0.08], md: [0.46, 0.50, 0.55], hi: [0.93, 0.95, 0.97], band: [0.03, 0.035, 0.05], rim: [0.05, 0.06, 0.08] },
    gold: { lo: [0.28, 0.12, 0.02], md: [0.82, 0.54, 0.16], hi: [1, 0.88, 0.58], band: [0.36, 0.16, 0.03], rim: [0.16, 0.05, 0.01] },
    ink: { lo: [0.005, 0.006, 0.010], md: [0.035, 0.04, 0.055], hi: [0.16, 0.18, 0.22], band: [0.004, 0.004, 0.008], rim: [0.02, 0.03, 0.06] },
    berry: { lo: [0.30, 0.01, 0.07], md: [0.80, 0.07, 0.17], hi: [1, 0.46, 0.46], band: [0.34, 0.01, 0.09], rim: [0.20, 0.02, 0.10] },
  };
  const file = u => new Promise((ok, no) => { const r = new XMLHttpRequest(); r.open('GET', u); r.responseType = 'arraybuffer'; r.onload = () => (r.response && r.response.byteLength ? ok(r.response) : no(Error('empty: ' + u))); r.onerror = () => no(Error('cannot read ' + u + ' (run scripts/liquid.py first)')); r.send(); });

  CM.liquid = function (S, dir, name, o = {}) {
    const { gl, W, H } = S, I = (window.LIQUID || {})[name]; if (!I) throw Error(`liquid: load ${dir}${name}.js before the page script`);
    const hw = W >> 1, hh = H >> 1, L = { info: I }; let G = null, shown = -1;
    L.ready = (async () => {
      const [d, s] = await Promise.all([file(dir + name + '.bin'), I.layers ? file(dir + name + '.sdf.bin') : null]), X = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, X);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R16F, I.layers ? I.w >> 1 : 1, I.layers ? I.h >> 1 : 1, Math.max(1, I.layers), 0, gl.RED, gl.HALF_FLOAT, s ? new Uint16Array(s) : new Uint16Array([0xD400])); S.smooth(gl.TEXTURE_2D_ARRAY);
      const va = gl.createVertexArray(), b = [0, 1].map(() => gl.createBuffer()); gl.bindVertexArray(va); b.forEach((q, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, I.n * 4, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 2, gl.UNSIGNED_SHORT, true, 0, 0); }); gl.bindVertexArray(null);
      const P = S.prog(`#version 300 es
in vec2 a, b; uniform float m, sig; uniform vec3 cam; uniform vec2 wh; void main(){ vec2 p=mix(a,b,m)*6553.5-400.; if(a.x>.99999||b.x>.99999) p=vec2(-9e3); p=(p-wh*.5-cam.xy)*cam.z+wh*.5; gl_Position=vec4(p.x/wh.x*2.-1.,1.-p.y/wh.y*2.,0.,1.); gl_PointSize=sig*cam.z*3.; }`, `#version 300 es
precision highp float; out vec4 o; uniform highp float sig; uniform float vol, core; void main(){ vec2 q=(gl_PointCoord-.5)*6.; float r=dot(q,q); if(r>9.) discard; o=vec4(vol/(6.2832*sig*sig)*(exp(-r*.5)-.011),0.,0.,exp(-r*sig*sig/core)); }`, { a: 0, b: 1 });
      const N = S.NOISE;
      const lev = S.prog(null, `uniform sampler2D P; uniform sampler2DArray Ax; uniform vec3 cam; uniform vec2 wh; uniform float t, sig, word, wmix, wave, sl; uniform vec4 so[24]; uniform float ns, st, gone;
${N}
float txt(float k, vec2 p){ vec2 q=p/wh; float d=texture(Ax,vec3(q,k)).r; vec2 e=max(max(-q,q-1.),0.)*wh; return d-length(e); }
void main(){ vec2 s=vec2(u.x,1.-u.y)*wh, p=(s-wh*.5)/cam.z+wh*.5+cam.xy; vec4 f=texture(P,u); float l=clamp((f.r-.40)*2.5*sig,-50.,60.); l=max(l,(f.a-.55)*9.);
  if(word>=0.) l=mix(l,clamp(txt(word,p)*cam.z,-50.,60.),wmix);
  float S=1e3; for(int i=0;i<12;i++){ if(float(i)>=ns) break; vec4 a=so[i*2], b=so[i*2+1]; vec2 e=p-a.yz; float q; if(a.x<.5) q=length(e)-a.w; else { float w=b.y+b.z*st, c=cos(w), n=sin(w); vec2 v=abs(vec2(e.x*c+e.y*n,-e.x*n+e.y*c))-vec2(a.w,b.x)*.5+6.; q=length(max(v,0.))+min(max(v.x,v.y),0.)-6.; } S=min(S,q); } if(sl>=0.) S=min(S,-txt(sl,p));
  vec2 q=s*.00115+vec2(0.,-t*.22), w=vec2(gn(q*1.1+vec2(0.,t*.35)),gn(q*1.1+vec2(5.2,1.3-t*.28))); float h=gn(q*1.6+w*2.4)+.4*gn(q*3.+w*2.6); o=vec4(l,clamp(-(S+gone)*cam.z,-60.,60.),h*wave,1.); }`);
      const edge = S.prog(null, 'uniform sampler2D a; void main(){ vec2 l=texture(a,u).xy; o=vec4(smoothstep(-2.5,2.5,l.x),smoothstep(-2.5,2.5,l.y),0.,1.); }');
      const blur = S.prog(null, 'uniform sampler2D a; uniform vec2 d; void main(){ vec4 s=texture(a,u)*.1592; float w[5]=float[5](.1465,.1142,.0754,.0422,.0200); for(int i=0;i<5;i++) s+=(texture(a,u+d*float(i+1))+texture(a,u-d*float(i+1)))*w[i]; o=s/.9558; }');
      const shade = S.prog(null, `uniform sampler2D E, B1, B2, B3, B4; uniform vec2 wh; uniform vec3 lo, md, hi, band, rim, g0, g1; uniform vec4 hit; uniform float flash, shine, dark;
${N}
vec4 cub(sampler2D s, vec2 uv){ vec2 z=vec2(textureSize(s,0)), p=uv*z-.5, f=fract(p), i=p-f; vec2 w0=(1.-f)*(1.-f)*(1.-f)/6., w1=(4.-6.*f*f+3.*f*f*f)/6., w3=f*f*f/6., w2=1.-w0-w1-w3, a=w0+w1, b=w2+w3, A=(i-.5+w1/a)/z, B=(i+1.5+w3/b)/z; return (texture(s,A)*a.x+texture(s,vec2(B.x,A.y))*b.x)*a.y+(texture(s,vec2(A.x,B.y))*a.x+texture(s,B)*b.x)*b.y; }
float dome(float b){ float v=clamp((b-.5)*2.,0.,1.); return sqrt(v*(2.-v)+1e-4); }
float hL(vec2 q){ vec4 e=cub(E,q); float a=cub(B1,q).r, b=cub(B2,q).r, c=cub(B3,q).r, d=cub(B4,q).r, r=length(vec2(q.x,1.-q.y)*wh-hit.xy); return 9.*dome(a)+20.*dome(b)+46.*c*c+60.*d*d+e.z+hit.w*sin((r-hit.z)*.045)*exp(-pow((r-hit.z)/150.,2.)); }
float hS(vec2 q){ float v=clamp(cub(E,q).y/18.,0.,1.); return 16.*(v-.2*v*v*v); }
float box(vec2 p, vec2 c, vec2 h, float s){ vec2 d=abs(p-c)-h; return 1.-smoothstep(-s,s,max(d.x,d.y)); }
vec3 env(vec3 r){ float y=-r.y, x=r.x; vec3 c=mix(lo,md,smoothstep(-.95,-.05,y)); c=mix(c,hi,smoothstep(-.02,.75,y)); c=mix(c,band,.62*exp(-pow((y+.12+.10*x)/.075,2.))); vec3 L=mix(hi,vec3(1.),.6);
  c+=L*1.05*box(vec2(x+.12*y,y),vec2(-.48,.52),vec2(.22,.26),.035)+L*.8*box(vec2(x-.1*y,y),vec2(.70,.12),vec2(.045,.55),.03)+L*.5*box(vec2(x,y),vec2(.1,-.62),vec2(.55,.05),.05); return c+rim*exp(-pow((length(r.xy)-.93)/.10,2.)); }
void main(){ vec2 px=1./wh, s=vec2(u.x,1.-u.y)*wh; vec4 e=cub(E,u); float mL=smoothstep(-.75,.75,e.x), mS=smoothstep(-.75,.75,e.y);
  float v=length((s-wh*vec2(.37,.32))/(wh*vec2(1.15,.89))); vec3 bg=mix(g0,g1,smoothstep(.05,1.15,v)); bg*=1.+.05*gn(s*.0016);
  vec2 of=vec2(-.015,.0156); vec4 a=texture(B2,u+of*.6), b=texture(B3,u+of*1.6), c4=texture(B4,u+of*2.4); bg*=1.-clamp(.30*max(a.r,a.g)+.32*max(b.r,b.g)+.20*max(c4.r,c4.g),0.,1.)*mix(.55,.75,dark);
  vec3 col=bg; vec2 kx=vec2(1.6*px.x,0.), ky=vec2(0.,1.6*px.y);
  if(mS>0.){ vec2 g=vec2(hS(u+kx)-hS(u-kx),-(hS(u+ky)-hS(u-ky)))/3.2; vec3 n=normalize(vec3(-g*1.15-vec2(.10*gn(s*.0035),.10),1.)), r=vec3(2.*n.z*n.xy,2.*n.z*n.z-1.); vec3 c=env(r); float l=dot(c,vec3(.25,.5,.25)); c=mix(lo*.35,md*.55,smoothstep(.2,1.,l))+hi*.6*smoothstep(.95,1.7,l); c*=1.-.35*texture(B2,u+of*.5).r*(1.-mL); col=mix(col,c,mS); }
  if(mL>0.){ vec2 g=vec2(hL(u+kx)-hL(u-kx),-(hL(u+ky)-hL(u-ky)))/3.2; vec3 n=normalize(vec3(-g,1.)), r=vec3(2.*n.z*n.xy,2.*n.z*n.z-1.); vec3 c=env(r); c=mix(c,hi,.3*pow(1.-n.z,3.)); float w=(s.x*.8+s.y*.45)/dot(wh,vec2(.8,.45))-shine*1.3+.15; c+=hi*.7*exp(-w*w/.0016); c*=mix(.8,1.,smoothstep(0.,7.,e.x)); col=mix(col,c,mL); }
  col+=flash*hi*(.35+.65*mL); col+=(fract(sin(dot(s,vec2(12.9898,78.233)))*43758.5453)-.5)/255.; o=vec4(max(col,0.),1.); }`);
      G = { d: new Uint16Array(d), X, va, b, P, lev, edge, blur, shade, part: S.target(hw, hh), l: S.target(hw, hh), bl: [2, 4, 8, 16].map(k => [S.target(Math.ceil(W / k), Math.ceil(H / k)), S.target(Math.ceil(W / k), Math.ceil(H / k))]) };
      return true;
    })();
    const so = new Float32Array(96); I.solids.forEach((q, i) => so.set([q[0], q[1], q[2], q[3], q[4], q[5], q[6], 0], i * 8));

    L.draw = (t, dst, q = {}) => {
      if (!G) return; const u = Math.max(0, t - (q.offset || 0)), f = Math.min(I.frames - 1.001, u * I.fps), i = Math.floor(f), cam = q.cam || [0, 0, 1], wh = [W, H], vol = I.vol[i], T = I.targets; let k = -1; while (k + 1 < T.length && u >= T[k + 1].t) k++;
      const since = k >= 0 ? u - T[k].t : 0, run = k >= 0 ? io(since / 0.09) * (1 - io((since - 0.4) / 0.2)) : 0, sig = Math.max(9, 2 * Math.sqrt(vol) + 1) * (1 + 0.35 * run), next = k + 1 < T.length ? T[k + 1].t - u : 9;
      const wmix = k >= 0 && !T[k].free ? io((since - 0.55) / 0.3) * io(next / 0.06) : 0;
      if (shown !== i) { shown = i; [0, 1].forEach(j => { gl.bindBuffer(gl.ARRAY_BUFFER, G.b[j]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, G.d.subarray((i + j) * I.n * 2, (i + j + 1) * I.n * 2)); }); }
      S.bind(G.part, [0, 0, 0, 0]); gl.useProgram(G.P.p); gl.bindVertexArray(G.va); gl.enable(gl.BLEND); gl.blendEquationSeparate(gl.FUNC_ADD, gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); S.set(G.P, { m: f - i, sig, cam, wh, vol: vol * (1.3 + 0.9 * run), core: Math.max(20, vol * 0.9) }); gl.drawArrays(gl.POINTS, 0, I.n); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); gl.bindVertexArray(null);
      S.quad(G.lev, G.l, { P: G.part.x, Ax: G.X }, { cam, wh, t, sig: sig * cam[2], word: k >= 0 && !T[k].free ? k : -1, wmix, wave: q.wave ?? 9, sl: I.solidLayer, so: { vec4: so }, ns: I.solids.length, st: u, gone: k >= 0 && !T[k].free ? 900 * since * since + 260 * since : 0 });
      S.quad(G.edge, G.bl[0][0], { a: G.l.x }); let src = G.bl[0][0]; G.bl.forEach(([a, b]) => { S.quad(G.blur, b, { a: src.x }, { d: [1 / a.w, 0] }); S.quad(G.blur, a, { a: b.x }, { d: [0, 1 / a.h] }); src = a; });
      const look = typeof (q.look || o.look || 'ice') === 'string' ? LOOKS[q.look || o.look || 'ice'] : q.look || o.look, gr = q.ground || [[0.965, 0.985, 1], [0.80, 0.885, 0.965]], rp = q.ripple, age = rp ? t - rp.t : -1; if (!look) throw Error('liquid: unknown look');
      S.quad(G.shade, dst, { E: G.l.x, B1: G.bl[0][0].x, B2: G.bl[1][0].x, B3: G.bl[2][0].x, B4: G.bl[3][0].x }, { wh, ...look, g0: gr[0], g1: gr[1], dark: gr[0][1] < 0.4 ? 1 : 0, hit: age > 0 ? [rp.x, rp.y, age * 1500, (rp.power ?? 6) * Math.exp(-age / 0.3)] : [0, 0, 0, 0], flash: q.flash || 0, shine: q.shine === undefined ? -9 : q.shine });
    };
    return L;
  };
  CM.liquid.LOOKS = LOOKS;
})();
