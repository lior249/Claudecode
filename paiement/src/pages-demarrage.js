'use strict';

// Pages du nouveau parcours de l'accompagnement : coaching de démarrage, 7 tests, BANANA13, délai dépassé ;
// côté coach : ses disponibilités pour les gros coachings, les élèves à débloquer ou à valider, la fiche des tests.

const { ICONE, echapper } = require('./pages');
const { page } = require('./pages-parcours');
const { pageEspace } = require('./pages-espace');
const { BLOCS, TESTS, PARTIES, MOT_CLE } = require('./demarrage');

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const JOURS_COURTS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const jourDe = (date) => new Date(`${date}T12:00:00Z`);
const dateLongue = (date) => { const d = jourDe(date); return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`; };
const dansJours = (date, aujourdhui) => {
  const n = Math.round((jourDe(date) - jourDe(aujourdhui)) / 864e5);
  return n <= 0 ? "aujourd'hui" : n === 1 ? 'demain' : `dans ${n} jours`;
};
// « Ton coaching est réservé pour le jeudi 12 décembre, dans 7 jours. »
const phraseCoaching = (prochain) => (prochain
  ? `Ton ${prochain.numero === 2 ? '2e gros coaching' : 'coaching'} est réservé pour le ${dateLongue(prochain.date)}, ${dansJours(prochain.date, prochain.aujourdhui || new Date().toISOString().slice(0, 10))}.` : '');
const message = (m) => (m ? `<p class="${m.erreur ? 'erreur-form' : 'message-ok'}">${echapper(m.texte)}</p>` : '');

const STYLE = `<style>
  .dm-etapes { display:grid; grid-template-columns:repeat(4, 1fr); gap:8px; margin:0 0 16px; padding:0; }
  .dm-etapes li { list-style:none; display:grid; gap:6px; justify-items:center; text-align:center; font-size:12.5px; color:var(--doux); }
  .dm-etapes .rond { display:grid; place-items:center; width:34px; height:34px; border-radius:50%; border:2px solid #333; font-weight:800; color:#888; }
  .dm-etapes [data-etat="fait"] .rond { background:#2ecc71; border-color:#2ecc71; color:#000; } .dm-etapes [data-etat="fait"] .rond svg { width:16px; height:16px; stroke-width:3; }
  .dm-etapes [data-etat="encours"] .rond { border-color:#fff; color:#fff; } .dm-etapes [data-etat="encours"] { color:#fff; font-weight:700; }
  .grille-gc { display:grid; gap:6px; grid-template-columns:auto repeat(var(--n), minmax(0, 1fr)); align-items:stretch; }
  .grille-gc .tete { text-align:center; font-size:12px; color:var(--doux); padding:4px 0; } .grille-gc .tete b { display:block; color:#fff; font-size:16px; }
  .grille-gc .heure { font-size:11.5px; color:var(--doux); display:flex; align-items:center; padding-right:4px; white-space:nowrap; }
  .grille-gc form { margin:0; display:contents; }
  .case { display:grid; place-items:center; min-height:54px; border-radius:12px; border:1px dashed #262626; background:#101010; color:#555; font:700 11px var(--police); text-align:center; padding:4px; }
  button.case { cursor:pointer; width:100%; }
  .case.libre { border:0; background:#ff9a3c; color:#1d0e00; box-shadow:0 6px 18px -8px rgba(255,154,60,.8); }
  .case.libre:hover { background:#ffad5c; }
  .case.moi { border:2px solid #c8f23a; background:#1b1b10; color:#c8f23a; }
  .case.dispo { border:0; background:#ff9a3c; color:#1d0e00; }
  .case.reserve { border:0; background:#c8f23a; color:#0d1200; } .case.reserve.attente { background:#3a3a1a; color:#e9f7a8; } .case.reserve.fait { background:#1f3a24; color:#9be3a9; }
  .case.passe { opacity:.35; } a.case { text-decoration:none; }
  .legende-gc { display:flex; flex-wrap:wrap; gap:12px; font-size:12.5px; color:var(--doux); margin:12px 0 0; } .legende-gc i { display:inline-block; width:12px; height:12px; border-radius:4px; vertical-align:-2px; margin-right:5px; }
  .tests-dm { display:grid; gap:8px; } .test-dm { display:flex; align-items:center; gap:12px; padding:12px 14px; border-radius:14px; border:1px solid var(--bord); color:#fff; text-decoration:none; }
  .test-dm .n { display:grid; place-items:center; flex:none; width:32px; height:32px; border-radius:50%; background:#1d1d1d; font-weight:800; }
  .test-dm[data-fait="2"] .n { background:#2ecc71; color:#000; } .test-dm[data-fait="1"] .n { background:#3a3a1a; color:#e9f7a8; }
  .test-dm .t { flex:1; min-width:0; } .test-dm small { display:block; color:var(--doux); font-size:12.5px; }
  .barre-dm { height:8px; border-radius:8px; background:#1d1d1d; overflow:hidden; margin:10px 0 4px; } .barre-dm i { display:block; height:100%; background:#c8f23a; }
  .fichiers-dm { display:flex; flex-wrap:wrap; gap:8px; margin-top:8px; } .fichiers-dm span, .fichiers-dm a { font-size:12.5px; padding:6px 10px; border-radius:10px; background:#1d1d1d; color:#fff; text-decoration:none; }
  .texte-gemini { white-space:pre-wrap; max-height:260px; overflow:auto; font-size:13px; color:#d6d6d6; background:#101010; border:1px solid var(--bord); border-radius:12px; padding:10px 12px; }
  .encart-coaching { border:1px solid #3d4a14; background:linear-gradient(180deg, #171c08, #121212); }
</style>`;

// Mon parcours en 4 étapes : les tests, le coaching 1, le coaching 2, le suivi.
const LIBELLES = { reserver1: 0, tests: 0, pret: 1, delai: 1, reserver2: 2, gros2: 2, delai2: 2, maintenance: 3 };
function etapesDm(phase) {
  const en = LIBELLES[phase] ?? 3;
  return `<ol class="dm-etapes">${['Les tests', 'Coaching 1', 'Coaching 2', 'Suivi'].map((t, i) => `<li data-etat="${i < en ? 'fait' : i === en ? 'encours' : ''}"><span class="rond">${i < en ? ICONE.ok : i + 1}</span>${t}</li>`).join('')}</ol>`;
}
const enTete = (titre, phase) => `<div class="titre-page"><div><p class="etiquette">Overmaxx Elite</p><h1>${echapper(titre)}</h1></div></div>${phase ? etapesDm(phase) : ''}`;

// La grille de réservation : les jours en colonnes, les deux blocs en lignes, les créneaux libres en carrés orange.
function grilleMembre(jours, action) {
  return `<div class="grille-gc" style="--n:${jours.length}"><span></span>
    ${jours.map((j) => `<div class="tete">${JOURS_COURTS[jourDe(j.date).getUTCDay()]}<b>${jourDe(j.date).getUTCDate()}</b></div>`).join('')}
    ${Object.keys(BLOCS).map((b) => `<span class="heure">${BLOCS[b].libelle}</span>${jours.map((j) => {
    const x = j.blocs.find((y) => y.bloc === b);
    if (x.moi) return '<span class="case moi">Le tien</span>';
    return x.libre ? `<form method="post" action="${action}"><input type="hidden" name="creneau" value="${j.date}|${b}"><button class="case libre" type="submit" aria-label="Réserver le ${dateLongue(j.date)}, ${BLOCS[b].libelle}">Libre</button></form>`
      : '<span class="case" aria-hidden="true">—</span>';
  }).join('')}`).join('')}
  </div><p class="legende-gc"><span><i style="background:#ff9a3c"></i>Libre : touche pour réserver</span><span><i style="background:#101010;border:1px dashed #333"></i>Pas disponible</span></p>`;
}

function pageGrille(config, { espace, numero, jours, message: m }) {
  const libres = jours.some((j) => j.blocs.some((b) => b.libre));
  return page(numero === 2 ? 'Mon 2e gros coaching' : 'Mon coaching de démarrage', `${STYLE}
  ${enTete(numero === 2 ? 'Ton 2e gros coaching' : 'Réserve ton coaching de démarrage', numero === 2 ? null : 'reserver1')}
  ${message(m)}
  <div class="carte">
    <h2>Choisis ton créneau</h2>
    <p class="doux">2 heures avec ton coach, entre 4 et 8 jours à partir d'aujourd'hui. Heures GMT.${numero === 2 ? '' : ' Avant ce jour-là, fais les 7 tests et confirme ton coaching avec le mot-clé de la fin de la formation : sans ça, il est annulé.'}</p>
    ${libres ? grilleMembre(jours, numero === 2 ? '/parcours/gros-coaching?n=2' : '/parcours/gros-coaching') : '<p class="message-ok" style="margin:0">Ton coach n\'a pas encore ouvert de créneau sur ces jours. Reviens demain, ou écris-lui.</p>'}
  </div>`, espace, 'parcours');
}

function carteCoaching(e, titre = 'Coaching 1 · 2 h') {
  if (!e.prochain) return '';
  return `<div class="carte encart-coaching"><p class="etiquette" style="margin:0 0 6px">${echapper(titre)}</p>
    <h2 style="margin:0">${echapper(dateLongue(e.prochain.date))}, ${BLOCS[e.prochain.bloc].libelle} GMT</h2>
    <p class="doux" style="margin:6px 0 0">${echapper(phraseCoaching(e.prochain))}</p></div>`;
}
// Le compte rendu du coaching 1, écrit par le coach (aussi envoyé dans le chat).
const carteCompteRendu = (e) => (e.compte_rendu1 ? `<div class="carte"><p class="etiquette" style="margin:0 0 6px">Compte rendu du coaching 1</p>
  <div style="white-space:pre-wrap;line-height:1.55">${echapper(e.compte_rendu1)}</div></div>` : '');
// Coaching manqué ou délai passé : l'élève explique, le coach autorise à replanifier.
function carteRetard(e, numero) {
  const date = numero === 1 ? e.annule_date : e.annule2_date;
  return `<div class="carte" style="border-color:#6b2a16">
    <h2>${numero === 1 && !e.absent1_le ? 'Le délai est passé' : `Coaching ${numero} manqué`}</h2>
    <p>${date ? `Ton coaching ${numero} était prévu le <b>${echapper(dateLongue(date))}</b>. ` : ''}Explique à ton coach ce qui s'est passé : il te dira quand vous pourrez le replanifier.</p>
    ${e.demande_le ? '<p class="message-ok" style="margin:0">Ton message est envoyé à ton coach. Dès qu\'il t\'autorise, tu pourras choisir un nouveau créneau.</p>'
    : `<form method="post" action="/parcours/demander"><div class="champ"><label for="demande">Ton message</label>
        <textarea id="demande" name="texte" maxlength="2000" placeholder="Pourquoi tu n'as pas pu être là…"></textarea></div>
        <button class="bouton" type="submit">Envoyer à mon coach</button></form>`}
  </div>`;
}

function listeTests(e) {
  return `<div class="tests-dm">${TESTS.map((t) => {
    const n = e.envois.filter((x) => x.test === t.n).length;
    return `<a class="test-dm" data-fait="${n}" href="/parcours/test/${t.n}"><span class="n">${n === PARTIES ? ICONE.ok : t.n}</span>
      <span class="t"><b>${echapper(t.titre)}</b><small>${n === PARTIES ? 'Les 2 parties sont envoyées' : n ? '1 partie sur 2 envoyée' : '2 parties à envoyer'}</small></span><span aria-hidden="true">›</span></a>`;
  }).join('')}</div>`;
}

// Mon parcours (nouveau) : 1. les tests ; 2. la date du coaching 1 ; 3. le compte rendu et le coaching 2 ; 4. le suivi.
function pageDemarrage(config, { espace, etat: e, message: m }) {
  let corps = '';
  if (e.phase === 'delai') corps = carteRetard(e, 1);
  else if (e.phase === 'pret') {
    corps = `${carteCoaching(e)}<div class="carte"><h2>Tes tests sont envoyés</h2>
      <p class="doux" style="margin:0">Ton coaching 1 est confirmé : ton coach est prévenu et va t'écrire pour le préparer.</p></div>
      <details class="carte"><summary style="cursor:pointer;font-weight:700">Revoir mes tests</summary><div style="margin-top:12px">${listeTests(e)}</div></details>`;
  } else if (e.phase === 'reserver2') {
    corps = `<div class="carte encart-coaching"><p class="etiquette" style="margin:0 0 6px">Coaching 1 terminé</p>
      <h2 style="margin:0">Planifie ton second coaching</h2>
      <p class="doux" style="margin:6px 0 0">2 heures avec ton coach, entre 4 et 8 jours à partir d'aujourd'hui.</p>
      <a class="bouton" href="/parcours/gros-coaching">Planifier le second coaching</a></div>${carteCompteRendu(e)}`;
  } else if (e.phase === 'gros2') corps = `${carteCoaching(e, 'Coaching 2 · 2 h')}${carteCompteRendu(e)}`;
  else if (e.phase === 'delai2') corps = `${carteRetard(e, 2)}${carteCompteRendu(e)}`;
  else if (e.phase === 'maintenance') {
    corps = `<div class="carte encart-coaching"><p class="etiquette" style="margin:0 0 6px">Suivi</p>
      <h2 style="margin:0">Tes 2 coachings sont faits</h2>
      <p class="doux" style="margin:6px 0 0">Place au suivi : des séances de 10 minutes avec ton coach, à réserver quand tu veux.</p>
      <a class="bouton" href="/coaching">Réserver une séance de suivi</a></div>${carteCompteRendu(e)}`;
  } else {
    const pct = Math.round((e.nbEnvois / e.total) * 100);
    corps = `<div class="carte"><div class="envoi-tete"><h2>Tes tests à envoyer</h2><span class="doux petit">${e.nbEnvois} / ${e.total}</span></div>
      <div class="barre-dm"><i style="width:${pct}%"></i></div>
      <p class="doux petit" style="margin:0 0 12px">Chaque test a 2 parties. Pour chacune : fais le test sur Gemini, colle son texte ici, puis ajoute ta réalisation (une vidéo ou des photos). Quand tout est envoyé, ton coaching 1 est confirmé.</p>
      ${listeTests(e)}</div>
    ${e.prochain ? `<p class="doux petit">Ton coaching 1 est prévu le ${echapper(dateLongue(e.prochain.date))} (${BLOCS[e.prochain.bloc].libelle} GMT) : envoie tes tests avant, sinon il est annulé.</p>` : ''}`;
  }
  // Délai passé sans les tests : l'étape « Les tests » reste en cours.
  const etape = e.phase === 'delai' && e.nbEnvois < e.total ? 'tests' : e.phase;
  return page('Mon parcours', `${STYLE}${enTete('Mon parcours', etape)}${message(m)}${corps}`, espace, 'parcours');
}

// Un test : ses 2 parties (texte de Gemini + vidéo ou photos).
function pageTest(config, { espace, test, envois, verrouille, message: m }) {
  const parties = [1, 2].map((pa) => {
    const deja = envois.find((x) => x.partie === pa);
    return `<div class="carte" id="partie-${pa}"><div class="envoi-tete"><h2>Partie ${pa}</h2>${deja ? '<span class="message-ok" style="margin:0;padding:4px 10px">Envoyée</span>' : ''}</div>
      ${verrouille ? `<div class="texte-gemini">${echapper(deja ? deja.texte : '')}</div>`
    : `<form method="post" action="/parcours/test/${test.n}/${pa}" data-test-dm>
        <div class="champ"><label for="texte-${pa}">Le texte rendu par Gemini</label>
          <textarea id="texte-${pa}" name="texte" required minlength="10" maxlength="20000" style="min-height:160px" placeholder="Colle ici tout le texte de Gemini.">${echapper(deja ? deja.texte : '')}</textarea></div>
        <div class="champ"><label>Ta réalisation</label>
          <label class="fichier">${ICONE.plus}<span><b>Ajouter une vidéo ou des photos</b><br><span data-nom>${deja ? 'Déjà envoyée : ajoute-en pour la remplacer' : 'MP4, MOV, JPG, PNG…'}</span></span><input type="file" accept="video/*,image/*" multiple hidden></label>
          <input type="hidden" name="fichiers" value="${echapper(deja ? deja.fichiers : '')}"><div class="barre" hidden><i></i></div>
          <div class="fichiers-dm">${deja ? deja.fichiers.split(',').map((f, i) => `<span>Fichier ${i + 1}</span>`).join('') : ''}</div></div>
        <p class="erreur-envoi" role="alert"></p>
        <button class="bouton" type="submit">${deja ? 'Mettre à jour la partie' : 'Envoyer la partie'} ${pa}</button>
      </form>`}</div>`;
  }).join('');
  const script = `<script>(function () {
  document.querySelectorAll('[data-test-dm]').forEach(function (f) {
    var input = f.querySelector('input[type=file]'), cache = f.querySelector('input[name=fichiers]'), liste = f.querySelector('.fichiers-dm'),
      barre = f.querySelector('.barre'), err = f.querySelector('.erreur-envoi'), nom = f.querySelector('[data-nom]'), bouton = f.querySelector('button[type=submit]');
    input.addEventListener('change', function () {
      var fichiers = Array.prototype.slice.call(input.files || []); if (!fichiers.length) return;
      var noms = [], i = 0; err.textContent = ''; barre.hidden = false; bouton.disabled = true; liste.innerHTML = '';
      (function suivant() {
        if (i >= fichiers.length) { cache.value = noms.join(','); barre.hidden = true; bouton.disabled = false; nom.textContent = noms.length + ' fichier(s) prêt(s)'; return; }
        var fi = fichiers[i], x = new XMLHttpRequest();
        x.open('POST', '/api/demarrage/fichier'); x.setRequestHeader('Content-Type', fi.type || 'application/octet-stream');
        x.upload.onprogress = function (e) { if (e.lengthComputable) barre.firstChild.style.width = Math.round(((i + e.loaded / e.total) / fichiers.length) * 100) + '%'; };
        x.onload = function () { var r = {}; try { r = JSON.parse(x.responseText); } catch (e) {}
          if (x.status !== 200 || !r.nom) { err.textContent = r.erreur || "L'envoi a échoué. Réessaie."; barre.hidden = true; bouton.disabled = false; return; }
          noms.push(r.nom); var s = document.createElement('span'); s.textContent = (r.video ? 'Vidéo ' : 'Photo ') + noms.length; liste.appendChild(s); i++; suivant(); };
        x.onerror = function () { err.textContent = "L'envoi a échoué. Réessaie."; barre.hidden = true; bouton.disabled = false; };
        x.send(fi);
      })();
    });
    f.addEventListener('submit', function (e) { if (!cache.value) { e.preventDefault(); err.textContent = 'Ajoute ta réalisation : une vidéo ou des photos.'; } });
  });
})();</script>`;
  return page(test.titre, `${STYLE}
  <a class="retour" href="/parcours"><span aria-hidden="true">‹</span> Mon parcours</a>
  <div class="titre-page"><div><p class="etiquette">Coaching de démarrage · test ${test.n} sur ${TESTS.length}</p><h1>${echapper(test.titre)}</h1></div></div>
  ${message(m)}
  <p class="doux">Fais le test sur Gemini, colle le texte qu'il te rend, puis ajoute ta réalisation. Pas de validation : dès que c'est envoyé, c'est fait.</p>
  ${parties}${verrouille ? '' : script}`, espace, 'parcours');
}

function pageConfirmer(config, { espace, message: m }) {
  return page('Confirmer mon coaching', `${STYLE}
  <a class="retour" href="/parcours"><span aria-hidden="true">‹</span> Mon parcours</a>
  ${enTete('Confirme ton coaching', 'tests')}
  ${message(m)}
  <form class="carte" method="post" action="/parcours/confirmer">
    <h2>La fin de la formation</h2>
    <div data-images="/api/parcours/image" data-une>
      <label class="fichier">${ICONE.plus}<span><b>La capture de la fin de la formation</b><br>Une seule image</span><input type="file" accept="image/*" hidden></label>
      <input type="hidden" name="capture" value=""><div class="apercus" style="margin-top:8px"></div></div>
    <div class="champ" style="margin-top:12px"><label for="mot">Le mot-clé</label>
      <input id="mot" name="mot" required autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Le mot-clé donné à la fin de la formation"><small>En majuscules, sans espace.</small></div>
    <button class="bouton" type="submit">Confirmer mon coaching</button>
  </form>`, espace, 'parcours');
}

// Encart sur Mon parcours (étape 4) pendant le 2e gros coaching.
function encartGros2(e) {
  if (!e || !['reserver2', 'gros2'].includes(e.phase)) return '';
  return `${STYLE}<div class="carte encart-coaching"><p class="etiquette" style="margin:0 0 6px">2e gros coaching · 2 h</p>
    ${e.phase === 'gros2' ? `<h2 style="margin:0">${echapper(dateLongue(e.prochain.date))}, ${BLOCS[e.prochain.bloc].libelle} GMT</h2><p class="doux" style="margin:6px 0 0">${echapper(phraseCoaching(e.prochain))}</p>`
    : '<h2 style="margin:0">Réserve ton 2e gros coaching</h2><p class="doux" style="margin:6px 0 0">Ton coaching de démarrage est validé : choisis ton 2e gros coaching, entre 4 et 8 jours à partir d\'aujourd\'hui.</p><a class="bouton" href="/parcours/gros-coaching?n=2">Choisir mon créneau</a>'}</div>`;
}

// ---------- Coach ----------
const PHASES = { reserver1: 'Coaching 1 à réserver', tests: 'Coaching 1 · tests en cours', pret: 'Coaching 1 confirmé', delai: 'Coaching 1 en retard',
  reserver2: 'Coaching 2 à planifier', gros2: 'Coaching 2 confirmé', delai2: 'Coaching 2 en retard', maintenance: 'Suivi' };

function pageGrosCoachings(config, { espace, jours, eleves, nomDe, maintenant = new Date(), message: m }) {
  const semaines = [];
  for (let i = 0; i < jours.length; i += 7) semaines.push(jours.slice(i, i + 7));
  const caseCoach = (j, b) => {
    if (b.reservation) {
      const r = b.reservation;
      return `<a class="case reserve${r.fait ? ' fait' : r.numero === 1 && !r.confirme ? ' attente' : ''}${j.passe ? ' passe' : ''}" href="/admin/gros-coachings/${encodeURIComponent(r.id)}">${echapper(nomDe(r.id))}<br>${r.numero === 1 ? 'Démarrage' : '2e'}${r.fait ? ' ✓' : ''}</a>`;
    }
    if (j.passe) return `<span class="case passe">${b.dispo ? 'Libre' : '—'}</span>`;
    return `<form method="post" action="/admin/gros-coachings/dispo"><input type="hidden" name="creneau" value="${j.date}|${b.bloc}">
      <button class="case${b.dispo ? ' dispo' : ''}" type="submit" aria-label="${b.dispo ? 'Retirer' : 'Ouvrir'} le ${dateLongue(j.date)}, ${b.libelle}">${b.dispo ? 'Libre' : '+'}</button></form>`;
  };
  const grilles = semaines.map((s) => `<div class="carte"><h2 style="font-size:16px">Semaine du ${echapper(dateLongue(s[0].date))}</h2>
    <div class="grille-gc" style="--n:7"><span></span>${s.map((j) => `<div class="tete">${JOURS_COURTS[jourDe(j.date).getUTCDay()]}<b>${jourDe(j.date).getUTCDate()}</b></div>`).join('')}
    ${Object.keys(BLOCS).map((b) => `<span class="heure">${BLOCS[b].libelle}</span>${s.map((j) => caseCoach(j, j.blocs.find((x) => x.bloc === b))).join('')}`).join('')}</div></div>`).join('');
  const aValider = eleves.filter((e) => (e.phase === 'pret' || e.phase === 'gros2') && e.prochain && new Date(e.prochain.fin) <= new Date(maintenant.getTime() + 30 * 60000));
  const bloques = eleves.filter((e) => ['delai', 'delai2'].includes(e.phase));
  const ligne = (e, actions = '') => `<li style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--bord)">
    <a href="/admin/gros-coachings/${encodeURIComponent(e.discord_id)}" style="flex:1;min-width:180px;color:#fff;text-decoration:none"><b>${echapper(nomDe(e.discord_id))}</b>
    <small class="doux" style="display:block">${echapper(PHASES[e.phase])}${e.prochain ? ` · ${dateLongue(e.prochain.date)}, ${BLOCS[e.prochain.bloc].libelle}` : ''} · tests ${e.nbEnvois}/${e.total}</small></a>${actions}</li>`;
  const bouton = (action, texte, champs = '') => `<form method="post" action="${action}" style="margin:0">${champs}<button class="bouton" type="submit" style="margin:0;min-height:38px;width:auto">${texte}</button></form>`;
  return pageEspace('Gros coachings', `${STYLE}
  <div class="titre-page"><div><p class="etiquette">Accompagnement</p><h1>Gros coachings</h1></div></div>
  ${message(m)}
  ${aValider.length ? `<div class="carte"><h2>Valider l'étape</h2><ul style="list-style:none;margin:0;padding:0">${aValider.map((e) => ligne(e,
    bouton(`/admin/gros-coachings/${encodeURIComponent(e.discord_id)}/valider`, `Valider l'étape de ${echapper(nomDe(e.discord_id))}`, `<input type="hidden" name="numero" value="${e.prochain.numero}">`))).join('')}</ul></div>` : ''}
  ${bloques.length ? `<div class="carte"><h2>Délai dépassé</h2><ul style="list-style:none;margin:0;padding:0">${bloques.map((e) => ligne(e,
    `${e.demande_le ? `<span class="doux petit" style="flex-basis:100%">Demande envoyée${e.demande_texte ? ` : « ${echapper(e.demande_texte)} »` : ''}</span>` : '<span class="doux petit">Pas encore de demande</span>'}${bouton(`/admin/gros-coachings/${encodeURIComponent(e.discord_id)}/autoriser`, 'Autoriser à réserver')}`)).join('')}</ul></div>` : ''}
  <p class="doux">Touche une case pour ouvrir ou fermer un créneau (orange = libre pour les élèves). Créneaux GMT : ${Object.values(BLOCS).map((b) => b.libelle).join(' et ')}.</p>
  ${grilles}
  <div class="carte"><h2>Élèves du nouveau parcours</h2>${eleves.length ? `<ul style="list-style:none;margin:0;padding:0">${eleves.map((e) => ligne(e)).join('')}</ul>` : '<p class="doux" style="margin:0">Aucun pour l\'instant.</p>'}</div>`, espace, 'gros-coachings');
}

function pageEleveDemarrage(config, { espace, etat: e, nom, fichiers, message: m }) {
  const lienFichier = (n, i) => { const f = fichiers(n); return `<a href="/admin/demarrage/fichier/${encodeURIComponent(n)}" target="_blank" rel="noopener">${f && f.type.startsWith('video/') ? 'Vidéo' : 'Photo'} ${i + 1}</a>`; };
  return pageEspace(`Tests de ${nom}`, `${STYLE}
  <a class="retour" href="/admin/eleves"><span aria-hidden="true">‹</span> Élèves Elite</a>
  <div class="titre-page"><div><p class="etiquette">${echapper(PHASES[e.phase])}</p><h1>${echapper(nom)}</h1></div></div>
  ${message(m)}
  <div class="carte"><h2>Coachings</h2>
    <p style="margin:0">Démarrage : ${e.gros1_date ? `${echapper(dateLongue(e.gros1_date))}, ${BLOCS[e.gros1_bloc].libelle}${e.valide1_le ? ' · validé' : ''}` : e.annule_date ? `annulé (prévu le ${echapper(dateLongue(e.annule_date))})` : 'pas réservé'}</p>
    <p style="margin:6px 0 0">2e gros coaching : ${e.gros2_date ? `${echapper(dateLongue(e.gros2_date))}, ${BLOCS[e.gros2_bloc].libelle}${e.valide2_le ? ' · validé' : ''}` : 'pas réservé'}</p>
    ${e.banana_capture ? `<p style="margin:10px 0 0">${MOT_CLE} reçu.</p><img src="/fichiers/images/${echapper(e.banana_capture)}" alt="Capture de la fin de la formation" style="margin-top:8px;max-width:100%;max-height:420px;border-radius:12px">` : ''}
    <p style="margin:10px 0 0"><a href="/admin/chat/${encodeURIComponent(e.discord_id)}">Ouvrir la messagerie ›</a></p>
  </div>
  ${e.compte_rendu1 ? `<div class="carte"><h2>Compte rendu du coaching 1</h2><div style="white-space:pre-wrap">${echapper(e.compte_rendu1)}</div></div>` : ''}
  ${TESTS.map((t) => `<div class="carte"><h2>${echapper(t.titre)}</h2>${[1, 2].map((pa) => {
    const x = e.envois.find((y) => y.test === t.n && y.partie === pa);
    return `<h3 style="font-size:14px;margin:12px 0 6px">Partie ${pa}</h3>${x ? `<div class="texte-gemini">${echapper(x.texte)}</div><div class="fichiers-dm">${x.fichiers.split(',').map(lienFichier).join('')}</div>` : '<p class="doux petit" style="margin:0">Pas encore envoyée.</p>'}`;
  }).join('')}</div>`).join('')}`, espace, 'gros-coachings');
}

// ---------- Maintenance : séances de 10 minutes, grille jours × heures ----------
function pageMaintenance(config, { espace, semaines, seances, max, conseil, message: m }) {
  const grille = (sem, i) => {
    const jours = [...new Set(sem.cases.map((c) => c.date))];
    const heures = [...new Set(sem.cases.map((c) => c.heure))];
    const mes = sem.cases.filter((c) => c.etat === 'moi').length;
    return `<div class="carte"><div class="envoi-tete"><h2 style="font-size:16px">${i ? 'Semaine prochaine' : 'Cette semaine'}</h2><span class="doux petit">${mes} / ${max} réservé${mes > 1 ? 's' : ''}</span></div>
    <div class="grille-gc maint" style="--n:7">
      <span></span>${jours.map((d) => `<div class="tete">${JOURS_COURTS[jourDe(d).getUTCDay()]}<b>${jourDe(d).getUTCDate()}</b></div>`).join('')}
      ${heures.map((h) => `<span class="heure">${h.replace(':', ' h ')}</span>${jours.map((d) => {
    const c = sem.cases.find((x) => x.date === d && x.heure === h);
    if (c.etat === 'moi') return '<span class="case moi">Toi</span>';
    if (c.etat === 'libre' && mes < max) return `<form method="post" action="/coaching/maintenance"><input type="hidden" name="creneau" value="${d}|${h}"><button class="case libre" type="submit" aria-label="Réserver le ${dateLongue(d)} à ${h} GMT"></button></form>`;
    return `<span class="case${c.etat === 'libre' ? ' libre-plein' : ''}" aria-hidden="true"></span>`;
  }).join('')}`).join('')}
    </div></div>`;
  };
  const liste = seances.length ? seances.map((x) => `<li style="padding:10px 0;border-top:1px solid var(--bord)">
      <b>${echapper(dateLongue(x.date))} à ${echapper(x.heure)} GMT</b>${x.touchee ? ' <span class="doux petit">· annulée par ton coach</span>' : ''}
      ${x.touchee ? '' : `<details style="margin-top:6px"><summary class="doux petit">Annuler (jusqu'à 30 minutes avant)</summary>
        <form method="post" action="/coaching/maintenance/annuler" style="margin-top:8px"><input type="hidden" name="creneau" value="${echapper(x.date)}|${echapper(x.heure)}">
        <textarea name="justification" required minlength="5" maxlength="500" placeholder="Pourquoi tu annules ?"></textarea>
        <button class="bouton secondaire" type="submit" style="margin-top:8px">Annuler cette séance</button></form></details>`}</li>`).join('')
    : '<p class="doux" style="margin:0">Aucune séance prévue.</p>';
  return pageEspace('Coachings de maintenance', `${STYLE}<style>
    .grille-gc.maint { gap:4px; } .grille-gc.maint .case { min-height:30px; border-radius:8px; font-size:10.5px; }
    .grille-gc.maint .heure { font-size:11px; } .case.libre-plein { background:#3a2a1a; border:0; }
  </style>
  <div class="titre-page"><div><p class="etiquette">Accompagnement</p><h1>Coachings de maintenance</h1></div></div>
  ${message(m)}
  <p class="doux">Des séances de 10 minutes avec ton coach, tous les jours de 21 h à 23 h GMT. <b>${conseil} par semaine conseillées, ${max} au maximum.</b> Réserve au plus tard 4 heures avant.</p>
  <p class="legende-gc" style="margin:0 0 12px"><span><i style="background:#ff9a3c"></i>Libre : touche pour réserver</span><span><i style="background:#1b1b10;border:2px solid #c8f23a"></i>Ta séance</span></p>
  ${semaines.map(grille).join('')}
  <div class="carte"><h2>Mes séances</h2><ul style="list-style:none;margin:0;padding:0">${liste}</ul></div>`, espace, 'coaching');
}

// ---------- Coach : le tableau Kanban du nouveau parcours ----------
// 3 colonnes. Dans Coaching 1 et Coaching 2, chaque élève a un statut : en cours (gris), confirmé, en retard.
// « Terminé » le fait passer dans la colonne suivante.
const COLONNES_KANBAN = [
  { cle: 'c1', titre: 'Coaching 1', phases: ['reserver1', 'tests', 'pret', 'delai'] },
  { cle: 'c2', titre: 'Coaching 2', phases: ['reserver2', 'gros2', 'delai2'] },
  { cle: 'suivi', titre: 'Suivi', phases: ['maintenance', null] },
];
const STATUTS_KANBAN = { encours: 'En cours', confirme: 'Confirmé', retard: 'En retard', suivi: 'Suivi' };
const statutKanban = (e) => (!e || e.phase === 'maintenance' ? 'suivi'
  : ['delai', 'delai2'].includes(e.phase) ? 'retard' : ['pret', 'gros2'].includes(e.phase) ? 'confirme' : 'encours');
const quandCoaching = (date, bloc) => `${dateLongue(date)}${bloc ? `, ${BLOCS[bloc].libelle}` : ''}`;
const dateCourte = (iso) => (iso ? dateLongue(String(iso).slice(0, 10)) : '');

function pageKanbanOvm(config, { espace, eleves, message: m }) {
  const formulaire = (id, action, contenu, extra = '') => `<form method="post" action="/admin/gros-coachings/${encodeURIComponent(id)}/${action}" style="margin:0"${extra}><input type="hidden" name="retour" value="kanban">${contenu}</form>`;
  const carte = (x) => {
    const e = x.etat;
    const statut = statutKanban(e);
    const id = x.id;
    const lignes = [];
    let actions = '';
    if (e && statut !== 'suivi') {
      const numero = ['reserver2', 'gros2', 'delai2'].includes(e.phase) ? 2 : 1;
      if (statut === 'encours') {
        if (numero === 1) {
          lignes.push(`Tests ${e.nbEnvois}/${e.total}`);
          lignes.push(e.prochain ? `Réservé : ${quandCoaching(e.prochain.date, e.prochain.bloc)}` : 'Coaching 1 pas encore réservé');
        } else lignes.push('Coaching 2 à planifier');
      }
      if (statut === 'confirme') {
        lignes.push(`Réservé : ${quandCoaching(e.prochain.date, e.prochain.bloc)}`);
        if (numero === 1) {
          lignes.push(`Exercices faits : ${e.nbEnvois}/${e.total}`);
          if (e.gros1_initiale && e.gros1_initiale !== e.prochain.date) lignes.push(`Réservé au départ : ${dateLongue(e.gros1_initiale)}`);
          if (e.gros1_reserve_le) lignes.push(`Réservé le ${dateCourte(e.gros1_reserve_le)}`);
        } else if (e.gros2_reserve_le) lignes.push(`Réservé le ${dateCourte(e.gros2_reserve_le)}`);
      }
      if (statut === 'retard') {
        const date = numero === 1 ? e.annule_date : e.annule2_date;
        if (date) lignes.push(`Jour réservé : ${dateLongue(date)}`);
        lignes.push(numero === 1 && !e.absent1_le ? 'Tests pas envoyés à temps' : 'Absent au coaching');
      }
      // Les boutons du coach, sous chaque élève.
      const enAttente = e.prochain && ['tests', 'pret', 'gros2'].includes(e.phase);
      if (enAttente) {
        actions = `<div class="actions-k">
          <details class="termine-k"><summary class="petit-bouton">Terminé</summary>
            ${formulaire(id, 'valider', `<input type="hidden" name="numero" value="${numero}">
              ${numero === 1 ? '<label class="doux petit" style="display:block;margin:8px 0 4px">Compte rendu du coaching 1 (envoyé dans le chat et affiché dans Mon parcours)</label><textarea name="compte_rendu" required minlength="10" maxlength="5000" rows="5" placeholder="Ce qu\'on a vu, ce qu\'il doit travailler…"></textarea>' : ''}
              <button class="petit-bouton plein" type="submit">Coaching ${numero} terminé</button>`)}</details>
          ${formulaire(id, 'absent', `<input type="hidden" name="numero" value="${numero}"><button class="petit-bouton" type="submit">En retard (absent)</button>`, ' data-confirmer="Marquer cet élève absent ?"')}</div>`;
      }
      if (statut === 'retard') {
        actions = `<div class="dit-k">${x.ditRecemment ? `<b>Ce qu'il a dit</b> · <small>${echapper(dateCourte(x.ditRecemment.le))}</small><br>« ${echapper(String(x.ditRecemment.texte).slice(0, 220))} »` : 'Il n\'a encore rien écrit.'}
          <a href="/admin/chat/${encodeURIComponent(id)}">Ouvrir la messagerie ›</a></div>
          <div class="actions-k">${e.prevenu_le ? `<span class="doux petit">Prévenu le ${echapper(dateCourte(e.prevenu_le))}</span>`
    : formulaire(id, 'prevenir', '<button class="petit-bouton" type="submit">Notifier l\'absence</button>')}
          ${formulaire(id, 'autoriser', '<button class="petit-bouton plein" type="submit">Autoriser à replanifier</button>')}</div>`;
      }
    }
    if (statut === 'suivi') {
      lignes.push(e ? 'Les 2 coachings sont faits' : 'Déjà là au lancement');
      if (x.prochaineMaintenance) lignes.push(`Prochain suivi : ${dateLongue(x.prochaineMaintenance.date)} à ${x.prochaineMaintenance.heure}`);
    }
    const profil = e ? `/admin/gros-coachings/${encodeURIComponent(id)}` : `/admin/membres/${encodeURIComponent(id)}`;
    return `<article class="eleve-k" data-statut="${statut}"><div class="tete-k"><b class="nom">${echapper(x.nom)}</b>${statut !== 'suivi' ? `<span class="statut-k">${STATUTS_KANBAN[statut]}</span>` : ''}</div>
      ${lignes.map((l) => `<span class="sous">${echapper(l)}</span>`).join('')}
      <a class="petit-bouton voir-k" href="${profil}">Voir profil</a>${actions}</article>`;
  };
  const ordre = { retard: 0, confirme: 1, encours: 2, suivi: 3 };
  const cols = COLONNES_KANBAN.map((c, i) => {
    const liste = eleves.filter((x) => c.phases.includes(x.etat ? x.etat.phase : null))
      .sort((a, b) => ordre[statutKanban(a.etat)] - ordre[statutKanban(b.etat)] || a.nom.localeCompare(b.nom, 'fr'));
    return `<section class="col-k"><header><b><span class="num">${i + 1}</span>${echapper(c.titre)}</b><small>${liste.length}</small></header>
      ${liste.length ? liste.map(carte).join('') : '<p class="vide-k">Personne</p>'}</section>`;
  }).join('');
  return pageEspace('Élèves Elite', `${STYLE}<style>
    .kanban-k { display:grid; grid-auto-flow:column; grid-auto-columns:minmax(250px, 1fr); overflow-x:auto; padding-bottom:12px; scroll-snap-type:x mandatory; }
    @media (max-width: 720px) { .kanban-k { grid-auto-columns:88%; } }
    @media (min-width: 900px) { .kanban-k { grid-auto-flow:row; grid-template-columns:repeat(3, minmax(0, 1fr)); overflow:visible; } }
    .col-k { scroll-snap-align:start; border-left:1px solid var(--bord); padding:4px 12px 12px; display:flex; flex-direction:column; gap:10px; min-height:220px; }
    .col-k:first-child { border-left:0; padding-left:0; }
    .col-k > header { display:flex; justify-content:space-between; align-items:baseline; gap:8px; padding:2px 4px 6px; } .col-k > header b { font-size:15px; } .col-k > header small { color:var(--doux); }
    .col-k .num { display:inline-grid; place-items:center; width:22px; height:22px; border-radius:50%; background:#222; font-size:12px; font-weight:800; margin-right:6px; }
    .eleve-k { background:var(--surface); border:1px solid var(--bord); border-left:4px solid #555; border-radius:14px; padding:12px 14px; display:grid; gap:6px; }
    .eleve-k[data-statut="confirme"] { border-left-color:#c8f23a; } .eleve-k[data-statut="retard"] { border-left-color:#ff5a3c; } .eleve-k[data-statut="suivi"] { border-left-color:#2a2a2a; }
    .tete-k { display:flex; justify-content:space-between; align-items:center; gap:8px; }
    .eleve-k .nom { font-weight:700; color:#fff; font-size:15px; overflow-wrap:anywhere; } .eleve-k .sous { color:var(--doux); font-size:12.5px; }
    .statut-k { flex:none; font-size:11px; font-weight:800; letter-spacing:.02em; padding:3px 8px; border-radius:999px; background:#2a2a2a; color:#bbb; }
    [data-statut="confirme"] .statut-k { background:#c8f23a; color:#0d1200; } [data-statut="retard"] .statut-k { background:#ff5a3c; color:#1d0600; }
    .voir-k { justify-self:start; text-decoration:none; }
    .actions-k { display:flex; flex-wrap:wrap; gap:6px; align-items:flex-start; border-top:1px solid var(--bord); padding-top:8px; }
    .actions-k .petit-bouton.plein, .termine-k .plein { background:#c8f23a; color:#0d1200; border-color:#c8f23a; }
    .termine-k { flex:none; } .termine-k[open] { flex:1 1 100%; order:2; } .termine-k > summary { list-style:none; display:inline-block; cursor:pointer; } .termine-k > summary::-webkit-details-marker { display:none; }
    .termine-k[open] { background:#101010; border:1px solid var(--bord); border-radius:12px; padding:8px; } .termine-k textarea { width:100%; margin-bottom:8px; }
    .dit-k { font-size:12.5px; color:#d6d6d6; background:#101010; border:1px solid var(--bord); border-radius:10px; padding:8px 10px; } .dit-k a { display:block; margin-top:6px; color:#c8f23a; }
    .vide-k { color:var(--gris); font-size:13px; text-align:center; padding:18px 6px; border:1px dashed var(--bord); border-radius:12px; margin:0; }
  </style>
  <div class="titre-page"><div><p class="etiquette">Accompagnement</p><h1>Élèves Elite</h1></div><a class="doux petit" href="/admin/gros-coachings">Planning des coachings ›</a></div>
  ${message(m)}
  <p class="legende-gc" style="margin:0 0 14px"><span><i style="background:#555"></i>En cours</span><span><i style="background:#c8f23a"></i>Confirmé</span><span><i style="background:#ff5a3c"></i>En retard</span></p>
  <div class="kanban-k">${cols}</div>
  <script>document.querySelectorAll('form[data-confirmer]').forEach((f) => f.addEventListener('submit', (ev) => { if (!confirm(f.dataset.confirmer)) ev.preventDefault(); }));</script>`, espace, 'eleves');
}

module.exports = { pageKanbanOvm, pageMaintenance, pageDemarrage, pageGrille, pageTest, pageConfirmer, encartGros2, pageGrosCoachings, pageEleveDemarrage, phraseCoaching, dateLongue };
