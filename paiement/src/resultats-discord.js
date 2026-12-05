'use strict';

// Les résultats validés sur Discord (par Floh) : c'est la seule source du classement du site.
// Floh envoie chaque résultat validé (ou retiré) à /api/floh/resultats ; au démarrage, il renvoie tout (synchro complète).
// Deux types : « standard » (une vidéo : vues, abonnés, dollars) et « mensuel » (le revenu total d'un mois, posté entre le 28
// et le 5). Le classement ne compte que l'argent des revenus mensuels : le total (somme des mois) et le record (meilleur mois).
// Pour un même mois, c'est le dernier revenu validé qui compte. Les résultats standard servent aux records et aux trophées.

const CLUBS = [
  { code: '10k', nom: '10K Club', emoji: '💎', seuil: 10000 },
  { code: '5k', nom: '5K Club', emoji: '🔥', seuil: 5000 },
  { code: 'goat', nom: 'GOAT', emoji: '🐐', seuil: 1000 },
];
const clubDe = (dollars) => (CLUBS.find((c) => (Number(dollars) || 0) >= c.seuil) || null);
const NIVEAUX = ['accompagnement', 'community', 'gratuit'];
const entier = (v) => Math.max(0, Math.round(Number(v) || 0));
const texte = (v, max) => (v == null ? null : String(v).slice(0, max));

// La plus longue série et la série en cours (jours AAAA-MM-JJ, triés, sans doublon).
function series(jours, aujourdhui) {
  let max = 0; let n = 0; let prec = null;
  for (const j of jours) {
    n = prec && Date.parse(`${j}T12:00:00Z`) - Date.parse(`${prec}T12:00:00Z`) === 864e5 ? n + 1 : 1;
    if (n > max) max = n;
    prec = j;
  }
  // La série en cours compte encore si le dernier jour est aujourd'hui ou hier.
  const ecart = prec ? Math.round((Date.parse(`${aujourdhui}T12:00:00Z`) - Date.parse(`${prec}T12:00:00Z`)) / 864e5) : 99;
  return { record: max, enCours: ecart <= 1 ? n : 0 };
}

