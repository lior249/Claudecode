'use strict';
// Floh sur Discord : écoute les résultats, fiches à remplir, notifications au coach, gros wins publiés dès
// la validation, mention de 18 h, classement, clubs, ⭐ sur les anciens posts, et un salon de test.
const {
  Client, GatewayIntentBits, Partials, Events, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder,
  TextInputBuilder, TextInputStyle, ChannelType, LabelBuilder, FileUploadBuilder, AttachmentBuilder, PermissionFlagsBits, SlashCommandBuilder, MessageFlags,
} = require('discord.js');
const { groupes, dollars } = require('./nombres');
const { NIVEAUX, CLUBS, PALIERS, clubDe, rangClub, grosWin, carteClassement, carteRecords, classement, messageWin, messageTrophee, messageTrophees, messageReduction, moisDuRevenu, nomMois } = require('./logique');

const { carteConcours, messageGain, annonceFin, lireLots, SUIVIS } = require('./concours');
const BANNIERE_CONCOURS = require('node:path').join(__dirname, 'assets', 'challenge.png');

const EPHEMERE = MessageFlags.Ephemeral;
const REACTIONS = ['😱', '🔥', '🚀', '👍'];
// L'appel à l'action sous un gros win, selon le produit qui a mené à ce résultat.
const OFFRES = {
  accompagnement: { cta: "👉 **Tu veux des résultats pareils ? Rejoins l'accompagnement.**", trophee: "👉 **Tu veux apprendre à faire pareil ? Rejoins l'accompagnement.**", bouton: "Rejoindre l'accompagnement maintenant" },
  community: { cta: '👉 **Tu veux des résultats pareils ? Rejoins la formation.**', trophee: '👉 **Tu veux apprendre à faire pareil ? Rejoins la formation.**', bouton: 'Rejoindre la formation maintenant' },
  gratuit: { cta: '👉 **Tu veux des résultats pareils ? Rejoins la formation.**', trophee: '👉 **Tu veux apprendre à faire pareil ? Rejoins la formation.**', bouton: 'Rejoindre la formation maintenant' },
};
const SALONS = [
  ['resultats', 'salon_resultats', 'Le salon où les membres postent leurs résultats'],
  ['stats', 'salon_stats', 'Le salon du classement Overmaxx 30'],
  ['win_gratuit', 'salon_win_gratuit', 'Le salon win des membres gratuits'],
  ['win_community', 'salon_win_community', 'Le salon win de Space'],
  ['win_accompagnement', 'salon_win_accompagnement', "Le salon win de l'accompagnement"],
  ['upgrade', 'salon_upgrade', 'Le salon upgrade (bouton sous les gros wins)'],
  ['notifications', 'salon_notifications', 'Ton salon privé : les résultats à valider et le rappel de 17 h 30'],
  ['test', 'salon_test', 'Le salon de test : aperçu sans mention, jamais compté'],
  ['concours', 'salon_concours', 'Le salon des concours (au mérite)'],
  ['winners', 'salon_winners', 'Le salon winners-deal : un fil privé par gagnant'],
];
const ROLES = [
  ['role_accompagnement', 'role_accompagnement', "Le rôle des membres de l'accompagnement (bleu)"],
  ['role_community', 'role_community', 'Le rôle Space (communauté payante)'],
  ['role_goat', 'role_goat', 'Le rôle GOAT (1 000 $)'],
  ['role_5k', 'role_5k', 'Le rôle 5K club (5 000 $)'],
  ['role_10k', 'role_10k', 'Le rôle 10K club (10 000 $)'],
];

function commandes() {
  const configurer = new SlashCommandBuilder().setName('configurer').setDescription('Régler les salons et les rôles de Floh')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator).setDMPermission(false);
  for (const [nom, , desc] of SALONS) configurer.addChannelOption((o) => o.setName(nom).setDescription(desc).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement));
  for (const [nom, , desc] of ROLES) configurer.addRoleOption((o) => o.setName(nom).setDescription(desc));
  return [
    configurer,
    new SlashCommandBuilder().setName('valider').setDescription('Voir les résultats à valider')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator).setDMPermission(false),
    new SlashCommandBuilder().setName('reinitialiser').setDescription('Tout remettre à zéro : résultats, classement et rôles de club (les réglages restent)')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator).setDMPermission(false)
      .addBooleanOption((o) => o.setName('confirmer').setDescription('Coche « True » pour confirmer : tout sera effacé').setRequired(true)),
    new SlashCommandBuilder().setName('classement').setDescription('Republier le classement Overmaxx 30 (sans rien ajouter)')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator).setDMPermission(false),
    new SlashCommandBuilder().setName('ovm-concours').setDescription('Lancer un concours au mérite (titre, description et critères ensuite)')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator).setDMPermission(false)
      .addStringOption((o) => o.setName('suivi').setDescription('La stat suivie : le cumul de tous ses résultats pendant le concours').setRequired(true).addChoices(
        { name: 'Le nombre de résultats postés', value: 'resultats' }, { name: 'Les vues (cumul)', value: 'vues' },
        { name: 'Les revenus en $ (cumul)', value: 'dollars' }, { name: 'Les abonnés (cumul)', value: 'abonnes' }))
      .addIntegerOption((o) => o.setName('gagnants').setDescription('Nombre de gagnants').setRequired(true)
        .addChoices(...[1, 2, 3, 5, 10].map((n) => ({ name: `${n} gagnant${n > 1 ? 's' : ''}`, value: n }))))
      .addNumberOption((o) => o.setName('jours').setDescription('Durée du concours, en jours (ex. 7 ; 0.5 = 12 h)').setRequired(true).setMinValue(0.04).setMaxValue(90))
      .addStringOption((o) => o.setName('reduction').setDescription('Réduction sur la formation, en % : 50, ou une par place : 100/75/50').setRequired(true).setMaxLength(40))
      .addStringOption((o) => o.setName('mois').setDescription('Durée de la réduction, en mois : 3, ou une par place : 6/3/1').setRequired(true).setMaxLength(40))
      .addRoleOption((o) => o.setName('role').setDescription('Le rôle concerné : mentionné, et seul à pouvoir participer (vide = tout le monde)'))
      .addRoleOption((o) => o.setName('role2').setDescription('Un 2e rôle concerné'))
      .addRoleOption((o) => o.setName('role3').setDescription('Un 3e rôle concerné'))
      .addAttachmentOption((o) => o.setName('banniere').setDescription('Ta bannière, à la place de « Challenge » (au-dessus du message)'))
      .addAttachmentOption((o) => o.setName('image').setDescription('Une image du concours (affichée dans le message)')),
    new SlashCommandBuilder().setName('concours-gerer').setDescription('Voir les concours en cours ; les modifier ou les supprimer (dans l\'heure qui suit)')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator).setDMPermission(false),
    new SlashCommandBuilder().setName('trophees-anciens').setDescription('Annoncer les trophées gagnés sur les résultats déjà validés (résultat + carte du trophée)')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator).setDMPermission(false),
  ].map((c) => c.toJSON());
}

