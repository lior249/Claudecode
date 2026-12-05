'use strict';
// Règles de Floh, sans Discord : paliers, clubs, classement Overmaxx 30, messages de wins.
const { compact, dollars, enMots } = require('./nombres');

// Un gros win : au moins un de ces chiffres en une seule vidéo.
const PALIERS = { vues: 100000, abonnes: 500, dollars: 50 };

// Les clubs, du plus haut au plus bas, selon les dollars gagnés au total (somme des revenus mensuels validés).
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
  community: { nom: 'Space', ansi: 31, couleur: 0xf0524f, salon: 'salon_win_community' },
  gratuit: { nom: 'Gratuit', ansi: 30, couleur: 0x9aa0a6, salon: 'salon_win_gratuit' },
};

// Le revenu total du mois se poste du 28 au 5 : du 28 au 31, c'est le mois en cours ; du 1er au 5, le mois précédent.
// Renvoie « AAAA-MM », ou null hors de cette période.
function moisDuRevenu(ms, fuseau = 'Africa/Abidjan') {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: fuseau, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const a = Number(p.year); const m = Number(p.month); const j = Number(p.day);
  if (j >= 28) return `${a}-${String(m).padStart(2, '0')}`;
  if (j <= 5) return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
  return null;
}
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const nomMois = (mois) => (/^\d{4}-\d{2}$/.test(String(mois || '')) ? `${MOIS[Number(mois.slice(5)) - 1]} ${mois.slice(0, 4)}` : '');

function clubDe(total) {
  const c = CLUBS.find((x) => (Number(total) || 0) >= x.min);
  return c ? c.code : null;
}

const rangClub = (code) => (code ? CLUBS.length - CLUBS.findIndex((c) => c.code === code) : 0);

