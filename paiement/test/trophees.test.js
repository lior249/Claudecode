'use strict';

// Trophées (résultats validés), fenêtre « Garde ce qui marche » (signaux banger), objectifs, Trophy room.

const test = require('node:test');
const assert = require('node:assert');
const { monter, cookieSession, ADMIN } = require('./aide');

const E1 = '700000000000000031';
const E2 = '700000000000000032';
const jour = new Date().toISOString().slice(0, 10);
const now = new Date().toISOString();

function video(m, id, { vues, abonnes = null, rpm = null, revenus = null, valide = true }) {
  return Number(m.db.prepare(`INSERT INTO publications (discord_id, jour, lien, cree_le, res_vues, res_abonnes, res_rpm, res_revenus, res_etat, ok_vues, ok_revenus)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, jour, `https://www.tiktok.com/@a/video/${Math.random()}`, now, vues, abonnes, rpm, revenus,
    valide ? 'valide' : 'attente', valide ? vues : null, valide ? revenus : null).lastInsertRowid);
}
const update = (m, id, { vues, revenus = null, abonnes }) => m.db.prepare("INSERT INTO comptes_rendus (discord_id, jour, etat, vues_28j, revenus_28j, abonnes, cree_le) VALUES (?, ?, 'valide', ?, ?, ?, ?)")
  .run(id, jour, vues, revenus, abonnes, now);

// Un résultat validé sur Discord, envoyé par Floh (standard, ou revenu total du mois).
let nMsg = 1000000;
const resultat = (id, { vues = 0, abonnes = 0, dollars = 0, joursAvant = 0, messageId, mois = null } = {}) => ({ message_id: messageId || String((nMsg += 1)), discord_id: id, pseudo: 'awa_27',
  niveau: 'accompagnement', vues, abonnes, dollars, poste_le: new Date(Date.now() - joursAvant * 864e5).toISOString(), ...(mois ? { type: 'mensuel', mois } : {}) });
const envoyer = (m, corps) => fetch(`${m.base}/api/floh/resultats`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer cle-floh-test' }, body: JSON.stringify(corps) }).then((r) => r.json());
const flohGet = (m, chemin) => fetch(`${m.base}${chemin}`, { headers: { Authorization: 'Bearer cle-floh-test' } }).then((r) => r.json());

test('trophées « one shot » : vues et abonnés en une vidéo, revenus en un mois ; renvoyés à Floh, carte carrée, salle des trophées', async () => {
  const appels = [];
  const bob = { parcours: new Proxy({}, { get: (o, nom) => async (...a) => { appels.push([nom, ...a]); return true; } }) };
  const m = await monter({ bob });
  try {
    m.parcours.assurer(E1, { pseudo: 'awa_27' });
    m.parcours.changerEtape(E1, 4);
    const membre = { cookie: cookieSession(E1, 'awa_27') };
    assert.deepStrictEqual((await (await m.get('/api/celebrations', membre)).json()).trophees, []);
    // Une vidéo à 120K vues et 1 200 abonnés : Vues Bronze, Vues Argent, Junior. Les dollars d'une vidéo ne comptent pas.
    const rep = await envoyer(m, { resultats: [resultat(E1, { vues: 120000, abonnes: 1200, dollars: 120, messageId: '555000000000000001' })] });
    assert.deepStrictEqual(rep.trophees.map((t) => t.cle).sort(), ['abonnes_junior', 'banger_argent', 'banger_bronze']);
    assert.deepStrictEqual(rep.trophees.find((t) => t.cle === 'banger_argent'), { discord_id: E1, message_id: '555000000000000001', cle: 'banger_argent', titre: 'Vues Argent',
      action: '100 000 vues en une vidéo', carte: '/trophees/carte/banger_argent.png' });
    assert.ok(appels.some(([n]) => n === 'trophees'), 'Floh prévient l\'élève');
    // Deux vidéos à 600 abonnés : pas de cumul (one shot).
    assert.deepStrictEqual((await envoyer(m, { resultats: [resultat(E1, { abonnes: 6000 }), resultat(E1, { abonnes: 6000 })] })).trophees, []);
    // Revenu total du mois : 1 200 $ en novembre → Rookie, Amateur, Pro, GOAT.
    const mois = (await envoyer(m, { resultats: [resultat(E1, { dollars: 1200, mois: '2026-11', messageId: '555000000000000050' })] })).trophees;
    assert.deepStrictEqual(mois.map((t) => t.cle), ['revenus_rookie', 'revenus_amateur', 'revenus_pro', 'revenus_goat']);
    assert.strictEqual(mois.find((t) => t.cle === 'revenus_goat').action, '1 000 $ gagnés en un mois');
    // Deux mois à 800 $ : pas de 1K5 (en un seul mois).
    assert.deepStrictEqual((await envoyer(m, { resultats: [resultat(E1, { dollars: 800, mois: '2026-10' })] })).trophees, []);
    // Rien à annoncer en retard : tout est parti avec son résultat.
    assert.deepStrictEqual((await flohGet(m, '/api/floh/trophees')).trophees, []);
    // La carte : un PNG carré.
    const png = await m.get('/trophees/carte/banger_or.png');
    assert.strictEqual(png.status, 200);
    assert.match(png.headers.get('content-type'), /image\/png/);
    const buf = Buffer.from(await png.arrayBuffer());
    assert.strictEqual(buf.readUInt32BE(16), 1080);
    assert.strictEqual(buf.readUInt32BE(20), 1080);
    assert.strictEqual((await m.get('/trophees/carte/inconnu.png')).status, 404);
    // La fenêtre du site montre la carte.
    const c = await (await m.get('/api/celebrations', membre)).json();
    assert.strictEqual(c.trophees.length, 6);
    assert.strictEqual(c.trophees.find((t) => t.cle === 'abonnes_junior').carte, '/trophees/carte/abonnes_junior.png');
    await fetch(`${m.base}/api/celebrations/vu`, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: membre.cookie }, body: JSON.stringify({ trophees: c.trophees.map((t) => t.cle) }) });
    // 6 fenêtres au plus à la fois : la 7e vient à la visite suivante.
    assert.deepStrictEqual((await (await m.get('/api/celebrations', membre)).json()).trophees.map((t) => t.cle), ['revenus_goat']);
    // La salle des trophées : 3 familles (plus de Compte ni de Régularité), la carte, aucune leçon.
    const salle = await (await m.get('/trophees', membre)).text();
    assert.match(salle, /Mes trophées[\s\S]*7 \/ 14/);
    assert.doesNotMatch(salle, /Régularité|Compte Bronze/);
    assert.match(salle, /<template data-detail="banger_argent">[\s\S]*?<img[^>]*class="carte-tr" src="\/trophees\/carte\/banger_argent.png"/);
    assert.match(salle, /Sophomore[\s\S]*Objectif : 10 000 abonnés gagnés en une vidéo/);
    assert.match(salle, /1K5 Club[\s\S]*Objectif : 1 500 \$ gagnés en un mois/);
    assert.doesNotMatch(salle, /Leçons conseillées|class="lecon"/);
    // Un membre gratuit (sans parcours) gagne aussi ses trophées (annoncés par Floh).
    assert.deepStrictEqual((await envoyer(m, { resultats: [resultat(E2, { dollars: 60, mois: '2026-11' })] })).trophees.map((t) => t.cle), ['revenus_rookie']);
  } finally { await m.fermer(); }
});

