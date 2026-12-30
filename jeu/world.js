'use strict';
/* HARM - monde : géométrie en boîtes, textures peintes au pixel, lightmap calculée au chargement, collisions, navigation. */
const V3 = THREE.Vector3, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const GRAV = 25;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('harm.' + k) ?? localStorage.getItem('rouille.' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('harm.' + k, JSON.stringify(v)); } catch (e) {} } }; // « rouille » : l'ancien nom du jeu, pour garder réglages et records
const World = (() => {
  let B = [], lights = [], pads = [], items = [], spawns = [], haz = null, map = null, AMB = [.2, .17, .23], solid = [];
  const arc = (x, y, z, tx, ty, tz, apex) => { const vy = Math.sqrt(2 * GRAV * (apex - y)), t = vy / GRAV + Math.sqrt(2 * (apex - ty) / GRAV); return new V3((tx - x) / t, vy, (tz - z) / t); };
  // outils donnés à chaque map (voir maps.js)
  const box = (x0, y0, z0, x1, y1, z1, tex, top) => { const b = { x0, y0, z0, x1, y1, z1, tex, top: top || tex }; B.push(b); return b; };
  const light = (x, y, z, r, c, i = 1) => lights.push({ x, y, z, r, c: [((c >> 16) & 255) / 255 * i, ((c >> 8) & 255) / 255 * i, (c & 255) / 255 * i] });
  const lamp = (x, y, z, sx, sy, sz, r, c, i, tex = 'lamp') => { box(x - sx, y - sy, z - sz, x + sx, y + sy, z + sz, tex).nolight = true; light(x, y, z, r, c, i); };
  const stairs = (ax, a0, a1, c0, c1, y0, y1) => { const n = Math.ceil(Math.abs(y1 - y0) / .5) , d = (a1 - a0) / n; for (let i = 0; i < n; i++) { const p = a0 + d * i, q = p + d, y = y0 + (y1 - y0) * (i + (y1 > y0 ? 1 : 0)) / n, l = Math.min(p, q), h = Math.max(p, q); ax === 'x' ? box(l, y - .5, c0, h, y, c1, 'trim', 'grate') : box(c0, y - .5, l, c1, y, h, 'trim', 'grate'); } };
  const tools = { box, light, lamp, stairs, pad: (x, y, z, tx, ty, tz, apex) => pads.push({ x, y, z, tx, ty, tz, v: arc(x, y, z, tx, ty, tz, apex) }), it: (kind, x, y, z) => items.push({ kind, x, y, z, wait: 0 }), spawn: (x, y, z) => spawns.push(new V3(x, y, z)), haz: (kind, y, x0, z0, x1, z1) => { haz = { kind, y, x0, z0, x1, z1 }; } };
  const hazard = (p, dy = 0) => p.y < haz.y + dy && (haz.kind === 'void' || (p.x > haz.x0 && p.x < haz.x1 && p.z > haz.z0 && p.z < haz.z1));

  // ---------- collisions ----------
  const hitBox = (x, y, z, r, h) => { for (const b of B) if (x + r > b.x0 && x - r < b.x1 && y + h > b.y0 && y < b.y1 && z + r > b.z0 && z - r < b.z1) return b; return null; };
  const _r = { t: 0, n: new V3(), hit: false };
  function ray(ox, oy, oz, dx, dy, dz, max) {
    let best = max, ax = 0, sg = 0, hit = false;
    const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
    for (const b of B) {
      const x1 = (b.x0 - ox) * ix, x2 = (b.x1 - ox) * ix, y1 = (b.y0 - oy) * iy, y2 = (b.y1 - oy) * iy, z1 = (b.z0 - oz) * iz, z2 = (b.z1 - oz) * iz;
      const nx = Math.min(x1, x2), ny = Math.min(y1, y2), nz = Math.min(z1, z2), t0 = Math.max(nx, ny, nz), t1 = Math.min(Math.max(x1, x2), Math.max(y1, y2), Math.max(z1, z2));
      if (t0 >= 0 && t0 < t1 && t0 < best) { best = t0; hit = true; ax = t0 === nx ? 0 : t0 === ny ? 1 : 2; }
    }
    _r.t = best; _r.hit = hit; _r.n.set(0, 0, 0); if (hit) { if (ax === 0) _r.n.x = -Math.sign(dx); else if (ax === 1) _r.n.y = -Math.sign(dy); else _r.n.z = -Math.sign(dz); }
    return _r;
  }
  const see = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1; return !ray(a.x, a.y, a.z, dx / d, dy / d, dz / d, d).hit; };
  const STEP = .56;
  // déplace une entité {pos (pieds), vel, r, h} ; glisse sur les murs, monte les marches
  function move(e, dt) {
    const p = e.pos, v = e.vel, was = e.ground; e.wall = false;
    for (const ax of ['x', 'z']) {
      const d = v[ax] * dt; if (!d) continue;
      const old = p[ax]; p[ax] += d;
      let b, n = 0;
      while ((b = hitBox(p.x, p.y, p.z, e.r, e.h)) && n++ < 4) {
        const up = b.y1 - p.y;
        if (up > 0 && up <= STEP && v.y < 5 && !hitBox(p.x, b.y1 + .001, p.z, e.r, e.h)) { p.y = b.y1 + .001; e.stepUp = (e.stepUp || 0) + up; if (v.y < 0) v.y = 0; continue; }
        p[ax] = d > 0 ? b[ax + '0'] - e.r - .001 : b[ax + '1'] + e.r + .001; v[ax] = 0; e.wall = true;
      }
      if (hitBox(p.x, p.y, p.z, e.r, e.h)) p[ax] = old;
    }
    p.y += v.y * dt; e.ground = false;
    const b = hitBox(p.x, p.y, p.z, e.r, e.h);
    if (b) { if (v.y <= 0) { p.y = b.y1 + .001; e.ground = true; } else p.y = b.y0 - e.h - .001; e.impact = v.y; v.y = 0; if (hitBox(p.x, p.y, p.z, e.r, e.h)) p.y += .02; }
    else if (was && v.y <= 0 && !e.fly) { // colle aux marches en descendant
      const g = hitBox(p.x, p.y - STEP, p.z, e.r, .1 + STEP);
      if (g && g.y1 <= p.y && !hitBox(p.x, g.y1 + .001, p.z, e.r, e.h)) { e.stepUp = (e.stepUp || 0) + g.y1 - p.y; p.y = g.y1 + .001; v.y = 0; e.ground = true; }
    }
  }

  // ---------- navigation : marche, sauts au-dessus du vide et tremplins ----------
  let nodes = [], cols = new Map(), main = null; const key = (i, j) => i * 100 + j, WALK = 0, JUMP = 1, PAD = 2;
  function buildNav() {
    nodes = []; cols = new Map();
    for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) {
      const x = i - 31.5, z = j - 31.5, ys = new Set(), col = [];
      for (const b of B) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 > -.6 && b.y1 < map.top) ys.add(b.y1);
      for (const y of ys) if (!hitBox(x, y + .58, z, .5, 1.5) && !hitBox(x, y + .01, z, .05, .5)) { const n = { id: nodes.length, x, y, z, from: [] }; nodes.push(n); col.push(n); }
      cols.set(key(i, j), col);
    }
    const at = (i, j) => cols.get(key(i, j)) || [], clear = (n, m, v) => { const T = Math.hypot(m.x - n.x, m.z - n.z) / Math.hypot(v.x, v.z); for (let k = 1; k < 10; k++) { const t = T * k / 10; if (hitBox(n.x + v.x * t, n.y + v.y * t - GRAV / 2 * t * t + .05, n.z + v.z * t, .45, 1.6)) return false; } return true; };
    for (const n of nodes) {
      const i = n.x + 31.5, j = n.z + 31.5;
      for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) if (a || c) {
        let flat = false;
        for (const m of at(i + a, j + c)) {
          const dy = m.y - n.y; if (dy > STEP || dy < -13) continue;
          if (hitBox((n.x + m.x) / 2, Math.max(n.y, m.y) + .58, (n.z + m.z) / 2, .45, 1.4)) continue;
          if (dy < -1 && hitBox(m.x, m.y + .6, m.z, .3, -dy)) continue;
          m.from.push([n.id, a && c ? 14 : 10, WALK]); if (dy > -1) flat = true;
        }
        let fell = false; for (let L = 2; L <= (flat ? 3 : a && c ? 7 : 11); L++) { let ok = false, deep = false; for (const m of at(i + a * L, j + c * L)) { const dy = m.y - n.y; if (dy > 2 || dy < -32 || (L > (a && c ? 4 : 6) && dy > -2) || (flat && !(dy > STEP && L < 4)) || (dy < -5 && fell)) continue; const v = arc(n.x, n.y, n.z, m.x, m.y, m.z, Math.max(n.y, m.y) + .8 + L * .12); if (clear(n, m, v)) { m.from.push([n.id, L * 12 + 30, JUMP]); if (dy < -5) deep = true; else ok = true; } } fell ||= deep; if (ok) break; }
      }
    }
    for (const p of pads) { const n = nodeAt(new V3(p.x, p.y, p.z)), m = nodeAt(new V3(p.tx, p.ty, p.tz)); p.node = n; if (n && m) m.from.push([n.id, 70, PAD, p]); }
    main = field();
  }
  const field = () => ({ dist: new Int32Array(nodes.length).fill(1e9), next: new Int32Array(nodes.length).fill(-1), kind: new Uint8Array(nodes.length) });
  function nodeAt(p) {
    const i = Math.round(p.x + 31.5), j = Math.round(p.z + 31.5); let best = null, bd = 1e9;
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const n of cols.get(key(i + a, j + c)) || []) { if (n.y > p.y + .8) continue; const d = Math.hypot(n.x - p.x, n.z - p.z) + Math.abs(p.y - n.y) * 2; if (d < bd) { bd = d; best = n; } }
    return best;
  }
  function flow(p, F = main) { // distances de partout vers p
    const s = nodeAt(p); if (!s) return F; const { dist, next, kind } = F;
    dist.fill(1e9); next.fill(-1); dist[s.id] = 0; const q = [[s.id]];
    for (let d = 0; d < q.length; d++) if (q[d]) for (const id of q[d]) if (dist[id] === d) for (const [m, w, k] of nodes[id].from) if (dist[m] > d + w) { dist[m] = d + w; next[m] = id; kind[m] = k; (q[d + w] ||= []).push(m); }
    return F;
  }
  const _g = { x: 0, y: 0, z: 0 };
  // prochain point à viser pour l'entité ; déclenche le saut quand le chemin l'exige
  function guide(e, F = main) {
    const n = nodeAt(e.pos); if (!n) return null; const k = F.next[n.id]; if (k < 0) return null; const m = nodes[k], kind = F.kind[n.id];
    if (kind === WALK) return m;
    if (kind === PAD) { const p = pads.find(p => p.node === n); return p || m; }
    if (e.ground && !e.fly && Math.abs(e.pos.y - n.y) < .3) { if (Math.hypot(e.pos.x - n.x, e.pos.z - n.z) > .45) { _g.x = n.x; _g.y = n.y; _g.z = n.z; return _g; } e.vel.copy(arc(e.pos.x, e.pos.y, e.pos.z, m.x, m.y, m.z, Math.max(e.pos.y, m.y) + .8 + Math.hypot(m.x - n.x, m.z - n.z) * .12)); e.ground = false; e.leapt = true; }
    return m;
  }
  const reach = (p, F = main) => { const n = nodeAt(p); return !!n && F.dist[n.id] < 1e9; };

  // hauteur du toit le plus haut par mètre carré : la pluie s'y arrête
  const roof = new Float32Array(64 * 64);
  function buildRoof() { roof.fill(-99); for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) for (const b of B) if (i - 31.5 > b.x0 && i - 31.5 < b.x1 && j - 31.5 > b.z0 && j - 31.5 < b.z1) roof[i * 64 + j] = Math.max(roof[i * 64 + j], b.y1); }
  const roofAt = (x, z) => { const i = Math.floor(x + 32), j = Math.floor(z + 32); return i < 0 || j < 0 || i > 63 || j > 63 ? 99 : Math.max(haz.y, roof[i * 64 + j]); };

  // ---------- textures 64×64, peintes au pixel ----------
  let seed = 7; const sr = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const grid = new Float32Array(4096).map(() => sr());
  const vn = (x, y, s) => { const g = (a, b) => grid[((a % s + s) % s) * 64 + ((b % s + s) % s)], fx = x / 64 * s, fy = y / 64 * s, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v; };
  const paint = {
    wall: (x, y) => { const row = y >> 4, bx = (x + (row % 2) * 16) % 32, by = y % 16, id = grid[row * 7 + (((x + (row % 2) * 16) % 64) >> 5) + 3]; let v = .5 + id * .25 + vn(x, y, 16) * .25 + 0.05; if (bx < 1 || by < 1) v *= .38; else if (bx < 2 || by < 2) v *= 1.25; else if (bx > 30 || by > 14) v *= .7; return [118 * v, 92 * v, 70 * v]; },
    floor: (x, y) => { const bx = x % 32, by = y % 32, id = grid[(x >> 5) + (y >> 5) * 9 + 40]; let v = .55 + id * .18 + vn(x, y, 12) * .3 + 0.045; if (bx < 1 || by < 1) v *= .4; else if (bx < 2 || by < 2) v *= 1.18; return [104 * v, 96 * v, 88 * v]; },
    floor2: (x, y) => { const bx = x % 16, by = y % 16; let v = .6 + vn(x, y, 14) * .3 + 0.04; if (bx < 1 || by < 1) v *= .5; const r = vn(x + 9, y, 6); return [(96 + r * 46) * v, 86 * v, 74 * v]; },
    metal: (x, y) => { const by = y % 32, bx = x % 64, ru = Math.max(0, vn(x, y, 8) - .45) * 2; let v = .62 + vn(x, y * .3, 20) * .2 + 0.04; if (by < 1 || bx < 1) v *= .35; else if (by < 2 || bx < 2) v *= 1.4; const rx = bx % 16 - 8, ry = by - 5; if (rx * rx + ry * ry < 3.5) v *= ry < 0 ? 1.6 : .8; return [(92 + ru * 78) * v, (90 + ru * 6) * v, (92 - ru * 34) * v]; },
    trim: (x, y) => { const by = y % 16; let v = .55 + vn(x, y, 16) * .25 + 0.04; if (by < 2) v *= 1.6; else if (by > 13) v *= .45; if (by > 5 && by < 10 && x % 16 > 4 && x % 16 < 12) v *= .5; return [128 * v, 82 * v, 50 * v]; },
    grate: (x, y) => { const g = x % 8 < 2 || y % 8 < 2; const v = (g ? .85 : .28) + .06; return [96 * v, 80 * v, 66 * v]; },
    crate: (x, y) => { const a = x % 64, b = y % 64, e = Math.min(a, b, 63 - a, 63 - b), pl = a % 12; let v = .62 + vn(x * .3, y, 20) * .35 + 0.04; if (e < 6) v *= e < 1 ? .4 : 1.25; else { if (Math.abs(a - b) < 4) v *= 1.15; else if (pl < 1) v *= .5; if (e === 6) v *= .45; } return [134 * v, 98 * v, 56 * v]; },
    lamp: (x, y) => { const v = .9 - (x % 16 < 1 || y % 16 < 1 ? .4 : 0); return [255 * v, 196 * v, 110 * v]; },
    lampr: (x, y) => { const v = .9 - (x % 16 < 1 ? .4 : 0); return [255 * v, 80 * v, 52 * v]; },
    lampb: (x, y) => { const v = .9 - (x % 16 < 1 ? .4 : 0); return [120 * v, 220 * v, 255 * v]; },
    lampg: (x, y) => { const v = .9 - (x % 16 < 1 ? .4 : 0); return [170 * v, 255 * v, 130 * v]; },
    lampv: (x, y) => { const v = .9 - (x % 16 < 1 ? .4 : 0); return [190 * v, 130 * v, 255 * v]; },
    noise: (x, y) => { const v = vn(x, y, 6) * .55 + vn(x, y, 13) * .3 + vn(x, y, 31) * .15; return [255 * v, 255 * v, 255 * v]; },
  };
  const tex = {};
  for (const k in paint) { const d = new Uint8Array(64 * 64 * 4); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const c = paint[k](x, y), lum = c[0] * .3 + c[1] * .5 + c[2] * .2 || 1, st = 13; if (k !== 'noise') { const q = Math.max(6, Math.round(lum / st) * st) / lum; c[0] *= q; c[1] *= q; c[2] *= q; } const o = ((63 - y) * 64 + x) * 4; for (let i = 0; i < 3; i++) d[o + i] = clamp(c[i], 0, 255); d[o + 3] = 255; } const t = new THREE.DataTexture(d, 64, 64); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; tex[k] = t; }

  // ---------- lumière ----------
  const SUN = [-.42, .8, .43], MOON = [.2, .2, .32];
  const lit = (b, ox, oy, oz, dx, dy, dz, d) => { // une source est-elle visible ? (les lampes n'ont pas d'ombre propre)
    const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
    for (const c of b) { const x1 = (c.x0 - ox) * ix, x2 = (c.x1 - ox) * ix, y1 = (c.y0 - oy) * iy, y2 = (c.y1 - oy) * iy, z1 = (c.z0 - oz) * iz, z2 = (c.z1 - oz) * iz; const t0 = Math.max(Math.min(x1, x2), Math.min(y1, y2), Math.min(z1, z2)), t1 = Math.min(Math.max(x1, x2), Math.max(y1, y2), Math.max(z1, z2)); if (t1 > 1e-3 && t0 < t1 && t0 < d) return false; }
    return true;
  };
  function lightAt(x, y, z, nx, ny, nz, out) {
    out[0] = AMB[0]; out[1] = AMB[1]; out[2] = AMB[2];
    const model = nx === undefined, sd = model ? .6 : nx * SUN[0] + ny * SUN[1] + nz * SUN[2];
    if (sd > 0 && lit(solid, x, y, z, ...SUN, 200)) for (let i = 0; i < 3; i++) out[i] += MOON[i] * sd;
    for (const l of lights) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.r * l.r) continue;
      const d = Math.sqrt(d2) || .01, nd = model ? .7 : (dx * nx + dy * ny + dz * nz) / d; if (nd <= 0) continue;
      if (!lit(solid, x, y, z, dx / d, dy / d, dz / d, d - .02)) continue;
      const a = (1 - d / l.r) ** 1.4 * (.35 + .65 * nd) * 1.25; for (let i = 0; i < 3; i++) out[i] += l.c[i] * a;
    }
    return out;
  }
  function build() {
    const AT = 1024, atlas = new Uint8Array(AT * AT * 4); let ax = 0, ay = 0, ah = 0; const geo = {}, L = .4;
    const F = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]], k0 = ['x0', 'y0', 'z0'], k1 = ['x1', 'y1', 'z1'];
    const inside = (x, y, z) => { for (const c of B) if (x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1 && z > c.z0 && z < c.z1) return true; return false; };
    for (const b of B) for (const [a, s] of F) {
      const u = a === 0 ? 2 : 0, v = a === 1 ? 2 : 1, c = s > 0 ? b[k1[a]] : b[k0[a]];
      if (Math.abs(c) >= 33.9 && a !== 1 || a === 1 && c <= -4) continue;
      const u0 = b[k0[u]], u1 = b[k1[u]], v0 = b[k0[v]], v1 = b[k1[v]], w = clamp(Math.ceil((u1 - u0) / L) + 1, 2, 200), h = clamp(Math.ceil((v1 - v0) / L) + 1, 2, 200);
      const col = new Float32Array(w * h * 3), ok = new Uint8Array(w * h), P = [0, 0, 0], N = [0, 0, 0], o = [0, 0, 0]; N[a] = s; let any = 0;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        P[a] = c + s * .02; P[u] = clamp(u0 + (u1 - u0) * i / (w - 1), u0 + .03, u1 - .03); P[v] = clamp(v0 + (v1 - v0) * j / (h - 1), v0 + .03, v1 - .03);
        if (inside(...P)) continue; const q = j * w + i; ok[q] = 1; any++;
        if (b.nolight) o[0] = o[1] = o[2] = 1.5; else lightAt(P[0], P[1], P[2], N[0], N[1], N[2], o);
        col[q * 3] = o[0]; col[q * 3 + 1] = o[1]; col[q * 3 + 2] = o[2];
      }
      if (!any) continue;
      if (ax + w > AT) { ax = 0; ay += ah; ah = 0; } if (ay + h > AT) { console.warn('lightmap pleine'); ax = ay = 0; }
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { // flou 3×3 entre points valides
        let r = 0, g = 0, bl = 0, n = 0; for (let R = 1; R < 4 && !n; R++) for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const X = i + x, Y = j + y; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (!ok[q]) continue; r += col[q * 3]; g += col[q * 3 + 1]; bl += col[q * 3 + 2]; n++; }
        const d = ((ay + j) * AT + ax + i) * 4; n = n || 1; atlas[d] = Math.min(255, r / n * 127); atlas[d + 1] = Math.min(255, g / n * 127); atlas[d + 2] = Math.min(255, bl / n * 127); atlas[d + 3] = 255;
      }
      const g = geo[a === 1 && s > 0 ? b.top : b.tex] ||= { p: [], n: [], t: [], l: [] }, cs = [[u0, v0, 0, 0], [u1, v0, 1, 0], [u1, v1, 1, 1], [u0, v1, 0, 1]];
      const flip = (a === 0 ? -s : a === 1 ? -s : s) > 0, ord = flip ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2], crate = b.tex === 'crate', mir = a === 2 && s < 0 || a === 0 && s > 0; // le biseau clair reste à gauche sur chaque mur
      for (const i of ord) { const [U, W, lu, lv] = cs[i], p = [0, 0, 0]; p[a] = c; p[u] = U; p[v] = W; g.p.push(...p); g.n.push(...N); g.t.push(crate ? (mir ? 1 - lu : lu) : (mir ? -U : U) / 2, crate ? lv : W / 2); g.l.push((ax + .5 + lu * (w - 1)) / AT, (ay + .5 + lv * (h - 1)) / AT); }
      ax += w; ah = Math.max(ah, h);
    }
    const lm = new THREE.DataTexture(atlas, AT, AT); lm.magFilter = lm.minFilter = THREE.LinearFilter; lm.needsUpdate = true;
    const group = new THREE.Group();
    for (const k in geo) { const g = new THREE.BufferGeometry(), a = (n, d, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(d, s)); a('position', geo[k].p, 3); a('normal', geo[k].n, 3); a('uv', geo[k].t, 2); a('lmuv', geo[k].l, 2); group.add(new THREE.Mesh(g, Mat.world(tex[k], lm))); }
    return group;
  }
  // chaque map est calculée une seule fois, puis gardée
  const cache = {}; let id = null;
  function load(k) {
    if (id === k) return map; if (map) map.scene.visible = false; id = k; const c = cache[k];
    if (c) ({ B, lights, pads, items, spawns, haz, map, nodes, cols, main, AMB, solid } = c);
    else { B = []; lights = []; pads = []; items = []; spawns = []; map = { id: k, ...MAPS[k] }; AMB = map.amb; Object.assign(map, map.build(tools)); solid = B.filter(b => !b.nolight); buildNav(); map.scene = build(); cache[k] = { B, lights, pads, items, spawns, haz, map, nodes, cols, main, AMB, solid }; map.fresh = true; }
    buildRoof(); map.scene.visible = true; const U = Mat.U; U.uFog.value.set(...map.fog); [U.uS1, U.uS2, U.uS3].forEach((u, i) => u.value.set(...map.sky[i])); return map;
  }
  return { get B() { return B; }, get pads() { return pads; }, get items() { return items; }, get spawns() { return spawns; }, get haz() { return haz; }, get map() { return map; }, get nodes() { return nodes; }, load, arc, hazard, tex, hitBox, ray, see, move, flow, field, guide, nodeAt, reach, roofAt, lightAt };
})();

