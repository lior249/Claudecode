# Audit de la logique d'Overmaxx

État au 3 décembre 2026, d'après le code (branche `claude/epic-euler-veql49`).
Partie 1 : comment l'application fonctionne aujourd'hui, avec ses conditions (SI / SINON) et ses boucles.
Partie 2 : les failles et les goulots d'étranglement trouvés, classés par priorité.
Partie 3 : les décisions à prendre avant de corriger.

---

# PARTIE 1 — La logique actuelle

## 1. Les trois portes d'entrée

```
Visiteur ──► overmaxx.online (page d'accueil) ──► « Rejoindre le Discord » (serveur gratuit)
                 │
                 ├─► /rejoindre/community ─► vidéo ─► « Rejoindre » ─► connexion Discord ─► paiement Community
                 └─► /rejoindre/elite ─────► vidéo ─► « Rejoindre » ─► connexion Discord ─► candidature Elite
```

- **Bouton « Rejoindre »** : bloqué tant que la vidéo n'est pas vue jusqu'à 97 %. SI aucune vidéo n'est réglée, il est libre. Une fois vue, il reste débloqué sur ce téléphone.
- **Connexion Discord** : obligatoire pour toutes les pages sauf l'accueil et les pages de présentation.
- **« Déjà membre ? »** : SI le site connaît un accès actif (Community payée, Elite, accompagnement, abonné par carte), ALORS « Tu es déjà membre » et pas de nouveau paiement.

## 2. Community (abonnement)

