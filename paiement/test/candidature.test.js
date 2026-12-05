'use strict';

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const { monter, configTest, fauxOAuth, cookieSession, ADMIN, ROLES } = require('./aide');
const { creerBob } = require('../src/bob');
const urls = (composants) => (composants || []).flatMap((r) => r.components.map((b) => b.data.url));

function tally(m, champs) {
  const corps = JSON.stringify({ data: { fields: champs } });
  const sig = crypto.createHmac('sha256', 'tallysecret').update(corps).digest('base64');
  return fetch(`${m.base}/webhooks/tally`, { method: 'POST', headers: { 'tally-signature': sig }, body: corps });
}

function fauxBobDiscord(m) {
  const dms = [];
  const kicks = [];
  const roles = new Set([ROLES.attente]);
  const client = { isReady: () => true, users: { fetch: async (id) => ({ send: async (c) => dms.push([id, typeof c === 'string' ? c : c.content, c.components]) }) } };
  const serveur = { id: 'guild', members: { fetch: async () => ({ roles: { cache: { has: (r) => roles.has(r), set: roles }, remove: async (r) => roles.delete(r) }, kick: async () => kicks.push('C1') }) } };
  const bob = creerBob({ config: m.config, db: m.db, commandes: m.commandes, coaching: m.coaching, candidatures: m.candidatures, client, serveur });
  return { bob, dms, kicks };
}

const MATERIEL_OK = { equipement: 'PC, Téléphone', pc_recent: 'Oui', telephone_dedie: 'Oui', budget: 'Oui' };
const REPONSES_ESSAYE = {
  prenom: 'Ama', nom: 'Kouassi', age: '22', whatsapp: '+225 07 12 34 56 78', ...MATERIEL_OK, experience: 'J\'ai déjà essayé',
  niveau: 'Entre 1 000 et 10 000 vues', decouverte: 'Par des amis', formation: 'Sur YouTube', montage: 'Oui',
  realisation: 'https://www.tiktok.com/@ama/video/1', capcut_connu: 'Oui',
};
test('candidature à l\'accompagnement : formulaire public à branches → vidéo + 3 cases → créneau → Discord → validé → paiement', async () => {
  const CID = '500000000000000001';
  const holder = {};
  const m = await monter({ avecCandidatures: true, bob: {
    appliquerDecision: (...a) => holder.bob.appliquerDecision(...a), candidatRelie: (...a) => holder.bob.candidatRelie(...a),
    appelReserve: (...a) => holder.bob.appelReserve(...a),
  } });
  try {
    const d = fauxBobDiscord(m);
    holder.bob = d.bob;
    const envoyer = (corps, cookie = '') => fetch(`${m.base}/api/candidature/formulaire`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(corps),
    });

    // Sans connexion : le formulaire s'ouvre directement (la connexion Discord vient après).
    const page = await (await m.get('/coaching/elite', { cookie: '' })).text();
    assert.match(page, /Postule à l'accompagnement/);
    assert.match(page, /Présente-toi/);
    assert.match(page, /Pur débutant/);
    assert.match(page, /ovx-candidature/, 'réponses gardées sur l\'appareil');
    // Champ manquant ou numéro invalide : renvoyé sur l'écran « infos ».
    let r = await envoyer({ reponses: { ...REPONSES_ESSAYE, whatsapp: '12' } });
    assert.strictEqual(r.status, 400);
    assert.strictEqual((await r.json()).champ, 'infos');
    r = await envoyer({ reponses: { ...REPONSES_ESSAYE, niveau: '' } });
    assert.strictEqual((await r.json()).champ, 'niveau', 'question de la branche « déjà essayé » obligatoire');
    r = await envoyer({ reponses: { ...REPONSES_ESSAYE, realisation: '' } });
    assert.strictEqual((await r.json()).champ, 'realisation', 'un lien ou un fichier');
    r = await envoyer({ reponses: { ...REPONSES_ESSAYE } });
    assert.strictEqual(r.status, 200);
    const cookie = r.headers.get('set-cookie').split(';')[0];
    let c = m.candidatures.parId(1);
    assert.strictEqual(c.statut, 'examen');
    assert.strictEqual(c.discord_id, null);
    assert.strictEqual(c.whatsapp, '+225 07 12 34 56 78');
    assert.strictEqual(c.profil, 'essaye');
    assert.strictEqual(c.realisation_lien, 'https://www.tiktok.com/@ama/video/1');
    assert.ok(!c.reponses.includes('capcut_connu'), 'réponse d\'une autre branche ignorée');
    assert.strictEqual((await envoyer({ reponses: REPONSES_ESSAYE }, cookie)).status, 409, 'une candidature en cours par appareil');

    // Étape 1 : la vidéo, puis les 3 cases.
    let suite = await (await m.get('/coaching/elite/candidature', { cookie })).text();
    assert.match(suite, /Ton formulaire est envoyé/);
    assert.strictEqual((suite.match(/type="checkbox"/g) || []).length, 3);
    assert.strictEqual((await m.poster('/coaching/elite/candidature/engagements', { e0: '1', e1: '1' }, { cookie })).status, 400);
    assert.strictEqual((await m.poster('/coaching/elite/candidature/engagements', { e0: '1', e1: '1', e2: '1' }, { cookie })).status, 303);

    // Étape 2 : le créneau (20 minutes entre 11 h 30 et 14 h GMT) ; un créneau pris ne l'est qu'une fois.
    suite = await (await m.get('/coaching/elite/candidature', { cookie })).text();
    assert.match(suite, /Choisis un créneau/);
    assert.match(suite, /WhatsApp/);
    const jours = m.candidatures.creneaux();
    const heures = jours[jours.length - 1].creneaux.map((x) => x.heure);
    assert.deepStrictEqual(heures, ['11:30', '11:50', '12:10', '12:30', '12:50', '13:10', '13:30']);
    const debut = jours[1].creneaux[0].debut;
    assert.strictEqual((await m.poster('/coaching/elite/candidature/creneau', { debut: '2020-01-01T11:30:00.000Z' }, { cookie })).status, 409);
    assert.strictEqual((await m.poster('/coaching/elite/candidature/creneau', { debut }, { cookie })).status, 303);
    assert.strictEqual(m.candidatures.parId(1).appel_debut, debut);
    await new Promise((ok) => setTimeout(ok, 20));
    const alerte = d.dms.find(([id, t]) => id === ADMIN && /Nouvelle candidature/.test(t));
    assert.match(alerte[1], /Ama Kouassi/);
    assert.match(alerte[1], /\+225 07 12 34 56 78/);
    const autre = m.candidatures.soumettre({ reponses: [], whatsapp: '+22500000000' }).candidature;
    m.candidatures.engager(autre);
    assert.match(m.candidatures.reserver(autre, debut).erreur, /plus disponible|pris/);
    assert.ok(!m.candidatures.creneaux()[1].creneaux[0].libre, 'créneau affiché comme pris');

    // Étape 3 : la connexion Discord rattache la candidature ; Floh lui écrit (rôle Attente).
    suite = await (await m.get('/coaching/elite/candidature', { cookie })).text();
    assert.match(suite, /Connecte ton Discord/);
    const connecte = `${cookieSession(CID, 'ama_k')}; ${cookie}`;
    suite = await (await m.get('/coaching/elite/candidature', { cookie: connecte })).text();
    assert.match(suite, /sous 12 heures/);
    c = m.candidatures.parId(1);
    assert.strictEqual(c.discord_id, CID);
    await new Promise((ok) => setTimeout(ok, 20));
    assert.ok(d.dms.some(([id, t]) => id === CID && /bien reçue/.test(t)));

    // Admin : fiche (WhatsApp, appel, réalisation), puis validation.
    const admin = cookieSession(ADMIN, 'admin');
    const liste = await (await m.get('/admin/candidatures', { cookie: admin })).text();
    assert.match(liste, /Ama Kouassi/);
    const fiche = await (await m.get('/admin/candidatures/1', { cookie: admin })).text();
    assert.match(fiche, /wa\.me\/2250712345678/);
    assert.match(fiche, /Appel réservé/);
    assert.match(fiche, /tiktok\.com/);
    assert.strictEqual((await m.poster('/admin/candidatures/1/valider', {}, { cookie: admin })).status, 303);
    const message = d.dms.find(([id, t]) => id === CID && /a été traitée/.test(t));
    assert.ok(message, 'Floh : « ta demande a été traitée »');
    assert.ok(urls(message[2]).some((u) => u.includes(encodeURIComponent('/coaching/elite/candidature'))));

    // Validé et connecté : « Postuler » ouvre directement le paiement.
    const token = m.candidatures.parId(1).invitation_token;
    assert.strictEqual((await m.get('/coaching/elite', { cookie: connecte })).headers.get('location'), `/coaching/elite/paiement/${token}`);
    const valide = await (await m.get('/coaching/elite/candidature', { cookie: connecte })).text();
    assert.match(valide, /Carte bancaire/);
    assert.doesNotMatch(valide, /Mobile money/, "accompagnement : carte uniquement");
    assert.match(await (await m.get(`/coaching/elite/paiement/${token}`, { cookie: connecte })).text(), /326/);
    assert.strictEqual((await m.get(`/coaching/elite/paiement/${token}`, { cookie: cookieSession('AUTRE', 'autre') })).status, 403, 'lien réservé au compte du candidat');
  } finally { await m.fermer(); }
});

