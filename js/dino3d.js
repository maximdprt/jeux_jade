// Transforme un dessin 2D de dino en personnage 3D articulé.
// Les 30 dessins partagent la même pose : une seule calibration sert à tous.
// Repère local (unités = % de l'image) : x = gauche du dino, y = haut, z = avant.
import * as THREE from 'three';
import { SKINS } from './data.js';

const TH = 50 * Math.PI / 180, CT = Math.cos(TH), ST = Math.sin(TH);
export const UNIT = 0.0205;               // 1 % d'image en mètres
export const B = { root: 0, torso: 1, head: 2, handL: 3, handR: 4, footL: 5, footR: 6, tail1: 7, tail2: 8, tail3: 9, gear: 10, crest: 11 };
// positions de repos des os (dans le repère du dino)
export const REST = {
  root: [0, 0, 0], torso: [0, 18, 0], head: [0, 50, 0], handL: [22, 31, 9], handR: [-22, 31, 9],
  footL: [10.5, 6, 1], footR: [-10.5, 6, 1], tail1: [0, 24, -10], tail2: [0, 25, -20], tail3: [0, 30, -28], gear: [0, 45, -11], crest: [0, 74, -8],
};
const HEAD_U = 50, HEAD_V = 27;

class Geo {
  constructor() { this.p = []; this.uv = []; this.si = []; this.sw = []; this.idx = []; this.n = 0; }
  v(x, y, z, U, V, b0, b1 = 0, w1 = 0) {
    this.p.push(x, y, z); this.uv.push(U / 100, 1 - V / 100);
    this.si.push(b0, b1, 0, 0); this.sw.push(1 - w1, w1, 0, 0); return this.n++;
  }
  grid(nu, nv, fn, skip) {
    const s = this.n;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) this.v(...fn(i / nu, j / nv));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (skip && skip((i + .5) / nu, (j + .5) / nv)) continue;
      const a = s + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      this.idx.push(a, c, b, b, c, d);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.idx); g.computeVertexNormals();
    // recoud les normales aux bords des grilles (évite les coutures visibles)
    const pos = g.attributes.position, nor = g.attributes.normal, m = new Map();
    for (let i = 0; i < pos.count; i++) {
      const k = Math.round(pos.getX(i) * 20) + ',' + Math.round(pos.getY(i) * 20) + ',' + Math.round(pos.getZ(i) * 20);
      const e = m.get(k); if (e) e.push(i); else m.set(k, [i]);
    }
    for (const l of m.values()) if (l.length > 1) {
      let x = 0, y = 0, z = 0; for (const i of l) { x += nor.getX(i); y += nor.getY(i); z += nor.getZ(i); }
      const d = Math.hypot(x, y, z) || 1; for (const i of l) nor.setXYZ(i, x / d, y / d, z / d);
    }
    return g;
  }
}
// projection du dessin : le côté visible sert aussi, en miroir, pour l'autre côté
const proj = (x, z, uc = HEAD_U) => uc - Math.abs(x) * CT + z * ST;
const sph = (u, v, p) => { // point d'une super-sphère (p=2 : sphère, plus grand : plus carré)
  const a = u * Math.PI * 2, b = v * Math.PI, sx = Math.sin(b) * Math.sin(a), sy = Math.cos(b), sz = Math.sin(b) * Math.cos(a);
  const r = Math.pow(Math.pow(Math.abs(sx), p) + Math.pow(Math.abs(sy), p) + Math.pow(Math.abs(sz), p), -1 / p);
  return [sx * r, sy * r, sz * r];
};
function blob(g, c, r, p, nu, nv, bone, uvf, skip) {
  g.grid(nu, nv, (u, v) => {
    const [a, b, d] = sph(u, v, p), x = c[0] + a * r[0], y = c[1] + b * r[1], z = c[2] + d * r[2];
    const [U, V] = uvf(x, y, z, a, b, d); return [x, y, z, U, V, bone];
  }, skip);
}
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const prof = (P, t) => { let i = 0; while (i < P.length - 2 && P[i + 1][0] < t) i++; const [a, b] = [P[i], P[i + 1]]; return lerp(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0]), 0, 1)); };

