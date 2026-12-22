// Un dino à l'écran : modèle articulé, animations procédurales, dossard, contour.
import * as THREE from 'three';
import { loadSkin, UNIT, REST, B } from './dino3d.js';
import { SKINS, BALLS } from './data.js';
import { loadTex } from './env.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const TEAM = [{ c: '#2f8dff', d: '#0c2f74', l: '#8fd0ff' }, { c: '#ff4b3e', d: '#7a1114', l: '#ffb09a' }];
const NAMES = Object.keys(B);

export class Actor {
  static async make(p) { const a = new Actor(); await a.init(p); return a; }
  async init(p) {
    const s = SKINS[p.skin] || SKINS.panda, { geometry, map } = await loadSkin(SKINS[p.skin] ? p.skin : 'panda'); this.p = p; this.skin = s; this.team = p.team;
    const tc = TEAM[p.team]; this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); this.scale = UNIT * p.h; this.body.scale.setScalar(this.scale);
    this.u = { fl: { value: new THREE.Color(tc.l) }, fa: { value: 0 }, rim: { value: new THREE.Color('#fff4dc') } };
    const mat = new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .3 + (s.glow || 0) }); mat.side = THREE.DoubleSide;
    mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, this.u); sh.fragmentShader = 'uniform vec3 fl,rim;uniform float fa;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', 'float fr=pow(1.-clamp(abs(dot(normalize(vNormal),normalize(vViewPosition))),0.,1.),3.);outgoingLight+=rim*fr*.22;outgoingLight=mix(outgoingLight,fl*(1.05+fr),fa);\n#include <opaque_fragment>'); }; mat.customProgramCacheKey = () => 'dino';
    this.mat = mat; const bones = NAMES.map(n => { const b = new THREE.Bone(); b.position.set(...REST[n]); return b; }); this.b = Object.fromEntries(NAMES.map((n, i) => [n, bones[i]]));
    const mesh = this.mesh = new THREE.SkinnedMesh(geometry, mat), rootB = new THREE.Group(); for (const b of bones) rootB.add(b); this.body.add(rootB); mesh.add(rootB); mesh.updateMatrixWorld(true);
    const inv = bones.map((b, i) => new THREE.Matrix4().makeTranslation(...REST[NAMES[i]].map(v => -v))); this.skel = new THREE.Skeleton(bones, inv); mesh.bind(this.skel, new THREE.Matrix4()); mesh.castShadow = true; mesh.receiveShadow = false; mesh.frustumCulled = false; this.body.add(mesh);
    const om = new THREE.MeshBasicMaterial({ color: tc.d, side: THREE.BackSide }); om.onBeforeCompile = sh => { sh.uniforms.ow = this.ow; sh.vertexShader = 'uniform float ow;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position+normal*ow;'); }; this.ow = { value: 1.05 }; this.om = om; om.customProgramCacheKey = () => 'dinoO';
    const o = new THREE.SkinnedMesh(geometry, om); o.bind(this.skel, new THREE.Matrix4()); o.frustumCulled = false; this.body.add(o); this.outline = o;
    this.bib(p, tc);
    this.t = Math.random() * 9; this.run = 0; this.pose = {}; this.sq = 1; this.sv = 0; this.fa = 0; this.tail = 0; this.tv = 0; this.py = p.yaw; this.lean = 0; this.dive = 0; this.wind = 0;
    for (const k of ['ty', 'trx', 'try', 'trz', 'hrx', 'hry']) this.pose[k] = 0; for (const h of ['L', 'R']) { this.pose['h' + h] = [...REST['hand' + h]]; this.pose['f' + h] = [...REST['foot' + h], 0]; }
  }
  bib(p, tc) { // dossard : nom, numéro, couleur d'équipe
    const c = document.createElement('canvas'); c.width = 256; c.height = 232; const x = c.getContext('2d'); x.fillStyle = tc.d; x.beginPath(); x.roundRect(2, 2, 252, 228, 34); x.fill(); x.fillStyle = tc.c; x.beginPath(); x.roundRect(11, 11, 234, 210, 27); x.fill(); x.fillStyle = 'rgba(255,255,255,.16)'; x.beginPath(); x.roundRect(11, 11, 234, 54, 27); x.fill();
    x.textAlign = 'center'; x.fillStyle = '#fff'; x.strokeStyle = tc.d; x.lineJoin = 'round'; let f = 40; const nm = p.name.toUpperCase().slice(0, 11); do { x.font = `${f}px "Lilita One",sans-serif`; f -= 2; } while (x.measureText(nm).width > 214 && f > 14); x.lineWidth = 8; x.strokeText(nm, 128, 60); x.fillText(nm, 128, 60); x.font = '150px "Lilita One",sans-serif'; x.lineWidth = 15; x.strokeText(p.num, 128, 194); x.fillText(p.num, 128, 194);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const s = this.skin, back = s.gear && !s.gear.some(g => g.side) ? 24 : s.cape ? 22 : s.skirt ? 19.2 : 17.4, n = 10, pos = [], uv = [], idx = []; const top = s.cape || (s.gear && !s.gear[0].side) ? 47 : 48, bot = top - 25;
    for (let j = 0; j <= 1; j++) for (let i = 0; i <= n; i++) { const a = Math.PI + (i / n - .5) * 1.75, r = back - (j ? 0 : 1.4), cx = 0; pos.push(cx + Math.sin(a) * r * .98, j ? bot : top, Math.cos(a) * r); uv.push(i / n, 1 - j); } for (let i = 0; i < n; i++) idx.push(i, i + n + 1, i + 1, i + 1, i + n + 1, i + n + 2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, side: 2, transparent: true, alphaTest: .5, emissive: '#fff', emissiveMap: t, emissiveIntensity: .35 })); m.position.y = -REST.torso[1]; this.b.torso.add(m); this.bibM = m;
    const cg = new THREE.TorusGeometry(6.6, 1.35, 7, 16); cg.rotateX(Math.PI / 2 - .5); this.cm = new THREE.MeshLambertMaterial({ color: tc.c, emissive: tc.c, emissiveIntensity: .35 }); for (const h of ['handL', 'handR']) { const q = new THREE.Mesh(cg, this.cm); q.position.set(0, 6.2, -2.5); this.b[h].add(q); }
  }
  flash(k = 1) { this.fa = Math.max(this.fa, k); }
  squash(v) { this.sv += v; }
  update(dt, v, o) { // v : état du joueur (x,y,z,yaw,vx,vz,vy,state,stT), o : contexte (ballon, phase)
    this.t += dt; const P = this.pose, st = v.state, T = v.stT, t = this.t, c = Math.cos(v.yaw), s = Math.sin(v.yaw), fwd = v.vx * s + v.vz * c, side = v.vx * c - v.vz * s, sp = Math.hypot(v.vx, v.vz), air = v.y > .02;
    let ty = 0, trx = .06, try_ = 0, trz = 0, hrx = 0, hry = 0, hL = [22, 31, 10], hR = [-22, 31, 10], fL = [10.5, 6, 1, 0], fR = [-10.5, 6, 1, 0], rate = 16, handRate = 20, dive = 0;
    const br = Math.sin(t * 3.1); ty += br * .5; hL[1] += br * .8; hR[1] += br * .8;
    if (o.rally && !air && st === 'idle') { ty -= 3.2; trx += .16; hL = [17, 34 + br, 20]; hR = [-17, 34 - br, 20]; fL[0] = 13; fR[0] = -13; }
    if (!air && sp > .35 && st !== 'dive' && st !== 'down') { // course
      this.run += dt * (6 + sp * 2.7); const r = this.run, A = Math.min(1, sp / 3.2), sx = side / sp, sz = fwd / sp, st1 = 11 * A + 2; const f = (q, b) => { const z = Math.sin(q) * st1, l = Math.max(0, Math.cos(q)) * 9 * A; b[0] += z * sx; b[2] += z * sz; b[1] += l; b[3] = l * .05 * sz; }; f(r, fL); f(r + Math.PI, fR); ty += Math.abs(Math.sin(r)) * 3 * A - 1; trx += .2 * sz * A; trz -= .16 * sx * A; const w = Math.sin(r) * 11 * A; if (st === 'idle' || st === 'cheer') { hL = [20, 36, 8 - w * sz]; hR = [-20, 36, 8 + w * sz]; }
    }
    if (air) { const up = clamp(v.vy / 4, -1, 1); fL = [9, 6 - 4, -7 - up * 4, .6]; fR = [-9, 6 - 2, -3 + up * 4, .35]; trx -= .12 * up; if (st === 'jump') { const w = sm(.02, .28, T); hR = [lerp(-20, -22, w), lerp(30, 84, w), lerp(0, -13, w)]; hL = [lerp(20, 13, w), lerp(34, 90, w), lerp(10, 19, w)]; try_ = -.55 * w; trx -= .22 * w; hrx = -.25 * w; } }
    if (st === 'spike') { const w = sm(0, .1, T), k = sm(.1, .4, T); hR = [lerp(-20, -6, w), lerp(92, 66, w) - k * 30, lerp(-8, 34, w) - k * 14]; hL = [18, lerp(70, 34, w), 6]; try_ = lerp(-.5, .55, w) * (1 - k); trx = lerp(-.15, .42, w) * (1 - k * .6); handRate = 45; rate = 30; hrx = -.1; }
    else if (st === 'tip') { const w = sm(0, .16, T); hR = [-8, lerp(84, 96, w) - sm(.2, .4, T) * 40, lerp(8, 24, w)]; hL = [16, 50, 12]; handRate = 30; }
    else if (st === 'block') { const w = sm(0, .16, T); hL = [12, lerp(50, 101, w), lerp(14, 13, w)]; hR = [-12, lerp(50, 101, w), lerp(14, 13, w)]; trx = .04; handRate = 34; hrx = -.35; }
    else if (st === 'bump') { const w = sm(0, .12, T), k = sm(.18, .42, T); hL = [5, lerp(24, 42, w) - k * 6, 27]; hR = [-5, lerp(24, 42, w) - k * 6, 27]; ty -= 5 * (1 - w); trx = .34 * (1 - w * .6); handRate = 40; rate = 26; }
    else if (st === 'set') { const w = sm(0, .12, T), k = sm(.16, .42, T); hL = [9, lerp(76, 96, w) - k * 30, 15]; hR = [-9, lerp(76, 96, w) - k * 30, 15]; ty += w * 3 * (1 - k); hrx = -.4; handRate = 40; }
    else if (st === 'dive') { dive = 1; hL = [9, 64, 40]; hR = [-9, 64, 40]; fL = [9, 5, -10, .8]; fR = [-9, 5, -7, .8]; hrx = -.9; rate = 26; handRate = 30; }
    else if (st === 'down') { dive = 1 - sm(.12, .42, T); hL = [20, 40, 24]; hR = [-20, 40, 24]; ty -= 6; hrx = -.5 * dive; }
    else if (st === 'toss') { const w = sm(0, .2, T); if (!air) { hL = [10, lerp(38, 92, w), 24]; hR = [-20, lerp(32, 62, sm(.1, .5, T)), lerp(8, -12, sm(.1, .5, T))]; } else { hL = [12, 88, 18]; hR = [-20, 90, -12]; } try_ = -.4 * w; hrx = -.45 * w; }
    else if (st === 'cheer') { const j = Math.abs(Math.sin(t * 7.5)); if (!air) { ty += j * 7; fL[1] += j * 7; fR[1] += j * 7; } hL = [20, 78 + j * 12, 10]; hR = [-20, 78 + (1 - j) * 12, 10]; trz = Math.sin(t * 7.5) * .12; hrx = -.25; }
    else if (st === 'sad') { ty -= 2; trx = .3; hrx = .5; hL = [17, 21, 8]; hR = [-17, 21, 8]; hry = Math.sin(t * 2.2) * .25; }
    else if (st === 'call') { hR = [-19, 90 + Math.sin(t * 16) * 5, 8 + Math.cos(t * 16) * 4]; trz = .1; }
    else if (st === 'pose') { hL = [21, 36, 14]; hR = [-24, 52 + br * 2, 14]; }
    if (v.hold) { hL = [6, 40, 24]; hR = [-10, 40, 22]; trx = .08; if (v.charge >= 0) { const k = v.charge; hR = [-20, 40 + k * 34, 4 - k * 20]; try_ = -.5 * k; ty -= k * 4; trx = -.1 * k; } }
    // regard vers le ballon
    if (o.ball && dive < .5) { const dx = o.ball.x - v.x, dz = o.ball.z - v.z, a = Math.atan2(dx * c - dz * s, dx * s + dz * c); if (Math.abs(a) < 2.2) hry += clamp(a, -.9, .9) * .75; hrx += clamp((1.3 + v.y - o.ball.y) / Math.max(1.5, Math.hypot(dx, dz)) * .55, -.55, .3); }
    const k = 1 - Math.exp(-rate * dt), kh = 1 - Math.exp(-handRate * dt); for (const [n, val] of [['ty', ty], ['trx', trx], ['try', try_], ['trz', trz], ['hrx', hrx], ['hry', hry]]) P[n] += (val - P[n]) * k; for (let i = 0; i < 3; i++) { P.hL[i] += (hL[i] - P.hL[i]) * kh; P.hR[i] += (hR[i] - P.hR[i]) * kh; } for (let i = 0; i < 4; i++) { P.fL[i] += (fL[i] - P.fL[i]) * Math.min(1, k * 1.6); P.fR[i] += (fR[i] - P.fR[i]) * Math.min(1, k * 1.6); }
    this.dive += (dive - this.dive) * (1 - Math.exp(-18 * dt)); const b = this.b;
    b.torso.position.y = REST.torso[1] + P.ty; b.torso.rotation.set(P.trx, P.try, P.trz); const off = new THREE.Vector3(0, REST.head[1] - REST.torso[1], 0).applyEuler(b.torso.rotation); b.head.position.set(off.x, b.torso.position.y + off.y, off.z); b.head.rotation.set(P.trx * .35 + P.hrx, P.try * .4 + P.hry, P.trz * .5, 'YXZ');
    const g = new THREE.Vector3(0, REST.gear[1] - REST.torso[1], REST.gear[2]).applyEuler(b.torso.rotation); b.gear.position.set(g.x, b.torso.position.y + g.y, g.z); b.gear.rotation.copy(b.torso.rotation); const cr = new THREE.Vector3(0, REST.crest[1] - REST.head[1], REST.crest[2]).applyEuler(b.head.rotation); b.crest.position.copy(b.head.position).add(cr); b.crest.rotation.copy(b.head.rotation);
    b.handL.position.set(...P.hL); b.handR.position.set(...P.hR); const lift = h => clamp((h - 45) / 45, 0, 1) * -1.9; b.handL.rotation.x = lift(P.hL[1]); b.handR.rotation.x = lift(P.hR[1]); b.footL.position.set(P.fL[0], P.fL[1], P.fL[2]); b.footR.position.set(P.fR[0], P.fR[1], P.fR[2]); b.footL.rotation.x = P.fL[3]; b.footR.rotation.x = P.fR[3];
    // queue et crête : mouvement secondaire
    let dy = Math.atan2(Math.sin(v.yaw - this.py), Math.cos(v.yaw - this.py)) / Math.max(dt, .001); this.py = v.yaw; const want = clamp(-dy * .09 - side * .06, -.7, .7) + Math.sin(t * 2.4) * .1 + (sp > 1 ? Math.sin(this.run) * .22 : 0); this.tv += (want - this.tail) * 90 * dt - this.tv * 9 * dt; this.tail += this.tv * dt; this.lag = lerp(this.lag || 0, clamp(v.vy * .05 - fwd * .03, -.4, .4), 1 - Math.exp(-9 * dt));
    let px = 0, pyy = REST.tail1[1] + P.ty, pz = REST.tail1[2], ay = 0, ax = -this.lag * .8; const seg = [[REST.tail2[1] - REST.tail1[1], REST.tail2[2] - REST.tail1[2]], [REST.tail3[1] - REST.tail2[1], REST.tail3[2] - REST.tail2[2]]]; for (let i = 0; i < 3; i++) { const n = b['tail' + (i + 1)]; ay += this.tail * [.35, .5, .6][i]; ax += -this.lag * .35; n.position.set(px, pyy, pz); n.rotation.set(ax, ay, 0, 'YXZ'); if (i < 2) { const q = new THREE.Vector3(0, seg[i][0], seg[i][1]).applyEuler(n.rotation); px += q.x; pyy += q.y; pz += q.z; } } b.crest.rotation.x += this.lag * .5; b.gear.rotation.x += Math.max(0, -this.lag) * .5 + clamp(fwd * .03, 0, .25);
    // corps entier
    this.sv += (1 - this.sq) * 260 * dt - this.sv * 15 * dt; this.sq = clamp(this.sq + this.sv * dt, .72, 1.25); this.root.position.set(v.x, v.y, v.z); this.root.rotation.y = v.yaw; const d = this.dive; this.body.rotation.x = d * 1.32; this.body.position.set(0, d * .3, d * -.45); this.body.scale.set(this.scale * (2 - this.sq), this.scale * this.sq, this.scale * (2 - this.sq));
    this.fa = Math.max(0, this.fa - dt * 3.4); this.u.fa.value = Math.min(.72, this.fa);
  }
  glow(col, w) { this.om.color.set(col || TEAM[this.team].d); this.ow.value = w || 1.05; }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); this.om.dispose(); this.bibM.material.map.dispose(); this.bibM.geometry.dispose(); this.bibM.material.dispose(); }
}

export async function makeBall(id) {
  const d = BALLS[id] || BALLS.lave, t = await loadTex(`assets/balls/${BALLS[id] ? id : 'lave'}.webp`), g = new THREE.SphereGeometry(.2, 28, 20), p = g.attributes.position, uv = g.attributes.uv, k = d.r * .5 / .2 * .97; for (let i = 0; i < p.count; i++) uv.setXY(i, .495 + p.getX(i) * k, .495 + p.getY(i) * k);
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: .45 })); m.castShadow = true; const grp = new THREE.Group(); grp.add(m); if (d.cone) { const cm = new THREE.MeshLambertMaterial({ color: d.cone[0], emissive: d.cone[0], emissiveIntensity: .3 }), n = d.cone[1]; for (let i = 0; i < n; i++) { const y = 1 - (i + .5) / n * 2, r = Math.sqrt(1 - y * y), a = i * 2.4, v = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), c = new THREE.Mesh(new THREE.ConeGeometry(d.cone[2] * .55, d.cone[2] * 1.2, 7), cm); c.position.copy(v).multiplyScalar(.2 + d.cone[2] * .45); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); m.add(c); } }
  grp.spin = m; return grp;
}
