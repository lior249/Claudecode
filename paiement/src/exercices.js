'use strict';

// Formation corrigée par l'IA (docs : PLAN_PLATEFORME.md).
//  - 4 modules : Lazy Mode → (OVERMAXX Mode et Lance-toi) → Coaching. Lazy Mode ouvre les deux suivants ; Lance-toi fini ouvre le Coaching.
//    OVERMAXX Mode est facultatif.
//  - Un module contient des tests (avec leur leçon) ; chaque test contient ses exercices (3 pour le Lazy Mode), à faire dans l'ordre.
//  - L'élève envoie ses fichiers, le site les fait noter par Gemini (sur 10) : moins de 6 = à refaire, 6 ou plus = validé.
//    Lazy Mode : 6/10 partout = niveau L1, 8/10 partout = niveau L2.
//  - 3 corrections par exercice, par élève et par jour (les erreurs de l'IA ne comptent pas).
//  - Lazy Mode : 5 jours pour le finir (moins de 3 jours = trophée rapide).
//  - Un module fini ne se modifie plus ; 10 jours après, ses fichiers et les textes des corrections sont effacés (les notes restent).
const { lireNote } = require('./gemini');

const SEUIL = 6; const SEUIL_L2 = 8; const PAR_JOUR = 3;
const DELAI_LAZY_JOURS = 5; const RAPIDE_JOURS = 3; const PURGE_JOURS = 10;
const JOUR = 864e5;
const MODULES = {
  lazy: { titre: 'Lazy Mode', badge: 'bronze', texte: 'Les bases : refais les exercices des leçons, corrigés en 2 minutes.' },
  overmaxx: { titre: 'OVERMAXX Mode', badge: 'elite', texte: 'Facultatif : scripting, montage et analyse, pour aller plus loin.' },
  lancement: { titre: 'Lance-toi mon ami', badge: 'argent', texte: 'Ton compte : création, chauffe, puis partage avec ton coach.' },
  coaching: { titre: 'Coaching', texte: 'Ton coaching d\'entrée, puis tes séances avec ton coach.' },
};
const ZONES = MODULES;
// Les tests : [code, module, ordre, titre, description, nombre d'exercices, type de fichiers, titre d'un exercice].
const TESTS = [
  ['lazy-t1', 'lazy', 1, 'Test 1 · Repost amélioré', 'Une vidéo libre de droits, avec ta voix off et un montage minimal, comme dans la leçon.', 3, 'video', 'Vidéo'],
  ['lazy-t2', 'lazy', 2, 'Test 2 · Commentaire', 'Un script dont chaque phrase est illustrée : changements de plan, et cohérence entre ce qui est dit et ce qui est montré.', 3, 'video', 'Vidéo'],
  ['lazy-t3', 'lazy', 3, 'Test 3 · Niche repost amélioré', 'Trouve une niche de repost amélioré avec la méthode de la leçon : les captures de ta recherche et la niche trouvée.', 3, 'captures', 'Niche'],
  ['lazy-t4', 'lazy', 4, 'Test 4 · Niche commentaire', 'Trouve une niche de commentaire avec la méthode de la leçon : les captures de ta recherche et la niche trouvée.', 3, 'captures', 'Niche'],
  ['lazy-t5', 'lazy', 5, 'Test 5 · Carrousels 10K', 'Un carrousel de 3 à 5 images pour la monétisation 10K, du type demandé.', 3, 'captures', 'Carrousel'],
  ['lazy-t6', 'lazy', 6, 'Test 6 · Vidéos 10K', 'Une vidéo complète pour la monétisation 10K, avec un appel à l\'action visuel et sonore.', 3, 'video', 'Vidéo'],
  ['lancement-compte', 'lancement', 1, 'Créer son compte', 'Crée ton compte TikTok comme dans la leçon : une capture par étape de la création.', 1, 'captures', 'Création du compte'],
  ['lancement-chauffe', 'lancement', 2, 'Chauffer son compte', 'Chauffe ton compte comme dans la leçon : les captures de ta chauffe.', 1, 'captures', 'Chauffe du compte'],
];
const CONSIGNE = 'Les critères de validation arrivent bientôt.';

