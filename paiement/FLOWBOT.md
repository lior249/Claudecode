# Floh : cahier des charges (brouillon)

Version du 5 décembre 2026. Floh est codé dans le dossier `floh/` (installation : `floh/README.md`). Tout est en **dollars**.

Le bot s'appelle **Floh** (Flohbot). Il remplace tous les anciens bots (Bob, PlugBot…), supprimés du serveur OVM Space. Le coaching n'est pas automatisé pour l'instant : tu envoies toi-même les liens.

## 1. Poster un résultat

1. Le membre poste dans **#wins-free** : une capture (ou vidéo) + une description de son résultat.
2. Floh répond sous le message : « Ton résultat a l'air intéressant ! Donne-nous les chiffres » avec un bouton **Compléter mon résultat**.
   - Seul l'auteur peut cliquer.
   - Le bouton ouvre une fenêtre que **lui seul voit**, avec 3 champs : **vues**, **abonnés gagnés**, **dollars gagnés** (0 si rien).
3. Une fois rempli, le message de Floh affiche les 3 chiffres sous le résultat.
4. Sans réponse au bout de 24 h : un rappel en message privé.

Floh peut lire les messages (autorisation « Message Content » de Discord). Mais « 1,2M », « 12k vues », « +300 abos » sont trop variables pour être lus sans erreur : il **pré-remplit** les champs avec ce qu'il a compris, et le membre corrige.

## 2. La validation (chaque soir)

1. À **19 h 50 (GMT)**, s'il y a des résultats, Floh t'envoie un message privé avec un bouton « Voir les résultats ».
2. Pour chaque résultat : **Approuver**, **Refuser** ou **Corriger les chiffres**.
3. Quand tout est vérifié : **C'est bon, actualiser le classement**. C'est seulement là que les totaux, les rôles, les gros wins et le classement sont mis à jour, puis Floh mentionne @everyone dans le salon stats.
4. Tu as tout ton temps. Si tu n'actualises pas, la notification revient le lendemain à 19 h 50.
5. `/valider` permet de le faire à n'importe quelle heure.

## 3. Les totaux de chaque membre

Pour chaque membre, Floh additionne ses résultats validés : **vues totales**, **abonnés totaux**, **dollars totaux**.
On ne garde ni les images ni les vidéos, seulement les chiffres.

## 4. Les rôles (clubs)

Donnés et mis à jour automatiquement selon les **dollars totaux** :
- **GOAT** : 1 000 $ ;
- **5K club** : 5 000 $ ;
- **10K club** : 10 000 $.

## 5. Le salon #stats : « Overmaxx 30 »

Un seul message (une carte), mis à jour tout seul à chaque validation, sur le modèle de ta capture « Top 10 PvP Players » : des colonnes alignées dans des blocs sombres.

**3 colonnes par membre :**
1. **Total $** : l'argent gagné au total. C'est la seule colonne qui décide de l'ordre.
2. **Vues** : son record de vues en une seule vidéo.
3. **Abos** : son record d'abonnés gagnés en une seule vidéo.

**Segmenté par club** (le rôle récompense), du plus haut au plus bas :
- 💎 10K club ;
- 🔥 5K club ;
- 🐐 GOAT ;
- 👥 Communauté (tous les autres).

Un club vide affiche un tiret « — ».

**30 membres au maximum** au total. Les clubs se remplissent dans l'ordre : s'il y a 30 membres dans le 10K club, seul le 10K club s'affiche.

**Couleur du nom** = l'appartenance : bleu pour l'accompagnement, rouge pour la Community, gris pour le gratuit.
- Les couleurs s'affichent sur ordinateur.
- Sur téléphone, Discord affiche ces blocs sans couleur : le nom reste lisible, mais en blanc.

En bas : « Mis à jour il y a 2 minutes ».

Les pseudos sont coupés à 10 caractères pour que les colonnes tiennent sur téléphone.

## 6. Les gros wins

Quand un résultat validé atteint **au moins un palier** : **100 000 vues**, **500 abonnés** ou **50 $** en une seule vidéo, Floh le publie dans le salon win du niveau du membre :

| Niveau du membre (selon son rôle) | Salon | Message sous le résultat | Lien en bas |
|---|---|---|---|
| Communauté gratuite | #wins-ovm | « Même avec la formation gratuite, on peut faire ce genre de résultat : il en est la preuve. » | la Community |
| Community (payante, rôle Space) | #wins-ovm | « Voici ce qu'une bonne formation et une bonne communauté permettent de faire. » | la Community |
| Accompagnement (rôle Elite) | #wins-elite | « Voici ce qu'un suivi personnalisé, rien que pour toi, peut te permettre d'obtenir. » | l'Accompagnement |

- Le message mentionne **@everyone** et le membre.
- Il met en avant **le chiffre le plus impressionnant** : celui qui dépasse le plus son palier. Par exemple : « @Lucas vient de faire 2,4 M de vues en une seule vidéo ! »
- **5 modèles de messages par niveau**, tirés au hasard.
- En dessous : une belle carte (embed) avec la capture, les 3 chiffres, et un bouton lien vers l'offre.

## 7. Technique

- Un nouveau petit programme `floh`, dans son propre conteneur Docker sur le même serveur.
- Sa propre base (les membres, leurs résultats et leurs totaux).
- Tu crées l'application « Floh » sur le portail développeur Discord : la procédure est dans `floh/README.md`.

## 8. Les réglages

| Réglage `/configurer` | Choix sur OVM Space |
|---|---|
| `resultats` | #wins-free (tout le monde y poste ses résultats) |
| `stats` | #ranking-stats |
| `win_gratuit` | #wins-ovm |
| `win_community` | #wins-ovm (le même salon que les gratuits) |
| `win_accompagnement` | #wins-elite |
| `role_accompagnement` | Elite |
| `role_community` | Space |
| `role_goat` | GOAT (à créer) |
| `role_5k` | $5k Club |
| `role_10k` | $10k Club |

Les salons, les rôles et les liens des offres se règlent dans Discord avec `/configurer` : pas besoin de me les donner.

Les paiements sont coupés pour l'instant. Le site sera refait plus tard, de A à Z ; Floh ne gère pas les rôles de paiement pour le moment.
