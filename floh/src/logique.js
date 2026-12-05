'use strict';
// Règles de Floh, sans Discord : paliers, clubs, classement Overmaxx 30, messages de wins.
const { compact, dollars, enMots } = require('./nombres');

// Un gros win : au moins un de ces chiffres en une seule vidéo.
const PALIERS = { vues: 100000, abonnes: 500, dollars: 50 };

// Les clubs, du plus haut au plus bas, selon les dollars gagnés au total.
const CLUBS = [
  { code: '10k', nom: '10K club', emoji: '💎', min: 10000 },
  { code: '5k', nom: '5K club', emoji: '🔥', min: 5000 },
  { code: 'goat', nom: 'GOAT', emoji: '🐐', min: 1000 },
];
const COMMUNAUTE = { code: 'communaute', nom: 'Communauté', emoji: '👥', min: 0 };
const MAX_CLASSEMENT = 30;

// Les niveaux d'appartenance (rôle du membre), et leur couleur.
const NIVEAUX = {
  accompagnement: { nom: 'Accompagnement', ansi: 34, couleur: 0x4f9cf5, salon: 'salon_win_accompagnement', lien: 'lien_accompagnement', bouton: "Découvrir l'accompagnement" },
  community: { nom: 'Community', ansi: 31, couleur: 0xf0524f, salon: 'salon_win_community', lien: 'lien_community', bouton: 'Rejoindre la Community' },
  gratuit: { nom: 'Gratuit', ansi: 30, couleur: 0x9aa0a6, salon: 'salon_win_gratuit', lien: 'lien_community', bouton: 'Rejoindre la Community' },
};

function clubDe(total) {
  const c = CLUBS.find((x) => (Number(total) || 0) >= x.min);
  return c ? c.code : null;
}

const rangClub = (code) => (code ? CLUBS.length - CLUBS.findIndex((c) => c.code === code) : 0);

// Le chiffre mis en avant : celui qui dépasse le plus son palier. null si aucun palier n'est atteint.
function grosWin(r) {
  let meilleur = null;
  for (const champ of Object.keys(PALIERS)) {
    const ratio = (Number(r[champ]) || 0) / PALIERS[champ];
    if (ratio >= 1 && (!meilleur || ratio > meilleur.ratio)) meilleur = { champ, ratio };
  }
  return meilleur ? meilleur.champ : null;
}

