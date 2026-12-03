'use strict';

// Formation corrigée par l'IA : la note sur 10, l'ordre des exercices, 3 corrections par jour, le niveau L1 / L2,
// l'envoi des fichiers, la correction (fausse IA) et la reprise en main par le coach.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { monter, cookieSession, ADMIN } = require('./aide');
const { lireNote, creerGemini } = require('../src/gemini');

const E1 = '700000000000000031';
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
const attendre = (ms = 40) => new Promise((r) => setTimeout(r, ms));

// Fausse IA : rend les notes de la liste, dans l'ordre ; note les fichiers reçus.
function fausseIA(notes) {
  const appels = [];
  return { appels, actif: true, async corriger({ prompt, fichiers }) {
    appels.push({ prompt, fichiers });
    const n = notes.shift();
    if (n instanceof Error) throw n;
    return { texte: n === null ? 'Pas de note ici.' : `Points forts : …\nNOTE : ${n}/10\nVERDICT : ${n >= 6 ? 'VALIDÉ' : 'À REFAIRE'}` };
  } };
}
async function envoyer(m, cookie, corps = PNG, type = 'image/png') {
  const r = await fetch(`${m.base}/api/exercices/fichier`, { method: 'POST', headers: { 'Content-Type': type, cookie }, body: corps });
  return { http: r.status, ...(await r.json()) };
}
async function corriger(m, cookie, code, fichiers) {
  const r = await fetch(`${m.base}/api/exercices/${code}/corriger`, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify({ fichiers }) });
  return { http: r.status, ...(await r.json()) };
}

test('lireNote : « NOTE : x/10 », virgule, /20 ramené sur 10, absente = null', () => {
  assert.strictEqual(lireNote('bla\nNOTE : 7/10\nVERDICT'), 7);
  assert.strictEqual(lireNote('note: 7,5 / 10'), 7.5);
  assert.strictEqual(lireNote('NOTE : 17/20'), 8.5);
  assert.strictEqual(lireNote('NOTE : 12/10'), 10);
  assert.strictEqual(lireNote('Très bien, 8 sur 10'), null);
});

test('Gemini : prompt, image en ligne, réponse lue ; sans clé = inactif', async () => {
  assert.strictEqual(creerGemini({ cle: '' }).actif, false);
  const fichier = require('path').join(require('os').tmpdir(), `ovx-test-${process.pid}.png`);
  fs.writeFileSync(fichier, PNG);
  const vus = [];
  const g = creerGemini({ cle: 'k', fetch: async (url, o) => { vus.push([url, JSON.parse(o.body)]); return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'NOTE : 6/10' }] } }] }) }; } });
  const r = await g.corriger({ prompt: 'Corrige.', fichiers: [{ chemin: fichier, type: 'image/png' }] });
  assert.strictEqual(r.texte, 'NOTE : 6/10');
  assert.match(vus[0][0], /models\/gemini-2\.5-flash:generateContent\?key=k$/);
  const parts = vus[0][1].contents[0].parts;
  assert.strictEqual(parts[0].text, 'Corrige.');
  assert.strictEqual(parts[1].inline_data.mime_type, 'image/png');
  assert.strictEqual(vus[0][1].generationConfig.mediaResolution, 'MEDIA_RESOLUTION_LOW');
  fs.unlinkSync(fichier);
});

const LAZY = [1, 2, 3, 4, 5, 6].flatMap((t) => [1, 2, 3].map((i) => `lazy-t${t}-${i}`));

