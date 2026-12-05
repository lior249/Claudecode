'use strict';

// Trophées et signaux « banger » (étape 4).
//  - Trophées « one shot » : gagnés sur les résultats validés sur Discord (Floh), chacun une seule fois. Floh les annonce
//    dans le salon win du membre (le résultat, puis la carte du trophée) ; sur le site, la même carte (carte-trophee.js).
//      Vues (en une vidéo)              : Bronze 10K, Argent 100K, Or 1M, Platine 5M.
//      Abonnés (gagnés en une vidéo)    : Junior 1K, Sophomore 10K, Créateur 100K.
//      Revenus (en un mois : le « revenu total du mois » posté entre le 28 et le 5) : Rookie 50 $, Amateur 100 $, Pro 500 $,
//                                         GOAT 1 000 $, puis les clubs : 1K5, 5K, 10K ; à partir de 1 000 $, la pièce est un hexagone.
//  Chaque trophée a son image (public/trophees/<image>.png) ; tant qu'elle n'est pas là, une pièce dessinée la remplace.
//  - Signaux « banger » (« Garde ce qui marche ») : dès que l'élève donne les résultats d'une vidéo, s'ils dépassent
//    10K vues, 5 % d'abonnés par rapport aux vues, 1 $ de RPM ou 50 $ de revenus. Chaque signal une seule fois ;
//    « Ne plus afficher ce message » les coupe tous.

const METAUX = {
  bronze: ['#6e3b17', '#c07a3f', '#ffd9b3'], argent: ['#6b7078', '#c9ced6', '#ffffff'],
  or: ['#8a6410', '#e8b923', '#fff4c2'], platine: ['#2f6f86', '#8fe3ff', '#f2fdff'], emeraude: ['#0b5a3a', '#2fcf86', '#d4ffe9'],
};
const NOM_METAL = { bronze: 'Bronze', argent: 'Argent', or: 'Or', platine: 'Platine', emeraude: 'Émeraude' };
const nombre = (n) => Number(n).toLocaleString('fr-FR').replace(/ | /g, ' ');
const vues = (n) => `${nombre(n)}${n >= 1e6 ? ' de' : ''} vues`;
const court = (n) => (n >= 1e6 ? `${n / 1e6}M` : `${n / 1e3}K`);
const TROPHEES = [
  ...[['bronze', 1e4], ['argent', 1e5], ['or', 1e6], ['platine', 5e6]].map(([m, s]) => ({ cle: `banger_${m}`, famille: 'banger', metal: m, seuil: s,
    titre: `Vues ${NOM_METAL[m]}`, image: `banger-${m}`, court: court(s), label: `Une de tes vidéos a fait ${vues(s)}`, but: `${vues(s)} en une vidéo`, icone: '🎬' })),
  ...[['junior', 'Junior', 1e3, 'bronze'], ['sophomore', 'Sophomore', 1e4, 'argent'], ['createur', 'Créateur', 1e5, 'or']].map(([c, t, s, m]) => ({ cle: `abonnes_${c}`, famille: 'abonnes', metal: m, seuil: s,
    titre: t, image: `abonnes-${m}`, court: court(s), label: `Une de tes vidéos t'a fait gagner ${nombre(s)} abonnés`, but: `${nombre(s)} abonnés gagnés en une vidéo`, icone: '👥' })),
  ...[['rookie', 'Rookie', 50, 'bronze', 1], ['amateur', 'Amateur', 100, 'argent', 1], ['pro', 'Pro', 500, 'or', 1], ['goat', 'GOAT', 1000, 'or', 2],
    ['1k5', '1K5 Club', 1500, 'platine', 2], ['5k', '5K Club', 5000, 'or', 3], ['10k', '10K Club', 10000, 'emeraude', 3]].map(([c, t, s, m, d]) => ({ cle: `revenus_${c}`, famille: 'revenus', metal: m, seuil: s,
    titre: t, image: c.endsWith('k') || c === '1k5' ? `club-${m}` : `revenus${d > 1 ? d : ''}-${m}`, forme: s >= 1000 ? 'hexagone' : 'cercle', court: c === 'goat' ? 'GOAT' : `$${s >= 1000 ? `${s / 1000}K` : s}`, icone: '💰',
    label: `Tu as gagné ${nombre(s)} $ en un seul mois`, but: `${nombre(s)} $ gagnés en un mois` })),
];
const FAMILLES = [['banger', 'Vues', 'Ta meilleure vidéo, en vues'], ['abonnes', 'Abonnés', 'Ta meilleure vidéo, en abonnés gagnés'],
  ['revenus', 'Revenus', 'Ton meilleur mois (revenu total du mois validé)']];
