'use strict';

// Exercices de la formation, corrigés par l'IA (docs : PLAN_PLATEFORME.md).
//  - Chaque exercice a un prompt de validation (écrit par le coach à partir de sa réalisation) ; l'élève envoie ses fichiers
//    (vidéos et/ou captures), le site les fait noter par Gemini : note sur 10.
//  - Moins de 6/10 : à refaire ; 6/10 ou plus : validé. Lazy Mode : 6/10 partout = niveau L1, 8/10 partout = niveau L2.
//  - Dans une zone, les exercices se font dans l'ordre ; 3 corrections par exercice, par élève et par jour (les erreurs ne comptent pas).
//  - Le coach peut reprendre la main : valider quand même, ou refuser.
const { lireNote } = require('./gemini');

const SEUIL = 6; const SEUIL_L2 = 8; const PAR_JOUR = 3;
const ZONES = {
  lazy: { titre: 'Lazy Mode', badge: 'bronze' },
  lancement: { titre: 'Lance-toi mon ami', badge: 'argent' },
  overmaxx: { titre: 'OVERMAXX Mode', badge: 'elite' },
};
// Les exercices de départ (le coach complète prompt, consigne et leçon dans Gestion › Exercices).
const DEPART = [
  ['lazy-1', 'lazy', 1, 'Test 1 · Repost amélioré', 'Une vidéo libre de droits avec ta voix off et un montage minimal, comme dans la leçon.', 'video'],
  ['lazy-2', 'lazy', 2, 'Test 2 · Commentaire', 'Le script de la leçon, chaque phrase illustrée : changements de plan, cohérence entre ce qui est dit et ce qui est montré.', 'video'],
  ['lazy-3', 'lazy', 3, 'Test 3 · Trouver une niche', 'Refais la recherche de niche de la leçon : envoie les captures de chaque étape et la niche trouvée.', 'captures'],
  ['lazy-4', 'lazy', 4, 'Test 4 · Simuler une mise en ligne', 'Importe ta vidéo sur TikTok, écris une description qui lui correspond et enregistre-la en brouillon : une capture par étape.', 'captures'],
  ['lazy-5', 'lazy', 5, 'Test 5 · Contenu 10K : carrousels', 'Un exemplaire de chacun des 3 types de carrousels.', 'captures'],
  ['lazy-6', 'lazy', 6, 'Test 6 · Contenu 10K : vidéos', 'Les 3 types de vidéos de 5 à 10 secondes, et une vidéo plus longue avec un appel à l\'action visuel et sonore.', 'video'],
  ['lancement-compte', 'lancement', 1, 'Créer son compte', 'Crée ton compte TikTok comme dans la leçon : une capture par étape de la création.', 'captures'],
  ['lancement-chauffe', 'lancement', 2, 'Chauffer son compte', 'Chauffe ton compte comme dans la leçon : les captures de ta chauffe.', 'captures'],
];

