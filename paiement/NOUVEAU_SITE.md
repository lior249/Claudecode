# Le nouveau site OVM Online (plan)

Version du 5 décembre 2026. Le site s'appelle **OVM Online** et reste sur **overmaxx.online**. C'est ma compréhension de ta demande, à valider avant que je code. Le design garde ta DA actuelle (noir et vert), sans rose. Les points marqués **[?]** attendent ta réponse.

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

Il y a **2 gros coachings de 2 heures** au total, puis seulement des coachings de maintenance de 10 minutes.

1. **Réserver le coaching de démarrage (2 h)**, juste après le paiement, avant d'accéder à la formation.
   - Créneaux : **14 h – 16 h** et **16 h 30 – 18 h 30**, les jours où tu as mis tes disponibilités.
   - Date : entre **4 et 8 jours** après le jour où il réserve (les 4 premiers jours ne sont pas sélectionnables).
2. **Les 7 tests**, en attendant le coaching. Chaque test a **2 parties** (14 envois au total). Pour chaque partie, il envoie :
   - le texte rendu par Gemini (il fait le test sur Gemini et colle le résultat) ;
   - sa réalisation : une vidéo ou des photos.
   Aucune validation : c'est envoyé, c'est fait. Toi, tu vois tout dans la fiche de l'élève.
3. **Confirmer le coaching**, une fois les 14 envois faits : la capture de la fin de la formation + le mot-clé **BANANA13** (en majuscules, sans espace). Sans ça, le coaching n'est pas confirmé.
4. **Délai dépassé** (le jour du coaching arrive sans BANANA13) : le coaching est annulé et la réservation bloquée. Message : « Le délai que tu avais choisi pour ton coaching est passé. Écris à ton coach pour replanifier : il te demandera pourquoi tu n'as pas validé à temps, et te dira quand vous pourrez le planifier. » Dans le chat, il choisit **« Demander le coaching de démarrage »**. Tant que tu ne l'autorises pas, il ne peut pas réserver ; dès que tu autorises, il choisit un nouveau créneau.
5. **Fin du coaching de démarrage** : **30 minutes avant la fin** du créneau (15 h 30 ou 18 h), tu reçois une notification « Valider l'étape de [membre] ? ». Tu réponds oui, pendant ou juste après le live. Il peut alors :
   - réserver ses **coachings de maintenance** (10 minutes) ;
   - réserver son **2e gros coaching**, entre 4 et 8 jours plus tard, sur les mêmes créneaux.
6. **Fin du 2e gros coaching** : même notification. Ensuite, plus de gros coaching : seulement la maintenance.

**Les élèves déjà dans l'accompagnement**, quel que soit leur niveau, passent tous directement en **maintenance** (comme à l'étape 4) : pas de tests, pas de BANANA13, pas de gros coaching.

### Les coachings de maintenance

- **Réservée à l'accompagnement.**
- Séances de **10 minutes**, tous les jours, entre **21 h et 23 h** : 12 créneaux par jour (2 heures ÷ 10 minutes).
- **4 par semaine au maximum**, 2 au minimum conseillé (simple conseil, pas de blocage).
- Réservation au plus tard **4 heures avant**, comme aujourd'hui.

### Les deux plannings

Deux écrans de réservation, avec le même affichage : **les jours en colonnes**, les horaires en lignes, et tes créneaux libres en **carrés orange**. On voit la semaine en cours et les suivantes.
- **Gros coachings** : les 2 blocs (14 h – 16 h et 16 h 30 – 18 h 30).
- **Maintenance** : les créneaux de 10 minutes de 21 h à 23 h.

Tu donnes tes disponibilités chaque semaine depuis ton tableau de bord.

### Community (Space)

Pas de tests, pas de BANANA13, pas de coaching. Son parcours montre la formation ; il apparaît dans le classement dès qu'il a un résultat validé sur Discord.

## 5. Coach (accompagnement)

Une page en **forme de chat** (bulles, comme une messagerie) :
- **Envoyer un message** : texte libre. Il voit « Vu » dès que tu l'ouvres.
- **Demander de l'aide** : les choix déjà prêts (vues, abonnés, compte bloqué, revenus, technique, autre).
- Tu réponds depuis ton tableau de bord, dans le même fil.

## 6. Le classement (public)

- Une page du site **visible par tous, sans connexion** : le classement complet, sans limite.
- **Tout membre qui a un résultat validé sur Discord y apparaît**, gratuit, Community ou accompagnement, sans mot-clé ni condition. Le classement est séparé de la formation et de l'accompagnement.
- On retire la règle des 10 000 abonnés avant de pouvoir déclarer de l'argent : tout résultat validé sur Discord compte, argent compris.
- En haut : le **total généré dans OVM Space**, le nombre de membres.
- Sur Discord, sous l'Overmaxx 30 : « Pour voir le classement complet, clique ici », avec le lien.
- On peut cliquer sur un membre pour voir son profil public (ses chiffres, ses trophées).

## 6 bis. Ton tableau Kanban (coach)

