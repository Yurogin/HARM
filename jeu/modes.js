'use strict';
/* HARM - modes : rivaux (bots et joueurs distants), match à mort, course, réseau. */
const COLS = [0x48a0d8, 0xe44830, 0x5c8c3c, 0xfcbc54, 0xb89cf0, 0xc4ad88, 0xc85a24, 0xa8d058], hexc = c => '#' + c.toString(16).padStart(6, '0');
function rivalSpec(c) { const D = 0x3a2c3e, M = 0x77605c; return {
  hips: [0, .85, 0, [[.4, .22, .28, 0, 0, 0, D]]],
  torso: [0, .1, 0, [[.4, .5, .3, 0, .3, 0, c, 1.3], [.5, .14, .36, 0, .46, 0, M], [.2, .16, .05, 0, .3, .17, 0xfce48c, 1, 1], [.26, .34, .14, 0, .32, -.2, D]], 'hips'],
  head: [0, .62, 0, [[.29, .3, .31, 0, .15, 0, c, .9], [.25, .09, .05, 0, .16, .15, 0xa0e4f4, 1, 1], [.08, .1, .26, 0, .33, -.02, M]], 'torso'],
  armL: [.31, .46, 0, [[.13, .3, .14, 0, -.12, .02, c], [.11, .12, .34, -.07, -.27, .18, D]], 'torso'], armR: [-.31, .46, 0, [[.13, .3, .14, 0, -.12, .02, c], [.11, .12, .3, .05, -.27, .16, D]], 'torso'],
  legL: [.12, 0, 0, [[.16, .44, .18, 0, -.2, 0, D], [.15, .36, .18, 0, -.58, 0, c], [.17, .1, .3, 0, -.8, .06, D]], 'hips'], legR: [-.12, 0, 0, [[.16, .44, .18, 0, -.2, 0, D], [.15, .36, .18, 0, -.58, 0, c], [.17, .1, .3, 0, -.8, .06, D]], 'hips'] }; }
function spawnRival(rec, p, remote) {
  const M = makeModel('rival' + rec.col, rivalSpec(rec.col)), T = MOB.rival; G.scene.add(M.group);
  const m = { type: 'rival', T, M, rec, remote, pos: p.clone(), vel: new V3(), r: T.r, h: T.h, hp: 100, max: 100, yaw: rnd(6), st: 'run', t: 0, cool: 1, hit: 0, tele: .35, L: [1, 1, 1], ground: true, id: Math.random(), has: { 1: true }, w: 0, foe: null, F: World.field(), ft: 0, gt: 0, seen: 0, wt: 0, sd: 1 };
  M.mat.uniforms.uFoe.value = 1; rec.m = m; G.mobs.push(m); holdGun(m, 1); const c = new V3(p.x, p.y + 1, p.z); FX.burst(c, 26, 5, [0xb89cf0, 0xecdcb4], .08, .5, 0); Snd.play('tele', c, .6); return m;
}
function holdGun(m, w) { if (m.w === w || !GUN[w]) return; m.w = w; if (m.gun) m.M.parts.armR.remove(m.gun); m.gun = new THREE.Mesh(geoCache['held' + w] ||= meshGeo(GUN[w]), m.M.mat); m.gun.rotation.y = Math.PI; m.gun.position.set(.1, -.24, .34); m.M.parts.armR.add(m.gun); }
function hurtRival(m, dmg, by, kb, at, blast) {
  if (by === pl && pl.quad > 0 && !blast && dmg < 900) dmg *= 3; m.hit = .07; m.sq = -.08;
  if (by === pl) { UI.hit(m, Math.min(dmg, 200), at); if (dmg >= 40) hitstop(.03); }
  if (m.remote) { if (by === pl) Net.hit(m.rec.id, dmg, kb); return; }
  if (G.time < (m.safe || 0) && dmg < 900) return; m.hp -= dmg * (by === pl ? 1 : .8); if (kb) { m.vel.add(kb); if (kb.y > 2.5) m.ground = false; } if (by) { m.lastBy = by; m.lastT = G.time; if (by !== m && Math.random() < .5) m.foe = by; }
  if (m.hp > 0) return; const who = by || (m.lastBy && G.time - m.lastT < 5 ? m.lastBy : null);
  fallRival(m, dmg); DM.frag(who === pl ? DM.me : who?.rec, m.rec); m.rec.back = 2.2; for (let i = 0; i < 3; i++) addDrop(pick(['hp', 'am', 'ar']), m.pos.x, m.pos.y + .8, m.pos.z);
}
function fallRival(m, dmg) { m.dead = true; m.st = 'dead'; m.t = 0; if (dmg > 80) { gib(m, 8); G.scene.remove(m.M.group); m.gone = true; } else Snd.play('die', m.pos, .7, 1.2); }

