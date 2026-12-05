'use strict';

// La carte d'un trophée : une image carrée (1080 × 1080, PNG) avec le trophée, son nom (ex. « Vues Or ») et l'action
// réussie (ex. « 1 000 000 de vues en une vidéo »). Floh la poste dans le salon win du membre ; le site montre la même.
// Dessinée en SVG puis rendue en PNG (resvg), avec la police Inter fournie dans assets/polices.

const fs = require('fs');
const path = require('path');
const { PAR_CLE, METAUX } = require('./trophees');

const TAILLE = 1080;
const DOSSIER_IMAGES = path.join(__dirname, '..', 'public', 'trophees');
const DOSSIER_POLICES = path.join(__dirname, '..', 'assets', 'polices');
const echapper = (t) => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Coupe un texte en lignes d'au plus `max` caractères (sans couper les mots).
function lignes(texte, max) {
  const sortie = [];
  let ligne = '';
  for (const mot of String(texte).split(/\s+/).filter(Boolean)) {
    if (ligne && `${ligne} ${mot}`.length > max) { sortie.push(ligne); ligne = mot; } else ligne = ligne ? `${ligne} ${mot}` : mot;
  }
  if (ligne) sortie.push(ligne);
  return sortie;
}

// L'action réussie, avec une majuscule (« 1 000 000 de vues en une vidéo »).
const actionDe = (t) => { const a = String(t.but || t.label || ''); return a.charAt(0).toUpperCase() + a.slice(1); };

// Le trophée lui-même : son image (public/trophees), sinon une pièce dessinée aux couleurs du métal.
function dessinTrophee(t, cx, cy, r) {
  const fichier = t.image && path.join(DOSSIER_IMAGES, `${t.image}.png`);
  if (fichier && fs.existsSync(fichier)) {
    const b64 = fs.readFileSync(fichier).toString('base64');
    return `<image href="data:image/png;base64,${b64}" x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" preserveAspectRatio="xMidYMid meet"/>`;
  }
  const [m1, m2, m3] = METAUX[t.metal] || METAUX.or;
  const texte = String(t.court || '');
  const fsz = texte.length > 4 ? r * 0.42 : r * 0.55;
  const forme = t.forme === 'hexagone'
    ? `<polygon points="${[0, 60, 120, 180, 240, 300].map((a) => { const x = (a - 90) * Math.PI / 180; return `${cx + r * Math.cos(x)},${cy + r * Math.sin(x)}`; }).join(' ')}" fill="url(#metal)" stroke="${m1}" stroke-width="8"/>`
    : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#metal)" stroke="${m1}" stroke-width="8"/><circle cx="${cx}" cy="${cy}" r="${r * 0.78}" fill="none" stroke="${m3}" stroke-opacity=".55" stroke-width="6"/>`;
  return `<defs><linearGradient id="metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${m3}"/><stop offset=".45" stop-color="${m2}"/><stop offset="1" stop-color="${m1}"/></linearGradient></defs>
    ${forme}<text x="${cx}" y="${cy + fsz * 0.36}" text-anchor="middle" font-family="Inter" font-weight="800" font-size="${fsz}" fill="${m1}">${echapper(texte)}</text>`;
}

