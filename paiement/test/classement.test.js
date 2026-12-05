'use strict';

// Classement (top 100) : ordre par récompenses validées, podium (médaille pour le premier seulement), vues abrégées,
// sa place s'il est hors du top 100, profils visibles seulement dans le top 100.

const test = require('node:test');
const assert = require('node:assert');
const { monter, cookieSession, ADMIN } = require('./aide');
const { vuesCourtes, roleLePlusHaut } = require('../src/pages-classement');

// Revenus validés d'une vidéo, et vues du compte (dernier update validé).
function resultat(m, id, jour, total, vues) {
  const now = new Date().toISOString();
  m.db.prepare("INSERT INTO publications (discord_id, jour, lien, cree_le, res_etat, ok_vues, ok_revenus) VALUES (?, ?, ?, ?, 'valide', ?, ?)").run(id, jour, `https://tiktok.com/${id}`, now, vues, total);
  m.db.prepare("INSERT INTO comptes_rendus (discord_id, jour, etat, vues_28j, revenus_28j, cree_le) VALUES (?, ?, 'valide', ?, ?, ?)").run(id, jour, vues, total, now);
}

test('vues abrégées et rôle le plus élevé', () => {
  assert.deepStrictEqual([0, 999, 1000, 1250, 45872, 1200000, 3400000000].map(vuesCourtes), ['0', '999', '1K', '1.2K', '45.8K', '1.2M', '3.4Md']);
  assert.strictEqual(roleLePlusHaut([{ role: 'goat', confirme_le: 'x' }, { role: '1500', confirme_le: 'x' }]), '1500');
  assert.strictEqual(roleLePlusHaut([{ role: '5000', confirme_le: null }, { role: 'goat', confirme_le: 'x' }]), 'goat', 'pas encore confirmé : ne compte pas');
});

const { series } = require('../src/resultats-discord');

test('régularité : série en cours et record', () => {
  assert.deepStrictEqual(series(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05', '2026-12-06'], '2026-12-07'), { record: 3, enCours: 2 });
  assert.deepStrictEqual(series(['2026-12-01'], '2026-12-05'), { record: 1, enCours: 0 });
});

// Les résultats arrivent de Floh (Discord) : le classement est public. Seuls les revenus mensuels comptent :
// « Revenus totaux » (somme des mois) et « Record mensuel » (meilleur mois).
test('classement public : revenus mensuels envoyés par Floh, total et record, profil public', async () => {
  const m = await monter();
  try {
    const envoyer = (corps, cle = 'cle-floh-test') => fetch(`${m.base}/api/floh/resultats`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cle}` }, body: JSON.stringify(corps) });
    assert.strictEqual((await envoyer({ resultats: [] }, 'mauvaise')).status, 401);
    const r = (message, discord, pseudo, niveau, vues, abonnes, dollars, jour) => ({ message_id: message, discord_id: discord, pseudo, niveau, vues, abonnes, dollars, poste_le: `${jour}T10:00:00Z`, valide_le: `${jour}T12:00:00Z` });
    const mois = (message, discord, pseudo, niveau, dollars, leMois, jour) => ({ ...r(message, discord, pseudo, niveau, 0, 0, dollars, jour), type: 'mensuel', mois: leMois });
    const rep = await (await envoyer({ resultats: [
      // Résultats standard : ne comptent pas dans le classement des revenus.
      r('10001', '20001', 'Kodjo', 'accompagnement', 3400000, 2000, 9800, '2026-12-01'),
      r('10003', '20003', 'Esi', 'gratuit', 45872, 600, 0, '2026-12-03'),
      // Revenus mensuels : Kodjo 1 000 (octobre) + 1 500 (novembre) = 2 500 ; Awa 2 000 en un seul mois.
      mois('10010', '20001', 'Kodjo', 'accompagnement', 1000, '2026-10', '2026-10-30'),
      mois('10011', '20001', 'Kodjo', 'accompagnement', 1500, '2026-11', '2026-11-29'),
      mois('10012', '20002', 'Awa', 'community', 2000, '2026-11', '2026-12-02'),
    ] })).json();
    assert.strictEqual(rep.recus, 5);
    // Sans connexion : le classement « Revenus totaux ».
    const page = await (await m.get('/classement', { cookie: '' })).text();
    assert.match(page, /Revenus totaux[\s\S]*Record mensuel/);
    assert.match(page, /\$4[\s\u202f,.]?500/, 'total généré : revenus mensuels seulement');
    const ordre = (p, noms) => noms.map((n) => p.indexOf(`>${n}</a>`));
    const o1 = ordre(page, ['Kodjo', 'Awa', 'Esi']);
    assert.ok(o1.every((x, i) => x > 0 && (i === 0 || x > o1[i - 1])), `ordre ${o1}`);
    // « Record mensuel » : Awa (2 000 en un mois) passe devant Kodjo (1 500).
    const record = await (await m.get('/classement?vue=record', { cookie: '' })).text();
    assert.match(record, /Meilleur mois · novembre 2026/);
    const o2 = ordre(record, ['Awa', 'Kodjo', 'Esi']);
    assert.ok(o2.every((x, i) => x > 0 && (i === 0 || x > o2[i - 1])), `ordre record ${o2}`);
    // Un nouveau revenu pour le même mois remplace l'ancien.
    await envoyer({ resultats: [mois('10013', '20001', 'Kodjo', 'accompagnement', 1800, '2026-11', '2026-12-03')] });
    assert.match(await (await m.get('/classement/20001', { cookie: '' })).text(), /\$2[\s\u202f,.]?800/);
    assert.strictEqual((await m.get('/classement/99999', { cookie: '' })).status, 404);
    // Validation annulée sur Discord : le résultat sort.
    await envoyer({ resultats: [{ message_id: '10013', statut: 'retire' }] });
    assert.match(await (await m.get('/classement/20001', { cookie: '' })).text(), /\$2[\s\u202f,.]?500/);
    // Synchro complète : ce qui n'est pas renvoyé disparaît.
    assert.deepStrictEqual(await (await envoyer({ complet: true, resultats: [mois('10012', '20002', 'Awa', 'community', 2000, '2026-11', '2026-12-02')] })).json(), { recus: 1, erreurs: 0 });
    assert.doesNotMatch(await (await m.get('/classement', { cookie: '' })).text(), /Kodjo/);
  } finally { await m.fermer(); }
});