test('formation : modules, envoi, correction par l’IA, ordre, 3 essais par jour, niveau, coach, purge', async () => {
  let maintenant = new Date('2026-12-03T10:00:00Z');
  const ia = fausseIA([4, 7, 9]);
  const m = await monter({ correcteur: ia, maintenant: () => maintenant });
  try {
    const membre = cookieSession(E1, 'awa_27');
    const coach = cookieSession(ADMIN, 'overmaxx');
    m.parcours.assurer(E1, { pseudo: 'awa_27' });
    const x = m.exercices;
    assert.strictEqual(x.zone('lazy').length, 18);

    // Les 4 cartes : Lazy Mode ouvert (5 jours), les autres verrouillés.
    const accueil = await (await m.get('/formation', { cookie: membre })).text();
    assert.match(accueil, /Lazy Mode/);
    assert.match(accueil, /data-cible="2026-12-08T10:00:00.000Z"/);
    assert.strictEqual((accueil.match(/data-verrou aria/g) || []).length, 3);
    assert.strictEqual((await m.get('/formation/lancement', { cookie: membre })).status, 303);
    // Sans prompt : « Bientôt », envoi refusé.
    assert.match(await (await m.get('/formation/lazy', { cookie: membre })).text(), /Test 1 · Repost amélioré[\s\S]*Bientôt/);
    const f1 = await envoyer(m, membre);
    assert.strictEqual(f1.http, 200);
    assert.match((await corriger(m, membre, 'lazy-t1-1', [f1.nom])).erreur, /pas encore ouvert/);

    // Le coach : même vue, tout ouvert ; il règle un test (leçon) et chaque exercice (critères, prompt).
    assert.match(await (await m.get('/formation', { cookie: coach })).text(), /0 \/ 18 prêts/);
    assert.match(await (await m.get('/formation/lazy', { cookie: coach })).text(), /Réglages du test[\s\S]*Prompt à coller/);
    assert.strictEqual((await m.poster('/admin/exercices/test/lazy-t1', { description: 'Trois vidéos.', lecon: 'https://whop.com/lecon' }, { cookie: coach })).headers.get('location'), '/formation/lazy?fait=test#test-lazy-t1');
    assert.match((await m.poster('/admin/exercices/test/lazy-t1', { lecon: 'http://x' }, { cookie: coach })).headers.get('location'), /erreur/);
    for (const code of [...LAZY, 'lancement-compte', 'lancement-chauffe']) {
      const r = await m.poster(`/admin/exercices/${code}`, { prompt: `Prompt ${code} : rends NOTE : x/10`, consigne: 'Critères : voix off, 3 plans.', titre: '' }, { cookie: coach });
      assert.strictEqual(r.status, 303);
    }
    assert.match(await (await m.get('/admin/exercices/lazy-t1-1', { cookie: coach })).text(), /Critères : voix off[\s\S]*Prompt lazy-t1-1/);
    assert.strictEqual((await m.get('/formation/exercice/lazy-t1-1', { cookie: coach })).headers.get('location'), '/admin/exercices/lazy-t1-1');

    // L'élève : critères et leçon ; dans l'ordre (l'exercice 2 attend le 1).
    const pageEx = await (await m.get('/formation/exercice/lazy-t1-1', { cookie: membre })).text();
    assert.match(pageEx, /Critères de validation[\s\S]*Critères : voix off[\s\S]*https:\/\/whop.com\/lecon[\s\S]*Soumettre ta réalisation/);
    assert.match((await corriger(m, membre, 'lazy-t1-2', [f1.nom])).erreur, /exercice précédent/);
    // Un fichier d'un autre élève ne compte pas.
    assert.match((await corriger(m, cookieSession('700000000000000032', 'x'), 'lazy-t1-1', [f1.nom])).http + '', /40[13]/);

    // 1er essai : 4/10 → à refaire ; l'IA a reçu le prompt et le fichier.
    let r = await corriger(m, membre, 'lazy-t1-1', [f1.nom]);
    assert.strictEqual(r.http, 200);
    await attendre();
    assert.strictEqual(x.correction(r.id).statut, 'a_refaire');
    assert.strictEqual(x.correction(r.id).note, 4);
    assert.match(ia.appels[0].prompt, /Prompt lazy-t1-1/);
    assert.ok(fs.existsSync(ia.appels[0].fichiers[0].chemin));
    assert.strictEqual((await (await m.get(`/api/exercices/correction/${r.id}`, { cookie: membre })).json()).statut, 'a_refaire');
    // Le fichier : visible par l'élève et le coach, pas par un autre.
    assert.strictEqual((await m.get(`/fichiers/exercices/${f1.nom}`, { cookie: membre })).status, 200);
    assert.strictEqual((await m.get(`/fichiers/exercices/${f1.nom}`, { cookie: coach })).status, 200);
    assert.strictEqual((await m.get(`/fichiers/exercices/${f1.nom}`, { cookie: cookieSession('700000000000000032', 'x') })).status, 404);

    // 2e essai : 7/10 → validé, l'exercice 2 s'ouvre. Les lignes NOTE / VERDICT ne sont pas répétées dans le texte.
    r = await corriger(m, membre, 'lazy-t1-1', [(await envoyer(m, membre)).nom]);
    await attendre();
    assert.strictEqual(x.correction(r.id).statut, 'valide');
    const page1 = await (await m.get('/formation/exercice/lazy-t1-1', { cookie: membre })).text();
    assert.match(page1, /7\/10[\s\S]*4\/10/);
    assert.doesNotMatch(page1, /VERDICT/);
    assert.match(page1, /Encore 1 correction aujourd/);
    // 3e essai pour améliorer sa note : 9/10 ; puis plus d'essai aujourd'hui.
    await corriger(m, membre, 'lazy-t1-1', [(await envoyer(m, membre)).nom]);
    await attendre();
    assert.strictEqual(x.etat(E1, 'lazy-t1-1').meilleure, 9);
    assert.match((await corriger(m, membre, 'lazy-t1-1', [(await envoyer(m, membre)).nom])).erreur, /3 corrections du jour/);
    assert.strictEqual(x.parcoursZone(E1, 'lazy')[1].ouvert, true);

    // Test 1 fini : il descend en bas, avec le tampon « Terminé ».
    const avant = ia.corriger; ia.corriger = async () => ({ texte: 'NOTE : 8/10' });
    await corriger(m, membre, 'lazy-t1-2', [(await envoyer(m, membre)).nom]);
    await attendre();
    maintenant = new Date('2026-12-04T10:00:00Z');
    await corriger(m, membre, 'lazy-t1-3', [(await envoyer(m, membre)).nom]);
    await attendre();
    const module1 = await (await m.get('/formation/lazy', { cookie: membre })).text();
    assert.match(module1, /Test 2 · Commentaire[\s\S]*Test 6[\s\S]*Terminés[\s\S]*fx-tampon">Terminé[\s\S]*Test 1 · Repost/);
    maintenant = new Date('2026-12-03T10:00:00Z'); ia.corriger = avant;
    // Une erreur de l'IA ne compte pas dans les essais.
    ia.corriger = async () => { throw new Error('quota'); };
    r = await corriger(m, membre, 'lazy-t2-1', [(await envoyer(m, membre)).nom]);
    await attendre();
    assert.strictEqual(x.correction(r.id).statut, 'erreur');
    assert.strictEqual(x.etat(E1, 'lazy-t2-1').restants, 3);

    // Le reste du Lazy Mode, en 2 jours : 8/10 partout sauf une note à 6 → niveau L1, trophée rapide.
    maintenant = new Date('2026-12-05T10:00:00Z');
    let k = 0;
    ia.corriger = async () => ({ texte: `NOTE : ${k++ === 3 ? 6 : 8}/10` });
    for (const code of LAZY.slice(3)) { await corriger(m, membre, code, [(await envoyer(m, membre)).nom]); await attendre(); }
    assert.strictEqual(x.zoneFinie(E1, 'lazy'), true);
    assert.strictEqual(x.niveau(E1), 'L1');
    const lazy = x.modules(E1).find((mo) => mo.code === 'lazy');
    assert.strictEqual(lazy.rapide, true);
    const apres = await (await m.get('/formation', { cookie: membre })).text();
    assert.match(apres, /Niveau L1/);
    assert.match(apres, /Fini en 2 j/);
    assert.strictEqual((apres.match(/data-verrou aria/g) || []).length, 1); // seul Coaching reste fermé
    // Module fini : il ne se modifie plus.
    assert.match((await corriger(m, membre, 'lazy-t2-1', [(await envoyer(m, membre)).nom])).erreur, /terminé/);

    // Lance-toi fini → Coaching ouvert.
    for (const code of ['lancement-compte', 'lancement-chauffe']) { await corriger(m, membre, code, [(await envoyer(m, membre)).nom]); await attendre(); }
    assert.strictEqual(x.moduleOuvert(E1, 'coaching'), true);
    assert.doesNotMatch(await (await m.get("/formation", { cookie: membre })).text(), /data-verrou aria/);

    // Le coach reprend la main sur une copie : refuser, puis valider quand même.
    const c = x.corrections(E1, 'lazy-t2-3')[0];
    assert.match(await (await m.get(`/admin/exercices/correction/${c.id}`, { cookie: coach })).text(), /Réponse de l'IA[\s\S]*Valider quand même/);
    await m.poster(`/admin/exercices/correction/${c.id}/forcer`, { decision: 'refuse' }, { cookie: coach });
    assert.strictEqual(x.etat(E1, 'lazy-t2-3').valide, false);
    await m.poster(`/admin/exercices/correction/${c.id}/forcer`, { decision: 'valide' }, { cookie: coach });
    assert.strictEqual(x.etat(E1, 'lazy-t2-3').valide, true);

    // 10 jours après la fin : fichiers et textes effacés, les notes restent.
    const unFichier = x.corrections(E1, 'lazy-t3-2')[0].fichiers[0].nom;
    maintenant = new Date('2026-12-14T10:00:00Z');
    m.exercices.purger(() => {});
    assert.ok(x.fichier(unFichier));
    maintenant = new Date('2026-12-16T10:00:00Z');
    m.exercices.purger(() => {});
    assert.strictEqual(x.fichier(unFichier), null);
    const purgee = x.corrections(E1, 'lazy-t3-2')[0];
    assert.strictEqual(purgee.texte, null);
    assert.strictEqual(purgee.note, 8);
    assert.strictEqual(x.niveau(E1), 'L1');
  } finally { await m.fermer(); }
});

test('formation : passé à une étape plus loin par le coach, les modules sont comptés comme faits', async () => {
  const m = await monter({ correcteur: fausseIA([]) });
  try {
    const E3 = '700000000000000033'; const E4 = '700000000000000034';
    m.parcours.assurer(E3, { pseudo: 'trois' }); m.parcours.changerEtape(E3, 3);
    m.parcours.assurer(E4, { pseudo: 'quatre' }); m.parcours.changerEtape(E4, 4);
    m.exercices.definir('lazy-t1-1', { prompt: 'P' });
    // Étape 3 : Lazy Mode fait (validé par le coach), Lance-toi ouvert, Coaching fermé.
    const p3 = await (await m.get('/formation', { cookie: cookieSession(E3, 'trois') })).text();
    assert.match(p3, /Validé par ton coach/);
    assert.strictEqual((p3.match(/data-verrou aria/g) || []).length, 1);
    assert.match(await (await m.get('/formation/lazy', { cookie: cookieSession(E3, 'trois') })).text(), /Module validé par ton coach[\s\S]*Terminé/);
    assert.match((await corriger(m, cookieSession(E3, 'trois'), 'lazy-t1-1', [(await envoyer(m, cookieSession(E3, 'trois'))).nom])).erreur, /terminé/);
    // Étape 4 : Lazy Mode et Lance-toi faits, tout est ouvert ; OVERMAXX Mode reste à faire.
    const p4 = await (await m.get('/formation', { cookie: cookieSession(E4, 'quatre') })).text();
    assert.doesNotMatch(p4, /data-verrou aria/);
    assert.strictEqual((p4.match(/Validé par ton coach/g) || []).length, 2);
    assert.strictEqual(m.exercices.moduleOuvert(E4, 'coaching'), true);
    assert.strictEqual(m.exercices.zoneFinie(E4, 'overmaxx'), false);
  } finally { await m.fermer(); }
});

test('formation : sans clé Gemini, la correction est éteinte', async () => {
  const m = await monter({ correcteur: null });
  try {
    const membre = cookieSession(E1, 'awa_27');
    m.parcours.assurer(E1, { pseudo: 'awa_27' });
    m.exercices.definir('lazy-t1-1', { prompt: 'P' });
    const f = await envoyer(m, membre);
    assert.match((await corriger(m, membre, 'lazy-t1-1', [f.nom])).erreur, /pas encore activée/);
    assert.match(await (await m.get('/admin/exercices/lazy-t1-1', { cookie: cookieSession(ADMIN, 'overmaxx') })).text(), /Clé Gemini absente/);
    assert.strictEqual((await envoyer(m, membre, Buffer.from('x'), 'application/pdf')).http, 400);
  } finally { await m.fermer(); }
});
