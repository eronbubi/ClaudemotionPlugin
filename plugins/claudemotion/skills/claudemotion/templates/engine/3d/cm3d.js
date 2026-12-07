/* Claudemotion 3D: product films and 3D motion with three.js, still a pure seek(t) page.
 *
 * Load order in the page:
 *   <html data-style="studio">
 *   <script src="engine/engine.js"></script>
 *   <script src="engine/3d/three.bundle.js"></script>
 *   <script src="engine/3d/cm3d.js"></script>
 *   <script src="assets3d/<name>.js"></script>   (optional: models, fonts, logos packed by scripts/pack3d.py)
 *
 * The WebGL canvas sits in #bg, HTML text (CM3D.text) in #fx above it. Every frame is
 * computed from t alone: set transforms, materials and the camera from t, then stage.render(t).
 * render.py turns on the GPU for pages that load three.bundle.js.
 *
 * API overview (see templates/3d.html for a working page):
 *   const S3 = CM3D.stage({ look, bg, fov, env, envRotation, exposure, tone, floor, shadows, bloom, dof, vignette, grain })
 *   CM3D.lights(S3, 'studio' | 'rim' | 'soft' | 'top')        -> { key, fill, rimL, rimR, top, sun }
 *   CM3D.mat.aluminium(color) / titanium / chrome / gloss / matte / glass / frosted / rubber / glow / screen(tex)
 *   CM3D.model.phone({...}) / laptop / watch / chip / can / card / tile / box / earbuds   -> Group with .parts
 *   CM3D.canvasTex(w, h, draw)    a texture you draw with the 2D canvas API: tex.draw(t)
 *   CM3D.text3d(str, { font, size, depth, bevel, mat })   extruded text (font = a packed .ttf)
 *   CM3D.logo3d(svgName, { size, depth, mat })            extruded SVG logo (a packed .svg)
 *   CM3D.glb(name)                                        Promise<Group> of a packed .glb
 *   CM3D.texture(name)                                    Promise<Texture> of a packed image
 *   CM3D.path(keys)  CM3D.camera(S3, keys)  CM3D.cuts(...)  CM3D.ease  CM3D.float(t, ...)
 *   CM3D.text(html, {...})  CM3D.show(el, t, t0, t1, {...})   HTML titles over the 3D frame
 *   CM3D.loaded()   resolves when every packed asset is parsed: await it in window.ready
 */