test('candidature : branche « pur débutant » (éliminatoire signalé), pas à l\'aise en montage → fin du formulaire ; réalisation en fichier', async () => {
  const m = await monter({ avecCandidatures: true });
  try {
    const envoyer = (corps, cookie = '') => fetch(`${m.base}/api/candidature/formulaire`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(corps),
    });
    const base = { prenom: 'Yao', nom: 'Koné', age: '19', whatsapp: '+221771234567', ...MATERIEL_OK, experience: 'Pur débutant' };
    let r = await envoyer({ reponses: { ...base, montage: 'Non' } });
    assert.strictEqual((await r.json()).champ, 'capcut_connu');
    r = await envoyer({ reponses: { ...base, capcut_connu: 'Non', capcut_utilise: 'Non', montage: 'Non' } });
    assert.strictEqual(r.status, 200);
    const c = m.candidatures.parId(1);
    assert.strictEqual(c.profil, 'debutant');
    const fiche = await (await m.get('/admin/candidatures/1', { cookie: cookieSession(ADMIN, 'admin') })).text();
    assert.match(fiche, /Pur débutant \(éliminatoire\)/);
    assert.match(fiche, /Pas à l&#39;aise avec le montage|Pas à l'aise avec le montage/);

    // Déjà monétisé : questions propres, puis découverte et formation ; réalisation envoyée en fichier.
    const mon = { prenom: 'Awa', nom: 'Diop', age: '25', whatsapp: '+221 76 000 00 00', ...MATERIEL_OK, experience: 'J\'ai déjà monétisé',
      gains: '1 500 €', mois_monetise: '4', temps_niveau: '6 mois', decouverte: 'YouTube', formation: 'Seul', montage: 'Oui' };
    r = await envoyer({ reponses: mon });
    assert.strictEqual((await r.json()).champ, 'realisation');
    r = await envoyer({ reponses: mon, fichier: true });
    assert.strictEqual(r.status, 200);
    const cookie = r.headers.get('set-cookie').split(';')[0];
    assert.strictEqual(m.candidatures.parId(2).profil, 'monetise');
    const fichier = (type) => fetch(`${m.base}/api/candidature/realisation`, { method: 'POST', headers: { cookie, 'Content-Type': type }, body: Buffer.alloc(2048, 7) });
    assert.strictEqual((await fichier('image/png')).status, 400);
    assert.strictEqual((await fichier('video/mp4')).status, 200);
    assert.strictEqual((await fichier('video/mp4')).status, 400, 'un seul fichier');
    const c2 = m.candidatures.parId(2);
    assert.strictEqual(c2.statut, 'examen');
    assert.ok(fs.existsSync(m.candidatures.cheminVideo(c2)));
  } finally { await m.fermer(); }
});