// ---------- cerveau des bots ----------
const RW = { 1: { cd: .95, dmg: 5, n: 6, sp: .05, r: 24 }, 2: { cd: 1.15, dmg: 5, n: 11, sp: .12, r: 10 }, 3: { cd: .13, r: 26 }, 4: { cd: 1.1, r: 18 }, 5: { cd: 1.15, r: 40 }, 6: { cd: .12, dmg: 6, n: 1, sp: .02, r: 22 }, 7: { cd: 2.1, dmg: 62, n: 1, sp: .004, r: 90 } };
function rayPlayer(o, d, max) { let t0 = 0, t1 = max; for (const [a, lo, hi] of [['x', pl.pos.x - pl.r, pl.pos.x + pl.r], ['y', pl.pos.y, pl.pos.y + pl.h], ['z', pl.pos.z - pl.r, pl.pos.z + pl.r]]) { const i = 1 / (d[a] || 1e-9), u = (lo - o[a]) * i, v = (hi - o[a]) * i; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } return t0 <= t1 ? t0 : Infinity; }
function rivalFire(m, foe, gap) {
  const W = RW[m.w], o = new V3(m.pos.x, m.pos.y + 1.4, m.pos.z), err = [.085, .045, .022][G.diff], lead = m.w === 5 ? gap / 31 : m.w === 3 ? gap / 48 : 0, c = new V3(foe.pos.x + foe.vel.x * lead * .8, foe.pos.y + (m.w === 5 && foe.ground ? .15 : .95), foe.pos.z + foe.vel.z * lead * .8), d = c.sub(o).normalize(); d.x += rnd(-err, err); d.y += rnd(-err, err) * .7; d.z += rnd(-err, err); d.normalize();
  m.cool = W.cd * rnd(1, 1.35) / DIFF[G.diff].spd; Snd.play(WEAPONS[m.w].snd, m.pos, m.w === 6 ? .4 : .8); FX.light(o, 6, m.w === 6 ? 0x70c8ff : 0xffb060, 1, .08); const muz = o.clone().addScaledVector(d, .7);
  if (m.w === 5) return shoot('rrocket', muz, d.multiplyScalar(29), m); if (m.w === 3) return shoot('rnail', muz, d.multiplyScalar(44), m); if (m.w === 4) return shoot('ogren', muz, d.multiplyScalar(17).add(new V3(0, 4.5, 0)), m);
  for (let i = 0; i < W.n; i++) { const e = d.clone(); e.x += rnd(-W.sp, W.sp); e.y += rnd(-W.sp, W.sp); e.z += rnd(-W.sp, W.sp); e.normalize(); const w = World.ray(o.x, o.y, o.z, e.x, e.y, e.z, W.r + 10), wt = w.t, wn = w.n.clone(), wh = w.hit, h = rayMobs(o, e, wt, .05, m), tp = pl.alive ? rayPlayer(o, e, wt) : Infinity, t = Math.min(h.t, tp), end = o.clone().addScaledVector(e, t);
    if (tp < h.t) hurtPlayer(W.dmg, m.pos, false, m); else if (h.m) hurtMob(h.m, W.dmg, m, e.clone().multiplyScalar(.3), end); else if (wh) { FX.decal(end, wn, .12, 0x140c1c, .8); FX.burst(end, 2, 2, FX.FIRE, .04, .25); }
    if (m.w === 6) FX.zig(muz, end, 0x70c8ff, .03, .1); if (m.w === 7) FX.beam(muz, end, 0xa8d058, .04, .6); }
}
function updateRival(m, dt) {
  m.seeT = (m.seeT || 0) - dt; const P = m.pos; if (m.seeT < 0) { m.seeT = .15; World.lightAt(P.x, P.y + 1, P.z, undefined, 0, 0, m.L); for (let i = 0; i < 3; i++) m.L[i] = Math.max(m.L[i], .45); }
  if (m.remote) return Net.move(m, dt);
  // qui viser ?
  m.tt = (m.tt || 0) - dt; const e = new V3(P.x, P.y + 1.4, P.z), look = f => World.see(e, new V3(f.pos.x, f.pos.y + 1, f.pos.z));
  if (m.foe && (m.foe === pl ? !pl.alive : m.foe.dead)) m.foe = null;
  if (m.tt < 0) { m.tt = rnd(.3, .6); let best = null, bd = 48; for (const f of [pl, ...G.mobs]) { if (f === m || (f === pl ? !pl.alive || G.time < pl.safe : f.dead)) continue; const d = f.pos.distanceTo(P) * (f === m.foe ? .7 : 1); if (d < bd && look(f)) { bd = d; best = f; } } m.foe = best; }
  const foe = m.foe, sees = foe && look(foe), gap = foe ? foe.pos.distanceTo(P) : 99; m.seen = sees ? m.seen + dt : Math.max(0, m.seen - dt * 2);
  // où aller ?
  m.gt -= dt; if (m.gt < 0 || (m.goal && m.goal.wait > 0)) { m.gt = rnd(2.5, 5); const need = Object.keys(m.has).length < 3 || m.hp < 55 || Math.random() < .4, L = World.items.filter(i => i.wait <= 0 && i.kind !== 'saw' && (m.hp < 55 ? /health|mega|armor/.test(i.kind) : /^w|mega|quad|armor/.test(i.kind)) && !(i.I.gun && m.has[i.I.gun])); m.goal = need || !foe ? (L.length ? L.sort((a, b) => Math.hypot(a.x - P.x, (a.y - P.y) * 2, a.z - P.z) - Math.hypot(b.x - P.x, (b.y - P.y) * 2, b.z - P.z))[Math.random() * Math.min(3, L.length) | 0] : null) : null; m.ft = 0; m.any = pick(World.spawns); }
  m.ft -= dt; if (m.ft < 0) { m.ft = rnd(.5, .9); const t = m.goal || foe?.pos || m.any || P; World.flow(new V3(t.x, t.y + .1, t.z), m.F); }
  let n = World.guide(m, m.F), wx = 0, wz = 0; if (n) { wx = n.x - P.x; wz = n.z - P.z; const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l; }
  if (sees && gap < 16 && !m.goal && m.ground) { m.sdT = (m.sdT || 0) - dt; if (m.sdT < 0) { m.sdT = rnd(.4, 1.1); m.sd = -m.sd; } const x = (foe.pos.x - P.x) / gap, z = (foe.pos.z - P.z) / gap, k = gap < 5 ? -.6 : gap > 10 ? .6 : 0, X = z * m.sd + x * k, Z = -x * m.sd + z * k, q = World.nodeAt(new V3(P.x + X * 1.6, P.y, P.z + Z * 1.6)); if (q && Math.hypot(q.x - P.x - X * 1.6, q.z - P.z - Z * 1.6) < .9 && Math.abs(q.y - P.y) < 1) { wx = X; wz = Z; if (Math.random() < dt * .7) { m.vel.y = 8.5; m.ground = false; } } else m.sd = -m.sd; }
  let a = Math.atan2(...(sees ? [foe.pos.x - P.x, foe.pos.z - P.z] : [wx, wz])) - m.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); m.yaw += clamp(a, -dt * 8, dt * 8);
  if (m.ground) { const s = MOB.rival.spd * [.8, .95, 1.1][G.diff], k = Math.min(1, dt * 10); m.vel.x += (wx * s - m.vel.x) * k; m.vel.z += (wz * s - m.vel.z) * k; } m.vel.y -= GRAV * dt; const ox = P.x, oz = P.z; World.move(m, dt); if (m.ground) mobPad(m);
  if (n && m.ground && Math.hypot(P.x - ox, P.z - oz) < dt) { m.stuck = (m.stuck || 0) + dt; if (m.stuck > .6) { m.stuck = 0; m.vel.set(rnd(-6, 6), 8.4, rnd(-6, 6)); m.ground = false; m.ft = 0; m.gt = 0; } } else m.stuck = 0;
  // arme et tir
  m.wt -= dt; if (m.wt < 0 && foe) { m.wt = rnd(.8, 2); const o = gap < 8 ? [2, 6, 3, 1] : gap < 22 ? [5, 6, 3, 1] : [7, 5, 3, 1]; holdGun(m, o.find(w => m.has[w]) || 1); }
  m.cool -= dt; if (sees && m.seen > [.6, .38, .2][G.diff] && m.cool < 0 && gap < RW[m.w].r && Math.abs(a) < .5 && !(m.w === 5 && gap < 3)) rivalFire(m, foe, gap);
  for (const it of World.items) if (it.wait <= 0 && it.kind !== 'saw' && Math.hypot(P.x - it.x, P.z - it.z) < 1.1 && Math.abs(P.y - it.y) < 1.5) { const g = it.I.gun; if (g ? m.has[g] : it.kind === 'health' && m.hp >= 100) continue; if (g) { m.has[g] = true; m.wt = 0; } else if (it.kind === 'health') m.hp = Math.min(100, m.hp + 25); else if (it.kind === 'mega' || it.kind === 'armor') m.hp = Math.min(180, m.hp + 60); it.wait = it.I.back * (g ? .5 : 1); Snd.play('item', P, .5); }
  if (World.hazard(P, .1)) hurtRival(m, 9999, null);
}

