// Toutes les données du jeu : dinos, ballons, terrains, postes, progression.
// el = élément visuel des effets. Les autres champs règlent la forme 3D (voir dino3d.js).
export const SKINS = {
  magma: { n: 'Magma', el: 'feu', rar: 3, fan: 30, glow: .45, c: '#ff6a1a' },
  panda: { n: 'Panda', el: 'feuille', rar: 0, c: '#8bc34a', crest: 0, shell: [{ bu: 29, bv: 23, c: [49, 28.5], r: [24.5, 22.5, 23.5], hole: -.12, holeK: 1.25, holeY: -.15 }], wings: [{ r: [22, 0, 42, 20], x: 9, y: 1, z: -4, back: .1, t: 4, bone: 'head' }] },
  requin: { n: 'Requin', el: 'eau', rar: 0, c: '#3fa9f5', crestCut: 24, crestT: 5, crestMaxV: 22, crestMaxU: 48, shell: [{ bu: 28, c: [49, 29], r: [25.5, 24.5, 24.5], hole: -.05, holeK: 1.2, holeY: -.2 }], gear: [{ r: [19, 49, 32, 59], side: 1, z: 12, t: 3 }] },
  fraise: { n: 'Fraise', el: 'feuille', rar: 0, c: '#ff4d5e', fan: 32, skirt: [[60, 16], [70, 19], [79, 20.5]] },
  cactus: { n: 'Cactus', el: 'feuille', rar: 0, c: '#8ed14b', skirt: [[46, 12], [54, 18.5], [66, 20.5], [75, 18]] },
  abeille: { n: 'Abeille', el: 'miel', rar: 0, c: '#ffc21a', crestNot: [[0, 32, 29, 47], [37, 0, 62, 14]], wings: [{ r: [8, 33, 27, 60], x: 6, z: -14, back: .55, t: 1.2 }, { r: [36, 2, 54, 14], x: 1, z: 4, back: 0, t: 3, bone: 'head' }] },
  bonbon: { n: 'Bonbon', el: 'bonbon', rar: 1, fan: 32, c: '#ff7ac0' },
  ananas: { n: 'Ananas', el: 'feuille', rar: 1, fan: 36, c: '#ffd23a', skirt: [[66, 16.5], [72, 20], [83, 21]] },
  champignon: { n: 'Champignon', el: 'feuille', rar: 1, c: '#e8473a', crest: 0, hat: { v: 25, u: 48, u0: 24, tilt: -.26, z: -2, p: [[1, 3], [4, 14], [10, 23], [18, 29], [26, 31], [30, 29], [28.5, 15]] }, skirt: [[46, 12], [55, 18], [68, 20], [80, 23]] },
  pompier: { n: 'Pompier', el: 'feu', rar: 1, c: '#ff5a26', crestCut: 21, hat: { v: 22, u: 49, u0: 42, tilt: -.24, z: -1.5, p: [[4, 4], [6, 13], [11, 20], [18, 22.5], [23, 26.5], [25, 27], [24.5, 19]] }, crestNot: [[0, 34, 40, 47]], gear: [{ r: [13, 37, 32, 65], z: 18, t: 7 }] },
  plongeur: { n: 'Plongeur', el: 'eau', rar: 1, c: '#2fbfa5', crestCut: 23.5, crestNot: [[0, 28, 60, 47]], shell: [{ c: [50, 27.5], r: [25, 23.5, 24], p: 2.2, hole: -.02, holeK: .75 }] },
  pirate: { n: 'Pirate', el: 'fantome', rar: 2, c: '#2ee6c0', crestNot: [[34, 0, 100, 46], [0, 34, 36, 47]], hat: { v: 16, u: 54, u0: 44, tilt: -.1, z: -1, sx: 1.18, p: [[5, 3], [7, 14], [12, 22], [17, 26], [21, 27], [22, 18]] }, gear: [{ r: [12, 35, 33, 63], z: 19, t: 8 }] },
  astronaute: { n: 'Astronaute', el: 'etoile', rar: 2, c: '#ffb347', crestCut: 24, crestNot: [[0, 33, 36, 47]], shell: [{ c: [51, 28], r: [25, 23.5, 24.5], hole: -.02, holeK: .7 }], gear: [{ r: [10, 35, 31, 63], z: 18, t: 8 }] },
  ninja: { n: 'Ninja', el: 'ombre', rar: 2, c: '#e0263c', gear: [{ r: [3, 45, 28, 59], side: 1, z: 12, t: 2 }] },
  viking: { n: 'Viking', el: 'glace', rar: 2, c: '#5fc8ff', crestNot: [[0, 0, 40, 18], [0, 33, 34, 47]], wings: [{ r: [22, 1, 40, 24], x: 9, z: 0, back: .1, t: 5, bone: 'head' }], gear: [{ r: [10, 37, 32, 70], z: 18, t: 4, k: 1.1 }], skirt: [[46, 14], [54, 19], [60, 17], [80, 20]] },
  momie: { n: 'Momie', el: 'sable', rar: 1, c: '#2fd6b0' },
  chevalier: { n: 'Chevalier', el: 'lumiere', rar: 2, c: '#ff4d4d', crestT: 7, skirt: [[66, 16], [80, 19]] },
  pharaon: { n: 'Pharaon', el: 'sable', rar: 2, c: '#ffcc33', shell: [{ c: [48, 30], r: [24, 22, 23], hole: -.05, holeK: 1.3, holeY: -.1 }], crestCut: 22, crestMaxU: 48, crestNot: [[0, 30, 40, 47]], plate: [{ r: [50, 0, 69, 18], z: 17 }], skirt: [[70, 16], [82, 20]] },
  samourai: { n: 'Samouraï', el: 'petale', rar: 2, c: '#ff3b3b', shell: [{ c: [48, 27], r: [23.5, 22, 22.5], hole: -.05, holeK: 1.2, holeY: -.15 }], crestCut: 21, plate: [{ r: [47, 0, 76, 17], z: 17, k: 1.2 }], skirt: [[62, 16], [82, 21]] },
  robot: { n: 'Robot', el: 'elec', rar: 2, c: '#37e0ff', crestNot: [[0, 36, 30, 47]], gear: [{ r: [12, 37, 31, 51], side: 1, z: 12, t: 3 }] },
  sorciere: { n: 'Sorcière', el: 'magie', rar: 2, c: '#b678ff', crestMaxV: 26, crestMaxU: 44, crestT: 8, hat: { v: 22, u: 47, tilt: -.36, z: -2, p: [[0, 6], [6, 13], [13, 19], [19, 23], [22, 31], [24, 31.5], [23.4, 18]] }, skirt: [[48, 14], [58, 19], [74, 22], [87, 25]] },
  glacier: { n: 'Glacier', el: 'glace', rar: 3, c: '#7fd8ff', fan: 32, glow: .2, crestNot: [[0, 32, 28, 47]], wings: [{ r: [6, 32, 30, 60], x: 11, z: -1, back: .15, t: 3 }] },
  dragon: { n: 'Dragon', el: 'feu', rar: 3, c: '#ff4a2e', fan: 30, crestNot: [[0, 0, 48, 14]], wings: [{ r: [17, 0, 46, 15], x: 5, z: -2, back: .25, t: 4, bone: 'head' }, { r: [9, 43, 26, 57], x: 9, z: -13, back: .4, t: 1.4 }], skirt: [[62, 16], [84, 21]] },
  disco: { n: 'Disco', el: 'etoile', rar: 3, c: '#ff5ae0', glow: .15, crest: 0, shell: [{ c: [47.5, 24], r: [27, 20.5, 26], hole: -.12, holeK: 1.2, holeY: -.35 }] },
  gardien: { n: 'Gardien', el: 'terre', rar: 3, c: '#3ff09a', fan: 26, glow: .15 },
  squelette: { n: 'Squelette', el: 'ombre', rar: 3, c: '#a53cff', glow: .3, crestT: 5 },
  orage: { n: 'Orage', el: 'elec', rar: 3, c: '#4aa8ff', glow: .3, crest: 0, shell: [{ c: [49.5, 24.5], r: [27, 23, 26], hole: -.05, holeK: 1.1, holeY: -.15 }] },
  neon: { n: 'Néon', el: 'elec', rar: 4, c: '#1ff0ff', glow: .5, crestNot: [[0, 36, 32, 47]], gear: [{ r: [6, 37, 28, 57], side: 1, z: 11, t: 6 }] },
  galaxie: { n: 'Galaxie', el: 'etoile', rar: 4, c: '#a45bff', glow: .45, plate: [{ r: [49, 0, 69, 15], z: 15 }], crestNot: [[48, 0, 60, 16]], cape: { v0: 53, v1: 78, u0: 27, u1: 8, r0: 15, r1: 25, vb: 86, arc: 2.7 } },
  roi: { n: 'Roi', el: 'lumiere', rar: 4, c: '#ffcf3a', crest: 0, hat: { v: 20, u: 48, u0: 36, tilt: -.16, z: -1, p: [[2, 4], [5, 15], [10, 22.5], [16, 22.5], [24, 20.5], [30, 19.6]] }, cape: { v0: 62, v1: 95, u0: 24, u1: 7, r0: 15.5, r1: 29, vb: 94, arc: 3 } },
};
export const RARITY = [{ n: 'Commun', c: '#8fbf5a', cost: 0 }, { n: 'Peu commun', c: '#38b6e8', cost: 400 }, { n: 'Rare', c: '#7a6bff', cost: 900 }, { n: 'Épique', c: '#e84dd0', cost: 1800 }, { n: 'Légendaire', c: '#ffb01f', cost: 3500 }];
export const TERRAINS = {
  plage: { n: 'Plage', sky: ['#1b86e8', '#7cc8f7', '#dff3ff'], sun: '#fff1d6', sunI: 2.3, hemi: ['#dff1ff', '#d79a5c', 1.5], fog: '#a9d8f4', ground: '#eda45a', free: '#f0ad68', court: '#f58f3c', line: '#fffaf0', grit: '#c97a34', post: 'os', hill: ['#5aa35f', '#4d8f7a', '#6f8fb5'], water: 'mer', dust: '#ffe2b8', far: [['volcan', 9, -2, -92, 31], ['trex-o', -21, 3.4, -38, 8.2], ['brachio', 19, 1.9, -37, 9.6]], props: 'plage', stand: '#8d6d74', crowd: 1 },
  canyon: { n: 'Canyon', sky: ['#1f7fe0', '#6fbdf2', '#ffe9cf'], sun: '#ffe8c4', sunI: 2.4, hemi: ['#e6f0ff', '#c8703c', 1.45], fog: '#f3c9a0', ground: '#e58a45', free: '#ea9550', court: '#f47c30', line: '#fff7ea', grit: '#b55a28', post: 'oeuf', hill: ['#c96442', '#b95a3e', '#d58258'], dust: '#ffd0a0', far: [['crane', -15, 6.2, -41, 6.4], ['trex-r', 6, 5.2, -47, 7.4], ['brachio-g', 19, 2.2, -37, 9.6]], props: 'canyon', stand: '#a8553c', crowd: 1 },
  cascade: { n: 'Cascade', sky: ['#1c8bea', '#7fd0fa', '#e6f8ff'], sun: '#fff6dc', sunI: 2.2, hemi: ['#e2f5ff', '#6fae4a', 1.5], fog: '#a8dcf2', ground: '#6db52c', free: '#79c232', court: '#5cab20', line: '#ffffff', grit: '#4a8f1c', grass: 1, post: 'banniere', flag: '#4fbf2a', flag2: '#ffd42e', hill: ['#3f8f4a', '#5a7f8f', '#7a6f95'], water: 'lac', fall: 1, dust: '#d9f5b0', far: [['stego-g', -19, 2.4, -37, 8], ['brachio-g', 17, 2.2, -37, 9.8], ['tour', 27, 1.4, -37, 11]], props: 'jungle', stand: '#85788f', crowd: 1 },
  ponton: { n: 'Ponton', sky: ['#1789ec', '#76cdfb', '#e3f7ff'], sun: '#fff3d8', sunI: 2.3, hemi: ['#e2f5ff', '#5a9bb8', 1.5], fog: '#a5dcf5', ground: '#2aa9de', free: '#a8623a', court: '#c4764a', line: '#fffaf0', grit: '#7d4526', wood: 1, post: 'banniere', flag: '#ffb81f', flag2: '#8a4a1a', hill: ['#4f9f55', '#5a8fa0', '#7f7fb0'], water: 'autour', dust: '#d8f4ff', far: [['volcan', 7, -2, -92, 30], ['arche', -5, .2, -50, 8], ['stego-v', -19, 2, -37, 8], ['brachio', 17, 1.8, -37, 9.6], ['tour', 27, 1, -37, 11]], props: 'jungle', stand: '#85788f', crowd: 1 },
  volcan: { n: 'Volcan', sky: ['#5b2f9e', '#d263b4', '#ffb27a'], sun: '#ffc79a', sunI: 1.9, hemi: ['#d9a6ff', '#a63a4a', 1.55], fog: '#a5589a', ground: '#4a3157', free: '#573a63', court: '#f0432e', line: '#fff0ea', grit: '#2f1d3c', post: 'croc', hill: ['#5a3a66', '#4c2f5a', '#7a4a7c'], water: 'lave', dust: '#ffb06a', far: [['volcan', 1, -2, -84, 32, '#e0a0d0'], ['trex-v', -17, 2.6, -38, 9.2], ['brachio', 18, 2.2, -38, 9.8, '#c0a8ff']], props: 'volcan', stand: '#3f2a4c', crowd: 1, embers: 1 },
};
export const BALLS = {
  lave: { n: 'Lave', r: .79, el: 'feu', c: '#ff7a1a' }, empreinte: { n: 'Empreinte', r: .8, c: '#ff9a1a' }, jungle: { n: 'Jungle', r: .82, c: '#ffcf1a' }, os: { n: 'Os', r: .82, c: '#d98a4a' }, lagon: { n: 'Lagon', r: .82, c: '#26c9c0' },
  machoire: { n: 'Mâchoire', r: .78, c: '#ff3a32' }, fossile: { n: 'Fossile', r: .82, c: '#d9a878' }, carapace: { n: 'Carapace', r: .8, c: '#4fb83a', cone: ['#ffe6c2', 6, .07] }, eclosion: { n: 'Éclosion', r: .77, c: '#2fb5a8' }, amethyste: { n: 'Améthyste', r: .78, c: '#a04dff' },
  tornade: { n: 'Tornade', r: .8, c: '#b98aff' }, cornes: { n: 'Cornes', r: .76, c: '#ffa01a', cone: ['#ffdcae', 9, .1] }, cristal: { n: 'Cristal', r: .77, c: '#c044ff', cone: ['#a03cff', 9, .08] }, meteorite: { n: 'Météorite', r: .72, c: '#ffae1a' }, galaxie: { n: 'Galaxie', r: .77, c: '#a06bff' },
};
