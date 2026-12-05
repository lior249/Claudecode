'use strict';

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const { monter, configTest, signerWebhook, SECRET_WEBHOOK, cookieSession, VISITEUR } = require('./aide');
const { signatureValide, creerClientSaspay } = require('../src/saspay');
const { jetonMembre, lireJetonMembre } = require('../src/liens');

const ref = (s) => s.metadata.ref;

test('signature webhook SasPay : valide, falsifiée, trop vieille', () => {
  const corps = '{"event":"transaction.success"}';
  const h = signerWebhook(corps);
  assert.ok(signatureValide(Buffer.from(corps), h['X-Webhook-Signature'], h['X-Webhook-Timestamp'], SECRET_WEBHOOK));
  assert.ok(!signatureValide(Buffer.from(`${corps} `), h['X-Webhook-Signature'], h['X-Webhook-Timestamp'], SECRET_WEBHOOK));
  const vieux = signerWebhook(corps, Math.floor(Date.now() / 1000) - 600);
  assert.ok(!signatureValide(Buffer.from(corps), vieux['X-Webhook-Signature'], vieux['X-Webhook-Timestamp'], SECRET_WEBHOOK));
});

test('jeton de renouvellement infalsifiable', () => {
  const j = jetonMembre('awa@example.com', 'x'.repeat(40));
  assert.strictEqual(lireJetonMembre(j, 'x'.repeat(40)), 'awa@example.com');
  const faux = `${Buffer.from('autre@example.com').toString('base64url')}.${j.split('.')[1]}`;
  assert.strictEqual(lireJetonMembre(faux, 'x'.repeat(40)), null);
});