- **Paiement** : mobile money (SasPay) ou carte (lien Whop, s'il est réglé).
- **Durée** : 30 jours. Le rôle Discord est donné tout seul après le paiement.
- **Boucle de Bob (rappels de fin)** : à 10 jours, 5 jours, 3 jours, puis 24 h de la fin, une seule fois chacun.
- **À la fin** : SI pas renouvelé, ALORS le membre passe « En attente » pendant 15 jours (renouvellement au même prix possible), puis il est retiré du serveur des membres et gardé ou invité sur le serveur gratuit.
- **Paiement par carte (Whop)** : Bob repère le rôle donné par Whop grâce au journal d'audit Discord. SI Bob n'a pas la permission « Voir les logs du serveur », ALORS il ne sait pas si un rôle vient de Whop ou de toi.

## 3. Elite : candidature

```
formulaire 1 (nom, Discord) ─► « examen » ─┬─► Retenu ─► formulaire 2 (vidéo de présentation) ─► « vidéo » ─┬─► Validé ─► lien de paiement personnel ─► paiement ─► parcours Elite (90 jours)
                                           └─► Refusé                                                       └─► Refusé
```

- Transitions possibles : `examen → retenu`, `examen / retenu / vidéo → refusé`, `vidéo → validé`. Toutes à la main, par toi (site ou boutons de Bob).
- Le lien de paiement est **réservé au compte Discord du candidat** et ne sert qu'une fois.
- Relances : SI le candidat ne répond pas, Bob relance.
- **Les questions de filtrage (âge, PC, montage, disponibilités…) ne sont pas encore en place** : on en a discuté, mais rien n'est codé.

## 4. Elite : le parcours (4 étapes, puis GOAT)

| Étape | Ce que l'élève fait | Délai | Qui valide | Passage à la suivante |
|---|---|---|---|---|
| 1 · Test | 2 exercices vidéo (L1, L2) avec la note et le retour de l'IA | 72 h | toi | quand L1 et L2 sont validés, et que tu as choisi son profil type L1 ou L2 |
| 2 · Contact | réserver et faire le coaching d'entrée | 12 h pour réserver | toi | quand tu ouvres l'étape 3 après le coaching |
| 3 · Positionnement | envoyer sa niche (nom + capture), puis 3 vidéos (V1, V2, V3) | 72 h | toi (niche validée ou refusée, vidéos validées ou à corriger, correction en 24 h) | quand les 3 vidéos sont validées |
| 4 · Suivi | compte TikTok, 3 heures, 1 vidéo par jour, résultats, update du compte | chaque jour | toi | GOAT seulement par les résultats |
| GOAT | — | — | automatique | 1 000 $ générés sur 28 jours |

- **Étapes forcées** : depuis le Kanban, tu peux faire passer un élève de l'étape 1 à 4. Tu vois alors ce qui n'a pas été validé, et l'étape est notée « passée par toi ». GOAT ne se donne jamais à la main.
- **Étape 4, dans cet ordre obligatoire** : niche validée → compte TikTok → 3 heures → coachings de la semaine.
- **Compte TikTok** : 3 voies.
  1. Il a déjà un compte : méthode respectée ? abonnés de départ ? lien.
  2. Il crée un nouveau compte : 0 abonné au départ.
  3. Tu lui livres un compte : validé d'office.
- Une fois que tu as validé le compte, il est **verrouillé**.

## 5. Étape 4 : la boucle de chaque jour

```
heure de CRÉATION ─► Bob : « C'est l'heure de créer ta vidéo »
heure de PUBLICATION ─► Bob : « C'est l'heure de publier » + bouton « J'ai déjà posté » (vérifie s'il y a une vidéo déclarée)
     l'élève déclare sa vidéo (un ou plusieurs liens)
heure de RÉSULTATS ─► Bob : « C'est l'heure de tes résultats »
     ├─ chaque vidéo d'au moins 24 h sans résultats : capture, vues, abonnés (+ revenus et RPM une fois monétisé)
     ├─ l'update du compte du jour : capture des 28 derniers jours, vues, revenus, abonnés
     └─ le dimanche : « mets à jour tes vidéos bangers »
toi ─► tu valides ou tu demandes une correction (résultats, update)
```

- Chaque rappel n'est envoyé **qu'une fois par jour**, et **seulement dans l'heure qui suit** l'heure choisie. SI Bob est arrêté pendant cette heure, le rappel du jour est perdu.
- **Update d'une vidéo** : possible à la première heure de résultats qui arrive au moins 24 h après la publication. On peut la mettre à jour ensuite.
- **Revenus TikTok pas encore à jour** : l'élève choisit une heure, Bob le relance à cette heure.
- **Feedback (3 spots)** : l'élève envoie une vidéo avant de la publier. Le spot reste pris jusqu'à ce qu'il le libère.
- **Alerte** : SI les 3 derniers résultats validés font tous moins de 500 vues, ALORS une fenêtre « Demander de l'aide ? » s'ouvre, une fois par série.

## 6. Monétisation et preuves

```
abonnés ≥ 10 000 ─► formulaire « J'ai candidaté à la monétisation » ─► acceptée / refusée ─► tu vérifies la preuve
5 résultats envoyés ─► preuve d'audience (capture des pays des vues) ─► tu vérifies
monétisé + revenus ─► preuve de RPM ─► tu vérifies
```

- **Avant la monétisation**, le champ « revenus » est désactivé dans l'update du compte.

## 7. Objectifs, rôles, GOAT, trophées

- **Objectifs, dans cet ordre** : 10K vues, 1K abonnés, 100K vues, 5K abonnés, 10K abonnés, 1M vues, puis 50 $, 100 $, 500 $, 1 000 $, 1 500 $, 5 000 $ et 10 000 $. On n'affiche que le prochain.
- **Calcul** : sur les **updates validées uniquement**, en cumul. Le cumul ne recule jamais : il additionne ce qui sort de la fenêtre de 28 jours.
- **Rôles de revenus** (1 500 $, 5 000 $, 10 000 $) : SI le seuil est atteint, ALORS « rôle à confirmer » chez toi. Bob le donne quand tu confirmes.
- **GOAT** : 1 000 $ sur 28 jours glissants.
- **Trophées** :
  - les familles : Banger, Compte, Abonnés, Revenus, Régularité ;
  - ils sont calculés tout seuls ;
  - une fenêtre s'ouvre à la prochaine visite de l'élève.
- **Signaux banger**, une fois chacun :
  - 10K vues ;
  - abonnés ≥ 5 % des vues ;
  - RPM ≥ 1 $ ;
  - revenus ≥ 50 $.
- **Flamme** : jours d'affilée avec un update du compte. Elle s'allume à 3 jours.

## 8. Coaching privé

- **Réservation** : créneaux fixes chaque semaine, ou semaine par semaine. Entre le minimum et le maximum de séances par semaine, une seule par jour.
- **Annuler ou reporter** : seulement avant la limite fixée (un délai avant la séance).
- **Ton absence ou un imprévu** : les séances touchées sont annulées et l'élève reçoit 1 coaching en réserve (5 au maximum). Il peut le reprogrammer ou le garder.
- **Rappels** :
  - à l'élève, à l'avance (4 h, 3 h, 2 h ou 1 h 30, selon son choix) ;
  - à toi, 10 minutes avant, avec le bouton « envoyer l'invitation » ;
  - à 5 minutes : le lien du call part tout seul, à l'élève et à toi.
- **Validation, 5 minutes après la séance** :
  - **toi** : Valider ou Invalider. Si tu invalides :
    - « je n'étais pas disponible » → l'élève reçoit un coaching exceptionnel ;
    - « élève absent » → il reçoit un avertissement ;
    - « autre » → l'élève lit ta raison et reçoit un coaching exceptionnel ;
  - **l'élève** : il valide, ou il conteste. Une contestation se traite par « donner une réserve » ou « classer ».
- **Validation en avance** (séance faite en avance, annulée car pas nécessaire, live de groupe) : l'élève approuve ou refuse.
- **« Demander de l'aide »** : proposé avant chaque coaching, avec la possibilité de répondre « Je n'ai aucune question ».
- **Fin des 90 jours** : plus de réservation, plus de rappels quotidiens.

## 9. Absences et sinistres

```
aucune activité sur la plateforme : 3 jours ─► message ; 6 jours ─► avertissement ; 7 jours ─► SINISTRE (n / 3)
sinistré ─► rôle Elite retiré, fiche de sinistre à remplir (rappel toutes les 24 h) ─► toi : précisions / réhabiliter
toujours absent ─► +1 sinistre ; 3 sinistres = « sinistré total » (plus de lives individuels)
force majeure ─► compteur remis à 0, lives rendus, jours d'absence ajoutés à ses 90 jours
```

- **Ne comptent pas comme absence** : les jours où l'élève attend ta réponse (exercices ou vidéos envoyés, coaching d'entrée fait).

