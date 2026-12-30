'use strict';
/* HARM - acteurs : modèles, particules, armes, projectiles, monstres, bonus. */
const G = { // état partagé du jeu
  scene: null, time: 0, state: 'menu', diff: 1, mobs: [], shots: [], gibs: [], drops: [], lights: [], pend: [],
  score: 0, combo: 0, comboT: 0, kills: 0, wave: 0, shake: 0, sky: 0,
};
const DIFF = [{ n: tr('Tranquille'), hurt: .55, spd: .85, count: .8 }, { n: tr('Normal'), hurt: 1, spd: 1, count: 1 }, { n: tr('Cauchemar'), hurt: 1.5, spd: 1.2, count: 1.35 }];

// ---------- modèles : listes de blocs [l,h,p, x,y,z, couleur, effilement, émissif, forme] ----------
function meshGeo(list) {
  const P = [], N = [], C = [], Em = [], Fc = [], c = new THREE.Color();
  for (const [w, h, d, x, y, z, col, tap = 1, emi = 0, shape] of list) {
    let g = shape === 'z' ? new THREE.CylinderGeometry(w / 2 * tap, w / 2, d, 8).rotateX(Math.PI / 2) : shape === 'y' ? new THREE.CylinderGeometry(w / 2 * tap, w / 2, h, 7) : new THREE.BoxGeometry(w, h, d);
    const p = g.attributes.position; if (!shape && tap !== 1) for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * tap); p.setZ(i, p.getZ(i) * tap); }
    g = g.toNonIndexed(); g.computeVertexNormals(); c.setHex(col, THREE.LinearSRGBColorSpace);
    const q = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; // cotes de chaque face, pour dessiner ses arêtes
    for (let i = 0; i < q.count; i++) { P.push(q.getX(i) + x, q.getY(i) + y, q.getZ(i) + z); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.r, c.g, c.b); Em.push(emi); const D = shape ? [0, 0] : dims[i / 6 | 0]; Fc.push(t.getX(i) * D[0], t.getY(i) * D[1], D[0], D[1]); }
  }
  const o = new THREE.BufferGeometry(), a = (k, v, s) => o.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); a('position', P, 3); a('normal', N, 3); a('color', C, 3); a('emi', Em, 1); a('fc', Fc, 4); return o;
}
const geoCache = {};
function makeModel(name, spec, scale = 1) {
  const mat = Mat.model(), group = new THREE.Group(), parts = {};
  for (const k in spec) { const [px, py, pz, list, parent] = spec[k], m = new THREE.Mesh(geoCache[name + k] ||= meshGeo(list), mat); m.position.set(px, py, pz); m.userData.base = m.position.clone(); parts[k] = m; (parent ? parts[parent] : group).add(m); }
  group.scale.setScalar(scale); return { group, parts, mat };
}
const SK = 0xb08058, DK = 0x3c3028, RU = 0x8a4a26, IR = 0x6a6462, BN = 0xd8c8a0, BL = 0x7a1812;
const SPEC = {
  grunt: { hips: [0, .85, 0, [[.42, .22, .28, 0, 0, 0, DK]]],
    torso: [0, .1, 0, [[.4, .5, .3, 0, .3, 0, 0x5d5a3a, 1.35], [.44, .16, .36, 0, .42, .02, RU], [.3, .34, .16, 0, .34, -.22, IR]], 'hips'],
    head: [0, .62, 0, [[.26, .26, .28, 0, .13, 0, SK], [.3, .13, .33, 0, .24, 0, IR], [.22, .05, .04, 0, .15, .14, 0xff3a18, 1, 1]], 'torso'],
    armL: [.3, .46, 0, [[.13, .3, .14, 0, -.12, .02, 0x5d5a3a], [.11, .12, .34, -.05, -.27, .18, SK]], 'torso'],
    armR: [-.3, .46, 0, [[.13, .3, .14, 0, -.12, .02, 0x5d5a3a], [.11, .12, .3, .03, -.27, .16, SK], [.09, .14, .72, .08, -.24, .42, IR], [.05, .05, .1, .08, -.22, .8, 0xffa040, 1, 1]], 'torso'],
    legL: [.12, 0, 0, [[.16, .44, .18, 0, -.2, 0, DK], [.15, .4, .17, 0, -.6, 0, RU], [.17, .1, .3, 0, -.8, .06, 0x221a16]], 'hips'],
    legR: [-.12, 0, 0, [[.16, .44, .18, 0, -.2, 0, DK], [.15, .4, .17, 0, -.6, 0, RU], [.17, .1, .3, 0, -.8, .06, 0x221a16]], 'hips'] },
  dog: { torso: [0, .75, 0, [[.5, .5, .75, 0, 0, .2, 0x7d4a34, .8], [.38, .36, .6, 0, -.02, -.4, 0x5e3628], [.12, .22, .16, 0, .28, .3, BN, .1], [.1, .2, .14, 0, .26, .05, BN, .1], [.1, .16, .12, 0, .22, -.2, BN, .1]]],
    head: [0, .12, .62, [[.36, .3, .34, 0, .02, .1, 0x8d543a], [.3, .1, .32, 0, -.0, .38, 0x6e3e2c], [.26, .07, .05, 0, -.06, .53, BN], [.07, .06, .04, .12, .1, .27, 0xffd020, 1, 1], [.07, .06, .04, -.12, .1, .27, 0xffd020, 1, 1], [.08, .24, .08, .17, .22, 0, BN, .2], [.08, .24, .08, -.17, .22, 0, BN, .2]], 'torso'],
    jaw: [0, -.08, .12, [[.27, .08, .4, 0, -.06, .18, BL], [.22, .06, .04, 0, 0, .36, BN]], 'head'],
    legL: [.24, -.1, .42, [[.15, .4, .17, 0, -.16, 0, 0x7d4a34], [.11, .34, .12, 0, -.46, .06, 0x5e3628], [.18, .08, .26, 0, -.61, .14, BN]], 'torso'],
    legR: [-.24, -.1, .42, [[.15, .4, .17, 0, -.16, 0, 0x7d4a34], [.11, .34, .12, 0, -.46, .06, 0x5e3628], [.18, .08, .26, 0, -.61, .14, BN]], 'torso'],
    hindL: [.2, -.06, -.55, [[.17, .42, .24, 0, -.14, 0, 0x5e3628], [.1, .36, .1, 0, -.48, -.06, 0x7d4a34], [.14, .07, .22, 0, -.65, .02, BN]], 'torso'],
    hindR: [-.2, -.06, -.55, [[.17, .42, .24, 0, -.14, 0, 0x5e3628], [.1, .36, .1, 0, -.48, -.06, 0x7d4a34], [.14, .07, .22, 0, -.65, .02, BN]], 'torso'] },
  wraith: { torso: [0, .7, 0, [[.62, .7, .42, 0, .1, 0, 0x4a4466, .8], [.5, .5, .34, 0, -.42, -.04, 0x3a3454, 1.2], [.3, .42, .2, 0, -.82, -.1, 0x2c2742, 1.6], [.2, .3, .06, 0, .16, .21, 0x7dff8a, 1, .8]]],
    head: [0, .5, .06, [[.34, .38, .34, 0, .16, 0, 0x5a5378, .7], [.22, .12, .05, 0, .16, .17, 0x14101e], [.06, .06, .03, .06, .17, .2, 0x9dffa0, 1, 1], [.06, .06, .03, -.06, .17, .2, 0x9dffa0, 1, 1], [.1, .34, .1, .17, .4, -.04, BN, .1], [.1, .34, .1, -.17, .4, -.04, BN, .1]], 'torso'],
    armL: [.38, .3, 0, [[.13, .5, .14, .05, -.2, .04, 0x4a4466, 1.3], [.09, .3, .09, .06, -.52, .14, BN]], 'torso'], armR: [-.38, .3, 0, [[.13, .5, .14, -.05, -.2, .04, 0x4a4466, 1.3], [.09, .3, .09, -.06, -.52, .14, BN]], 'torso'] },
  ogre: { hips: [0, .95, 0, [[.62, .34, .46, 0, 0, 0, DK], [.36, .5, .06, 0, -.14, .25, RU]]],
    torso: [0, .14, 0, [[.78, .62, .6, 0, .32, .02, 0xa06a48, 1.2], [.6, .34, .16, 0, .22, .31, 0xb87c56], [.98, .2, .5, 0, .62, -.02, RU, .8], [.12, .7, .08, .2, .36, .33, IR], [.12, .7, .08, -.2, .36, .33, IR]], 'hips'],
    head: [0, .72, .1, [[.34, .32, .34, 0, .14, 0, 0xa06a48], [.36, .12, .1, 0, .0, .16, IR], [.07, .05, .03, .09, .18, .18, 0xffb030, 1, 1], [.07, .05, .03, -.09, .18, .18, 0xffb030, 1, 1]], 'torso'],
    armL: [.56, .56, 0, [[.24, .46, .26, 0, -.18, 0, 0xa06a48], [.2, .22, .44, 0, -.42, .16, 0xb87c56], [.3, .3, .5, 0, -.42, .46, IR, 1, 0, 'z'], [.2, .2, .04, 0, -.42, .72, 0x1a1210, 1, 0, 'z']], 'torso'],
    armR: [-.56, .56, 0, [[.24, .46, .26, 0, -.18, 0, 0xa06a48], [.2, .22, .44, 0, -.42, .16, 0xb87c56], [.2, .26, .3, 0, -.42, .48, RU], [.06, .22, .9, 0, -.42, 1, 0xa8a8a8]], 'torso'],
    legL: [.2, -.1, 0, [[.28, .46, .3, 0, -.18, 0, DK], [.24, .42, .26, 0, -.58, 0, 0xa06a48], [.27, .12, .42, 0, -.79, .07, 0x221a16]], 'hips'], legR: [-.2, -.1, 0, [[.28, .46, .3, 0, -.18, 0, DK], [.24, .42, .26, 0, -.58, 0, 0xa06a48], [.27, .12, .42, 0, -.79, .07, 0x221a16]], 'hips'] },
  golem: { hips: [0, 1.15, 0, [[.7, .4, .6, 0, 0, 0, 0x9c938a]]],
    torso: [0, .2, 0, [[.8, .8, .66, 0, .4, 0, 0xb4aca2, 1.45], [1.3, .3, .7, 0, .88, -.04, 0xc6beb4, .7], [.3, .3, .1, 0, .5, .44, 0x70c8ff, 1, 1]], 'hips'],
    head: [0, .95, .3, [[.42, .4, .36, 0, .08, 0, 0xb4aca2], [.36, .2, .1, 0, -.02, .2, BL], [.32, .05, .06, 0, .05, .23, BN], [.32, .05, .06, 0, -.09, .23, BN]], 'torso'],
    armL: [.76, .8, 0, [[.32, .7, .36, .02, -.28, 0, 0xb4aca2], [.28, .7, .3, .02, -.86, .12, 0x9c938a, 1.25], [.08, .3, .08, .1, -1.32, .2, BN, 1], [.08, .3, .08, -.06, -1.32, .2, BN, 1]], 'torso'],
    armR: [-.76, .8, 0, [[.32, .7, .36, -.02, -.28, 0, 0xb4aca2], [.28, .7, .3, -.02, -.86, .12, 0x9c938a, 1.25], [.08, .3, .08, -.1, -1.32, .2, BN, 1], [.08, .3, .08, .06, -1.32, .2, BN, 1]], 'torso'],
    legL: [.24, -.1, 0, [[.36, .56, .4, 0, -.24, 0, 0xb4aca2], [.32, .5, .34, 0, -.72, 0, 0x9c938a], [.38, .14, .5, 0, -.97, .08, BN]], 'hips'], legR: [-.24, -.1, 0, [[.36, .56, .4, 0, -.24, 0, 0xb4aca2], [.32, .5, .34, 0, -.72, 0, 0x9c938a], [.38, .14, .5, 0, -.97, .08, BN]], 'hips'] },
  boss: { torso: [0, 1.7, 0, [[1.5, 1.6, 1.2, 0, .2, 0, 0x5a2c1c, .8], [1.1, 1, .9, 0, -.9, 0, 0x402016, 1.3], [.6, .9, .5, 0, -1.6, -.1, 0x2c1610, 1.6], [.7, .7, .2, 0, .3, .55, 0xff6a18, 1, 1], [.14, 1.1, .3, .28, .3, .62, IR], [.14, 1.1, .3, -.28, .3, .62, IR], [1.9, .36, 1, 0, .95, 0, IR, .7]]],
    head: [0, 1.15, .2, [[.7, .7, .7, 0, .3, 0, BN, .8], [.18, .14, .06, .17, .32, .33, 0xff3010, 1, 1], [.18, .14, .06, -.17, .32, .33, 0xff3010, 1, 1], [.4, .16, .1, 0, 0, .33, 0x201008], [.18, .9, .2, .42, .75, -.05, 0x3a2018, .1], [.18, .9, .2, -.42, .75, -.05, 0x3a2018, .1]], 'torso'],
    armL: [1.1, .7, 0, [[.4, .9, .45, .1, -.35, 0, 0x5a2c1c], [.6, .6, 1.3, .1, -.95, .45, IR, 1, 0, 'z'], [.42, .42, .06, .1, -.95, 1.12, 0xff7a20, 1, 1, 'z']], 'torso'],
    armR: [-1.1, .7, 0, [[.4, .9, .45, -.1, -.35, 0, 0x5a2c1c], [.6, .6, 1.3, -.1, -.95, .45, IR, 1, 0, 'z'], [.42, .42, .06, -.1, -.95, 1.12, 0xff7a20, 1, 1, 'z']], 'torso'] },
};
const GUN = { // canon vers -z
  1: [[.05, .05, .62, 0, .02, -.32, 0x55504c, 1, 0, 'z'], [.07, .06, .26, 0, -.035, -.34, 0x7a4a26], [.08, .11, .3, 0, 0, .06, 0x6a6058], [.07, .13, .22, 0, -.06, .26, 0x6a3e20]],
  2: [[.065, .065, .52, .036, .03, -.28, 0x625c56, 1, 0, 'z'], [.065, .065, .52, -.036, .03, -.28, 0x625c56, 1, 0, 'z'], [.13, .08, .24, 0, -.03, -.24, 0x84502a], [.15, .14, .26, 0, 0, .1, 0x7a4a2c], [.1, .15, .2, 0, -.07, .28, 0x6a3e20]],
  3: [[.18, .16, .4, 0, 0, .06, 0x5d5a50], [.045, .045, .5, .05, .05, -.32, 0x8a8480, 1, 0, 'z'], [.045, .045, .5, -.05, .05, -.32, 0x8a8480, 1, 0, 'z'], [.045, .045, .5, .05, -.04, -.32, 0x8a8480, 1, 0, 'z'], [.045, .045, .5, -.05, -.04, -.32, 0x8a8480, 1, 0, 'z'], [.17, .17, .05, 0, 0, -.4, RU], [.06, .1, .16, .11, .02, .06, 0xc09040]],
  4: [[.15, .15, .42, 0, .02, -.22, 0x4f5a42, 1, 0, 'z'], [.11, .11, .02, 0, .02, -.435, 0x0c0a08, 1, 0, 'z'], [.2, .2, .2, 0, 0, .06, 0x6a6058, 1, 0, 'z'], [.08, .14, .24, 0, -.08, .24, 0x6a3e20]],
  5: [[.14, .14, .78, 0, .03, -.22, 0x57534f, 1, 0, 'z'], [.17, .17, .05, 0, .03, -.58, 0x9a5a30, 1, 0, 'z'], [.16, .16, .04, 0, .03, -.34, 0x9a5a30, 1, 0, 'z'], [.11, .11, .02, 0, .03, -.611, 0x0c0a08, 1, 0, 'z'], [.17, .16, .26, 0, .02, .02, 0x6a625a], [.19, .05, .18, 0, .11, .02, 0x8a4a26], [.05, .1, .22, 0, -.08, -.2, 0x6a3e20], [.03, .05, .1, 0, .15, -.1, 0xffa040, 1, .7]],
  6: [[.14, .13, .34, 0, 0, .1, 0x55606a], [.05, .05, .44, 0, .03, -.26, 0x8ad8ff, 1, .9, 'z'], [.03, .16, .4, .08, .03, -.24, 0x4a4a52], [.03, .16, .4, -.08, .03, -.24, 0x4a4a52], [.2, .05, .05, 0, .1, -.4, 0x9a8a50], [.2, .05, .05, 0, .1, -.16, 0x9a8a50]],
  7: [[.09, .1, .5, 0, 0, .08, 0x3e4a40], [.025, .05, .7, .045, .03, -.4, 0x8a8a84], [.025, .05, .7, -.045, .03, -.4, 0x8a8a84], [.03, .025, .6, 0, .03, -.34, 0x9dff70, 1, 1], [.05, .06, .2, 0, .1, .02, 0x2c2c2c], [.11, .05, .06, 0, .03, -.7, RU]],
};

