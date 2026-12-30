'use strict';
/* HARM - jeu : réglages, entrées, déplacements, vagues, affichage, menus. */
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- réglages ----------
const OPT = {
  Jeu: [
    ['sens', tr('Sensibilité souris'), 'r', 3, .3, 12, .1], ['invert', tr('Inverser la visée verticale'), 'c', false], ['bhop', tr('Saut automatique (maintenir pour enchaîner)'), 'c', true], ['autopick', tr("Équiper une nouvelle arme dès qu'on la ramasse"), 'c', true], ['autoswitch', tr("Changer d'arme quand le chargeur est vide"), 'c', true], ['selfdmg', tr('Dégâts de ses propres explosions'), 'c', true], ['magnet', tr("Portée d'attraction des bonus (m)"), 'r', 5, 1, 10, .5]],
  Affichage: [
    ['fov', tr('Champ de vision'), 'r', 105, 80, 130, 1], ['res', tr('Pixels'), 's', '360', [['240', tr('Énormes (240p)')], ['360', tr('Rétro (360p)')], ['540', tr('Fins (540p)')], ['full', tr('Natif')]]], ['foes', tr('Surligner les ennemis'), 'c', false], ['crt', tr('Écran cathodique'), 'c', false], ['rain', tr('Pluie'), 'c', true], ['shake', tr("Tremblement d'écran"), 'r', calm ? 0 : .4, 0, 1.5, .1], ['stop', tr("Micro-pause d'impact"), 'c', !calm], ['bob', tr("Balancement de l'arme"), 'r', calm ? 0 : 1, 0, 2, .1], ['nums', tr('Chiffres de dégâts'), 'c', false], ['speed', tr('Compteur de vitesse'), 'c', false], ['fps', tr('Images par seconde'), 'c', false],
    ['cross', tr('Viseur'), 's', 'gap', [['cross', tr('Croix')], ['dot', tr('Point')], ['circle', tr('Cercle')], ['gap', tr('Croix ouverte')], ['none', tr('Aucun')]]], ['csize', tr('Taille du viseur'), 'r', 6, 3, 24, 1], ['ccol', tr('Couleur du viseur'), 'k', '#ecdcb4']],
  Son: [['vMaster', tr('Volume général'), 'r', .8, 0, 1, .05], ['vSfx', tr('Effets'), 'r', .8, 0, 1, .05], ['vMusic', tr('Musique'), 'r', .65, 0, 1, .05], ['hitS', tr("Son d'impact"), 'c', true]],
};
const BIND = { fwd: [tr('Avancer'), 'KeyW'], back: [tr('Reculer'), 'KeyS'], left: [tr('Gauche'), 'KeyA'], right: [tr('Droite'), 'KeyD'], jump: [tr('Sauter'), 'Space'], dash: [tr('Esquive'), 'ShiftLeft'], slide: [tr('Glissade, plongeon en l\'air'), 'KeyC'], saw: [tr('Tronçonneuse'), 'KeyF'], board: [tr('Scores'), 'Tab'], fire: [tr('Tirer'), 'Mouse0'], last: [tr('Arme précédente'), 'KeyQ'], alt: [tr('Railgun rapide'), 'Mouse2'], go: [tr('Lancer la vague'), 'KeyG'], track: [tr('Morceau suivant'), 'KeyN'], mute: [tr('Couper la musique'), /^fr(-(FR|BE))?$/i.test(navigator.language) ? 'Semicolon' : 'KeyM'], restart: [tr('Recommencer'), 'KeyR'], w1: [tr('Pompe'), 'Digit1'], w2: [tr('Canon scié'), 'Digit2'], w3: [tr('Cloueuse'), 'Digit3'], w4: [tr('Grenades'), 'Digit4'], w5: [tr('Roquettes'), 'Digit5'], w6: [tr('Foudre'), 'Digit6'], w7: ['Railgun', 'Digit7'] };
const opt = G.opt = {}, bind = {}; { const s = store.get('opt', {}), b = store.get('bind', {}); if (!s.v2) delete s.shake; opt.v2 = 1; opt.mute = !!s.mute; for (const g in OPT) for (const o of OPT[g]) opt[o[0]] = s[o[0]] ?? o[3]; for (const k in BIND) bind[k] = b[k] ?? BIND[k][1]; }
let layout = null; navigator.keyboard?.getLayoutMap?.().then(m => { layout = m; UI.keys(); }).catch(() => {});
const AZ = { KeyW: 'Z', KeyA: 'Q', KeyQ: 'A', KeyZ: 'W', Semicolon: 'M', KeyM: ',' }, isFr = /^fr(-(FR|BE))?$/i.test(navigator.language);
const label = c => c.startsWith('Mouse') ? [tr('Clic gauche'), tr('Clic molette'), tr('Clic droit')][+c[5]] || tr('Souris ') + c[5] : c.startsWith('Digit') ? c[5] : ({ Space: tr('Espace'), ShiftLeft: tr('Maj'), ShiftRight: tr('Maj droite'), ControlLeft: 'Ctrl', AltLeft: 'Alt', Tab: 'Tab', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' })[c] || (layout?.get(c) || (isFr && AZ[c]) || c.replace(/^Key/, '')).toUpperCase();

// ---------- affichage tête haute ----------
const UI = (() => {
  const ov = $('ov'), c = ov.getContext('2d'); const _v = new V3(); let sawS = 0, sawT = null, W = 0, H = 0, nums = [], dirs = [], hitT = 0, hitK = 0, medals = [], last = {};
  function size() { const d = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; ov.width = W * d; ov.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); }
  const set = (id, v) => { if (last[id] !== v) { last[id] = v; $(id).textContent = v; } };
  const _p = new V3(), proj = p => { _p.copy(p).project(cam); return { x: (_p.x * .5 + .5) * W, y: (-_p.y * .5 + .5) * H, on: _p.z < 1 && Math.abs(_p.x) < 1 && Math.abs(_p.y) < 1, back: _p.z > 1 }; };
  let tT;
  function toast(t, big) { const e = $('toast'); e.textContent = t; e.className = 'show' + (big ? ' big' : ''); clearTimeout(tT); tT = setTimeout(() => e.className = '', big ? 2200 : 1500); }
  function medal(t) { const same = medals.find(m => m.t === t); if (same) { same.a = 1.8; return; } medals.push({ t, a: 1.8 }); if (medals.length > 3) medals.shift(); }
  function hit(m, d, at) { hitT = .14; hitK = 0; if (opt.hitS) Snd.play('hit', null, .6, clamp(1.5 - d / 130, .6, 1.5)); if (!opt.nums) return; if (m.num && m.num.a > .55) { m.num.v += d; m.num.a = .9; m.num.p.copy(at || m.pos); } else { m.num = { v: d, a: .9, p: (at || m.pos).clone(), dx: rnd(-14, 14) }; nums.push(m.num); } }
  function kill(m, n) { hitT = .28; hitK = 1; Snd.play('kill', null, .8); Snd.play('killding', null, .75, Snd.ton(clamp(n - 1, 0, 9))); }
  function dir(p) { dirs.push({ p: p.clone(), a: 1.1 }); if (dirs.length > 6) dirs.shift(); }
  // munitions : une cartouche par munition, en arc sous le viseur ; l'arc grandit avec la réserve
  const ROUND = { // largeur, hauteur, pas, dessin [x, y, l, h, couleur]
    shell: [3, 8, 4.6, [[0, 0, 3, 6, '#b42028'], [0, 0, 1, 6, '#e44830'], [0, 6, 3, 2, '#fcbc54']]],
    nail: [1.5, 7, 3.3, [[0, 0, 1.5, 7, '#ecdcb4'], [-.5, 0, 2.5, 1.5, '#ecdcb4']]],
    rock: [5, 10, 7.6, [[1, 0, 3, 2, '#fcbc54'], [0, 2, 5, 5, '#c85a24'], [0, 2, 1.5, 5, '#ec8a34'], [1, 7, 3, 3, '#9c8470']]],
    cell: [1.5, 6, 3.3, [[0, 0, 1.5, 6, '#a0e4f4'], [0, 0, 1.5, 1.5, '#a0e4f4']]],
    slug: [4, 10, 7, [[1, 0, 2, 2, '#ecdcb4'], [0, 2, 4, 6, '#a8d058'], [0, 2, 1, 6, '#fce48c'], [0, 8, 4, 2, '#2c5438']]],
  };
  const am = { w: 0, n: 0, show: 0, a: 1, out: [] };
  const round = (d, x, y, rot, a) => { c.save(); c.translate(x, y); c.rotate(rot); c.globalAlpha = a; c.fillStyle = 'rgba(20,12,28,.6)'; c.fillRect(-d[0] / 2 - .75, -.75, d[0] + 1.5, d[1] + 1.5); for (const [X, Y, w, h, k] of d[3]) { c.fillStyle = k; c.fillRect(X - d[0] / 2, Y, w, h); } c.restore(); };
  function ammo(dt) {
    const w = WEAPONS[pl.w], rail = pl.w === 7, d = ROUND[rail ? 'slug' : w.ammo], n = Math.floor(pl.ammo[w.ammo] / (rail ? w.use : 1)), low = n * (rail ? 1 : 1 / w.use) <= (rail ? 2 : 5) || n < AMMO[w.ammo][1] * .12 && !rail, R0 = Math.max(48, opt.csize + 34), X = W / 2, Y = H / 2;
    if (am.w !== pl.w) { am.w = pl.w; am.n = n; am.show = 0; am.a = 1.6; }
    if (n < am.n && d[2] > 4) for (let i = 0; i < Math.min(2, am.n - n); i++) { const e = am.edge || [X + R0, Y]; am.out.push({ x: e[0], y: e[1], vx: rnd(50, 110), vy: rnd(-130, -60), r: 0, a: .6, d }); }
    if (n !== am.n) { am.n = n; am.a = 1.6; } am.a = Math.max(.62, am.a - dt); am.show += (n - am.show) * Math.min(1, dt * 16); if (Math.abs(n - am.show) < .05) am.show = n;
    let left = am.show, R = R0; am.edge = null;
    while (left > .01) { const step = d[2] / R, cap = Math.floor(6.05 / step), q = Math.min(left, cap), k = Math.ceil(q);
      for (let i = 0; i < k; i++) { let a = (i - (q - 1) / 2) * step; if (pl.w === 2) a += (i % 2 ? -.2 : .2) * step; const f = Math.min(1, q - i), an = Math.PI / 2 - a; if (i === k - 1) am.edge = [X + Math.cos(an) * R, Y + Math.sin(an) * R]; round(d, X + Math.cos(an) * R, Y + Math.sin(an) * R, -a, Math.min(1, am.a) * f); }
      left -= q; R += d[1] + 3; }
    c.globalAlpha = low ? 1 : Math.min(1, am.a + .1); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '24px VT323, monospace'; const ty = Y + R + 13 + (am.show ? 0 : 6); c.strokeStyle = 'rgba(20,12,28,.75)'; c.lineWidth = 4; c.strokeText(n, X, ty); c.fillStyle = low ? '#e44830' : '#ecdcb4'; c.fillText(n, X, ty); c.textBaseline = 'alphabetic';
    for (let i = am.out.length; i--;) { const o = am.out[i]; o.a -= dt; if (o.a <= 0) { am.out.splice(i, 1); continue; } o.vy += 620 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.r += dt * 11; round(o.d, o.x, o.y, o.r, Math.min(1, o.a * 2.5)); }
    c.globalAlpha = 1;
  }
  // vie en rouge, armure en bleu : deux lignes, un reflet pâle montre ce qu'on vient de perdre
  const bar = { hp: { v: 0, g: 0, t: 0 }, ar: { v: 0, g: 0, t: 0 } };
  function lines(dt) {
    const L = Math.round(Math.min(340, W * .34)), x = Math.round((W - L) / 2), y = H - 40, rect = (a, b, w, h, k, o = 1) => { c.globalAlpha = o; c.fillStyle = k; c.fillRect(Math.round(a), b, Math.max(0, Math.round(w)), h); };
    const line = (b, v, max, yy, k, hi) => { if (Math.abs(v - b.v) > .6) b.t = 1.6; b.v = v; b.t -= dt; b.g = b.g < v ? v : Math.max(v, b.g - dt * 45); const f = Math.min(1, v / max); rect(x - 1, yy - 1, L + 2, 5, '#140c1c', .55); rect(x, yy, L * Math.min(1, b.g / max), 3, '#ecdcb4', .7); rect(x, yy, L * f, 3, k); rect(x, yy, L * f, 1, hi); if (v > max) rect(x, yy, L * Math.min(1, (v - max) / max), 3, '#ecdcb4', .85); };
    const low = pl.hp < 30 && Math.sin(G.time * 10) > 0; line(bar.hp, pl.hp, 100, y, low ? '#ec8a34' : '#e44830', low ? '#ecdcb4' : '#e44830'); line(bar.ar, pl.armor, 150, y + 9, '#48a0d8', '#a0e4f4');
    c.font = '20px VT323, monospace'; c.textAlign = 'right'; const num = (b, v, yy, k) => { c.globalAlpha = clamp(b.t * 2, 0, 1); c.fillStyle = k; c.fillText(Math.ceil(v), x - 9, yy); }; num(bar.hp, pl.hp, y + 5, '#ec8a34'); c.textAlign = 'left'; c.globalAlpha = clamp(bar.ar.t * 2, 0, 1); c.fillStyle = '#a0e4f4'; c.fillText(Math.ceil(pl.armor), x + L + 9, y + 14);
    if (pl.dash < 1.99) for (const i of [0, 1]) rect(W / 2 - 22 + i * 23, y + 19, 21 * clamp(pl.dash - i, 0, 1), 2, '#ecdcb4', .8);
    for (let i = 0; i < pl.saw; i++) { const X = x + L + 48 + i * 34; rect(X, y, 9, 11, '#c85a24'); rect(X, y, 9, 3, '#ec8a34'); rect(X + 9, y + 3, 17, 5, '#c4ad88'); for (let k = 0; k < 5; k++) { rect(X + 10 + k * 3.4, y + 1, 2, 2, '#ecdcb4'); rect(X + 10 + k * 3.4, y + 8, 2, 2, '#9c8470'); } }
    if (pl.quad > 0) rect(W / 2 - L / 2 * pl.quad / 20, y - 9, L * pl.quad / 20, 3, '#b89cf0');
    c.globalAlpha = 1;
  }
  function cross() { const x = W / 2, y = H / 2, s = opt.csize, k = opt.cross; if (k === 'none') return; c.lineWidth = 2; const col = opt.ccol; const path = () => { c.beginPath(); if (k === 'dot') c.arc(x, y, Math.max(1.5, s / 4), 0, 7); if (k === 'circle') { c.arc(x, y, s, 0, 7); c.moveTo(x + 1, y); c.arc(x, y, 1, 0, 7); } if (k === 'cross') { c.moveTo(x - s, y); c.lineTo(x + s, y); c.moveTo(x, y - s); c.lineTo(x, y + s); } if (k === 'gap') { const g = s * .45; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x + a * g, y + b * g); c.lineTo(x + a * (s + g), y + b * (s + g)); } } }; c.strokeStyle = 'rgba(20,12,28,.7)'; c.lineWidth = 4; path(); c.stroke(); c.strokeStyle = c.fillStyle = col; c.lineWidth = 2; path(); if (k === 'dot') c.fill(); else c.stroke(); }
  function draw(dt) {
    c.clearRect(0, 0, W, H); if (G.state !== 'play') { return; }
    if (pl.alive) { cross(); ammo(dt); lines(dt); }
    if (hitT > 0) { hitT -= dt; const s = hitK ? 13 : 9, g = hitK ? 6 : 5; c.strokeStyle = hitK ? '#e44830' : '#ecdcb4'; c.lineWidth = hitK ? 3 : 2; c.beginPath(); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { c.moveTo(W / 2 + a * g, H / 2 + b * g); c.lineTo(W / 2 + a * s, H / 2 + b * s); } c.stroke(); }
    c.textAlign = 'center'; c.lineJoin = 'round';
    for (let i = nums.length; i--;) { const n = nums[i]; n.a -= dt; if (n.a <= 0) { nums.splice(i, 1); continue; } const q = proj(n.p); if (q.back) continue; const big = n.v > 90; c.font = (big ? 26 : 19) + 'px VT323, monospace'; c.globalAlpha = Math.min(1, n.a * 2); const y = q.y - 18 - (.9 - n.a) * 40; c.strokeStyle = '#140c1c'; c.lineWidth = 4; c.strokeText(Math.round(n.v), q.x + n.dx, y); c.fillStyle = big ? '#fcbc54' : '#ecdcb4'; c.fillText(Math.round(n.v), q.x + n.dx, y); } c.globalAlpha = 1;
    for (let i = dirs.length; i--;) { const d = dirs[i]; d.a -= dt; if (d.a <= 0) { dirs.splice(i, 1); continue; } const a = Math.atan2(d.p.x - pl.pos.x, d.p.z - pl.pos.z) - pl.yaw + Math.PI; c.save(); c.translate(W / 2, H / 2); c.rotate(-a); c.globalAlpha = Math.min(1, d.a) * .85; c.strokeStyle = '#e44830'; c.lineWidth = 7; c.beginPath(); c.arc(0, 0, Math.min(W, H) * .17, -Math.PI / 2 - .3, -Math.PI / 2 + .3); c.stroke(); c.restore(); }
    // derniers ennemis : une flèche indique où ils se cachent
    const left = G.mobs.filter(m => !m.dead); const marks = G.mode === 'race' ? (G.mark ? [{ pos: { x: G.mark[0], y: G.mark[1], z: G.mark[2] }, h: 1.6 }] : []) : G.mode === 'waves' && left.length <= 3 && !G.pend.length ? left : []; for (const m of marks) { _p.set(m.pos.x, m.pos.y + m.h + .5, m.pos.z); const v = _p.clone().applyMatrix4(cam.matrixWorldInverse), q = proj(_p.clone()); let x = q.x, y = q.y; if (v.z > 0 || !q.on) { const a = Math.atan2(-v.y, v.x), r = Math.min(W, H) * .4; x = W / 2 + Math.cos(a) * r; y = H / 2 + Math.sin(a) * r; c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = '#ec8a34'; c.beginPath(); c.moveTo(12, 0); c.lineTo(-7, -8); c.lineTo(-7, 8); c.fill(); c.restore(); } else { c.fillStyle = '#ec8a34'; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 7, y - 11); c.lineTo(x + 7, y - 11); c.fill(); } }
    for (const m of left) if (m.rec) { const q = proj(_v.set(m.pos.x, m.pos.y + m.h + .35, m.pos.z)), d = m.pos.distanceTo(cam.position); if (!q.on || d > 34 || !World.see(cam.position, _v)) continue; c.font = '20px VT323, monospace'; c.strokeStyle = 'rgba(20,12,28,.8)'; c.lineWidth = 4; c.strokeText(m.rec.name, q.x, q.y); c.fillStyle = hexc(m.rec.col); c.fillText(m.rec.name, q.x, q.y); }
    // tronçonneuse : la cible à portée est cerclée
    if (pl.saw > 0 && pl.alive && !pl.sawM) { sawS -= dt; if (sawS < 0) { sawS = .08; sawT = sawTarget(); } if (sawT && !sawT.dead) { const q = proj(_v.set(sawT.pos.x, sawT.pos.y + sawT.h * .55, sawT.pos.z)); if (q.on) { const s = 22 + Math.sin(G.time * 9) * 3; c.strokeStyle = '#ec8a34'; c.lineWidth = 3; c.beginPath(); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { c.moveTo(q.x + a * s, q.y + b * (s - 9)); c.lineTo(q.x + a * s, q.y + b * s); c.lineTo(q.x + a * (s - 9), q.y + b * s); } c.stroke(); c.font = '24px VT323, monospace'; c.fillStyle = '#fcbc54'; c.fillText(label(bind.saw), q.x, q.y + s + 20); } } }
    let my = H * .27; for (let i = medals.length; i--;) { const m = medals[i]; m.a -= dt; if (m.a <= 0) { medals.splice(i, 1); continue; } c.font = '30px "Jacquard 24", serif'; c.globalAlpha = Math.min(1, m.a * 1.6); c.strokeStyle = '#140c1c'; c.lineWidth = 6; c.strokeText(m.t, W / 2, my); c.fillStyle = '#fcbc54'; c.fillText(m.t, W / 2, my); my -= 36; } c.globalAlpha = 1;
    // le reste n'apparaît que lorsqu'il sert
    const wv = G.mode === 'waves', brk = wv && G.brk > 0 && pl.alive; set('wave', brk ? tr('Vague {0} dans {1}', G.wave + 1, Math.ceil(G.brk)) : wv ? '' : G.top || ''); set('left', brk ? tr('{0} pour la lancer', label(bind.go)) : wv ? '' : G.sub || '');
    const bd = !wv && G.mode !== 'race' && (input.board || DM.end > 0); $('board').hidden = !bd; $('ov').style.opacity = bd ? 0 : 1; if (bd) board();
    const sp = Math.hypot(pl.vel.x, pl.vel.z) * 32; set('spd', opt.speed ? Math.round(sp / 5) * 5 + ' u/s' : ''); $('spd').style.color = sp > 560 ? '#ec8a34' : sp > 380 ? '#ecdcb4' : '';
    const sig = pl.w + ':' + Object.keys(pl.has).length; if (armS !== sig) { armS = sig; armT = 1.5; } armT -= dt; $('arms').style.opacity = clamp(armT * 3, 0, 1);
    for (let i = 1; i < 8; i++) { const e = arms[i], v = (pl.has[i] ? 1 : 0) + (pl.w === i ? 2 : 0) + (pl.has[i] && pl.ammo[WEAPONS[i].ammo] < WEAPONS[i].use ? 4 : 0); if (e.v !== v) { e.v = v; e.className = (v & 1 ? 'has ' : '') + (v & 2 ? 'on ' : '') + (v & 4 ? 'dry' : ''); } }
    const b = G.mobs.find(m => m.type === 'boss' && !m.dead); $('boss').hidden = !b; if (b) $('bossb').style.width = b.hp / b.max * 100 + '%';
  }
  function board() { const sig = JSON.stringify(DM.sorted().map(r => [r.name, r.f, r.d])); if (last.board === sig) return; last.board = sig; $('board').replaceChildren(...DM.sorted().map(r => { const e = document.createElement('div'), n = document.createElement('span'), f = document.createElement('b'), d = document.createElement('small'); n.textContent = r.name; n.style.color = hexc(r.col); f.textContent = r.f; d.textContent = r.d + (r.d > 1 ? ' morts' : ' mort'); e.append(n, f, d); if (r === DM.me) e.className = 'me'; return e; })); }
  function feed(a, b) { const e = document.createElement('div'), A = document.createElement('span'), B = document.createElement('span'); if (a) { A.textContent = a.name; A.style.color = hexc(a.col); } B.textContent = b.name; B.style.color = hexc(b.col); e.append(A, a ? tr(' a eu ') : '', B, a ? '' : tr(' est tombé')); $('feed').append(e); while ($('feed').children.length > 4) $('feed').firstChild.remove(); setTimeout(() => e.remove(), 4500); }
  let armT = 0, armS = ''; const arms = {}; for (let i = 1; i < 8; i++) { const e = document.createElement('li'); e.innerHTML = '<b></b><span></span>'; e.lastChild.textContent = WEAPONS[i].s; $('arms').append(e); arms[i] = e; }
  function keys() { for (let i = 1; i < 8; i++) arms[i].firstChild.textContent = label(bind['w' + i]); Menu.binds?.(); Menu.help?.(); }
  let fT; const flash = () => { $('fl').style.opacity = .1; clearTimeout(fT); fT = setTimeout(() => $('fl').style.opacity = 0, 60); };
  const clear = () => { nums = []; dirs = []; medals = []; };
  return { feed, size, draw, toast, medal, hit, kill, dir, keys, flash, set, clear };
})();

