'use strict';

// Pages de la formation corrigée par l'IA.
//  - Formation : 4 grandes cartes (Lazy Mode, OVERMAXX Mode, Lance-toi, Coaching), grises et verrouillées tant qu'elles ne sont pas ouvertes.
//  - Un module : ses tests, présentés comme la Trophy room (le texte, puis les exercices 1, 2, 3).
//  - Un exercice : les critères, la leçon, l'envoi et les corrections (élève) ; ou ses réglages (coach).
const fs = require('fs');
const path = require('path');
const { echapper, formatDate } = require('./pages');
const { page } = require('./pages-parcours');

const TEINTES = { lazy: '#2f9e5b', overmaxx: '#e0621b', lancement: '#6d5cf0', coaching: '#2f7be0' };
// Illustrations des cartes : une image public/formation/<module>.png si elle existe, sinon un dessin.
const DESSINS = {
  lazy: '<path d="M60 18 30 70h22l-6 42 36-58H60z" fill="url(#g-lazy)" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-linejoin="round"/>',
  overmaxx: '<path d="M60 112c-22 0-36-15-36-34 0-16 9-25 17-36 2 10 7 15 12 17-2-15 6-31 19-41-1 15 9 25 17 36 6 8 7 15 7 24 0 19-14 34-36 34z" fill="url(#g-overmaxx)" stroke="#fff" stroke-opacity=".35" stroke-width="2"/><path d="M60 104c-9 0-15-6-15-14 0-9 8-14 11-22 4 7 15 12 15 22 0 8-5 14-11 14z" fill="#fff" fill-opacity=".55"/>',
  lancement: '<path d="M60 10c18 12 26 32 24 58l12 16-6 14-14-8H44l-14 8-6-14 12-16c-2-26 6-46 24-58z" fill="url(#g-lancement)" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-linejoin="round"/><circle cx="60" cy="48" r="10" fill="#0d0d10" stroke="#fff" stroke-opacity=".6" stroke-width="3"/><path d="M52 98c2 10 5 16 8 20 3-4 6-10 8-20z" fill="#ffb547"/>',
  coaching: '<path d="M26 70V58a34 34 0 0 1 68 0v12" fill="none" stroke="url(#g-coaching)" stroke-width="9" stroke-linecap="round"/><rect x="16" y="62" width="22" height="34" rx="9" fill="url(#g-coaching)"/><rect x="82" y="62" width="22" height="34" rx="9" fill="url(#g-coaching)"/><path d="M93 96c0 10-10 16-24 16" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="4" stroke-linecap="round"/>',
};
const IMAGES = Object.fromEntries(Object.keys(TEINTES).map((k) => [k, fs.existsSync(path.join(__dirname, '..', 'public', 'formation', `${k}.png`))]));
const illustration = (code) => (IMAGES[code] ? `<img class="fm-illu" src="/static/formation/${code}.png" alt="" loading="lazy">`
  : `<svg class="fm-illu" viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="g-${code}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="${TEINTES[code]}"/></linearGradient></defs>${DESSINS[code] || ''}</svg>`);

const I = {
  chrono: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 2.5h5M12 2.5V6"/></svg>',
  cadenas: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
  ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  liste: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/></svg>',
  lecon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m10 8.5 5.5 3.5-5.5 3.5z"/></svg>',
  reglages: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
};