// ---------- particules et effets ----------
const FX = (() => {
  const MAX = 2600, pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 3), size = new Float32Array(MAX), P = Array.from({ length: MAX }, () => ({ life: 0 }));
  let head = 0, pts, decals = [], dHead = 0, flashes = [], beams = [], rain, rainD;
  const RN = 700;
  function init(scene) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 240 } }, vertexShader: 'attribute vec3 color;attribute float size;varying vec3 vC;uniform float uH;void main(){vC=color;vec4 m=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=size<=0.?0.:clamp(size*uH/max(.1,-m.z),1.,uH*.05);}', fragmentShader: 'varying vec3 vC;void main(){gl_FragColor=vec4(vC,1.);}' })); pts.frustumCulled = false; scene.add(pts); api.pts = pts;
    const dg = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 160; i++) { const m = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.visible = false; scene.add(m); decals.push(m); }
    const bg = new THREE.IcosahedronGeometry(1, 1); for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; scene.add(m); flashes.push({ m, t: 0 }); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RN * 6), 3)); rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ depthWrite: false, color: 0x9a94b0, transparent: true, opacity: .34 })); rain.frustumCulled = false; scene.add(rain); rainD = Array.from({ length: RN }, () => ({ x: 0, y: -99, z: 0 }));
  }
  const one = (x, y, z, vx, vy, vz, r, g, b, s, life, grav = 1) => { const p = P[head]; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = life; p.g = grav; const i = head; col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b; p.s = s; p.L = life; size[i] = s; head = (head + 1) % MAX; };
  function burst(p, n, spd, cols, s = .07, life = .7, grav = 1, dir) { for (let i = 0; i < n; i++) { const c = pick(cols), a = rnd(6.283), u = rnd(-1, 1), q = Math.sqrt(1 - u * u), v = spd * rnd(.2, 1), k = rnd(.7, 1); one(p.x, p.y, p.z, Math.cos(a) * q * v + (dir ? dir.x * spd : 0), u * v + (dir ? dir.y * spd : 0), Math.sin(a) * q * v + (dir ? dir.z * spd : 0), (c >> 16 & 255) / 255 * k, (c >> 8 & 255) / 255 * k, (c & 255) / 255 * k, s * rnd(.6, 1.4), life * rnd(.4, 1), grav); } }
  const FIRE = [0xffe0a0, 0xffa030, 0xff6010, 0x903010, 0x403030], BLOOD = [0x9a1410, 0x7a0c0a, 0xb82018];
  const _v = new V3();
  function decal(p, n, s, c, a) { const m = decals[dHead]; dHead = (dHead + 1) % decals.length; m.position.copy(p).addScaledVector(n, .012 + dHead * .00006); m.lookAt(_v.copy(m.position).add(n)); m.rotateZ((Math.random() * 4 | 0) * 1.5708); m.scale.setScalar(s); m.material.color.setHex(c, THREE.LinearSRGBColorSpace); m.material.opacity = a; m.visible = true; }
  function flash(p, r, c, t = .2) { const f = flashes.reduce((a, b) => a.t < b.t ? a : b); f.t = f.T = t; f.r = r; f.m.position.copy(p); f.m.material.color.setHex(c, THREE.LinearSRGBColorSpace); f.m.rotation.set(rnd(6), rnd(6), 0); f.m.visible = true; }
  function light(p, r, c, i, t) { G.lights.push({ p: p.clone(), r, c: [(c >> 16 & 255) / 255 * i, (c >> 8 & 255) / 255 * i, (c & 255) / 255 * i], t, T: t }); }
  const DUST = [0x9c8470, 0x77605c, 0x55424c];
  function dust(p, n, spd = 1.2) { for (let i = 0; i < n; i++) { const t = rnd(6.283), v = spd * rnd(.5, 1), c = pick(DUST); one(p.x + Math.cos(t) * .2, p.y + .06, p.z + Math.sin(t) * .2, Math.cos(t) * v, rnd(.3, .9), Math.sin(t) * v, (c >> 16) / 255, (c >> 8 & 255) / 255, (c & 255) / 255, .075, rnd(.25, .5), .12); } }
  function boom(p, r, small) { burst(p, small ? 26 : 70, small ? 6 : 11, FIRE, .13, .8, .5); flash(p, r * .5, 0xffa040, .22); light(p, r * 2.6, 0xffa040, 2.6, .4); Snd.play('boom', p, small ? .6 : 1, small ? 1.4 : 1); }
  function beam(a, b, c, w, t) { const g = new THREE.CylinderGeometry(w, w, 1, 5, 1, true).rotateX(Math.PI / 2), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.material.color.setHex(c, THREE.LinearSRGBColorSpace); m.position.copy(a).lerp(b, .5); m.lookAt(b); m.scale.z = a.distanceTo(b); G.scene.add(m); beams.push({ m, t, T: t }); }
  function zig(a, b, c, w, t) { const n = Math.max(2, Math.min(9, a.distanceTo(b) / 2.2 | 0)); let q = a.clone(); for (let i = 1; i <= n; i++) { const r = a.clone().lerp(b, i / n); if (i < n) r.add(_v.set(rnd(-.25, .25), rnd(-.25, .25), rnd(-.25, .25))); beam(q, r, c, w, t); q = r; } }
  function update(dt, cam) {
    for (let i = 0; i < MAX; i++) { const p = P[i]; if (p.life <= 0) { size[i] = 0; continue; } p.life -= dt; p.vy -= GRAV * .6 * p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.vy < 0 && p.y < World.roofAt(p.x, p.z) && p.y > World.roofAt(p.x, p.z) - .5) { p.vy *= -.3; p.vx *= .5; p.vz *= .5; p.y = World.roofAt(p.x, p.z) + .02; } size[i] = p.s * Math.min(1, p.life / p.L * 1.8); pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; }
    for (const k of ['position', 'color', 'size']) pts.geometry.attributes[k].needsUpdate = true;
    for (const f of flashes) if (f.t > 0) { f.t -= dt; const k = 1 - f.t / f.T; f.m.scale.setScalar(f.r * (.4 + k)); f.m.material.opacity = (1 - k) * .9; f.m.visible = f.t > 0; }
    for (let i = beams.length; i--;) { const b = beams[i]; b.t -= dt; if (b.t <= 0) { G.scene.remove(b.m); b.m.geometry.dispose(); b.m.material.dispose(); beams.splice(i, 1); } else b.m.material.opacity = b.t / b.T; }
    for (let i = G.lights.length; i--;) if ((G.lights[i].t -= dt) <= 0) G.lights.splice(i, 1);
    rain.visible = api.rainOn; if (!api.rainOn) return;
    const a = rain.geometry.attributes.position.array;
    for (let i = 0; i < RN; i++) { const d = rainD[i]; d.y -= 26 * dt; d.x += 2.5 * dt; const h = World.roofAt(d.x, d.z);
      if (d.y < h || Math.abs(d.x - cam.x) > 19 || Math.abs(d.z - cam.z) > 19) { if (d.y < h && d.y > h - 1.5 && h < 20 && Math.random() < .12) one(d.x, h + .04, d.z, rnd(-.5, .5), 1.4, rnd(-.5, .5), .5, .48, .6, .03, .18); d.x = cam.x + rnd(-18, 18); d.z = cam.z + rnd(-18, 18); d.y = cam.y + rnd(2, 16); if (d.y < World.roofAt(d.x, d.z)) d.y = -99; }
      a.set([d.x, d.y, d.z, d.x - .06, d.y + .62, d.z], i * 6); }
    rain.geometry.attributes.position.needsUpdate = true;
  }
  function clear() { for (const d of decals) d.visible = false; for (const p of P) p.life = 0; }
  const api = { init, one, burst, dust, decal, flash, light, boom, beam, zig, update, clear, FIRE, BLOOD, rainOn: true };
  return api;
})();

