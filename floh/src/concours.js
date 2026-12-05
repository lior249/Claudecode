'use strict';
// Les concours (au mérite, pas de tirage au sort) : /ovm-concours les crée, 🚀 sous le message pour participer.
// Un concours suit une seule stat, en cumul : le nombre de résultats postés, ou le total des vues, des dollars ou des abonnés,
// sur les résultats postés pendant le concours et validés (✅). À la fin, les meilleurs gagnent une réduction sur la formation
// (−X % pendant N mois), envoyée dans un fil privé du salon winners-deal.
const { groupes, dollars } = require('./nombres');

const SUIVIS = {
  resultats: { nom: 'le nombre de résultats postés', unite: 'résultat(s)' },
  vues: { nom: 'le cumul des vues de tous tes résultats', unite: 'vues' },
  dollars: { nom: 'le cumul des revenus ($) de tous tes résultats', unite: '$' },
  abonnes: { nom: 'le cumul des abonnés de tous tes résultats', unite: 'abonnés' },
};
const MEDAILLES = ['🥇', '🥈', '🥉'];
const PUBLICS = {
  tous: 'à tous les membres du serveur',
  gratuit: 'aux membres gratuits du serveur',
  community: 'aux membres de la formation',
  accompagnement: 'aux membres de l\'accompagnement',
};

// « 100/75/50 » et « 6/3/1 » → un lot par place ; une place sans valeur prend la dernière.
function lireLots(reductions, mois, gagnants) {
  const liste = (t) => String(t || '').split(/[/,;\s]+/).map((x) => Math.round(Number(x.replace('%', '')))).filter((n) => Number.isFinite(n));
  const p = liste(reductions); const m = liste(mois);
  if (!p.length || !m.length) return { erreur: 'Indique la réduction (ex. 50, ou 100/75/50) et sa durée en mois (ex. 3, ou 6/3/1).' };
  if (p.some((x) => x < 1 || x > 100)) return { erreur: 'Une réduction va de 1 à 100 %.' };
  if (m.some((x) => x < 1 || x > 36)) return { erreur: 'La durée d\'une réduction va de 1 à 36 mois.' };
  return { lots: Array.from({ length: gagnants }, (_, k) => ({ pct: p[Math.min(k, p.length - 1)], mois: m[Math.min(k, m.length - 1)] })) };
}

const dureeConcours = (ms) => {
  const h = Math.round(ms / 3600000);
  if (h < 24) return `${h} h`;
  const j = Math.round(h / 24);
  return j % 7 === 0 ? `${j / 7} semaine${j > 7 ? 's' : ''}` : `${j} jours`;
};
const duree = (m) => (m >= 12 && m % 12 === 0 ? `${m / 12} an${m > 12 ? 's' : ''}` : `${m} mois`);
const texteLot = (l) => `**−${l.pct} %** sur la formation pendant **${duree(l.mois)}**`;
const place = (k) => (k === 0 ? '1re place' : `${k + 1}e place`);
function valeur(c, n) {
  if (c.suivi === 'dollars') return dollars(n);
  return `${groupes(n)} ${SUIVIS[c.suivi].unite}`;
}

