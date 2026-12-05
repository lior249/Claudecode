'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { monter, configTest, cookieSession, ADMIN } = require('./aide');
const { ouvrirBase } = require('../src/db');
const { creerParcours } = require('../src/parcours');
const { creerDemarrage } = require('../src/demarrage');

const E = '700000000000000501';
const F = '700000000000000502';
const jourPlus = (d, n) => new Date(d.getTime() + n * 864e5).toISOString().slice(0, 10);
const coach = { cookie: cookieSession(ADMIN, 'coach') };
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');

test('lancement : les élèves déjà là passent en maintenance, les nouveaux commencent le nouveau parcours', () => {
  const db = ouvrirBase(':memory:');
  const config = configTest({ PARCOURS_OVM: 'oui' });
  let t = new Date('2026-12-07T10:00:00Z');
  const parcours = creerParcours({ db, config, maintenant: () => t });
  parcours.assurer('111111', { pseudo: 'ancien', entree: '2026-11-01T10:00:00Z' });
  const dm = creerDemarrage({ db, config, parcours, maintenant: () => t });
  parcours.demarrage = dm;
  assert.strictEqual(parcours.get('111111').etape, 4);
  assert.strictEqual(dm.etat('111111'), null);
  // Un ancien payeur qui ouvre le site plus tard : maintenance aussi.
  parcours.assurer('222222', { pseudo: 'ancien2', entree: '2026-10-01T10:00:00Z' });
  assert.strictEqual(parcours.get('222222').etape, 4);
  // Un nouvel élève : coaching de démarrage à réserver.
  t = new Date('2026-12-08T10:00:00Z');
  parcours.assurer('333333', { pseudo: 'nouveau', entree: t.toISOString() });
  assert.strictEqual(dm.etat('333333').phase, 'reserver1');
  assert.strictEqual(parcours.tache('333333').cle, 'demarrage-reserver');
  // Le lancement ne se refait pas.
  const dm2 = creerDemarrage({ db, config, parcours, maintenant: () => t });
  assert.strictEqual(dm2.depuis, dm.depuis);
});