## 10. Communauté entre élèves

- **Suivre** : 10 places au maximum. On voit les nouvelles des membres suivis.
- **Concurrences** : 3 au maximum, à partir de l'étape 4. Le premier à atteindre le palier (1 000 $, 1 500 $, 5 000 $ ou 10 000 $) gagne.
- **Profils proches** : écart de 200 $ ou de 500 000 vues sur 10 jours.
- **Classement** : revenus validés, puis vues. Mis en cache 15 secondes.

## 11. Événements (challenges)

- **Création** :
  - une attente de 1 à 14 jours avant le départ ;
  - une durée de 1 à 30 jours, ou indéfinie ;
  - 1 à 3 gagnants ;
  - un palier par stat suivie ;
  - les trophées demandés pour participer ;
  - 5 événements à venir ou en cours au maximum.
- **Brouillon ou en ligne.** Les dates ne sont calculées qu'à la mise en ligne. Modifiable jusqu'à la fermeture des inscriptions.
- **Inscription** : seulement avant le départ, et seulement si l'élève a les trophées demandés.
- **Course** : chaque minute, le site regarde qui a atteint le palier (d'après les updates validées). Les premiers arrivés reçoivent le badge tout de suite. Fin quand tous les gagnants sont arrivés, ou quand la durée est écoulée.
- **Notifications** : à la publication, quand un élève devient éligible, puis à 10 jours, 5 jours, 3 jours et 24 h de la fin des inscriptions.

## 12. Fin de mois

- **Du 28 au 5** : « Update du mois » (revenus, avec 3 questions ou « Non ») et « Plus gros résultat ». Bob publie chaque réponse dans le forum Testimonials.
- **« Pas d'update ce mois-ci »** : possible.
- **Boucle** : un rappel par jour tant que l'update manque.

## 13. Bob et les deux serveurs

- **Serveur des membres** : rôles, salon d'attente, salon des sinistrés, résultats, Testimonials.
- **Serveur gratuit** :
  - détecté tout seul ;
  - les nouveaux arrivés sans programme en sont retirés après 24 h ;
  - les résultats y sont republiés avec le prénom et un lien ;
  - le message des offres y est affiché.
- **Boucle de Bob** : toutes les minutes (rappels, expirations, coachings, validations, événements).

---

# PARTIE 2 — Failles et goulots d'étranglement

Priorité : 🔴 à corriger avant d'accueillir plus d'élèves · 🟠 important · 🟡 confort.

## A. Changer de compte TikTok (ton exemple) 🔴

Ce qui se passe aujourd'hui quand un élève change de compte (Réglages, une fois que tu l'as autorisé) :

