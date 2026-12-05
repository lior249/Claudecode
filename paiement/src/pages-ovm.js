'use strict';

// La DA OVM Online : fond noir, panneaux arrondis (28 px) légèrement vitrés, accent rose lumineux, icônes en trait.
// Pages publiques : le classement complet (sans connexion) et le profil public d'un membre.
const { echapper, gabarit } = require('./pages');
const { CLUBS } = require('./resultats-discord');

const STYLE_OVM = `<style>
  :root { --o-fond:#0a0a0a; --o-pan:#171717; --o-pan2:#1f1f1f; --o-trait:rgba(255,255,255,.07); --o-doux:#8d8d8d; --o-gris:#555;
    --o-rose:#ff2f97; --o-rose2:#ff8fd0; --o-r:28px; --o-police:Inter,-apple-system,"Helvetica Neue",Arial,sans-serif; }
  body { margin:0; min-height:100vh; background:radial-gradient(120% 50% at 50% -10%,#1b1b1b 0,#0a0a0a 60%) fixed, #0a0a0a; color:#f4f4f4; font:14px/1.45 var(--o-police); }
  main { max-width:560px; margin:0 auto; padding:20px 16px 130px; }
  svg { width:22px; height:22px; fill:none; stroke:currentColor; stroke-width:1.7; stroke-linecap:round; stroke-linejoin:round; }
  .o-haut { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:18px; }
  .o-haut .logo { font-size:20px; }
  .o-pan { background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.015)),var(--o-pan); border:1px solid var(--o-trait); border-radius:var(--o-r);
    padding:18px; margin-bottom:14px; box-shadow:inset 0 1px 0 rgba(255,255,255,.05),0 20px 50px -30px #000; }
  .o-etiq { font-size:11px; letter-spacing:.14em; text-transform:uppercase; color:var(--o-doux); font-weight:600; }
  .o-doux { color:var(--o-doux); }
  h1 { font-size:26px; letter-spacing:-.03em; margin:4px 0 2px; font-weight:700; }
  .o-pilule { display:inline-flex; align-items:center; gap:8px; padding:8px 14px; border-radius:999px; background:var(--o-pan); border:1px solid var(--o-trait); color:#ddd; font-weight:600; font-size:13px; text-decoration:none; }
  .o-bouton { display:flex; align-items:center; justify-content:center; gap:8px; width:100%; height:52px; border:0; border-radius:999px; color:#1a0010; font:700 15px var(--o-police); text-decoration:none; cursor:pointer;
    background:radial-gradient(120% 140% at 30% 20%,#ffb3dd 0,#ff5cb4 35%,#ff2f97 70%,#e0157f 100%); box-shadow:0 0 0 1px rgba(255,255,255,.25) inset,0 10px 30px -6px rgba(255,47,151,.65); }
  .o-total { text-align:center; padding:24px 18px; }
  .o-total b { display:block; font-size:42px; letter-spacing:-.04em; line-height:1.05; margin:6px 0 4px; background:linear-gradient(90deg,#fff,#ffc2e4); -webkit-background-clip:text; background-clip:text; color:transparent; }
  .o-club { display:flex; align-items:center; gap:8px; margin:18px 4px 8px; font-size:12px; letter-spacing:.12em; text-transform:uppercase; font-weight:700; color:var(--o-doux); }
  .o-club::after { content:""; flex:1; height:1px; background:var(--o-trait); }
  .o-rang { display:grid; grid-template-columns:28px 38px minmax(0,1fr) auto; align-items:center; gap:10px; padding:10px 14px 10px 10px; border-radius:22px;
    background:var(--o-pan); border:1px solid var(--o-trait); margin-bottom:6px; color:inherit; text-decoration:none; }
  .o-rang.moi { border-color:rgba(255,47,151,.55); box-shadow:0 0 18px -8px rgba(255,47,151,.9); }
  .o-rang .n { color:var(--o-doux); font-weight:700; font-size:13px; text-align:center; }
  .o-rang b { display:block; font-size:14.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .o-rang small { display:block; color:var(--o-doux); font-size:12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .o-rang .m { font-weight:700; font-size:15px; text-align:right; white-space:nowrap; }
  .o-av { display:grid; place-items:center; width:38px; height:38px; border-radius:50%; background:#2a2a2a; font-weight:700; font-size:14px; overflow:hidden; flex:none; }
  .o-av img { width:100%; height:100%; object-fit:cover; }
  .o-vide { text-align:center; color:var(--o-doux); padding:8px 10px 4px; }
  .niv-accompagnement { color:#79a6ff; } .niv-community { color:#ff6b6b; } .niv-gratuit { color:#cfcfcf; }
  .o-badge { display:inline-flex; align-items:center; gap:6px; padding:5px 11px; border-radius:999px; font-size:12px; font-weight:600; border:1px solid var(--o-trait); background:var(--o-pan2); }
  .o-chiffres { display:grid; grid-template-columns:repeat(2,1fr); gap:8px; margin-bottom:14px; }
  .o-chiffres div { background:var(--o-pan); border:1px solid var(--o-trait); border-radius:22px; padding:14px; }
  .o-chiffres b { display:block; font-size:22px; letter-spacing:-.02em; } .o-chiffres small { color:var(--o-doux); font-size:12px; }
  .o-nav { position:fixed; z-index:25; left:50%; transform:translateX(-50%); width:min(536px, calc(100% - 24px)); bottom:calc(12px + env(safe-area-inset-bottom)); display:grid; align-items:center; height:70px; padding:0 6px;
    border-radius:35px; background:rgba(28,28,28,.86); border:1px solid var(--o-trait); box-shadow:0 20px 40px -10px #000; backdrop-filter:blur(14px); -webkit-backdrop-filter:blur(14px); }
  .o-nav a { display:flex; flex-direction:column; align-items:center; gap:2px; color:#7c7c7c; text-decoration:none; font-size:10.5px; font-weight:600; }
  .o-nav a i { display:grid; place-items:center; width:40px; height:40px; border-radius:50%; }
  .o-nav a.actif { color:#fff; } .o-nav a.actif span { display:none; }
  .o-nav a.actif i { color:#22000f; background:radial-gradient(120% 140% at 30% 20%,#ffb3dd 0,#ff5cb4 35%,#ff2f97 75%); box-shadow:0 0 22px -2px rgba(255,47,151,.75); }
</style>`;

