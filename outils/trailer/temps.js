// Le découpage : chaque plan commence et finit sur une section de « Bruine glaciale » (184 bpm), à 60 images/s.
const DT = 60 / 184 / 4, ORDRE = 'AABBCCDDAABBCCEE', SECTIONS = 28; // la section E est plus courte (14 pas au lieu de 16)
const deb = [0]; for (let k = 0; k < SECTIONS; k++) deb.push(deb[k] + (ORDRE[k % 16] === 'E' ? 14 : 16) * DT);
const CALME = 4, FIN = deb[SECTIONS] + 4.6, temps = 4 * DT; // 4 sections calmes avant le logo ; un temps = 0,33 s
const P = [ // nom du plan dans plateau.js, première section, dernière section (non comprise)
  ['forge0', 0, 2], ['puits0', 2, 3], ['toits0', 3, 4], ['logo', 4, 5], ['tir', 5, 8], ['grimpe', 8, 10], ['mur', 10, 12], ['plonge', 12, 13], ['scie', 13, 15],
  ['roquette', 15, 16], ['foudre', 16, 17], ['rail', 17, 18], ['duel', 18, 20], ['menu', 20, 23], ['muet', 23, 25], ['boss', 25, 28]];
const plans = P.map(([n, a, b]) => ({ n, f0: Math.round(deb[a] * 60), f1: Math.round(deb[b] * 60) }));
plans.push({ n: 'fin', f0: Math.round(deb[SECTIONS] * 60), f1: Math.round(FIN * 60) });
const muet = plans.find(p => p.n === 'muet'), silence = [muet.f0 / 60 + Math.round(temps * 120) / 60, muet.f1 / 60 - .008]; // touche M : la musique se tait
const apercu = [['logo', 4, 64], ['tir', 10, 85], ['mur', 20, 95], ['scie', 12, 100], ['duel', 5, 75], ['boss', 95, 225]]; // extraits de l'image animée du README
module.exports = { plans, silence, apercu, FIN, SECTIONS, CALME, temps };
