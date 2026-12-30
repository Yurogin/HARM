#!/usr/bin/env node
/* HARM - partie en réseau local. Aucune dépendance : `node serveur.js`, puis chacun ouvre l'adresse affichée.
   Le serveur sert le jeu et relaie l'état des joueurs entre ceux qui sont sur la même map. */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');
const PORT = +process.argv[2] || 8080, FILES = ['index.html', 'three.js', 'langue.js', 'palette.js', 'audio.js', 'world.js', 'maps.js', 'actors.js', 'modes.js', 'game.js'], TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8' };
// code d'accès : change à chaque lancement, compris dans l'adresse à partager
const CODE = [...crypto.randomBytes(8)].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const admis = u => { const c = new URL(u, 'http://x').searchParams.get('code') || ''; return c.length === CODE.length && crypto.timingSafeEqual(Buffer.from(c.padEnd(8).slice(0, 8), 'latin1'), Buffer.from(CODE)); };
const FR = /^fr/i.test(process.env.LANG || '') || /^fr/i.test(Intl.DateTimeFormat().resolvedOptions().locale);
const srv = http.createServer((q, r) => {
  const f = q.url.split('?')[0].slice(1) || 'index.html'; r.setHeader('x-content-type-options', 'nosniff'); r.setHeader('referrer-policy', 'no-referrer'); r.setHeader('x-frame-options', 'DENY');
  if (f === 'lan.json') { let ok = false; try { ok = admis(q.url); } catch (e) {} if (!ok) { r.writeHead(403); return r.end(); } r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{"harm":1}'); }
  if (!FILES.includes(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()], 'cache-control': 'no-cache' }); fs.createReadStream(path.join(__dirname, f)).pipe(r);
});
const clients = new Map(); let next = 1;
const frame = s => { const b = Buffer.from(s), n = b.length, h = n < 126 ? Buffer.from([0x81, n]) : Buffer.from([0x81, 126, n >> 8, n & 255]); return Buffer.concat([h, b]); };
const send = (c, o) => { if (c.s.writable && c.s.writableLength < 262144) c.s.write(frame(JSON.stringify(o))); };
const who = () => { const l = [...clients.values()].map(c => [c.id, c.r]); for (const c of clients.values()) send(c, { who: l }); };
srv.on('upgrade', (q, s) => {
  const k = q.headers['sec-websocket-key'], o = q.headers.origin; // seules les pages servies ici peuvent se connecter
  let same = false; try { same = !o || new URL(o).host === q.headers.host; } catch (e) {}
  let ok = false; try { ok = q.url.split('?')[0] === '/ws' && admis(q.url); } catch (e) {} if (!ok || !k || !same || clients.size >= 32) return s.destroy();
  s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(k + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n'); s.setNoDelay(true);
  const c = { id: 'j' + next++, s, r: '' }; clients.set(c.id, c); send(c, { me: c.id }); who(); let buf = Buffer.alloc(0), jetons = 120, tj = Date.now();
  const bye = () => { if (clients.delete(c.id)) who(); s.destroy(); }; s.on('error', bye); s.on('close', bye); s.on('end', bye);
  s.on('data', d => { buf = Buffer.concat([buf, d]);
    for (;;) { if (buf.length < 2) return; const op = buf[0] & 15; let n = buf[1] & 127, p = 2; if (n === 127) return bye(); if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); p = 4; } if (n > 16384 || !(buf[1] & 128)) return bye(); if (buf.length < p + 4 + n) return;
      const m = buf.subarray(p, p + 4), b = Buffer.from(buf.subarray(p + 4, p + 4 + n)); buf = buf.subarray(p + 4 + n); for (let i = 0; i < n; i++) b[i] ^= m[i & 3];
      if (op === 8) return bye(); if (op === 9) { s.write(Buffer.concat([Buffer.from([0x8a, b.length & 127]), b])); continue; } if (op !== 1) continue; const t = Date.now(); jetons = Math.min(120, jetons + (t - tj) * .06); tj = t; if (jetons < 1) continue; jetons--; // 60 messages par seconde au plus
      let o; try { o = JSON.parse(b.toString()); } catch (e) { continue; } if (!o || typeof o !== 'object') continue; const r = String(o.r || '').slice(0, 20); if (r !== c.r) { c.r = r; who(); }
      if (r && o.s) for (const x of clients.values()) if (x !== c && x.r === r) send(x, { id: c.id, r, s: o.s }); } });
});
srv.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Le port ${PORT} est déjà pris. Essaie : node serveur.js ${PORT + 1}` : e.message); process.exit(1); });
srv.listen(PORT, () => { console.log((FR ? 'HARM tourne. Adresse à ouvrir sur ce PC : ' : 'HARM is running. Address to open on this PC: ') + 'http://localhost:' + PORT + '/?code=' + CODE); for (const l of Object.values(os.networkInterfaces()).flat()) if (l.family === 'IPv4' && !l.internal) console.log((FR ? 'Pour les collègues du même réseau : ' : 'For friends on the same network: ') + 'http://' + l.address + ':' + PORT + '/?code=' + CODE); });