// ---------- match à mort ----------
const DM = { rows: new Map(), me: null, limit: 20, end: 0,
  row(id, name, col) { const r = { id, name, col, f: 0, d: 0, run: 0 }; this.rows.set(id, r); return r; },
  start() { this.rows.clear(); this.end = 0; this.me = this.row('me', Net.name(), COLS[Net.color()]); if (G.mode === 'dm') { this.limit = 15; ['Nox', tr('Suie'), tr('Braise'), tr('Cendre'), tr('Tesson')].forEach((n, i) => { const r = this.row(n, n, COLS.filter(c => c !== this.me.col)[i]); r.bot = true; r.back = .3 + i * .4; }); } else this.limit = 20; },
  spot(from) { const L = World.spawns.map(s => ({ s, d: Math.min(60, ...G.mobs.filter(m => !m.dead).map(m => m.pos.distanceTo(s)), pl.alive && from !== pl ? pl.pos.distanceTo(s) : 60) + rnd(8) })).sort((a, b) => b.d - a.d); const p = L[Math.random() * 3 | 0].s.clone(); p.y += .05; return p; },
  frag(by, vic) { vic.d++; vic.run = 0; UI.feed(by && by !== vic ? by : null, vic); if (by && by !== vic) { by.f++; by.run++; if (by === this.me) this.mine(vic); if (by.f >= this.limit && !this.end && G.mode === 'dm') this.finish(by); } },
  mine(vic) { G.combo = G.comboT > 0 ? G.combo + 1 : 1; G.comboT = 4; G.kills++; UI.kill(null, G.combo); UI.toast(vic.name + tr(' éliminé')); if (G.combo === 2) UI.medal(tr('Doublé')); if (G.combo === 3) UI.medal(tr('Triplé')); if (this.me.run % 3 === 0) gainSaw(this.me.run + tr(' de suite : tronçonneuse')); },
  died() { // mort du joueur
    const k = pl.lastBy && G.time - pl.lastBy.t < 5 ? pl.lastBy.m.rec : null; if (G.mp) { this.me.d++; this.me.run = 0; UI.feed(k, this.me); Net.ev('d', k ? k.id : ''); } else this.frag(k, this.me); pl.back = 3; $('dead').hidden = false; UI.set('dtit', tr('Rouillé')); UI.set('dtxt', k ? tr('Eu par {0}', k.name) : tr('Tout seul, comme un grand')); UI.set('dkey', tr('{0} pour revenir', label(bind.jump))); for (let i = 0; i < 4; i++) addDrop(pick(['hp', 'am', 'ar']), pl.pos.x, pl.pos.y + .8, pl.pos.z); },
  revive() { const p = this.spot(pl); Game.body(); pl.pos.copy(p); pl.yaw = Math.atan2(p.x, p.z); pl.safe = G.time + 1.5; pl.lastBy = null; $('dead').hidden = true; FX.burst(eye(), 20, 4, [0xb89cf0, 0xecdcb4], .07, .5, 0); Snd.play('tele', null, .6); },
  finish(w) { this.end = 7; this.win = w; Snd.play('horn', null, .9); UI.toast(w === this.me ? tr('Victoire !') : w.name + tr(' gagne'), true); if (G.mp && w === this.me) Net.ev('w'); },
  sorted() { return [...this.rows.values()].sort((a, b) => b.f - a.f || a.d - b.d); },
  step(dt) {
    for (const r of this.rows.values()) if (r.bot && r.back > 0 && !this.end && (r.back -= dt) <= 0) { const m = spawnRival(r, this.spot()); m.safe = G.time + 1; }
    if (!pl.alive) { pl.back -= dt; if (pl.back < 2.3 && jumpBuf > 0 || pl.back <= 0) this.revive(); }
    if (this.end > 0 && (this.end -= dt) <= 0) { if (G.mode === 'dm') return Game.finish(this.win === this.me ? tr('Victoire') : tr('Défaite'), tr("{0} frags, {1} morts. {2} l'emporte.", this.me.f, this.me.d, this.win.name)); for (const r of this.rows.values()) { r.f = r.d = r.run = r.base = r.obs = 0; } this.end = 0; this.revive(); UI.toast(tr('Nouvelle manche'), true); }
    const L = this.sorted(), o = L.find(r => r !== this.me); G.top = this.end ? '' : `${this.me.f}`; G.sub = this.end ? '' : o ? tr('{0} {1}, premier à {2}', o.name, o.f, this.limit) : tr("En attente d'un adversaire");
  } };

