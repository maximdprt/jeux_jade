// Jeu en ligne : l'hôte calcule le match, les autres envoient leurs commandes et reçoivent l'état.
// Deux transports au choix : le salon Claude (page partagée) ou le relais du site (Vercel, npm start).
import { Match, DT, ST } from './sim.js';
const R2 = v => Math.round(v * 100), KN = ['held', 'toss', 'serve', 'bump', 'set', 'spike', 'tip', 'free', 'block'], PH = ['intro', 'serve', 'rally', 'point', 'setend', 'end'];
class ClaudeRoom {
  static async open() { if (!window.claude?.use) return null; const r = await Promise.race([window.claude.use('room'), new Promise(q => setTimeout(q, 9000, null))]).catch(() => null); return r ? new ClaudeRoom(r) : null; }
  constructor(r, main) { this.r = r; this.main = main; }
  async join(c) { return new ClaudeRoom(await this.r.join(c), this.r); }
  set(p) { return this.r.presence(p).catch(() => { }); }
  peers() { return this.r.peers().filter(p => p.kind !== 'agent').map(p => ({ id: p.peer, me: p.sameTab, d: p.presence })); }
  on(f) { return this.r.onPeers(() => f(this.peers()), () => f([])); }
  leave() { return this.r.leave?.().catch(() => { }); }
}
// Connexion au relais. Si elle tombe, elle se rouvre seule, avec la même identité et les mêmes salons.
class Link {
  constructor() { this.k = [...crypto.getRandomValues(new Uint8Array(24))].map(v => (v % 36).toString(36)).join(''); this.rooms = {}; this.wait = 400; this.tries = 0; }
  dial() {
    return new Promise(ok => {
      let w; try { w = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/salon'); } catch { return ok(false); } const t = setTimeout(() => { ok(false); w.close(); }, 9000);
      w.onopen = () => w.send(JSON.stringify({ k: this.k })); w.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.id) { clearTimeout(t); const old = this.w; this.w = w; this.id = m.id; this.wait = 400; for (const r of Object.values(this.rooms)) r.enter(true); if (old && old !== w) setTimeout(() => old.close(), 300); ok(true); } else if (m.bye) this.dial(); else this.rooms[m.r]?.recv(m); };
      w.onclose = w.onerror = () => { clearTimeout(t); ok(false); if (this.w === w) { this.w = null; this.again(); } };
    });
  }
  again() { if (this.rt) return; this.rt = setTimeout(async () => { this.rt = 0; if (!this.w && !await this.dial()) { this.wait = Math.min(4000, this.wait * 1.7); this.again(); } }, this.wait); }
  say(o) { if (this.w?.readyState === 1) this.w.send(JSON.stringify(o)); }
}
class WsRoom {
  static async open() { const c = new Link(); return await c.dial() ? new WsRoom(c, 'lobby') : null; }
  constructor(c, n) { this.c = c; this.n = n; this.p = {}; this.d = {}; this.f = new Set(); this.out = {}; c.rooms[n] = this; this.enter(); }
  enter(back) { this.c.say({ j: this.n, d: this.d }); if (!back) return; const l = Object.keys(this.p).filter(i => i !== this.c.id); l.forEach(i => this.drop(i)); if (l.length && this.n !== 'lobby') setTimeout(() => { if (l.every(i => this.out[i]) && this.c.tries < 5) { this.c.tries++; this.c.dial(); } else this.c.tries = 0; }, 1500); }
  drop(i) { this.out[i] ||= setTimeout(() => { delete this.out[i]; delete this.p[i]; this.fire(); }, 7000); }
  recv(m) { if (m.x) this.drop(m.x); else if (m.f) { clearTimeout(this.out[m.f]); delete this.out[m.f]; this.p[m.f] = m.d; this.fire(); } }
  async join(c) { return new WsRoom(this.c, c); } fire() { if (this.q) return; this.q = 1; queueMicrotask(() => { this.q = 0; const l = this.peers(); this.f.forEach(f => f(l)); }); }
  async set(p) { for (const k in p) p[k] === null ? delete this.d[k] : this.d[k] = p[k]; this.c.say({ r: this.n, d: this.d }); this.p[this.c.id] = this.d; this.fire(); }
  peers() { return Object.entries(this.p).map(([id, d]) => ({ id, me: id === this.c.id, d: d || {} })); } on(f) { this.f.add(f); this.fire(); return () => this.f.delete(f); } async leave() { this.f.clear(); delete this.c.rooms[this.n]; this.c.say({ l: this.n }); }
}
export async function openLobby() { return await ClaudeRoom.open() || await WsRoom.open(); }

