// Moteur de volley : règles, ballon, joueurs, IA. Aucun affichage ici.
// Unités : mètres, secondes. Équipe 0 en z>0 (côté caméra), équipe 1 en z<0. y vers le haut.
export const DT = 1 / 60, NET = 2.43, BR = 0.16;
const PG = 11, BG = 9.6, REACH = 2.08;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, hyp = Math.hypot;
export const ROLES = { P: 'Passeur', R: 'Réceptionneur-attaquant', C: 'Central', O: 'Pointu', L: 'Libéro' };
export const STATS = ['attaque', 'passe', 'defense', 'service', 'contre', 'saut', 'vitesse'];
export const DIFF = [
  { n: 'Facile', st: 34, react: .42, q: .52, noise: 1.5, serveErr: .13, smart: .15, assist: 1 },
  { n: 'Normal', st: 50, react: .34, q: .66, noise: 1.0, serveErr: .10, smart: .45, assist: .6 },
  { n: 'Difficile', st: 66, react: .29, q: .78, noise: .65, serveErr: .08, smart: .7, assist: 0 },
  { n: 'Expert', st: 80, react: .25, q: .87, noise: .4, serveErr: .06, smart: .85, assist: 0 },
  { n: 'Légende', st: 93, react: .21, q: .94, noise: .2, serveErr: .05, smart: 1, assist: 0 },
];
// combinaisons du passeur (repère de l'équipe : x<0 = gauche, z = distance au filet)
export const COMBO = {
  1: { n: 'Rapide', x: .1, z: .85, top: 3.35, quick: 1 },
  2: { n: 'Haute au R4', x: -3.6, z: 1.0, top: 5.3 },
  3: { n: 'Arrière au pointu', x: 3.6, z: 1.0, top: 5.0 },
  4: { n: 'Aux 3 mètres', x: 0, z: 3.5, top: 5.0, back: 1 },
};
export const ST = ['idle', 'jump', 'bump', 'set', 'spike', 'tip', 'block', 'dive', 'down', 'serve', 'toss', 'cheer', 'sad', 'call'];

