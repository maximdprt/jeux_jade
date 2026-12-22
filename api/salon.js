// Point d'entrée Vercel du mode en ligne : wss://…/api/salon
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { relais } from './_relais.js';
const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); r.end('Relais Dino Smash'); });
relais(new WebSocketServer({ server, maxPayload: 8192 }), { duree: 300000 });
export default server;