const PAR_CLE = Object.fromEntries(TROPHEES.map((t) => [t.cle, t]));
// Prestige : le métal d'abord (bronze < argent < or < platine < émeraude), puis le palier dans sa famille.
const RANG_METAL = { bronze: 1, argent: 2, or: 3, platine: 4, emeraude: 5 };
const prestige = (t) => (RANG_METAL[t.metal] || 0) * 100 + TROPHEES.filter((x) => x.famille === t.famille).findIndex((x) => x.cle === t.cle);
// La vitrine (4 pièces, de gauche à droite) : par prestige décroissant ; la plus prestigieuse en premier, à côté de la photo,
// et la plus grosse.
function vitrine(obtenus = []) {
  if (!obtenus.length) return { pieces: [], top: null };
  const tries = obtenus.slice().sort((a, b) => prestige(b) - prestige(a));
  return { pieces: tries.slice(0, 4), top: tries[0] };
}

const SIGNAUX = {
  vues: (v) => Number(v.res_vues) >= 10000 && `Elle a fait ${nombre(v.res_vues)} vues en 24 h.`,
  abonnes: (v) => Number(v.res_vues) >= 200 && Number(v.res_abonnes) >= 0.05 * Number(v.res_vues)
    && `Elle t'a fait gagner ${nombre(v.res_abonnes)} abonnés (${Math.round((v.res_abonnes / v.res_vues) * 100)} % des vues).`,
  rpm: (v) => Number(v.res_rpm) >= 1 && `Son RPM est de ${Number(v.res_rpm).toLocaleString('fr-FR')} $.`,
  revenus: (v) => Number(v.res_revenus) >= 50 && `Elle a rapporté ${Number(v.res_revenus).toLocaleString('fr-FR')} $.`,
};

// La plus longue série de jours consécutifs (AAAA-MM-JJ triés).
function meilleureSerie(jours) {
  let max = 0; let n = 0; let prec = null;
  for (const j of jours) {
    n = prec && Date.parse(`${j}T12:00:00Z`) - Date.parse(`${prec}T12:00:00Z`) === 864e5 ? n + 1 : 1;
    if (n > max) max = n;
    prec = j;
  }
  return max;
}

