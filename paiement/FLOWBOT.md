# Floh : cahier des charges (brouillon)

Version du 5 décembre 2026. Floh est codé dans le dossier `floh/` (installation : `floh/README.md`). Tout est en **dollars**.

Le bot s'appelle **Floh** (Flohbot). Il remplace tous les anciens bots (Bob, PlugBot…), supprimés du serveur OVM Space. Le coaching n'est pas automatisé pour l'instant : tu envoies toi-même les liens.

## 1. Poster un résultat

1. Le membre poste dans **#wins-free** : une capture (ou un lien) + une description de son résultat.
2. Floh répond sous le message avec un bouton **Compléter mon résultat** (seul l'auteur peut cliquer).
3. Le bouton affiche d'abord, au membre seul, des conseils et un exemple :
   - le temps que la vidéo a pris, depuis quand elle est postée, son ressenti, un conseil pour ceux qui se lancent ;
   - ⚠️ « Ne dévoile surtout pas ta niche » ;
   - l'exemple : « 🚀 J'ai fait 10k en une vidéo 🚀 J'ai posté cette vidéo il y a un mois sans y passer vraiment de temps, ça m'a pris 30 minutes environ. La vidéo n'a rien de spécial en elle-même, j'ai juste suivi les méthodes de la formation 👌 ».
4. Puis « Remplir mon résultat » : la description, les **vues**, les **abonnés gagnés** et les **dollars** (facultatifs : vide = 0, mais au moins un chiffre), et jusqu'à **3 images en plus** de la capture du post. Floh pré-remplit ce qu'il a lu dans le message. Il n'y a pas de type à choisir : Floh décide seul de ce qui est mis en avant.
5. Sur le post du membre : rien tant qu'il n'a pas rempli, ❗ une fois rempli (en attente de ton avis), ✅ dès que tu approuves.
 Sans réponse au bout de 24 h : un rappel en message privé.

## 2. La validation

1. Une fois le résultat rempli, la réponse de Floh disparaît de #wins-free : il ne reste que le post, avec ❗ (en attente) puis ✅ (validé). Le résultat reste enregistré.
2. Chaque résultat rempli arrive sous forme de **carte dans ton salon de notifications** (privé), avec une mention. Boutons : **Valider**, **Demander une modification** (ton message est envoyé au membre, et le bouton « Modifier mon résultat » revient sous son post), **Corriger**, **Refuser**, **Voir le post**. Une fois ta décision prise, la carte disparaît. Pour annuler une validation, retire le ✅ du post : le résultat sort du classement, son gros win est retiré du salon win, le ❗ revient et une nouvelle carte arrive.
3. À **17 h 30 (GMT)**, s'il reste des résultats pas encore validés, Floh te le rappelle dans ce salon, avec un lien vers chaque carte.
4. **Dès que tu valides** (ou annules, ou corriges) : totaux, rôle de club et classement #ranking-stats à jour tout de suite, sans aucune mention. Si c'est un gros win, il est **publié tout de suite** dans le salon win du membre (Elite → #wins-elite, Space ou gratuit → #wins-ovm). Sinon, il compte seulement dans le classement.
5. À **18 h (GMT)** : **un seul @everyone** dans chaque salon win qui a reçu des gros wins depuis la dernière mention. C'est la seule mention de la journée.
6. **Un ancien post** (avant Floh, ou pas suivi) : ajoute la réaction ⭐ dessus. Floh répond sous le post avec « Compléter mon résultat » et envoie un message privé à l'auteur pour l'inviter à le compléter (facultatif). Ensuite, même parcours.
   Sur un résultat déjà validé dont le gros win n'est jamais parti, la ⭐ le publie tout de suite. Floh te dit toujours ce qu'il a fait dans ton salon de notifications. `/reinitialiser confirmer:True` remet tout à zéro (les réglages restent).
7. **Un post supprimé** par le membre : s'il était validé, le résultat reste dans le classement ; sinon il ne compte plus.

## 2 bis. Le salon de test

Un résultat posté dans le salon de test suit le même parcours. À la fin, « Confirmer et voir l'aperçu » publie **dans le salon de test** le gros win exactement comme il serait publié, sans mentionner personne. Rien n'est compté ni notifié.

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

Un résultat approuvé est un gros win s'il atteint **au moins un palier** : **100 000 vues**, **500 abonnés** ou **50 $** en une seule vidéo. Floh le publie dès que tu le valides :
- membre gratuit ou Community (rôle Space) : **#wins-ovm** ;
- accompagnement (rôle Elite) : **#wins-elite**.

**Ce qui est mis en avant : l'argent, puis les vues, puis les abonnés.**
- S'il y a de l'argent : « @membre vient de faire **250 $** pour **400 000 vues** ! »
- Sinon, s'il y a des vues : « @membre vient de faire **400 000 vues** en une seule vidéo ! »
- Sinon, les abonnés : « @membre vient de gagner **800 abonnés** en une seule vidéo ! »
- Dès 500 abonnés, ils s'ajoutent : « **250 $** pour **400 000 vues** et **800 abonnés** ».

Les images (la capture du post et celles ajoutées dans la fenêtre, 4 au plus) s'affichent en galerie dans la carte.

**La publication :**
1. un message :
   - l'accroche (5 formulations par cas, tirées au hasard) ;
   - une phrase selon le niveau (5 par niveau) ;
   - l'appel à l'action : « 👉 Tu veux des résultats pareils ? Rejoins l'accompagnement. » pour un membre Elite, « … Rejoins la formation. » pour les autres ;
   - pas d'@everyone sur chaque win : à 18 h, **un seul @everyone** par salon win qui a reçu des wins (« Les résultats viennent d'être mis à jour ! Venez voir ceux qui ont fait les meilleures stats du serveur ces dernières 24 h 👆 ») ;
2. une seule carte : le texte du membre, copié tel quel, et sa capture. Pas de tableau de chiffres. La barre de la carte prend la couleur du rôle le plus haut du membre (Elite bleu, Space rouge, $5k et $10k Club jaune…) ;
3. les boutons **Rejoindre l'accompagnement maintenant** ou **Rejoindre la formation maintenant** (vers le salon upgrade), et **Voir le post** ;
4. les réactions 😱 🔥 🚀 👍.

Les 5 formulations de chaque cas sont dans `floh/src/logique.js`.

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
| `upgrade` | le salon upgrade |
| `notifications` | ton salon privé (les cartes à valider et le rappel de 17 h 30) |
| `test` | ton salon de test |
| `role_accompagnement` | Elite |
| `role_community` | Space |
| `role_goat` | GOAT (à créer) |
| `role_5k` | $5k Club |
| `role_10k` | $10k Club |

Les salons, les rôles et les liens des offres se règlent dans Discord avec `/configurer` : pas besoin de me les donner.

Les paiements sont coupés pour l'instant. Le site sera refait plus tard, de A à Z ; Floh ne gère pas les rôles de paiement pour le moment.
