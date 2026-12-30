// chargé dans la page : temps virtuel, journal des sons, outils de jeu
(() => { let s = 7; Math.random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; window.graine = n => { s = n; };
  const raf = window.requestAnimationFrame.bind(window), st = window.setTimeout.bind(window), ct = window.clearTimeout.bind(window); let q = [], id = 1e6, V = false, cb = null; window.vt = 0;
  let der = null; window.requestAnimationFrame = f => V ? (cb = f, 1) : (der = f, raf(t => V ? (cb = f) : f(t))); window.setTimeout = (f, d = 0, ...a) => V ? (q.push({ id: ++id, t: vt + d, f: () => f(...a) }), id) : st(f, d, ...a); window.clearTimeout = i => { q = q.filter(x => x.id !== i); if (i < 1e6) ct(i); };
  window.virtuel = () => { V = true; vt = performance.now() + 20; cb = der; window.setInterval = () => 0; }; window.image = dt => { vt += dt; for (const x of q.filter(x => x.t <= vt)) { q.splice(q.indexOf(x), 1); x.f(); } const f = cb; cb = null; if (f) f(vt); }; window.pret = () => !!cb;
})();
