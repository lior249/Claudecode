'use strict';

// Le nouveau parcours de l'accompagnement (NOUVEAU_SITE.md, partie 4) :
//   1. réserver le coaching de démarrage (2 h), entre 4 et 8 jours après le jour de la réservation ;
//   2. les 7 tests, 2 parties chacun (le texte rendu par Gemini + une vidéo ou des photos), sans validation ;
//   3. confirmer le coaching : la capture de la fin de la formation + le mot-clé BANANA13 ;
//   4. le jour du coaching arrive sans confirmation : coaching annulé, réservation bloquée jusqu'à ce que le coach autorise ;
//   5. le coach valide le coaching de démarrage : maintenance ouverte (étape 4) et 2e gros coaching à réserver ;
//   6. le coach valide le 2e gros coaching : maintenance seulement.
// Les élèves déjà là au lancement passent directement en maintenance (étape 4), sans tests ni gros coaching.
// Heures en GMT, comme le reste du coaching.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { enregistrerFlux } = require('./parcours');

const BLOCS = {
  a: { debut: '14:00', fin: '16:00', libelle: '14 h – 16 h' },
  b: { debut: '16:30', fin: '18:30', libelle: '16 h 30 – 18 h 30' },
};
const NB_TESTS = 7;
const PARTIES = 2;
const MOT_CLE = 'BANANA13';
const DELAI_MIN = 4;
const DELAI_MAX = 8;
const JOUR = 864e5;
// Titres des tests (à remplacer par les vrais noms).
const TESTS = Array.from({ length: NB_TESTS }, (_, i) => ({ n: i + 1, titre: `Test ${i + 1}` }));
const TYPES = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/3gpp': '3gp', 'video/x-m4v': 'm4v',
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

const dateISO = (d) => d.toISOString().slice(0, 10);
const plusJours = (date, n) => dateISO(new Date(Date.parse(`${date}T00:00:00Z`) + n * JOUR));
const debutDe = (date, bloc) => new Date(`${date}T${BLOCS[bloc].debut}:00.000Z`);
const finDe = (date, bloc) => new Date(`${date}T${BLOCS[bloc].fin}:00.000Z`);

