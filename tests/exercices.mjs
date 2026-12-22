// Vérifie que les 4 exercices d'entraînement vont au bout et donnent des points.
import { Match, DIFF, STATS } from '../js/sim.js'; import { human } from './matchs.mjs';
const P = (role, n, h) => ({ role, name: n, skin: 'panda', num: 1, level: 5, stats: Object.fromEntries(STATS.map(k => [k, h ? 42 : 66])), human: h ? 'me' : null }); let bad = 0;
for (const k of ['service', 'reception', 'passe', 'attaque']) for (const [sk, nm] of [[.2, 'débutant'], [.95, 'bon']]) {
  let tot = 0, all = []; for (let s = 1; s <= 5; s++) { const m = new Match({ size: 6, seed: s * 31, points: 99, drill: k, assist: sk < .5, allyDiff: DIFF[2], foeDiff: DIFF[2], intro: .5, teams: [{ name: 'A', players: k === 'service' ? [P('R', 'moi', 1)] : [P(k === 'passe' ? 'P' : 'R', 'moi', 1), P(k === 'passe' ? 'R' : 'P', 'pal')] }, { name: 'B', players: [P('R', 'machine')] }] }), p = m.players[0], H = {}; let i = 0; for (; i < 60 * 60 * 6 && m.phase !== 'end'; i++) { const d = m.drill; human(m, p, H, sk); if (d.tg && d.k !== 'reception' && m.rnd() < .5 + sk / 2) { H.ax = d.tg.x + (m.rnd() - .5) * (1.4 - sk); H.az = d.tg.z + (m.rnd() - .5) * (1.4 - sk); } if (d.k === 'passe' && m.phase === 'rally') { const c = m.command.bind(m); } m.step(); m.drillWatch(); m.ev.length = 0; } if (m.phase !== 'end') { bad++; console.log('NON FINI', k, m.phase, m.drill.n); } tot += m.drill.pts; all = m.drill.res; }
  console.log(`${k}, joueur ${nm} : ${(tot / 5).toFixed(1)} points sur 36   (dernier essai ${all.join('')})`);
}
process.exit(bad ? 1 : 0);
