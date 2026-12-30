'use strict';
const $ = id => document.getElementById(id);
const langue = (() => { try { const v = JSON.parse(localStorage.getItem('harm.lang')); if (v === 'fr' || v === 'en') return v; } catch (e) {} return /^fr/i.test(navigator.language) ? 'fr' : 'en'; })(); // même réglage que le jeu
const anglais = {
  'Jouer': 'Play', 'Mettre à jour': 'Update', 'Mise à jour…': 'Updating…', 'Hors ligne': 'Offline',
  'Mise à jour refusée : signature invalide': 'Update refused: invalid signature', "La mise à jour a échoué, tu joues à la version installée": 'The update failed, you are playing the installed version', "Le nouveau client n'a pas pu être installé, retélécharge HARM.exe": "The new client couldn't be installed, download HARM.exe again",
};
const T = (t, v = '') => ((langue === 'en' && anglais[t]) || t || '').replace('{0}', v);
document.documentElement.lang = langue; $('jouer').textContent = T('Jouer'); $('relancer').textContent = T('Mettre à jour'); $('maj').textContent = T('Mise à jour…');
$('langue').textContent = langue === 'fr' ? 'EN' : 'FR'; $('langue').ariaLabel = langue === 'fr' ? 'English' : 'Français'; $('langue').lang = langue === 'fr' ? 'en' : 'fr';
$('langue').onclick = () => { localStorage.setItem('harm.lang', JSON.stringify(langue === 'fr' ? 'en' : 'fr')); location.reload(); };
function maj(m) {
  if (!m) return; const e = m.etat;
  $('maj').textContent = { cherche: T('Mise à jour…'), telecharge: T('Mise à jour…'), horsligne: T('Hors ligne'), erreur: T(m.texte) }[e] || '';
  $('maj').className = e === 'erreur' ? 'err' : ''; $('jouer').disabled = e === 'telecharge'; $('relancer').hidden = e !== 'redemarrer';
}
function steam(m) { if (!m) return; $('steam').textContent = m.pret ? m.nom : 'Steam'; $('steam').className = m.pret ? 'ok' : ''; }
hote.sur('maj', maj); hote.sur('steam', steam);
hote.sur('infos', m => { $('version').textContent = m.version; maj(m.maj); steam(m.steam); });
$('jouer').onclick = () => { location.href = '/'; };
$('relancer').onclick = () => hote.dire('redemarrer');
addEventListener('keydown', e => { if (e.key === 'Enter' && document.activeElement === document.body && !$('jouer').disabled) $('jouer').click(); });
hote.dire('quitter'); hote.dire('etat'); $('jouer').focus({ focusVisible: false });
