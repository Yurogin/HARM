// Tourne le trailer dans le vrai jeu, image par image. Mode d'emploi : README.md, à côté.
const { chromium } = require('playwright'), { spawn, spawnSync } = require('child_process'), { pathToFileURL } = require('url'), fs = require('fs'), path = require('path');
const { plans, silence, apercu, FIN, SECTIONS, CALME, temps } = require('./temps'), RACINE = path.join(__dirname, '../..'), JEU = path.join(RACINE, 'jeu'), S = path.join(RACINE, 'sortie/trailer'), IMG = path.join(S, 'images'), ICI = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const args = process.argv.slice(2), essai = args.includes('--essai'), choix = args.filter(a => !a.startsWith('--')).flatMap(a => a.split(',')), no = i => String(i).padStart(5, '0') + '.jpg';
for (const n of choix) if (!plans.some(p => p.n === n)) { console.error(`Plan inconnu : ${n}. Plans : ${plans.map(p => p.n).join(' ')}`); process.exit(1); }
if (spawnSync('ffmpeg', ['-version']).error) { console.error('Il manque ffmpeg.'); process.exit(1); }
const ffmpeg = (...a) => new Promise((ok, non) => spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...a], { stdio: 'inherit', cwd: S }).on('close', c => c ? non(new Error('ffmpeg a échoué')) : ok()));

async function filmer(br, { n, f0, f1 }) {
  const N = f1 - f0, pas = essai ? 12 : 1, p = await br.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: essai ? .5 : 1.5, locale: 'fr-FR' }), url = f => pathToFileURL(path.join(JEU, f)).href;
  const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
  await p.route(/googleapis/, r => r.fulfill({ contentType: 'text/css', body: `@font-face{font-family:'VT323';src:url(${url('polices/vt323.woff2')})}@font-face{font-family:'Jacquard 24';src:url(${url('polices/jacquard24.woff2')})}` }));
  await p.addInitScript(ICI('page.js')); await p.goto(url('index.html')); await p.waitForSelector('#main:not([hidden])');
  await p.evaluate(() => Promise.all([document.fonts.load('40px "Jacquard 24"'), document.fonts.load('20px VT323')])); await p.evaluate(() => virtuel()); await p.addScriptTag({ content: ICI('plateau.js') });
  // deux images à blanc, puis on efface les lumières et les éclats d'apparition des ennemis
  await p.evaluate(([n, b]) => { window.BEAT = b; graine(n.length * 97 + n.charCodeAt(0)); opt.rain = true; opt.fps = false; PLANS[n].init(); image(1000 / 60); image(1000 / 60); G.lights.length = 0; FX.clear(); sons = sons.filter(s => s.n === 'roar'); }, [n, temps]);
  for (let i = 0; i < N; i++) {
    const s = await p.evaluate(([n, i, N]) => { TT = i / 60; PLANS[n].pas(i / 60, 1 / 60, i, N / 60); image(1000 / 60); return window.survol; }, [n, i, N]); if (s) await p.mouse.move(s[0], s[1]);
    if (i % pas === 0) await p.screenshot({ path: essai ? path.join(S, 'essai', `${n}-${no(i / pas)}`) : path.join(IMG, no(f0 + i)), type: 'jpeg', quality: 95 });
  }
  fs.writeFileSync(path.join(S, n + '.json'), JSON.stringify(await p.evaluate(() => sons))); await p.close(); console.log(`${n} : ${N} images${erreurs.length ? ', ERREURS : ' + erreurs.slice(0, 2) : ''}`);
  if (essai) await ffmpeg('-i', `essai/${n}-%05d.jpg`, '-vf', `tile=5x${Math.ceil(N / pas / 5)}`, '-frames:v', '1', `essai-${n}.png`);
}