// Gonfle une zone du dessin (crête, queue, ailes…) en volume, à partir de son contour
function inflate(g, mask, test, place, thick, bone, step = 1.25, soft = 1) {
  const N = Math.ceil(100 / step) + 1, on = new Uint8Array(N * N), at = (U, V) => mask[Math.min(159, V * 1.6 | 0) * 160 + Math.min(159, U * 1.6 | 0)] > 120;
  let any = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const U = i * step, V = j * step; if (U < 100 && V < 100 && at(U, V) && test(U, V)) { on[j * N + i] = 1; any++; } }
  if (any < 6) return;
  const d = new Float32Array(N * N); // distance au bord
  for (let k = 0; k < N * N; k++) d[k] = on[k] ? 99 : 0;
  for (let pass = 0; pass < 2; pass++) for (let q = 0; q < N * N; q++) {
    const k = pass ? N * N - 1 - q : q, s = pass ? 1 : -1; if (!on[k]) continue;
    for (const [o, w] of [[s, 1], [s * N, 1], [s * (N + 1), 1.41], [s * (N - 1), 1.41]]) { const e = d[k + o]; if (e !== undefined) d[k] = Math.min(d[k], e + w); else d[k] = Math.min(d[k], 1); }
  }
  // lisse le contour pour éviter l'effet d'escalier
  const PU = new Float32Array(N * N), PV = new Float32Array(N * N), used = new Uint8Array(N * N), bd = [];
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const k = j * N + i; if (on[k] + on[k + 1] + on[k + N] + on[k + N + 1] >= 3) used[k] = used[k + 1] = used[k + N] = used[k + N + 1] = 1; }
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; PU[k] = i * step; PV[k] = j * step; if (used[k] && (d[k] <= 1 || !used[k - 1] || !used[k + 1] || !used[k - N] || !used[k + N])) bd.push(k); }
  const isB = new Uint8Array(N * N); for (const k of bd) isB[k] = 1;
  for (let it = 0; it < 3; it++) { const a = [], b = []; for (const k of bd) { let x = PU[k], y = PV[k], n = 1; for (const o of [-1, 1, -N, N, -N - 1, -N + 1, N - 1, N + 1]) if (isB[k + o]) { x += PU[k + o]; y += PV[k + o]; n++; } a.push(x / n); b.push(y / n); } bd.forEach((k, q) => { PU[k] = a[q]; PV[k] = b[q]; }); }
  const id = [new Int32Array(N * N).fill(-1), new Int32Array(N * N).fill(-1)];
  const vert = (i, j, side) => {
    const k = j * N + i; if (id[side][k] >= 0) return id[side][k];
    const U = PU[k] || i * step, V = PV[k] || j * step, t = Math.min(thick, Math.pow(Math.max(0, d[k] - .5) * step, .7) * 1.35 * soft + .25) * (side ? -1 : 1);
    const [x, y, z, b1, w1] = place(U, V, t); return id[side][k] = g.v(x, y, z, U, V, bone, b1 || 0, w1 || 0);
  };
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const c = on[j * N + i] + on[j * N + i + 1] + on[(j + 1) * N + i] + on[(j + 1) * N + i + 1];
    if (c < 3) continue;
    for (const s of [0, 1]) { const a = vert(i, j, s), b = vert(i + 1, j, s), e = vert(i, j + 1, s), f = vert(i + 1, j + 1, s); s ? g.idx.push(a, b, e, b, f, e) : g.idx.push(a, e, b, b, e, f); }
    // tranche sur les bords
    const nb = (di, dj) => { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= N - 1 || jj >= N - 1) return 0; return on[jj * N + ii] + on[jj * N + ii + 1] + on[(jj + 1) * N + ii] + on[(jj + 1) * N + ii + 1] >= 3; };
    const edge = (i0, j0, i1, j1) => { const a = vert(i0, j0, 0), b = vert(i1, j1, 0), c2 = vert(i0, j0, 1), e = vert(i1, j1, 1); g.idx.push(a, b, c2, b, e, c2); };
    if (!nb(0, -1)) edge(i, j, i + 1, j); if (!nb(0, 1)) edge(i + 1, j + 1, i, j + 1); if (!nb(-1, 0)) edge(i, j + 1, i, j); if (!nb(1, 0)) edge(i + 1, j, i + 1, j + 1);
  }
}