const ICONES = {
  profil: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c1-3.6 3.8-5.6 7-5.6s6 2 7 5.6"/></svg>',
  parcours: '<svg viewBox="0 0 24 24"><path d="M5 20V5.5M5 5.5h11l-2 3.5 2 3.5H5"/></svg>',
  coach: '<svg viewBox="0 0 24 24"><path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H10l-4.5 3.5v-3.5h0a2 2 0 0 1-1-1.7z"/><path d="M8.5 9.5h7M8.5 12.5h4"/></svg>',
  classement: '<svg viewBox="0 0 24 24"><path d="M4 8l3.5 3L12 5l4.5 6L20 8l-1.5 10h-13z"/></svg>',
  retour: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
};

// La barre du bas selon le membre : accompagnement (4 onglets), autre membre connecté (3), visiteur (aucune).
function navOvm(nav, actif) {
  if (!nav || !nav.length) return '';
  return `<nav class="o-nav" style="grid-template-columns:repeat(${nav.length},1fr)" aria-label="Navigation">${nav.map((n) => `<a href="${echapper(n.lien)}"${n.cle === actif ? ' class="actif" aria-current="page"' : ''}><i>${ICONES[n.cle] || ''}</i><span>${echapper(n.libelle)}</span></a>`).join('')}</nav>`;
}
function navPour(session, accompagnement) {
  if (!session) return [];
  return [{ cle: 'profil', libelle: 'Profil', lien: '/profil' }, { cle: 'parcours', libelle: 'Parcours', lien: '/parcours' },
    ...(accompagnement ? [{ cle: 'coach', libelle: 'Coach', lien: '/remarques' }] : []), { cle: 'classement', libelle: 'Classement', lien: '/classement' }];
}

function pageOvm(titre, contenu, { nav = [], actif } = {}) {
  return gabarit(titre, `${STYLE_OVM}<main>${contenu}</main>${navOvm(nav, actif)}`, { brut: true });
}

const logo = '<span class="logo" aria-label="Overmaxx">OVERMAXX<i></i><i></i><i></i></span>';
const dollars = (n) => `${(Number(n) || 0).toLocaleString('fr-FR').replace(/ | /g, ' ')} $`;
function court(n) {
  const v = Number(n) || 0;
  const f = (x, s) => `${(Math.floor(x * 10) / 10).toFixed(1).replace(/\.0$/, '').replace('.', ',')}${s}`;
  if (v < 1000) return String(Math.round(v));
  if (v < 1e6) return f(v / 1e3, 'K');
  if (v < 1e9) return f(v / 1e6, 'M');
  return f(v / 1e9, 'Md');
}
const avatar = (m) => `<span class="o-av">${m.avatar ? `<img src="${echapper(m.avatar)}" alt="">` : echapper((m.nom || '?').trim().charAt(0).toUpperCase())}</span>`;
const NOMS_NIVEAUX = { accompagnement: 'Accompagnement', community: 'Community', gratuit: 'Membre' };

function ligne(m, moi) {
  return `<a class="o-rang${m.id === moi ? ' moi' : ''}" href="/classement/${encodeURIComponent(m.id)}"><span class="n">${m.rang}</span>${avatar(m)}
    <span style="min-width:0"><b class="niv-${echapper(m.niveau)}">${echapper(m.nom)}</b><small>Record ${court(m.recordVues)} vues · ${court(m.recordAbonnes)} abos</small></span>
    <span class="m">${dollars(m.dollars)}</span></a>`;
}

