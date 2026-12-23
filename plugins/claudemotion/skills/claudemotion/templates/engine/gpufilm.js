/* Claudemotion GPU film stage: WebGL2 for 2D films, with film blur made on the graphics card.
 *
 *   const S = CM.gpu.stage(1080, 1920);              canvas in the page, honours devicePixelRatio
 *   window.seek = t => S.film(t, (t, dst) => {...}); draws one moment into dst; with ?blur=8 eight moments of a
 *                                                    half-open shutter are joined in linear light
 *   S.type   a 2D context on top of the picture (set type, lines); it is cleared before every moment and blurred too
 *   S.prog(vs, fs, { attr: location })   S.target(w, h, float)   S.quad(program, dst, textures, uniforms)
 *
 * Render:  render.py full --query blur=8 --sub 1 --workers 4     (finish.py does this by itself for these pages)
 * One screenshot per frame instead of 8 to 12: about four to eight times faster than --adaptive.
 */
(function () {
  'use strict';
  const CM = (window.CM = window.CM || {}), Q = new URLSearchParams(location.search);
  const VS = `#version 300 es
out vec2 u; void main(){ u=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(u*2.-1.,0.,1.); }`;
  const HEAD = `#version 300 es
precision highp float; precision highp sampler2DArray; in vec2 u; out vec4 o;
`;
  function stage(W, H, o = {}) {
    const D = o.dpr || window.devicePixelRatio || 1, cv = o.canvas || document.createElement('canvas');
    cv.width = Math.round(W * D); cv.height = Math.round(H * D); cv.style.cssText += `;position:absolute;left:0;top:0;width:${W}px;height:${H}px`; if (!cv.parentNode) document.body.appendChild(cv);
    const gl = cv.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, premultipliedAlpha: false }); if (!gl) throw Error('WebGL2 is not available: render with --gl gpu');
    ['EXT_color_buffer_float', 'EXT_float_blend', 'OES_texture_float_linear'].forEach(x => gl.getExtension(x));
    const S = { gl, W, H, D, canvas: cv, w: cv.width, h: cv.height, blur: +(Q.get('blur') || 0), fps: o.fps || 60, shutter: o.shutter || 0.5, NOISE: `
vec2 h2(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453)*2.-1.; }
float gn(vec2 p){ vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(dot(h2(i),f),dot(h2(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(h2(i+vec2(0,1)),f-vec2(0,1)),dot(h2(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y); }` };
    S.prog = (vs, fs, at = {}) => {
      const p = gl.createProgram();
      for (const [k, s] of [[gl.VERTEX_SHADER, vs || VS], [gl.FRAGMENT_SHADER, fs.startsWith('#version') ? fs : HEAD + fs]]) { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
      for (const n in at) gl.bindAttribLocation(p, at[n], n); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
      const U = {}; return { p, u: n => (n in U ? U[n] : (U[n] = gl.getUniformLocation(p, n))) };
    };
    S.target = (w = S.w, h = S.h, float = true) => {
      const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, float ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null); S.smooth(gl.TEXTURE_2D);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); return { x, f, w, h };
    };
    S.smooth = k => { for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(k, a, b); };
    S.bind = (dst, clear) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, dst ? dst.w : S.w, dst ? dst.h : S.h); if (clear) { gl.clearColor(...clear); gl.clear(gl.COLOR_BUFFER_BIT); } };
    S.set = (pr, uni) => { for (const n in uni || {}) { const v = uni[n], l = pr.u(n); if (l === null) continue; if (typeof v === 'number') gl.uniform1f(l, v); else if (v.vec4) gl.uniform4fv(l, v.vec4); else gl['uniform' + v.length + 'fv'](l, v); } };
    const vao = gl.createVertexArray();
    /* a full-frame pass; a texture whose name starts with "A" is a texture array */
    S.quad = (pr, dst, tex, uni) => { gl.bindVertexArray(vao); gl.useProgram(pr.p); S.bind(dst); let k = 0; for (const n in tex || {}) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(n[0] === 'A' ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, tex[n]); gl.uniform1i(pr.u(n), k++); } S.set(pr, uni); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0); };

    const tc = document.createElement('canvas'); tc.width = S.w; tc.height = S.h; const g = tc.getContext('2d'); S.type = g; let used = false;
    /* call before drawing type in a moment (coordinates in CSS pixels) */
    S.ink = () => { used = true; return g; };
    const one = S.target(S.w, S.h, false), sum = S.target(), tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, S.w, S.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); S.smooth(gl.TEXTURE_2D);
    const pType = S.prog(null, 'uniform sampler2D a; void main(){ o=texture(a,vec2(u.x,1.-u.y)); }'), pAdd = S.prog(null, 'uniform sampler2D a; uniform float n; void main(){ o=vec4(pow(texture(a,u).rgb,vec3(2.2))/n,1.); }'), pOut = S.prog(null, `uniform sampler2D a; uniform float grain; void main(){ vec3 c=pow(texture(a,u).rgb,vec3(1./2.2)); c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*grain/255.; o=vec4(c,1.); }`);
    const moment = (t, draw, dst) => {
      used = false; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, S.w, S.h); g.setTransform(D, 0, 0, D, 0, 0); gl.disable(gl.BLEND); draw(t, dst);
      if (!used) return; gl.bindTexture(gl.TEXTURE_2D, tx); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, tc); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); S.quad(pType, dst, { a: tx }); gl.disable(gl.BLEND);
    };
    S.film = (t, draw) => {
      const n = S.blur; if (n < 2) { moment(t, draw, null); return; } S.bind(sum, [0, 0, 0, 0]);
      for (let k = 0; k < n; k++) { moment(Math.max(0, t + ((k + 0.5) / n - 0.5) * S.shutter / S.fps), draw, one); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); S.quad(pAdd, sum, { a: one.x }, { n }); gl.disable(gl.BLEND); }
      S.quad(pOut, null, { a: sum.x }, { grain: 1 });
    };
    return S;
  }
  CM.gpu = { stage };
})();