// ---------- rendu ----------
const scene = G.scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(75, 1, .06, 260); cam.rotation.order = 'YXZ'; scene.add(cam);
let renderer, guns = {}, view = { sx: 0, sy: 0, bob: 0, land: 0, roll: 0 };
function resize() { const w = innerWidth, h = innerHeight, full = opt.res === 'full'; let rh = full ? h * Math.min(devicePixelRatio || 1, 1.5) : Math.min(+opt.res, h); const rw = rh * w / h; const pw = Math.max(1, Math.round(rw)), ph = Math.max(1, Math.round(rh)); renderer.setSize(pw, ph, false); Post.size(pw, ph); cam.aspect = w / h; FX.pts.material.uniforms.uH.value = rh * .75; UI.size(); }
const setFov = f => { cam.fov = 2 * Math.atan(Math.tan(f * Math.PI / 360) / Math.max(innerWidth / innerHeight, 1)) * 180 / Math.PI; cam.updateProjectionMatrix(); };
function initScene() {
  renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance' }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = false; Post.init();
  const sky = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2, 12, 12, 12), Mat.sky()); { const p = sky.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const v = new V3().fromBufferAttribute(p, i).setLength(50); p.setXYZ(i, v.x, v.y, v.z); } } sky.frustumCulled = false; sky.renderOrder = 5; scene.add(sky);
  FX.init(scene);
  for (const k in GUN) { const m = makeModel('gun' + k, { b: [0, 0, 0, GUN[k]] }); m.group.traverse(o => o.layers.set(1)); m.mat.uniforms.uGr.value = 64; m.group.scale.setScalar(.72); m.group.visible = false; cam.add(m.group); guns[k] = m; }
}
function decorate(M) { // ce qui bouge ou brille dans la map, ajouté à son premier chargement
  scene.add(M.scene); const h = World.haz, big = h.kind === 'void', w = big ? 300 : h.x1 - h.x0, d = big ? 300 : h.z1 - h.z0;
  M.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate((h.x0 + h.x1) / 2, h.y, (h.z0 + h.z1) / 2), big ? Mat.lava([.08, .05, .16], [.2, .13, .34], [.32, .22, .5]) : Mat.lava()));
  if (M.tele) { const t = M.tele; M.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.1).translate(t.x, t.y + 1.55, t.z + .8), Mat.portal())); M.scene.add(makeModel('frame', { b: [t.x, t.y, t.z + 1, [[.3, 3.4, .5, -1.35, 1.7, 0, RU], [.3, 3.4, .5, 1.35, 1.7, 0, RU], [3, .35, .5, 0, 3.3, 0, RU]]] }).group); }
  for (const p of World.pads) { const m = makeModel('pad', { b: [0, 0, 0, [[2.1, .1, 2.1, 0, .05, 0, IR], [1.6, .06, 1.6, 0, .11, 0, 0xec8a34, 1, 1], [1, .06, 1, 0, .14, 0, 0x4a3020]]] }); m.group.position.set(p.x, p.y, p.z); M.scene.add(m.group); }
  initItems(); M.fresh = false;
}
function setLights() {
  const L = G.lights.map(l => ({ p: l.p, r: l.r, c: l.c, k: l.t / l.T })); for (const s of G.shots) if (s.S.light) { const c = s.S.light; L.push({ p: s.pos, r: s.S.rad ? 7 : 4.5, c: [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255], k: 1 }); }
  if (pl.quad > 0) L.push({ p: eye(), r: 9, c: [.2, .4, 1.2], k: 1 });
  if (L.length > NDL) L.sort((a, b) => a.p.distanceToSquared(cam.position) / (a.r * a.r) - b.p.distanceToSquared(cam.position) / (b.r * b.r));
  for (let i = 0; i < NDL; i++) { const l = L[i], u = Mat.U.uDL.value[i], c = Mat.U.uDC.value[i]; if (l) { u.set(l.p.x, l.p.y, l.p.z, l.r); c.set(l.c[0] * l.k, l.c[1] * l.k, l.c[2] * l.k); } else c.set(0, 0, 0); }
}
const _l = [0, 0, 0]; let glT = 0, gl = new V3(1, 1, 1);
function render(dt) {
  Mat.U.uT.value = G.time; Mat.U.uHi.value = opt.foes ? 1 : 0; G.sky *= Math.exp(-5 * dt); Mat.U.uSky.value = G.sky;
  const play = G.state !== 'menu';
  if (play) cam.clearViewOffset(); else cam.setViewOffset(1000, 1000, (view.dec = (view.dec ?? -300) + ((innerWidth > 1000 && $('setup').hidden ? -300 : 0) - (view.dec ?? -300)) * Math.min(1, dt * 5)), 0, 1000, 1000); // menu : l'arène se cadre à droite, puis au centre quand on choisit
  if (play) {
    pl.stepUp *= Math.exp(-14 * dt); view.land *= Math.exp(-9 * dt); G.shake = Math.max(0, G.shake - dt * 2.2); const s = G.shake * G.shake * opt.shake * .09, dead = !pl.alive;
    cam.position.set(pl.pos.x, pl.pos.y - pl.stepUp - view.land + (dead ? .35 : pl.eyeH), pl.pos.z); const side = (input.right - input.left); view.roll += ((dead ? .9 : (pl.wr ? pl.wr.side * .2 : -side * .018) * opt.bob) - view.roll) * Math.min(1, dt * 8);
    cam.rotation.set(clamp(pl.pitch + pl.kick * .12 + rnd(-s, s), -1.56, 1.56), pl.yaw + rnd(-s, s), view.roll + rnd(-s, s));
  } else { const t = G.time * .07, [r, h, l] = World.map.cam; cam.position.set(Math.sin(t) * r, h + Math.sin(t * 1.7) * h * .27, Math.cos(t) * r); cam.lookAt(0, l, 0); }
  cam.updateMatrixWorld(); setLights(); FX.rainOn = opt.rain; FX.update(G.state === 'pause' && !G.mp ? 0 : dt, cam.position);
  const ear = Snd.ear; ear.x = cam.position.x; ear.y = cam.position.y; ear.z = cam.position.z; ear.rx = Math.cos(cam.rotation.y); ear.rz = -Math.sin(cam.rotation.y);
  setFov(play ? opt.fov + (Math.max(0, pl.dashT) * 40 + (pl.sawM ? 12 : 0)) * (opt.bob ? 1 : 0) : 95); cam.layers.set(0); Post.begin(renderer); renderer.clear(); renderer.render(scene, cam);
  const held = pl.sawM || pl.sawEnd > 0 ? 8 : pl.w;
  for (const k in guns) guns[k].group.visible = play && pl.alive && +k === held;
  if (play && pl.alive) {
    const m = guns[held], g = m.group, sp = Math.hypot(pl.vel.x, pl.vel.z), b = opt.bob; if (pl.ground) view.bob += sp * dt * 1.05; view.sx += (clamp(mouse.dx * .0009, -.05, .05) - view.sx) * Math.min(1, dt * 12); view.sy += (clamp(mouse.dy * .0009, -.05, .05) - view.sy) * Math.min(1, dt * 12);
    const a = pl.ground ? Math.min(1, sp / 10) * b : 0, sw = Math.max(0, pl.sw) / .14; g.position.set(.2 + Math.sin(view.bob) * .012 * a - view.sx * b, -.2 + Math.abs(Math.cos(view.bob)) * .012 * a + view.sy * b - sw * .25 - clamp(pl.vel.y * .003, -.03, .03) * b, -.5 + pl.kick * .55); g.rotation.set(pl.kick * .7 - sw * .6, .03, 0);
    const still = pl.ground && sp < .5 ? [0, .5, 1, .5][Math.floor(G.time * 2.6) % 4] * .006 * b : 0, q = clamp(view.land * 1.1 - Math.max(0, pl.vel.y) * .006, -.08, .3) * Math.min(1, b); g.position.y -= still; g.scale.set(.72 * (1 + q * .5), .72 * (1 - q), .72);
    if (held === 8) { const k = pl.sawEnd > 0 ? Math.sin(pl.sawEnd / .45 * 3.14) : 0; g.scale.setScalar(.62); g.position.set(.17 - k * .1 + rnd(-.006, .006), -.25 + rnd(-.006, .006), -.42 - k * .12); g.rotation.set(.42 - k * .3, .42, .12 + k * .5); }
    if (pl.slide) g.rotation.z += .35;
    if (pl.w === 3 && mouse.fire) g.rotation.z = Math.sin(G.time * 60) * .012;
    glT -= dt; if (glT < 0) { glT = .1; World.lightAt(cam.position.x, cam.position.y, cam.position.z, undefined, 0, 0, _l); } gl.lerp(new V3(Math.max(.4, _l[0]), Math.max(.4, _l[1]), Math.max(.4, _l[2])), Math.min(1, dt * 10)); m.mat.uniforms.uL.value.copy(gl); m.mat.uniforms.uTint.value.set(0, 0, pl.quad > 0 ? .25 : 0);
    renderer.getContext().depthRange(0, .02); cam.layers.set(1); cam.fov = 58; cam.updateProjectionMatrix(); renderer.render(scene, cam); renderer.getContext().depthRange(0, 1); cam.layers.set(0); setFov(opt.fov); // le HUD projette avec la vraie focale
  }
  Post.u.uHurt.value = play ? clamp(pl.hurtT * .9 + (pl.hp < 30 ? .3 + Math.sin(G.time * 6) * .1 : 0), 0, 1) : 0; Post.u.uRage.value = play && pl.quad > 0 ? (pl.quad < 3 ? .5 + Math.sin(G.time * 14) * .5 : 1) : 0; Post.end(renderer);
  mouse.dx = mouse.dy = 0;
}