function creerConcours(db, maintenant) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS concours (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      titre TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', criteres TEXT NOT NULL DEFAULT '',
      suivi TEXT NOT NULL, seuil INTEGER, gagnants INTEGER NOT NULL, lots TEXT NOT NULL, image TEXT,
      debut INTEGER NOT NULL, fin INTEGER NOT NULL, salon_id TEXT, message_id TEXT,
      statut TEXT NOT NULL DEFAULT 'en_cours', cree_le INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS concours_gagnants (
      concours_id INTEGER NOT NULL, rang INTEGER NOT NULL, discord_id TEXT NOT NULL, score INTEGER NOT NULL,
      pct INTEGER NOT NULL, mois INTEGER NOT NULL, code TEXT, lien TEXT, fil_id TEXT, ferme_le INTEGER,
      PRIMARY KEY (concours_id, rang)
    );`);
  // Message du concours supprimé (3 jours après la fin) : il ne reste que l'annonce des gagnants.
  const cols = db.prepare('PRAGMA table_info(concours)').all().map((x) => x.name);
  if (!cols.includes('retire_le')) db.exec('ALTER TABLE concours ADD COLUMN retire_le INTEGER');
  // Qui peut participer : tous, ou seulement les membres gratuits, de la formation, de l'accompagnement ; ou un rôle précis.
  if (!cols.includes('public')) db.exec("ALTER TABLE concours ADD COLUMN public TEXT NOT NULL DEFAULT 'tous'");
  if (!cols.includes('role_id')) db.exec('ALTER TABLE concours ADD COLUMN role_id TEXT');
  const lire = (c) => (c ? { ...c, lots: JSON.parse(c.lots) } : null);
  const un = (id) => lire(db.prepare('SELECT * FROM concours WHERE id = ?').get(Number(id)));

  return {
    SUIVIS,
    un,
    creer({ titre, description = '', criteres = '', suivi, seuil = null, gagnants, lots, jours, image = null, public: pour = 'tous', roleIds = [] }) {
      if (!PUBLICS[pour]) return { erreur: 'Choisis qui peut participer.' };
      if (!SUIVIS[suivi]) return { erreur: 'Choisis ce que le concours suit.' };
      if (!String(titre || '').trim()) return { erreur: 'Donne un titre au concours.' };
      const n = Math.round(Number(gagnants));
      if (!(n >= 1 && n <= 10)) return { erreur: 'Entre 1 et 10 gagnants.' };
      const j = Number(jours);
      if (!(j > 0 && j <= 90)) return { erreur: 'La durée va de 1 à 90 jours.' };
      const debut = maintenant();
      const r = db.prepare('INSERT INTO concours (titre, description, criteres, suivi, seuil, gagnants, lots, image, debut, fin, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(String(titre).trim().slice(0, 200), String(description).trim().slice(0, 1500), String(criteres).trim().slice(0, 1500), suivi,
          suivi === 'gros' ? Math.max(1, Math.round(Number(seuil) || 100000)) : null, n, JSON.stringify(lots), image, debut, debut + Math.round(j * 86400000), debut);
      db.prepare('UPDATE concours SET public = ?, role_id = ? WHERE id = ?').run(pour, roleIds.length ? roleIds.map(String).join(',') : null, r.lastInsertRowid);
      return { concours: un(r.lastInsertRowid) };
    },
    // Modifier ou supprimer : seulement dans l'heure qui suit la création.
    modifiable: (c) => Boolean(c && c.statut === 'en_cours' && maintenant() - c.debut <= 3600000),
    modifier(id, { titre, description = '', criteres = '', lots }) {
      const c = un(id);
      if (!this.modifiable(c)) return { erreur: 'Ce concours ne peut plus être modifié : c\'est possible seulement dans l\'heure qui suit sa création.' };
      if (!String(titre || '').trim()) return { erreur: 'Donne un titre au concours.' };
      db.prepare('UPDATE concours SET titre = ?, description = ?, criteres = ?, lots = ? WHERE id = ?')
        .run(String(titre).trim().slice(0, 200), String(description).trim().slice(0, 1500), String(criteres).trim().slice(0, 1500), JSON.stringify(lots || c.lots), c.id);
      return { concours: un(c.id) };
    },
    supprimer(id) {
      const c = un(id);
      if (!this.modifiable(c)) return { erreur: 'Ce concours ne peut plus être supprimé : c\'est possible seulement dans l\'heure qui suit sa création.' };
      db.prepare('DELETE FROM concours WHERE id = ?').run(c.id);
      return { concours: c };
    },
    // Le message a été supprimé à la main sur Discord : le concours est annulé (sans limite de temps).
    annuler(id) { db.prepare("DELETE FROM concours WHERE id = ? AND statut = 'en_cours'").run(Number(id)); },
    noterMessage(id, salonId, messageId) {
      db.prepare('UPDATE concours SET salon_id = ?, message_id = ? WHERE id = ?').run(String(salonId), String(messageId), Number(id));
    },
    enCours: () => db.prepare("SELECT * FROM concours WHERE statut = 'en_cours' ORDER BY fin").all().map(lire),
    // Terminés depuis 3 jours : leur message disparaît.
    aRetirer: (delai = 3 * 86400000) => db.prepare("SELECT * FROM concours WHERE statut = 'termine' AND retire_le IS NULL AND message_id IS NOT NULL AND fin <= ?").all(maintenant() - delai).map(lire),
    noterRetire(id) { db.prepare('UPDATE concours SET retire_le = ? WHERE id = ?').run(maintenant(), Number(id)); },
    aTerminer: () => db.prepare("SELECT * FROM concours WHERE statut = 'en_cours' AND fin <= ? AND message_id IS NOT NULL").all(maintenant()).map(lire),
    // Le classement du concours : les résultats standard postés pendant le concours et validés, des participants (🚀).
    classement(c, participants = null) {
      const lignes = db.prepare(`SELECT auteur_id, MAX(pseudo) AS pseudo, COUNT(*) AS nb, COALESCE(SUM(vues), 0) AS vues, COALESCE(SUM(abonnes), 0) AS abonnes,
          COALESCE(SUM(dollars), 0) AS dollars, COALESCE(SUM(CASE WHEN vues >= ? THEN 1 ELSE 0 END), 0) AS gros, MIN(cree_le) AS premier
        FROM resultats WHERE statut = 'approuve' AND test = 0 AND type = 'standard' AND cree_le >= ? AND cree_le <= ? GROUP BY auteur_id`)
        .all(c.seuil || 0, c.debut, c.fin);
      const champ = c.suivi === 'resultats' ? 'nb' : c.suivi;
      return lignes.filter((l) => !participants || participants.has(l.auteur_id))
        .map((l) => ({ id: l.auteur_id, pseudo: l.pseudo, score: Number(l[champ]) || 0, premier: l.premier }))
        .filter((l) => l.score > 0)
        .sort((a, b) => b.score - a.score || a.premier - b.premier);
    },
    // Fin du concours : les gagnants (les meilleurs participants), chacun avec son lot.
    terminer(id, participants) {
      const c = un(id);
      if (!c || c.statut !== 'en_cours') return null;
      const gagnants = this.classement(c, participants).slice(0, c.gagnants);
      db.exec('BEGIN');
      try {
        gagnants.forEach((g, k) => db.prepare('INSERT OR IGNORE INTO concours_gagnants (concours_id, rang, discord_id, score, pct, mois) VALUES (?, ?, ?, ?, ?, ?)')
          .run(c.id, k + 1, g.id, g.score, c.lots[k].pct, c.lots[k].mois));
        db.prepare("UPDATE concours SET statut = 'termine' WHERE id = ?").run(c.id);
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      return { concours: un(c.id), gagnants: this.gagnants(c.id) };
    },
    gagnants: (id) => db.prepare('SELECT * FROM concours_gagnants WHERE concours_id = ? ORDER BY rang').all(Number(id)),
    gagnant: (id, rang) => db.prepare('SELECT * FROM concours_gagnants WHERE concours_id = ? AND rang = ?').get(Number(id), Number(rang)) || null,
    // Les gains pas encore livrés dans winners-deal (code à demander au site, puis le fil privé).
    aLivrer: () => db.prepare('SELECT * FROM concours_gagnants WHERE fil_id IS NULL ORDER BY concours_id, rang').all(),
    noterCode(id, rang, code, lien) { db.prepare('UPDATE concours_gagnants SET code = ?, lien = ? WHERE concours_id = ? AND rang = ?').run(code, lien, Number(id), Number(rang)); },
    noterFil(id, rang, filId) { db.prepare('UPDATE concours_gagnants SET fil_id = ? WHERE concours_id = ? AND rang = ?').run(String(filId), Number(id), Number(rang)); },
    fermer(id, rang) { db.prepare('UPDATE concours_gagnants SET ferme_le = ? WHERE concours_id = ? AND rang = ?').run(maintenant(), Number(id), Number(rang)); },
  };
}

// Le message du concours (au-dessus : la bannière). classement : [{ id, score }] ; fini : avec les gagnants.
function carteConcours(c, { classement = [], gagnants = null } = {}) {
  const t = Math.floor(c.fin / 1000);
  const criteres = String(c.criteres || '').split('\n').map((x) => x.replace(/^[-•*\d.)\s]+/, '').trim()).filter(Boolean);
  const suivi = SUIVIS[c.suivi];
  const lignes = [
    c.description ? `${c.description}\n` : null,
    '**🎯 Pour participer**',
    c.public !== 'tous' || c.role_id ? `👥 Réservé ${c.role_id ? `à ${c.role_id.split(',').map((x) => `<@&${x}>`).join(', ')}` : PUBLICS[c.public]}.` : null,
    ...criteres.map((x, k) => `${k + 1}. ${x}`),
    `${criteres.length + 1}. Tu es d'accord avec tout ça et tu veux participer ? **Clique sur 🚀 juste en dessous** : tu fais partie des participants.`,
    '',
    `**📊 Ce qui compte** : ${suivi.nom}, postés pendant le concours et validés ✅. Le plus méritant gagne : pas de tirage au sort.`,
    '',
    `**🎁 À gagner** (${c.gagnants} gagnant${c.gagnants > 1 ? 's' : ''})`,
    ...c.lots.map((l, k) => `${MEDAILLES[k] || '🏅'} ${c.gagnants > 1 ? `${place(k)} : ` : ''}${texteLot(l)}`),
    '',
    `**⏱️ Durée** : ${dureeConcours(c.fin - c.debut)} · ${gagnants ? `terminé <t:${t}:f>` : `fin <t:${t}:F> (<t:${t}:R>)`}`,
  ];
  const top = classement.slice(0, 10).map((g, k) => `${MEDAILLES[k] || `**${k + 1}.**`} <@${g.id}> · ${valeur(c, g.score)}`);
  if (gagnants) {
    lignes.push('', '**🏆 Les gagnants**', ...(gagnants.length
      ? gagnants.map((g, k) => `${MEDAILLES[k] || '🏅'} <@${g.discord_id}> · ${valeur(c, g.score)} → ${texteLot(g)}`)
      : ['Personne n\'a marqué de points cette fois-ci.']));
    if (top.length > gagnants.length) lignes.push('', '**📈 Le classement final (top 10)**', ...top);
  } else {
    lignes.push('', '**📈 Le classement en direct (top 10)**', ...(top.length ? top : ['Pas encore de résultat validé : à toi de jouer !']));
  }
  return { title: `${gagnants ? '🏁 ' : ''}${c.titre}`.slice(0, 256), color: gagnants ? 0x5c5f66 : 0xc8f23a, description: lignes.filter((x) => x !== null).join('\n').slice(0, 4000), ...(c.image ? { image: { url: c.image } } : {}) };
}