export function buildGeometry(skinId, mask) {
  const s = SKINS[skinId], g = new Geo(), H = 97 - HEAD_V;
  const hp = (x, y, z) => [proj(x, z), 97 - y];
  // ---- tête : crâne, museau, mâchoire
  blob(g, [0, H, 0], [19.5, 19.8, 19.2], 2.15, 28, 18, B.head, hp);
  blob(g, [0, 97 - 32.3, 15], [12.4, 8.3, 17.5], 2.5, 24, 14, B.head, hp);
  blob(g, [0, 97 - 41.2, 10.5], [13.8, 6, 20], 2.4, 24, 10, B.head, hp);
  // ---- capuche, casque, chapeau : coques autour de la tête
  for (const c of s.shell || []) {
    const [uc, vc] = c.c, [rx, ry, rz] = c.r, tilt = (c.tilt || 0), hole = c.hole ?? 9, hk = c.holeK ?? 1.5, hy = c.holeY || 0;
    g.grid(30, 18, (u, v) => {
      const [a, b, d] = sph(u, v, c.p || 2.1); const x = a * rx, y0 = b * ry, z0 = d * rz + (c.z || 0);
      const y = y0 * Math.cos(tilt) - z0 * Math.sin(tilt), z = z0 * Math.cos(tilt) + y0 * Math.sin(tilt);
      const yy = 97 - vc + y; return [x, yy, z, clamp(proj(x, z, uc), c.u0 ?? 0, c.bu && d < .2 ? c.bu : 100), clamp(97 - yy, c.bv && d < .2 ? c.bv : c.v0 ?? 0, c.v1 ?? 100), B.head];
    }, (u, v) => { const [, b, d] = sph(u, v, 2); return d - Math.abs(b - hy) * hk > hole; });
  }
  // chapeau tourné autour d'un axe (couronne, champignon, sorcière…)
  if (s.hat) {
    const h = s.hat, tilt = h.tilt || 0;
    g.grid(32, h.p.length * 2 - 2, (u, t) => {
      const V = lerp(h.p[0][0], h.p[h.p.length - 1][0], t), r = prof(h.p, V), a = u * Math.PI * 2;
      const x = Math.sin(a) * r * (h.sx || 1), z0 = Math.cos(a) * r + (h.z || 0), y0 = -(V - h.v);
      const y = y0 * Math.cos(tilt) - z0 * Math.sin(tilt), z = z0 * Math.cos(tilt) + y0 * Math.sin(tilt);
      const back = clamp(proj(x, z, h.u) , h.u0 ?? 0, h.u1 ?? 100);
      return [x, 97 - h.v + y, z, h.flat ? h.flat[0] + Math.sin(a) * h.flat[1] : back, h.flat ? V : clamp(h.v - y, 0, 60), B.head];
    });
  }
  // ---- crête et ornements de tête : gonflés depuis le dessin
  if (s.crest !== 0) {
    const k = s.crestCut || 18.3, ku = s.crestU || HEAD_U, kv = s.crestV || HEAD_V;
    for (const fa of s.fan ? [0, s.fan, -s.fan] : [0]) inflate(g, mask, (U, V) => {
      if (V > (s.crestMaxV || 46) || U > (s.crestMaxU || 60)) return false;
      if (V > 14 && U > 50) return false;
      if (s.crestNot && s.crestNot.some(r => U > r[0] && V > r[1] && U < r[2] && V < r[3])) return false;
      const a = (U - ku) / k, b = (V - kv) / (s.crestCutY || k); return a * a + b * b > 1;
    }, (U, V, t) => { const w = clamp(Math.hypot(U - 50, V - 27) / 14 - 1.3, 0, .8), z = (U - 50) * (s.crestZ || .98), f = fa * Math.PI / 180; return [t * Math.cos(f) + z * Math.sin(f), 97 - V - Math.abs(fa) * .06, z * Math.cos(f) - t * Math.sin(f), B.crest, w]; }, s.crestT || 5.5, B.head, fa ? 1.7 : 1.25, 1.35);
  }
  // ---- torse
  const TP = s.torso || [[43, 8], [47, 13], [53, 15], [62, 15.4], [70, 16.4], [76, 15.2], [81, 10], [84, .1]];
  const tu = (a) => { const q = Math.abs(a); return q < Math.PI / 2 ? 56 - 13.2 * Math.sin(q) : lerp(42.8, 48.5, (q - Math.PI / 2) / (Math.PI / 2)); };
  g.grid(26, 16, (u, v) => {
    const V = lerp(TP[0][0], TP[TP.length - 1][0], v), r = prof(TP, V), a = (u - .5) * Math.PI * 2;
    return [Math.sin(a) * r, 97 - V, Math.cos(a) * r * .92, tu(a), Math.min(V, 79), B.torso];
  });
  // jupe, cape longue, manteau
  if (s.skirt) {
    const P = s.skirt, su = s.skirtU || [56, 14];
    g.grid(30, 8, (u, v) => {
      const V = lerp(P[0][0], P[P.length - 1][0], v), a = (u - .5) * Math.PI * 2, r = prof(P, V) * (1 + (v > .6 ? .05 * Math.cos(a * 7) : 0)), q = Math.abs(a);
      return [Math.sin(a) * r, 97 - V, Math.cos(a) * r * .92, q < 1.57 ? su[0] - su[1] * Math.sin(q) : lerp(su[0] - su[1], su[0] - su[1] * .55, (q - 1.57) / 1.57), V, B.torso];
    });
  }
  // ---- cape dans le dos
  if (s.cape) {
    const c = s.cape;
    for (const side of [0, 1]) g.grid(16, 10, (u, v) => {
      const a = Math.PI + (u - .5) * (c.arc || 2.6), V = lerp(c.v0, c.v1, v), r = lerp(c.r0, c.r1, Math.pow(v, 1.3)) + side * .7, q = Math.abs(u - .5) * 2;
      return [Math.sin(a) * r, 97 - lerp(48, c.vb || 88, v), Math.cos(a) * r - 1, lerp(c.u0, c.u1, q), V, B.torso, B.gear, v * .65];
    });
  }
  // ---- équipement dorsal (réacteurs, bouclier, coffre…) : à plat dans le dos, ou de profil
  for (const e of s.gear || []) { const [a, b, c, d] = e.r, m = (a + c) / 2, k = e.k || 1; inflate(g, mask, (U, V) => U > a && V > b && U < c && V < d, e.side ? (U, V, t) => [t, 97 - V + (e.y || 0), (U - c) * k - (e.z || 11)] : (U, V, t) => [-(U - m) * k, (97 - (b + d) / 2) - (V - (b + d) / 2) * k + (e.y || 0), -(e.z || 17) + t], e.t || 6, B.gear, 1.25, 1.8); }
  // plaques frontales (croissant, cobra…)
  for (const e of s.plate || []) { const [a, b, c, d] = e.r, m = (a + c) / 2; inflate(g, mask, (U, V) => U > a && V > b && U < c && V < d, (U, V, t) => [(U - m) * (e.k || 1.1), 97 - V + (e.y || 0), (e.z || 13) + t - (V < d - 8 ? 0 : 0)], e.t || 2, B.head, 1.25); }
  // ailes et épaulettes larges, de chaque côté
  for (const w of s.wings || []) for (const sd of [-1, 1]) {
    const [a, b, c, d] = w.r;
    inflate(g, mask, (U, V) => U > a && V > b && U < c && V < d, (U, V, t) => [sd * ((c - U) + w.x), 97 - V + (w.y || 0), (w.z || -6) + t * sd - (c - U) * (w.back ?? .35), 0, 0], w.t || 1.6, w.bone === 'head' ? B.head : B.gear, 1.25);
  }
  // ---- bras (étirables), mains
  const arm = s.arm || [31, 8, 47, 58];
  for (const sd of [1, -1]) {
    const S = [sd * 13, 44.5, 0], Hn = REST[sd > 0 ? 'handL' : 'handR'], hb = sd > 0 ? B.handL : B.handR;
    g.grid(12, 8, (u, v) => {
      const a = u * Math.PI * 2, r = (s.armR || 1) * lerp(7.8, 6.6, v) * (v < .12 ? .6 + v * 3.4 : 1), w = v * v * (3 - 2 * v);
      return [lerp(S[0], Hn[0], v) + Math.cos(a) * r * .8, lerp(S[1], Hn[1] + 3, v) + Math.cos(a) * r * .45 * sd + Math.sin(a) * r * .5, lerp(S[2], Hn[2] - 1, v) + Math.sin(a) * r * .9, arm[0] - arm[1] * Math.cos(a), lerp(arm[2], arm[3], v), B.torso, hb, w];
    });
    const hu = s.hand || [33.4, 66.5, 7.4], hr = s.handR || 8.6;
    blob(g, Hn, [hr, hr, hr], 2.2, 16, 12, hb, (x, y, z, a, b, d) => [hu[0] - sd * a * hu[2] * .97, hu[1] - b * hu[2] * .97]);
    // jambes, pieds
    const F = REST[sd > 0 ? 'footL' : 'footR'], fb = sd > 0 ? B.footL : B.footR, leg = s.leg || [32, 5.5, 75, 84];
    g.grid(12, 5, (u, v) => {
      const a = u * Math.PI * 2, r = lerp(9, 7.8, v); const w = v * v * (3 - 2 * v);
      return [lerp(sd * 7.2, F[0], v) + Math.sin(a) * r, lerp(24, 10, v), lerp(0, F[2] - 1, v) + Math.cos(a) * r, leg[0] - leg[1] * Math.sin(a), lerp(leg[2], leg[3], v), B.torso, fb, w];
    });
    const fu = s.foot || [30, 9.2], fv = s.footV || 0;
    g.grid(18, 12, (u, v) => {
      const [a, b, d] = sph(u, v, 2.7), y = F[1] + (b > 0 ? b * 7.2 : b * 6), z = F[2] + 1.5 + d * (d > 0 ? 12.5 : 9.5);
      return [F[0] + a * 10, y, z, fu[0] - sd * Math.sin(Math.atan2(a, d + .25)) * fu[1], clamp(97 - y + fv, 0, 96.4), fb];
    });
  }
  // ---- queue
  const tr = s.tail || [0, 60, 25, 84];
  inflate(g, mask, (U, V) => U > tr[0] && V > tr[1] && U < tr[2] && V < tr[3] && !(s.tailNot && s.tailNot(U, V)), (U, V, t) => {
    const z = (U - 26) * 1.35 - 9, k = clamp((26 - U) / 14, 0, 1), y = 97 - V;
    return [t, y, z, k < .5 ? B.tail2 : B.tail3, k < .5 ? k * 2 : (k - .5) * 2];
  }, 7.5, B.tail1, 1.25, 2.3);
  return g;
}

const cache = new Map();
const loadImg = u => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = u; });
export async function loadSkin(id) {
  if (cache.has(id)) return cache.get(id);
  const job = (async () => {
    const [img, m] = await Promise.all([loadImg(`assets/dinos/${id}.jpg`), loadImg(`assets/dinos/${id}_m.png`)]);
    const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(m, 0, 0, 160, 160);
    const d = x.getImageData(0, 0, 160, 160).data, mask = new Uint8Array(160 * 160); for (let i = 0; i < mask.length; i++) mask[i] = d[i * 4];
    const map = new THREE.Texture(img); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.needsUpdate = true;
    const geo = buildGeometry(id, mask), g = geo.build();
    return { geometry: g, map };
  })();
  cache.set(id, job); return job;
}
