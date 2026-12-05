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

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const moisDe = (iso) => { const d = new Date(iso || Date.now()); return `${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const nomCourt = (m) => `<span class="niv-${echapper(m.niveau)}">${echapper(m.nom)}</span>${m.club ? ` <span class="o-cl" title="${echapper(m.club.nom)}">${m.club.emoji}</span>` : ''}`;
// Le montant en gros, la fin en couleur (comme « $341,700 »).
function grosMontant(n) {
  const t = dollars(n).replace(/ \$$/, '');
  const k = t.lastIndexOf(' ');
  return k > 0 ? `${t.slice(0, k + 1)}<em>${t.slice(k + 1)}</em><small> $</small>` : `${t}<small> $</small>`;
}
const COUPES = ['#f5c518', '#cfd6df', '#d0884a'];
const coupe = (c) => `<svg viewBox="0 0 24 24" style="color:${c};width:34px;height:34px;stroke-width:1.8"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" fill="${c}" fill-opacity=".9"/><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3"/></svg>`;

const STYLE_CLASSEMENT = `<style>
  .cl-hero { position:relative; padding:8px 4px 4px; }
  main { overflow-x:clip; }
  .cl-hero::before { content:""; position:absolute; inset:-60px -120px auto; height:340px; pointer-events:none;
    background:radial-gradient(closest-side at 70% 35%, rgba(255,47,151,.3), transparent), radial-gradient(closest-side at 15% 65%, rgba(255,143,208,.1), transparent); }
  .cl-badge { position:relative; display:inline-flex; align-items:center; gap:8px; padding:7px 16px; border-radius:999px; font:800 11px var(--o-police); letter-spacing:.2em; text-transform:uppercase;
    color:#2a1a00; background:linear-gradient(180deg,#ffe58a,#f5c518); box-shadow:0 6px 24px -6px rgba(245,197,24,.6); }
  .cl-record { position:relative; margin:14px 0 4px; font:900 clamp(46px,15vw,72px)/1 var(--o-police); letter-spacing:-.05em; }
  .cl-record em { font-style:normal; color:var(--o-rose); text-shadow:0 0 30px rgba(255,47,151,.45); }
  .cl-record small { font-size:.34em; font-weight:700; letter-spacing:-.01em; color:#cfcfcf; }
  .cl-qui { position:relative; color:#d6d6d6; font-size:15px; } .cl-qui b { color:#fff; }
  .cl-barres { position:relative; display:grid; gap:12px; margin:18px 0 6px; }
  .cl-barres div { display:grid; grid-template-columns:1fr auto; gap:6px 10px; font-size:13px; color:var(--o-doux); }
  .cl-barres b { color:#fff; }
  .cl-barres i { grid-column:1 / -1; height:10px; border-radius:9px; background:#232323; overflow:hidden; }
  .cl-barres i span { display:block; height:100%; border-radius:9px; background:linear-gradient(90deg,#ff2f97,#ff8fd0); box-shadow:0 0 16px rgba(255,47,151,.6); }
  .cl-barres div + div i span { background:#3a3a3a; box-shadow:none; }
  .cl-sep { margin:34px 0 14px; text-align:center; }
  .cl-etiq { display:inline-block; padding:9px 18px; border-radius:999px; border:1px solid rgba(255,47,151,.35); background:rgba(255,47,151,.06); color:var(--o-rose2);
    font:700 11px var(--o-police); letter-spacing:.2em; text-transform:uppercase; }
  .cl-titre { margin:18px 0 8px; text-align:center; font:900 clamp(30px,9vw,42px)/1.05 var(--o-police); letter-spacing:-.04em; }
  .cl-sous { text-align:center; color:var(--o-doux); font-size:15px; margin:0 0 18px; }
  .cl-stat { text-align:center; padding:20px 14px; margin-bottom:10px; }
  .cl-stat b { display:block; font:900 32px/1.1 var(--o-police); letter-spacing:-.03em; }
  .cl-stat span { display:block; margin-top:4px; font-size:11px; letter-spacing:.18em; text-transform:uppercase; color:var(--o-doux); font-weight:600; }
  .cl-podium { position:relative; margin:34px 0 0; padding:22px 22px 20px; border-color:rgba(255,47,151,.22); overflow:hidden; }
  .cl-podium::after { content:""; position:absolute; right:-60px; top:-60px; width:200px; height:200px; border-radius:50%; background:radial-gradient(circle, rgba(255,47,151,.22), transparent 70%); pointer-events:none; }
  .cl-podium.p1 { border-color:rgba(255,47,151,.5); box-shadow:0 0 40px -18px rgba(255,47,151,.9); }
  .cl-coupe { display:flex; justify-content:center; margin:26px 0 -18px; position:relative; z-index:1; }
  .cl-podium .pastille { display:inline-block; padding:5px 12px; border-radius:999px; background:var(--o-rose); color:#22000f; font:800 10.5px var(--o-police); letter-spacing:.18em; margin-bottom:12px; }
  .cl-podium .rg { color:var(--o-gris); font-weight:700; font-size:13px; }
  .cl-podium .nm { margin:4px 0 6px; font:800 13px var(--o-police); letter-spacing:.16em; text-transform:uppercase; }
  .cl-podium .mt { font:900 44px/1 var(--o-police); letter-spacing:-.04em; } .cl-podium .mt small { font-size:.4em; color:var(--o-doux); font-weight:700; letter-spacing:0; }
  .cl-podium .lb { margin:6px 0 10px; font-size:11px; letter-spacing:.18em; text-transform:uppercase; color:var(--o-doux); font-weight:600; }
  .cl-podium p { margin:0; color:#cfcfcf; font-size:14px; }
  .cl-l { display:grid; grid-template-columns:40px minmax(0,1fr) auto; align-items:center; gap:10px; padding:14px 16px; border-radius:18px; background:#0f0f0f;
    border:1px solid var(--o-trait); margin-bottom:8px; color:inherit; text-decoration:none; }
  .cl-l .rg { color:var(--o-gris); font-weight:700; font-size:13px; }
  .cl-l b { display:block; font-size:15px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .cl-l small { display:block; color:var(--o-doux); font-size:12.5px; margin-top:2px; }
  .cl-l .mt { font-weight:800; font-size:16px; white-space:nowrap; } .cl-l .mt small { display:inline; font-size:11px; }
  .cl-l.court { padding:11px 16px; border-radius:14px; } .cl-l.court b { font-size:14px; } .cl-l.court .mt { font-size:14.5px; }
  .cl-l.moi { border-color:rgba(255,47,151,.6); box-shadow:0 0 18px -8px rgba(255,47,151,.9); }
  .o-cl { font-size:12px; }
  .cl-trio { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin:18px 0 8px; }
  .cl-trio div { text-align:center; padding:16px 6px; border-radius:18px; background:#0f0f0f; border:1px solid var(--o-trait); }
  .cl-trio b { display:block; font:900 26px/1 var(--o-police); } .cl-trio span { display:block; margin-top:6px; font-size:9.5px; letter-spacing:.14em; text-transform:uppercase; color:var(--o-doux); font-weight:600; }
  .cl-note { text-align:center; color:var(--o-gris); font-size:13px; font-style:italic; margin:10px 8px; }
  .cl-rec { display:grid; grid-template-columns:40px minmax(0,1fr) auto; align-items:center; gap:10px; padding:16px; border-radius:20px; background:#0f0f0f; border:1px solid var(--o-trait); margin-bottom:8px; color:inherit; text-decoration:none; }
  .cl-rec .rg { color:var(--o-gris); font-weight:700; font-size:13px; } .cl-rec small { display:block; font-size:10.5px; letter-spacing:.16em; text-transform:uppercase; color:var(--o-doux); margin-top:3px; }
  .cl-rec .mt { font:900 20px var(--o-police); letter-spacing:-.02em; }
</style>`;

function ligneCompacte(m, moi, detail) {
  return `<a class="cl-l${detail ? '' : ' court'}${m.id === moi ? ' moi' : ''}" href="/classement/${encodeURIComponent(m.id)}"${m.id === moi ? ' id="moi"' : ''}><span class="rg">#${m.rang}</span>
    <span style="min-width:0"><b>${nomCourt(m)}</b>${detail ? `<small>Record ${court(m.recordVues)} vues · ${court(m.recordAbonnes)} abonnés en une vidéo</small>` : ''}</span>
    <span class="mt">${dollars(m.dollars).replace(/ \$$/, '')}<small class="o-doux"> $</small></span></a>`;
}

// Le classement complet, public (inspiré des grands leaderboards) : le record, les chiffres, le podium, tout le monde, les records.
function pageClassementPublic({ liste, session = null, accompagnement = false, maintenant = new Date() }) {
  const total = liste.reduce((t, m) => t + m.dollars, 0);
  const vues = liste.reduce((t, m) => t + m.vues, 0);
  const moiId = session && session.id;
  const moi = moiId && liste.find((m) => m.id === moiId);
  // Le record : le plus gros gain en une seule vidéo, puis les deux suivants (un par membre).
  const records = liste.filter((m) => m.recordDollars > 0).sort((a, b) => b.recordDollars - a.recordDollars).slice(0, 3);
  const r1 = records[0];
  const hero = r1 ? `
  <section class="cl-hero">
    <span class="cl-badge">🏆 Le record OVM Space</span>
    <div class="cl-record">${grosMontant(r1.recordDollars)}</div>
    <div class="cl-qui"><b>${echapper(r1.nom)}</b> · une seule vidéo${r1.recordDollarsVues ? ` · ${court(r1.recordDollarsVues)} vues` : ''} · ${moisDe(r1.recordDollarsLe)}</div>
    <div class="cl-barres">${records.map((m, i) => `<div><span>${i === 0 ? `${echapper(m.nom)}, ${moisDe(m.recordDollarsLe)}` : `${['', '2e', '3e'][i]} record · ${echapper(m.nom)}`}</span><b>${dollars(m.recordDollars)}</b>
      <i><span style="width:${Math.max(4, Math.round((m.recordDollars / r1.recordDollars) * 100))}%"></span></i></div>`).join('')}</div>
  </section>` : '';
  const top3 = liste.slice(0, 3);
  const nbClub = (code) => liste.filter((m) => m.club && ['10k', '5k', 'goat'].indexOf(m.club.code) <= ['10k', '5k', 'goat'].indexOf(code)).length;
  const meilleuresVideos = liste.filter((m) => m.recordVues > 0).sort((a, b) => b.recordVues - a.recordVues).slice(0, 5);
  const meilleursAbos = liste.filter((m) => m.recordAbonnes > 0).sort((a, b) => b.recordAbonnes - a.recordAbonnes).slice(0, 5);
  const contenu = `${STYLE_CLASSEMENT}
  <div class="o-haut"><a href="/" style="text-decoration:none">${logo}</a>${session ? (moi ? `<a class="o-pilule" href="#moi">Ta place : #${moi.rang}</a>` : '') : '<a class="o-pilule" href="/connexion?retour=%2Fclassement">Se connecter</a>'}</div>
  ${hero}
  <div class="cl-sep"><span class="cl-etiq">Tous les membres · mis à jour ${moisDe(maintenant)}</span></div>
  <h1 class="cl-titre">Le classement<br>OVM Space.</h1>
  <p class="cl-sous">Chaque résultat validé sur le Discord compte. Classé par argent gagné au total.</p>
  <div class="o-pan cl-stat"><b>${dollars(total)}</b><span>générés dans OVM Space</span></div>
  <div class="o-pan cl-stat"><b>${liste.length}</b><span>membre${liste.length > 1 ? 's' : ''} classé${liste.length > 1 ? 's' : ''}</span></div>
  <div class="o-pan cl-stat"><b>${court(vues)}</b><span>vues au total</span></div>
  ${top3.map((m, i) => `<div class="cl-coupe">${coupe(COUPES[i])}</div>
  <a class="o-pan cl-podium p${i + 1}" href="/classement/${encodeURIComponent(m.id)}" style="display:block;color:inherit;text-decoration:none"${m.id === moiId ? ' id="moi"' : ''}>
    ${i === 0 ? '<span class="pastille">N°1 OVM SPACE</span>' : ''}
    <div class="rg">#${m.rang}</div><div class="nm">${nomCourt(m)}</div>
    <div class="mt">${dollars(m.dollars).replace(/ \$$/, '')}<small> $</small></div><div class="lb">Total gagné</div>
    <p>Record : ${court(m.recordVues)} vues et ${court(m.recordAbonnes)} abonnés en une vidéo · ${m.nb} résultat${m.nb > 1 ? 's' : ''} validé${m.nb > 1 ? 's' : ''}.</p></a>`).join('')}
  ${liste.length > 3 ? `<div class="cl-sep" style="margin-top:40px"><span class="cl-etiq">Le classement</span></div><h2 class="cl-titre" style="font-size:28px;margin-top:10px">Tout le monde, classé.</h2>
  ${liste.slice(3).map((m) => ligneCompacte(m, moiId, m.rang <= 10)).join('')}` : ''}
  ${liste.length ? `<div class="cl-trio"><div><b>${nbClub('10k')}</b><span>💎 10K Club</span></div><div><b>${nbClub('5k')}</b><span>🔥 5K Club et +</span></div><div><b>${nbClub('goat')}</b><span>🐐 GOAT et +</span></div></div>
  <p class="cl-note">Poste ton résultat dans #flex-resultats : dès qu'il est validé, tu apparais ici.</p>` : '<div class="o-pan o-vide">Aucun résultat validé pour l\'instant.</div>'}
  ${meilleuresVideos.length ? `<div class="cl-sep" style="margin-top:40px"><span class="cl-etiq">Records</span></div><h2 class="cl-titre" style="font-size:28px;margin-top:10px">Les plus grosses vidéos.</h2>
  ${meilleuresVideos.map((m, i) => `<a class="cl-rec" href="/classement/${encodeURIComponent(m.id)}"><span class="rg">#${i + 1}</span><span><b>${nomCourt(m)}</b><small>En une vidéo</small></span><span class="mt">${court(m.recordVues)} vues</span></a>`).join('')}` : ''}
  ${meilleursAbos.length ? `<h2 class="cl-titre" style="font-size:28px;margin-top:34px">Les plus gros gains d'abonnés.</h2>
  ${meilleursAbos.map((m, i) => `<a class="cl-rec" href="/classement/${encodeURIComponent(m.id)}"><span class="rg">#${i + 1}</span><span><b>${nomCourt(m)}</b><small>En une vidéo</small></span><span class="mt">+${court(m.recordAbonnes)}</span></a>`).join('')}` : ''}`;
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