// Pseudo affichable dans un bloc de code : sans emoji ni caractères spéciaux, 10 caractères au plus.
function nomCourt(pseudo) {
  const propre = String(pseudo || '')
    .replace(/\p{Extended_Pictographic}|\p{M}|[‍️`]/gu, '')
    .replace(/[^\p{L}\p{N} ._\-']/gu, '')
    .trim();
  return [...(propre || 'Membre')].slice(0, 10).join('');
}

// Range les membres en clubs : 30 au plus, les clubs se remplissent dans l'ordre.
function classement(membres) {
  const tries = [...membres]
    .sort((a, b) => b.total_dollars - a.total_dollars || b.record_vues - a.record_vues || b.record_abonnes - a.record_abonnes)
    .slice(0, MAX_CLASSEMENT);
  const sections = [];
  let rang = 0;
  for (const club of [...CLUBS, COMMUNAUTE]) {
    const lignes = tries.filter((m) => (clubDe(m.total_dollars) || 'communaute') === club.code).map((m) => ({ ...m, rang: ++rang }));
    // Un club vide affiche « — » tant que les 30 places ne sont pas prises ; sinon il disparaît.
    if (lignes.length || rang < MAX_CLASSEMENT) sections.push({ ...club, lignes });
  }
  return sections;
}

const ESC = '\u001b';
const couleur = (niveau, texte) => `${ESC}[0;${(NIVEAUX[niveau] || NIVEAUX.gratuit).ansi}m${texte}${ESC}[0m`;

function ligne(m) {
  return `${String(m.rang).padEnd(2)} ${couleur(m.niveau, nomCourt(m.pseudo).padEnd(10))} ${dollars(m.total_dollars).padStart(10)} ${compact(m.record_vues).padStart(5)} ${compact(m.record_abonnes).padStart(5)}`;
}

const ENTETE = `${ESC}[1;37m#  Membre        Total $  Vues  Abos${ESC}[0m`;

// La carte du salon #stats.
function carteClassement(membres, maintenant = Date.now()) {
  const blocs = classement(membres).map((s) => {
    const corps = s.lignes.length ? [ENTETE, ...s.lignes.map(ligne)].join('\n') : '—';
    return `**${s.emoji} ${s.nom}**\n\`\`\`ansi\n${corps}\n\`\`\``;
  });
  const legende = `🔵 Accompagnement · 🔴 Community · ⚪ Gratuit\nTotal $ : l'argent gagné au total · Vues et Abos : record en une seule vidéo`;
  return {
    title: '🏆 OVERMAXX 30 🏆',
    color: 0xf0b232,
    description: `${blocs.join('\n')}\n${legende}\n\nMis à jour <t:${Math.floor(maintenant / 1000)}:R>`,
  };
}

// 5 messages par niveau, tirés au hasard. {membre} et {chiffre} sont remplis par Floh.
const MODELES = {
  gratuit: [
    "🚀 {membre} vient de faire **{chiffre}** en une seule vidéo !\nEt tout ça avec la formation **gratuite** : la preuve qu'on peut faire ce genre de résultat dès le départ.",
    "🔥 **{chiffre}** en une seule vidéo pour {membre} !\nPas besoin de payer pour commencer à performer : ce résultat a été fait avec la formation gratuite.",
    "👀 Regardez ça : {membre} a fait **{chiffre}** avec une seule vidéo.\nMême avec la formation gratuite, ce genre de résultat est possible. La preuve est là.",
    "💥 Gros win ! {membre} décroche **{chiffre}** en une seule vidéo.\nUniquement avec la formation gratuite. Imagine ce que tu peux faire en appliquant.",
    "🏆 Bravo {membre} : **{chiffre}** en une seule vidéo !\nLa formation gratuite suffit pour faire ce genre de résultat, quand on applique sérieusement.",
  ],
  community: [
    "🚀 {membre} vient de faire **{chiffre}** en une seule vidéo !\nVoilà ce qu'une bonne formation et une bonne communauté permettent de faire.",
    "🔥 **{chiffre}** en une seule vidéo pour {membre} !\nLa formation et la communauté Overmaxx, appliquées sérieusement, ça donne ça.",
    "👀 Regardez ça : {membre} a fait **{chiffre}** avec une seule vidéo.\nLa bonne méthode, entouré des bonnes personnes : voilà le résultat.",
    "💥 Gros win ! {membre} décroche **{chiffre}** en une seule vidéo.\nC'est ce que la Community permet : une méthode claire et des gens qui avancent avec toi.",
    "🏆 Bravo {membre} : **{chiffre}** en une seule vidéo !\nUne bonne formation et une communauté qui pousse : des résultats comme celui-ci.",
  ],
  accompagnement: [
    "🚀 {membre} vient de faire **{chiffre}** en une seule vidéo !\nVoilà ce qu'un suivi personnalisé, rien que pour toi, peut te permettre d'obtenir.",
    "🔥 **{chiffre}** en une seule vidéo pour {membre} !\nUn coach qui corrige tes erreurs une par une : voilà où ça mène.",
    "👀 Regardez ça : {membre} a fait **{chiffre}** avec une seule vidéo.\nAvec un accompagnement sur mesure, les résultats arrivent plus vite.",
    "💥 Gros win ! {membre} décroche **{chiffre}** en une seule vidéo.\nC'est la force d'un suivi personnel : une stratégie pensée pour toi.",
    "🏆 Bravo {membre} : **{chiffre}** en une seule vidéo !\nAccompagné de près, chaque vidéo compte. La preuve.",
  ],
};

function messageWin(niveau, membreMention, champ, valeur, hasard = Math.random) {
  const liste = MODELES[niveau] || MODELES.gratuit;
  const modele = liste[Math.min(liste.length - 1, Math.floor(hasard() * liste.length))];
  return modele.replaceAll('{membre}', membreMention).replaceAll('{chiffre}', enMots(champ, valeur));
}

module.exports = { PALIERS, CLUBS, NIVEAUX, MAX_CLASSEMENT, MODELES, clubDe, rangClub, grosWin, nomCourt, classement, carteClassement, messageWin };