const STYLE = `<style>
  .fm-liste { display:grid; gap:14px; }
  @media (min-width: 900px) { .fm-liste { grid-template-columns:1fr 1fr; } }
  .fm-carte { --teinte:#444; position:relative; display:grid; align-content:space-between; min-height:178px; padding:18px 20px 20px; border-radius:28px; overflow:hidden; isolation:isolate;
    background:linear-gradient(105deg, #1b1b1e 38%, color-mix(in srgb, var(--teinte) 55%, #1b1b1e) 130%); border:1px solid rgba(255,255,255,.09); color:#fff; text-decoration:none; }
  .fm-carte::after { content:""; position:absolute; inset:0; border-radius:inherit; box-shadow:inset 0 1px 0 rgba(255,255,255,.08); pointer-events:none; }
  .fm-illu { position:absolute; z-index:-1; right:-26px; top:50%; width:200px; height:200px; transform:translateY(-50%) rotate(-8deg); object-fit:contain;
    filter:drop-shadow(0 18px 30px rgba(0,0,0,.55)); }
  .fm-carte > div { position:relative; z-index:1; }
  .fm-carte h2 { margin:20px 0 6px; font-size:27px; font-weight:800; letter-spacing:-.01em; }
  .fm-carte p { margin:0; max-width:78%; color:rgba(255,255,255,.58); font-size:14.5px; line-height:1.45; }
  .fm-pastille { justify-self:start; display:inline-flex; align-items:center; gap:8px; padding:8px 14px; border-radius:999px; background:rgba(255,255,255,.09);
    backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px); font-weight:600; font-size:15px; font-variant-numeric:tabular-nums; white-space:nowrap; }
  .fm-pastille svg { width:19px; height:19px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
  .fm-pastille[data-ton="retard"] { color:#ff6b6b; } .fm-pastille[data-ton="fini"] { color:#5ee39a; }
  .fm-carte[data-verrou] { filter:grayscale(1); opacity:.6; }
  .fm-carte[data-verrou] .fm-illu { opacity:.45; }
  .fm-cadenas { position:absolute; right:18px; top:18px; width:48px; height:48px; border-radius:50%; display:grid; place-items:center;
    background:rgba(0,0,0,.6); border:1px solid rgba(255,255,255,.2); }
  .fm-cadenas svg { width:22px; height:22px; fill:none; stroke:#fff; stroke-width:2; stroke-linecap:round; }
  .fm-entete { margin:0 0 16px; }
  .fm-entete .fm-carte { min-height:150px; }
  .fx-test { margin:0 0 14px; position:relative; overflow:hidden; }
  .fx-test[data-fini] > *:not(.fx-tampon) { opacity:.42; filter:grayscale(.6); }
  .fx-tampon { position:absolute; right:14px; top:50%; transform:translateY(-50%) rotate(-12deg); padding:6px 16px; border:3px solid #3ddc84; border-radius:10px;
    color:#3ddc84; font-weight:900; font-size:22px; letter-spacing:.12em; text-transform:uppercase; background:rgba(0,0,0,.35); pointer-events:none;
    box-shadow:0 0 0 2px rgba(61,220,132,.18) inset; mask-image:radial-gradient(circle at 30% 40%, #000 60%, rgba(0,0,0,.75) 75%, #000 90%); }
  .fx-separation { margin:22px 0 10px; font-size:13px; color:var(--doux); text-transform:uppercase; letter-spacing:.1em; }
  .fx-test h2 { margin:0; font-size:17px; }
  .fx-test .desc { margin:6px 0 0; color:var(--doux); font-size:13.5px; line-height:1.5; }
  .fx-grille { display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; margin-top:12px; }
  .fx-grille[data-un] { grid-template-columns:1fr; }
  .fx-tuile { display:grid; justify-items:center; gap:4px; padding:14px 6px 12px; border-radius:16px; background:#111; border:1px solid #232323; color:#fff; text-decoration:none; text-align:center; min-width:0; }
  .fx-tuile .rond { display:grid; place-items:center; width:44px; height:44px; border-radius:50%; border:2px solid #fff; font-weight:800; font-size:17px; }
  .fx-tuile .rond svg { width:22px; height:22px; fill:none; stroke:currentColor; stroke-width:2.6; stroke-linecap:round; stroke-linejoin:round; }
  .fx-tuile b { font-size:13px; margin-top:4px; overflow-wrap:anywhere; }
  .fx-tuile small { color:var(--doux); font-size:11.5px; line-height:1.3; }
  .fx-tuile[data-etat="valide"] { background:radial-gradient(100% 100% at 50% 0%, #10331f, #111 70%); border-color:#1d4a30; }
  .fx-tuile[data-etat="valide"] .rond { border-color:#3ddc84; background:#3ddc84; color:#000; }
  .fx-tuile[data-etat="valide"] small { color:#5ee39a; font-weight:700; }
  .fx-tuile[data-etat="refaire"] .rond { border-color:#ff6b6b; color:#ff6b6b; }
  .fx-tuile[data-etat="verrou"] { color:#666; pointer-events:none; }
  .fx-tuile[data-etat="verrou"] .rond { border-color:#333; color:#555; }
  .fx-lecon { display:inline-flex; align-items:center; gap:8px; margin-top:12px; padding:9px 14px; border-radius:999px; border:1px solid var(--bord-fort); color:#fff; text-decoration:none; font-weight:700; font-size:13.5px; justify-self:start; }
  .fx-lecon svg { width:18px; height:18px; fill:none; stroke:currentColor; stroke-width:2; stroke-linejoin:round; }
  details > summary.fx-lecon { list-style:none; } details > summary.fx-lecon::-webkit-details-marker { display:none; }
  .fx-criteres { white-space:pre-wrap; overflow-wrap:anywhere; margin:0; line-height:1.55; }
  .fx-copie { display:grid; gap:8px; padding:14px; border-radius:14px; background:var(--surface-2); border:1px solid var(--bord); }
  .fx-copie .tete { display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; }
  .fx-texte { white-space:pre-wrap; overflow-wrap:anywhere; font-size:13.5px; line-height:1.55; margin:0; color:var(--doux); }
  .fx-note { font-weight:800; font-size:15px; white-space:nowrap; }
  .fx-note[data-niveau="l2"] { color:#f1d38a; }
  .fx-fichiers { display:grid; gap:8px; } .fx-fichiers:empty { display:none; }
  .fx-fichiers .ligne { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:10px 12px; border-radius:12px; background:var(--surface-2); font-size:13px; }
  .fx-medias { display:grid; grid-template-columns:repeat(auto-fill, minmax(160px, 1fr)); gap:10px; }
  .fx-medias img, .fx-medias video { width:100%; border-radius:12px; background:#000; max-height:360px; object-fit:contain; }
  .fx-attente { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
  .fx-attente::before { content:""; width:16px; height:16px; border-radius:50%; border:2px solid var(--bord-fort); border-top-color:#fff; animation:fx-tourne .8s linear infinite; }
  @keyframes fx-tourne { to { transform:rotate(360deg); } }
  .fx-prompt textarea { min-height:240px; font-family:ui-monospace, monospace; font-size:12.5px; }
  .fx-actions { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
  .fx-actions .bouton, .fx-actions form { margin:0; width:auto; }
  .fx-ligne { display:flex; align-items:center; gap:12px; padding:12px 14px; border-radius:14px; border:1px solid var(--bord); background:var(--surface); color:#fff; text-decoration:none; }
  .fx-ligne .qui { display:grid; gap:2px; flex:1; min-width:0; }
</style>`;