(function () {
  'use strict';
  /* Without three.bundle.js only the titles, easing and paths work (CM3D.text, CM3D.show,
     CM3D.path, CM3D.ease): enough for pages that lay titles over Blender renders. */
  const T3 = window.THREE || null;
  const CM3D = window.CM3D = {};
  const c01 = v => Math.max(0, Math.min(1, v));

  /* ---------------- look: a style for the HTML layer ---------------- */
  CM.defineStyle('studio', {
    vars: {
      bg: '#000000', surface: '#1D1D1F', ink: '#F5F5F7', muted: '#86868B', soft: '#1D1D1F',
      line: '#333336', accent: '#2997FF', 'accent-ink': '#FFFFFF', dot: '#000000',
    },
    font: {
      family: 'Inter',
      href: 'https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,500;14..32,600;14..32,700&display=block',
      weights: ['400', '500', '600', '700'], body: 500, bold: 700,
    },
    morph: { w: 15, z: 0.82, cam: 7.5 }, spring: { w: 24, z: 1 }, pop: { w: 24, z: 0.82 },
    swap: { blur: 5, dy: 4, scale: 0.03, w: 22 }, timeStep: 0,
  });

  const LOOKS = {
    dark: { bg: '#000000', ink: '#F5F5F7', muted: '#86868B' },
    light: { bg: '#F5F5F7', ink: '#1D1D1F', muted: '#6E6E73' },
    white: { bg: '#FFFFFF', ink: '#1D1D1F', muted: '#6E6E73' },
  };

  /* ---------------- packed assets (scripts/pack3d.py) ---------------- */
  const pending = [];
  CM3D.load = p => { pending.push(p); return p; };
  CM3D.loaded = () => Promise.all(pending).then(() => true);
  const A = () => window.ASSETS3D || {};
  CM3D.has = name => !!A()[name];
  function asset(name) {
    const a = A()[name];
    if (!a) throw new Error(`asset "${name}" is not packed: run scripts/pack3d.py and add <script src="assets3d/${name}.js">`);
    return a;
  }
  CM3D.bytes = name => {
    const s = atob(asset(name).b64), u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u.buffer;
  };
  CM3D.dataURL = name => { const a = asset(name); return `data:${a.mime};base64,${a.b64}`; };
  CM3D.textOf = name => new TextDecoder().decode(CM3D.bytes(name));

  CM3D.glb = name => CM3D.load(new Promise((res, rej) => {
    new T3.GLTFLoader().parse(CM3D.bytes(name), '', g => {
      g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.scene.animations = g.animations;
      res(g.scene);
    }, rej);
  }));
  CM3D.texture = (name, o = {}) => CM3D.load(new Promise((res, rej) => {
    new T3.TextureLoader().load(CM3D.dataURL(name), tx => {
      tx.colorSpace = o.linear ? T3.LinearSRGBColorSpace : T3.SRGBColorSpace;
      tx.anisotropy = 8;
      res(tx);
    }, undefined, rej);
  }));

  /* ---------------- stage ---------------- */
  CM3D.stage = function (o = {}) {
    if (!T3) throw new Error('CM3D.stage needs engine/3d/three.bundle.js loaded before cm3d.js');
    o = Object.assign({
      look: 'dark', bg: null, ink: null, fov: 30, near: 0.05, far: 400,
      env: 'strips', envIntensity: 1, envRotation: 0, exposure: 1, tone: 'neutral',
      floor: 'shadow', floorY: 0, floorColor: null, mirror: 0.35, shadows: true, shadowSize: 4,
      bloom: 0, bloomRadius: 0.5, bloomThreshold: 0.9, dof: null, vignette: 0.32, grain: 0.035, samples: 4,
    }, o);
    const look = LOOKS[o.look] || LOOKS.dark;
    const bg = o.bg || look.bg, ink = o.ink || look.ink;
    const els = CM.mount();
    const rs = document.documentElement.style;
    rs.setProperty('--bg', bg); rs.setProperty('--ink', ink); rs.setProperty('--muted', look.muted);
    document.body.style.background = bg; els.stage.style.background = bg; els.bg.style.background = bg;
    els.shape.style.display = 'none'; els.cursor.style.display = 'none';
    CM.M = { at: t => ({ w: 0, h: 0, r: 0, a: 0, k: 0, cam: 1, t }) }; CM.WIN = []; CM.ST = {};

    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%';
    els.bg.appendChild(canvas);
    const R = new T3.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    R.setPixelRatio(1);
    R.setSize(CM.W, CM.H, false);
    R.outputColorSpace = T3.SRGBColorSpace;
    R.toneMapping = { neutral: T3.NeutralToneMapping, aces: T3.ACESFilmicToneMapping, agx: T3.AgXToneMapping, none: T3.NoToneMapping }[o.tone] ?? T3.NeutralToneMapping;
    R.toneMappingExposure = o.exposure;
    R.shadowMap.enabled = !!o.shadows;
    R.shadowMap.type = T3.PCFShadowMap;
    T3.RectAreaLightUniformsLib.init();

    const scene = new T3.Scene();
    scene.background = new T3.Color(bg);
    const camera = new T3.PerspectiveCamera(o.fov, CM.W / CM.H, o.near, o.far);
    camera.position.set(0, 0.6, 6);
    camera.lookAt(0, 0.4, 0);

    const pmrem = new T3.PMREMGenerator(R);
    const envScene = o.env === 'room' ? new T3.RoomEnvironment() : CM3D.envScene(o.env === 'soft' ? 'soft' : 'strips');
    scene.environment = pmrem.fromScene(envScene, 0.035).texture;
    scene.environmentIntensity = o.envIntensity;
    scene.environmentRotation.y = o.envRotation;

    const root = new T3.Group();
    scene.add(root);

    /* floor: shadow catcher, glossy mirror, or nothing */
    let floor = null;
    if (o.floor === 'shadow') {
      floor = new T3.Mesh(new T3.PlaneGeometry(60, 60), new T3.ShadowMaterial({ opacity: 0.32 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = o.floorY; floor.receiveShadow = true;
      scene.add(floor);
    } else if (o.floor === 'mirror') {
      floor = new T3.Group();
      const ref = new T3.Reflector(new T3.PlaneGeometry(60, 60), {
        textureWidth: CM.W, textureHeight: CM.H, color: new T3.Color(o.floorColor || bg).multiplyScalar(0.9).getHex(),
      });
      ref.rotation.x = -Math.PI / 2;
      floor.add(ref);
      // a veil in the background color fades the reflection with distance and sets its strength
      const veil = new T3.Mesh(new T3.PlaneGeometry(60, 60), new T3.MeshBasicMaterial({
        color: o.floorColor || bg, transparent: true, alphaMap: radialTex(1 - o.mirror, 1, 0.06, 0.4), depthWrite: false, toneMapped: false,
      }));
      veil.rotation.x = -Math.PI / 2; veil.position.y = 0.002;
      floor.add(veil);
      const sh = new T3.Mesh(new T3.PlaneGeometry(60, 60), new T3.ShadowMaterial({ opacity: 0.25 }));
      sh.rotation.x = -Math.PI / 2; sh.position.y = 0.003; sh.receiveShadow = true;
      floor.add(sh);
      floor.position.y = o.floorY;
      floor.veil = veil;
      scene.add(floor);
    }

    /* post: only when bloom or depth of field is asked for (screens keep exact colors without it) */
    let composer = null, bokeh = null, bloom = null;
    if (o.bloom > 0 || o.dof) {
      const rt = new T3.WebGLRenderTarget(CM.W, CM.H, { type: T3.HalfFloatType, samples: o.samples });
      composer = new T3.EffectComposer(R, rt);
      composer.setPixelRatio(1);
      composer.setSize(CM.W, CM.H);
      composer.addPass(new T3.RenderPass(scene, camera));
      if (o.dof) {
        bokeh = new T3.BokehPass(scene, camera, { focus: o.dof.focus ?? 6, aperture: o.dof.aperture ?? 0.002, maxblur: o.dof.maxblur ?? 0.008 });
        composer.addPass(bokeh);
      }
      if (o.bloom > 0) {
        bloom = new T3.UnrealBloomPass(new T3.Vector2(CM.W, CM.H), o.bloom, o.bloomRadius, o.bloomThreshold);
        composer.addPass(bloom);
      }
      composer.addPass(new T3.OutputPass());
    }

    /* vignette and grain as cheap HTML layers over the canvas */
    const vig = CM.h('div', els.bg, { position: 'absolute', inset: '0', pointerEvents: 'none' });
    const grain = CM.h('div', els.bg, { position: 'absolute', inset: '-64px', pointerEvents: 'none', mixBlendMode: 'overlay' });
    grain.style.backgroundImage = `url(${noiseURL()})`;
    const S3 = {
      o, els, renderer: R, scene, camera, root, floor, composer, bokeh, bloom, pmrem, bg, ink,
      vignette: o.vignette, grain: o.grain,
      render(t) {
        vig.style.background = S3.vignette > 0 ? `radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 52%, rgba(0,0,0,${S3.vignette.toFixed(3)}) 100%)` : 'none';
        grain.style.opacity = S3.grain.toFixed(3);
        const f = Math.floor(t * 24); // grain moves on 24 fps steps, like film
        grain.style.transform = `translate(${-Math.floor(CM.rand(f, 1) * 64)}px,${-Math.floor(CM.rand(f, 2) * 64)}px)`;
        camera.updateProjectionMatrix();
        if (composer) composer.render(); else R.render(scene, camera);
      },
    };
    CM3D.S = S3;
    return S3;
  };

  /* An environment for reflections: a black room with soft strip lights. Metal and glass
     pick up clean highlights from it, the product-film look. */
  CM3D.envScene = function (kind = 'strips') {
    const s = new T3.Scene();
    const room = new T3.Mesh(new T3.BoxGeometry(20, 20, 20), new T3.MeshBasicMaterial({ color: kind === 'soft' ? 0x9a9a9a : 0x050505, side: T3.BackSide }));
    s.add(room);
    const strip = (w, h, x, y, z, ry, k) => {
      const m = new T3.Mesh(new T3.PlaneGeometry(w, h), new T3.MeshBasicMaterial({ color: new T3.Color(1, 1, 1).multiplyScalar(k), side: T3.DoubleSide }));
      m.position.set(x, y, z); m.rotation.y = ry; m.lookAt(0, 0, 0);
      s.add(m);
    };
    if (kind === 'soft') {
      strip(14, 4, 0, 9, 0, 0, 3);
      strip(8, 8, -9, 2, 4, 0, 2.2);
      strip(8, 8, 9, 2, 4, 0, 1.6);
    } else {
      strip(1.2, 12, -8, 2, 3, 0, 6);    // tall strip left
      strip(1.2, 12, 8, 2, 3, 0, 6);     // tall strip right
      strip(12, 1.6, 0, 9, -2, 0, 4);    // top bar
      strip(5, 5, 0, 3, 9, 0, 1.6);      // soft front box
      strip(0.6, 10, -4, 1, -9, 0, 3);   // back kickers
      strip(0.6, 10, 4, 1, -9, 0, 3);
    }
    return s;
  };

  /* ---------------- lights ---------------- */
  CM3D.lights = function (S3, preset = 'studio', o = {}) {
    const L = {};
    const scene = S3.scene;
    const rect = (k, w, h, x, y, z, color = 0xffffff) => {
      const l = new T3.RectAreaLight(color, k, w, h);
      l.position.set(x, y, z); l.lookAt(0, (o.target ?? 0.5), 0);
      scene.add(l);
      return l;
    };
    const sun = new T3.DirectionalLight(0xffffff, 0);
    sun.position.set(o.sunX ?? 2.5, 7, o.sunZ ?? 3);
    sun.castShadow = !!S3.o.shadows;
    const sz = S3.o.shadowSize;
    Object.assign(sun.shadow.camera, { left: -sz, right: sz, top: sz, bottom: -sz, near: 0.5, far: 30 });
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 6; sun.shadow.blurSamples = 16;
    scene.add(sun); scene.add(sun.target);
    L.sun = sun;
    if (preset === 'studio') {
      L.key = rect(9, 3, 1.4, -3, 4, 4);
      L.fill = rect(2.5, 4, 3, 4, 2, 5);
      L.rimL = rect(10, 0.5, 5, -4, 2.5, -3);
      L.rimR = rect(10, 0.5, 5, 4, 2.5, -3);
      sun.intensity = 1.6;
    } else if (preset === 'rim') {          // dark reveal: edges only
      L.rimL = rect(18, 0.4, 6, -3.5, 2.5, -2.5);
      L.rimR = rect(18, 0.4, 6, 3.5, 2.5, -2.5);
      L.top = rect(4, 3, 0.6, 0, 6, 0.5);
      sun.intensity = 0.4;
    } else if (preset === 'soft') {         // light look, airy
      L.key = rect(5, 6, 4, -3, 5, 4);
      L.fill = rect(3, 6, 4, 4, 3, 5);
      L.top = rect(3, 6, 6, 0, 7, 0);
      const hemi = new T3.HemisphereLight(0xffffff, 0xdddddd, 0.6);
      scene.add(hemi); L.hemi = hemi;
      sun.intensity = 1.2;
    } else if (preset === 'top') {          // a single pool of light from above
      L.top = rect(14, 2.4, 2.4, 0, 5.5, 0.4);
      L.rimL = rect(5, 0.4, 5, -4, 2, -3);
      L.rimR = rect(5, 0.4, 5, 4, 2, -3);
      sun.position.set(0.3, 8, 0.6);
      sun.intensity = 1.4;
    }
    for (const k in L) if (L[k] && L[k].intensity !== undefined) L[k].base = L[k].intensity;
    return L;
  };

  /* ---------------- materials ---------------- */
  const phys = p => new T3.MeshPhysicalMaterial(p);
  CM3D.mat = {
    aluminium: (c = '#C8CBD0', o = {}) => phys({ color: c, metalness: 1, roughness: 0.3, ...o }),
    titanium: (c = '#8F8A84', o = {}) => phys({ color: c, metalness: 1, roughness: 0.4, ...o }),
    chrome: (c = '#FFFFFF', o = {}) => phys({ color: c, metalness: 1, roughness: 0.06, ...o }),
    gold: (c = '#E3C07A', o = {}) => phys({ color: c, metalness: 1, roughness: 0.22, ...o }),
    gloss: (c = '#111111', o = {}) => phys({ color: c, metalness: 0, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.04, ...o }),
    matte: (c = '#DDDDDD', o = {}) => phys({ color: c, metalness: 0, roughness: 0.8, ...o }),
    satin: (c = '#2A2A2E', o = {}) => phys({ color: c, metalness: 0.2, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.3, ...o }),
    glass: (c = '#FFFFFF', o = {}) => phys({ color: c, metalness: 0, roughness: 0.04, transmission: 1, thickness: 0.25, ior: 1.5, ...o }),
    frosted: (c = '#FFFFFF', o = {}) => phys({ color: c, metalness: 0, roughness: 0.42, transmission: 1, thickness: 0.4, ior: 1.45, ...o }),
    rubber: (c = '#1A1A1A', o = {}) => phys({ color: c, metalness: 0, roughness: 0.95, ...o }),
    glow: (c = '#FFFFFF', k = 2, o = {}) => new T3.MeshStandardMaterial({ color: '#000000', emissive: c, emissiveIntensity: k, ...o }),
    screen: (tex, o = {}) => new T3.MeshBasicMaterial({ map: tex, toneMapped: false, ...o }),
  };

  /* ---------------- textures you draw ---------------- */
  /* CM3D.canvasTex(1170, 2532, (ctx, t, w, h) => { ... }) -> texture with .draw(t).
     Draw only from t (pure). Call tex.draw(t) in seek before stage.render. */
  CM3D.canvasTex = function (w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const tex = new T3.CanvasTexture(c);
    tex.colorSpace = T3.SRGBColorSpace; tex.anisotropy = 8;
    tex.canvas = c; tex.ctx = ctx;
    let last = null;
    tex.draw = t => {
      if (t === last) return tex;
      last = t;
      ctx.save(); draw(ctx, t, w, h); ctx.restore();
      tex.needsUpdate = true;
      return tex;
    };
    return tex;
  };

  function radialTex(inner, outer, r0 = 0.1, r1 = 0.5) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(128, 128, 256 * r0, 128, 128, 256 * r1);
    const v = x => `rgb(${Math.round(x * 255)},${Math.round(x * 255)},${Math.round(x * 255)})`;
    gr.addColorStop(0, v(inner)); gr.addColorStop(1, v(outer));
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    return new T3.CanvasTexture(c);
  }
  CM3D.radialTex = radialTex;

  function noiseURL() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'), d = g.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) {
      const v = Math.floor(CM.rand(i, 7) * 255);
      d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    return c.toDataURL('image/png');
  }

  /* A soft contact shadow: a dark blob under an object. Animate .material.opacity. */
  CM3D.blob = function (w = 1.2, d = 1.2, opacity = 0.55) {
    const m = new T3.Mesh(new T3.PlaneGeometry(w, d), new T3.MeshBasicMaterial({
      color: 0x000000, transparent: true, opacity, alphaMap: radialTex(1, 0, 0, 0.5), depthWrite: false,
    }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.001; m.renderOrder = 1;
    return m;
  };

  /* ---------------- geometry helpers ---------------- */
  function rrShape(w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    const s = new T3.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  CM3D.rrShape = rrShape;
  /* a flat rounded rectangle with 0..1 UVs (for screens, labels, panels) */
  CM3D.rrPlane = function (w, h, r, seg = 12) {
    const g = new T3.ShapeGeometry(rrShape(w, h, r), seg);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
    return g;
  };
  const mesh = (g, m, cast = true) => { const x = new T3.Mesh(g, m); x.castShadow = cast; x.receiveShadow = true; return x; };
  CM3D.mesh = mesh;
  CM3D.rbox = (w, h, d, r, seg = 6) => new T3.RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2) - 1e-4);
  /* A slab: rounded rectangle w x h (corner radius r) extruded d deep along z with a soft
     edge bevel b. The shape of phones, watches, tiles, cards, laptop shells. Centered. */
  CM3D.slab = function (w, h, d, r, b = Math.min(d * 0.35, 0.03)) {
    b = Math.max(1e-4, Math.min(b, d / 2 - 1e-4, r * 0.9));
    const g = new T3.ExtrudeGeometry(rrShape(w - 2 * b, h - 2 * b, Math.max(r - b, 1e-3)), {
      depth: Math.max(d - 2 * b, 1e-4), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 6, curveSegments: 28,
    });
    g.translate(0, 0, -(d - 2 * b) / 2);
    return T3.BufferGeometryUtils.toCreasedNormals(g, 0.55);
  };
  /* the same lying flat: w along x, h along z, d thick along y */
  CM3D.flatSlab = (w, h, d, r, b) => CM3D.slab(w, h, d, r, b).rotateX(-Math.PI / 2);

  /* ---------------- procedural products ----------------
     Every model stands on y = 0 unless noted, faces +z, and is about real proportions in
     meters x 10. Parts that move are in g.parts. Pass a CM3D.canvasTex as screen or label. */
  CM3D.model = {};

  CM3D.model.phone = function (o = {}) {
    o = Object.assign({ w: 0.75, h: 1.56, d: 0.083, r: 0.115, frame: CM3D.mat.titanium(), back: null, color: '#3B3D42', screen: null, lenses: 3, standing: true }, o);
    const g = new T3.Group(), P = (g.parts = {});
    const body = new T3.Group(); g.add(body);
    P.frame = mesh(CM3D.slab(o.w, o.h, o.d, o.r, 0.03), o.frame); body.add(P.frame);
    const backMat = o.back || CM3D.mat.satin(o.color, { roughness: 0.38 });
    P.back = mesh(CM3D.rrPlane(o.w - 0.012, o.h - 0.012, o.r - 0.006), backMat, false);
    P.back.rotation.y = Math.PI; P.back.position.z = -o.d / 2 - 0.0006; body.add(P.back);
    P.glass = mesh(CM3D.rrPlane(o.w - 0.01, o.h - 0.01, o.r - 0.005), CM3D.mat.gloss('#050505'), false);
    P.glass.position.z = o.d / 2 + 0.0006; body.add(P.glass);
    const sw = o.w - 0.06, sh = o.h - 0.06;
    P.screen = mesh(CM3D.rrPlane(sw, sh, o.r - 0.03), o.screen ? CM3D.mat.screen(o.screen) : new T3.MeshBasicMaterial({ color: 0x000000 }), false);
    P.screen.position.z = o.d / 2 + 0.0012; body.add(P.screen);
    P.island = mesh(CM3D.rrPlane(0.2, 0.058, 0.029), new T3.MeshBasicMaterial({ color: 0x000000 }), false);
    P.island.position.set(0, sh / 2 - 0.06, o.d / 2 + 0.0016); body.add(P.island);
    // camera plateau and lenses on the back, top left (seen from the back)
    const bump = new T3.Group(); body.add(bump); P.cameras = bump;
    const bs = o.lenses > 1 ? 0.33 : 0.2;
    bump.add(mesh(CM3D.slab(bs, bs, 0.03, 0.07, 0.01), backMat));
    bump.position.set(o.w / 2 - bs / 2 - 0.05, o.h / 2 - bs / 2 - 0.05, -o.d / 2 - 0.012);
    const lensPos = o.lenses >= 3 ? [[-0.075, 0.075], [-0.075, -0.075], [0.08, 0]] : o.lenses === 2 ? [[-0.07, 0.07], [0.07, -0.07]] : [[0, 0]];
    for (const [lx, ly] of lensPos) {
      const ring = mesh(new T3.CylinderGeometry(0.058, 0.06, 0.03, 48), CM3D.mat.chrome('#BBBBBB', { roughness: 0.15 }));
      ring.rotation.x = Math.PI / 2; ring.position.set(-lx, ly, -0.025); bump.add(ring);
      const lens = mesh(new T3.CylinderGeometry(0.045, 0.045, 0.032, 48), CM3D.mat.gloss('#06070A', { roughness: 0.05 }), false);
      lens.rotation.x = Math.PI / 2; lens.position.set(-lx, ly, -0.027); bump.add(lens);
      const iris = mesh(new T3.CircleGeometry(0.018, 32), CM3D.mat.gloss('#1A2540', { roughness: 0.02 }), false);
      iris.rotation.y = Math.PI; iris.position.set(-lx, ly, -0.044); bump.add(iris);
    }
    // side buttons
    const btn = (y, len, side) => { const b = mesh(CM3D.rbox(0.012, len, 0.03, 0.006), o.frame); b.position.set(side * (o.w / 2 + 0.004), y, 0); body.add(b); return b; };
    P.power = btn(0.25, 0.16, 1); btn(0.38, 0.1, -1); btn(0.24, 0.1, -1);
    if (o.standing) body.position.y = o.h / 2;
    P.body = body;
    return g;
  };

  CM3D.model.laptop = function (o = {}) {
    o = Object.assign({ w: 3.04, d: 2.15, base: 0.06, lidT: 0.035, r: 0.09, shell: CM3D.mat.aluminium('#B9BBBF'), screen: null, open: 1.9 }, o);
    const g = new T3.Group(), P = (g.parts = {});
    P.base = mesh(CM3D.flatSlab(o.w, o.d, o.base, o.r, 0.02), o.shell); P.base.position.y = o.base / 2; g.add(P.base);
    const deck = mesh(CM3D.rrPlane(o.w * 0.86, o.d * 0.36, 0.04), CM3D.mat.satin('#151517', { roughness: 0.6 }), false);
    deck.rotation.x = -Math.PI / 2; deck.position.set(0, o.base + 0.0008, -o.d * 0.12); g.add(deck); P.keyboard = deck;
    const pad = mesh(CM3D.rrPlane(o.w * 0.38, o.d * 0.28, 0.04), CM3D.mat.aluminium('#C4C6CA', { roughness: 0.22 }), false);
    pad.rotation.x = -Math.PI / 2; pad.position.set(0, o.base + 0.0008, o.d * 0.29); g.add(pad);
    // lid: pivot on the back edge; lid.rotation.x = -angle (0 closed, 1.9 rad open)
    const hinge = new T3.Group(); hinge.position.set(0, o.base, -o.d / 2); g.add(hinge); P.lid = hinge;
    const lid = mesh(CM3D.flatSlab(o.w, o.d, o.lidT, o.r, 0.012), o.shell); lid.position.set(0, o.lidT / 2, o.d / 2); hinge.add(lid);
    const bezel = mesh(CM3D.rrPlane(o.w - 0.02, o.d - 0.02, 0.06), CM3D.mat.gloss('#050505'), false);
    bezel.rotation.x = Math.PI / 2; bezel.position.set(0, -0.0008, o.d / 2); hinge.add(bezel);
    const sw = o.w - 0.14, sh = o.d - 0.16;
    P.screen = mesh(CM3D.rrPlane(sw, sh, 0.03), o.screen ? CM3D.mat.screen(o.screen) : new T3.MeshBasicMaterial({ color: 0x000000 }), false);
    P.screen.rotation.x = Math.PI / 2; P.screen.position.set(0, -0.0016, o.d / 2 + 0.02); hinge.add(P.screen);
    g.setOpen = a => { hinge.rotation.x = -a; };
    g.setOpen(o.open);
    return g;
  };

  CM3D.model.watch = function (o = {}) {
    o = Object.assign({ w: 0.42, h: 0.5, d: 0.11, r: 0.11, caseMat: CM3D.mat.aluminium('#2B2C30', { roughness: 0.25 }), band: '#2C3E50', screen: null }, o);
    const g = new T3.Group(), P = (g.parts = {});
    const body = new T3.Group(); g.add(body);
    body.add(mesh(CM3D.slab(o.w, o.h, o.d, o.r, 0.04), o.caseMat));
    const glass = mesh(CM3D.rrPlane(o.w - 0.02, o.h - 0.02, o.r - 0.01), CM3D.mat.gloss('#030303'), false);
    glass.position.z = o.d / 2 + 0.0008; body.add(glass);
    P.screen = mesh(CM3D.rrPlane(o.w - 0.07, o.h - 0.07, o.r - 0.035), o.screen ? CM3D.mat.screen(o.screen) : new T3.MeshBasicMaterial({ color: 0x000000 }), false);
    P.screen.position.z = o.d / 2 + 0.0016; body.add(P.screen);
    const crown = mesh(new T3.CylinderGeometry(0.028, 0.028, 0.04, 40), CM3D.mat.chrome('#9A9A9A', { roughness: 0.2 }));
    crown.rotation.z = Math.PI / 2; crown.position.set(o.w / 2 + 0.018, 0.08, 0); body.add(crown); P.crown = crown;
    const bandMat = CM3D.mat.matte(o.band, { roughness: 0.7 });
    for (const s of [1, -1]) {
      const b = mesh(CM3D.rbox(o.w * 0.84, 0.55, 0.035, 0.016), bandMat);
      b.position.set(0, s * (o.h / 2 + 0.26), -0.02); b.rotation.x = s * 0.16; body.add(b);
    }
    body.position.y = o.h / 2 + 0.55;
    P.body = body;
    return g;
  };

  CM3D.model.chip = function (o = {}) {
    o = Object.assign({ size: 1.6, label: null, lid: CM3D.mat.aluminium('#A9ACB1', { roughness: 0.34 }), board: '#0C1A12' }, o);
    const g = new T3.Group(), P = (g.parts = {});
    const s = o.size;
    P.board = mesh(CM3D.rbox(s, 0.06, s, 0.03), CM3D.mat.satin(o.board, { roughness: 0.55 })); P.board.position.y = 0.03; g.add(P.board);
    const goldM = CM3D.mat.gold();
    const pads = new T3.InstancedMesh(new T3.BoxGeometry(0.05, 0.012, 0.05), goldM, 4 * 12);
    let k = 0; const m4 = new T3.Matrix4();
    for (let side = 0; side < 4; side++) for (let i = 0; i < 12; i++) {
      const u = (i - 5.5) * (s * 0.07), e = s / 2 - 0.06;
      const [x, z] = [[u, e], [u, -e], [e, u], [-e, u]][side];
      m4.makeTranslation(x, 0.066, z); pads.setMatrixAt(k++, m4);
    }
    pads.castShadow = true; g.add(pads); P.pads = pads;
    const ls = s * 0.66;
    P.lid = mesh(CM3D.rbox(ls, 0.07, ls, 0.04), o.lid); P.lid.position.y = 0.06 + 0.035; g.add(P.lid);
    if (o.label) {
      const lab = mesh(CM3D.rrPlane(ls - 0.04, ls - 0.04, 0.03), new T3.MeshPhysicalMaterial({ map: o.label, transparent: true, metalness: 0.6, roughness: 0.35 }), false);
      lab.rotation.x = -Math.PI / 2; lab.position.y = 0.06 + 0.0702; g.add(lab); P.label = lab;
    }
    return g;
  };

  CM3D.model.can = function (o = {}) {
    o = Object.assign({ r: 0.33, h: 1.22, label: null, color: '#E23B3B', metal: CM3D.mat.aluminium('#D9DADC', { roughness: 0.22 }) }, o);
    const g = new T3.Group(), P = (g.parts = {});
    const r = o.r, h = o.h;
    const prof = [[0, 0], [r * 0.82, 0], [r * 0.9, 0.012], [r, 0.07], [r, h - 0.11], [r * 0.86, h - 0.03], [r * 0.86, h], [r * 0.8, h - 0.01], [0, h - 0.01]];
    const lathe = new T3.LatheGeometry(prof.map(([x, y]) => new T3.Vector2(x, y)), 72);
    P.shell = mesh(lathe, o.metal); g.add(P.shell);
    const labMat = o.label ? new T3.MeshPhysicalMaterial({ map: o.label, metalness: 0.35, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 })
      : CM3D.mat.gloss(o.color, { metalness: 0.35 });
    P.label = mesh(new T3.CylinderGeometry(r + 0.002, r + 0.002, h - 0.2, 96, 1, true), labMat);
    P.label.position.y = 0.07 + (h - 0.2) / 2 + 0.01; g.add(P.label);
    return g;
  };

  CM3D.model.card = function (o = {}) {
    o = Object.assign({ w: 1.71, h: 1.08, d: 0.016, face: null, color: '#111114', edge: null }, o);
    const g = new T3.Group(), P = (g.parts = {});
    P.body = mesh(CM3D.slab(o.w, o.h, o.d, 0.08, 0.006), o.edge || CM3D.mat.satin(o.color, { roughness: 0.3, metalness: 0.5 })); g.add(P.body);
    if (o.face) {
      P.face = mesh(CM3D.rrPlane(o.w - 0.004, o.h - 0.004, 0.078), new T3.MeshPhysicalMaterial({ map: o.face, metalness: 0.4, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 }), false);
      P.face.position.z = o.d / 2 + 0.0006; g.add(P.face);
    }
    return g;
  };

  /* An app-icon / logo tile; pass a texture as face (CM3D.canvasTex) */
  CM3D.model.tile = function (o = {}) {
    o = Object.assign({ s: 1, d: 0.16, r: 0.24, color: '#22C55E', face: null }, o);
    const g = new T3.Group(), P = (g.parts = {});
    P.body = mesh(CM3D.slab(o.s, o.s, o.d, o.r, 0.05), CM3D.mat.gloss(o.color, { roughness: 0.18 })); g.add(P.body);
    if (o.face) {
      P.face = mesh(CM3D.rrPlane(o.s - 0.02, o.s - 0.02, o.r), new T3.MeshPhysicalMaterial({ map: o.face, transparent: true, roughness: 0.2, clearcoat: 1 }), false);
      P.face.position.z = o.d / 2 + 0.0008; g.add(P.face);
    }
    return g;
  };

  /* Packaging box with a lid; faces: { top, front } textures */
  CM3D.model.box = function (o = {}) {
    o = Object.assign({ w: 1.6, h: 0.5, d: 2.4, color: '#F5F5F7', top: null, front: null }, o);
    const g = new T3.Group(), P = (g.parts = {});
    const m = CM3D.mat.matte(o.color, { roughness: 0.55, clearcoat: 0.3 });
    P.base = mesh(CM3D.rbox(o.w - 0.02, o.h * 0.8, o.d - 0.02, 0.015, 3), m); P.base.position.y = o.h * 0.4; g.add(P.base);
    P.lid = new T3.Group(); P.lid.position.y = o.h * 0.2; g.add(P.lid);
    const lid = mesh(CM3D.rbox(o.w, o.h * 0.8, o.d, 0.015, 3), m); lid.position.y = o.h * 0.4; P.lid.add(lid);
    if (o.top) {
      const tp = mesh(new T3.PlaneGeometry(o.w - 0.01, o.d - 0.01), new T3.MeshPhysicalMaterial({ map: o.top, roughness: 0.5, clearcoat: 0.3 }), false);
      tp.rotation.x = -Math.PI / 2; tp.position.y = o.h * 0.8 + 0.0008; P.lid.add(tp);
    }
    if (o.front) {
      const fp = mesh(new T3.PlaneGeometry(o.w - 0.01, o.h * 0.8 - 0.01), new T3.MeshPhysicalMaterial({ map: o.front, roughness: 0.5 }), false);
      fp.position.set(0, o.h * 0.4, o.d / 2 + 0.0008); P.lid.add(fp);
    }
    return g;
  };

  /* Earbuds charging case: pebble with a hinged lid (P.lid.rotation.x = -angle) */
  CM3D.model.earbuds = function (o = {}) {
    o = Object.assign({ w: 0.62, h: 0.48, d: 0.22, color: '#F4F4F2' }, o);
    const g = new T3.Group(), P = (g.parts = {});
    const m = CM3D.mat.gloss(o.color, { roughness: 0.16 });
    const hb = o.h * 0.68, ht = o.h - hb;
    P.base = mesh(CM3D.rbox(o.w, hb, o.d, Math.min(0.1, o.d / 2 - 0.002), 8), m); P.base.position.y = hb / 2; g.add(P.base);
    P.lid = new T3.Group(); P.lid.position.set(0, hb, -o.d / 2); g.add(P.lid);
    const lid = mesh(CM3D.rbox(o.w, ht, o.d, Math.min(0.1, o.d / 2 - 0.002), 8), m); lid.position.set(0, ht / 2, o.d / 2); P.lid.add(lid);
    const gap = mesh(new T3.BoxGeometry(o.w - 0.02, 0.004, o.d - 0.02), new T3.MeshBasicMaterial({ color: 0x9a9a9a })); gap.position.y = hb; g.add(gap);
    const led = mesh(new T3.CircleGeometry(0.008, 20), CM3D.mat.glow('#3BE36B', 3), false); led.position.set(0, hb * 0.55, o.d / 2 + 0.0006); g.add(led); P.led = led;
    return g;
  };

  /* ---------------- 3D text and logos ---------------- */
  const fonts = {};
  CM3D.font = name => fonts[name] || (fonts[name] = new T3.Font(new T3.TTFLoader().parse(CM3D.bytes(name))));
  CM3D.text3d = function (str, o = {}) {
    o = Object.assign({ font: 'font', size: 0.5, depth: 0.12, bevel: 0.012, curve: 10, mat: CM3D.mat.chrome('#E8E8E8', { roughness: 0.16 }), align: 'center', ls: 0 }, o);
    const f = CM3D.font(o.font);
    const g = new T3.TextGeometry(str, {
      font: f, size: o.size, depth: o.depth, curveSegments: o.curve,
      bevelEnabled: o.bevel > 0, bevelThickness: o.bevel, bevelSize: o.bevel * 0.7, bevelSegments: 4,
    });
    g.computeBoundingBox();
    const bb = g.boundingBox;
    const dx = o.align === 'left' ? -bb.min.x : o.align === 'right' ? -bb.max.x : -(bb.min.x + bb.max.x) / 2;
    g.translate(dx, -(bb.min.y + bb.max.y) / 2, -o.depth / 2);
    return mesh(g, o.mat);
  };
  CM3D.logo3d = function (name, o = {}) {
    o = Object.assign({ size: 1, depth: 0.12, bevel: 0.01, mat: CM3D.mat.chrome('#E8E8E8', { roughness: 0.16 }) }, o);
    const data = new T3.SVGLoader().parse(name.trim().startsWith('<') ? name : CM3D.textOf(name)); // a packed .svg or inline SVG markup
    const geos = [];
    for (const p of data.paths) {
      const fill = p.userData && p.userData.style && p.userData.style.fill;
      if (fill === 'none') continue;
      for (const sh of T3.SVGLoader.createShapes(p)) {
        geos.push(new T3.ExtrudeGeometry(sh, { depth: o.depth * 100, bevelEnabled: o.bevel > 0, bevelThickness: o.bevel * 100, bevelSize: o.bevel * 70, bevelSegments: 3, curveSegments: 16 }));
      }
    }
    if (!geos.length) throw new Error(`no filled shapes in ${name}`);
    const g = T3.BufferGeometryUtils.mergeGeometries(geos.map(x => x.index ? x.toNonIndexed() : x));
    g.scale(1, -1, 1); // SVG y points down
    g.computeBoundingBox();
    const bb = g.boundingBox, k = o.size / Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y);
    g.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -(bb.min.z + bb.max.z) / 2);
    g.scale(k, k, o.depth / ((bb.max.z - bb.min.z) || 1));
    g.computeVertexNormals();
    return mesh(g, o.mat);
  };

  /* ---------------- time: easing, paths, camera ---------------- */
  CM3D.ease = {
    linear: k => k,
    inOut: k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
    out: k => 1 - Math.pow(1 - k, 3),
    in: k => k * k * k,
    expoOut: k => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k)),
    expoInOut: k => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? Math.pow(2, 20 * k - 10) / 2 : (2 - Math.pow(2, -20 * k + 10)) / 2),
    smooth: k => k * k * (3 - 2 * k),
    step: k => (k >= 1 ? 1 : 0),
  };
  /* A value over time through keys [[t, value, { ease, hold }], ...]; value is a number or an array.
     Default ease 'flow': a Catmull-Rom curve that keeps moving through the keys (camera moves
     that never stop dead). Any CM3D.ease name eases that segment and stops at its keys.
     hold: true on a key makes the flow come to rest there. Before the first key and after the
     last, the value holds. */
  CM3D.path = function (keys) {
    const K = keys.map(([t, v, o]) => ({ t, v: Array.isArray(v) ? v.slice() : [v], o: o || {} }));
    const scalar = !Array.isArray(keys[0][1]);
    const n = K.length, dim = K[0].v.length;
    const M = K.map((k, i) => {
      if (i === 0 || i === n - 1 || k.o.hold) return new Array(dim).fill(0);
      const a = K[i - 1], b = K[i + 1];
      return k.v.map((_, d) => (b.v[d] - a.v[d]) / (b.t - a.t));
    });
    const out = v => (scalar ? v[0] : v);
    return {
      keys: K,
      at(t) {
        if (n === 1 || t <= K[0].t) return out(K[0].v.slice());
        if (t >= K[n - 1].t) return out(K[n - 1].v.slice());
        let i = 0;
        while (t > K[i + 1].t) i++;
        const a = K[i], b = K[i + 1], h = b.t - a.t, u = (t - a.t) / h;
        const e = b.o.ease || 'flow';
        if (e !== 'flow') {
          const k = (CM3D.ease[e] || CM3D.ease.inOut)(u);
          return out(a.v.map((x, d) => x + (b.v[d] - x) * k));
        }
        const u2 = u * u, u3 = u2 * u;
        const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
        return out(a.v.map((x, d) => h00 * x + h10 * h * M[i][d] + h01 * b.v[d] + h11 * h * M[i + 1][d]));
      },
    };
  };
  /* Camera keys: [[t, { pos: [x,y,z], look: [x,y,z], fov, roll }, { ease, hold }], ...]
     Returns { at(t) } that places S3.camera. Keys may leave out fov or roll. */
  CM3D.camera = function (S3, keys) {
    const pick = (f, dflt) => CM3D.path(keys.map(([t, k, o]) => [t, k[f] ?? dflt(k), o]));
    const pos = pick('pos', () => [0, 1, 6]);
    const look = pick('look', () => [0, 0.5, 0]);
    let lastFov = S3.o.fov, lastRoll = 0;
    const fov = CM3D.path(keys.map(([t, k, o]) => [t, (lastFov = k.fov ?? lastFov), o]));
    const roll = CM3D.path(keys.map(([t, k, o]) => [t, (lastRoll = k.roll ?? lastRoll), o]));
    const cam = S3.camera;
    return {
      pos, look, fov, roll,
      at(t, drift = 0) {
        const p = pos.at(t), l = look.at(t);
        if (drift) { // slow deterministic hand-held float
          p[0] += drift * (Math.sin(t * 0.71) + 0.5 * Math.sin(t * 1.93 + 1));
          p[1] += drift * 0.7 * (Math.sin(t * 0.53 + 2) + 0.5 * Math.sin(t * 1.37));
        }
        cam.position.set(p[0], p[1], p[2]);
        cam.up.set(0, 1, 0);
        cam.lookAt(l[0], l[1], l[2]);
        const r = roll.at(t);
        if (r) cam.rotateZ(r * Math.PI / 180);
        cam.fov = fov.at(t);
        return cam;
      },
    };
  };
  /* Hard cuts between shots: CM3D.cuts([[0, shotA], [6.2, shotB], ...]).at(t) runs the shot
     whose start is the latest one <= t, with t local or global (local: true). */
  CM3D.cuts = function (list, o = {}) {
    return {
      index: t => { let i = 0; for (let k = 0; k < list.length; k++) if (t >= list[k][0]) i = k; return i; },
      at(t, ...rest) {
        const i = this.index(t);
        const [t0, shot] = list[i];
        return shot.at(o.local ? t - t0 : t, ...rest);
      },
    };
  };
  /* gentle hover: returns an offset, deterministic in t */
  CM3D.float = (t, amp = 0.03, speed = 1, seed = 0) => amp * Math.sin(t * 1.1 * speed + seed * 2.1) + amp * 0.35 * Math.sin(t * 2.3 * speed + seed);
  /* fit: the camera distance that makes a bounding sphere fill `fill` of the frame height */
  CM3D.fitDistance = (obj, fov, fill = 0.6) => {
    const s = new T3.Box3().setFromObject(obj).getBoundingSphere(new T3.Sphere());
    return s.radius / Math.tan((fov * Math.PI / 180) / 2) / fill;
  };
  /* fade a whole object: sets transparent + opacity on its materials (clones them once) */
  CM3D.opacity = (obj, a) => {
    obj.traverse(o => {
      if (!o.isMesh) return;
      if (!o.userData.ownMat) { o.material = o.material.clone(); o.userData.ownMat = true; o.userData.baseOpacity = o.material.opacity; }
      o.material.transparent = a < 1 || o.userData.baseOpacity < 1;
      o.material.opacity = o.userData.baseOpacity * a;
      o.visible = a > 0.001;
    });
  };

  /* ---------------- HTML titles over the 3D frame ---------------- */
  /* CM3D.text('Pro.<br>Beyond.', { x: 0.5, y: 0.2, size: 120, weight: 700, color, gradient: ['#fff', '#8a8a8f'],
     align: 'center', ls: '-0.04em', words: true }) -> element. x, y are fractions of the frame. */
  CM3D.text = function (html, o = {}) {
    o = Object.assign({ x: 0.5, y: 0.5, size: 96, weight: 700, color: 'var(--ink)', align: 'center', ls: '-0.035em', lh: 1.04, words: false, gradient: null, width: null }, o);
    const fx = CM.els.fx;
    const el = CM.h('div', fx, {
      position: 'absolute', left: (o.x * CM.W) + 'px', top: (o.y * CM.H) + 'px', fontSize: o.size + 'px',
      fontWeight: o.weight, lineHeight: o.lh, letterSpacing: o.ls, color: o.color, textAlign: o.align,
      whiteSpace: o.width ? 'normal' : 'nowrap', width: o.width ? o.width + 'px' : 'auto',
      transformOrigin: '50% 50%', display: 'none', fontFeatureSettings: '"ss01", "cv11"',
    });
    el.dataset.pre = `translate(${o.align === 'center' ? '-50%' : o.align === 'right' ? '-100%' : '0'}, -50%)`;
    el.innerHTML = html;
    if (o.words) {
      const walk = node => {
        for (const c of [...node.childNodes]) {
          if (c.nodeType === 3) {
            const frag = document.createDocumentFragment();
            for (const part of c.textContent.split(/(\s+)/)) {
              if (!part) continue;
              if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); continue; }
              const s = document.createElement('span'); s.className = 'w'; s.textContent = part; frag.appendChild(s);
            }
            node.replaceChild(frag, c);
          } else if (c.nodeType === 1 && c.tagName !== 'BR') walk(c);
        }
      };
      walk(el);
      el._words = [...el.querySelectorAll('span.w')];
    }
    if (o.gradient) {
      const tg = el._words || [el];
      for (const w of tg) {
        w.style.backgroundImage = `linear-gradient(180deg, ${o.gradient.join(', ')})`;
        w.style.webkitBackgroundClip = 'text'; w.style.backgroundClip = 'text'; w.style.color = 'transparent';
      }
    }
    return el;
  };
  /* Show an element from t0 to t1: fades in with a rise and an unblur, out with a blur.
     o: { in: 0.7, out: 0.45, rise: 28, blur: 14, scale: 0.04, stagger: 0.08 (words), outRise: -10 } */
  CM3D.show = function (el, t, t0, t1, o = {}) {
    o = Object.assign({ in: 0.7, out: 0.45, rise: 28, blur: 14, scale: 0.04, stagger: 0.08, outRise: -10 }, o);
    const on = t >= t0 - 1e-6 && t <= t1 + 1e-6;
    el.style.display = on ? 'block' : 'none';
    if (!on) return 0;
    const pOut = c01((t - (t1 - o.out)) / o.out), eo = CM3D.ease.inOut(pOut);
    const one = (node, start) => {
      const pi = CM3D.ease.expoOut(c01((t - start) / o.in));
      const a = pi * (1 - eo);
      node.style.opacity = a.toFixed(4);
      const y = (1 - pi) * o.rise + eo * o.outRise, s = 1 + (1 - pi) * o.scale;
      node.style.transform = `${node === el ? el.dataset.pre : ''} translateY(${y.toFixed(2)}px) scale(${s.toFixed(4)})`;
      const b = (1 - pi) * o.blur + eo * o.blur;
      node.style.filter = b > 0.05 ? `blur(${b.toFixed(2)}px)` : 'none';
    };
    if (el._words) {
      el.style.opacity = '1'; el.style.filter = 'none';
      el.style.transform = el.dataset.pre;
      el._words.forEach((w, i) => one(w, t0 + i * o.stagger));
    } else one(el, t0);
    return 1 - eo;
  };
})();
