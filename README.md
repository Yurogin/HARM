# HARM

FPS rétro rapide, en français et en anglais. Client Windows léger (WebView2, sans Electron), mises à jour signées, parties en ligne par Steam.

*Fast retro FPS in French and English, with a lightweight Windows client, signed updates and online play through Steam.*

[![Trailer de HARM](docs/trailer.webp)](docs/trailer.mp4?raw=true)

*Clique sur l'image pour télécharger le trailer avec le son (41 s, 7,7 Mo). / Click the image to download the trailer with sound (41 s, 7.7 MB).*

## Jouer

Télécharge `HARM.exe` dans les [Releases](../../releases/latest), pose-le où tu veux et lance-le. Il se met à jour tout seul.

En ligne : ouvre Steam, choisis « En ligne », crée une partie et donne le code à tes amis (menu pause, bouton Copier).

## Sortir une mise à jour

1. Modifie le jeu dans `jeu/`.
2. Ajoute une section dans `NOUVEAUTES.md` : `## 1.1.0`, puis des lignes `- français // english`.
3. Si `client/` ou `interne/` a changé, augmente aussi `client/VERSION`.
4. Commit et push sur `main`.
5. Sur GitHub : onglet Actions, « Publier », « Run workflow », tape `1.1.0`. (Ou en ligne de commande : `git tag v1.1.0 && git push --tags`.)

GitHub construit, signe et met en ligne. Au prochain lancement, chaque client prend la nouvelle version.

Sans GitHub Actions : `go run ./outils/publier 1.1.0`, puis dépose les trois fichiers de `sortie/` dans une Release.

## Première installation du dépôt

- Le dépôt doit être public et s'appeler comme dans `client/config.go` (`sourceMaj`).
- Dans Settings, Secrets and variables, Actions : crée le secret `HARM_CLE` avec le contenu de `cle-privee.txt`.
- `cle-privee.txt` ne va jamais dans git. Qui l'a peut envoyer une mise à jour à tous les joueurs. Si tu la perds, les clients déjà installés ne pourront plus se mettre à jour.

## Sécurité

- **Mises à jour** : https, signature Ed25519, taille et empreinte vérifiées, pas de retour à une version plus ancienne, nouvelle vérification à chaque lancement.
- **En ligne** : le réseau de Steam chiffre, authentifie et relaie (les adresses IP ne circulent pas entre joueurs). Une partie privée demande un code, prouvé sans jamais être envoyé en clair. Seuls les membres du salon sont écoutés, avec un débit limité.
- **Page** : servie depuis la mémoire, aucun port ouvert, aucun accès au reste d'internet.
- **Triche** : dégâts, frags et tronçonneuse sont bornés chez chaque joueur. Il n'y a pas de serveur arbitre : un tricheur peut encore viser parfaitement ou se dire invincible. Jouez avec des gens de confiance.
- **Réseau local** (`jeu/serveur.js`) : code d'accès obligatoire, mais connexion non chiffrée.

## Steam

Le jeu utilise l'AppID 480 (Spacewar), l'application de test de Valve : pratique entre amis, pas prévue pour une vraie sortie. Pour ça, il faut son propre AppID et changer la valeur dans `interne/steam`. `client/steam/steam_api64.dll` vient du SDK Steamworks et reste soumise à sa licence.

## Dossiers

| Dossier | Contenu |
| --- | --- |
| `jeu/` | le jeu (jouable aussi en ouvrant `index.html`) ; textes anglais dans `langue.js` |
| `client/` | fenêtre, lanceur, icône |
| `interne/` | mises à jour et Steam |
| `outils/` | création des clés, construction et signature ; tournage du trailer ([mode d'emploi](outils/trailer/README.md)) |
| `docs/` | trailer du README (`trailer.webp` : aperçu animé, `trailer.mp4` : vidéo complète) |
| `essais/` | faux Steam et vérification des structures, pour les tests |