1. Il envoie **seulement le nouveau lien**. On ne lui redemande ni comment le compte a été créé, ni ses abonnés de départ : **les abonnés de l'ancien compte restent enregistrés comme point de départ**.
2. **L'état de monétisation de l'ancien compte est gardé.** Un compte neuf peut donc s'afficher « monétisé », avec le champ revenus actif, alors qu'il ne l'est pas.
3. **Ses statistiques mélangent les deux comptes.** Le cumul de vues et de revenus continue sur l'ancien compte, et l'objectif « abonnés » se met à reculer, puisque le nouveau compte en a moins.
4. Les preuves (audience, RPM) de l'ancien compte restent valables.
5. **On ne peut pas demander à changer de niche.** Une fois validée, elle est verrouillée, avec seulement « Écris-lui si tu as une vraie raison ».

**Ce que je propose :**
- **Une seule demande de changement**, avec trois choix : « Changer de compte », « Changer de niche » ou « Les deux », et un motif.
- **Après ton accord, le nouveau compte repasse par le formulaire complet de l'étape 4** (méthode respectée ? abonnés de départ ? lien), puis par ta validation.
- **Un compte neuf démarre une nouvelle « saison » de statistiques** :
  - les vues, les abonnés et la monétisation repartent de zéro ;
  - les revenus déjà gagnés et les trophées sont gardés ;
  - l'historique de l'ancien compte reste visible sur sa fiche.
- **Une nouvelle niche** repasse par ta validation, sans faire revenir l'élève à l'étape 3.

## B. Tout passe par ta validation 🔴 (le plus gros goulot)

Chaque élève de l'étape 4 te crée environ **2 validations par jour** : les résultats d'une vidéo et l'update du compte. S'y ajoutent les feedbacks, les preuves et les coachings à valider. Avec 30 élèves, ça fait **60 validations ou plus par jour**. Or les objectifs, les rôles, GOAT, les événements et la flamme ne comptent **que ce qui est validé** : si tu as du retard, toute la plateforme ralentit pour les élèves.

**Ce que je propose :**
- **Validation automatique des résultats « normaux »** au bout de X heures si tu n'as rien fait. Tu ne gardes que les cas qui sortent de l'ordinaire : gros chiffres, revenus déclarés, RPM bizarre, capture manquante.
- Ou bien un **bouton « Tout valider »** dans À traiter, par catégorie.

## C. Fin des 90 jours Elite 🔴

Quand les 90 jours sont finis, aujourd'hui :
- les coachings et les rappels s'arrêtent sans prévenir personne ;
- il n'y a **aucun message à l'élève ni à toi**, aucune offre de prolongation, aucun bilan.
- **Incohérence** : le site dit « Elite est un paiement unique », mais un prix de renouvellement Elite existe dans les réglages.

**Ce que je propose :**
- **Une séquence de fin** :
  - à 14 jours, 7 jours et 1 jour de la fin : un bilan (revenus, vidéos, trophées) et une proposition (prolonger, passer à la Community, ou terminer) ;
  - le jour de la fin : un message de clôture ;
  - le rôle et les accès sont réglés selon le choix.
- **Côté coach** : « Prolonger de X jours » sur la fiche.

## D. Rappels perdus si Bob redémarre 🟠

Un rappel n'est envoyé que **dans l'heure** qui suit l'heure choisie. SI Bob ou le serveur redémarre à ce moment (une mise à jour, par exemple), le rappel du jour est perdu. C'est peut-être pour ça que tu n'as plus eu certains rappels.

**Proposition** : rattraper le rappel au redémarrage, s'il a moins de 3 h de retard.

## E. Absences mesurées sur l'activité du site 🟠

Une absence, c'est « aucune interaction sur la plateforme ». Un élève qui ouvre seulement le site n'est pas forcément actif ; et l'inverse, un élève qui travaille sur TikTok sans rien déclarer devient sinistré.

**Proposition** : compter comme jour actif **une vidéo déclarée ou un update envoyé**, pas une simple visite.

## F. Coaching « élève absent » sans conséquence 🟠

Si tu invalides un coaching parce que l'élève était absent, il reçoit un avertissement, mais **rien n'est compté**.