// Le classement complet, public. Segmenté par club (le total gagné décide de l'ordre).
function pageClassementPublic({ liste, session = null, accompagnement = false }) {
  const total = liste.reduce((t, m) => t + m.dollars, 0);
  const vues = liste.reduce((t, m) => t + m.vues, 0);
  const moi = session && liste.find((m) => m.id === session.id);
  const groupes = [...CLUBS.map((c) => ({ titre: `${c.emoji} ${c.nom}`, membres: liste.filter((m) => m.club && m.club.code === c.code) })),
    { titre: '👥 Communauté', membres: liste.filter((m) => !m.club) }];
  const contenu = `
  <div class="o-haut"><a href="/" style="text-decoration:none">${logo}</a>${session ? (moi ? `<a class="o-pilule" href="#moi">Ta place : #${moi.rang}</a>` : '') : '<a class="o-pilule" href="/connexion?retour=%2Fclassement">Se connecter</a>'}</div>
  <div class="o-pan o-total"><div class="o-etiq">Généré dans OVM Space</div><b>${dollars(total)}</b>
    <div class="o-doux" style="font-size:13px">${liste.length} membre${liste.length > 1 ? 's' : ''} classé${liste.length > 1 ? 's' : ''} · ${court(vues)} vues</div></div>
  <p class="o-doux" style="font-size:13px;margin:0 4px 4px">Chaque résultat validé sur le Discord OVM Space compte : poste le tien dans #flex-resultats pour apparaître ici.</p>
  ${liste.length ? groupes.map((g) => `<div class="o-club">${g.titre}</div>${g.membres.length ? g.membres.map((m) => (moi && m.id === moi.id ? `<span id="moi"></span>` : '') + ligne(m, session && session.id)).join('') : '<div class="o-vide">—</div>'}`).join('')
    : '<div class="o-pan o-vide">Aucun résultat validé pour l\'instant.</div>'}`;
  return pageOvm('Classement OVM Space', contenu, { nav: navPour(session, accompagnement), actif: 'classement' });
}

// Le profil public d'un membre classé.
function pageProfilPublic({ m, resultats = [], session = null, accompagnement = false }) {
  const contenu = `
  <div class="o-haut"><a class="o-pilule" href="/classement">${ICONES.retour}Classement</a><span class="o-pilule">#${m.rang}</span></div>
  <div class="o-pan" style="display:flex;align-items:center;gap:14px">
    <span class="o-av" style="width:64px;height:64px;font-size:24px">${m.avatar ? `<img src="${echapper(m.avatar)}" alt="">` : echapper(m.nom.charAt(0).toUpperCase())}</span>
    <div style="min-width:0"><h1 class="niv-${echapper(m.niveau)}" style="margin:0">${echapper(m.nom)}</h1>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><span class="o-badge">${NOMS_NIVEAUX[m.niveau] || 'Membre'}</span>${m.club ? `<span class="o-badge">${m.club.emoji} ${m.club.nom}</span>` : ''}</div></div>
  </div>
  <div class="o-chiffres">
    <div><b>${dollars(m.dollars)}</b><small>Total gagné</small></div>
    <div><b>${court(m.vues)}</b><small>Vues au total</small></div>
    <div><b>${court(m.recordVues)}</b><small>Record de vues (1 vidéo)</small></div>
    <div><b>${court(m.recordAbonnes)}</b><small>Record d'abonnés (1 vidéo)</small></div>
  </div>
  <div class="o-pan"><div class="o-etiq">Régularité</div>
    <div style="font-size:18px;font-weight:650;margin-top:4px">🔥 ${m.regularite} jour${m.regularite > 1 ? 's' : ''} d'affilée</div>
    <div class="o-doux" style="font-size:13px">Record : ${m.recordRegularite} · ${m.nb} résultat${m.nb > 1 ? 's' : ''} validé${m.nb > 1 ? 's' : ''}</div></div>
  ${resultats.length ? `<div class="o-club">Derniers résultats</div>${resultats.slice(0, 10).map((r) => `<div class="o-pan" style="padding:14px 16px">
    <div style="display:flex;justify-content:space-between;gap:10px"><b>${r.dollars ? dollars(r.dollars) : `${court(r.vues)} vues`}</b><span class="o-doux" style="font-size:12px">${echapper(String(r.poste_le).slice(0, 10).split('-').reverse().join('/'))}</span></div>
    <div class="o-doux" style="font-size:13px">${court(r.vues)} vues · ${court(r.abonnes)} abonnés</div></div>`).join('')}` : ''}`;
  return pageOvm(`${m.nom} · Classement OVM Space`, contenu, { nav: navPour(session, accompagnement), actif: 'classement' });
}

module.exports = { STYLE_OVM, pageOvm, navPour, pageClassementPublic, pageProfilPublic, dollars, court };
