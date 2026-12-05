# Flowbot : cahier des charges (brouillon)

Brouillon du 5 décembre 2026, d'après ton message vocal. Rien n'est codé. Les points marqués **❓** attendent ta réponse.

Le bot s'appelle **Floh** (Flohbot). Il remplace tous les anciens bots (Bob, PlugBot…), supprimés du serveur OVM Space. Le coaching n'est pas automatisé pour l'instant : tu envoies toi-même les liens.

## 1. Poster un résultat

1. Le membre poste dans **#résultats** : une capture (ou vidéo) + une description de son résultat.
2. Flowbot répond sous le message : « Ton résultat a l'air intéressant ! Donne-nous les chiffres » avec un bouton **Compléter mon résultat**.
   - Seul l'auteur peut cliquer.
   - Le bouton ouvre une fenêtre que **lui seul voit**, avec 3 champs : **vues**, **abonnés gagnés**, **dollars gagnés** (0 si rien).
3. Une fois rempli, le message de Flowbot affiche les 3 chiffres sous le résultat.
4. Sans réponse au bout de 24 h : un rappel en message privé (❓ à confirmer).

Flowbot peut lire les messages (autorisation « Message Content » de Discord). Mais « 1,2M », « 12k vues », « +300 abos » sont trop variables pour être lus sans erreur : il **pré-remplit** les champs avec ce qu'il a compris, et le membre corrige.

## 2. La validation

❓ Proposition : chaque résultat complété arrive dans un salon privé **#validation** (toi seul), avec les chiffres, la capture et deux boutons **Valider** / **Refuser**.
Un résultat ne compte (totaux, classement, rôles, salons win) **qu'une fois validé**, pour éviter les faux chiffres.

## 3. Les totaux de chaque membre

Pour chaque membre, Flowbot additionne ses résultats validés : **vues totales**, **abonnés totaux**, **dollars totaux**.
On ne garde ni les images ni les vidéos, seulement les chiffres.

## 4. Les rôles (clubs)

Donnés et mis à jour automatiquement selon les **dollars totaux** :
- **GOAT** : 1 000 $ ;
- **5K club** : 5 000 $ ;
- **10K club** : 10 000 $.

## 5. Le salon #stats : « Overmaxx 15 »

Un seul message, mis à jour tout seul à chaque validation : le **top 15 des membres qui ont gagné le plus d'argent** (dollars totaux), et rien d'autre.

- **Segmenté par club** (le rôle récompense) : 10K club, puis 5K club, puis GOAT, puis les autres.
- **La couleur du nom montre l'appartenance** : bleu pour l'accompagnement (Elite), rouge pour la Community payante, gris pour la communauté gratuite.
- Discord n'affiche pas une mention de membre dans la couleur de son rôle (seulement en bleu surligné). Deux solutions :
  - une pastille devant le nom (🔵 / 🔴 / ⚪) ;
  - ou le classement en **image** générée par Floh, où les couleurs sont libres.
- ❓ Tu m'envoies une capture d'exemple du classement voulu.

## 6. Les gros wins

Quand un résultat validé atteint **au moins un palier** : **100 000 vues**, **500 abonnés** ou **50 $** en une seule vidéo, Flowbot le publie dans le salon win du niveau du membre :

| Niveau du membre (selon son rôle) | Salon | Message sous le résultat | Lien en bas |
|---|---|---|---|
| Communauté gratuite | #win-gratuit | « Même avec la formation gratuite, on peut faire ce genre de résultat : il en est la preuve. » | la Community |
| Community (payante) | #win-community | « Voici ce qu'une bonne formation et une bonne communauté permettent de faire. » | la Community |
| Accompagnement | #win-accompagnement | « Voici ce qu'un suivi personnalisé, rien que pour toi, peut te permettre d'obtenir. » | l'Accompagnement |

- Le message mentionne **@everyone** et le membre.
- Il met en avant **le chiffre le plus impressionnant** : celui qui dépasse le plus son palier. Par exemple : « @Lucas vient de faire 2,4 M de vues en une seule vidéo ! »
- **5 modèles de messages par niveau**, tirés au hasard.
- En dessous : une belle carte (embed) avec la capture, les 3 chiffres, et un bouton lien vers l'offre.

## 7. Technique

- Un nouveau petit programme `flowbot`, dans son propre conteneur Docker sur le même serveur.
- Sa propre base (les membres, leurs résultats et leurs totaux).
- Tu crées l'application « Flowbot » sur le portail développeur Discord ; je te donne la procédure pas à pas.

## 8. À me donner

- La liste des salons et des rôles du serveur (ou je te propose une organisation complète).
- Les liens des offres (Community, Accompagnement).
- Une capture d'exemple du classement.

Les paiements sont coupés pour l'instant. Le site sera refait plus tard, de A à Z ; Floh ne gère pas les rôles de paiement pour le moment.
