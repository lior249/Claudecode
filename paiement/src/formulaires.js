'use strict';

// ============================================================================
//  Les questions des formulaires de candidature Elite.
//  Pour ajouter une question : copie un bloc { ... } et change son id (unique) et son texte.
//
//  Types possibles :
//    texte        réponse courte            (option : max = nombre de caractères)
//    texte_long   réponse longue (plusieurs lignes)
//    email        adresse email
//    nombre       un nombre                 (options : min, max)
//    choix        une option parmi plusieurs (option : options = ['A', 'B', …])
//    cases        cases à cocher, plusieurs possibles (options = [...]) ; réponse « PC, Téléphone », ou « Aucun »
//    discord      pseudo Discord : vérifié sur le serveur (indispensable au formulaire 1)
//    video        envoi d'une vidéo         (taille max : VIDEO_MAX_MO, 20 Mo par défaut)
//
//  Option pour toutes les questions : images = [{ src, legende }] (tutoriel affiché sous la question),
//  avec lienImages = texte du lien qui l'ouvre. Les images vont dans paiement/public/aide/.
// ============================================================================

// Les 3 profils de la question « expérience » : ils décident de la suite du formulaire.
const DEBUTANT = 'Pur débutant';
const ESSAYE = 'J\'ai déjà essayé';
const MONETISE = 'J\'ai déjà monétisé';
const PROFILS = { [DEBUTANT]: 'debutant', [ESSAYE]: 'essaye', [MONETISE]: 'monetise' };

