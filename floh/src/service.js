'use strict';
// Le cœur de Floh, sans Discord : résultats, validation du soir, totaux, clubs, gros wins.
const { lireNombre, extraire } = require('./nombres');
const { clubDe, grosWin, moisDuRevenu } = require('./logique');
const { creerConcours } = require('./concours');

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
  // Le gros win publié pour ce résultat (message et salon), et s'il a déjà eu sa mention de 18 h.
  if (!colonnes.includes('win_id')) db.exec('ALTER TABLE resultats ADD COLUMN win_id TEXT');
  if (!colonnes.includes('win_salon')) db.exec('ALTER TABLE resultats ADD COLUMN win_salon TEXT');
  if (!colonnes.includes('annonce')) db.exec('ALTER TABLE resultats ADD COLUMN annonce INTEGER NOT NULL DEFAULT 0');
  // Trois types : « standard » (une vidéo), « mensuel » (le récap d'un mois, posté entre le 28 et le 5) et « monetisation ».
  if (!colonnes.includes('type')) db.exec("ALTER TABLE resultats ADD COLUMN type TEXT NOT NULL DEFAULT 'standard'");
  if (!colonnes.includes('mois')) db.exec('ALTER TABLE resultats ADD COLUMN mois TEXT');
  const colMembres = db.prepare('PRAGMA table_info(membres)').all().map((c) => c.name);
  if (!colMembres.includes('record_mois')) db.exec('ALTER TABLE membres ADD COLUMN record_mois INTEGER NOT NULL DEFAULT 0');
  if (!colMembres.includes('record_mois_de')) db.exec('ALTER TABLE membres ADD COLUMN record_mois_de TEXT');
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

  // Le membre remplit (ou modifie) son résultat. Possible jusqu'à ta décision.
  //  type 'standard' : les 3 chiffres d'une vidéo ; type 'mensuel' : le récap du mois (vues et dollars au total),
  //  seulement entre le 28 et le 5 (le mois est celui qui se termine) ; type 'monetisation' : la monétisation vient
  //  d'être activée (aucun chiffre demandé, la capture du post sert de preuve).
  function completer(id, auteurId, champs, { type = 'standard' } = {}) {
    const r = resultat(id);
    if (!r || r.statut === 'supprime') return { erreur: "Ce résultat n'existe plus." };
    if (r.auteur_id !== String(auteurId)) return { erreur: 'Seul l\'auteur du résultat peut le compléter.' };
    if (r.statut === 'approuve' || r.statut === 'refuse') return { erreur: 'Ce résultat a déjà été vérifié : il ne se modifie plus.' };
    const mensuel = type === 'mensuel';
    const monetisation = type === 'monetisation';
    if (monetisation) {
      const texte = String(champs.description ?? r.description ?? '').trim().slice(0, LIMITE_DESCRIPTION) || 'Monétisation activée ✅';
      db.prepare("UPDATE resultats SET vues = 0, abonnes = 0, dollars = 0, description = ?, type = 'monetisation', mois = NULL, statut = 'complet', complete_le = ? WHERE id = ?")
        .run(texte, maintenant(), r.id);
      return { resultat: resultat(r.id) };
    }
    // Le mois : déjà fixé (modification), sinon celui de la période du 28 au 5.
    const mois = mensuel ? (r.type === 'mensuel' && r.mois) || moisDuRevenu(maintenant(), fuseau) : null;
    if (mensuel && !mois) return { erreur: 'Le revenu total du mois se poste entre le 28 du mois et le 5 du mois suivant.' };
    const chiffres = {};
    for (const [c, nom] of [['vues', 'vues'], ['abonnes', 'abonnés'], ['dollars', 'dollars']]) {
      if (mensuel && c === 'abonnes') { chiffres[c] = 0; continue; }
      // Un champ laissé vide vaut 0.
      const n = String(champs[c] ?? '').trim() === '' ? 0 : lireNombre(champs[c]);
      if (n === null) return { erreur: `Le nombre de ${nom} est illisible. Écris un nombre, par exemple 12000, 12k ou 1,2M (0 si rien).` };
      chiffres[c] = n;
    }
    if (mensuel && !chiffres.dollars && !chiffres.vues) return { erreur: 'Indique tes vues ou tes dollars générés au total sur le mois.' };
    if (chiffres.vues + chiffres.abonnes + chiffres.dollars === 0) return { erreur: 'Indique au moins un chiffre : tes vues, tes abonnés gagnés ou tes dollars.' };
    const description = champs.description === undefined ? r.description : String(champs.description).trim().slice(0, LIMITE_DESCRIPTION);
    if (!description) return { erreur: 'Ajoute une description de ton résultat.' };
    db.prepare("UPDATE resultats SET vues = ?, abonnes = ?, dollars = ?, description = ?, type = ?, mois = ?, statut = 'complet', complete_le = ? WHERE id = ?")
      .run(chiffres.vues, chiffres.abonnes, chiffres.dollars, description, mensuel ? 'mensuel' : 'standard', mois, maintenant(), r.id);
    return { resultat: resultat(r.id) };
  }

  // Un post supprimé : s'il n'était pas encore validé, il ne compte plus. Validé, il reste dans le classement.
  // L'auteur ne veut pas détailler son résultat : la réponse de Floh disparaît, pas de relance, rien n'est compté.
  function decliner(id, auteurId) {
    const r = resultat(id);
    if (!r || r.statut === 'supprime' || r.statut === 'decline') return { erreur: "Ce résultat n'existe plus." };
    if (r.auteur_id !== String(auteurId)) return { erreur: 'Seul l\'auteur du résultat peut faire ça.' };
    if (r.statut !== 'incomplet') return { erreur: 'Ce résultat est déjà rempli.' };
    db.prepare("UPDATE resultats SET statut = 'decline' WHERE id = ?").run(r.id);
    return { resultat: resultat(r.id) };
  }

  function supprimerMessage(messageId) {
    const r = parMessage(messageId);
    if (!r || ['approuve', 'refuse', 'supprime'].includes(r.statut)) return null;
    db.prepare("UPDATE resultats SET statut = 'supprime' WHERE id = ?").run(r.id);
    return resultat(r.id);
  }

  // Les gros wins publiés dès la validation ; la mention de 18 h les annonce ensuite.
  const noterWin = (id, winId, salonId) => db.prepare('UPDATE resultats SET win_id = ?, win_salon = ?, annonce = 0 WHERE id = ?').run(winId ? String(winId) : null, salonId ? String(salonId) : null, Number(id));
  const salonsAAnnoncer = () => db.prepare('SELECT DISTINCT win_salon FROM resultats WHERE win_id IS NOT NULL AND annonce = 0').all().map((x) => x.win_salon);
  const marquerAnnonces = () => db.prepare('UPDATE resultats SET annonce = 1 WHERE win_id IS NOT NULL AND annonce = 0').run();

  // Les totaux et records d'un membre, recalculés à partir de ses résultats validés.
  //  total_dollars : la somme de ses revenus mensuels (le dernier validé de chaque mois) ; record_mois : son meilleur mois.
  //  record_vues, record_abonnes : sa meilleure vidéo (résultats standard). Renvoie son club avant et après.
  function recalculer(auteurId, pseudo) {
    const id = String(auteurId);
    let m = membre(id);
    const avant = clubDe(m?.total_dollars || 0);
    const t = db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN type = 'standard' THEN vues END), 0) AS v, COALESCE(SUM(CASE WHEN type = 'standard' THEN abonnes END), 0) AS a,
      COALESCE(MAX(CASE WHEN type = 'standard' THEN vues END), 0) AS rv, COALESCE(MAX(CASE WHEN type = 'standard' THEN abonnes END), 0) AS ra, MAX(pseudo) AS p
      FROM resultats WHERE auteur_id = ? AND statut = 'approuve' AND test = 0`).get(id);
    const parMois = new Map();
    for (const r of db.prepare("SELECT mois, dollars FROM resultats WHERE auteur_id = ? AND statut = 'approuve' AND test = 0 AND type = 'mensuel' AND mois IS NOT NULL ORDER BY decide_le, id").all(id)) parMois.set(r.mois, r.dollars || 0);
    let total = 0; let record = 0; let recordDe = null;
    for (const [mois, d] of parMois) { total += d; if (d > record) { record = d; recordDe = mois; } }
    if (!m) {
      db.prepare('INSERT INTO membres (id, pseudo) VALUES (?, ?)').run(id, pseudo || t.p || 'Membre');
      m = membre(id);
    }
    db.prepare('UPDATE membres SET total_dollars = ?, total_vues = ?, total_abonnes = ?, record_vues = ?, record_abonnes = ?, record_mois = ?, record_mois_de = ?, nb_resultats = ? WHERE id = ?')
      .run(total, t.v, t.a, t.rv, t.ra, record, recordDe, t.n, id);
    return { id, avant, apres: clubDe(total) };
  }
  // Une seule fois (passage aux revenus mensuels) : tous les membres recalculés. Renvoie les clubs qui changent.
  function recalculerTous() {
    if (reglage('revenus_mensuels')) return [];
    const ids = db.prepare('SELECT id FROM membres').all().map((x) => x.id);
    const changes = ids.map((id) => recalculer(id)).filter((c) => c.avant !== c.apres);
    regler('revenus_mensuels', String(maintenant()));
    return changes;
  }

  const aDecider = () => db.prepare("SELECT * FROM resultats WHERE statut = 'complet' AND test = 0 ORDER BY complete_le, id").all();
  // Ce qui attend : les résultats à valider, et les gros wins publiés qui attendent la mention de 18 h.
  function enAttente() {
    const wins = db.prepare('SELECT COUNT(*) AS n FROM resultats WHERE win_id IS NOT NULL AND annonce = 0').get().n;
    return { aDecider: aDecider().length, wins };
  }

  // Ta décision sur un résultat (modifiable à tout moment).
  // decision : 'approuve', 'refuse', ou 'complet' pour annuler ta décision.
  function decider(id, decision) {
    const r = resultat(id);
    if (!r || r.test) return { erreur: 'Résultat introuvable.' };
    if (!['approuve', 'refuse', 'complet'].includes(decision)) return { erreur: 'Décision inconnue.' };
    if (!['complet', 'approuve', 'refuse'].includes(r.statut)) return { erreur: 'Ce résultat n\'est pas prêt.' };
    db.prepare('UPDATE resultats SET statut = ?, decide_le = ? WHERE id = ?').run(decision, maintenant(), r.id);
    // Le classement compte les résultats validés tout de suite.
    const club = recalculer(r.auteur_id, r.pseudo);
    return { resultat: resultat(r.id), club };
  }

  // Tu mets 🚀 sur un post : monétisation activée, validée tout de suite (aucun chiffre, la capture sert de preuve).
  function monetiser(id) {
    const r = resultat(id);
    if (!r || r.test || r.statut === 'supprime') return { erreur: 'Résultat introuvable.' };
    if (r.type === 'monetisation' && r.statut === 'approuve') return { erreur: 'Déjà validé en monétisation.' };
    const t = maintenant();
    db.prepare("UPDATE resultats SET vues = 0, abonnes = 0, dollars = 0, type = 'monetisation', mois = NULL, statut = 'approuve', complete_le = COALESCE(complete_le, ?), decide_le = ? WHERE id = ?")
      .run(t, t, r.id);
    const club = recalculer(r.auteur_id, r.pseudo);
    return { resultat: resultat(r.id), club };
  }

  // Tu corriges les chiffres d'un membre avant d'approuver.
  function corriger(id, champs) {
    const r = resultat(id);
    if (!r || !['complet', 'approuve', 'refuse'].includes(r.statut)) return { erreur: 'Ce résultat ne peut plus être corrigé.' };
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

  // Tout remettre à zéro : résultats et totaux effacés (les réglages restent). Renvoie l'ancien contenu pour nettoyer Discord.
  function reinitialiser() {
    const resultats = db.prepare('SELECT * FROM resultats').all();
    const membres = db.prepare('SELECT * FROM membres').all();
    db.exec('DELETE FROM resultats; DELETE FROM membres;');
    return { resultats, membres };
  }

  // Les résultats validés (hors test) : la synchro complète avec le site.
  const approuves = () => db.prepare("SELECT * FROM resultats WHERE statut = 'approuve' AND test = 0 ORDER BY id").all();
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

  // 18 h : une fois par jour, vrai s'il y a des gros wins publiés depuis la dernière mention.
  function doitAnnoncer() {
    const { jour, minutes } = heureLocale(maintenant(), fuseau);
    if (minutes < minutesMaj || reglage('derniere_maj') === jour) return false;
    regler('derniere_maj', jour);
    return salonsAAnnoncer().length > 0;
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

  const concours = creerConcours(db, maintenant);

  return {
    concours, db, reglage, regler, resultat, parMessage, nouveauResultat, prerempli, completer, decliner, monetiser, supprimerMessage,
    aDecider, enAttente, decider, corriger, recalculer, recalculerTous, membresClasses, approuves, membre, reinitialiser, doitRappeler, doitAnnoncer, aRelancer, noterReponse, noterNotif, majNiveau, noterWin, salonsAAnnoncer, marquerAnnonces,
  };
}

module.exports = { creerFloh, ouvrirBase, heureLocale };