// ---------- shaders ----------
const NDL = 8;
const Mat = (() => {
  const U = { uDL: { value: Array.from({ length: NDL }, () => new THREE.Vector4(0, 0, 0, 1)) }, uDC: { value: Array.from({ length: NDL }, () => new V3()) }, uT: { value: 0 }, uFog: { value: new V3(.075, .05, .075) }, uSky: { value: 0 }, uHi: { value: 0 }, uS1: { value: new V3() }, uS2: { value: new V3() }, uS3: { value: new V3() } };
  const common = `
  uniform vec4 uDL[${NDL}]; uniform vec3 uDC[${NDL}]; uniform vec3 uFog; uniform float uT, uSky;
  vec3 crunch(vec3 c){return c;} // la palette fait le travail en passe finale
  vec3 dyn(vec3 p,vec3 n){vec3 l=vec3(uSky*.35);for(int i=0;i<${NDL};i++){vec3 d=uDL[i].xyz-p;float r=length(d);float a=max(0.,1.-r/uDL[i].w);l+=uDC[i]*a*a*max(.3,dot(d/max(r,.01),n));}return l;}
  float hash(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}`;
  const world = (map, lm) => new THREE.ShaderMaterial({ uniforms: { ...U, map: { value: map }, lm: { value: lm } },
    vertexShader: `attribute vec2 lmuv;varying vec2 vU,vL;varying vec3 vP,vN;varying float vD;void main(){vU=uv;vL=lmuv;vP=position;vN=normal;vec4 m=viewMatrix*vec4(position,1.);vD=-m.z;gl_Position=projectionMatrix*m;}`,
    fragmentShader: common + `uniform sampler2D map,lm;varying vec2 vU,vL;varying vec3 vP,vN;varying float vD;void main(){vec3 l=texture2D(lm,vL).rgb*2.+dyn(vP,vN);l=floor(l*28.+.5)/28.;vec3 c=texture2D(map,vU).rgb*l*1.6;c=mix(c,uFog,smoothstep(18.,85.,vD)*.75);gl_FragColor=vec4(crunch(c),1.);}` });
  // modèles : couleur par sommet, grain par pixel, éclairage local
  const model = () => new THREE.ShaderMaterial({ uniforms: { ...U, uL: { value: new V3(1, 1, 1) }, uHit: { value: 0 }, uA: { value: 0 }, uTint: { value: new V3() }, uFoe: { value: 0 }, uGr: { value: 26 } },
    vertexShader: `attribute vec3 color;attribute float emi;attribute vec4 fc;varying vec4 vF;varying vec3 vC,vP,vW,vN;varying float vE,vD;void main(){vF=fc;vC=color;vE=emi;vP=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vec4 m=viewMatrix*w;vD=-m.z;gl_Position=projectionMatrix*m;}`,
    fragmentShader: common + `uniform vec3 uL,uTint;uniform float uHit,uA,uHi,uFoe,uGr;varying vec4 vF;varying vec3 vC,vP,vW,vN;varying float vE,vD;void main(){float h=hash(floor(vP*uGr+.01));if(h<uA)discard;vec3 vn=normalize(mat3(viewMatrix)*vN);float nl=dot(vn,normalize(vec3(-.55,.75,.36)));vec3 tone=nl>.5?vec3(1.24,1.14,.98):nl>-.05?vec3(.92,.86,.9):vec3(.56,.46,.68);vec3 li=uL+dyn(vW,vN);li=mix(vec3(dot(li,vec3(.4,.4,.2))),li,.45);vec3 l=li*tone;l=mix(l,vec3(1.35),vE);float e=1.;if(vF.z>0.){float t=1./uGr;vec2 lo=vF.xy,hi=vF.zw-vF.xy;if(min(vF.z,vF.w)>t*3.5){if(hi.y<t)e=1.32;else if(lo.y<t)e=.62;else if((dFdx(vF.x)>0.?lo.x:hi.x)<t)e=1.18;else if((dFdx(vF.x)>0.?hi.x:lo.x)<t)e=.68;else if(lo.y<vF.w*.3)e=.88;}}vec3 c=vC*mix(e,1.,vE)*(.97+step(.86,h)*.09)*l*1.6;c=mix(c,uFog,smoothstep(18.,85.,vD)*.6*(1.-vE));c+=uTint;c=mix(c,vC*1.5+vec3(.28,.08,.02),uHi*uFoe*.6);c=mix(c,vec3(1.,.85,.75),uHit);gl_FragColor=vec4(crunch(c),1.);}` });
  const lava = (a = [.28, .03, .01], b = [1, .38, .04], c = [1, .9, .45]) => new THREE.ShaderMaterial({ uniforms: { ...U, uA1: { value: new V3(...a) }, uA2: { value: new V3(...b) }, uA3: { value: new V3(...c) }, map: { value: World.tex.noise } }, vertexShader: `varying vec2 vU;void main(){vU=position.xz;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: common + `uniform sampler2D map;uniform vec3 uA1,uA2,uA3;varying vec2 vU;void main(){vec2 u=floor(vU*16.)/16.;u+=sin(u.yx*1.3+uT*.8)*.35;float n=texture2D(map,u*.11+uT*.012).r*.6+texture2D(map,u*.23-uT*.02).r*.5;vec3 c=mix(uA1,uA2,smoothstep(.42,.6,n));c=mix(c,uA3,smoothstep(.62,.74,n));gl_FragColor=vec4(crunch(c),1.);}` });
  const sky = () => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...U, map: { value: World.tex.noise } }, vertexShader: `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`,
    fragmentShader: common + `uniform sampler2D map;uniform vec3 uS1,uS2,uS3;varying vec3 vD;void main(){vec3 d=vD;d.y=abs(d.y)*3.+.12;d=normalize(d);vec2 u=d.xz/(.35+d.y)*.9;float a=texture2D(map,u*.42+uT*.006).r,b=texture2D(map,u*.8+uT*.018).r;vec3 c=mix(uS1,uS2,smoothstep(.35,.75,a));c=mix(c,uS3,smoothstep(.46,.62,b)*.85);c+=vec3(.6,.55,.8)*uSky*(.3+a);gl_FragColor=vec4(crunch(c),.5);}` });
  const portal = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, map: { value: World.tex.noise } }, vertexShader: `varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: common + `uniform sampler2D map;varying vec2 vU;void main(){vec2 u=floor(vU*40.)/40.-.5;float r=length(u),a=atan(u.y,u.x);float n=texture2D(map,vec2(a*.16+uT*.05,r-uT*.3)).r;gl_FragColor=vec4(crunch(mix(vec3(.08,.02,.18),vec3(.65,.5,1.),smoothstep(.4,.7,n))),1.);}` });
  return { U, world, model, lava, sky, portal };
})();
