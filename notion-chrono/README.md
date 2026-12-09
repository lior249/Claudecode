# Chrono de tâches — widget pour Notion

Un seul fichier (`index.html`), sans dépendance. Minuteurs (compte à rebours + alarme)
et chronomètres, par tâche. Les données restent dans le navigateur (localStorage).

## Mettre le widget dans Notion
1. Héberger `index.html` sur une URL publique (ex. Netlify Drop : glisser le dossier
   `notion-chrono` sur https://app.netlify.com/drop, ou GitHub Pages).
2. Dans Notion : taper `/embed`, coller l'URL, redimensionner le bloc.

Options d'URL : `?theme=dark` ou `?theme=light` pour forcer le thème.

## Utilisation
- Clic sur une tâche = la sélectionner ; double-clic ou ✎ = la modifier.
- Démarrer / Pause / Reprendre, +1 min, Réinitialiser. Barre d'espace = démarrer/pause.
- Option « Relancer automatiquement » pour enchaîner les sessions (type Pomodoro).
