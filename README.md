# Dino Smash

Jeu de volley arcade en 3D avec des dinosaures. JavaScript et Three.js, sans compilation.

## Lancer le jeu sur ton PC

1. Installe [Node.js](https://nodejs.org) (version 20 ou plus).
2. Dans le dossier du jeu : `npm install`, puis `npm start`.
3. Ouvre `http://localhost:5173`.

Tes amis sur le même réseau ouvrent l'autre adresse affichée pour jouer en ligne avec toi.

## Organisation

| Fichier | Rôle |
|---|---|
| `js/sim.js` | Règles, ballon, joueurs, IA |
| `js/game.js` | Boucle de jeu, caméra, commandes |
| `js/dino3d.js`, `js/actor.js` | Dinos 3D et animations |
| `js/env.js` | Les 5 terrains |
| `js/fx.js`, `js/audio.js` | Effets visuels, sons et musique |
| `js/hud.js`, `js/ui.js` | Interface de match, menus |
| `js/save.js`, `js/net.js` | Progression, mode en ligne |
| `js/data.js` | Dinos, ballons, terrains : à modifier pour en ajouter |
| `api/` | Relais du mode en ligne (Vercel et local) |
| `server.mjs` | Petit serveur pour jouer en local et en réseau |
| `vercel.json` | Réglages de l'hébergement Vercel |

Tests : `npm test` et `node tests/exercices.mjs`.
