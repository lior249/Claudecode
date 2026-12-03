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

test('formation : envoi, correction par l’IA, ordre, 3 essais par jour, niveau, coach', async () => {
  const ia = fausseIA([4, 7, 9]);
  const m = await monter({ correcteur: ia });
  try {
    const membre = cookieSession(E1, 'awa_27');
    const coach = cookieSession(ADMIN, 'overmaxx');
    m.parcours.assurer(E1, { pseudo: 'awa_27' });
    const x = m.exercices;

    // Sans prompt : « bientôt disponible », envoi refusé.
    assert.match(await (await m.get('/formation', { cookie: membre })).text(), /Lazy Mode[\s\S]*Bientôt disponible/);
    const f1 = await envoyer(m, membre);
    assert.strictEqual(f1.http, 200);
    assert.match((await corriger(m, membre, 'lazy-3', [f1.nom])).erreur, /pas encore ouvert/);

    // Le coach colle les prompts (Gestion › Exercices).
    assert.match(await (await m.get('/admin/exercices', { cookie: coach })).text(), /Gemini actif[\s\S]*Prompt à coller/);
    for (const code of ['lazy-1', 'lazy-2', 'lazy-3', 'lazy-4', 'lazy-5', 'lazy-6']) {
      const r = await m.poster(`/admin/exercices/${code}`, { prompt: `Prompt ${code} : rends NOTE : x/10`, consigne: 'Fais-le.', lecon: 'https://whop.com/lecon' }, { cookie: coach });
      assert.strictEqual(r.status, 303);
    }
    assert.strictEqual(x.un('lazy-1').lecon, 'https://whop.com/lecon');

    // Dans l'ordre : le test 2 est verrouillé tant que le 1 n'est pas validé.
    assert.match((await corriger(m, membre, 'lazy-2', [f1.nom])).erreur, /exercice précédent/);
    // Un fichier d'un autre élève ne compte pas.
    assert.match((await corriger(m, cookieSession('700000000000000032', 'x'), 'lazy-1', [f1.nom])).http + '', /40[13]/);

    // 1er essai : 4/10 → à refaire ; l'IA a reçu le prompt et le fichier.
    let r = await corriger(m, membre, 'lazy-1', [f1.nom]);
    assert.strictEqual(r.http, 200);
    await attendre();
    assert.strictEqual(x.correction(r.id).statut, 'a_refaire');
    assert.strictEqual(x.correction(r.id).note, 4);
    assert.match(ia.appels[0].prompt, /Prompt lazy-1/);
    assert.ok(fs.existsSync(ia.appels[0].fichiers[0].chemin));
    const etat = await (await m.get(`/api/exercices/correction/${r.id}`, { cookie: membre })).json();
    assert.strictEqual(etat.statut, 'a_refaire');
    // Le fichier : visible par l'élève et le coach, pas par un autre.
    assert.strictEqual((await m.get(`/fichiers/exercices/${f1.nom}`, { cookie: membre })).status, 200);
    assert.strictEqual((await m.get(`/fichiers/exercices/${f1.nom}`, { cookie: coach })).status, 200);
    assert.strictEqual((await m.get(`/fichiers/exercices/${f1.nom}`, { cookie: cookieSession('700000000000000032', 'x') })).status, 404);

    // 2e essai : 7/10 → validé, le test 2 s'ouvre.
    r = await corriger(m, membre, 'lazy-1', [(await envoyer(m, membre)).nom]);
    await attendre();
    assert.strictEqual(x.correction(r.id).statut, 'valide');
    const page1 = await (await m.get('/formation/lazy-1', { cookie: membre })).text();
    assert.match(page1, /7\/10[\s\S]*4\/10/);
    assert.match(page1, /Il te reste 1 correction/);
    // 3e essai pour améliorer sa note : 9/10 ; puis plus d'essai aujourd'hui.
    await corriger(m, membre, 'lazy-1', [(await envoyer(m, membre)).nom]);
    await attendre();
    assert.strictEqual(x.etat(E1, 'lazy-1').meilleure, 9);
    assert.match((await corriger(m, membre, 'lazy-1', [(await envoyer(m, membre)).nom])).erreur, /3 corrections du jour/);
    assert.strictEqual(x.parcoursZone(E1, 'lazy')[1].ouvert, true);
    assert.strictEqual(x.niveau(E1), null);

    // Une erreur de l'IA ne compte pas dans les essais.
    ia.corriger = async () => { throw new Error('quota'); };
    r = await corriger(m, membre, 'lazy-2', [(await envoyer(m, membre)).nom]);
    await attendre();
    assert.strictEqual(x.correction(r.id).statut, 'erreur');
    assert.strictEqual(x.etat(E1, 'lazy-2').restants, 3);

    // Niveau : 8/10 ou plus partout = L2 ; une note entre 6 et 8 = L1.
    const notes = [8, 9, 6, 8, 10];
    ia.corriger = async () => ({ texte: `NOTE : ${notes.shift()}/10` });
    for (const code of ['lazy-2', 'lazy-3', 'lazy-4', 'lazy-5', 'lazy-6']) {
      await corriger(m, membre, code, [(await envoyer(m, membre)).nom]);
      await attendre();
    }
    assert.strictEqual(x.zoneFinie(E1, 'lazy'), true);
    assert.strictEqual(x.niveau(E1), 'L1');
    const liste = await (await m.get('/formation', { cookie: membre })).text();
    assert.match(liste, /Niveau L1/);
    assert.match(liste, /Badge OVM bronze/);

    // Le coach reprend la main : il refuse la copie du test 4 (6/10)…
    const c4 = x.corrections(E1, 'lazy-4')[0];
    assert.match(await (await m.get(`/admin/exercices/correction/${c4.id}`, { cookie: coach })).text(), /Réponse de l'IA[\s\S]*Valider quand même/);
    await m.poster(`/admin/exercices/correction/${c4.id}/forcer`, { decision: 'refuse' }, { cookie: coach });
    assert.strictEqual(x.etat(E1, 'lazy-4').valide, false);
    assert.strictEqual(x.niveau(E1), null);
    // … puis la valide quand même.
    await m.poster(`/admin/exercices/correction/${c4.id}/forcer`, { decision: 'valide' }, { cookie: coach });
    assert.strictEqual(x.etat(E1, 'lazy-4').valide, true);
    assert.strictEqual(x.niveau(E1), 'L1');
  } finally { await m.fermer(); }
});

test('formation : sans clé Gemini, la correction est éteinte', async () => {
  const m = await monter({ correcteur: null });
  try {
    const membre = cookieSession(E1, 'awa_27');
    m.parcours.assurer(E1, { pseudo: 'awa_27' });
    m.exercices.definir('lazy-1', { prompt: 'P' });
    const f = await envoyer(m, membre);
    assert.match((await corriger(m, membre, 'lazy-1', [f.nom])).erreur, /pas encore activée/);
    assert.match(await (await m.get('/admin/exercices', { cookie: cookieSession(ADMIN, 'overmaxx') })).text(), /Clé Gemini absente/);
    assert.strictEqual((await envoyer(m, membre, Buffer.from('x'), 'application/pdf')).http, 400);
  } finally { await m.fermer(); }
});