// ---------- joueur ----------
const EYE = 1.42, pl = { pos: new V3(0, 0, 13), vel: new V3(), r: .42, h: 1.75, yaw: 0, pitch: 0, hp: 100, armor: 0, ground: false, stepUp: 0, w: 1, lastW: 1, has: {}, ammo: {}, cd: 0, sw: 0, kick: 0, quad: 0, dash: 2, dashT: 0, jumpT: 9, air: 0, hurtT: 0, lavaT: 0, alive: true, isPlayer: true, teleT: 0, eyeH: 1.42, dj: true, saw: 0, sawM: null, sawEnd: 0, sawT: 0, wr: null };
const eye = () => new V3(pl.pos.x, pl.pos.y + pl.eyeH, pl.pos.z);
const aim = () => new V3(-Math.sin(pl.yaw) * Math.cos(pl.pitch), Math.sin(pl.pitch), -Math.cos(pl.yaw) * Math.cos(pl.pitch));
const AMMO = { shell: [tr('Cartouches'), 60, 16], nail: [tr('Clous'), 150, 40], rock: [tr('Roquettes'), 30, 6], cell: [tr('Cellules'), 120, 30] };
const WEAPONS = {
  1: { n: tr('Fusil à pompe'), s: tr('Pompe'), ammo: 'shell', use: 1, cd: .5, kick: .09, snd: 'shotgun', give: 25 },
  2: { n: tr('Canon scié'), s: tr('Scié'), ammo: 'shell', use: 2, cd: .72, kick: .2, snd: 'ssg', give: 10 },
  3: { n: tr('Cloueuse'), s: tr('Clous'), ammo: 'nail', use: 1, cd: .09, kick: .035, snd: 'nail', give: 60 },
  4: { n: tr('Lance-grenades'), s: tr('Grenade'), ammo: 'rock', use: 1, cd: .6, kick: .14, snd: 'glaunch', give: 6 },
  5: { n: tr('Lance-roquettes'), s: tr('Roquette'), ammo: 'rock', use: 1, cd: .72, kick: .2, snd: 'rocket', give: 8 },
  6: { n: tr('Arc foudroyant'), s: tr('Foudre'), ammo: 'cell', use: 1, cd: .06, kick: .015, snd: 'zap', give: 60 },
  7: { n: 'Railgun', s: 'Rail', ammo: 'cell', use: 10, cd: 1.25, kick: .26, snd: 'rail', give: 40 },
};
function rayMobs(o, d, max, pad = .08, skip) { // rayon contre les monstres
  let best = null, bt = max;
  for (const m of G.mobs) { if (m.dead || m === skip) continue; const r = m.r + pad; let t0 = 0, t1 = bt;
    for (const [a, lo, hi] of [['x', m.pos.x - r, m.pos.x + r], ['y', m.pos.y - pad, m.pos.y + m.h + pad], ['z', m.pos.z - r, m.pos.z + r]]) { const i = 1 / (d[a] || 1e-9), u = (lo - o[a]) * i, v = (hi - o[a]) * i; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
    if (t0 <= t1 && t0 < bt) { bt = t0; best = m; } }
  return { m: best, t: bt };
}
const FXW = { t: 0 };
function hitscan(o, d, max, dmg, kb, spark = true) {
  const w = World.ray(o.x, o.y, o.z, d.x, d.y, d.z, max), wt = w.t, wh = w.hit, n = w.n.clone(), h = rayMobs(o, d, wt), end = o.clone().addScaledVector(d, h.t);
  if (h.m) { FX.burst(end, 5, 3, FX.BLOOD, .06, .5); hurtMob(h.m, dmg, pl, d.clone().multiplyScalar(kb), end); }
  else if (wh && spark) { FX.burst(end, 4, 3, [0xffd080, 0x908070, 0x605040], .045, .35, 1); FX.decal(end, n, .12, 0x120c08, .8); if (Math.random() < .35) Snd.play('ric', end, .6); }
  return { end, m: h.m, n, hit: wh };
}
function fire() {
  const W = WEAPONS[pl.w], o = eye(), d = aim(), R = new V3(Math.cos(pl.yaw), 0, -Math.sin(pl.yaw)), U = new V3().crossVectors(R, d);
  if (pl.ammo[W.ammo] < W.use) { Snd.play('empty', null, .5); pl.cd = .25; const alt = [5, 7, 6, 2, 3, 4, 1].find(k => pl.has[k] && pl.ammo[WEAPONS[k].ammo] >= WEAPONS[k].use); if (alt && G.opt.autoswitch) swap(alt); else if (!alt) { if (G.time - (G.noAmmoT || -9) > 4) { UI.toast(tr('Plus de munitions : cherche les caisses')); G.noAmmoT = G.time; } } return; }
  pl.ammo[W.ammo] -= W.use; pl.cd = W.cd; pl.kick = Math.min(.3, pl.kick + W.kick); pl.fireT = .06; Snd.play(W.snd, null, pl.w === 6 ? .4 : .85); if (pl.quad > 0) Snd.play('hit', null, .5, .4);
  G.shake = Math.max(G.shake, W.kick * 1.4); FX.light(o.clone().addScaledVector(d, .8), pl.w === 6 ? 9 : 7, pl.w === 6 ? 0x80d0ff : pl.w === 7 ? 0x90ff70 : 0xffb060, 1.2, .08);
  const muz = o.clone().addScaledVector(d, .7).addScaledVector(R, .2).addScaledVector(U, -.18);
  const spread = (n, s, dmg, kb) => { for (let i = 0; i < n; i++) { const a = rnd(6.283), q = Math.sqrt(Math.random()) * s; hitscan(o, d.clone().addScaledVector(R, Math.cos(a) * q).addScaledVector(U, Math.sin(a) * q * .7).normalize(), 90, dmg, kb); } };
  const aimPt = () => { const w = World.ray(o.x, o.y, o.z, d.x, d.y, d.z, 90).t, m = rayMobs(o, d, w); return o.clone().addScaledVector(d, Math.max(3, m.t)); }; // le projectile converge vers le viseur
  if (G.mp && (pl.w < 3 || pl.w > 5)) tellShot(pl.w, muz, aimPt());
  if (pl.w === 1) spread(7, .045, 5, .35);
  if (pl.w === 2) spread(16, .12, 5, .5);
  if (pl.w === 3) { pl.side = -(pl.side || 1); const s = muz.addScaledVector(R, pl.side * .05 - .1); shoot('nail', s, aimPt().sub(s).normalize().multiplyScalar(48), pl); }
  if (pl.w === 4) shoot('grenade', o.clone().addScaledVector(d, .4), d.clone().multiplyScalar(19).add(new V3(0, 4.5, 0)), pl);
  if (pl.w === 5) { const s = o.clone().addScaledVector(d, .3).addScaledVector(U, -.1); shoot('rocket', s, aimPt().sub(s).normalize().multiplyScalar(31), pl); }
  if (pl.w === 6) { const h = hitscan(o, d, 24, 13, .5, false); FX.zig(muz, h.end, 0x70c8ff, .025, .07); FX.beam(muz, h.end, 0xc0f0ff, .012, .05); if (h.hit || h.m) { FX.burst(h.end, 3, 4, [0xc0f0ff, 0x60b0ff], .05, .25); FX.light(h.end, 5, 0x70c8ff, 1, .07); } if (h.hit && !h.m && Math.random() < .3) FX.decal(h.end, h.n, .2, 0x0a0a10, .6); }
  if (pl.w === 7) { const w = World.ray(o.x, o.y, o.z, d.x, d.y, d.z, 120), wt = w.t, n = w.n.clone(), end = o.clone().addScaledVector(d, wt); let q = 0; const seen = []; for (;;) { const h = (() => { const live = G.mobs.filter(m => !seen.includes(m)), all = G.mobs; G.mobs = live; const r = rayMobs(o, d, wt, .12); G.mobs = all; return r; })(); if (!h.m || q++ > 8) break; seen.push(h.m); const p = o.clone().addScaledVector(d, h.t); FX.burst(p, 12, 5, FX.BLOOD, .08); hurtMob(h.m, 110, pl, d.clone().multiplyScalar(6), p); } if (q >= 2) UI.medal(q + tr(' en enfilade')); FX.beam(muz, end, 0x70ff50, .04, .7); FX.beam(muz, end, 0xf0fff0, .015, .35); const L = muz.distanceTo(end); for (let t = 0; t < L; t += .35) { const a = t * 2.4, p = muz.clone().lerp(end, t / L); FX.one(p.x + R.x * Math.cos(a) * .12, p.y + Math.sin(a) * .12, p.z + R.z * Math.cos(a) * .12, R.x * Math.cos(a) * .3, Math.sin(a) * .3, R.z * Math.cos(a) * .3, .5, 1, .4, .035, .8, 0); } FX.decal(end, n, .35, 0x101808, .8); FX.burst(end, 16, 6, [0xa0ff80, 0xf0fff0], .06, .4); }
}
function tellShot(w, a, b) { if (!G.mp) return; if (w === 6 && G.time - (pl.lgT || 0) < .1) return; pl.lgT = G.time; Net.ev('z', w, ...[a.x, a.y, a.z, b.x, b.y, b.z].map(r2)); }
function swap(n) { if (!pl.has[n] || n === pl.w) return; pl.lastW = pl.w; pl.w = n; pl.sw = .14; pl.cd = Math.min(pl.cd, .12); }

// ---------- projectiles ----------
// ---------- tronçonneuse : une charge, une ruée, un mort ----------
GUN[8] = [[.17, .17, .3, 0, 0, .1, 0xc85a24], [.18, .05, .18, 0, .09, .1, 0xec8a34], [.05, .15, .86, 0, .01, -.46, 0xc4ad88], ...[...Array(9)].flatMap((_, i) => [[.055, .035, .05, 0, .1, -.08 - i * .095, 0xecdcb4], [.055, .035, .05, 0, -.08, -.1 - i * .095, 0x9c8470]]), [.055, .13, .05, 0, .01, -.9, 0xecdcb4], [.25, .045, .045, 0, .15, .02, 0x3a2c3e], [.045, .12, .045, .11, .09, .02, 0x3a2c3e], [.045, .12, .045, -.11, .09, .02, 0x3a2c3e]];
function sawTarget() { const o = eye(), d = aim(); let best = null, bs = .84; for (const m of G.mobs) { if (m.dead || m.tele > 0) continue; const c = new V3(m.pos.x, m.pos.y + m.h * .55, m.pos.z), l = c.distanceTo(o); if (l > 11 + m.r) continue; const k = c.clone().sub(o).normalize().dot(d); if (k > bs && World.see(o, c)) { bs = k; best = m; } } return best; }
function gainSaw(t) { if (pl.saw >= 3) return; pl.saw++; UI.medal(t || tr('Tronçonneuse prête')); Snd.play('saw', null, .6, 1.2); }
function sawGo() { if (!pl.alive || G.state !== 'play' || pl.sawM || pl.sawEnd > 0) return; if (!pl.saw) return UI.toast(G.mode === 'race' ? tr('Pas de tronçonneuse en course') : tr('Pas de tronçonneuse : trouve-la ou enchaîne les kills')); const m = sawTarget(); if (!m) { Snd.play('saw', null, .4, 1.4); return; } pl.saw--; pl.sawM = m; pl.sawT = .7; pl.dashT = 0; Snd.play('saw', null, 1); if (G.mp) Net.ev('z', 8, r2(pl.pos.x), r2(pl.pos.y), r2(pl.pos.z), 0, 0, 0); }
function sawMove(dt) { // la ruée remplace les déplacements ; intouchable pendant l'action
  const m = pl.sawM; pl.sawT -= dt; if (m.dead || pl.sawT <= 0) { pl.sawM = null; if (!m.dead) pl.saw++; pl.vel.multiplyScalar(.3); return; }
  const d = _d.set(m.pos.x - pl.pos.x, m.pos.y + (m.type === 'boss' ? 1 : 0) - pl.pos.y, m.pos.z - pl.pos.z), l = d.length(); const ty = Math.atan2(-d.x, -d.z) - pl.yaw; pl.yaw += Math.atan2(Math.sin(ty), Math.cos(ty)) * Math.min(1, dt * 18);
  if (l < m.r + pl.r + 1) {
    const at = new V3(m.pos.x, m.pos.y + m.h * .6, m.pos.z); pl.sawM = null; pl.sawEnd = .45; pl.vel.multiplyScalar(.12); pl.vel.y = 3; pl.dj = true; FX.burst(at, 50, 8, FX.BLOOD, .1, 1); G.shake = Math.max(G.shake, .7); Snd.play('gib', at, .4); Snd.play('tranche', null, .75); hitstop(.09);
    const total = [...new Set(Object.keys(pl.has).map(w => WEAPONS[w].ammo))].reduce((s, k, i, A) => s + pl.ammo[k] / AMMO[k][1] / A.length, 0), kind = total < .4 ? 'am' : pl.armor < 90 ? 'ar' : 'am'; // ce qui manque le plus
    for (let i = 0; i < 12; i++) addDrop(kind, at.x, at.y, at.z); UI.medal(kind === 'ar' ? tr('Débité : armure') : tr('Débité : munitions')); hurtMob(m, m.type === 'boss' ? 900 : 9999, pl, null, at);
  } else { pl.vel.copy(d.multiplyScalar(1 / l * 36)); pl.ground = false; World.move(pl, dt); }
}
const SHOT = {
  nail: { list: [[.05, .05, .4, 0, 0, 0, 0xd0c0a0, 1, .5]], dmg: 11, r: .04, life: 2 },
  grenade: { list: [[.2, .2, .2, 0, 0, 0, 0x5a6a48, 1, 0, 'z'], [.21, .05, .06, 0, 0, 0, 0xff5020, 1, 1]], dmg: 125, rad: 4.8, r: .1, life: 2.4, grav: 1, bounce: .5, trail: 1 },
  rocket: { list: [[.13, .13, .42, 0, 0, 0, 0x8a4a2a, 1, 0, 'z'], [.3, .03, .1, 0, 0, -.18, IR], [.03, .3, .1, 0, 0, -.18, IR], [.1, .1, .1, 0, 0, -.26, 0xffd070, 1, 1]], dmg: 110, rad: 4.2, r: .06, life: 6, trail: 2, light: 0xff9040 },
  bolt: { list: [[.07, .07, .55, 0, 0, 0, 0xff7030, 1, 1]], dmg: 9, r: .07, life: 4, light: 0xff6020 },
  spit: { list: [[.22, .22, .22, 0, 0, 0, 0x8aff80, 1, 1], [.12, .12, .4, 0, 0, -.2, 0x40b050, 1, 1]], dmg: 13, r: .12, life: 5, light: 0x60ff60, trail: 3 },
  ogren: { list: [[.24, .24, .24, 0, 0, 0, 0x6a5a48, 1, 0, 'z'], [.25, .06, .07, 0, 0, 0, 0xff3010, 1, 1]], dmg: 34, rad: 3.8, r: .12, life: 2.1, grav: 1, bounce: .45, trail: 1 },
  rrocket: null, rnail: null,
  bossr: { list: [[.22, .22, .7, 0, 0, 0, 0x5a2c1c, 1, 0, 'z'], [.17, .17, .16, 0, 0, -.4, 0xff9040, 1, 1]], dmg: 30, rad: 3.6, r: .1, life: 6, trail: 2, light: 0xff7020, home: 1.1 },
};
SHOT.rrocket = { ...SHOT.rocket, dmg: 62 }; SHOT.rnail = { ...SHOT.nail, dmg: 8 }; // versions des bots
const _d = new V3(), _q = new V3(), r2 = v => Math.round(v * 100) / 100;
function shoot(type, pos, vel, owner) { const S = SHOT[type], m = makeModel('shot_' + type.replace(/^r(rocket|nail)$/, '$1'), { b: [0, 0, 0, S.list] }); m.group.position.copy(pos); m.group.lookAt(_q.copy(pos).add(vel)); G.scene.add(m.group); const s = { type, S, pos: pos.clone(), vel: vel.clone(), owner, life: S.life, m, quad: owner === pl && pl.quad > 0, air: owner === pl }; G.shots.push(s); if (G.mp && owner === pl) Net.ev('s', type, ...[pos.x, pos.y, pos.z, vel.x, vel.y, vel.z].map(r2), s.quad ? 1 : 0); return s; }
function explode(p, dmg, rad, owner, quad, direct) {
  FX.boom(p, rad); G.shake = Math.max(G.shake, .7 * Math.max(0, 1 - p.distanceTo(pl.pos) / 16));
  const w = World.ray(p.x, p.y + .1, p.z, 0, -1, 0, 1); if (w.hit) FX.decal(p.clone().setY(p.y + .1 - w.t), new V3(0, 1, 0), rad * .5, 0x0a0604, .55); if (G.ghost) return 0; // tir d'un joueur distant : c'est lui qui compte les dégâts
  let hits = 0;
  for (const m of [...G.mobs]) { if (m.dead) continue; const c = _d.set(m.pos.x, m.pos.y + m.h * .5, m.pos.z), k = c.distanceTo(p) - m.r; if (k > rad || (m !== direct && !World.see(p, c))) continue; const f = m === direct ? 1 : 1 - .6 * Math.max(0, k) / rad; if (m === owner) continue; const dir = c.clone().sub(p).normalize(); dir.y += .35; hits++; hurtMob(m, dmg * f, owner, dir.multiplyScalar(dmg * f * .1), c.clone(), true); }
  const c = new V3(pl.pos.x, pl.pos.y + .9, pl.pos.z), k = Math.max(0, c.distanceTo(p) - .5);
  if (pl.alive && k < rad && World.see(p, c)) { const f = 1 - .5 * k / rad, dir = c.clone().sub(p); dir.normalize(); const mine = owner === pl; pl.vel.addScaledVector(dir, (mine ? dmg / (quad ? 3 : 1) * .15 : dmg * .2) * f); if (dir.y > .3) pl.ground = false; hurtPlayer((mine ? Math.min(dmg, 110) * .32 * (G.opt.selfdmg ? 1 : 0) : dmg) * f, p, mine, owner); }
  return hits;
}
function updateShots(dt) {
  for (let i = G.shots.length; i--;) {
    const s = G.shots[i], S = s.S; G.ghost = s.ghost; let dead = (s.life -= dt) <= 0, boomed = false;
    if (S.home && pl.alive) { const v = s.vel.length(); _d.set(pl.pos.x, pl.pos.y + 1, pl.pos.z).sub(s.pos).normalize().multiplyScalar(v); s.vel.lerp(_d, S.home * dt).setLength(v); s.m.group.lookAt(_q.copy(s.pos).add(s.vel)); }
    if (S.grav) s.vel.y -= GRAV * dt * .85;
    const len = s.vel.length() * dt || 1e-6, d = _d.copy(s.vel).normalize().clone(), w = World.ray(s.pos.x, s.pos.y, s.pos.z, d.x, d.y, d.z, len + S.r), wt = w.t, wh = w.hit, n = w.n.clone();
    const h = rayMobs(s.pos, d, Math.min(len, wt), S.r + .06, s.owner === pl ? null : s.owner); let hp = false;
    if (s.owner !== pl && pl.alive) { const c = _q.set(pl.pos.x, pl.pos.y + .9, pl.pos.z).sub(s.pos), t = clamp(c.dot(d), 0, Math.min(len, wt)); const q = s.pos.clone().addScaledVector(d, t); if (Math.abs(q.x - pl.pos.x) < pl.r + S.r && Math.abs(q.z - pl.pos.z) < pl.r + S.r && q.y > pl.pos.y - .05 && q.y < pl.pos.y + pl.h + .05) { hp = true; s.pos.copy(q); } }
    const k = s.quad ? 3 : 1;
    if (hp) { dead = true; if (S.rad) { explode(s.pos, S.dmg, S.rad, s.owner); boomed = true; } else { hurtPlayer(S.dmg, s.owner ? s.owner.pos : s.pos, false, s.owner); FX.burst(s.pos, 5, 3, FX.BLOOD); } }
    else if (h.m) { s.pos.addScaledVector(d, h.t); dead = true; const airborne = !h.m.ground && !h.m.fly; if (S.rad) { if (s.owner === pl && airborne && s.type === 'rocket') UI.medal(tr('En plein vol')); explode(s.pos, S.dmg * k, S.rad, s.owner, s.quad, h.m); boomed = true; } else { FX.burst(s.pos, 4, 3, FX.BLOOD, .06, .5); hurtMob(h.m, S.dmg * (s.owner === pl ? 1 : s.owner && s.owner.type === h.m.type && !h.m.T.rival ? .2 : 1.6), s.owner, d.clone().multiplyScalar(.5), s.pos.clone()); } }
    else if (wh) {
      s.pos.addScaledVector(d, Math.max(0, wt - S.r - .01));
      if (S.bounce) { const dn = s.vel.dot(n); s.vel.addScaledVector(n, -2 * dn).multiplyScalar(S.bounce + .15); if (n.y > .5 && Math.abs(s.vel.y) < 1.4) { s.vel.y = 0; s.vel.multiplyScalar(.9); } else Snd.play('bounce', s.pos, .7); }
      else { dead = true; if (S.rad) { explode(s.pos, S.dmg * k, S.rad, s.owner, s.quad); boomed = true; } else { FX.burst(s.pos, 4, 3, [S.light || 0xffd080, 0x605040], .05, .3); FX.decal(s.pos.clone().addScaledVector(d, S.r), n, .13, 0x120c08, .8); } }
    } else s.pos.addScaledVector(d, len);
    if (World.hazard(s.pos)) dead = true;
    if (dead) { if (S.rad && !boomed) explode(s.pos, S.dmg * k, S.rad, s.owner, s.quad); G.scene.remove(s.m.group); s.m.mat.dispose(); G.shots.splice(i, 1); continue; }
    s.m.group.position.copy(s.pos); if (S.bounce) { s.m.group.rotation.x += dt * 9; }
    s.m.mat.uniforms.uL.value.set(.7, .7, .7);
    s.tt = (s.tt || 0) + dt; if (S.trail && s.tt > .016) { s.tt = 0; const p = s.pos; if (S.trail === 3) FX.one(p.x, p.y, p.z, rnd(-.5, .5), rnd(-.5, .5), rnd(-.5, .5), .4, .9, .4, .07, .3, 0); else { const g = rnd(.2, .34); FX.one(p.x - d.x * .3, p.y - d.y * .3, p.z - d.z * .3, rnd(-.4, .4), rnd(0, .8), rnd(-.4, .4), g, g * .9, g * .85, .085, .5, -.05); if (S.trail === 2) FX.one(p.x - d.x * .3, p.y - d.y * .3, p.z - d.z * .3, rnd(-.6, .6), rnd(-.6, .6), rnd(-.6, .6), 1, .6, .2, .1, .16, 0); } }
  }
  G.ghost = false;
}

// ---------- monstres ----------
const MOB = {
  rival: { n: tr('Rival'), hp: 100, r: .42, h: 1.75, spd: 9, pts: 0, snd: 'pain', rival: true, gun: true },
  grunt: { gun: true, n: tr('Rouillé'), hp: 32, r: .4, h: 1.8, spd: 4, pts: 100, snd: 'growl', far: 26, cool: [1.1, 2.2], wind: .35 },
  dog: { n: tr('Molosse'), hp: 65, r: .48, h: 1.15, spd: 8, pts: 150, snd: 'bark', far: 9, cool: [.9, 1.6], wind: .28 },
  wraith: { n: tr('Spectre'), hp: 55, r: .42, h: 1.6, spd: 5, pts: 200, snd: 'hiss', fly: true, far: 30, cool: [1.6, 2.8], wind: .5 },
  ogre: { n: tr('Boucher'), hp: 170, r: .55, h: 2.1, spd: 3.8, pts: 300, snd: 'growl', far: 22, cool: [1.5, 2.6], wind: .5 },
  golem: { n: tr('Colosse'), hp: 480, r: .6, h: 2.6, spd: 5, pts: 800, snd: 'roar', far: 20, cool: [1.6, 2.6], wind: .75, tough: .55 },
  boss: { n: tr("L'Archonte de rouille"), hp: 3200, r: 1.3, h: 4, spd: 6, pts: 5000, snd: 'roar', fly: true, ghost: true, far: 70, cool: [1.6, 2.4], wind: .7 },
};
function spawnMob(type, p) {
  const T = MOB[type], M = makeModel(type, SPEC[type]); G.scene.add(M.group);
  const e = { type, T, M, pos: p.clone(), vel: new V3(), r: T.r, h: T.h, hp: T.hp * (1 + Math.max(0, G.wave - 10) * .08), fly: T.fly, yaw: Math.atan2(pl.pos.x - p.x, pl.pos.z - p.z), st: 'run', t: rnd(.4, 1), cool: rnd(.6, 1.6), foe: null, ph: rnd(9), hit: 0, tele: .35, L: [1, 1, 1], ground: true, id: Math.random() };
  if (T.fly) e.pos.y += type === 'boss' ? 5 : 2; e.max = e.hp;
  M.mat.uniforms.uFoe.value = 1; G.mobs.push(e);
  const c = new V3(p.x, e.pos.y + T.h / 2, p.z); FX.burst(c, 40, 6, [0xb090ff, 0xecdcb4, 0x7c5cc4], .1, .6, 0); FX.flash(c, T.h * .6, 0xa080ff, .3); FX.light(c, 9, 0xa080ff, 1.6, .4); Snd.play('tele', c, .8);
  // écrase ce qui se trouve à l'arrivée
  return e;
}
const alive = () => G.mobs.reduce((n, m) => n + !m.dead, 0);
// micro-pause d'impact : quelques images figées sur les gros coups
function hitstop(t) { if (!G.opt.stop || G.time - (G.stopAt ?? -9) < .18) return; G.stop = t; G.stopAt = G.time; }
function hurtMob(m, dmg, by, kb, at, blast) {
  if (m.dead || G.ghost) return; if (m.T.rival) return hurtRival(m, dmg, by, kb, at, blast); if (by === pl && pl.quad > 0 && !blast) dmg *= 3; if (blast && m.T.tough) dmg *= m.T.tough;
  m.hp -= dmg; m.hit = .07; if (kb) { const k = m.type === 'boss' ? 0 : m.type === 'golem' ? .25 : 1; m.vel.addScaledVector(kb, k); if (kb.y * k > 2.5) m.ground = false; }
  m.sq = Math.min(m.sq || 0, -clamp(dmg / m.max * .5, .03, .16)); if (by === pl && dmg >= 40) hitstop(.045);
  if (by === pl) { UI.hit(m, dmg, at); m.foe = null; } else if (by && by !== m && by.type !== m.type && !by.dead && m.type !== 'boss') m.foe = by; // les monstres se vengent entre eux
  if (m.hp <= 0) return killMob(m, dmg, by);
  if (m.st === 'run' && Math.random() < dmg / m.max * 1.3 && m.type !== 'boss') { m.st = 'pain'; m.t = .28; Snd.play(m.T.snd, m.pos, .7, 1.3); }
}
function gib(m, n) { const c = new V3(m.pos.x, m.pos.y + m.h * .55, m.pos.z); FX.burst(c, 45, 7, FX.BLOOD, .11, 1); Snd.play('gib', c, 1);
  for (let i = 0; i < n; i++) { if (G.gibs.length > 70) dropGib(0); const s = rnd(.1, .26), q = makeModel('gib' + (i % 4), { b: [0, 0, 0, i % 4 === 0 ? [[.7, .7, 1.8, 0, 0, 0, BN], [1, 1, .5, 0, 0, .8, BL]] : [[1, .8, 1.2, 0, 0, 0, [BL, 0x5e1410, 0x8a2a1c][i % 3]], [.5, .5, .5, .4, .2, .3, 0xb05040]]] }, s); q.group.position.copy(c); G.scene.add(q.group); const l = World.lightAt(c.x, c.y, c.z, undefined, 0, 0, [0, 0, 0]); q.mat.uniforms.uL.value.set(...l); G.gibs.push({ m: q, pos: c.clone(), vel: new V3(rnd(-6, 6) + m.vel.x * .4, rnd(3, 10), rnd(-6, 6) + m.vel.z * .4), life: rnd(4, 8), s }); } }
function dropGib(i) { const g = G.gibs[i]; G.scene.remove(g.m.group); g.m.mat.dispose(); G.gibs.splice(i, 1); }
function updateGibs(dt) { for (let i = G.gibs.length; i--;) { const g = G.gibs[i]; if ((g.life -= dt) < 0) { dropGib(i); continue; } if (g.rest) { g.m.group.position.y -= g.life < .6 ? dt * .5 : 0; continue; } g.vel.y -= GRAV * dt; const l = g.vel.length() * dt, d = _d.copy(g.vel).normalize(), w = World.ray(g.pos.x, g.pos.y, g.pos.z, d.x, d.y, d.z, l + .05); if (w.hit) { const n = w.n.clone(), dn = g.vel.dot(n); if (Math.abs(dn) > 3) FX.decal(g.pos.clone().addScaledVector(d, w.t), n, rnd(.4, .9), 0x4a0806, .75); g.vel.addScaledVector(n, -1.4 * dn).multiplyScalar(.55); if (n.y > .5 && g.vel.length() < 1.2) g.rest = true; } else g.pos.addScaledVector(d, l); g.m.group.position.copy(g.pos); g.m.group.rotation.x += dt * 8; g.m.group.rotation.y += dt * 5; if (Math.random() < dt * 14) FX.one(g.pos.x, g.pos.y, g.pos.z, 0, 0, 0, .55, .06, .05, .06, .5); if (g.pos.y < World.haz.y) g.life = 0; } }
function killMob(m, dmg, by) {
  m.dead = true; m.st = 'dead'; m.t = 0; const mine = by === pl, over = m.hp < -25 || m.type === 'boss' || (m.type === 'dog' && dmg > 40);
  G.kills++; if (mine) hitstop(m.type === 'boss' ? .28 : m.type === 'golem' ? .09 : .05);
  if (mine || !by) { G.combo = G.comboT > 0 ? G.combo + 1 : 1; G.comboT = 3.5; const mult = Math.min(8, 1 + (G.combo - 1) * .25); G.score += Math.round(m.T.pts * mult * [.7, 1, 1.5][G.diff]); UI.kill(m, G.combo); if (G.combo % 5 === 0) gainSaw(); if (G.combo === 3) UI.medal(tr('Triplé')); if (G.combo === 6) UI.medal(tr('Carnage')); if (G.combo === 10) UI.medal(tr('Déluge')); if (G.combo === 16) UI.medal(tr('Apocalypse')); }
  else { G.score += 50; UI.medal(tr('Règlement de comptes')); }
  if (over) { gib(m, m.type === 'boss' ? 26 : 9); G.scene.remove(m.M.group); m.gone = true; if (m.type === 'boss') { for (let i = 0; i < 6; i++) FX.boom(m.pos.clone().add(new V3(rnd(-2, 2), rnd(0, 4), rnd(-2, 2))), 6); G.sky = 1; } } else Snd.play('die', m.pos, .7, m.type === 'golem' ? .6 : m.type === 'dog' ? 1.6 : 1);
  const n = { grunt: 1, dog: 1, wraith: 1, ogre: 2, golem: 5, boss: 14 }[m.type];
  for (let i = 0; i < n; i++) { const need = pl.hp < 50 ? .75 : pl.hp < 100 ? .5 : .2; addDrop(Math.random() < need ? 'hp' : 'am', m.pos.x, m.pos.y + .8, m.pos.z); }
}
function tryHurtTarget(m, foe, dmg, kb) { if (foe === pl) { hurtPlayer(dmg, m.pos); if (kb) pl.vel.addScaledVector(kb, 1); } else hurtMob(foe, dmg * 1.5, m, kb); }
function lead(from, foe, spd) { const c = new V3(foe.pos.x, foe.pos.y + foe.h * .6, foe.pos.z), t = c.distanceTo(from) / spd, k = [0, .45, .85][G.diff]; c.x += foe.vel.x * t * k; c.z += foe.vel.z * t * k; return c.sub(from).normalize(); }
function attack(m, foe) {
  const P = m.pos, c = new V3(foe.pos.x, foe.pos.y + foe.h * .6, foe.pos.z), fwd = new V3(Math.sin(m.yaw), 0, Math.cos(m.yaw)), D = DIFF[G.diff], gap = P.distanceTo(foe.pos) - m.r - foe.r, near = gap < 1.3 && Math.abs(P.y - foe.pos.y) < 2;
  const from = (y, f, s) => new V3(P.x + fwd.x * f + fwd.z * s, P.y + y, P.z + fwd.z * f - fwd.x * s);
  if (m.type === 'grunt') { const o = from(1.25, .7, -.2), d = lead(o, foe, 21); d.x += rnd(-.03, .03); d.z += rnd(-.03, .03); shoot('bolt', o, d.multiplyScalar(21 * D.spd), m); Snd.play('blaster', P, .7); FX.light(o, 5, 0xff7030, 1, .1); m.burst = (m.burst || 0) + 1; if (m.burst < 3) { m.st = 'wind'; m.t = .16; return; } m.burst = 0; }
  if (m.type === 'dog') { if (near) { tryHurtTarget(m, foe, 13, fwd.clone().multiplyScalar(4)); Snd.play('bark', P); } else { const g = Math.max(2, gap); m.vel.set(fwd.x * Math.min(15, g * 2.1 + 3), clamp((foe.pos.y - P.y) * 1.8 + 5.5, 4, 11), fwd.z * Math.min(15, g * 2.1 + 3)); m.ground = false; m.st = 'leap'; m.t = 1.4; m.bit = false; Snd.play('bark', P, 1, .8); return; } }
  if (m.type === 'wraith') { for (const s of [-1, 1]) { const o = from(1, .5, s * .4), d = lead(o, foe, 15); shoot('spit', o, d.multiplyScalar(15 * D.spd), m); } Snd.play('spit', P, .9); }
  if (m.type === 'ogre') { if (near) { tryHurtTarget(m, foe, 22, fwd.clone().multiplyScalar(5)); Snd.play('nail', P, 1, .5); } else { const o = from(1.3, .8, .5), dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz), sp = clamp(d * 1.05, 7, 19), t = d / sp; shoot('ogren', o, new V3(dx / d * sp, clamp((c.y - o.y) / t + .5 * GRAV * .85 * t, 0, 15), dz / d * sp), m); Snd.play('glaunch', P, .9, .8); } }
  if (m.type === 'golem') { if (near) { tryHurtTarget(m, foe, 38, fwd.clone().multiplyScalar(10)); Snd.play('gib', P, 1, .7); } else { const o = from(1.7, .7, 0), d = (m.aimAt || c).clone().sub(o).normalize(), w = World.ray(o.x, o.y, o.z, d.x, d.y, d.z, 26).t, e = o.clone().addScaledVector(d, w); for (let i = 0; i < 3; i++) FX.zig(o, e, 0x80d0ff, .05, .25); FX.light(e, 10, 0x80d0ff, 2, .25); FX.burst(e, 20, 7, [0xc0f0ff, 0x60b0ff], .08, .4); Snd.play('rail', P, 1, .7); const a = c.clone().sub(o), t = a.dot(d); if (t > 0 && t < w + 1 && a.addScaledVector(d, -t).length() < foe.r + .45) tryHurtTarget(m, foe, 32, d.clone().multiplyScalar(5)); } }
  if (m.type === 'boss') {
    const rage = m.hp < m.max * .5; m.pat = ((m.pat ?? -1) + 1) % 4;
    if (m.pat === 0 || m.pat === 2) { for (const s of rage ? [-1.2, 1.2, -1.8, 1.8] : [-1.2, 1.2]) { const o = from(1.6, 1.6, s), d = lead(o, foe, 14); d.x += s * .1; shoot('bossr', o, d.normalize().multiplyScalar(13 * D.spd), m); } Snd.play('rocket', P); m.burst = (m.burst || 0) + 1; if (m.burst < 3) { m.pat--; m.st = 'wind'; m.t = .42; return; } m.burst = 0; }
    if (m.pat === 1) { const n = rage ? 30 : 20; for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { const a = i / n * 6.283 + k * .1, o = new V3(P.x + Math.sin(a) * 1.6, P.y + 1.5, P.z + Math.cos(a) * 1.6), dy = (foe.pos.y + .5 + k * 1.3 - o.y) / Math.max(5, P.distanceTo(foe.pos)); shoot('bolt', o, new V3(Math.sin(a), dy, Math.cos(a)).multiplyScalar((11 + k * 2) * D.spd), m); } Snd.play('ssg', P, 1, .7); }
    if (m.pat === 3 && alive() < 6) { for (let i = 0; i < (rage ? 4 : 3); i++) queueSpawn(pick(['dog', 'grunt', 'wraith']), i * .3); Snd.play('horn', null, .7); }
  }
  m.st = 'run'; m.cool = rnd(...m.T.cool) / D.spd;
}
function mobStep(m) { const P = m.pos;
    if (!m.fly) { if (m.ground && !m.wasG) { if (m.fallV < -5) { m.sq = -clamp(-m.fallV * .022, .1, .3); FX.dust(P, 6, 2.2); } } else if (!m.ground && m.wasG && m.vel.y > 3) m.sq = .24; m.wasG = m.ground; m.fallV = m.vel.y;
      const st = Math.floor(m.walk / Math.PI); if (m.ground && st !== m.st0) { m.st0 = st; if (P.distanceToSquared(pl.pos) < 600) FX.dust(P, m.r > .5 ? 4 : 2, .8); if (m.type === 'golem') Snd.play('land', P, .6, .6); } }
}
function mobPad(m) { for (const p of World.pads) if (Math.hypot(m.pos.x - p.x, m.pos.z - p.z) < 1 && Math.abs(m.pos.y - p.y) < .5) { m.vel.copy(p.v); m.ground = false; Snd.play('pad', m.pos, .6); return; } }
function updateMobs(dt) {
  for (let i = G.mobs.length; i--;) {
    const m = G.mobs[i], T = m.T, P = m.pos; m.hit -= dt; m.tele -= dt; m.t -= dt; m.cool -= dt;
    if (m.dead) { m.t += dt * 2; if (!m.gone) { if (m.fly) { m.vel.y -= GRAV * dt; } else m.vel.y -= GRAV * dt; m.vel.x *= 1 - 3 * dt; m.vel.z *= 1 - 3 * dt; m.h = .4; World.move(m, dt); if (P.y < World.haz.y) m.t = 9; } if (m.gone || m.t > 5) { G.scene.remove(m.M.group); m.M.mat.dispose(); G.mobs.splice(i, 1); } else pose(m, dt); continue; }
    if (m.T.rival) { updateRival(m, dt); if (!m.dead) { mobStep(m); pose(m, dt); } continue; }
    if (m.foe && (m.foe.dead || !pl.alive && false)) m.foe = null;
    const foe = m.foe || pl, dx = foe.pos.x - P.x, dz = foe.pos.z - P.z, dh = Math.hypot(dx, dz) || .01, dy = foe.pos.y - P.y;
    m.seeT = (m.seeT || 0) - dt; if (m.seeT < 0) { m.seeT = rnd(.12, .25); m.sees = World.see(new V3(P.x, P.y + m.h * .8, P.z), new V3(foe.pos.x, foe.pos.y + foe.h * .75, foe.pos.z)); World.lightAt(P.x, P.y + m.h * .6, P.z, undefined, 0, 0, m.L); }
    let wx = 0, wz = 0, want = 0;
    const face = (x, z, k = 9) => { let a = Math.atan2(x, z) - m.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); m.yaw += clamp(a, -k * dt, k * dt); return Math.abs(a); };
    if (m.st === 'pain') { if (m.t < 0) m.st = 'run'; }
    else if (m.st === 'wind') { if (!(m.type === 'golem' && m.t < .3)) face(dx, dz); if (m.type === 'golem' && m.t > .3) m.aimAt = new V3(foe.pos.x, foe.pos.y + 1, foe.pos.z); if (m.type === 'golem' || m.type === 'boss') { const c = new V3(P.x, P.y + m.h * .7, P.z); FX.burst(c, 1, 3, m.type === 'boss' ? [0xffa040] : [0xa0e0ff], .08, .3, 0); } if (m.t < 0) attack(m, foe); }
    else if (m.st === 'leap') { if (!m.bit && dh < m.r + foe.r + .25 && Math.abs(dy) < 1.6) { m.bit = true; tryHurtTarget(m, foe, 15, new V3(m.vel.x * .35, 2, m.vel.z * .35)); } if (m.ground && m.t < 1.25 || m.t < 0) { m.st = 'run'; m.cool = rnd(...T.cool); } }
    else { // poursuite
      const melee = dh < m.r + foe.r + 1.1 && Math.abs(dy) < 2, straight = m.sees && Math.abs(dy) < .7 && dh < 14;
      if (m.fly) { face(dx, dz); const R = m.type === 'boss' ? 14 : 9; m.ph += dt; const o = Math.sin(m.ph * .7 + m.id * 9) > 0 ? 1 : -1; wx = dx / dh; wz = dz / dh; const k = dh > R + 2 ? 1 : dh < R - 2 ? -1 : 0; const X = wx * k + wz * o * .8, Z = wz * k - wx * o * .8; wx = X; wz = Z; want = T.spd; if (!m.sees && !T.ghost) { const n = World.guide(m); if (n) { wx = n.x - P.x; wz = n.z - P.z; const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l; } } }
      else if (m.type === 'grunt' && m.sees && dh < 13 && dh > 4) { m.ph += dt; const o = Math.sin(m.ph * .9 + m.id * 20) > 0 ? 1 : -1; face(dx, dz); wx = dz / dh * o; wz = -dx / dh * o; want = T.spd * .6; const q = World.nodeAt(new V3(P.x + wx * 1.2, P.y, P.z + wz * 1.2)); if (!q || Math.abs(q.y - P.y) > 1) want = 0; }
      else if (melee) { face(dx, dz, 12); want = dh > m.r + foe.r + .4 ? T.spd * .7 : 0; wx = dx / dh; wz = dz / dh; }
      else { let n = null; if (!m.foe) n = World.guide(m); const sx = straight && lineOk(P, foe.pos); if (sx || !n) { wx = dx / dh; wz = dz / dh; want = n || sx || m.foe ? T.spd : 0; if (!n && !sx && !m.foe) { m.lost = (m.lost || 0) + dt; } } else { wx = n.x - P.x; wz = n.z - P.z; const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l; want = T.spd; } if (m.jink > 0) { m.jink -= dt; const a = m.jd; const X = wx * .3 + wz * a, Z = wz * .3 - wx * a; wx = X; wz = Z; } if (m.leapt) { m.leapt = false; m.jink = 0; want = 0; } face(wx, wz); }
      want *= DIFF[G.diff].spd;
      if (pl.alive && m.cool < 0 && m.tele < 0) { const range = melee ? 9 : T.far; if ((m.sees || melee) && dh < range && (m.type !== 'dog' || melee || (dh > 2.5 && Math.abs(dy) < 4 && m.ground && lineOk(P, foe.pos)))) { if (face(dx, dz, 14) < .5) { m.st = 'wind'; m.t = T.wind * (melee ? .6 : 1); if (Math.random() < .5) Snd.play(T.snd, P, .7); if (m.type === 'golem' && !melee) Snd.play('charge', P, .9); if (m.type === 'boss') Snd.play('charge', P, 1, .7); } } }
    }
    // physique
    if (m.fly) { const ty = m.type === 'boss' ? Math.max(World.map.bossY, foe.pos.y + 4) + Math.sin(G.time * .8) * 1.2 : foe.pos.y + 2.2 + Math.sin(G.time * 1.7 + m.id * 9) * .7, k = Math.min(1, dt * 2.5); m.vel.x += (wx * want - m.vel.x) * k; m.vel.z += (wz * want - m.vel.z) * k; m.vel.y += (clamp(ty - P.y, -3, 3) - m.vel.y) * k; if (T.ghost) { P.addScaledVector(m.vel, dt); P.x = clamp(P.x, -World.map.bossR || -26, World.map.bossR || 26); P.z = clamp(P.z, -World.map.bossR || -26, World.map.bossR || 26); } else World.move(m, dt); }
    else { if (m.ground) { const k = Math.min(1, dt * 10); m.vel.x += (wx * want - m.vel.x) * k; m.vel.z += (wz * want - m.vel.z) * k; } m.vel.y -= GRAV * dt; const ox = P.x, oz = P.z; World.move(m, dt); if (m.ground) mobPad(m); if (want > 1 && Math.hypot(P.x - ox, P.z - oz) < want * dt * .25) { m.stuck = (m.stuck || 0) + dt; if (m.stuck > .4) { m.stuck = 0; m.jink = .5; m.jd = Math.random() < .5 ? 1 : -1; if (m.ground) { m.vel.y = 7; m.ground = false; } } } else m.stuck = 0; }
    for (let j = i; j--;) { const o = G.mobs[j]; if (o.dead || T.ghost || o.T.ghost) continue; const x = P.x - o.pos.x, z = P.z - o.pos.z, r = m.r + o.r + .1, d = x * x + z * z; if (d < r * r && Math.abs(P.y - o.pos.y) < 2) { const l = Math.sqrt(d) || .01, k = (r - l) * dt * 9; m.vel.x += x / l * k * 8; m.vel.z += z / l * k * 8; o.vel.x -= x / l * k * 8; o.vel.z -= z / l * k * 8; } }
    if (!T.ghost && World.hazard(P)) { if (World.haz.kind === 'lava') { FX.burst(P, 20, 6, FX.FIRE, .12, .8); Snd.play('lava', P); } m.hp = -99; UI.medal(World.haz.kind === 'lava' ? tr('Bain de lave') : tr('Chute libre')); killMob(m, 99, null); continue; }
    mobStep(m);
    pose(m, dt);
  }
}
const _lo = { a: new V3() };
function lineOk(a, b) { const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d); for (let i = 1; i < n; i++) { const t = i / n; if (!World.hitBox(a.x + (b.x - a.x) * t, a.y - .7, a.z + (b.z - a.z) * t, .3, .72)) return false; if (World.hitBox(a.x + (b.x - a.x) * t, a.y + .6, a.z + (b.z - a.z) * t, .45, .8)) return false; } return true; }
function pose(m, dt) { // animation volontairement saccadée à 12 images/s, comme en 96
  const g = m.M.group, u = m.M.mat.uniforms, p = m.M.parts; m.stepUp = (m.stepUp || 0) * Math.exp(-14 * dt); g.position.set(m.pos.x, m.pos.y - m.stepUp, m.pos.z); u.uL.value.set(...m.L); u.uHit.value = m.hit > 0 ? .75 : 0; u.uA.value = m.dead ? Math.max(0, m.t - 3.5) / 1.5 : m.tele > 0 ? m.tele / .35 : 0; if (m.dead) u.uFoe.value = 0;
  g.rotation.y = m.yaw; m.walk = (m.walk || 0) + Math.hypot(m.vel.x, m.vel.z) * dt * (m.type === 'dog' ? 1.5 : 2.1); m.fr = (m.fr || 0) - dt; m.sq = (m.sq || 0) * Math.exp(-7 * dt); if (m.fr > 0) return; m.fr = 1 / 12;
  const breath = [0, .5, 1, .5][Math.floor(G.time * 3.2 + m.id * 4) % 4], q = m.dead ? 0 : m.sq; g.scale.set(1 - q * .55, 1 + q, 1 - q * .55); // écrasement / étirement
  const s = Math.sin(m.walk), mv = Math.min(1, Math.hypot(m.vel.x, m.vel.z) / 2), wind = m.st === 'wind' ? 1 : 0, set = (k, x = 0, y = 0, z = 0) => p[k] && p[k].rotation.set(x, y, z);
  if (m.dead) { const k = Math.min(1, m.t / .45); g.rotation.set(-k * 1.5, m.yaw, k * .2, 'YXZ'); set('armL', -k * 2, 0, k); set('armR', -k * 1.5, 0, -k); set('legL', k * .4); set('legR', -k * .2); return; }
  g.rotation.order = 'YXZ'; g.rotation.x = m.st === 'pain' ? -.25 : 0;
  const idle = 1 - mv; if (p.torso) p.torso.scale.set(1 + breath * .035 * idle, 1 + breath * .05 * idle, 1 + breath * .06 * idle); // respiration, 4 images
  if (m.type === 'dog') { const l = m.st === 'leap'; set('legL', l ? -1.1 : s * .8 * mv); set('legR', l ? -1.1 : -s * .8 * mv); set('hindL', l ? .9 : -s * .8 * mv); set('hindR', l ? .9 : s * .8 * mv); set('jaw', wind || l ? .6 : .12); set('head', wind ? -.2 : 0); set('torso', l ? -.3 : wind ? .2 : Math.abs(s) * .08 * mv); }
  else if (m.fly) { const b = Math.sin(G.time * 5 + m.id * 9); set('armL', wind ? -2 : -.5 + b * .15, 0, .25); set('armR', wind ? -2 : -.5 - b * .15, 0, -.25); if (m.type === 'boss') { set('armL', wind ? -1 : -.2 + b * .06); set('armR', wind ? -1 : -.2 - b * .06); } set('torso', .12 * mv, 0, b * .04); set('head', wind ? -.25 : 0); }
  else { set('legL', s * .75 * mv); set('legR', -s * .75 * mv); const up = m.type === 'golem' ? -2.6 : -.35; set('armL', wind ? up : m.T.gun ? -.5 : -s * .5 * mv - .15, m.T.gun ? -.5 : 0); set('armR', wind ? up : m.T.gun ? -.1 : s * .5 * mv - .15); set('torso', wind ? -.12 : .1 * mv, s * .1 * mv); set('head', 0, -s * .1 * mv); if (p.hips) p.hips.position.y = p.hips.userData.base.y + Math.abs(s) * .05 * mv; }
}