test('candidature : écran « matériel » (vidéo + questions), critères éliminatoires sur la fiche et dans l\'alerte au coach', async () => {
  const m = await monter({ avecCandidatures: true, config: configTest({ WISTIA_MATERIEL: 'abc123xyz', YOUTUBE_TEST_CANDIDATURE: 'https://youtu.be/dQw4w9WgXcQ' }) });
  try {
    const page = await (await m.get('/coaching/elite')).text();
    assert.match(page, /fast\.wistia\.net\/embed\/iframe\/abc123xyz/, 'la vidéo du matériel');
    assert.match(page, /Quel est ton matériel actuel/);
    assert.match(page, /prévois 30 €\/mois de logiciels/);
    assert.doesNotMatch(page, /youtube\.com\/embed/, 'le test YouTube n\'est plus intégré');
    assert.match(page, /Voir le test sur YouTube/);
    assert.match(page, /https:\/\/youtu\.be\/dQw4w9WgXcQ/);
    const envoyer = (reponses) => fetch(`${m.base}/api/candidature/formulaire`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reponses }) });
    // PC coché : la question « PC récent » est obligatoire ; budget obligatoire.
    const { verifierReponses } = require('../src/formulaires');
    let r = await envoyer({ ...REPONSES_ESSAYE, pc_recent: '' });
    assert.deepEqual([r.status, (await r.json()).champ], [400, 'materiel']);
    assert.match(verifierReponses('candidature', { ...REPONSES_ESSAYE, budget: 'Peut-être' }).erreur, /options/);
    assert.match(verifierReponses('candidature', { ...REPONSES_ESSAYE, equipement: 'PC, Tablette' }).erreur, /options/);
    // Préqualification : pas de PC, PC trop ancien, pas de téléphone dédié ou pas de budget → disqualifié, rien n'est enregistré.
    for (const rate of [{ equipement: 'Téléphone' }, { equipement: '' }, { pc_recent: 'Non' }, { telephone_dedie: 'Non' }, { budget: 'Non' }]) {
      const d = verifierReponses('candidature', { ...REPONSES_ESSAYE, ...rate });
      assert.deepEqual([d.champ, d.disqualifie], ['materiel', true], JSON.stringify(rate));
    }
    r = await envoyer({ ...REPONSES_ESSAYE, equipement: 'Téléphone', budget: 'Non' });
    assert.match((await r.json()).erreur, /un PC, le budget pour te lancer/);
    assert.strictEqual(m.candidatures.liste().length, 0);
    const { manques, FORMULAIRES } = require('../src/formulaires');
    assert.deepEqual(manques(FORMULAIRES.candidature.questions[1], MATERIEL_OK), []);
    // L'écran « hors critères » est dans la page : formation ou revenir avec le matériel.
    assert.match(page, /Tu n'as pas encore de quoi rejoindre l'accompagnement/);
    assert.match(page, /Rejoindre la formation/);
    // Un PC correct, téléphone et budget : la candidature passe.
    r = await envoyer({ ...REPONSES_ESSAYE, equipement: 'PC', pc_recent: 'Oui' });
    assert.strictEqual(r.status, 200);
    const c = m.candidatures.parId(1);
    const { alertesCandidature } = require('../src/formulaires');
    assert.deepEqual(alertesCandidature(c), []);
    assert.deepEqual(alertesCandidature({ reponses: [{ id: 'equipement', valeur: 'PC' }, { id: 'pc_recent', valeur: 'Non' }, { id: 'telephone_dedie', valeur: 'Non' }] }),
      ['PC trop ancien ou moins de 16 Go de RAM (éliminatoire)', 'Pas de téléphone dédié (éliminatoire)']);
    assert.deepEqual(alertesCandidature({ reponses: [{ id: 'equipement', valeur: 'Aucun' }] }), ['Pas de PC (éliminatoire)']);
    // Prix affiché de l'accompagnement : 597 € = 497 € (payé ici) + 100 € de budget matériel.
    const offres = await (await m.get('/form')).text();
    assert.match(offres, /597<span class="of-euro">€/);
    assert.match(offres, /497 €<\/dt><dd>L'accompagnement/);
    assert.match(offres, /100 €<\/dt><dd>Ton budget matériel/);
  } finally { await m.fermer(); }
});

test('candidature refusée : message, rôle Attente retiré du serveur ; décisions impossibles hors étape', async () => {
  const m = await monter({ avecCandidatures: true });
  try {
    const d = fauxBobDiscord(m);
    const c = m.candidatures.demarrer('C1', 'yao');
    assert.match(m.candidatures.decider(c.id, 'retenir').erreur, /Déjà traitée|statut/);
    assert.match(m.candidatures.decider(c.id, 'valider').erreur, /statut/, 'formulaire pas encore envoyé');
    m.candidatures.recevoirFormulaire('C1', [{ label: 'Q', valeur: 'R' }]);
    const r = await d.bob.appliquerDecision(c.id, 'refuser');
    assert.ok(r.ok);
    assert.ok(d.dms.some(([id, t]) => id === 'C1' && /pas été retenu/.test(t)));
    assert.deepStrictEqual(d.kicks, ['C1'], 'il n\'avait que le rôle Attente : retiré du serveur');
    assert.match(m.candidatures.decider(c.id, 'refuser').erreur, /Déjà traitée|statut/);
  } finally { await m.fermer(); }
});

