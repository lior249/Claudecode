'use strict';

// Pages de la formation corrigée par l'IA : la liste des zones (élève), un exercice (élève), et côté coach les prompts et les copies.
const { echapper, formatDate } = require('./pages');
const { page } = require('./pages-parcours');

const STYLE = `<style>
  .fx-zone { display:grid; gap:10px; margin:0 0 22px; }
  .fx-zone-tete { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; }
  .fx-zone-tete h2 { margin:0; font-size:18px; }
  .fx-ex { display:flex; align-items:center; gap:12px; padding:14px; border-radius:16px; border:1px solid var(--bord); background:var(--surface); color:#fff; text-decoration:none; }
  .fx-ex[aria-disabled="true"] { opacity:.45; pointer-events:none; }
  .fx-ex .n { display:grid; place-items:center; flex:none; width:34px; height:34px; border-radius:50%; border:2px solid var(--bord-fort); font-weight:800; font-size:13px; }
  .fx-ex[data-etat="valide"] .n { background:var(--ok); border-color:var(--ok); color:#000; }
  .fx-ex .qui { display:grid; gap:3px; min-width:0; flex:1; }
  .fx-ex .qui b { overflow-wrap:anywhere; }
  .fx-note { font-weight:800; font-size:15px; white-space:nowrap; }
  .fx-note[data-niveau="l2"] { color:#f1d38a; }
  .fx-badge { display:inline-flex; align-items:center; gap:6px; padding:5px 11px; border-radius:999px; font-size:12px; font-weight:800; border:1px solid var(--bord-fort); }
  .fx-badge[data-metal="bronze"] { color:#e0a370; border-color:rgba(224,163,112,.5); }
  .fx-badge[data-metal="argent"] { color:#d9dee6; border-color:rgba(217,222,230,.5); }
  .fx-badge[data-metal="elite"] { color:#8fa0ff; border-color:rgba(143,160,255,.5); }
  .fx-copie { display:grid; gap:8px; padding:14px; border-radius:14px; background:var(--surface-2); border:1px solid var(--bord); }
  .fx-copie .tete { display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; }
  .fx-texte { white-space:pre-wrap; overflow-wrap:anywhere; font-size:13.5px; line-height:1.55; margin:0; color:var(--doux); }
  .fx-fichiers { display:grid; gap:8px; }
  .fx-fichiers .ligne { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:10px 12px; border-radius:12px; background:var(--surface-2); font-size:13px; }
  .fx-medias { display:grid; grid-template-columns:repeat(auto-fill, minmax(160px, 1fr)); gap:10px; }
  .fx-medias img, .fx-medias video { width:100%; border-radius:12px; background:#000; max-height:360px; object-fit:contain; }
  .fx-attente { display:flex; align-items:center; gap:10px; }
  .fx-attente::before { content:""; width:16px; height:16px; border-radius:50%; border:2px solid var(--bord-fort); border-top-color:#fff; animation:fx-tourne .8s linear infinite; }
  @keyframes fx-tourne { to { transform:rotate(360deg); } }
  .fx-prompt textarea { min-height:220px; font-family:ui-monospace, monospace; font-size:12.5px; }
  details.carte summary .etat { white-space:nowrap; flex:none; }
  .fx-actions { display:flex; gap:8px; flex-wrap:wrap; }
  .fx-actions .bouton, .fx-actions form { margin:0; width:auto; }
</style>`;

