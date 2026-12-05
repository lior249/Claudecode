# Floh, le bot d'OVM Space

Floh accueille les résultats des membres, te les fait vérifier chaque soir, tient le classement **Overmaxx 30**, donne les rôles de club (GOAT, 5K club, 10K club) et publie les gros wins.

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

### 5. Régler les salons, les rôles et les liens

Dans n'importe quel salon d'OVM Space, tape `/configurer` et remplis :
- `resultats` : le salon où les membres postent leurs résultats ;
- `stats` : le salon du classement ;
- `win_gratuit`, `win_community`, `win_accompagnement` : les 3 salons win ;
- `role_accompagnement` (bleu), `role_community` (rouge) : les rôles d'appartenance ;
- `role_goat`, `role_5k`, `role_10k` : les rôles de club ;
- `lien_community`, `lien_accompagnement` : les liens des offres (en `https://`).

Tu peux tout remplir en une fois ou en plusieurs. Floh répond avec la liste des réglages : ✅ réglé, ⚠️ à faire.

Pour que l'@everyone marche, Floh doit avoir le droit « Mentionner @everyone » dans `stats` et les 3 salons win.

---

## Au quotidien

**Les membres** postent une capture (ou un lien) avec une description dans `resultats`. Floh répond « Compléter mon résultat » : le membre remplit vues, abonnés et dollars dans une fenêtre que lui seul voit. Il peut modifier tant que tu n'as pas vérifié. Sans réponse au bout de 24 h, Floh lui envoie un rappel en privé.

**Toi, à 19 h 50 (GMT)**, s'il y a des résultats, Floh t'écrit en privé : « Voir les résultats ».
1. Pour chaque résultat : **Approuver**, **Refuser** ou **Corriger les chiffres** (puis approuver). « Voir le post » ouvre le message d'origine.
2. Quand tout est vérifié : **C'est bon, actualiser le classement**.
3. Floh alors :
   - ajoute les chiffres aux totaux et records des membres ;
   - donne les nouveaux rôles de club ;
   - publie les gros wins (100 000 vues, 500 abonnés ou 50 $ en une vidéo) dans le salon win du niveau du membre, avec @everyone ;
   - met à jour le classement Overmaxx 30 et prévient tout le monde (@everyone) dans `stats`.

Tu as tout ton temps : si tu n'actualises pas, la notification revient le lendemain à 19 h 50. Rien ne compte tant que tu n'as pas actualisé.

**Commandes (réservées à toi)** :
- `/valider` : vérifier les résultats à n'importe quelle heure ;
- `/classement` : republier le classement sans rien valider (par exemple après avoir changé un rôle) ;
- `/configurer` : changer un salon, un rôle ou un lien.

---

## Dépannage

- Voir ce que fait Floh : `docker logs -f floh` (Ctrl+C pour sortir).
- Arrêter Floh : `docker stop floh`. Le relancer : `cd /opt/overmaxx/floh && ./deploy/floh.sh`.
- Les données (résultats, totaux, réglages) sont dans le volume Docker `floh_data` : elles restent quand Floh est mis à jour.
