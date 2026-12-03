# Plan de la nouvelle plateforme Overmaxx

Proposition du 3 décembre 2026. Elle reconstruit le parcours Elite autour de la nouvelle formation (`NOUVELLE_FORMATION.md`) et intègre les corrections de l'audit (`AUDIT_LOGIQUE.md`).
Les choix marqués **[à confirmer]** sont mes recommandations : je ne code rien avant ton accord.

Objectif : **presque plus de validation à la main**. L'IA corrige les exercices, les résultats normaux se valident tout seuls, et tu ne gardes que le coaching et les cas qui sortent de l'ordinaire.

---

## 1. Le nouveau parcours de l'élève

```
Paiement Elite
   │
   ▼
ACCUEIL (prénom, application, notifications)                       déjà fait
   │
   ▼
ZONE 1 · LAZY MODE (tests 1 à 6, corrigés par l'IA, 16/20)         ─► badge OVM bronze
   │   à la fin : réservation du coaching d'entrée (Contact)         [à confirmer]
   ▼
COACHING D'ENTRÉE (Contact) : niche, pays et type de contenu décidés ensemble
   │
   ▼
ZONE 2 · LANCE-TOI MON AMI
   1. choix (type de contenu, pays, niche), repris du coaching
   2. création du compte (captures, IA)
   3. chauffe du compte (captures, IA)
   4. partage du compte, validé tout seul si les captures sont validées ─► badge OVM argent
   │
   ▼
SUIVI (une vidéo par jour, résultats, updates), comme aujourd'hui, mais validé automatiquement
   │                                   ┌──────────────────────────────────────────────┐
   │   en parallèle, dès le Suivi ─────►│ ZONE 3 · OVERMAXX MODE (facultative)        │
   │                                   │ scripting, montage, ciblage, analyse        │─► badge OVM Elite
   ▼                                   └──────────────────────────────────────────────┘
GOAT (1 000 $ sur 28 jours), inchangé
```

- **Coachings de la semaine** : réservables dès la Zone 2 [à confirmer].
- **Profil L1 / L2** : il se déduit du **type de contenu choisi** (repost amélioré = L1, commentaire = L2) [à confirmer]. Il fixe le nombre d'exercices de montage (3 ou 6).
- **Ordre des exercices** : on les fait dans l'ordre, et chacun débloque le suivant [à confirmer].

## 2. La correction par l'IA (le cœur du système)

- **Pour toi**, une seule fois par exercice : le prompt de conception, joint à ta réalisation, te donne le prompt de validation. Tu le colles dans la plateforme (Gestion › Exercices).
- **Pour l'élève** : il envoie sa vidéo ou ses captures sur le site → la plateforme les envoie à Gemini avec le prompt de validation → la note revient en 1 à 2 minutes.
  - SI la note est ≥ 16/20 : l'exercice est validé et le suivant s'ouvre.
  - SINON : il voit le détail et « À corriger », et il recommence sans limite.
- **Ce que tu vois** : chaque note et chaque copie, dans la fiche de l'élève. Tu peux reprendre la main : « valider quand même » ou « refuser ».
- **Sécurité** :
  - la réponse de l'IA est lue dans un format imposé ;
  - au-delà de 5 essais ratés sur un exercice, tu es prévenu (élève bloqué) ;
  - les vidéos sont supprimées du serveur une fois l'exercice validé.
- **Ce qu'il faut** : une clé d'API Gemini, saisie sur le serveur (jamais dans la conversation). Le coût dépend du nombre et de la longueur des vidéos : à vérifier sur la page des prix de Google.
- **Les exercices sans IA** : le QCM du niveau 1 du hook, et peut-être celui de l'analyse, sont corrigés directement par le site.

## 3. Les badges OVM

- Le globe en pointillés, dans le style des badges des challenges, en 3 métaux :
  - **bronze** : Lazy Mode fini ;
  - **argent** : Lance-toi fini ;
  - **Elite** : OVERMAXX Mode fini.