// ---------- entrées ----------
const input = { fwd: 0, back: 0, left: 0, right: 0, jump: 0, slide: 0, board: 0 }, mouse = { dx: 0, dy: 0, fire: false }; let jumpBuf = 0, noLock = false, padOn = false, altBack = 0;
function look(dx, dy, k = .00038 * opt.sens) { if (G.state !== 'play' || !pl.alive) return; pl.yaw -= dx * k; pl.pitch = clamp(pl.pitch - dy * k * (opt.invert ? -1 : 1), -1.55, 1.55); mouse.dx += dx; mouse.dy += dy; }
function act(code, down, e) {
  for (const k in bind) { if (bind[k] !== code) continue; e?.preventDefault?.();
    if (k in input) { input[k] = down ? 1 : 0; if (k === 'jump' && down) jumpBuf = .14; } if (k === 'fire') mouse.fire = down;
    if (!down) { if (k === 'alt' && altBack) { swap(altBack); altBack = 0; } continue; }
    if (k === 'dash') dash(); if (k === 'saw') sawGo(); if (k === 'slide') slam(); if (k === 'last') swap(pl.lastW); if (k === 'go') Game.skip(); if (k === 'track') { Menu.mute(false); Snd.next(); } if (k === 'mute') { Menu.mute(!opt.mute); UI.toast(opt.mute ? tr('Musique coupée') : tr('Musique remise')); } if (/^w\d$/.test(k)) swap(+k[1]);
    if (k === 'alt' && pl.has[7] && pl.w !== 7) { altBack = pl.w; swap(7); }
    if (k === 'restart') { if (G.mode === 'race') Game.play('race'); else if (G.mode === 'waves' && !pl.alive) Game.retry(); } }
}
addEventListener('keydown', e => { if (Menu.capture(e.code)) return e.preventDefault(); if (G.state !== 'play') return; if (e.code === 'Escape') return Game.pause(); if (e.code === 'Tab') e.preventDefault(); if (!e.repeat) act(e.code, true, e); else if (Object.values(bind).includes(e.code)) e.preventDefault(); });
addEventListener('keyup', e => act(e.code, false));
addEventListener('mousedown', e => { if (Menu.capture('Mouse' + e.button)) return e.preventDefault(); if (G.state === 'play') act('Mouse' + e.button, true, e); });
addEventListener('mouseup', e => act('Mouse' + e.button, false));
addEventListener('contextmenu', e => { if (G.state === 'play') e.preventDefault(); });
addEventListener('mousemove', e => { if (document.pointerLockElement || noLock) { if (Math.abs(e.movementX) < 600 && Math.abs(e.movementY) < 600) look(e.movementX, e.movementY); } });
let wheelT = 0; addEventListener('wheel', e => { if (G.state !== 'play' || performance.now() - wheelT < 70) return; wheelT = performance.now(); const d = e.deltaY > 0 ? 1 : -1; for (let i = 1, k = pl.w; i < 8; i++) { k = (k - 1 + d + 7) % 7 + 1; if (pl.has[k]) return swap(k); } }, { passive: true });
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) noLock = false; else if (G.state === 'play' && !noLock) Game.pause(); });
addEventListener('blur', () => { for (const k in input) input[k] = 0; mouse.fire = false; if (G.state === 'play') Game.pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') Game.pause(); });
async function lock(again) {
  const el = $('gl'); if (!el.requestPointerLock) { noLock = true; return; }
  try { try { await el.requestPointerLock({ unadjustedMovement: true }); } catch (e) { if (e.name !== 'NotSupportedError') throw e; await el.requestPointerLock(); } }
  catch (e) { if (!again) return setTimeout(() => { if (G.state === 'play' && !document.pointerLockElement) lock(true); }, 1300); if (!padOn && G.state === 'play') { noLock = true; UI.toast(tr('Souris non capturée ici : télécharge le jeu ou passe en plein écran')); } }
}
let padPrev = []; function gamepad(dt) {
  const p = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected && p.mapping === 'standard'); if (!p) { if (padOn) { padOn = false; } return null; }
  const dz = v => Math.abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84, a = p.axes.map(dz), b = p.buttons.map(x => x.pressed), hit = i => b[i] && !padPrev[i]; if (b.some(x => x) || a.some(x => x)) padOn = true;
  if (G.state === 'play') { look(a[2] * Math.abs(a[2]) * 1000 * dt, a[3] * Math.abs(a[3]) * 700 * dt, .0045); if (b[7] !== padPrev[7]) mouse.fire = b[7]; if (b[0] !== padPrev[0]) { input.jump = b[0] ? 1 : 0; if (b[0]) jumpBuf = .14; } if (hit(4)) dash(); if (b[1] !== padPrev[1]) { input.slide = b[1] ? 1 : 0; if (b[1]) slam(); } if (hit(6)) sawGo(); if (hit(3)) swap(pl.lastW); if (hit(5) || hit(14) || hit(15)) { const d = hit(14) ? -1 : 1; for (let i = 1, k = pl.w; i < 8; i++) { k = (k - 1 + d + 7) % 7 + 1; if (pl.has[k]) { swap(k); break; } } } if (hit(12)) Game.skip(); if (hit(9)) Game.pause(); if (hit(2) && !pl.alive && G.mode === 'waves') Game.retry(); }
  else if (hit(9) && G.state === 'pause') Game.resume(); padPrev = b; return a;
}

// ---------- déplacements : accélération façon Quake, contrôle aérien, esquive ----------
let padAxes = null;
function wish() { let x = input.right - input.left, z = input.fwd - input.back; if (padAxes && (padAxes[0] || padAxes[1])) { x = padAxes[0]; z = -padAxes[1]; } const s = Math.sin(pl.yaw), c = Math.cos(pl.yaw), w = new V3(-s * z + c * x, 0, -c * z - s * x), l = w.length(); if (l > 1e-4) w.divideScalar(l); return { w, l: Math.min(1, l), x, z }; }
function accel(w, spd, a, dt) { const add = spd - (pl.vel.x * w.x + pl.vel.z * w.z); if (add <= 0) return; const k = Math.min(a * dt * spd, add); pl.vel.x += w.x * k; pl.vel.z += w.z * k; }
function dash() { if (!pl.alive || pl.dash < 1 || G.state !== 'play' || pl.dashT > 0) return; pl.dash--; let { w, l } = wish(); if (l < .1) w = new V3(-Math.sin(pl.yaw), 0, -Math.cos(pl.yaw)); pl.pre = Math.hypot(pl.vel.x, pl.vel.z); const s = Math.max(24, pl.pre + 6); pl.vel.x = w.x * s; pl.vel.z = w.z * s; pl.vel.y = Math.max(pl.vel.y, 0); pl.dashT = .15; Snd.play('dash', null, .8); }
const TOP = 10.5, _dp = new V3(), HULL = 1.75, LOW = 1;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const sameWall = (a, b) => a && b && a.k === b.k && Math.abs(a.p - b.p) < 1.2; // même face, même plan : une corniche ou un rebord ne fait pas un autre mur
function wallAt(reach, sauf) { for (const [x, z] of SIDES) { const b = World.hitBox(pl.pos.x - x * reach, pl.pos.y + .5, pl.pos.z - z * reach, pl.r - .02, .8), n = b && { x, z, k: x + ',' + z, p: x ? b[x > 0 ? 'x1' : 'x0'] : b[z > 0 ? 'z1' : 'z0'] }; if (n && !sameWall(n, sauf)) return n; } return null; } // normale du mur touché
const roomToStand = () => !World.hitBox(pl.pos.x, pl.pos.y + .002, pl.pos.z, pl.r, HULL);
function slam() { // en l'air : plongeon vers le sol
  if (!pl.alive || G.state !== 'play' || pl.ground || pl.sawM || pl.slamming || World.hitBox(pl.pos.x, pl.pos.y - 1.6, pl.pos.z, pl.r, 1.6)) return; pl.slamming = true; pl.wr = null; pl.dashT = 0; pl.vel.set(pl.vel.x * .25, -34, pl.vel.z * .25); Snd.play('dash', null, .8, .7);
}
function shockwave() { pl.slamming = false; pl.slamAt = G.time; G.shake = Math.max(G.shake, .8); FX.dust(pl.pos, 26, 7); FX.light(pl.pos.clone().setY(pl.pos.y + .5), 8, 0xec8a34, 1.4, .25); Snd.play('boom', null, .5, 1.5); for (const m of [...G.mobs]) { if (m.dead || m.fly) continue; const d = _dp.set(m.pos.x - pl.pos.x, 0, m.pos.z - pl.pos.z), l = d.length(); if (l < 4.5 + m.r && Math.abs(m.pos.y - pl.pos.y) < 1.8) hurtMob(m, 48 * (1 - l / 9), pl, d.normalize().multiplyScalar(5).setY(7).clone(), new V3(m.pos.x, m.pos.y + 1, m.pos.z)); } }
function movePlayer(dt) {
  if (pl.sawM) { sawMove(dt); return; } pl.sawEnd = Math.max(0, pl.sawEnd - dt);
  const { w, l, x, z } = wish(), v = pl.vel; pl.jumpT += dt; jumpBuf -= dt; pl.dash = Math.min(2, pl.dash + dt / 1.5);
  if (pl.dashT > 0) { pl.dashT -= dt; if (pl.dashT <= 0) { const s = Math.hypot(v.x, v.z), t = Math.max(TOP, pl.pre); if (s > t) { v.x *= t / s; v.z *= t / s; } } }
  // glissade : élan au départ, presque pas de friction, et on passe plus bas
  const sp0 = Math.hypot(v.x, v.z); pl.slideCd = (pl.slideCd || 0) - dt;
  if (!pl.slide && input.slide && pl.ground && sp0 > 5 && pl.alive) { pl.slide = true; pl.h = LOW; if (pl.slideCd < 0) { const s = Math.max(sp0, Math.min(sp0 + 5, 16)) / sp0; v.x *= s; v.z *= s; Snd.play('dash', null, .5, .8); } pl.slideCd = .7; }
  if (pl.slide && (!input.slide || sp0 < 4 || !pl.alive || !pl.ground) && roomToStand()) { pl.slide = false; pl.h = HULL; }
  pl.eyeH += ((pl.slide ? .72 : EYE) - pl.eyeH) * Math.min(1, dt * 16);
  // sauts : sol, puis mur, puis double saut
  const held = pl.alive && (opt.bhop ? input.jump || jumpBuf > 0 : jumpBuf > 0);
  if (held && (pl.ground || (pl.air < .1 && !pl.jumped))) { const boost = G.time - (pl.slamAt ?? -9) < .3 ? 3.6 : 0; v.y = Math.max(v.y, 0) * .3 + 8.5 + boost; pl.ground = false; pl.jumped = true; pl.jumpT = 0; jumpBuf = 0; pl.air = 1; Snd.play('jump', null, .35); }
  else if (pl.alive && jumpBuf > 0 && !pl.ground && pl.jumpT > .1) {
    const n = pl.wr && !sameWall(pl.wr, pl.wjK) ? pl.wr : wallAt(.4, pl.wjK), soon = v.y < 0 && World.hitBox(pl.pos.x, pl.pos.y - .5, pl.pos.z, pl.r, .5);
    if (n) { const into = v.x * n.x + v.z * n.z; pl.wjK = n; /* un seul rebond par mur, jusqu'au prochain mur ou au sol */ if (into < 0) { v.x -= n.x * into; v.z -= n.z * into; } v.x += n.x * 7.5 + w.x * 2; v.z += n.z * 7.5 + w.z * 2; v.y = 9.2; pl.wr = null; pl.wrK = n.k; pl.wrT = 0; pl.jumpT = 0; jumpBuf = 0; pl.dj = true; pl.slamming = false; Snd.play('wall', null, .7); FX.dust(_dp.set(pl.pos.x - n.x * .4, pl.pos.y + .4, pl.pos.z - n.z * .4), 8, 2); }
    else if (pl.dj && !soon) { pl.dj = false; v.y = Math.max(v.y * .3, 0) + 8.3; pl.slamming = false; if (l > 0) { const s = Math.max(Math.hypot(v.x, v.z), TOP * .85); v.x += (w.x * s - v.x) * .65; v.z += (w.z * s - v.z) * .65; } pl.jumpT = 0; jumpBuf = 0; Snd.play('djump', null, .6); FX.dust(pl.pos, 9, 2.4); }
  }
  // course murale : mur sur le côté, on avance, on garde de la vitesse
  if (pl.wr || (!pl.ground && pl.alive && z > .1 && pl.air > .1 && !pl.slamming && pl.dashT <= 0 && v.y < 7)) {
    const n = wallAt(.32); let ok = false;
    if (n && z > .1 && pl.alive && !pl.ground && (pl.wr ? pl.wr.k === n.k : pl.wrK !== n.k)) { const fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw), face = Math.abs(fx * n.x + fz * n.z), tx = -n.z, tz = n.x, along = v.x * tx + v.z * tz, dir = Math.sign(fx * tx + fz * tz) || 1;
      if (face < .82 && along * dir > 4 && (pl.wrT = pl.wr ? pl.wrT + dt : 0) < 1.7) { ok = true; if (!pl.wr) { Snd.play('wall', null, .4); pl.dj = true; if (!sameWall(n, pl.wjK)) pl.wjK = null; if (v.y < 2) v.y = Math.max(v.y, 1.5); } const s = Math.min(Math.max(along * dir + 9 * dt, 8), Math.max(14, along * dir)) * dir; v.x = tx * s - n.x * .6; v.z = tz * s - n.z * .6; v.y += GRAV * dt * (v.y > 0 ? .55 : .93 - pl.wrT * .3); pl.wr = { ...n, side: Math.sign(n.x * Math.cos(pl.yaw) - n.z * Math.sin(pl.yaw)) * -1 }; pl.stepD = (pl.stepD || 0) + Math.abs(s) * dt; if (pl.stepD > 2.2) { pl.stepD = 0; Snd.play('land', null, .25, 1.6); FX.dust(_dp.set(pl.pos.x - n.x * .4, pl.pos.y, pl.pos.z - n.z * .4), 3, .9); } } }
    if (!ok && pl.wr) { pl.wrK = pl.wr.k; pl.wr = null; }
  }
  if (pl.ground) { pl.jumped = false; pl.air = 0; pl.dj = true; pl.wrK = pl.wjK = null; pl.wrT = 0; if (pl.dashT <= 0) { const s = Math.hypot(v.x, v.z), d = pl.slide ? 5.5 * dt : Math.max(s, 3) * 6 * dt, k = s > .01 ? Math.max(0, s - d) / s : 0; v.x *= k; v.z *= k; if (pl.slide) accel(w, 4 * l, 6, dt); else accel(w, TOP * l, 12, dt); } }
  else { pl.air += dt; if (!pl.wr && !pl.slamming && pl.dashT <= 0 && l > 0) { const strafe = Math.abs(x) > .3 && Math.abs(z) < .1; if (strafe) accel(w, Math.min(TOP, 1.1), 90, dt); const back = v.x * w.x + v.z * w.z < 0; accel(w, TOP * l * (strafe ? .5 : 1), back ? 3.2 : 2, dt); if (Math.abs(x) < .1 && z > .1) { const s = Math.hypot(v.x, v.z); if (s > .1) { const dot = (v.x * w.x + v.z * w.z) / s; if (dot > 0) { const k = 150 * dot * dot * dt / Math.max(s, 6); let nx = v.x / s + w.x * k, nz = v.z / s + w.z * k; const n = Math.hypot(nx, nz); v.x = nx / n * s; v.z = nz / n * s; } } } } }
  const s = Math.hypot(v.x, v.z); if (s > 34) { v.x *= 34 / s; v.z *= 34 / s; }
  if (pl.ground && s > 3 && !pl.slide) { pl.stepD = (pl.stepD || 0) + s * dt; if (pl.stepD > 2.7) { pl.stepD = 0; FX.dust(_dp.set(pl.pos.x + v.x / s * 1.5, pl.pos.y, pl.pos.z + v.z / s * 1.5), 3, .9); Snd.play('land', null, .13, 1.5); } }
  if (pl.slide && pl.ground && Math.random() < dt * 40) FX.dust(_dp.set(pl.pos.x + v.x * .12, pl.pos.y, pl.pos.z + v.z * .12), 2, 1.5);
  v.y -= GRAV * dt; const was = pl.ground, vy = v.y; World.move(pl, dt); if (!was && pl.ground) { if (pl.slamming) shockwave(); if (vy < -7) { view.land = Math.min(.35, -vy * .014); FX.dust(pl.pos, 9, 2.6); Snd.play('land', null, Math.min(.8, -vy * .035)); } }
  for (const p of World.pads) if (Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) < 1.15 && Math.abs(pl.pos.y - p.y) < .5 && pl.alive) { v.copy(p.v); pl.wrK = pl.wjK = null; pl.ground = false; pl.jumped = true; pl.dj = true; pl.slamming = false; pl.dashT = 0; pl.jumpT = 0; jumpBuf = 0; if (G.time - (p.t || -1) > .3) Snd.play('pad', null, .8); p.t = G.time; }
  const T = World.map.tele; pl.teleT -= dt; if (T && pl.alive && pl.teleT < 0 && Math.abs(pl.pos.x - T.x) < 1.2 && Math.abs(pl.pos.z - T.z - .4) < .5 && Math.abs(pl.pos.y - T.y) < 1) { pl.pos.copy(T.to); pl.yaw = T.yaw; pl.pitch = 0; const sp = Math.max(9, Math.hypot(v.x, v.z)); v.set(-Math.sin(pl.yaw) * sp, 1, -Math.cos(pl.yaw) * sp); pl.teleT = .5; Snd.play('tele'); UI.flash(); for (const m of G.mobs) if (!m.dead && m.type !== 'boss' && m.pos.distanceTo(pl.pos) < 1.6) { UI.medal(tr('Téléfrag')); hurtMob(m, 999, pl); } }
  if (World.hazard(pl.pos, .1)) {
    if (G.mode === 'race') Race.back();
    else if (World.haz.kind === 'void') { if (pl.alive) { pl.safe = 0; pl.armor = 0; pl.sawEnd = 0; hurtPlayer(9999, null, true); } else if (pl.pos.y < World.haz.y - 6) { pl.vel.set(0, 0, 0); pl.pos.y = World.haz.y - 6; } }
    else { pl.lavaT -= dt; v.x *= 1 - 2 * dt; v.z *= 1 - 2 * dt; if (pl.lavaT <= 0) { pl.lavaT = .3; hurtPlayer(12, null); Snd.play('lava'); FX.burst(pl.pos, 10, 4, FX.FIRE); } if (pl.alive && input.jump) v.y = Math.max(v.y, 9.5); }
  } else pl.lavaT = 0;
}