test('Community : accueil → connexion Discord → formulaire → SasPay → statut → rôle donné tout seul → guide Whop', async () => {
  const paiements = [];
  const m = await monter({ surPaiement: async (membre, cmd) => paiements.push([membre, cmd]) });
  try {
    // overmaxx.online : la page de vente (VSL + Rejoindre → /form), même connecté ; /form → Space ou Elite.
    for (const cookie of ['', undefined]) {
      const vente = await (await m.get('/', cookie === undefined ? {} : { cookie })).text();
      assert.match(vente, /video-vide[\s\S]*href="\/form"[^>]*>Rejoindre<[\s\S]*href="\/space"/);
      assert.doesNotMatch(vente, /Bienvenue, visiteur|Ouvrir mon espace/);
    }
    const offres = await (await m.get('/form', { cookie: '' })).text();
    assert.match(offres, /Accompagnement personnalisé[\s\S]*497[\s\S]*href="\/coaching\/elite"[\s\S]*Formation[\s\S]*30[\s\S]*href="\/community\/paiement"/, 'accompagnement à gauche, formation à droite (paiement Space direct)');
    assert.match(offres, /href="https:\/\/discord\.gg\/tcB8C939QD"[^>]*>Rejoindre le Discord gratuit/);
    // /space : l'entrée des membres (connexion, puis leur espace).
    const accueil = await (await m.get('/space', { cookie: '' })).text();
    assert.match(accueil, /Bienvenue sur Overmaxx/);
    assert.ok(accueil.includes('href="/connexion?retour=%2Fapp"'), 'Se connecter, puis son espace');
    assert.ok(accueil.indexOf('video-vide') < accueil.indexOf('Rejoindre le Discord'), 'la vidéo au-dessus des boutons');
    assert.ok(accueil.indexOf('Rejoindre le Discord') < accueil.indexOf('Déjà membre ?') && accueil.indexOf('Déjà membre ?') < accueil.indexOf('>Se connecter<'), 'Rejoindre le Discord, puis « Déjà membre ? » Se connecter');
    assert.match(accueil, /<a class="bouton" href="https:\/\/discord\.gg\/test" data-tuto-bob>/, 'Rejoindre le Discord en blanc');
    assert.match(accueil, /<a class="bouton secondaire" href="\/connexion\?retour=%2Fapp"/, 'Se connecter en transparent');
    assert.match(accueil, /Rejoindre le Discord/);
    assert.match(await (await m.get('/connexion?retour=%2Fapp', { cookie: '' })).text(), /<h1>Se connecter à Overmaxx<\/h1>/);
    assert.strictEqual((await m.get('/connexion?retour=%2Fapp')).headers.get('location'), '/app', 'déjà connecté');
    const sansProgramme = await (await m.get('/space')).text();
    assert.match(sansProgramme, /Bienvenue, visiteur/);
    assert.match(sansProgramme, /Rejoindre Overmaxx Space[\s\S]*Postuler à l'Elite/);
    assert.strictEqual((await m.get('/app')).headers.get('location'), '/space', 'pas encore de programme : l\'entrée des membres');
    assert.ok(accueil.includes('href="https://discord.gg/test"'));
    assert.match(accueil, /video-vide/, 'emplacement vidéo réservé tant que WISTIA_ACCUEIL est vide');
    // Toutes les pages sauf l'accueil (et le formulaire de candidature) demandent le compte Discord.
    for (const chemin of ['/community', '/community/paiement', '/community/renouveler', '/coaching/elite/renouveler', '/reduction']) {
      assert.match(await (await m.get(chemin, { cookie: '' })).text(), /Connecte ton compte Discord/, chemin);
    }
    assert.match(await (await m.poster('/community/paiement', { nom: 'X', email: 'x@example.com' }, { cookie: '' })).text(), /Connecte ton compte Discord/);
    assert.strictEqual(m.saspay.derniere(), undefined, 'aucun paiement sans connexion');
    assert.match(await (await m.get('/community')).text(), /Mobile money/);
    assert.strictEqual((await m.get('/paiement')).headers.get('location'), '/community/paiement');

    const res = await m.poster('/community/paiement', { nom: 'Awa Sossou', email: 'Awa@Example.com' });
    assert.strictEqual(res.status, 303);
    const s = m.saspay.derniere();
    assert.strictEqual(s.amount, '19679.00', 'Space : 30 €/mois');
    assert.deepStrictEqual({ ...s.metadata, ref: undefined }, { ref: undefined, type: 'inscription', programme: 'community' });

    assert.match(await (await m.get(`/confirmation/${ref(s)}`)).text(), /Vérification du paiement/);
    assert.strictEqual((await m.etat(ref(s))).etat, 'en_attente');
    m.saspay.payer(s.id);
    const e = await m.etat(ref(s));
    assert.strictEqual(e.redirection, `/acces/${ref(s)}`);

    const guide = await (await m.get(e.redirection)).text();
    assert.match(guide, /awa@example\.com/);
    assert.match(guide, /whop\.com\/checkout\/plan_com/);
    assert.match(guide, /Discord connecté/, 'payé en étant connecté : plus besoin de /lier');
    assert.doesNotMatch(guide, /\/lier [A-Z2-9]{6}/);

    const membre = m.db.prepare('SELECT * FROM membres').get();
    assert.strictEqual(membre.discord_id, VISITEUR, 'membre relié au compte Discord qui a payé');
    await new Promise((r) => setImmediate(r));
    assert.strictEqual(paiements.length, 1, 'Floh prévenu une seule fois (rôle donné tout de suite)');
    assert.strictEqual(paiements[0][0].discord_id, VISITEUR);
    assert.strictEqual(paiements[0][1].type, 'inscription');
    await m.etat(ref(s));
    assert.strictEqual(paiements.length, 1);
    assert.strictEqual(membre.programme, 'community');
    assert.strictEqual(membre.prix_renouvellement, '19679.00');
    const jours = (new Date(membre.acces_jusqu_au) - Date.now()) / 86400000;
    assert.ok(jours > 29.9 && jours <= 30);

    // Réinscription tant que l'accès est actif : refusée, renvoi vers le renouvellement.
    const re = await m.poster('/community/paiement', { nom: 'Awa', email: 'awa@example.com' });
    assert.strictEqual(re.status, 409);
    assert.match(await re.text(), /déjà un accès actif.*href="\/community\/renouveler"/);
    // Renouvellement : l'abonnement est retrouvé grâce au compte Discord connecté (email verrouillé).
    const renouv = await (await m.get('/community/renouveler')).text();
    assert.match(renouv, /value="awa@example\.com"[^>]*readonly|readonly[^>]*value="awa@example\.com"/);
    assert.strictEqual((await m.poster('/community/renouveler', { nom: 'Awa', email: 'autre@example.com' })).status, 303);
    assert.strictEqual(m.saspay.derniere().customer_email, 'awa@example.com');
  } finally { await m.fermer(); }
});

test('prix mensuel unique et réductions de club : GOAT −50 %, 5K −75 %, 10K −100 % (rien à payer)', async () => {
  const m = await monter();
  try {
    await m.poster('/community/paiement', { nom: 'Awa', email: 'awa@example.com' });
    m.saspay.payer(m.saspay.derniere().id);
    await m.etat(ref(m.saspay.derniere()));
    const avant = new Date(m.db.prepare('SELECT acces_jusqu_au a FROM membres').get().a);

    const page = await (await m.get('/community/renouveler')).text();
    assert.match(page, /19\s?679/);
    assert.match(page, /Mobile money[\s\S]*Carte bancaire/, 'les deux moyens de paiement');
    const res = await m.poster('/community/renouveler', { nom: 'Awa', email: 'pirate@example.com', m: jetonMembre('awa@example.com', m.config.secretApp) });
    assert.strictEqual(res.status, 303);
    const s = m.saspay.derniere();
    assert.strictEqual(s.amount, '19679.00');
    assert.strictEqual(s.customer_email, 'awa@example.com');
    m.saspay.payer(s.id);
    assert.strictEqual((await m.etat(ref(s))).redirection, `/renouvele/${ref(s)}`);
    const apres = new Date(m.db.prepare('SELECT acces_jusqu_au a FROM membres').get().a);
    assert.strictEqual(apres - avant, 30 * 86400000);

    // Page réduction : pas encore de club.
    assert.match(await (await m.get('/reduction')).text(), /Pas encore de club/);
    // GOAT : code personnel, refusé pour un autre compte, puis appliqué.
    const goat = m.commandes.codeReduction(VISITEUR, 'goat');
    assert.match(goat.code, /^GOAT-[A-Z2-9]{6}$/);
    assert.strictEqual(m.commandes.codeReduction(VISITEUR, 'goat').code, goat.code, 'un seul code par palier');
    assert.strictEqual(m.commandes.appliquerCode(goat.code, 'autre').ok, false);
    const r = await m.poster('/reduction', { code: goat.code });
    assert.strictEqual(r.status, 200);
    assert.match(await r.text(), /Réduction appliquée/);
    await m.poster('/community/renouveler', { nom: 'Awa', email: 'awa@example.com' });
    assert.strictEqual(m.saspay.derniere().amount, '9840.00', 'GOAT : −50 %');
    // 5K : −75 % au total.
    m.commandes.appliquerCode(m.commandes.codeReduction(VISITEUR, '5k').code, VISITEUR);
    assert.match(await (await m.get('/community/renouveler')).text(), /4\s?920[\s\S]*−75 %/);
    await m.poster('/community/renouveler', { nom: 'Awa', email: 'awa@example.com' });
    assert.strictEqual(m.saspay.derniere().amount, '4920.00', '5K : −75 %');
    // 10K : rien à payer.
    m.commandes.appliquerCode(m.commandes.codeReduction(VISITEUR, '10k').code, VISITEUR);
    assert.match(await (await m.get('/community/renouveler')).text(), /Rien à payer/);
    assert.strictEqual((await m.poster('/community/renouveler', { nom: 'Awa', email: 'awa@example.com' })).status, 409);
  } finally { await m.fermer(); }
});

test('après expiration : membre Free, renouvellement refusé, il peut reprendre Space', async () => {
  const m = await monter();
  try {
    await m.poster('/community/paiement', { nom: 'Awa', email: 'awa@example.com' });
    m.saspay.payer(m.saspay.derniere().id);
    await m.etat(ref(m.saspay.derniere()));
    m.db.prepare("UPDATE membres SET acces_jusqu_au = '2020-01-01T00:00:00.000Z', statut = 'expire'").run();
    const res = await m.poster('/community/renouveler', { nom: 'Awa', email: 'awa@example.com' });
    assert.strictEqual(res.status, 404);
    assert.match(await res.text(), /membre Free/);
    m.db.prepare("UPDATE membres SET whop_membership_id = 'mem_old'").run();
    assert.strictEqual((await m.poster('/community/paiement', { nom: 'Awa', email: 'awa@example.com' })).status, 303);
    assert.strictEqual(m.saspay.derniere().amount, '19679.00');
    m.saspay.payer(m.saspay.derniere().id);
    await m.etat(ref(m.saspay.derniere()));
    const mb = m.db.prepare('SELECT * FROM membres').get();
    assert.strictEqual(mb.statut, 'actif');
    assert.strictEqual(mb.whop_membership_id, null);
  } finally { await m.fermer(); }
});

test('Elite : 497 € pour 2 mois par lien personnel, puis 30 €/mois pour garder le rôle', async () => {
  const m = await monter({ config: configTest({ TALLY_FORM_ID: 'abc123', WISTIA_VSL_ELITE: 'vsl1234567' }) });
  try {
    const cand = await (await m.get('/coaching/elite')).text();
    assert.match(cand, /Présente-toi/, 'formulaire maison directement sur la page');
    assert.doesNotMatch(cand, /Quel est ton pseudo Discord \?/, 'le Discord est relié après le formulaire');
    assert.doesNotMatch(cand, /326\s?011/, 'pas de prix avant la validation');
    assert.strictEqual((await m.get('/coaching/elite/paiement/inventeAAAAAAAAAAAAAAAAAA')).status, 404);

    const { lien } = m.commandes.creerInvitation('Koffi');
    const chemin = new URL(lien).pathname;
    // L'accompagnement se paie uniquement par carte : pas de formulaire mobile money.
    const pagePaiement = await (await m.get(chemin)).text();
    assert.match(pagePaiement, /326/);
    assert.match(pagePaiement, /Carte bancaire/);
    assert.doesNotMatch(pagePaiement, /Mobile money|name="telephone"/);
    const avant = m.saspay.derniere();
    assert.strictEqual((await m.poster(chemin, { nom: 'Koffi', email: 'koffi@example.com' })).status, 303);
    assert.strictEqual(m.saspay.derniere(), avant, 'aucun paiement mobile money lancé');

    // La logique interne (2 mois, puis 30 €/mois) reste la même.
    await m.commandes.demarrer({ programme: 'elite', type: 'inscription', email: 'koffi@example.com', nom: 'Koffi', invitationToken: chemin.split('/').pop(), discordId: '400000000000000099', discordPseudo: 'koffi' });
    const s = m.saspay.derniere();
    assert.strictEqual(s.amount, '326011.00');
    m.saspay.payer(s.id);
    await m.etat(ref(s));
    const mb = m.db.prepare("SELECT * FROM membres WHERE programme = 'elite'").get();
    const jours = (new Date(mb.acces_jusqu_au) - Date.now()) / 86400000;
    assert.ok(jours > 59.9 && jours <= 60, '2 mois');

    // Garder le rôle Elite : 30 €/mois, par carte aussi.
    const renouv = await (await m.get('/coaching/elite/renouveler')).text();
    assert.match(renouv, /Garder mon rôle Elite[\s\S]*19\s?679/);
    assert.doesNotMatch(renouv, /Mobile money/);
    assert.strictEqual((await m.poster('/coaching/elite/renouveler', { nom: 'Koffi', email: 'koffi@example.com' })).status, 303);
    assert.strictEqual(m.saspay.derniere(), s, 'aucun paiement mobile money lancé');
  } finally { await m.fermer(); }
});

test('paiement non conforme ou échoué : aucun accès', async () => {
  for (const opts of [{ montantPaye: '100.00' }, { devise: 'XAF' }]) {
    const { fauxSaspay } = require('./aide');
    const m = await monter({ saspay: fauxSaspay(opts) });
    try {
      await m.poster('/community/paiement', { nom: 'Awa', email: 'awa@example.com' });
      m.saspay.payer(m.saspay.derniere().id);
      assert.strictEqual((await m.etat(ref(m.saspay.derniere()))).etat, 'echec');
      assert.strictEqual(m.db.prepare('SELECT COUNT(*) n FROM membres').get().n, 0);
    } finally { await m.fermer(); }
  }
});

test('webhook SasPay seul : accès créé ; webhook non signé refusé', async () => {
  const m = await monter();
  try {
    await m.poster('/community/paiement', { nom: 'Koffi', email: 'koffi@example.com' });
    const s = m.saspay.derniere();
    m.saspay.payer(s.id);
    const corps = JSON.stringify({ event: 'transaction.success', data: { id: s.transaction, type: 'PAIEMENT' } });
    assert.strictEqual((await fetch(`${m.base}/webhooks/saspay`, { method: 'POST', headers: signerWebhook(corps), body: corps })).status, 200);
    assert.strictEqual(m.db.prepare('SELECT COUNT(*) n FROM membres').get().n, 1);
    const faux = await fetch(`${m.base}/webhooks/saspay`, { method: 'POST', headers: { 'X-Webhook-Signature': 'x', 'X-Webhook-Timestamp': '1' }, body: corps });
    assert.strictEqual(faux.status, 401);
  } finally { await m.fermer(); }
});

test('connexion Discord après paiement : membre relié et ajouté au serveur avec son rôle', async () => {
  const m = await monter();
  try {
    await m.poster('/community/paiement', { nom: 'Awa', email: 'awa@example.com' });
    const s = m.saspay.derniere();
    m.saspay.payer(s.id);
    await m.etat(ref(s));
    const lier = await m.get(`/discord/lier/${ref(s)}`);
    const state = new URL(lier.headers.get('location')).searchParams.get('state');
    const cb = await m.get(`/discord/callback?code=abc&state=${encodeURIComponent(state)}`);
    assert.strictEqual(cb.headers.get('location'), `/acces/${ref(s)}`);
    assert.match(cb.headers.get('set-cookie'), /ovx_session=/);
    assert.strictEqual(m.db.prepare('SELECT discord_id d FROM membres').get().d, '400000000000000001');
    assert.deepStrictEqual(m.oauth.ajouts, [['400000000000000001', [m.config.offres.community.roleDiscord]]]);
    assert.match(await (await m.get(`/acces/${ref(s)}`)).text(), /Discord connecté/);
    // state falsifié refusé
    assert.strictEqual((await m.get('/discord/callback?code=abc&state=faux.faux')).status, 400);
  } finally { await m.fermer(); }
});

test('candidature Tally : signature vérifiée, transmise à Bob', async () => {
  const recues = [];
  const m = await monter({ bob: { candidature: async (c) => recues.push(c) } });
  try {
    const corps = JSON.stringify({ data: { fields: [
      { label: 'Prénom', value: 'Awa' },
      { label: 'Objectif', value: ['o1'], options: [{ id: 'o1', text: 'Monétiser' }] },
    ] } });
    const sig = crypto.createHmac('sha256', 'tallysecret').update(corps).digest('base64');
    assert.strictEqual((await fetch(`${m.base}/webhooks/tally`, { method: 'POST', headers: { 'tally-signature': sig }, body: corps })).status, 200);
    assert.deepStrictEqual(recues[0], [{ label: 'Prénom', valeur: 'Awa' }, { label: 'Objectif', valeur: 'Monétiser' }]);
    assert.strictEqual((await fetch(`${m.base}/webhooks/tally`, { method: 'POST', headers: { 'tally-signature': 'x' }, body: corps })).status, 401);
  } finally { await m.fermer(); }
});

test('client SasPay : retrouve la session par transaction (pages)', async () => {
  const fakeFetch = async (url) => {
    const page = new URL(url).searchParams.get('page');
    const results = page === '1' ? [{ id: 'a', transaction: 'tx-a' }] : [{ id: 'b', transaction: { id: 'tx-b' } }];
    return new Response(JSON.stringify({ count: 2, next: page === '1' ? 'p2' : null, results }), { status: 200 });
  };
  const sp = creerClientSaspay({ apiUrl: 'https://s/api/v1', cleApi: 'k', pagesRecherche: 5 }, fakeFetch);
  assert.strictEqual((await sp.trouverSessionParTransaction('tx-b')).id, 'b');
  assert.strictEqual(await sp.trouverSessionParTransaction('tx-z'), null);
});

test('nouveaux tarifs (une seule fois) : accès Elite actifs remis à 60 jours, prix mensuel unique pour tous', async () => {
  const { appliquerNouveauxTarifs } = require('../src/db');
  const m = await monter();
  try {
    const ins = m.db.prepare(`INSERT INTO membres (programme, email, nom, prix_renouvellement, acces_jusqu_au, statut, cree_le, maj_le)
      VALUES (?, ?, 'X', '39360.00', ?, ?, '2026-01-01', '2026-01-01')`);
    ins.run('elite', 'a@example.com', '2027-03-01T00:00:00.000Z', 'actif');
    ins.run('elite', 'b@example.com', '2026-01-01T00:00:00.000Z', 'expire');
    ins.run('community', 'c@example.com', '2026-12-20T00:00:00.000Z', 'actif');
    m.db.prepare("DELETE FROM reglages WHERE cle = 'tarifs_2026_12'").run();
    const now = new Date('2026-12-05T12:00:00.000Z');
    assert.strictEqual(appliquerNouveauxTarifs(m.db, m.config, now), true);
    assert.strictEqual(appliquerNouveauxTarifs(m.db, m.config, now), false, 'une seule fois');
    const de = (e) => m.db.prepare('SELECT * FROM membres WHERE email = ?').get(e);
    assert.strictEqual(de('a@example.com').acces_jusqu_au, '2027-02-03T12:00:00.000Z');
    assert.strictEqual(de('b@example.com').acces_jusqu_au, '2026-01-01T00:00:00.000Z', 'expiré : pas touché');
    assert.strictEqual(de('c@example.com').acces_jusqu_au, '2026-12-20T00:00:00.000Z', 'Space : pas touché');
    assert.strictEqual(de('a@example.com').prix_renouvellement, '19679.00');
  } finally { await m.fermer(); }
});

test('gains de concours : code créé par Floh, −X % pendant N mois sur la formation, cumulable avec le club, jamais sur l\'accompagnement', async () => {
  const m = await monter();
  try {
    const gain = (corps, cle = 'cle-floh-test') => fetch(`${m.base}/api/floh/gain`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cle}` }, body: JSON.stringify(corps) });
    assert.strictEqual((await gain({ discord_id: VISITEUR, pourcentage: 25, mois: 3, source: 'concours-1-1' }, 'mauvaise')).status, 401);
    assert.strictEqual((await gain({ discord_id: VISITEUR, pourcentage: 130, mois: 3, source: 'concours-1-1' })).status, 400);
    const r = await (await gain({ discord_id: VISITEUR, pourcentage: 25, mois: 3, source: 'concours-1-1', libelle: 'Concours des vues · 1re place' })).json();
    assert.match(r.code, /^WIN-[A-Z2-9]{6}$/);
    assert.match(r.lien, /\/reduction\?code=WIN-/);
    assert.strictEqual((await (await gain({ discord_id: VISITEUR, pourcentage: 25, mois: 3, source: 'concours-1-1' })).json()).code, r.code, 'le même gain : le même code');
    assert.strictEqual(m.commandes.reductionPour(VISITEUR), 0, 'pas encore activée');
    // Page : le gain à activer, puis activé.
    assert.match(await (await m.get(`/reduction?code=${r.code}`)).text(), /Activer −25 % pendant 3 mois/);
    const page = await (await m.poster('/reduction', { code: r.code })).text();
    assert.match(page, /Réduction appliquée/);
    assert.match(page, /Active jusqu'au/);
    assert.strictEqual(m.commandes.reductionPour(VISITEUR), 25);
    assert.strictEqual(m.commandes.reductionPour(VISITEUR, 'elite'), 0, 'pas sur l\'accompagnement');
    // Cumul avec le club (GOAT −50 %) : −75 %, puis un autre gain −50 % → plafond 100 %.
    m.commandes.appliquerCode(m.commandes.codeReduction(VISITEUR, 'goat').code, VISITEUR);
    assert.strictEqual(m.commandes.reductionPour(VISITEUR), 75);
    assert.strictEqual(m.commandes.reductionPour(VISITEUR, 'elite'), 50);
    const g2 = m.commandes.creerGain(VISITEUR, { pourcentage: 50, mois: 1, source: 'concours-2-1' });
    m.commandes.appliquerCode(g2.code, VISITEUR);
    assert.strictEqual(m.commandes.reductionPour(VISITEUR), 100);
    // Fin de la durée : la réduction du gain disparaît.
    m.db.prepare("UPDATE codes_reduction SET expire_le = '2000-01-01T00:00:00.000Z' WHERE mois IS NOT NULL").run();
    assert.strictEqual(m.commandes.reductionPour(VISITEUR), 50);
    assert.match(await (await m.get('/reduction')).text(), /Terminée/);
  } finally { await m.fermer(); }
});