- Ils vont dans la Trophy room (section « Badges ») avec la fenêtre de célébration.
- Ils peuvent servir de **condition pour participer aux challenges**, comme les trophées.
- D'autres badges viendront avec les futurs modules.

## 4. Les corrections de l'audit, intégrées

| Problème | Ce qui change |
|---|---|
| A · Changement de compte ou de niche | Une seule demande : « Changer de compte », « Changer de niche » ou « Les deux », avec un motif. Après ton accord, l'élève refait **Lance-toi** : étapes 2 à 4 pour un compte, étape 1 pour une niche. Un nouveau compte démarre une **nouvelle saison** : vues, abonnés et monétisation repartent de zéro ; revenus gagnés, trophées et badges restent ; l'ancien compte reste visible dans sa fiche. |
| B · Tout passe par toi | Résultats et updates **validés tout seuls au bout de 24 h** [à confirmer], sauf les anomalies (revenus déclarés, vues 10 fois supérieures à sa moyenne, capture manquante), qui restent dans À traiter. Plus un bouton **« Tout valider »** par catégorie. |
| C · Fin des 90 jours | À 14 jours, 7 jours et 1 jour de la fin : un **bilan** (revenus, vidéos, badges) et 3 choix : **prolonger** (paiement, prix à fixer), **passer à la Community**, ou terminer. Le jour J : un message de fin, et l'accès suit le choix. Pour toi : « Prolonger de X jours » sur la fiche. |
| D · Rappels perdus | Au redémarrage, Bob rattrape les rappels de moins de 3 h. |
| E · Jour actif | Avant le Suivi : un exercice envoyé. Pendant le Suivi : une vidéo déclarée **ou** un update envoyé [à confirmer]. Ouvrir le site ne suffit plus. |
| F · Absent à un coaching | 2 absences : avertissement fort ; 3 absences : un sinistre [à confirmer]. |
| G · Candidature | Les 20 questions, avec un refus automatique et poli quand un critère éliminatoire n'est pas rempli. On te présente le résumé des autres. Le message de refus propose la Community. |
| I · Challenges indéfinis | 90 jours au maximum ; à 30 jours sans gagnant, tu es prévenu. |
| J · Spots Feedback | Un spot se libère tout seul 7 jours après ton avis. |
| M · Restes | On supprime les bannières « annonces » qui n'ont plus d'écran. On fusionne remarques et messages en une seule conversation. On ajoute « Changer mon lien » pour les widgets. |

## 5. Ce que les élèves déjà inscrits deviennent

- **À l'étape 4 (Suivi)** : ils restent au Suivi. Le Lazy Mode et Lance-toi sont marqués « faits » ; ils reçoivent les badges bronze et argent, et peuvent faire OVERMAXX Mode.
- **Aux étapes 1 à 3** : ils passent dans la zone qui correspond. Tu choisis pour chacun depuis le Kanban [à confirmer].

## 6. L'ordre des livraisons

1. **Correction par l'IA** : stockage des prompts par exercice, envoi, note, déblocage. C'est la base de tout le reste.
2. **Zone 1 · Lazy Mode** et badge bronze, puis passage des élèves actuels.
3. **Zone 2 · Lance-toi**, badge argent, et le nouveau changement de compte ou de niche (A).
4. **Validation automatique et « Tout valider »** (B), rappels rattrapés (D), jour actif (E).
5. **Fin des 90 jours et prolongation** (C).
6. **Candidature à 20 questions** (G).
7. **Zone 3 · OVERMAXX Mode** (scripting, montage, analyse) et badge Elite.
8. Les petites corrections : F, I, J, M.

## 7. Ce que tu dois me fournir

- La **clé d'API Gemini**, saisie directement sur le serveur (je te dirai où).
- Les **prompts de validation** de chaque exercice, générés avec le prompt de conception.
- Les **vidéos des leçons**, ou leurs liens Whop, pour chaque zone.
- Les **images des 3 badges OVM**.
- Le **prix de la prolongation** Elite.