// ---------- vagues ----------
const WAVES = [{ grunt: 6 }, { grunt: 5, dog: 4 }, { grunt: 5, wraith: 4 }, { dog: 8, wraith: 3, grunt: 3 }, { ogre: 3, grunt: 7 }, { ogre: 4, dog: 6, wraith: 5 }, { golem: 1, grunt: 8, dog: 4 }, { ogre: 6, wraith: 7, dog: 5 }, { golem: 3, grunt: 8, wraith: 5 }, { boss: 1, grunt: 3 }];
const NAMES = [tr('La relève'), tr('Les chiens'), tr('Murmures'), tr('La meute'), tr('Chair et chaînes'), tr('Averse'), tr('Le colosse'), tr('Abattoir'), tr('Trois géants'), tr("L'Archonte")];
function queueSpawn(type, t) { G.pend.push({ type, t }); }
let saveT = null;
const Game = {
  // mode : 'waves' (survie), 'dm' (duel de bots), 'race' (course), 'net' (en ligne)
  play(mode, diff = 1) { G.mode = mode; G.diff = diff; G.mp = mode === 'net'; Race.stop(); G.score = G.kills = G.wave = 0; G.t0 = G.time; G.mark = null; G.top = G.sub = ''; G.brk = 0; pl.has = { 1: true }; pl.ammo = { shell: 50, nail: 0, rock: 0, cell: 0 }; pl.w = pl.lastW = 1; pl.quad = 0; pl.saw = 0; pl.hp = 100; pl.armor = 0; this.reset(); resetItems();
    if (mode === 'waves') { G.brk = 5; this.save(); UI.toast(tr('Survis à dix vagues'), true); } if (mode === 'race') Race.start(); if (mode === 'dm' || mode === 'net') { DM.start(); pl.armor = 25; pl.pos.copy(DM.spot(pl)); pl.yaw = Math.atan2(pl.pos.x, pl.pos.z); UI.toast(tr('Premier à {0}', DM.limit), true); }
    this.enter(); Snd.select(Snd.mus.mode, Snd.mus.mode === 'own' ? Snd.ownIdx : { forge: 0, puits: 1, toits: 2 }[World.map.id] || 0); },
  async online() { const b = $('gonet'); b.disabled = true; try { if (await Net.join(World.map.id)) this.play('net'); else throw 0; } catch (e) { UI.set('mtxt', tr('Connexion impossible pour le moment. Réessaie dans un instant.')); } b.disabled = false; },
  setMap(id) { const M = World.load(id); if (M.fresh) decorate(M); this.reset(); for (const it of World.items) it.wait = 0; this.parade(); store.set('map', id); },
  body() { const has = { 1: true }; pl.has = has; pl.ammo = { shell: 50, nail: 0, rock: 0, cell: 0 }; pl.w = pl.lastW = 1; pl.hp = 100; pl.armor = 25; pl.quad = 0; pl.saw = 0; this.stand(); },
  stand() { Object.assign(pl, { alive: true, ground: true, stepUp: 0, dash: 2, dashT: 0, kick: 0, cd: 0, sw: 0, hurtT: 0, slide: false, h: HULL, eyeH: EYE, dj: true, wr: null, wrK: null, wjK: null, slamming: false, sawM: null, sawEnd: 0, lastBy: null, lavaT: 0, pitch: 0 }); pl.vel.set(0, 0, 0); view.roll = 0; altBack = 0; mouse.fire = false; },
  reset() { for (const m of G.mobs) { scene.remove(m.M.group); m.M.mat.dispose(); } for (const s of G.shots) { scene.remove(s.m.group); s.m.mat.dispose(); } for (const d of G.drops) { scene.remove(d.M.group); d.M.mat.dispose(); } while (G.gibs.length) dropGib(0); G.mobs = []; G.shots = []; G.drops = []; G.pend = []; G.combo = G.comboT = 0; G.winT = 0; FX.clear(); UI.clear(); const [x, y, z, a] = World.map.start; this.stand(); pl.pos.set(x, y + .002, z); pl.yaw = a; pl.safe = 0; $('dead').hidden = true; $('feed').replaceChildren(); },
  enter() { G.state = 'play'; Menu.hide(); $('hud').hidden = false; Snd.muffle(false); Snd.pauseAll(false); lock(); },
  save() { saveT = { has: { ...pl.has }, ammo: { ...pl.ammo }, hp: Math.max(pl.hp, 75), armor: pl.armor, w: pl.w, saw: pl.saw, score: G.score, wave: G.wave, kills: G.kills }; },
  retry() { const s = saveT; this.reset(); Object.assign(pl, { has: { ...s.has }, ammo: { ...s.ammo }, hp: s.hp, armor: s.armor, w: s.w, saw: s.saw, quad: 0 }); pl.ammo.shell = Math.max(30, pl.ammo.shell); G.score = s.score; G.wave = s.wave; G.kills = s.kills; G.brk = 3; resetItems(); this.enter(); },
  skip() { if (G.mode === 'waves' && G.state === 'play' && pl.alive && G.brk > 0) G.brk = .01; },
  wave() {
    this.save(); G.wave++; const n = G.wave; let L = WAVES[n - 1]; if (!L) { const k = n - 10; L = { grunt: 5 + k, dog: 3 + k, wraith: 3 + k, ogre: 2 + (k >> 1), golem: 1 + (k >> 1) }; if (k % 5 === 0) L.boss = 1; }
    const all = []; for (const t in L) { const c = t === 'boss' ? 1 : Math.max(1, Math.round(L[t] * DIFF[G.diff].count)); for (let i = 0; i < c; i++) all.push(t); } all.sort(() => Math.random() - .5); all.sort((a, b) => (b === 'boss') - (a === 'boss')); all.forEach((t, i) => queueSpawn(t, .3 + i * .55));
    UI.toast(tr('Vague {0} : {1}', n, NAMES[n - 1] || tr('Sans fin')), true); Snd.play('horn', null, .8); if (L.boss) { G.sky = 1; Snd.play('thunder', null, 1); } if (n === 4 || n === 8) Snd.mus.mode === 'game' && Snd.next(); if (n === 10 && Snd.mus.mode === 'game') Snd.select('game', 1); },
  over() { mouse.fire = false; if (G.mode !== 'waves') return DM.died(); Snd.muffle(true); this.best(); setTimeout(() => { if (!pl.alive && G.state === 'play') { UI.set('dtit', tr('Rouillé')); UI.set('dtxt', tr('Vague {0} · {1} victimes · {2} points', G.wave, G.kills, G.score.toLocaleString(LOCALE))); UI.set('dkey', tr('{0} : reprendre au début de la vague', padOn ? 'X' : label(bind.restart))); $('dead').hidden = false; } }, 900); },
  bestKey: (id = World.map.id) => id === 'forge' ? 'best' : 'best.' + id,
  best() { if (G.mode !== 'waves') return; const b = store.get(this.bestKey(), {}); if (G.score > (b[G.diff]?.s || 0)) { b[G.diff] = { s: G.score, w: G.wave }; store.set(this.bestKey(), b); } },
  pause() { if (G.state !== 'play') return; G.state = 'pause'; Snd.muffle(true); for (const k in input) input[k] = 0; mouse.fire = false; if (document.pointerLockElement) document.exitPointerLock(); UI.set('ptxt', G.mode === 'waves' ? tr('Vague {0}, {1} points', G.wave, G.score.toLocaleString(LOCALE)) : G.mp ? tr('La partie en ligne continue pendant la pause.') : [G.top, G.sub].filter(Boolean).join(', ')); $('pre').textContent = G.mode === 'waves' ? tr('Recommencer la vague') : tr('Recommencer'); $('pre').hidden = G.mp; Menu.show('pause'); },
  resume() { Snd.init(); $('dead').hidden = pl.alive; this.enter(); },
  win() { this.best(); this.save(); G.state = 'pause'; if (document.pointerLockElement) document.exitPointerLock(); const t = Math.round(G.time - G.t0); UI.set('wtxt', tr('{0} points, {1} victimes, {2} min {3} s en {4}.', G.score.toLocaleString(LOCALE), G.kills, Math.floor(t / 60), String(t % 60).padStart(2, '0'), DIFF[G.diff].n)); UI.set('wtit', tr("L'Archonte est tombé")); $('wgo').textContent = tr('Continuer sans fin'); Menu.show('win'); },
  finish(title, txt) { G.state = 'pause'; if (document.pointerLockElement) document.exitPointerLock(); mouse.fire = false; UI.set('wtit', title); UI.set('wtxt', txt); $('wgo').textContent = tr('Rejouer'); Menu.show('win'); },
  quit() { if (document.pointerLockElement) document.exitPointerLock(); if (G.mp) Net.leave(); Race.stop(); this.best(); this.reset(); G.state = 'menu'; $('hud').hidden = true; $('dead').hidden = true; for (const it of World.items) it.wait = 0; this.parade(); Snd.muffle(false); Menu.show('main'); },
parade() { const t = ['grunt', 'ogre', 'dog', 'golem', 'wraith', 'grunt', 'ogre']; World.spawns.slice(0, 14).filter((_, i) => i % 2 === 0).forEach((s, i) => { const m = spawnMob(t[i], s); m.yaw = Math.atan2(-s.x, -s.z); World.lightAt(s.x, s.y + 1, s.z, undefined, 0, 0, m.L); }); FX.clear(); }, // figurants du menu
  step(dt) {
    G.time += dt; if (G.state === 'menu') { for (const m of G.mobs) { m.tele -= dt; pose(m, dt); } return updateItems(dt); }
    movePlayer(dt); if (pl.alive) { pl.cd -= dt; pl.sw -= dt; if (mouse.fire && pl.cd <= 0 && pl.sw <= 0 && !pl.sawM && pl.sawEnd <= 0) fire(); if (pl.quad > 0) { pl.quad -= dt; } if (pl.hp > 100) pl.hp = Math.max(100, pl.hp - dt * 1.5); }
    pl.kick *= Math.exp(-13 * dt); pl.hurtT = Math.max(0, pl.hurtT - dt * 2); G.comboT -= dt; if (G.comboT <= 0) G.combo = 0;
    this.ft = (this.ft || 0) - dt; if (this.ft < 0) { this.ft = .2; if (pl.ground || pl.air > .8) World.flow(pl.pos); }
    updateMobs(dt); updateShots(dt); updateGibs(dt); updateDrops(dt); updateItems(dt);
    if (G.mode === 'race') Race.step(dt); else if (G.mode !== 'waves') DM.step(dt);
    for (let i = G.pend.length; i--;) { const p = G.pend[i]; if ((p.t -= dt) > 0 || (alive() >= 14 && p.type !== 'boss')) continue; G.pend.splice(i, 1); if (p.type === 'boss') { spawnMob('boss', new V3(0, World.map.bossY - 4, -4)); Snd.play('roar', null, 1, .6); continue; } const free = World.spawns.filter(s => !G.mobs.some(m => !m.dead && m.pos.distanceTo(s) < 2)).map(s => ({ s, d: s.distanceTo(pl.pos) + Math.abs(s.y - pl.pos.y) })).filter(o => o.d > 11).sort((a, b) => a.d - b.d); const o = free.length ? free[Math.random() * Math.min(9, free.length) | 0] : null; if (o) spawnMob(p.type, o.s.clone().setY(o.s.y + .05)); else { p.t = .5; G.pend.push(p); } }
    if (G.mode !== 'waves') {} else if (G.brk > 0) { if (pl.alive && (G.brk -= dt) <= 0) this.wave(); } else if (pl.alive && !alive() && !G.pend.length) { G.brk = 12; G.score += G.wave * 250; pl.hp = Math.min(Math.max(pl.hp, 100), pl.hp + 25); if (G.wave === 10) { G.winT = 2.5; } UI.toast(tr('Vague {0} nettoyée', G.wave), true); }
    if (G.winT > 0 && (G.winT -= dt) <= 0 && pl.alive) this.win();
    Snd.intensity(G.mode === 'waves' && (G.brk > 0 || !pl.alive) ? 0 : 1); this.th = (this.th ?? 9) - dt; if (this.th < 0) { this.th = rnd(14, 34); if (opt.rain) { G.sky = rnd(.4, .9); setTimeout(() => Snd.play('thunder', null, .45), rnd(300, 1300)); } }
  },
};