const STATUTS = { en_cours: ['attente', 'Correction en cours'], valide: ['valide', 'Validé'], a_refaire: ['corriger', 'À refaire'], incomplet: ['corriger', 'Note illisible'], erreur: ['attente', 'Erreur, non comptée'] };
const puce = (c) => {
  if (c.force) return c.force === 'valide' ? '<span class="etat" data-etat="valide">Validé par le coach</span>' : '<span class="etat" data-etat="corriger">Refusé par le coach</span>';
  const [e, l] = STATUTS[c.statut] || ['attente', c.statut];
  return `<span class="etat" data-etat="${e}">${l}</span>`;
};
const note = (n) => (n === null || n === undefined ? '' : `<span class="fx-note"${n >= 8 ? ' data-niveau="l2"' : ''}>${String(n).replace('.', ',')}/10</span>`);
const message = (m) => (m ? `<p class="${m.erreur ? 'erreur-form' : 'message-ok'}">${echapper(m.texte)}</p>` : '');
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
// La réponse de l'IA sans ses lignes « NOTE » et « VERDICT » (déjà affichées en pastille).
const sansNote = (t) => String(t || '').replace(/^\s*\**\s*(NOTE|VERDICT)\s*\**\s*:.*$/gim, '').trim();
const duree = (ms) => { const h = Math.max(1, Math.round(ms / 36e5)); return h < 24 ? pluriel(h, 'heure') : `${Math.floor(h / 24)} j${h % 24 ? ` ${h % 24} h` : ''}`; };
const lienLecon = (l, texte = 'Regarder la leçon') => (/^https:\/\//.test(l || '') ? `<a class="fx-lecon" href="${echapper(l)}" target="_blank" rel="noopener">${I.lecon}${texte}</a>` : '');
const retourTest = (e, test) => `<a class="retour" href="/formation/${encodeURIComponent(e.zone)}#test-${encodeURIComponent(e.groupe || '')}"><span aria-hidden="true">‹</span> ${echapper(((test && test.titre) || '').split(' · ')[0] || 'Module')}</a>`;

// La pastille en haut à gauche d'une carte : délai, avancement ou verrou.
function pastille(m, coach) {
  if (coach) return m.code === 'coaching' ? `${I.liste}Calendrier` : `${I.reglages}${m.prets} / ${m.total} prêts`;
  if (!m.ouvert) return `${I.cadenas}Verrouillé`;
  if (m.code === 'coaching') return `${I.ok}Disponible`;
  if (m.finiLe && m.acquis) return `${I.ok}Validé par ton coach`;
  if (m.finiLe) return m.duree ? `${I.ok}Fini en ${duree(m.duree)}` : `${I.ok}Terminé`;
  if (m.code === 'lazy') return m.echeance ? `${I.chrono}<span data-cible="${echapper(m.echeance)}">5j 00h 00m 00s</span>` : `${I.chrono}5 jours pour finir`;
  return m.total ? `${I.liste}${m.faits} / ${m.total}` : `${I.liste}Bientôt`;
}
const ton = (m) => (m.finiLe ? 'fini' : m.echeance && Date.parse(m.echeance) < Date.now() ? 'retard' : '');
const TEXTE_VERROU = { overmaxx: 'Se débloque quand tu finis le Lazy Mode.', lancement: 'Se débloque quand tu finis le Lazy Mode.', coaching: 'Se débloque quand tu finis Lance-toi mon ami.' };
function carte(m, { coach = false, lien = true } = {}) {
  const verrou = !coach && !m.ouvert;
  const balise = verrou || !lien ? 'div' : 'a';
  const href = m.code === 'coaching' ? (coach ? '/admin' : '/coaching') : `/formation/${m.code}`;
  return `<${balise} class="fm-carte" style="--teinte:${TEINTES[m.code]}"${balise === 'a' ? ` href="${href}"` : ''}${verrou ? ' data-verrou aria-disabled="true"' : ''}>
    ${illustration(m.code)}${verrou ? `<span class="fm-cadenas">${I.cadenas}</span>` : ''}
    <span class="fm-pastille" data-ton="${coach ? '' : ton(m)}">${pastille(m, coach)}</span>
    <div><h2>${echapper(m.titre)}</h2><p>${echapper(verrou ? (TEXTE_VERROU[m.code] || m.texte) : m.texte)}</p></div></${balise}>`;
}
// Le compte à rebours du Lazy Mode : « 4j 23h 12m 05s ».
const SCRIPT_CHRONO = `(function () { function d(n) { return (n < 10 ? '0' : '') + n; }
  function maj() { document.querySelectorAll('[data-cible]').forEach(function (el) { var s = Math.floor((Date.parse(el.getAttribute('data-cible')) - Date.now()) / 1000);
    if (s <= 0) { el.textContent = 'Délai dépassé'; el.closest('.fm-pastille').setAttribute('data-ton', 'retard'); return; }
    el.textContent = Math.floor(s / 86400) + 'j ' + d(Math.floor(s % 86400 / 3600)) + 'h ' + d(Math.floor(s % 3600 / 60)) + 'm ' + d(s % 60) + 's'; }); }
  maj(); setInterval(maj, 1000); })();`;

// Formation : les 4 cartes (élève ou coach).
function pageFormation(config, { espace, modules = [], niveau = null, coach = false, message: m }) {
  return page('Formation', `${STYLE}<div class="titre-page"><div><p class="etiquette">${coach ? 'Gestion' : 'Mon parcours'}</p><h1>Formation</h1></div>${niveau ? `<span class="etat" data-etat="valide">Niveau ${niveau}</span>` : ''}</div>
  ${message(m)}
  ${coach ? '<p class="doux" style="margin:0 0 14px">La vue de tes élèves. Touche un module, puis un exercice, pour régler ses critères et son prompt de validation.</p>' : ''}
  <div class="fm-liste">${modules.map((x) => carte(x, { coach })).join('')}</div>`, espace, 'formation', null, SCRIPT_CHRONO);
}

// Un module : la carte en tête, puis chaque test avec sa leçon et ses exercices 1, 2, 3.
function pageModule(config, { espace, module: mo, tests = [], coach = false, message: m }) {
  const tuile = (e, i) => {
    if (coach) {
      return `<a class="fx-tuile" data-etat="${e.prompt ? 'valide' : ''}" href="/admin/exercices/${encodeURIComponent(e.code)}"><span class="rond">${i + 1}</span><b>${echapper(e.titre)}</b>
        <small>${e.prompt ? 'Prompt prêt' : 'Prompt à coller'}</small></a>`;
    }
    const etat = e.valide ? 'valide' : !e.ouvert ? 'verrou' : e.essais && !e.enCours ? 'refaire' : '';
    const sous = e.valide ? (e.meilleure !== null ? `${String(e.meilleure).replace('.', ',')}/10` : 'Validé') : !e.ouvert ? 'Verrouillé' : !e.prompt ? 'Bientôt' : e.enCours ? 'Correction…' : e.essais ? 'À refaire' : 'À faire';
    return `<a class="fx-tuile" data-etat="${etat}" href="/formation/exercice/${encodeURIComponent(e.code)}"${etat === 'verrou' ? ' aria-disabled="true" tabindex="-1"' : ''}>
      <span class="rond">${e.valide ? I.ok : !e.ouvert ? I.cadenas : i + 1}</span><b>${echapper(e.titre)}</b><small>${sous}</small></a>`;
  };
  // Élève : les tests finis descendent en bas, avec un tampon « Terminé » ; ceux qui restent sont en haut.
  const fini = (t) => !coach && t.exercices.length > 0 && t.exercices.every((e) => e.valide);
  const ordonnes = coach ? tests : [...tests.filter((t) => !fini(t)), ...tests.filter(fini)];
  const premierFini = ordonnes.findIndex(fini);
  const blocs = ordonnes.map((t, k) => {
    const faits = t.exercices.filter((e) => (coach ? e.prompt : e.valide)).length;
    return `${k === premierFini && k > 0 ? '<p class="fx-separation">Terminés</p>' : ''}<div class="carte fx-test" id="test-${echapper(t.code)}"${fini(t) ? ' data-fini' : ''}>${fini(t) ? '<span class="fx-tampon">Terminé</span>' : ''}<div class="envoi-tete"><h2>${echapper(t.titre)}</h2><span class="doux petit">${faits} / ${t.exercices.length}</span></div>
      ${t.description ? `<p class="desc">${echapper(t.description)}</p>` : ''}
      ${coach ? `<details><summary class="fx-lecon" style="cursor:pointer">${I.reglages}Réglages du test${t.lecon ? '' : ' · leçon à ajouter'}</summary>
        <form method="post" action="/admin/exercices/test/${encodeURIComponent(t.code)}" style="display:grid;gap:10px;margin-top:10px">
          <div class="champ"><label>Description</label><textarea name="description" style="min-height:70px">${echapper(t.description || '')}</textarea></div>
          <div class="champ"><label>Lien de la leçon (formation web)</label><input name="lecon" type="url" value="${echapper(t.lecon || '')}" placeholder="https://whop.com/…"></div>
          <button class="bouton" type="submit" style="margin:0">Enregistrer le test</button></form></details>`
        : lienLecon(t.lecon)}
      <div class="fx-grille"${t.exercices.length === 1 ? ' data-un' : ''}>${t.exercices.map(tuile).join('')}</div></div>`;
  }).join('');
  return page(mo.titre, `${STYLE}<a class="retour" href="/formation"><span aria-hidden="true">‹</span> Formation</a>
  <div class="fm-entete" style="margin-top:12px">${carte(mo, { coach, lien: false })}</div>
  ${message(m)}
  ${!coach && mo.acquis ? '<div class="carte" style="margin:0 0 14px"><p style="margin:0"><b>Module validé par ton coach.</b> Tu es déjà plus loin dans ton parcours : rien à refaire ici.</p></div>' : ''}${!coach && mo.finiLe && !mo.acquis ? `<div class="carte" style="margin:0 0 14px"><p style="margin:0"><b>Module terminé${mo.duree ? ` en ${duree(mo.duree)}` : ''}.</b> ${mo.rapide ? 'Moins de 3 jours : tu gagnes le trophée rapide ! ' : ''}Il ne se modifie plus ; tes notes restent.</p></div>` : ''}
  ${blocs || '<div class="carte"><p class="doux" style="margin:0">Les exercices de ce module arrivent bientôt.</p></div>'}`, espace, 'formation', null, SCRIPT_CHRONO);
}

// Un exercice, pour l'élève : critères, leçon, envoi, correction en cours, et ses corrections.
function pageExercice(config, { espace, exercice: e, test, etat, corrections = [], actif, termine = false, message: m }) {
  const video = e.type === 'video';
  const peutEnvoyer = !termine && actif && e.prompt && etat.ouvert && !etat.enCours && etat.restants > 0;
  const raison = termine ? 'Ce module est terminé : il ne se modifie plus.'
    : !e.prompt ? 'Cet exercice n\'est pas encore ouvert : ton coach prépare sa correction.'
      : !actif ? 'La correction automatique n\'est pas encore activée. Reviens un peu plus tard.'
        : !etat.ouvert ? 'Valide d\'abord l\'exercice précédent.'
          : etat.restants <= 0 ? 'Tu as utilisé tes 3 corrections du jour pour cet exercice : reviens demain.' : '';
  const formulaire = etat.enCours
    ? `<div class="carte"><p class="fx-attente" id="fx-attente" data-id="${etat.enCours.id}" style="margin:0"><b>Correction en cours…</b> <span class="doux petit">1 à 2 minutes. Tu peux quitter la page : tu seras prévenu.</span></p></div>`
    : peutEnvoyer ? `<form class="carte envoi" id="fx-envoi" data-code="${echapper(e.code)}">
      <h2 style="margin:0;font-size:16px">Soumettre ta réalisation</h2>
      <label class="fichier"><input type="file" id="fx-fichiers" accept="${video ? 'video/*,image/*' : 'image/*'}" multiple hidden><span><b>Choisir ${video ? 'ta vidéo' : 'tes captures'}</b><br>${video ? '90 secondes au maximum.' : 'Jusqu\'à 8 images, dans l\'ordre des étapes.'}</span></label>
      <div class="fx-fichiers" id="fx-liste"></div>
      <div class="barre" hidden id="fx-barre"><i></i></div>
      <p class="erreur-envoi" id="fx-erreur"></p>
      <button class="bouton" type="submit" disabled style="margin:0">Envoyer pour correction</button>
      <small class="doux">${etat.restants === 3 ? '3 corrections par jour pour cet exercice.' : `Encore ${pluriel(etat.restants, 'correction')} aujourd'hui pour cet exercice.`}</small></form>`
      : `<div class="carte"><p class="doux" style="margin:0">${echapper(raison)}</p></div>`;
  const copies = corrections.map((c) => {
    const t = sansNote(c.texte);
    return `<div class="fx-copie"><div class="tete"><b>${echapper(formatDate(c.cree_le))}</b><span class="fx-actions">${note(c.note)}${puce(c)}</span></div>
    ${t ? `<p class="fx-texte">${echapper(t)}</p>` : c.statut === 'erreur' ? '<p class="fx-texte">La correction n\'a pas pu se faire. Elle ne compte pas : renvoie tes fichiers.</p>' : ''}</div>`;
  }).join('');
  return page(e.titre, `${STYLE}${retourTest(e, test)}
  <div class="titre-page"><div><p class="etiquette">${echapper((test && test.titre) || '')}</p><h1>${echapper(e.titre)}</h1></div>${etat.valide ? `<span class="fx-actions">${note(etat.meilleure)}<span class="etat" data-etat="valide">Validé</span></span>` : ''}</div>
  ${message(m)}
  <div class="carte" style="display:grid;gap:6px"><p class="etiquette" style="margin:0">Critères de validation</p><p class="fx-criteres">${echapper(e.consigne || '')}</p>
    ${test && test.lecon ? lienLecon(test.lecon, 'Regarder la leçon') : ''}</div>
  ${formulaire}
  ${copies ? `<h2 style="font-size:16px;margin:20px 0 10px">Mes corrections</h2><div style="display:grid;gap:10px">${copies}</div>` : ''}`, espace, 'formation', null, SCRIPT_EXERCICE);
}

// Envoi : les images sont réduites (1600 px, JPEG), les vidéos vérifiées (90 s au maximum), puis chaque fichier part seul,
// et la correction est demandée avec la liste des fichiers reçus. Pendant la correction, la page vérifie toutes les 5 secondes.
const SCRIPT_EXERCICE = `
(function () {
  var attente = document.getElementById('fx-attente');
  if (attente) {
    var id = attente.getAttribute('data-id');
    var tour = function () { fetch('/api/exercices/correction/' + id, { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (c) {
      if (c && c.statut && c.statut !== 'en_cours') location.reload(); else setTimeout(tour, 5000); }).catch(function () { setTimeout(tour, 8000); }); };
    setTimeout(tour, 5000);
  }
  var f = document.getElementById('fx-envoi'); if (!f) return;
  var entree = document.getElementById('fx-fichiers'), liste = document.getElementById('fx-liste'), err = document.getElementById('fx-erreur');
  var bouton = f.querySelector('button[type=submit]'), barre = document.getElementById('fx-barre');
  var choisis = [];
  function duree(fichier) { return new Promise(function (ok) { var v = document.createElement('video'); v.preload = 'metadata';
    v.onloadedmetadata = function () { URL.revokeObjectURL(v.src); ok(v.duration || 0); }; v.onerror = function () { ok(0); }; v.src = URL.createObjectURL(fichier); }); }
  function reduire(fichier) { return new Promise(function (ok) {
    if (!/^image\\/(jpeg|png|webp)$/.test(fichier.type) || fichier.size < 400000) return ok(fichier);
    var img = new Image(); img.onload = function () { var k = Math.min(1, 1600 / Math.max(img.width, img.height)); var c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(function (b) { URL.revokeObjectURL(img.src); ok(b ? new File([b], 'capture.jpg', { type: 'image/jpeg' }) : fichier); }, 'image/jpeg', 0.82); };
    img.onerror = function () { ok(fichier); }; img.src = URL.createObjectURL(fichier); }); }
  entree.onchange = function () {
    err.textContent = ''; choisis = Array.prototype.slice.call(entree.files, 0, 8);
    Promise.all(choisis.map(function (x) { return /^video\\//.test(x.type) ? duree(x) : Promise.resolve(0); })).then(function (durees) {
      var trop = durees.some(function (d) { return d > 91; });
      liste.innerHTML = choisis.map(function (x, i) { return '<div class="ligne"><span>' + (i + 1) + '. ' + x.name.replace(/[<>&]/g, '') + '</span><span class="doux">'
        + (durees[i] ? Math.round(durees[i]) + ' s' : Math.round(x.size / 1024) + ' Ko') + '</span></div>'; }).join('');
      if (trop) err.textContent = 'Une vidéo dépasse 90 secondes : raccourcis-la avant de l’envoyer.';
      bouton.disabled = trop || !choisis.length;
    });
  };
  f.onsubmit = function (ev) {
    ev.preventDefault(); if (!choisis.length) return;
    bouton.disabled = true; err.textContent = ''; barre.hidden = false; var i = 0, noms = [];
    function suivant() {
      if (i >= choisis.length) return fetch('/api/exercices/' + encodeURIComponent(f.getAttribute('data-code')) + '/corriger', { method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fichiers: noms }) }).then(function (r) { return r.json(); }).then(function (j) {
          if (j.erreur) throw new Error(j.erreur); location.reload(); });
      return reduire(choisis[i]).then(function (x) {
        return fetch('/api/exercices/fichier', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': x.type || 'application/octet-stream' }, body: x });
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (j.erreur) throw new Error(j.erreur); noms.push(j.nom); i += 1; barre.firstChild.style.width = Math.round(i / choisis.length * 100) + '%'; return suivant(); });
    }
    suivant().catch(function (e) { err.textContent = e.message || 'L’envoi a échoué. Réessaie.'; bouton.disabled = false; barre.hidden = true; });
  };
})();`;

// Coach : les réglages d'un exercice (titre, critères affichés à l'élève, prompt de validation) et ses dernières copies.
function pageReglagesExercice(config, { espace, exercice: e, test, copies = [], actif, modele, message: m }) {
  const copie = (c) => `<a class="fx-ligne" href="/admin/exercices/correction/${c.id}"><span class="qui"><b>${echapper(c.nom || c.discord_id)}</b>
    <small class="doux">${echapper(formatDate(c.cree_le))}</small></span>${note(c.note)}${puce(c)}</a>`;
  return page(e.titre, `${STYLE}${retourTest(e, test)}
  <div class="titre-page"><div><p class="etiquette">${echapper((test && test.titre) || '')}</p><h1>${echapper(e.titre)}</h1></div>
    ${actif ? `<span class="etat" data-etat="valide">Gemini actif · ${echapper(modele || '')}</span>` : '<span class="etat" data-etat="corriger">Clé Gemini absente</span>'}</div>
  ${message(m)}
  ${actif ? '' : '<div class="carte" style="margin:0 0 14px"><p style="margin:0">La correction est éteinte : ajoute <b>GEMINI_API_KEY</b> dans le fichier <b>overmaxx.env</b> du serveur, puis relance le déploiement.</p></div>'}
  <form class="carte" method="post" action="/admin/exercices/${encodeURIComponent(e.code)}" style="display:grid;gap:14px">
    <div class="champ"><label>Titre</label><input name="titre" value="${echapper(e.titre)}" maxlength="80"></div>
    <div class="champ"><label>Critères de validation</label><small>Ce que l'élève lit avant de soumettre sa réalisation.</small><textarea name="consigne" style="min-height:140px">${echapper(e.consigne || '')}</textarea></div>
    <div class="champ fx-prompt"><label>Prompt de validation</label><small>Généré avec le prompt de conception, collé tel quel. Il doit demander la note au format « NOTE : x/10 ». L'élève ne le voit pas.</small>
      <textarea name="prompt">${echapper(e.prompt || '')}</textarea></div>
    <div class="fx-actions"><button class="bouton" type="submit">Enregistrer</button><span class="doux petit">${e.prompt ? 'Prompt prêt : l\'exercice est ouvert aux élèves.' : 'Sans prompt, l\'élève voit « Bientôt ».'}</span></div></form>
  <h2 style="font-size:16px;margin:22px 0 10px">Dernières copies</h2>
  <div style="display:grid;gap:8px">${copies.map(copie).join('') || '<p class="doux">Aucune copie pour cet exercice.</p>'}</div>`, espace, 'formation');
}

// Coach : une copie (fichiers, réponse de l'IA) et la reprise en main.
function pageCorrectionCoach(config, { espace, correction: c, exercice: e, nom, message: m }) {
  const media = (f) => (String(f.type).startsWith('video/')
    ? `<video src="/fichiers/exercices/${encodeURIComponent(f.nom)}" controls playsinline preload="metadata"></video>`
    : `<a href="/fichiers/exercices/${encodeURIComponent(f.nom)}" target="_blank"><img src="/fichiers/exercices/${encodeURIComponent(f.nom)}" alt=""></a>`);
  return page('Correction', `${STYLE}<a class="retour" href="${e ? `/admin/exercices/${encodeURIComponent(e.code)}` : '/formation'}"><span aria-hidden="true">‹</span> ${echapper(e ? e.titre : 'Formation')}</a>
  <div class="titre-page"><div><p class="etiquette">${echapper(nom || c.discord_id)}</p><h1>${echapper(e ? e.titre : c.code)}</h1></div><span class="fx-actions">${note(c.note)}${puce(c)}</span></div>
  ${message(m)}
  ${c.fichiers.length ? `<div class="fx-medias">${c.fichiers.map(media).join('')}</div>` : '<p class="doux">Fichiers effacés (10 jours après la fin du module).</p>'}
  <div class="fx-copie" style="margin-top:14px"><div class="tete"><b>Réponse de l'IA</b><span class="doux petit">${echapper(formatDate(c.cree_le))}</span></div>
    <p class="fx-texte">${echapper(c.texte || c.erreur || (c.statut === 'en_cours' ? 'En cours…' : 'Texte effacé.'))}</p></div>
  <div class="fx-actions" style="margin-top:14px">
    <form method="post" action="/admin/exercices/correction/${c.id}/forcer"><input type="hidden" name="decision" value="valide"><button class="bouton" type="submit">Valider quand même</button></form>
    <form method="post" action="/admin/exercices/correction/${c.id}/forcer"><input type="hidden" name="decision" value="refuse"><button class="bouton secondaire" type="submit">Refuser</button></form>
    <a class="bouton secondaire" href="/admin/membres/${encodeURIComponent(c.discord_id)}">Fiche de l'élève</a></div>`, espace, 'formation');
}

module.exports = { pageFormation, pageModule, pageExercice, pageReglagesExercice, pageCorrectionCoach, sansNote };