async function sonner(br, quoi) { // rejoue la musique ou les bruitages hors ligne, avec le moteur de son du jeu
  let src = fs.readFileSync(path.join(JEU, 'audio.js'), 'utf8'); const rep = (a, b) => { if (!src.includes(a)) throw new Error('jeu/audio.js a changé, passage introuvable : ' + a); src = src.replace(a, () => b); };
  rep(" || ctx.state !== 'running') return;", ') return;'); rep('hot = mus.intensity > .3', `hot = mus.n >= ${CALME} && mus.n < ${SECTIONS}`); rep('while (mus.next < now + .22) {', `while (mus.n < ${SECTIONS + 3} && mus.next < now + 2.3) {`); rep('mus.step = 0; if (++mus.sec', 'mus.step = 0; mus.n++; if (++mus.sec'); rep('setInterval(tick, 50);', 'window.TICK = tick;'); rep('voices > 40', 'voices > 400');
  src = src.replace(/(Bruine glaciale'\), bpm: )\d+/, '$1184'); // le montage est calé sur ce tempo, même si le jeu en change
  const MUS = quoi === 'musique', ev = MUS ? [] : plans.flatMap(p => JSON.parse(fs.readFileSync(path.join(S, p.n + '.json'))).filter(s => s.t < (p.f1 - p.f0) / 60).map(s => ({ ...s, t: s.t + p.f0 / 60 })));
  const p = await br.newPage(); await p.setContent('<body></body>'); await p.evaluate(s => { window.tr = t => t; const e = document.createElement('script'); e.textContent = s + ';window.Snd = Snd;'; document.body.append(e); }, src);
  const b64 = await p.evaluate(async ([ev, MUS, FIN]) => {
    const sr = 48000, O = OfflineAudioContext; let C; window.AudioContext = function () { return C = new O(2, Math.ceil((FIN + .5) * sr), sr); }; Snd.init(); Snd.volumes({ master: .8, sfx: MUS ? 0 : .8, music: MUS ? .65 : 0 });
    if (MUS) { Object.assign(Snd.mus, { on: true, mode: 'game', track: 0, sec: 0, step: 0, next: 0, n: 0 }); TICK(); for (let q = 2; q < FIN; q += 2) C.suspend(q).then(() => { TICK(); C.resume(); }); }
    else { const g = new Map(); for (const e of ev) { const k = Math.max(1, Math.round(e.t * sr / 128)); g.set(k, [...(g.get(k) || []), e]); }
      for (const [k, l] of g) C.suspend(k * 128 / sr).then(() => { for (const e of l) { const [x, y, z, rx, rz] = e.e; Object.assign(Snd.ear, { x, y, z, rx, rz }); Snd.play(e.n, e.p && { x: e.p[0], y: e.p[1], z: e.p[2] }, e.v, e.r); } C.resume(); }); }
    const out = await C.startRendering(), a = out.getChannelData(0), c = out.getChannelData(1), o = new Float32Array(a.length * 2); for (let i = 0; i < a.length; i++) { o[2 * i] = a[i]; o[2 * i + 1] = c[i]; }
    const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s);
  }, [ev, MUS, FIN]);
  fs.writeFileSync(path.join(S, quoi + '.f32'), Buffer.from(b64, 'base64')); await p.close();
}

async function monter() {
  const brut = f => ['-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', f], [a, b] = silence.map(t => t.toFixed(3)), col = 'out_color_matrix=bt709:out_range=tv,format=yuv420p', fin = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-shortest'], vid = ['-framerate', '60', '-i', 'images/%05d.jpg', '-i', 'mix.wav'];
  await ffmpeg(...brut('musique.f32'), ...brut('bruitages.f32'), '-filter_complex', `[0]volume='if(between(t,${a},${b}),0,1)':eval=frame,asetnsamples=480[m];[1]volume='if(between(t,${a},${b}),1,0.72)':eval=frame[s];[m][s]amix=2:normalize=0,volume=0.95,alimiter=limit=0.84:attack=3:release=80:level=0,afade=t=out:st=${(FIN - .6).toFixed(2)}:d=0.6,atrim=0:${FIN.toFixed(3)}`, '-c:a', 'pcm_s16le', 'mix.wav');
  let l = ''; for (const [n, d, f] of apercu) { const p = plans.find(p => p.n === n); for (let i = d; i < f; i += 5) l += `file 'images/${no(p.f0 + i)}'\nduration 0.083333\n`; } fs.writeFileSync(path.join(S, 'apercu.txt'), l);
  await Promise.all([
    ffmpeg(...vid, '-vf', 'scale=' + col, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '25', '-maxrate', '9M', '-bufsize', '14M', '-c:a', 'aac', '-b:a', '192k', ...fin, 'HARM-trailer.mp4'),
    ffmpeg(...vid, '-vf', "select='not(mod(n,2))',setpts=N/30/TB,scale=1280:720:flags=area:" + col, '-r', '30', '-c:v', 'libx264', '-b:v', '1500k', '-maxrate', '2400k', '-bufsize', '4000k', '-c:a', 'aac', '-b:a', '128k', ...fin, 'trailer.mp4'),
    ffmpeg('-f', 'concat', '-safe', '0', '-i', 'apercu.txt', '-vf', 'scale=640:360:flags=area,fps=12', '-c:v', 'libwebp_anim', '-quality', '62', '-compression_level', '6', '-loop', '0', 'trailer.webp')]);
}

(async () => {
  fs.mkdirSync(IMG, { recursive: true }); fs.mkdirSync(path.join(S, 'essai'), { recursive: true });
  const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), file = plans.filter(p => !choix.length || choix.includes(p.n)).sort((a, b) => b.f1 - b.f0 - a.f1 + a.f0);
  await Promise.all([0, 1, 2, 3].map(async () => { for (let p; p = file.shift();) await filmer(br, p); })); // quatre plans à la fois
  if (essai) { await br.close(); return console.log('Planches : sortie/trailer/essai-*.png'); }
  const manque = plans.filter(p => !fs.existsSync(path.join(S, p.n + '.json')) || !fs.existsSync(path.join(IMG, no(p.f1 - 1)))); if (manque.length) { await br.close(); return console.log('Pas encore de montage, il manque : ' + manque.map(p => p.n).join(' ')); }
  await Promise.all(['musique', 'bruitages'].map(q => sonner(br, q))); await br.close(); await monter(); console.log('Fini : HARM-trailer.mp4, trailer.mp4 et trailer.webp dans sortie/trailer/');
})().catch(e => { console.error(e.message); process.exit(1); });
