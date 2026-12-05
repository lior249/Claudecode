# Floh, le bot d'OVM Space

Floh accueille les résultats des membres, te les fait vérifier, tient le classement **Overmaxx 30**, donne les rôles de club (GOAT, 5K club, 10K club) et publie les gros wins.

Le cahier des charges complet est dans `../paiement/FLOWBOT.md`.

---

## Installer Floh (une seule fois)

### 1. Créer le bot sur Discord

1. Va sur **discord.com/developers/applications**, puis **New Application**. Nom : `Floh`.
2. Onglet **Bot** :
   - mets son nom et sa photo ;
   - désactive **Public Bot** (personne d'autre ne pourra l'inviter) ;
   - active **Server Members Intent** et **Message Content Intent** (les deux interrupteurs « Privileged Gateway Intents »), puis **Save Changes** ;
   - appuie sur **Reset Token**, puis copie le jeton. Garde-le pour l'étape 4, ne le partage avec personne (ni dans une conversation).
3. Onglet **General Information** : copie l'**Application ID**.

### 2. Inviter Floh sur OVM Space

Ouvre ce lien en remplaçant `APPLICATION_ID` par l'identifiant copié :

```
https://discord.com/oauth2/authorize?client_id=APPLICATION_ID&scope=bot+applications.commands&permissions=268684288
```

Choisis OVM Space, puis **Autoriser**. Les autorisations demandées : voir les salons, envoyer des messages, intégrer des liens, joindre des fichiers, lire l'historique, mentionner @everyone, gérer les rôles.

### 3. Préparer le serveur

1. Crée (si besoin) les rôles **GOAT**, **5K club** et **10K club**.
2. Dans **Paramètres du serveur › Rôles**, fais glisser le rôle **Floh** **au-dessus** de ces 3 rôles. Sinon il ne peut pas les donner.
3. Active le **mode développeur** : Paramètres utilisateur › Avancés › Mode développeur.
4. Copie l'identifiant du serveur (appui long sur OVM Space › Copier l'identifiant) et le tien (appui long sur ton nom › Copier l'identifiant).

### 4. Lancer Floh sur le serveur

```bash
cd /opt/overmaxx && git pull && cd floh && ./deploy/floh.sh
```

La première fois, le script crée le fichier de réglages et s'arrête. Ouvre-le :

```bash
nano /opt/overmaxx/floh/floh.env
```

Remplis :
- `DISCORD_TOKEN` : le jeton de l'étape 1 ;
- `DISCORD_GUILD_ID` : l'identifiant du serveur ;
- `FLOH_ADMIN_ID` : ton identifiant.

Enregistre (Ctrl+O, Entrée, Ctrl+X), puis relance :

```bash
cd /opt/overmaxx/floh && ./deploy/floh.sh
```

Le script doit afficher « ✅ Floh tourne » et « Floh connecté ».

### 5. Régler les salons et les rôles

Dans n'importe quel salon d'OVM Space, tape `/configurer` et remplis :

| Champ | Sur OVM Space |
|---|---|
| `resultats` | #wins-free (tout le monde y poste ses résultats) |
| `stats` | #ranking-stats |
| `win_gratuit` | #wins-ovm |
| `win_community` | #wins-ovm |
| `win_accompagnement` | #wins-elite |
| `upgrade` | ton salon upgrade (le bouton « ⬆️ Upgrade » sous les gros wins y mène) |
| `notifications` | ton salon privé : les cartes à valider et le rappel de 17 h 30 (visible par toi et Floh) |
| `test` | ton salon de test |
| `role_accompagnement` | Elite |
| `role_community` | Space |
| `role_goat` | GOAT |
| `role_5k` | $5k Club |
| `role_10k` | $10k Club |

Tu peux tout remplir en une fois ou en plusieurs. Floh répond avec la liste des réglages : ✅ réglé, ⚠️ à faire.

Floh doit pouvoir écrire et ajouter des réactions dans tous ces salons, et mentionner @everyone dans #ranking-stats, #wins-ovm et #wins-elite.

---

## Au quotidien

**Deux types de résultats.** Sous chaque post, le membre choisit **Résultat standard** (les chiffres d'une vidéo) ou **Revenu total du mois** (ce qu'il a gagné sur le mois). Ce 2e bouton n'est ouvert que du 28 au 5 du mois suivant. Le classement ne compte que les revenus du mois : en haut de #ranking-stats, le **Monthly record board** (le meilleur mois de chacun), en bas l'**Overmaxx 30** (la somme des mois). Pour un même mois, c'est le dernier revenu validé qui compte. Les rôles de club suivent ce total.


**Les membres** postent une capture (ou un lien) dans #wins-free.
1. Floh répond « Compléter mon résultat ».
2. Le bouton affiche d'abord, au membre seul, des conseils et un exemple (le temps passé, depuis quand c'est posté, le ressenti, un conseil), avec l'avertissement « Ne dévoile surtout pas ta niche ».
3. Il appuie sur « Remplir mon résultat » : sa description, puis ses vues, ses abonnés gagnés et ses dollars (vide = 0, au moins un chiffre), et jusqu'à 3 images en plus de la capture de son post. Floh met automatiquement en avant l'argent, sinon les vues, sinon les abonnés.
4. Sur son post, Floh ajoute ❗ (rempli, en attente de ton avis), puis ✅ dès que tu valides. Sans réponse au bout de 24 h, Floh lui envoie un rappel en privé.