// ---------- bonus au sol ----------
const ITEM = {
  health: { list: [[.5, .36, .5, 0, .2, 0, 0xc8c0b0], [.36, .37, .12, 0, .2, 0, 0xc02018, 1, .5], [.12, .37, .36, 0, .2, 0, 0xc02018, 1, .5]], back: 18, col: 0xff6050 },
  armor: { list: [[.5, .5, .3, 0, .4, 0, 0xb08a30, 1.25], [.26, .3, .32, 0, .42, .01, 0xe0c060, 1.2, .4], [.9, .14, .3, 0, .66, 0, 0x8a6a28]], back: 28, col: 0xffd050 },
  ammo: { list: [[.55, .34, .38, 0, .2, 0, 0x5a5a3c], [.56, .08, .39, 0, .26, 0, 0xffa030, 1, .7], [.2, .06, .1, 0, .4, 0, IR]], back: 15, col: 0xffa030 },
  mega: { list: [[.5, .5, .5, 0, .4, 0, 0x3060ff, 1, .8], [.56, .14, .56, 0, .4, 0, 0xc0d8ff, 1, 1], [.14, .56, .56, 0, .4, 0, 0xc0d8ff, 1, 1]], back: 55, col: 0x5080ff },
  quad: { list: [[.16, .7, .3, 0, .5, 0, 0x60a0ff, .6, 1], [.5, .16, .24, 0, .62, 0, 0x4070ff, 1, 1], [.3, .16, .22, .12, .32, 0, 0x4070ff, 1, 1]], back: 75, col: 0x4080ff },
};
ITEM.saw = { list: GUN[8], back: 45, col: 0xec8a34, big: 1.5 };
for (let i = 1; i < 8; i++) ITEM['w' + i] = { gun: i, back: 20, col: 0xffc070 };
function initItems() { for (const it of World.items) { const I = ITEM[it.kind], M = makeModel('item_' + it.kind, { b: [0, 0, 0, I.gun ? GUN[I.gun] : I.list] }, I.big || (I.gun ? 1.35 : 1)); it.M = M; it.I = I; it.wait = 0; World.map.scene.add(M.group); const l = World.lightAt(it.x, it.y + .7, it.z, undefined, 0, 0, [0, 0, 0]); M.mat.uniforms.uL.value.set(Math.max(.6, l[0]), Math.max(.6, l[1]), Math.max(.6, l[2])); } }
function resetItems() { for (const it of World.items) it.wait = G.mode === 'race' ? 1e9 : it.kind === 'quad' || it.kind === 'mega' ? 25 : 0; }
function updateItems(dt) {
  for (let n = 0; n < World.items.length; n++) {
    const it = World.items[n], g = it.M.group; if (it.wait > 0) { it.wait -= dt; g.visible = false; if (it.wait <= 0) { const p = new V3(it.x, it.y + .6, it.z); FX.burst(p, 16, 3, [it.I.col, 0xfce48c], .06, .5, 0); Snd.play('tele', p, .4, 1.6); if (it.kind === 'quad') UI.toast(tr('Rage ×3 disponible')); } continue; }
    g.visible = true; g.position.set(it.x, it.y + (it.I.gun || it.I.big ? .75 : .25) + Math.sin(G.time * 2.5 + it.x) * .08, it.z); g.rotation.y = G.time * 1.8;
    if (pl.alive && G.state === 'play' && Math.hypot(pl.pos.x - it.x, pl.pos.z - it.z) < 1.05 && Math.abs(pl.pos.y - it.y) < 1.5 && take(it)) { it.wait = it.I.back * (it.I.gun && G.mode !== 'waves' ? .5 : 1); if (G.mp) Net.ev('i', n); UI.flash('item'); }
  }
}
function giveAmmo(k, n) { const a = AMMO[k], b = pl.ammo[k]; pl.ammo[k] = Math.min(a[1], b + n); return pl.ammo[k] > b; }
function take(it) {
  if (it.I.gun) { const n = it.I.gun, W = WEAPONS[n], fresh = !pl.has[n]; pl.has[n] = true; const got = giveAmmo(W.ammo, W.give); if (!fresh && !got) return false; Snd.play('weapon'); if (fresh) UI.toast(W.n); if (fresh && G.opt.autopick) swap(n); return true; }
  if (it.kind === 'health') { if (pl.hp >= 100) return false; pl.hp = Math.min(100, pl.hp + 25); Snd.play('item', null, .8, .8); }
  if (it.kind === 'mega') { pl.hp = Math.min(200, pl.hp + 100); Snd.play('mega'); UI.toast(tr('Méga-vie !')); }
  if (it.kind === 'armor') { if (pl.armor >= 150) return false; pl.armor = Math.min(150, pl.armor + 75); Snd.play('item', null, .9, .6); }
  if (it.kind === 'ammo') { let g = false; for (const k in AMMO) if (k === 'shell' || Object.keys(pl.has).some(w => WEAPONS[w].ammo === k)) g = giveAmmo(k, AMMO[k][2]) || g; if (!g) return false; Snd.play('weapon', null, .5, 1.4); }
  if (it.kind === 'saw') { if (pl.saw >= 3) return false; gainSaw(); UI.toast(tr('Tronçonneuse'), true); }
  if (it.kind === 'quad') { pl.quad = 20; Snd.play('quad'); UI.toast(tr('RAGE ×3'), true); FX.light(eye(), 14, 0x4080ff, 2, .6); }
  return true;
}
function addDrop(k, x, y, z) { const M = makeModel('drop_' + k, { b: [0, 0, 0, k === 'ar' ? [[.18, .2, .07, 0, 0, 0, 0x48a0d8, 1.2, 1], [.08, .1, .08, 0, .01, 0, 0xa0e4f4, 1, 1]] : k === 'hp' ? [[.2, .07, .07, 0, 0, 0, 0xff5040, 1, 1], [.07, .2, .07, 0, 0, 0, 0xff5040, 1, 1]] : [[.09, .2, .09, 0, 0, 0, 0xffb040, 1, 1], [.1, .06, .1, 0, -.08, 0, 0x8a5020, 1, .6]]] }); G.scene.add(M.group); G.drops.push({ k, M, pos: new V3(x, y, z), vel: new V3(rnd(-3, 3), rnd(3, 6), rnd(-3, 3)), life: 14, r: .12, h: .24, t: 0 }); }
function updateDrops(dt) { for (let i = G.drops.length; i--;) { const d = G.drops[i]; d.life -= dt; d.t += dt; const c = _q.set(pl.pos.x, pl.pos.y + .8, pl.pos.z), l = c.distanceTo(d.pos); let got = false;
  if (d.t > .45 && l < G.opt.magnet && pl.alive && (d.k !== 'hp' || pl.hp < 100)) { d.pos.addScaledVector(c.sub(d.pos).normalize(), Math.min(l, 17 * dt)); if (l < .8) got = true; } else { d.vel.y -= GRAV * dt * .8; if (d.ground) d.vel.multiplyScalar(.85); World.move(d, dt); }
  if (got) { if (d.k === 'hp') pl.hp = Math.min(100, pl.hp + 6); else if (d.k === 'ar') pl.armor = Math.min(150, pl.armor + 5); else { giveAmmo('shell', 3); const ks = [...new Set(Object.keys(pl.has).map(w => WEAPONS[w].ammo))]; const k = pick(ks); giveAmmo(k, { shell: 4, nail: 14, rock: 2, cell: 9 }[k]); } Snd.play('item', null, .35, 1.6); }
  if (got || d.life < 0 || d.pos.y < World.haz.y) { G.scene.remove(d.M.group); d.M.mat.dispose(); G.drops.splice(i, 1); continue; } d.M.group.position.copy(d.pos); d.M.group.position.y += .15; d.M.group.rotation.y += dt * 4; d.M.group.visible = d.life > 3 || Math.sin(d.life * 20) > 0; } }

// ---------- dégâts au joueur ----------
function hurtPlayer(d, from, self, by) {
  if (!pl.alive || (G.state !== 'play' && !G.mp) || G.god || G.ghost || pl.sawM || pl.sawEnd > 0 || G.time < (pl.safe || 0)) return; if (!self && !by?.T.rival) d *= DIFF[G.diff].hurt; if (by?.T.rival) pl.lastBy = { m: by, t: G.time }; if (d < .5) return;
  const a = Math.min(pl.armor, d * .6); pl.armor -= a; pl.hp -= d - a; pl.hurtT = Math.min(1, .35 + d / 50); G.shake = Math.max(G.shake, Math.min(.8, d / 45)); if (from && !self) UI.dir(from);
  if (G.time - (pl.painS || -9) > .3) { Snd.play('pain', null, .8); pl.painS = G.time; }
  if (pl.hp <= 0) { pl.hp = 0; pl.alive = false; Snd.play('die', null, 1, .8); FX.burst(eye(), 30, 6, FX.BLOOD, .1, 1); Game.over(); }
}