const FORMULAIRES = {
  // Formulaire 1 : candidature à l'accompagnement (page /coaching/elite), rempli avant la connexion Discord.
  //   si = { idQuestion: [réponses] } : la question n'est posée que si la réponse donnée en fait partie.
  //   groupe = plusieurs champs sur le même écran (champs = [{ id, type, label }]).
  candidature: {
    titre: 'Candidature à l\'accompagnement',
    questions: [
      {
        id: 'infos', type: 'groupe', obligatoire: true,
        question: 'Présente-toi',
        aide: 'Ton coach te contactera sur WhatsApp : vérifie bien ton numéro.',
        champs: [
          { id: 'prenom', type: 'texte', label: 'Prénom', max: 60, obligatoire: true },
          { id: 'nom', type: 'texte', label: 'Nom', max: 60, obligatoire: true },
          { id: 'age', type: 'nombre', label: 'Âge', min: 10, max: 99, obligatoire: true },
          { id: 'whatsapp', type: 'tel', label: 'Numéro WhatsApp (avec l\'indicatif)', obligatoire: true, exemple: '+221 77 123 45 67' },
        ],
      },
      // Le matériel : une vidéo (WISTIA_MATERIEL) et les questions sur le même écran. Préqualification : pas de PC, PC trop
      // ancien, pas de téléphone dédié ou pas de budget → disqualifié tout de suite (écran « hors critères », rien n'est envoyé).
      //   exige = case qui doit être cochée ; elimine = réponses qui disqualifient ; raison = ce qu'on lui dit.
      {
        id: 'materiel', type: 'groupe', obligatoire: true, video: 'wistiaMateriel',
        question: 'Le matériel pour te lancer',
        aide: 'Regarde la vidéo, puis réponds aux questions.',
        champs: [
          { id: 'equipement', type: 'cases', label: 'Quel est ton matériel actuel ?', options: ['PC', 'Téléphone'], exige: 'PC', raison: 'un PC' },
          {
            id: 'pc_recent', type: 'choix', label: 'Ton PC date-t-il de 2020 ou après, ou a-t-il au moins 16 Go de RAM ?', options: ['Oui', 'Non'],
            obligatoire: true, si: { equipement: ['PC'] }, elimine: ['Non'], raison: 'un PC assez puissant (2020 ou après, ou 16 Go de RAM)',
          },
          {
            id: 'telephone_dedie', type: 'choix', options: ['Oui', 'Non'], obligatoire: true, elimine: ['Non'], raison: 'un téléphone dédié',
            label: 'As-tu de quoi te procurer un téléphone dédié, ou en as-tu déjà un ? (comme expliqué dans la vidéo)',
          },
          {
            id: 'budget', type: 'choix', options: ['Oui', 'Non'], obligatoire: true, label: 'As-tu de quoi investir ?',
            elimine: ['Non'], raison: 'le budget pour te lancer (environ 100 €)',
            aide: 'CapCut ≈ 7 $/mois et ElevenLabs ≈ 20 $/mois : prévois 30 €/mois de logiciels. Ajoute 20 €/mois si tu veux utiliser Claude '
              + '(seulement si ton PC le permet). Et 50 à 70 € pour un téléphone dédié si tu n\'en as pas (un iPhone d\'occasion, pour le montage). '
              + 'En tout, environ 100 € pour te lancer. Tout doit être prêt avant de rejoindre l\'accompagnement.',
          },
        ],
      },
      {
        id: 'experience', type: 'choix', obligatoire: true,
        question: 'Où en es-tu sur TikTok ?',
        options: [DEBUTANT, ESSAYE, MONETISE],
      },
      // Pur débutant
      { id: 'capcut_connu', type: 'choix', obligatoire: true, si: { experience: [DEBUTANT] }, question: 'Sais-tu ce qu\'est CapCut ?', options: ['Oui', 'Non'] },
      { id: 'capcut_utilise', type: 'choix', obligatoire: true, si: { experience: [DEBUTANT] }, question: 'As-tu déjà utilisé CapCut ?', options: ['Oui', 'Non'] },
      // Déjà essayé
      {
        id: 'niveau', type: 'choix', obligatoire: true, si: { experience: [ESSAYE] },
        question: 'À quel niveau t\'es-tu arrêté ?',
        options: ['Jamais plus de 1 000 vues', 'Entre 1 000 et 10 000 vues', 'Entre 10 000 et 100 000 vues', 'Entre 100 000 et 1 million de vues'],
      },
      // Déjà monétisé
      { id: 'gains', type: 'texte', max: 120, obligatoire: true, si: { experience: [MONETISE] }, question: 'Combien as-tu gagné au total ?', aide: 'En euros ou en FCFA.' },
      { id: 'mois_monetise', type: 'nombre', min: 0, max: 240, obligatoire: true, si: { experience: [MONETISE] }, question: 'Pendant combien de mois as-tu été monétisé ?' },
      { id: 'temps_niveau', type: 'texte', max: 120, obligatoire: true, si: { experience: [MONETISE] }, question: 'Combien de temps t\'a-t-il fallu pour atteindre ce niveau ?' },
      // Déjà essayé et déjà monétisé
      { id: 'decouverte', type: 'texte_long', max: 1000, obligatoire: true, si: { experience: [ESSAYE, MONETISE] }, question: 'Comment as-tu découvert TikTok ?' },
      {
        id: 'formation', type: 'choix', obligatoire: true, si: { experience: [ESSAYE, MONETISE] },
        question: 'Comment t\'es-tu formé ?',
        options: ['Sur YouTube', 'Avec une formation payante', 'Seul'],
      },
      // Tout le monde
      { id: 'montage', type: 'choix', obligatoire: true, question: 'Es-tu à l\'aise avec CapCut ou un autre logiciel de montage ?', options: ['Oui', 'Non'] },
      {
        id: 'realisation', type: 'realisation', obligatoire: true, si: { montage: ['Oui'] },
        question: 'Envoie une réalisation récente',
        aide: 'Colle le lien de ta vidéo (TikTok, YouTube, Drive…) ou envoie le fichier.',
      },
    ],
  },

  // Formulaire 2 : confirmation, réservé aux profils retenus (lien envoyé par Bob).
  confirmation: {
    titre: 'Confirmation de ta candidature',
    questions: [
      {
        id: 'video', type: 'video', obligatoire: true,
        question: 'Envoie une vidéo de toi',
        aide: 'Filme-toi en train de te présenter. La vidéo doit être légère.',
      },
    ],
  },
};

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const TEL = /^\+?[0-9][0-9 .-]{6,20}$/;
const URL_OK = /^https?:\/\/[^\s<>"]+\.[^\s<>"]+$/i;

// La question (ou le champ d'un groupe) est-elle posée, vu les réponses déjà données ?
// Pour des cases à cocher (« PC, Téléphone »), il suffit qu'une des cases cochées soit dans la liste.
function posee(q, brutes) {
  if (!q.si) return true;
  return Object.entries(q.si).every(([id, valeurs]) => {
    const v = String((brutes && brutes[id]) || '').trim();
    return valeurs.includes(v) || v.split(', ').some((x) => valeurs.includes(x));
  });
}