// L'annonce de fin (elle reste quand le message du concours disparaît) : les gagnants, leur score et leur lot.
function annonceFin(c, gagnants, salonWinners) {
  if (!gagnants.length) return `🏁 **${c.titre}** est terminé. Personne n'a marqué de points cette fois-ci : rendez-vous au prochain concours !`;
  return [
    `🏁 **${c.titre}** est terminé ! Bravo aux gagnants 🎉`,
    ...gagnants.map((g, k) => `${MEDAILLES[k] || '🏅'} <@${g.discord_id}> · ${valeur(c, g.score)} → ${texteLot(g)}`),
    '',
    `Vos gains vous attendent dans ${salonWinners ? `<#${salonWinners}>` : 'winners-deal'}.`,
  ].join('\n');
}

// Le message du gagnant, dans son fil privé de winners-deal.
function messageGain(c, g) {
  return [
    `🎉 Félicitations <@${g.discord_id}> ! Tu as gagné **${c.titre}** (${place(g.rang - 1)}, ${valeur(c, g.score)}).`,
    '',
    `🎁 Ton gain : ${texteLot(g)}.`,
    `Ton code : \`${g.code}\``,
    '',
    'Appuie sur **Profiter de ma réduction** : ton code s\'active sur le site, et la durée démarre à ce moment-là. Elle s\'ajoute à ta réduction de club, jusqu\'à 100 %.',
    'Quand c\'est fait, appuie sur **C\'est fait** : ce fil disparaît.',
  ].join('\n');
}

module.exports = { PUBLICS, creerConcours, carteConcours, messageGain, annonceFin, lireLots, SUIVIS, place, texteLot };