function svgCarte(t) {
  const [fonce, metal] = METAUX[t.metal] || METAUX.or;
  // Lignes équilibrées (pas un mot tout seul sur la dernière).
  const brut = actionDe(t);
  const n = lignes(brut, 32).length;
  let action = lignes(brut, 32);
  for (let max = Math.ceil(brut.length / n); max <= 32; max += 1) { const essai = lignes(brut, max); if (essai.length === n) { action = essai; break; } }
  const yTitre = 742;
  const yAction = yTitre + 78;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${TAILLE}" height="${TAILLE}" viewBox="0 0 ${TAILLE} ${TAILLE}">
  <defs>
    <!-- Un dégradé radial à la couleur du métal, qui part du bas et s'éteint vers le haut. -->
    <radialGradient id="bas" cx="540" cy="${TAILLE}" r="${TAILLE * 0.95}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${metal}" stop-opacity=".62"/><stop offset=".35" stop-color="${fonce}" stop-opacity=".38"/><stop offset=".75" stop-color="${fonce}" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${TAILLE}" height="${TAILLE}" fill="#080808"/>
  <rect width="${TAILLE}" height="${TAILLE}" fill="url(#bas)"/>
  <rect x="24" y="24" width="${TAILLE - 48}" height="${TAILLE - 48}" rx="56" fill="none" stroke="#c8f23a" stroke-opacity=".9" stroke-width="4"/>
  <text x="540" y="118" text-anchor="middle" font-family="Inter" font-weight="800" font-size="34" letter-spacing="9" fill="#c8f23a">TROPHÉE DÉBLOQUÉ</text>
  ${dessinTrophee(t, 540, 410, 235)}
  <text x="540" y="${yTitre}" text-anchor="middle" font-family="Inter" font-weight="800" font-size="92" letter-spacing="-2" fill="#ffffff">${echapper(t.titre)}</text>
  ${action.map((l, i) => `<text x="540" y="${yAction + i * 58}" text-anchor="middle" font-family="Inter" font-weight="500" font-size="48" fill="#cfcfcf">${echapper(l)}</text>`).join('')}
  <text x="540" y="1000" text-anchor="middle" font-family="Inter" font-weight="700" font-size="28" letter-spacing="4" fill="#6f6f6f">OVM · OVERMAXX.ONLINE</text>
</svg>`;
}

// Le PNG d'une carte (gardé en mémoire : il ne change pas). null si le trophée n'existe pas.
const cache = new Map();
function pngCarte(cle) {
  const t = PAR_CLE[cle];
  if (!t) return null;
  if (cache.has(cle)) return cache.get(cle);
  const { Resvg } = require('@resvg/resvg-js');
  const polices = fs.existsSync(DOSSIER_POLICES) ? fs.readdirSync(DOSSIER_POLICES).filter((f) => /\.(otf|ttf)$/i.test(f)).map((f) => path.join(DOSSIER_POLICES, f)) : [];
  const png = new Resvg(svgCarte(t), { font: { fontFiles: polices, loadSystemFonts: polices.length === 0, defaultFontFamily: 'Inter' }, fitTo: { mode: 'width', value: TAILLE } }).render().asPng();
  cache.set(cle, png);
  return png;
}

const lienCarte = (cle) => `/trophees/carte/${encodeURIComponent(cle)}.png`;

// Plusieurs trophées d'un coup : une seule image avec les cartes entières, côte à côte (2 ou 3 sur une ligne, 4 en 2 × 2).
// Discord recadre les galeries de 3 images ; une seule image garde chaque carte entière.
const COTE = 720;
const ESPACE = 24;
function pngPlanche(cles) {
  const liste = [...new Set(cles)].filter((c) => PAR_CLE[c]).slice(0, 4);
  if (!liste.length) return null;
  if (liste.length === 1) return pngCarte(liste[0]);
  const cle = liste.join(',');
  if (cache.has(cle)) return cache.get(cle);
  const colonnes = liste.length === 4 ? 2 : liste.length;
  const rangs = Math.ceil(liste.length / colonnes);
  const l = colonnes * COTE + (colonnes - 1) * ESPACE;
  const h = rangs * COTE + (rangs - 1) * ESPACE;
  const images = liste.map((c, i) => `<image href="data:image/png;base64,${pngCarte(c).toString('base64')}" x="${(i % colonnes) * (COTE + ESPACE)}" y="${Math.floor(i / colonnes) * (COTE + ESPACE)}" width="${COTE}" height="${COTE}"/>`).join('');
  const { Resvg } = require('@resvg/resvg-js');
  const png = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}" viewBox="0 0 ${l} ${h}">${images}</svg>`, { fitTo: { mode: 'width', value: l } }).render().asPng();
  cache.set(cle, png);
  return png;
}
const lienPlanche = (cles) => `/trophees/cartes.png?c=${encodeURIComponent(cles.join(','))}`;

module.exports = { svgCarte, pngCarte, pngPlanche, lienCarte, lienPlanche, actionDe };