// ---------- menus ----------
const Menu = (() => {
  let cap = null, tab = 'Jeu', back = 'main';
  const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
  const show = id => { document.body.classList.add('menu'); for (const s of document.querySelectorAll('.scr')) s.hidden = s.id !== id; if (id === 'main' || id === 'setup') main(); if (id === 'pause') { Net.steam.amis = null; Net.steam.invite = ''; invites(); } };
  const hide = () => { document.body.classList.remove('menu'); for (const s of document.querySelectorAll('.scr')) s.hidden = true; document.activeElement?.blur?.(); };
  const MODES = { waves: [tr('Survie'), tr('Dix vagues, puis un boss.')], dm: [tr('Duel'), tr('Cinq bots, premier à 15 frags.')], race: [tr('Course'), tr('Balises contre la montre : double saut, murs, glissade.')] };
  let mode = store.get('mode', 'waves'), diff = store.get('diff', 1), net = false, pas = 0, carte = null, tc; if (!MODES[mode]) mode = 'waves'; if (!DIFF[diff]) diff = 1;
  { // fondu tramé du menu : quatre paliers mélangés en damier, comme le reste de l'image
    const c = el('canvas', { width: 160, height: 4 }), x = c.getContext('2d'), B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let i = 0; i < 640; i++) { const X = i % 160, Y = i / 160 | 0; x.globalAlpha = Math.floor((1 - X / 160) * 4 + (B[Y * 4 + X % 4] + .5) / 16) / 4 * .863; x.fillStyle = PAL[0]; x.fillRect(X, Y, 1, 1); }
    const pose = n => document.documentElement.style.setProperty(n, `url(${c.toDataURL()})`), im = el('canvas', { width: 160, height: 4 }); im.getContext('2d').drawImage(c, 0, 0); pose('--fondu');
    x.globalAlpha = 1; x.clearRect(0, 0, 160, 4); x.scale(-1, 1); x.drawImage(im, -160, 0); pose('--fondu2');
  }
  const cols = id => $(id).replaceChildren(...COLS.map((c, i) => { const b = el('button', { type: 'button', ariaLabel: tr('Couleur ') + (i + 1), onclick: () => { Net.setColor(i); main(); } }); b.style.background = hexc(c); b.setAttribute('aria-pressed', i === Net.color()); return b; }));
  let tList = 0;
  function steam(id) { // jouer en ligne par Steam
    const S = Net.steam; $('sok').hidden = !S.pret; $('sko').hidden = S.pret; cols('scols');
    UI.set('stxt', S.encours ? tr('Connexion à la partie…') : tr(S.texte || '') || (Net.wait ? tr('Connexion à Steam…') : ''));
    if (S.pret) { $('parties').replaceChildren(...S.parties.filter(p => Object.hasOwn(MAPS, p.carte)).map(p => { const b = el('button', { type: 'button', onclick: () => rejoindre('rejoindre', { id: p.id }) }), n = el('span', { textContent: p.hote }), i = el('small', { textContent: tr('{0}, {1} sur 8', MAPS[p.carte].name, p.n) + (p.ami ? tr(', ami') : '') }); b.append(n, i); return b; })); $('pvide').hidden = S.parties.length > 0; if (performance.now() - tList > 5000) { tList = performance.now(); S.lister(); } }
    for (const b of $('sok').querySelectorAll('button')) b.disabled = !!S.encours;
  }
  function rejoindre(c, o) { const S = Net.steam; S.encours = true; S.texte = ''; Snd.init(); apply(); S.dire(c, o); setTimeout(() => { if (S.encours) { S.encours = false; S.texte = tr('Steam ne répond pas. Réessaie.'); main(); } }, 20000); main(); }
  function invites() { // menu pause d'une partie Steam
    const S = Net.steam, on = S.la && G.mp; $('psteam').hidden = !on; if (!on) return; $('pcode').hidden = !S.code; $('pcodev').textContent = S.code;
    $('pamis').replaceChildren(...(S.amis || []).map(a => { const b = el('button', { type: 'button', textContent: S.invite === a.id ? a.nom + tr(', invité') : a.nom, onclick: () => S.dire('inviter', { id: a.id }) }); return b; })); $('pinv').hidden = !!S.amis; $('pnul').hidden = !S.amis || S.amis.length > 0;
  }
  const pick = (id, L, f) => $(id).replaceChildren(...L.map(([v, n, t]) => { const b = el('button', { type: 'button', onclick: () => f(v) }, ...(t ? [el('strong', { textContent: n }), el('small')] : [n])); b.dataset.v = v; return b; })), mark = (id, v) => { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === String(v)); };
  // le choix au centre, ses voisins sur les côtés : le mode (pas 0), puis la carte (pas 1, ou en ligne)
  const cartes = () => net || pas === 1, ici = () => carte || World.map.id, liste = () => cartes() ? Object.keys(MAPS) : Object.keys(MODES), voisin = d => { const L = liste(); return L[(L.indexOf(cartes() ? ici() : mode) + d + L.length) % L.length]; };
  const charge = () => { clearTimeout(tc); const k = carte; carte = null; if (k && k !== World.map.id && G.state === 'menu') Game.setMap(k); }; // le décor change derrière le menu
  const tourne = d => { const k = voisin(d); if (cartes()) { carte = k; clearTimeout(tc); tc = setTimeout(charge, 40); } else store.set('mode', mode = k); main(); };
  const retour = () => { if (net || !pas) return title(); pas = 0; main(); $('mgo').focus(); };
  pick('diffs', DIFF.map((d, i) => [i, d.n, true]), i => { store.set('diff', diff = i); main(); });
  function main() { // les deux écrans du menu : le titre, puis la partie (seul ou en ligne)
    if (!$('pause').hidden) invites(); $('hquit').hidden = !Net.steam.la; if ($('setup').hidden) return; const id = ici(), S = Net.steam.la, race = mode === 'race', map = cartes(), nom = k => map ? MAPS[k].name : MODES[k][0];
    mark('diffs', diff); $('diffs').hidden = net || !pas || race; $('stit').textContent = net ? tr('En ligne') : pas ? tr('{0} : choisis ta carte', MODES[mode][0]) : tr('Choisis ton mode'); $('mgo').hidden = net; $('mgo').textContent = pas ? tr('Lancer') : tr('Choisir');
    $('cnom').textContent = nom(map ? id : mode); for (const [b, d, t] of [['cprev', -1, map ? tr('Carte précédente') : tr('Mode précédent')], ['cnext', 1, map ? tr('Carte suivante') : tr('Mode suivant')]]) { $(b).querySelector('span').textContent = nom(voisin(d)); $(b).ariaLabel = t + ', ' + nom(voisin(d)); }
    $('cpts').replaceChildren(...liste().map(k => el('i', { className: k === (map ? id : mode) ? 'on' : '' })));
    $('netbox').hidden = !net || S; $('steambox').hidden = !net || !S;
    const b = store.get(Game.bestKey(id), {}), r = race && store.get('race.' + id, 0); UI.set('mtxt', (map ? MAPS[id].txt : MODES[mode][1]) + (net ? ' ' + tr('Match à mort avec tes collègues, premier à 20 frags.') : '') + (!net && pas && r ? ' ' + tr('Record ') + Race.fmt(r) + '.' : ''));
    [...$('diffs').children].forEach((e, i) => { e.querySelector('small').textContent = mode === 'waves' && b[i] ? tr('Record {0}, vague {1}', b[i].s.toLocaleString(LOCALE), b[i].w) : [tr('Pour découvrir'), tr('Comme prévu'), tr('Bon courage')][i]; });
    if (net && S) return steam(id);
    if (net) { const n = Net.counts[id] || 0, on = !!Net.kind; $('gonet').disabled = !on; $('gonet').querySelector('small').textContent = on ? n ? n + (n > 1 ? tr(' joueurs sur cette map') : tr(' joueur sur cette map')) : tr("Personne pour l'instant") : Net.wait ? tr('Connexion…') : tr('Hors ligne'); $('nethelp').textContent = on ? tr('Donnez-vous rendez-vous sur la même map.') : Net.refus ? tr("Il manque le code d'accès : ouvre l'adresse complète affichée par serveur.js.") : tr('Pour jouer à plusieurs : ouvrez tous la page partagée sur claude.ai, ou lancez serveur.js sur un PC du réseau.'); if (document.activeElement !== $('nick')) $('nick').value = Net.name(); cols('cols'); }
  }
  function apply() { store.set('opt', opt); Snd.volumes({ master: opt.vMaster, sfx: opt.vSfx, music: opt.vMusic }); document.body.classList.toggle('crt', opt.crt); $('fps').hidden = !opt.fps; if (renderer) resize(); }
  const fmt = (o, v) => o[5] === 1 && o[4] === 0 && o[6] === .05 ? Math.round(v * 100) + ' %' : (+v).toLocaleString(LOCALE, { maximumFractionDigits: 2 });
  function settings() {
    const tabs = $('tabs'), p = $('panel'); tabs.replaceChildren(...[...Object.keys(OPT), tr('Touches'), tr('Musique')].map(n => { const b = el('button', { type: 'button', textContent: tr(n), onclick: () => { tab = n; settings(); } }); b.setAttribute('aria-pressed', n === tab); return b; })); p.replaceChildren();
    if (OPT[tab]) for (const o of OPT[tab]) { const [k, name, type] = o, id = 'o-' + k; let i; const out = el('output'); if (type === 'c') { i = el('input', { type: 'checkbox', id, checked: opt[k], onchange: () => { opt[k] = i.checked; apply(); } }); } if (type === 'r') { out.textContent = fmt(o, opt[k]); i = el('input', { type: 'range', id, min: o[4], max: o[5], step: o[6], oninput: () => { opt[k] = +i.value; out.textContent = fmt(o, opt[k]); apply(); } }); i.value = opt[k]; } if (type === 's') { i = el('select', { id, onchange: () => { opt[k] = i.value; apply(); } }, ...o[4].map(([v, t]) => el('option', { value: v, textContent: t }))); i.value = opt[k]; } if (type === 'k') { i = el('input', { type: 'color', id, value: opt[k], oninput: () => { opt[k] = i.value; apply(); } }); } p.append(el('div', { className: 'row' }, el('label', { htmlFor: id, textContent: name }), i, out)); }
    if (tab === tr('Touches')) binds(); if (tab === tr('Musique')) songs();
  }
  function binds() { if (tab !== tr('Touches') || $('settings').hidden) return; const p = $('panel'); p.replaceChildren(el('p', { className: 'aide', textContent: aide() }), el('p', { textContent: tr('Clique sur une touche puis appuie sur la nouvelle. Une manette marche aussi, sans réglage.') }), el('div', { className: 'binds' }, ...Object.keys(BIND).map(k => el('div', { className: 'row' }, el('span', { textContent: BIND[k][0] }), el('button', { type: 'button', textContent: cap === k ? tr('Appuie…') : label(bind[k]), onclick: () => setTimeout(() => { cap = k; binds(); }) })))), el('button', { type: 'button', textContent: tr('Touches par défaut'), onclick: () => { for (const k in BIND) bind[k] = BIND[k][1]; store.set('bind', bind); UI.keys(); } })); }
  function capture(code) { if (!cap) return false; const k = cap; cap = null; if (code !== 'Escape') { for (const j in bind) if (bind[j] === code) bind[j] = bind[k]; bind[k] = code; store.set('bind', bind); } UI.keys(); return true; }
  function songs() { if (tab !== tr('Musique')) return; const p = $('panel'), row = (n, on, play, del) => el('div', { className: 'row' }, el('button', { type: 'button', className: 'song' + (on ? ' on' : ''), textContent: (on ? '♪ ' : '') + n, onclick: play }), ...(del ? [el('button', { type: 'button', textContent: tr('Retirer'), onclick: del })] : [])); const f = el('input', { type: 'file', id: 'files', accept: 'audio/*', multiple: true, onchange: () => add(f.files) });
    p.replaceChildren(el('p', { textContent: tr('Ajoute tes MP3, OGG, WAV ou FLAC, ou dépose-les sur la fenêtre. Ils restent dans ton navigateur et ne sont envoyés nulle part.') }), el('label', { className: 'btn', htmlFor: 'files', textContent: tr('Ajouter mes musiques') }), f, ...Snd.own.map((s, i) => row(s.name, Snd.mus.mode === 'own' && Snd.ownIdx === i, () => { Snd.init(); mute(false); Snd.select('own', i); songs(); }, () => { Snd.removeOwn(i); songs(); })), el('h3', { textContent: tr('Bande-son du jeu') }), ...Snd.TRACKS.map((t, i) => row(t.name, Snd.mus.mode === 'game' && Snd.mus.track === i, () => { Snd.init(); mute(false); Snd.select('game', i); songs(); }))); }
  async function add(files) { Snd.init(); const n0 = Snd.own.length, n = await Snd.addFiles([...files]); if (n) { mute(false); Snd.select('own', n0); UI.toast(n > 1 ? n + tr(' musiques ajoutées') : tr('Musique ajoutée')); } else UI.toast(tr('Aucun fichier audio reconnu')); songs(); }
  addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) { if (G.state === 'play') Game.pause(); add(e.dataTransfer.files); } });
  const aide = () => { const L = k => label(bind[k]); return tr("{0} bouger. {1} sauter, encore en l'air pour le double saut, contre un mur pour rebondir (une fois par mur). {2} esquiver. {3} glisser, ou plonger en l'air. {4} tronçonneuse. {5} couper la musique.", ['fwd', 'left', 'back', 'right'].map(L).join(''), L('jump'), L('dash'), L('slide'), L('saw'), L('mute')); }, help = () => { $('help').textContent = aide(); };
  const setup = n => { net = n; pas = 0; show('setup'); $(n ? 'cnext' : 'mgo').focus(); }, title = () => { const b = $(net ? 'mnet' : 'mjouer'); show('main'); b.focus(); };
  // un son discret par bouton, joué avant l'action
  document.addEventListener('click', e => { const b = e.target.closest?.('button'); if (!b || b.disabled) return; Snd.init(); Snd.play(b.classList.contains('go') ? 'ok' : /(back|quit)$/.test(b.id) ? 'retour' : 'clic', null, .5); }, true);
  $('mjouer').onclick = () => setup(false); $('mnet').onclick = () => setup(true); $('mback').onclick = retour; $('cprev').onclick = () => tourne(-1); $('cnext').onclick = () => tourne(1); $('mgo').onclick = () => { if (!pas) { pas = 1; return main(); } charge(); Snd.init(); apply(); Game.play(mode, diff); };
  addEventListener('keydown', e => { // clavier des menus
    if (e.defaultPrevented || G.state === 'play') return; const choix = !$('setup').hidden, texte = e.target.nodeName === 'INPUT' && e.target.type === 'text', d = { ArrowLeft: -1, ArrowRight: 1 }[e.code];
    if (e.code === 'Escape') { if (choix) retour(); else if (!$('settings').hidden) $('sback').click(); }
    else if (texte) return; else if (d && choix) { tourne(d); Snd.play('clic', null, .5); } else if (e.code === bind.mute && !e.repeat) mute(!opt.mute);
  });
  $('gonet').onclick = () => { charge(); Net.setName($('nick').value); Snd.init(); apply(); Game.online(); }; $('nick').onchange = () => Net.setName($('nick').value);
  const mute = on => { opt.mute = on; store.set('opt', opt); Snd.mute(on); $('son').textContent = on ? tr('♪ Musique : non') : tr('♪ Musique : oui'); };
  mute(opt.mute); $('son').onclick = () => mute(!opt.mute);
  const open = from => { back = from; show('settings'); settings(); };
  $('mset').onclick = () => { Snd.init(); open('main'); }; $('mmus').onclick = () => { Snd.init(); tab = tr('Musique'); open('main'); }; $('pset').onclick = () => open('pause'); $('pmus').onclick = () => { tab = tr('Musique'); open('pause'); }; $('sback').onclick = () => { cap = null; show(back); };
  $('pres').onclick = () => Game.resume(); $('pre').onclick = () => { $('dead').hidden = true; if (G.mode === 'waves') Game.retry(); else Game.play(G.mode, G.diff); }; $('pquit').onclick = () => Game.quit(); $('wgo').onclick = () => { if (G.mode !== 'waves') return Game.play(G.mode, G.diff); G.brk = 10; Game.resume(); }; $('wquit').onclick = () => Game.quit();
  $('hquit').onclick = () => window.hote.dire('fermer'); $('sre').onclick = () => { Net.steam.texte = ''; Net.steam.dire('steam'); }; $('scode').onkeydown = e => { if (e.key === 'Enter') $('sjoin').click(); };
  for (const b of document.querySelectorAll('#screer button')) b.onclick = () => { charge(); rejoindre('creer', { visible: b.dataset.v, carte: World.map.id }); }; $('sjoin').onclick = () => { const c = $('scode').value.trim(); if (c) rejoindre('code', { code: c }); else $('scode').focus(); };
  $('pinv').onclick = () => Net.steam.dire('amis'); $('pcopier').onclick = () => { const t = Net.steam.code, ok = () => { $('pcopier').textContent = tr('Copié'); setTimeout(() => $('pcopier').textContent = tr('Copier'), 1500); }; navigator.clipboard.writeText(t).then(ok, () => { const r = document.createRange(); r.selectNodeContents($('pcodev')); getSelection().removeAllRanges(); getSelection().addRange(r); }); };
  $('mlang').textContent = LANGUE === 'fr' ? 'English' : 'Français'; $('mlang').lang = LANGUE === 'fr' ? 'en' : 'fr'; $('mlang').onclick = () => changerLangue(LANGUE === 'fr' ? 'en' : 'fr');
  setInterval(() => { if (Net.steam.la && net && !$('setup').hidden) main(); }, 5200);
  $('pfull').onclick = () => { if (window.hote) return window.hote.dire('plein'); (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.(() => {}); };
  return { main, show, setup, mute, hide, apply, capture, binds, help, songs };
})();
Snd.onTrack = t => { const e = $('track'); e.textContent = t; e.classList.add('show'); clearTimeout(Snd._t); Snd._t = setTimeout(() => e.classList.remove('show'), 3500); if (!$('settings').hidden) Menu.songs(); };