test('connexion par Bob : /connexion, lien à usage unique, bouton Postuler (rôle Attente), /lier CODE après paiement', async () => {
  const m = await monter({ avecCandidatures: true });
  try {
    const d = fauxBobDiscord(m);
    const reponses = [];
    const inter = (extra) => ({
      user: { id: 'C1', username: 'yao' }, isButton: () => false, isChatInputCommand: () => true,
      reply: async (o) => reponses.push(o), ...extra,
    });
    // /connexion : liens personnels (non-Elite : candidature)
    await d.bob.surInteraction(inter({ commandName: 'connexion' }));
    const lien = urls(reponses[0].components)[0];
    assert.match(lien, /\/connexion\/bob\?t=.*retour=%2Fcoaching%2Felite%2Fcandidature/);
    assert.strictEqual(reponses[0].flags, 64, 'visible par lui seul');

    const chemin = lien.replace('http://localhost', '');
    const r1 = await m.get(chemin);
    assert.strictEqual(r1.status, 302);
    assert.strictEqual(r1.headers.get('location'), '/coaching/elite/candidature');
    const cookie = r1.headers.get('set-cookie').split(';')[0];
    assert.deepStrictEqual(await (await m.get('/api/candidature', { cookie })).json(), { statut: 'formulaire' });
    assert.strictEqual((await m.get(chemin)).status, 302, 'lien personnel réutilisable (30 jours)');
    assert.strictEqual((await m.get('/connexion/bob?t=faux.faux&retour=/admin')).status, 400);

    // Bouton Postuler
    reponses.length = 0;
    await d.bob.surInteraction(inter({ isButton: () => true, isChatInputCommand: () => false, customId: 'ovx:postuler' }));
    assert.match(reponses[0].content, /candidature \*\*Elite\*\*/);

    // /lier CODE après un paiement Community
    await m.poster('/community/paiement', { nom: 'Yao', email: 'yao@example.com' });
    m.saspay.payer(m.saspay.derniere().id);
    const e = await m.etat(m.saspay.derniere().metadata.ref);
    m.db.prepare("UPDATE membres SET discord_id = NULL WHERE email = 'yao@example.com'").run(); // paiement d'avant la connexion obligatoire
    const code = (await (await m.get(e.redirection)).text()).match(/\/lier ([A-Z2-9]{6})/)[1];
    reponses.length = 0;
    await d.bob.surInteraction(inter({ commandName: 'lier', options: { getString: () => 'zzzzzz' } }));
    assert.match(reponses[0].content, /Code inconnu/);
    await d.bob.surInteraction(inter({ commandName: 'lier', options: { getString: () => code.toLowerCase() } }));
    assert.match(reponses[1].content, /relié à \*\*Overmaxx Space\*\*/);
    assert.strictEqual(m.db.prepare("SELECT discord_id FROM membres WHERE email = 'yao@example.com'").get().discord_id, 'C1');
  } finally { await m.fermer(); }
});

test('formulaire rempli sans connexion : Bob retrouve le candidat grâce à son pseudo Discord', async () => {
  const appels = [];
  const holder = {};
  const m = await monter({ avecCandidatures: true, bob: {
    idDepuisPseudo: async (p) => { appels.push(p); return p.trim().replace(/^@/, '').toLowerCase() === 'awa_27' ? '700000000000000001' : null; },
    candidatureRecue: async (c) => holder.recue.push(c),
    candidature: async (champs, note) => holder.inconnu.push(note),
  } });
  holder.recue = []; holder.inconnu = [];
  try {
    assert.strictEqual((await tally(m, [{ label: 'Ton pseudo Discord', value: ' @Awa_27 ' }, { label: 'Objectif', value: '10k' }])).status, 200);
    assert.strictEqual(holder.recue.length, 1);
    const c = m.candidatures.parDiscord('700000000000000001');
    assert.strictEqual(c.statut, 'examen');
    assert.strictEqual(c.pseudo, 'Awa_27');
    // Pseudo introuvable : l'admin est prévenu pour répondre lui-même.
    await tally(m, [{ label: 'Ton pseudo Discord', value: 'inconnu' }]);
    assert.match(holder.inconnu[0], /introuvable/);
  } finally { await m.fermer(); }
});

test('page de connexion : pseudo Discord, tutoriel en 3 images (servies avec cache), bouton Rejoindre le Discord', async () => {
  const m = await monter({ avecCandidatures: true });
  try {
    const page = await (await m.get('/connexion?retour=%2Fcoaching%2Felite%2Fcandidature', { cookie: '' })).text();
    assert.match(page, /Connecte ton compte Discord/);
    assert.match(page, /name="retour" value="\/coaching\/elite\/candidature"/);
    assert.match(page, /Rejoindre le Discord/);
    assert.ok(page.includes('href="https://discord.gg/test"'));
    for (const n of [1, 2, 3]) {
      const r = await m.get(`/static/aide/pseudo-${n}.jpg`);
      assert.strictEqual(r.status, 200);
      assert.match(r.headers.get('content-type'), /image\/jpeg/);
      assert.match(r.headers.get('cache-control'), /max-age=604800/);
    }
  } finally { await m.fermer(); }
});

test('message de Bob à l\'admin : lien vers la fiche du candidat, décision prise sur la plateforme', async () => {
  const m = await monter({ avecCandidatures: true });
  try {
    const d = fauxBobDiscord(m);
    m.candidatures.demarrer('C1', 'yao_k');
    const champs = [{ label: 'Quel est ton nom ?', valeur: 'Yao Kossi' }, { label: 'Quel est ton pseudo Discord ?', valeur: 'yao_k' }];
    const c = m.candidatures.recevoirFormulaire('C1', champs);
    await d.bob.candidatureRecue(c, champs);
    const [, texte, composants] = d.dms.find(([id]) => id === ADMIN);
    assert.match(texte, /\*\*Yao Kossi\*\*/);
    assert.match(texte, /depuis la plateforme/);
    const boutons = composants[0].components.map((b) => b.data);
    assert.strictEqual(boutons.length, 1, 'un seul bouton : le lien vers la fiche');
    assert.strictEqual(boutons[0].url, `http://localhost/admin/candidatures/${c.id}`);

    const admin = cookieSession(ADMIN, 'admin');
    const fiche = await (await m.get(`/admin/candidatures/${c.id}`, { cookie: admin })).text();
    assert.match(fiche, /Yao Kossi/);
    assert.match(fiche, /name="retour" value="fiche"/);
    assert.strictEqual((await m.get(`/admin/candidatures/${c.id}`, { cookie: cookieSession('C1') })).status, 403);
    assert.strictEqual((await m.get('/admin/candidatures/999', { cookie: admin })).status, 404);

    const r = await m.poster(`/admin/candidatures/${c.id}/retenir`, { retour: 'fiche' }, { cookie: admin });
    assert.strictEqual(r.headers.get('location'), `/admin/candidatures/${c.id}?fait=retenir`);
    assert.strictEqual(m.candidatures.parId(c.id).statut, 'retenu');
    assert.match(await (await m.get(r.headers.get('location'), { cookie: admin })).text(), /Floh lui a envoyé le lien de la suite/);
  } finally { await m.fermer(); }
});

