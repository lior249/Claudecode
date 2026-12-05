'use strict';
// Démarrage de Floh : lit les réglages, ouvre la base, connecte le bot.
const { creerFloh, ouvrirBase } = require('./service');
const { demarrerBot } = require('./bot');

const lire = (nom, defaut = '') => (process.env[nom] ?? defaut).trim();
const config = {
  token: lire('DISCORD_TOKEN'),
  guildId: lire('DISCORD_GUILD_ID'),
  adminId: lire('FLOH_ADMIN_ID'),
  fuseau: lire('FUSEAU', 'Africa/Abidjan'),
  heureMaj: lire('HEURE_MAJ', '18:00'),
  fichierBase: lire('FICHIER_BASE', './data/floh.db'),
  // Le site OVM Online : Floh lui envoie les résultats validés (classement complet). Vide = rien n'est envoyé.
  siteUrl: lire('SITE_URL', 'https://overmaxx.online').replace(/\/+$/, ''),
  flohCle: lire('FLOH_CLE'),
};
const manque = ['token', 'guildId'].filter((k) => !config[k]);
if (manque.length) {
  console.error(`Réglages manquants dans floh.env : ${manque.map((k) => ({ token: 'DISCORD_TOKEN', guildId: 'DISCORD_GUILD_ID' })[k]).join(', ')}`);
  process.exit(1);
}
if (!/^\d{1,2}:\d{2}$/.test(config.heureMaj)) {
  console.error('HEURE_MAJ doit être au format 18:00');
  process.exit(1);
}

const floh = creerFloh({ base: ouvrirBase(config.fichierBase), fuseau: config.fuseau, heureMaj: config.heureMaj });
demarrerBot({ floh, config });