// Le chiffre mis en avant : celui qui dépasse le plus son palier. null si aucun palier n'est atteint.
function grosWin(r) {
  // Monétisation activée et récap du mois (au moins un chiffre) : toujours publiés.
  if (r.type === 'monetisation') return 'monetisation';
  if (r.type === 'mensuel') return (Number(r.dollars) || 0) > 0 ? 'dollars' : (Number(r.vues) || 0) > 0 ? 'vues' : null;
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
    .sort((a, b) => b.total_dollars - a.total_dollars || (b.record_mois || 0) - (a.record_mois || 0) || b.record_vues - a.record_vues || b.record_abonnes - a.record_abonnes)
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
function carteClassement(membres, maintenant = Date.now(), lienComplet = null) {
  const blocs = classement(membres).map((s) => {
    const corps = s.lignes.length ? [ENTETE, ...s.lignes.map(ligne)].join('\n') : '—';
    return `**${s.emoji} ${s.nom}**\n\`\`\`ansi\n${corps}\n\`\`\``;
  });
  const legende = `🔵 Accompagnement · 🔴 Space · ⚪ Gratuit\nTotal $ : la somme des revenus du mois validés (postés du 28 au 5) · Vues et Abos : record en une seule vidéo`;
  return {
    title: '🏆 OVERMAXX 30 🏆',
    color: 0xf0b232,
    description: `${blocs.join('\n')}\n${legende}${lienComplet ? `\n\n👉 **Pour voir le classement complet, [clique ici](${lienComplet}).**` : ''}\n\nMis à jour <t:${Math.floor(maintenant / 1000)}:R>`,
  };
}

// Le « Monthly record board » (en haut du salon #stats) : le meilleur mois de chacun, les 10 premiers.
function carteRecords(membres, maintenant = Date.now()) {
  const tries = [...membres].filter((m) => (m.record_mois || 0) > 0)
    .sort((a, b) => b.record_mois - a.record_mois || b.total_dollars - a.total_dollars).slice(0, 10);
  const medailles = ['🥇', '🥈', '🥉'];
  const lignes = tries.map((m, i) => `${medailles[i] || `**${i + 1}.**`} **${nomCourt(m.pseudo)}** · ${dollars(m.record_mois)}${m.record_mois_de ? ` · ${nomMois(m.record_mois_de)}` : ''}`);
  return {
    title: '📈 MONTHLY RECORD BOARD 📈',
    color: 0xc8f23a,
    description: `${lignes.length ? lignes.join('\n') : 'Aucun revenu du mois validé pour le moment. Poste ton **revenu total du mois** entre le 28 et le 5 !'}\n\nLe meilleur mois de chaque membre (revenu total du mois validé).\nMis à jour <t:${Math.floor(maintenant / 1000)}:R>`,
  };
}

// Ce qu'on met en avant dans un gros win. L'ordre : l'argent, puis les vues, puis les abonnés.
function casDuWin(r) {
  if (r.type === 'monetisation') return 'monetisation';
  if (r.type === 'mensuel') return 'mois';
  if ((Number(r.dollars) || 0) > 0) return 'argent';
  if ((Number(r.vues) || 0) > 0) return 'vues';
  return 'abonnes';
}

// Les chiffres annoncés : « **250 $** pour **400 000 vues** et **800 abonnés** ».
// Les abonnés s'ajoutent dès 500 ; les vues accompagnent toujours l'argent.
function chiffresDuWin(r) {
  const cas = casDuWin(r);
  if (cas === 'monetisation') return '';
  // Récap du mois : les vues et les dollars au total ; un chiffre à 0 n'est pas mentionné.
  if (cas === 'mois') {
    const parties = [['dollars', r.dollars], ['vues', r.vues]].filter(([, n]) => (Number(n) || 0) > 0).map(([c, n]) => `**${enMots(c, Number(n))}**`);
    return parties.join(' et ');
  }
  const vues = Number(r.vues) || 0;
  const abos = Number(r.abonnes) || 0;
  const gras = (champ, n) => `**${enMots(champ, n)}**`;
  if (cas === 'abonnes') return gras('abonnes', abos);
  const parties = cas === 'argent' ? [gras('dollars', Number(r.dollars)), vues > 0 ? ` pour ${gras('vues', vues)}` : ''] : [gras('vues', vues)];
  if (abos >= PALIERS.abonnes) parties.push(` et ${gras('abonnes', abos)}`);
  return parties.join('');
}

// 5 accroches par cas, tirées au hasard. {membre} et {chiffres} sont remplis par Floh.
const ACCROCHES = {
  mois: [
    '📅 Récap de {mois} : {membre} termine le mois avec {chiffres} !',
    '🔥 Gros mois pour {membre} : {chiffres} générés au total en {mois}.',
    '💪 {membre} boucle {mois} avec {chiffres} au compteur.',
    '🏆 Bilan de {mois} pour {membre} : {chiffres} sur le mois !',
    '🚀 {mois} terminé pour {membre} : {chiffres} générés au total.',
  ],
  monetisation: [
    '✅ {membre} vient d\'activer la monétisation ! Les premiers dollars arrivent.',
    '💸 Ça y est : la monétisation de {membre} est activée !',
    '🔓 Monétisation débloquée pour {membre} : place aux revenus.',
    '🎉 Nouvelle étape franchie : {membre} a activé la monétisation !',
    '🚀 {membre} est officiellement monétisé. Bravo !',
  ],
  argent: [
    '💰 {membre} vient de faire {chiffres} !',
    '🤑 {chiffres} en une seule vidéo : bravo {membre} !',
    '💸 {membre} encaisse {chiffres} sur une seule vidéo.',
    '🔥 Gros win ! {membre} vient de générer {chiffres}.',
    '🏆 Énorme : {membre} décroche {chiffres} avec une seule vidéo !',
  ],
  vues: [
    '🚀 {membre} vient de faire {chiffres} en une seule vidéo !',
    '🔥 {chiffres} en une seule vidéo pour {membre} !',
    '👀 Regardez ça : {membre} a fait {chiffres} avec une seule vidéo.',
    '💥 Nouveau gros win ! {membre} décroche {chiffres} en une seule vidéo.',
    '🏆 Bravo {membre} : {chiffres} sur une seule vidéo !',
  ],
  abonnes: [
    '🚀 {membre} vient de gagner {chiffres} en une seule vidéo !',
    '📈 {chiffres} gagnés en une seule vidéo pour {membre} !',
    '👀 Regardez ça : {membre} a pris {chiffres} avec une seule vidéo.',
    '💥 Nouveau gros win ! {membre} décroche {chiffres} en une seule vidéo.',
    '🏆 Bravo {membre} : {chiffres} sur une seule vidéo !',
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
    "C'est ce que Space permet : une méthode claire et des gens qui avancent avec toi.",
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
  const accroche = tirer(ACCROCHES[casDuWin(r)], hasard).replaceAll('{membre}', membreMention).replaceAll('{chiffres}', chiffresDuWin(r)).replaceAll('{mois}', nomMois(r.mois));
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
  'Ensuite, donne tes chiffres (laisse vide ce que tu n\'as pas) et ajoute des images en plus si tu veux.',
].join('\n');

// Le message qui accompagne la carte d'un trophée, dans le salon win du membre.
function messageTrophee(mention, t) {
  return `🏆 ${mention} vient de débloquer le trophée **${t.titre}** : ${t.action} !`;
}
// Un seul message pour tous les trophées d'un résultat : « vient de débloquer un trophée » / « 3 trophées à la fois », puis la liste.
function messageTrophees(mention, liste) {
  const n = liste.length;
  const tete = n === 1 ? `🏆 ${mention} vient de débloquer **un trophée** !` : `🏆 ${mention} vient de débloquer **${n} trophées** à la fois !`;
  return [tete, ...liste.map((t) => `• **${t.titre}** · ${t.action}`)].join('\n');
}

// Nouveau club : la réduction à vie sur chaque mois (GOAT −50 %, 5K −75 %, 10K −100 %), à appliquer sur le site.
const REDUCTIONS = { goat: 50, '5k': 75, '10k': 100 };
function messageReduction(mention, club) {
  const pct = REDUCTIONS[club.code];
  return [`${club.emoji || '🏅'} ${mention} entre dans le **${club.nom}** !`,
    pct >= 100 ? 'Ta récompense : ton abonnement est **offert**, chaque mois. Applique ton code sur le site pour l\'activer.'
      : `Ta récompense : **−${pct} %** sur chaque mois, à vie. Applique ton code personnel sur le site.`].join('\n');
}

module.exports = { REDUCTIONS, messageReduction, PALIERS, CLUBS, NIVEAUX, MAX_CLASSEMENT, ACCROCHES, PHRASES, AIDE_RESULTAT, clubDe, rangClub, grosWin, casDuWin, chiffresDuWin, nomCourt, classement, carteClassement, carteRecords, messageWin, messageTrophee, messageTrophees, moisDuRevenu, nomMois };