test('suivi sans connexion : après le formulaire, la page suit la candidature et permet de continuer (cookie limité)', async () => {
  const m = await monter({ avecCandidatures: true, bob: { idDepuisPseudo: async () => '900000000000000001', candidatureRecue: async () => {}, videoRecue: async () => {} } });
  try {
    const r = await fetch(`${m.base}/api/candidature/formulaire`, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: cookieSession('900000000000000001', 'ama_d') },
      body: JSON.stringify({ reponses: REPONSES_ESSAYE }) });
    assert.strictEqual(r.status, 200);
    const cookie = r.headers.get('set-cookie').split(';')[0];
    assert.match(cookie, /^ovx_cand=/);
    assert.deepStrictEqual(await (await m.get('/api/candidature', { cookie })).json(), { statut: 'examen' });
    assert.match(await (await m.get('/coaching/elite/candidature', { cookie })).text(), /Ton formulaire est envoyé/);
    assert.strictEqual((await m.get('/coaching/elite', { cookie })).headers.get('location'), '/coaching/elite/candidature');

    m.candidatures.decider(1, 'retenir');
    assert.deepStrictEqual(await (await m.get('/api/candidature', { cookie })).json(), { statut: 'retenu' });
    assert.match(await (await m.get('/coaching/elite/candidature', { cookie })).text(), /Ton profil est retenu/);
    const conf = await fetch(`${m.base}/api/candidature/confirmation`, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: '{"reponses":{}}' });
    assert.strictEqual(conf.status, 200);
    const vid = await fetch(`${m.base}/api/candidature/video`, { method: 'POST', headers: { cookie, 'Content-Type': 'video/mp4' }, body: Buffer.alloc(500, 1) });
    assert.strictEqual(vid.status, 200);
    assert.strictEqual(m.candidatures.parId(1).statut, 'video');
    // Le cookie de suivi n'ouvre ni le coaching ni l'admin.
    assert.doesNotMatch(await (await m.get('/coaching', { cookie })).text(), /Mes créneaux de coaching/);
    assert.doesNotMatch(await (await m.get('/admin', { cookie })).text(), /Calendrier des coachings/);
    // Un cookie falsifié ne donne rien.
    assert.deepStrictEqual(await (await m.get('/api/candidature', { cookie: 'ovx_cand=faux.faux' })).json(), { statut: null });
  } finally { await m.fermer(); }
});

test('messages privés impossibles : fil privé avec les mêmes boutons, réutilisé ; l\'admin prévenu seulement si rien ne passe', async () => {
  const m = await monter({ avecCandidatures: true });
  try {
    const recus = [];
    const client = { isReady: () => true, users: { fetch: async (id) => ({ send: async (c) => {
      if (id !== ADMIN) throw new Error('Cannot send messages to this user');
      recus.push([id, c.content]);
    } }) } };
    // Discord simulé : #en-attente (visible par En Attente) et #general (visible par les membres d'un programme).
    const fils = [];
    const filsParId = new Map();
    const salon = (id, rawPosition, visiblePar) => ({
      id, name: id, rawPosition, type: 0,
      permissionsFor: (qui) => ({ has: () => qui.id === 'BOB' || visiblePar(qui) }),
      threads: { create: async (o) => {
        const fil = { id: `fil-${fils.length + 1}`, salon: id, options: o, archived: false, membres: [], messages: [],
          members: { add: async (u) => fil.membres.push(u) }, send: async (msg) => fil.messages.push(msg) };
        fils.push(fil); filsParId.set(fil.id, fil); return fil;
      } },
    });
    const membre = (id, roles) => ({ id, user: { username: id }, roles: { cache: { has: (r) => roles.includes(r) } } });
    const membres = new Map([['F1', membre('F1', [ROLES.attente])], ['F2', membre('F2', [ROLES.community])]]);
    const salons = new Map([
      ['attente', salon('attente', 0, (qui) => qui.roles?.cache.has(ROLES.attente))],
      ['annonces', { id: 'annonces', type: 5, permissionsFor: () => ({ has: () => true }), threads: {} }],
      ['general', salon('general', 3, (qui) => qui.roles?.cache.has(ROLES.community))],
    ]);
    const serveur = { id: 'guild',
      members: { me: { id: 'BOB' }, fetch: async (id) => membres.get(id) || null },
      channels: { fetch: async (id) => (id ? salons.get(id) || filsParId.get(id) || null : salons) } };
    m.db.prepare('INSERT INTO envois (cle, envoye_le) VALUES (?, ?)').run('config:salon-attente', 'attente');
    const bob = creerBob({ config: m.config, db: m.db, commandes: m.commandes, coaching: m.coaching, candidatures: m.candidatures, client, serveur });

    const boutons = { content: 'Bonjour', components: [{ components: [{ data: { url: 'https://overmaxx.online/community' } }] }] };
    assert.strictEqual(await bob.notifier.membre('F1', boutons), true);
    assert.strictEqual(fils.length, 1);
    assert.strictEqual(fils[0].salon, 'attente', 'nouveau venu : fil dans le salon d\'attente');
    assert.strictEqual(fils[0].options.type, 12, 'fil privé');
    assert.deepStrictEqual(fils[0].membres, ['F1']);
    assert.match(fils[0].messages[0].content, /^<@F1> Bonjour/);
    assert.deepStrictEqual(urls(fils[0].messages[0].components), ['https://overmaxx.online/community'], 'mêmes boutons');

    // Deuxième message : même fil, rouvert s'il était archivé.
    fils[0].archived = true; fils[0].setArchived = async (v) => { fils[0].archived = v; };
    await bob.notifier.membre('F1', 'Encore');
    assert.strictEqual(fils.length, 1);
    assert.strictEqual(fils[0].archived, false);
    assert.strictEqual(fils[0].messages.length, 2);

    // Membre Community (ne voit pas #en-attente) : fil dans le premier salon qu'il voit (pas un salon d'annonces).
    await bob.notifier.membre('F2', 'Renouvelle');
    assert.strictEqual(fils[1].salon, 'general');
    assert.ok(!recus.length, 'l\'admin ne reçoit rien quand le fil a marché');

    // Pas sur le serveur : ni MP ni fil → l'admin est prévenu (une fois par jour).
    assert.strictEqual(await bob.notifier.membre('F3', 'Coucou'), false);
    await bob.notifier.membre('F3', 'Coucou');
    assert.strictEqual(recus.filter(([id, t]) => id === ADMIN && /pas \(ou plus\) sur le serveur/.test(t)).length, 1);

    // Sans les droits de fil : l'admin reçoit la raison.
    serveur.members.me = { id: 'AUTRE' };
    membres.set('F4', membre('F4', [ROLES.attente]));
    assert.strictEqual(await bob.notifier.membre('F4', 'Coucou'), false);
    assert.ok(recus.some(([id, t]) => id === ADMIN && /Créer des fils privés/.test(t)));
  } finally { await m.fermer(); }
});

