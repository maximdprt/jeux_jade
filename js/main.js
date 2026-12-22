import { Game } from './game.js';
import { Hud } from './hud.js';
import { UI } from './ui.js';
import { Sound } from './audio.js';
const hud = new Hud(document.getElementById('hud'), () => { }), snd = new Sound(), game = new Game(document.getElementById('gl'), hud, snd), ui = new UI(document.getElementById('app'), game, snd);
await Promise.race([Promise.all([document.fonts.load('40px "Lilita One"'), document.fonts.load('800 16px Nunito')]), new Promise(r => setTimeout(r, 2500))]).catch(() => { });
ui.home();
window.__DINO__ = { game, ui, snd }; // accès pour les tests automatiques