function creerTrophees({ db, suivi, parcours, resultatsDiscord, maintenant = () => new Date() }) {
  const iso = () => maintenant().toISOString();
  db.exec('CREATE TABLE IF NOT EXISTS reglages_ovm (cle TEXT PRIMARY KEY, valeur TEXT)');
  for (const col of ['message_id', 'annonce_le']) { try { db.exec(`ALTER TABLE trophees ADD COLUMN ${col} TEXT`); } catch { /* déjà là */ } }
  const q = {
    de: db.prepare('SELECT * FROM trophees WHERE discord_id = ? ORDER BY obtenu_le DESC, rowid DESC'),
    ajouter: db.prepare('INSERT OR IGNORE INTO trophees (discord_id, cle, obtenu_le, publication_id, message_id, vu_le, annonce_le) VALUES (?, ?, ?, NULL, ?, ?, ?)'),
    vider: db.prepare('DEL' + 'ETE FROM trophees'),
    aAnnoncer: db.prepare('SELECT * FROM trophees WHERE annonce_le IS NULL AND message_id IS NOT NULL ORDER BY obtenu_le, rowid'),
    annonce: db.prepare('UPDATE trophees SET annonce_le = ? WHERE discord_id = ? AND cle = ? AND annonce_le IS NULL'),
    nonVus: db.prepare('SELECT * FROM trophees WHERE discord_id = ? AND vu_le IS NULL ORDER BY obtenu_le, rowid'),
    vu: db.prepare('UPDATE trophees SET vu_le = ? WHERE discord_id = ? AND cle = ? AND vu_le IS NULL'),
    membresDiscord: db.prepare('SELECT DISTINCT discord_id FROM resultats_discord'),
    reglage: db.prepare('SELECT valeur FROM reglages_ovm WHERE cle = ?'),
    regler: db.prepare('INSERT INTO reglages_ovm (cle, valeur) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur'),
    resultats: db.prepare("SELECT * FROM publications WHERE discord_id = ? AND res_vues IS NOT NULL AND COALESCE(res_etat, '') <> 'corriger' ORDER BY id"),
    signaux: db.prepare('SELECT * FROM signaux_bangers WHERE discord_id = ?'),
    signal: db.prepare('INSERT OR IGNORE INTO signaux_bangers (discord_id, signal, publication_id, montre_le) VALUES (?, ?, ?, ?)'),
    signalVu: db.prepare('UPDATE signaux_bangers SET vu_le = ? WHERE discord_id = ? AND vu_le IS NULL'),
  };
  const enrichir = (r) => ({ ...PAR_CLE[r.cle], ...r });

  const api = {
    TROPHEES, FAMILLES, METAUX,
    // Mesures, d'après les résultats validés sur Discord : la meilleure vidéo en vues, en abonnés gagnés, le meilleur mois
    // (revenu total du mois). Chacune avec le résultat qui la porte (celui qui débloque le trophée).
    mesures(discordId) {
      const liste = resultatsDiscord ? resultatsDiscord.de(discordId) : [];
      const m = { banger: 0, abonnes: 0, revenus: 0, de: { banger: null, abonnes: null, revenus: null } };
      for (const r of liste) {
        if (r.type === 'mensuel') { if (r.dollars > m.revenus) { m.revenus = r.dollars; m.de.revenus = r.message_id; } continue; }
        if (r.vues > m.banger) { m.banger = r.vues; m.de.banger = r.message_id; }
        if (r.abonnes > m.abonnes) { m.abonnes = r.abonnes; m.de.abonnes = r.message_id; }
      }
      return m;
    },
    // Ajoute les trophées atteints, pas encore obtenus. Renvoie les nouveaux (avec le résultat qui les débloque).
    // vu : déjà montré sur le site (pas de fenêtre) ; annonce : déjà annoncé sur Discord (sinon il attend /trophees-anciens).
    verifier(discordId, { vu = false, annonce = false } = {}) {
      const m = api.mesures(discordId);
      const nouveaux = [];
      for (const t of TROPHEES) {
        if (m[t.famille] < t.seuil) continue;
        const declencheur = m.de[t.famille];
        if (q.ajouter.run(discordId, t.cle, iso(), declencheur, vu ? iso() : null, annonce ? iso() : null).changes) nouveaux.push({ ...PAR_CLE[t.cle], message_id: declencheur });
      }
      return nouveaux;
    },
    // Une seule fois (nouvelles règles) : les anciens trophées sont retirés, puis recalculés sur les résultats Discord,
    // sans fenêtre sur le site ; ils attendent leur annonce (/trophees-anciens sur Discord).
    rattraper() {
      if (q.reglage.get('trophees_v2')) return 0;
      q.vider.run();
      let n = 0;
      for (const { discord_id: id } of q.membresDiscord.all()) n += api.verifier(id, { vu: true }).length;
      q.regler.run('trophees_v2', iso());
      return n;
    },
    // Les trophées pas encore annoncés sur Discord (avec leur résultat), et leur annonce faite.
    aAnnoncer() { return q.aAnnoncer.all().filter((r) => PAR_CLE[r.cle]).map(enrichir); },
    annonces(liste = []) { for (const x of liste) q.annonce.run(iso(), String(x.discord_id), String(x.cle)); },
    obtenus(discordId) { return q.de.all(discordId).filter((r) => PAR_CLE[r.cle]).map(enrichir); },
    vitrine(discordId) { return vitrine(api.obtenus(discordId)); },
    // Qui a chaque trophée (élèves de l'accompagnement), et combien ils sont en tout.
    detenteurs() {
      const map = {};
      for (const r of db.prepare('SELECT discord_id, cle, obtenu_le FROM trophees ORDER BY obtenu_le').all()) (map[r.cle] = map[r.cle] || []).push(r.discord_id);
      return map;
    },
    dernier(discordId) { return api.obtenus(discordId)[0] || null; },
    // La salle des trophées : par famille, obtenus ou non.
    salle(discordId) {
      const obtenus = Object.fromEntries(api.obtenus(discordId).map((t) => [t.cle, t]));
      return FAMILLES.map(([cle, titre, texte]) => ({ cle, titre, texte, trophees: TROPHEES.filter((t) => t.famille === cle).map((t) => ({ ...t, obtenu: obtenus[t.cle] || null })) }));
    },
    nonVus(discordId) { return q.nonVus.all(discordId).filter((r) => PAR_CLE[r.cle]).map(enrichir); },
    marquerVus(discordId, cles = []) { for (const c of cles) q.vu.run(iso(), discordId, String(c)); },

    // Signaux « banger » : les nouveaux, d'après les résultats donnés par l'élève (une fois chacun).
    bangers(discordId) {
      const p = parcours.get(discordId);
      if (!p || p.bangers_off) return null;
      const deja = new Set(q.signaux.all(discordId).map((s) => s.signal));
      for (const v of q.resultats.all(discordId)) {
        for (const [signal, test] of Object.entries(SIGNAUX)) if (!deja.has(signal) && test(v)) { q.signal.run(discordId, signal, v.id, iso()); deja.add(signal); }
      }
      const ordre = Object.keys(SIGNAUX);
      const aVoir = q.signaux.all(discordId).filter((s) => !s.vu_le).sort((a, b) => ordre.indexOf(a.signal) - ordre.indexOf(b.signal));
      if (!aVoir.length) return null;
      const videos = Object.fromEntries(q.resultats.all(discordId).map((v) => [v.id, v]));
      const raisons = aVoir.map((s) => videos[s.publication_id] && SIGNAUX[s.signal](videos[s.publication_id])).filter(Boolean);
      const derniere = videos[Math.max(...aVoir.map((x) => x.publication_id))];
      return raisons.length ? { raisons, video: derniere ? { id: derniere.id, lien: derniere.lien, jour: derniere.jour } : null } : null;
    },
    bangersVus(discordId) { q.signalVu.run(iso(), discordId); },
    couperBangers(discordId) {
      q.signalVu.run(iso(), discordId);
      db.prepare('UPDATE parcours SET bangers_off = ? WHERE discord_id = ?').run(iso(), discordId);
    },
  };
  return api;
}

