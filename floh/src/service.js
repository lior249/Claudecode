'use strict';
// Le cœur de Floh, sans Discord : résultats, validation du soir, totaux, clubs, gros wins.
const { lireNombre, extraire } = require('./nombres');
const { clubDe, grosWin } = require('./logique');

function ouvrirBase(fichier) {
  const avant = process.emitWarning;
  process.emitWarning = (w, ...r) => (String(w).includes('SQLite') ? undefined : avant.call(process, w, ...r));
  const { DatabaseSync } = require('node:sqlite');
  process.emitWarning = avant;
  if (fichier !== ':memoire:' && fichier !== ':memory:') require('node:fs').mkdirSync(require('node:path').dirname(fichier), { recursive: true });
  const db = new DatabaseSync(fichier === ':memoire:' ? ':memory:' : fichier);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS resultats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id TEXT UNIQUE NOT NULL,
      salon_id TEXT NOT NULL,
      auteur_id TEXT NOT NULL,
      pseudo TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      vues INTEGER, abonnes INTEGER, dollars INTEGER,
      statut TEXT NOT NULL DEFAULT 'incomplet',
      applique INTEGER NOT NULL DEFAULT 0,
      reponse_id TEXT,
      cree_le INTEGER NOT NULL, complete_le INTEGER, decide_le INTEGER, relance_le INTEGER
    );
    CREATE INDEX IF NOT EXISTS resultats_statut ON resultats (statut, applique);
    CREATE TABLE IF NOT EXISTS membres (
      id TEXT PRIMARY KEY,
      pseudo TEXT NOT NULL,
      niveau TEXT NOT NULL DEFAULT 'gratuit',
      total_dollars INTEGER NOT NULL DEFAULT 0,
      total_vues INTEGER NOT NULL DEFAULT 0,
      total_abonnes INTEGER NOT NULL DEFAULT 0,
      record_vues INTEGER NOT NULL DEFAULT 0,
      record_abonnes INTEGER NOT NULL DEFAULT 0,
      nb_resultats INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS reglages (cle TEXT PRIMARY KEY, valeur TEXT);
  `);
  const colonnes = db.prepare('PRAGMA table_info(resultats)').all().map((c) => c.name);
  if (!colonnes.includes('test')) db.exec('ALTER TABLE resultats ADD COLUMN test INTEGER NOT NULL DEFAULT 0');
  if (!colonnes.includes('notif_id')) db.exec('ALTER TABLE resultats ADD COLUMN notif_id TEXT');
  return db;
}

// Date et heure locales (« 2026-12-05 », 1190 pour 19 h 50) dans le fuseau donné.
function heureLocale(ms, fuseau) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: fuseau, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

const LIMITE_DESCRIPTION = 1500;

function creerFloh({ base, maintenant = () => Date.now(), fuseau = 'Africa/Abidjan', heureMaj = '18:00' } = {}) {
  const db = base || ouvrirBase(':memoire:');
  const [hh, mm] = heureMaj.split(':').map(Number);
  const minutesMaj = hh * 60 + mm;

  const reglage = (cle) => db.prepare('SELECT valeur FROM reglages WHERE cle = ?').get(cle)?.valeur ?? null;
  const regler = (cle, valeur) => {
    if (valeur === null || valeur === undefined || valeur === '') db.prepare('DELETE FROM reglages WHERE cle = ?').run(cle);
    else db.prepare('INSERT INTO reglages (cle, valeur) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur').run(cle, String(valeur));
  };

  const resultat = (id) => db.prepare('SELECT * FROM resultats WHERE id = ?').get(Number(id)) || null;
  const parMessage = (messageId) => db.prepare('SELECT * FROM resultats WHERE message_id = ?').get(String(messageId)) || null;

  // Un membre poste une capture dans #résultats.
  // test = posté dans le salon de test : jamais compté, jamais notifié.
  function nouveauResultat({ messageId, salonId, auteurId, pseudo, description, test = false }) {
    const existant = parMessage(messageId);
    if (existant) return existant;
    const desc = String(description || '').trim().slice(0, LIMITE_DESCRIPTION);
    const { lastInsertRowid } = db.prepare('INSERT INTO resultats (message_id, salon_id, auteur_id, pseudo, description, cree_le, test) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(String(messageId), String(salonId), String(auteurId), String(pseudo), desc, maintenant(), test ? 1 : 0);
    return resultat(lastInsertRowid);
  }

  // Ce qui pré-remplit les champs : les chiffres déjà donnés, sinon ce que Floh a lu dans la description.
  function prerempli(r) {
    const lu = extraire(r.description);
    const v = (c) => (r[c] ?? lu[c]);
    return { description: r.description, vues: v('vues'), abonnes: v('abonnes'), dollars: v('dollars') };
  }

  // Le membre remplit (ou modifie) les 3 chiffres. Possible jusqu'à ta décision.
  function completer(id, auteurId, champs) {
    const r = resultat(id);
    if (!r || r.statut === 'supprime') return { erreur: "Ce résultat n'existe plus." };
    if (r.auteur_id !== String(auteurId)) return { erreur: 'Seul l\'auteur du résultat peut le compléter.' };
    if (r.statut === 'approuve' || r.statut === 'refuse') return { erreur: 'Ce résultat a déjà été vérifié : il ne se modifie plus.' };
    const chiffres = {};
    for (const [c, nom] of [['vues', 'vues'], ['abonnes', 'abonnés'], ['dollars', 'dollars']]) {
      // Un champ laissé vide vaut 0.
      const n = String(champs[c] ?? '').trim() === '' ? 0 : lireNombre(champs[c]);
      if (n === null) return { erreur: `Le nombre de ${nom} est illisible. Écris un nombre, par exemple 12000, 12k ou 1,2M (0 si rien).` };
      chiffres[c] = n;
    }
    if (chiffres.vues + chiffres.abonnes + chiffres.dollars === 0) return { erreur: 'Indique au moins un chiffre : tes vues, tes abonnés gagnés ou tes dollars.' };
    const description = champs.description === undefined ? r.description : String(champs.description).trim().slice(0, LIMITE_DESCRIPTION);
    if (!description) return { erreur: 'Ajoute une description de ton résultat.' };
    db.prepare("UPDATE resultats SET vues = ?, abonnes = ?, dollars = ?, description = ?, statut = 'complet', complete_le = ? WHERE id = ?")
      .run(chiffres.vues, chiffres.abonnes, chiffres.dollars, description, maintenant(), r.id);
    return { resultat: resultat(r.id) };
  }

  // Le message d'origine a été supprimé : le résultat ne compte plus (sauf s'il est déjà dans le classement).
  function supprimerMessage(messageId) {
    const r = parMessage(messageId);
    if (!r || r.applique) return null;
    db.prepare("UPDATE resultats SET statut = 'supprime' WHERE id = ?").run(r.id);
    const club = r.statut === 'approuve' ? recalculer(r.auteur_id) : null;
    return { ...resultat(r.id), club };
  }

  // Les totaux et records d'un membre, recalculés à partir de ses résultats validés.
  // Renvoie son club avant et après.
  function recalculer(auteurId, pseudo) {
    const id = String(auteurId);
    let m = membre(id);
    const avant = clubDe(m?.total_dollars || 0);
    const t = db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(dollars), 0) AS d, COALESCE(SUM(vues), 0) AS v, COALESCE(SUM(abonnes), 0) AS a,
      COALESCE(MAX(vues), 0) AS rv, COALESCE(MAX(abonnes), 0) AS ra, MAX(pseudo) AS p FROM resultats WHERE auteur_id = ? AND statut = 'approuve' AND test = 0`).get(id);
    if (!m) {
      db.prepare('INSERT INTO membres (id, pseudo) VALUES (?, ?)').run(id, pseudo || t.p || 'Membre');
      m = membre(id);
    }
    db.prepare('UPDATE membres SET total_dollars = ?, total_vues = ?, total_abonnes = ?, record_vues = ?, record_abonnes = ?, nb_resultats = ? WHERE id = ?')
      .run(t.d, t.v, t.a, t.rv, t.ra, t.n, id);
    return { id, avant, apres: clubDe(t.d) };
  }

  const aDecider = () => db.prepare("SELECT * FROM resultats WHERE statut = 'complet' AND test = 0 ORDER BY complete_le, id").all();
  const decidesNonAppliques = () => db.prepare("SELECT * FROM resultats WHERE statut IN ('approuve', 'refuse') AND applique = 0 ORDER BY decide_le, id").all();

  function enAttente() {
    const d = decidesNonAppliques();
    return { aDecider: aDecider().length, approuves: d.filter((r) => r.statut === 'approuve').length, refuses: d.filter((r) => r.statut === 'refuse').length };
  }

  // Ta décision sur un résultat (modifiable tant que le classement n'est pas actualisé).
  // decision : 'approuve', 'refuse', ou 'complet' pour annuler ta décision.
  function decider(id, decision) {
    const r = resultat(id);
    if (!r || r.test) return { erreur: 'Résultat introuvable.' };
    if (!['approuve', 'refuse', 'complet'].includes(decision)) return { erreur: 'Décision inconnue.' };
    if (r.applique) return { erreur: 'Ce résultat a déjà été publié à la mise à jour : il ne se modifie plus.' };
    if (!['complet', 'approuve', 'refuse'].includes(r.statut)) return { erreur: 'Ce résultat n\'est pas prêt.' };
    db.prepare('UPDATE resultats SET statut = ?, decide_le = ? WHERE id = ?').run(decision, maintenant(), r.id);
    // Le classement compte les résultats validés tout de suite.
    const club = recalculer(r.auteur_id, r.pseudo);
    return { resultat: resultat(r.id), club };
  }

  // Tu corriges les chiffres d'un membre avant d'approuver.
  function corriger(id, champs) {
    const r = resultat(id);
    if (!r || r.applique || !['complet', 'approuve', 'refuse'].includes(r.statut)) return { erreur: 'Ce résultat ne peut plus être corrigé.' };
    const chiffres = {};
    for (const c of ['vues', 'abonnes', 'dollars']) {
      const n = lireNombre(champs[c]);
      if (n === null) return { erreur: `Le champ ${c} est illisible.` };
      chiffres[c] = n;
    }
    db.prepare('UPDATE resultats SET vues = ?, abonnes = ?, dollars = ? WHERE id = ?').run(chiffres.vues, chiffres.abonnes, chiffres.dollars, r.id);
    const club = r.statut === 'approuve' ? recalculer(r.auteur_id, r.pseudo) : null;
    return { resultat: resultat(r.id), club };
  }

  // La mise à jour de 18 h : les gros wins des résultats validés depuis la dernière fois.
  // (Les totaux, les clubs et le classement, eux, sont à jour dès la validation.)
  // niveauDe(id) donne l'appartenance actuelle du membre (accompagnement, community ou gratuit).
  function actualiser({ niveauDe = () => null, pseudoDe = () => null } = {}) {
    const decides = decidesNonAppliques();
    const approuves = decides.filter((r) => r.statut === 'approuve');
    for (const id of new Set(approuves.map((r) => r.auteur_id))) {
      const niveau = niveauDe(id);
      const pseudo = pseudoDe(id);
      if (niveau) db.prepare('UPDATE membres SET niveau = ? WHERE id = ?').run(niveau, id);
      if (pseudo) db.prepare('UPDATE membres SET pseudo = ? WHERE id = ?').run(pseudo, id);
    }
    const wins = [];
    for (const r of approuves) {
      const champ = grosWin(r);
      if (champ) wins.push({ resultat: r, champ, valeur: r[champ], niveau: membre(r.auteur_id)?.niveau || 'gratuit' });
    }
    if (decides.length) db.prepare(`UPDATE resultats SET applique = 1 WHERE id IN (${decides.map(() => '?').join(',')})`).run(...decides.map((r) => r.id));
    regler('derniere_actualisation', maintenant());
    return { approuves: approuves.length, refuses: decides.length - approuves.length, decides: decides.map((r) => resultat(r.id)), wins };
  }

  const membresClasses = () => db.prepare('SELECT * FROM membres WHERE nb_resultats > 0').all();
  const membre = (id) => db.prepare('SELECT * FROM membres WHERE id = ?').get(String(id)) || null;

  // Le rappel, 30 minutes avant la mise à jour, s'il reste des résultats sans avis (une fois par jour).
  function doitRappeler() {
    const { jour, minutes } = heureLocale(maintenant(), fuseau);
    if (minutes < minutesMaj - 30 || minutes >= minutesMaj || reglage('dernier_rappel') === jour) return false;
    if (!aDecider().length) return false;
    regler('dernier_rappel', jour);
    return true;
  }

  // La mise à jour du jour (18 h par défaut) : une fois par jour. Vrai s'il y a des résultats approuvés à ajouter.
  // Ce que tu approuves après l'heure attend la mise à jour du lendemain.
  function doitActualiser() {
    const { jour, minutes } = heureLocale(maintenant(), fuseau);
    if (minutes < minutesMaj || reglage('derniere_maj') === jour) return false;
    regler('derniere_maj', jour);
    const a = enAttente();
    return a.approuves + a.refuses > 0;
  }

  // Les résultats sans chiffres depuis 24 h : un rappel, une seule fois.
  function aRelancer() {
    const liste = db.prepare("SELECT * FROM resultats WHERE statut = 'incomplet' AND test = 0 AND relance_le IS NULL AND cree_le <= ?").all(maintenant() - 24 * 3600 * 1000);
    for (const r of liste) db.prepare('UPDATE resultats SET relance_le = ? WHERE id = ?').run(maintenant(), r.id);
    return liste;
  }

  const noterNotif = (id, notifId) => db.prepare('UPDATE resultats SET notif_id = ? WHERE id = ?').run(notifId ? String(notifId) : null, Number(id));
  const noterReponse = (id, reponseId) => db.prepare('UPDATE resultats SET reponse_id = ? WHERE id = ?').run(reponseId ? String(reponseId) : null, Number(id));
  const majNiveau = (id, niveau, pseudo) => db.prepare('UPDATE membres SET niveau = ?, pseudo = COALESCE(?, pseudo) WHERE id = ?').run(niveau, pseudo || null, String(id));

  return {
    db, reglage, regler, resultat, parMessage, nouveauResultat, prerempli, completer, supprimerMessage,
    aDecider, enAttente, decider, corriger, recalculer, actualiser, membresClasses, membre, doitRappeler, doitActualiser, aRelancer, noterReponse, noterNotif, majNiveau,
  };
}

module.exports = { creerFloh, ouvrirBase, heureLocale };
