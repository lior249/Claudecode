'use strict';
// Floh sur Discord : écoute #résultats, fiches à remplir, vérification du soir, classement, gros wins, clubs.
const {
  Client, GatewayIntentBits, Partials, Events, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder,
  TextInputBuilder, TextInputStyle, ChannelType, PermissionFlagsBits, SlashCommandBuilder, MessageFlags,
} = require('discord.js');
const { groupes, dollars } = require('./nombres');
const { NIVEAUX, CLUBS, grosWin, carteClassement, classement, messageWin } = require('./logique');

const EPHEMERE = MessageFlags.Ephemeral;
const SALONS = [
  ['resultats', 'salon_resultats', 'Le salon où les membres postent leurs résultats'],
  ['stats', 'salon_stats', 'Le salon du classement Overmaxx 30'],
  ['win_gratuit', 'salon_win_gratuit', 'Le salon win de la communauté gratuite'],
  ['win_community', 'salon_win_community', 'Le salon win de la Community'],
  ['win_accompagnement', 'salon_win_accompagnement', "Le salon win de l'accompagnement"],
];
const ROLES = [
  ['role_accompagnement', 'role_accompagnement', "Le rôle des membres de l'accompagnement (bleu)"],
  ['role_community', 'role_community', 'Le rôle des membres de la Community payante (rouge)'],
  ['role_goat', 'role_goat', 'Le rôle GOAT (1 000 $)'],
  ['role_5k', 'role_5k', 'Le rôle 5K club (5 000 $)'],
  ['role_10k', 'role_10k', 'Le rôle 10K club (10 000 $)'],
];
const LIENS = [
  ['lien_community', 'lien_community', 'Le lien de la page Community'],
  ['lien_accompagnement', 'lien_accompagnement', "Le lien de la page de l'accompagnement"],
];

function commandes() {
  const configurer = new SlashCommandBuilder().setName('configurer').setDescription('Régler les salons, les rôles et les liens de Floh')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator).setDMPermission(false);
  for (const [nom, , desc] of SALONS) configurer.addChannelOption((o) => o.setName(nom).setDescription(desc).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement));
  for (const [nom, , desc] of ROLES) configurer.addRoleOption((o) => o.setName(nom).setDescription(desc));
  for (const [nom, , desc] of LIENS) configurer.addStringOption((o) => o.setName(nom).setDescription(desc));
  return [
    configurer,
    new SlashCommandBuilder().setName('valider').setDescription('Vérifier les résultats des membres et actualiser le classement')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator).setDMPermission(false),
    new SlashCommandBuilder().setName('classement').setDescription('Republier le classement Overmaxx 30 (sans rien valider)')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator).setDMPermission(false),
  ].map((c) => c.toJSON());
}

