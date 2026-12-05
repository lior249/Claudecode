'use strict';
// Lire et écrire les chiffres des résultats : « 1,2M », « 12k », « 12 000 », « $50 »…

const ESPACES = /[\s  ]/g;

// Un nombre écrit par un membre → entier positif, ou null s'il est illisible.
function lireNombre(brut) {
  if (brut === undefined || brut === null) return null;
  let s = String(brut).toLowerCase().replace(/[$€]|usd|dollars?|euros?/g, '').replace(ESPACES, '');
  if (s === '') return null;
  let mult = 1;
  const suffixe = s.match(/^(.*?)(k|m|b)$/);
  if (suffixe) {
    mult = { k: 1e3, m: 1e6, b: 1e9 }[suffixe[2]];
    s = suffixe[1];
  }
  if (!/^\d[\d.,]*$/.test(s)) return null;
  let n;
  if (mult === 1 && /^\d{1,3}([.,]\d{3})+$/.test(s)) n = Number(s.replace(/[.,]/g, ''));
  else {
    if ((s.match(/[.,]/g) || []).length > 1) return null;
    n = Number(s.replace(',', '.'));
  }
  if (!Number.isFinite(n)) return null;
  n = Math.round(n * mult);
  return n >= 0 && n <= 1e12 ? n : null;
}

const UNITES = [
  ['dollars', /^(\$|€|usd|dollars?|euros?)$/i],
  ['vues', /^(vues?|views?|vus)$/i],
  ['abonnes', /^(abonn[ée]e?s?|abos?|followers?|subs?|abonnements?)$/i],
];
const NOMBRE = String.raw`(\d{1,3}(?:[   ]\d{3})+|\d+(?:[.,]\d+)?)\s*([kmb](?![a-zà-ÿ]))?`;
const MOTIF = new RegExp(String.raw`(\$|€)?\s*${NOMBRE}\s*(\$|€|usd|dollars?|euros?|vues?|views?|vus|abonn[ée]e?s?|abos?|followers?|subs?|abonnements?)?`, 'gi');

// Ce que Floh comprend d'une description, pour pré-remplir les champs (le membre corrige).
function extraire(texte) {
  const trouve = { vues: null, abonnes: null, dollars: null };
  for (const m of String(texte || '').matchAll(MOTIF)) {
    const unite = m[1] || m[4];
    if (!unite) continue;
    const champ = UNITES.find(([, re]) => re.test(unite.trim()));
    if (!champ) continue;
    const n = lireNombre(m[2] + (m[3] || ''));
    if (n === null) continue;
    const c = champ[0];
    if (trouve[c] === null || n > trouve[c]) trouve[c] = n;
  }
  return trouve;
}

function groupes(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function virgule(x) {
  return (Math.floor(x * 10) / 10).toFixed(1).replace(/\.0$/, '').replace('.', ',');
}

// 950 → « 950 », 4 100 → « 4,1K », 18 000 → « 18K », 3 200 000 → « 3,2M ».
function compact(n) {
  n = Number(n) || 0;
  if (n < 1000) return String(Math.round(n));
  if (n < 1e6) return (n < 1e4 ? virgule(n / 1e3) : String(Math.floor(n / 1e3))) + 'K';
  if (n < 1e9) return (n < 1e7 ? virgule(n / 1e6) : String(Math.floor(n / 1e6))) + 'M';
  return virgule(n / 1e9) + 'B';
}

const dollars = (n) => `${groupes(n)} $`;

// Pour les messages de wins : « 2,4 millions de vues », « 120 000 vues », « 1 200 abonnés », « 350 $ ».
function enMots(champ, n) {
  if (champ === 'dollars') return dollars(n);
  const nom = champ === 'vues' ? 'vues' : 'abonnés';
  if (n >= 1e6) {
    const m = virgule(n / 1e6);
    return `${m} million${n >= 2e6 ? 's' : ''} ${/^[aeiouy]/.test(nom) ? "d'" : 'de '}${nom}`;
  }
  return `${groupes(n)} ${nom}`;
}

module.exports = { lireNombre, extraire, compact, dollars, groupes, enMots };
