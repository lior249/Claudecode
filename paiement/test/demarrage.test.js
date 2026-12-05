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

test('nouveau parcours : réserver, 7 tests (coaching confirmé), terminé + compte rendu, 2e coaching, suivi', async () => {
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
    assert.match(page, /Tes tests à envoyer/);
    assert.match(page, /prévu le samedi 12 décembre/);
    assert.match(page, /dm-etapes[\s\S]*Les tests[\s\S]*Coaching 1[\s\S]*Coaching 2[\s\S]*Suivi/);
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
    // Les 14 parties envoyées : le coaching 1 est confirmé tout seul (plus de BANANA13).
    page = await (await m.get('/parcours', moi)).text();
    assert.match(page, /Tes tests sont envoyés/);
    assert.match(page, /samedi 12 décembre/);
    // Kanban : Coaching 1, statut Confirmé, exercices faits.
    let k = await (await m.get('/admin/eleves', coach)).text();
    assert.match(k, /data-statut="confirme"[\s\S]*awa[\s\S]*Confirmé[\s\S]*Réservé : samedi 12 décembre[\s\S]*Exercices faits : 14\/14[\s\S]*Voir profil/);
    // Le coach voit les tests.
    page = await (await m.get(`/admin/gros-coachings/${E}`, coach)).text();
    assert.match(page, /Le texte rendu par Gemini pour le test 7/);
    // Terminé : le compte rendu est obligatoire, il part dans le chat et s'affiche dans Mon parcours.
    t = new Date(`${j5}T15:40:00Z`);
    r = await m.poster(`/admin/gros-coachings/${E}/valider`, { numero: '1', retour: 'kanban' }, coach);
    assert.match(decodeURIComponent(r.headers.get('location')), /compte rendu/);
    r = await m.poster(`/admin/gros-coachings/${E}/valider`, { numero: '1', retour: 'kanban', compte_rendu: 'Bon départ. Travaille tes accroches.' }, coach);
    assert.strictEqual(r.headers.get('location'), '/admin/eleves?fait=valide1');
    assert.strictEqual(m.parcours.get(E).etape, 4);
    page = await (await m.get('/parcours', moi)).text();
    assert.match(page, /Planifier le second coaching/);
    assert.match(page, /Compte rendu du coaching 1[\s\S]*Travaille tes accroches/);
    assert.match(await (await m.get('/remarques', moi)).text(), /Compte rendu du coaching 1[\s\S]*Travaille tes accroches/);
    k = await (await m.get('/admin/eleves', coach)).text();
    assert.match(k, /Coaching 2<\/b><small>1<\/small>[\s\S]*awa[\s\S]*Coaching 2 à planifier/);
    // Maintenance ouverte et 2e gros coaching à réserver.
    await m.poster('/admin/gros-coachings/dispo', { creneau: `${jourPlus(t, 6)}|b` }, coach);
    page = await (await m.get('/parcours/gros-coaching', moi)).text();
    assert.match(page, /Ton 2e gros coaching/);
    r = await m.poster('/parcours/gros-coaching', { creneau: `${jourPlus(t, 6)}|b` }, moi);
    assert.strictEqual(r.headers.get('location'), '/parcours');
    t = new Date(`${jourPlus(t, 6)}T18:05:00Z`);
    r = await m.poster(`/admin/gros-coachings/${E}/valider`, { numero: '2' }, coach);
    assert.strictEqual(r.headers.get('location'), '/admin/gros-coachings?fait=valide2');
    assert.match(await (await m.get('/parcours', moi)).text(), /Tes 2 coachings sont faits[\s\S]*Travaille tes accroches/);
    assert.match(await (await m.get('/admin/eleves', coach)).text(), /Suivi<\/b><small>1<\/small>[\s\S]*awa/);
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
    assert.match(page, /Le délai est passé[\s\S]*prévu le <b>vendredi 11 décembre/);
    assert.strictEqual((await m.get('/parcours/gros-coaching', lui)).headers.get('location'), '/parcours');
    // Le créneau se libère pour les autres.
    assert.ok(!(await (await m.get('/admin/gros-coachings', coach)).text()).includes('>bilal<br>'));
    // Kanban : en retard, le jour réservé ; le coach notifie l'absence dans le chat.
    let k = await (await m.get('/admin/eleves', coach)).text();
    assert.match(k, /data-statut="retard"[\s\S]*bilal[\s\S]*En retard[\s\S]*Jour réservé : vendredi 11 décembre[\s\S]*Notifier l&#39;absence|Notifier l'absence/);
    let r = await m.poster(`/admin/gros-coachings/${F}/prevenir`, {}, coach);
    assert.strictEqual(r.headers.get('location'), '/admin/eleves?fait=prevenu');
    assert.match(await (await m.get('/remarques', lui)).text(), /Coaching 1 manqué[\s\S]*Explique-moi ce qui s&#39;est passé|Coaching 1 manqué[\s\S]*Explique-moi ce qui s'est passé/);
    await m.poster('/parcours/demander', { texte: 'J\'étais malade.' }, lui);
    k = await (await m.get('/admin/eleves', coach)).text();
    assert.match(k, /Prévenu le[\s\S]*|Ce qu&#39;il a dit/);
    assert.match(k, /J&#39;étais malade|J'étais malade/);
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
    // Le Kanban : 3 colonnes.
    const k = await (await m.get('/admin/eleves', coach)).text();
    assert.strictEqual((k.match(/class="col-k"/g) || []).length, 3);
    assert.match(k, /Suivi<\/b><small>1<\/small>[\s\S]*gus/);
    assert.match(k, /Coaching 1<\/b><small>1<\/small>[\s\S]*awa[\s\S]*En cours[\s\S]*Tests 0\/14/);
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
  // Absent au coaching 1 : en retard ; le coach autorise, il replanifie ; le jour réservé au départ reste.
  assert.ok(dm.absent('444444', 1).etat);
  let e = dm.etat('444444');
  assert.deepStrictEqual([e.phase, e.annule_date, e.gros1_initiale], ['delai', '2026-12-12', '2026-12-12']);
  dm.autoriser('444444');
  dm.basculerDispo('2026-12-18', 'b');
  assert.ok(dm.reserver('444444', '2026-12-18', 'b').etat);
  e = dm.etat('444444');
  assert.deepStrictEqual([e.phase, e.gros1_initiale, e.prochain.date], ['pret', '2026-12-12', '2026-12-18']);
  t = new Date('2026-12-18T18:00:00Z');
  assert.ok(dm.valider('444444', 1, { compteRendu: 'Très bien.' }).etat);
  // Absent au coaching 2 : en retard, puis autorisé à replanifier.
  dm.basculerDispo('2026-12-23', 'a');
  assert.ok(dm.reserver('444444', '2026-12-23', 'a').etat);
  assert.strictEqual(dm.absent('444444', 2).etat.phase, 'delai2');
  assert.strictEqual(dm.etat('444444').annule2_date, '2026-12-23');
  assert.ok(dm.demander('444444', 'Panne de courant').etat);
  assert.strictEqual(dm.autoriser('444444').etat.phase, 'reserver2');
  assert.strictEqual(dm.etat('444444').compte_rendu1, 'Très bien.');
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
    assert.match(page, /Replanifier mon coaching/);
    r = await m.poster('/parcours/demander', { retour: 'chat', texte: '' }, lui);
    assert.strictEqual(r.headers.get('location'), '/remarques?fait=demande');
    page = await (await m.get('/remarques', lui)).text();
    assert.match(page, /titre-b">Replanifier mon coaching/);
    assert.ok(!page.includes('<button type="submit">Replanifier mon coaching'));
  } finally { await m.fermer(); }
});
