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

// Un résultat validé sur Discord, envoyé par Floh.
let nMsg = 1000000;
const resultat = (id, { vues = 0, abonnes = 0, dollars = 0, joursAvant = 0, messageId } = {}) => ({ message_id: messageId || String((nMsg += 1)), discord_id: id, pseudo: 'awa_27',
  niveau: 'accompagnement', vues, abonnes, dollars, poste_le: new Date(Date.now() - joursAvant * 864e5).toISOString() });
const envoyer = (m, corps) => fetch(`${m.base}/api/floh/resultats`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer cle-floh-test' }, body: JSON.stringify(corps) }).then((r) => r.json());

test('trophées : gagnés sur les résultats validés sur Discord, renvoyés à Floh, carte carrée, fenêtre une seule fois, salle des trophées', async () => {
  const appels = [];
  const bob = { parcours: new Proxy({}, { get: (o, nom) => async (...a) => { appels.push([nom, ...a]); return true; } }) };
  const m = await monter({ bob });
  try {
    m.parcours.assurer(E1, { pseudo: 'awa_27' });
    m.parcours.changerEtape(E1, 4);
    const membre = { cookie: cookieSession(E1, 'awa_27') };
    assert.deepStrictEqual((await (await m.get('/api/celebrations', membre)).json()).trophees, []);
    // Une vidéo à 120K vues, 1 200 abonnés gagnés, 120 $ : validée sur Discord, Floh l'envoie au site.
    const rep = await envoyer(m, { resultats: [resultat(E1, { vues: 120000, abonnes: 1200, dollars: 120, messageId: '555000000000000001' })] });
    assert.deepStrictEqual(rep.trophees.map((t) => t.cle).sort(),
      ['abonnes_junior', 'banger_argent', 'banger_bronze', 'compte_bronze', 'revenus_amateur', 'revenus_rookie']);
    const vuesArgent = rep.trophees.find((t) => t.cle === 'banger_argent');
    assert.deepStrictEqual(vuesArgent, { discord_id: E1, message_id: '555000000000000001', cle: 'banger_argent', titre: 'Vues Argent',
      action: '100 000 vues en une vidéo', carte: '/trophees/carte/banger_argent.png' });
    assert.ok(appels.some(([n]) => n === 'trophees'), 'Bob prévient l\'élève');
    // Le même résultat renvoyé (correction) : rien de nouveau.
    assert.deepStrictEqual((await envoyer(m, { resultats: [resultat(E1, { vues: 120000, abonnes: 1200, dollars: 120, messageId: '555000000000000001' })] })).trophees, []);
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
    assert.deepStrictEqual((await (await m.get('/api/celebrations', membre)).json()).trophees, []);
    // La salle des trophées : la carte pour ceux obtenus, plus aucune leçon de la formation.
    const salle = await (await m.get('/trophees', membre)).text();
    assert.match(salle, /Mes trophées[\s\S]*6 \/ 22/);
    assert.match(salle, /<template data-detail="banger_argent">[\s\S]*?<img[^>]*class="carte-tr" src="\/trophees\/carte\/banger_argent.png"/);
    assert.match(salle, /Sophomore[\s\S]*Objectif : 5 000 abonnés gagnés/);
    assert.match(salle, /GOAT[\s\S]*Objectif : 1 000 \$ gagnés en 28 jours/);
    assert.doesNotMatch(salle, /Leçons conseillées|class="lecon"/);
    const profil = await (await m.get('/profil', membre)).text();
    assert.match(profil, /Trophy room <small>6 \/ 22/);
    // Régularité : un résultat posté 10 jours d'affilée.
    const gagnes = [];
    for (let k = 9; k >= 1; k--) gagnes.push(...(await envoyer(m, { resultats: [resultat(E1, { vues: 100, joursAvant: k })] })).trophees.map((t) => `${k}:${t.cle}`));
    assert.deepStrictEqual(gagnes, ['1:regularite_bronze'], 'le 10e jour d\'affilée (avec celui d\'aujourd\'hui)');
    // Une vidéo à 1,2M vues : « Vues Or », débloqué par ce résultat.
    const or = (await envoyer(m, { resultats: [resultat(E1, { vues: 1200000, messageId: '555000000000000099' })] })).trophees;
    assert.deepStrictEqual(or.map((t) => [t.cle, t.message_id, t.action]).filter(([k]) => k.startsWith('banger')), [['banger_or', '555000000000000099', '1 000 000 de vues en une vidéo']]);
    // Un membre gratuit (sans parcours) gagne aussi ses trophées (annoncés par Floh).
    assert.deepStrictEqual((await envoyer(m, { resultats: [resultat(E2, { dollars: 60 })] })).trophees.map((t) => t.cle), ['revenus_rookie']);
  } finally { await m.fermer(); }
});

test('trophées : la synchro complète (et le premier lancement) les donne sans annonce', async () => {
  const m = await monter({ bob: { parcours: new Proxy({}, { get: () => async () => true }) } });
  try {
    const r = await envoyer(m, { complet: true, resultats: [resultat(E1, { vues: 20000, dollars: 55 })] });
    assert.strictEqual(r.trophees, undefined);
    const ok = m.db.prepare('SELECT cle, vu_le FROM trophees WHERE discord_id = ? ORDER BY cle').all(E1);
    assert.deepStrictEqual(ok.map((x) => x.cle), ['banger_bronze', 'revenus_rookie']);
    assert.ok(ok.every((x) => x.vu_le), 'pas de fenêtre pour les anciens');
    // Ensuite, un nouveau résultat : seuls les nouveaux trophées sont renvoyés.
    assert.deepStrictEqual((await envoyer(m, { resultats: [resultat(E1, { vues: 100, dollars: 50 })] })).trophees.map((t) => t.cle), ['revenus_amateur']);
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
    assert.match(await (await m.get('/profil', membre)).text(), /<h3>Trophy room <small>0 \/ 22<\/small><\/h3>\s*<div class="pieces"><span class="absent"[^>]*>N\/A<\/span><\/div><div class="dernier"><b>–<\/b><\/div>/);
    const salle = await (await m.get(`/trophees?de=${E2}`, membre)).text();
    assert.match(salle, /Trophées de bilal[\s\S]*Vues Bronze[\s\S]*Obtenu le/);
    // Le détail d'un trophée : comment l'obtenir, leçons conseillées, combien et qui l'ont.
    assert.match(salle, /data-ouvrir-trophee="banger_bronze"/);
    assert.match(salle, /<template data-detail="banger_bronze">[\s\S]*Pour l.{1,6}obtenir[\s\S]*Leçons conseillées[\s\S]*Améliorer ton hook[\s\S]*Seuls <b>50 %<\/b>|<template data-detail="banger_bronze">[\s\S]*Plus de <b>50 %<\/b>/);
    assert.match(salle, /<template data-detail="banger_bronze">[\s\S]*href="\/classement\/700000000000000032"/);
    assert.match(salle, /<template data-detail="banger_platine">[\s\S]*Personne ne l.{1,6}a encore/);
  } finally { await m.fermer(); }
});