const bouton = (id, label, style = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const lien = (url, label) => new ButtonBuilder().setURL(url).setLabel(label).setStyle(ButtonStyle.Link);
// Seule une image compte (par son type, ou par son extension si Discord ne le donne pas).
// Audio, message vocal, vidéo, fichier, lien ou texte seul : ce n'est pas un résultat.
const estMedia = (a) => /^image\//.test(a.contentType || '') || (!a.contentType && /\.(png|jpe?g|gif|webp|heic)$/i.test(a.name || ''));
const estResultat = (msg) => [...msg.attachments.values()].some(estMedia);
const rangee = (...b) => new ActionRowBuilder().addComponents(...b.filter(Boolean));
const lienPost = (guildId, r) => `https://discord.com/channels/${guildId}/${r.salon_id}/${r.message_id}`;
const MAX_IMAGES_EN_PLUS = 3;
// Plusieurs images dans une carte : Discord les affiche en galerie si les cartes partagent le même lien (4 au plus).
function galerie(carte, images, url) {
  const [premiere, ...autres] = images.slice(0, 4);
  return [{ ...carte, url, image: premiere ? { url: premiere } : undefined }, ...autres.map((u) => ({ url, image: { url: u } }))];
}
// Récap du mois : seulement les chiffres qui ne sont pas à 0.
const chiffres = (r) => {
  if (r.type === 'monetisation') return '✅ **Monétisation activée**';
  if (r.type === 'mensuel') {
    return [`📅 **Récap du mois** (${nomMois(r.mois)})`, Number(r.vues) > 0 ? `👁️ **Vues au total** ${groupes(r.vues)}` : null,
      Number(r.dollars) > 0 ? `💵 **Dollars au total** ${dollars(r.dollars)}` : null].filter(Boolean).join('\n');
  }
  return `👁️ **Vues** ${groupes(r.vues)}\n👥 **Abonnés** ${groupes(r.abonnes)}\n💵 **Dollars** ${dollars(r.dollars)}`;
};
// Les trois types de résultat : le récap du mois n'est ouvert que du 28 au 5.
function choixType(r, maintenant = Date.now(), fuseau = 'Africa/Abidjan') {
  const mois = (r.type === 'mensuel' && r.mois) || moisDuRevenu(maintenant, fuseau);
  return rangee(
    bouton(`floh:remplir:${r.id}`, 'Résultat standard', ButtonStyle.Primary),
    bouton(`floh:monet:${r.id}`, 'Monétisation activée', ButtonStyle.Success),
    bouton(`floh:mensuel:${r.id}`, mois ? `Récap de ${nomMois(mois).split(' ')[0]}` : 'Récap du mois (du 28 au 5)', ButtonStyle.Success).setDisabled(!mois),
  );
}

// La réponse de Floh sous un résultat.
function reponseResultat(r) {
  if (r.statut === 'incomplet') {
    return {
      embeds: [{ color: 0xf0b232, description: `Ton résultat a l'air intéressant, <@${r.auteur_id}> ! 🔥\nRemplis les détails de ton résultat (vues, abonnés, dollars) pour qu'il entre dans le classement.${r.test ? '\n\n🧪 Salon de test : rien n\'est compté.' : ''}` }],
      components: [rangee(bouton(`floh:completer:${r.id}`, 'Compléter mon résultat', ButtonStyle.Primary), bouton(`floh:decliner:${r.id}`, 'Décliner'))],
    };
  }
  if (r.test) {
    return {
      embeds: [{ color: 0xf0b232, description: `${chiffres(r)}\n\n🧪 Test : confirme pour voir le gros win tel qu'il serait publié.` }],
      components: [rangee(bouton(`floh:apercu:${r.id}`, 'Confirmer et voir l\'aperçu', ButtonStyle.Success), bouton(`floh:completer:${r.id}`, 'Modifier'))],
    };
  }
  // Réponse remise sous le post quand le coach demande une modification.
  if (r.statut === 'complet') {
    return {
      embeds: [{ color: 0xf0b232, description: `✏️ Le coach te demande une modification, <@${r.auteur_id}>.\nAppuie sur le bouton pour corriger ton résultat.` }],
      components: [rangee(bouton(`floh:completer:${r.id}`, 'Modifier mon résultat', ButtonStyle.Primary))],
    };
  }
  return { embeds: [{ color: 0x5c5f66, description: chiffres(r) }], components: [] };
}

// La carte d'un résultat dans ton salon de notifications, avec tes boutons de coach.
function carteNotif(r, { guildId, images = [] }) {
  const win = grosWin(r);
  const etat = {
    complet: ['⏳ À valider', 0xf0b232],
    approuve: [`✅ Validé · dans le classement${r.win_id ? ' · gros win publié' : ''}`, 0x2f9e5b],
    refuse: ['❌ Refusé', 0x5c5f66],
    supprime: ['🗑️ Post supprimé par le membre', 0x5c5f66],
  }[r.statut] || ['⏳ En cours', 0xf0b232];
  const boutons = r.statut === 'complet'
    ? [bouton(`floh:ok:${r.id}`, 'Valider', ButtonStyle.Success), bouton(`floh:modif:${r.id}`, 'Demander une modification', ButtonStyle.Primary), bouton(`floh:corr:${r.id}`, 'Corriger'), bouton(`floh:non:${r.id}`, 'Refuser', ButtonStyle.Danger)]
    : (['approuve', 'refuse'].includes(r.statut) ? [bouton(`floh:annuler:${r.id}`, 'Annuler ma décision')] : []);
  return {
    embeds: galerie({
      color: etat[1],
      title: `${etat[0]} · ${r.pseudo}`,
      description: `${r.description.slice(0, 1500)}\n\n${chiffres(r)}${win ? '\n\n🏆 **Gros win**' : ''}`,
    }, images, lienPost(guildId, r)),
    components: r.statut === 'supprime' ? [] : [rangee(...boutons, lien(lienPost(guildId, r), 'Voir le post'))],
  };
}

function demarrerBot({ floh: f, config, journal = console }) {
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessageReactions],
    partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.User],
  });
  const R = (cle) => f.reglage(cle);
  const heureMaj = config.heureMaj.replace(':', ' h ').replace(' h 00', ' h');
  let proprietaire = null;
  const estAdmin = (id) => id === config.adminId || id === proprietaire;
  const adminId = () => config.adminId || proprietaire;

  const serveur = () => client.guilds.fetch(config.guildId);
  // /ovm-concours : les options attendent la fenêtre (titre, description, critères), 15 minutes au plus.
  const concoursEnPreparation = new Map();
  async function salon(id) {
    if (!id) return null;
    try { return await client.channels.fetch(id); } catch { return null; }
  }
  async function message(salonId, id) {
    const s = await salon(salonId);
    try { return s && id ? await s.messages.fetch(id) : null; } catch { return null; }
  }
  // Les liens des pièces jointes Discord expirent : on relit le message pour avoir un lien frais.
  // Les images du post, puis celles ajoutées dans la fenêtre (gardées sur la réponse de Floh).
  // (les images ajoutées sont gardées sur la réponse de Floh en test, sur ta carte de notification sinon).
  async function imagesDe(r, { duPostSeulement = false } = {}) {
    const liens = [];
    const sources = duPostSeulement ? [[r.salon_id, r.message_id]] : [[r.salon_id, r.message_id], [r.salon_id, r.reponse_id], [R('salon_notifications'), r.notif_id]];
    for (const [salonId, id] of sources) {
      const m = id ? await message(salonId, id) : null;
      for (const a of m?.attachments.values() || []) if ((a.contentType || '').startsWith('image/')) liens.push(a.url);
    }
    return liens.slice(0, 4);
  }

  // Les images ajoutées dans la fenêtre : Floh les recopie sur sa réponse (les liens d'envoi expirent vite).
  async function telecharger(fichiers) {
    const images = [...(fichiers?.values() || [])].filter((a) => (a.contentType || '').startsWith('image/') && a.size <= 10 * 1024 * 1024).slice(0, MAX_IMAGES_EN_PLUS);
    const pieces = [];
    for (const [k, a] of images.entries()) {
      try {
        const rep = await fetch(a.url);
        if (rep.ok) pieces.push(new AttachmentBuilder(Buffer.from(await rep.arrayBuffer()), { name: `image-${k + 1}.${(a.name.split('.').pop() || 'png').toLowerCase()}` }));
      } catch (e) { journal.error('Floh : image ajoutée', e.message); }
    }
    return pieces;
  }
  function niveauDuMembre(membre) {
    if (!membre) return null;
    if (R('role_accompagnement') && membre.roles.cache.has(R('role_accompagnement'))) return 'accompagnement';
    if (R('role_community') && membre.roles.cache.has(R('role_community'))) return 'community';
    return 'gratuit';
  }

  // Où envoyer tes notifications : ton salon privé, sinon en message privé.
  async function notifier(contenu) {
    const s = await salon(R('salon_notifications'));
    if (s) return s.send(contenu);
    const admin = adminId() && (await client.users.fetch(adminId()).catch(() => null));
    return admin ? admin.send(contenu).catch(() => null) : null;
  }
  const mentionAdmin = () => (adminId() ? { content: `<@${adminId()}>`, allowedMentions: { users: [adminId()] } } : {});

  // Sur le post du membre : ❗ rempli, en attente de ton avis ; ✅ approuvé ; rien sinon.
  async function marquer(r, force) {
    const voulu = force !== undefined ? force : ({ complet: '❗', approuve: '✅' }[r.statut] || null);
    const m = await message(r.salon_id, r.message_id);
    if (!m) return;
    for (const e of ['❗', '✅']) {
      if (e !== voulu) await m.reactions.cache.get(e)?.users.remove(client.user.id).catch(() => {});
    }
    if (voulu) await m.react(voulu).catch(() => {});
  }

  const carte = async (r) => carteNotif(r, { guildId: config.guildId, images: await imagesDe(r, { duPostSeulement: true }) });
  async function majNotif(r, pieces) {
    const m = r.notif_id ? await message(R('salon_notifications'), r.notif_id) : null;
    if (m) await m.edit({ content: m.content, ...(await carte(r)), ...(pieces?.length ? { attachments: [], files: pieces } : {}) }).catch(() => {});
    return m;
  }
  // Un résultat rempli (ou modifié) : sa carte dans ton salon de notifications, avec les images ajoutées.
  async function signalerResultat(r, pieces) {
    if (await majNotif(r, pieces)) return;
    const m = await notifier({ ...mentionAdmin(), ...(await carte(r)), ...(pieces?.length ? { files: pieces } : {}) });
    if (m?.channelId === R('salon_notifications')) f.noterNotif(r.id, m.id);
  }
  const lienCarte = (r) => (r.notif_id && R('salon_notifications') ? `https://discord.com/channels/${config.guildId}/${R('salon_notifications')}/${r.notif_id}` : lienPost(config.guildId, r));


  // ---------- Un gros win (vrai ou aperçu de test) ----------
  async function publierWin(s, r, niveau, { test = false } = {}) {
    const n = NIVEAUX[niveau] || NIVEAUX.gratuit;
    const g = await serveur();
    const membre = await g.members.fetch(r.auteur_id).catch(() => null);
    const images = await imagesDe(r);
    const upgrade = R('salon_upgrade');
    const enTete = test
      ? `🧪 **Aperçu (test)** · en vrai, publié dans ${R(n.salon) ? `<#${R(n.salon)}>` : `le salon ${n.salon.replace('salon_', '')} (non réglé)`}. Ici, personne n'est mentionné.\n${grosWin(r) ? '' : `ℹ️ Ce résultat n'atteint aucun palier (${groupes(PALIERS.vues)} vues, ${PALIERS.abonnes} abonnés ou ${PALIERS.dollars} $) : en vrai, il compterait dans le classement mais ne serait pas publié.\n`}\n`
      : '';
    const offre = OFFRES[niveau] || OFFRES.gratuit;
    const m = await s.send({
      content: `${enTete}${messageWin(niveau, `<@${r.auteur_id}>`, r)}\n${offre.cta}`,
      // Une seule carte : le texte du membre et sa capture, dans la couleur de son rôle.
      embeds: galerie({
        color: membre?.displayColor || n.couleur,
        author: { name: membre?.displayName || r.pseudo, icon_url: membre?.displayAvatarURL() },
        description: r.description.slice(0, 2000) || '—',
      }, images, lienPost(config.guildId, r)),
      components: [rangee(upgrade && lien(`https://discord.com/channels/${config.guildId}/${upgrade}`, offre.bouton), lien(lienPost(config.guildId, r), 'Voir le post'))],
      // Pas d'@everyone sur chaque win : un seul par salon, à 18 h.
      allowedMentions: test ? { parse: [] } : { users: [r.auteur_id] },
    });
    for (const e of REACTIONS) await m.react(e).catch(() => {});
    return m;
  }

  // ---------- Les concours (giveaways au mérite) ----------
  const FUSEE = '🚀';
  const embedsConcours = (c, o) => [{ color: 0xc8f23a, image: { url: 'attachment://banniere.png' } }, carteConcours(c, o)];
  // Les participants : ceux qui ont cliqué sur 🚀 sous le message (sans les bots).
  async function participants(c) {
    const m = await message(c.salon_id, c.message_id);
    const r = m?.reactions.cache.find((x) => x.emoji.name === FUSEE);
    const ids = new Set();
    if (!r) return ids;
    let apres;
    for (let page = 0; page < 50; page++) {
      const lot = await r.users.fetch({ limit: 100, ...(apres ? { after: apres } : {}) }).catch(() => null);
      if (!lot || !lot.size) break;
      for (const u of lot.values()) if (!u.bot) ids.add(u.id);
      apres = lot.lastKey();
      if (lot.size < 100) break;
    }
    const roles = String(c.role_id || '').split(',').filter(Boolean);
    if (c.public === 'tous' && !roles.length) return ids;
    // Concours réservé : ceux qui n'y ont pas droit ne comptent pas, et leur 🚀 est retirée.
    const g = await serveur();
    const ok = new Set();
    for (const id of ids) {
      const membre = g.members.cache.get(id) || await g.members.fetch(id).catch(() => null);
      const droit = membre && (c.public === 'tous' || niveauDuMembre(membre) === c.public) && (!roles.length || roles.some((x) => membre.roles.cache.has(x)));
      if (droit) ok.add(id); else await r.users.remove(id).catch(() => {});
    }
    return ok;
  }
  async function publierConcours(c, image, banniere) {
    const s = await salon(R('salon_concours'));
    if (!s) return null;
    const charger = async (url) => {
      try { const rep = await fetch(url); return rep.ok ? Buffer.from(await rep.arrayBuffer()) : null; } catch (e) { journal.error('Floh : image du concours', e.message); return null; }
    };
    // La bannière : la tienne si tu en as mis une, sinon « Challenge ».
    const files = [new AttachmentBuilder((banniere && await charger(banniere.url)) || BANNIERE_CONCOURS, { name: 'banniere.png' })];
    const img = image && await charger(image.url);
    if (img) files.push(new AttachmentBuilder(img, { name: c.image.replace('attachment://', '') }));
    // Au-dessus : « Challenge » et la mention des rôles concernés.
    const roles = String(c.role_id || '').split(',').filter(Boolean);
    const m = await s.send({ content: `🏆 **Challenge**${roles.length ? ` ${roles.map((x) => `<@&${x}>`).join(' ')}` : ''}`, embeds: embedsConcours(c, {}), files, allowedMentions: { roles } });
    f.concours.noterMessage(c.id, s.id, m.id);
    await m.react(FUSEE).catch(() => {});
    return m;
  }
  // /concours-gerer : les concours en cours, avec Modifier et Supprimer (actifs pendant l'heure qui suit la création).
  function listeConcours() {
    const liste = f.concours.enCours().filter((c) => c.message_id);
    if (!liste.length) return { content: 'Aucun concours en cours. Lance-en un avec `/ovm-concours`.', components: [] };
    const lignes = liste.slice(0, 5).map((c) => {
      const lien = `https://discord.com/channels/${config.guildId}/${c.salon_id}/${c.message_id}`;
      const fenetre = c.debut + 3600000;
      return `• **${c.titre}** · fin <t:${Math.floor(c.fin / 1000)}:R> · ${lien}\n  ${f.concours.modifiable(c) ? `✏️ Modifiable jusqu'à <t:${Math.floor(fenetre / 1000)}:t>` : '🔒 Plus modifiable (plus d\'une heure)'}`;
    });
    return {
      content: `**Concours en cours**\n${lignes.join('\n')}`,
      components: liste.slice(0, 5).map((c) => rangee(
        bouton(`floh:cmodif:${c.id}`, `Modifier · ${c.titre}`.slice(0, 80), ButtonStyle.Primary).setDisabled(!f.concours.modifiable(c)),
        bouton(`floh:csuppr:${c.id}`, 'Supprimer', ButtonStyle.Danger).setDisabled(!f.concours.modifiable(c)),
      )),
    };
  }

  // Le classement en direct, sous le message du concours (après chaque validation, et toutes les 15 minutes).
  let dernierRafraichissement = 0;
  async function rafraichirConcours({ force = false } = {}) {
    if (!force && Date.now() - dernierRafraichissement < 15 * 60000) return;
    dernierRafraichissement = Date.now();
    for (const c of f.concours.enCours().filter((x) => x.message_id)) {
      const m = await message(c.salon_id, c.message_id);
      if (!m) continue;
      const classement = f.concours.classement(c, await participants(c));
      await m.edit({ embeds: embedsConcours(c, { classement }), allowedMentions: { parse: [] } }).catch((e) => journal.error('Floh : concours', e.message));
    }
  }
  // Fin d'un concours : les gagnants dans le message, une annonce, puis leurs gains dans winners-deal.
  async function terminerConcours(c) {
    // Message supprimé à la main : le concours est annulé, sans annonce.
    const s0 = await salon(c.salon_id);
    if (s0 && !(await s0.messages.fetch(c.message_id).catch((e) => (e?.code === 10008 ? null : 'erreur')))) { f.concours.annuler(c.id); return; }
    const qui = await participants(c);
    const classement = f.concours.classement(c, qui);
    const res = f.concours.terminer(c.id, qui);
    if (!res) return;
    // Le message du concours : résultat final, plus de 🚀 (on ne participe plus) ; il disparaît 3 jours après.
    const m = await message(c.salon_id, c.message_id);
    await m?.edit({ embeds: embedsConcours(res.concours, { gagnants: res.gagnants, classement }), allowedMentions: { parse: [] } }).catch(() => {});
    await m?.reactions.removeAll().catch(() => {});
    const s = await salon(c.salon_id);
    if (s) {
      await s.send({ content: annonceFin(res.concours, res.gagnants, R('salon_winners')), allowedMentions: { users: res.gagnants.map((g) => g.discord_id) } })
        .catch((e) => journal.error('Floh : fin du concours', e.message));
    }
    await livrerGains();
  }
  // Chaque gain : le code demandé au site, puis un fil privé dans winners-deal, visible par le gagnant seul (et le coach).
  async function livrerGains() {
    const s = await salon(R('salon_winners'));
    for (const g of f.concours.aLivrer()) {
      const c = f.concours.un(g.concours_id);
      if (!g.code) {
        const rep = await appelSite('/api/floh/gain', { discord_id: g.discord_id, pourcentage: g.pct, mois: g.mois, source: `concours-${g.concours_id}-${g.rang}`,
          libelle: `${c.titre} · ${g.rang === 1 ? '1re' : `${g.rang}e`} place` });
        if (!rep || !rep.code) continue; // le site ne répond pas : on réessaie à la prochaine minute
        f.concours.noterCode(g.concours_id, g.rang, rep.code, rep.lien);
        Object.assign(g, { code: rep.code, lien: rep.lien });
      }
      if (!s) continue;
      try {
        const fil = await s.threads.create({ name: `🎁 Ton gain · ${c.titre}`.slice(0, 100), type: ChannelType.PrivateThread, invitable: false, autoArchiveDuration: 10080 });
        await fil.members.add(g.discord_id);
        await fil.send({
          content: messageGain(c, g),
          components: [rangee(lien(g.lien, 'Profiter de ma réduction'), bouton(`floh:gainok:${g.concours_id}:${g.rang}`, "C'est fait", ButtonStyle.Success))],
          allowedMentions: { users: [g.discord_id] },
        });
        f.concours.noterFil(g.concours_id, g.rang, fil.id);
      } catch (e) { journal.error('Floh : winners-deal', e.message); }
    }
  }

  // ---------- Le site OVM Online : les résultats validés y sont envoyés (classement complet) ----------
  // La date du post Discord, lue dans son identifiant (utile pour les anciens posts repris avec ⭐).
  const dateDuPost = (r) => { try { return new Date(Number((BigInt(r.message_id) >> 22n) + 1420070400000n)).toISOString(); } catch { return new Date(r.cree_le).toISOString(); } };
  async function versSite(r, membre) {
    const m = membre === undefined ? await (await serveur()).members.fetch(r.auteur_id).catch(() => null) : membre;
    return {
      message_id: r.message_id, discord_id: r.auteur_id, pseudo: m?.displayName || r.pseudo, avatar: m?.displayAvatarURL({ extension: 'png', size: 128 }) || null,
      niveau: niveauDuMembre(m) || f.membre(r.auteur_id)?.niveau || 'gratuit', vues: r.vues, abonnes: r.abonnes, dollars: r.dollars, description: r.description,
      type: ['mensuel', 'monetisation'].includes(r.type) ? r.type : 'standard', mois: r.type === 'mensuel' ? r.mois : null,
      lien: lienPost(config.guildId, r), poste_le: dateDuPost(r), valide_le: new Date(r.decide_le || r.cree_le).toISOString(),
    };
  }
  async function appelSite(chemin, corps) {
    if (!config.siteUrl || !config.flohCle) return null;
    try {
      const rep = await fetch(`${config.siteUrl}${chemin}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.flohCle}` }, body: JSON.stringify(corps), signal: AbortSignal.timeout(20000) });
      if (!rep.ok) { journal.error('Floh : site', chemin, rep.status); return null; }
      return await rep.json().catch(() => null);
    } catch (e) { journal.error('Floh : site injoignable', e.message); return null; }
  }
  async function envoyerSite(corps) {
    if (!config.siteUrl || !config.flohCle) return null;
    try {
      const rep = await fetch(`${config.siteUrl}/api/floh/resultats`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.flohCle}` }, body: JSON.stringify(corps), signal: AbortSignal.timeout(20000) });
      if (!rep.ok) journal.error('Floh : site', rep.status, await rep.text().catch(() => ''));
      return rep.ok ? rep.json().catch(() => null) : null;
    } catch (e) { journal.error('Floh : site injoignable', e.message); return null; }
  }
  // Un résultat validé (ou corrigé) part sur le site ; annulé ou refusé, il en est retiré.
  async function majSite(r) {
    if (!r || r.test) return null;
    return envoyerSite({ resultats: [r.statut === 'approuve' ? await versSite(r) : { message_id: r.message_id, statut: 'retire' }] });
  }

  // ---------- Les trophées (calculés par le site sur les résultats validés) ----------
  // Dans le salon win du membre, en le mentionnant : d'abord le résultat qui débloque (sauf s'il vient de partir en gros win),
  // puis, pour chaque trophée, sa carte carrée (dessinée par le site).
  async function annoncerTrophees(r, liste) {
    const miens = (liste || []).filter((t) => t && t.discord_id === r.auteur_id && t.message_id === r.message_id);
    if (!miens.length || r.test || r.statut !== 'approuve') return null;
    const g = await serveur();
    const membre = await g.members.fetch(r.auteur_id).catch(() => null);
    const niveau = niveauDuMembre(membre) || 'gratuit';
    const s = await salon(R((NIVEAUX[niveau] || NIVEAUX.gratuit).salon));
    if (!s) return `trophée de ${r.pseudo} non annoncé : salon win non réglé (/configurer).`;
    try {
      const frais = f.resultat(r.id);
      if (!frais.win_id) { const m = await publierWin(s, frais, niveau); f.noterWin(frais.id, m.id, s.id); }
      // Un seul message : la mention, la liste des trophées, les cartes entières côte à côte (une seule image,
      // 4 trophées au plus ; au-delà, une image de plus) et le bouton vers le profil du membre (sa Trophy room).
      const profil = `${config.siteUrl}/classement/${encodeURIComponent(r.auteur_id)}`;
      // Comme sous les wins : l'accroche et le bouton du salon upgrade, selon le salon du membre.
      const offre = OFFRES[niveau] || OFFRES.gratuit;
      const upgrade = R('salon_upgrade');
      const paquets = [];
      for (let i = 0; i < miens.length; i += 4) paquets.push(miens.slice(i, i + 4));
      for (const [i, paquet] of paquets.entries()) {
        let fichier = null;
        try {
          const cles = paquet.map((t) => String(t.cle));
          const rep = await fetch(`${config.siteUrl}/trophees/cartes.png?c=${encodeURIComponent(cles.join(','))}`, { signal: AbortSignal.timeout(30000) });
          if (rep.ok) fichier = new AttachmentBuilder(Buffer.from(await rep.arrayBuffer()), { name: `trophees-${i + 1}.png` });
        } catch (e) { journal.error('Floh : cartes des trophées', e.message); }
        const premier = i === 0;
        await s.send({
          ...(premier ? { content: `${messageTrophees(`<@${r.auteur_id}>`, miens)}${paquets.length === 1 ? `\n\n${offre.trophee}` : ''}` } : {}),
          ...(!premier && i === paquets.length - 1 ? { content: offre.trophee } : {}),
          ...(fichier ? { files: [fichier], embeds: [{ url: profil, color: 0xc8f23a, image: { url: `attachment://${fichier.name}` } }] } : {}),
          ...(i === paquets.length - 1 ? { components: [rangee(upgrade && lien(`https://discord.com/channels/${config.guildId}/${upgrade}`, offre.bouton), lien(profil, 'Voir tous les trophées de ce membre'))] } : {}),
          allowedMentions: premier ? { users: [r.auteur_id] } : { parse: [] },
        });
      }
      return null;
    } catch (e) { return `trophée de ${r.pseudo} : ${e.message}`; }
  }
  // Tout renvoyer (au démarrage, puis toutes les 6 heures) : le site retire ce qui n'est plus validé.
  async function synchroSite() {
    if (!config.siteUrl || !config.flohCle) return;
    const g = await serveur();
    const membres = await g.members.fetch().catch(() => null);
    const liste = [];
    for (const r of f.approuves()) liste.push(await versSite(r, membres ? membres.get(r.auteur_id) || null : undefined));
    const rep = await envoyerSite({ complet: true, resultats: liste });
    if (rep) journal.log(`Floh : ${rep.recus} résultat(s) envoyé(s) au site`);
  }

  // ---------- Le classement ----------
  // Le classement : un seul message dans #ranking-stats, modifié à chaque changement, sans aucune mention.
  async function publierClassement() {
    const s = await salon(R('salon_stats'));
    if (!s) return 'Le salon du classement n\'est pas réglé (/configurer stats).';
    try {
      const g = await serveur();
      for (const m of classement(f.membresClasses()).flatMap((x) => x.lignes)) {
        const membre = await g.members.fetch(m.id).catch(() => null);
        if (membre) f.majNiveau(m.id, niveauDuMembre(membre), membre.displayName);
      }
    } catch (e) { journal.error('Floh : niveaux du classement', e.message); }
    // En haut : le Monthly record board (meilleur mois) ; en bas : l'Overmaxx 30 (revenus mensuels au total).
    const cartes = [carteRecords(f.membresClasses(), Date.now()), carteClassement(f.membresClasses(), Date.now(), config.siteUrl ? `${config.siteUrl}/classement` : null)];
    const ancien = await message(s.id, R('classement_message_id'));
    if (ancien) await ancien.edit({ embeds: cartes });
    else f.regler('classement_message_id', (await s.send({ embeds: cartes })).id);
    return null;
  }

  // ---------- La mise à jour : totaux, clubs, gros wins, classement ----------
  // Après une validation, une annulation, une correction ou un post supprimé : rôle de club et classement à jour tout de suite.
  async function apresChangement(club) {
    if (!club) return;
    try {
      const g = await serveur();
      const membre = await g.members.fetch(club.id).catch(() => null);
      if (membre) f.majNiveau(club.id, niveauDuMembre(membre), membre.displayName);
      if (membre && club.avant !== club.apres) {
        const cible = club.apres ? R(`role_${club.apres}`) : null;
        for (const autre of CLUBS.map((x) => R(`role_${x.code}`)).filter((x) => x && x !== cible)) {
          if (membre.roles.cache.has(autre)) await membre.roles.remove(autre);
        }
        if (cible && !membre.roles.cache.has(cible)) await membre.roles.add(cible);
      }
      if (membre && rangClub(club.apres) > rangClub(club.avant)) await annoncerReduction(membre, club.apres);
    } catch (e) { journal.error('Floh : rôle de club (le rôle de Floh doit être au-dessus des clubs)', e.message); }
    await publierClassement().catch((e) => journal.error('Floh : classement', e.message));
  }

  // Nouveau club (une seule fois par club et par membre) : mention dans son salon win avec le bouton « Appliquer ma réduction »
  // vers la page du site, où son code personnel l'attend.
  async function annoncerReduction(membre, code) {
    const club = CLUBS.find((x) => x.code === code);
    const cle = `reduction_annoncee:${membre.id}:${code}`;
    if (!club || !config.siteUrl || R(cle)) return;
    const s = await salon(R((NIVEAUX[niveauDuMembre(membre) || 'gratuit'] || NIVEAUX.gratuit).salon));
    if (!s) return;
    await s.send({ content: messageReduction(`<@${membre.id}>`, club), components: [rangee(lien(`${config.siteUrl}/reduction`, 'Appliquer ma réduction'))],
      allowedMentions: { users: [membre.id] } });
    f.regler(cle, new Date().toISOString());
  }

  // Dès que tu valides : un gros win part tout de suite dans le salon win du membre (Elite → accompagnement, Space ou gratuit → l'autre).
  async function publierGrosWin(r) {
    if (r.test || r.statut !== 'approuve' || r.win_id || !grosWin(r)) return null;
    const g = await serveur();
    const membre = await g.members.fetch(r.auteur_id).catch(() => null);
    const niveau = niveauDuMembre(membre) || 'gratuit';
    if (membre) f.majNiveau(r.auteur_id, niveau, membre.displayName);
    const s = await salon(R((NIVEAUX[niveau] || NIVEAUX.gratuit).salon));
    if (!s) return `gros win de ${r.pseudo} non publié : salon win non réglé (/configurer).`;
    try {
      const m = await publierWin(s, r, niveau);
      f.noterWin(r.id, m.id, s.id);
      return null;
    } catch (e) { return `gros win de ${r.pseudo} : ${e.message}`; }
  }
  // Validation annulée : le gros win publié est retiré du salon win.
  async function retirerGrosWin(r) {
    if (!r.win_id) return;
    await (await message(r.win_salon, r.win_id))?.delete().catch(() => {});
    f.noterWin(r.id, null, null);
  }

  // 18 h : un seul @everyone par salon win qui a reçu des gros wins depuis la dernière mention.
  async function annoncer() {
    for (const id of f.salonsAAnnoncer()) {
      const s = await salon(id);
      await s?.send({ content: '🔥 Les résultats viennent d\'être mis à jour ! Venez voir ceux qui ont fait les meilleures stats du serveur ces dernières 24 h 👆 @everyone', allowedMentions: { parse: ['everyone'] } })
        .catch((e) => journal.error('Floh : mention de 18 h', e.message));
    }
    f.marquerAnnonces();
  }

  // ---------- La minute : rappel, mise à jour du jour, relances ----------
  async function tic() {
    try {
      // Le rappel de 17 h 30 : les résultats pas encore validés, avec un lien vers chacun.
      // Les résultats sans carte (salon réglé après coup, Floh arrêté…) : on les y envoie.
      if (R('salon_notifications')) for (const r of f.aDecider().filter((x) => !x.notif_id)) await signalerResultat(r);
      if (f.doitRappeler()) {
        const liste = f.aDecider();
        const lignes = liste.slice(0, 25).map((r) => `• **${r.pseudo}** 👉 ${lienCarte(r)}`);
        await notifier({
          content: [`${mentionAdmin().content || ''} ⏰ **${liste.length}** résultat(s) à valider avant la mention de ${heureMaj} :`.trim(), ...lignes, liste.length > 25 ? `… et ${liste.length - 25} autre(s).` : null].filter(Boolean).join('\n'),
          allowedMentions: mentionAdmin().allowedMentions || { parse: [] },
        });
      }
      if (f.doitAnnoncer()) await annoncer();
      for (const c of f.concours.aTerminer()) await terminerConcours(c);
      for (const c of f.concours.aRetirer()) {
        await (await message(c.salon_id, c.message_id))?.delete().catch(() => {});
        f.concours.noterRetire(c.id);
      }
      if (f.concours.aLivrer().length) await livrerGains();
      await rafraichirConcours();
      for (const r of f.aRelancer()) {
        const u = await client.users.fetch(r.auteur_id).catch(() => null);
        await u?.send(`Hey ! Il manque les détails de ton résultat posté hier 👉 ${lienPost(config.guildId, r)}\nAppuie sur « Compléter mon résultat » sous ton post pour entrer dans le classement.`).catch(() => {});
      }
    } catch (e) { journal.error('Floh : tâche de la minute', e.message); }
  }

  // ---------- Événements ----------
  client.once(Events.ClientReady, async () => {
    journal.log(`Floh connecté : ${client.user.tag}`);
    try {
      const g = await serveur();
      proprietaire = g.ownerId;
      await g.commands.set(commandes());
    } catch (e) { journal.error('Floh : serveur introuvable ou commandes refusées', e.message); }
    // Passage aux revenus mensuels (une seule fois) : totaux recalculés et rôles de club remis à jour.
    for (const club of f.recalculerTous()) {
      await apresChangement(club).catch((e) => journal.error('Floh : rôle de club', e.message));
    }
    // Le classement est toujours affiché, même avant la première mise à jour.
    if (R('salon_stats')) await publierClassement().catch((e) => journal.error('Floh : classement', e.message));
    setInterval(tic, 60 * 1000);
    // Le site OVM Online reçoit tous les résultats validés au démarrage, puis toutes les 6 heures.
    synchroSite().catch((e) => journal.error('Floh : synchro du site', e.message));
    setInterval(() => synchroSite().catch((e) => journal.error('Floh : synchro du site', e.message)), 6 * 3600 * 1000);
    tic();
  });

  client.on(Events.MessageCreate, async (msg) => {
    try {
      if (!msg.guild || msg.author.bot || msg.guild.id !== config.guildId) return;
      const test = msg.channelId === R('salon_test');
      if (!test && msg.channelId !== R('salon_resultats')) return;
      // Un résultat = une image jointe (capture). Un message sans image, c'est de la discussion : Floh ne fait rien.
      if (!estResultat(msg)) return;
      const r = f.nouveauResultat({ messageId: msg.id, salonId: msg.channelId, auteurId: msg.author.id, pseudo: msg.member?.displayName || msg.author.username, description: msg.content, test });
      if (r.reponse_id) return;
      const rep = await msg.reply({ ...reponseResultat(r), allowedMentions: { parse: [], repliedUser: false } });
      f.noterReponse(r.id, rep.id);
    } catch (e) { journal.error('Floh : nouveau résultat', e.message); }
  });

  // Tu retires le ✅ d'un post validé : la validation est annulée, et le gros win publié est retiré.
  async function retraitValidation(messageId) {
    const r = f.parMessage(messageId);
    if (!r || r.test || r.statut !== 'approuve') return;
    const res = f.decider(r.id, 'complet');
    if (res.erreur) return;
    await retirerGrosWin(r);
    await majSite(res.resultat);
    await marquer(res.resultat);
    await signalerResultat(res.resultat);
    await apresChangement(res.club);
  }
  const estValide = (reaction) => reaction.emoji?.name === '✅';
  client.on(Events.MessageReactionRemove, (reaction, user) => {
    if (estValide(reaction) && user.id === client.user.id) retraitValidation(reaction.message.id).catch((e) => journal.error('Floh : ✅ retiré', e.message));
    if (reaction.emoji?.name === FUSEE && estAdmin(user.id) && f.parMessage(reaction.message.id)?.type === 'monetisation') retraitValidation(reaction.message.id).catch((e) => journal.error('Floh : 🚀 retirée', e.message));
  });
  client.on(Events.MessageReactionRemoveEmoji, (reaction) => {
    if (estValide(reaction)) retraitValidation(reaction.message.id).catch((e) => journal.error('Floh : ✅ retiré', e.message));
  });
  client.on(Events.MessageReactionRemoveAll, (msg) => {
    retraitValidation(msg.id).catch((e) => journal.error('Floh : réactions retirées', e.message));
  });

  // Un ancien post (avant Floh, ou pas suivi) : tu ajoutes ⭐ dessus, Floh demande à l'auteur de le compléter.
  // C'est facultatif pour le membre ; une fois rempli, le résultat suit le parcours normal.
  const ETOILES = ['⭐', '🌟'];
  async function etoile(reaction, user) {
    if (!ETOILES.includes(reaction.emoji?.name) || user.id === client.user.id) return;
    if (reaction.partial) await reaction.fetch();
    const msg = reaction.message.partial ? await reaction.message.fetch() : reaction.message;
    if (!msg.guild || msg.guild.id !== config.guildId) return;
    // Toi, ou tout membre qui a la permission « Gérer le serveur ».
    const qui = await msg.guild.members.fetch(user.id).catch(() => null);
    if (!estAdmin(user.id) && !qui?.permissions.has(PermissionFlagsBits.ManageGuild)) return;
    journal.log(`Floh : ⭐ de ${user.id} sur ${msg.id}`);
    const dire = (texte) => notifier({ content: `⭐ ${texte}`, allowedMentions: { parse: [] } }).catch(() => {});
    if (msg.author?.bot) return dire('Ce message a été posté par un bot : rien à faire.');
    if (msg.channelId === R('salon_test')) return dire('Salon de test : la ⭐ ne sert pas ici.');
    let r = f.nouveauResultat({ messageId: msg.id, salonId: msg.channelId, auteurId: msg.author.id, pseudo: msg.member?.displayName || msg.author.username, description: msg.content, test: false });
    const nom = `**${r.pseudo}** 👉 ${lienPost(config.guildId, r)}`;
    if (r.statut === 'complet') return dire(`Le résultat de ${nom} est déjà rempli : sa carte est à valider ici.`);
    if (r.statut === 'approuve') {
      // Validé avant la publication immédiate : la ⭐ envoie son gros win maintenant.
      if (r.win_id) return dire(`Le résultat de ${nom} est déjà validé, et son gros win est publié 👉 https://discord.com/channels/${config.guildId}/${r.win_salon}/${r.win_id}`);
      if (!grosWin(r)) return dire(`Le résultat de ${nom} est déjà validé. Il n'atteint aucun palier : il compte dans le classement, sans gros win.`);
      const souci = await publierGrosWin(r);
      const w = f.resultat(r.id);
      return dire(souci ? `⚠️ ${souci}` : `Gros win de ${nom} publié 👉 https://discord.com/channels/${config.guildId}/${w.win_salon}/${w.win_id}`);
    }
    if (r.statut === 'refuse') return dire(`Le résultat de ${nom} a été refusé.`);
    // Le bouton « Compléter mon résultat » sous le post (remis s'il a disparu).
    const ancienne = r.reponse_id ? await message(r.salon_id, r.reponse_id) : null;
    if (!ancienne) {
      const rep = await msg.reply({ ...reponseResultat(r), allowedMentions: { parse: [], repliedUser: false } }).catch((e) => { journal.error('Floh : ⭐ réponse', e.message); return null; });
      f.noterReponse(r.id, rep ? rep.id : null);
      r = f.resultat(r.id);
    }
    const enPrive = await msg.author.send(`⭐ Le coach a remarqué ton résultat 👉 ${lienPost(config.guildId, r)}\nViens le compléter (bouton « Compléter mon résultat » sous ton post) pour qu'il entre dans le classement et parte dans les gros wins. C'est facultatif.`).then(() => true).catch(() => false);
    return dire(`${nom} : ${r.reponse_id ? 'bouton « Compléter mon résultat » sous le post' : '⚠️ impossible de répondre sous le post (permissions de Floh dans ce salon)'}, ${enPrive ? 'message privé envoyé' : 'messages privés fermés'}.`);
  }
  // Tu mets 🚀 sur un résultat : monétisation activée, validée, et annoncée tout de suite dans le salon win.
  async function fuseeCoach(reaction, user) {
    if (reaction.emoji?.name !== FUSEE || !estAdmin(user.id)) return;
    if (reaction.partial) await reaction.fetch();
    const msg = reaction.message.partial ? await reaction.message.fetch() : reaction.message;
    if (!msg.guild || msg.guild.id !== config.guildId || msg.channelId !== R('salon_resultats') || msg.author?.bot) return;
    const r0 = f.nouveauResultat({ messageId: msg.id, salonId: msg.channelId, auteurId: msg.author.id, pseudo: msg.member?.displayName || msg.author.username, description: msg.content, test: false });
    const ancien = f.resultat(r0.id);
    const res = f.monetiser(r0.id);
    if (res.erreur) return;
    const r = res.resultat;
    // Un ancien gros win (chiffres) est remplacé par celui de la monétisation.
    if (ancien.win_id) await retirerGrosWin(ancien);
    // Plus rien à remplir : la réponse sous le post et la carte de vérification disparaissent.
    if (r.reponse_id) { await (await message(r.salon_id, r.reponse_id))?.delete().catch(() => {}); f.noterReponse(r.id, null); }
    if (r.notif_id) { await (await message(R('salon_notifications'), r.notif_id))?.delete().catch(() => {}); f.noterNotif(r.id, null); }
    const fini = f.resultat(r.id);
    await marquer(fini);
    const souci = await publierGrosWin(fini);
    if (souci) await notifier({ content: `⚠️ ${souci}`, allowedMentions: { parse: [] } }).catch(() => {});
    const site = await majSite(f.resultat(r.id));
    await annoncerTrophees(f.resultat(r.id), site?.trophees);
    rafraichirConcours({ force: true }).catch(() => {});
    await apresChangement(res.club);
  }
  client.on(Events.MessageReactionAdd, (reaction, user) => {
    etoile(reaction, user).catch((e) => journal.error('Floh : ⭐', e.message));
    fuseeCoach(reaction, user).catch((e) => journal.error('Floh : 🚀', e.message));
  });

  client.on(Events.MessageDelete, async (msg) => {
    try {
      const r = f.supprimerMessage(msg.id);
      if (!r) return;
      if (r.reponse_id) await (await message(r.salon_id, r.reponse_id))?.delete().catch(() => {});
      await majNotif(r);
    } catch (e) { journal.error('Floh : message supprimé', e.message); }
  });

  client.on(Events.InteractionCreate, async (i) => {
    // Les boutons et fenêtres du site (Bob, qui tourne avec le même jeton) ne sont pas pour Floh.
    if ((i.isButton() || i.isModalSubmit()) && !String(i.customId).startsWith('floh:')) return;
    try {
      if (i.isChatInputCommand()) return await commande(i);
      if (i.isButton()) return await clic(i);
      if (i.isModalSubmit()) return await fiche(i);
    } catch (e) {
      journal.error('Floh : interaction', e);
      // Au coach, on montre la cause exacte pour pouvoir me l'envoyer.
      const rep = { content: `Oups, une erreur est survenue. Réessaie dans un instant.${estAdmin(i.user.id) ? `\n\`${String(e?.message || e).slice(0, 300)}\`` : ''}`, flags: EPHEMERE };
      (i.deferred || i.replied ? i.followUp(rep) : i.reply(rep)).catch(() => {});
    }
  });

  async function commande(i) {
    if (!estAdmin(i.user.id)) return i.reply({ content: 'Cette commande est réservée au coach.', flags: EPHEMERE });
    if (i.commandName === 'concours-gerer') {
      // Réponse réservée tout de suite (Discord n'attend que 3 secondes), puis la liste.
      await i.deferReply({ flags: EPHEMERE });
      return i.editReply({ ...listeConcours(), allowedMentions: { parse: [] } });
    }
    if (i.commandName === 'ovm-concours') {
      if (!R('salon_concours')) return i.reply({ content: 'Règle d\'abord le salon des concours : `/configurer concours:#concours`.', flags: EPHEMERE });
      const gagnants = i.options.getInteger('gagnants');
      const l = lireLots(i.options.getString('reduction'), i.options.getString('mois'), gagnants);
      if (l.erreur) return i.reply({ content: l.erreur, flags: EPHEMERE });
      const image = i.options.getAttachment('image'); const banniere = i.options.getAttachment('banniere');
      if ([image, banniere].some((a) => a && !(a.contentType || '').startsWith('image/'))) return i.reply({ content: 'La bannière et l\'image doivent être des images (PNG, JPG…).', flags: EPHEMERE });
      const cle = i.id;
      concoursEnPreparation.set(cle, { suivi: i.options.getString('suivi'), gagnants, jours: i.options.getNumber('jours'), lots: l.lots,
        roleIds: [...new Set(['role', 'role2', 'role3'].map((n) => i.options.getRole(n)?.id).filter(Boolean))],
        image: image ? { url: image.url, nom: image.name } : null, banniere: banniere ? { url: banniere.url } : null, t: Date.now() });
      for (const [k, v] of concoursEnPreparation) if (Date.now() - v.t > 15 * 60000) concoursEnPreparation.delete(k);
      const texte = (id, label, style, requis, max, exemple) => new LabelBuilder().setLabel(label).setTextInputComponent(
        new TextInputBuilder().setCustomId(id).setStyle(style).setRequired(requis).setMaxLength(max).setPlaceholder(exemple));
      return i.showModal(new ModalBuilder().setCustomId(`floh:concours:${cle}`).setTitle('Nouveau concours').addLabelComponents(
        texte('titre', 'Titre (en gras automatiquement)', TextInputStyle.Short, true, 120, 'ex. Le concours des 100K'),
        texte('description', 'Description rapide', TextInputStyle.Paragraph, false, 1000, 'ex. Pendant 7 jours, le plus de vues cumulées gagne.'),
        texte('criteres', 'Critères pour participer (un par ligne)', TextInputStyle.Paragraph, false, 1000, 'ex. Poster tes résultats dans #resultats\nÊtre membre de la formation'),
      ));
    }
    if (i.commandName === 'valider') {
      const liste = f.aDecider();
      const a = f.enAttente();
      const lignes = liste.slice(0, 20).map((r) => `• **${r.pseudo}** : ${groupes(r.vues)} vues, ${dollars(r.dollars)} 👉 ${lienCarte(r)}`);
      return i.reply({
        content: [
          `**${liste.length}** résultat(s) à vérifier${liste.length ? ' (valide-les sur leur carte, dans ton salon de notifications) :' : '.'}`,
          ...lignes,
          `\n**${a.wins}** gros win(s) publié(s) depuis la dernière mention : le @everyone part à ${heureMaj}.`,
        ].join('\n'),
        flags: EPHEMERE,
      });
    }
    if (i.commandName === 'reinitialiser') {
      if (!i.options.getBoolean('confirmer')) return i.reply({ content: 'Rien n\'a été effacé. Pour tout remettre à zéro : `/reinitialiser confirmer:True`.', flags: EPHEMERE });
      await i.deferReply({ flags: EPHEMERE });
      // D'abord la base (pour que les réactions retirées ensuite n'annulent rien), puis le ménage sur Discord.
      const { resultats, membres } = f.reinitialiser();
      const g = await serveur();
      const clubs = CLUBS.map((x) => R(`role_${x.code}`)).filter(Boolean);
      let roles = 0;
      for (const m of membres.filter((x) => clubDe(x.total_dollars))) {
        const membre = await g.members.fetch(m.id).catch(() => null);
        for (const id of clubs) if (membre?.roles.cache.has(id)) { await membre.roles.remove(id).catch(() => {}); roles += 1; }
      }
      for (const r of resultats) {
        const post = await message(r.salon_id, r.message_id);
        for (const e of ['❗', '✅']) await post?.reactions.cache.get(e)?.users.remove(client.user.id).catch(() => {});
        if (r.reponse_id) await (await message(r.salon_id, r.reponse_id))?.delete().catch(() => {});
        if (r.notif_id) await (await message(R('salon_notifications'), r.notif_id))?.delete().catch(() => {});
      }
      await publierClassement().catch(() => {});
      await synchroSite().catch(() => {});
      return i.editReply(`🧹 Remis à zéro : **${resultats.length}** résultat(s) et **${membres.length}** membre(s) effacés, **${roles}** rôle(s) de club retiré(s), classement vidé. Tes réglages sont gardés.\nMets ⭐ sur les posts à reprendre : les membres les complètent, tu valides, et les gros wins partent tout de suite.`);
    }
    if (i.commandName === 'trophees-anciens') {
      if (!config.siteUrl || !config.flohCle) return i.reply({ content: 'Le site n\'est pas relié (SITE_URL et FLOH_CLE).', flags: EPHEMERE });
      await i.deferReply({ flags: EPHEMERE });
      let liste = [];
      try {
        const rep = await fetch(`${config.siteUrl}/api/floh/trophees`, { headers: { Authorization: `Bearer ${config.flohCle}` }, signal: AbortSignal.timeout(20000) });
        liste = rep.ok ? (await rep.json()).trophees || [] : [];
      } catch (e) { return i.editReply(`Site injoignable : ${e.message}`); }
      if (!liste.length) return i.editReply('Aucun trophée à annoncer : tout est déjà publié. ✅');
      // Résultat par résultat : le résultat (s'il n'est pas déjà parti en gros win), puis la carte de chaque trophée.
      const parResultat = new Map();
      for (const t of liste) parResultat.set(t.message_id, [...(parResultat.get(t.message_id) || []), t]);
      const faits = []; const soucis = [];
      for (const [messageId, trophees] of parResultat) {
        const r = f.parMessage(messageId);
        if (!r || r.statut !== 'approuve') { soucis.push(`résultat ${messageId} introuvable ou plus validé`); continue; }
        const souci = await annoncerTrophees(r, trophees);
        if (souci) soucis.push(souci); else faits.push(...trophees);
        await new Promise((ok) => { setTimeout(ok, 1500); });
      }
      if (faits.length) {
        await fetch(`${config.siteUrl}/api/floh/trophees/annonces`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.flohCle}` },
          body: JSON.stringify({ trophees: faits.map((t) => ({ discord_id: t.discord_id, cle: t.cle })) }), signal: AbortSignal.timeout(20000) }).catch((e) => journal.error('Floh : trophées annoncés', e.message));
      }
      return i.editReply([`🏆 **${faits.length}** trophée(s) annoncé(s) dans les salons win.`, ...soucis.slice(0, 10).map((x) => `⚠️ ${x}`)].join('\n'));
    }
    if (i.commandName === 'classement') {
      await i.deferReply({ flags: EPHEMERE });
      return i.editReply((await publierClassement()) || 'Classement republié. ✅');
    }
    if (i.commandName === 'configurer') {
      for (const [nom, cle] of SALONS) { const c = i.options.getChannel(nom); if (c) f.regler(cle, c.id); }
      for (const [nom, cle] of ROLES) { const r = i.options.getRole(nom); if (r) f.regler(cle, r.id); }
      const moi = i.guild.members.me;
      const lignes = [
        ...SALONS.map(([nom, cle]) => `${R(cle) ? '✅' : '⚠️'} ${nom} : ${R(cle) ? `<#${R(cle)}>` : 'non réglé'}`),
        ...ROLES.map(([nom, cle]) => {
          const id = R(cle);
          const role = id && i.guild.roles.cache.get(id);
          const trop = role && ['role_goat', 'role_5k', 'role_10k'].includes(cle) && role.position >= moi.roles.highest.position;
          return `${id && !trop ? '✅' : '⚠️'} ${nom} : ${id ? `<@&${id}>` : 'non réglé'}${trop ? ' (place le rôle de Floh au-dessus)' : ''}`;
        }),
      ];
      await i.reply({ content: `**Réglages de Floh**\n${lignes.join('\n')}`, flags: EPHEMERE, allowedMentions: { parse: [] } });
      // Nouveau salon du classement : le classement y apparaît tout de suite.
      if (i.options.getChannel('stats')) {
        f.regler('classement_message_id', null);
        await publierClassement().catch((e) => journal.error('Floh : classement', e.message));
      }
      return;
    }
  }

  function modaleResultat(r) {
    const p = f.prerempli(r);
    const champ = (cle, label, exemple, style = TextInputStyle.Short) => {
      const t = new TextInputBuilder().setCustomId(cle).setStyle(style).setRequired(cle === 'description').setMaxLength(style === TextInputStyle.Short ? 20 : 1500).setPlaceholder(exemple);
      if (p[cle] !== null && p[cle] !== undefined && String(p[cle]) !== '') t.setValue(String(p[cle]).slice(0, style === TextInputStyle.Short ? 20 : 1500));
      return new LabelBuilder().setLabel(label).setTextInputComponent(t);
    };
    return new ModalBuilder().setCustomId(`floh:fiche:${r.id}`).setTitle('Ton résultat').addLabelComponents(
      champ('description', 'Raconte ton résultat (sans ta niche)', 'Temps passé, depuis quand c\'est posté, ton ressenti, un conseil… (jamais ta niche)', TextInputStyle.Paragraph),
      champ('vues', 'Nombre de vues', 'ex. 120000, 120k ou 1,2M (vide si rien)'),
      champ('abonnes', "Nombre d'abonnés gagnés", 'ex. 800 ou 1,2k (vide si rien)'),
      champ('dollars', 'Dollars gagnés ($)', 'ex. 50 (vide si rien)'),
      new LabelBuilder().setLabel('Images en plus (facultatif)').setDescription(`Jusqu'à ${MAX_IMAGES_EN_PLUS} captures en plus de celle de ton post`)
        .setFileUploadComponent(new FileUploadBuilder().setCustomId('images').setRequired(false).setMinValues(0).setMaxValues(MAX_IMAGES_EN_PLUS)),
    );
  }

  function modaleMensuel(r) {
    const mois = (r.type === 'mensuel' && r.mois) || moisDuRevenu(Date.now(), config.fuseau);
    const desc = new TextInputBuilder().setCustomId('description').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1500)
      .setPlaceholder('Ton mois en quelques lignes : ce qui a marché, ton ressenti… (jamais ta niche)');
    if (r.description) desc.setValue(r.description.slice(0, 1500));
    const montant = new TextInputBuilder().setCustomId('dollars').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(20).setPlaceholder('ex. 1200 (vide si rien)');
    if (r.type === 'mensuel' && r.dollars) montant.setValue(String(r.dollars));
    const vues = new TextInputBuilder().setCustomId('vues').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(20).setPlaceholder('ex. 2,5M ou 2500000 (vide si rien)');
    if (r.type === 'mensuel' && r.vues) vues.setValue(String(r.vues));
    return new ModalBuilder().setCustomId(`floh:fichem:${r.id}`).setTitle(`Récap de ${nomMois(mois)}`.slice(0, 45)).addLabelComponents(
      new LabelBuilder().setLabel('Raconte ton mois (sans ta niche)').setTextInputComponent(desc),
      new LabelBuilder().setLabel('Vues générées au total sur le mois').setTextInputComponent(vues),
      new LabelBuilder().setLabel('Dollars générés au total sur le mois ($)').setDescription('Avec la capture dans ton post').setTextInputComponent(montant),
      new LabelBuilder().setLabel('Images en plus (facultatif)').setDescription(`Jusqu'à ${MAX_IMAGES_EN_PLUS} captures en plus de celle de ton post`)
        .setFileUploadComponent(new FileUploadBuilder().setCustomId('images').setRequired(false).setMinValues(0).setMaxValues(MAX_IMAGES_EN_PLUS)),
    );
  }

  async function clic(i) {
    const [, action, id] = i.customId.split(':');

    // ----- Boutons des membres -----
    // /concours-gerer : modifier (fenêtre préremplie), supprimer (avec confirmation). Coach seulement, dans l'heure.
    if (['cmodif', 'csuppr', 'csupprok'].includes(action)) {
      if (!estAdmin(i.user.id)) return i.reply({ content: 'Réservé au coach.', flags: EPHEMERE });
      const c = f.concours.un(id);
      if (!f.concours.modifiable(c)) return i.update({ ...listeConcours(), allowedMentions: { parse: [] } });
      if (action === 'csuppr') {
        return i.reply({ content: `Supprimer **${c.titre}** ? Le message disparaît de <#${c.salon_id}> et rien ne sera compté.`, flags: EPHEMERE,
          components: [rangee(bouton(`floh:csupprok:${c.id}`, 'Oui, supprimer', ButtonStyle.Danger))] });
      }
      if (action === 'csupprok') {
        const res = f.concours.supprimer(c.id);
        if (res.erreur) return i.update({ content: res.erreur, components: [] });
        await (await message(c.salon_id, c.message_id))?.delete().catch(() => {});
        return i.update({ content: `🗑️ **${c.titre}** est supprimé.`, components: [] });
      }
      // Discord refuse un libellé de plus de 45 caractères et une valeur vide : on ne préremplit que ce qui existe.
      const champ = (cle, label, style, requis, max, valeur) => {
        const t = new TextInputBuilder().setCustomId(cle).setStyle(style).setRequired(requis).setMaxLength(max);
        const v = String(valeur ?? '').slice(0, max);
        if (v) t.setValue(v);
        return new LabelBuilder().setLabel(label.slice(0, 45)).setTextInputComponent(t);
      };
      return i.showModal(new ModalBuilder().setCustomId(`floh:cmodifie:${c.id}`).setTitle('Modifier le concours').addLabelComponents(
        champ('titre', 'Titre', TextInputStyle.Short, true, 120, c.titre),
        champ('description', 'Description rapide', TextInputStyle.Paragraph, false, 1000, c.description),
        champ('criteres', 'Critères pour participer (un par ligne)', TextInputStyle.Paragraph, false, 1000, c.criteres),
        champ('reduction', 'Réduction en % (ex. 100, ou 100/75/50)', TextInputStyle.Short, true, 40, c.lots.map((l) => l.pct).join('/')),
        champ('mois', 'Durée en mois (ex. 12, ou 6/3/1)', TextInputStyle.Short, true, 40, c.lots.map((l) => l.mois).join('/')),
      ));
    }
    // Gain de concours : « C'est fait » ferme le fil privé de winners-deal (le gagnant ou le coach).
    if (action === 'gainok') {
      const [, , cid, rang] = i.customId.split(':');
      const g = f.concours.gagnant(cid, rang);
      if (!g || (g.discord_id !== i.user.id && !estAdmin(i.user.id))) return i.reply({ content: 'Ce bouton est réservé au gagnant.', flags: EPHEMERE });
      f.concours.fermer(cid, rang);
      await i.deferUpdate().catch(() => {});
      return i.channel?.delete().catch(() => i.channel?.setArchived(true).catch(() => {}));
    }
    // Décliner : seul l'auteur ; la réponse de Floh disparaît du salon, sans rien demander de plus.
    if (action === 'decliner') {
      const res = f.decliner(id, i.user.id);
      if (res.erreur) return i.reply({ content: res.erreur, flags: EPHEMERE });
      f.noterReponse(res.resultat.id, null);
      await i.deferUpdate().catch(() => {});
      return i.message.delete().catch(() => {});
    }
    if (['completer', 'remplir', 'mensuel', 'monet', 'apercu'].includes(action)) {
      const r = f.resultat(id);
      if (!r || r.statut === 'supprime') return i.reply({ content: "Ce résultat n'existe plus.", flags: EPHEMERE });
      if (r.auteur_id !== i.user.id) return i.reply({ content: "Seul l'auteur du résultat peut faire ça.", flags: EPHEMERE });
      if (r.statut === 'approuve' || r.statut === 'refuse') return i.reply({ content: 'Ce résultat a déjà été vérifié : il ne se modifie plus.', flags: EPHEMERE });
      // D'abord les conseils et l'exemple, puis la fenêtre à remplir.
      // Un seul choix : la fenêtre du résultat (un ancien récap du mois garde la sienne).
      if (action === 'completer') return i.showModal(r.type === 'mensuel' ? modaleMensuel(r) : modaleResultat(r));
      if (action === 'remplir') return i.showModal(modaleResultat(r));
      // Monétisation activée : rien à remplir, la capture du post est la preuve.
      if (action === 'monet') {
        const res = f.completer(r.id, i.user.id, {}, { type: 'monetisation' });
        if (res.erreur) return i.reply({ content: res.erreur, flags: EPHEMERE });
        return apresRemplissage(i, res.resultat, []);
      }
      if (action === 'mensuel') {
        if (!moisDuRevenu(Date.now(), config.fuseau) && r.type !== 'mensuel') return i.reply({ content: 'Le revenu total du mois se poste entre le 28 du mois et le 5 du mois suivant.', flags: EPHEMERE });
        return i.showModal(modaleMensuel(r));
      }
      // Test : l'aperçu du gros win, dans le salon de test, sans mention.
      await i.deferUpdate();
      const g = await serveur();
      const niveau = niveauDuMembre(await g.members.fetch(r.auteur_id).catch(() => null)) || 'gratuit';
      await publierWin(i.channel, r, niveau, { test: true });
      await marquer(r, '✅');
      return i.editReply({ embeds: [{ color: 0x2f9e5b, description: `${chiffres(r)}\n\n🧪 Aperçu envoyé ci-dessous.` }], components: [] });
    }

    // ----- Tout le reste est réservé au coach -----
    if (!estAdmin(i.user.id)) return i.reply({ content: 'Réservé au coach.', flags: EPHEMERE });
    if (['ok', 'non', 'annuler'].includes(action)) {
      const res = f.decider(id, { ok: 'approuve', non: 'refuse', annuler: 'complet' }[action]);
      if (res.erreur) return i.reply({ content: res.erreur, flags: EPHEMERE });
      // Décision prise : la carte disparaît (pour annuler une validation, retire le ✅ du post).
      await i.deferUpdate();
      await i.message.delete().catch(() => {});
      f.noterNotif(res.resultat.id, null);
      await marquer(res.resultat);
      // Validé et gros win : publié tout de suite dans le salon win ; annulé ou refusé : retiré s'il était parti.
      const soucis = res.resultat.statut === 'approuve' ? await publierGrosWin(res.resultat) : (await retirerGrosWin(res.resultat), null);
      if (soucis) await i.followUp({ content: `⚠️ ${soucis}`, flags: EPHEMERE }).catch(() => {});
      const site = await majSite(f.resultat(res.resultat.id));
      if (res.resultat.statut === 'approuve' || res.resultat.statut === 'complet') rafraichirConcours({ force: true }).catch(() => {});
      const souciTrophee = await annoncerTrophees(f.resultat(res.resultat.id), site?.trophees);
      if (souciTrophee) await i.followUp({ content: `⚠️ ${souciTrophee}`, flags: EPHEMERE }).catch(() => {});
      return apresChangement(res.club);
    }
    if (action === 'modif') {
      const texte = new TextInputBuilder().setCustomId('remarque').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000)
        .setPlaceholder('Ex. : ajoute une capture des statistiques de la vidéo, avec la date.');
      return i.showModal(new ModalBuilder().setCustomId(`floh:demande:${id}`).setTitle('Demander une modification')
        .addLabelComponents(new LabelBuilder().setLabel('Ce que le membre doit modifier').setTextInputComponent(texte)));
    }
    if (action === 'corr') {
      const r = f.resultat(id);
      const champ = (cle, label, v) => new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(cle).setLabel(label).setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(20).setValue(String(v ?? 0)));
      return i.showModal(new ModalBuilder().setCustomId(`floh:corrige:${id}`).setTitle(`Corriger : ${r.pseudo}`.slice(0, 45)).addComponents(
        champ('vues', 'Vues', r.vues), champ('abonnes', 'Abonnés', r.abonnes), champ('dollars', 'Dollars ($)', r.dollars),
      ));
    }
  }

  // Après le remplissage (fiche, récap ou monétisation) : confirmation, ❗ sur le post, carte chez le coach.
  async function apresRemplissage(i, r, pieces) {
    const texte = r.test ? '🧪 C\'est noté ! Appuie sur « Confirmer et voir l\'aperçu » sous ton post.' : "C'est noté ! ✅ Le coach vérifie ton résultat (❗ sur ton post), puis il entre dans le classement (✅).";
    await i.update({ content: texte, components: [] });
    await marquer(r);
    if (r.test) {
      const m = await message(r.salon_id, r.reponse_id);
      if (m) await m.edit({ ...reponseResultat(r), ...(pieces.length ? { attachments: [], files: pieces } : {}) }).catch(() => {});
      return;
    }
    // Résultat rempli : la réponse de Floh disparaît du salon (le ❗ suffit), la carte arrive chez le coach.
    await (await message(r.salon_id, r.reponse_id))?.delete().catch(() => {});
    f.noterReponse(r.id, null);
    return signalerResultat(f.resultat(r.id), pieces);
  }

  async function fiche(i) {
    const [, action, id] = i.customId.split(':');
    const v = (c) => i.fields.getTextInputValue(c);
    if (action === 'cmodifie') {
      if (!estAdmin(i.user.id)) return i.reply({ content: 'Réservé au coach.', flags: EPHEMERE });
      const avant = f.concours.un(id);
      if (!avant) return i.reply({ content: 'Ce concours n\'existe plus.', flags: EPHEMERE });
      const l = lireLots(v('reduction'), v('mois'), avant.gagnants);
      if (l.erreur) return i.reply({ content: l.erreur, flags: EPHEMERE });
      const res = f.concours.modifier(id, { titre: v('titre'), description: v('description'), criteres: v('criteres'), lots: l.lots });
      if (res.erreur) return i.reply({ content: res.erreur, flags: EPHEMERE });
      const m = await message(res.concours.salon_id, res.concours.message_id);
      const classement = f.concours.classement(res.concours, await participants(res.concours));
      await m?.edit({ embeds: embedsConcours(res.concours, { classement }), allowedMentions: { parse: [] } });
      return i.reply({ content: `✅ **${res.concours.titre}** est modifié 👉 ${m ? m.url : ''}`, flags: EPHEMERE });
    }
    if (action === 'concours') {
      if (!estAdmin(i.user.id)) return i.reply({ content: 'Réservé au coach.', flags: EPHEMERE });
      const o = concoursEnPreparation.get(id);
      if (!o) return i.reply({ content: 'Cette fenêtre a expiré : relance `/ovm-concours`.', flags: EPHEMERE });
      concoursEnPreparation.delete(id);
      const ext = o.image ? (o.image.nom.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') : '';
      const res = f.concours.creer({ titre: v('titre'), description: v('description'), criteres: v('criteres'), suivi: o.suivi,
        gagnants: o.gagnants, lots: o.lots, jours: o.jours, roleIds: o.roleIds, image: o.image ? `attachment://concours.${ext || 'png'}` : null });
      if (res.erreur) return i.reply({ content: res.erreur, flags: EPHEMERE });
      await i.deferReply({ flags: EPHEMERE });
      const m = await publierConcours(res.concours, o.image, o.banniere);
      return i.editReply(m ? `✅ Concours publié 👉 ${m.url}
Il se termine <t:${Math.floor(res.concours.fin / 1000)}:R> : Floh annonce les gagnants et leur envoie leur gain dans winners-deal.` : 'Le salon des concours est introuvable : vérifie `/configurer`.');
    }
    if (action === 'fiche' || action === 'fichem') {
      const res = action === 'fichem'
        ? f.completer(id, i.user.id, { description: v('description'), vues: v('vues'), dollars: v('dollars') }, { type: 'mensuel' })
        : f.completer(id, i.user.id, { description: v('description'), vues: v('vues'), abonnes: v('abonnes'), dollars: v('dollars') });
      if (res.erreur) return i.reply({ content: `${res.erreur}\nAppuie de nouveau sur « Compléter mon résultat » pour corriger.`, flags: EPHEMERE });
      let fichiers = null;
      try { fichiers = i.fields.getUploadedFiles('images'); } catch { /* aucune image ajoutée */ }
      return apresRemplissage(i, res.resultat, await telecharger(fichiers));
    }
    if (action === 'demande') {
      if (!estAdmin(i.user.id)) return i.reply({ content: 'Réservé au coach.', flags: EPHEMERE });
      const r = f.resultat(id);
      if (!r || r.statut !== 'complet') return i.reply({ content: 'Ce résultat ne peut plus être modifié.', flags: EPHEMERE });
      const remarque = v('remarque').trim();
      const texteMembre = `✏️ Le coach te demande une modification sur ton résultat 👉 ${lienPost(config.guildId, r)}\n> ${remarque.replace(/\n/g, '\n> ')}\nAppuie sur « Modifier mon résultat » sous ton post pour le corriger.`;
      const u = await client.users.fetch(r.auteur_id).catch(() => null);
      const enPrive = await u?.send(texteMembre).then(() => true).catch(() => false);
      // Le bouton « Modifier mon résultat » revient sous son post (avec ta remarque si ses messages privés sont fermés).
      const post = await message(r.salon_id, r.message_id);
      const rep = post && await post.reply({
        ...reponseResultat(r),
        ...(enPrive ? {} : { content: `> ${remarque.replace(/\n/g, '\n> ')}` }),
        allowedMentions: { users: [r.auteur_id], repliedUser: false },
      }).catch(() => null);
      if (rep) f.noterReponse(r.id, rep.id);
      return i.reply({ content: rep || enPrive ? `Demande envoyée à ${r.pseudo}${enPrive ? ' en message privé' : ' sous son post'}. ✅ Sa carte se met à jour quand il modifie.` : `Impossible de prévenir ${r.pseudo} (messages privés fermés et post introuvable).`, flags: EPHEMERE });
    }
    if (action === 'corrige') {
      if (!estAdmin(i.user.id)) return i.reply({ content: 'Réservé au coach.', flags: EPHEMERE });
      const res = f.corriger(id, { vues: v('vues'), abonnes: v('abonnes'), dollars: v('dollars') });
      if (res.erreur) return i.reply({ content: res.erreur, flags: EPHEMERE });
      await i.update(await carte(res.resultat));
      if (res.resultat.statut === 'approuve') {
        const souci = await annoncerTrophees(res.resultat, (await majSite(res.resultat))?.trophees);
        if (souci) await i.followUp({ content: `⚠️ ${souci}`, flags: EPHEMERE }).catch(() => {});
      }
      return apresChangement(res.club);
    }
  }

  client.login(config.token);
  return client;
}

module.exports = { estResultat, demarrerBot, commandes, reponseResultat, carteNotif, choixType, chiffres };
