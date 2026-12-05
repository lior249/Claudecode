'use strict';

// Formulaire maison « façon Tally » : une question par écran, grande typographie, réponse soulignée,
// « OK » ou Entrée pour avancer, barre de progression, flèches ▲▼ pour revenir.
const { echapper, gabarit, blocVideo } = require('./pages');

const STYLE_FORMULAIRE = `<style>
  main { max-width:680px; padding-top:16px; }
  .entete { padding:0 0 4px; } .entete .logo { font-size:18px; }
  .tf-progres { position:fixed; top:0; left:0; right:0; height:4px; background:#141414; z-index:5; }
  .tf-progres i { display:block; height:100%; width:0; background:#c8f23a; transition:width .35s ease; }
  .tf-ecran { min-height:calc(100vh - 150px); min-height:calc(100dvh - 150px); display:flex; flex-direction:column; justify-content:center; padding:24px 0 72px; animation:tf-entree .35s ease; }
  @keyframes tf-entree { from { opacity:0; transform:translateY(18px); } to { opacity:1; transform:none; } }
  .tf-num { color:var(--doux); font:600 14px var(--police); margin:0 0 8px; display:flex; align-items:center; gap:6px; }
  .tf-q { font-size:clamp(22px, 5.2vw, 30px); line-height:1.25; font-weight:700; letter-spacing:-0.02em; margin:0 0 8px; }
  .tf-q .etoile { color:var(--doux); font-weight:500; }
  .tf-aide { color:var(--doux); font-size:16px; margin:0 0 26px; }
  .tf-champ { width:100%; background:transparent; border:0; border-bottom:2px solid #3a3a3a; border-radius:0; padding:8px 0 10px;
    color:#fff; font:500 clamp(19px, 4.6vw, 24px) var(--police); outline:none; transition:border-color .2s; }
  .tf-champ:focus { border-bottom-color:#c8f23a; }
  .tf-champ:focus-visible { outline:none; }
  .tf-champ::placeholder { color:#4a4a4a; }
  textarea.tf-champ { resize:none; min-height:48px; }
  .tf-options { display:flex; flex-direction:column; gap:10px; max-width:420px; }
  .tf-option { display:flex; align-items:center; gap:12px; padding:12px 14px; border:1px solid #3a3a3a; border-radius:12px; background:#0d0d0d;
    color:#fff; font:500 17px var(--police); cursor:pointer; text-align:left; }
  .tf-option b { display:grid; place-items:center; width:26px; height:26px; border:1px solid #555; border-radius:6px; font-size:12px; flex:none; }
  .tf-option.choisi { border-color:#c8f23a; background:#151a05; } .tf-option.choisi b { background:#c8f23a; color:#0d1200; border-color:#c8f23a; }
  .tf-fichier { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px; min-height:150px; border:1.5px dashed #444;
    border-radius:16px; color:var(--doux); cursor:pointer; text-align:center; padding:18px; }
  .tf-fichier b { color:#fff; font-size:17px; }
  .tf-fichier.rempli { border-style:solid; border-color:#c8f23a; }
  .tf-groupe { display:flex; flex-direction:column; gap:22px; max-width:520px; }
  .tf-groupe label { display:block; color:var(--doux); font:600 14px var(--police); }
  .tf-groupe .tf-champ { font-size:clamp(18px, 4.4vw, 22px); }
  .tf-ou { color:var(--gris); font:600 13px var(--police); text-transform:uppercase; letter-spacing:.08em; margin:18px 0; text-align:center; max-width:520px; }
  .tf-real { max-width:520px; }
  .tf-real .tf-fichier { min-height:110px; }
  .tf-test { margin:26px 0 0; padding:16px; border:1px solid #2a2a2a; border-radius:16px; background:#0b0b0b; max-width:520px; }
  .tf-test p { margin:0 0 12px; color:var(--doux); font-size:15px; } .tf-test p b { color:#fff; }
  .tf-yt { display:inline-flex; align-items:center; gap:10px; margin:0 0 4px; padding:11px 16px; border-radius:10px; background:#fff; color:#000 !important;
    font:700 15px var(--police); text-decoration:none; }
  .tf-yt svg { width:22px; height:16px; flex:none; }
  .tf-video { max-width:560px; margin:0 0 22px; } .tf-video .video { margin:0; }
  .tf-sous { margin:2px 0 10px; } .tf-sous-aide { color:var(--doux); font-size:14px; line-height:1.5; margin:-2px 0 12px; padding:12px 14px; border:1px solid #2a2a2a; border-radius:12px; background:#0d0d0d; }
  .tf-mini { display:flex; flex-wrap:wrap; gap:8px; }
  .tf-mini .tf-option { padding:9px 14px; font-size:16px; }
  .tf-garde { color:var(--gris); font-size:13px; margin:10px 0 0; }
  .tf-rejoindre { margin:-12px 0 22px; padding:12px 14px; border:1px solid #2a2a2a; border-radius:12px; background:#0d0d0d; max-width:460px; }
  .tf-rejoindre p { margin:0 0 10px; color:var(--doux); font-size:14px; }
  .tf-rejoindre.alerte-discord { border-color:#5865F2; background:#11132a; } .tf-rejoindre.alerte-discord p { color:#fff; }
  .tf-bouton-discord { display:inline-flex; align-items:center; gap:8px; padding:10px 16px; border-radius:10px; background:#5865F2; color:#fff;
    font:700 15px var(--police); text-decoration:none; }
  .tf-tuto { margin:0 0 22px; }
  .tf-tuto summary { display:inline-block; cursor:pointer; color:#fff; font:600 15px var(--police); text-decoration:underline; text-underline-offset:3px; list-style:none; }
  .tf-tuto summary::-webkit-details-marker { display:none; }
  .tf-tuto-images { display:flex; flex-direction:column; gap:18px; padding:14px 0 4px; max-width:420px; }
  .tf-tuto figure { margin:0; }
  .tf-tuto img { display:block; width:100%; height:auto; border-radius:12px; border:1px solid #2a2a2a; background:#111; }
  .tf-tuto figcaption { color:var(--doux); font-size:14px; margin-top:8px; line-height:1.4; }
  .tf-tuto figcaption::first-letter { color:#fff; font-weight:700; }
  .tf-erreur { color:var(--erreur); font-size:15px; min-height:22px; margin:12px 0 0; }
  .tf-actions { display:flex; align-items:center; gap:14px; margin-top:18px; }
  .tf-ok { display:inline-flex; align-items:center; gap:8px; padding:11px 20px; border:0; border-radius:10px; background:#c8f23a; color:#0d1200;
    font:700 16px var(--police); cursor:pointer; }
  .tf-ok:disabled { opacity:.5; cursor:default; }
  .tf-indice { color:var(--gris); font-size:13px; } .tf-indice b { color:var(--doux); }
  .tf-nav { position:fixed; right:16px; bottom:16px; display:flex; gap:2px; z-index:5; }
  .tf-nav button { width:38px; height:34px; border:0; background:#fff; color:#000; font-size:14px; cursor:pointer; }
  .tf-nav button:first-child { border-radius:8px 0 0 8px; } .tf-nav button:last-child { border-radius:0 8px 8px 0; }
  .tf-nav button:disabled { opacity:.35; cursor:default; }
  .tf-barre { height:8px; border-radius:8px; background:#1a1a1a; overflow:hidden; margin:18px 0 6px; } .tf-barre i { display:block; height:100%; width:0; background:#c8f23a; }
  .tf-fin .icone-ronde { margin:0 0 18px; }
  .tf-hors .tf-manques { margin:0 0 18px; padding:14px 16px 14px 34px; border:1px solid #4a1c1c; border-radius:14px; background:#140909; color:#fff; line-height:1.6; max-width:520px; }
  .tf-hors .tf-manques li::marker { color:var(--erreur); }
  .tf-hors .tf-choix { display:grid; gap:10px; max-width:520px; margin:4px 0 0; }
  .tf-hors .tf-carte { display:block; padding:14px 16px; border:1px solid #2a2a2a; border-radius:14px; background:#0d0d0d; color:#fff; text-decoration:none; }
  .tf-hors .tf-carte b { display:block; font-size:16px; margin:0 0 4px; } .tf-hors .tf-carte span { color:var(--doux); font-size:14px; line-height:1.45; }
  .tf-hors .tf-carte.vedette { border-color:#3d4a14; background:#11150a; } .tf-hors .tf-carte.vedette b { color:#c8f23a; }
  .tf-hors .tf-lien { background:none; border:0; color:var(--doux); font:500 14px var(--police); text-decoration:underline; cursor:pointer; padding:0; margin:18px 0 0; }
  @media (hover: none) { .tf-indice { display:none; } }
</style>`;