export class Match {
  constructor(c) {
    this.cfg = c; this.size = c.size || 6; this.hw = this.size === 6 ? 4.5 : 4; this.hl = this.size === 6 ? 9 : 8;
    this.seed = (c.seed || 1) >>> 0; this.t = 0; this.ev = []; this.evId = 0; this.diff = [c.allyDiff || DIFF[1], c.foeDiff || DIFF[1]];
    this.score = [0, 0]; this.sets = [0, 0]; this.setNo = 1; this.log = []; this.toPoints = c.points || 11; this.bestOf = c.sets || 1;
    this.players = []; let id = 0;
    this.teams = c.teams.map((tm, t) => {
      const ps = tm.players.map(p => {
        const q = {
          id: id++, team: t, s: t ? -1 : 1, role: p.role, name: p.name, skin: p.skin, level: p.level || 1, num: p.num || 1, st: p.stats, human: p.human ?? null, h: p.h || 1,
          x: 0, y: 0, z: t ? -5 : 5, vx: 0, vy: 0, vz: 0, yaw: t ? 0 : Math.PI, state: 'idle', stT: 0, act: null, lock: 0, bench: false, stam: 1, called: 0, want: 0, react: 0, charge: -1, jt: 0,
          inp: { mx: 0, mz: 0, run: 0, ax: 0, az: -4, precise: 0, hold: 0 }, tally: { pts: 0, kills: 0, aces: 0, blocks: 0, digs: 0, sets: 0, err: 0, perf: 0, touch: 0 },
        };
        this.players.push(q); return q;
      });
      return { name: tm.name, players: ps, lib: ps.find(p => p.role === 'L') || null, order: ps.filter(p => p.role !== 'L' || this.size !== 6), task: null, plan: null, touches: 0 };
    });
    this.ball = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, g: BG, live: false, held: -1, kind: 'held', team: -1, by: -1, wob: 0, ft: 0, spin: 0, setTo: -1 };
    this.serving = this.rnd() < .5 ? 0 : 1; if (c.serving != null) this.serving = c.serving;
    this.drill = c.drill ? { k: c.drill, n: 0, max: 12, pts: 0, streak: 0, best: 0, res: [] } : null;
    this.phase = 'intro'; this.pt = c.intro ?? 1.2; this.court(); this.placeAll(true);
  }
  rnd() { let a = this.seed += 0x6D2B79F5; a = Math.imul(a ^ a >>> 15, a | 1); a ^= a + Math.imul(a ^ a >>> 7, a | 61); return ((a ^ a >>> 14) >>> 0) / 4294967296; }
  gauss() { return (this.rnd() + this.rnd() + this.rnd() - 1.5) * 1.15; }
  emit(t, o = {}) { o.t = t; o.i = ++this.evId; o.at = this.t; this.ev.push(o); }

  // ---------- composition et rotation
  court() {
    for (const tm of this.teams) {
      tm.on = tm.order.map((p, i) => ({ p, i }));
      for (const p of tm.players) p.bench = false;
      if (this.size === 6 && tm.lib) {
        let used = false;
        for (const o of tm.on) if (!used && o.p.role === 'C' && o.p.human == null && (o.i === 4 || o.i === 5 || (o.i === 0 && (tm.lib.human != null || this.serving !== o.p.team)))) { o.p.bench = true; o.p = tm.lib; used = true; }
        if (!used) tm.lib.bench = true;
      }
      for (const o of tm.on) { o.p.slot = o.i; o.p.front = this.size !== 6 || !!this.drill || (o.i >= 1 && o.i <= 3); }
      tm.act = tm.on.map(o => o.p); tm.setter = tm.act.find(p => p.role === 'P') || tm.act[0];
      // spécialisation : chacun rejoint sa zone après le service
      const F = tm.act.filter(p => p.front), K = tm.act.filter(p => !p.front);
      if (this.size === 6) {
        const w = { R: -3, C: 0, O: 3, P: 2.8, L: 0 }; F.sort((a, b) => w[a.role] - w[b.role]); F.forEach((p, i) => { p.zone = ['L', 'M', 'R'][i]; });
        const k = { L: -3, C: -3, R: 0, P: 3, O: 3 }; K.sort((a, b) => k[a.role] - k[b.role]); K.forEach((p, i) => { p.zone = ['BL', 'BM', 'BR'][i]; });
      } else tm.act.forEach((p, i) => { p.zone = this.size === 3 ? ['M', 'BL', 'BR'][tm.setter === p ? 0 : tm.act.filter(q => q !== tm.setter).indexOf(p) + 1] : ['BL', 'BR'][i]; });
    }
  }
  server() { return this.teams[this.serving].on[0].p; }
  rotate(t) { const o = this.teams[t].order; o.push(o.shift()); this.emit('rotate', { team: t }); }
  home(p, ph) { // position de base, repère de l'équipe
    const S = this.size, k = this.hl / 9;
    if (ph === 'recv') {
      if (S === 2) return p.zone === 'BL' ? [-2, 5.2] : [2, 5.2];
      if (S === 3) return p.zone === 'M' ? [.9, 1.6] : p.zone === 'BL' ? [-2, 5.4] : [2, 5.4];
      if (p === this.teams[p.team].setter) return p.front ? [1.2, 1.2] : [2.6, 3.2];
      const pass = this.passers(p.team), i = pass.indexOf(p); if (i >= 0) return [[-2.9, 5.7], [0, 6.3], [2.9, 5.7]][i];
      return p.zone === 'M' ? [-.6, 1.8] : p.zone === 'R' ? [3.7, 2.6] : p.zone === 'L' ? [-3.7, 2.6] : [3.2, 7.8];
    }
    const Z = { L: [-2.9, 1], M: [0, .9], R: [2.9, 1], BL: [-2.9, 6.1], BM: [0, 7.5], BR: [2.9, 6.1] };
    if (S === 2) return [p.zone === 'BL' ? -1.9 : 1.9, 5];
    if (S === 3) return p.zone === 'M' ? [0, 1] : [p.zone === 'BL' ? -2.1 : 2.1, 5.4];
    return Z[p.zone].map((v, i) => i ? v * k : v);
  }
  passers(t) { const a = this.teams[t].act; if (this.size !== 6) return a; const L = a.filter(p => p.role === 'L'), R = a.filter(p => p.role === 'R'), o = a.filter(p => !p.front && p.role !== 'P' && !L.includes(p) && !R.includes(p)); return [...R.slice(0, 1), ...L, ...R.slice(1), ...o].slice(0, 3).sort((x, y) => (x.zone || '').slice(-1) === 'L' ? -1 : (y.zone || '').slice(-1) === 'L' ? 1 : 0); }
  placeAll(tp) {
    for (const p of this.players) {
      p.act = null; p.lock = 0; p.charge = -1; p.called = 0; p.want = 0; p.react = 0;
      if (p.bench) { p.tx = p.s * (this.hw + 3.2); p.tz = p.s * (6.5 + (p.id % 2)); }
      else { const h = this.home(p, p.team === this.serving ? 'base' : 'recv'); p.tx = h[0] * p.s; p.tz = h[1] * p.s; }
      if (!p.bench && p === this.server() && !this.drill) { p.tx = p.s * 2.4; p.tz = p.s * (this.hl + 1.1); }
      if (tp) { p.x = p.tx; p.z = p.tz; p.y = 0; p.vx = p.vy = p.vz = 0; }
    }
  }

  // ---------- trajectoires
  at(t, b = this.ball) { return [b.x + b.vx * t, b.y + b.vy * t - b.g * t * t / 2, b.z + b.vz * t]; }
  tAtY(h, b = this.ball) { const d = b.vy * b.vy + 2 * b.g * (b.y - h); return d < 0 ? -1 : (b.vy + Math.sqrt(d)) / b.g; }
  landing(b = this.ball) { const t = Math.max(0, this.tAtY(BR, b)), p = this.at(t, b); return { x: p[0], z: p[2], t }; }
  launch(kind, p, v, g, o = {}) { const b = this.ball; Object.assign(b, { vx: v[0], vy: v[1], vz: v[2], g, kind, held: -1, live: true, ft: 0, net: 0, wob: o.wob || 0, spin: o.spin || 0, by: p ? p.id : -1, setTo: -1 }); if (p) b.team = p.team; }
  vTime(T, x, y, z, g) { const b = this.ball; return [(x - b.x) / T, (y - b.y) / T + g * T / 2, (z - b.z) / T]; }
  vApex(H, x, y, z, g) { const b = this.ball; H = Math.max(H, b.y + .25, y + .1); const T = Math.sqrt(2 * (H - b.y) / g) + Math.sqrt(2 * (H - y) / g); return this.vTime(T, x, y, z, g); }
  overNet(v, g) { const b = this.ball; if (b.z * v[2] >= 0) return 99; const t = -b.z / v[2]; return b.y + v[1] * t - g * t * t / 2; }
  // tir tendu : la vitesse demandée, ralentie juste assez pour passer le filet
  vShot(sp, x, z, g, clear) { const b = this.ball; let T = hyp(x - b.x, z - b.z) / sp, v; for (let i = 0; i < 40; i++) { v = this.vTime(T, x, BR, z, g); if (this.overNet(v, g) >= NET + clear) return v; T *= 1.045; } return v; }

  // ---------- pas de simulation
  step() {
    this.t += DT; const b = this.ball;
    this.pt -= DT;
    if (this.phase === 'intro' && this.pt <= 0) this.startServe();
    else if (this.phase === 'serve') this.stepServe();
    else if (this.phase === 'point' && this.pt <= 0) this.nextPoint();
    else if (this.phase === 'setend' && this.pt <= 0) { this.score = [0, 0]; this.setNo++; this.startServe(true); }
    if (this.phase !== 'end') for (const t of [0, 1]) this.think(t);
    for (const p of this.players) this.move(p);
    if (b.live) this.stepBall(); else if (b.held >= 0) { const p = this.players[b.held]; b.x = p.x + Math.sin(p.yaw) * .35 + Math.cos(p.yaw) * -.3 * 0; b.y = p.y + .95; b.z = p.z + Math.cos(p.yaw) * .45; }
    this.push();
  }
  startServe(first) {
    if (this.drill) return this.drillNext();
    this.court(); this.placeAll(first && this.setNo > 1); this.phase = 'serve'; this.pt = 15; const s = this.server(), b = this.ball;
    b.live = false; b.held = s.id; b.kind = 'held'; b.team = this.serving; b.by = s.id; this.teams.forEach(t => { t.touches = 0; t.task = null; t.plan = null; });
    this.aiServe = 1.5 + this.rnd() * .8; this.toss = null; this.emit('ready', { p: s.id });
  }
  stepServe() {
    const s = this.server(), b = this.ball, line = this.hl + .55;
    if (this.toss) { // lancer en cours
      const k = this.toss; k.t -= DT; if (k.jump && !k.j && k.t < .36) { k.j = 1; this.jump(s, 1); s.vz = -s.s * 2.2; }
      if (k.t <= 0) this.serveHit(s, k); return;
    }
    s.x = clamp(s.x, -this.hw, this.hw); if (Math.abs(s.z) < line && Math.abs(s.x - s.tx) < 3) s.z = s.s * Math.max(Math.abs(s.z), line);
    const ready = Math.abs(s.z) >= line - .1;
    if (s.human != null) {
      if (s.inp.hold && ready) { if (s.charge < 0) { s.charge = 0; s.chT = 0; this.emit('charge', { p: s.id }); } s.chT += DT; const u = s.chT / 1.05; s.charge = 1 - Math.abs((u % 2) - 1); if (s.chT < .02) s.charge = 0; }
      else if (s.charge >= 0 && s.chT > .06) { this.startToss(s, s.charge, s.want === 2, s.inp.ax, s.inp.az); s.charge = -1; }
      else if (!s.inp.hold) s.charge = -1;
      if (this.pt <= 0) this.point(1 - s.team, 'Service trop tard', s, 'faute');
    } else {
      this.aiServe -= DT;
      if (this.aiServe <= 0 && ready && hyp(s.x - s.tx, s.z - s.tz) < .6) {
        const d = this.diff[s.team], j = this.rnd() < .25 + d.smart * .45, tx = (this.rnd() * 2 - 1) * (this.hw - .6), tz = -s.s * lerp(5, this.hl - .7, this.rnd());
        const miss = this.rnd() < d.serveErr; this.startToss(s, miss ? (this.rnd() < .5 ? .3 : 1.12) : .78 + this.gauss() * .05, j, tx, tz);
      }
    }
  }
  startToss(s, pw, jump, ax, az) { const b = this.ball, T = jump ? .85 : .55; this.toss = { t: T, pw, jump, ax, az }; b.held = -1; b.live = true; b.kind = 'toss'; b.x = s.x; b.y = 1.2; b.z = s.z - s.s * .35; const h = REACH * s.h + (jump ? this.jh(s) * .92 : .12); b.g = BG; const v = this.vTime(T, s.x, h, s.z - s.s * (jump ? 1.0 : .35), BG); b.vx = v[0]; b.vy = v[1]; b.vz = v[2]; b.ft = 0; b.wob = 0; this.setSt(s, 'toss'); this.emit('toss', { p: s.id }); }
  serveHit(s, k) {
    const b = this.ball, sweet = k.jump ? .84 : .78, off = Math.abs(k.pw - sweet), tol = k.jump ? .07 : .1, q = clamp(1 - Math.max(0, off - tol * .4) / .4, 0, 1), sk = s.st.service / 100;
    this.toss = null; this.setSt(s, 'spike'); let ax = clamp(k.ax, -this.hw, this.hw), az = k.az * s.s > 0 ? -s.s * 6 : k.az; az = -s.s * clamp(Math.abs(az), 2.5, this.hl);
    const e = (1 - q) * 1.4 + (1 - sk) * .75; ax += this.gauss() * e; az += this.gauss() * e; if (k.pw > .96) az = -s.s * (this.hl + .3 + (k.pw - .96) * 14);
    const sp = (k.jump ? 15.5 : 11.5) + sk * (k.jump ? 7 : 4) + q * 1.5, g = k.jump ? 13.5 : 9.2;
    let v = this.vShot(sp, ax, az, g, .16); if (k.pw < .5) { v = this.vShot(sp * .85, ax, az, g, .2).map((c, i) => i === 1 ? c - (.5 - k.pw) * 14 - .8 : c); }
    this.launch('serve', s, v, g, { wob: k.jump ? 0 : .22 + sk * .3, spin: k.jump ? 18 : 2 }); this.phase = 'rally'; this.pt = 0; this.served = s.id;
    this.teams.forEach(t => { t.touches = 0; t.task = null; }); this.afterHit(s, 'serve', q, hyp(...v)); s.lock = .25;
  }

  // ---------- déplacements
  jh(p) { return .62 + p.st.saut / 100 * .58; }
  spd(p, run) { return (3.5 + p.st.vitesse / 100 * 1.5) * (run ? 1.42 : 1); }
  setSt(p, s) { p.state = s; p.stT = 0; }
  jump(p, f = 1) { if (p.y > 0 || p.lock > 0) return false; p.vy = Math.sqrt(2 * PG * this.jh(p) * f); p.y = .001; p.jt = 0; p.takeoffZ = p.z * p.s; if (p.state !== 'toss') this.setSt(p, 'jump'); this.emit('jump', { p: p.id }); return true; }
  move(p) {
    p.stT += DT; p.lock = Math.max(0, p.lock - DT); p.called = Math.max(0, p.called - DT);
    let mx = 0, mz = 0, run = 0; const auto = p.human == null || p.bench || this.phase === 'point' && p.walk || (this.phase === 'serve' && p === this.server() && Math.abs(p.z) < this.hl + .4);
    if (auto) { const dx = p.tx - p.x, dz = p.tz - p.z, d = hyp(dx, dz); if (d > .06) { const m = Math.min(1, d / .35); mx = dx / d * m; mz = dz / d * m; run = p.sprint; } }
    else { mx = p.inp.mx; mz = p.inp.mz; const l = hyp(mx, mz); if (l > 1) { mx /= l; mz /= l; } run = p.inp.run && p.stam > .02 && l > .2; p.stam = clamp(p.stam + (run ? -DT / 3.4 : DT / 2.4), 0, 1); }
    if (p.act) { p.act.t += DT; if (p.act.t > p.act.win) { if (!p.act.hit) this.emit('whiff', { p: p.id, k: p.act.k }); p.act = null; } }
    if (p.y > 0) { // en l'air
      p.jt += DT; p.vy -= PG * DT; p.y += p.vy * DT; p.vx += mx * 3 * DT; p.vz += mz * 3 * DT;
      if (p.y <= 0) { p.y = 0; p.vy = 0; if (p.state !== 'dive') { if (p.stT > .25 || p.state === 'jump' || p.state === 'block') this.setSt(p, 'idle'); this.emit('land', { p: p.id }); } }
    } else if (p.state === 'dive') { const k = Math.exp(-3.2 * DT); p.vx *= k; p.vz *= k; if (p.stT > .5) { this.setSt(p, 'down'); p.lock = .42; } }
    else if (p.state === 'down') { p.vx *= .85; p.vz *= .85; if (p.stT > .42) this.setSt(p, 'idle'); }
    else {
      const slow = p.lock > 0 ? .3 : p.charge >= 0 ? .35 : 1, v = this.spd(p, run) * slow, a = 34 * DT, tx = mx * v, tz = mz * v, ex = tx - p.vx, ez = tz - p.vz, e = hyp(ex, ez);
      if (e > a) { p.vx += ex / e * a; p.vz += ez / e * a; } else { p.vx = tx; p.vz = tz; }
      if (['bump', 'set', 'spike', 'tip', 'serve', 'block', 'call'].includes(p.state) && p.stT > .42) this.setSt(p, 'idle');
      if ((p.state === 'cheer' || p.state === 'sad') && this.phase !== 'point' && this.phase !== 'end' && this.phase !== 'setend') this.setSt(p, 'idle');
    }
    p.x += p.vx * DT; p.z += p.vz * DT;
    if (!p.bench) { const m = p.y > 0 ? .2 : .32; if (p.z * p.s < m) { p.z = p.s * m; if (p.vz * p.s < 0) p.vz = 0; } }
    p.x = clamp(p.x, -this.hw - 4.4, this.hw + 4.4); p.z = clamp(p.z, -this.hl - 4.2, this.hl + 4.2);
    // regard : vers le ballon, ou vers le filet
    let ty; const sp = hyp(p.vx, p.vz);
    if (p.state === 'dive' || p.state === 'down') ty = sp > .5 ? Math.atan2(p.vx, p.vz) : p.yaw;
    else if (this.phase === 'end' || this.phase === 'setend') ty = 0;
    else if (sp > 2.2 && p.y === 0) { ty = Math.atan2(p.vx, p.vz); const nb = p.s > 0 ? Math.PI : 0; let d = ty - nb; d = Math.atan2(Math.sin(d), Math.cos(d)); ty = nb + d * .62; }
    else if (this.phase === 'rally' && this.ball.live) { ty = Math.atan2((this.ball.x - p.x) * .8, this.ball.z - p.z + (this.ball.z * p.s > 0 ? 0 : -p.s * 2)); const nb = p.s > 0 ? Math.PI : 0; let d = Math.atan2(Math.sin(ty - nb), Math.cos(ty - nb)); ty = nb + clamp(d, -1.5, 1.5); }
    else ty = p.s > 0 ? Math.PI : 0;
    const d = Math.atan2(Math.sin(ty - p.yaw), Math.cos(ty - p.yaw)); p.yaw += d * Math.min(1, DT * 12);
    if (p.act && this.phase === 'rally') this.tryHit(p);
  }
  push() { const P = this.players; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const a = P[i], b = P[j]; if (a.team !== b.team || a.bench !== b.bench || Math.abs(a.y - b.y) > .7) continue; const dx = b.x - a.x, dz = b.z - a.z, d = hyp(dx, dz); if (d < .62 && d > .001) { const k = (.62 - d) / d * .25; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } } }

  // ---------- actions (joueurs humains et IA passent par ici)
  command(p, k, o = {}) {
    if (p.bench || p.lock > 0 && k !== 'call') return;
    if (k === 'call') { p.called = 2.2; this.emit('call', { p: p.id }); if (p.y === 0 && p.state === 'idle') this.setSt(p, 'call'); this.replan(p.team); return; }
    if (k === 'want') { p.want = o.n; if (this.phase !== 'serve') { p.called = 2.5; this.emit('call', { p: p.id, n: o.n }); } return; }
    if (this.phase !== 'rally') { if (k === 'jump' && this.phase !== 'serve') this.jump(p); return; }
    if (k === 'jump') { p.jq = .12; this.jump(p); return; }
    if (k === 'dive') { if (p.y > 0 || p.state === 'dive' || p.state === 'down') return; let dx = p.inp.mx, dz = p.inp.mz; if (o.dx != null) { dx = o.dx; dz = o.dz; } let l = hyp(dx, dz); if (l < .1) { dx = Math.sin(p.yaw); dz = Math.cos(p.yaw); l = 1; } const v = 6.6 + p.st.defense / 100 * 1.6; p.vx = dx / l * v; p.vz = dz / l * v; this.setSt(p, 'dive'); p.act = { k: 'dive', t: 0, win: .5, ax: o.ax, az: o.az }; this.emit('dive', { p: p.id }); return; }
    if (p.state === 'dive' || p.state === 'down') return;
    if (k === 'block') { if (p.role === 'L' || !p.front) { if (p.human != null) this.emit('no', { p: p.id, m: p.role === 'L' ? 'Le libéro ne peut pas contrer' : 'Contre réservé aux joueurs avant' }); return; } if (this.jump(p)) this.setSt(p, 'block'); return; }
    if ((k === 'spike' || k === 'tip') && p.human != null && p.y === 0 && this.cfg.assist && this.ball.y > 2.3) { const tk = this.teams[p.team].task; if (tk && tk.id === p.id && tk.k === 'spike') { p.autoS = { k, t: this.t, precise: o.precise, ax: o.ax, az: o.az }; return; } }
    p.act = { k, t: 0, win: k === 'spike' || k === 'tip' ? .26 : .34, ax: o.ax, az: o.az, n: o.n || 0, precise: o.precise, py: this.ball.y, q: o.q };
    if (p.human != null) p.act.win += (p.lag || 0);
  }
  tryHit(p) {
    const b = this.ball, a = p.act; if (!b.live || b.held >= 0 || a.hit) return;
    const tm = this.teams[p.team], own = b.z * p.s > -.25; if (!own) return;
    if (b.by === p.id && b.kind !== 'block' && !(b.ft > .5 && b.team !== p.team)) { if (b.ft < .45) return; if (b.team === p.team && b.kind !== 'block') return; }
    const dx = b.x - p.x, dz = b.z - p.z, d = hyp(dx, dz), rel = b.y - p.y;
    let k = a.k, ok = false, qd = 1, qt = 1;
    if (k === 'bump') { ok = d < 1.15 && rel < 1.42 && rel > -.2; qd = 1 - clamp((d - .5) / 1, 0, .6); }
    else if (k === 'dive') { ok = d < 1.25 && rel < 1.05; qd = .62; }
    else if (k === 'set') { ok = d < 1.05 && rel < 2.5 && rel > 1.35; qd = 1 - clamp((d - .45) / 1, 0, .6); }
    else { const hy = REACH * p.h, air = p.y > .12; ok = d < 1.12 && Math.abs(rel - hy) < (air ? .5 : .42) && (air || rel > 1.5); qd = 1 - clamp((d - .55) / 1.1, 0, .5) - clamp(Math.abs(rel - hy - .05) - .12, 0, .4); }
    if (!ok) return;
    if (p.human != null) { // timing : appuyer pile au contact = parfait
      const early = a.t; qt = 1 - clamp((early - .09) / .3, 0, .75); if (k === 'bump' && a.py - p.y < .45) qt = Math.min(qt, .6); a.timing = qt > .82 ? 'Parfait !' : qt > .5 ? 'Bien' : early > .1 ? 'Trop tôt' : 'Trop tard';
    }
    a.hit = 1; const stat = p.st[k === 'set' ? 'passe' : k === 'spike' || k === 'tip' ? 'attaque' : 'defense'] / 100, inc = hyp(b.vx, b.vy, b.vz);
    let q = p.human != null ? qt * .5 + qd * .28 + stat * .22 : clamp(a.q ?? .7, 0, 1) * (.75 + qd * .25);
    if (k === 'bump' || k === 'dive') { q -= clamp((inc - 9.5) / 13, 0, 1.3) * (1.24 - stat * .66) * (b.wob ? 1.3 : 1) * (p.human != null ? .8 : 1); if (inc > 15) { q = Math.min(q, .82); if (k === 'dive') q *= .62; } }
    if (k === 'dive') q = Math.min(q, .62); q = clamp(q, .05, 1);
    const perf = p.human != null && qt > .82 && qd > .7; p.act = null;
    this.contact(p, k, q, a, perf, stat);
  }
  contact(p, k, q, a, perf, stat) {
    const b = this.ball, tm = this.teams[p.team], s = p.s, foe = b.team !== p.team; if (foe) this.src = b.kind === 'spike' || b.kind === 'serve' || b.kind === 'tip' ? { k: b.kind, by: b.by } : null;
    if (foe) { tm.touches = 0; } tm.touches++; this.teams[1 - p.team].touches = 0;
    if (tm.touches > 3) { this.emit('hit', { p: p.id, k, q, x: b.x, y: b.y, z: b.z }); b.team = p.team; b.by = p.id; return this.point(1 - p.team, 'Quatre touches', p, 'faute'); }
    let ax = a.ax, az = a.az; const over = tm.touches === 3, hasAim = ax != null, own = hasAim && az * s > .1;
    const E = r => this.gauss() * r;
    if (k === 'spike' || k === 'tip') {
      const illegal = this.size === 6 && b.y > NET && ((!p.front && p.takeoffZ != null && p.takeoffZ < 3) || p.role === 'L');
      if (illegal) { this.emit('hit', { p: p.id, k, q, x: b.x, y: b.y, z: b.z, sp: 8 }); this.setSt(p, k); return this.point(1 - p.team, p.role === 'L' ? 'Attaque du libéro' : 'Ligne des 3 mètres', p, 'faute'); }
      if (!hasAim || own) { ax = hasAim ? ax : 0; az = -s * 6.5; }
      let v, g, sp;
      if (k === 'tip') { az = -s * clamp(Math.abs(az), 1.2, 4.6); g = BG; ax += E(.5 * (1 - q)); az += E(.6 * (1 - q)); v = this.vShot(7.2, clamp(ax, -this.hw + .3, this.hw - .3), az, g, 1.0); this.setSt(p, 'tip'); }
      else {
        const pr = a.precise ? .55 : 1, e = ((1 - q) * 1.9 + (1 - stat) * .75) * pr; ax += E(e); az += E(e);
        const air = p.y > .12, pw = clamp(.35 + q * .45 + stat * .35, 0, 1.1); sp = (air ? 11 + pw * 12.5 + Math.max(0, stat - .45) * 9 : 10 + pw * 3) * (a.precise ? .94 : 1); g = 11.5;
        v = this.vShot(sp, ax, az, g, .1 + BR); if (q < .3 && this.rnd() < .5) v[1] -= 1.6; this.setSt(p, 'spike');
      }
      this.launch(k, p, v, g, { spin: k === 'spike' ? 16 : 3 }); this.afterHit(p, k, q, hyp(...v), perf, a.timing); p.lock = .12; return;
    }
    // passes et réceptions
    const type = k === 'set' ? 'set' : 'bump'; this.setSt(p, k === 'dive' ? 'dive' : type);
    if (over || (hasAim && !own && tm.touches === 2 && a.force)) { // renvoi obligatoire
      if (!hasAim || own) { ax = (this.rnd() * 2 - 1) * 2.5; az = -s * 6.5; } az = -s * clamp(Math.abs(az), 3, this.hl - .5); const e = (1 - q) * 1.6; ax += E(e); az += E(e); const v = this.vApex(lerp(5.2, 4.3, q), ax, BR, az, BG);
      this.launch('free', p, this.overNet(v, BG) < NET + .3 ? this.vApex(6, ax, BR, az, BG) : v, BG); return this.afterHit(p, type, q, hyp(...v), perf, a.timing);
    }
    let H, y = 2.2, tgt = null;
    if (type === 'set') { // passe vers un attaquant
      let n = a.n; const c = n && COMBO[n];
      if (c) { ax = c.x * s; az = c.z * s; H = c.top; } else if (own) { ax = clamp(ax, -this.hw, this.hw); H = 4.9; } else { const w = COMBO[ax * s < -1.2 ? 2 : ax * s > 1.2 ? 3 : 4]; ax = w.x * s; az = w.z * s; H = w.top; }
      if (this.size !== 6 && !(c && c.quick)) { ax = clamp(ax, -3, 3); az = s * Math.max(1.2, Math.min(3, Math.abs(az))); }
      const e = (1 - q) * 1.35 + (1 - stat) * .35; ax += E(e); az += E(e * .7); az = s * Math.max(.5, az * s); H += E(.5 * (1 - q)); y = 2.9;
      if (c && c.quick) { const T = .52; const v = this.vTime(T, ax, 3.05, az, BG); this.launch('set', p, v, BG, { spin: 1 }); }
      else this.launch('set', p, this.vApex(Math.max(H, 3.6), ax, y, az, BG), BG, { spin: 1 });
      this.pickHitter(p, ax, az, n); p.tally.sets += 0;
    } else {
      const st = this.setSpot(p.team); if (!own) { ax = st[0]; az = st[1]; } const bad = q < .34 ? 2.1 : 1, e = ((1 - q) * 2.7 + (1 - stat) * .4) * bad; ax += E(e); az += E(e); if (bad === 1) az = s * Math.max(.55, az * s); if (foe) { tm.dug = this.src || null; }
      this.launch('bump', p, this.vApex(lerp(3.9, 5.1, q) + (1 - q) * (this.rnd() * 2.6 - 1), ax, 2.2, az, BG), BG, { spin: 2 });
    }
    this.afterHit(p, k === 'dive' ? 'dive' : type, q, 6, perf, a.timing);
  }
  setSpot(t) { const s = t ? -1 : 1; return this.size === 2 ? [0, s * 2] : [.9 * s, s * 1.35]; }
  pickHitter(p, ax, az, n) { // qui attaque cette passe ?
    const tm = this.teams[p.team]; let best = null, bd = 1e9; for (const q of tm.act) { if (q === p || q.role === 'L') continue; if (this.size === 6 && !q.front && az * p.s < 2.6) continue; let d = hyp(q.x - ax, q.z - az) - (q.called > 0 ? 3 : 0) - (q.human != null ? .8 : 0); if (d < bd) { bd = d; best = q; } }
    this.ball.setTo = best ? best.id : -1;
  }
  afterHit(p, k, q, sp, perf, timing) {
    const b = this.ball; p.tally.touch++; if (perf) p.tally.perf++; b.q = q; if (k === 'bump' || k === 'dive') p.tally.digs++;
    if (k === 'set') this.lastSet = p.id; else if (k !== 'spike' && k !== 'tip') this.lastSet = -1;
    this.emit('hit', { p: p.id, k, q: +q.toFixed(2), x: b.x, y: b.y, z: b.z, sp: +sp.toFixed(1), perf: perf ? 1 : 0, tm: timing });
    this.replan(0); this.replan(1); const d1 = this.diff[1 - p.team]; for (const o of this.teams[1 - p.team].act) o.react = d1.react * (.7 + this.rnd() * .6) + (k === 'spike' ? .1 : 0);
  }

  // ---------- ballon : vol, filet, contre, sol
  stepBall() {
    const b = this.ball, pz = b.z, px = b.x, py = b.y; b.ft += DT; b.vy -= b.g * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
    if (b.wob) { const w = b.wob * (Math.cos(b.ft * 9) * 9 * .16) * Math.min(1, b.ft * 2); b.x += w * DT * 2.2; }
    if (b.kind === 'toss') return; if (this.phase !== 'rally' && this.phase !== 'point') return;
    if (pz * b.z < 0 || b.z === 0) { // passage au-dessus (ou dans) le filet
      const f = pz / (pz - b.z || 1e-6), y = py + (b.y - py) * f, x = px + (b.x - px) * f, to = b.z > 0 ? 0 : 1;
      if (this.phase === 'rally' && b.team !== to && this.tryBlock(to, x, y)) return;
      if (Math.abs(x) <= this.hw + .55 && y < NET + BR * .7 && y > NET - 1 - BR) {
        const tape = y > NET - .06; b.z = Math.sign(pz) * .14; if (tape && this.rnd() < .55) { b.z = -b.z; b.vy = 1.6 + this.rnd(); b.vz *= .16; b.vx *= .5; } else { b.vz *= -.14; b.vx *= .45; b.vy = tape ? 1.2 : Math.min(b.vy * .3, .2); }
        b.g = BG; b.wob = 0; b.ft = 0; b.net = 1; b.setTo = -1; this.emit('net', { x, y, tape: tape ? 1 : 0 }); this.replan(0); this.replan(1); return;
      }
      if (this.phase === 'rally' && b.team !== to) { if (y < NET - 1) return this.point(to, b.kind === 'serve' ? 'Service dans le filet' : 'Ballon sous le filet', this.players[b.by], 'faute'); if (Math.abs(x) > this.hw + .1) return this.point(to, 'Dehors, hors antenne', this.players[b.by], 'dehors'); }
    }
    if (b.y < BR) {
      b.y = BR; const side = b.z > 0 ? 0 : 1, inn = Math.abs(b.x) <= this.hw + BR * .6 && Math.abs(b.z) <= this.hl + BR * .6; const v = Math.abs(b.vy); if (v > .8) this.emit('ground', { x: b.x, z: b.z, v: +hyp(b.vx, b.vy, b.vz).toFixed(1), in: inn ? 1 : 0, team: b.team, first: this.phase === 'rally' ? 1 : 0, by: b.by, k: b.kind });
      b.vy = v * .62; b.vx *= .7; b.vz *= .7; b.g = BG; b.wob = 0; if (v < 1) b.vy = 0;
      if (this.phase === 'rally') this.landed(side, inn);
    }
  }
  tryBlock(t, x, y) {
    const b = this.ball; let best = null, bq = 0; if (y < NET - .1 || b.kind === 'serve') return false;
    for (const p of this.teams[t].act) {
      if (p.state !== 'block' || p.y < .12 || Math.abs(p.z) > 1.25) continue; const top = p.y + REACH * p.h + .26, w = .5 + p.st.contre / 100 * .24, d = Math.abs(p.x + p.vx * .05 - x); if (d > w || y > top) continue;
      const tq = 1 - clamp(Math.abs(p.vy) / 3.6, 0, 1), q = clamp(tq * .45 + (1 - d / w) * .3 + p.st.contre / 100 * .3, 0, 1); if (q > bq) { bq = q; best = p; }
    }
    if (!best) return false; const at = this.players[b.by].st.attaque / 100, sp = hyp(b.vx, b.vz), r = this.rnd() * .55 + bq * .75 - at * .3; let o; const away = t ? 1 : -1;
    b.z = (t ? -1 : 1) * .2; b.wob = 0; b.g = BG; b.ft = 0; b.x = x; b.y = y; const by = b.by, ot = b.team; b.by = best.id; b.team = t; this.teams[t].touches = 0; this.teams[1 - t].touches = 0;
    if (r > .67) { o = 'kill'; b.z = -b.z; b.vz = away * (2.2 + sp * .16); b.vy = -4.5 - bq * 4; b.vx = b.vx * .3 + this.gauss() * 1.2; }
    else if (r > .32) { o = 'soft'; b.vz = -away * (2 + this.rnd() * 3.4); b.vy = 4.5 + this.rnd() * 2.2; b.vx = b.vx * .25 + this.gauss() * 1.5; }
    else { o = 'out'; b.vz = -away * (4 + this.rnd() * 5); b.vy = 2.5 + this.rnd() * 3; b.vx = Math.sign(x || 1) * (3 + this.rnd() * 5); }
    b.kind = 'block'; b.from = by; b.setTo = -1; for (const q of this.teams[1 - t].act) q.react = Math.max(q.react, this.diff[1 - t].react * (o === 'kill' ? 1 : .5)); this.emit('block', { p: best.id, o, x, y, q: +bq.toFixed(2), sp: +sp.toFixed(1) }); this.replan(0); this.replan(1); return true;
  }
  landed(side, inn) {
    const b = this.ball, by = this.players[b.by], lt = b.team;
    // réception ratée au premier contact : le point revient à l'attaquant ou au serveur
    if (this.src && this.teams[lt].touches === 1 && b.kind === 'bump' && !(inn && side !== lt)) { const S = this.src, q = this.players[S.by]; return this.point(1 - lt, S.k === 'serve' ? 'Ace !' : S.k === 'tip' ? 'Feinte gagnante !' : 'Smash gagnant !', q, S.k === 'serve' ? 'ace' : 'point', 1); }
    if (b.kind === 'serve' && !inn) return this.point(1 - lt, 'Service dehors', by, 'dehors');
    if (inn) {
      if (side === lt) return b.kind === 'block' ? this.point(1 - lt, 'Point', this.players[b.from] || by, 'point', 1) : b.kind === 'serve' ? this.point(1 - lt, 'Service dans le filet', by, 'faute') : this.point(1 - lt, b.net ? 'Dans le filet' : 'Ballon au sol', by, 'faute');
      const L = { serve: ['Ace !', 'ace'], spike: ['Smash gagnant !', 'point'], tip: ['Feinte gagnante !', 'point'], block: ['Contre gagnant !', 'bloc'] }[b.kind] || ['Point', 'point'];
      return this.point(lt, L[0], by, L[1], 1);
    }
    this.point(1 - lt, b.kind === 'block' ? 'Touché par le contre' : 'Dehors', b.kind === 'block' && this.players[b.from] ? this.players[b.from] : by, b.kind === 'block' ? 'point' : 'dehors', b.kind === 'block');
  }
  point(t, why, p, kind, good) {
    if (this.phase !== 'rally' && this.phase !== 'serve') return;
    if (this.drill) return this.drillResult(t, why, kind);
    this.score[t]++; const side = t !== this.serving; this.phase = 'point'; this.pt = 2.9;
    if (p) { if (good) { p.tally.pts++; if (kind === 'ace') p.tally.aces++; else if (kind === 'bloc') p.tally.blocks++; else p.tally.kills++; if (this.lastSet >= 0 && this.players[this.lastSet].team === t) this.players[this.lastSet].tally.sets++; } else p.tally.err++; }
    this.sideOut = side ? t : -1; const [a, b] = this.score, m = Math.max(a, b), tgt = this.target(), won = m >= tgt && Math.abs(a - b) >= 2; this.over = won ? t : -1;
    const g0 = !won && m >= tgt - 1 && a !== b ? (this.sets[a > b ? 0 : 1] === (this.bestOf >> 1) ? 'Balle de match' : 'Balle de set') : !won && a === b && a >= tgt - 1 ? 'Égalité' : '';
    this.log.push(t); this.emit('point', { team: t, why, p: p ? p.id : -1, kind, good: good ? 1 : 0, score: [a, b], note: g0 }); this.serving = t;
    for (const q of this.players) { q.act = null; q.charge = -1; q.walk = 0; if (!q.bench && q.y === 0 && q.state !== 'dive' && q.state !== 'down') this.setSt(q, q.team === t ? 'cheer' : 'sad'); q.tx = q.x; q.tz = q.z; }
  }
  target() { return this.bestOf > 1 && this.setNo === this.bestOf ? Math.min(15, this.toPoints) : this.toPoints; }
  nextPoint() {
    if (this.over >= 0) {
      const w = this.over; this.sets[w]++; this.over = -1; const done = this.sets[w] > this.bestOf >> 1; (this.setScores ||= []).push([...this.score]);
      for (const q of this.players) if (!q.bench) this.setSt(q, q.team === w ? 'cheer' : 'sad');
      if (done) { this.phase = 'end'; this.winner = w; this.emit('end', { team: w }); } else { this.phase = 'setend'; this.pt = 4; this.emit('setend', { team: w, sets: [...this.sets], score: [...this.score] }); if (this.sideOut >= 0) this.rotate(this.sideOut); }
      return;
    }
    if (this.sideOut >= 0) this.rotate(this.sideOut); this.startServe();
  }

  // ---------- IA
  replan(t) { const tm = this.teams[t]; tm.plan = 0; }
  think(t) {
    const tm = this.teams[t], b = this.ball, s = t ? -1 : 1, D = this.diff[t];
    for (const p of tm.act) { p.react = Math.max(0, p.react - DT); }
    if (this.phase !== 'rally') { tm.task = null; if (this.phase === 'serve') for (const p of tm.act) p.sprint = 0; return; }
    if (this.drill && this.drill.k !== 'libre' && t === 1) return;
    if (!tm.plan || this.t - tm.plan > .14) { this.plan(t); tm.plan = this.t; }
    const task = tm.task, mine = task && this.players[task.id];
    for (const p of tm.act) {
      if (p.human != null && p.autoS) { this.autoSpike(p, mine === p ? task : null); continue; }
      if (p.human != null) { if (D.assist && this.cfg.assist !== false && mine === p && task.k !== 'spike' && !p.act && p.y === 0 && p.state !== 'dive' && p.state !== 'down') { const d = hyp(b.x - p.x, b.z - p.z); if (b.live && d < .85 && b.y < .75 && b.y > .3 && b.vy < 0) { p.act = { k: 'bump', t: .3, win: .4, q: .5, py: 1, ax: null, assist: 1 }; } } continue; }
      if (this.drill) { const g = this.drill.tg; if (g && this.drill.k !== 'attaque' && p.y === 0) this.go(p, g.x + (this.drill.k === 'passe' ? 0 : .1), g.z + .5, 1); continue; }
      if (mine === p && p.react <= 0) this.doTask(p, task, D); else if (p.y === 0 && p.state !== 'dive' && p.state !== 'down') this.support(p, tm, D);
    }
  }
  plan(t) {
    const tm = this.teams[t], b = this.ball, s = t ? -1 : 1, D = this.diff[t]; tm.task = null; if (!b.live) return;
    const L = this.landing(), toUs = L.z * s > -.05, ours = b.team === t && b.kind !== 'block'; tm.incoming = toUs; tm.L = L;
    if (!toUs && !(b.z * s > 0 && ours && L.z * s > -.4)) return;
    if (ours && tm.touches >= 3) return;
    const n = ours ? tm.touches : 0; // touches déjà faites
    const out = Math.abs(L.x) > this.hw + .18 || L.z * s > this.hl + .18;
    if (!ours && out && b.kind !== 'block') { const m = Math.max(Math.abs(L.x) - this.hw, L.z * s - this.hl), sure = m > .25 + (1 - D.smart) * .9; if (sure) { tm.letOut = 1; return; } } tm.letOut = 0;
    let best = null, bs = 1e9;
    for (const p of tm.act) {
      if (this.drill && p.human == null) continue; if (ours && p.id === b.by) continue; if (p.state === 'down' && p.lock > .3) continue;
      const lay = this.size === 6 && n === 1 && p === tm.setter ? -1.1 : this.size === 3 && n === 1 && p === tm.setter ? -.5 : 0;
      let h = .85, k = 'bump'; if (n === 1 && (p === tm.setter || this.size !== 6) && p.role !== 'L') { h = 2.15; k = 'set'; }
      if (n === 2 || (n === 1 && b.kind === 'set')) { if (b.setTo === p.id) { const r = this.hitPlan(p); if (r) { best = { p, ...r }; bs = -9; break; } } }
      let ti = this.tAtY(h); if (ti < 0) { h = .85; k = 'bump'; ti = this.tAtY(h); } if (ti < 0) continue; let at = this.at(ti);
      let d = Math.max(0, hyp(at[0] - p.x, at[2] - p.z) - .45), need = d / this.spd(p, 1) + (p.human != null ? 0 : p.react * .6);
      if (k === 'set' && need > ti + .05) { const t2 = this.tAtY(.85), a2 = this.at(t2), d2 = Math.max(0, hyp(a2[0] - p.x, a2[2] - p.z) - .45); if (d2 / this.spd(p, 1) < need) { k = 'bump'; h = .85; ti = t2; at = a2; need = d2 / this.spd(p, 1); } }
      let sc = need - ti * .15 + lay + (need > ti ? (need - ti) * 3 : 0); if (p.human != null) sc -= need < ti + .1 ? .22 : 0; if (p.called > 0) sc -= .8; if (n === 0 && p === tm.setter && this.size === 6) sc += .45; if (n === 0 && p.role === 'L') sc -= .12;
      if (sc < bs) { bs = sc; best = { p, k, h, x: at[0], z: at[2], t: this.t + ti, late: need - ti }; }
    }
    if (best) tm.task = { id: best.p.id, k: best.k, h: best.h, x: best.x, z: best.z, t: best.t, late: best.late || 0, n };
  }
  hitPlan(p) { // où et quand frapper cette passe
    const b = this.ball, top = REACH * p.h + this.jh(p) * .93; let h = top, ti = this.tAtY(h); if (ti < 0) { const ap = b.vy > 0 ? b.vy / b.g : 0; ti = ap; h = this.at(ap)[1]; } if (h < NET - .1 && ti < .05) return null; const a = this.at(ti); return { k: 'spike', h, x: a[0], z: a[2], t: this.t + ti };
  }
  go(p, x, z, run) { p.tx = x; p.tz = z; p.sprint = run ? 1 : 0; }
  doTask(p, k, D) {
    const b = this.ball, s = p.s, left = k.t - this.t; if (p.state === 'dive' || p.state === 'down') return;
    if (k.k === 'spike') {
      const back = this.size === 6 && !p.front, tz = Math.max(k.z * s + .42, back ? 3.15 : .5) * s, up = Math.max(.02, this.tUp(p, k.h)), d = hyp(k.x - p.x, tz - p.z), tj = left - up;
      if (p.y > 0) { if (left < .035 && !p.act) { const aim = this.aimSpike(p, D); this.command(p, aim.tip ? 'tip' : 'spike', { ax: aim.x, az: aim.z, q: this.rollQ(p, 'attaque', D) }); } return; }
      const run = d / Math.max(.05, tj) > this.spd(p) * .9; if (d > .25 && tj < .9 || d / this.spd(p, 1) > tj - .25) this.go(p, k.x, tz, run); else if (tj > .9) this.go(p, k.x + (k.x * s < -1 ? -s * .4 : k.x * s > 1 ? s * .4 : 0), tz + s * 2, 0);
      if (tj <= 0.012 && d < 1.2) { p.takeoffZ = p.z * s; const dd = Math.max(up, .15); if (this.jump(p)) { p.vx = clamp((k.x - p.x) / dd, -4, 4); p.vz = clamp((k.z + s * .3 - p.z) / dd, -4, 4); } }
      else if (left < .12 && b.y < 2.2 && hyp(b.x - p.x, b.z - p.z) < 1) this.command(p, 'bump', { q: .6 });
      return;
    }
    const off = k.k === 'set' ? .12 : .32, tx = k.x, tz = k.z + s * off, d = hyp(tx - p.x, tz - p.z), need = d / this.spd(p, 1);
    this.go(p, tx, tz, d / Math.max(.05, left) > this.spd(p) * .85);
    if (k.k === 'bump' && need > left + .08 && left < .34 && left > .06 && d > .8 && d < 2.1 + D.smart * .5) { if (this.rnd() < .5 + D.smart * .5) return this.command(p, 'dive', { dx: tx - p.x, dz: tz - p.z, ...this.passAim(p, k) }); }
    const dist = hyp(b.x - p.x, b.z - p.z);
    if (!p.act && dist < (Math.hypot(b.vx, b.vz) > 13 ? .85 : 1.1)) {
      if (k.k === 'set' && b.y - p.y < 2.35 && b.vy < 0) { const c = this.chooseSet(p, D); this.command(p, 'set', { ...c, q: this.rollQ(p, 'passe', D) }); }
      else if (k.k === 'bump' && b.y < 1.12) this.command(p, 'bump', { ...this.passAim(p, k), q: this.rollQ(p, 'defense', D) });
    }
  }
  autoSpike(p, k) { // aide : le saut part tout seul au bon moment
    const a = p.autoS; if (!k || k.k !== 'spike' || this.t - a.t > 1.6) { p.autoS = null; return; } const left = k.t - this.t, up = this.tUp(p, k.h), s = p.s; a.ax = p.inp.ax; a.az = p.inp.az;
    if (p.y === 0) { if (left <= up + .01) { const dd = Math.max(up, .15), dx = k.x - p.x, dz = k.z + s * .3 - p.z; if (hyp(dx, dz) < 1.9 && this.jump(p)) { p.vx = clamp(dx / dd, -4.5, 4.5); p.vz = clamp(dz / dd, -4.5, 4.5); } else p.autoS = null; } }
    else if (left < .04) { p.act = { k: a.k, t: .13, win: .3, ax: a.ax, az: a.az, precise: p.inp.precise, py: this.ball.y }; p.autoS = null; }
  }
  tUp(p, h) { const y = h - REACH * p.h; if (y <= 0) return .05; const v = Math.sqrt(2 * PG * this.jh(p)), d = v * v - 2 * PG * Math.min(y, this.jh(p) * .97); return (v - Math.sqrt(Math.max(0, d))) / PG; }
  rollQ(p, st, D) { return clamp(D.q + (p.st[st] - 50) / 260 + this.gauss() * .16, .12, 1); }
  passAim(p, k) { if (k.n >= 2) { const x = (this.rnd() * 2 - 1) * (this.hw - 1); return { ax: x, az: -p.s * 7 }; } if (k.n === 1) { const c = COMBO[p.x * p.s < 0 ? 3 : 2]; return { ax: c.x * p.s * .9, az: 1.6 * p.s }; } const a = this.setSpot(p.team); if (this.size === 2) { const m = this.teams[p.team].act.find(q => q !== p); return { ax: m.x * .4, az: p.s * 2.2 }; } return { ax: a[0], az: a[1] }; }
  chooseSet(p, D) {
    const tm = this.teams[p.team], s = p.s, o = []; if (this.ball.kind === 'set') return { n: 0 };
    const foes = this.teams[1 - p.team].act.filter(q => Math.abs(q.z) < 2);
    for (const n of [1, 2, 3, 4]) {
      const c = COMBO[n], X = c.x * s, Z = c.z * s; let h = null, bd = 99;
      for (const q of tm.act) { if (q === p || q.role === 'L' || q.state === 'down') continue; if (this.size === 6 && (c.back ? q.front : !q.front)) continue; if (this.size === 6 && n === 1 && q.zone !== 'M') continue; const d = hyp(q.x - X, q.z - Z); if (d < bd) { bd = d; h = q; } }
      if (!h || (this.size !== 6 && n === 4) || bd > 5.2) continue; if (n === 1 && (this.ball.q < .55 || bd > 3.6 || h.human != null && h.want !== 1)) continue;
      let w = { 1: 1 + D.smart, 2: 1.8, 3: 1.4, 4: .5 + D.smart * .5 }[n]; w *= 1 - Math.min(.5, foes.filter(q => Math.abs(q.x - X) < 1.3).length * .25 * D.smart); if (h.human != null) w *= 1.5; if (h.called > 0) w *= h.want && h.want !== n ? 1.5 : 9; o.push([w, n, h]);
    }
    if (!o.length) return { ax: -3 * s, az: 1.3 * s }; let r = this.rnd() * o.reduce((a, e) => a + e[0], 0); for (const e of o) if ((r -= e[0]) <= 0) return { n: e[1] }; return { n: o[0][1] };
  }
  aimSpike(p, D) {
    const foes = this.teams[1 - p.team].act, s = p.s, W = this.hw, H = this.hl, blk = foes.filter(q => Math.abs(q.z) < 1.4), c = [[-W + .7, H - 1.2], [W - .7, H - 1.2], [0, H - .8], [-W + .6, H * .52], [W - .6, H * .52], [-1.8, H - 1.6], [1.8, H - 1.6]], tip = [[-2.5, 2.4], [2.5, 2.4], [0, 2.8]]; let best = null, bs = -9;
    const test = (x, z, isTip) => { let m = 9; for (const q of foes) if (isTip || Math.abs(q.z) > 2) m = Math.min(m, hyp(q.x - x, Math.abs(q.z) - z)); let v = Math.min(m, 4); const cx = p.x + (x - p.x) * (Math.abs(p.z) / (Math.abs(p.z) + z)); if (!isTip) for (const q of blk) if (Math.abs(q.x - cx) < .7) v -= 1.7 * D.smart; if (isTip) v = v * .8 - .95 + Math.min(2, blk.filter(q => Math.abs(q.x - p.x) < 1.6).length) * .3; v += this.gauss() * (1.9 - D.smart * 1.4); if (v > bs) { bs = v; best = { x, z: -s * z, tip: isTip }; } };
    for (const [x, z] of c) test(x, z, false); for (const [x, z] of tip) test(x, z, true); const e = D.noise * .55; best.x += this.gauss() * e; best.z += this.gauss() * e; return best;
  }
  support(p, tm, D) { // placement sans ballon
    const b = this.ball, s = p.s, t = p.team, task = tm.task; if (p.react > 0) return; const oppBall = b.team !== t && b.z * s < 0 || (b.team !== t && !tm.incoming);
    if (oppBall) { // défense et contre
      const foe = this.teams[1 - t]; const canB = p.front && p.role !== 'L' && (this.size === 6 || (this.size === 3 ? p.zone === 'M' : false));
      if (b.kind === 'set' && b.setTo >= 0 && canB) {
        const h = this.players[b.setTo], r = this.hitPlan(h); if (r) {
          const near = tm.act.filter(q => q.front && q.role !== 'L').sort((x, y) => Math.abs(x.x - r.x) - Math.abs(y.x - r.x)), i = near.indexOf(p), mid = near.find(q => q.zone === 'M') || near[0], goes = i === 0 || p === mid;
          if (goes) { const off = i === 0 ? 0 : (mid.x > r.x ? .72 : -.72); this.go(p, clamp(r.x * .97 + off, -this.hw, this.hw), s * .5, 1); const left = r.t - this.t, up = Math.sqrt(2 * this.jh(p) / PG) * .92; if (Math.abs(p.x - p.tx) < .85 && left < up + (p.bn ??= this.gauss() * .13 * (1.25 - D.smart)) && left > -.05 && Math.abs(r.z) < 2.6) { p.bn = undefined; this.command(p, 'block'); } return; }
        }
      }
      const h = this.home(p, 'base'); let hx = h[0] * s, hz = h[1] * s; if (Math.abs(h[1]) > 2) { hx += clamp(b.x * .16, -.8, .8); } return this.go(p, hx, hz, 0);
    }
    if (tm.incoming || b.team === t) {
      const n = b.team === t && b.kind !== 'block' ? tm.touches : 0;
      if (p === tm.setter && n === 0 && (!task || task.id !== p.id)) { const a = this.setSpot(t); return this.go(p, a[0], a[1], 1); }
      if (p.role !== 'L' && p !== tm.setter && n >= 1 && b.kind !== 'set') { // course d'élan
        const st = this.size === 6 ? { L: [-4.1, 3.7], M: [-.3, 2.9], R: [4, 3.7], BM: [0, 6.4], BL: [-2.5, 6.2], BR: [2.6, 6.2] }[p.zone] : p.x * s < 0 ? [-3.2, 4] : [3.2, 4]; if (st) return this.go(p, st[0] * s, st[1] * s, p.front);
      }
      if (this.size !== 6 && n === 0 && task && task.id !== p.id) { const a = this.setSpot(t); return this.go(p, a[0], a[1] + s * .6, 0); }
      if (b.kind === 'set' && n >= 2) { const h = this.home(p, 'base'), hx = h[0] * s, hz = Math.max(2.4, h[1] * .72) * s; return this.go(p, lerp(hx, b.x, .25), hz, 0); }
      if (n === 0) { const h = this.home(p, b.kind === 'serve' ? 'recv' : 'base'); return this.go(p, h[0] * s, h[1] * s, 0); }
    }
    const h = this.home(p, 'base'); this.go(p, h[0] * s, h[1] * s, 0);
  }

  // ---------- entraînement
  drillNext() {
    const d = this.drill, b = this.ball, me = this.players.find(p => p.human != null); if (d.n >= d.max) { this.phase = 'end'; this.winner = 0; this.emit('end', { team: 0 }); return; }
    d.n++; d.done = 0; d.touched = 0; this.teams.forEach(t => { t.touches = 0; t.task = null; t.plan = null; }); for (const p of this.players) { p.act = null; p.lock = 0; p.charge = -1; if (p.state === 'cheer' || p.state === 'sad') this.setSt(p, 'idle'); }
    const W = this.hw, R = () => this.rnd() * 2 - 1; b.net = 0;
    if (d.k === 'service') { this.serving = 0; const o = this.teams[0].order; while (o[0] !== me) o.push(o.shift()); this.court(); this.phase = 'serve'; this.pt = 15; this.toss = null; b.live = false; b.held = me.id; b.kind = 'held'; me.x = 1.5; me.z = this.hl + 1.1; me.tx = me.x; me.tz = me.z; me.y = 0; d.tg = { x: R() * (W - 1.2), z: -lerp(3.6, this.hl - 1.2, this.rnd()), r: Math.max(.85, 1.5 - d.n * .06) }; this.emit('ready', { p: me.id }); return; }
    this.phase = 'rally'; this.served = -1; b.held = -1;
    if (d.k === 'reception') { b.x = R() * 3; b.y = 2.6; b.z = -this.hl - .6; const x = clamp(me.x + R() * 2.6, -3.6, 3.6), z = clamp(me.z + R() * 2, 3.6, 8.2); const v = this.vShot(10 + Math.min(8, d.n * .5), x, z, 10.5, .25); this.launch('serve', null, v, 10.5, { wob: .12 }); b.team = 1; b.by = this.teams[1].act[0].id; d.tg = { x: .9, z: 1.35, r: 1.3 }; }
    if (d.k === 'passe') { b.x = -2 + R(); b.y = 1; b.z = 6; this.launch('bump', this.teams[0].act.find(p => p !== me), this.vApex(5.4, .9 + R() * 1.1, 2.2, 1.5 + this.rnd() * 1.2, BG), BG); this.teams[0].touches = 1; const n = [2, 3, 4][this.rnd() * 3 | 0]; d.tg = { x: COMBO[n].x, z: COMBO[n].z, r: 1.15, n }; }
    if (d.k === 'attaque') { const st = this.teams[0].act.find(p => p !== me); st.x = .9; st.z = 1.35; b.x = .9; b.y = 2.2; b.z = 1.35; this.launch('set', st, this.vApex(5.4, -3 + R() * .5, 2.9, 1 + this.rnd() * .3, BG), BG); this.teams[0].touches = 2; b.setTo = me.id; d.tg = { x: R() * (W - 1), z: -lerp(4, this.hl - 1.1, this.rnd()), r: Math.max(.9, 1.4 - d.n * .04) }; this.setSt(st, 'set'); }
    this.emit('feed', {});
  }
  drillResult(t, why, kind) {
    const d = this.drill, b = this.ball; if (d.done) return; d.done = 1; let pts = 0, msg = why, me = this.players.find(p => p.human != null), mine = b.by === me.id; const D = Math.hypot(b.x - d.tg.x, b.z - d.tg.z);
    if (d.k === 'service' || d.k === 'attaque') { const ok = b.z < 0 && Math.abs(b.x) <= this.hw + .1 && b.z > -this.hl - .1 && mine; pts = !ok ? 0 : D < d.tg.r ? 3 : 1; msg = pts === 3 ? 'En plein dans la cible !' : pts ? 'Dans le terrain' : why; }
    else { const w = d.k === 'passe' ? [.32, .75, 1.6] : [1.15, 2.2, 3.8]; pts = !mine ? 0 : d.near < w[0] ? 3 : d.near < w[1] ? 2 : d.near < w[2] ? 1 : 0; msg = !mine ? 'Ballon manqué' : ['Trop loin de la cible', 'Pas mal', 'Bien', 'Parfait !'][pts]; }
    d.pts += pts; d.res.push(pts); d.streak = pts >= 2 ? d.streak + 1 : 0; d.best = Math.max(d.best, d.streak); this.phase = 'point'; this.pt = 1.5; this.over = -1; this.sideOut = -1; this.emit('drill', { pts, msg });
  }
  drillWatch() { const d = this.drill, b = this.ball, me = this.players.find(p => p.human != null); if (!d || this.phase !== 'rally') return; if (d.k === 'reception' || d.k === 'passe') { if (b.by === me.id && !d.touched) { d.touched = 1; const h = d.k === 'passe' ? 2.7 : 2.2, ti = this.tAtY(h), a = this.at(Math.max(0, ti)); d.near = Math.hypot(a[0] - d.tg.x, a[2] - d.tg.z); if (this.overNet([b.vx, b.vy, b.vz], b.g) < 50 && this.landing().z < 0) d.near += 2; } if (d.touched && b.vy < 0 && b.y < 2) this.drillResult(0, '', ''); } }
}
