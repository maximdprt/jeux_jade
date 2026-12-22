// Affichage d'un match : boucle, caméra, commandes, repères, réactions aux événements.
import * as THREE from 'three';
import { Match, DT, COMBO } from './sim.js';
import { buildEnv } from './env.js';
import { Actor, makeBall, TEAM } from './actor.js';
import { FX, marker, tier } from './fx.js';
import { SKINS } from './data.js';
import { S } from './save.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, V3 = THREE.Vector3;
export const DEFKEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', run: 'ShiftLeft', jump: 'Space', dive: 'ControlLeft', dive2: 'KeyC', bump: 'KeyE', set: 'KeyQ', tip: 'KeyR', block: 'KeyF', call: 'KeyG', cam: 'KeyV' };
const AZ = { KeyW: 'Z', KeyA: 'Q', KeyQ: 'A', KeyZ: 'W', Semicolon: 'M', KeyM: ',' };
export function keyName(c) { if (!c) return '?'; const n = { Space: 'Espace', ShiftLeft: 'Maj', ShiftRight: 'Maj dr.', ControlLeft: 'Ctrl', ControlRight: 'Ctrl dr.', AltLeft: 'Alt', Tab: 'Tab', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }[c]; if (n) return n; if (S.opt.kb === 'azerty' && AZ[c]) return AZ[c]; return c.replace(/^Key|^Digit/, ''); }
export const keyOf = a => S.opt.keys[a] || DEFKEYS[a];