export class Host {
  constructor(room) { this.host = true; this.room = room; this.t = 0; this.evs = []; this.seq = {}; this.off = room.on(l => { this.l = l; }); this.gone = {}; }
  hostInputs(m) { for (const q of this.l || []) { if (q.me) continue; const p = m.players.find(p => p.human === q.id); if (!p || !q.d) continue; p.lag = .1; const i = q.d.i; if (Array.isArray(i)) { const n = v => Number.isFinite(+v) ? +v / 100 : 0, s = p.s; Object.assign(p.inp, { mx: Math.max(-1, Math.min(1, n(i[0]))) * s, mz: Math.max(-1, Math.min(1, n(i[1]))) * s, run: i[2] ? 1 : 0, ax: n(i[3]) * s, az: n(i[4]) * s, precise: i[5] ? 1 : 0, hold: i[6] ? 1 : 0 }); } if (Array.isArray(q.d.c)) for (const c of q.d.c) { if (!Array.isArray(c) || !(c[0] > (this.seq[q.id] || 0))) continue; this.seq[q.id] = c[0]; if (['jump', 'bump', 'set', 'spike', 'tip', 'block', 'dive', 'call', 'want'].includes(c[1])) m.command(p, c[1], { ax: (+c[2] || 0) / 100 * p.s, az: (+c[3] || 0) / 100 * p.s, n: [1, 2, 3, 4].includes(c[4]) ? c[4] : 0, precise: c[5] ? 1 : 0 }); } }
    if (m.t > 3 && this.l) for (const p of m.players) if (p.human && p.human !== 'me' && p.human !== this.id) { if (this.l.some(q => q.id === p.human)) this.gone[p.id] = 0; else if ((this.gone[p.id] = (this.gone[p.id] || 0) + DT) > 4) { p.human = null; this.onLeft?.(p); } } }
  hostSend(m) { for (const e of m.ev) { const c = {}; for (const k in e) c[k] = typeof e[k] === 'number' && !Number.isInteger(e[k]) ? +e[k].toFixed(2) : e[k]; delete c.at; this.evs.push(c); } while (this.evs.length > 7) this.evs.shift(); this.t += DT; if (this.t < 1 / 28) return; this.t = 0; this.room.set({ s: pack(m), e: this.evs, n: this.n = (this.n || 0) + 1, ...(this.l && this.l.every(q => q.me || q.d.ok === this.go) ? { cfg: null } : {}) }); }
  close() { this.off?.(); }
}
function pack(m) { const b = m.ball; return [m.players.map(p => [R2(p.x), R2(p.y), R2(p.z), R2(p.yaw), ST.indexOf(p.state), R2(p.stT), p.bench ? 1 : 0, R2(p.charge), R2(p.stam)]), [R2(b.x), R2(b.y), R2(b.z), R2(b.vx), R2(b.vy), R2(b.vz), R2(b.g), KN.indexOf(b.kind), b.team, b.by, b.live ? 1 : 0, b.held, b.setTo], [PH.indexOf(m.phase), R2(m.pt), m.score, m.sets, m.setNo, m.serving, m.teams.map(t => t.touches), m.teams.map(t => t.order.map(p => p.id)), m.winner ?? -1, m.toss ? 1 : 0]]; }