function creerExercices({ db, correcteur = null, maintenant = () => new Date() }) {
  db.exec(`CREATE TABLE IF NOT EXISTS exercices (code TEXT PRIMARY KEY, zone TEXT NOT NULL, ordre INTEGER NOT NULL, titre TEXT NOT NULL,
    consigne TEXT, type TEXT NOT NULL DEFAULT 'video', prompt TEXT, lecon TEXT, maj_le TEXT);
  CREATE TABLE IF NOT EXISTS tests_formation (code TEXT PRIMARY KEY, zone TEXT NOT NULL, ordre INTEGER NOT NULL, titre TEXT NOT NULL, description TEXT, lecon TEXT, maj_le TEXT);
  CREATE TABLE IF NOT EXISTS corrections (id INTEGER PRIMARY KEY AUTOINCREMENT, discord_id TEXT NOT NULL, code TEXT NOT NULL, fichiers TEXT NOT NULL,
    statut TEXT NOT NULL, note REAL, texte TEXT, erreur TEXT, force TEXT, cree_le TEXT NOT NULL, fini_le TEXT);
  CREATE INDEX IF NOT EXISTS corrections_membre ON corrections(discord_id, code);
  CREATE TABLE IF NOT EXISTS fichiers_exercices (nom TEXT PRIMARY KEY, discord_id TEXT NOT NULL, type TEXT NOT NULL, cree_le TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS formation_membres (discord_id TEXT PRIMARY KEY, debut_le TEXT NOT NULL, lazy_fini_le TEXT, lancement_fini_le TEXT, overmaxx_fini_le TEXT,
    lazy_purge_le TEXT, lancement_purge_le TEXT, overmaxx_purge_le TEXT);`);
  if (!db.prepare('PRAGMA table_info(exercices)').all().some((c) => c.name === 'groupe')) db.exec('ALTER TABLE exercices ADD COLUMN groupe TEXT');
  if (!db.prepare('PRAGMA table_info(formation_membres)').all().some((c) => c.name === 'acquis')) db.exec('ALTER TABLE formation_membres ADD COLUMN acquis TEXT');
  // Les premiers exercices (sans test) sont remplacés par les tests.
  db.exec('DELETE FROM exercices WHERE groupe IS NULL');
  const ajoutTest = db.prepare('INSERT OR IGNORE INTO tests_formation (code, zone, ordre, titre, description) VALUES (?, ?, ?, ?, ?)');
  const ajoutEx = db.prepare('INSERT OR IGNORE INTO exercices (code, zone, ordre, titre, consigne, type, groupe) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const [code, zone, ordre, titre, desc, n, type, nomEx] of TESTS) {
    ajoutTest.run(code, zone, ordre, titre, desc);
    for (let i = 1; i <= n; i += 1) ajoutEx.run(n > 1 ? `${code}-${i}` : code, zone, ordre * 10 + i, n > 1 ? `${nomEx} ${i}` : nomEx, CONSIGNE, type, code);
  }
  const iso = () => maintenant().toISOString();
  const q = {
    un: db.prepare('SELECT * FROM exercices WHERE code = ?'),
    zone: db.prepare('SELECT * FROM exercices WHERE zone = ? ORDER BY ordre'),
    tous: db.prepare('SELECT * FROM exercices ORDER BY zone, ordre'),
    test: db.prepare('SELECT * FROM tests_formation WHERE code = ?'),
    tests: db.prepare('SELECT * FROM tests_formation WHERE zone = ? ORDER BY ordre'),
    correction: db.prepare('SELECT * FROM corrections WHERE id = ?'),
    deMembre: db.prepare('SELECT * FROM corrections WHERE discord_id = ? ORDER BY id DESC'),
    deCode: db.prepare('SELECT * FROM corrections WHERE discord_id = ? AND code = ? ORDER BY id DESC'),
    creer: db.prepare("INSERT INTO corrections (discord_id, code, fichiers, statut, cree_le) VALUES (?, ?, ?, 'en_cours', ?)"),
    fin: db.prepare('UPDATE corrections SET statut = ?, note = ?, texte = ?, erreur = ?, fini_le = ? WHERE id = ?'),
    fichier: db.prepare('SELECT * FROM fichiers_exercices WHERE nom = ?'),
    noterFichier: db.prepare('INSERT OR IGNORE INTO fichiers_exercices (nom, discord_id, type, cree_le) VALUES (?, ?, ?, ?)'),
    membre: db.prepare('SELECT * FROM formation_membres WHERE discord_id = ?'),
    demarrer: db.prepare('INSERT OR IGNORE INTO formation_membres (discord_id, debut_le) VALUES (?, ?)'),
  };
  const lire = (c) => (c ? { ...c, fichiers: JSON.parse(c.fichiers || '[]') } : null);
  const ZONES_EX = ['lazy', 'lancement', 'overmaxx'];

  const api = {
    SEUIL, SEUIL_L2, PAR_JOUR, ZONES, MODULES,
    actif: () => Boolean(correcteur && correcteur.actif),
    un(code) { return q.un.get(String(code)) || null; },
    zone(zone) { return q.zone.all(zone); },
    tous() { return q.tous.all(); },
    test(code) { return q.test.get(String(code)) || null; },
    tests(zone) { return q.tests.all(zone); },
    // Le coach : critères (consigne), prompt de validation ; et pour un test : sa description et le lien de sa leçon.
    definir(code, { prompt, consigne, titre } = {}) {
      const e = api.un(code); if (!e) return { erreur: 'Exercice introuvable.' };
      const t = (v, n) => String(v || '').trim().slice(0, n) || null;
      if (prompt !== undefined) db.prepare('UPDATE exercices SET prompt = ? WHERE code = ?').run(t(prompt, 30000), e.code);
      if (consigne !== undefined) db.prepare('UPDATE exercices SET consigne = ? WHERE code = ?').run(t(consigne, 4000), e.code);
      if (titre !== undefined && t(titre, 80)) db.prepare('UPDATE exercices SET titre = ? WHERE code = ?').run(t(titre, 80), e.code);
      db.prepare('UPDATE exercices SET maj_le = ? WHERE code = ?').run(iso(), e.code);
      return { exercice: api.un(code) };
    },
    definirTest(code, { description, lecon } = {}) {
      const g = api.test(code); if (!g) return { erreur: 'Test introuvable.' };
      const l = String(lecon || '').trim();
      if (l && !/^https:\/\//.test(l)) return { erreur: 'Le lien de la leçon doit commencer par https://' };
      db.prepare('UPDATE tests_formation SET description = COALESCE(?, description), lecon = ?, maj_le = ? WHERE code = ?')
        .run(description === undefined ? null : String(description).trim().slice(0, 1000) || null, l.slice(0, 500) || null, iso(), g.code);
      return { test: api.test(code) };
    },
    noterFichier(nom, discordId, type) { q.noterFichier.run(nom, discordId, type, iso()); },
    fichier(nom) { return q.fichier.get(String(nom)) || null; },
    correction(id) { return lire(q.correction.get(Number(id))); },
    corrections(discordId, code) { return (code ? q.deCode.all(discordId, code) : q.deMembre.all(discordId)).map(lire); },
    // Meilleure note et état d'un exercice pour un élève.
    etat(discordId, code) {
      const cs = q.deCode.all(discordId, code).map(lire);
      const notees = cs.filter((c) => c.note !== null && c.note !== undefined);
      const meilleure = notees.length ? Math.max(...notees.map((c) => c.note)) : null;
      // Une décision du coach compte jusqu'à une nouvelle note validante (après elle).
      const force = cs.find((c) => c.force);
      const reussieApres = notees.some((c) => c.note >= SEUIL && (!force || c.id > force.id));
      const jour = iso().slice(0, 10);
      return {
        meilleure, force: force ? force.force : null, valide: force ? (force.force === 'valide' || reussieApres) : meilleure !== null && meilleure >= SEUIL,
        enCours: cs.find((c) => c.statut === 'en_cours') || null, derniere: cs[0] || null, essais: cs.length,
        restants: Math.max(0, PAR_JOUR - cs.filter((c) => c.cree_le.slice(0, 10) === jour && c.statut !== 'erreur').length),
      };
    },
    // Les exercices d'un module pour un élève : état, et verrou (dans l'ordre : un exercice ouvre le suivant).
    parcoursZone(discordId, zone) {
      let ouvert = api.moduleOuvert(discordId, zone);
      const acquis = api.estAcquis(discordId, zone);
      return api.zone(zone).map((e) => {
        const st = api.etat(discordId, e.code);
        if (acquis) st.valide = true;
        const x = { ...e, ...st, ouvert };
        if (!st.valide) ouvert = false;
        return x;
      });
    },
    // Le module par tests : [{ test, exercices: [...] }].
    parTests(discordId, zone) {
      const ex = api.parcoursZone(discordId, zone);
      return api.tests(zone).map((t) => ({ ...t, exercices: ex.filter((e) => e.groupe === t.code) }));
    },
    zoneFinie(discordId, zone) { const l = api.zone(zone); return l.length > 0 && l.every((e) => api.etat(discordId, e.code).valide); },
    moduleOuvert(discordId, zone) {
      if (zone === 'lazy') return true;
      const m = q.membre.get(discordId) || {};
      if (zone === 'overmaxx' || zone === 'lancement') return Boolean(m.lazy_fini_le);
      if (zone === 'coaching') return Boolean(m.lancement_fini_le);
      return false;
    },
    // Modules donnés par le coach (l'élève est passé à une étape plus loin) : comptés comme faits, sans rien redemander.
    estAcquis(discordId, zone) { return String((q.membre.get(discordId) || {}).acquis || '').split(',').includes(zone); },
    acquerir(discordId, zones = []) {
      const m = api.demarrer(discordId);
      const deja = String(m.acquis || '').split(',').filter(Boolean);
      const nouveaux = zones.filter((z) => ZONES_EX.includes(z) && !m[`${z}_fini_le`]);
      if (!nouveaux.length) return [];
      for (const z of nouveaux) db.prepare(`UPDATE formation_membres SET ${z}_fini_le = ? WHERE discord_id = ?`).run(iso(), discordId);
      db.prepare('UPDATE formation_membres SET acquis = ? WHERE discord_id = ?').run([...new Set([...deja, ...nouveaux])].join(','), discordId);
      return nouveaux;
    },
    // Le premier passage sur la formation lance le délai du Lazy Mode.
    demarrer(discordId) { q.demarrer.run(discordId, iso()); return q.membre.get(discordId); },
    membre(discordId) { return q.membre.get(discordId) || null; },
    // Note la date de fin des modules qui viennent d'être finis ; renvoie leurs codes.
    noterFins(discordId) {
      const m = api.demarrer(discordId);
      const nouveaux = [];
      for (const z of ZONES_EX) {
        if (!m[`${z}_fini_le`] && api.moduleOuvert(discordId, z) && api.zoneFinie(discordId, z)) {
          db.prepare(`UPDATE formation_membres SET ${z}_fini_le = ? WHERE discord_id = ?`).run(iso(), discordId);
          nouveaux.push(z);
        }
      }
      return nouveaux;
    },
    // Les 4 cartes : ouverte, finie, avancement ; le Lazy Mode a son délai (5 jours) et son trophée rapide (moins de 3 jours).
    modules(discordId) {
      const m = q.membre.get(discordId) || {};
      return Object.entries(MODULES).map(([code, d]) => {
        const ex = code === 'coaching' ? [] : api.zone(code);
        const acquis = code !== 'coaching' && api.estAcquis(discordId, code);
        const faits = acquis ? ex.length : ex.filter((e) => api.etat(discordId, e.code).valide).length;
        const x = { code, ...d, acquis, ouvert: api.moduleOuvert(discordId, code), total: ex.length, faits, finiLe: m[`${code}_fini_le`] || null };
        if (code === 'lazy' && m.debut_le) {
          x.echeance = new Date(Date.parse(m.debut_le) + DELAI_LAZY_JOURS * JOUR).toISOString();
          if (x.finiLe && !acquis) { x.duree = Date.parse(x.finiLe) - Date.parse(m.debut_le); x.rapide = x.duree < RAPIDE_JOURS * JOUR; }
        }
        return x;
      });
    },
    // Niveau d'après le Lazy Mode : 8/10 partout = L2, 6/10 partout = L1 (null tant que tout n'est pas validé).
    niveau(discordId) {
      const notes = api.zone('lazy').map((e) => { const s = api.etat(discordId, e.code); return s.valide ? (s.meilleure ?? SEUIL) : null; });
      if (!notes.length || notes.some((n) => n === null)) return null;
      return notes.every((n) => n >= SEUIL_L2) ? 'L2' : 'L1';
    },
    // L'élève envoie ses fichiers : vérifications, puis la correction (lancée à part : lancer(id)).
    soumettre(discordId, code, noms = []) {
      const e = api.un(code);
      if (!e) return { erreur: 'Exercice introuvable.' };
      if (!api.moduleOuvert(discordId, e.zone)) return { erreur: 'Ce module n\'est pas encore ouvert.' };
      if ((q.membre.get(discordId) || {})[`${e.zone}_fini_le`]) return { erreur: 'Ce module est terminé : il ne se modifie plus.' };
      if (!e.prompt) return { erreur: 'Cet exercice n\'est pas encore ouvert : ton coach prépare sa correction.' };
      if (!api.actif()) return { erreur: 'La correction automatique n\'est pas encore activée. Réessaie plus tard.' };
      const z = api.parcoursZone(discordId, e.zone).find((x) => x.code === e.code);
      if (!z.ouvert) return { erreur: 'Valide d\'abord l\'exercice précédent.' };
      if (z.enCours) return { erreur: 'Une correction est déjà en cours pour cet exercice.' };
      if (z.restants <= 0) return { erreur: `Tu as utilisé tes ${PAR_JOUR} corrections du jour pour cet exercice : reviens demain.` };
      const fichiers = [...new Set([].concat(noms || []).map(String))].slice(0, 8).map((n) => api.fichier(n)).filter((x) => x && x.discord_id === discordId);
      if (!fichiers.length) return { erreur: 'Ajoute au moins un fichier (vidéo ou capture).' };
      api.demarrer(discordId);
      const r = q.creer.run(discordId, e.code, JSON.stringify(fichiers.map((x) => ({ nom: x.nom, type: x.type }))), iso());
      return { correction: api.correction(Number(r.lastInsertRowid)) };
    },
    // La correction par l'IA. cheminDe(nom) : le fichier sur le disque. Renvoie la correction finie.
    async lancer(id, cheminDe) {
      const c = api.correction(id);
      if (!c || c.statut !== 'en_cours') return c;
      const e = api.un(c.code);
      try {
        const { texte } = await correcteur.corriger({ prompt: e.prompt, fichiers: c.fichiers.map((x) => ({ chemin: cheminDe(x.nom), type: x.type })) });
        const note = lireNote(texte);
        q.fin.run(note === null ? 'incomplet' : note >= SEUIL ? 'valide' : 'a_refaire', note, String(texte).slice(0, 20000), null, iso(), c.id);
      } catch (err) {
        q.fin.run('erreur', null, null, String(err.message || err).slice(0, 500), iso(), c.id);
      }
      return api.correction(id);
    },
    // Le coach reprend la main sur une correction : « valide » (valider quand même) ou « refuse ».
    forcer(id, decision) {
      if (!['valide', 'refuse'].includes(decision)) return { erreur: 'Décision inconnue.' };
      db.prepare('UPDATE corrections SET force = ? WHERE id = ?').run(decision, Number(id));
      return { correction: api.correction(id) };
    },
    // 10 jours après la fin d'un module : ses fichiers et les textes des corrections sont effacés (notes et statuts restent).
    // supprimer(nom) : efface le fichier du disque. Renvoie le nombre de fichiers effacés.
    purger(supprimer = () => {}) {
      const limite = new Date(maintenant().getTime() - PURGE_JOURS * JOUR).toISOString();
      let n = 0;
      for (const z of ZONES_EX) {
        const membres = db.prepare(`SELECT discord_id FROM formation_membres WHERE ${z}_fini_le IS NOT NULL AND ${z}_fini_le < ? AND ${z}_purge_le IS NULL`).all(limite);
        for (const { discord_id: id } of membres) {
          const cs = db.prepare('SELECT c.* FROM corrections c JOIN exercices e ON e.code = c.code WHERE c.discord_id = ? AND e.zone = ?').all(id, z).map(lire);
          for (const c of cs) {
            for (const f of c.fichiers) { try { supprimer(f.nom); } catch { /* déjà effacé */ } db.prepare('DELETE FROM fichiers_exercices WHERE nom = ?').run(f.nom); n += 1; }
            db.prepare("UPDATE corrections SET fichiers = '[]', texte = NULL WHERE id = ?").run(c.id);
          }
          db.prepare(`UPDATE formation_membres SET ${z}_purge_le = ? WHERE discord_id = ?`).run(iso(), id);
        }
      }
      // Les fichiers envoyés mais jamais soumis à une correction (envoi abandonné) : effacés au bout de 2 jours.
      const vieux = new Date(maintenant().getTime() - 2 * JOUR).toISOString();
      for (const f of db.prepare('SELECT f.nom FROM fichiers_exercices f WHERE f.cree_le < ? AND NOT EXISTS (SELECT 1 FROM corrections c WHERE c.fichiers LIKE \'%"\' || f.nom || \'"%\')').all(vieux)) {
        try { supprimer(f.nom); } catch { /* déjà effacé */ }
        db.prepare('DELETE FROM fichiers_exercices WHERE nom = ?').run(f.nom); n += 1;
      }
      return n;
    },
  };
  return api;
}

module.exports = { creerExercices, SEUIL, SEUIL_L2, PAR_JOUR, ZONES, MODULES, DELAI_LAZY_JOURS, RAPIDE_JOURS, PURGE_JOURS };
