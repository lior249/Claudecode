'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { lireNombre, extraire, compact, enMots } = require('../src/nombres');
const L = require('../src/logique');
const { creerFloh, heureLocale } = require('../src/service');

test('lire les nombres écrits par les membres', () => {
  assert.equal(lireNombre('12k'), 12000);
  assert.equal(lireNombre('1,2M'), 1200000);
  assert.equal(lireNombre('1.5 m'), 1500000);
  assert.equal(lireNombre('12 000'), 12000);
  assert.equal(lireNombre('12.000'), 12000);
  assert.equal(lireNombre('1 200 000'), 1200000);
  assert.equal(lireNombre('$50'), 50);
  assert.equal(lireNombre('50 $'), 50);
  assert.equal(lireNombre('0'), 0);
  assert.equal(lireNombre('12,5'), 13);
  assert.equal(lireNombre('beaucoup'), null);
  assert.equal(lireNombre(''), null);
  assert.equal(lireNombre('-5'), null);
});

test('comprendre une description pour pré-remplir', () => {
  assert.deepEqual(extraire('Ma vidéo a fait 1,2M vues, +800 abonnés et 50$ 🔥'), { vues: 1200000, abonnes: 800, dollars: 50 });
  assert.deepEqual(extraire('120k views et $35'), { vues: 120000, abonnes: null, dollars: 35 });
  assert.deepEqual(extraire('12 000 vues en 2 jours'), { vues: 12000, abonnes: null, dollars: null });
  assert.deepEqual(extraire('rien de chiffré'), { vues: null, abonnes: null, dollars: null });
});

test('écrire les chiffres', () => {
  assert.equal(compact(950), '950');
  assert.equal(compact(4100), '4,1K');
  assert.equal(compact(18000), '18K');
  assert.equal(compact(3200000), '3,2M');
  assert.equal(compact(14000000), '14M');
  assert.equal(enMots('vues', 2400000), '2,4 millions de vues');
  assert.equal(enMots('abonnes', 1200000), "1,2 million d'abonnés");
  assert.equal(enMots('vues', 120000), '120 000 vues');
  assert.equal(enMots('abonnes', 800), '800 abonnés');
  assert.equal(enMots('dollars', 1350), '1 350 $');
});

test('clubs et gros wins', () => {
  assert.equal(L.clubDe(999), null);
  assert.equal(L.clubDe(1000), 'goat');
  assert.equal(L.clubDe(5000), '5k');
  assert.equal(L.clubDe(25000), '10k');
  assert.equal(L.grosWin({ vues: 99999, abonnes: 499, dollars: 49 }), null);
  assert.equal(L.grosWin({ vues: 100000, abonnes: 0, dollars: 0 }), 'vues');
  // 300 000 vues = 3 × le palier ; 2 000 abonnés = 4 × ; 60 $ = 1,2 × : on met en avant les abonnés.
  assert.equal(L.grosWin({ vues: 300000, abonnes: 2000, dollars: 60 }), 'abonnes');
  assert.equal(L.grosWin({ vues: 0, abonnes: 0, dollars: 500 }), 'dollars');
});

test("gros win : l'argent, puis les vues, puis les abonnés ; 5 formulations par cas", () => {
  for (const cas of ['argent', 'vues', 'abonnes']) assert.equal(L.ACCROCHES[cas].length, 5);
  for (const niveau of ['gratuit', 'community', 'accompagnement']) assert.equal(L.PHRASES[niveau].length, 5);
  assert.equal(L.casDuWin({ vues: 300000, abonnes: 2000, dollars: 60 }), 'argent');
  assert.equal(L.casDuWin({ vues: 300000, abonnes: 2000, dollars: 0 }), 'vues');
  assert.equal(L.casDuWin({ vues: 20000, abonnes: 900, dollars: 0 }), 'vues');
  assert.equal(L.casDuWin({ vues: 0, abonnes: 900, dollars: 0 }), 'abonnes');
  // Les abonnés s'ajoutent dès 500.
  assert.equal(L.chiffresDuWin({ vues: 400000, abonnes: 800, dollars: 250 }), '**250 $** pour **400 000 vues** et **800 abonnés**');
  assert.equal(L.chiffresDuWin({ vues: 400000, abonnes: 499, dollars: 250 }), '**250 $** pour **400 000 vues**');
  assert.equal(L.chiffresDuWin({ vues: 0, abonnes: 600, dollars: 80 }), '**80 $** et **600 abonnés**');
  assert.equal(L.chiffresDuWin({ vues: 2400000, abonnes: 12000, dollars: 0 }), '**2,4 millions de vues** et **12 000 abonnés**');
  assert.equal(L.chiffresDuWin({ vues: 30000, abonnes: 900, dollars: 0 }), '**30 000 vues** et **900 abonnés**');
  assert.equal(L.chiffresDuWin({ vues: 0, abonnes: 900, dollars: 0 }), '**900 abonnés**');
  const argent = L.messageWin('gratuit', '<@1>', { vues: 400000, abonnes: 50, dollars: 250 }, () => 0);
  assert.equal(argent.split('\n')[0], '💰 <@1> vient de faire **250 $** pour **400 000 vues** !');
  assert.match(argent.split('\n')[1], /gratuite/);
  assert.match(L.messageWin('community', '<@1>', { vues: 2400000, abonnes: 0, dollars: 0 }, () => 0), /\*\*2,4 millions de vues\*\* en une seule vidéo[\s\S]*communauté/);
  assert.match(L.messageWin('accompagnement', '<@1>', { vues: 1000, abonnes: 800, dollars: 0 }, () => 0.99), /\*\*800 abonnés\*\*[\s\S]*Accompagné/);
  for (const cas of Object.values(L.ACCROCHES)) for (const a of cas) assert.match(a, /\{membre\}[\s\S]*|\{chiffres\}/);
});