3 colonnes : **Coaching 1**, **Coaching 2**, **Suivi**. Chaque carte : le nom, le statut et « Voir profil ».
Dans Coaching 1 et Coaching 2, le statut :
- **En cours** (gris) : tests pas encore tous envoyés, ou coaching 2 à planifier ;
- **Confirmé** (vert) : le jour réservé, le jour réservé au départ s'il a été replanifié, les exercices faits ;
- **En retard** (rouge) : coaching manqué ou tests pas envoyés à temps. Le jour réservé, ce qu'il a écrit dans la messagerie, « Notifier l'absence » (message dans son chat pour qu'il se justifie) et « Autoriser à replanifier ».

Sous chaque élève : **Terminé** (le coaching 1 demande le compte rendu, envoyé dans son chat et affiché dans Mon parcours ; la carte passe dans la colonne suivante) et **En retard (absent)**.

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

Toutes répondues. Prochaine étape : ta DA (image), puis je code.

## 10. Avancement

1. ✅ **Classement public relié à Discord + nouvelle DA** : Floh envoie chaque résultat validé (ou retiré) au site, et tout renvoie au démarrage puis toutes les 6 heures. Le classement `/classement` garde ton ancien affichage (top 100, podium, classement général, événements), visible sans connexion, avec les chiffres de Discord. Sous l'Overmaxx 30, sur Discord, un lien y mène. Barre du bas : Profil, Parcours, Coach, Classement, l'onglet actif en rond vert lumineux. Couleurs, profil et barre de progression : comme avant.
2. ✅ **Parcours et gros coachings** : au lancement, tous les élèves déjà là passent en maintenance (étape 4). Un nouvel élève réserve son coaching de démarrage (grille orange, J+4 à J+8, 14 h – 16 h ou 16 h 30 – 18 h 30 GMT), envoie les 7 tests × 2 parties (texte de Gemini + vidéo ou photos), puis confirme avec la capture et BANANA13. Délai dépassé : coaching annulé, il demande à son coach, qui l'autorise. Le coach ouvre ses créneaux, voit les tests et valide chaque gros coaching dans **Gros coachings** ; la 1re validation ouvre la maintenance et le 2e gros coaching. Le profil affiche « Ton coaching est réservé pour le…, dans X jours ». Reste : le parcours Community (avec l'étape 4 du site Community) et les vrais noms des 7 tests.
3. ✅ **Maintenance et tableau Kanban** : Mes coachings devient la maintenance : séances de 10 minutes, tous les jours de 21 h à 23 h GMT (12 par jour), grille jours × heures avec les créneaux libres en orange, 4 par semaine au plus (2 conseillées), au plus tard 4 heures avant, annulation jusqu'à 30 minutes avant. Au lancement, les anciens créneaux fixes et les séances à venir hors de 21 h – 23 h sont retirés. Les rappels de Bob et tes absences (Disponibilités) marchent comme avant. Élèves Elite devient le Kanban en 5 colonnes (l'ancien tableau reste en lien). 30 minutes avant la fin d'un gros coaching, Bob t'envoie « Valider l'étape de [membre] ? » avec un bouton Oui.
4. ✅ **Chat avec le coach** : l'onglet Coach devient un fil en bulles (l'élève à droite, en vert ; le coach à gauche), avec « Envoyer un message » (texte et images), « Demander de l'aide » (les choix d'avant, la demande arrive dans le fil) et, si le délai est passé, « Demander le coaching de démarrage ». « Vu » s'affiche sous ses messages dès que tu ouvres la conversation (et sous les tiens dès qu'il ouvre le chat). Côté coach : menu **Chat** (conversations, non lus en premier), tu réponds dans le même fil ; les messages de À traiter et de Bob ouvrent la conversation.
5. ✅ **Trophées sur Discord** : les trophées se calculent sur les résultats validés sur Discord (tous les membres, pas seulement l'accompagnement) : meilleure vidéo (« Vues Bronze » 10K → « Vues Or » 1M → Platine 5M), vues au total, abonnés gagnés, dollars (au total et GOAT sur 28 jours), régularité (jours d'affilée avec un résultat posté). Dès qu'un résultat validé en débloque un, Floh publie dans le salon win du membre (Elite → wins-elite, Space ou gratuit → wins-ovm), en le mentionnant : le résultat (sauf s'il vient de partir en gros win), puis la carte carrée du trophée (le trophée, son nom, l'action réussie). Sur le site, la même carte remplace la pièce dans la fenêtre « Nouveau trophée » et dans la Trophy room. Plus aucun lien vers la formation dans les trophées. Au lancement, les trophées déjà mérités sont donnés sans annonce (pas de rafale).
6. ✅ **Revenus du mois et trophées « one shot »** : sur Discord, le membre choisit « Résultat standard » ou « Revenu total du mois » (ouvert du 28 au 5). Le classement (site et #ranking-stats) ne compte que les revenus du mois : **Revenus totaux** (somme des mois) et **Record mensuel** (meilleur mois) ; sur Discord, le Monthly record board en haut, l'Overmaxx 30 en bas. Trophées : Vues en une vidéo (10K, 100K, 1M, 5M), Abonnés en une vidéo (1K, 10K, 100K), Revenus en un mois (50 $ à 10K, GOAT = 1 000 $ en un mois) ; plus de Compte ni de Régularité. Les trophées des anciens résultats sont recalculés ; `/trophees-anciens` les annonce (résultat + carte).
7. ✅ **Plus de rappels, Kanban en 3 colonnes, Mon parcours en étapes** : plus aucun rappel ni fenêtre pour poster une vidéo, un résultat ou une mise à jour, et plus de régularité à remplir (impossible de savoir s'il poste chaque jour : pas de trophée de régularité). Le profil affiche « Poste des vidéos chaque jour… regarde ce que tes concurrents font… » avec un bouton vers la communauté, et la heatmap en bas (les jours avec un résultat posté sur Discord). L'interface Formation est retirée (coach et élèves). Kanban : Coaching 1, Coaching 2, Suivi, avec les statuts (voir 6 bis). Mon parcours : 1. les tests ; 2. la date du coaching 1 (confirmé dès que les 14 parties sont envoyées, plus de BANANA13) ; 3. le compte rendu du coaching 1 et « Planifier le second coaching » ; 4. le suivi.