**Une fois le résultat rempli**, la réponse de Floh disparaît de #wins-free : il ne reste que le post du membre, avec ❗ (en attente) puis ✅ (validé). Le résultat, lui, reste enregistré.

**Toi, à tout moment, dans ton salon de notifications** : chaque résultat rempli y arrive sous forme de carte (texte, chiffres, captures), avec une mention pour la notification sur ton téléphone.
- **Valider**, **Demander une modification** (tu écris ce qu'il doit changer : Floh le lui envoie en privé et remet un bouton « Modifier mon résultat » sous son post ; sa carte se met à jour quand il corrige), **Corriger** les chiffres toi-même, ou **Refuser**.
- Une fois ta décision prise, la carte disparaît. Pour **annuler une validation**, retire le ✅ du post (appui long sur la réaction ✅, puis retire celle de Floh) : le résultat sort du classement, le ❗ revient et une nouvelle carte arrive chez toi. Si son gros win était publié, il est retiré du salon win.
- À **17 h 30**, s'il reste des résultats pas encore validés, Floh t'envoie un rappel dans ce même salon, avec un lien vers chaque carte.

**Dès que tu valides** (ou annules, ou corriges) un résultat :
- les totaux et les records du membre sont recalculés ;
- son rôle de club est mis à jour (GOAT, 5K club, 10K club) ;
- le classement Overmaxx 30 se met à jour tout seul dans #ranking-stats, sans aucun message ni mention.

**Un gros win** (100 000 vues, 500 abonnés ou 50 $ en une vidéo) est **publié dès que tu le valides**, sans @everyone : dans #wins-elite si l'auteur a le rôle Elite, sinon dans #wins-ovm. Un résultat plus petit compte seulement dans le classement.

**À 18 h (GMT)** : **un seul @everyone** dans chaque salon win qui a reçu des gros wins depuis la dernière mention : « Les résultats viennent d'être mis à jour ! Venez voir ceux qui ont fait les meilleures stats du serveur ces dernières 24 h ». C'est la seule mention de la journée.

**Un ancien post** (posté avant Floh, ou que Floh n'a pas suivi) : ajoute la réaction ⭐ dessus. Floh répond sous le post avec « Compléter mon résultat » et envoie un message privé à l'auteur pour l'inviter à le compléter. C'est facultatif pour lui ; s'il le remplit, il suit le parcours normal (carte, validation, gros win).

Une ⭐ sur un résultat **déjà validé** dont le gros win n'est jamais parti : Floh le publie tout de suite. Après chaque ⭐, Floh te dit dans ton salon de notifications ce qu'il a fait.

**Un post supprimé** par le membre : s'il était déjà validé, le résultat reste dans le classement.

Le classement est toujours affiché dans #ranking-stats, même avant le premier résultat.

**Un gros win publié**, c'est :
1. un seul message compact : l'accroche (l'argent passe toujours en premier : « @Lucas vient de faire **250 $** pour **400 000 vues** et **800 abonnés** ! » ; sans argent, les vues ; sinon les abonnés ; les abonnés s'ajoutent dès 500), une phrase selon le niveau du membre, puis l'appel à l'action : « 👉 Tu veux des résultats pareils ? Rejoins l'accompagnement. » (membre Elite) ou « … Rejoins la formation. » (les autres). Pas d'@everyone sur chaque win ;
2. une seule carte : le texte du membre, copié tel quel, et sa capture. La barre de la carte prend la couleur du rôle du membre (Elite bleu, Space rouge, clubs jaune…) ;
3. les boutons « Rejoindre l'accompagnement maintenant » ou « Rejoindre la formation maintenant » (vers le salon upgrade), et « Voir le post » ;
4. les réactions 😱 🔥 🚀 👍.

**Le salon de test** : poste un résultat dans ton salon de test, remplis-le, puis appuie sur « Confirmer et voir l'aperçu ». Floh publie dans le salon de test le gros win exactement comme il serait publié, sans mentionner personne. Rien n'est compté, et il n'apparaît pas dans le rappel.

**Commandes (réservées à toi)** :
- `/valider` : la liste des résultats à valider ;
- `/reinitialiser confirmer:True` : tout remettre à zéro (résultats, totaux, classement, rôles de club, réactions et cartes de Floh). Les réglages restent ;
- `/classement` : republier le classement sans rien ajouter (par exemple après avoir changé un rôle) ;
- `/trophees-anciens` : annoncer les trophées gagnés sur des résultats déjà validés (dans le salon win du membre : le résultat s'il n'y est pas encore, puis un seul message « vient de débloquer un trophée » ou « N trophées à la fois », la liste, les cartes côte à côte et le bouton « Voir tous les trophées de ce membre »). À lancer une fois après la mise à jour, puis quand tu veux ;
- `/configurer` : changer un salon ou un rôle.

---

## Dépannage

- Voir ce que fait Floh : `docker logs -f floh` (Ctrl+C pour sortir).
- Arrêter Floh : `docker stop floh`. Le relancer : `cd /opt/overmaxx/floh && ./deploy/floh.sh`.
- Les données (résultats, totaux, réglages) sont dans le volume Docker `floh_data` : elles restent quand Floh est mis à jour.
