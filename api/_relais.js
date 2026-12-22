// Relais des salons en ligne : chaque joueur partage son état avec ceux du même salon.
// Utilisé par le serveur local (server.mjs) et par Vercel (api/salon.js).
import { createHash } from 'node:crypto';
const NOM = /^[a-z0-9-]{1,40}$/, JETON = /^[a-z0-9]{20,64}$/;
export function relais(wss, { duree = 0 } = {}) {
  const salons = new Map(), dire = (w, o) => { if (w.readyState === 1) w.send(typeof o === 'string' ? o : JSON.stringify(o)); };
  wss.on('connection', w => {
    if (wss.clients.size > 400) return w.close(1013); let id = null, n = 0, vivant = true; const mes = new Set(), t = [];
    const quitter = r => { mes.delete(r); const s = salons.get(r), moi = s?.get(id); if (!moi || moi.w !== w) return; s.delete(id); for (const o of s.values()) dire(o.w, { r, x: id }); if (!s.size) salons.delete(r); };
    t.push(setInterval(() => { n = 0; }, 1000), setInterval(() => { if (!vivant) return w.terminate(); vivant = false; w.ping(); }, 25000)); w.on('pong', () => { vivant = true; });
    // l'hébergeur coupe les connexions longues : on prévient avant, le joueur en ouvre une autre
    if (duree) t.push(setTimeout(() => dire(w, { bye: 1 }), duree * .88), setTimeout(() => w.close(1000), duree * .97));
    w.on('message', b => {
      if (++n > 90) return; let m; try { m = JSON.parse(b); } catch { return; } if (!m || typeof m !== 'object') return;
      if (!id) { if (typeof m.k === 'string' && JETON.test(m.k)) { id = createHash('sha256').update(m.k).digest('hex').slice(0, 10); dire(w, { id }); } return; }
      const d = m.d && typeof m.d === 'object' && !Array.isArray(m.d) ? m.d : {};
      if (typeof m.j === 'string' && NOM.test(m.j)) { const s = salons.get(m.j) || salons.set(m.j, new Map()).get(m.j); if ((mes.size >= 8 && !mes.has(m.j)) || (s.size >= 14 && m.j !== 'lobby' && !s.has(id))) return dire(w, { r: m.j, plein: 1 }); for (const [i, o] of s) if (i !== id) dire(w, { r: m.j, f: i, d: o.d }); s.set(id, { w, d }); mes.add(m.j); const x = JSON.stringify({ r: m.j, f: id, d }); for (const [i, o] of s) if (i !== id) dire(o.w, x); }
      else if (typeof m.l === 'string') quitter(m.l);
      else if (typeof m.r === 'string' && mes.has(m.r)) { const s = salons.get(m.r), moi = s?.get(id); if (!moi || moi.w !== w) return; moi.d = d; const x = JSON.stringify({ r: m.r, f: id, d }); for (const [i, o] of s) if (i !== id) dire(o.w, x); }
    });
    const fin = () => { for (const q of t) { clearInterval(q); clearTimeout(q); } t.length = 0; for (const r of [...mes]) quitter(r); }; w.on('close', fin); w.on('error', fin);
  });
}