test('relances des candidats retenus sans suite : 24 h puis 72 h, sans doublon', async () => {
  const m = await monter({ avecCandidatures: true });
  try {
    const dms = [];
    let now = new Date('2026-12-01T10:00:00Z');
    const { creerCandidatures } = require('../src/candidatures');
    const cand = creerCandidatures({ db: m.db, config: m.config, commandes: m.commandes, maintenant: () => now });
    cand.demarrer('R1', 'retenu1');
    cand.recevoirFormulaire('R1', [{ label: 'Q', valeur: 'R' }]);
    cand.decider(1, 'retenir');
    const bob = creerBob({ config: m.config, db: m.db, commandes: m.commandes, coaching: m.coaching, candidatures: cand, maintenant: () => now,
      client: { isReady: () => true, users: { fetch: async (id) => ({ send: async (c) => dms.push([id, c.content, c.components]) }) } }, serveur: null });
    now = new Date('2026-12-01T20:00:00Z'); await bob.relancerCandidats();
    assert.strictEqual(dms.length, 0);
    now = new Date('2026-12-02T10:30:00Z'); await bob.relancerCandidats(); await bob.relancerCandidats();
    assert.strictEqual(dms.length, 1);
    assert.match(dms[0][1], /Petit rappel/);
    assert.match(urls(dms[0][2])[0], /connexion\/bob\?t=/);
    now = new Date('2026-12-04T11:00:00Z'); await bob.relancerCandidats(); await bob.relancerCandidats();
    assert.strictEqual(dms.length, 2);
    assert.match(dms[1][1], /Dernier rappel/);
  } finally { await m.fermer(); }
});

test('suppression d\'une candidature par l\'admin : la personne peut recommencer ; anti-spam 5 envois par heure', async () => {
  const m = await monter({ avecCandidatures: true, bob: { idDepuisPseudo: async () => '910000000000000001', candidatureRecue: async () => {} } });
  try {
    const envoyer = () => fetch(`${m.base}/api/candidature/formulaire`, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: cookieSession('910000000000000001', 'noflow') },
      body: JSON.stringify({ reponses: REPONSES_ESSAYE }) });
    assert.strictEqual((await envoyer()).status, 200);
    assert.strictEqual((await envoyer()).status, 409, 'une candidature en cours bloque un nouvel envoi');
    const admin = cookieSession(ADMIN, 'admin');
    assert.match(await (await m.get('/admin/candidatures/1', { cookie: admin })).text(), /Supprimer la candidature/);
    assert.strictEqual((await m.poster('/admin/candidatures/1/supprimer', {}, { cookie: cookieSession('X') })).status, 403);
    assert.strictEqual((await m.poster('/admin/candidatures/1/supprimer', {}, { cookie: admin })).status, 303);
    assert.strictEqual(m.candidatures.parDiscord('910000000000000001'), null);
    assert.strictEqual((await envoyer()).status, 200, 'il peut recommencer');
    await envoyer(); await envoyer();
    assert.strictEqual((await envoyer()).status, 429, '6e envoi dans l\'heure bloqué');
  } finally { await m.fermer(); }
});

test('envoi de vidéo : le dossier des vidéos est recréé s\'il a été supprimé', async () => {
  const m = await monter({ avecCandidatures: true });
  try {
    m.candidatures.demarrer('V1', 'v1'); m.candidatures.recevoirFormulaire('V1', [{ label: 'Q', valeur: 'R' }]); m.candidatures.decider(1, 'retenir');
    require('fs').rmSync(m.candidatures.dossierVideos, { recursive: true, force: true });
    const r = await fetch(`${m.base}/api/candidature/video`, { method: 'POST', headers: { cookie: cookieSession('V1', 'v1'), 'Content-Type': 'video/quicktime' }, body: Buffer.alloc(3 * 1024 * 1024, 1) });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(m.candidatures.parId(1).statut, 'video');
  } finally { await m.fermer(); }
});

test('candidature validée : paiement par carte uniquement (offre Whop cachée) ; carte détectée par le rôle Elite', async () => {
  const CARTE = 'https://whop.com/checkout/plan_carte_cachee';
  const m = await monter({ avecCandidatures: true, config: configTest({ LIEN_CARTE_ELITE: CARTE }) });
  try {
    const CID = '500000000000000009';
    const d = fauxBobDiscord(m);
    const c = m.candidatures.demarrer(CID, 'awa');
    m.candidatures.recevoirFormulaire(CID, [{ label: 'Q', valeur: 'R' }]);
    m.db.prepare("UPDATE candidatures SET statut = 'video' WHERE id = ?").run(c.id);
    assert.ok((await d.bob.appliquerDecision(c.id, 'valider')).ok);
    const lienMobile = m.candidatures.lienPaiement(m.candidatures.parId(c.id));
    const dm = d.dms.find(([id, t]) => id === CID && /a été traitée/.test(t));
    assert.ok(urls(dm[2])[0].endsWith(`retour=${encodeURIComponent('/coaching/elite/candidature')}`), 'bouton personnel vers la réponse');

    const cookie = cookieSession(CID, 'awa');
    const suivi = await (await m.get('/coaching/elite/candidature', { cookie })).text();
    assert.doesNotMatch(suivi, /Mobile money/, "accompagnement : carte uniquement");
    assert.ok(suivi.includes(`href="${CARTE}"`));
    assert.match(await (await m.get(new URL(lienMobile).pathname, { cookie })).text(), /Carte bancaire/);

    // Paiement par carte sur Whop : Whop donne le rôle Elite.
    const membre = { id: CID, roles: { cache: { has: (r) => r === ROLES.elite || r === ROLES.attente } } };
    assert.strictEqual(await d.bob.paiementCarteDetecte(membre), true);
    assert.strictEqual(await d.bob.paiementCarteDetecte(membre), false, 'une seule fois');
    assert.ok(d.dms.some(([id, t]) => id === CID && /Paiement reçu/.test(t)));
    assert.ok(d.dms.some(([id, t]) => id === ADMIN && /par carte/.test(t)));
    assert.match(await (await m.get('/coaching/elite/candidature', { cookie })).text(), /intégration est confirmée/);
    assert.strictEqual((await m.get(new URL(lienMobile).pathname, { cookie })).status, 410, 'le lien mobile money ne peut plus servir');
  } finally { await m.fermer(); }
});

