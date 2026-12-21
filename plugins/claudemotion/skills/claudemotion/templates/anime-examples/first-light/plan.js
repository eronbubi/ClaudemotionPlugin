window.ANIME = {
  w: 1920, h: 1080, dur: 25.6, beat: 0.5, fadeIn: 0.6, fadeOut: 1.0,
  look: { bloom: 0.32, vignette: 0.26, grain: 0.05 },
  shots: [
    { t: 0, scene: 'roof', cam: { y: [[0, -150], [2.8, 0, 'ease']], s: [[0, 1.02], [3.6, 1.1, 'linear']] }, snd: [[0.4, 'gust', 0.8], [2.4, 'cloth', 0.6]] },
    { t: 3.6, scene: 'mio', cam: { s: [[0, 1], [3, 1.06, 'linear']] }, snd: [[1.5, 'gust', 0.9], [1.95, 'cloth', 0.7]] },
    { t: 6.6, scene: 'beast', trans: 'smash', cam: { y: [[0, 60], [1.6, -30, 'ease']], s: [[0, 1], [1.6, 1.07, 'linear']] }, hits: [{ t: 0.72, shake: 30, flash: 0.8, sound: 'boom' }, { t: 1.2, shake: 16, sound: 'spark' }], snd: [[0.05, 'sub', 0.9], [0.74, 'spark', 1]] },
    { t: 8.4, scene: 'ren', cam: { x: [[0, 60], [2.6, -20, 'linear']], s: 1.02 }, snd: [[0.1, 'gust', 1], [0.25, 'cloth', 0.9]] },
    { t: 11, scene: 'power', cam: { s: [[0, 0.98], [2.4, 1.16, 'in']] }, hits: [{ t: 1.05, shake: 22, flash: 0.35, sound: 'burst' }], snd: [[0.05, 'charge', 1], [0.5, 'step', 0.8], [1.5, 'spark', 0.6]] },
    { t: 13.4, scene: 'eyes', trans: 'smash', cam: { x: [[0, 30], [0.7, -30, 'linear']] }, snd: [[0, 'slash', 0.7]] },
    { t: 14.1, scene: 'dash', trans: 'whip', dir: 1, still: true, snd: [[0.1, 'burst', 0.7], [0.9, 'whoosh', 1], [1.05, 'rev', 0.8]] },
    { t: 15.5, scene: 'blow', cam: { x: [[0, -60], [0.5, 40, 'ease'], [2.7, 80, 'linear']], s: [[0, 1.12], [0.42, 1.18, 'ease'], [0.55, 0.96, 'snap'], [2.7, 0.92, 'linear']] }, hits: [{ t: 0.5, shake: 60, punch: 0.1, impact: 4, flash: 0.9, x: 300, y: -30, color: '#FFB43C' }, { t: 0.84, shake: 18, sound: 'slam' }], snd: [[0.3, 'cloth', 0.8], [0.52, 'burst', 1], [0.9, 'debris', 0.8]] },
    { t: 18.2, scene: 'morning', trans: 'white', transD: 0.9, cam: { x: [[0, -40], [3, 30, 'ease']], s: 1.02 }, snd: [[0.9, 'air', 0.8], [2, 'cloth', 0.4]] },
    { t: 21.8, scene: 'title', trans: 'dissolve', cam: { y: [[0, 60], [3.8, -20, 'out']], s: 1.03 }, snd: [[0.2, 'gust', 0.6], [0.4, 'paper', 0.5], [0.6, 'tink', 0.4], [1.0, 'shimmer', 0.7]] },
  ],
  lines: [
    { who: 'mio', t: 4.1, d: 1.2, text: '風が、変わった。', sub: 'The wind just changed.' },
    { who: 'ren', t: 9.0, d: 1.2, text: '下がってろ。', sub: 'Stay behind me.' },
    { who: 'ren', t: 11.9, d: 1.5, text: '夜を、終わらせる！', sub: "I'm ending this night!", loud: true },
    { who: 'mio', t: 19.3, d: 2.0, text: 'おはよう、レン。朝だよ。', sub: "Good morning, Ren. The sun's up." },
  ],
};