// Vérifie un champ. Renvoie { valeur } ou { erreur } ; valeur vide = pas de réponse.
function verifierChamp(q, brute) {
  let v = brute !== undefined && brute !== null ? String(brute).trim() : '';
  if (!v) return { valeur: '' };
  if (q.type === 'texte' || q.type === 'discord') v = v.slice(0, q.max || 200);
  if (q.type === 'texte_long') v = v.slice(0, q.max || 2000);
  if (q.type === 'email' && !EMAIL.test(v)) return { erreur: 'Cet email n\'est pas valide.' };
  if (q.type === 'tel' && (!TEL.test(v) || v.replace(/\D/g, '').length < 8)) return { erreur: 'Ce numéro n\'est pas valide : écris-le avec l\'indicatif du pays.' };
  if (q.type === 'realisation' && !URL_OK.test(v)) return { erreur: 'Ce lien n\'est pas valide : copie l\'adresse complète (https://…).' };
  if (q.type === 'nombre') {
    const n = Number(v.replace(',', '.'));
    if (!Number.isFinite(n) || (q.min !== undefined && n < q.min) || (q.max !== undefined && n > q.max)) return { erreur: 'Entre un nombre valide.' };
  }
  if (q.type === 'choix' && !(q.options || []).includes(v)) return { erreur: 'Choisis une des options.' };
  if (q.type === 'cases') {
    const cochees = v.split(',').map((x) => x.trim()).filter(Boolean);
    if (cochees.some((x) => !(q.options || []).includes(x))) return { erreur: 'Coche une des options.' };
    return { valeur: q.options.filter((o) => cochees.includes(o)).join(', ') };
  }
  return { valeur: v.slice(0, 500) };
}

// Préqualification d'un écran : ce qui manque (liste vide = c'est bon).
function manques(q, brutes) {
  return (q.champs || []).filter((c) => posee(c, brutes)).filter((c) => {
    const v = String((brutes && brutes[c.id]) || '').trim();
    if (c.exige) return !v.split(', ').includes(c.exige);
    return (c.elimine || []).includes(v);
  }).map((c) => c.raison);
}

// Vérifie les réponses (hors vidéo) d'un formulaire. Renvoie { reponses: [{ id, label, valeur }] } ou { champ, erreur }.
// Les questions d'une branche non suivie sont ignorées. avecFichier : un fichier accompagne la question « realisation ».
function verifierReponses(nom, brutes, { sauter = [], avecFichier = false } = {}) {
  const f = FORMULAIRES[nom];
  const reponses = [];
  for (const q of f.questions) {
    if (q.type === 'video' || sauter.includes(q.id) || !posee(q, brutes)) continue;
    if (q.type === 'groupe') {
      for (const c of q.champs) {
        if (!posee(c, brutes)) continue;
        const r = verifierChamp(c, brutes && brutes[c.id]);
        if (c.type === 'cases' && !r.erreur && !r.valeur) { reponses.push({ id: c.id, label: c.label, valeur: 'Aucun' }); continue; }
        if (r.erreur) return { champ: q.id, erreur: `${c.label} : ${r.erreur}` };
        if (!r.valeur) { if (c.obligatoire) return { champ: q.id, erreur: `${c.label} : ce champ est obligatoire.` }; continue; }
        reponses.push({ id: c.id, label: c.label, valeur: r.valeur });
      }
      const m = manques(q, brutes);
      if (m.length) return { champ: q.id, disqualifie: true, erreur: `Il te manque le minimum pour rejoindre l'accompagnement : ${m.join(', ')}.` };
      continue;
    }
    const r = verifierChamp(q, brutes && brutes[q.id]);
    if (r.erreur) return { champ: q.id, erreur: r.erreur };
    if (!r.valeur) {
      if (q.type === 'realisation' && avecFichier) { reponses.push({ id: q.id, label: q.question, valeur: 'Fichier envoyé' }); continue; }
      if (q.obligatoire) return { champ: q.id, erreur: q.type === 'realisation' ? 'Colle un lien ou envoie ton fichier.' : 'Cette question est obligatoire.' };
      continue;
    }
    reponses.push({ id: q.id, label: q.question, valeur: r.valeur });
  }
  return { reponses };
}

// Les alertes de la fiche du candidat (et du message au coach). Les « éliminatoires » d'abord.
function alertesCandidature(c) {
  let reps = [];
  try { reps = Array.isArray(c.reponses) ? c.reponses : JSON.parse(c.reponses || '[]'); } catch { reps = []; }
  const v = (id) => ((reps.find((x) => x.id === id) || {}).valeur || '');
  const alertes = [];
  const equipement = v('equipement');
  if (equipement) {
    if (!equipement.split(', ').includes('PC')) alertes.push('Pas de PC (éliminatoire)');
    else if (v('pc_recent') === 'Non') alertes.push('PC trop ancien ou moins de 16 Go de RAM (éliminatoire)');
  }
  if (v('telephone_dedie') === 'Non') alertes.push('Pas de téléphone dédié (éliminatoire)');
  if (v('budget') === 'Non') alertes.push('Pas de budget (éliminatoire)');
  if (c.profil === 'debutant') alertes.push('Pur débutant (éliminatoire)');
  if (v('montage') === 'Non') alertes.push('Pas à l\'aise avec le montage');
  return alertes;
}

module.exports = { FORMULAIRES, verifierReponses, posee, manques, alertesCandidature, PROFILS, DEBUTANT, ESSAYE, MONETISE };