export class Client {
  constructor(room, hostId, flip) { this.host = false; this.room = room; this.hid = hostId; this.flip = flip; this.sq = 0; this.cmds = []; this.le = -1; this.t = 0; this.off = room.on(l => { const h = l.find(q => q.id === hostId); if (h) { this.seen = performance.now(); if (h.d.s && h.d.n !== this.n) { this.n = h.d.n; this.snap = h.d.s; this.new = 1; this.evIn = h.d.e || []; } this.lost = 0; } else this.lost ||= performance.now(); }); }
  send(k, c) { const f = this.flip ? -1 : 1; this.cmds.push([++this.sq, k, R2(c.ax || 0), R2(c.az || 0), c.n || 0, c.precise ? 1 : 0]); while (this.cmds.length > 4) this.cmds.shift(); this.push(); const p = this.g?.me; if (p && k === 'jump') { this.g.m.jump(p); } }
  push() { const i = this.g?.me?.inp; if (i) this.room.set({ i: [R2(i.mx), R2(i.mz), i.run, R2(i.ax), R2(i.az), i.precise, i.hold], c: this.cmds }); }
  clientStep(g) {
    this.g = g; const m = g.m, F = this.flip ? -1 : 1, T = t => t < 0 ? t : this.flip ? 1 - t : t, n0 = this.flip ? m.teams[1].players.length : 0, N = m.players.length, id = i => i < 0 ? i : this.flip ? (i < n0 ? i + (N - n0) : i - n0) : i; m.t += DT; this.t += DT; if (this.t > 1 / 26) { this.t = 0; this.push(); }
    if (this.new) {
      this.new = 0; const [P, b, q] = this.snap; P.forEach((a, i) => { const p = m.players[id(i)]; if (!p) return; const x = a[0] / 100 * F, z = a[2] / 100 * F; p.tvx = (x - (p.sx ?? x)) * 26; p.tvz = (z - (p.sz ?? z)) * 26; p.sx = x; p.sz = z; p.sy = a[1] / 100; p.syaw = a[3] / 100 + (this.flip ? Math.PI : 0); const st = ST[a[4]] || 'idle'; if (st !== p.state) { p.state = st; p.stT = a[5] / 100; } p.bench = !!a[6]; p.charge = a[7] / 100; p.stam = a[8] / 100; if (Math.hypot(p.x - x, p.z - z) > 2) { p.x = x; p.z = z; } });
      const B = m.ball; Object.assign(B, { vx: b[3] / 100 * F, vy: b[4] / 100, vz: b[5] / 100 * F, g: b[6] / 100, kind: KN[b[7]], team: T(b[8]), by: id(b[9]), live: !!b[10], held: id(b[11]), setTo: id(b[12]) }); const tx = b[0] / 100 * F, ty = b[1] / 100, tz = b[2] / 100 * F, d = Math.hypot(tx - B.x, ty - B.y, tz - B.z), k = d > 1.2 ? 1 : .45; B.x += (tx - B.x) * k; B.y += (ty - B.y) * k; B.z += (tz - B.z) * k;
      const sw = a => this.flip ? [a[1], a[0]] : a; m.phase = PH[q[0]]; m.pt = q[1] / 100; m.score = sw(q[2]); m.sets = sw(q[3]); m.setNo = q[4]; m.serving = T(q[5]); sw(q[6]).forEach((v, i) => { m.teams[i].touches = v; }); const o = sw(q[7]), key = JSON.stringify(o) + m.serving; if (key !== this.ok_) { this.ok_ = key; o.forEach((l, i) => { m.teams[i].order = l.map(j => m.players[id(j)]); }); const bn = m.players.map(p => p.bench); m.court(); m.players.forEach((p, i) => { p.bench = bn[i]; }); } m.winner = q[8] < 0 ? undefined : T(q[8]); m.toss = q[9] ? {} : null;
      for (const e of this.evIn) { if (!(e.i > this.le)) continue; this.le = e.i; const c = { ...e }; for (const k2 of ['x', 'z']) if (typeof c[k2] === 'number') c[k2] *= F; if (c.p != null) c.p = id(c.p); if (c.by != null) c.by = id(c.by); if (c.team != null) c.team = T(c.team); if (Array.isArray(c.score)) c.score = sw(c.score); if (Array.isArray(c.sets)) c.sets = sw(c.sets); m.ev.push(c); }
    }
    for (const p of m.players) { if (p.sx == null) continue; p.stT += DT; const me = p === g.me && !p.bench && m.phase !== 'intro'; if (me && !['dive', 'down', 'toss'].includes(p.state) && !(m.phase === 'serve' && m.server() === p)) { const sp = m.spd(p, p.inp.run), l = Math.max(1, Math.hypot(p.inp.mx, p.inp.mz)), ex = p.inp.mx / l * sp - p.vx, ez = p.inp.mz / l * sp - p.vz, e = Math.hypot(ex, ez), a = 34 * DT; if (p.y <= 0) { if (e > a) { p.vx += ex / e * a; p.vz += ez / e * a; } else { p.vx += ex; p.vz += ez; } } p.x += p.vx * DT; p.z = Math.max(.32, p.z + p.vz * DT); const err = Math.hypot(p.sx - p.x, p.sz - p.z), k = err > 1.6 ? .3 : .045; p.x += (p.sx - p.x) * k; p.z += (p.sz - p.z) * k; } else { p.vx = p.tvx * .6 + p.vx * .4; p.vz = p.tvz * .6 + p.vz * .4; p.sx += p.tvx * DT * .5; p.sz += p.tvz * DT * .5; p.x += (p.sx - p.x) * .25; p.z += (p.sz - p.z) * .25; } const oy = p.y; p.y += (p.sy - p.y) * .4; if (p.y < .02) p.y = 0; p.vy = (p.y - oy) / DT * .5; p.yaw += Math.atan2(Math.sin(p.syaw - p.yaw), Math.cos(p.syaw - p.yaw)) * .25; }
    const B = m.ball; if (B.live) { B.vy -= B.g * DT; B.x += B.vx * DT; B.y = Math.max(.16, B.y + B.vy * DT); B.z += B.vz * DT; if (!m.plan0 || m.t - m.plan0 > .1) { m.plan0 = m.t; if (m.phase === 'rally') m.plan(0); else m.teams[0].task = null; } } else if (B.held >= 0) { const p = m.players[B.held]; if (p) { B.x = p.x; B.y = p.y + .95; B.z = p.z - p.s * .45; } }
    if (!this.dead && ((this.lost && performance.now() - this.lost > 3000) || performance.now() - (this.seen || performance.now()) > 9000)) { this.dead = 1; this.onLost?.(); }
  }
  close() { this.off?.(); }
}