export class Game {
  constructor(canvas, hud, snd) {
    this.cv = canvas; this.hud = hud; this.snd = snd; this.keys = new Set(); this.mouse = { x: 0, y: -.1, l: 0, r: 0, moved: 0 }; this.run = false; this.paused = false; this.camMode = 0; this.zoom = 1; this.pad = {}; this.touch = { x: 0, y: 0, on: 0 }; this.bind();
  }
  gl() {
    if (this.r) return; const r = this.r = new THREE.WebGLRenderer({ canvas: this.cv, antialias: true, powerPreference: 'high-performance' }); r.toneMapping = THREE.NoToneMapping; r.shadowMap.type = THREE.PCFSoftShadowMap; this.cam = new THREE.PerspectiveCamera(48, 1, .1, 400); this.ray = new THREE.Raycaster(); this.resize(); addEventListener('resize', () => this.resize());
  }
  setQ(q) { this.q = q; const pr = [Math.min(1, devicePixelRatio), Math.min(1.5, devicePixelRatio), Math.min(2, devicePixelRatio)][q]; this.pr = pr; this.r.setPixelRatio(pr); this.r.shadowMap.enabled = q > 0; this.resize(); }
  resize() { if (!this.r) return; const w = innerWidth, h = innerHeight; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  async start(cfg, prog = () => { }) {
    this.stop(); this.gl(); this.cfg = cfg; this.net = cfg.net || null; this.myId = cfg.myId || 'me'; const qo = S.opt.quality; this.auto = qo === 'auto'; this.setQ(this.auto ? 2 : +qo); prog(.05);
    const m = this.m = cfg.match || new Match(cfg); this.scene = new THREE.Scene(); this.env = await buildEnv(this.scene, cfg.terrain, { hw: m.hw, hl: m.hl, size: m.size, quality: this.q }); prog(.4); this.fx = new FX(this.scene, this.q);
    let n = 0; this.actors = []; const jobs = m.players.map(async (p, i) => { p.el = (SKINS[p.skin] || {}).el || 'etoile'; const a = await Actor.make(p); this.actors[i] = a; this.scene.add(a.root); prog(.4 + .45 * ++n / m.players.length); }); await Promise.all(jobs); this.ballM = await makeBall(cfg.ball); this.scene.add(this.ballM); prog(.9);
    this.me = m.players.find(p => p.human === this.myId) || null; if (this.me) this.me.inp.az = -6; this.mk = {}; for (const k of ['self', 'land', 'aim', 'spot', 'cross', 'target']) { const q = this.mk[k] = marker(k); this.scene.add(q); } this.mk.self.material.uniforms.c.value.set('#5dffa0'); this.mk.self.material.uniforms.c2.value.set('#38c8ff'); this.mk.aim.material.uniforms.c.value.set('#7dffb0'); this.mk.spot.material.uniforms.c.value.set('#ffffff'); this.mk.cross.material.uniforms.c.value.set('#ff4a5a'); this.mk.target.material.uniforms.c.value.set('#ffd23a'); this.mk.target.material.uniforms.c2.value.set('#ff5a3a');
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 22), 3)); this.arc = new THREE.Points(pg, new THREE.PointsMaterial({ color: '#ffffff', size: .13, transparent: true, opacity: .9, depthTest: false })); this.arc.frustumCulled = false; this.arc.visible = false; this.scene.add(this.arc);
    this.prev = m.players.map(p => ({ x: p.x, y: p.y, z: p.z })); this.pb = { x: 0, y: 1, z: 0 }; this.acc = 0; this.time = 0; this.ts = 1; this.hs = 0; this.slow = 0; this.shake = 0; this.cp = new V3(0, 8, m.hl + 12); this.cl = new V3(0, 1, 0); this.foc = null; this.fps = { n: 0, t: 0, bad: 0 }; this.aim = { x: 0, z: -6 }; this.ended = 0; this.stepD = 0;
    this.hud.begin(this); this.r.compile(this.scene, this.cam); prog(1); this.run = true; this.paused = false; this.last = performance.now(); this.env.cheer(.6); this.snd.music('match'); if (!cfg.manual) this.raf = requestAnimationFrame(this.loop);
  }
  stop() { this.run = false; cancelAnimationFrame(this.raf); if (this.scene) { this.actors.forEach(a => a && a.dispose()); this.fx.dispose(); this.env.dispose(); this.scene = null; } this.hud.end(); this.keys.clear(); this.mouse.l = this.mouse.r = 0; }
  loop = now => { if (!this.run) return; this.raf = requestAnimationFrame(this.loop); const dt = Math.min(.05, (now - this.last) / 1000 || .016); this.last = now; this.frame(dt); if (this.auto && !this.paused) { const f = this.fps; f.n++; f.t += dt; if (f.t > 2.5) { const v = f.n / f.t; if (v < 46 && this.time > 4) { if (this.pr > 1) { this.pr = Math.max(1, this.pr - .5); this.r.setPixelRatio(this.pr); this.resize(); } else if (++f.bad > 1 && this.r.shadowMap.enabled && v < 38) { this.r.shadowMap.autoUpdate = false; this.pr = .8; this.r.setPixelRatio(.8); this.resize(); } } f.n = f.t = 0; } } };

  // ---------- commandes
  bind() {
    const act = c => { for (const k in DEFKEYS) if (keyOf(k) === c) return k; };
    addEventListener('keydown', e => { if (!this.run) return; if (e.code === 'Escape') { if (!e.repeat) this.hud.onPause(); e.preventDefault(); return; } if (this.paused) return; const a = act(e.code), d = /^(Digit|Numpad)([1-4])$/.exec(e.code); if (a || d || ['Tab', 'Space'].includes(e.code)) e.preventDefault(); if (e.repeat) return; this.keys.add(e.code); if (d) this.combo(+d[2]); else if (a) this.press(a); });
    addEventListener('keyup', e => { this.keys.delete(e.code); }); addEventListener('blur', () => { this.keys.clear(); this.mouse.l = this.mouse.r = 0; });
    this.cv.addEventListener('pointermove', e => { this.mouse.x = e.clientX / innerWidth * 2 - 1; this.mouse.y = 1 - e.clientY / innerHeight * 2; this.mouse.moved = 1; });
    this.cv.addEventListener('pointerdown', e => { if (!this.run || this.paused || e.pointerType === 'touch') return; e.preventDefault(); this.mouse.x = e.clientX / innerWidth * 2 - 1; this.mouse.y = 1 - e.clientY / innerHeight * 2; if (e.button === 0) { this.mouse.l = 1; if (!this.serving()) this.cmd('spike'); } if (e.button === 2) this.mouse.r = 1; });
    addEventListener('pointerup', e => { if (e.button === 0) this.mouse.l = 0; if (e.button === 2) this.mouse.r = 0; }); this.cv.addEventListener('contextmenu', e => e.preventDefault()); this.cv.addEventListener('wheel', e => { if (this.run) { this.zoom = clamp(this.zoom + Math.sign(e.deltaY) * .08, .7, 1.35); e.preventDefault(); } }, { passive: false });
  }
  serving() { const m = this.m; return this.me && m.phase === 'serve' && m.server() === this.me; }
  press(a) { if (a === 'cam') { this.camMode = (this.camMode + 1) % 3; this.hud.toast(['Caméra haute', 'Caméra épaule', 'Caméra télé'][this.camMode]); } else if (a === 'dive' || a === 'dive2') this.cmd('dive'); else if (['jump', 'bump', 'set', 'tip', 'block', 'call'].includes(a)) this.cmd(a); }
  combo(n) { const m = this.m, p = this.me; if (!p) return; if (this.serving()) { if (n <= 2) { this.cmd('want', { n }); this.hud.toast(n === 2 ? 'Service smashé' : 'Service flottant'); } return; } const tm = m.teams[p.team], mine = tm.task && tm.task.id === p.id && m.ball.team === p.team && tm.touches >= 1; if (mine && tm.touches < 3 && tm.task.k !== 'spike') { this.cmd('set', { n }); this.hud.toast(COMBO[n].n); } else { this.cmd('want', { n }); this.hud.toast('Demande : ' + COMBO[n].n); } }
  cmd(k, o = {}) { const p = this.me; if (!p || !this.run) return; this.snd.start(); const c = { ax: this.aim.x, az: this.aim.z, precise: this.mouse.r ? 1 : 0, ...o }; if (this.net && !this.net.host) this.net.send(k, c); else this.m.command(p, k, c); }
  gamepad() {
    const g = navigator.getGamepads ? [...navigator.getGamepads()].find(q => q && q.connected) : null; if (!g) { this.gp = null; return; } const b = i => g.buttons[i]?.pressed, dz = v => Math.abs(v) < .18 ? 0 : v, P = this.pad, on = (i, f) => { if (b(i) && !P[i]) f(); P[i] = b(i); }; this.gp = { x: dz(g.axes[0]), y: dz(g.axes[1]), run: b(4) || b(10) };
    const rx = dz(g.axes[2] || 0), ry = dz(g.axes[3] || 0); if (rx || ry) { this.padAim = { x: clamp((this.padAim?.x ?? 0) + rx * .13, -this.m.hw, this.m.hw), z: clamp((this.padAim?.z ?? -6) + ry * .16, -this.m.hl, this.m.hl) }; } on(0, () => this.cmd('jump')); on(1, () => this.cmd('dive')); on(2, () => this.cmd('bump')); on(3, () => this.cmd('set')); on(5, () => this.cmd('block')); on(7, () => { if (!this.serving()) this.cmd('spike'); }); on(6, () => { }); on(11, () => this.cmd('tip')); on(12, () => this.combo(1)); on(14, () => this.combo(2)); on(15, () => this.combo(3)); on(13, () => this.cmd('call')); on(9, () => this.hud.onPause()); this.gp.hold = b(7); this.gp.prec = b(6);
  }
  input() {
    const p = this.me; if (!p) return; const k = c => this.keys.has(keyOf(c)), i = p.inp; let mx = (k('right') ? 1 : 0) - (k('left') ? 1 : 0), mz = (k('down') ? 1 : 0) - (k('up') ? 1 : 0); if (this.keys.has('ArrowRight')) mx = 1; if (this.keys.has('ArrowLeft')) mx = -1; if (this.keys.has('ArrowDown')) mz = 1; if (this.keys.has('ArrowUp')) mz = -1;
    let run = k('run'), hold = this.mouse.l, prec = this.mouse.r; if (this.gp) { if (this.gp.x || this.gp.y) { mx = this.gp.x; mz = this.gp.y; } run ||= this.gp.run; hold ||= this.gp.hold; prec ||= this.gp.prec; } if (this.touch.on) { mx = this.touch.x; mz = this.touch.y; run = Math.hypot(mx, mz) > .92; } if (this.touch.hold) hold = 1; if (this.auto_) return;
    i.mx = mx; i.mz = mz; i.run = run ? 1 : 0; i.ax = this.aim.x; i.az = this.aim.z; i.precise = prec ? 1 : 0; i.hold = hold ? 1 : 0;
  }
  updateAim() { const m = this.m; if (this.padAim && this.gp) { this.aim = this.padAim; return; } if (this.touch.used) { const f = m.teams[1].act, s = this.touch.x; this.aim = { x: clamp(s * m.hw * .9, -m.hw + .5, m.hw - .5), z: -m.hl * .68 }; return; } this.ray.setFromCamera({ x: this.mouse.x, y: this.mouse.y }, this.cam); const o = this.ray.ray.origin, d = this.ray.ray.direction; let t = d.y < -.01 ? -o.y / d.y : 60; let x = o.x + d.x * t, z = o.z + d.z * t; this.aim = { x: clamp(x, -m.hw + .15, m.hw - .15), z: clamp(z, -m.hl + .2, m.hl - .2) }; }

  // ---------- une image
  frame(dt) {
    const m = this.m; if (!m || !this.scene) return; this.gamepad(); if (this.paused && !this.net) { this.render(0); return; }
    if (!this.net) { this.hs = Math.max(0, this.hs - dt); this.slow = Math.max(0, this.slow - dt); const p = this.me, zen = p && p.inp.precise && p.y > .1 && m.phase === 'rally' && !this.cfg.ranked && m.teams[p.team].task?.id === p.id; const want = this.hs > 0 ? .06 : this.slow > 0 ? .3 : zen ? .42 : 1; this.ts = want < this.ts ? want : Math.min(want, this.ts + dt * 5); } else this.ts = 1;
    this.updateAim(); this.acc += dt * this.ts; let n = 0; while (this.acc >= DT && n++ < 6) { m.players.forEach((p, i) => { const q = this.prev[i]; q.x = p.x; q.y = p.y; q.z = p.z; }); Object.assign(this.pb, { x: m.ball.x, y: m.ball.y, z: m.ball.z }); this.input(); if (this.net && !this.net.host) this.net.clientStep(this); else { if (this.net) this.net.hostInputs(m); m.step(); if (m.drill) m.drillWatch(); if (this.net) this.net.hostSend(m); } for (const e of m.ev) this.event(e); m.ev.length = 0; this.acc -= DT; } if (n >= 6) this.acc = 0;
    this.time += dt; this.render(dt * this.ts, dt);
    if (m.phase === 'end' && !this.ended) { this.ended = 1; const go = () => { if (this.run && this.ended === 1) { this.ended = 2; this.cfg.onEnd?.(m); } }; this.cfg.manual ? go() : setTimeout(go, m.drill ? 900 : 3200); }
  }
  render(dt, rdt = dt) {
    const m = this.m, k = this.acc / DT, b = m.ball, B = { x: lerp(this.pb.x, b.x, k), y: lerp(this.pb.y, b.y, k), z: lerp(this.pb.z, b.z, k), vx: b.vx, vy: b.vy, vz: b.vz, kind: b.kind, held: b.held }; if (Math.hypot(b.x - this.pb.x, b.z - this.pb.z) > 2) Object.assign(B, { x: b.x, y: b.y, z: b.z });
    const O = { ball: m.phase === 'rally' || m.phase === 'serve' ? B : null, rally: m.phase === 'rally' || m.phase === 'serve' }; const tm0 = this.me ? m.teams[this.me.team] : m.teams[0];
    m.players.forEach((p, i) => { const a = this.actors[i], q = this.prev[i], v = this.vv ||= {}; v.x = lerp(q.x, p.x, k); v.y = lerp(q.y, p.y, k); v.z = lerp(q.z, p.z, k); if (Math.abs(p.x - q.x) + Math.abs(p.z - q.z) > 1.5) { v.x = p.x; v.z = p.z; } v.yaw = p.yaw; v.vx = p.vx; v.vy = p.vy; v.vz = p.vz; v.state = p.state; v.stT = p.stT; v.hold = b.held === p.id; v.charge = p.charge; a.update(dt, v, O); a.rx = v.x; a.ry = v.y; a.rz = v.z; if (p.state === 'dive' && p.y === 0 && Math.hypot(p.vx, p.vz) > 2 && Math.random() < dt * 40) this.fx.dust(v.x, v.z, 1, this.env.T.dust, 1.1); else if (p.y === 0 && Math.hypot(p.vx, p.vz) > 5.2 && Math.random() < dt * 14) this.fx.dust(v.x, v.z, 1, this.env.T.dust, .7); });
    // ballon
    const own = b.by >= 0 ? m.players[b.by] : null; this.ballM.position.set(B.x, Math.max(.2, B.y), B.z); this.ballM.visible = b.live || b.held >= 0; const sp = Math.hypot(b.vx, b.vz), ax = new V3(b.vz, 0, -b.vx); if (sp > .2) this.ballM.spin.rotateOnWorldAxis(ax.normalize(), dt * (3 + sp * (b.kind === 'spike' ? 1.4 : .5))); const st = b.live ? clamp(Math.hypot(b.vx, b.vy, b.vz) / 60, 0, .3) : 0; this.ballM.scale.setScalar(1 + st * .2); this.fx.trailStep(B, b.live && b.kind !== 'toss' && m.phase !== 'end', b.team, own, dt || .0001, this.cam);
    this.env.update(dt, this.time); this.fx.update(dt); this.markers(B, tm0, rdt); this.camera(B, rdt); this.r.render(this.scene, this.cam); this.hud.frame(this, B, rdt); if (this.me && this.me.y === 0) { const v = Math.hypot(this.me.vx, this.me.vz); this.stepD += v * dt; if (this.stepD > 1.25) { this.stepD = 0; this.snd.step(); } }
  }
  markers(B, tm, dt) {
    const m = this.m, K = this.mk, p = this.me, t = this.time; for (const k in K) K[k].material.uniforms.t.value = t; if (!p) { for (const k in K) K[k].visible = false; return; } const a = this.actors[p.id];
    K.self.visible = !p.bench; K.self.position.set(a.rx, .036, a.rz); K.self.scale.setScalar(.72 * (1 + p.y * .25)); K.self.rotation.z = Math.atan2(this.aim.x - a.rx, this.aim.z - a.rz) + 0; K.self.material.uniforms.s.value = p.stam; K.self.material.uniforms.o.value = .95;
    const showAim = m.phase === 'rally' || m.phase === 'serve'; K.aim.visible = showAim; K.aim.position.set(this.aim.x, .04, this.aim.z); K.aim.scale.setScalar(p.inp.precise ? .62 + Math.sin(t * 8) * .03 : .46); K.aim.material.uniforms.c.value.set(p.inp.precise ? '#ffe14a' : '#7dffb0');
    // point de chute
    const b = m.ball, L = b.live && m.phase === 'rally' ? m.landing() : null; K.land.visible = K.cross.visible = false; this.toMe = false;
    if (L && b.kind !== 'toss') {
      const task = tm.task, toSet = b.kind === 'set' && b.team === p.team && task && task.k === 'spike', x = toSet ? task.x : task && b.team === p.team && task.k === 'set' ? task.x : L.x, z = toSet ? task.z : task && b.team === p.team && task.k === 'set' ? task.z : L.z, left = toSet || (task && task.k === 'set') ? task.t - m.t : L.t, mine = L.z * p.s > -.3 || b.team === p.team && toSet;
      const out = Math.abs(L.x) > m.hw + .16 || Math.abs(L.z) > m.hl + .16; if (out && b.team !== p.team && m.cfg.assist && mine && b.kind !== 'block') { K.cross.visible = true; K.cross.position.set(L.x, .05, L.z); K.cross.scale.setScalar(.36); }
      else { K.land.visible = true; K.land.position.set(x, .045, z); K.land.scale.setScalar(mine ? .74 : .5); K.land.material.uniforms.s.value = clamp(left / 1.3, .0, 1); const u = clamp(left / .9, 0, 1), c = K.land.material.uniforms.c.value; mine ? c.set('#ff7a2a').lerp(new THREE.Color('#ffe14a'), u) : c.set('#ffffff'); K.land.material.uniforms.o.value = mine ? 1 : .45; }
      this.toMe = task && task.id === p.id && m.phase === 'rally'; this.toMeK = task && task.k;
    }
    // place conseillée
    const recv = m.phase === 'serve' && m.serving !== p.team, h = m.home(p, recv ? 'recv' : 'base'); const spot = !m.drill && m.phase !== 'point' && m.phase !== 'end' && !this.toMe && !this.serving() && m.cfg.assist !== false; const sx = h[0] * p.s, sz = h[1] * p.s; K.spot.visible = spot && Math.hypot(sx - p.x, sz - p.z) > .9; K.spot.position.set(sx, .034, sz); K.spot.scale.setScalar(.4); K.spot.material.uniforms.o.value = .6;
    const d = m.drill; K.target.visible = !!(d && d.tg && (m.phase === 'rally' || m.phase === 'serve')); if (K.target.visible) { K.target.position.set(d.tg.x, .042, d.tg.z); K.target.scale.setScalar(d.tg.r * .8); }
    // aperçu de la trajectoire quand on vise (clic droit)
    const prec = p.inp.precise && (m.phase === 'rally' || this.serving()); this.arc.visible = !!prec; if (prec) { const P = this.arc.geometry.attributes.position, near = this.toMe && this.toMeK === 'spike', x0 = near ? m.teams[p.team].task.x : a.rx, y0 = near ? m.teams[p.team].task.h : p.y + 1.9, z0 = near ? m.teams[p.team].task.z : a.rz - .3 * p.s; const over = this.aim.z * p.s < 0, H = over ? (this.serving() ? 2.4 : .35) : 2.6; for (let i = 0; i < 22; i++) { const u = i / 21; P.setXYZ(i, lerp(x0, this.aim.x, u), lerp(y0, .05, u) + Math.sin(u * Math.PI) * H, lerp(z0, this.aim.z, u)); } P.needsUpdate = true; }
  }
  camera(B, dt) {
    const m = this.m, p = this.me, C = this.cam; let fx, fz, x, y, z, lx, ly, lz, fov = 53; const Z = this.zoom; if (p) { const a = this.actors[p.id]; fx = a.rx; fz = a.rz; } else { fx = 0; fz = 4.5; }
    const nar = clamp(1.5 - C.aspect, 0, .9); if (this.camMode === 1) { x = fx * .92 + B.x * .06; y = 2.7 * Z + nar * 2; z = fz + 4.3 * Z + nar * 3; lx = fx * .7 + B.x * .2; ly = 1.7 + clamp(B.y - 2.5, 0, 5) * .22; lz = fz - 6; fov = 58; } else if (this.camMode === 2) { x = 0; y = 9.4 * Z; z = m.hl + 8.6 * Z + nar * 7; lx = 0; ly = .4; lz = -1.4; }
    else { const cz = clamp(fz, 1.5, m.hl + 1.2); z = clamp(cz + 8.3, 11.4, m.hl + 9.2) * (.45 + .55 * Z) + nar * 7; y = (6.3 + (z - 11) * .34) * Z + nar * 2.5; x = clamp(fx * .52 + B.x * .16, -4, 4); lx = x * .72; ly = 1.25 + clamp(B.y - 3.4, 0, 5) * .24; lz = clamp(cz - 6.6, -4.4, 1.6); }
    if (p && p.inp.precise && p.y > .05) { fov -= 7; lx = lerp(lx, this.aim.x, .2); }
    if (this.foc && m.phase === 'point' && m.pt > .7) { const a = this.actors[this.foc.id]; const near = a.rz > -2; lx = lerp(lx, a.rx, .6); lz = lerp(lz, a.rz, .45); if (near) { x = lerp(x, a.rx * .9, .5); z = Math.max(a.rz + 4.6, lerp(z, a.rz + 5.2, .6)); y = lerp(y, 2.9, .6); } fov -= 5; }
    if (m.phase === 'intro') { const k = clamp(m.pt / 2.6, 0, 1); x += Math.sin(k * 1.4) * 9; y += k * 5; z += k * 3; } if (m.phase === 'end' || m.phase === 'setend') { const w = Math.sin(this.time * .3) * .5; x = Math.sin(w) * 9; z = 3 + Math.cos(w) * 9; y = 3.6; lx = 0; ly = 1.2; lz = m.winner === 1 || (m.phase === 'setend' && m.serving === 1) ? -4 : 2.5; if (lz < 0) z = 6; }
    const s = 1 - Math.exp(-dt * (this.camMode === 1 ? 7 : 4.6)), T = this.tmp ||= new V3(); this.cp.lerp(T.set(x, y, z), s); this.cl.lerp(T.set(lx, ly, lz), s); C.position.copy(this.cp); this.shake = Math.max(0, this.shake - dt * 2.4); const q = this.shake * this.shake * .32; if (q > .0005) { C.position.x += Math.sin(this.time * 71) * q; C.position.y += Math.sin(this.time * 93 + 1) * q; } C.lookAt(this.cl); C.rotation.z += Math.sin(this.time * 83) * q * .06; const f = lerp(C.fov, fov, s); if (Math.abs(f - C.fov) > .01) { C.fov = f; C.updateProjectionMatrix(); }
  }

  // ---------- réactions
  event(e) {
    const m = this.m, P = i => m.players[i], fx = this.fx, s = this.snd, pan = x => clamp(x / 7, -1, 1), me = this.me, H = this.hud;
    switch (e.t) {
      case 'hit': { const p = P(e.p), a = this.actors[e.p]; a.flash(.55 + (e.perf ? .3 : 0)); a.squash(e.k === 'bump' ? -2.2 : 1.6); fx.hit(e, p, p.team, e.sp); const pw = clamp(e.sp / 20, .3, 1.2); s.hit(e.k, pw, pan(e.x), e.perf); if (e.k === 'spike' || e.k === 'serve' && e.sp > 14) { this.shake = Math.min(1, this.shake + pw * .55); if (e.q > .6) this.hs = .04 + (p === me ? .03 : 0); if (e.k === 'spike') { s.crowd(.3 + pw * .25, .7); this.env.cheer(.35); } } if (p === me && e.tm) H.pop(e.tm, a.rx, 2.3 + p.y, a.rz, e.tm === 'Parfait !' ? 'perf' : e.tm === 'Bien' ? 'ok' : 'bad'); if (p === me && e.k === 'serve') H.pop(e.q > .9 ? 'Parfait !' : e.q > .6 ? 'Bon service' : 'Mal dosé', a.rx, 2.5, a.rz, e.q > .9 ? 'perf' : e.q > .6 ? 'ok' : 'bad'); break; }
      case 'block': { const p = P(e.p), a = this.actors[e.p]; a.flash(.9); fx.hit({ x: e.x, y: e.y, z: 0, k: 'spike', q: 1, perf: e.o === 'kill' ? 1 : 0 }, p, p.team, 20); fx.ring(e.x, e.y, 0, .2, 2, .35, TEAM[p.team].l, .16, .9, .001); s.block(e.o, pan(e.x)); this.shake = 1; this.hs = e.o === 'kill' ? .1 : .05; H.pop(e.o === 'kill' ? 'CONTRE !' : e.o === 'soft' ? 'Touché !' : 'Dévié !', e.x, e.y + .5, 0, e.o === 'kill' ? 'perf' : 'ok'); s.crowd(.7); this.env.cheer(.7); break; }
      case 'ground': { fx.ground(e, e.by >= 0 && e.team >= 0 ? P(e.by) : null, this.env.T.dust); s.ground(e.v, pan(e.x)); if (e.first) { this.shake = Math.min(1, this.shake + clamp(e.v / 26, 0, .7)); H.pop(e.in ? 'DEDANS' : 'DEHORS', e.x, .9, e.z, e.in ? 'in' : 'out'); } break; }
      case 'net': this.env.hitNet(e.x, e.y, (m.ball.team === 0 ? -1 : 1) * .45); s.net(); break;
      case 'jump': { const p = P(e.p), a = this.actors[e.p]; a.squash(3.2); fx.column(p.x, p.z, tier(p.level) > 2 ? SKINS[p.skin]?.c || '#fff' : '#ffffff', 1.5); fx.dust(p.x, p.z, 4, this.env.T.dust, .8); if (p === me) s.jump(); break; }
      case 'land': { const p = P(e.p); this.actors[e.p].squash(-3.6); fx.dust(p.x, p.z, 5, this.env.T.dust, .9); break; }
      case 'dive': fx.dust(P(e.p).x, P(e.p).z, 8, this.env.T.dust, 1.2); if (P(e.p) === me || Math.random() < .4) s.dive(); break;
      case 'whiff': if (P(e.p) === me) s.whiff(); break;
      case 'no': if (P(e.p) === me) { H.toast(e.m); s.ui('no'); } break;
      case 'call': { const p = P(e.p); H.pop(e.n ? COMBO[e.n].n + ' !' : ['J\u2019ai !', 'À moi !', 'Mienne !'][e.i % 3], p.x, 2.4 + p.y, p.z, 'call' + p.team, e.p); s.roar(s.ctx?.currentTime, pan(p.x)); break; }
      case 'ready': s.whistle(); H.serve(P(e.p)); this.foc = null; break;
      case 'point': { const p = e.p >= 0 ? P(e.p) : null, us = e.team === (me ? me.team : 0); s.whistle(1); this.foc = e.good ? p : null; H.point(e, p, us); s.crowd(us ? 1 : .55, 2.6); this.env.cheer(us ? 1 : .45); const a = p && this.actors[p.id]; if (e.good && a) { fx.confetti(a.rx, a.rz, [TEAM[p.team].c, TEAM[p.team].l, '#fff', '#ffe14a'], us ? 46 : 22); a.flash(.5); } if (m.over >= 0) { this.slow = .9; } const [A, Bb] = m.score; s.int = Math.max(A, Bb) / m.toPoints; if (us) setTimeout(() => { if (!this.run) return; const al = m.teams[me ? me.team : 0].act.filter(q => q !== p), q = al[e.i % al.length]; if (q && this.m === m && m.phase === 'point') H.pop(['Bien joué !', 'Énorme !', 'Oui !', 'Bravo !'][e.i % 4], q.x, 2.4, q.z, 'call' + q.team, q.id); }, 700); break; }
      case 'rotate': if (me && e.team === me.team) H.toast('Rotation'); break;
      case 'setend': H.setEnd(e); s.jingle(e.team === (me ? me.team : 0)); s.crowd(1, 3); this.env.cheer(1); break;
      case 'end': if (!m.drill) { const w = e.team === (me ? me.team : 0); s.jingle(w); s.crowd(1, 4); this.env.cheer(1.5); for (let i = -2; i < 3; i++) fx.confetti(i * 3, e.team === 0 ? 4 : -4, [TEAM[e.team].c, '#fff', '#ffe14a', '#7dff9a', '#ff7ac0'], 40); H.finish(w); } break;
      case 'drill': H.drill(e, m.drill); s.ui(e.pts >= 2 ? 'go' : e.pts ? '' : 'no'); if (e.pts === 3) { s.crowd(.6); this.env.cheer(.7); fx.confetti(m.drill.tg.x, m.drill.tg.z, ['#ffe14a', '#fff', '#7dff9a'], 26); } break;
      case 'feed': s.ui(); break;
    }
  }
}