test('connexion par pseudo : Bob envoie « C\'est bien moi, continuer » ; le clic connecte et ramène à la page demandée', async () => {
  const PID = '600000000000000001';
  const holder = {};
  const m = await monter({ avecCandidatures: true, connecte: false, bob: {
    idDepuisPseudo: async (p) => (p.toLowerCase() === 'awa_27' ? PID : null),
    envoyerConnexion: (...a) => holder.bob.envoyerConnexion(...a),
  } });
  try {
    const d = fauxBobDiscord(m);
    holder.bob = d.bob;
    const demander = (pseudo, retour = '/community') => m.poster('/connexion/pseudo', { pseudo, retour });

    // Pseudo inconnu : on propose de rejoindre le serveur.
    const inconnu = await demander('personne');
    assert.strictEqual(inconnu.status, 404);
    assert.match(await inconnu.text(), /pas sur le serveur Overmaxx[\s\S]*Rejoindre le Discord/);

    // Pseudo trouvé : Bob envoie le bouton, la page dit de regarder sur Discord.
    const envoye = await demander('@Awa_27');
    assert.strictEqual(envoye.status, 200);
    const page = await envoye.text();
    assert.match(page, /Regarde sur Discord/);
    assert.match(page, /href="https:\/\/discord\.com\/channels\/@me"/, 'bouton Ouvrir Discord');
    const [, texte, composants] = d.dms.find(([id]) => id === PID);
    assert.match(texte, /Ce n'est pas toi \? Ignore/);
    const bouton = composants[0].components[0].data;
    assert.strictEqual(bouton.label, 'C\'est bien moi, continuer');
    assert.match(bouton.url, /\/connexion\/bob\?t=.*retour=%2Fcommunity$/);

    // Le clic connecte (dans le navigateur qui clique) et ouvre la page demandée.
    const clic = await m.get(bouton.url.replace('http://localhost', ''));
    assert.strictEqual(clic.headers.get('location'), '/community');
    const cookie = clic.headers.get('set-cookie').split(';')[0];
    assert.match(clic.headers.get('set-cookie'), /Max-Age=2592000/, 'connexion gardée 30 jours');
    assert.match(await (await m.get('/community', { cookie })).text(), /Mobile money/);

    // Anti-abus : 3 boutons par demi-heure pour un même compte ; retour vers un autre site refusé.
    await demander('awa_27'); await demander('awa_27');
    assert.strictEqual((await demander('awa_27')).status, 429);
    assert.match(await (await m.poster('/connexion/pseudo', { pseudo: 'x', retour: '/\\evil.com' })).text(), /name="retour" value="\/space"/);
    assert.strictEqual((await m.get('/connexion/bob?t=faux&retour=//evil.com')).status, 400);
  } finally { await m.fermer(); }
});

test('paiement confirmé en étant connecté : Bob donne le rôle tout de suite et retire En Attente', async () => {
  const m = await monter({ avecCandidatures: true });
  try {
    const roles = new Set([ROLES.attente]);
    const dms = [];
    const bob = creerBob({ config: m.config, db: m.db, commandes: m.commandes, coaching: m.coaching, candidatures: m.candidatures,
      client: { isReady: () => true, users: { fetch: async (id) => ({ send: async (c) => dms.push([id, c.content, c.components]) }) } },
      serveur: { id: 'guild', members: { fetch: async () => ({ roles: { cache: { has: (r) => roles.has(r) }, add: async (r) => roles.add(r), remove: async (r) => roles.delete(r) } }) } } });
    const membre = { discord_id: 'P1', programme: 'community', statut: 'actif', acces_jusqu_au: new Date(Date.now() + 30 * 86400000).toISOString() };
    await bob.apresPaiement(membre, { type: 'inscription', ref: 'REF123' });
    assert.ok(roles.has(ROLES.community) && !roles.has(ROLES.attente));
    assert.match(dms[0][1], /bienvenue dans Overmaxx Space/);
    assert.deepStrictEqual(urls(dms[0][2]), ['http://localhost/acces/REF123']);
    await bob.apresPaiement(membre, { type: 'renouvellement', ref: 'REF124' });
    assert.match(dms[1][1], /Renouvellement confirmé/);
    await bob.apresPaiement({ ...membre, discord_id: null }, { type: 'inscription' });
    assert.strictEqual(dms.length, 2, 'sans compte Discord : rien');
  } finally { await m.fermer(); }
});

test('connexion par code (application installée) et appareil reconnu : « Me reconnecter » sans nouveau message de Bob', async () => {
  const PID = '600000000000000002';
  const holder = {};
  const m = await monter({ avecCandidatures: true, connecte: false, bob: {
    idDepuisPseudo: async (p) => (p.toLowerCase() === 'awa_27' ? PID : null),
    envoyerConnexion: (...a) => holder.bob.envoyerConnexion(...a),
  } });
  try {
    const d = fauxBobDiscord(m);
    holder.bob = d.bob;
    const cookies = (r) => Object.fromEntries(r.headers.getSetCookie().map((c) => c.split(';')[0].split('=')).map(([n, ...v]) => [n, v.join('=')]));
    const demander = async () => {
      const page = await (await m.poster('/connexion/pseudo', { pseudo: 'awa_27', retour: '/app' })).text();
      const [, texte] = d.dms.filter(([id]) => id === PID).at(-1);
      return { page, demande: page.match(/name="demande" value="([^"]+)"/)[1], code: texte.match(/Ton code : \*\*(\d{6})\*\*/)[1], texte };
    };

    // Bob envoie un code ; la page (dans l'application) a le champ du code.
    const a = await demander();
    assert.match(a.page, /action="\/connexion\/code"[\s\S]*autocomplete="one-time-code"/);
    assert.match(a.texte, /valable 10 minutes[\s\S]*ne donne ce code à personne/);
    const mauvais = await m.poster('/connexion/code', { demande: a.demande, code: a.code === '000000' ? '111111' : '000000' });
    assert.strictEqual(mauvais.status, 400);
    assert.match(await mauvais.text(), /pas le bon code/);
    const bon = await m.poster('/connexion/code', { demande: a.demande, code: `${a.code.slice(0, 3)} ${a.code.slice(3)}` });
    assert.strictEqual(bon.status, 303);
    assert.strictEqual(bon.headers.get('location'), '/app');
    const c1 = cookies(bon);
    assert.ok(c1.ovx_session && c1.ovx_appareil, 'session ouverte et appareil reconnu');
    assert.match(bon.headers.getSetCookie().find((c) => c.startsWith('ovx_appareil=')), /Max-Age=31536000/, 'reconnu un an');
    // Double envoi du même bon code (bouton + envoi automatique) : pas d'erreur, il est connecté.
    const double = await m.poster('/connexion/code', { demande: a.demande, code: a.code });
    assert.strictEqual(double.status, 303);
    assert.strictEqual(double.headers.get('location'), '/app');
    assert.strictEqual((await m.poster('/connexion/code', { demande: a.demande, code: '123x' })).status, 410, 'code déjà servi : plus d\'essais possibles');

    // Se déconnecter : l'appareil reste reconnu ; l'accueil et la page de connexion proposent « Me reconnecter ».
    const appareil = `ovx_appareil=${c1.ovx_appareil}`;
    const sortie = await m.get('/deconnexion', { cookie: `ovx_session=${c1.ovx_session}; ${appareil}` });
    assert.ok(!sortie.headers.getSetCookie().some((c) => c.startsWith('ovx_appareil=;')), 'appareil gardé');
    const accueil = await (await m.get('/space', { cookie: appareil })).text();
    assert.match(accueil, /Content de te revoir, <b>awa_27<\/b>[\s\S]*action="\/connexion\/appareil"[\s\S]*Me reconnecter/);
    assert.match(await (await m.get('/connexion?retour=%2Fapp', { cookie: appareil })).text(), /Bon retour[\s\S]*Cet appareil est reconnu[\s\S]*Me reconnecter/);
    const avant = d.dms.length;
    const retour = await m.poster('/connexion/appareil', { retour: '/app' }, { cookie: appareil });
    assert.strictEqual(retour.status, 303);
    assert.strictEqual(retour.headers.get('location'), '/app');
    assert.ok(cookies(retour).ovx_session, 'reconnecté');
    assert.strictEqual(d.dms.length, avant, 'sans nouveau message de Floh');

    // Le jeton de l'appareil ne vaut pas une session ; sans appareil reconnu, « Me reconnecter » renvoie vers la connexion.
    assert.match(await (await m.get('/community', { cookie: `ovx_session=${c1.ovx_appareil}` })).text(), /Recevoir mon code/);
    assert.strictEqual((await m.poster('/connexion/appareil', { retour: '/app' })).headers.get('location'), '/connexion?retour=%2Fapp');

    // « Ce n'est pas toi ? » et « Changer de compte » : l'appareil est oublié.
    const oubli = await m.get('/connexion/oublier?retour=%2Fapp', { cookie: appareil });
    assert.ok(oubli.headers.getSetCookie().some((c) => c.startsWith('ovx_appareil=;')));
    assert.strictEqual(oubli.headers.get('location'), '/connexion?retour=%2Fapp');
    assert.ok((await m.get('/deconnexion?autre=1', { cookie: appareil })).headers.getSetCookie().some((c) => c.startsWith('ovx_appareil=;')));

    // 3 mauvais codes : le code ne vaut plus rien.
    const b = await demander();
    for (let k = 0; k < 2; k++) assert.strictEqual((await m.poster('/connexion/code', { demande: b.demande, code: 'abc' })).status, 400);
    assert.strictEqual((await m.poster('/connexion/code', { demande: b.demande, code: 'abc' })).status, 429);
    assert.strictEqual((await m.poster('/connexion/code', { demande: b.demande, code: b.code })).status, 410);
  } finally { await m.fermer(); }
});

test('pages de présentation publiques : vidéo puis « Rejoindre » (bloqué jusqu\'à la fin de la vidéo) ; Community : mobile money ou carte, déjà membre', async () => {
  const { monter: monter2, cookieSession: cs } = require('./aide');
  const m = await monter2({ connecte: false });
  try {
    m.config.offres.community.wistiaVsl = 'abc123'; m.config.offres.community.lienCarte = 'https://whop.com/overmaxx/community/';
    const p = await m.get('/rejoindre/community');
    assert.strictEqual(p.status, 200, 'sans connexion');
    const t = await p.text();
    assert.match(t, /Overmaxx Space[\s\S]*wistia\.net\/embed\/iframe\/abc123[\s\S]*Génère 1 500 € par mois[\s\S]*Notre formation privée[\s\S]*href="\/community"[^>]*aria-disabled="true"[^>]*>Rejoindre[\s\S]*Regarde la vidéo jusqu'au bout/);
    const e = await (await m.get('/rejoindre/elite')).text();
    assert.match(e, /Overmaxx Elite[\s\S]*3 à 5 lives individuels[\s\S]*href="\/coaching\/elite"[^>]*>Rejoindre/);
    const pay = await (await m.get('/community', { cookie: cs('700000000000000077', 'nouveau') })).text();
    assert.match(pay, /Mobile money[\s\S]*SasPay[\s\S]*href="https:\/\/whop\.com\/overmaxx\/community\/"[^>]*>[\s\S]*Carte bancaire/);
    m.parcours.assurer('700000000000000078', { pseudo: 'eleve' });
    assert.match(await (await m.get('/community', { cookie: cs('700000000000000078', 'eleve') })).text(), /Tu es déjà membre/);
  } finally { await m.fermer(); }
});