function creerResultatsDiscord({ db, maintenant = () => new Date() }) {
  db.exec(`CREATE TABLE IF NOT EXISTS resultats_discord (
    message_id TEXT PRIMARY KEY,
    discord_id TEXT NOT NULL,
    pseudo     TEXT NOT NULL,
    avatar     TEXT,
    niveau     TEXT NOT NULL DEFAULT 'gratuit',
    vues       INTEGER NOT NULL DEFAULT 0,
    abonnes    INTEGER NOT NULL DEFAULT 0,
    dollars    INTEGER NOT NULL DEFAULT 0,
    description TEXT,
    lien       TEXT,
    image      TEXT,
    poste_le   TEXT NOT NULL,
    valide_le  TEXT NOT NULL,
    recu_le    TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS resultats_discord_membre ON resultats_discord (discord_id);`);
  for (const [col, def] of [['type', "TEXT NOT NULL DEFAULT 'standard'"], ['mois', 'TEXT']]) {
    try { db.exec(`ALTER TABLE resultats_discord ADD COLUMN ${col} ${def}`); } catch { /* déjà là */ }
  }

  const q = {
    mettre: db.prepare(`INSERT INTO resultats_discord (message_id, discord_id, pseudo, avatar, niveau, vues, abonnes, dollars, description, lien, image, poste_le, valide_le, recu_le, type, mois)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(message_id) DO UPDATE SET discord_id = excluded.discord_id, type = excluded.type, mois = excluded.mois, pseudo = excluded.pseudo, avatar = COALESCE(excluded.avatar, avatar),
        niveau = excluded.niveau, vues = excluded.vues, abonnes = excluded.abonnes, dollars = excluded.dollars, description = excluded.description,
        lien = excluded.lien, image = COALESCE(excluded.image, image), poste_le = excluded.poste_le, valide_le = excluded.valide_le, recu_le = excluded.recu_le`),
    retirer: db.prepare('DELETE FROM resultats_discord WHERE message_id = ?'),
    tous: db.prepare('SELECT * FROM resultats_discord ORDER BY valide_le'),
    de: db.prepare('SELECT * FROM resultats_discord WHERE discord_id = ? ORDER BY poste_le DESC'),
    un: db.prepare('SELECT * FROM resultats_discord WHERE message_id = ?'),
  };

  // Un résultat reçu de Floh. Renvoie { ajoute, resultat } ou { erreur }.
  function recevoir(r) {
    const id = String(r && r.message_id || '');
    if (!/^\d{5,25}$/.test(id)) return { erreur: 'message_id invalide' };
    if (r.statut === 'retire') { q.retirer.run(id); return { retire: true }; }
    const discordId = String(r.discord_id || '');
    if (!/^\d{5,25}$/.test(discordId)) return { erreur: 'discord_id invalide' };
    const iso = maintenant().toISOString();
    const mensuel = r.type === 'mensuel' && /^\d{4}-\d{2}$/.test(String(r.mois || ''));
    const avant = q.un.get(id);
    q.mettre.run(id, discordId, texte(r.pseudo, 80) || 'Membre', texte(r.avatar, 400), NIVEAUX.includes(r.niveau) ? r.niveau : 'gratuit',
      entier(r.vues), entier(r.abonnes), entier(r.dollars), texte(r.description, 2000), texte(r.lien, 300), texte(r.image, 600),
      texte(r.poste_le, 40) || iso, texte(r.valide_le, 40) || iso, iso, mensuel ? 'mensuel' : 'standard', mensuel ? r.mois : null);
    return { ajoute: !avant, resultat: q.un.get(id) };
  }

  // La synchro complète : tout ce que Floh ne renvoie pas n'est plus validé.
  function synchroniser(liste) {
    const gardes = new Set();
    let erreurs = 0;
    db.exec('BEGIN');
    try {
      for (const r of liste) { const res = recevoir(r); if (res.erreur) erreurs += 1; else gardes.add(String(r.message_id)); }
      for (const r of q.tous.all()) if (!gardes.has(r.message_id)) q.retirer.run(r.message_id);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    return { recus: gardes.size, erreurs };
  }

  // Le classement : tout membre qui a au moins un résultat validé.
  //  dollars : la somme de ses revenus mensuels (le dernier validé de chaque mois) ; recordMois : son meilleur mois.
  //  tri 'total' (par défaut) : par dollars, puis meilleur mois ; tri 'record' : par meilleur mois, puis dollars.
  function classement(tri = 'total') {
    const aujourdhui = maintenant().toISOString().slice(0, 10);
    const parMembre = new Map();
    for (const r of q.tous.all()) {
      const m = parMembre.get(r.discord_id) || { id: r.discord_id, nom: r.pseudo, avatar: null, niveau: r.niveau, dollars: 0, vues: 0, abonnes: 0,
        recordVues: 0, recordAbonnes: 0, recordMois: 0, recordMoisDe: null, nb: 0, jours: new Set(), dernier: null, mois: new Map() };
      m.nom = r.pseudo; m.niveau = r.niveau; if (r.avatar) m.avatar = r.avatar;
      m.nb += 1;
      if (r.type === 'mensuel' && r.mois) {
        const avant = m.mois.get(r.mois);
        if (!avant || String(r.valide_le) >= String(avant.valide_le)) m.mois.set(r.mois, r);
      } else {
        m.vues += r.vues; m.abonnes += r.abonnes;
        m.recordVues = Math.max(m.recordVues, r.vues); m.recordAbonnes = Math.max(m.recordAbonnes, r.abonnes);
      }
      m.jours.add(String(r.poste_le).slice(0, 10));
      if (!m.dernier || r.poste_le > m.dernier) m.dernier = r.poste_le;
      parMembre.set(r.discord_id, m);
    }
    const liste = [...parMembre.values()].map((m) => {
      const s = series([...m.jours].sort(), aujourdhui);
      const { jours, mois, ...reste } = m;
      for (const r of mois.values()) {
        reste.dollars += r.dollars;
        if (r.dollars > reste.recordMois) { reste.recordMois = r.dollars; reste.recordMoisDe = r.mois; }
      }
      return { ...reste, nbMois: mois.size, club: clubDe(reste.dollars), regularite: s.enCours, recordRegularite: s.record, joursActifs: jours.size };
    }).sort(tri === 'record'
      ? (a, b) => b.recordMois - a.recordMois || b.dollars - a.dollars || b.recordVues - a.recordVues || a.nom.localeCompare(b.nom, 'fr')
      : (a, b) => b.dollars - a.dollars || b.recordMois - a.recordMois || b.recordVues - a.recordVues || a.nom.localeCompare(b.nom, 'fr'));
    liste.forEach((m, i) => { m.rang = i + 1; });
    return liste;
  }

  return { recevoir, synchroniser, classement, de: (id) => q.de.all(String(id)), un: (id) => q.un.get(String(id)) || null };
}

module.exports = { creerResultatsDiscord, CLUBS, clubDe, series };