module.exports = { creerTrophees, TROPHEES, FAMILLES, METAUX, SIGNAUX, meilleureSerie, vitrine, prestige, PAR_CLE };

// La pièce d'un trophée (SVG) : métal en dégradé, anneau, la valeur au centre. Grisée si pas encore obtenue.
let nPiece = 0;
const DOSSIER_IMAGES = require('path').join(__dirname, '..', 'public', 'trophees');
function imageDe(t) {
  if (!t.image) return null;
  try { return require('fs').existsSync(require('path').join(DOSSIER_IMAGES, `${t.image}.png`)) ? `/static/trophees/${t.image}.png` : null; } catch { return null; }
}
function pieceTrophee(t, { taille = 64, obtenu = true } = {}) {
  const src = imageDe(t);
  if (src) return `<img class="piece-trophee" src="${src}" alt="${String(t.titre || '').replace(/"/g, '&quot;')}" width="${taille}" height="${taille}" loading="lazy" style="width:${taille}px;height:${taille}px;flex:none;object-fit:contain${obtenu ? '' : ';filter:grayscale(1) brightness(.45);opacity:.7'}">`;
  const [m1, m2, m3] = obtenu ? METAUX[t.metal] : ['#2a2a2a', '#3a3a3a', '#555'];
  const id = `pt${(nPiece += 1)}`;
  const texte = String(t.court || '');
  const fs = texte.length > 4 ? 15 : texte.length > 3 ? 17 : 20;
  return `<svg class="piece-trophee" width="${taille}" height="${taille}" style="width:${taille}px;height:${taille}px;flex:none;stroke:none;fill:none" viewBox="0 0 64 64" role="img" aria-label="${t.titre}"><defs>
    <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${m3}"/><stop offset=".45" stop-color="${m2}"/><stop offset="1" stop-color="${m1}"/></linearGradient></defs>
    ${t.forme === 'hexagone' ? `<polygon points="32,2 58,17 58,47 32,62 6,47 6,17" fill="url(#${id})" stroke="${m1}" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="32,10 51,21 51,43 32,54 13,43 13,21" fill="none" stroke="${m3}" stroke-opacity=".55" stroke-width="2" stroke-linejoin="round"/>`
    : `<circle cx="32" cy="32" r="30" fill="url(#${id})" stroke="${m1}" stroke-width="2"/>
    <circle cx="32" cy="32" r="23" fill="none" stroke="${m3}" stroke-opacity=".55" stroke-width="2" stroke-dasharray="${t.famille === 'revenus' ? '0' : '3 3'}"/>`}
    <text x="32" y="${32 + fs * 0.36}" text-anchor="middle" font-family="Helvetica Neue,Helvetica,Arial,sans-serif" font-weight="800" font-size="${fs}" fill="${obtenu ? m1 : '#777'}">${texte.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`;
}
module.exports.pieceTrophee = pieceTrophee;