function creerDemarrage({ db, config, parcours, maintenant = () => new Date() }) {
  db.exec(`CREATE TABLE IF NOT EXISTS demarrage (
    discord_id TEXT PRIMARY KEY, cree_le TEXT NOT NULL,
    gros1_date TEXT, gros1_bloc TEXT, gros1_reserve_le TEXT,
    banana_le TEXT, banana_capture TEXT,
    annule_le TEXT, annule_date TEXT, demande_le TEXT, demande_texte TEXT, autorise_le TEXT,
    valide1_le TEXT, gros2_date TEXT, gros2_bloc TEXT, gros2_reserve_le TEXT, valide2_le TEXT);
  CREATE TABLE IF NOT EXISTS tests_demarrage (discord_id TEXT NOT NULL, test INTEGER NOT NULL, partie INTEGER NOT NULL,
    texte TEXT NOT NULL, fichiers TEXT NOT NULL, envoye_le TEXT NOT NULL, PRIMARY KEY (discord_id, test, partie));
  CREATE TABLE IF NOT EXISTS fichiers_demarrage (nom TEXT PRIMARY KEY, discord_id TEXT NOT NULL, type TEXT NOT NULL, taille INTEGER, cree_le TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS dispos_gros (date TEXT NOT NULL, bloc TEXT NOT NULL, PRIMARY KEY (date, bloc));
  CREATE TABLE IF NOT EXISTS reglages_ovm (cle TEXT PRIMARY KEY, valeur TEXT);`);
  // Kanban du coach : le jour réservé la première fois, les absences, l'élève prévenu, le compte rendu du coaching 1.
  const colonnes = new Set(db.prepare('PRAGMA table_info(demarrage)').all().map((c) => c.name));
  for (const c of ['gros1_initiale', 'absent1_le', 'absent2_le', 'annule2_date', 'prevenu_le', 'compte_rendu1', 'compte_rendu1_le']) {
    if (!colonnes.has(c)) db.exec(`ALTER TABLE demarrage ADD COLUMN ${c} TEXT`);
  }

  const dossier = config.fichierBase === ':memory:'
    ? path.join(require('os').tmpdir(), 'overmaxx-demarrage')
    : path.join(path.dirname(path.resolve(config.fichierBase)), 'parcours', 'demarrage');
  const tailleMax = Number(config.videoParcoursMo || 150) * 1024 * 1024;
  const iso = () => maintenant().toISOString();
  const q = {
    get: db.prepare('SELECT * FROM demarrage WHERE discord_id = ?'),
    tous: db.prepare('SELECT * FROM demarrage'),
    creer: db.prepare('INSERT OR IGNORE INTO demarrage (discord_id, cree_le) VALUES (?, ?)'),
    reglage: db.prepare('SELECT valeur FROM reglages_ovm WHERE cle = ?'),
    regler: db.prepare('INSERT INTO reglages_ovm (cle, valeur) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur'),
    tests: db.prepare('SELECT * FROM tests_demarrage WHERE discord_id = ? ORDER BY test, partie'),
    test: db.prepare('INSERT INTO tests_demarrage (discord_id, test, partie, texte, fichiers, envoye_le) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(discord_id, test, partie) DO UPDATE SET texte = excluded.texte, fichiers = excluded.fichiers, envoye_le = excluded.envoye_le'),
    fichier: db.prepare('SELECT * FROM fichiers_demarrage WHERE nom = ?'),
    nouveauFichier: db.prepare('INSERT INTO fichiers_demarrage (nom, discord_id, type, taille, cree_le) VALUES (?, ?, ?, ?, ?)'),
    dispos: db.prepare('SELECT * FROM dispos_gros WHERE date BETWEEN ? AND ?'),
    dispo: db.prepare('SELECT 1 FROM dispos_gros WHERE date = ? AND bloc = ?'),
    ajouterDispo: db.prepare('INSERT OR IGNORE INTO dispos_gros (date, bloc) VALUES (?, ?)'),
    retirerDispo: db.prepare('DELETE FROM dispos_gros WHERE date = ? AND bloc = ?'),
    pris: db.prepare('SELECT discord_id FROM demarrage WHERE (gros1_date = ? AND gros1_bloc = ? AND valide1_le IS NULL) OR (gros2_date = ? AND gros2_bloc = ?)'),
  };
  const maj = (id, champs) => {
    const cles = Object.keys(champs);
    db.prepare(`UPDATE demarrage SET ${cles.map((c) => `${c} = ?`).join(', ')} WHERE discord_id = ?`).run(...cles.map((c) => champs[c]), id);
  };

  // Au premier démarrage : la date du lancement est retenue et tous les élèves déjà là passent en maintenance (étape 4).
  function lancer() {
    if (!config.parcoursOvm) return null;
    const deja = q.reglage.get('depuis');
    if (deja) return deja.valeur;
    const depuis = iso();
    q.regler.run('depuis', depuis);
    for (const p of parcours.tous()) if (p.etape < 4) parcours.changerEtape(p.discord_id, 4);
    return depuis;
  }
  const depuis = lancer();
  // Passage à la maintenance (séances de 10 minutes, 21 h – 23 h) : les anciens créneaux fixes et les séances à venir
  // qui ne tombent plus sur un créneau sont retirés, une seule fois. Chacun réserve ensuite sur la nouvelle grille.
  if (config.coaching && config.coaching.maintenance && !q.reglage.get('maintenance')) {
    const heures = config.coaching.creneaux;
    db.exec('DELETE FROM reservations');
    const aujourdhui = dateISO(maintenant());
    for (const x of db.prepare("SELECT id, heure FROM seances_ponctuelles WHERE date >= ? AND type != 'entree'").all(aujourdhui)) {
      if (!heures.includes(x.heure)) db.prepare('DELETE FROM seances_ponctuelles WHERE id = ?').run(x.id);
    }
    q.regler.run('maintenance', iso());
  }

  // Un parcours vient d'être créé : nouvel élève (payé après le lancement) → nouveau parcours ; ancien → maintenance.
  function accueillir(p) {
    if (!depuis || !p || q.get.get(p.discord_id)) return;
    if (p.etape >= 4) return;
    if (p.entree_le && p.entree_le < depuis) { parcours.changerEtape(p.discord_id, 4); return; }
    q.creer.run(p.discord_id, iso());
  }

  // Le jour du coaching de démarrage est arrivé sans BANANA13 : coaching annulé, réservation bloquée.
  function echeance(d) {
    if (!d || !d.gros1_date || d.banana_le || d.valide1_le) return d;
    if (maintenant() < new Date(`${d.gros1_date}T00:00:00.000Z`)) return d;
    maj(d.discord_id, { annule_le: iso(), annule_date: d.gros1_date, gros1_date: null, gros1_bloc: null, gros1_reserve_le: null, autorise_le: null });
    return q.get.get(d.discord_id);
  }

  const nbEnvois = (id) => q.tests.all(id).length;
  // La phase de l'élève (null : ancien parcours ou pas d'accompagnement).
  function phase(d) {
    if (!d) return null;
    if (d.valide2_le) return 'maintenance';
    if (d.valide1_le) return d.absent2_le ? 'delai2' : d.gros2_date ? 'gros2' : 'reserver2';
    if (d.annule_le && !d.autorise_le) return 'delai';
    if (!d.gros1_date) return 'reserver1';
    return d.banana_le ? 'pret' : 'tests';
  }

  function etat(id) {
    const d = echeance(q.get.get(String(id)));
    if (!d) return null;
    const envois = q.tests.all(d.discord_id);
    const ph = phase(d);
    const prochain = ph === 'tests' || ph === 'pret' ? { date: d.gros1_date, bloc: d.gros1_bloc, numero: 1 }
      : ph === 'gros2' ? { date: d.gros2_date, bloc: d.gros2_bloc, numero: 2 } : null;
    if (prochain) { prochain.aujourdhui = dateISO(maintenant()); prochain.debut = debutDe(prochain.date, prochain.bloc).toISOString(); prochain.fin = finDe(prochain.date, prochain.bloc).toISOString(); }
    return { ...d, phase: ph, envois, nbEnvois: envois.length, total: NB_TESTS * PARTIES, prochain };
  }

  // Les jours réservables (J+4 à J+8) avec leurs deux blocs : libre, pris, ou pas de disponibilité du coach.
  // Les coachings non confirmés dont le jour est arrivé sont annulés avant de lire les créneaux pris.
  const echeances = () => { for (const d of q.tous.all()) echeance(d); };
  function grille(id) {
    echeances();
    const aujourdhui = dateISO(maintenant());
    const jours = [];
    for (let k = DELAI_MIN; k <= DELAI_MAX; k += 1) {
      const date = plusJours(aujourdhui, k);
      jours.push({ date, blocs: Object.keys(BLOCS).map((b) => {
        const pris = q.pris.get(date, b, date, b);
        return { bloc: b, ...BLOCS[b], libre: Boolean(q.dispo.get(date, b)) && !pris, moi: Boolean(pris && pris.discord_id === String(id)) };
      }) });
    }
    return jours;
  }

  function reserver(id, date, bloc) {
    const d = echeance(q.get.get(String(id)));
    const ph = phase(d);
    if (!['reserver1', 'reserver2'].includes(ph)) return { erreur: ph === 'delai' ? 'Le délai est passé : écris à ton coach pour replanifier.' : 'Tu as déjà ton coaching.' };
    if (!BLOCS[bloc] || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return { erreur: 'Créneau invalide.' };
    const aujourdhui = dateISO(maintenant());
    if (date < plusJours(aujourdhui, DELAI_MIN) || date > plusJours(aujourdhui, DELAI_MAX)) return { erreur: `Choisis un jour entre ${DELAI_MIN} et ${DELAI_MAX} jours à partir d'aujourd'hui.` };
    if (!q.dispo.get(date, bloc)) return { erreur: 'Ton coach n\'est pas disponible sur ce créneau.' };
    echeances();
    if (q.pris.get(date, bloc, date, bloc)) return { erreur: 'Ce créneau vient d\'être pris : choisis-en un autre.' };
    if (ph === 'reserver1') maj(id, { gros1_date: date, gros1_bloc: bloc, gros1_reserve_le: iso(), gros1_initiale: d.gros1_initiale || date });
    else maj(id, { gros2_date: date, gros2_bloc: bloc, gros2_reserve_le: iso() });
    return { etat: etat(id), numero: ph === 'reserver1' ? 1 : 2 };
  }

  // Un fichier de test (vidéo ou photo), enregistré tel quel.
  async function recevoirFichier(id, flux, { type, taille }) {
    const ext = TYPES[String(type || '').split(';')[0].trim()];
    if (!ext) return { erreur: 'Format non accepté : une vidéo (MP4, MOV, WEBM) ou une photo (JPG, PNG, WEBP).' };
    if (taille && taille > tailleMax) return { erreur: `Fichier trop lourd (maximum ${Math.round(tailleMax / 1048576)} Mo).` };
    const nom = `${crypto.randomBytes(12).toString('hex')}.${ext}`;
    const r = await enregistrerFlux(flux, path.join(dossier, nom), tailleMax);
    if (r.erreur) return { erreur: r.erreur };
    q.nouveauFichier.run(nom, String(id), String(type).split(';')[0].trim(), r.taille, iso());
    return { nom, video: String(type).startsWith('video/') };
  }

  function envoyerTest(id, test, partie, { texte, fichiers }) {
    const d = echeance(q.get.get(String(id)));
    if (!['tests', 'pret'].includes(phase(d))) return { erreur: 'Réserve d\'abord ton coaching de démarrage.' };
    if (d.banana_le) return { erreur: 'Ton coaching est confirmé : les tests ne se modifient plus.' };
    const t = Number(test); const pa = Number(partie);
    if (!Number.isInteger(t) || t < 1 || t > NB_TESTS || ![1, 2].includes(pa)) return { erreur: 'Test inconnu.' };
    const mot = String(texte || '').trim().slice(0, 20000);
    if (mot.length < 10) return { erreur: 'Colle le texte complet rendu par Gemini.' };
    const noms = String(fichiers || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 12);
    if (!noms.length) return { erreur: 'Ajoute ta réalisation : une vidéo ou des photos.' };
    if (noms.some((n) => { const f = q.fichier.get(n); return !f || f.discord_id !== String(id); })) return { erreur: 'Fichier introuvable : renvoie-le.' };
    q.test.run(String(id), t, pa, mot, noms.join(','), iso());
    // Les 7 tests envoyés : le coaching est confirmé (plus de capture ni de mot-clé depuis que la formation n'est plus sur le site).
    if (nbEnvois(id) >= NB_TESTS * PARTIES && !d.banana_le) maj(id, { banana_le: iso() });
    return { etat: etat(id) };
  }

  function confirmer(id, { mot, capture }) {
    const d = echeance(q.get.get(String(id)));
    if (phase(d) !== 'tests') return { erreur: phase(d) === 'pret' ? 'Ton coaching est déjà confirmé.' : 'Rien à confirmer pour l\'instant.' };
    if (nbEnvois(id) < NB_TESTS * PARTIES) return { erreur: `Envoie d'abord les ${NB_TESTS * PARTIES} parties des tests.` };
    if (!capture) return { erreur: 'Ajoute la capture de la fin de la formation.' };
    if (String(mot || '') !== MOT_CLE) return { erreur: 'Ce n\'est pas le bon mot-clé. Écris-le exactement comme dans la formation (majuscules, sans espace).' };
    maj(id, { banana_le: iso(), banana_capture: capture });
    return { etat: etat(id) };
  }

  function demander(id, texte) {
    const d = echeance(q.get.get(String(id)));
    if (!['delai', 'delai2'].includes(phase(d))) return { erreur: 'Tu n\'as rien à demander pour l\'instant.' };
    if (d.demande_le) return { erreur: 'Ta demande est déjà envoyée : ton coach va te répondre.' };
    maj(id, { demande_le: iso(), demande_texte: String(texte || '').trim().slice(0, 2000) || null });
    return { etat: etat(id) };
  }

  function autoriser(id) {
    const d = q.get.get(String(id));
    const ph = phase(d);
    if (!['delai', 'delai2'].includes(ph)) return { erreur: 'Il n\'est pas bloqué.' };
    if (ph === 'delai2') maj(id, { absent2_le: null, demande_le: null, demande_texte: null, prevenu_le: null });
    else maj(id, { autorise_le: iso(), annule_le: null, demande_le: null, demande_texte: null, prevenu_le: null });
    return { etat: etat(id) };
  }

  // Le coach valide un gros coaching : le 1er ouvre la maintenance (étape 4) et le 2e gros coaching ; le 2e ne laisse que la maintenance.
  function valider(id, numero, { compteRendu } = {}) {
    const d = q.get.get(String(id));
    if (!d) return { erreur: 'Élève introuvable.' };
    if (Number(numero) === 1) {
      if (d.valide1_le) return { erreur: 'Déjà validé.' };
      if (!d.gros1_date) return { erreur: 'Aucun coaching de démarrage réservé.' };
      const cr = String(compteRendu || '').trim().slice(0, 5000);
      maj(id, { valide1_le: iso(), ...(cr ? { compte_rendu1: cr, compte_rendu1_le: iso() } : {}) });
      const p = parcours.get(id);
      if (p && p.etape < 4) parcours.changerEtape(id, 4);
    } else {
      if (!d.valide1_le || !d.gros2_date) return { erreur: 'Aucun 2e gros coaching réservé.' };
      if (d.valide2_le) return { erreur: 'Déjà validé.' };
      maj(id, { valide2_le: iso() });
    }
    return { etat: etat(id) };
  }

  // Le coach marque l'élève absent : le coaching passe « en retard » et l'élève ne peut plus réserver jusqu'à ce que le coach l'autorise.
  function absent(id, numero) {
    const d = q.get.get(String(id));
    if (!d) return { erreur: 'Élève introuvable.' };
    if (Number(numero) === 1) {
      if (d.valide1_le || !d.gros1_date) return { erreur: 'Aucun coaching 1 en attente.' };
      maj(id, { absent1_le: iso(), annule_le: iso(), annule_date: d.gros1_date, gros1_date: null, gros1_bloc: null, gros1_reserve_le: null, autorise_le: null, demande_le: null, demande_texte: null, prevenu_le: null });
    } else {
      if (!d.valide1_le || d.valide2_le || !d.gros2_date) return { erreur: 'Aucun coaching 2 en attente.' };
      maj(id, { absent2_le: iso(), annule2_date: d.gros2_date, gros2_date: null, gros2_bloc: null, gros2_reserve_le: null, demande_le: null, demande_texte: null, prevenu_le: null });
    }
    return { etat: etat(id) };
  }
  // Le coach a prévenu l'élève de son absence (message dans le chat).
  function prevenu(id) {
    const d = q.get.get(String(id));
    if (!['delai', 'delai2'].includes(phase(d))) return { erreur: 'Il n\'est pas en retard.' };
    maj(id, { prevenu_le: iso() });
    return { etat: etat(id) };
  }

  // Le coach : ses disponibilités pour les gros coachings, jour par jour.
  function basculerDispo(date, bloc) {
    if (!BLOCS[bloc] || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return { erreur: 'Créneau invalide.' };
    if (q.dispo.get(date, bloc)) q.retirerDispo.run(date, bloc); else q.ajouterDispo.run(date, bloc);
    return { ok: true, dispo: Boolean(q.dispo.get(date, bloc)) };
  }
  // Planning du coach sur n semaines à partir du lundi de cette semaine.
  function planning(semaines = 4) {
    echeances();
    const now = maintenant();
    const lundi = plusJours(dateISO(now), -((now.getUTCDay() + 6) % 7));
    const fin = plusJours(lundi, semaines * 7 - 1);
    const dispos = new Set(q.dispos.all(lundi, fin).map((x) => `${x.date}|${x.bloc}`));
    const reservations = new Map();
    for (const d of q.tous.all()) {
      if (d.gros1_date && !d.valide1_le) reservations.set(`${d.gros1_date}|${d.gros1_bloc}`, { id: d.discord_id, numero: 1, confirme: Boolean(d.banana_le) });
      if (d.gros1_date && d.valide1_le) reservations.set(`${d.gros1_date}|${d.gros1_bloc}`, { id: d.discord_id, numero: 1, fait: true });
      if (d.gros2_date) reservations.set(`${d.gros2_date}|${d.gros2_bloc}`, { id: d.discord_id, numero: 2, fait: Boolean(d.valide2_le) });
    }
    const jours = [];
    for (let k = 0; k < semaines * 7; k += 1) {
      const date = plusJours(lundi, k);
      jours.push({ date, passe: date < dateISO(now), blocs: Object.keys(BLOCS).map((b) => ({ bloc: b, ...BLOCS[b], dispo: dispos.has(`${date}|${b}`), reservation: reservations.get(`${date}|${b}`) || null })) });
    }
    return jours;
  }

  // Les gros coachings à valider : 30 minutes avant la fin du créneau (démarrage confirmé, ou 2e gros coaching).
  function aValider() {
    const limite = maintenant().getTime() + 30 * 60000;
    return eleves().filter((e) => ['pret', 'gros2'].includes(e.phase) && e.prochain && new Date(e.prochain.fin).getTime() <= limite);
  }

  // Tous les élèves du nouveau parcours, avec leur phase (pour le coach).
  const eleves = () => q.tous.all().map((d) => etat(d.discord_id)).filter(Boolean);

  // Ce que le membre doit faire maintenant (Mon parcours, rappels de Bob).
  function tache(id) {
    const e = etat(id);
    if (!e || ['maintenance', 'gros2', 'reserver2', 'delai2'].includes(e.phase)) return null;
    if (e.phase === 'reserver1') return { cle: 'demarrage-reserver', titre: 'Réserve ton coaching de démarrage', texte: '2 heures avec ton coach, entre 4 et 8 jours à partir d\'aujourd\'hui.', lien: '/parcours/gros-coaching', bouton: 'Choisir mon créneau' };
    if (e.phase === 'delai') return { cle: 'demarrage-delai', titre: 'Le délai de ton coaching est passé', texte: 'Écris à ton coach pour replanifier ton coaching de démarrage.', lien: '/parcours', bouton: 'Écrire à mon coach' };
    if (e.phase === 'pret') return { cle: 'demarrage-pret', titre: 'Ton coaching de démarrage est confirmé', texte: 'Ton coach est prévenu. Rendez-vous au coaching.', lien: '/parcours', bouton: 'Mon parcours' };
    if (e.nbEnvois < e.total) return { cle: 'demarrage-tests', titre: 'Fais tes 7 tests', texte: `${e.nbEnvois} partie${e.nbEnvois > 1 ? 's' : ''} envoyée${e.nbEnvois > 1 ? 's' : ''} sur ${e.total}, avant ton coaching.`, lien: '/parcours', bouton: 'Continuer les tests' };
    return { cle: 'demarrage-banana', titre: 'Confirme ton coaching', texte: 'La capture de la fin de la formation et le mot-clé.', lien: '/parcours/confirmer', bouton: 'Confirmer mon coaching' };
  }

  return {
    depuis, accueillir, aValider, etat, grille, reserver, recevoirFichier, envoyerTest, confirmer, demander, autoriser, valider, absent, prevenu, basculerDispo, planning, eleves, tache,
    fichier: (nom) => q.fichier.get(String(nom)) || null,
    cheminFichier: (nom) => (/^[a-f0-9]{24}\.[a-z0-9]{2,4}$/.test(String(nom)) ? path.join(dossier, String(nom)) : null),
  };
}

module.exports = { creerDemarrage, BLOCS, TESTS, NB_TESTS, PARTIES, MOT_CLE, DELAI_MIN, DELAI_MAX, debutDe, finDe };
