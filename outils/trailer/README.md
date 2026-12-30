# Trailer

Tourne le trailer dans le vrai jeu, image par image, avec la musique et les bruitages d'origine.

Il faut [Node](https://nodejs.org), [ffmpeg](https://ffmpeg.org) et, une seule fois :

```bash
cd outils/trailer && npm install && npx playwright install chromium
```

Depuis la racine du dépôt :

| Commande | Résultat |
| --- | --- |
| `node outils/trailer/faire.js --essai` | une planche d'images par plan, pour vérifier vite |
| `node outils/trailer/faire.js --essai duel boss` | seulement ces plans |
| `node outils/trailer/faire.js` | tout le trailer |
| `node outils/trailer/faire.js boss` | refait ce plan, puis remonte la vidéo |

Tout arrive dans `sortie/trailer/` : `HARM-trailer.mp4` (1080p), `trailer.mp4` (léger) et `trailer.webp` (aperçu animé). Pour changer celui du README, copie les deux derniers dans `docs/`.

## Changer le trailer

- `temps.js` : l'ordre et la durée des plans, calés sur les sections de la musique.
- `plateau.js` : ce qui se passe dans chaque plan. `init()` place le joueur et les ennemis, `pas()` joue à sa place à chaque image, `leg()` affiche la légende.
- `page.js` : le temps au ralenti pendant le tournage. Pas besoin d'y toucher.

Si le jeu change beaucoup (cartes, armes, menu), commence par `--essai` pour repérer les plans à reprendre.
