'use strict';
/* HARM - son : effets synthétisés, trois morceaux joués en direct, et lecteur pour les musiques du joueur. */
const Snd = (() => {
  let ctx, muted = false, master, sfxBus, musBus, musLP, gtrL, gtrR, cleanBus, drumBus, bassBus, lead;
  const buf = {}, notes = {};
  let voices = 0;
  const vol = { master: .8, sfx: .8, music: .6 };

  // ---------- effets : chaque son est une petite formule ----------
  const SR = 22050, noise = () => Math.random() * 2 - 1;
  function make(name, dur, f, pas = 100) {
    const n = (dur * SR) | 0, b = ctx.createBuffer(1, n, SR), d = b.getChannelData(0), s = { p: 0, l: 0, l2: 0 };
    for (let i = 0; i < n; i++) {
      const t = i / SR, fade = Math.min(1, (n - i) / 200);
      d[i] = Math.round(Math.max(-1, Math.min(1, f(t, s))) * pas) / pas * fade; // grain façon 8 bits, plus fin pour les sons doux
    }
    buf[name] = b;
  }
  const E = Math.exp, S = Math.sin, TAU = Math.PI * 2;
  const osc = (s, f) => { s.p += f / SR; return S(s.p * TAU); };
  const saw = (s, f) => { s.p += f / SR; return (s.p % 1) * 2 - 1; };
  const low = (s, x, k) => (s.l += (x - s.l) * k);
  const clip = x => Math.tanh(x);
  function makeSfx() {
    make('shotgun', .45, (t, s) => clip(low(s, noise(), .55 * E(-t * 7) + .05) * 3 * E(-t * 9) + osc(s, 150 * E(-t * 14) + 38) * E(-t * 11)));
    make('ssg', .7, (t, s) => clip((low(s, noise(), .5 * E(-t * 5) + .04) * 4 * E(-t * 6) + osc(s, 120 * E(-t * 10) + 32) * 1.3 * E(-t * 7)) * (t < .02 || t > .03 ? 1 : .5)));
    make('nail', .13, (t, s) => clip(noise() * .7 * E(-t * 45) + saw(s, 420 * E(-t * 16) + 70) * E(-t * 26)));
    make('glaunch', .35, (t, s) => clip(osc(s, 210 * E(-t * 9) + 45) * 1.4 * E(-t * 9) + noise() * .35 * E(-t * 40)));
    make('rocket', .7, (t, s) => clip(low(s, noise(), .22) * 3.2 * E(-t * 4) + osc(s, 95 * E(-t * 5) + 32) * E(-t * 6)));
    make('boom', 1.3, (t, s) => clip(low(s, noise(), .4 * E(-t * 4) + .03) * 4.5 * E(-t * 3) + osc(s, 80 * E(-t * 4) + 24) * 1.4 * E(-t * 3)));
    make('zap', .2, (t, s) => clip((saw(s, 88 + 60 * noise()) + noise() * .5) * .8));
    make('rail', .9, (t, s) => clip(osc(s, 1700 * E(-t * 7) + 85) * E(-t * 4) + noise() * .8 * E(-t * 28) + S(t * TAU * 57) * .6 * E(-t * 5)));
    make('bounce', .1, (t, s) => osc(s, 340 - t * 1500) * E(-t * 38));
    make('ric', .16, (t, s) => low(s, noise(), .5) * 1.1 * E(-t * 48) + osc(s, 1500 - t * 3000) * .12 * E(-t * 26));
    make('hit', .1, (t, s) => clip(osc(s, 520 * E(-t * 50) + 150) * 1.2 * E(-t * 36) + low(s, noise(), .6) * 1.5 * E(-t * 70) + noise() * .45 * E(-t * 260) + S(t * TAU * 1450) * .16 * E(-t * 60))); // choc mat, petite pointe claire
    make('killding', .6, (t, s) => { const n = (f, u) => u < 0 ? 0 : (S(u * TAU * f) + .28 * S(u * TAU * f * 4) * E(-u * 45)) * E(-u * 9) * Math.min(1, u * 500); return n(293.7, t) * .5 + n(440, t - .05) * .45; }, 1000); // deux lames de bois
    make('kill', .4, (t, s) => { s.l2 += (noise() - s.l2) * .5; return clip(osc(s, 260 * E(-t * 24) + 58) * 1.1 * E(-t * 13) + (s.l2 - low(s, s.l2, .09)) * 2.6 * E(-t * 15) * (.5 + .5 * E(-(t % .028) * 90)) + noise() * .6 * E(-t * 170)); }); // coup sourd et craquement
    make('pain', .3, (t, s) => clip(saw(s, 175 - t * 190 + 14 * S(t * 90)) * 1.5 * E(-t * 8) + low(s, noise(), .3) * .5 * E(-t * 10)));
    make('die', 1.1, (t, s) => clip(low(s, saw(s, 170 * E(-t * 1.6) + 12 * S(t * 60)), .3) * 2.2 * E(-t * 2.4)));
    make('jump', .16, (t, s) => low(s, saw(s, 125 + t * 260), .25) * 1.3 * E(-t * 13));
    make('dash', .28, (t, s) => low(s, noise(), .1 + t * 1.4) * 1.6 * E(-t * 11));
    make('land', .14, (t, s) => clip(osc(s, 85 - t * 250) * E(-t * 24) + low(s, noise(), .2) * E(-t * 34)));
    make('item', .25, (t, s) => (S(t * TAU * (t < .07 ? 520 : 780)) > 0 ? .4 : -.4) * E(-t * 11));
    make('weapon', .5, (t, s) => clip(noise() * E(-((t % .14) * 65)) * (t < .28 ? .8 : 0) + saw(s, 110 + (t > .14 ? 55 : 0)) * .5 * E(-t * 6)));
    make('mega', .9, (t, s) => osc(s, 220 * Math.pow(2, Math.floor(t * 12) / 6)) * E(-t * 3) * .7);
    make('quad', 1.5, (t, s) => clip((saw(s, 55 + t * 40) + S(t * TAU * 110)) * E(-t * 1.6) * (1 + S(t * 55) * .5)));
    make('empty', .06, () => noise() * .4);
    make('tele', .7, (t, s) => (osc(s, 300 + 900 * Math.abs(S(t * 21))) * .4 + noise() * .15) * E(-t * 4));
    make('pad', .4, (t, s) => osc(s, 130 + t * 1100) * E(-t * 7));
    make('gib', .6, (t, s) => { s.l2 += (noise() - s.l2) * (.3 + .16 * S(t * 80)); return clip(osc(s, 130 * E(-t * 15) + 42) * .9 * E(-t * 10) + (s.l2 - low(s, s.l2, .05)) * 3 * E(-t * 7) * (.4 + .6 * E(-(t % .075) * 38))); });
    make('growl', .7, (t, s) => clip(low(s, saw(s, 72 + 16 * S(t * 34)), .3) * 2.4 * S(Math.min(1, t / .7) * Math.PI)));
    make('bark', .3, (t, s) => clip(low(s, saw(s, 240 * E(-t * 5) + 60 * S(t * 120)), .4) * 2.4 * E(-t * 9)));
    make('hiss', .5, (t, s) => (noise() * .35 + osc(s, 640 + 300 * S(t * 38)) * .25) * E(-t * 6));
    make('roar', 1.5, (t, s) => clip(low(s, saw(s, 50 + 22 * S(t * 17) + 9 * noise()), .28) * 3.4 * S(Math.min(1, t / 1.5) * Math.PI)));
    make('blaster', .24, (t, s) => clip(saw(s, 880 * E(-t * 14) + 90) * E(-t * 14)));
    make('spit', .25, (t, s) => osc(s, 420 + 360 * S(t * 75)) * E(-t * 14));
    make('charge', .75, (t, s) => clip((saw(s, 60 + t * 520) * .6 + noise() * .35) * t * 1.6));
    make('thunder', 3, (t, s) => clip(low(s, noise(), .025 + .06 * E(-t * 5)) * 11 * E(-t * 1.4) * (1 + .5 * S(t * 13))));
    make('lava', .5, (t, s) => low(s, noise(), .5) * E(-t * 7));
    // moteur deux-temps : une explosion par tour, et la chaîne qui frotte par-dessus
    const moteur = (s, f) => { s.p += f / SR; const u = s.p % 1; return low(s, E(-u * 5) * S(u * TAU * 2.5) * 1.9 + noise() * .35 * (.5 + .5 * S(s.p * TAU * 3)), .42); };
    make('saw', .9, (t, s) => clip(moteur(s, 48 + 74 * (1 - E(-t * 11)) + 5 * S(t * 60)) * 1.9 + noise() * .22 * (.4 + .6 * S(s.p * TAU * 2) ** 2)) * Math.min(1, t * 40, (.9 - t) * 5));
    make('tranche', .95, (t, s) => { s.l2 += (noise() - s.l2) * .5; return clip(moteur(s, t < .5 ? 50 + 60 * E(-t * 9) + 7 * S(t * 150) : 50 + 75 * (1 - E(-(t - .5) * 9))) * 2 * Math.min(1, .55 + t) + s.l2 * 4 * E(-t * 5) * (.35 + .65 * E(-(t % .036) * 70)) + S(TAU * (45 * t + 9 * (1 - E(-t * 14)))) * .8 * E(-t * 9)) * Math.min(1, (.95 - t) * 4); });
    make('wall', .16, (t, s) => clip(low(s, noise(), .3) * 1.6 * E(-t * 22) + osc(s, 190 - t * 500) * E(-t * 26)));
    make('djump', .22, (t, s) => low(s, noise(), .12 + t * 2) * 1.1 * E(-t * 13) + osc(s, 260 + t * 900) * .25 * E(-t * 16));
    // menus : discret, boisé
    make('clic', .08, (t, s) => (osc(s, 330 * E(-t * 40) + 210) * .7 * E(-t * 60) + low(s, noise(), .7) * .5 * E(-t * 300)), 1000);
    make('ok', .4, (t, s) => { const n = (f, u) => u < 0 ? 0 : (S(u * TAU * f) + .25 * S(u * TAU * f * 4) * E(-u * 60)) * E(-u * 13) * Math.min(1, u * 600); return n(220, t) * .5 + n(329.6, t - .06) * .45 + low(s, noise(), .3) * .5 * E(-t * 200); }, 1000);
    make('retour', .16, (t, s) => osc(s, 200 + 90 * E(-t * 30)) * .6 * E(-t * 28) + low(s, noise(), .3) * .35 * E(-t * 240), 1000);
    make('horn', 1.8, (t, s) => clip(low(s, saw(s, 73.4) + S(t * TAU * 110), .22) * 2 * Math.min(1, t * 8) * E(-t * 1.4)));
  }

  // ---------- instruments ----------
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function pluck(out, midi, damp, b, amp) { // Karplus-Strong
    const sr = ctx.sampleRate, P = sr / hz(midi) - (1 - b), N = P | 0, fr = P - N, n = out.length, y = new Float32Array(n);
    let prev = 0, lp = 0;
    for (let i = 0; i < n; i++) {
      let x = 0;
      if (i < N) { lp += (noise() - lp) * .55; x = lp; }
      const a = i > N ? (1 - fr) * y[i - N] + fr * y[i - N - 1] : 0, v = b * a + (1 - b) * prev;
      prev = a; y[i] = x + v * damp; out[i] += y[i] * amp;
    }
  }
  function note(kind, midi) {
    const k = kind + midi; if (notes[k]) return notes[k];
    const sr = ctx.sampleRate, dur = { m: .2, c: 1.7, b: .8, a: 1.5 }[kind], bf = ctx.createBuffer(1, dur * sr | 0, sr), d = bf.getChannelData(0);
    if (kind === 'm') { pluck(d, midi, .955, .6, .9); pluck(d, midi + 7, .95, .6, .5); }
    if (kind === 'c') { pluck(d, midi, .997, .66, .6); pluck(d, midi + 7, .997, .66, .5); pluck(d, midi + 12, .996, .66, .4); }
    if (kind === 'b') pluck(d, midi, .994, .72, 1);
    if (kind === 'a') pluck(d, midi, .9965, .6, .9);
    for (let i = 0; i < 800; i++) d[d.length - 1 - i] *= i / 800;
    return notes[k] = bf;
  }
  function makeDrums() {
    make('kick', .32, (t, s) => clip(osc(s, 170 * E(-t * 32) + 46) * 1.7 * E(-t * 11) + noise() * .5 * E(-t * 210)));
    make('snare', .26, (t, s) => clip(noise() * 1.1 * E(-t * 17) + osc(s, 195) * .8 * E(-t * 24)));
    make('hat', .06, (t, s) => { const x = noise(); s.p += (x - s.l2 - s.p) * .6; s.l2 = x; return s.p * .4 * E(-t * 75); }); // aigus arrondis, plus court
    make('crash', 1.4, (t, s) => { const x = noise(), y = x - s.l; s.l = x; return y * .45 * E(-t * 3.2); });
    make('tom', .3, (t, s) => clip(osc(s, 150 * E(-t * 8) + 60) * 1.3 * E(-t * 11)));
  }
  function shaper(amt) {
    const w = ctx.createWaveShaper(), c = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * amt + .12) - Math.tanh(.12); }
    w.curve = c; w.oversample = '4x'; return w;
  }
  const filt = (type, f, q = .7, g = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = g; return n; };
  const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[0]; };
  function amp(pan) { // tête d'ampli + baffle
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    const out = gain(.16);
    const head = chain(gain(1), filt('highpass', 110), shaper(4.5), filt('peaking', 650, 1, -3), filt('peaking', 2400, 1.2, -4), filt('lowpass', 2800), filt('lowpass', 5200), out, p, musLP);
    return { in: head, out };
  }

  // ---------- morceaux ----------
  // guitare : "0m" = étouffé, "3c" = accord ouvert, "-" = rien ; décalage en demi-tons depuis root.
  // batterie : x = coup, une colonne par double-croche. arp : notes claires. calm : joué aussi entre les vagues.
  const T = s => s.trim().split(/\s+/);
  const TRACKS = [
    { name: tr('Bruine glaciale'), bpm: 160, root: 38, order: 'AABBCCDDAABBCCEE', sec: {
      A: { g: '0m 0m 0m 3c - 0m 0m 5c - 0m 0m 6c - 5c - 3c', k: 'x.xx..x.x..x..x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', a: '12 - 19 - 24 - 22 - 19 - 15 - 19 - 17 -' },
      B: { g: '0m 0m 1c - 0m 0m 3c - 0m 0m 8c - 7c - 3c 1c', k: 'xx.xx.x.xx.xx.x.', s: '....x.......x..x', h: 'x.x.x.x.x.x.x.x.', a: '24 19 15 12 24 19 15 12 25 20 17 13 24 19 15 12' },
      C: { g: '8c - - 8c - - 8c - 10c - - 10c - - 10c -', k: 'x..x..x.x..x..x.', s: '....x..x....x.x.', h: 'xxxxxxxxxxxxxxxx', a: '20 24 27 32 27 24 20 24 22 26 29 34 29 26 22 26' },
      D: { g: '12c - - 12c - - 7c - 3c - - 3c - 5c 7c -', k: 'x..x..x.x..x..xx', s: '....x..x....x.x.', h: 'xxxxxxxxxxxxxxxx', a: '24 27 31 36 31 27 24 27 27 31 34 39 34 31 29 26' },
      E: { g: '0c - 0m 3m 0m 7m 0m 10m - 8c - 7c - 3m', k: 'x.x..xx..x.x.x', s: '....x......x..', h: 'x.x.x.x.x.x.x.', a: '24 27 31 34 31 27 24 31 36 34 31 27 26 22' } } },
    { name: tr('Haut-fourneau'), bpm: 104, root: 36, order: 'AAAABBBBCCAABBCC', sec: {
      A: { g: '0m - 0m 0m - 0m 1c - 0m - 0m 0m 6c - 5c -', k: 'x..x..x.x.x...x.', s: '....x.......x...', h: 'x.xxx.x.x.xxx.x.', a: '24 - - 25 - - 31 - - - 30 - - - 27 -' },
      B: { g: '0c - - - 0m 0m 3c - 0m 0m 1c - 0m 0m 6c -', k: 'x...xxx.xxx.xxx.', s: '....x.......x.x.', h: 'xxxxxxxxxxxxxxxx', a: '12 24 - 12 25 - 12 30 - 12 27 - 12 25 - 24' },
      C: { g: '8c - - - 8m 8m 7c - - - 7m 7m 3c - 1c -', k: 'x..xxx.x..xxx.x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', a: '20 24 27 24 20 24 19 23 26 23 19 23 15 19 13 17' } } },
    { name: tr('Néon sous la pluie'), bpm: 146, root: 40, order: 'AABBAACCDDBBCCDD', sec: {
      A: { g: '0c - - 0m 0m 3c - 0m 0m 7c - 0m 0m 5c - -', k: 'x..xx..xx..xx.x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', a: '24 31 36 31 27 31 24 31 26 31 38 31 29 31 27 26' },
      B: { g: '8c - - 8m 8m 8c - - 7c - - 7m 7m 7c - 5c', k: 'x..xx.x.x..xx.x.', s: '....x..x....x...', h: 'xxxxxxxxxxxxxxxx', a: '20 27 32 27 24 27 32 36 19 26 31 26 22 26 31 35' },
      C: { g: '3c - 3c - 3m 3c - 5c - 5c - 5m 5c - 7c -', k: 'x.x.xx.xx.x.xx.x', s: '....x.......x.xx', h: 'x.x.x.x.x.x.x.x.', a: '27 31 34 39 34 31 27 34 29 33 36 41 36 33 29 36' },
      D: { g: '0m 0m 0m 12c - 0m 0m 10c - 0m 0m 8c 7c', k: 'xxx..xx..xx.x', s: '...x...x...x.', h: 'x.xx.x.xx.x.x', a: '24 27 31 36 34 31 27 34 31 27 26 32 31' } } },
  ];
  for (const t of TRACKS) for (const k in t.sec) { const s = t.sec[k]; s.g = T(s.g); s.a = T(s.a); }

  const mus = { mode: 'game', track: 0, on: false, sec: 0, step: 0, next: 0, intensity: 0, want: 0, last: null };
  function playAt(b, when, dest, g, rate = 1, stop) {
    const s = ctx.createBufferSource(), a = gain(g); s.buffer = b; s.playbackRate.value = rate; s.connect(a); a.connect(dest); s.start(when);
    if (stop) { a.gain.setValueAtTime(g, stop - .015); a.gain.linearRampToValueAtTime(0, stop); s.stop(stop + .01); }
    return s;
  }
  function tick() {
    if (!ctx || muted || !mus.on || mus.mode !== 'game' || ctx.state !== 'running') return;
    mus.intensity += (mus.want - mus.intensity) * .06;
    const t = TRACKS[mus.track], dt = 60 / t.bpm / 4, now = ctx.currentTime;
    if (mus.next < now) mus.next = now + .05;
    while (mus.next < now + .22) {
      const sec = t.sec[t.order[mus.sec]], i = mus.step, w = mus.next, hot = mus.intensity > .3, hum = () => w + Math.random() * .004;
      const g = sec.g[i];
      if (g !== '-') {
        const semi = parseInt(g), kind = g.slice(-1);
        let len = 1; while (i + len < sec.g.length && sec.g[i + len] === '-') len++;
        if (hot) { playAt(note(kind, t.root + semi), hum(), gtrL.in, .6, 1.0015, w + len * dt); playAt(note(kind, t.root + semi), hum() + .007, gtrR.in, .6, .9985, w + len * dt); }
        if (hot || kind === 'c') playAt(note('b', t.root - 12 + semi), w, bassBus, hot ? .8 : .5, 1, w + Math.max(len, hot ? 1 : 3) * dt);
      }
      const a = sec.a[i % sec.a.length];
      if (a !== '-' && (hot || i % 2 === 0)) playAt(note('a', t.root + 12 + (+a)), hum(), cleanBus, .5);
      if (hot) {
        if (sec.k[i] === 'x' && sec.k[i - 1] !== 'x') playAt(buf.kick, w, drumBus, .7); // pas de double pédale
        if (sec.s[i] === 'x') playAt(buf.snare, w, drumBus, .5);
        if (i === 0 && mus.sec % 4 === 0) playAt(buf.crash, w, drumBus, .25);
      } else if (i % 8 === 0) playAt(buf.kick, w, drumBus, .4);
      if (sec.h[i] === 'x' && i % (hot ? 2 : 4) === 0) playAt(buf.hat, w, drumBus, i % 4 ? .14 : .24);
      if (hot && mus.sec % 4 === 3 && i >= sec.g.length - 4) playAt(buf.tom, w, drumBus, .35, 1.5 - (i - sec.g.length + 4) * .2);
      mus.next += dt;
      if (++mus.step >= sec.g.length) { mus.step = 0; if (++mus.sec >= t.order.length) mus.sec = 0; }
    }
  }

  // ---------- musiques du joueur (restent dans ce navigateur) ----------
  const own = []; let el, elSrc, ownIdx = 0;
  const idb = (mode, f) => new Promise(res => { try {
    const o = indexedDB.open('rouille', 1);
    o.onupgradeneeded = () => o.result.createObjectStore('songs', { autoIncrement: true });
    o.onerror = () => res(null);
    o.onsuccess = () => { const st = o.result.transaction('songs', mode).objectStore('songs'); f(st, res); };
  } catch (e) { res(null); } });
  async function loadOwn() {
    await idb('readonly', (st, res) => { const c = st.openCursor(); c.onsuccess = () => { const r = c.result; if (r) { own.push({ key: r.key, name: r.value.name, blob: r.value.blob }); r.continue(); } else res(); }; c.onerror = () => res(); });
  }
  async function addFiles(files) {
    let n = 0;
    for (const f of files) {
      if (!/^audio|^video\/(mp4|webm|ogg)/.test(f.type) && !/\.(mp3|ogg|wav|flac|m4a|opus)$/i.test(f.name)) continue;
      const s = { name: f.name.replace(/\.\w+$/, ''), blob: f }; n++;
      own.push(s);
      s.key = await idb('readwrite', (st, res) => { const r = st.add({ name: s.name, blob: f }); r.onsuccess = () => res(r.result); r.onerror = () => res(null); });
    }
    return n;
  }
  function removeOwn(i) {
    const s = own[i]; if (!s) return;
    const playing = mus.mode === 'own' && ownIdx === i;
    own.splice(i, 1); if (s.key != null) idb('readwrite', (st, res) => { st.delete(s.key); res(); });
    if (ownIdx > i) ownIdx--;
    if (playing) select('game', 0);
  }
  function select(mode, i) {
    if (mode === 'own' && !own[i]) { mode = 'game'; i = mus.track; } // plus de musique à soi : retour à la bande-son
    if (el) el.pause();
    mus.mode = mode; mus.on = true;
    if (mode === 'game') { mus.track = i; mus.sec = mus.step = 0; mus.next = 0; }
    else {
      ownIdx = i; if (!ctx) init();
      if (!el) { el = new Audio(); elSrc = ctx.createMediaElementSource(el); elSrc.connect(musLP); el.onended = () => next(); el.onerror = () => { if (el.src) { api.onTrack(tr('Fichier illisible, retour à la bande-son')); select('game', 0); } }; }
      if (el._u) URL.revokeObjectURL(el._u);
      el.src = el._u = URL.createObjectURL(own[i].blob); if (!muted) el.play().catch(() => {});
    }
    if (!muted) api.onTrack('♪ ' + current());
  }
  const current = () => mus.mode === 'own' && own[ownIdx] ? own[ownIdx].name : TRACKS[mus.track].name;
  function next() {
    if (mus.mode === 'own') return ownIdx + 1 < own.length ? select('own', ownIdx + 1) : select('own', 0);
    select('game', (mus.track + 1) % TRACKS.length);
  }

  function mute(on) { // coupe net, et reprend là où on en était
    muted = on; if (ctx) musBus.gain.setTargetAtTime(on ? 0 : vol.music, ctx.currentTime, .02);
    api.pauseAll(on);
  }

  function init() {
    if (ctx) { ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -6; comp.ratio.value = 3; comp.release.value = .2;
    master = gain(vol.master); chain(master, comp, ctx.destination);
    sfxBus = gain(vol.sfx); sfxBus.connect(master);
    musBus = gain(muted ? 0 : vol.music); musBus.connect(master);
    musLP = filt('lowpass', 20000, .5); musLP.connect(musBus);
    gtrL = amp(-.75); gtrR = amp(.75);
    bassBus = chain(gain(.8), shaper(2.2), filt('lowpass', 1300), gain(.42), musLP);
    drumBus = gain(.5); drumBus.connect(musLP);
    cleanBus = gain(.8); lead = filt('highpass', 260);
    const dl = ctx.createDelay(1); dl.delayTime.value = .28; const fb = gain(.28), wet = gain(.25);
    cleanBus.connect(lead); lead.connect(musLP); lead.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(musLP);
    makeSfx(); makeDrums();
    const file = []; // notes préparées d'avance, par petits bouts : ni à-coup en jeu, ni premier clic figé
    for (const t of TRACKS) for (const k in t.sec) {
      for (const g of t.sec[k].g) if (g !== '-') file.push([g.slice(-1), t.root + parseInt(g)], ['b', t.root - 12 + parseInt(g)]);
      for (const a of t.sec[k].a) if (a !== '-') file.push(['a', t.root + 12 + (+a)]);
    }
    const prepare = () => { const t0 = performance.now(); while (file.length && performance.now() - t0 < 6) note(...file.shift()); if (file.length) setTimeout(prepare, 12); }; setTimeout(prepare, 60);
    setInterval(tick, 50);
  }

  const ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 }, lastPlay = {}, JUSTE = new Set(['killding', 'ok']), GAMME = [0, 3, 5, 7, 10];
  const api = {
    TRACKS, own, mus, init, loadOwn, addFiles, removeOwn, select, next, mute, current, ear, onTrack() {},
    get ownIdx() { return ownIdx; },
    volumes(v) { Object.assign(vol, v); if (!ctx) return; const t = ctx.currentTime; master.gain.setTargetAtTime(vol.master, t, .03); sfxBus.gain.setTargetAtTime(vol.sfx, t, .03); musBus.gain.setTargetAtTime(muted ? 0 : vol.music, t, .03); },
    muffle(on) { if (ctx) musLP.frequency.setTargetAtTime(on ? 420 : 20000, ctx.currentTime, .12); },
    ton(n) { return 2 ** ((mus.mode === 'game' ? TRACKS[mus.track].root - 38 : 0) / 12 + Math.floor(n / 5) + GAMME[n % 5] / 12); }, // n-ième note de la gamme du morceau
    intensity(v) { mus.want = v; },
    pauseAll(on) { if (!el || mus.mode !== 'own') return; if (on) el.pause(); else if (el.paused && !muted) el.play().catch(() => {}); },
    play(name, pos, v = 1, rate = 1) {
      if (!ctx || !buf[name] || voices > 40) return;
      const now = ctx.currentTime; if (now - (lastPlay[name] || 0) < .025) return; lastPlay[name] = now;
      let pan = 0;
      if (pos) { const dx = pos.x - ear.x, dy = pos.y - ear.y, dz = pos.z - ear.z, d = Math.hypot(dx, dy, dz); v *= Math.max(0, 1 - d / 55) ** 1.6; if (v < .01) return; pan = d > .5 ? (dx * ear.rx + dz * ear.rz) / d * .75 : 0; }
      const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(sfxBus);
      const s = playAt(buf[name], now, p, v * .6, rate * (JUSTE.has(name) ? 1 : .95 + Math.random() * .1)); voices++; s.onended = () => { voices--; p.disconnect(); };
    },
  };
  return api;
})();
