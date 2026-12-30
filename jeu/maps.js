'use strict';
/* HARM - maps : tout est en boîtes [min → max]. Pour en créer une, copie un bloc et change les nombres.
   box(x0,y0,z0, x1,y1,z1, texture, dessus) · lamp/light(x,y,z, …, portée, couleur) · pad(départ → arrivée, sommet) · it(objet, x,y,z) · spawn(x,y,z) · haz(type, hauteur, x0,z0,x1,z1)
   La map tient dans un carré de 64 m (-32 à 32). `race` : points de passage du mode course. */
const MAPS = {
  forge: { name: tr('La Forge'), txt: tr('La classique : lave, galeries et bastion.'), top: 6.5, bossY: 5,
    fog: [.075, .05, .075], sky: [[.1, .05, .09], [.42, .2, .17], [.05, .03, .07]], amb: [.2, .17, .23],
    build({ box, light, lamp, pad, it, spawn, haz }) {
  // sol autour de la fosse
  box(-32, -4, -32, 32, 0, -8, 'wall', 'floor'); box(-32, -4, 8, 32, 0, 32, 'wall', 'floor');
  box(-32, -4, -8, -8, 0, 8, 'wall', 'floor'); box(8, -4, -8, 32, 0, 8, 'wall', 'floor');
  box(-8, -5, -8, 8, -3.5, 8, 'wall');
      haz('lava', -1.4, -8, -8, 8, 8);
  // îlot central et passerelles
  box(-2.5, -3.5, -2.5, 2.5, 0, 2.5, 'trim', 'metal');
  box(-8, -.5, -1.3, -2.5, 0, 1.3, 'trim', 'grate'); box(2.5, -.5, -1.3, 8, 0, 1.3, 'trim', 'grate');
  box(-1.3, -.5, -8, 1.3, 0, -2.5, 'trim', 'grate'); box(-1.3, -.5, 2.5, 1.3, 0, 8, 'trim', 'grate');
  // enceinte
  box(-34, -4, -34, 34, 15, -32, 'wall'); box(-34, -4, 32, 34, 15, 34, 'wall');
  box(-34, -4, -32, -32, 15, 32, 'wall'); box(32, -4, -32, 34, 15, 32, 'wall');
  for (let i = -24; i <= 24; i += 12) { box(i - 1, 5, -32, i + 1, 13, -31.2, 'metal'); box(-32, 4, i - 1, -31.2, 13, i + 1, 'metal'); box(31.2, 2.5, i - 1, 32, 13, i + 1, 'metal'); }
  box(-32, 13, -32, 32, 13.7, -31, 'trim'); box(-32, 13, 31, 32, 13.7, 32, 'trim'); box(-32, 13, -31, -31, 13.7, 31, 'trim'); box(31, 13, -31, 32, 13.7, 31, 'trim');
  // quatre piliers et leur couronne
  for (const x of [-11, 11]) for (const z of [-11, 11]) {
    box(x - 1, 0, z - 1, x + 1, 9, z + 1, 'metal'); box(x - 1.4, 0, z - 1.4, x + 1.4, .5, z + 1.4, 'trim');
    lamp(x - Math.sign(x) * 1.1, 3.4, z, .14, .5, .3, 13, 0xff8a35, 1.25); lamp(x + Math.sign(x) * 1.1, 3.4, z, .14, .5, .3, 13, 0xff8a35, 1.1);
  }
  box(-12, 9, -12, 12, 10, -10, 'trim'); box(-12, 9, 10, 12, 10, 12, 'trim'); box(-12, 9, -10, -10, 10, 10, 'trim'); box(10, 9, -10, 12, 10, 10, 'trim');
  // galerie nord
  box(-32, 4.2, -32, 32, 5, -22, 'trim', 'floor2');
  for (const x of [-26, -10, 0, 10, 26]) box(x - .7, 0, -23.6, x + .7, 4.2, -22.2, 'metal');
  for (let i = 0; i < 9; i++) for (const x of [-20, 16]) box(x, 0, -12 - i - 1, x + 4, .5 + i * .5, -12 - i, 'trim', 'floor2');
  for (const x of [-15, 0, 15]) lamp(x, 4.1, -28, .8, .12, .3, 12, 0xff3320, 1.5, 'lampr');
  for (const x of [-20, 20]) lamp(x, 8, -31.6, .5, .5, .3, 15, 0xffb066, 1.1);
  box(-7, 5, -32, 7, 9, -31.4, 'metal'); light(0, 8, -28, 11, 0x8a5cff, 1);
  box(-14, 5, -22.8, -6, 5.9, -22.2, 'trim'); box(6, 5, -22.8, 14, 5.9, -22.2, 'trim');
  // corniche ouest, son escalier et la passerelle vers la galerie
  box(-32, 0, -10, -24, 4, 14, 'wall', 'floor2'); box(-24.3, 3.5, -10, -23.8, 4.02, 14, 'trim');
  for (let i = 0; i < 7; i++) box(-31, 0, 14 + i, -27, 3.5 - i * .5, 15 + i, 'trim', 'floor2');
  box(-31, 3.9, -22, -27, 4.5, -10, 'trim', 'grate');
  lamp(-31.7, 7.5, 2, .2, .5, .5, 14, 0x55d0ff, 1.1, 'lampb'); lamp(-31.7, 7.5, -18, .2, .5, .5, 11, 0xffb066, 1);
  box(-30, 4, 7, -27.6, 5.6, 9.4, 'crate');
  // terrasse est
  box(20, 0, -12, 32, 2.5, 12, 'wall', 'floor2');
  for (let i = 0; i < 4; i++) box(19 - i, 0, -5, 20 - i, 2 - i * .5, 5, 'trim', 'floor2');
  box(28, 2.5, -11, 31, 4.6, -8, 'crate'); box(28.4, 4.6, -10.6, 30.2, 6, -8.8, 'crate'); box(27, 2.5, 8, 29, 4.1, 10, 'crate');
  lamp(31.7, 6.5, 6, .2, .5, .5, 15, 0x55d0ff, 1.2, 'lampb'); lamp(31.7, 6.5, -6, .2, .5, .5, 13, 0xffb066, 1);
  // bastion sud
  box(-14, 0, 18, -2.5, 5.4, 19, 'wall'); box(2.5, 0, 18, 14, 5.4, 19, 'wall'); box(-2.5, 3.4, 18.1, 2.5, 5.4, 18.9, 'trim');
  box(13, 0, 19, 14, 5.4, 32, 'wall'); box(-14, 0, 19, -13, 5.4, 23, 'wall'); box(-14, 0, 27, -13, 5.4, 32, 'wall'); box(-13.9, 3.4, 23, -13.1, 5.4, 27, 'trim');
  box(-14.4, 5.4, 17.6, 14.4, 6, 32, 'trim', 'floor2');
  for (const x of [-10, -3, 4, 11]) box(x - 1.4, 6, 17.7, x + 1.4, 7, 18.4, 'wall');
  for (const x of [-7, 7]) { box(x - .7, 0, 24.3, x + .7, 5.4, 25.7, 'metal'); }
  lamp(0, 5.3, 22, 1, .12, .3, 14, 0x7dff6a, .9, 'lampg'); lamp(-10, 5.3, 29, .8, .12, .3, 11, 0xffb066, 1); lamp(10, 5.3, 29, .8, .12, .3, 11, 0xffb066, 1);
  for (let i = 0; i < 11; i++) box(14, 0, 20 + i, 17, .5 + i * .5, 21 + i, 'trim', 'floor2');
  light(0, 9.5, 26, 12, 0xffa050, .8); box(-.3, 6, 27.7, .3, 9.3, 28.3, 'metal'); box(-.5, 9.3, 27.5, .5, 10, 28.5, 'lamp').nolight = true;
  // caisses et abris au sol
  box(-18, 0, 12, -15.6, 2.4, 14.4, 'crate'); box(-20, 0, 13, -18.4, 1.5, 14.6, 'crate'); box(23, 0, 20, 26, 2.5, 23, 'crate'); box(26, 0, 21.5, 27.6, 1.4, 23.1, 'crate');
  box(-4, 0, -18, -1.6, 2.2, -15.6, 'crate'); box(4, 0, -17, 8, 1.2, -16, 'metal'); box(20, 0, 15, 21, 5, 16, 'metal'); lamp(20.5, 5.3, 15.5, .4, .3, .4, 12, 0xff8a35, 1.1);
  lamp(-22.5, 6, -14, .3, .3, .3, 10, 0xff8a35, 1); box(-22.7, 0, -14.2, -22.3, 5.7, -13.8, 'metal');
  // lueur de la lave
  for (const x of [-5.2, 5.2]) for (const z of [-5.2, 5.2]) light(x, -.6, z, 10, 0xff5010, 1.25);
  light(26, 5, 27, 12, 0xff8a35, .7);

  pad(-20, 0, 4, -26, 4, 3, 7); pad(20, 0, 27, 9, 6, 25, 9.5); pad(23, 2.5, -9.5, 19, 5, -26, 9); pad(0, 0, -19, 0, 5, -27, 8.4);
  it('w2', 0, 0, -28); it('w3', -28, 4, 0); it('w4', 0, 0, 24); it('w5', 0, 0, 0); it('w6', 28, 2.5, 0); it('w7', 0, 6, 25);
  it('mega', -30, 4, -8); it('quad', 0, 5, -25); it('armor', 29, 2.5, 5); it('armor', 7, 6, 29); it('armor', -29, 5, -29);
  for (const p of [[-28, 0, 27], [28, 0, 28], [13, 0, -5], [-13, 0, 5], [-10, 0, 21], [12, 0, -29], [-28, 5, -25], [26, 2.5, -4]]) it('health', ...p);
  for (const p of [[-12, 0, -29], [10, 0, 21], [-13, 0, -5], [13, 0, 5], [27, 5, -28], [-28, 4, 11], [22, 2.5, 9], [-22, 0, 28], [22, 0, -17], [-8, 6, 29]]) it('ammo', ...p);
  for (const p of [[-28, 0, 29], [28, 0, 17], [-20, 0, -8], [16, 0, 13], [0, 0, -14], [-14, 0, -29], [14, 0, -29], [-22, 5, -29], [22, 5, -29], [29, 2.5, 0], [-28, 4, 5], [-9, 0, 28], [9, 0, 22], [0, 0, 13], [-18, 0, 22], [24, 0, -19]]) spawn(...p);

  it('saw', 0, 10, 11);
  return { cam: [21, 7.5, 3], start: [0, 0, 13, 0], tele: { x: 0, y: 0, z: 30.6, to: new V3(0, 5, -29), yaw: Math.PI }, race: [[0, 0, 0], [27, 2.5, 0], [19, 5, -27], [0, 5, -27], [-29, 4.5, -16], [-27, 4, 0], [9, 6, 25], [0, 0, 24]] };
    } },

  puits: { name: tr('Le Puits'), txt: tr("Trente mètres à grimper au-dessus de la lave."), top: 31, bossY: 6,
    fog: [.06, .05, .11], sky: [[.05, .06, .13], [.2, .18, .4], [.03, .03, .09]], amb: [.19, .18, .27],
    build({ box, light, lamp, pad, it, spawn, haz }) {
      // sol, fosse de lave, enceinte
      box(-22, -4, -22, 22, 0, -7, 'wall', 'floor'); box(-22, -4, 7, 22, 0, 22, 'wall', 'floor'); box(-22, -4, -7, -7, 0, 7, 'wall', 'floor'); box(7, -4, -7, 22, 0, 7, 'wall', 'floor'); box(-7, -5, -7, 7, -3.5, 7, 'wall');
      haz('lava', -1.4, -7, -7, 7, 7);
      box(-24, -4, -24, 24, 46, -22, 'wall'); box(-24, -4, 22, 24, 46, 24, 'wall'); box(-24, -4, -22, -22, 46, 22, 'wall'); box(22, -4, -22, 24, 46, 22, 'wall');
      // colonne centrale et ses plateaux : appuis pour le saut mural
      box(-1.6, -3.5, -1.6, 1.6, 29.2, 1.6, 'metal'); box(-1.4, -.5, -7, 1.4, 0, -1.6, 'trim', 'grate'); box(-1.4, -.5, 1.6, 1.4, 0, 7, 'trim', 'grate');
      for (const y of [9, 15, 21]) { box(-4, y - .6, -4, 4, y, 4, 'trim', 'floor2'); }
      box(-7, 29.2, -7, 7, 30, 7, 'trim', 'floor2'); box(-1, 30, -1, 1, 34, 1, 'metal'); it('saw', 0, 34, 0); for (const x of [-6.6, 6.6]) for (const z of [-6.6, 6.6]) box(x - .4, 30, z - .4, x + .4, 31.6, z + .4, 'metal');
      // corniches nord et sud (6 m, 18 m), est et ouest percées d'une cheminée (12 m, 24 m)
      for (const s of [-1, 1]) {
        const a = s < 0 ? -22 : 14, b = s < 0 ? -14 : 22;
        box(-22, 5.2, a, 22, 6, b, 'trim', 'floor2'); box(-12, 17.2, a, 12, 18, b, 'trim', 'floor2');
        for (const y of [12, 24]) { const i0 = s < 0 ? -18 : 14, i1 = i0 + 4, o0 = s < 0 ? -22 : 18, o1 = o0 + 4; box(i0, y - .8, -12, i1, y, 12, 'trim', 'floor2'); box(o0, y - .8, -12, o1, y, -3, 'trim', 'floor2'); box(o0, y - .8, 3, o1, y, 12, 'trim', 'floor2'); }
        const f0 = s < 0 ? -22 : 18; box(f0, 0, -3.6, f0 + 4, 25, -3, 'metal'); box(f0, 0, 3, f0 + 4, 25, 3.6, 'metal');
        lamp(s * 21.7, 2.5, 0, .2, .4, .6, 13, 0xff8a35, 1.2); lamp(s * 21.7, 10, 0, .2, .4, .6, 12, 0x55d0ff, 1.1, 'lampb'); lamp(s * 21.7, 19, 0, .2, .4, .6, 13, 0xb070ff, 1.2, 'lampv');
        lamp(0, 5.1, s * 18, 1, .12, .3, 14, 0xff8a35, 1.1); lamp(-14, 5.1, s * 18, .8, .12, .3, 12, 0xff3320, 1.2, 'lampr'); lamp(14, 5.1, s * 18, .8, .12, .3, 12, 0xff3320, 1.2, 'lampr');
        lamp(0, 11, s * 21.7, 1.2, .5, .2, 17, 0x7dff6a, .9, 'lampg'); lamp(-15, 9.5, s * 21.7, .5, .5, .2, 13, 0xffb066, 1); lamp(15, 9.5, s * 21.7, .5, .5, .2, 13, 0xffb066, 1);
        lamp(0, 23, s * 21.7, 1.2, .5, .2, 17, 0x55d0ff, 1.1, 'lampb'); lamp(s * 21.7, 29, 8, .2, .5, .5, 16, 0xb070ff, 1.2, 'lampv'); lamp(s * 21.7, 29, -8, .2, .5, .5, 16, 0xb070ff, 1.2, 'lampv');
        lamp(s * 15, 11.1, 8, .3, .12, .8, 12, 0xffb066, 1); lamp(s * 15, 11.1, -8, .3, .12, .8, 12, 0xffb066, 1); light(s * 6, -.6, 0, 10, 0xff5010, 1.2); light(0, -.6, s * 5, 10, 0xff5010, 1.2);
        box(s * 9 - 1, 0, s * 11 - 1, s * 9 + 1, 2, s * 11 + 1, 'crate'); box(s * -6 - 1, 6, s * 20 - 1, s * -6 + 1, 8, s * 20 + 1, 'crate'); box(s * 6 - .8, 18, s * 20 - .8, s * 6 + .8, 19.6, s * 20 + .8, 'crate');
        for (const x of [-20, 20]) box(x - .7, 0, s * 14.6 - .5, x + .7, 5.2, s * 14.6 + .5, 'metal');
      }
      light(0, 34, 0, 18, 0xb090ff, 1.1); light(0, 13, 7, 12, 0xffa050, .8); light(0, 25, -7, 12, 0x55d0ff, .8);
      // tremplins : une double hélice jusqu'au sommet
      pad(12, 0, -10.5, 12, 6, -17, 9); pad(-12, 0, 10.5, -12, 6, 17, 9); pad(18.5, 6, -15.5, 17, 12, -9, 15); pad(-18.5, 6, 15.5, -17, 12, 9, 15);
      pad(15.5, 12, -11, 9.5, 18, -17, 21); pad(-15.5, 12, 11, -9.5, 18, 17, 21); pad(-10, 18, -15.2, -16, 24, -9, 27); pad(10, 18, 15.2, 16, 24, 9, 27); pad(15.2, 24, 0, 4, 30, 0, 33); pad(-15.2, 24, 0, -4, 30, 0, 33);
      it('w2', -10, 0, -18); it('w3', 10, 6, 18); it('w4', 20, 12, 8); it('w5', 0, 6, -18); it('w6', 0, 18, 18); it('w7', 0, 30, -4); it('quad', 0, 30, 4); it('mega', 0, 15, 3); it('armor', -20, 12, -8); it('armor', 0, 18, -19); it('armor', 0, 0, 18);
      for (const p of [[18, 0, 14], [-18, 0, -14], [-16, 6, -18], [16, 6, 18], [16, 12, 5], [-16, 24, 5], [0, 9, 3], [3, 21, 0]]) it('health', ...p);
      for (const p of [[-14, 0, 0], [14, 0, 2], [8, 6, -18], [-8, 6, 16], [-16, 12, -4], [16, 24, -5], [-6, 18, 18], [-3, 9, 0], [5, 30, 5]]) it('ammo', ...p);
      for (const p of [[-18, 0, 18], [18, 0, -18], [18, 0, 10], [-18, 0, -10], [-6, 0, 12], [6, 0, -12], [-18, 6, -18], [18, 6, 18], [4, 6, -16], [-3, 6, 17], [16, 12, 0], [-16, 12, 2], [4, 18, -18], [-4, 18, 18], [16, 24, 5], [-16, 24, -5]]) spawn(...p);
      return { cam: [12.5, 15, 15], start: [-4, 0, 15, -.35], race: [[12, 6, -17], [16, 12, -6], [2, 18, -18], [-16, 24, -5], [-4, 30, 4], [0, 15, -3], [0, 6, 18]] };
    } },

  toits: { name: tr('Les Toits'), txt: tr('Des immeubles, du vide et des néons.'), top: 18.5, bossY: 20,
    fog: [.07, .05, .14], sky: [[.07, .05, .16], [.34, .17, .4], [.04, .03, .11]], amb: [.24, .2, .34],
    build({ box, light, lamp, pad, it, spawn, haz, stairs }) {
      haz('void', -15, -32, -32, 32, 32);
      const T = { A: [-30, -30, -14, -16, 0], B: [-8, -30, 8, -18, 4], C: [14, -30, 30, -16, 8], D: [16, -10, 30, 6, 12], E: [14, 12, 30, 28, 6], F: [-8, 16, 8, 30, 2], G: [-30, 12, -14, 28, 6], H: [-30, -10, -16, 6, 10] };
      const neon = ['lampb', 'lampv', 'lampr', 'lampb', 'lampv', 'lampr', 'lampb', 'lampv'], nc = { lampb: 0x55d0ff, lampv: 0xb070ff, lampr: 0xff3a50 }; let k = 0;
      for (const n in T) { const [x0, z0, x1, z1, y] = T[n], c = neon[k++], sx = Math.sign(-(x0 + x1)), sz = Math.sign(-(z0 + z1));
        box(x0, -18, z0, x1, y - .8, z1, 'wall'); box(x0 - .3, y - .8, z0 - .3, x1 + .3, y, z1 + .3, 'trim', 'floor2');
        // enseigne verticale tournée vers le centre, et lanterne sur le toit
        if (Math.abs(x0 + x1) > 1) { const X = sx > 0 ? x1 : x0; lamp(X + sx * .25, y - 4.5, (z0 + z1) / 2, .15, 2.4, .5, 14, nc[c], 1.3, c); } else { const Z = sz > 0 ? z1 : z0; lamp((x0 + x1) / 2, y - 4.5, Z + sz * .25, .5, 2.4, .15, 14, nc[c], 1.3, c); }
        const px = x0 + (x1 - x0) * .5, pz = (z0 + z1) / 2 - sz * 5; box(px - .15, y, pz - .15, px + .15, y + 3.4, pz + .15, 'metal'); lamp(px, y + 3.7, pz, .35, .3, .35, 15, 0xffa050, 1.35); }
      // tour centrale, son balcon et son sommet
      box(-4, -18, -4, 4, 17.2, 4, 'metal'); box(-8, 7.2, -8, 8, 8, 8, 'trim', 'floor2'); box(-5.5, 17.2, -5.5, 5.5, 18, 5.5, 'trim', 'floor2');
      for (const s of [-1, 1]) { lamp(s * 4.2, 12.5, 0, .15, 2.2, .6, 14, 0xff3a50, 1.2, 'lampr'); lamp(0, 12.5, s * 4.2, .6, 2.2, .15, 14, 0x55d0ff, 1.2, 'lampb'); box(s * 4.6 - .4, 18, -4.9, s * 4.6 + .4, 19, -4.1, 'metal'); box(s * 4.6 - .4, 18, 4.1, s * 4.6 + .4, 19, 4.9, 'metal'); }
      light(0, 22, 0, 13, 0xffc080, 1.1);
      // escaliers de secours
      stairs('x', -14, -8, -25, -21, 0, 4); stairs('x', 8, 14, -25, -21, 4, 8); stairs('z', -16, -10, 21, 25, 8, 12); stairs('x', 14, 8, 20, 24, 6, 2, true); stairs('x', -8, -14, 20, 24, 2, 6, true); stairs('z', 12, 6, -25, -21, 6, 10, true);
      // panneaux publicitaires : pistes de course murale au-dessus du vide
      const sign = (x0, y0, z0, x1, y1, z1, c) => { box(x0, y0, z0, x1, y1, z1, 'metal'); const w = x1 - x0 > z1 - z0; box(x0 - .08, y1, z0 - .08, x1 + .08, y1 + .22, z1 + .08, c).nolight = true; for (let i = 0; i < 3; i++) { const t = (i + .5) / 3; for (const s of [-1, 1]) light(w ? x0 + (x1 - x0) * t : (x0 + x1) / 2 + s * 1.2, y1 + .5, w ? (z0 + z1) / 2 + s * 1.2 : z0 + (z1 - z0) * t, 9, nc[c], .8); } };
      sign(11, 7, -13, 11.6, 14, 10, 'lampb'); sign(-11.6, 6, -10, -11, 13, 13, 'lampv'); sign(-12, 3, -13.3, 9, 9.5, -12.7, 'lampr'); sign(-9, 3, 11.7, 12, 9.5, 12.3, 'lampb');
      // de quoi s'abriter
      for (const [x, y, z, s] of [[-26, 0, -20, 1.1], [-18, 0, -27, .9], [4, 4, -27, 1], [26, 8, -20, 1.2], [18, 8, -28, .8], [27, 12, 2, 1.1], [19, 6, 25, 1], [27, 6, 16, .9], [-4, 2, 27, 1], [-27, 6, 24, 1.2], [-18, 6, 15, .8], [-27, 10, -7, 1], [-19, 10, 3, .8]]) box(x - s, y, z - s, x + s, y + s * 1.6, z + s, pick(['crate', 'metal']));
      pad(-25.5, 0, -17.5, -25, 10, -8, 13); pad(28, 6, 13.5, 28, 12, 3.5, 15); pad(18, 12, -2, 4, 18, -2, 21.5); pad(-18, 10, 0, -4, 18, 2, 21.5); pad(0, 4, -19.5, 3, 8, -6.5, 12); pad(0, 2, 17.5, -3, 8, 6.5, 12); pad(7, 8, 7, 4.4, 18, 4.4, 20.5);
      it('w2', -22, 0, -23); it('w3', 0, 4, -24); it('w4', 0, 2, 24); it('w5', 22, 12, -6); it('w6', -22, 6, 20); it('w7', 0, 18, 0); it('quad', 0, 8, 6); it('mega', 25, 8, -27); it('armor', -28, 10, 4); it('armor', 24, 6, 24); it('armor', -6, 8, -6);
      for (const p of [[-28, 0, -28], [6, 4, -20], [17, 8, -18], [24, 12, 4], [16, 6, 14], [6, 2, 28], [-16, 6, 26], [-20, 10, -4]]) it('health', ...p);
      for (const p of [[-16, 0, -18], [-6, 4, -28], [22, 8, -18], [28, 12, -8], [22, 6, 19], [-6, 2, 18], [-28, 6, 14], [-24, 10, 4], [6, 8, -6], [-4, 18, -3]]) it('ammo', ...p);
      for (const p of [[-28, 0, -18], [-20, 0, -20], [-3, 4, -21], [5, 4, -24], [28, 8, -28], [20, 8, -20], [28, 12, -5], [20, 12, 1], [17, 6, 21], [26, 6, 27], [3, 2, 19], [-6, 2, 24], [-20, 6, 26], [-28, 6, 18], [-28, 10, -2], [-18, 10, -8]]) spawn(...p);
      it('saw', 11.3, 14.2, -1.5);
      return { cam: [27, 24, 6], start: [-25, 0, -26, -2.4], race: [[0, 4, -24], [22, 8, -23], [23, 12, -4], [0, 18, 2], [-23, 10, -2], [-22, 6, 18], [0, 2, 23], [22, 6, 22]] };
    } },
};