test('trophées des anciens résultats : la synchro les donne sans fenêtre, Floh les annonce avec /trophees-anciens', async () => {
  const m = await monter({ bob: { parcours: new Proxy({}, { get: () => async () => true }) } });
  try {
    const r = await envoyer(m, { complet: true, resultats: [resultat(E1, { vues: 20000, messageId: '555000000000000007' }), resultat(E1, { dollars: 55, mois: '2026-11', messageId: '555000000000000008' })] });
    assert.strictEqual(r.trophees, undefined);
    const ok = m.db.prepare('SELECT cle, vu_le FROM trophees WHERE discord_id = ? ORDER BY cle').all(E1);
    assert.deepStrictEqual(ok.map((x) => x.cle), ['banger_bronze', 'revenus_rookie']);
    assert.ok(ok.every((x) => x.vu_le), 'pas de fenêtre pour les anciens');
    // À annoncer : chacun avec le résultat qui l'a débloqué.
    const a = (await flohGet(m, '/api/floh/trophees')).trophees;
    assert.deepStrictEqual(a.map((t) => [t.cle, t.message_id]), [['banger_bronze', '555000000000000007'], ['revenus_rookie', '555000000000000008']]);
    // Floh confirme : la liste se vide.
    await fetch(`${m.base}/api/floh/trophees/annonces`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer cle-floh-test' }, body: JSON.stringify({ trophees: a }) });
    assert.deepStrictEqual((await flohGet(m, '/api/floh/trophees')).trophees, []);
    assert.strictEqual((await fetch(`${m.base}/api/floh/trophees`)).status, 401);
  } finally { await m.fermer(); }
});

test('« Garde ce qui marche » : chaque signal une seule fois, avec ses raisons ; « Ne plus afficher » coupe tout', async () => {
  const m = await monter({ bob: { parcours: new Proxy({}, { get: () => async () => true }) } });
  try {
    m.parcours.assurer(E2, { pseudo: 'bilal' });
    m.parcours.changerEtape(E2, 4);
    const membre = { cookie: cookieSession(E2, 'bilal') };
    // Résultats donnés par l'élève (pas encore validés) : 15K vues, 900 abonnés (6 %).
    video(m, E2, { vues: 15000, abonnes: 900, valide: false });
    const c = await (await m.get('/api/celebrations', membre)).json();
    assert.strictEqual(c.trophees.length, 0, 'les trophées attendent la validation');
    assert.ok(c.banger);
    assert.strictEqual(c.banger.raisons.length, 2);
    assert.match(c.banger.raisons.join(' '), /15 000 vues en 24 h[\s\S]*900 abonnés \(6 % des vues\)/);
    assert.match(c.banger.lecon, /whop\.com/);
    const vu = (corps) => fetch(`${m.base}/api/celebrations/vu`, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: membre.cookie }, body: JSON.stringify(corps) });
    await vu({ banger: true });
    // Une autre vidéo à 20K vues : le signal « vues » a déjà été montré.
    video(m, E2, { vues: 20000, valide: false });
    assert.strictEqual((await (await m.get('/api/celebrations', membre)).json()).banger, null);
    // Un nouveau signal (RPM ≥ 1 $) : la fenêtre revient avec cette seule raison.
    video(m, E2, { vues: 3000, rpm: 1.4, valide: false });
    const r = (await (await m.get('/api/celebrations', membre)).json()).banger;
    assert.deepStrictEqual(r.raisons, ['Son RPM est de 1,4 $.']);
    // Ne plus afficher : plus rien, même pour un nouveau signal.
    await vu({ bangersOff: true });
    video(m, E2, { vues: 3000, revenus: 80, valide: false });
    assert.strictEqual((await (await m.get('/api/celebrations', membre)).json()).banger, null);
    assert.ok(m.parcours.get(E2).bangers_off);
    // Le script de la fenêtre est sur les pages de l'élève, avec le message dissuasif.
    const page = await (await m.get('/profil', membre)).text();
    assert.match(page, /conçue pour être regardée encore et encore[\s\S]*\/api\/celebrations/);
  } finally { await m.fermer(); }
});