const STATUTS = { en_cours: ['attente', 'Correction en cours'], valide: ['valide', 'Validé'], a_refaire: ['corriger', 'À refaire'], incomplet: ['corriger', 'Note illisible'], erreur: ['attente', 'Erreur, non comptée'] };
const puce = (c) => {
  if (c.force) return c.force === 'valide' ? '<span class="etat" data-etat="valide">Validé par le coach</span>' : '<span class="etat" data-etat="corriger">Refusé par le coach</span>';
  const [e, l] = STATUTS[c.statut] || ['attente', c.statut];
  return `<span class="etat" data-etat="${e}">${l}</span>`;
};
const note = (n) => (n === null || n === undefined ? '' : `<span class="fx-note"${n >= 8 ? ' data-niveau="l2"' : ''}>${String(n).replace('.', ',')}/10</span>`);
const message = (m) => (m ? `<p class="${m.erreur ? 'erreur-form' : 'message-ok'}">${echapper(m.texte)}</p>` : '');
const lienLecon = (l) => (/^https:\/\//.test(l || '') ? `<a class="bouton secondaire" href="${echapper(l)}" target="_blank" rel="noopener" style="margin:0;width:auto">Voir la leçon</a>` : '');

// La liste des zones et de leurs exercices, pour l'élève.
function pageFormation(config, { espace, zones = [], niveau = null, message: m }) {
  const blocs = zones.map((z) => {
    const faits = z.exercices.filter((e) => e.valide).length;
    const lignes = z.exercices.map((e, i) => `<a class="fx-ex" href="/formation/${encodeURIComponent(e.code)}" data-etat="${e.valide ? 'valide' : ''}"${e.ouvert ? '' : ' aria-disabled="true" tabindex="-1"'}>
      <span class="n">${e.valide ? '✓' : i + 1}</span>
      <span class="qui"><b>${echapper(e.titre)}</b><small class="doux">${!e.ouvert ? 'Verrouillé : valide d\'abord le précédent' : !e.prompt ? 'Bientôt disponible' : e.enCours ? 'Correction en cours…' : e.valide ? 'Validé' : e.essais ? 'À refaire' : 'À faire'}</small></span>
      ${note(e.meilleure)}</a>`).join('');
    return `<section class="fx-zone"><div class="fx-zone-tete"><h2>${echapper(z.titre)}</h2>
      ${z.finie ? `<span class="fx-badge" data-metal="${z.badge}">Badge OVM ${z.badge === 'elite' ? 'Elite' : z.badge}</span>` : `<span class="doux petit">${faits} / ${z.exercices.length}</span>`}</div>${lignes}</section>`;
  }).join('');
  return page('Formation', `${STYLE}<div class="titre-page"><div><p class="etiquette">Mon parcours</p><h1>Formation</h1></div>${niveau ? `<span class="fx-badge">Niveau ${niveau}</span>` : ''}</div>
  ${message(m)}
  <p class="doux" style="margin:0 0 16px">Chaque exercice est corrigé en 1 à 2 minutes et noté sur 10. <b>6/10</b> le valide et ouvre le suivant ; <b>8/10</b> partout dans le Lazy Mode te donne le niveau L2.</p>
  ${blocs}`, espace, 'formation');
}

// Un exercice, pour l'élève : la consigne, l'envoi des fichiers, la correction et l'historique.
function pageExercice(config, { espace, exercice: e, etat, corrections = [], actif, message: m }) {
  const video = e.type === 'video';
  const peutEnvoyer = actif && e.prompt && etat.ouvert && !etat.enCours && etat.restants > 0;
  const raison = !e.prompt ? 'Cet exercice n\'est pas encore ouvert : ton coach prépare sa correction.'
    : !actif ? 'La correction automatique n\'est pas encore activée. Reviens un peu plus tard.'
      : !etat.ouvert ? 'Valide d\'abord l\'exercice précédent.'
        : etat.restants <= 0 ? 'Tu as utilisé tes 3 corrections du jour pour cet exercice : reviens demain.' : '';
  const formulaire = etat.enCours
    ? `<div class="carte"><p class="fx-attente" id="fx-attente" data-id="${etat.enCours.id}" style="margin:0"><b>Correction en cours…</b> <span class="doux petit">1 à 2 minutes. Tu peux quitter la page : tu seras prévenu.</span></p></div>`
    : peutEnvoyer ? `<form class="carte envoi" id="fx-envoi" data-code="${echapper(e.code)}">
      <h2 style="margin:0;font-size:16px">Envoyer ${video ? 'ta vidéo' : 'tes captures'}</h2>
      <label class="fichier"><input type="file" id="fx-fichiers" accept="${video ? 'video/*,image/*' : 'image/*'}" multiple hidden><span><b>Choisir ${video ? 'la ou les vidéos' : 'les captures'}</b><br>${video ? '90 secondes au maximum par vidéo.' : 'Jusqu\'à 8 images, dans l\'ordre des étapes.'}</span></label>
      <div class="fx-fichiers" id="fx-liste"></div>
      <div class="barre" hidden id="fx-barre"><i></i></div>
      <p class="erreur-envoi" id="fx-erreur"></p>
      <button class="bouton" type="submit" disabled>Envoyer pour correction</button>
      <small class="doux">Il te reste ${etat.restants} correction(s) aujourd'hui pour cet exercice.</small></form>`
      : `<div class="carte"><p class="doux" style="margin:0">${echapper(raison)}</p></div>`;
  const copies = corrections.map((c) => `<div class="fx-copie"><div class="tete"><b>${echapper(formatDate(c.cree_le))}</b><span class="fx-actions">${note(c.note)}${puce(c)}</span></div>
    ${c.texte ? `<p class="fx-texte">${echapper(c.texte)}</p>` : c.statut === 'erreur' ? '<p class="fx-texte">La correction n\'a pas pu se faire. Elle ne compte pas : renvoie tes fichiers.</p>' : ''}</div>`).join('');
  return page(e.titre, `${STYLE}<a class="retour" href="/formation"><span aria-hidden="true">‹</span> Formation</a>
  <div class="titre-page"><div><p class="etiquette">${echapper({ lazy: 'Lazy Mode', lancement: 'Lance-toi mon ami', overmaxx: 'OVERMAXX Mode' }[e.zone] || '')}</p><h1>${echapper(e.titre)}</h1></div>${etat.valide ? '<span class="etat" data-etat="valide">Validé</span>' : ''}</div>
  ${message(m)}
  <div class="carte" style="display:grid;gap:10px"><p style="margin:0">${echapper(e.consigne || '')}</p>
    <div class="fx-actions">${lienLecon(e.lecon)}${etat.meilleure !== null ? `<span class="doux petit" style="align-self:center">Meilleure note : ${note(etat.meilleure)}</span>` : ''}</div></div>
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

// Coach : la clé, puis chaque exercice (consigne, leçon, prompt de validation), et les dernières copies.
function pageExercicesCoach(config, { espace, exercices = [], actif, modele, dernieres = [], message: m }) {
  const zones = [['lazy', 'Lazy Mode'], ['lancement', 'Lance-toi mon ami'], ['overmaxx', 'OVERMAXX Mode']];
  const fiche = (e) => `<details class="carte" id="ex-${echapper(e.code)}"><summary style="display:flex;justify-content:space-between;gap:10px;cursor:pointer"><b>${echapper(e.titre)}</b>
      ${e.prompt ? '<span class="etat" data-etat="valide">Prompt prêt</span>' : '<span class="etat" data-etat="corriger">Prompt à coller</span>'}</summary>
    <form method="post" action="/admin/exercices/${encodeURIComponent(e.code)}" style="display:grid;gap:12px;margin-top:12px">
      <div class="champ"><label>Consigne (ce que l'élève lit)</label><textarea name="consigne" style="min-height:80px">${echapper(e.consigne || '')}</textarea></div>
      <div class="champ"><label>Lien de la leçon</label><input name="lecon" type="url" value="${echapper(e.lecon || '')}" placeholder="https://whop.com/…"></div>
      <div class="champ fx-prompt"><label>Prompt de validation</label><small>Collé tel quel, généré avec le prompt de conception. Il doit demander la note au format « NOTE : x/10 ».</small>
        <textarea name="prompt">${echapper(e.prompt || '')}</textarea></div>
      <button class="bouton" type="submit" style="margin:0">Enregistrer</button></form></details>`;
  const copie = (c) => `<a class="fx-ex" href="/admin/exercices/correction/${c.id}"><span class="qui"><b>${echapper(c.nom || c.discord_id)} · ${echapper(c.titre || c.code)}</b>
    <small class="doux">${echapper(formatDate(c.cree_le))}</small></span>${note(c.note)}${puce(c)}</a>`;
  return page('Exercices', `${STYLE}<a class="retour" href="/admin/gestion"><span aria-hidden="true">‹</span> Gestion</a>
  <div class="titre-page"><div><p class="etiquette">Gestion</p><h1>Exercices corrigés par l'IA</h1></div>
    ${actif ? `<span class="etat" data-etat="valide">Gemini actif · ${echapper(modele || '')}</span>` : '<span class="etat" data-etat="corriger">Clé Gemini absente</span>'}</div>
  ${message(m)}
  ${actif ? '' : '<div class="carte"><p style="margin:0">La correction est éteinte : ajoute <b>GEMINI_API_KEY</b> dans le fichier <b>overmaxx.env</b> du serveur, puis relance le déploiement. Les élèves voient « bientôt disponible » en attendant.</p></div>'}
  ${zones.map(([z, t]) => { const l = exercices.filter((e) => e.zone === z); return l.length ? `<h2 style="font-size:17px;margin:20px 0 10px">${t}</h2><div style="display:grid;gap:10px">${l.map(fiche).join('')}</div>` : ''; }).join('')}
  <h2 style="font-size:17px;margin:24px 0 10px">Dernières corrections</h2>
  <div style="display:grid;gap:8px">${dernieres.map(copie).join('') || '<p class="doux">Aucune correction pour l\'instant.</p>'}</div>`, espace, 'gestion');
}

// Coach : une copie (fichiers, réponse de l'IA) et la reprise en main.
function pageCorrectionCoach(config, { espace, correction: c, exercice: e, nom, message: m }) {
  const media = (f) => (String(f.type).startsWith('video/')
    ? `<video src="/fichiers/exercices/${encodeURIComponent(f.nom)}" controls playsinline preload="metadata"></video>`
    : `<a href="/fichiers/exercices/${encodeURIComponent(f.nom)}" target="_blank"><img src="/fichiers/exercices/${encodeURIComponent(f.nom)}" alt="" loading="lazy"></a>`);
  return page('Correction', `${STYLE}<a class="retour" href="/admin/exercices"><span aria-hidden="true">‹</span> Exercices</a>
  <div class="titre-page"><div><p class="etiquette">${echapper(nom || c.discord_id)}</p><h1>${echapper(e ? e.titre : c.code)}</h1></div><span class="fx-actions">${note(c.note)}${puce(c)}</span></div>
  ${message(m)}
  <div class="fx-medias">${c.fichiers.map(media).join('')}</div>
  <div class="fx-copie" style="margin-top:14px"><div class="tete"><b>Réponse de l'IA</b><span class="doux petit">${echapper(formatDate(c.cree_le))}</span></div>
    <p class="fx-texte">${echapper(c.texte || c.erreur || 'En cours…')}</p></div>
  <div class="fx-actions" style="margin-top:14px">
    <form method="post" action="/admin/exercices/correction/${c.id}/forcer"><input type="hidden" name="decision" value="valide"><button class="bouton" type="submit">Valider quand même</button></form>
    <form method="post" action="/admin/exercices/correction/${c.id}/forcer"><input type="hidden" name="decision" value="refuse"><button class="bouton secondaire" type="submit">Refuser</button></form>
    <a class="bouton secondaire" href="/admin/membres/${encodeURIComponent(c.discord_id)}">Fiche de l'élève</a></div>`, espace, 'gestion');
}

module.exports = { pageFormation, pageExercice, pageExercicesCoach, pageCorrectionCoach };