test("l'aide avant de remplir : exemple et avertissement sur la niche", () => {
  assert.match(L.AIDE_RESULTAT, /Ne dévoile surtout pas ta niche/);
  assert.match(L.AIDE_RESULTAT, /J'ai fait 10k en une vidéo/);
  assert.match(L.AIDE_RESULTAT, /images en plus/);
});

test('pseudo court pour le classement', () => {
  assert.equal(L.nomCourt('🔥Germa🔥'), 'Germa');
  assert.equal(L.nomCourt('capleGODofTikTok'), 'capleGODof');
  assert.equal(L.nomCourt('``'), 'Membre');
});

const m = (pseudo, total, vues = 0, abos = 0, niveau = 'gratuit') => ({ pseudo, total_dollars: total, record_vues: vues, record_abonnes: abos, niveau });

test('classement : par club, tirets pour les clubs vides, 30 au maximum', () => {
  const s = L.classement([m('A', 500), m('B', 12000), m('C', 1500), m('D', 0, 900000)]);
  assert.deepEqual(s.map((x) => [x.code, x.lignes.map((l) => `${l.rang}${l.pseudo}`)]), [
    ['10k', ['1B']], ['5k', []], ['goat', ['2C']], ['communaute', ['3A', '4D']],
  ]);
  // 30 membres dans le 10K club : seul le 10K club s'affiche.
  const plein = L.classement([...Array.from({ length: 31 }, (_, i) => m(`M${i}`, 20000 + i)), m('petit', 10)]);
  assert.deepEqual(plein.map((x) => x.code), ['10k']);
  assert.equal(plein[0].lignes.length, 30);
  assert.equal(plein[0].lignes[0].pseudo, 'M30');
  // 29 dans le 10K club : le 5K club vide s'affiche encore (tiret), puis la place restante.
  const presque = L.classement([...Array.from({ length: 29 }, (_, i) => m(`M${i}`, 20000)), m('x', 1200), m('y', 10)]);
  assert.deepEqual(presque.map((x) => [x.code, x.lignes.length]), [['10k', 29], ['5k', 0], ['goat', 1]]);
});

test('carte du classement : colonnes alignées et couleurs', () => {
  const carte = L.carteClassement([m('Germa', 14250, 3200000, 18000, 'accompagnement'), m('Zero', 860, 310000, 1900, 'community')], 1765000000000);
  assert.equal(carte.title, '🏆 OVERMAXX 30 🏆');
  assert.match(carte.description, /\*\*💎 10K club\*\*\n```ansi/);
  assert.match(carte.description, /\*\*🔥 5K club\*\*\n```ansi\n—\n```/);
  assert.match(carte.description, /\u001b\[0;34mGerma     \u001b\[0m   14 250 \$  3,2M   18K/);
  assert.match(carte.description, /\u001b\[0;31mZero/);
  assert.match(carte.description, /<t:1765000000:R>/);
  assert.ok(carte.description.length < 4096);
  // 30 membres : la carte tient dans la limite de Discord.
  assert.match(L.carteClassement([], 1765000000000, 'https://overmaxx.online/classement').description, /\[clique ici\]\(https:\/\/overmaxx\.online\/classement\)/);
  const gros = L.carteClassement(Array.from({ length: 30 }, (_, i) => m(`Membre${i}xx`, 999999, 999999999, 999999999, 'community')));
  assert.ok(gros.description.length < 4096, String(gros.description.length));
  // L'en-tête est aligné sur les lignes.
  const sans = (t) => t.replace(/\u001b\[[\d;]*m/g, '');
  const lignes = sans(carte.description).split('\n');
  const entete = lignes.find((l) => l.startsWith('#'));
  const germa = lignes.find((l) => l.includes('Germa'));
  assert.equal(entete.indexOf('Total $') + 'Total $'.length, germa.indexOf('$') + 1);
  assert.equal(entete.indexOf('Vues') + 4, germa.indexOf('3,2M') + 4);
  assert.equal(entete.length, germa.length);
});

test('heure locale', () => {
  const t = Date.UTC(2026, 11, 5, 19, 50);
  assert.deepEqual(heureLocale(t, 'Africa/Abidjan'), { jour: '2026-12-05', minutes: 19 * 60 + 50 });
  assert.deepEqual(heureLocale(t, 'Europe/Paris'), { jour: '2026-12-05', minutes: 20 * 60 + 50 });
});

test('parcours complet : poster, compléter, valider, publier, mention de 18 h', () => {
  let t = Date.UTC(2026, 11, 5, 10, 0);
  const f = creerFloh({ maintenant: () => t });
  const r = f.nouveauResultat({ messageId: 'm1', salonId: 's', auteurId: 'u1', pseudo: 'Germa', description: 'Ma vidéo : 1,2M vues et 40$' });
  assert.equal(r.statut, 'incomplet');
  assert.deepEqual(f.prerempli(r), { description: 'Ma vidéo : 1,2M vues et 40$', vues: 1200000, abonnes: null, dollars: 40 });
  // Le même message n'est pas compté deux fois.
  assert.equal(f.nouveauResultat({ messageId: 'm1', salonId: 's', auteurId: 'u1', pseudo: 'Germa' }).id, r.id);

  assert.match(f.completer(r.id, 'u2', { vues: '1', abonnes: '1', dollars: '1' }).erreur, /auteur/);
  assert.match(f.completer(r.id, 'u1', { vues: 'plein', abonnes: '0', dollars: '0' }).erreur, /vues est illisible/);
  assert.match(f.completer(r.id, 'u1', { vues: '1', abonnes: '0', dollars: '0', description: '  ' }).erreur, /description/);
  // Un champ laissé vide vaut 0.
  assert.equal(f.completer(r.id, 'u1', { vues: '1,2M', abonnes: '', dollars: '' }).resultat.abonnes, 0);
  assert.match(f.completer(r.id, 'u1', { vues: '', abonnes: '0', dollars: '' }).erreur, /au moins un chiffre/);
  assert.equal(f.completer(r.id, 'u1', { vues: '1,2M', abonnes: '800', dollars: '40' }).resultat.statut, 'complet');
  // Il peut modifier tant que ce n'est pas vérifié.
  assert.equal(f.completer(r.id, 'u1', { vues: '1,3M', abonnes: '800', dollars: '1200' }).resultat.dollars, 1200);

  const r2 = f.nouveauResultat({ messageId: 'm2', salonId: 's', auteurId: 'u2', pseudo: 'Zero', description: 'petit résultat' });
  f.completer(r2.id, 'u2', { vues: '5000', abonnes: '10', dollars: '0' });
  const r3 = f.nouveauResultat({ messageId: 'm3', salonId: 's', auteurId: 'u3', pseudo: 'Menteur', description: 'faux' });
  f.completer(r3.id, 'u3', { vues: '0', abonnes: '0', dollars: '99999' });
  const r4 = f.nouveauResultat({ messageId: 'm4', salonId: 's', auteurId: 'u4', pseudo: 'Oubli', description: 'capture sans chiffres' });

  // 17 h 30 : rappel une seule fois, car des résultats attendent ton avis.
  t = Date.UTC(2026, 11, 5, 17, 29);
  assert.equal(f.doitRappeler(), false);
  t = Date.UTC(2026, 11, 5, 17, 30);
  assert.equal(f.doitRappeler(), true);
  assert.equal(f.doitRappeler(), false);
  assert.deepEqual(f.enAttente(), { aDecider: 3, wins: 0 });
  assert.deepEqual(f.aDecider().map((x) => x.id), [r.id, r2.id, r3.id]);

  // Validé : un résultat standard donne les records ; l'argent du classement vient des revenus mensuels seulement.
  const v1 = f.decider(r.id, 'approuve');
  assert.deepEqual(v1.club, { id: 'u1', avant: null, apres: null });
  assert.equal(f.membre('u1').total_dollars, 0);
  assert.ok(f.decider(r2.id, 'approuve').resultat);
  assert.ok(f.decider(r3.id, 'refuse').resultat);
  assert.equal(f.membre('u3').nb_resultats, 0);
  assert.match(f.decider(r4.id, 'approuve').erreur, /pas prêt/);
  // Le membre ne peut plus modifier un résultat vérifié.
  assert.match(f.completer(r.id, 'u1', { vues: '1', abonnes: '1', dollars: '1' }).erreur, /déjà été vérifié/);
  // Tu corriges un chiffre après coup.
  assert.equal(f.corriger(r.id, { vues: '1,3M', abonnes: '800', dollars: '1100' }).resultat.dollars, 1100);
  assert.equal(f.membre('u1').record_vues, 1300000);
  // Annuler retire le résultat ; revalider le remet.
  f.decider(r.id, 'complet');
  assert.equal(f.membre('u1').record_vues, 0);
  f.decider(r.id, 'approuve');
  assert.deepEqual(f.enAttente(), { aDecider: 0, wins: 0 });

  // Tu peux annuler une décision à tout moment.
  assert.equal(f.decider(r2.id, 'complet').resultat.statut, 'complet');
  assert.equal(f.decider(r2.id, 'approuve').resultat.statut, 'approuve');

  // Le gros win de Germa est publié dès la validation (Floh note le message et le salon).
  f.noterWin(r.id, 'w1', 'elite');
  assert.deepEqual(f.enAttente(), { aDecider: 0, wins: 1 });
  assert.deepEqual(f.salonsAAnnoncer(), ['elite']);
  assert.equal(f.membre('u1').record_vues, 1300000);
  assert.deepEqual(f.membresClasses().map((x) => x.pseudo).sort(), ['Germa', 'Zero']);

  // 18 h : une seule mention par salon win, une fois par jour.
  t = Date.UTC(2026, 11, 5, 17, 59);
  assert.equal(f.doitAnnoncer(), false);
  t = Date.UTC(2026, 11, 5, 18, 0);
  assert.equal(f.doitAnnoncer(), true);
  f.marquerAnnonces();
  assert.equal(f.doitAnnoncer(), false);
  assert.deepEqual(f.salonsAAnnoncer(), []);
  // Le lendemain à 18 h, sans nouveau gros win : pas de mention.
  t = Date.UTC(2026, 11, 6, 18, 0);
  assert.equal(f.doitAnnoncer(), false);
  assert.equal(f.doitRappeler(), false);
  // Annuler la validation retire le gros win.
  f.noterWin(r.id, null, null);
  assert.equal(f.resultat(r.id).win_id, null);

  // Un 2e résultat le lendemain : le total s'additionne, le record reste le plus haut.
  const r5 = f.nouveauResultat({ messageId: 'm5', salonId: 's', auteurId: 'u1', pseudo: 'Germa', description: 'encore' });
  f.completer(r5.id, 'u1', { vues: '200k', abonnes: '100', dollars: '4000' });
  f.decider(r5.id, 'approuve');
  assert.equal(f.membre('u1').total_vues, 1500000);
  assert.equal(f.membre('u1').record_vues, 1300000);

  // Le résultat oublié : un rappel au bout de 24 h, une seule fois.
  // Les résultats du salon de test ne comptent jamais.
  const rt = f.nouveauResultat({ messageId: 'mt', salonId: 'test', auteurId: 'u1', pseudo: 'Germa', description: 'test', test: true });
  f.completer(rt.id, 'u1', { vues: '200k', abonnes: '0', dollars: '9999' });
  assert.equal(f.aDecider().some((x) => x.id === rt.id), false);
  assert.match(f.decider(rt.id, 'approuve').erreur, /introuvable/);
  assert.deepEqual(f.aRelancer().map((x) => x.id), [r4.id]);
  assert.deepEqual(f.aRelancer(), []);
  // Message supprimé : le résultat ne compte plus ; déjà classé : il reste.
  assert.equal(f.supprimerMessage('m4').statut, 'supprime');
  // Un résultat validé, supprimé par le membre : il reste dans le classement.
  const r6 = f.nouveauResultat({ messageId: 'm6', salonId: 's', auteurId: 'u2', pseudo: 'Zero', description: 'x' });
  f.completer(r6.id, 'u2', { vues: '1000', abonnes: '0', dollars: '300' });
  f.decider(r6.id, 'approuve');
  assert.equal(f.membre('u2').nb_resultats, 2);
  assert.equal(f.supprimerMessage('m6'), null);
  assert.equal(f.membre('u2').nb_resultats, 2);
  assert.equal(f.supprimerMessage('m1'), null);
});

test('réglages', () => {
  const f = creerFloh();
  assert.equal(f.reglage('salon_stats'), null);
  f.regler('salon_stats', '123');
  assert.equal(f.reglage('salon_stats'), '123');
  f.regler('salon_stats', '');
  assert.equal(f.reglage('salon_stats'), null);
});

test('commandes et réponses Discord', () => {
  const { commandes, reponseResultat } = require('../src/bot');
  const c = commandes();
  assert.deepEqual(c.map((x) => x.name), ['configurer', 'valider', 'reinitialiser', 'classement', 'ovm-concours', 'concours-gerer', 'trophees-anciens']);
  assert.equal(c[0].options.length, 15);
  const k = c.find((x) => x.name === 'ovm-concours');
  assert.deepEqual(k.options.map((o) => o.name), ['suivi', 'gagnants', 'jours', 'reduction', 'mois', 'role', 'role2', 'role3', 'banniere', 'image']);
  assert.deepEqual(c[0].options.map((o) => o.name).slice(5, 8), ['upgrade', 'notifications', 'test']);
  const base = { id: 7, auteur_id: '42', vues: 120000, abonnes: 800, dollars: 50 };
  const inc = reponseResultat({ ...base, statut: 'incomplet' });
  assert.match(inc.embeds[0].description, /<@42>/);
  assert.equal(inc.components[0].toJSON().components[0].custom_id, 'floh:completer:7');
  assert.match(reponseResultat({ ...base, statut: 'complet' }).embeds[0].description, /demande une modification/);
  const t = reponseResultat({ ...base, statut: 'complet', test: 1 });
  assert.equal(t.components[0].toJSON().components[0].custom_id, 'floh:apercu:7');
  // Sous le post, seulement le bouton du membre (quand tu demandes une modification).
  const ids = (rep) => rep.components.map((c) => c.toJSON().components.map((b) => b.custom_id || b.url));
  assert.deepEqual(ids(reponseResultat({ ...base, statut: 'complet' })), [['floh:completer:7']]);
  assert.deepEqual(ids(reponseResultat({ ...base, statut: 'approuve' })), []);
  // Tes boutons de coach, sur la carte du salon de notifications.
  const { carteNotif } = require('../src/bot');
  const r = { ...base, pseudo: 'Germa', description: 'Ma vidéo', salon_id: 's', message_id: 'm' };
  const n = carteNotif({ ...r, statut: 'complet' }, { guildId: 'g' });
  assert.deepEqual(ids(n), [['floh:ok:7', 'floh:modif:7', 'floh:corr:7', 'floh:non:7', 'https://discord.com/channels/g/s/m']]);
  assert.match(n.embeds[0].description, /Gros win/);
  const ok = carteNotif({ ...r, statut: 'approuve', win_id: 'w' }, { guildId: 'g' });
  assert.match(ok.embeds[0].title, /Validé · dans le classement · gros win publié/);
  assert.deepEqual(ids(ok), [['floh:annuler:7', 'https://discord.com/channels/g/s/m']]);
});

test('trophée : le message de la carte mentionne le membre, avec le trophée et l\'action', () => {
  const { messageTrophee } = require('../src/logique');
  assert.strictEqual(messageTrophee('<@1>', { titre: 'Vues Or', action: '1 000 000 de vues en une vidéo' }),
    '🏆 <@1> vient de débloquer le trophée **Vues Or** : 1 000 000 de vues en une vidéo !');
});

test('revenu total du mois : du 28 au 5, un par mois (le dernier compte), total et record, Monthly record board', () => {
  let t = Date.UTC(2026, 10, 10, 10, 0);
  const f = creerFloh({ maintenant: () => t });
  const poster = (id, auteur = 'u1') => f.nouveauResultat({ messageId: id, salonId: 's', auteurId: auteur, pseudo: auteur === 'u1' ? 'Germa' : 'Zero', description: 'Mon mois' });
  // Le 10 : fermé.
  const a = poster('a');
  assert.equal(L.moisDuRevenu(t), null);
  assert.match(f.completer(a.id, 'u1', { dollars: '1200' }, { type: 'mensuel' }).erreur, /entre le 28/);
  // Le 29 novembre : novembre.
  t = Date.UTC(2026, 10, 29, 10, 0);
  const r = f.completer(a.id, 'u1', { dollars: '1 200', description: 'Mon mois de novembre' }, { type: 'mensuel' }).resultat;
  assert.deepEqual([r.type, r.mois, r.dollars, r.vues], ['mensuel', '2026-11', 1200, 0]);
  assert.match(f.completer(a.id, 'u1', { dollars: '' }, { type: 'mensuel' }).erreur, /vues ou tes dollars/);
  assert.deepEqual(f.decider(a.id, 'approuve').club, { id: 'u1', avant: null, apres: 'goat' });
  // Le 3 décembre : encore novembre ; ce nouveau revenu remplace le premier.
  t = Date.UTC(2026, 11, 3, 10, 0);
  const b = poster('b');
  f.completer(b.id, 'u1', { dollars: '1500' }, { type: 'mensuel' });
  f.decider(b.id, 'approuve');
  assert.equal(f.membre('u1').total_dollars, 1500);
  // Octobre (posté le 30 octobre) : les mois s'additionnent ; le record est le meilleur mois.
  t = Date.UTC(2026, 9, 30, 10, 0);
  const c = poster('c');
  f.completer(c.id, 'u1', { dollars: '800' }, { type: 'mensuel' });
  f.decider(c.id, 'approuve');
  assert.deepEqual([f.membre('u1').total_dollars, f.membre('u1').record_mois, f.membre('u1').record_mois_de], [2300, 1500, '2026-11']);
  // Un résultat standard avec des dollars ne change pas le total.
  const d = poster('d');
  f.completer(d.id, 'u1', { vues: '200k', dollars: '9000' });
  f.decider(d.id, 'approuve');
  assert.equal(f.membre('u1').total_dollars, 2300);
  // Gros win du mois, et le Monthly record board.
  assert.match(L.messageWin('gratuit', '<@u1>', f.resultat(b.id), () => 0), /Récap de novembre 2026 : <@u1> termine le mois avec \*\*1 500 \$\*\* !/);
  const records = L.carteRecords(f.membresClasses(), 1765000000000);
  assert.match(records.title, /MONTHLY RECORD BOARD/);
  assert.match(records.description, /🥇 \*\*Germa\*\* · 1 500 \$ · novembre 2026/);
  assert.match(L.carteRecords([]).description, /Aucun revenu du mois/);
});

test('le choix du type : « Revenu total du mois » grisé hors du 28 au 5', () => {
  const { choixType } = require('../src/bot');
  const boutons = (ms, r = { id: 1 }) => choixType(r, ms).toJSON().components;
  const ouvert = boutons(Date.UTC(2026, 10, 30));
  assert.deepEqual(ouvert.map((b) => [b.label, Boolean(b.disabled)]), [['Résultat standard', false], ['Monétisation activée', false], ['Récap de novembre', false]]);
  const ferme = boutons(Date.UTC(2026, 10, 15));
  assert.deepEqual(ferme.map((b) => Boolean(b.disabled)), [false, false, true]);
  // Un revenu du mois déjà rempli reste modifiable après le 5.
  assert.equal(boutons(Date.UTC(2026, 11, 9), { id: 1, type: 'mensuel', mois: '2026-11' })[2].disabled, false);
});

test('passage aux revenus mensuels : les anciens totaux sont recalculés une seule fois', () => {
  const f = creerFloh({ maintenant: () => Date.UTC(2026, 11, 5) });
  const r = f.nouveauResultat({ messageId: 'x', salonId: 's', auteurId: 'u1', pseudo: 'Germa', description: 'vieux' });
  f.completer(r.id, 'u1', { vues: '1', dollars: '5000' });
  f.decider(r.id, 'approuve');
  f.db.prepare('UPDATE membres SET total_dollars = 5000').run();
  assert.deepEqual(f.recalculerTous(), [{ id: 'u1', avant: '5k', apres: null }]);
  assert.equal(f.membre('u1').total_dollars, 0);
  assert.deepEqual(f.recalculerTous(), []);
});

test('trophées : un seul message (un trophée, ou N à la fois) avec la liste', () => {
  const t1 = { titre: 'Vues Or', action: '1 000 000 de vues en une vidéo' };
  const t2 = { titre: 'Créateur', action: '100 000 abonnés gagnés en une vidéo' };
  assert.strictEqual(L.messageTrophees('<@1>', [t1]), '🏆 <@1> vient de débloquer **un trophée** !\n• **Vues Or** · 1 000 000 de vues en une vidéo');
  assert.match(L.messageTrophees('<@1>', [t1, t2]), /^🏆 <@1> vient de débloquer \*\*2 trophées\*\* à la fois !\n• \*\*Vues Or\*\*[^\n]*\n• \*\*Créateur\*\* · 100 000 abonnés/);
});
test('nouveau club : message de réduction (GOAT −50 %, 5K −75 %, 10K offert)', () => {
  const { messageReduction, CLUBS } = require('../src/logique');
  const club = (c) => CLUBS.find((x) => x.code === c);
  assert.match(messageReduction('<@1>', club('goat')), /<@1> entre dans le \*\*GOAT\*\*[\s\S]*−50 %/);
  assert.match(messageReduction('<@1>', club('5k')), /−75 %/);
  assert.match(messageReduction('<@1>', club('10k')), /\*\*offert\*\*/);
});

test('récap du mois avec les vues (un chiffre à 0 non mentionné) et monétisation activée', () => {
  let t = Date.UTC(2026, 10, 29, 10, 0);
  const f = creerFloh({ maintenant: () => t });
  const poster = (id) => f.nouveauResultat({ messageId: id, salonId: 's', auteurId: 'u1', pseudo: 'Germa', description: 'x' });
  // Récap : vues seulement (dollars à 0, pas mentionnés), puis vues et dollars.
  const a = poster('a');
  const r = f.completer(a.id, 'u1', { vues: '2,5M', dollars: '' }, { type: 'mensuel' }).resultat;
  assert.deepEqual([r.type, r.vues, r.dollars], ['mensuel', 2500000, 0]);
  assert.equal(L.grosWin(r), 'vues');
  const msg = L.messageWin('gratuit', '<@u1>', r, () => 0);
  assert.match(msg, /2,5 millions de vues|2 500 000 vues|vues/);
  assert.doesNotMatch(msg, /\$/);
  const b = poster('b');
  const r2 = f.completer(b.id, 'u1', { vues: '1M', dollars: '900' }, { type: 'mensuel' }).resultat;
  assert.match(L.chiffresDuWin(r2), /900 \$.* et .*vues/);
  const { chiffres } = require('../src/bot');
  assert.doesNotMatch(chiffres(r), /Dollars/);
  assert.match(chiffres(r2), /Dollars au total/);
  // Monétisation : rien à remplir, toujours publiée, ne compte pas dans le total.
  const c = poster('c');
  const m = f.completer(c.id, 'u1', {}, { type: 'monetisation' }).resultat;
  assert.deepEqual([m.type, m.statut, m.dollars], ['monetisation', 'complet', 0]);
  assert.equal(L.grosWin(m), 'monetisation');
  const textes = new Set([0, 0.2, 0.4, 0.6, 0.8].map((h) => L.messageWin('gratuit', '<@u1>', m, () => h).split('\n')[0]));
  assert.equal(textes.size, 5);
  for (const x of textes) assert.match(x, /<@u1>/);
  assert.equal(L.ACCROCHES.monetisation.length, 5);
  f.decider(c.id, 'approuve');
  assert.equal(f.membre('u1').total_dollars, 0);
});

test('décliner : seul l\'auteur, la réponse disparaît, pas de relance ni de classement', () => {
  let t = Date.UTC(2026, 10, 10, 10, 0);
  const f = creerFloh({ maintenant: () => t });
  const r = f.nouveauResultat({ messageId: 'd1', salonId: 's', auteurId: 'u1', pseudo: 'Germa', description: 'x' });
  const { reponseResultat } = require('../src/bot');
  const boutons = reponseResultat(r).components[0].toJSON().components.map((b) => b.label);
  assert.deepEqual(boutons, ['Compléter mon résultat', 'Décliner']);
  assert.match(f.decliner(r.id, 'u2').erreur, /auteur/);
  assert.equal(f.decliner(r.id, 'u1').resultat.statut, 'decline');
  assert.match(f.decliner(r.id, 'u1').erreur, /n'existe plus/);
  t += 25 * 3600 * 1000;
  assert.equal(f.aRelancer().length, 0);
});

test('concours au mérite : lots par place, classement des participants (🚀) sur les résultats validés pendant le concours, gagnants', () => {
  const { lireLots, carteConcours, messageGain } = require('../src/concours');
  assert.deepEqual(lireLots('100/75/50', '6/3', 4).lots, [{ pct: 100, mois: 6 }, { pct: 75, mois: 3 }, { pct: 50, mois: 3 }, { pct: 50, mois: 3 }]);
  assert.deepEqual(lireLots('50%', '12', 1).lots, [{ pct: 50, mois: 12 }]);
  assert.match(lireLots('150', '3', 1).erreur, /1 à 100/);
  assert.match(lireLots('50', '', 1).erreur, /durée/);

  let t = Date.UTC(2026, 11, 1, 10, 0);
  const f = creerFloh({ maintenant: () => t });
  const k = f.concours;
  assert.match(k.creer({ titre: 'X', suivi: 'vues', gagnants: 0, lots: [], jours: 7 }).erreur, /gagnants/);
  // Avant le concours : ne compte pas.
  const avant = f.nouveauResultat({ messageId: 'p0', salonId: 's', auteurId: 'u1', pseudo: 'Germa', description: 'x' });
  f.completer(avant.id, 'u1', { vues: '900k' }); f.decider(avant.id, 'approuve');
  t += 1000;
  const c = k.creer({ titre: 'Le concours des vues', description: 'Le plus de vues cumulées gagne.', criteres: '- Poster tes résultats\n- Être membre de la formation',
    suivi: 'vues', gagnants: 2, lots: lireLots('100/50', '6/1', 2).lots, jours: 7 }).concours;
  k.noterMessage(c.id, 'sc', 'mc');
  const poster = (id, auteur, vues, ok = true) => {
    t += 60000;
    const r = f.nouveauResultat({ messageId: id, salonId: 's', auteurId: auteur, pseudo: auteur, description: 'x' });
    f.completer(r.id, auteur, { vues }); if (ok) f.decider(r.id, 'approuve');
    return r;
  };
  poster('a1', 'u1', '150k'); poster('a2', 'u1', '90k'); poster('a3', 'u1', '120k');
  poster('b1', 'u2', '2M'); poster('b2', 'u2', '300k', false); // pas validé : ne compte pas
  poster('c1', 'u3', '500k'); poster('c2', 'u3', '500k'); poster('c3', 'u3', '500k'); // n'a pas cliqué sur 🚀
  const fusee = new Set(['u1', 'u2']);
  assert.deepEqual(k.classement(c, fusee).map((x) => [x.id, x.score]), [['u2', 2000000], ['u1', 360000]]);
  assert.deepEqual(k.classement({ ...c, suivi: 'resultats' }, fusee).map((x) => [x.id, x.score]), [['u1', 3], ['u2', 1]]);
  assert.deepEqual(k.classement(c).map((x) => x.id), ['u2', 'u3', 'u1'], 'sans filtre 🚀 : tout le monde');
  const carte = carteConcours(c, { classement: k.classement(c, fusee) });
  assert.equal(carte.title, 'Le concours des vues');
  assert.match(carte.description, /1\. Poster tes résultats\n2\. Être membre de la formation\n3\. .*Clique sur 🚀/);
  assert.match(carte.description, /le cumul des vues de tous tes résultats/);
  assert.match(carte.description, /Durée\*\* : 1 semaine/);
  assert.match(carte.description, /classement en direct \(top 10\)/);
  assert.match(carte.description, /🥇 1re place : \*\*−100 %\*\* sur la formation pendant \*\*6 mois\*\*/);
  assert.match(carte.description, /🥇 <@u2> · 2 000 000 vues\n🥈 <@u1> · 360 000 vues/);
  // Réservé aux gratuits : affiché dans les conditions.
  const reserve = k.creer({ titre: 'G', suivi: 'resultats', gagnants: 1, lots: lireLots('100', '12', 1).lots, jours: 12, roleIds: ['r9', 'r8'] }).concours;
  assert.equal(reserve.role_id, 'r9,r8');
  assert.match(carteConcours(reserve).description, /👥 Réservé à <@&r9>, <@&r8>\./);
  assert.doesNotMatch(carte.description, /Réservé/);
  assert.match(k.creer({ titre: 'X', suivi: 'vues', gagnants: 1, lots: [], jours: 1, public: 'vip' }).erreur, /participer/);
  // Modifier / supprimer : seulement dans l'heure qui suit la création.
  const m1 = k.creer({ titre: 'Faux', suivi: 'resultats', gagnants: 1, lots: lireLots('50', '1', 1).lots, jours: 2 }).concours;
  assert.equal(k.modifiable(m1), true);
  const m2 = k.modifier(m1.id, { titre: 'Vrai titre', description: 'd', criteres: 'c', lots: lireLots('100', '12', 1).lots }).concours;
  assert.deepEqual([m2.titre, m2.lots], ['Vrai titre', [{ pct: 100, mois: 12 }]]);
  t += 3600001;
  assert.match(k.modifier(m1.id, { titre: 'X' }).erreur, /dans l'heure/);
  assert.match(k.supprimer(m1.id).erreur, /dans l'heure/);
  const m3 = k.creer({ titre: 'À supprimer', suivi: 'resultats', gagnants: 1, lots: lireLots('50', '1', 1).lots, jours: 2 }).concours;
  assert.equal(k.supprimer(m3.id).concours.id, m3.id);
  assert.equal(k.un(m3.id), null);
  // Pas encore fini.
  assert.equal(k.aTerminer().length, 0);
  t = c.fin + 1;
  // Un résultat posté après la fin ne compte pas.
  poster('a9', 'u2', '900k');
  assert.equal(k.aTerminer().length, 1);
  const fin = k.terminer(c.id, fusee);
  assert.deepEqual(fin.gagnants.map((g) => [g.rang, g.discord_id, g.score, g.pct, g.mois]), [[1, 'u2', 2000000, 100, 6], [2, 'u1', 360000, 50, 1]]);
  assert.equal(k.terminer(c.id, fusee), null, 'une seule fois');
  assert.match(carteConcours(fin.concours, { gagnants: fin.gagnants }).description, /Les gagnants[\s\S]*🥇 <@u2> · 2 000 000 vues → \*\*−100 %[\s\S]*🥈 <@u1>/);
  // Livraison : le code du site, puis le fil privé.
  assert.equal(k.aLivrer().length, 2);
  k.noterCode(c.id, 1, 'WIN-ABCDEF', 'https://site/reduction?code=WIN-ABCDEF');
  const msg = messageGain(fin.concours, k.gagnant(c.id, 1));
  assert.match(msg, /<@u2>/); assert.match(msg, /−100 %\*\* sur la formation pendant \*\*6 mois/); assert.match(msg, /WIN-ABCDEF/);
  k.noterFil(c.id, 1, 'fil1');
  // L'annonce reste ; le message du concours disparaît 3 jours après la fin.
  const { annonceFin } = require('../src/concours');
  assert.match(annonceFin(fin.concours, fin.gagnants, 'w1'), /terminé[\s\S]*🥇 <@u2> · 2 000 000 vues → \*\*−100 %[\s\S]*<#w1>/);
  assert.equal(k.aRetirer().length, 0);
  t += 3 * 86400000;
  assert.deepEqual(k.aRetirer().map((x) => x.id), [c.id]);
  k.noterRetire(c.id);
  assert.equal(k.aRetirer().length, 0);
  assert.deepEqual(k.aLivrer().map((g) => g.rang), [2]);
});

test('salon des résultats : seul un message avec une image est un résultat', () => {
  const { estResultat } = require('../src/bot');
  const msg = (pieces) => ({ attachments: new Map(pieces.map((p, n) => [String(n), p])) });
  assert.equal(estResultat(msg([])), false);
  assert.equal(estResultat(msg([{ name: 'doc.pdf', contentType: 'application/pdf' }])), false);
  assert.equal(estResultat(msg([{ name: 'capture.png', contentType: 'image/png' }])), true);
  assert.equal(estResultat(msg([{ name: 'voice-message.ogg', contentType: 'audio/ogg' }])), false);
  assert.equal(estResultat(msg([{ name: 'video.mp4', contentType: 'video/mp4' }])), false);
  assert.equal(estResultat(msg([{ name: 'notes.txt', contentType: 'text/plain' }])), false);
  assert.equal(estResultat(msg([{ name: 'capture.jpg' }])), true);
});

test('🚀 du coach : monétisation validée tout de suite, sans rien remplir', () => {
  const f = creerFloh();
  const r = f.nouveauResultat({ messageId: 'm9', salonId: 's', auteurId: 'u1', pseudo: 'Léa', description: 'capture', test: false });
  const res = f.monetiser(r.id);
  assert.equal(res.resultat.statut, 'approuve');
  assert.equal(res.resultat.type, 'monetisation');
  assert.equal(res.resultat.dollars, 0);
  assert.match(f.monetiser(r.id).erreur, /Déjà/);
});