// questions : liste filtrée (côté serveur) ; mode : 'candidature' | 'confirmation'.
// memoire : clé de sauvegarde des réponses sur l'appareil (il peut partir faire le test et revenir).
// apres : page ouverte une fois tout envoyé (sinon l'écran de fin).
// horsCriteres : écran affiché si la préqualification échoue (matériel) ; {manques} y est remplacé par la liste.
function pageFormulaire(config, { titre, mode, questions, intro, fin, videoMaxMo, memoire = null, apres = null, test = null, horsCriteres = '' }) {
  const donnees = {
    mode, videoMaxMo, lienDiscord: config.lienDiscord || '', memoire, apres,
    test: test ? { lien: test } : null,
    urlEnvoi: mode === 'candidature' ? '/api/candidature/formulaire' : '/api/candidature/confirmation',
    urlFichier: mode === 'candidature' ? '/api/candidature/realisation' : '/api/candidature/video',
    questions: questions.map((q) => ({
      id: q.id, type: q.type, question: q.question, video: q.video ? blocVideo(config[q.video], q.question) : '', aide: q.aide || '', obligatoire: Boolean(q.obligatoire), options: q.options || [],
      images: q.images || [], lienImages: q.lienImages || 'Voir l\'aide en images', si: q.si || null,
      champs: (q.champs || []).map((c) => ({ id: c.id, type: c.type, label: c.label, obligatoire: Boolean(c.obligatoire), exemple: c.exemple || '',
        options: c.options || [], aide: c.aide || '', si: c.si || null, exige: c.exige || null, elimine: c.elimine || [], raison: c.raison || '' })),
    })),
  };
  const script = `
  (function () {
    var D = ${JSON.stringify(donnees).replace(/</g, '\\u003c')};
    var Q = D.questions, rep = {}, fichier = null, i = ${intro ? -1 : 0}, envoi = false;
    var zone = document.getElementById('tf'), barre = document.querySelector('.tf-progres i');
    var haut = document.getElementById('tf-haut'), bas = document.getElementById('tf-bas');
    var INTRO = document.getElementById('tf-intro'), FIN = document.getElementById('tf-fin'), HORS = document.getElementById('tf-hors');
    // Préqualification : ce qui manque sur cet écran (cases exigées, réponses éliminatoires).
    function manques(q) {
      return (q.champs || []).filter(posee).filter(function (c) {
        var v = String(rep[c.id] || '');
        if (c.exige) return v.split(', ').indexOf(c.exige) < 0;
        return c.elimine.indexOf(v) >= 0;
      }).map(function (c) { return c.raison; });
    }
    function horsCriteres(liste) {
      barre.style.width = '100%'; haut.disabled = false; bas.disabled = true; zone.innerHTML = '';
      zone.appendChild(HORS.content.cloneNode(true));
      var ul = zone.querySelector('[data-manques]');
      if (ul) liste.forEach(function (t) { ul.appendChild(el('li', '', t)); });
      var ret = zone.querySelector('[data-modifier]'); if (ret) ret.onclick = function () { afficher(); };
    }
    function el(t, c, txt) { var e = document.createElement(t); if (c) e.className = c; if (txt !== undefined) e.textContent = txt; return e; }
    // Réponses gardées sur l'appareil : il peut fermer la page (faire le test de montage) et reprendre où il en était.
    function garder() { if (!D.memoire) return; try { localStorage.setItem(D.memoire, JSON.stringify({ rep: rep, i: i })); } catch (e) {} }
    function oublier() { if (!D.memoire) return; try { localStorage.removeItem(D.memoire); } catch (e) {} }
    if (D.memoire) { try { var m = JSON.parse(localStorage.getItem(D.memoire) || 'null'); if (m && m.rep) { rep = m.rep; i = Math.min(Math.max(-1, m.i), Q.length - 1); } } catch (e) {} }
    // Une question n'est posée que si les réponses précédentes l'appellent (branches).
    function posee(q) { if (!q.si) return true; return Object.keys(q.si).every(function (k) { var v = String(rep[k] || ''); return q.si[k].indexOf(v) >= 0 || v.split(', ').some(function (x) { return q.si[k].indexOf(x) >= 0; }); }); }
    function apres(k) { for (var j = k + 1; j < Q.length; j++) if (posee(Q[j])) return j; return -1; }
    function avant(k) { for (var j = k - 1; j >= 0; j--) if (posee(Q[j])) return j; return -1; }
    function visibles() { return Q.filter(posee).length; }
    function rang() { var n = 0; for (var j = 0; j <= i; j++) if (posee(Q[j])) n++; return n; }
    function progres() { barre.style.width = (i < 0 ? 0 : (rang() - 1) / visibles() * 100) + '%'; haut.disabled = i <= 0 || avant(i) < 0 || envoi; bas.disabled = i < 0 || envoi; }
    function champTexte(type, id, exemple) {
      var c = type === 'texte_long' ? el('textarea', 'tf-champ') : el('input', 'tf-champ');
      if (type === 'email') c.type = 'email';
      if (type === 'nombre') c.inputMode = 'numeric';
      if (type === 'tel') { c.type = 'tel'; c.inputMode = 'tel'; c.autocomplete = 'tel'; }
      if (type === 'discord' || type === 'realisation') { c.autocapitalize = 'none'; c.autocomplete = 'off'; c.spellcheck = false; }
      if (type === 'realisation') c.inputMode = 'url';
      c.placeholder = exemple || (type === 'realisation' ? 'https://…' : 'Écris ta réponse ici…');
      c.value = rep[id] || '';
      c.oninput = function () { rep[id] = c.value; garder(); if (c.tagName === 'TEXTAREA') { c.style.height = 'auto'; c.style.height = c.scrollHeight + 'px'; } };
      return c;
    }
    function boiteFichier(accept, texteVide) {
      var lab = el('label', 'tf-fichier' + (fichier ? ' rempli' : ''));
      var input = el('input'); input.type = 'file'; input.accept = accept; input.hidden = true;
      lab.appendChild(input);
      lab.appendChild(el('b', '', fichier ? fichier.name : texteVide));
      lab.appendChild(el('span', '', fichier ? Math.max(1, Math.round(fichier.size / 1048576)) + ' Mo' : 'MP4, MOV ou WEBM · ' + D.videoMaxMo + ' Mo maximum'));
      input.onchange = function () {
        var f = input.files[0]; if (!f) return;
        if (f.size > D.videoMaxMo * 1048576) { fichier = null; afficher('Vidéo trop lourde : ' + Math.round(f.size / 1048576) + ' Mo (maximum ' + D.videoMaxMo + ' Mo). Envoie plutôt un lien.'); return; }
        fichier = f; afficher();
      };
      return lab;
    }

    function afficher(erreur) {
      zone.innerHTML = ''; progres(); garder();
      if (i < 0) { zone.appendChild(INTRO.content.cloneNode(true)); var go = zone.querySelector('[data-commencer]'); if (go) go.onclick = function () { i = 0; afficher(); }; return; }
      var q = Q[i], e = el('section', 'tf-ecran');
      var n = el('p', 'tf-num'); n.textContent = rang() + ' → '; e.appendChild(n);
      var h = el('h1', 'tf-q', q.question); if (q.obligatoire) { var s = el('span', 'etoile', ' *'); h.appendChild(s); } e.appendChild(h);
      if (q.aide) e.appendChild(el('p', 'tf-aide', q.aide));
      if (q.video) { var vid = el('div', 'tf-video'); vid.innerHTML = q.video; e.appendChild(vid); }
      // Question Discord : bouton pour rejoindre le serveur avant de continuer (sinon Floh ne peut pas écrire).
      if (q.type === 'discord' && D.lienDiscord) {
        var rej = el('div', 'tf-rejoindre' + (erreur ? ' alerte-discord' : ''));
        rej.appendChild(el('p', '', 'Pas encore sur le serveur Overmaxx ? Rejoins-le d\\'abord, puis reviens ici.'));
        var lien = el('a', 'tf-bouton-discord', 'Rejoindre le serveur Discord'); lien.href = D.lienDiscord; lien.target = '_blank'; lien.rel = 'noopener';
        rej.appendChild(lien); e.appendChild(rej);
      }
      if (q.images.length) {
        var tuto = el('details', 'tf-tuto'); if (erreur) tuto.open = true;
        tuto.appendChild(el('summary', '', q.lienImages));
        var defile = el('div', 'tf-tuto-images');
        q.images.forEach(function (im) {
          var fig = el('figure'); var img = el('img'); img.src = im.src; img.alt = im.legende; img.loading = 'lazy';
          fig.appendChild(img); fig.appendChild(el('figcaption', '', im.legende)); defile.appendChild(fig);
        });
        tuto.appendChild(defile); e.appendChild(tuto);
      }
      var champ = null;
      if (q.type === 'choix') {
        var box = el('div', 'tf-options');
        q.options.forEach(function (o, k) {
          var b = el('button', 'tf-option' + (rep[q.id] === o ? ' choisi' : '')); b.type = 'button';
          b.appendChild(el('b', '', String.fromCharCode(65 + k))); b.appendChild(document.createTextNode(o));
          b.onclick = function () { rep[q.id] = o; afficher(); setTimeout(suivant, 350); };
          box.appendChild(b);
        });
        e.appendChild(box);
      } else if (q.type === 'groupe') {
        var g = el('div', 'tf-groupe');
        q.champs.forEach(function (c, k) {
          if (!posee(c)) return;
          // Cases à cocher ou choix Oui / Non dans le groupe : petits boutons, l'écran reste affiché.
          if (c.type === 'cases' || c.type === 'choix') {
            var bloc = el('div'); bloc.appendChild(el('label', 'tf-sous', c.label + (c.obligatoire ? ' *' : '')));
            if (c.aide) bloc.appendChild(el('p', 'tf-sous-aide', c.aide));
            var mini = el('div', 'tf-mini');
            var cochees = String(rep[c.id] || '').split(', ').filter(Boolean);
            c.options.forEach(function (o, n) {
              var on = c.type === 'cases' ? cochees.indexOf(o) >= 0 : rep[c.id] === o;
              var b = el('button', 'tf-option' + (on ? ' choisi' : '')); b.type = 'button';
              b.setAttribute(c.type === 'cases' ? 'aria-pressed' : 'aria-checked', on ? 'true' : 'false');
              b.appendChild(el('b', '', c.type === 'cases' ? (on ? '✓' : '') : String.fromCharCode(65 + n))); b.appendChild(document.createTextNode(o));
              b.onclick = function () {
                if (c.type === 'cases') {
                  var x = cochees.indexOf(o); if (x >= 0) cochees.splice(x, 1); else cochees.push(o);
                  rep[c.id] = c.options.filter(function (p) { return cochees.indexOf(p) >= 0; }).join(', ');
                } else rep[c.id] = o;
                var y = window.scrollY; afficher(); window.scrollTo(0, y);
              };
              mini.appendChild(b);
            });
            bloc.appendChild(mini); g.appendChild(bloc); return;
          }
          var l = el('label'); l.appendChild(el('span', '', c.label + (c.obligatoire ? ' *' : '')));
          var inp = champTexte(c.type, c.id, c.exemple); l.appendChild(inp); g.appendChild(l);
          if (k === 0) champ = inp;
        });
        e.appendChild(g);
      } else if (q.type === 'realisation') {
        var r = el('div', 'tf-real');
        champ = champTexte('realisation', q.id); r.appendChild(champ);
        r.appendChild(el('p', 'tf-ou', 'ou'));
        r.appendChild(boiteFichier('video/*', 'Envoyer le fichier'));
        e.appendChild(r);
        if (D.test) {
          var t = el('div', 'tf-test');
          var p = el('p'); p.innerHTML = '<b>Tu n\\'as rien fait récemment ?</b> Voici un test : regarde la vidéo sur YouTube, fais le montage demandé, puis reviens ici l\\'envoyer.';
          t.appendChild(p);
          // Un lien vers YouTube (pas de lecteur intégré) : la vidéo s'ouvre sur YouTube.
          var a = el('a', 'tf-yt'); a.href = D.test.lien; a.target = '_blank'; a.rel = 'noopener';
          a.innerHTML = '<svg viewBox="0 0 28 20" aria-hidden="true"><rect width="28" height="20" rx="5" fill="#ff0033"/><path d="M11 5.5v9l8-4.5z" fill="#fff"/></svg>Voir le test sur YouTube';
          t.appendChild(a);
          t.appendChild(el('p', 'tf-garde', 'Tes réponses sont gardées sur cet appareil : tu peux fermer cette page et revenir finir plus tard.'));
          e.appendChild(t);
        }
      } else if (q.type === 'video') {
        e.appendChild(boiteFichier('video/*', 'Choisir une vidéo'));
      } else {
        champ = champTexte(q.type, q.id);
        e.appendChild(champ);
      }
      e.appendChild(el('p', 'tf-erreur', erreur || ''));
      if (erreur && q.type === 'discord' && D.lienDiscord) {
        var rej2 = el('a', 'tf-bouton-discord', 'Rejoindre le serveur Discord'); rej2.href = D.lienDiscord; rej2.target = '_blank'; rej2.rel = 'noopener';
        e.appendChild(rej2);
      }
      var act = el('div', 'tf-actions');
      var ok = el('button', 'tf-ok', apres(i) < 0 ? 'Envoyer' : 'OK ✓'); ok.type = 'button'; ok.onclick = suivant; act.appendChild(ok);
      var ind = el('span', 'tf-indice'); ind.innerHTML = 'appuie sur <b>Entrée ↵</b>'; act.appendChild(ind);
      e.appendChild(act);
      zone.appendChild(e);
      if (champ && q.type !== 'realisation') setTimeout(function () { champ.focus(); }, 50);
    }

    var TEL = /^\\+?[0-9][0-9 .-]{6,20}$/;
    function erreurDe(q) {
      var vide = function (v) { return !v || !String(v).trim(); };
      if (q.type === 'video') return q.obligatoire && !fichier ? 'Choisis ta vidéo pour continuer.' : '';
      if (q.type === 'realisation') {
        if (!vide(rep[q.id]) && !/^https?:\\/\\/\\S+\\.\\S+$/i.test(String(rep[q.id]).trim())) return 'Ce lien n\\'est pas valide : copie l\\'adresse complète (https://…).';
        return q.obligatoire && vide(rep[q.id]) && !fichier ? 'Colle un lien ou envoie ton fichier.' : '';
      }
      if (q.type === 'groupe') {
        for (var k = 0; k < q.champs.length; k++) {
          var c = q.champs[k], v = rep[c.id];
          if (!posee(c)) continue;
          if (c.obligatoire && vide(v)) return (c.type === 'choix' ? 'Réponds à : ' + c.label : c.label + ' : ce champ est obligatoire.');
          if (c.type === 'tel' && !vide(v) && (!TEL.test(String(v).trim()) || String(v).replace(/\\D/g, '').length < 8)) return 'Numéro WhatsApp : écris-le avec l\\'indicatif du pays (ex. +221…).';
          if (c.type === 'nombre' && !vide(v) && !isFinite(Number(String(v).replace(',', '.')))) return c.label + ' : entre un nombre.';
        }
        return '';
      }
      return q.obligatoire && vide(rep[q.id]) ? 'Cette question est obligatoire.' : '';
    }
    function suivant() {
      if (envoi || i < 0) return;
      var err = erreurDe(Q[i]); if (err) { afficher(err); return; }
      var m = HORS && Q[i].type === 'groupe' ? manques(Q[i]) : [];
      if (m.length) { garder(); horsCriteres(m); return; }
      var j = apres(i);
      if (j >= 0) { i = j; afficher(); } else envoyer();
    }

    function attente(texte, avecBarre) {
      zone.innerHTML = '';
      var e = el('section', 'tf-ecran');
      e.appendChild(el('h1', 'tf-q', texte));
      if (avecBarre) { var b = el('div', 'tf-barre'); b.appendChild(el('i')); e.appendChild(b); e.appendChild(el('p', 'tf-aide', 'Garde cette page ouverte.')); }
      zone.appendChild(e);
      return e.querySelector('.tf-barre i');
    }
    function terminer() {
      envoi = false; oublier();
      if (D.apres) { location.href = D.apres; return; }
      barre.style.width = '100%'; haut.disabled = bas.disabled = true; zone.innerHTML = ''; zone.appendChild(FIN.content.cloneNode(true));
    }
    function echec(d) {
      envoi = false;
      if (d && d.champ) { var k = Q.findIndex(function (q) { return q.id === d.champ || (q.champs || []).some(function (c) { return c.id === d.champ; }); }); if (k >= 0) { i = k; afficher(d.erreur); return; } }
      afficher((d && d.erreur) || 'L\\'envoi a échoué. Vérifie ta connexion et réessaie.');
    }

    function envoyer() {
      envoi = true;
      var reponses = {};
      Q.forEach(function (q) {
        if (q.type === 'video' || !posee(q)) return;
        (q.type === 'groupe' ? q.champs.filter(posee) : [q]).forEach(function (c) { if (rep[c.id] !== undefined) reponses[c.id] = rep[c.id]; });
      });
      var avecFichier = Boolean(fichier) && Q.some(function (q) { return (q.type === 'realisation' || q.type === 'video') && posee(q); });
      attente('Envoi en cours…');
      fetch(D.urlEnvoi, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reponses: reponses, fichier: avecFichier }) })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (x) {
          if (!x.ok) return echec(x.d);
          if (!avecFichier) return terminer();
          var b = attente('Envoi de ta vidéo…', true);
          var pc = document.querySelector('.tf-ecran .tf-aide'); if (pc) pc.textContent = '0 % · garde cette page ouverte.';
          var xhr = new XMLHttpRequest(); xhr.open('POST', D.urlFichier);
          xhr.setRequestHeader('Content-Type', fichier.type || 'video/mp4');
          xhr.upload.onprogress = function (ev) {
            if (!ev.lengthComputable) return;
            var v = Math.round(ev.loaded / ev.total * 100); b.style.width = v + '%';
            if (pc) pc.textContent = (v < 100 ? v + ' %' : 'Finalisation…') + ' · garde cette page ouverte.';
          };
          // Le formulaire est déjà enregistré : si la vidéo échoue, on continue quand même (le coach a les réponses).
          xhr.onload = function () { var d = {}; try { d = JSON.parse(xhr.responseText); } catch (e) {} if (xhr.status === 200 || D.mode === 'candidature') terminer(); else echec(d.erreur ? d : { erreur: 'L\\'envoi a échoué (erreur ' + xhr.status + '). Réessaie.' }); };
          xhr.onerror = function () { if (D.mode === 'candidature') return terminer(); echec({ erreur: 'La connexion a été coupée pendant l\\'envoi. Vérifie ton réseau et réessaie.' }); };
          xhr.send(fichier);
        })
        .catch(function () { echec(); });
    }

    haut.onclick = function () { var j = avant(i); if (j >= 0) { i = j; afficher(); } };
    bas.onclick = function () { suivant(); };
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' || ev.shiftKey || i < 0 || envoi) return;
      if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
      ev.preventDefault(); suivant();
    });
    if (i >= 0 && !posee(Q[i])) i = 0;
    afficher();
  })();`;
  return gabarit(titre, `${STYLE_FORMULAIRE}
  <div class="tf-progres"><i></i></div>
  <div id="tf"></div>
  <template id="tf-intro"><section class="tf-ecran">${intro || ''}</section></template>
  <template id="tf-fin"><section class="tf-ecran tf-fin">${fin}</section></template>
  ${horsCriteres ? `<template id="tf-hors"><section class="tf-ecran tf-hors">${horsCriteres}</section></template>` : ''}
  <div class="tf-nav"><button id="tf-haut" type="button" aria-label="Question précédente">▲</button><button id="tf-bas" type="button" aria-label="Question suivante">▼</button></div>
  <noscript><p>Active JavaScript pour remplir le formulaire.</p></noscript>`, { script });
}

module.exports = { pageFormulaire: pageFormulaire, STYLE_FORMULAIRE };
