'use strict';

// Le chat avec le coach (NOUVEAU_SITE.md, partie 5) : un seul fil en bulles, qui réunit les messages du coach
// (ses remarques) et ceux de l'élève. « Vu » sous les messages de l'élève dès que le coach les a ouverts,
// et sous ceux du coach dès que l'élève a ouvert le chat.

const { ICONE, echapper } = require('./pages');
const { page, texteRiche } = require('./pages-parcours');
const { pageEspace } = require('./pages-espace');

const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const quand = (iso) => { const d = new Date(iso); return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}, ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} GMT`; };

// Le fil, du plus ancien au plus récent. vuParEleveLe : dernière ouverture du chat par l'élève.
function filDe({ remarques = [], envoyes = [], vuParEleveLe = null }) {
  return [
    ...remarques.map((r) => ({ de: 'coach', id: `r${r.id}`, titre: r.titre || null, texte: r.texte, images: r.images || [], le: r.modifie_le || r.cree_le,
      vu: Boolean(vuParEleveLe && vuParEleveLe >= (r.modifie_le || r.cree_le)), type: r.type })),
    ...envoyes.map((m) => ({ de: 'eleve', id: `m${m.id}`, titre: m.sujet || null, texte: m.texte, images: m.images || [], le: m.cree_le, vu: Boolean(m.lu_le) })),
  ].sort((a, b) => String(a.le).localeCompare(String(b.le)));
}

const STYLE = `<style>
  .chat { display:flex; flex-direction:column; gap:6px; padding:4px 0 16px; }
  .jour-chat { align-self:center; color:var(--gris); font-size:11.5px; margin:10px 0 4px; }
  .bulle { max-width:min(82%, 560px); padding:10px 13px; border-radius:18px; font-size:14.5px; line-height:1.45; overflow-wrap:anywhere; }
  .bulle .titre-b { display:block; font-weight:800; margin-bottom:3px; }
  .bulle img { display:block; max-width:100%; max-height:280px; border-radius:12px; margin-top:8px; }
  .bulle a { color:inherit; }
  .bulle.moi { align-self:flex-end; background:#c8f23a; color:#0d1200; border-bottom-right-radius:6px; }
  .bulle.lui { align-self:flex-start; background:#1d1d1d; color:#f2f2f2; border-bottom-left-radius:6px; }
  .meta-b { font-size:11px; color:var(--gris); margin:0 6px 6px; } .meta-b.moi { align-self:flex-end; } .meta-b.lui { align-self:flex-start; }
  .meta-b b { color:#c8f23a; font-weight:700; }
  .actions-chat { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin:0 0 12px; } .actions-chat .bouton { margin:0; }
  .presets { display:flex; flex-wrap:wrap; gap:8px; margin:0 0 12px; }
  .presets button { border:1px solid #3d4a14; background:#171c08; color:#e9f7a8; border-radius:999px; padding:8px 14px; font:700 13px var(--police); cursor:pointer; }
  .compose { position:sticky; bottom:96px; z-index:5; background:var(--surface); border:1px solid var(--bord); border-radius:22px; padding:10px; display:grid; gap:8px; }
  @media (min-width: 960px) { .compose { bottom:16px; } }
  .compose textarea { margin:0; min-height:52px; max-height:180px; border-radius:14px; resize:vertical; }
  .compose .ligne { display:flex; gap:8px; align-items:center; } .compose .ligne .bouton { margin:0; width:auto; flex:1; }
  .compose .joindre { display:grid; place-items:center; width:46px; height:46px; flex:none; border-radius:50%; border:1px solid var(--bord-fort); cursor:pointer; color:#fff; }
  .compose .joindre svg { width:20px; height:20px; } .compose .apercus img { max-height:70px; border-radius:8px; margin-right:6px; }
  .conv { display:flex; align-items:center; gap:12px; padding:12px 4px; border-top:1px solid var(--bord); color:#fff; text-decoration:none; }
  .conv .t { flex:1; min-width:0; } .conv small { display:block; color:var(--doux); font-size:12.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .conv .pastille { min-width:22px; height:22px; padding:0 6px; border-radius:11px; background:#ff3b30; color:#fff; font:800 12px/22px var(--police); text-align:center; }
</style>`;

function bulles(fil, cote) {
  let jour = '';
  return fil.map((x) => {
    const moi = x.de === cote;
    const j = String(x.le).slice(0, 10);
    const sep = j !== jour ? `<p class="jour-chat">${echapper(quand(x.le).split(',')[0])}</p>` : '';
    jour = j;
    const corps = x.de === 'coach' ? texteRiche(x.texte) : echapper(x.texte).replace(/\n/g, '<br>');
    return `${sep}<div class="bulle ${moi ? 'moi' : 'lui'}" id="${x.id}">${x.titre ? `<span class="titre-b">${echapper(x.titre)}</span>` : ''}${corps}
      ${x.images.map((n) => `<a href="/fichiers/images/${encodeURIComponent(n)}" target="_blank" rel="noopener"><img src="/fichiers/images/${encodeURIComponent(n)}" alt="" loading="lazy"></a>`).join('')}</div>
      <span class="meta-b ${moi ? 'moi' : 'lui'}">${echapper(quand(x.le).split(', ')[1])}${moi && x.vu ? ' · <b>Vu</b>' : ''}</span>`;
  }).join('');
}

function compose(action, { placeholder, joindre, cache = '' }) {
  return `<form class="compose" method="post" action="${action}">${cache}
    <textarea name="texte" required maxlength="4000" placeholder="${echapper(placeholder)}"></textarea>
    ${joindre ? `<div data-images="${joindre}"><div class="ligne"><label class="joindre" aria-label="Joindre des images">${ICONE.plus}<input type="file" accept="image/*" multiple hidden></label>
      <button class="bouton" type="submit">Envoyer</button></div><input type="hidden" name="images" value=""><div class="apercus"></div></div>`
    : '<div class="ligne"><button class="bouton" type="submit">Envoyer</button></div>'}
  </form>`;
}
const SCRIPT_BAS = '<script>(function () { var d = document.querySelector(".chat"); if (d && !location.hash) window.scrollTo(0, document.body.scrollHeight); })();</script>';

// Élève : son fil avec le coach.
function pageChatEleve(config, { espace, fil, presetDemarrage = false, message: m }) {
  return page('Coach', `${STYLE}
  <div class="titre-page"><div><p class="etiquette">Accompagnement</p><h1>Ton coach</h1></div></div>
  ${m ? `<p class="${m.erreur ? 'erreur-form' : 'message-ok'}">${echapper(m.texte)}</p>` : ''}
  <div class="actions-chat"><a class="bouton secondaire" href="#ecrire">Envoyer un message</a><a class="bouton secondaire" href="/aide">Demander de l'aide</a></div>
  ${presetDemarrage ? `<form class="presets" method="post" action="/parcours/demander"><input type="hidden" name="retour" value="chat">
    <input type="hidden" name="texte" value=""><button type="submit">Demander le coaching de démarrage</button></form>` : ''}
  <div class="chat">${fil.length ? bulles(fil, 'eleve') : '<p class="doux" style="text-align:center;margin:30px 0">Aucun message pour l\'instant. Écris à ton coach : il te répond ici.</p>'}</div>
  <div id="ecrire">${compose('/remarques/ecrire', { placeholder: 'Écris à ton coach…', joindre: '/api/parcours/image' })}</div>
  ${SCRIPT_BAS}`, espace, 'remarques');
}

// Coach : la liste des conversations.
function pageConversations(config, { espace, liste }) {
  return pageEspace('Chat', `${STYLE}
  <div class="titre-page"><div><p class="etiquette">Accompagnement</p><h1>Chat</h1></div></div>
  <div class="carte">${liste.length ? liste.map((c) => `<a class="conv" href="/admin/chat/${encodeURIComponent(c.id)}"><span class="t"><b>${echapper(c.nom)}</b>
    <small>${c.dernier ? `${c.dernier.de === 'coach' ? 'Toi : ' : ''}${echapper(String(c.dernier.titre || c.dernier.texte).slice(0, 90))}` : 'Aucun message'}</small></span>
    ${c.nonLus ? `<span class="pastille">${c.nonLus}</span>` : ''}</a>`).join('') : '<p class="doux" style="margin:0">Aucune conversation.</p>'}</div>`, espace, 'chat');
}

// Coach : le fil d'un élève, et sa réponse.
function pageChatCoach(config, { espace, id, nom, fil, message: m }) {
  return pageEspace(`Chat · ${nom}`, `${STYLE}
  <a class="retour" href="/admin/chat"><span aria-hidden="true">‹</span> Chat</a>
  <div class="titre-page"><div><p class="etiquette"><a href="/admin/membres/${encodeURIComponent(id)}" style="color:inherit">Sa fiche ›</a></p><h1>${echapper(nom)}</h1></div></div>
  ${m ? `<p class="${m.erreur ? 'erreur-form' : 'message-ok'}">${echapper(m.texte)}</p>` : ''}
  <div class="chat">${fil.length ? bulles(fil, 'coach') : '<p class="doux" style="text-align:center;margin:30px 0">Aucun message.</p>'}</div>
  ${compose(`/admin/chat/${encodeURIComponent(id)}`, { placeholder: `Répondre à ${nom}…`, joindre: '/admin/images' })}
  ${SCRIPT_BAS}`, espace, 'chat');
}

module.exports = { filDe, pageChatEleve, pageChatCoach, pageConversations };
