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

// Les résultats arrivent de Floh (Discord) : le classement est public, ouvert à tous ceux qui ont un résultat validé.
test('classement public : résultats envoyés par Floh, clubs, ordre par dollars, profil public', async () => {
  const m = await monter();
  try {
    const envoyer = (corps, cle = 'cle-floh-test') => fetch(`${m.base}/api/floh/resultats`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cle}` }, body: JSON.stringify(corps) });
    assert.strictEqual((await envoyer({ resultats: [] }, 'mauvaise')).status, 401);
    const r = (message, discord, pseudo, niveau, vues, abonnes, dollars, jour) => ({ message_id: message, discord_id: discord, pseudo, niveau, vues, abonnes, dollars, poste_le: `${jour}T10:00:00Z`, valide_le: `${jour}T12:00:00Z` });
    const rep = await (await envoyer({ resultats: [
      r('10001', '20001', 'Kodjo', 'accompagnement', 3400000, 2000, 9800, '2026-12-01'),
      r('10002', '20002', 'Awa', 'community', 1250000, 900, 4210, '2026-12-02'),
      r('10003', '20003', 'Esi', 'gratuit', 45872, 600, 0, '2026-12-03'),
      r('10004', '20001', 'Kodjo', 'accompagnement', 100000, 100, 600, '2026-12-02'),
    ] })).json();
    assert.strictEqual(rep.recus, 4);
    // Sans connexion : la page est visible.
    const page = await (await m.get('/classement', { cookie: '' })).text();
    assert.match(page, /14 610 \$/, 'total généré dans OVM Space');
    assert.match(page, /Se connecter/);
    const ordre = ['Kodjo', 'Awa', 'Esi'].map((n) => page.indexOf(`>${n}</span>`));
    assert.ok(ordre.every((x, i) => x > 0 && (i === 0 || x > ordre[i - 1])), `ordre ${ordre}`);
    assert.match(page, /Le record OVM Space[\s\S]*9 <em>800<\/em>[\s\S]*Kodjo<\/b> · une seule vidéo/, 'le record en une vidéo');
    assert.match(page, /Kodjo<\/span> <span class="o-cl" title="10K Club">💎/);
    assert.match(page, /<b>1<\/b><span>💎 10K Club<\/span>[\s\S]*<b>1<\/b><span>🔥 5K Club et \+<\/span>[\s\S]*<b>2<\/b><span>🐐 GOAT et \+/);
    assert.match(page, /Les plus grosses vidéos[\s\S]*Kodjo[\s\S]*3,4M vues/);
    assert.match(page, /niv-accompagnement">Kodjo/);
    // Profil public.
    const profil = await (await m.get('/classement/20001', { cookie: '' })).text();
    assert.match(profil, /10 400 \$/);
    assert.match(profil, /2 résultats validés/);
    assert.strictEqual((await m.get('/classement/99999', { cookie: '' })).status, 404);
    // Validation annulée sur Discord : le résultat sort.
    await envoyer({ resultats: [{ message_id: '10004', statut: 'retire' }] });
    assert.match(await (await m.get('/classement/20001', { cookie: '' })).text(), /9 800 \$/);
    // Synchro complète : ce qui n'est pas renvoyé disparaît.
    assert.deepStrictEqual(await (await envoyer({ complet: true, resultats: [r('10002', '20002', 'Awa', 'community', 1250000, 900, 4210, '2026-12-02')] })).json(), { recus: 1, erreurs: 0 });
    assert.doesNotMatch(await (await m.get('/classement', { cookie: '' })).text(), /Kodjo/);
  } finally { await m.fermer(); }
});