test('nouveau parcours : réserver, 7 tests, BANANA13, validation du coach, 2e gros coaching', async () => {
  let t = new Date('2026-12-07T10:00:00Z');
  const m = await monter({ config: configTest({ PARCOURS_OVM: 'oui' }), maintenant: () => t });
  try {
    const moi = { cookie: cookieSession(E, 'awa') };
    m.parcours.assurer(E, { pseudo: 'awa' });
    assert.strictEqual((await m.get('/parcours', moi)).headers.get('location'), '/parcours/gros-coaching');
    let page = await (await m.get('/parcours/gros-coaching', moi)).text();
    assert.match(page, /pas encore ouvert de créneau/);
    // Le coach ouvre le jeudi (J+5) de 14 h à 16 h.
    const j5 = jourPlus(t, 5);
    await m.poster('/admin/gros-coachings/dispo', { creneau: `${j5}|a` }, coach);
    await m.poster('/admin/gros-coachings/dispo', { creneau: `${jourPlus(t, 2)}|a` }, coach);
    page = await (await m.get('/parcours/gros-coaching', moi)).text();
    assert.match(page, /case libre/);
    assert.ok(!page.includes(`${jourPlus(t, 2)}|a`), 'les 4 premiers jours ne sont pas proposés');
    let r = await m.poster('/parcours/gros-coaching', { creneau: `${jourPlus(t, 2)}|a` }, moi);
    assert.match(decodeURIComponent(r.headers.get('location')), /entre 4 et 8 jours/);
    r = await m.poster('/parcours/gros-coaching', { creneau: `${j5}|a` }, moi);
    assert.strictEqual(r.headers.get('location'), '/parcours?fait=reserve');
    page = await (await m.get('/parcours', moi)).text();
    assert.match(page, /Les 7 tests/);
    assert.match(page, /dans 5 jours/);
    assert.match(await (await m.get('/profil', moi)).text(), /Ton coaching est réservé pour le samedi 12 décembre, dans 5 jours\./);
    // Une partie : le texte de Gemini et une photo.
    const envoi = await fetch(`${m.base}/api/demarrage/fichier`, { method: 'POST', headers: { ...moi, 'Content-Type': 'image/png' }, body: PNG });
    const { nom } = await envoi.json();
    assert.ok(nom);
    r = await m.poster('/parcours/test/1/1', { texte: 'court', fichiers: nom }, moi);
    assert.match(decodeURIComponent(r.headers.get('location')), /texte complet/);
    for (let n = 1; n <= 7; n += 1) for (const pa of [1, 2]) {
      r = await m.poster(`/parcours/test/${n}/${pa}`, { texte: `Le texte rendu par Gemini pour le test ${n}.`, fichiers: nom }, moi);
      assert.ok(!/erreur/.test(r.headers.get('location')), r.headers.get('location'));
    }
    assert.match(await (await m.get('/parcours', moi)).text(), /14 \/ 14/);
    // Confirmer : capture + BANANA13.
    const img = await (await fetch(`${m.base}/api/parcours/image`, { method: 'POST', headers: { ...moi, 'Content-Type': 'image/png' }, body: PNG })).json();
    r = await m.poster('/parcours/confirmer', { mot: 'banana13', capture: img.nom }, moi);
    assert.match(decodeURIComponent(r.headers.get('location')), /pas le bon mot-clé/);
    r = await m.poster('/parcours/confirmer', { mot: 'BANANA13', capture: img.nom }, moi);
    assert.strictEqual(r.headers.get('location'), '/parcours?fait=confirme');
    assert.match(await (await m.get('/parcours', moi)).text(), /Ton coach est notifié/);
    // Le coach voit les tests et le jour J valide l'étape.
    page = await (await m.get(`/admin/gros-coachings/${E}`, coach)).text();
    assert.match(page, /Le texte rendu par Gemini pour le test 7/);
    assert.match(page, /BANANA13 reçu/);
    t = new Date(`${j5}T15:40:00Z`);
    page = await (await m.get('/admin/gros-coachings', coach)).text();
    assert.match(page, /Valider l&#39;étape de awa|Valider l'étape de awa/);
    r = await m.poster(`/admin/gros-coachings/${E}/valider`, { numero: '1' }, coach);
    assert.strictEqual(r.headers.get('location'), '/admin/gros-coachings?fait=valide1');
    assert.strictEqual(m.parcours.get(E).etape, 4);
    // Maintenance ouverte et 2e gros coaching à réserver.
    await m.poster('/admin/gros-coachings/dispo', { creneau: `${jourPlus(t, 6)}|b` }, coach);
    page = await (await m.get('/parcours/gros-coaching', moi)).text();
    assert.match(page, /Ton 2e gros coaching/);
    r = await m.poster('/parcours/gros-coaching', { creneau: `${jourPlus(t, 6)}|b` }, moi);
    assert.strictEqual(r.headers.get('location'), '/parcours');
    t = new Date(`${jourPlus(t, 6)}T18:05:00Z`);
    r = await m.poster(`/admin/gros-coachings/${E}/valider`, { numero: '2' }, coach);
    assert.strictEqual(r.headers.get('location'), '/admin/gros-coachings?fait=valide2');
  } finally { await m.fermer(); }
});

test('délai dépassé : coaching annulé, demande dans le chat, le coach autorise', async () => {
  let t = new Date('2026-12-07T10:00:00Z');
  const m = await monter({ config: configTest({ PARCOURS_OVM: 'oui' }), maintenant: () => t });
  try {
    const lui = { cookie: cookieSession(F, 'bilal') };
    m.parcours.assurer(F, { pseudo: 'bilal' });
    const j4 = jourPlus(t, 4);
    await m.poster('/admin/gros-coachings/dispo', { creneau: `${j4}|b` }, coach);
    await m.poster('/parcours/gros-coaching', { creneau: `${j4}|b` }, lui);
    // Le jour du coaching arrive sans BANANA13.
    t = new Date(`${j4}T08:00:00Z`);
    let page = await (await m.get('/parcours', lui)).text();
    assert.match(page, /Le délai que tu avais choisi pour ton coaching est passé/);
    assert.strictEqual((await m.get('/parcours/gros-coaching', lui)).headers.get('location'), '/parcours');
    // Le créneau se libère pour les autres.
    assert.ok(!(await (await m.get('/admin/gros-coachings', coach)).text()).includes('>bilal<br>'));
    await m.poster('/parcours/demander', { texte: 'J\'étais malade.' }, lui);
    page = await (await m.get('/admin/gros-coachings', coach)).text();
    assert.match(page, /Délai dépassé[\s\S]*J&#39;étais malade|Délai dépassé[\s\S]*J'étais malade/);
    await m.poster(`/admin/gros-coachings/${F}/autoriser`, {}, coach);
    assert.strictEqual((await m.get('/parcours', lui)).headers.get('location'), '/parcours/gros-coaching');
  } finally { await m.fermer(); }
});

test('maintenance : 10 minutes de 21 h à 23 h, 4 par semaine au plus, 4 heures avant, ouverte après le démarrage', async () => {
  const { fauxOAuth, ROLES } = require('./aide');
  let t = new Date('2026-12-07T10:00:00Z'); // lundi
  const G = '700000000000000503';
  const cfg = configTest({ PARCOURS_OVM: 'oui' });
  assert.deepStrictEqual(cfg.coaching.creneaux, ['21:00', '21:10', '21:20', '21:30', '21:40', '21:50', '22:00', '22:10', '22:20', '22:30', '22:40', '22:50']);
  const m = await monter({ config: cfg, maintenant: () => t, oauth: fauxOAuth({ [E]: [ROLES.elite], [G]: [ROLES.elite] }) });
  try {
    const moi = { cookie: cookieSession(E, 'awa') };
    // Nouveau parcours : pas encore de maintenance.
    m.parcours.assurer(E, { pseudo: 'awa' });
    assert.match(await (await m.get('/coaching', moi)).text(), /s&#39;ouvrent quand ton coach|s'ouvrent quand ton coach/);
    // Un ancien élève (déjà en maintenance) réserve.
    const lui = { cookie: cookieSession(G, 'gus') };
    m.parcours.assurer(G, { pseudo: 'gus', entree: '2026-11-20T00:00:00Z' });
    assert.strictEqual(m.parcours.get(G).etape, 4);
    let page = await (await m.get('/coaching', lui)).text();
    assert.match(page, /Coachings de maintenance/);
    assert.match(page, /2 par semaine conseillées, 4 au maximum/);
    for (const j of ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']) {
      const r = await m.poster('/coaching/maintenance', { creneau: `${j}|21:10` }, lui);
      assert.strictEqual(r.headers.get('location'), '/coaching?ok=maintenance', j);
    }
    let r = await m.poster('/coaching/maintenance', { creneau: '2026-12-11|21:10' }, lui);
    assert.match(decodeURIComponent(r.headers.get('location')), /c'est le maximum/);
    r = await m.poster('/coaching/maintenance', { creneau: '2026-12-14|22:50' }, lui);
    assert.strictEqual(r.headers.get('location'), '/coaching?ok=maintenance', 'la semaine suivante repart à 0');
    // Moins de 4 heures avant : refusé.
    t = new Date('2026-12-15T19:00:00Z');
    r = await m.poster('/coaching/maintenance', { creneau: '2026-12-15|21:00' }, lui);
    assert.match(decodeURIComponent(r.headers.get('location')), /4 heures avant/);
    page = await (await m.get('/coaching', lui)).text();
    assert.match(page, /Mes séances/);
    // Le Kanban : 5 colonnes.
    const k = await (await m.get('/admin/eleves', coach)).text();
    for (const c of ['Formation en cours', 'Prêt pour le coaching de démarrage', 'Délai dépassé', '2e gros coaching', 'Maintenance']) assert.ok(k.includes(c), c);
    assert.match(k, /Maintenance<\/b><small>1<\/small>[\s\S]*gus/);
    assert.match(k, /Formation en cours<\/b><small>1<\/small>[\s\S]*awa/);
  } finally { await m.fermer(); }
});

test('gros coaching : à valider 30 minutes avant la fin', () => {
  const db = ouvrirBase(':memory:');
  const config = configTest({ PARCOURS_OVM: 'oui' });
  let t = new Date('2026-12-07T10:00:00Z');
  const parcours = creerParcours({ db, config, maintenant: () => t });
  const dm = creerDemarrage({ db, config, parcours, maintenant: () => t });
  parcours.demarrage = dm;
  parcours.assurer('444444', { pseudo: 'kodjo' });
  dm.basculerDispo('2026-12-12', 'a');
  assert.ok(dm.reserver('444444', '2026-12-12', 'a').etat);
  db.prepare("UPDATE demarrage SET banana_le = ? WHERE discord_id = '444444'").run(t.toISOString());
  t = new Date('2026-12-12T15:29:00Z');
  assert.strictEqual(dm.aValider().length, 0);
  t = new Date('2026-12-12T15:30:00Z');
  assert.deepStrictEqual(dm.aValider().map((e) => e.discord_id), ['444444']);
});

test('chat : bulles, « Vu », réponse du coach dans le même fil, demande du coaching de démarrage', async () => {
  let t = new Date('2026-12-07T10:00:00Z');
  const m = await monter({ config: configTest({ PARCOURS_OVM: 'oui' }), maintenant: () => t });
  try {
    const lui = { cookie: cookieSession(F, 'bilal') };
    m.parcours.assurer(F, { pseudo: 'bilal' });
    let page = await (await m.get('/remarques', lui)).text();
    assert.match(page, /Envoyer un message/);
    assert.match(page, /Demander de l&#39;aide|Demander de l'aide/);
    assert.ok(!page.includes('Demander le coaching de démarrage'));
    let r = await m.poster('/remarques/ecrire', { texte: 'Bonjour coach, une question sur le test 3.' }, lui);
    assert.strictEqual(r.headers.get('location'), '/remarques');
    page = await (await m.get('/remarques', lui)).text();
    assert.match(page, /bulle moi[^>]*>[\s\S]*une question sur le test 3/);
    assert.ok(!/<b>Vu<\/b>/.test(page), 'pas encore vu');
    // Le coach ouvre la conversation, puis répond.
    assert.match(await (await m.get('/admin/chat', coach)).text(), /bilal[\s\S]*pastille">1</);
    assert.match(await (await m.get(`/admin/chat/${F}`, coach)).text(), /une question sur le test 3/);
    r = await m.poster(`/admin/chat/${F}`, { texte: 'Regarde la leçon 2, puis renvoie.' }, coach);
    assert.strictEqual(r.headers.get('location'), `/admin/chat/${F}`);
    page = await (await m.get('/remarques', lui)).text();
    assert.match(page, /<b>Vu<\/b>/);
    assert.match(page, /bulle lui[^>]*>[\s\S]*Regarde la leçon 2/);
    assert.match(await (await m.get(`/admin/chat/${F}`, coach)).text(), /Regarde la leçon 2[\s\S]*<b>Vu<\/b>/);
    // Délai dépassé : la demande se fait depuis le chat.
    const j4 = jourPlus(t, 4);
    await m.poster('/admin/gros-coachings/dispo', { creneau: `${j4}|a` }, coach);
    await m.poster('/parcours/gros-coaching', { creneau: `${j4}|a` }, lui);
    t = new Date(`${j4}T09:00:00Z`);
    page = await (await m.get('/remarques', lui)).text();
    assert.match(page, /Demander le coaching de démarrage/);
    r = await m.poster('/parcours/demander', { retour: 'chat', texte: '' }, lui);
    assert.strictEqual(r.headers.get('location'), '/remarques?fait=demande');
    page = await (await m.get('/remarques', lui)).text();
    assert.match(page, /titre-b">Demander le coaching de démarrage/);
    assert.ok(!page.includes('<button type="submit">Demander le coaching de démarrage'));
  } finally { await m.fermer(); }
});