function creerExercices({ db, correcteur = null, maintenant = () => new Date() }) {
  db.exec(`CREATE TABLE IF NOT EXISTS exercices (code TEXT PRIMARY KEY, zone TEXT NOT NULL, ordre INTEGER NOT NULL, titre TEXT NOT NULL,
    consigne TEXT, type TEXT NOT NULL DEFAULT 'video', prompt TEXT, lecon TEXT, maj_le TEXT);
  CREATE TABLE IF NOT EXISTS corrections (id INTEGER PRIMARY KEY AUTOINCREMENT, discord_id TEXT NOT NULL, code TEXT NOT NULL, fichiers TEXT NOT NULL,
    statut TEXT NOT NULL, note REAL, texte TEXT, erreur TEXT, force TEXT, cree_le TEXT NOT NULL, fini_le TEXT);
  CREATE INDEX IF NOT EXISTS corrections_membre ON corrections(discord_id, code);
  CREATE TABLE IF NOT EXISTS fichiers_exercices (nom TEXT PRIMARY KEY, discord_id TEXT NOT NULL, type TEXT NOT NULL, cree_le TEXT NOT NULL);`);
  const ajout = db.prepare('INSERT OR IGNORE INTO exercices (code, zone, ordre, titre, consigne, type) VALUES (?, ?, ?, ?, ?, ?)');
  for (const x of DEPART) ajout.run(...x);
  const iso = () => maintenant().toISOString();
  const q = {
    un: db.prepare('SELECT * FROM exercices WHERE code = ?'),
    zone: db.prepare('SELECT * FROM exercices WHERE zone = ? ORDER BY ordre'),
    tous: db.prepare('SELECT * FROM exercices ORDER BY zone, ordre'),
    correction: db.prepare('SELECT * FROM corrections WHERE id = ?'),
    deMembre: db.prepare('SELECT * FROM corrections WHERE discord_id = ? ORDER BY id DESC'),
    deCode: db.prepare('SELECT * FROM corrections WHERE discord_id = ? AND code = ? ORDER BY id DESC'),
    creer: db.prepare("INSERT INTO corrections (discord_id, code, fichiers, statut, cree_le) VALUES (?, ?, ?, 'en_cours', ?)"),
    fin: db.prepare('UPDATE corrections SET statut = ?, note = ?, texte = ?, erreur = ?, fini_le = ? WHERE id = ?'),
    fichier: db.prepare('SELECT * FROM fichiers_exercices WHERE nom = ?'),
    noterFichier: db.prepare('INSERT OR IGNORE INTO fichiers_exercices (nom, discord_id, type, cree_le) VALUES (?, ?, ?, ?)'),
  };
  const lire = (c) => (c ? { ...c, fichiers: JSON.parse(c.fichiers || '[]') } : null);

  const api = {
    SEUIL, SEUIL_L2, PAR_JOUR, ZONES,
    actif: () => Boolean(correcteur && correcteur.actif),
    un(code) { return q.un.get(String(code)) || null; },
    zone(zone) { return q.zone.all(zone); },
    tous() { return q.tous.all(); },
    // Le coach : prompt de validation, consigne, lien de la leçon.
    definir(code, { prompt, consigne, lecon } = {}) {
      const e = api.un(code); if (!e) return { erreur: 'Exercice introuvable.' };
      const t = (v, n) => (v === undefined ? undefined : String(v || '').trim().slice(0, n) || null);
      db.prepare('UPDATE exercices SET prompt = COALESCE(?, prompt), consigne = COALESCE(?, consigne), lecon = ?, maj_le = ? WHERE code = ?')
        .run(t(prompt, 30000) ?? null, t(consigne, 1000) ?? null, t(lecon, 500) === undefined ? e.lecon : t(lecon, 500), iso(), e.code);
      if (prompt !== undefined && !String(prompt).trim()) db.prepare('UPDATE exercices SET prompt = NULL WHERE code = ?').run(e.code);
      return { exercice: api.un(code) };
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
    // Les exercices d'une zone pour un élève : état, et verrou (dans l'ordre).
    parcoursZone(discordId, zone) {
      let ouvert = true;
      return api.zone(zone).map((e) => {
        const st = api.etat(discordId, e.code);
        const x = { ...e, ...st, ouvert };
        if (!st.valide) ouvert = false;
        return x;
      });
    },
    zoneFinie(discordId, zone) { const l = api.zone(zone); return l.length > 0 && l.every((e) => api.etat(discordId, e.code).valide); },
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
      if (!e.prompt) return { erreur: 'Cet exercice n\'est pas encore ouvert : ton coach prépare sa correction.' };
      if (!api.actif()) return { erreur: 'La correction automatique n\'est pas encore activée. Réessaie plus tard.' };
      const z = api.parcoursZone(discordId, e.zone).find((x) => x.code === e.code);
      if (!z.ouvert) return { erreur: 'Valide d\'abord l\'exercice précédent.' };
      if (z.enCours) return { erreur: 'Une correction est déjà en cours pour cet exercice.' };
      if (z.restants <= 0) return { erreur: `Tu as utilisé tes ${PAR_JOUR} corrections du jour pour cet exercice : reviens demain.` };
      const fichiers = [...new Set([].concat(noms || []).map(String))].slice(0, 8).map((n) => api.fichier(n)).filter((x) => x && x.discord_id === discordId);
      if (!fichiers.length) return { erreur: 'Ajoute au moins un fichier (vidéo ou capture).' };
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
  };
  return api;
}

module.exports = { creerExercices, SEUIL, SEUIL_L2, PAR_JOUR, ZONES };
