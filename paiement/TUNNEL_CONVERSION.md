# Le tunnel de conversion Overmaxx

Brouillon du 4 décembre 2026, d'après ton plan. Rien n'est codé : relis, corrige, puis on le construit.

## 1. L'élève idéal de l'accompagnement

Les critères détaillés et les 20 questions sont dans `FORMULAIRE_QUALIFICATION.md`.

| Critère | Ce qu'on attend | S'il ne l'a pas |
|---|---|---|
| Budget | prêt à investir 500 à 800 € (l'accompagnement à 500 €, plus environ 100 € de matériel) | Community ; moins de 30 € : refus poli |
| Âge | 18 à 30 ans (jamais affiché sur le site) | plus de 30 ans : Community ; moins de 18 ans : refus poli |
| Montage | un PC assez puissant, ou un téléphone assez puissant (iPhone XR ou plus récent) ; a déjà fait du montage | Community |
| Temps | au moins 2 heures par jour | Community |
| Disponibilité | au moins un créneau entre 14 h et 23 h GMT (les heures de coaching) | Community |
| Expérience TikTok | déjà des comptes lancés : un plus, pas obligatoire | — |
| Attitude | coachable, pas évasif, pas borné | jugé par toi (texte, vocal, appel) |
| Paiement | par carte (expliqué dans la vidéo de la page du test) | n'élimine personne |

## 2. Les 3 profils, et où on les envoie

On ne dit jamais au prospect qu'il est « éligible » : il est simplement envoyé sur la bonne page.

1. **On ne peut pas l'aider** (moins de 18 ans, ou pas 30 € à investir) : un message poli, sans offre.
2. **Community** (il n'a pas le profil ou pas le budget de l'accompagnement) : la page Community.
3. **Accompagnement** (il a tout) : la page Accompagnement. S'il refuse, on lui propose la Community.

## 3. Le parcours, étape par étape

### Étape 1 · La page d'entrée
- La vidéo Wistia qui présente le produit, et rien d'autre (pas de résultats).
- Le bouton « Rejoindre » apparaît à une **seconde précise** de la vidéo (tu me la donnes ; réglable dans Gestion).
- Le bouton ouvre le formulaire.

### Étape 2 · Le formulaire de qualification (une question par écran, façon Tally)
1. Prénom et nom.
2. E-mail.
3. Numéro WhatsApp.
4. Âge : une roue à faire défiler, comme le choix d'une date sur iPhone.
5. As-tu un ordinateur qui fait tourner CapCut sans ramer ? (Oui / Non / Je ne sais pas)
6. As-tu un téléphone en plus de ton téléphone principal ? (Oui / Non, mais je peux en acheter un / Non)
7. Combien peux-tu investir en matériel pour te lancer ? (Moins de 50 € / 50 à 100 € / Plus de 100 €)
8. As-tu déjà essayé de monétiser un compte TikTok ? (Jamais / Oui, sans résultat / Oui, avec quelques revenus)
9. Combien de comptes as-tu déjà lancés ? (Aucun / 1 ou 2 / 3 ou plus)
10. Quel logiciel de montage utilises-tu ? (Aucun / CapCut / DaVinci Resolve ou Premiere Pro)
11. Questions sur la vidéo, pour vérifier qu'il l'a regardée et comprise **(tu me les donnes)**.
12. Quels sont tes objectifs ? Combien veux-tu gagner, pourquoi cette somme, et pourquoi nous ? (texte)

À l'envoi : le site trie, puis envoie sur la page Accompagnement ou Community, ou affiche le message de refus.

### Étape 3 · La page Accompagnement (ou Community)
- Sa propre vidéo, et le bouton qui apparaît à la seconde choisie.
- **Community** : paiement direct, puis accès à tout.
- **Accompagnement** : bouton « Je suis intéressé », puis « Ta place est presque réservée : voici ce que tu dois faire maintenant ». En dessous, un bouton « Je préfère la Community ».

### Étape 4 · Le test de l'accompagnement
1. Il regarde ton tutoriel YouTube et réalise la petite vidéo demandée.
2. Dans le tutoriel, tu dis un **code de validation** (un mot).
3. Il revient sur la page (ou la retrouve avec son e-mail) et envoie :
   - sa vidéo ;
   - un **message vocal** de 30 secondes à 2 minutes, enregistré sur la page : qui il est, pourquoi il veut rejoindre ;
   - le code de validation.
4. Tu examines toi-même les 3 éléments dans Overmaxx (pas l'IA) : **Retenu** ou **Refusé**.
5. Il reçoit la réponse **par e-mail**.

### Étape 5 · L'appel de closing (s'il est retenu)
1. L'e-mail le renvoie vers une page qui explique comment se préparer :
   - avoir l'argent sur sa carte, car l'accompagnement se paie uniquement par carte ;
   - être dans un endroit calme ;
   - être à l'heure.
2. Il choisit son créneau, dans les **4 prochains jours** au maximum (conseil de la vidéo de Hans).
3. Il envoie un mot-clé au **numéro WhatsApp du bot**, qui lui demande son e-mail, le reconnaît et lui confirme le jour et l'heure de l'appel.
4. Le bot le relance 24 h, 12 h (avec une petite vidéo), 2 h et 10 min avant l'appel.
5. L'appel : tu le closes. Paiement par carte, puis accès (rôle Discord, plateforme).

## 4. Ce que tu verras dans Overmaxx (Gestion › Prospects)

- Tous les prospects, rangés par profil : On ne peut pas aider / Community / Accompagnement.
- Pour chacun : ses réponses, son âge, son matériel, son budget.
- Pour l'accompagnement : sa vidéo, son vocal, son code (juste ou faux), puis les boutons **Retenu** et **Refusé**.
- Le suivi : formulaire envoyé → test envoyé → retenu → appel réservé → payé (ou Community).

## 5. Ce qu'il faut mettre en place en dehors du site

- **L'envoi d'e-mails** : un service d'envoi (Brevo ou Resend, gratuits pour commencer) relié à ton nom de domaine. Sans ça, les e-mails finissent dans les indésirables.
- **Le bot WhatsApp** : l'API officielle de WhatsApp (Meta), avec un numéro dédié et un compte Meta Business vérifié.
  - Les rappels envoyés plus de 24 h après son dernier message doivent utiliser des **modèles de messages validés par Meta**, payants à l'unité (quelques centimes).
  - Il ne faut pas utiliser de bot non officiel : le numéro peut être banni.
- **Les paiements** : par l'API de Whop (carte) et de SasPay, comme tu l'as demandé (message à venir).

## 6. À me donner

- Les 3 vidéos Wistia (entrée, Accompagnement, Community) et la seconde où le bouton apparaît pour chacune.
- Les questions de vérification sur la vidéo d'entrée, avec leurs bonnes réponses.
- Le lien du tutoriel YouTube et le code de validation.
- Le texte du message de refus et le texte de la page « Ta place est presque réservée ».