const bouton = (id, label, style = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const lien = (url, label) => new ButtonBuilder().setURL(url).setLabel(label).setStyle(ButtonStyle.Link);
const rangee = (...b) => new ActionRowBuilder().addComponents(...b.filter(Boolean));
const urlValide = (u) => /^https:\/\/\S+$/i.test(String(u || ''));
const lienPost = (guildId, r) => `https://discord.com/channels/${guildId}/${r.salon_id}/${r.message_id}`;
const chiffres = (r) => `👁️ **Vues** ${groupes(r.vues)}\n👥 **Abonnés** ${groupes(r.abonnes)}\n💵 **Dollars** ${dollars(r.dollars)}`;

// La réponse de Floh sous un résultat.
function reponseResultat(r) {
  if (r.statut === 'incomplet') {
    return {
      embeds: [{ color: 0xf0b232, description: `Ton résultat a l'air intéressant, <@${r.auteur_id}> ! 🔥\nDonne-nous les chiffres pour entrer dans le classement **Overmaxx 30**.` }],
      components: [rangee(bouton(`floh:completer:${r.id}`, 'Compléter mon résultat', ButtonStyle.Primary))],
    };
  }
  if (r.statut === 'complet') {
    return {
      embeds: [{ color: 0xf0b232, description: `${chiffres(r)}\n\n⏳ Vérifié ce soir par le coach.` }],
      components: [rangee(bouton(`floh:completer:${r.id}`, 'Modifier'))],
    };
  }
  if (r.statut === 'approuve') return { embeds: [{ color: 0x2f9e5b, description: `${chiffres(r)}\n\n✅ Vérifié : compté dans le classement.` }], components: [] };
  return { embeds: [{ color: 0x5c5f66, description: '❌ Ce résultat n\'a pas été retenu pour le classement.' }], components: [] };
}

function demarrerBot({ floh: f, config, journal = console }) {
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMembers],
    partials: [Partials.Message, Partials.Channel],
  });
  const R = (cle) => f.reglage(cle);
  let proprietaire = null;
  const estAdmin = (id) => id === config.adminId || id === proprietaire;
  const adminId = () => config.adminId || proprietaire;

  async function serveur() {
    return client.guilds.fetch(config.guildId);
  }

  async function salon(id) {
    if (!id) return null;
    try { return await client.channels.fetch(id); } catch { return null; }
  }

  async function messageOrigine(r) {
    const s = await salon(r.salon_id);
    try { return s ? await s.messages.fetch(r.message_id) : null; } catch { return null; }
  }

  // Les liens des pièces jointes Discord expirent : on relit le message pour avoir un lien frais.
  async function imageDe(r) {
    const m = await messageOrigine(r);
    const a = m?.attachments.find((x) => (x.contentType || '').startsWith('image/'));
    return a ? a.url : null;
  }

  function niveauDuMembre(membre) {
    if (!membre) return null;
    if (R('role_accompagnement') && membre.roles.cache.has(R('role_accompagnement'))) return 'accompagnement';
    if (R('role_community') && membre.roles.cache.has(R('role_community'))) return 'community';
    return 'gratuit';
  }

  // ---------- Le panneau de vérification (en privé, ou avec /valider) ----------
  async function panneau() {
    const liste = f.aDecider();
    const g = config.guildId;
    if (liste.length) {
      const r = liste[0];
      const win = grosWin(r);
      const image = await imageDe(r);
      return {
        content: '',
        embeds: [{
          color: 0xf0b232,
          title: `📋 Résultat à vérifier · encore ${liste.length}`,
          author: { name: r.pseudo },
          description: `${r.description.slice(0, 1500)}\n\n${chiffres(r)}${win ? `\n\n🏆 **Gros win** : il sera publié dans le salon win.` : ''}`,
          image: image ? { url: image } : undefined,
          footer: { text: `Posté par ${r.pseudo}` },
        }],
        components: [rangee(
          bouton(`floh:ok:${r.id}`, 'Approuver', ButtonStyle.Success),
          bouton(`floh:non:${r.id}`, 'Refuser', ButtonStyle.Danger),
          bouton(`floh:corr:${r.id}`, 'Corriger les chiffres'),
          lien(lienPost(g, r), 'Voir le post'),
        )],
      };
    }
    const a = f.enAttente();
    if (a.approuves + a.refuses === 0) {
      return { content: '', embeds: [{ color: 0x5c5f66, description: 'Rien à vérifier pour le moment. 👌' }], components: [] };
    }
    return {
      content: '',
      embeds: [{ color: 0x2f9e5b, title: '✅ Tout est vérifié', description: `**${a.approuves}** approuvé(s), **${a.refuses}** refusé(s).\nLe classement s'actualise quand tu valides.` }],
      components: [rangee(bouton('floh:actualiser', "C'est bon, actualiser le classement", ButtonStyle.Success))],
    };
  }

  // ---------- Le classement ----------
  async function publierClassement({ ping }) {
    const s = await salon(R('salon_stats'));
    if (!s) return 'Le salon du classement n\'est pas réglé (/configurer stats).';
    // Couleurs à jour pour les membres affichés.
    try {
      const g = await serveur();
      const affiches = classement(f.membresClasses()).flatMap((x) => x.lignes);
      for (const m of affiches) {
        const membre = await g.members.fetch(m.id).catch(() => null);
        if (membre) f.majNiveau(m.id, niveauDuMembre(membre), membre.displayName);
      }
    } catch (e) { journal.error('Floh : niveaux du classement', e.message); }
    const carte = carteClassement(f.membresClasses());
    let message = null;
    if (R('classement_message_id')) message = await s.messages.fetch(R('classement_message_id')).catch(() => null);
    if (message) await message.edit({ embeds: [carte] });
    else f.regler('classement_message_id', (await s.send({ embeds: [carte] })).id);
    if (ping) {
      if (R('ping_message_id')) await (await s.messages.fetch(R('ping_message_id')).catch(() => null))?.delete().catch(() => {});
      const p = await s.send({ content: "@everyone 🏆 Le classement **Overmaxx 30** vient d'être mis à jour ! Viens voir qui est en tête 👆", allowedMentions: { parse: ['everyone'] } });
      f.regler('ping_message_id', p.id);
    }
    return null;
  }

  // ---------- Actualiser : totaux, clubs, gros wins, classement ----------
  async function actualiser() {
    const g = await serveur();
    const ids = [...new Set(f.aDecider().concat(f.db.prepare("SELECT * FROM resultats WHERE statut = 'approuve' AND applique = 0").all()).map((r) => r.auteur_id))];
    const membres = new Map();
    for (const id of ids) membres.set(id, await g.members.fetch(id).catch(() => null));
    const res = f.actualiser({ niveauDe: (id) => niveauDuMembre(membres.get(id)), pseudoDe: (id) => membres.get(id)?.displayName || null });
    const soucis = [];

    // Les réponses sous les résultats : vérifié ou non retenu.
    for (const r of res.decides) {
      if (!r.reponse_id) continue;
      const s = await salon(r.salon_id);
      const m = s ? await s.messages.fetch(r.reponse_id).catch(() => null) : null;
      if (m) await m.edit(reponseResultat(r)).catch(() => {});
    }

    // Les clubs : on donne le nouveau rôle et on retire les rôles de club plus bas.
    for (const c of res.clubs) {
      const role = R(`role_${c.apres}`);
      const membre = membres.get(c.id);
      if (!role || !membre) { soucis.push(`rôle ${c.apres} non donné à <@${c.id}> (rôle non réglé ou membre parti)`); continue; }
      try {
        await membre.roles.add(role);
        for (const autre of CLUBS.map((x) => R(`role_${x.code}`)).filter((x) => x && x !== role)) {
          if (membre.roles.cache.has(autre)) await membre.roles.remove(autre);
        }
      } catch (e) { soucis.push(`rôle ${c.apres} pour <@${c.id}> : ${e.message} (le rôle de Floh doit être au-dessus des clubs)`); }
    }

    // Les gros wins, dans le salon du niveau du membre.
    for (const w of res.wins) {
      const n = NIVEAUX[w.niveau] || NIVEAUX.gratuit;
      const s = await salon(R(n.salon));
      if (!s) { soucis.push(`gros win de ${w.resultat.pseudo} non publié : salon ${n.salon.replace('salon_', '')} non réglé`); continue; }
      const r = w.resultat;
      const membre = membres.get(r.auteur_id);
      const image = await imageDe(r);
      const offre = R(n.lien);
      try {
        await s.send({
          content: `@everyone\n${messageWin(w.niveau, `<@${r.auteur_id}>`, w.champ, w.valeur)}`,
          embeds: [{
            color: n.couleur,
            author: { name: membre?.displayName || r.pseudo, icon_url: membre?.displayAvatarURL() },
            description: r.description.slice(0, 1000),
            fields: [
              { name: '👁️ Vues', value: groupes(r.vues), inline: true },
              { name: '👥 Abonnés', value: groupes(r.abonnes), inline: true },
              { name: '💵 Dollars', value: dollars(r.dollars), inline: true },
            ],
            image: image ? { url: image } : undefined,
          }],
          components: [rangee(urlValide(offre) && lien(offre, n.bouton), lien(lienPost(config.guildId, r), 'Voir le post'))],
          allowedMentions: { parse: ['everyone'], users: [r.auteur_id] },
        });
      } catch (e) { soucis.push(`gros win de ${r.pseudo} : ${e.message}`); }
    }

    const erreur = await publierClassement({ ping: true });
    if (erreur) soucis.push(erreur);
    return { res, soucis };
  }

  // ---------- Événements ----------
  client.once(Events.ClientReady, async () => {
    journal.log(`Floh connecté : ${client.user.tag}`);
    try {
      const g = await serveur();
      proprietaire = g.ownerId;
      await g.commands.set(commandes());
    } catch (e) { journal.error('Floh : serveur introuvable ou commandes refusées', e.message); }
    setInterval(tic, 60 * 1000);
    tic();
  });

  async function tic() {
    try {
      if (adminId() && f.doitNotifier()) {
        f.marquerNotifie();
        const a = f.enAttente();
        const admin = await client.users.fetch(adminId());
        await admin.send({
          content: `🔔 Les résultats des membres t'attendent : **${a.aDecider}** à vérifier${a.approuves + a.refuses ? `, ${a.approuves + a.refuses} déjà vérifié(s)` : ''}.\nLe classement s'actualise dès que tu valides.`,
          components: [rangee(bouton('floh:revue', 'Voir les résultats', ButtonStyle.Primary))],
        });
      }
      for (const r of f.aRelancer()) {
        const u = await client.users.fetch(r.auteur_id).catch(() => null);
        await u?.send(`Hey ! Il manque les chiffres de ton résultat posté hier 👉 ${lienPost(config.guildId, r)}\nAppuie sur « Compléter mon résultat » sous ton post pour entrer dans le classement.`).catch(() => {});
      }
    } catch (e) { journal.error('Floh : tâche de la minute', e.message); }
  }

  client.on(Events.MessageCreate, async (msg) => {
    try {
      if (!msg.guild || msg.author.bot || msg.guild.id !== config.guildId) return;
      // Un résultat = une capture ou une vidéo jointe, ou un lien (TikTok…).
      if (msg.channelId !== R('salon_resultats') || (msg.attachments.size === 0 && !/https?:\/\//i.test(msg.content))) return;
      const r = f.nouveauResultat({ messageId: msg.id, salonId: msg.channelId, auteurId: msg.author.id, pseudo: msg.member?.displayName || msg.author.username, description: msg.content });
      if (r.reponse_id) return;
      const rep = await msg.reply({ ...reponseResultat(r), allowedMentions: { parse: [], repliedUser: false } });
      f.noterReponse(r.id, rep.id);
    } catch (e) { journal.error('Floh : nouveau résultat', e.message); }
  });

  client.on(Events.MessageDelete, async (msg) => {
    try {
      const r = f.supprimerMessage(msg.id);
      if (r?.reponse_id) await (await (await salon(r.salon_id))?.messages.fetch(r.reponse_id).catch(() => null))?.delete().catch(() => {});
    } catch (e) { journal.error('Floh : message supprimé', e.message); }
  });

  client.on(Events.InteractionCreate, async (i) => {
    try {
      if (i.isChatInputCommand()) return await commande(i);
      if (i.isButton()) return await clic(i);
      if (i.isModalSubmit()) return await fiche(i);
    } catch (e) {
      journal.error('Floh : interaction', e);
      const rep = { content: 'Oups, une erreur est survenue. Réessaie dans un instant.', flags: EPHEMERE };
      (i.deferred || i.replied ? i.followUp(rep) : i.reply(rep)).catch(() => {});
    }
  });

  async function commande(i) {
    if (!estAdmin(i.user.id)) return i.reply({ content: 'Cette commande est réservée au coach.', flags: EPHEMERE });
    if (i.commandName === 'valider') return i.reply({ ...(await panneau()), flags: EPHEMERE });
    if (i.commandName === 'classement') {
      await i.deferReply({ flags: EPHEMERE });
      const erreur = await publierClassement({ ping: false });
      return i.editReply(erreur || 'Classement republié. ✅');
    }
    if (i.commandName === 'configurer') {
      const erreurs = [];
      for (const [nom, cle] of SALONS) { const c = i.options.getChannel(nom); if (c) f.regler(cle, c.id); }
      for (const [nom, cle] of ROLES) { const r = i.options.getRole(nom); if (r) f.regler(cle, r.id); }
      for (const [nom, cle] of LIENS) {
        const v = i.options.getString(nom);
        if (v) { if (urlValide(v)) f.regler(cle, v.trim()); else erreurs.push(`${nom} : le lien doit commencer par https://`); }
      }
      const moi = i.guild.members.me;
      const lignes = [
        ...SALONS.map(([nom, cle]) => `${R(cle) ? '✅' : '⚠️'} ${nom} : ${R(cle) ? `<#${R(cle)}>` : 'non réglé'}`),
        ...ROLES.map(([nom, cle]) => {
          const id = R(cle);
          const role = id && i.guild.roles.cache.get(id);
          const trop = role && ['role_goat', 'role_5k', 'role_10k'].includes(cle) && role.position >= moi.roles.highest.position;
          return `${id && !trop ? '✅' : '⚠️'} ${nom} : ${id ? `<@&${id}>` : 'non réglé'}${trop ? ' (place le rôle de Floh au-dessus)' : ''}`;
        }),
        ...LIENS.map(([nom, cle]) => `${R(cle) ? '✅' : '⚠️'} ${nom} : ${R(cle) || 'non réglé'}`),
        ...erreurs.map((e) => `❌ ${e}`),
      ];
      return i.reply({ content: `**Réglages de Floh**\n${lignes.join('\n')}`, flags: EPHEMERE, allowedMentions: { parse: [] } });
    }
  }

  async function clic(i) {
    const [, action, id] = i.customId.split(':');
    if (action === 'completer') {
      const r = f.resultat(id);
      if (!r) return i.reply({ content: "Ce résultat n'existe plus.", flags: EPHEMERE });
      if (r.auteur_id !== i.user.id) return i.reply({ content: "Seul l'auteur du résultat peut le compléter.", flags: EPHEMERE });
      if (r.statut === 'approuve' || r.statut === 'refuse') return i.reply({ content: 'Ce résultat a déjà été vérifié : il ne se modifie plus.', flags: EPHEMERE });
      const p = f.prerempli(r);
      const champ = (cle, label, valeur, style = TextInputStyle.Short, exemple = 'ex. 120000, 120k ou 1,2M (0 si rien)') => {
        const t = new TextInputBuilder().setCustomId(cle).setLabel(label).setStyle(style).setRequired(true);
        if (style === TextInputStyle.Short) t.setPlaceholder(exemple).setMaxLength(20);
        else t.setPlaceholder('Raconte ton résultat : la vidéo, la niche, ce qui a marché…').setMaxLength(1500);
        if (valeur !== null && valeur !== undefined && String(valeur) !== '') t.setValue(String(valeur).slice(0, style === TextInputStyle.Short ? 20 : 1500));
        return new ActionRowBuilder().addComponents(t);
      };
      return i.showModal(new ModalBuilder().setCustomId(`floh:fiche:${r.id}`).setTitle('Les chiffres de ton résultat').addComponents(
        champ('description', 'Description de ton résultat', p.description, TextInputStyle.Paragraph),
        champ('vues', 'Nombre de vues', p.vues),
        champ('abonnes', "Nombre d'abonnés gagnés", p.abonnes),
        champ('dollars', 'Dollars gagnés ($)', p.dollars, TextInputStyle.Short, 'ex. 50 (0 si rien)'),
      ));
    }

    // Tout le reste est réservé au coach.
    if (!estAdmin(i.user.id)) return i.reply({ content: 'Réservé au coach.', flags: EPHEMERE });
    if (action === 'revue') return i.reply({ ...(await panneau()), flags: i.guild ? EPHEMERE : undefined });
    if (action === 'ok' || action === 'non') {
      const res = f.decider(id, action === 'ok' ? 'approuve' : 'refuse');
      if (res.erreur) return i.reply({ content: res.erreur, flags: EPHEMERE });
      await i.deferUpdate();
      return i.editReply(await panneau());
    }
    if (action === 'corr') {
      const r = f.resultat(id);
      const champ = (cle, label, v) => new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(cle).setLabel(label).setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(20).setValue(String(v ?? 0)));
      return i.showModal(new ModalBuilder().setCustomId(`floh:corrige:${id}`).setTitle(`Corriger : ${r.pseudo}`.slice(0, 45)).addComponents(
        champ('vues', 'Vues', r.vues), champ('abonnes', 'Abonnés', r.abonnes), champ('dollars', 'Dollars ($)', r.dollars),
      ));
    }
    if (action === 'actualiser') {
      await i.deferUpdate();
      await i.editReply({ content: '', embeds: [{ color: 0xf0b232, description: '⏳ Actualisation en cours…' }], components: [] });
      const { res, soucis } = await actualiser();
      return i.editReply({
        embeds: [{
          color: 0x2f9e5b,
          title: '🏆 Classement actualisé',
          description: [
            `**${res.approuves}** résultat(s) ajouté(s), **${res.refuses}** refusé(s).`,
            `**${res.wins.length}** gros win(s) publié(s).`,
            res.clubs.length ? `Nouveaux clubs : ${res.clubs.map((c) => `<@${c.id}> → ${CLUBS.find((x) => x.code === c.apres).nom}`).join(', ')}` : null,
            soucis.length ? `\n⚠️ ${soucis.join('\n⚠️ ')}` : null,
          ].filter(Boolean).join('\n'),
        }],
        components: [],
      });
    }
  }

  async function fiche(i) {
    const [, action, id] = i.customId.split(':');
    const v = (c) => i.fields.getTextInputValue(c);
    if (action === 'fiche') {
      const res = f.completer(id, i.user.id, { description: v('description'), vues: v('vues'), abonnes: v('abonnes'), dollars: v('dollars') });
      if (res.erreur) return i.reply({ content: `${res.erreur}\nAppuie de nouveau sur le bouton pour corriger.`, flags: EPHEMERE });
      await i.update(reponseResultat(res.resultat));
      return i.followUp({ content: "C'est noté ! ✅ Le coach vérifie les résultats chaque soir, puis le classement est mis à jour.", flags: EPHEMERE });
    }
    if (action === 'corrige') {
      if (!estAdmin(i.user.id)) return i.reply({ content: 'Réservé au coach.', flags: EPHEMERE });
      const res = f.corriger(id, { vues: v('vues'), abonnes: v('abonnes'), dollars: v('dollars') });
      if (res.erreur) return i.reply({ content: res.erreur, flags: EPHEMERE });
      return i.update(await panneau());
    }
  }

  client.login(config.token);
  return client;
}

module.exports = { demarrerBot, commandes, reponseResultat };
