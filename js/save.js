// Progression du joueur, gardée dans le navigateur.
import { STATS } from './sim.js';
import { SKINS, RARITY } from './data.js';
const KEY = 'dino-smash-v1';
const base = () => ({ name: 'Rex', num: 7, role: 'R', h: 1, skin: 'panda', ball: 'jungle', team: 'Les Raptors', lvl: 1, xp: 0, pts: 4, os: 250, rp: 0, st: Object.fromEntries(STATS.map(s => [s, 38])), own: ['panda', 'requin', 'fraise', 'cactus', 'abeille'], balls: ['jungle', 'empreinte', 'os'], opt: { mus: .6, sfx: .8, quality: 'auto', kb: 'azerty', assist: true, all: false, keys: {} }, last: { size: 6, terrain: 'plage', points: 11, sets: 1, diff: 0 }, tot: { m: 0, w: 0, kills: 0, aces: 0, blocks: 0, digs: 0, sets: 0 }, seen: 0 });
export const S = base();
export function load() { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d) { const b = base(); Object.assign(S, b, d, { st: { ...b.st, ...d.st }, opt: { ...b.opt, ...d.opt }, last: { ...b.last, ...d.last }, tot: { ...b.tot, ...d.tot } }); if (!SKINS[S.skin]) S.skin = 'panda'; } } catch { } return S; }
export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } }
export function reset() { const o = S.opt; Object.assign(S, base()); S.opt = { ...o, all: false }; save(); }
export const need = l => 90 + l * 45;
export const over = st => Math.round(STATS.reduce((a, k) => a + st[k], 0) / STATS.length);
export function gain(xp) { S.xp += xp; let up = 0; while (S.xp >= need(S.lvl) && S.lvl < 60) { S.xp -= need(S.lvl); S.lvl++; S.pts += 3; S.os += 60; up++; } return up; }
export const cap = l => Math.min(99, 55 + l * 2);
export const has = id => S.opt.all || S.own.includes(id), hasBall = id => S.opt.all || S.balls.includes(id);
export const cost = id => RARITY[SKINS[id].rar].cost || 150, BALLCOST = 300;
export const LEAGUES = [{ n: 'Œuf', at: 0, d: 0, c: '#d9c9a8' }, { n: 'Bébé dino', at: 100, d: .6, c: '#8fd06a' }, { n: 'Raptor', at: 250, d: 1.2, c: '#4ab8ff' }, { n: 'Tricératops', at: 450, d: 2, c: '#b07aff' }, { n: 'T-Rex', at: 700, d: 3, c: '#ff7a3a' }, { n: 'Légende', at: 1000, d: 4, c: '#ffc92e' }];
export const league = rp => { let i = 0; LEAGUES.forEach((l, k) => { if (rp >= l.at) i = k; }); return i; };
