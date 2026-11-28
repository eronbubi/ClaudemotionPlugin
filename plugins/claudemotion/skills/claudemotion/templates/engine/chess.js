/* Claudemotion chess: plays back a game analysed by scripts/chess_game.py
 * (chess/game.js -> window.GAME) as a pure function of t.
 *
 *   const G = window.GAME;
 *   const tl = CM.chessTimeline(G, { intro: 3, outro: 4 });   // per-move timing by quality
 *   CM.timeline(tl.T);
 *   const board = new CM.ChessBoard(parent, { x, y, size, game: G });
 *   ...in seek(t): const st = tl.at(t); board.render(t, st);
 *
 * Move qualities (own badges, standard annotation symbols):
 *   brilliant !!  great !  best *  excellent  good  book  inaccuracy ?!  mistake ?  blunder ??
 */
(function () {
  'use strict';
  const { c01, S } = CM;

  CM.CHESS_CLASS = {
    brilliant:  { name: 'Brilliant',  sym: '!!', col: '#22D3EE', dur: 5.0 },
    great:      { name: 'Great',      sym: '!',  col: '#3B82F6', dur: 4.0 },
    best:       { name: 'Best',       sym: '★', col: '#22C55E', dur: 3.5 },
    excellent:  { name: 'Excellent',  sym: '+',  col: '#4ADE80', dur: 3.0 },
    good:       { name: 'Good',       sym: '✓', col: '#A3E635', dur: 2.5 },
    book:       { name: 'Book',       sym: 'B',  col: '#B08968', dur: 1.5 },
    inaccuracy: { name: 'Inaccuracy', sym: '?!', col: '#FACC15', dur: 2.0 },
    mistake:    { name: 'Mistake',    sym: '?',  col: '#FB923C', dur: 1.5 },
    blunder:    { name: 'Blunder',    sym: '??', col: '#EF4444', dur: 1.0 },
  };

  /* timeline: intro, one slot per move (length by quality), outro */
  CM.chessTimeline = function (game, o = {}) {
    const intro = o.intro ?? 3, outro = o.outro ?? 4, durOf = o.dur || (m => CM.CHESS_CLASS[m.cls].dur);
    const starts = [];
    let t = intro;
    game.moves.forEach(m => { starts.push(t); t += durOf(m); });
    const end = t;
    return {
      starts, intro, end, T: end + outro,
      /* k = index of the move playing (or last played), p = seconds into it, -1 before the first */
      at(tt) {
        let k = -1;
        for (let i = 0; i < starts.length; i++) if (tt >= starts[i]) k = i;
        return { k, p: k >= 0 ? tt - starts[k] : tt - intro, over: tt >= end };
      },
    };
  };

  /* pieces: simple, consistent silhouettes on a 45 x 45 grid */
  const PIECE = {
    P: '<circle cx="22.5" cy="14.5" r="5.6"/><path d="M15.5 33.5 C16.5 26 19.5 21.5 22.5 21.5 C25.5 21.5 28.5 26 29.5 33.5 Z"/><rect x="12.5" y="33" width="20" height="5.5" rx="2.2"/>',
    R: '<rect x="12" y="33" width="21" height="5.5" rx="2.2"/><path d="M15.5 33 L16.5 18 H28.5 L29.5 33 Z"/><path d="M13.5 9 H18 V12.5 H20.6 V9 H24.4 V12.5 H27 V9 H31.5 V18 H13.5 Z"/>',
    N: '<rect x="12" y="33" width="21" height="5.5" rx="2.2"/><path d="M14.5 33 C14.5 28.5 16.5 25.5 19.5 22.8 C20.6 21.8 20 20.3 18.6 20.8 L13.8 22.8 C11.6 23.6 9.6 21.9 10.4 19.7 L12.2 15.6 C13.8 12.2 16.2 9.6 19.2 8.4 L20.4 4.8 L22.6 8.2 C28.4 9.2 31.6 13.8 31.6 20.5 C31.6 25 31 28.5 31 33 Z"/><circle class="dt" cx="18.6" cy="13.6" r="1.25"/>',
    B: '<rect x="12" y="33" width="21" height="5.5" rx="2.2"/><path d="M16 33 C16 29 17.5 26.8 19.8 25.6 C16.6 23.6 15.6 19.8 17.2 16.4 C18.6 13.4 20.8 11.4 22.5 10.2 C24.2 11.4 26.4 13.4 27.8 16.4 C29.4 19.8 28.4 23.6 25.2 25.6 C27.5 26.8 29 29 29 33 Z"/><circle cx="22.5" cy="7.4" r="2.6"/><path class="ln" d="M25.2 14.6 L21.4 20.2"/>',
    Q: '<rect x="11" y="33" width="23" height="5.5" rx="2.2"/><path d="M13.2 33 L10.6 15.2 L17.4 25.4 L22.5 12.6 L27.6 25.4 L34.4 15.2 L31.8 33 Z"/><circle cx="10.6" cy="13" r="2.4"/><circle cx="22.5" cy="10.4" r="2.4"/><circle cx="34.4" cy="13" r="2.4"/>',
    K: '<rect x="11" y="33" width="23" height="5.5" rx="2.2"/><path d="M13.4 33 C12.4 28.6 10.4 24.6 11.2 21.2 C12.4 16.6 17.6 16.4 22.5 21.4 C27.4 16.4 32.6 16.6 33.8 21.2 C34.6 24.6 32.6 28.6 31.6 33 Z"/><path class="cr" d="M22.5 5.2 V16.4 M18.4 9.4 H26.6"/>',
  };
  const lum = hex => { const [r, g, b] = CM.rgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  function pieceSVG(type, fill) {
    const stroke = lum(fill) > 0.55 ? '#1A1A1A' : '#F5F5F5';
    return `<svg viewBox="0 0 45 45" width="100%" height="100%" style="display:block;overflow:visible"><g fill="${fill}" stroke="${stroke}" stroke-width="1.4" stroke-linejoin="round">${PIECE[type]
      .replace('class="dt"', `fill="${stroke}" stroke="none"`)
      .replace('class="ln"', `fill="none" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round"`)
      .replace('class="cr"', `fill="none" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round"`)}</g></svg>`;
  }

  const sqIndex = name => (name.charCodeAt(0) - 97) + 8 * (Number(name[1]) - 1);   // a1 = 0, as in python-chess

  CM.ChessBoard = class {
    constructor(parent, o) {
      this.g = o.game; this.size = o.size; this.sq = o.size / 8; this.flip = !!o.flip;
      this.colors = o.colors || this.g.colors;
      const light = o.light || '#EDEAE4', dark = o.dark || '#B9B3A8';
      this.root = CM.h('div', parent, { position: 'absolute', left: o.x + 'px', top: o.y + 'px', width: o.size + 'px', height: o.size + 'px', borderRadius: (o.radius ?? 18) + 'px', overflow: 'hidden', boxShadow: o.shadow || '0 24px 70px rgba(0,0,0,0.35)' });
      this.tints = [];
      for (let i = 0; i < 64; i++) {
        const [x, y] = this.xy(i), lightSq = ((i % 8) + Math.floor(i / 8)) % 2 === 1;
        const s = CM.h('div', this.root, { position: 'absolute', left: x + 'px', top: y + 'px', width: this.sq + 'px', height: this.sq + 'px', background: lightSq ? light : dark });
        this.tints.push(CM.h('div', s, { position: 'absolute', inset: '0', opacity: '0' }));
        const f = i % 8, r = Math.floor(i / 8), lab = { position: 'absolute', fontSize: (this.sq * 0.17) + 'px', fontWeight: 600, color: lightSq ? dark : light };
        if (r === (this.flip ? 7 : 0)) CM.h('div', s, { ...lab, right: '5px', bottom: '3px' }, 'abcdefgh'[f]);
        if (f === (this.flip ? 7 : 0)) CM.h('div', s, { ...lab, left: '5px', top: '3px' }, String(r + 1));
      }
      this.trail = CM.svg('svg', this.root, { width: o.size, height: o.size, viewBox: `0 0 ${o.size} ${o.size}` });
      Object.assign(this.trail.style, { position: 'absolute', left: '0', top: '0', pointerEvents: 'none' });
      this.trailPath = CM.svg('path', this.trail, { fill: 'none', 'stroke-width': this.sq * 0.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      this.trailHead = CM.svg('circle', this.trail, { r: this.sq * 0.16 });
      this.layer = CM.h('div', this.root, { position: 'absolute', inset: '0' });
      this.pool = Array.from({ length: 34 }, () => { const e = CM.h('div', this.layer, { position: 'absolute', width: this.sq + 'px', height: this.sq + 'px', display: 'none' }); e._k = ''; return e; });
      this.badge = CM.h('div', this.root, { position: 'absolute', width: this.sq * 0.46 + 'px', height: this.sq * 0.46 + 'px', borderRadius: '50%', display: 'none', alignItems: 'center', justifyContent: 'center', fontSize: this.sq * 0.24 + 'px', fontWeight: 700, color: '#FFFFFF', boxShadow: '0 3px 10px rgba(0,0,0,0.35)', zIndex: 5, letterSpacing: '-0.04em' });
    }
    xy(i) { const f = i % 8, r = Math.floor(i / 8); return this.flip ? [(7 - f) * this.sq, r * this.sq] : [f * this.sq, (7 - r) * this.sq]; }
    center(name) { const [x, y] = this.xy(sqIndex(name)); return [x + this.sq / 2, y + this.sq / 2]; }
    put(el, code, x, y, op = 1, scale = 1) {
      if (el._k !== code) { el.innerHTML = pieceSVG(code[1], this.colors[code[0]]); el._k = code; }
      el.style.display = 'block';
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(4)})`;
      el.style.opacity = op.toFixed(3);
    }
    /* st from chessTimeline.at(t) */
    render(t, st) {
      const G = this.g, k = st.k, m = k >= 0 && k < G.moves.length ? G.moves[k] : null;
      const SLIDE = 0.42;
      let board, moving = null;
      if (!m) board = G.start;
      else if (st.p < SLIDE && !st.over) { board = m.before; moving = m; }
      else board = k + 1 < G.moves.length ? G.moves[k + 1].before : G.final;
      let n = 0;
      const s = moving ? S(st.p, 16, 0.9) : 1, lift = moving ? Math.sin(Math.PI * c01(st.p / SLIDE)) : 0;
      board.forEach((code, i) => {
        if (!code) return;
        const [x, y] = this.xy(i);
        if (moving) {
          const name = String.fromCharCode(97 + i % 8) + (Math.floor(i / 8) + 1);
          if (name === moving.from || (moving.castle && name === moving.castle[0])) {
            const to = name === moving.from ? moving.to : moving.castle[1];
            const [tx, ty] = this.xy(sqIndex(to));
            const promo = name === moving.from && moving.promotion && s > 0.95 ? code[0] + moving.promotion : code;
            this.put(this.pool[n++], promo, x + (tx - x) * s, y + (ty - y) * s, 1, 1 + 0.12 * lift);
            this.pool[n - 1].style.zIndex = 3;
            return;
          }
          if (name === moving.to || name === moving.ep) { this.put(this.pool[n++], code, x, y, 1 - c01((st.p - 0.25) / 0.17)); this.pool[n - 1].style.zIndex = 1; return; }
        }
        this.put(this.pool[n++], code, x, y); this.pool[n - 1].style.zIndex = 2;
      });
      for (; n < this.pool.length; n++) this.pool[n].style.display = 'none';
      /* trail, tinted squares and the badge in the colour of the move's quality */
      this.tints.forEach(e => { e.style.opacity = '0'; });
      if (m && !st.over) {
        const C = CM.CHESS_CLASS[m.cls];
        const [fx, fy] = this.center(m.from), [tx, ty] = this.center(m.to);
        let d = `M${fx} ${fy} L${tx} ${ty}`;
        if (m.piece === 'N') {   // knights travel in an L: the long leg first
          const dx = Math.abs(tx - fx), dy = Math.abs(ty - fy);
          d = dx > dy ? `M${fx} ${fy} L${tx} ${fy} L${tx} ${ty}` : `M${fx} ${fy} L${fx} ${ty} L${tx} ${ty}`;
        }
        const draw = c01(S(st.p, 14, 1));
        this.trailPath.setAttribute('d', d);
        this.trailPath.setAttribute('pathLength', '1');
        this.trailPath.style.stroke = C.col;
        this.trailPath.style.strokeDasharray = '1 1';
        this.trailPath.style.strokeDashoffset = (1 - draw).toFixed(4);
        this.trailPath.style.opacity = '0.78';
        this.trailHead.setAttribute('cx', fx); this.trailHead.setAttribute('cy', fy);
        this.trailHead.style.fill = C.col; this.trailHead.style.opacity = '0.85';
        [m.from, m.to].forEach((nm, j) => { const e = this.tints[sqIndex(nm)]; e.style.background = C.col; e.style.opacity = (j ? 0.42 : 0.28).toFixed(2); });
        const bp = c01(S(st.p - 0.22, 20, 0.7));
        const [bx, by] = this.xy(sqIndex(m.to));
        Object.assign(this.badge.style, { display: bp > 0.01 ? 'flex' : 'none', left: (bx + this.sq * 0.66) + 'px', top: (by - this.sq * 0.08) + 'px', background: C.col, transform: `scale(${(0.3 + 0.7 * bp).toFixed(4)})`, opacity: c01(bp * 1.5).toFixed(3) });
        this.badge.textContent = C.sym;
      } else {
        this.trailPath.style.opacity = '0'; this.trailHead.style.opacity = '0'; this.badge.style.display = 'none';
      }
    }
  };

  /* win chance after move k (white's view, 0-100), eased between moves */
  CM.chessWin = function (game, tl, t) {
    let w = 50;
    game.moves.forEach((m, i) => { const s = c01(S(t - tl.starts[i] - 0.3, 7, 1)); w += (m.winWhite - (i ? game.moves[i - 1].winWhite : 50)) * s; });
    return Math.max(0, Math.min(100, w));
  };
})();