**Proposition** :
- compter ses absences aux coachings ;
- à 2 absences : un avertissement fort ;
- à 3 : un sinistre, ou la perte de ses lives individuels de la semaine.

## G. Candidature sans tri automatique 🟠

Le formulaire de candidature ne demande encore que le nom et le Discord. Tout le tri (âge, PC, expérience, disponibilités, endroit calme) repose sur toi.

**Proposition** : les 20 questions dont on a parlé, avec un **refus automatique et poli** quand un critère qui élimine n'est pas rempli. Les autres réponses te sont présentées dans un résumé.

## H. Un candidat refusé repart sans rien 🟡

Un candidat Elite refusé ne reçoit aucune autre proposition.

**Proposition** : dans le message de refus, proposer la Community avec le lien de sa page de présentation.

## I. Événements « indéfinis » sans issue 🟡

Un challenge indéfini que **personne n'atteint ne finit jamais** et occupe une des 5 places pour toujours.

**Proposition** :
- une durée maximale de sécurité, par exemple 90 jours ;
- ou un rappel au coach au bout de 30 jours : « personne n'a atteint le palier, prolonger ou clôturer ? ».

## J. Les feedbacks ne se libèrent jamais 🟡

Les 3 spots restent pris tant que l'élève ne les libère pas. S'il oublie, il est bloqué, et les vidéos restent sur le serveur.

**Proposition** : libérer tout seul un spot 7 jours après ton avis.

## K. Les rôles Discord donnés à la main 🟡

- La vérification « déjà membre » ne regarde que les données du site, pas les rôles Discord. Un membre à qui tu as donné un rôle à la main peut donc arriver jusqu'au paiement.
- Les rôles donnés par Whop ne sont reconnus que si Bob a la permission « Voir les logs du serveur ».

**Proposition** : vérifier aussi les rôles Discord au moment du « Rejoindre ».

## L. Un seul coach possible 🟡

Toute l'application suppose **un seul coach** : un seul compte administrateur, un seul calendrier, un seul « À traiter ». Pour ajouter un assistant ou un deuxième coach plus tard, il faudra **répartir les élèves** entre coachs.

## M. Restes et petites incohérences 🟡

- **Les bannières « annonces »** (l'ancien Planifier) n'ont plus d'écran pour en créer ni en retirer. À supprimer ou à remettre.
- **Remarques et messages** : deux systèmes proches pour parler à un élève. À fusionner en une seule conversation.
- **Lien des widgets** : valable 5 ans, et il ne peut pas être annulé.
- **Préchargement des pages** : charger d'avance une page marque ses notifications comme lues avant même que tu l'ouvres. Le risque est plus faible depuis qu'on ne précharge plus qu'au toucher.
- **Questions par IA de l'update du mois** : pas encore faites (il manque la clé d'API).
- **Passage GOAT et coachings** : quand un élève n'a plus le rôle Elite, Bob libère ses créneaux de coaching, et c'est aussi le cas quand il **passe GOAT**. À confirmer : un GOAT perd-il ses coachings ?
- **Une seule heure de publication par jour** : un élève qui poste 2 fois n'a pas de 2e rappel. C'est voulu, à confirmer.

---

# PARTIE 3 — Décisions à prendre

1. **Changement de compte (A)** : d'accord pour une demande unique (compte, niche ou les deux), puis le formulaire complet et une nouvelle « saison » de statistiques ? Les revenus déjà gagnés restent-ils comptés dans le classement ?
2. **Validations (B)** : validation automatique au bout de combien d'heures ? Ou plutôt « Tout valider » ?
3. **Fin des 90 jours (C)** : que propose-t-on à l'élève (prolongation payante et à quel prix, passage à la Community, rien) ?
4. **Absence (E)** : qu'est-ce qu'un « jour actif » : une vidéo déclarée, un update, ou les deux ?
5. **Absence au coaching (F)** : quelle sanction, et à partir de combien d'absences ?
6. **Candidature (G)** : la liste des critères qui éliminent (voir notre échange sur les 20 questions).
7. **Challenges indéfinis (I)** : une durée maximale, ou un rappel au coach ?
8. **Feedback (J)** : libérer un spot tout seul après combien de jours ?

Je propose de corriger dans cet ordre : **A → B → C → D → G**, puis le reste.