// ---------- boucle : physique à 120 Hz, rendu libre ----------
let prev = 0, acc = 0, fN = 0, fT = 0; const STEPDT = 1 / 120;
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (t - prev) / 1000 || 0); prev = t; padAxes = gamepad(dt);
  Net.tick(dt); if (G.stop > 0) G.stop -= dt; else if (G.state !== 'pause' || G.mp) { acc += dt; while (acc >= STEPDT && !(G.stop > 0)) { acc -= STEPDT; Game.step(STEPDT); if (G.state === 'pause' && !G.mp) { acc = 0; break; } } }
  render(dt); UI.draw(dt); fN++; fT += dt; if (fT > .5) { if (opt.fps) UI.set('fps', Math.round(fN / fT) + ' i/s'); fN = fT = 0; }
}
setTimeout(() => {
  try { initScene(); } catch (e) { console.error(e); $('load').textContent = tr("Impossible de lancer la 3D : active l'accélération matérielle (WebGL 2) du navigateur."); return; }
  Menu.apply(); UI.keys(); addEventListener('resize', resize); Snd.loadOwn().then(() => { if (Snd.own.length) Menu.songs(); });
  Game.setMap(MAPS[store.get('map', 'forge')] ? store.get('map', 'forge') : 'forge'); Net.onCount = Menu.main; Net.init(); $('load').hidden = true; Menu.show('main'); requestAnimationFrame(frame);
}, 30);
