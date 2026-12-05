# Le nouveau site OVM (plan)

Version du 5 décembre 2026. C'est ma compréhension de ta demande, à valider avant que je code. Les points marqués **[?]** attendent ta réponse.

## 1. Le principe

- **Discord (Floh)** : tous les résultats sont postés, complétés et validés sur Discord. Le site n'a plus de validation de résultats.
- **Le site** : il montre ce qui découle de Discord (classement, profils, trophées) et garde :
  - les paiements (l'interface de paiement actuelle) ;
  - le parcours de l'accompagnement (7 tests, déblocage du coaching) ;
  - la réservation des coachings et leurs rappels ;
  - le chat avec le coach ;
  - les trophées.
- **Le lien entre les deux** : chaque résultat validé sur Discord est envoyé au site par Floh (adresse interne protégée par une clé secrète). Le site calcule alors totaux, classement, régularité et trophées.
- On retire du site : la validation des résultats, les étapes de la formation telles qu'elles sont aujourd'hui, la correction par l'IA sur le site.

## 2. La barre de navigation (en bas)

| Accompagnement (Elite) | Community (Space) |
|---|---|
| Mon profil | Mon profil |
| Mon parcours | Mon parcours |
| Coach | — |
| Classement | Classement |

Pas de « Poster un résultat » sur le site : tout passe par Discord.

## 3. Mon profil

- Comme aujourd'hui : chiffres, trophées.
- **La régularité** : elle monte à chaque jour où le membre poste un résultat validé sur Discord. Message d'encouragement pour poster plus souvent.
- Pour l'accompagnement : « Ton coaching est réservé pour le jeudi 12 décembre, dans 7 jours. »

## 4. Mon parcours

### Accompagnement (Elite)

1. **Réserver le coaching de 2 heures** juste après l'acceptation : il choisit un créneau libre (comme dans le tunnel).
2. **Les 7 tests**, en attendant le coaching. Chaque test a **2 parties** (14 envois au total). Pour chaque partie, il envoie :
   - le texte rendu par Gemini (il fait le test sur Gemini et colle le résultat) ;
   - sa réalisation : une vidéo ou des photos.
   Aucune validation : c'est envoyé, c'est fait. Toi, tu vois tout dans la fiche de l'élève.
3. **Débloquer le coaching**, une fois les 14 envois faits : la capture de la fin de la formation + le mot-clé **BANANA13** (en majuscules, sans espace).
4. Message : « Ton coach est notifié de la fin de ta formation. Il va t'écrire sur Discord pour planifier ton premier coaching. » Tu reçois la capture sur ton tableau de bord, et il peut ensuite planifier ses coachings.

Les élèves déjà à l'**étape 3 ou 4** sont considérés comme ayant fini : ils planifient directement, sans tests ni mot-clé.

### Community (Space)

Pas de tests ni de réalisations. Il entre seulement **BANANA13** pour confirmer qu'il a fini la formation : ça le fait **apparaître dans le classement**.

## 5. Coach (accompagnement)

Une page en **forme de chat** (bulles, comme une messagerie) :
- **Envoyer un message** : texte libre. Il voit « Vu » dès que tu l'ouvres.
- **Demander de l'aide** : les choix déjà prêts (vues, abonnés, compte bloqué, revenus, technique, autre).
- Tu réponds depuis ton tableau de bord, dans le même fil.

## 6. Le classement (public)

- Une page du site **visible par tous, sans connexion** : le classement complet, sans limite.
- En haut : le **total généré dans OVM Space**, le nombre de membres.
- Sur Discord, sous l'Overmaxx 30 : « Pour voir le classement complet, clique ici », avec le lien.
- On peut cliquer sur un membre pour voir son profil public (ses chiffres, ses trophées).

## 7. Les trophées

### Sur Discord

Dès qu'un membre débloque un trophée, Floh publie dans son salon win (Elite → #wins-elite, Space ou gratuit → #wins-ovm), en mentionnant le membre :
1. **le résultat** qui a débloqué le trophée, comme un gros win normal (accroche, son texte, sa capture, boutons, réactions) ;
2. juste en dessous, **un second message : la carte du trophée**, une image **carrée (1:1)** avec :
   - le trophée ;
   - son libellé (par exemple « Vues Or ») ;
   - l'action réalisée (par exemple « 1 000 000 de vues en une vidéo »).

Si ce résultat vient déjà d'être publié comme gros win, Floh ne le republie pas : la carte du trophée arrive juste après.

### Sur le site

- Le trophée s'affiche sous forme de **carte** (trophée, libellé, action réalisée), la même que sur Discord, au lieu de l'affichage actuel sur fond flou.
- **Plus aucun lien** vers la formation sur les trophées (les leçons conseillées sont retirées).

## 8. Ce qui reste comme avant

Paiements, rappels de coaching, salle des trophées, tableau de bord admin (avec en plus : les captures BANANA13 et les envois des 14 parties).

## 9. Questions

1. **« OVM Online »** : c'est le nouveau nom du site, ou son adresse (nom de domaine) ? **[?]**
2. **Les 2 catégories de coaching individuel** : la première, c'est le coaching de 2 heures. Quelle est la seconde (les coachings de 30 minutes réservés chaque semaine, comme aujourd'hui) ? **[?]**
3. **BANANA13 pour l'accompagnement** : le coaching se débloque tout de suite quand le mot-clé est bon (tu vois la capture après coup), ou il attend ton approbation ? **[?]**
4. **Le classement** : seulement ceux qui ont entré BANANA13 (Community et accompagnement), ou aussi les membres gratuits qui postent dans #flex-resultats ? **[?]**
