'use strict';
const $ = id => document.getElementById(id);
const langue = (() => { try { const v = JSON.parse(localStorage.getItem('harm.lang')); if (v === 'fr' || v === 'en') return v; } catch (e) {} return /^fr/i.test(navigator.language) ? 'fr' : 'en'; })(); // même réglage que le jeu
const anglais = {
  'Jouer': 'Play', 'Redémarrer pour finir': 'Restart to finish', 'Version {0}': 'Version {0}',
  'Recherche de mise à jour…': 'Checking for updates…', 'Installation de la version {0}…': 'Installing version {0}…', 'Le jeu est à jour': 'The game is up to date', "Pas de mise à jour trouvée, tu peux jouer quand même": 'No update found, you can still play', 'Un nouveau client est prêt': 'A new client is ready',
  'Mise à jour refusée : signature invalide': 'Update refused: invalid signature', "La mise à jour a échoué, tu joues à la version installée": 'The update failed, you are playing the installed version', "Le nouveau client n'a pas pu être installé, retélécharge HARM.exe": "The new client couldn't be installed, download HARM.exe again",
  'Ouvre Steam et connecte-toi pour jouer en ligne.': 'Open Steam and sign in to play online.', 'Ouvre Steam pour jouer en ligne.': 'Open Steam to play online.', 'Mets Steam à jour pour jouer en ligne.': 'Update Steam to play online.',
};
const T = (t, v = '') => ((langue === 'en' && anglais[t]) || t || '').replace('{0}', v);
document.documentElement.lang = langue; $('jouer').textContent = T('Jouer'); $('relancer').textContent = T('Redémarrer pour finir'); $('maj').textContent = T('Recherche de mise à jour…');
$('langue').textContent = langue === 'fr' ? 'English' : 'Français'; $('langue').lang = langue === 'fr' ? 'en' : 'fr';
$('langue').onclick = () => { localStorage.setItem('harm.lang', JSON.stringify(langue === 'fr' ? 'en' : 'fr')); location.reload(); };
function maj(m) {
  if (!m) return; const e = m.etat;
  $('maj').textContent = { cherche: T('Recherche de mise à jour…'), telecharge: T('Installation de la version {0}…', m.texte), ajour: T('Le jeu est à jour'), horsligne: T('Pas de mise à jour trouvée, tu peux jouer quand même'), redemarrer: T('Un nouveau client est prêt'), erreur: T(m.texte) }[e] || '';
  $('maj').className = e === 'erreur' ? 'err' : ''; $('jouer').disabled = e === 'telecharge'; $('relancer').hidden = e !== 'redemarrer';
}
function steam(m) { if (!m) return; $('steam').textContent = m.pret ? m.nom : T(m.erreur); $('steam').className = m.pret ? 'ok' : ''; }
hote.sur('maj', maj); hote.sur('steam', steam);
hote.sur('infos', m => { $('version').textContent = T('Version {0}', m.version); $('notes').replaceChildren(...(m.notes || []).map(t => { const l = document.createElement('li'); const [fr, en] = t.split(' // '); l.textContent = langue === 'en' && en || fr; return l; // « français // english »
  })); maj(m.maj); steam(m.steam); });
$('jouer').onclick = () => { location.href = '/'; };
$('relancer').onclick = () => hote.dire('redemarrer');
addEventListener('keydown', e => { if (e.key === 'Enter' && document.activeElement === document.body && !$('jouer').disabled) $('jouer').click(); });
hote.dire('quitter'); hote.dire('etat'); $('jouer').focus({ focusVisible: false });
