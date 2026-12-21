/* The scenes of the example film: one mood shot, two dialogue shots, a creature, a power-up, a dash, a blow, a calm ending. */
(function () {
  const A = CM.anime, { world, fx, text, pose, mix, ramp, path } = A;

  /* mood: a roof in the evening, wind, a small figure in a large sky */
  A.scene('roof', F => {
    const t = F.on(2); world.rooftop(F, { time: 'sunset', seed: 4 });
    F.par(1, () => { F.g.fillStyle = 'rgba(70,30,70,0.34)'; F.g.beginPath(); F.g.ellipse(-430, 412, 150, 15, 0, 0, 7); F.g.fill(); F.act('mio', { ...pose.relaxed(), x: -430, y: 414, s: 0.70, anchor: 'feet', yaw: 0.55, look: [0.6, -0.4], expr: 'calm', wind: 0.55 + 0.2 * Math.sin(t), light: 'sunset' }); });
    fx.petals(F, { n: 26, wind: 0.8, colors: ['#FFD9C0', '#F7A08C', '#FFE9D0'] });
  });

  /* dialogue: a face close to the camera, the sky behind it out of focus */
  A.scene('mio', F => {
    const t = F.t, turn = ramp(t, 1.5, 1.9, 'ease'); world.sky(F, { time: 'sunset', seed: 7, horizon: 0.42 });
    F.par(1, () => F.act('mio', { crop: 'bust', x: -150, y: 40, s: 2.7, yaw: mix(0.62, 0.18, A.on(turn, 1)), pitch: mix(0.12, 0.02, turn), look: [mix(0.8, 0, turn), mix(-0.5, 0, turn)], expr: ['calm', 'shock', ramp(t, 1.9, 2.05)], mouth: F.say('mio').on ? undefined : t > 1.9 ? 'u' : 'close', wind: mix(0.5, 0.95, turn), light: 'sunset' }));
    fx.petals(F, { n: 12, wind: 1.1, s: 2, colors: ['#FFD9C0', '#F7A08C'] });
  });

  /* the creature: the night itself, standing behind the town */
  const beast = (F, x, y, h, open) => { const g = F.g; fx.aura(F, { x, y, w: h * 0.95, h, power: 1, a: 1, colors: ['#1C0E38', '#120826', '#07030F'], seed: 6 }); for (const s of [-1, 1]) { const ex = x + s * h * 0.10, ey = y - h * 0.74; g.save(); g.translate(ex, ey); g.rotate(s * 0.32); g.fillStyle = '#FF4A5E'; g.beginPath(); g.ellipse(0, 0, h * 0.062, h * 0.030 * open, 0, 0, 7); g.fill(); g.fillStyle = '#FFE6D8'; g.beginPath(); g.ellipse(0, 0, h * 0.030, h * 0.014 * open, 0, 0, 7); g.fill(); g.restore(); } };
  A.scene('beast', F => {
    const t = F.t, up = ramp(t, 0.1, 0.9, 'out'); world.sky(F, { time: 'dusk', seed: 9, horizon: 0.36, sun: false, drift: 60 });
    F.par(0.2, () => beast(F, 120, mix(1500, 760, up), 1300, A.shape((t - 0.7) / 0.12, 'snap')));
    world.skyline(F, world.times.dusk, { time: 'dusk' }, 1, F.hh * 0.72, 300, 0.4, 0.9); F.par(0.4, () => world.haze(F, world.times.dusk, F.hh * 1.2, 380, 0.7));
    if (t > 0.72 && t < 0.95 || t > 1.2 && t < 1.42) { fx.bolt(F, [-520, -620], [-300, 300], { w: 15, glow: '#C04CFF', color: '#F0C8FF', seed: 2 }); fx.bolt(F, [700, -620], [560, 260], { w: 11, glow: '#C04CFF', color: '#F0C8FF', seed: 5 }); }
  });

  /* low angle, scarf in the storm */
  A.scene('ren', F => {
    const t = F.t; world.sky(F, { time: 'dusk', seed: 12, horizon: 0.5, sun: false, drift: 90 }); fx.embers(F, { n: 24, wind: 0.5, colors: ['#FFB0C0', '#B06CFF', '#FFE0F0'] });
    F.par(1, () => F.act('ren', { crop: 'bust', x: 190, y: 10, s: 2.35, yaw: mix(-0.2, -0.62, ramp(t, 0.2, 0.7, 'snap')), pitch: 0.12, look: [-0.5, 0], expr: 'determined', wind: 0.9 + 0.2 * Math.sin(t * 5), light: 'dusk' }));
    fx.streaks(F, { n: 12, ang: -8, v: -4200, a: 0.35, color: '#F4D8FF', len: 1.4 });
  });

  /* power: everything rises */
  A.scene('power', F => {
    const g = F.g, t = F.t, p = ramp(t, 0.35, 1.5, 'in'); world.wasteland(F, { time: 'dusk', color: '#7A6488', seed: 3 });
    F.par(1, () => {
      g.fillStyle = `rgba(255,190,90,${0.30 * p})`; g.beginPath(); g.ellipse(0, 400, 700 * p + 60, 90 * p + 10, 0, 0, 7); g.fill();
      fx.aura(F, { x: 0, y: 430, w: 560, h: 1010, power: p, colors: ['#E8622C', '#FFB43C', '#FFF3B8'], seed: 3 });
      const R = A.rng(4); for (let i = 0; i < 16; i++) { const u = (t * R.range(0.2, 0.5) + R()) % 1, x = R.range(-760, 760), s = R.range(8, 26) * p, y = 400 - u * 620; g.save(); g.translate(x, y); g.rotate(t * 2 + i); g.fillStyle = '#3A2C44'; g.fillRect(-s, -s * 0.7, s * 2, s * 1.4); g.fillStyle = '#8A6C80'; g.fillRect(-s, -s * 0.7, s * 1.3, s * 0.8); g.restore(); }
      F.act('ren', { ...pose.mix('stand', 'charge', ramp(t, 0.1, 0.45, 'snap')), x: 0, y: 420, s: 0.74, anchor: 'feet', yaw: 0.12, pitch: mix(-0.25, 0.1, ramp(t, 0.9, 1.3)), expr: ['grit', 'shout', ramp(t, 1.0, 1.1)], power: p, blink: 0, wind: 0.25 * Math.sin(t * 9), lagY: -150 * p, light: 'fire' }, { on: 1 });
    });
    if (p > 0.5) fx.focus(F, { y: -60, r: 560, color: '#FFF2C8', a: 0.75 * (p - 0.5) * 2, n: 80 });
  });

  /* the eyes, a slit of picture */
  A.scene('eyes', F => {
    const g = F.g; fx.rush(F, { colors: ['#3A1420', '#C8502C', '#FFD27A'], ang: 0 });
    g.save(); g.beginPath(); g.rect(-F.hw, -215, F.hw * 2, 430); g.clip(); g.fillStyle = '#5A2A2C'; g.fillRect(-F.hw, -215, F.hw * 2, 430);
    F.par(1, () => F.act('ren', { crop: 'head', x: -10, y: -62, s: 5.6, yaw: 0.1, expr: 'determined', brow: 1, lift: -7, wind: 0.5, blink: 0, light: 'fire', rim: 0 })); g.restore();
    g.fillStyle = '#FFF6DC'; g.fillRect(-F.hw, -221, F.hw * 2, 8); g.fillRect(-F.hw, 213, F.hw * 2, 8);
  });

  /* the dash: the world is only lines */
  A.scene('dash', F => {
    const t = F.t; fx.rush(F, { colors: ['#1A0E38', '#7A3C9C', '#FFC070'], ang: -7, v: -7600 });
    const at = u => [path(u, [[0, -1500], [0.3, -160, 'out'], [1.0, 60, 'linear'], [1.4, 1700, 'in']]), path(u, [[0, 330], [0.3, 60, 'out'], [1.4, -170, 'ease']])];
    for (let i = 4; i >= 1; i--) { const [x, y] = at(t - i * 0.03); F.act('ren', { ...pose.dash(), x, y, s: 0.95, yaw: 0.6, expr: 'shout', wind: -1.1, light: 'fire', fill: '#FFB43C', alpha: 0.32 - i * 0.05 }, { on: 1 }); }
    const [x, y] = at(t); F.act('ren', { ...pose.dash(), x, y: y + 4 * Math.sin(t * 60), s: 0.95, yaw: 0.6, expr: 'shout', wind: -1.1, ...A.lag(at, t), light: 'fire' }, { on: 1 });
    fx.streaks(F, { n: 16, ang: -7, v: -9800, w: 2.2, color: '#FFF3D8', a: 0.8, seed: 5 });
  });

  /* the blow */
  A.scene('blow', F => {
    const g = F.g, t = F.t, h = 0.5; world.sky(F, { time: 'dusk', seed: 15, horizon: 0.7, sun: false, drift: 140 });
    const gone = ramp(t, h + 0.25, 1.5, 'out'); g.save(); g.globalAlpha = 1 - gone; g.translate(560 + gone * 420, 0); g.scale(1 + gone * 0.5, 1 + gone * 0.5); g.translate(-560, 0); beast(F, 560, 760, 1300, t > h ? 0.25 : 1); g.restore();
    if (t > h) { const q = g.createRadialGradient(300, -30, 0, 300, -30, 1500); q.addColorStop(0, `rgba(255,240,190,${0.95 * ramp(t, h, 1.2, 'out')})`); q.addColorStop(0.5, `rgba(255,170,90,${0.62 * ramp(t, h, 1.3, 'out')})`); q.addColorStop(1, 'rgba(255,150,90,0)'); g.fillStyle = q; g.fillRect(-F.hw * 1.4, -F.hh * 1.4, F.hw * 2.8, F.hh * 2.8); }
    F.par(1, () => {
      F.act('ren', { ...pose.seq(t, [[0, 'dash'], [0.16, 'windup', 'out'], [0.38, 'windup'], [h, 'punch', 'snap']]), x: path(t, [[0, -900], [0.18, -470, 'out'], [0.38, -500, 'ease'], [h, -210, 'snap'], [2.6, -170, 'out']]), y: 190, s: 1.0, yaw: 0.6, expr: t < h ? 'grit' : 'shout', wind: t < h ? -0.5 : -1.1, light: 'fire' }, { on: t > h - 0.13 && t < h + 0.2 ? 1 : 2 });
      fx.hit(F, { x: 300, y: -30, e: (t - h) / 0.75, s: 1.7 }); fx.ring(F, { x: 300, y: -30, e: (t - h - 0.17) / 0.6, r: 1000, w: 60, flat: 0.86, color: '#FFF3C8' }); fx.ring(F, { x: 300, y: -30, e: (t - h - 0.27) / 0.7, r: 1250, w: 34, flat: 0.86, color: '#FFC46A' });
      fx.dust(F, { x: 300, y: 60, e: (t - h - 0.1) / 1.5, s: 1.8, n: 16, colors: ['#FFE6C0', '#C88C80'], dir: -20 }); fx.debris(F, { x: 300, y: 0, t: t - h, colors: ['#6A4A7A', '#2A1840'], n: 22 });
    });
    if (t > h && t < h + 0.8) fx.focus(F, { x: 300, y: -30, r: 520, color: '#FFFFFF', a: 0.8 * (1 - (t - h) / 0.8) });
    text.attack(F, 'FIRST LIGHT!', { t0: h + 0.34, x: 0, y: F.hh * 0.56, size: 250, d: 1.7, color: '#FFD23C', line: '#3A1420', outer: '#FFFFFF' });
  });

  /* morning: two people, nothing else to do */
  A.scene('morning', F => {
    const t = F.t; world.sea(F, { time: 'dawn', seed: 5, y: 0.10 }); fx.motes(F, { n: 26, color: '#FFF2CC' });
    F.par(1, () => {
      F.act('ren', { crop: 'bust', x: 330, y: 80, s: 1.55, yaw: mix(0.4, -0.5, ramp(t, 1.0, 1.35, 'ease')), look: [-0.3, 0], expr: ['calm', 'soft', ramp(t, 1.2, 1.5)], wind: 0.22, light: 'sunset' });
      F.act('mio', { crop: 'bust', x: -330, y: 170, s: 1.45, yaw: mix(0.2, 0.55, ramp(t, 0.2, 0.5, 'ease')), look: [0.5, -0.2], expr: ['soft', 'happy', ramp(t, 0.9, 1.1)], wind: 0.25, light: 'sunset' });
    });
    fx.petals(F, { n: 18, wind: 0.5 });
  });

  A.scene('title', F => {
    world.sky(F, { time: 'dawn', seed: 21, horizon: 0.62, clouds: 6 }); fx.rays(F, { x: F.hw * 0.6, y: F.hh * 1.0, ang: 235, a: 0.22 }); fx.petals(F, { n: 30, wind: 0.7 });
    text.title(F, 'FIRST LIGHT', { t0: 0.35, x: -70, y: -20, size: 250, max: F.hw * 1.5, color: ['#FF8A5C', '#E2436C'], line: '#FFFFFF', outer: '#5A2A5C' });
    text.vertical(F, 'はじまりの光', F.hw * 0.86, -300, 76, { t0: 1.0, color: '#FFFFFF', line: '#5A2A5C' });
  });
})();