test('profil vu depuis le classement : comme Mon profil, sans étape ni objectifs ; ses trophées sont visibles', async () => {
  const m = await monter({ bob: { parcours: new Proxy({}, { get: () => async () => true }) } });
  try {
    for (const [id, pseudo] of [[E1, 'awa_27'], [E2, 'bilal']]) { m.parcours.assurer(id, { pseudo }); m.parcours.changerEtape(id, 4); }
    await envoyer(m, { resultats: [resultat(E2, { vues: 15000, dollars: 60 })] });
    const membre = { cookie: cookieSession(E1, 'awa_27') };
    await m.get('/classement', membre); // le calcul du classement vérifie les trophées
    // Sans trophée : « Aucun », rien d'autre.
    // Sans trophée : le titre et le compteur restent à leur place ; un tiret à la place des pièces et du nom.
    assert.match(await (await m.get('/profil', membre)).text(), /<h3>Trophy room <small>0 \/ 14<\/small><\/h3>\s*<div class="pieces"><span class="absent"[^>]*>N\/A<\/span><\/div><div class="dernier"><b>–<\/b><\/div>/);
    const salle = await (await m.get(`/trophees?de=${E2}`, membre)).text();
    assert.match(salle, /Trophées de bilal[\s\S]*Vues Bronze[\s\S]*Obtenu le/);
    // Le détail d'un trophée : sa carte, comment l'obtenir, combien et qui l'ont (plus de leçons de la formation).
    assert.match(salle, /data-ouvrir-trophee="banger_bronze"/);
    assert.match(salle, /<template data-detail="banger_bronze">[\s\S]*?carte-tr[\s\S]*?Pour l.{1,6}obtenir[\s\S]*?50 %<\/b>/);
    assert.doesNotMatch(salle, /Leçons conseillées/);
    assert.match(salle, /<template data-detail="banger_bronze">[\s\S]*href="\/classement\/700000000000000032"/);
    assert.match(salle, /<template data-detail="banger_platine">[\s\S]*Personne ne l.{1,6}a encore/);
  } finally { await m.fermer(); }
});

test('plusieurs trophées d\'un coup : une seule image, les cartes entières côte à côte', async () => {
  const m = await monter();
  try {
    const largeur = async (c) => { const r = await fetch(`${m.base}/trophees/cartes.png?c=${c}`); return r.status === 200 ? Buffer.from(await r.arrayBuffer()).readUInt32BE(16) : r.status; };
    assert.strictEqual(await largeur('revenus_pro'), 1080);
    assert.strictEqual(await largeur('revenus_pro,revenus_goat,revenus_1k5'), 3 * 720 + 2 * 24);
    assert.strictEqual(await largeur('revenus_pro,revenus_goat,revenus_1k5,banger_or'), 2 * 720 + 24);
    assert.strictEqual(await largeur('inconnu'), 404);
  } finally { await m.fermer(); }
});
