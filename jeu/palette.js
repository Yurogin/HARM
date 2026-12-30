'use strict';
/* HARM - palette : 32 couleurs pour toute l'image. Chaque rampe glisse vers le violet dans l'ombre et vers l'orangé dans la lumière.
   Ni noir pur ni blanc pur. La passe finale ajoute les contours colorés (sel-out) et le damier. */
const PAL = [
  '#140c1c', '#241a2e', '#3a2c3e', '#55424c', '#77605c', '#9c8470', '#c4ad88', '#ecdcb4', // pierre
  '#3a1420', '#642024', '#94361f', '#c85a24', '#ec8a34', '#fcbc54', '#fce48c',            // rouille et feu
  '#7a1428', '#b42028', '#e44830',                                                       // sang
  '#2c1c50', '#4c3484', '#7c5cc4', '#b89cf0',                                            // violet
  '#1c2c50', '#285c94', '#48a0d8', '#a0e4f4',                                            // bleu
  '#1a2c2c', '#2c5438', '#5c8c3c', '#a8d058',                                            // vert
  '#7a4a34', '#b07850',                                                                  // peau et cuir
];
const Post = (() => {
  let rt, mat, scene, cam;
  const lab = (r, g, b) => { // OKLab : distance fidèle à l'œil
    const f = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; r = f(r); g = f(g); b = f(b);
    const l = Math.cbrt(.4122 * r + .5363 * g + .0815 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .63 * b);
    return [.2105 * l + .7936 * m - .0041 * s, (1.978 * l - 2.4286 * m + .4506 * s) * 1.25, (.0259 * l + .7828 * m - .8087 * s) * 1.25];
  };
  function lut() { // pour chaque teinte : la couleur la plus proche, et sa partenaire de damier
    const N = 32, rgb = PAL.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))), L = rgb.map(c => lab(c[0] / 255, c[1] / 255, c[2] / 255)), d = new Uint8Array(N * N * N * 2 * 4);
    const D = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2, near = L.map((a, i) => L.map((b, j) => j).filter(j => j !== i && D(a, L[j]) < .024));
    for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
      const c = lab(r / 31, g / 31, b / 31); let A = 0, best = 9; for (let i = 0; i < 32; i++) { const q = D(c, L[i]); if (q < best) { best = q; A = i; } }
      let B = A, bm = best * .55; for (const j of near[A]) { const q = D(c, [(L[A][0] + L[j][0]) / 2, (L[A][1] + L[j][1]) / 2, (L[A][2] + L[j][2]) / 2]); if (q < bm) { bm = q; B = j; } }
      for (const [k, v] of [[A, 0], [B, 1]]) { const o = ((v * N + g) * N * N + b * N + r) * 4; d[o] = rgb[k][0]; d[o + 1] = rgb[k][1]; d[o + 2] = rgb[k][2]; d[o + 3] = 255; }
    }
    const t = new THREE.DataTexture(d, N * N, N * 2); t.needsUpdate = true; return t;
  }
  function init() {
    rt = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(4, 4) });
    mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tC: { value: rt.texture }, tD: { value: rt.depthTexture }, tL: { value: lut() }, uHurt: { value: 0 }, uRage: { value: 0 } },
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform sampler2D tC,tD,tL;uniform float uHurt,uRage;
      float dep(ivec2 p){ivec2 s=textureSize(tD,0);float d=texelFetch(tD,clamp(p,ivec2(0),s-1),0).r;return .06*260./(260.-d*259.94);}
      void main(){
        ivec2 p=ivec2(gl_FragCoord.xy);vec4 s=texelFetch(tC,p,0);vec3 c=clamp(s.rgb,0.,1.);
        // contour : seul le pixel du bord de l'objet proche s'assombrit, moins du côté éclairé (haut-gauche)
        float d=dep(p),u=dep(p+ivec2(0,1)),b=dep(p-ivec2(0,1)),r=dep(p+ivec2(1,0)),l=dep(p-ivec2(1,0)),k=.1*d+.09;
        bool lit=(u-d)-max(0.,d-b)>k||(l-d)-max(0.,d-r)>k,dark=(b-d)-max(0.,d-u)>k||(r-d)-max(0.,d-l)>k;
        if(dark)c=c*vec3(.34,.25,.4)+vec3(.035,.012,.05);else if(lit)c=c*vec3(.66,.54,.62)+vec3(.03,.01,.04);
        float L=dot(c,vec3(.3,.55,.15));c=mix(vec3(L),c,.8)*1.08;c*=mix(vec3(.96,.87,1.16),vec3(1.05,1.,.9),smoothstep(.06,.6,L)); // ombres violettes, lumières chaudes
        vec2 q=gl_FragCoord.xy/vec2(textureSize(tC,0))-.5;float v=smoothstep(.36,.72,length(q));
        c=mix(c,vec3(.7,.1,.14),v*uHurt);c=mix(c,vec3(.44,.32,.8),v*uRage*.8);
        bool soft=s.a<.75||L<.115||v*(uHurt+uRage)>.08; // damier : ciel, ombres et voiles seulement
        ivec3 i=ivec3(clamp(c,0.,1.)*31.+.5);bool chk=((p.x+p.y)&1)==1;
        gl_FragColor=vec4(texelFetch(tL,ivec2(i.b*32+i.r,i.g+(soft&&chk?32:0)),0).rgb,1.);
      }` });
    scene = new THREE.Scene(); const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; scene.add(m); cam = new THREE.Camera();
  }
  return { init, size: (w, h) => rt.setSize(w, h), begin: r => r.setRenderTarget(rt), end: r => { r.setRenderTarget(null); r.render(scene, cam); }, get u() { return mat.uniforms; } };
})();