// ---------- course ----------
const Race = { i: 0, t: 0, run: false, ring: null,
  start() { this.i = 0; this.t = 0; this.run = false; pl.has = { 1: true, 5: true }; pl.ammo = { shell: 40, nail: 0, rock: 12, cell: 0 }; pl.w = 5; pl.lastW = 1; this.last = World.map.start; if (!this.ring) this.ring = makeModel('ring', { b: [0, 0, 0, [0, 1, 2, 3, 4, 5].map(i => [.16, .5, .16, Math.cos(i * 1.047) * 1.5, .5, Math.sin(i * 1.047) * 1.5, 0x48a0d8, .5, 1])], c: [0, 0, 0, [[.1, 7, .1, 0, 3.5, 0, 0xa0e4f4, .3, 1]]] }); G.scene.add(this.ring.group); UI.toast(World.map.race.length + ' balises', true); },
  stop() { if (this.ring) G.scene.remove(this.ring.group); },
  fmt: t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`.replace('.', ','),
  back() { const [x, y, z, a] = this.last; pl.pos.set(x, y + .05, z); pl.vel.set(0, 0, 0); if (a !== undefined) pl.yaw = a; pl.dj = true; UI.flash(); Snd.play('tele', null, .6); },
  step(dt) {
    const R = World.map.race, c = R[this.i]; if (!this.run && (Math.hypot(pl.vel.x, pl.vel.z) > 1)) this.run = true; if (this.run) this.t += dt; pl.hp = 100; pl.ammo.rock = Math.min(12, pl.ammo.rock + dt * .7);
    const g = this.ring.group; g.position.set(...c); g.rotation.y = G.time * 2; this.ring.mat.uniforms.uL.value.set(1, 1, 1); G.mark = c;
    if (Math.hypot(pl.pos.x - c[0], pl.pos.z - c[2]) < 2.1 && Math.abs(pl.pos.y - c[1]) < 2.6) { this.last = [...c]; this.i++; Snd.play('killding', null, .8, Snd.ton(Math.min(this.i - 1, 9))); FX.burst(eye(), 24, 6, [0x48a0d8, 0xa0e4f4], .07, .5, 0);
      if (this.i >= R.length) { const k = 'race.' + World.map.id, b = store.get(k, 0), t = this.t; if (!b || t < b) store.set(k, t); G.mark = null; this.i = R.length - 1; return Game.finish(!b || t < b ? tr('Nouveau record') : tr('Arrivée'), this.fmt(t) + (b ? tr(', record précédent {0}', this.fmt(b)) : '') + '.'); } }
    G.top = this.fmt(this.t); G.sub = tr('Balise {0} sur {1}', this.i + 1, R.length);
  } };

/* ---------- réseau ----------
   Chaque joueur diffuse son état (position, arme, derniers évènements). Le tireur annonce ses impacts, la cible gère sa propre vie.
   Trois transports : Steam (client Windows), la page partagée sur claude.ai, ou serveur.js en réseau local.
   Personne n'est cru sur parole : voir Arbitre. */
const PROTO = '2';
class Arbitre { // un par adversaire : ce qu'il annonce doit rester possible
  constructor() { this.r = {}; this.saw = []; this.mort = -9; }
  seau(k, n, debit, max) { const t = performance.now() / 1000, s = this.r[k] ||= { v: max, t }; s.v = Math.min(max, s.v + (t - s.t) * debit); s.t = t; if (s.v <= 0) return 0; const p = Math.min(n, s.v); s.v -= p; return p; }
  evenement() { return this.seau('ev', 1, 45, 90) >= 1; }
  degats(d, m) { // dégâts retenus, 0 si refusés
    if (!(d > 0)) return 0; if (d < 900) return this.seau('d' + (m.quad ? 'q' : ''), Math.min(d, m.quad ? 1000 : 400), m.quad ? 780 : 260, m.quad ? 1000 : 400);
    const t = performance.now(); this.saw = this.saw.filter(x => t - x < 8000); // tronçonneuse : au contact, trois charges au plus
    if (m.w !== 8 || !m.net || m.net.pos.distanceTo(pl.pos) > 9 || this.saw.length >= 3 || t - this.saw.at(-1) < 500) return 0; this.saw.push(t); return 9999;
  }
  deces() { const t = performance.now() / 1000; if (t - this.mort < .6) return false; this.mort = t; return true; }
}
const Net = (() => {
  let kind = null, room = null, lobby = null, ws = null, seq = 0, evs = [], acc = 0, pend = new Map(), peers = new Map(), counts = {}, onCount = () => {}, myId = '', tries = 0;
  const num = (v, a = -500, b = 500) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : 0, str = s => String(s ?? '').replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 14);
  let nick = str(store.get('name', '')); if (!nick) store.set('name', nick = tr('Joueur') + (Math.random() * 90 + 10 | 0)); const name = () => nick; let col = store.get('col', null); if (!COLS[col]) store.set('col', col = Math.random() * 8 | 0);
  function tally(list) { counts = {}; for (const m of list) if (MAPS[m]) counts[m] = (counts[m] || 0) + 1; onCount(); }
  let wait = false, refus = false; const noms = new Map(), S = { la: !!window.hote, pret: false, texte: '', parties: [], amis: null, code: '' };
  function steam() { // le client Windows parle à Steam ; ici on ne fait que demander et écouter
    const h = window.hote, etat = m => { if (!m) return; S.pret = m.pret; S.texte = m.erreur; kind = m.pret ? 'steam' : null; if (m.pret && m.nom) nick = str(m.nom) || nick; wait = false; onCount(); if (m.pret) S.lister(); };
    S.dire = (c, o) => h.dire(c, { proto: PROTO, ...o }); S.lister = () => S.dire('parties'); wait = true;
    h.sur('steam', etat); h.sur('infos', m => etat(m.steam)); h.sur('parties', m => { S.parties = m.l; onCount(); }); h.sur('amis', m => { S.amis = m.l; onCount(); }); h.sur('invite', m => { S.invite = m.ok ? m.id : ''; onCount(); });
    h.sur('echec', m => { S.texte = m.texte; S.encours = false; if (!$('main').hidden) Menu.setup(true); onCount(); }); h.sur('perdu', m => { S.texte = m.texte; if (G.mp) { Game.quit(); Menu.setup(true); } });
    h.sur('salon', m => { S.encours = false; S.texte = ''; S.code = m.code; if (G.state !== 'menu') { clear(); G.mp = false; Game.quit(); } if (!Object.hasOwn(MAPS, m.carte)) { S.dire('quitter'); S.texte = tr('Cette partie utilise une map que tu n\'as pas.'); return onCount(); } myId = m.moi; noms.clear(); evs = []; seq = 0; pend.clear(); if (World.map.id !== m.carte) Game.setMap(m.carte); Snd.init(); Game.play('net'); });
    h.sur('membres', m => { noms.clear(); for (const p of m.l) noms.set(p.id, str(p.nom) || tr('Joueur')); for (const id of [...peers.keys()]) if (!noms.has(id)) drop(id); });
    h.sur('etat', m => { if (G.mp && noms.has(m.id)) heard(m.id, m.s); }); h.dire('etat');
  }
  const clear = () => { for (const id of [...peers.keys()]) drop(id, true); };
  async function init() { // client Steam, sinon page partagée, sinon serveur.js
    if (S.la) return steam();
    if (window.claude?.use) { wait = true; onCount(); try { lobby = await window.claude.use('room'); if (lobby) { kind = 'page'; lobby.presence({ m: '' }).catch(() => {}); lobby.onPeers(c => tally(c.peers.filter(p => p.kind === 'viewer').map(p => p.presence.m)), () => { kind = null; lobby = null; onCount(); }); } } catch (e) { lobby = null; } wait = false; return onCount(); }
    if (/^https?:$/.test(location.protocol)) try { const r = await fetch('lan.json' + location.search); if (r.status === 403) { refus = true; onCount(); } else if (r.ok && (await r.json()).harm) lan(); } catch (e) {}
  }
  function lan() { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws' + location.search); ws.onopen = () => { kind = 'lan'; tries = 0; if (G.mp) say(true); onCount(); }; ws.onclose = () => { kind = null; onCount(); if (tries++ < 20) setTimeout(lan, 1500); };
    ws.onmessage = e => { let d; try { d = JSON.parse(e.data); } catch (x) { return; } if (d.me) myId = d.me; if (d.who) { tally(d.who.map(w => w[1])); if (G.mp) for (const id of [...peers.keys()]) if (!d.who.some(w => w[0] === id && w[1] === World.map.id)) drop(id); } if (d.id && d.s && G.mp && d.r === World.map.id) heard(d.id, d.s); }; }
  async function join(map) { evs = []; seq = 0; peers.clear(); pend.clear();
    if (kind === 'lan') { say(true); return true; }
    if (!lobby) return false; room = await lobby.join('dm-' + map); lobby.presence({ m: map }).catch(() => {}); myId = lobby.peers().find(p => p.sameTab)?.peer || '';
    room.onPeers(c => { if (!G.mp) return; for (const p of c.peers) if (p.sameTab) myId = p.peer; else if (p.kind === 'viewer') heard(p.peer, p.presence.s); for (const p of c.left) drop(p.peer); }, () => { if (G.mp) { UI.toast(tr('Connexion perdue')); Game.quit(); } }); return true; }
  function leave() { if (S.la) { S.dire('quitter'); S.code = ''; } if (kind === 'lan' && ws?.readyState === 1) ws.send(JSON.stringify({ r: '' })); if (room) { room.leave().catch(() => {}); room = null; } lobby?.presence({ m: '' }).catch(() => {}); clear(); G.mp = false; }
  const ev = (...a) => { evs.push([++seq, ...a]); if (evs.length > 26) evs.shift(); };
  const hit = (id, dmg, kb) => { const p = pend.get(id) || { d: 0, k: [0, 0, 0] }; p.d += dmg; if (kb) { p.k[0] += kb.x; p.k[1] += kb.y; p.k[2] += kb.z; } pend.set(id, p); };
  function say(now) {
    for (const [id, p] of pend) ev('h', id, Math.round(p.d), ...p.k.map(r2)); pend.clear();
    const s = { n: name(), c: col, p: [pl.pos.x, pl.pos.y, pl.pos.z].map(r2), v: [pl.vel.x, pl.vel.y, pl.vel.z].map(r2), y: r2(pl.yaw), w: pl.sawM || pl.sawEnd > 0 ? 8 : pl.w, a: pl.alive ? 1 : 0, f: DM.me?.f || 0, d: DM.me?.d || 0, q: pl.quad > 0 ? 1 : 0, g: pl.ground ? 1 : 0, t: Math.round(performance.now()), ev: evs };
    if (kind === 'steam') window.hote.dire('s', { s }); else if (kind === 'lan' && ws?.readyState === 1) ws.send(JSON.stringify({ r: World.map.id, s })); else if (room) room.presence({ s }).catch(() => {});
  }
  function tick(dt) { if (!G.mp) return; acc += dt; if (acc < .045) return; acc = 0; say(); const now = performance.now(); for (const [id, p] of peers) if (now - p.at > 6000) drop(id); }
  function drop(id, quiet) { const p = peers.get(id); if (!p) return; peers.delete(id); DM.rows.delete(id); if (p.rec.m && !p.rec.m.dead) { G.scene.remove(p.rec.m.M.group); G.mobs = G.mobs.filter(m => m !== p.rec.m); } if (!quiet) UI.toast(p.rec.name + tr(' est parti')); }
  function heard(id, s) { // tout ce qui arrive d'ailleurs est vérifié
    if (!s || typeof s !== 'object' || !Array.isArray(s.p) || !Array.isArray(s.v) || id === myId) return; let p = peers.get(id);
    if (!p) { if (peers.size > 11) return; const rec = DM.row(id, noms.get(id) || str(s.n) || tr('Joueur'), COLS[num(s.c, 0, 7) | 0]); rec.base = num(s.f, 0, DM.limit - 1) | 0; rec.obs = 0; p = { rec, arb: new Arbitre(), seq: Array.isArray(s.ev) && s.ev.length ? num(s.ev.at(-1)?.[0], 0, 1e9) : 0, last: 0 }; peers.set(id, p); UI.toast(rec.name + tr(' arrive')); }
    if (s.t === p.last) return; p.last = s.t; p.at = performance.now(); const r = p.rec; r.name = noms.get(id) || str(s.n) || tr('Joueur'); r.f = Math.min(num(s.f, 0, 999) | 0, r.base + r.obs + 1); // les frags annoncés doivent correspondre aux morts vues
    r.d = num(s.d, 0, 999) | 0;
    const pos = new V3(num(s.p[0], -60, 60), num(s.p[1], -60, 90), num(s.p[2], -60, 60)), vel = new V3(num(s.v[0], -60, 60), num(s.v[1], -60, 60), num(s.v[2], -60, 60));
    if (s.a && (!r.m || r.m.dead)) spawnRival(r, pos, true); else if (!s.a && r.m && !r.m.dead) fallRival(r.m, r.big ? 99 : 10);
    const m = r.m; if (m && !m.dead) { m.net = { pos, vel, at: performance.now(), yaw: num(s.y, -1e4, 1e4) + Math.PI, g: s.g }; holdGun(m, num(s.w, 1, 8) | 0); m.quad = s.q === 1; if (m.pos.distanceTo(pos) > 7) m.pos.copy(pos); }
    if (Array.isArray(s.ev)) for (const e of s.ev.slice(-30)) { if (!Array.isArray(e) || !(e[0] > p.seq)) continue; p.seq = num(e[0], 0, 1e9); if (!p.arb.evenement()) continue; try { event(r, id, e, p.arb); } catch (x) { console.warn(x); } }
  }
  function event(r, id, [, k, ...a], arb) {
    const m = r.m, v = i => new V3(num(a[i]), num(a[i + 1]), num(a[i + 2]));
    if (k === 's' && m && /^(rocket|nail|grenade)$/.test(a[0])) { const s = shoot(a[0], v(1), v(4), m); s.ghost = true; Snd.play({ rocket: 'rocket', nail: 'nail', grenade: 'glaunch' }[a[0]], s.pos, .8); }
    if (k === 'z') { const w = num(a[0], 1, 8) | 0, A = v(1), B = v(4); if (w === 8) return Snd.play('saw', A, 1); Snd.play(WEAPONS[w].snd, A, w === 6 ? .4 : .8); FX.light(A, 6, w === 6 ? 0x70c8ff : 0xffb060, 1, .08); if (w === 6) FX.zig(A, B, 0x70c8ff, .03, .12); if (w === 7) FX.beam(A, B, 0xa8d058, .04, .6); FX.burst(B, 5, 3, FX.FIRE, .05, .3); }
    if (k === 'h' && a[0] === myId && m) { const d = arb.degats(num(a[1], 0, 9999), m); if (!d) return; if (d >= 900) { pl.armor = 0; pl.safe = 0; } if (pl.alive) { pl.vel.x += num(a[2], -30, 30); pl.vel.y += num(a[3], -30, 30); pl.vel.z += num(a[4], -30, 30); if (num(a[3]) > 2.5) pl.ground = false; hurtPlayer(d, m.pos, false, m); } }
    if (k === 'd' && arb.deces()) { const by = a[0] === myId ? DM.me : DM.rows.get(a[0]); if (by === DM.me) { DM.me.f++; DM.me.run++; DM.mine(r); if (DM.me.f >= DM.limit && !DM.end) DM.finish(DM.me); } else if (by && by !== r) by.obs = (by.obs || 0) + 1; UI.feed(by, r); if (m && !m.dead) fallRival(m, by ? 90 : 10); }
    if (k === 'i') { const it = World.items[num(a[0], 0, 99) | 0]; if (it) it.wait = it.I.back * (it.I.gun ? .5 : 1); }
    if (k === 'w' && !DM.end && r.f >= DM.limit - 1) DM.finish(r);
  }
  function move(m, dt) { const n = m.net; if (!n) return; const age = Math.min(.16, (performance.now() - n.at) / 1000 + .02), k = 1 - Math.exp(-16 * dt), t = n.pos.clone().addScaledVector(n.vel, age); m.pos.lerp(t, k); m.vel.copy(n.vel); m.ground = !!n.g; let a = n.yaw - m.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); m.yaw += a * k; if (m.quad) m.M.mat.uniforms.uTint.value.set(.05, .05, .3); else m.M.mat.uniforms.uTint.value.set(0, 0, 0); }
  return { init, join, leave, ev, hit, tick, move, name, setName: v => { if (str(v)) store.set('name', nick = str(v)); }, color: () => col, setColor: c => store.set('col', col = c), get kind() { return kind; }, get wait() { return wait; }, get refus() { return refus; }, steam: S, get counts() { return counts; }, get id() { return myId; }, peers, set onCount(f) { onCount = f; } };
})();
