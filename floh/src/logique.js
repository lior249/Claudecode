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
  accompagnement: { nom: 'Accompagnement', ansi: 34, couleur: 0x4f9cf5, salon: 'salon_win_accompagnement' },
  community: { nom: 'Community', ansi: 31, couleur: 0xf0524f, salon: 'salon_win_community' },
  gratuit: { nom: 'Gratuit', ansi: 30, couleur: 0x9aa0a6, salon: 'salon_win_gratuit' },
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

// Ce qu'on met en avant dans un gros win. L'argent passe toujours en premier :
// s'il y a de l'argent, on annonce « X $ pour Y vues » ; sinon les vues ; sinon les abonnés.
function casDuWin(r) {
  if ((Number(r.dollars) || 0) > 0) return (Number(r.vues) || 0) > 0 ? 'argent' : 'argent_seul';
  if ((Number(r.vues) || 0) >= PALIERS.vues) return 'vues';
  return 'abonnes';
}

// 5 accroches par cas, tirées au hasard. {membre}, {vues}, {abonnes} et {dollars} sont remplis par Floh.
const ACCROCHES = {
  argent: [
    '💰 {membre} vient de faire **{dollars}** pour **{vues}** !',
    '🤑 **{dollars}** générés avec **{vues}** : bravo {membre} !',
    '💸 {membre} encaisse **{dollars}** pour **{vues}** sur une seule vidéo.',
    '🔥 Gros win ! {membre} transforme **{vues}** en **{dollars}**.',
    '🏆 {membre} vient de générer **{dollars}** avec **{vues}** !',
  ],
  argent_seul: [
    '💰 {membre} vient de générer **{dollars}** en une seule vidéo !',
    '🤑 **{dollars}** encaissés en une seule vidéo : bravo {membre} !',
    '💸 {membre} vient de faire **{dollars}** avec une seule vidéo.',
    '🔥 Gros win ! {membre} décroche **{dollars}** en une seule vidéo.',
    '🏆 {membre} vient de faire **{dollars}** sur une seule vidéo !',
  ],
  vues: [
    '🚀 {membre} vient de faire **{vues}** en une seule vidéo !',
    '🔥 **{vues}** en une seule vidéo pour {membre} !',
    '👀 Regardez ça : {membre} a fait **{vues}** avec une seule vidéo.',
    '💥 Nouveau gros win ! {membre} décroche **{vues}** en une seule vidéo.',
    '🏆 Bravo {membre} : **{vues}** sur une seule vidéo !',
  ],
  abonnes: [
    '🚀 {membre} vient de gagner **{abonnes}** en une seule vidéo !',
    '📈 **{abonnes}** gagnés en une seule vidéo pour {membre} !',
    '👀 Regardez ça : {membre} a pris **{abonnes}** avec une seule vidéo.',
    '💥 Nouveau gros win ! {membre} décroche **{abonnes}** en une seule vidéo.',
    '🏆 Bravo {membre} : **{abonnes}** sur une seule vidéo !',
  ],
};

// 5 phrases par niveau du membre, sous l'accroche.
const PHRASES = {
  gratuit: [
    "Et tout ça avec la formation **gratuite** : la preuve qu'on peut faire ce genre de résultat dès le départ.",
    'Pas besoin de payer pour commencer à performer : ce résultat a été fait avec la formation gratuite.',
    'Même avec la formation gratuite, ce genre de résultat est possible. La preuve est là.',
    'Uniquement avec la formation gratuite. Imagine ce que tu peux faire en appliquant.',
    'La formation gratuite suffit pour faire ce genre de résultat, quand on applique sérieusement.',
  ],
  community: [
    "Voilà ce qu'une bonne formation et une bonne communauté permettent de faire.",
    'La formation et la communauté Overmaxx, appliquées sérieusement, ça donne ça.',
    'La bonne méthode, entouré des bonnes personnes : voilà le résultat.',
    "C'est ce que la Community permet : une méthode claire et des gens qui avancent avec toi.",
    'Une bonne formation et une communauté qui pousse : des résultats comme celui-ci.',
  ],
  accompagnement: [
    "Voilà ce qu'un suivi personnalisé, rien que pour toi, peut te permettre d'obtenir.",
    'Un coach qui corrige tes erreurs une par une : voilà où ça mène.',
    'Avec un accompagnement sur mesure, les résultats arrivent plus vite.',
    "C'est la force d'un suivi personnel : une stratégie pensée pour toi.",
    'Accompagné de près, chaque vidéo compte. La preuve.',
  ],
};

const tirer = (liste, hasard) => liste[Math.min(liste.length - 1, Math.floor(hasard() * liste.length))];

function messageWin(niveau, membreMention, r, hasard = Math.random) {
  const accroche = tirer(ACCROCHES[casDuWin(r)], hasard)
    .replaceAll('{membre}', membreMention)
    .replaceAll('{vues}', enMots('vues', Number(r.vues) || 0))
    .replaceAll('{abonnes}', enMots('abonnes', Number(r.abonnes) || 0))
    .replaceAll('{dollars}', enMots('dollars', Number(r.dollars) || 0));
  return `${accroche}\n${tirer(PHRASES[niveau] || PHRASES.gratuit, hasard)}`;
}

// La fenêtre d'aide avant de remplir son résultat.
const AIDE_RESULTAT = [
  '**Comment présenter ton résultat** ✍️',
  'Raconte en quelques lignes, par exemple :',
  '• le temps que la vidéo t\'a pris ;',
  '• depuis quand elle est postée ;',
  '• ce que tu as ressenti en voyant le résultat ;',
  '• le conseil que tu donnerais à quelqu\'un qui se lance.',
  '',
  '⚠️ **Ne dévoile surtout pas ta niche.**',
  '',
  '**Exemple :**',
  '> 🚀 J\'ai fait 10k en une vidéo 🚀',
  '> J\'ai posté cette vidéo il y a un mois sans y passer vraiment de temps, ça m\'a pris 30 minutes environ.',
  '> La vidéo n\'a rien de spécial en elle-même, j\'ai juste suivi les méthodes de la formation 👌',
  '',
  'Ensuite, donne tes chiffres : vues, abonnés gagnés et dollars (0 si rien).',
].join('\n');

module.exports = { PALIERS, CLUBS, NIVEAUX, MAX_CLASSEMENT, ACCROCHES, PHRASES, AIDE_RESULTAT, clubDe, rangClub, grosWin, casDuWin, nomCourt, classement, carteClassement, messageWin };