---

## 8. Décisions prises le 3 décembre 2026

- **La correction** : c'est le site qui fait noter les exercices par Gemini, avec une clé d'API. Il faut garder le coût bas (voir les réglages d'économie ci-dessous).
- **Les étapes deviennent** :
  1. **Tests** (Lazy Mode) ;
  2. **Positionnement** : Lance-toi mon ami (compte créé et chauffé, prouvé par des captures), **puis** le coaching d'entrée ;
  3. **Évolution** (le Suivi) ;
  4. **GOAT** : l'accompagnement est fini, l'élève est libre. Il n'apparaît plus dans le Kanban, et ses créneaux de coaching sont libérés (c'est voulu).
- **Le coaching d'entrée** ne se réserve qu'après le Lazy Mode **et** Lance-toi.
- **OVERMAXX Mode** reste facultatif.
- **Les notes** sont **sur 10** :
  - un test est validé à partir de **6/10** ;
  - **6/10 ou plus à tous les tests = profil L1** ;
  - **8/10 ou plus à tous les tests = profil L2** ;
  - au-dessus de 7, le correcteur est **sévère sur les détails** : c'est là que se joue le niveau.
- **Les résultats de vidéos et les updates** sont **validés tout seuls au bout d'1 heure** si tu ne les as pas validés avant.
- **Nouvelle page coach « Validés récemment »** : une carte par post. À gauche, le texte :
  - le nom de l'élève ;
  - la date du post ;
  - la période ;
  - le nombre d'heures mises avant l'update ;
  - les vues ;
  - les abonnés ;
  - le lien de la vidéo.

  À droite, la capture, bien cadrée.

## 9. Garder le coût de Gemini bas

- Le modèle **Flash** (ou **Flash-Lite**), jamais Pro.
- Les vidéos analysées en **résolution réduite**.
- Une **durée maximale de 90 secondes** par vidéo envoyée.
- **5 corrections par exercice et par jour** au maximum, par élève.
- Une **limite de dépense mensuelle** réglée dans le compte Google.
- On commence par l'**offre gratuite** de Gemini, avec ses limites. Attention : sur l'offre gratuite, Google peut utiliser les vidéos envoyées pour améliorer ses produits.

## 10. Précisions du 3 décembre 2026 (suite)

- **Lance-toi mon ami** (étape Positionnement), dans cet ordre :
  1. les leçons : création et paramétrage du compte, les plans de lancement, **Lancement 1** (pour le contenu L1, repost amélioré), **Lancement 2** (pour le contenu L2, commentaire), les problèmes ;
  2. **une fois les vidéos Lancement 1 et Lancement 2 regardées**, l'élève peut **réserver son coaching d'entrée** ;
  3. le choix du type de contenu, du pays et de la niche ;
  4. la création du compte, puis sa chauffe (captures corrigées par l'IA) ;
  5. le partage du compte.
- **Le niveau et le type de compte** :
  - le **niveau** (L1 ou L2) vient des notes du Lazy Mode ;
  - le **type de compte** est soit L1 (repost amélioré), soit L2 (commentaire) ;
  - un élève de niveau L2 peut choisir un compte L1 ;
  - un élève de niveau L1 ne peut **pas** choisir un compte L2.
- **Les vidéos déclarées** (les posts) ne sont jamais à valider : elles comptent dès leur déclaration.
- **Les résultats et les updates** sont **validés tout seuls 30 minutes après leur envoi** si tu ne les as pas vus. Tu peux ensuite les revoir dans « Validés récemment » et **contester** une validation (demande de correction à l'élève).
- **Gemini** : **3 corrections par exercice, par élève et par jour** au maximum.
- **Plus tard** : ouvrir la plateforme à la Community payante (sans l'accompagnement), avec moins de parties ; et revoir les prix des pages de vente.
- **Budget de la correction par l'IA** : 15 à 20 $ par mois pour 25 nouveaux élèves par mois.
