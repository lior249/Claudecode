'use strict';

const crypto = require('crypto');
const express = require('express');
const { signatureValide } = require('./saspay');
const { lireJetonMembre, lienRenouvellement } = require('./liens');
const { lireSession, ouvrirSession, fermerSession, verifier, signer, lireAppareil, oublierAppareil } = require('./discord-oauth');
const P = require('./pages');
const E = require('./pages-espace');
const V = require('./pages-parcours');
const C = require('./pages-coaching');
const N = require('./pages-notifications');
const K = require('./pages-eleves');
const A = require('./pages-accueil');
const T = require('./pages-classement');
const { creerParcours, enregistrerFlux } = require('./parcours');
const { creerSuivi, QUESTIONS, jourLisible, heureDans } = require('./suivi');
const { creerSinistres } = require('./sinistres');
const { creerAccesManuels } = require('./acces-manuels');
const { creerCommunaute } = require('./communaute');
const { creerNotifsAdmin } = require('./admin-notifs');
const { creerMessages } = require('./messages');
const { creerRessources } = require('./ressources');
const { creerValidations, RAISONS: RAISONS_VALID } = require('./validations-coaching');
const { creerTrophees, pieceTrophee } = require('./trophees');
const CT = require('./carte-trophee');
const RS = require('./pages-ressources');
const AIDE = require('./aide');
const { pageAide } = require('./pages-aide');
const { pageMois } = require('./pages-mois');
const EV = require('./pages-evenements');
const { creerEvenements } = require('./evenements');
const { creerUpdatesMois } = require('./updates-mois');
const { lienCompte } = require('./tiktok');
const PF = require('./pages-profil');
const DM = require('./pages-demarrage');
const CH = require('./pages-chat');
const { creerDemarrage } = require('./demarrage');
const { roleLePlusHaut } = require('./pages-classement');
const { verifierReponses, PROFILS } = require('./formulaires');
const { creerExercices } = require('./exercices');
const { creerGemini } = require('./gemini');
const FX = require('./pages-exercices');

const EMAIL_REGEX = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const REF_REGEX = /^[A-Za-z0-9_-]{16,64}$/;

function lireFormulaire(body) {
  return {
    nom: String(body.nom || '').trim().slice(0, 100),
    email: String(body.email || '').trim().toLowerCase().slice(0, 200),
    telephone: String(body.telephone || '').replace(/[^\d+]/g, '').slice(0, 20),
    m: typeof body.m === 'string' ? body.m.slice(0, 600) : '',
  };
}

const retourSur = (r, defaut = '/coaching') => (typeof r === 'string' && /^\/(?![/\\])/.test(r) && !/[\u0000-\u001f]/.test(r) ? r.slice(0, 300) : defaut);

// Le bouton pointe DIRECTEMENT vers discord.com : sur téléphone, c'est ce qui ouvre l'application Discord
// (une redirection depuis notre site ouvrirait la page web de Discord, qui redemande l'identifiant et le mot de passe).

function creerApp({ config, commandes, whop, coaching, oauth, bob, candidatures, parcours: parcoursDonne, suivi: suiviDonne, sinistres: sinistresDonnes, push: pushDonne, accesManuels, communaute: communauteDonnee, correcteur: correcteurDonne }) {
  const parcours = parcoursDonne || creerParcours({ db: commandes.db, config });
  const suivi = suiviDonne || creerSuivi({ db: commandes.db, parcours });
  const sinistres = sinistresDonnes || creerSinistres({ db: commandes.db, parcours });
  if (!parcours.suivi) parcours.suivi = suivi;
  // Nouveau parcours : coaching de démarrage, 7 tests, BANANA13 (les élèves déjà là passent en maintenance au lancement).
  const demarrage = creerDemarrage({ db: commandes.db, config, parcours, maintenant: (coaching && coaching.maintenant) || (() => new Date()) });
  parcours.demarrage = demarrage;
  const push = pushDonne || require('./push').creerPush({ db: commandes.db, config });
  // Rôles donnés à la main : les réponses du coach (Oui / Non), partagées avec Bob.
  const acces = accesManuels || (bob && bob.acces) || creerAccesManuels({ db: commandes.db, parcours, coaching });
  // Suivis, concurrences et chaîne d'activité des élèves Elite.
  const communaute = communauteDonnee || creerCommunaute({ db: commandes.db, parcours, suivi });
  // Espace notifications du coach : journal des messages de Bob et rappels.
  const notifsAdmin = (bob && bob.notifsAdmin) || creerNotifsAdmin({ db: commandes.db });
  const messages = creerMessages({ db: commandes.db, parcours });
  // Les résultats validés sur Discord (Floh) : la source du classement.
  const resultatsDiscord = require('./resultats-discord').creerResultatsDiscord({ db: commandes.db });
  const ressources = creerRessources({ db: commandes.db });
  const validations = creerValidations({ db: commandes.db, coaching, maintenant: coaching.maintenant || (() => new Date()) });
  const trophees = creerTrophees({ db: commandes.db, suivi, parcours, resultatsDiscord });
  try { trophees.rattraper(); } catch (e) { console.error('Trophées : rattrapage', e.message); }
  const updatesMois = creerUpdatesMois({ db: commandes.db });
  const evenements = creerEvenements({ db: commandes.db });
  // Formation : exercices corrigés par l'IA (Gemini, clé GEMINI_API_KEY). Les fichiers des élèves vont dans parcours/exercices.
  const gemini = config.gemini || {};
  const exercices = creerExercices({ db: commandes.db, correcteur: correcteurDonne !== undefined ? correcteurDonne : (gemini.cle ? creerGemini(gemini) : null),
    maintenant: coaching.maintenant || (() => new Date()) });
  const dossierExercices = config.fichierBase === ':memory:' ? require('path').join(require('os').tmpdir(), 'overmaxx-parcours', 'exercices')
    : require('path').join(require('path').dirname(require('path').resolve(config.fichierBase)), 'parcours', 'exercices');
  const cheminExercice = (nom) => (/^\d{15,22}-[a-f0-9]{16}\.[a-z0-9]{2,5}$/.test(String(nom)) ? require('path').join(dossierExercices, nom) : null);
  // Nouveaux trophées après un résultat validé : l'élève est prévenu (la fenêtre s'ouvre à sa prochaine visite).
  const verifierTrophees = (id) => { const n = trophees.verifier(id); if (n.length) prevenir('trophees', parcours.get(id), n); return n; };
  // Qui est l'élève d'une séance (pour les messages).
  const eleveDe = (id) => parcours.get(id) || { discord_id: id, pseudo: ((coaching.profil(id) || {}).pseudo) || null, nom: null };
  // Toutes les minutes (server.js) : les séances finies depuis 5 minutes → « Valider ce coaching », au coach et à l'élève.
  async function verifierCoachings() {
    // Rappels « reviens faire l'update de ta vidéo » (revenus pas encore à jour chez TikTok).
    for (const v of suivi.rappelsRevenusDus ? suivi.rappelsRevenusDus() : []) {
      prevenir('messageEleve', parcours.get(v.discord_id), `**C'est l'heure : TikTok a-t-il mis à jour tes revenus ?** Fais l'update de ta vidéo du ${v.jour.split('-').reverse().join('/')}.`, `/parcours/videos/${v.id}`);
    }
    for (const v of validations.echues()) {
      const p = eleveDe(v.discord_id);
      const quand = `${v.date.split('-').reverse().join('/')} à ${v.heure} GMT`;
      prevenir('messageEleve', p, `**Valide ton coaching du ${quand}.** Seulement s'il a vraiment eu lieu ; sinon, conteste-le.`, '/coaching#a-confirmer');
      prevenir('coachingAValider', p, v, quand);
    }
  }
  // Le coach tranche une séance passée : validée, ou invalidée (avec la raison). Depuis le site ou les boutons de Bob.
  function deciderCoaching(id, decision, raison, texte) {
    if (decision === 'valider') return validations.validerCoach(id);
    if (decision !== 'invalider') return validations.traiter(id, decision);
    const r = validations.invaliderCoach(id, raison, texte);
    if (r.erreur) return r;
    const v = r.validation;
    const quand = `${v.date.split('-').reverse().join('/')} à ${v.heure} GMT`;
    const replanifier = r.credite ? 'Tu reçois un **coaching exceptionnel** : replanifie-le quand tu veux, en vert dans Mes coachings.'
      : 'Tu as déjà le maximum de coachings en réserve : utilise-en un dans Mes coachings pour le replanifier.';
    const texteEleve = {
      coach: `😔 **Ton coaching du ${quand} n'a pas eu lieu : ton coach n'a pas été disponible.** C'est de sa faute, désolé !\n${replanifier}`,
      eleve: `⚠️ **Tu ne t'es pas présenté à ton coaching du ${quand}.**\nLes horaires de coaching ont été créés pour toi, et c'est toi qui as choisi cet horaire : présente-toi aux prochains. Si tu ne peux pas venir, annule ou reporte à l'avance dans Mes coachings.`,
      autre: `**Ton coaching du ${quand} n'a pas eu lieu.**\n${v.texte ? `Ton coach : « ${v.texte} »\n` : ''}${replanifier}`,
    }[v.raison];
    prevenir('messageEleve', eleveDe(v.discord_id), texteEleve, v.raison === 'eleve' ? '/coaching' : '/coaching#exceptionnel');
    return r;
  }
  if (bob) bob.decisionCoaching = deciderCoaching;
  // Notifie chaque destinataire d'un message du coach, l'un après l'autre, et note s'il a été délivré (👍) ou non (👎).
  function diffuser(envoi, remarques, options = {}) {
    const envoyer = bob && bob.parcours && bob.parcours.message;
    (async () => {
      for (const r of remarques) {
        let ok = false;
        try { ok = envoyer ? Boolean(await envoyer(envoi, r.parcours, options)) : false; } catch (err) { console.error('[bob] message :', err.message); }
        messages.marquerLivre(r.id, ok);
      }
    })();
  }
  // Jeton de l'application installée (dans son manifeste) : elle s'ouvre déjà connectée, même sur iPhone.
  // Le même toute la journée, valable un an.
  const jetonApp = (session) => signer({ but: 'app', id: session.id, pseudo: session.pseudo, exp: (Math.floor(Date.now() / 864e5) + 365) * 864e5 }, config.secretApp);
  const prevenir = (nom, ...args) => { if (bob && bob.parcours && bob.parcours[nom]) bob.parcours[nom](...args).catch((e) => console.error(`[bob] parcours ${nom} :`, e.message)); };
  const lienDiscord = (state, options) => (config.oauthActif && oauth ? oauth.urlAutorisation(state, options) : null);
  // Barre latérale : qui est connecté, et combien de candidatures attendent une décision.
  const espaceDe = (session) => {
    const estAdmin = Boolean(session && session.id === config.discord.adminId);
    const aTraiter = estAdmin && candidatures ? candidatures.liste().filter((c) => c.statut === 'examen' || c.statut === 'video').length : 0;
    const aTraiterParcours = estAdmin
      ? parcours.aTraiter().total + suivi.enAttente().length + suivi.resultatsEnAttente().length + suivi.aConfirmer().length + sinistres.fichesATraiter().length + acces.enAttente().length + messages.recusATraiter().length + (config.ressourcesActives ? ressources.enAttente().length : 0) + validations.pourCoach().length + (() => { const v = parcours.aValider(); return v.positionnements.length + v.comptes.length + v.demandes.length + v.monetisations.length + v.preuves.length; })() + aTraiter : 0;
    const p = !estAdmin && session ? parcours.get(session.id) : null;
    const c = !estAdmin && session ? compteursMembre(session.id) : { notifs: 0, remarques: 0 };
    return { session, estAdmin, aTraiter, aTraiterParcours, parcours: Boolean(p && !p.retire_le), jetonApp: session ? jetonApp(session) : null,
      notifsNonLues: estAdmin ? notifsAdmin.nonLues() : c.notifs, remarquesNouvelles: c.remarques, evenements: session ? [...challengesBanniere(), ...evenementsEnCours()] : [],
      ressources: Boolean(config.ressourcesActives), ovm: Boolean(config.parcoursOvm) };
  };
  // Notifications non lues et nouvelles remarques du coach d'un membre (pastilles rouges, nombre sur l'icône de l'application).
  function compteursMembre(id) {
    const vues = (commandes.db.prepare('SELECT remarques_vues_le FROM profils_membres WHERE discord_id = ?').get(id) || {}).remarques_vues_le || '';
    return { notifs: notifsAdmin.nonLuesMembre(id), remarques: commandes.db.prepare('SELECT COUNT(*) n FROM remarques WHERE discord_id = ? AND COALESCE(modifie_le, cree_le) > ?').get(id, vues).n };
  }
  // Événements en cours : jusqu'à leur date de fin (sinon 7 jours après leur création).
  const evenementsEnCours = () => {
    const now = new Date().toISOString();
    return commandes.db.prepare(`SELECT * FROM annonces WHERE (fin_le IS NOT NULL AND fin_le > ?) OR (fin_le IS NULL AND cree_le > ?) ORDER BY id DESC LIMIT 6`)
      .all(now, new Date(Date.now() - 7 * 864e5).toISOString());
  };
  // Les événements (challenges) à venir ou en cours, dans le défilé en haut des pages : leur bannière ouvre leur page.
  // Un clic ouvre la carte du challenge (le badge à débloquer, la description, « Participer »).
  const challengesBanniere = () => (typeof evenements === 'undefined' ? [] : evenements.actifs().map((e) => ({ titre: e.titre,
    texte: e.objectif || (e.fin === evenements.SANS_FIN ? `À partir du ${e.debut.split('-').reverse().join('/')}` : `Du ${e.debut.split('-').reverse().join('/')} au ${e.fin.split('-').reverse().join('/')}`),
    image: e.banniere, couleur: e.couleur, lien: `/evenements/${e.id}`,
    carte: { badge: evenements.etendard(e), badgeNom: e.badge_nom || e.titre, description: e.description, objectif: e.objectif || evenements.phraseCourse(e), etat: evenements.etat(e),
      participer: `/evenements/${e.id}?participer=1`, couleurs: e.couleurs, ...(() => { const c = evenements.compteRebours(e); return { compte: c.texte, cible: c.cible || null, libelle: c.libelle || null }; })() } })));
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  const formulaire = express.urlencoded({ extended: false, limit: '10kb' });
  const json = express.json({ limit: '20kb' });
  const introuvable = (res) => res.status(404).send(P.pageMessage(config, 'Introuvable', 'Ce paiement est introuvable.'));

  // Pages allégées : styles et scripts communs servis à part, gardés par le téléphone (voir allegement.js).
  app.use(require('./allegement').creerAllegement().middleware);
  // Images publiques (avant la règle « pas de cache ») (tutoriels des formulaires).
  app.use('/static', express.static(require('path').join(__dirname, '..', 'public'), { maxAge: '7d', index: false }));

  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') classementCache = { t: 0, v: null };
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    res.set('X-Frame-Options', 'DENY');
    // Pas de copie partagée ; le navigateur revérifie chaque page, et le retour arrière reste instantané.
    res.set('Cache-Control', 'private, no-cache');
    next();
  });

  // Le coach ouvre une page : les notifications qui y menaient sont lues (archivées). Les listes elles-mêmes n'en lisent aucune.
  app.use((req, res, next) => {
    if (req.method === 'GET' && !/^\/(a\/|static\/|api\/|fichiers\/|sw\.js|manifest)/.test(req.path) && !['/admin/a-traiter', '/notifications'].includes(req.path)
      && !req.path.startsWith('/admin/a-traiter/') && !/^\/admin\/notifications\//.test(req.path)) {
      const session = lireSession(req, config.secretApp);
      if (session && session.id === config.discord.adminId) { try { notifsAdmin.lireParPage(req.path); } catch (err) { console.warn('[notifs] lecture :', err.message); } }
    }
    next();
  });

  // Le coach : toutes ses pages (même l'accueil et les pages de message) donnent l'icône et le nom de l'application Admin.
  app.use((req, res, next) => {
    const session = lireSession(req, config.secretApp);
    if (!session || session.id !== config.discord.adminId) return next();
    const envoyer = res.send.bind(res);
    res.send = (corps) => {
      if (typeof corps === 'string' && corps.startsWith('<!doctype html>')) {
        corps = corps.replace(/\/static\/icones\/globe-(192|apple-180)\.png/g, '/static/icones/globe-admin-$1.png')
          .replace('content="Overmaxx">', 'content="Overmaxx Admin">')
          .replace('href="/manifest.webmanifest"', `href="/manifest.webmanifest?u=${encodeURIComponent(jetonApp(session))}"`);
      }
      return envoyer(corps);
    };
    return next();
  });

  // ================= Application installable (PWA) =================
  const SERVICE_WORKER = require('fs').readFileSync(require('path').join(__dirname, 'service-worker.js'), 'utf8');
  app.get('/manifest.webmanifest', (req, res) => {
    const j = verifier(String(req.query.u || ''), config.secretApp);
    res.set('Content-Type', 'application/manifest+json; charset=utf-8');
    res.set('Cache-Control', 'no-cache');
    // Le coach : une application à part (« Overmaxx Admin », globe sur fond jaune), installable à côté de celle des membres.
    const admin = Boolean(j && j.but === 'app' && j.id === config.discord.adminId);
    const ic = admin ? 'globe-admin' : 'globe';
    res.send(JSON.stringify({
      id: admin ? '/app?admin' : '/app', name: admin ? 'Overmaxx Admin' : 'Overmaxx', short_name: admin ? 'Overmaxx Admin' : 'Overmaxx', lang: 'fr', dir: 'ltr',
      description: 'Ton parcours Overmaxx, tes coachings et tes notifications.',
      start_url: j && j.but === 'app' ? `/app?t=${encodeURIComponent(String(req.query.u))}` : '/app',
      scope: '/', display: 'standalone', orientation: 'portrait', background_color: '#000000', theme_color: '#000000',
      icons: [
        { src: `/static/icones/${ic}-192.png?v=${P.VERSION_ICONES}`, sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: `/static/icones/${ic}-512.png?v=${P.VERSION_ICONES}`, sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: `/static/icones/${ic}-maskable-512.png?v=${P.VERSION_ICONES}`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    }));
  });
  app.get('/sw.js', (req, res) => {
    res.set('Content-Type', 'text/javascript; charset=utf-8');
    res.set('Cache-Control', 'no-cache');
    res.send(SERVICE_WORKER);
  });
  // Ouverture de l'application : connectée par le jeton de son manifeste, puis la bonne page selon le compte.
  app.get('/app', (req, res) => {
    const j = verifier(String(req.query.t || ''), config.secretApp);
    let session = lireSession(req, config.secretApp);
    if (j && j.but === 'app' && j.id) { ouvrirSession(res, { id: j.id, pseudo: j.pseudo }, config); session = { id: j.id, pseudo: j.pseudo }; }
    return res.redirect(302, (session && accueilDe(session)) || '/space');
  });
  // Profil du membre (prénom, pays, fuseau) et accueil des nouveaux.
  const qProfils = {
    get: commandes.db.prepare('SELECT * FROM profils_membres WHERE discord_id = ?'),
    infos: commandes.db.prepare(`INSERT INTO profils_membres (discord_id, prenom, pays, fuseau, maj_le) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(discord_id) DO UPDATE SET prenom = excluded.prenom, pays = excluded.pays, fuseau = COALESCE(excluded.fuseau, fuseau), maj_le = excluded.maj_le`),
    fini: commandes.db.prepare(`INSERT INTO profils_membres (discord_id, accueil_fini_le, maj_le) VALUES (?, ?, ?)
      ON CONFLICT(discord_id) DO UPDATE SET accueil_fini_le = COALESCE(accueil_fini_le, excluded.accueil_fini_le), maj_le = excluded.maj_le`),
  };
  const accueilFini = (id) => Boolean((qProfils.get.get(id) || {}).accueil_fini_le);
  // Appareil reconnu (déjà connecté ici une fois) : « Me reconnecter », sans nouveau message de Bob.
  const reconnexion = (req) => {
    const a = lireAppareil(req, config.secretApp);
    if (!a) return null;
    const p = qProfils.get.get(a.id) || {};
    return { pseudo: a.pseudo || 'toi', prenom: p.prenom || null, avatar: p.avatar || null };
  };
  // L'espace qui s'ouvre après la connexion (ou depuis l'application), selon le compte ; d'abord l'accueil des nouveaux.
  // Pas encore de programme : null (la page d'accueil propose la Community et l'Elite).
  function accueilDe(session, { avecAccueil = true } = {}) {
    if (session.id === config.discord.adminId) return '/admin/a-traiter';
    const espaceMembre = espaceDe_(session);
    const membre = espaceMembre && !espaceMembre.endsWith('/candidature');
    return membre && avecAccueil && !accueilFini(session.id) ? '/bienvenue' : espaceMembre;
  }
  function espaceDe_(session) {
    const p = parcoursDe(session);
    if (p) return p.sinistre_depuis ? '/sinistre' : '/profil';
    const membres = commandes.membresParDiscord(session.id);
    if (coaching.aUnPlanning(session.id) || membres.some((x) => x.programme === 'elite' && x.statut === 'actif')) return '/coaching';
    const c = candidatures && candidatures.parDiscord(session.id);
    if (c && c.statut !== 'refuse') return `${elite.base}/candidature`;
    if (membres.some((x) => x.programme === 'community' && x.statut === 'actif')) return `${community.base}/renouveler`;
    if (commandes.db.prepare('SELECT 1 FROM abonnes_carte WHERE discord_id = ? AND termine_le IS NULL').get(session.id)) return '/notifications';
    return null;
  }

  // ================= Classement (top 100) =================
  // Les élèves de l'accompagnement, classés par récompenses validées (puis par vues). Le nom affiché : son prénom
  // (accueil) ou son pseudo Discord ; jamais son nom complet.
  // Gardé 15 secondes (vidé à chaque action : formulaire, envoi) : le profil, le carrousel et le classement le partagent.
  let classementCache = { t: 0, v: null };
  function classement() {
    if (classementCache.v && Date.now() - classementCache.t < 15000) return classementCache.v;
    classementCache = { t: Date.now(), v: calculerClassement() };
    return classementCache.v;
  }
  function calculerClassement() {
    // Tous ceux qui ont un résultat validé sur Discord ; les champs d'avant (revenus, vues…) restent pour les pages existantes.
    return resultatsDiscord.classement().map((m) => {
      const profil = qProfils.get.get(m.id) || {};
      return { ...m, nom: m.nom || profil.prenom || 'Membre', pseudo: m.nom, avatar: m.avatar || profil.avatar || null, elite: m.niveau === 'accompagnement',
        revenus: m.dollars, jours: m.joursActifs, recompenses: [], chaine: m.regularite, trophee: parcours.get(m.id) ? trophees.dernier(m.id) : null };
    });
  }
  // Classement d'un événement : par stat suivie, depuis le début (tout le monde part de 0).
  const profilCourt = (id) => { const pr = qProfils.get.get(id) || {}; const p = parcours.get(id) || {}; return { nom: pr.prenom || p.pseudo || 'Membre', avatar: pr.avatar || null }; };
  function classementsDe(e) {
    const c = evenements.classements(e, (id) => suivi.entre(id, e.debut, e.fin));
    for (const st of Object.keys(c)) c[st] = c[st].map((x) => ({ ...x, ...profilCourt(x.id) }));
    return c;
  }
  // Les événements terminés : badges au podium, et chaque gagnant est prévenu.
  function cloturerEvenements() {
    for (const d of evenements.cloturer((e, id) => suivi.entre(id, e.debut, e.fin))) {
      const p = parcours.get(d.discordId);
      if (p) prevenir('messageEleve', p, `🏅 **Bravo : ${['', '1er', '2e', '3e'][d.rang]} du challenge ${d.evenement.titre}** (${evenements.STATS[d.stat]})${evenements.estCourse(d.evenement) ? ' : tu as atteint le palier' : ''} ! Ton badge spécial est dans ta Trophy room.`, '/trophees');
    }
  }
  // Notifications des événements (une fois chacune, par élève) : la publication (éligible ou non : ce qu'il manque),
  // « tu es maintenant éligible », puis à 10 jours, 5 jours, 3 jours et 24 heures de la fin des inscriptions (éligibles pas inscrits).
  commandes.db.exec('CREATE TABLE IF NOT EXISTS notifs_evenement (evenement_id INTEGER NOT NULL, discord_id TEXT NOT NULL, cle TEXT NOT NULL, le TEXT NOT NULL, PRIMARY KEY (evenement_id, discord_id, cle))');
  const PALIERS_RAPPEL = [['r1', 1, '24 heures'], ['r3', 3, '3 jours'], ['r5', 5, '5 jours'], ['r10', 10, '10 jours']];
  function notifierEvenements() {
    const deja = commandes.db.prepare('SELECT 1 FROM notifs_evenement WHERE evenement_id = ? AND discord_id = ? AND cle = ?');
    const marquer = commandes.db.prepare('INSERT OR IGNORE INTO notifs_evenement (evenement_id, discord_id, cle, le) VALUES (?, ?, ?, ?)');
    const ouverts = evenements.actifs().filter((e) => evenements.etat(e) === 'a_venir');
    if (!ouverts.length) return;
    const eleves = parcours.tous().filter((p) => !p.sinistre_depuis);
    const obtenus = new Map();
    const trophesDe = (id) => { if (!obtenus.has(id)) obtenus.set(id, trophees.obtenus(id)); return obtenus.get(id); };
    const now = Date.now(); const iso = new Date().toISOString();
    for (const e of ouverts) {
      const c = evenements.compteRebours(e);
      const reste = c.cible ? Date.parse(c.cible) - now : Infinity;
      const lien = `/evenements/${e.id}?participer=1`;
      const fin = c.cible ? new Date(c.cible).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }) : '';
      const quoi = e.objectif || evenements.phraseCourse(e);
      for (const p of eleves) {
        const id = p.discord_id;
        if (evenements.estInscrit(e.id, id)) continue;
        const cond = evenements.conditionsRemplies(e, trophesDe(id));
        const eligible = cond.every((x) => x.ok);
        const a = (cle) => Boolean(deja.get(e.id, id, cle));
        const marquerRappels = () => { for (const [cle, j] of PALIERS_RAPPEL) if (reste <= j * 864e5) marquer.run(e.id, id, cle, iso); };
        if (!a('publie')) {
          marquer.run(e.id, id, 'publie', iso);
          if (eligible) { marquer.run(e.id, id, 'eligible', iso); marquerRappels(); }
          const manque = cond.filter((x) => !x.ok).map((x) => x.trophee.titre).join(', ');
          prevenir('messageEleve', p, eligible
            ? `🏁 **Nouvel événement : ${e.titre}**
${quoi}
Tu es éligible : inscris-toi avant la fin des inscriptions (${fin}).`
            : `🏁 **Nouvel événement : ${e.titre}**
${quoi}
Pour participer, il te faut : ${manque}. Obtiens-les avant la fin des inscriptions (${fin}).`, lien);
          continue;
        }
        if (!eligible) continue;
        if (!a('eligible')) {
          marquer.run(e.id, id, 'eligible', iso); marquerRappels();
          prevenir('messageEleve', p, `✅ **Tu es maintenant éligible au challenge ${e.titre}** ! Inscris-toi avant la fin des inscriptions (${fin}).`, lien);
          continue;
        }
        const palier = PALIERS_RAPPEL.find(([, j]) => reste <= j * 864e5);
        if (palier && !a(palier[0])) {
          marquerRappels();
          prevenir('messageEleve', p, `⏳ **${e.titre}** : plus que **${palier[2]}** pour t'inscrire. Tu es éligible, ne rate pas le départ !`, lien);
        }
      }
    }
  }
  app.get('/evenements/:id', (req, res) => {
    purgerSiBesoin();
    try { cloturerEvenements(); } catch (err) { console.warn('[evenements] clôture :', err.message); }
    const session = connecte(req, res, `/evenements/${encodeURIComponent(req.params.id)}`, 'Événement');
    if (!session) return;
    const e = evenements.un(req.params.id);
    if (!e) return res.status(404).send(P.pageMessage(config, 'Introuvable', 'Cet événement n\'existe pas.', { lien: '/classement', texteLien: 'Classement' }));
    const estCoach = session.id === config.discord.adminId;
    res.send(EV.pageEvenement(config, { espace: espaceDe(session), e, etat: evenements.etat(e), conditions: evenements.conditionsRemplies(e, trophees.obtenus(session.id)),
      inscrit: evenements.estInscrit(e.id, session.id), classements: classementsDe(e), nbInscrits: evenements.inscrits(e.id).length, moi: session.id, estCoach,
      participants: evenements.inscrits(e.id).map((i) => ({ id: i.discord_id, ...profilCourt(i.discord_id) })), ouvrir: req.query.participer === '1', compte: evenements.compteRebours(e).texte, rebours: evenements.compteRebours(e),
      message: { inscrit: 'Inscription enregistrée. Bonne chance !', desinscrit: 'Tu n\'es plus inscrit.' }[req.query.fait] || null, erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null }));
  });
  app.post('/evenements/:id/inscrire', formulaire, (req, res) => {
    const x = membreParcours(req, res, `/evenements/${encodeURIComponent(req.params.id)}`);
    if (!x) return;
    const e = evenements.un(req.params.id);
    const r = evenements.inscrire(e, x.p.discord_id, trophees.obtenus(x.p.discord_id));
    if (!r.erreur && e) prevenir('activiteEleve', x.p, `s'est inscrit à l'événement **${e.titre}**.`, `/evenements/${e.id}`);
    res.redirect(303, `/evenements/${encodeURIComponent(req.params.id)}?${r.erreur ? `erreur=${encodeURIComponent(r.erreur)}` : 'fait=inscrit'}`);
  });
  app.post('/evenements/:id/desinscrire', formulaire, (req, res) => {
    const x = membreParcours(req, res, `/evenements/${encodeURIComponent(req.params.id)}`);
    if (!x) return;
    evenements.desinscrire(evenements.un(req.params.id), x.p.discord_id);
    res.redirect(303, `/evenements/${encodeURIComponent(req.params.id)}?fait=desinscrit`);
  });
  // Gestion : les salons du serveur gratuit où Bob publie aussi les résultats (liens Discord collés).
  app.post('/admin/discord/call', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/gestion')) return;
    const l = String(req.body.lien_call || '').trim().slice(0, 300);
    if (l && !/^https:\/\/(discord\.com|discord\.gg|discordapp\.com)\//.test(l)) return res.redirect(303, `/admin/gestion?erreur=${encodeURIComponent('Colle le lien Discord du salon vocal (https://discord.com/channels/…).')}`);
    if (l) commandes.db.prepare('INSERT INTO reglages (cle, valeur, maj_le) VALUES (?, ?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur, maj_le = excluded.maj_le').run('lien_call', l, new Date().toISOString());
    else commandes.db.prepare("DELETE FROM reglages WHERE cle = 'lien_call'").run();
    return res.redirect(303, '/admin/gestion?fait=call');
  });
  // Le message des offres sur le serveur gratuit : Bob le publie (ou le met à jour) dans le salon choisi.
  app.post('/admin/discord/offres', formulaire, async (req, res) => {
    if (!estAdmin(req, res, '/admin/gestion')) return;
    const t = String(req.body.salon_offres || '').trim();
    const m = /discord(?:app)?\.com\/channels\/\d+\/(\d{15,22})/.exec(t) || /^(\d{15,22})$/.exec(t);
    if (!m) return res.redirect(303, `/admin/gestion?erreur=${encodeURIComponent('Colle le lien Discord du salon (https://discord.com/channels/…/…).')}`);
    commandes.db.prepare('INSERT INTO reglages (cle, valeur, maj_le) VALUES (?, ?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur, maj_le = excluded.maj_le').run('salon_offres', m[1], new Date().toISOString());
    if (!bob || !bob.publierOffres) return res.redirect(303, `/admin/gestion?erreur=${encodeURIComponent('Floh est indisponible : réessaie dans un instant.')}`);
    const r = await bob.publierOffres(m[1]);
    if (r.erreur) return res.redirect(303, `/admin/gestion?erreur=${encodeURIComponent(r.erreur)}`);
    return res.redirect(303, `/admin/gestion?fait=${r.misAJour ? 'offres-maj' : 'offres'}`);
  });
  app.post('/admin/discord/salons', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/gestion')) return;
    const idDe = (v) => { const t = String(v || '').trim(); if (!t) return ''; const m = /discord(?:app)?\.com\/channels\/\d+\/(\d{15,22})/.exec(t) || /^(\d{15,22})$/.exec(t); return m ? m[1] : null; };
    const r = idDe(req.body.salon_resultats); const t = idDe(req.body.forum_testimonials);
    if (r === null || t === null) return res.redirect(303, `/admin/gestion?erreur=${encodeURIComponent('Colle le lien Discord du salon (https://discord.com/channels/…/…).')}`);
    const ecrire = (cle, v) => (v ? commandes.db.prepare('INSERT INTO reglages (cle, valeur, maj_le) VALUES (?, ?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur, maj_le = excluded.maj_le').run(cle, v, new Date().toISOString())
      : commandes.db.prepare('DELETE FROM reglages WHERE cle = ?').run(cle));
    ecrire('salon_resultats_gratuit', r); ecrire('forum_testimonials_gratuit', t);
    return res.redirect(303, '/admin/gestion?fait=salons');
  });
  // Coach : les 3 derniers événements (ou tous), créer en brouillon, publier avec les dates, supprimer un brouillon.
  const pageEvenementsCoach = (req, res) => {
    const tous = req.query.tous === '1';
    const liste = evenements.tous();
    const vus = tous ? liste : liste.slice(0, 3);
    res.send(EV.pageEvenementsCoach(config, { espace: espaceDe(lireSession(req, config.secretApp)), evenements: vus, total: liste.length, tous,
      etats: Object.fromEntries(liste.map((e) => [e.id, evenements.etat(e)])), nbInscrits: Object.fromEntries(vus.map((e) => [e.id, evenements.inscrits(e.id).length])),
      message: { brouillon: 'Brouillon enregistré : ouvre-le ou modifie-le, puis mets-le en ligne quand tu veux.', publie: 'Challenge en ligne : sa bannière défile sur le profil et le classement.', modifie: 'Modifications enregistrées.', supprime: 'Brouillon supprimé.' }[req.query.fait] || null,
      erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null }));
  };
  app.get('/admin/evenements', (req, res) => { if (estAdmin(req, res, '/admin/evenements')) pageEvenementsCoach(req, res); });
  app.get('/admin/evenements/nouveau', (req, res) => {
    if (!estAdmin(req, res, '/admin/evenements/nouveau')) return;
    res.send(EV.pageNouvelEvenement(config, { espace: espaceDe(lireSession(req, config.secretApp)), erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null }));
  });
  app.get('/admin/evenements/:id', (req, res) => {
    if (!estAdmin(req, res, `/admin/evenements/${encodeURIComponent(req.params.id)}`)) return;
    const e = evenements.un(req.params.id);
    if (!e) return res.status(404).send(P.pageMessage(config, 'Introuvable', 'Cet événement n\'existe pas.', { lien: '/admin/evenements', texteLien: 'Événements' }));
    if (e.statut !== 'brouillon') return res.redirect(302, `/evenements/${e.id}`);
    res.send(EV.pageBrouillon(config, { espace: espaceDe(lireSession(req, config.secretApp)), e, bornes: evenements.bornes(), conditions: evenements.conditionsRemplies(e, []),
      erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null }));
  });
  // Les champs du formulaire (création et modification).
  function champsEvenement(b) {
    const image = (v) => { const n = String(v || '').split(',')[0].trim(); return n && parcours.cheminImage(n) ? n : null; };
    const conditions = Object.fromEntries(Object.keys(b).filter((k) => k.startsWith('cond_')).map((k) => [k.slice(5), b[k]]));
    const delais = b.attente_jours !== undefined || b.action === 'enregistrer' ? { attenteJours: b.attente_jours, dureeJours: b.duree_jours, indefinie: b.duree_indefinie === '1', heure: b.heure,
      gagnants: b.gagnants, paliers: Object.fromEntries(Object.keys(evenements.STATS).map((s) => [s, b[`palier_${s}`]])), enLigne: b.action === 'publier',
      couleurs: { texte: b.c_texte, fond: b.c_fond, fondu: b.c_fondu, halo: b.c_halo, bouton: b.c_bouton, effet: b.effet } } : {};
    return { titre: b.titre, description: b.description, objectif: b.objectif, banniere: image(b.banniere), affiche: image(b.affiche),
      couleur: b.couleur, debut: b.debut || '', fin: b.fin || '', conditions, stats: [].concat(b.stats || []), reglesPoints: b.regles_points, reglesValidation: b.regles_validation,
      badgeNom: b.badge_nom, badges: { or: image(b.badge_or), argent: image(b.badge_argent), bronze: image(b.badge_bronze) }, ...delais };
  }
  app.post('/admin/evenements', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/evenements')) return;
    const r = evenements.creer(champsEvenement(req.body || {}));
    if (r.brouillonGarde) return res.redirect(303, `/admin/evenements/${r.evenement.id}?erreur=${encodeURIComponent(`Enregistré en brouillon : ${r.erreur}`)}`);
    if (r.erreur) return res.redirect(303, `/admin/evenements/nouveau?erreur=${encodeURIComponent(r.erreur)}`);
    return res.redirect(303, r.evenement.statut === 'brouillon' ? `/admin/evenements?fait=brouillon` : '/admin/evenements?fait=publie');
  });
  // Modifier un challenge : un brouillon, ou un challenge en ligne tant que ses inscriptions sont ouvertes.
  app.get('/admin/evenements/:id/modifier', (req, res) => {
    if (!estAdmin(req, res, `/admin/evenements/${encodeURIComponent(req.params.id)}/modifier`)) return;
    const e = evenements.un(req.params.id);
    if (!e || !evenements.modifiable(e)) return res.redirect(303, `/admin/evenements?erreur=${encodeURIComponent('Ce challenge ne peut plus être modifié : les inscriptions sont closes.')}`);
    res.send(EV.pageNouvelEvenement(config, { espace: espaceDe(lireSession(req, config.secretApp)), e, erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null }));
  });
  app.post('/admin/evenements/:id/modifier', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/evenements')) return;
    const id = String(req.params.id);
    const r = evenements.modifier(id, champsEvenement(req.body || {}));
    if (r.brouillonGarde) return res.redirect(303, `/admin/evenements/${id}?erreur=${encodeURIComponent(`Enregistré en brouillon : ${r.erreur}`)}`);
    if (r.erreur) return res.redirect(303, `/admin/evenements/${encodeURIComponent(id)}/modifier?erreur=${encodeURIComponent(r.erreur)}`);
    return res.redirect(303, `/admin/evenements?fait=${r.evenement.statut === 'brouillon' ? 'brouillon' : req.body.action === 'publier' ? 'publie' : 'modifie'}`);
  });
  app.post('/admin/evenements/:id/publier', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/evenements')) return;
    const r = evenements.publier(req.params.id, String(req.body.debut || ''), String(req.body.fin || ''));
    res.redirect(303, r.erreur ? `/admin/evenements/${encodeURIComponent(req.params.id)}?erreur=${encodeURIComponent(r.erreur)}` : '/admin/evenements?fait=publie');
  });
  app.post('/admin/evenements/:id/banniere', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/evenements')) return;
    const n = String(req.body.banniere || '').split(',')[0].trim();
    if (n && parcours.cheminImage(n)) evenements.changerBanniere(req.params.id, n);
    res.redirect(303, `/evenements/${encodeURIComponent(req.params.id)}`);
  });
  app.post('/admin/evenements/:id/supprimer', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/evenements')) return;
    evenements.supprimerBrouillon(req.params.id);
    res.redirect(303, '/admin/evenements?fait=supprime');
  });
  app.post('/admin/evenements/:id/retirer', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/evenements')) return;
    evenements.retirer(req.params.id);
    res.redirect(303, '/admin/evenements');
  });
  // Le classement (top 100) : visible sans connexion ; les résultats viennent de Discord (Floh).
  app.get('/classement', (req, res) => {
    const session = lireSession(req, config.secretApp);
    const tri = req.query.vue === 'record' ? 'record' : 'total';
    const liste = tri === 'record'
      ? classement().map((m) => ({ ...m })).sort((a, b) => b.recordMois - a.recordMois || b.dollars - a.dollars || b.recordVues - a.recordVues).map((m, i) => ({ ...m, rang: i + 1 }))
      : classement();
    const moi = session ? liste.find((m) => m.id === session.id) : null;
    const actifs = evenements.actifs().map((e) => ({ ...e, etat: evenements.etat(e), nb: evenements.inscrits(e.id).length }));
    const choisi = req.query.vue === 'evenement' ? (actifs.find((e) => String(e.id) === String(req.query.e)) || actifs.find((e) => e.etat === 'en_cours') || actifs[0]) : null;
    res.send(T.pageClassement(config, { espace: espaceDe(session), top: liste.slice(0, 100), total: liste.length, monRang: moi ? moi.rang : null,
      totalRevenus: liste.reduce((t, m) => t + m.revenus, 0), totalMembres: liste.length,
      evenements: actifs, evenementChoisi: choisi, classements: choisi ? classementsDe(choisi) : {}, moi: session ? session.id : null, tri }));
  });
  // Profil d'un membre du top 100 (le sien, ou n'importe lequel pour le coach).
  app.get('/classement/:id', (req, res) => {
    const session = lireSession(req, config.secretApp);
    const liste = classement();
    const m = liste.find((x) => x.id === req.params.id);
    // Hors du top 100 : visible quand il a des trophées (le bouton « Voir tous les trophées » de Floh y mène).
    if (!m || (m.rang > 100 && !trophees.obtenus(m.id).length && (!session || (session.id !== m.id && session.id !== config.discord.adminId)))) {
      res.status(404).send(P.pageMessage(config, 'Profil privé', 'Seuls les profils du top 100 sont visibles.', { lien: '/classement', texteLien: 'Classement' }));
      return;
    }
    const p = parcours.get(m.id) || { discord_id: m.id, pseudo: m.pseudo };
    const moi = session ? parcours.get(session.id) : null;
    const concurrence = moi ? communaute.concurrents(session.id).find((c) => c.autre === m.id) : null;
    const relation = moi && !moi.retire_le && session.id !== m.id && parcours.get(m.id) ? {
      suit: communaute.suit(session.id, m.id), concurrent: Boolean(concurrence), concurrenceId: concurrence && concurrence.id,
      peutDefier: communaute.peutConcourir(session.id) && communaute.peutConcourir(m.id),
      message: { suivi: 'Tu le suis : tu recevras ses nouveaux résultats.', retire: 'Tu ne le suis plus.', defi: 'Invitation envoyée : Floh le prévient.' }[req.query.fait],
      erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null } : null;
    // Les chiffres viennent des résultats validés sur Discord.
    const stats = { ...(suivi.stats(m.id) || {}), revenusTotal: m.dollars, vues: m.vues, abonnes: m.abonnes };
    res.send(PF.pageProfilPublic(config, { espace: espaceDe(session), parcours: p, nom: m.nom, avatar: m.avatar, role: m.elite ? 'elite' : 'membre',
      stats, jours: m.jours, chaine: m.chaine, trophees: parcours.get(m.id) ? trophees.obtenus(m.id) : [], totalTrophees: trophees.TROPHEES.length,
      tableau: suivi.tableau(m.id), relation, vueCoach: Boolean(session && session.id === config.discord.adminId), badges: evenements.badgesDe(m.id) }));
  });

  // Floh envoie les résultats validés sur Discord (clé secrète partagée, FLOH_CLE).
  const cleFloh = (req, res) => {
    const cle = config.flohCle;
    const donnee = String(req.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!cle || donnee.length !== cle.length || !require('crypto').timingSafeEqual(Buffer.from(donnee), Buffer.from(cle))) { res.status(401).json({ erreur: 'clé invalide' }); return false; }
    return true;
  };
  const pourFloh = (t) => ({ discord_id: t.discord_id, message_id: t.message_id, cle: t.cle, titre: t.titre, action: CT.actionDe(t), carte: CT.lienCarte(t.cle) });
  app.post('/api/floh/resultats', express.json({ limit: '2mb' }), (req, res) => {
    if (!cleFloh(req, res)) return;
    const liste = Array.isArray(req.body && req.body.resultats) ? req.body.resultats : [];
    classementCache = { t: 0, v: null };
    // Synchro complète : les trophées gagnés entre-temps sont donnés sans fenêtre ; ils attendent /trophees-anciens sur Discord.
    if (req.body && req.body.complet) {
      const r = resultatsDiscord.synchroniser(liste);
      for (const id of new Set(liste.map((x) => String(x && x.discord_id || '')).filter(Boolean))) trophees.verifier(id, { vu: true });
      return res.json(r);
    }
    // Un résultat validé (ou corrigé) : les trophées qu'il débloque reviennent à Floh, qui les annonce dans le salon win
    // (comptés comme annoncés) ; un trophée porté par un autre résultat attend /trophees-anciens.
    const nouveaux = [];
    const retour = liste.map((r) => {
      const x = resultatsDiscord.recevoir(r);
      if (x.resultat) {
        const id = x.resultat.discord_id;
        const n = trophees.verifier(id);
        if (n.length && parcours.get(id)) prevenir('trophees', parcours.get(id), n);
        const ici = n.filter((t) => t.message_id === x.resultat.message_id).map((t) => ({ ...t, discord_id: id }));
        trophees.annonces(ici);
        nouveaux.push(...ici.map(pourFloh));
      }
      return x;
    });
    res.json({ recus: retour.filter((x) => !x.erreur).length, erreurs: retour.filter((x) => x.erreur).map((x) => x.erreur), trophees: nouveaux });
  });
  // Les trophées pas encore annoncés sur Discord (anciens résultats) : Floh les annonce avec /trophees-anciens, puis confirme.
  app.get('/api/floh/trophees', (req, res) => {
    if (!cleFloh(req, res)) return;
    res.json({ trophees: trophees.aAnnoncer().map(pourFloh) });
  });
  app.post('/api/floh/trophees/annonces', express.json(), (req, res) => {
    if (!cleFloh(req, res)) return;
    const liste = (Array.isArray(req.body && req.body.trophees) ? req.body.trophees : []).slice(0, 500).filter((x) => x && x.discord_id && x.cle);
    trophees.annonces(liste);
    res.json({ ok: liste.length });
  });
  // La carte d'un trophée (PNG carré) : la même sur Discord et sur le site.
  app.get('/trophees/cartes.png', (req, res) => {
    const png = CT.pngPlanche(String(req.query.c || '').split(',').map((x) => x.trim()).filter(Boolean));
    if (!png) return res.status(404).end();
    res.set('Cache-Control', 'public, max-age=86400').type('png').send(png);
  });
  app.get('/trophees/carte/:cle.png', (req, res) => {
    let png = null;
    try { png = CT.pngCarte(String(req.params.cle)); } catch (e) { console.error('Carte de trophée', e.message); return res.status(500).end(); }
    if (!png) return res.status(404).end();
    res.set('Cache-Control', 'public, max-age=86400').type('png').send(png);
  });

  // ================= Notifications : Bob ou l'application =================
  app.get('/notifications', (req, res) => {
    const session = connecte(req, res, '/notifications', 'Notifications');
    if (!session) return;
    const onglet = ['rappels', 'reglages'].includes(req.query.onglet) ? req.query.onglet : 'notifications';
    // Le coach : Notifications (journal de Bob) et Mes rappels ; les réglages de l'application à part.
    if (session.id === config.discord.adminId && onglet !== 'reglages') {
      const espace = espaceDe(session);
      // Les non lues en haut (les plus récentes d'abord), puis celles déjà ouvertes.
      // Seulement celles à lire ; les lues sont dans les archives (les plus récentes en haut).
      const archives = req.query.archives === '1';
      const notifications = onglet === 'notifications' ? (archives ? notifsAdmin.archives() : notifsAdmin.nonLuesListe(300)) : [];
      // Le coach lit chaque notification une à une : seule l'ouverture d'une notification la marque lue.
      const nonLues = notifsAdmin.nonLues();
      return res.send(N.pageNotificationsAdmin(config, { espace, onglet, notifications, nonLues, archives,
        rappels: notifsAdmin.rappels(), modeles: notifsAdmin.MODELES, JOURS: notifsAdmin.JOURS, pagesRappel: notifsAdmin.PAGES_RAPPEL,
        message: { ajoute: 'Rappel ajouté : Floh te l\'enverra à l\'heure choisie.', supprime: 'Rappel supprimé.' }[req.query.fait],
        erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null }));
    }
    if (onglet === 'notifications' && session.id !== config.discord.adminId) {
      const liste = notifsAdmin.listeMembre(session.id);
      notifsAdmin.toutLuMembre(session.id);
      return res.send(N.pageNotificationsMembre(config, { espace: espaceDe(session), notifications: liste }));
    }
    res.send(N.pageNotifications(config, { espace: espaceDe(session), clePublique: push.clePublique(), canal: push.canal(session.id),
      appareils: push.abonnements(session.id) }));
  });
  // Mes rappels (coach).
  app.post('/admin/rappels', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/notifications?onglet=rappels')) return;
    const r = notifsAdmin.creer({ texte: req.body.texte, frequence: req.body.frequence, jours: req.body.jours, date: req.body.date, heure: req.body.heure, page: req.body.page || null });
    res.redirect(303, `/notifications?onglet=rappels&${r.erreur ? `erreur=${encodeURIComponent(r.erreur)}` : 'fait=ajoute'}`);
  });
  app.post('/admin/rappels/:id/supprimer', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/notifications?onglet=rappels')) return;
    notifsAdmin.supprimer(req.params.id);
    res.redirect(303, '/notifications?onglet=rappels&fait=supprime');
  });
  app.post('/admin/rappels/:id/basculer', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/notifications?onglet=rappels')) return;
    notifsAdmin.basculer(req.params.id);
    res.redirect(303, '/notifications?onglet=rappels');
  });
  const apiNotif = (chemin, action) => app.post(chemin, json, async (req, res) => {
    const session = lireSession(req, config.secretApp);
    if (!session) return res.status(401).json({ erreur: 'Ta connexion a expiré. Recharge la page.' });
    try {
      const r = await action(session, req.body || {});
      if (r && r.erreur) return res.status(400).json(r);
      return res.json({ ok: true, ...(r || {}) });
    } catch (err) {
      console.error('[notifications]', err.message);
      return res.status(500).json({ erreur: 'Erreur, réessaie.' });
    }
  });
  apiNotif('/api/notifications/abonnement', async (session, b) => push.abonner(session.id, b.abonnement, b.appareil));
  apiNotif('/api/notifications/desabonnement', async (session, b) => {
    push.desabonner(session.id, b.endpoint);
    if (!push.abonnements(session.id).length) push.choisirCanal(session.id, 'bob'); // plus d'appareil : Bob reprend
    return {};
  });
  apiNotif('/api/notifications/canal', async (session, b) => push.choisirCanal(session.id, String(b.canal || '')));
  apiNotif('/api/notifications/test', async (session, b) => {
    // Avec endpoint : seulement ce téléphone (diagnostic) ; la réponse d'Apple / Google pour chaque appareil.
    const r = await push.envoyerDetaille(session.id, { titre: 'Notification test', corps: 'Si tu lis ceci sur ton téléphone, les notifications marchent.', url: '/notifications', tag: `test-${Date.now()}` },
      { endpoint: b && b.endpoint ? String(b.endpoint) : null });
    return { appareils: r.filter((x) => x.ok).length, details: r };
  });
  // La clé publique (pour réabonner un téléphone tout seul, à chaque ouverture de l'application).
  app.get('/api/notifications/cle', (req, res) => {
    const session = lireSession(req, config.secretApp);
    if (!session || !push) return res.status(401).json({});
    res.json({ cle: push.clePublique(), connus: push.abonnements(session.id).map((a) => a.endpoint) });
  });

  // ================= Accueil des nouveaux membres =================
  app.get('/bienvenue', (req, res) => {
    const session = connecte(req, res, '/bienvenue', 'Bienvenue');
    if (!session) return;
    if (session.id === config.discord.adminId) { res.redirect(302, '/admin/a-traiter'); return; }
    res.send(A.pageAccueilMembre(config, { espace: espaceDe(session), session, profil: qProfils.get.get(session.id), clePublique: push.clePublique(),
      canal: push.canal(session.id), suite: accueilDe(session, { avecAccueil: false }) || '/space' }));
  });
  apiNotif('/api/bienvenue/infos', async (session, b) => {
    const prenom = String(b.prenom || '').trim().slice(0, 40);
    const pays = String(b.pays || '').trim().slice(0, 60);
    if (prenom.length < 2) return { erreur: 'Écris ton prénom.' };
    if (pays.length < 2) return { erreur: 'Écris ton pays.' };
    const fuseau = require('./coaching').fuseauValide(b.fuseau) ? String(b.fuseau) : null;
    qProfils.infos.run(session.id, prenom, pays, fuseau, new Date().toISOString());
    if (fuseau) coaching.majFuseau(session.id, fuseau, session.pseudo);
    return {};
  });
  apiNotif('/api/bienvenue/fini', async (session) => { qProfils.fini.run(session.id, new Date().toISOString(), new Date().toISOString()); return {}; });

  // ================= Paiements (Community et Elite) =================

  // Toutes les pages sauf l'accueil : connexion avec le compte Discord obligatoire.
  function connecte(req, res, retour, message) {
    const session = lireSession(req, config.secretApp);
    if (session) return session;
    res.send(E.pageConnexionRequise(config, { retour: retourSur(retour || req.originalUrl, '/space'), message, appareil: reconnexion(req) }));
    return null;
  }
  // Abonnement de cette offre déjà relié au compte Discord connecté.
  const abonnementDe = (session, offre) => (session ? commandes.membresParDiscord(session.id).find((x) => x.programme === offre.id) || null : null);

  async function lancerPaiement(req, res, { offre, type, page, invitationToken, session }) {
    const valeurs = lireFormulaire(req.body);
    const parDiscord = abonnementDe(session, offre);
    // Renouvellement : l'abonnement est retrouvé par le lien personnel (ancien) ou par le compte Discord connecté.
    const emailConnu = type === 'renouvellement' ? (lireJetonMembre(valeurs.m, config.secretApp) || (parDiscord && parDiscord.email) || null) : null;
    if (emailConnu) valeurs.email = emailConnu;
    const refus = (erreur, statut = 400) => res.status(statut).send(page({ erreur, valeurs, emailVerrouille: Boolean(emailConnu) }));
    if (valeurs.nom.length < 2) return refus('Entre ton nom.');
    if (!EMAIL_REGEX.test(valeurs.email)) return refus("L'email n'est pas valide.");
    const membre = commandes.membre(offre.id, valeurs.email);
    if (type === 'inscription' && parDiscord && commandes.peutRenouveler(offre.id, parDiscord.email)) {
      return refus(`Ton compte Discord a déjà un accès actif. <a href="${offre.base}/renouveler">Renouvelle ton abonnement ici</a>.`, 409);
    }
    if (type === 'inscription' && membre && commandes.peutRenouveler(offre.id, valeurs.email)) {
      return refus(`Cet email a déjà un accès actif. <a href="${P.echapper(lienRenouvellement(config, offre.id, valeurs.email))}">Renouvelle ton abonnement ici</a>.`, 409);
    }
    if (type === 'renouvellement' && !commandes.peutRenouveler(offre.id, valeurs.email)) {
      return refus(membre
        ? `Ton accès est terminé : tu es maintenant membre Free. Pour revenir, <a href="${community.base}/paiement">rejoins ${P.echapper(community.nom)}</a>.`
        : `Aucun abonnement actif pour cet email. Utilise l'email de ton inscription.`, 404);
    }
    if (Number(commandes.montantPour(offre.id, type, valeurs.email, session && session.id)) <= 0) {
      return refus('Ta réduction 10K Club couvre tout le mois : tu n\'as rien à payer, ton accès se prolonge tout seul.', 409);
    }
    try {
      const { urlPaiement } = await commandes.demarrer({
        programme: offre.id, type, ...valeurs, invitationToken, discordId: session && session.id, discordPseudo: session && session.pseudo,
      });
      return res.redirect(303, urlPaiement);
    } catch (err) {
      console.error('[paiement]', err.message);
      return refus('Le paiement ne peut pas démarrer pour le moment. Réessaie dans un instant.', 502);
    }
  }

  // Paiement mensuel par carte : lien Whop de l'offre, ou lien réduit (−50 %, −75 %) si le membre a appliqué son code.
  function lienCarteMensuel(offre, pct) {
    const r = config.reductions || {};
    // Avec une réduction, jamais le lien plein tarif : sans lien réduit réglé, la carte n'est pas proposée.
    if (pct >= 100) return '';
    if (pct >= 75) return r.lienCarte75 || '';
    if (pct >= 50) return r.lienCarte50 || '';
    if (pct >= 25) return r.lienCarte25 || '';
    return offre.id === 'elite' ? (offre.lienCarteMensuel || '') : (offre.lienCarte || '');
  }
  const pageMensuelle = (offre, session, o = {}) => {
    const pct = commandes.reductionPour(session && session.id, offre.id);
    return P.pageFormulaire(config, { offre, type: 'renouvellement', lienCarte: lienCarteMensuel(offre, pct), reduction: pct,
      action: `${offre.base}/renouveler`, ...o });
  };

  function formulaireRenouvellement(offre) {
    return (req, res) => {
      const session = connecte(req, res, undefined, `Renouveler ${offre.nom}`);
      if (!session) return;
      const email = lireJetonMembre(req.query.m, config.secretApp);
      const m = email ? commandes.membre(offre.id, email) : abonnementDe(session, offre);
      const valeurs = m ? { nom: m.nom, email: m.email, telephone: m.telephone, m: req.query.m } : {};
      const montant = commandes.montantPour(offre.id, 'renouvellement', m ? m.email : '', session.id);
      if (Number(montant) <= 0) {
        return res.send(P.pageMessage(config, 'Rien à payer', 'Ta réduction 10K Club couvre tout le mois : ton accès se prolonge tout seul.',
          { lien: espaceDe_(session) || '/space', texteLien: 'Mon espace' }));
      }
      res.send(pageMensuelle(offre, session, { valeurs, emailVerrouille: Boolean(m), montant }));
    };
  }

  // ---- Community ----
  const community = config.offres.community;
  // Accueil : la seule page ouverte à tous. Son but : faire entrer sur le Discord.
  // overmaxx.online : la page de vente (la VSL et « Rejoindre »), pour tout le monde, connecté ou non.
  app.get('/', (req, res) => res.send(P.pageVente(config)));
  // « Rejoindre » : les 2 offres et leurs prix (accompagnement Elite, formation Space), puis le Discord gratuit.
  app.get('/form', (req, res) => res.send(P.pageOffres(config)));
  // Les membres : leur entrée sur la plateforme (connexion, puis leur espace).
  app.get('/space', (req, res) => {
    const session = lireSession(req, config.secretApp);
    res.send(P.pageBienvenue(config, session ? { pseudo: session.pseudo || 'toi', espace: accueilDe(session) } : { appareil: reconnexion(req) }));
  });
  // Pages de présentation (publiques) : la vidéo, puis « Rejoindre » (connexion Discord, puis paiement ou candidature).
  app.get('/rejoindre/community', (req, res) => res.send(P.pagePresentation(config, 'community')));
  app.get('/rejoindre/elite', (req, res) => res.send(P.pagePresentation(config, 'elite')));
  app.get('/community', (req, res) => {
    const session = connecte(req, res, '/community', community.nom);
    if (!session) return;
    // Déjà membre (Community active, Elite, accompagnement) : pas de nouveau paiement, son espace.
    const ici = espaceDe_(session);
    if (ici && !ici.endsWith('/candidature')) {
      return res.send(P.pageMessage(config, 'Tu es déjà membre', 'Ton accès Overmaxx est déjà actif : pas besoin de payer à nouveau.', { lien: ici, texteLien: 'Mon espace' }));
    }
    const pct = commandes.reductionPour(session.id);
    res.send(P.pageAccueil(config, community, { reduction: pct, montant: commandes.montantPour('community', 'inscription', '', session.id), lienCarte: lienCarteMensuel(community, pct) }));
  });
  const pageSpace = (session, o = {}) => {
    const pct = commandes.reductionPour(session && session.id);
    return P.pageFormulaire(config, { offre: community, type: 'inscription', retour: '/community', reduction: pct,
      montant: commandes.montantPour('community', 'inscription', '', session && session.id), lienCarte: lienCarteMensuel(community, pct), ...o });
  };
  app.get('/community/paiement', (req, res) => {
    const session = connecte(req, res, '/community/paiement', community.nom);
    if (session) res.send(pageSpace(session));
  });
  app.post('/community/paiement', formulaire, (req, res) => {
    const session = connecte(req, res, '/community/paiement', community.nom);
    if (!session) return undefined;
    return lancerPaiement(req, res, {
      offre: community, type: 'inscription', session,
      page: (o) => pageSpace(session, o),
    });
  });
  app.get('/community/renouveler', formulaireRenouvellement(community));
  app.post('/community/renouveler', formulaire, (req, res) => {
    const session = connecte(req, res, '/community/renouveler', `Renouveler ${community.nom}`);
    if (!session) return undefined;
    return lancerPaiement(req, res, {
      offre: community, type: 'renouvellement', session,
      page: (o) => pageMensuelle(community, session, o),
    });
  });
  // Anciennes adresses
  app.get('/paiement', (req, res) => res.redirect(301, '/community/paiement'));
  app.get('/renouveler', (req, res) => res.redirect(301, `/community/renouveler${req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''}`));

  // ---- Elite ----
  const elite = config.offres.elite;
  app.get('/coaching/elite', (req, res) => {
    if (estLeCoach(lireSession(req, config.secretApp))) return res.redirect(302, '/admin/candidatures');
    // Candidat validé (et pas encore payé) : directement le paiement, plus le formulaire.
    const { c } = candidatureDe(req);
    if (c && c.statut === 'valide' && c.invitation_token) {
      const inv = commandes.invitation(c.invitation_token);
      if (inv && !inv.utilisee_le) return res.redirect(302, `${elite.base}/paiement/${c.invitation_token}`);
    }
    // Déjà candidat (formulaire envoyé, même suivi par le seul cookie de candidature) : on montre où il en est.
    if (c && c.statut !== 'formulaire') return res.redirect(302, `${config.offres.elite.base}/candidature`);
    // Le formulaire est public : la connexion Discord vient après.
    return res.send(E.pageEliteCandidature(config));
  });
  function invitationValide(req, res, session) {
    const inv = commandes.invitation(req.params.token);
    if (!inv) { res.status(404).send(P.pageMessage(config, 'Lien invalide', 'Ce lien de paiement n\'existe pas.', { lien: elite.base, texteLien: 'Découvrir l\'Elite' })); return null; }
    if (inv.utilisee_le) { res.status(410).send(P.pageMessage(config, 'Lien déjà utilisé', 'Ce lien personnel a déjà servi à un paiement.', { lien: elite.base, texteLien: 'Retour' })); return null; }
    // Lien né d'une candidature : réservé au compte Discord du candidat.
    const c = candidatures ? commandes.db.prepare('SELECT discord_id, pseudo FROM candidatures WHERE invitation_token = ?').get(inv.token) : null;
    if (c && session && c.discord_id !== session.id) {
      res.status(403).send(P.pageMessage(config, 'Lien réservé', `Ce lien de paiement est réservé au compte Discord de ${c.pseudo || 'son candidat'}. Connecte-toi avec ce compte.`,
        { lien: '/deconnexion?autre=1', texteLien: 'Changer de compte' }));
      return null;
    }
    return inv;
  }
  app.get('/coaching/elite/paiement/:token', (req, res) => {
    const session = connecte(req, res, undefined, elite.nom);
    if (!session || !invitationValide(req, res, session)) return;
    res.send(P.pageFormulaire(config, { offre: elite, type: 'inscription', action: `${elite.base}/paiement/${req.params.token}`, lienCarte: elite.lienCarte }));
  });
  // L'accompagnement se paie uniquement par carte (Whop) : plus de paiement mobile money.
  app.post('/coaching/elite/paiement/:token', (req, res) => res.redirect(303, `${elite.base}/paiement/${encodeURIComponent(req.params.token)}`));
  // Elite : 497 € pour 2 mois, puis 30 €/mois pour garder le rôle Elite (sans suivi).
  app.get('/coaching/elite/renouveler', formulaireRenouvellement(elite));
  app.post('/coaching/elite/renouveler', (req, res) => res.redirect(303, `${elite.base}/renouveler`));

  // ---- Réductions de club ----
  // GOAT −50 %, 5K Club −75 %, 10K Club −100 % sur chaque mois. Le membre reçoit un code personnel (Floh le mentionne
  // dans le salon des wins avec ce lien) ; il l'applique ici une fois, la réduction vaut ensuite pour tous ses mois.
  const PALIERS = [['10k', '10K Club'], ['5k', '5K Club'], ['goat', 'GOAT']];
  function etatReduction(session) {
    let club = null;
    try { const c = (resultatsDiscord.classement().find((x) => x.id === session.id) || {}).club; club = c ? c.code : null; } catch { club = null; }
    const palier = PALIERS.find(([c]) => c === club);
    const code = palier ? commandes.codeReduction(session.id, palier[0]) : null;
    const abonnements = commandes.membresParDiscord(session.id).filter((x) => x.statut === 'actif');
    return { club: palier ? { code: palier[0], nom: palier[1], pourcentage: code.pourcentage } : null, code,
      pourcentage: commandes.reductionPour(session.id), abonnements, gains: commandes.gainsDe(session.id) };
  }
  // Un gain de concours, créé par Floh quand le concours se termine : le code arrive dans le salon winners-deal.
  app.post('/api/floh/gain', express.json(), (req, res) => {
    if (!cleFloh(req, res)) return;
    const b = req.body || {};
    const c = commandes.creerGain(b.discord_id, { pourcentage: b.pourcentage, mois: b.mois, source: b.source, libelle: b.libelle });
    if (!c) return res.status(400).json({ erreur: 'gain invalide' });
    res.json({ code: c.code, applique: Boolean(c.applique_le), lien: `${config.baseUrl}/reduction?code=${encodeURIComponent(c.code)}` });
  });
  app.get('/reduction', (req, res) => {
    const session = connecte(req, res, req.originalUrl.startsWith('/reduction') ? req.originalUrl : '/reduction', 'Ta réduction');
    if (!session) return;
    res.send(P.pageReduction(config, { ...etatReduction(session), prix: (o) => commandes.montantPour(o.id, 'renouvellement', '', session.id) }));
  });
  app.post('/reduction', formulaire, (req, res) => {
    const session = connecte(req, res, '/reduction', 'Ta réduction de club');
    if (!session) return;
    const r = commandes.appliquerCode((req.body && req.body.code) || '', session.id);
    const etat = etatReduction(session);
    res.status(r.ok ? 200 : 400).send(P.pageReduction(config, { ...etat, prix: (o) => commandes.montantPour(o.id, 'renouvellement', '', session.id),
      erreur: r.ok ? null : r.raison, applique: r.ok ? (r.code && r.code.mois ? 'gain' : true) : false }));
  });

  // ---- Suivi du paiement ----
  app.get('/confirmation/:ref', async (req, res) => {
    const { ref } = req.params;
    if (!REF_REGEX.test(ref)) return introuvable(res);
    const details = commandes.details(ref);
    if (!details) return introuvable(res);
    try { await commandes.etat(ref); } catch (err) { console.error('[confirmation]', err.message); }
    return res.send(P.pageConfirmation(config, { ref, type: details.type, details }));
  });

  app.get('/api/commandes/:ref', async (req, res) => {
    const { ref } = req.params;
    if (!REF_REGEX.test(ref)) return res.status(404).json({ etat: 'introuvable' });
    try {
      const e = await commandes.etat(ref);
      const reponse = { etat: e.etat, reessayable: Boolean(e.reessayable) };
      if (e.etat === 'confirme') reponse.redirection = e.type === 'inscription' ? `/acces/${ref}` : `/renouvele/${ref}`;
      return res.json(reponse);
    } catch (err) {
      console.error('[api/commandes]', err.message);
      return res.json({ etat: 'en_attente' });
    }
  });

  // Le membre a donné un autre email à Whop : il le corrige lui-même (connecté avec Discord).
  const membresSansWhop = (session) => commandes.membresParDiscord(session.id)
    .filter((x) => x.statut === 'actif' && !x.whop_membership_id && new Date(x.acces_jusqu_au) > new Date());
  app.get('/acces/email-whop', (req, res) => {
    const session = connecte(req, res, '/acces/email-whop', 'Accès à la formation');
    if (!session) return;
    const membres = membresSansWhop(session);
    res.send(P.pageEmailWhop(config, { membres, valeur: (membres[0] && membres[0].email_whop) || '' }));
  });
  app.post('/acces/email-whop', formulaire, (req, res) => {
    const session = connecte(req, res, '/acces/email-whop', 'Accès à la formation');
    if (!session) return undefined;
    const membres = membresSansWhop(session);
    const email = String(req.body.email || '').trim().toLowerCase().slice(0, 200);
    const refus = (erreur) => res.status(400).send(P.pageEmailWhop(config, { membres, erreur, valeur: email }));
    if (!membres.length) return res.send(P.pageEmailWhop(config, { membres }));
    if (!EMAIL_REGEX.test(email)) return refus('L\'email n\'est pas valide.');
    // Pas l'email d'un autre membre : sa demande Whop doit rester la sienne.
    const pris = commandes.db.prepare('SELECT discord_id FROM membres WHERE (email = ? OR email_whop = ?) AND (discord_id IS NULL OR discord_id != ?)').get(email, email, session.id);
    if (pris) return refus('Cet email est déjà utilisé par un autre membre. Écris celui que tu as donné à Whop.');
    const maj = commandes.db.prepare('UPDATE membres SET email_whop = ?, maj_le = ? WHERE id = ?');
    for (const m of membres) maj.run(email === m.email ? null : email, new Date().toISOString(), m.id);
    return res.send(P.pageEmailWhop(config, { fait: email }));
  });

  app.get('/acces/:ref', async (req, res) => {
    const { ref } = req.params;
    if (!REF_REGEX.test(ref)) return introuvable(res);
    try {
      const e = await commandes.etat(ref);
      if (e.etat !== 'confirme' || e.type !== 'inscription') return res.redirect(303, `/confirmation/${ref}`);
      const offre = config.offres[e.programme];
      let lienWhop = `https://whop.com/checkout/${offre.whopPlanId}`;
      try { lienWhop = await whop.lienOffre(offre.whopPlanId); } catch (err) { console.warn('[acces] lien Whop :', err.message); }
      const erreurDiscord = req.query.discord === 'erreur' ? 'La connexion Discord n\'a pas abouti. Réessaie.' : null;
      return res.send(P.pageGuide(config, {
        offre, ref, membre: e.membre, lienWhop, discordLie: Boolean(e.membre.discord_id), erreurDiscord,
        lienDiscord: lienDiscord({ but: 'lier', ref }, { rejoindre: true }), codeLiaison: e.codeLiaison,
      }));
    } catch (err) {
      console.error('[acces]', err.message);
      return res.status(502).send(P.pageMessage(config, 'Un instant…', 'Ton paiement est bien enregistré. Recharge la page dans quelques secondes.', { lien: `/acces/${ref}`, texteLien: 'Recharger' }));
    }
  });

  app.get('/renouvele/:ref', async (req, res) => {
    const { ref } = req.params;
    if (!REF_REGEX.test(ref)) return introuvable(res);
    try {
      const e = await commandes.etat(ref);
      if (e.etat !== 'confirme' || e.type !== 'renouvellement') return res.redirect(303, `/confirmation/${ref}`);
      const offre = config.offres[e.programme];
      let lienWhop = `https://whop.com/checkout/${offre.whopPlanId}`;
      try { lienWhop = await whop.lienOffre(offre.whopPlanId); } catch { /* lien par défaut */ }
      return res.send(P.pageRenouvele(config, {
        accesJusquAu: e.accesJusquAu, whopARejoindre: Boolean(e.membre && !e.membre.whop_membership_id), lienWhop, email: e.email,
      }));
    } catch (err) {
      console.error('[renouvele]', err.message);
      return res.redirect(303, `/confirmation/${ref}`);
    }
  });

  // ================= Discord =================

  app.get('/discord/lier/:ref', (req, res) => {
    const { ref } = req.params;
    const d = REF_REGEX.test(ref) && commandes.details(ref);
    if (!d || !config.oauthActif) return res.redirect(303, d ? `/acces/${ref}` : '/community');
    return res.redirect(302, oauth.urlAutorisation({ but: 'lier', ref }, { rejoindre: true }));
  });

  app.get('/discord/candidature', (req, res) => {
    if (!config.oauthActif) return res.status(503).send(P.pageMessage(config, 'Bientôt disponible', 'La connexion Discord n\'est pas encore configurée.'));
    return res.redirect(302, oauth.urlAutorisation({ but: 'candidat' }, { rejoindre: true }));
  });

  // Deux sessions dans le même navigateur : le site répond aussi sur www.<domaine>, qui garde sa propre connexion
  // (les cookies sont propres à chaque adresse). Ex. : le compte coach sur overmaxx.online, le compte test sur www.overmaxx.online.
  const hoteBase = (() => { try { return new URL(config.baseUrl).host; } catch { return ''; } })();
  const hoteSecond = hoteBase.split('.').length === 2 ? `www.${hoteBase}` : null;
  const baseDe = (req) => { const h = String(req.get('host') || ''); return hoteSecond && h === hoteSecond ? `https://${hoteSecond}` : config.baseUrl; };
  app.get('/autre-compte', (req, res) => {
    if (!hoteSecond) return res.redirect(302, '/connexion?retour=%2Fapp');
    const ici = String(req.get('host') || '');
    res.redirect(302, `https://${ici === hoteSecond ? hoteBase : hoteSecond}/connexion?retour=%2Fapp`);
  });
  app.get('/connexion', (req, res) => {
    const retour = retourSur(req.query.retour, '/app');
    // Déjà connecté : directement son espace.
    if (retour === '/app' && lireSession(req, config.secretApp)) return res.redirect(302, '/app');
    return res.send(E.pageConnexionRequise(config, { retour, appareil: reconnexion(req) }));
  });
  // Appareil reconnu : un bouton, et la session se rouvre.
  app.post('/connexion/appareil', formulaire, (req, res) => {
    const retour = retourSur(String(req.body.retour || ''), '/app');
    const a = lireAppareil(req, config.secretApp);
    if (!a) return res.redirect(303, `/connexion?retour=${encodeURIComponent(retour)}`);
    ouvrirSession(res, a, config);
    apresConnexion(a, retour);
    return res.redirect(303, retour);
  });
  // « Ce n'est pas toi ? » : l'appareil est oublié, on se connecte avec un autre compte.
  app.get('/connexion/oublier', (req, res) => {
    fermerSession(res);
    oublierAppareil(res);
    res.redirect(302, `/connexion?retour=${encodeURIComponent(retourSur(req.query.retour, '/app'))}`);
  });
  const apresConnexion = (u, retour) => {
    if (candidatures && retour.startsWith(`${config.offres.elite.base}/candidature`)) candidatures.demarrer(u.id, u.pseudo);
  };

  // Codes de connexion : Bob envoie aussi un code à 6 chiffres. Tapé sur l'appareil qui l'a demandé (l'application
  // installée comprise), il connecte cet appareil-là. Valable 10 minutes, 3 essais ; 10 erreurs par jour et par compte au plus.
  // Le même bon code renvoyé juste après (double envoi du formulaire, remplissage automatique) reconnecte sans erreur.
  const codesConnexion = new Map();
  const empreinteCode = (demande, code) => crypto.createHmac('sha256', config.secretApp).update(`code:${demande}:${code}`).digest();
  function nouveauCode(id, retour) {
    const t = Date.now();
    for (const [k, v] of codesConnexion) if (v.expire < t || (v.utilise && t - v.utilise > 2 * 60 * 1000)) codesConnexion.delete(k);
    const demande = crypto.randomBytes(18).toString('base64url');
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    codesConnexion.set(demande, { id, pseudo: null, retour, empreinte: empreinteCode(demande, code), expire: t + 10 * 60 * 1000, essais: 0 });
    return { demande, code };
  }

  // Anti-abus : 8 demandes par quart d'heure et par adresse IP, 3 boutons par demi-heure pour un même compte Discord.
  const demandesConnexion = { ip: new Map(), compte: new Map() };
  function depasse(table, cle, max, fenetreMs) {
    const t = Date.now();
    const liste = (table.get(cle) || []).filter((x) => t - x < fenetreMs);
    if (liste.length >= max) return true;
    liste.push(t);
    table.set(cle, liste);
    if (table.size > 5000) table.clear();
    return false;
  }
  app.post('/connexion/pseudo', formulaire, async (req, res) => {
    const retour = retourSur(String(req.body.retour || ''), '/space');
    const pseudo = String(req.body.pseudo || '').trim().replace(/^@/, '').slice(0, 40);
    const page = (o, statut = 400) => res.status(statut).send(E.pageConnexionRequise(config, { retour, pseudo, ...o }));
    if (pseudo.length < 2) return page({ erreur: 'Écris ton pseudo Discord.' });
    if (depasse(demandesConnexion.ip, req.ip || 'inconnue', 8, 15 * 60 * 1000)) return page({ erreur: 'Trop d\'essais. Réessaie dans un quart d\'heure.' }, 429);
    if (!bob || !bob.envoyerConnexion) return page({ erreur: 'La connexion est indisponible pour le moment. Réessaie dans un instant.' }, 503);
    try {
      const id = await bob.idDepuisPseudo(pseudo);
      if (!id) {
        return page({ introuvable: true, erreur: 'Ce pseudo n\'est pas sur le serveur Overmaxx. Vérifie l\'orthographe (le petit nom sous ton nom, dans ton profil Discord), ou rejoins d\'abord le serveur.' }, 404);
      }
      if (depasse(demandesConnexion.compte, id, 3, 30 * 60 * 1000)) return page({ erreur: 'Floh t\'a déjà envoyé plusieurs codes : regarde sur Discord, ou réessaie dans une demi-heure.' }, 429);
      const { demande, code } = nouveauCode(id, retour);
      const r = await bob.envoyerConnexion(id, retour, pseudo, { code, base: baseDe(req) });
      if (!r.ok) {
        codesConnexion.delete(demande);
        return page({ erreur: 'Floh n\'arrive pas à t\'écrire sur Discord. Vérifie que tu es bien sur le serveur Overmaxx, puis réessaie.' }, 502);
      }
      codesConnexion.get(demande).pseudo = r.pseudo || pseudo;
      return res.send(E.pageConnexionEnvoyee(config, { url: r.url, retour, demande }));
    } catch (err) {
      console.error('[connexion]', err.message);
      return page({ erreur: 'La connexion est indisponible pour le moment. Réessaie dans un instant.' }, 502);
    }
  });

  // Le code de Bob, tapé sur l'appareil qui l'a demandé.
  const essaisCode = new Map();
  const erreursCompte = new Map();
  app.post('/connexion/code', formulaire, (req, res) => {
    const demande = String(req.body.demande || '').slice(0, 64);
    const code = String(req.body.code || '').replace(/\D/g, '').slice(0, 6);
    const d = codesConnexion.get(demande);
    const retour = d ? d.retour : retourSur(String(req.body.retour || ''), '/app');
    const page = (erreur, statut = 400, garder = true) => res.status(statut).send(E.pageConnexionEnvoyee(config, { retour, demande: garder && d ? demande : null, erreur }));
    if (depasse(essaisCode, req.ip || 'inconnue', 20, 15 * 60 * 1000)) return page('Trop d\'essais. Réessaie dans un quart d\'heure.', 429, false);
    const t = Date.now();
    const deuxMinutes = 2 * 60 * 1000;
    if (!d || d.expire < t || (d.utilise && t - d.utilise > deuxMinutes)) { codesConnexion.delete(demande); return page('Ce code n\'est plus valable (10 minutes). Demande un nouveau code.', 410, false); }
    const bon = code.length === 6 && crypto.timingSafeEqual(empreinteCode(demande, code), d.empreinte);
    if (!bon) {
      if (d.utilise) return page('Ce code a déjà servi. Demande un nouveau code.', 410, false);
      d.essais += 1;
      if (depasse(erreursCompte, d.id, 10, 24 * 3600 * 1000)) { codesConnexion.delete(demande); return page('Trop d\'erreurs aujourd\'hui pour ce compte. Utilise le bouton « C\'est bien moi, continuer » du message de Floh.', 429, false); }
      if (d.essais >= 3) { codesConnexion.delete(demande); return page('Trop d\'essais avec ce code. Demande un nouveau code.', 429, false); }
      return page('Ce n\'est pas le bon code. Regarde le dernier message de Floh.');
    }
    d.utilise = d.utilise || t; // gardé 2 minutes : un double envoi du même bon code ne montre pas d'erreur
    ouvrirSession(res, { id: d.id, pseudo: d.pseudo }, config);
    apresConnexion(d, d.retour);
    return res.redirect(303, d.retour);
  });

  // Lien envoyé par Bob dans Discord : connexion sans mot de passe (valable 30 jours, réutilisable).
  app.get('/connexion/bob', (req, res) => {
    const j = verifier(String(req.query.t || ''), config.secretApp);
    const retour = retourSur(req.query.retour);
    if (!j || j.but !== 'bob' || !j.id || !j.n) {
      return res.status(400).send(P.pageMessage(config, 'Lien expiré', 'Ce lien n\'est plus valable. Dans Discord, tape /connexion pour en recevoir un nouveau.'));
    }
    ouvrirSession(res, { id: j.id, pseudo: j.pseudo }, config);
    if (candidatures && retour.startsWith(`${config.offres.elite.base}/candidature`)) candidatures.demarrer(j.id, j.pseudo);
    return res.redirect(302, retour);
  });

  // Se déconnecter : l'appareil reste reconnu (« Me reconnecter »). Changer de compte (?autre=1) : il est oublié.
  app.get('/deconnexion', (req, res) => {
    fermerSession(res);
    if (!req.query.autre) return res.redirect(302, '/space');
    oublierAppareil(res);
    return res.redirect(302, '/connexion?retour=%2Fapp');
  });

  app.get('/discord/callback', async (req, res) => {
    const st = oauth && oauth.lireState(String(req.query.state || ''));
    if (!st) return res.status(400).send(P.pageMessage(config, 'Lien expiré', 'Recommence la connexion Discord.'));
    const retour = st.but === 'lier' ? `/acces/${st.ref}` : st.but === 'candidat' ? `${config.offres.elite.base}/candidature` : retourSur(st.retour);
    if (!req.query.code) return res.redirect(302, st.but === 'lier' ? `${retour}?discord=erreur` : st.but === 'candidat' ? config.offres.elite.base : '/community');
    try {
      const u = await oauth.identifier(String(req.query.code));
      ouvrirSession(res, u, config);
      if (st.but === 'lier') {
        const membre = commandes.lierDiscord(st.ref, u.id, u.pseudo);
        if (!membre) return res.redirect(302, `${retour}?discord=erreur`);
        const offre = config.offres[membre.programme];
        await oauth.ajouterAuServeur(u.id, u.accessToken, membre.statut === 'actif' ? [offre.roleDiscord] : []);
        if (membre.statut === 'actif') await oauth.retirerRole(u.id, config.discord.roleAttente);
        if (bob) bob.bienvenue(membre).catch(() => {});
      }
      if (st.but === 'candidat' && candidatures) {
        // Avec un serveur d'attente (l'ancien serveur) : le candidat y est ajouté ; le serveur membres reste aux payants.
        // Sinon : il rejoint le serveur avec le seul rôle Attente (sauf s'il y est déjà avec un accès payé).
        if (config.discord.serveurAttenteId) {
          await oauth.ajouterAuServeur(u.id, u.accessToken, [config.discord.roleAttenteAncien], config.discord.serveurAttenteId);
        } else {
          const roles = await oauth.rolesSurServeur(u.id);
          const dejaMembre = roles && Object.values(config.offres).some((o) => o.roleDiscord && roles.includes(o.roleDiscord));
          await oauth.ajouterAuServeur(u.id, u.accessToken, dejaMembre ? [] : [config.discord.roleAttente]);
        }
        // Candidature remplie avant la connexion (suivie par le cookie) : elle est rattachée à ce compte.
        const { c: suivie } = candidatureDe(req);
        if (suivie && !suivie.discord_id) relierCandidature(res, suivie, u);
        else candidatures.demarrer(u.id, u.pseudo);
      }
      return res.redirect(302, retour);
    } catch (err) {
      console.error('[discord]', err.message);
      return res.redirect(302, st.but === 'lier' ? `${retour}?discord=erreur` : '/community');
    }
  });

  // ================= Coaching privé =================

  // Accès : rôle Elite sur le serveur, sans le rôle GOAT. L'admin est le coach : il ne réserve pas de séance.
  const estLeCoach = (session) => Boolean(session && session.id === config.discord.adminId);
  async function droitsCoaching(session) {
    if (estLeCoach(session)) return { interdit: 'C\'est toi le coach : tu ne réserves pas de séance. Ton calendrier est dans l\'espace admin.' };
    const pp = parcours.get(session.id);
    if (pp) sinistres.noterActivite(session.id); // réserver ses coachings, c'est aussi être présent
    if (pp && pp.sinistre_depuis) return { interdit: 'Tu es sinistré : plus de coaching tant que ton coach ne t\'a pas réhabilité. Remplis ta fiche de sinistre.', parcours: true };
    if (pp && pp.sinistre_total) return { interdit: 'Sinistré total : tu n\'as plus de live individuel. Tu gardes les lives de groupe sur Discord.', parcours: true };
    if (pp && pp.fin_le && new Date(pp.fin_le) < new Date()) return { interdit: 'Tes 90 jours d\'accompagnement sont terminés : il n\'y a plus de live individuel.', parcours: true };
    const roles = await oauth.rolesSurServeur(session.id);
    if (!roles) return { interdit: 'Tu n\'es pas sur le serveur Discord Overmaxx avec ce compte.' };
    if (config.discord.roleGoat && roles.includes(config.discord.roleGoat)) {
      return { interdit: 'Les GOAT ont un live de groupe dédié : il n\'y a pas de coaching individuel à réserver.' };
    }
    if (!elite.roleDiscord || !roles.includes(elite.roleDiscord)) return { interdit: 'Le coaching privé est réservé aux membres Elite.' };
    const p = parcours.get(session.id);
    if (p && config.coaching.maintenance && enDemarrage(session.id)) {
      return { interdit: 'Tes coachings de maintenance s\'ouvrent quand ton coach a validé ton coaching de démarrage.', parcours: true };
    }
    if (p && p.etape < 3 && !coaching.creneauxFixes(session.id).length) {
      return { interdit: 'Tes coachings réguliers s\'ouvrent à l\'étape 3 de ton parcours. Avant, tu réserves ton coaching d\'entrée depuis Mon parcours.', parcours: true };
    }
    return { ok: true };
  }

  // Maintenance : réserver ou annuler une séance de 10 minutes.
  app.post('/coaching/maintenance', formulaire, async (req, res) => {
    const session = lireSession(req, config.secretApp);
    if (!session) return res.redirect(303, '/coaching');
    const d = await droitsCoaching(session).catch(() => ({}));
    if (!d.ok) return res.redirect(303, '/coaching');
    const [date, heure] = String(req.body.creneau || '').split('|');
    const r = coaching.reserverUne(session.id, date, heure, session.pseudo);
    if (r.erreur) return res.redirect(303, `/coaching?erreur=${encodeURIComponent(r.erreur)}`);
    const p = parcours.get(session.id);
    if (p) prevenir('activiteEleve', p, `a réservé un **coaching de maintenance** : ${DM.dateLongue(date)} à ${heure} GMT.`, '/admin');
    res.redirect(303, '/coaching?ok=maintenance');
  });
  app.post('/coaching/maintenance/annuler', formulaire, (req, res) => {
    const session = lireSession(req, config.secretApp);
    if (!session) return res.redirect(303, '/coaching');
    const [date, heure] = String(req.body.creneau || '').split('|');
    const r = coaching.annuler(session.id, date, heure, String(req.body.justification || ''));
    if (r.erreur) return res.redirect(303, `/coaching?erreur=${encodeURIComponent(r.erreur)}`);
    const p = parcours.get(session.id);
    if (p) prevenir('activiteEleve', p, `a **annulé** son coaching du ${DM.dateLongue(date)} à ${heure} GMT : « ${String(req.body.justification || '').slice(0, 300)} »`, '/admin');
    res.redirect(303, '/coaching?annule=1');
  });
  app.get('/coaching', async (req, res) => {
    const session = lireSession(req, config.secretApp);
    if (estLeCoach(session)) return res.redirect(302, '/admin'); // le coach a son calendrier
    if (!session) return res.send(E.pageConnexionRequise(config, { retour: '/coaching', message: 'Coaching privé', lienDiscord: lienDiscord({ but: 'connexion', retour: '/coaching' }) }));
    try {
      const d = await droitsCoaching(session);
      if (!d.ok) return res.send(C.pageCoaching(config, { session, interdit: d.interdit, versParcours: d.parcours, espace: espaceDe(session) }));
      const messages = { maintenance: 'Séance réservée. Floh te la rappellera.', 1: 'Tes créneaux fixes sont enregistrés. Floh t\'a envoyé le récapitulatif.', semaine: 'Ta semaine est réservée. Floh t\'a envoyé le récapitulatif.',
        report: 'Séance reportée. Ton coach est prévenu.', reserve: 'Coaching en réserve réservé. Ton coach est prévenu.',
        reprogramme: 'Séance reprogrammée. Ton coach est prévenu.', garde: 'Gardé en réserve : utilise-le quand tu veux.' };
      const message = messages[req.query.ok] || (req.query.annule ? 'Séance annulée. Ton coach est prévenu.' : null)
        || ({ valide: 'Merci, c\'est confirmé.', envoye: 'Envoyé : ton coach va traiter ta demande.' })[req.query.fait] || (req.query.erreur ? String(req.query.erreur).slice(0, 200) : null);
      if (config.coaching.maintenance) {
        const lundi0 = coaching.lundiDe(coaching.maintenant ? coaching.maintenant() : new Date());
        return res.send(DM.pageMaintenance(config, { espace: espaceDe(session), max: config.coaching.maxParSemaine, conseil: config.coaching.minParSemaine,
          semaines: [lundi0, coaching.ajouterJours(lundi0, 7)].map((l) => coaching.grilleSemaine(session.id, l)), seances: coaching.prochainesSeances(session.id, 14),
          message: message ? { texte: message, erreur: Boolean(req.query.erreur) } : null }));
      }
      const mode = req.query.mode === 'semaine' ? 'semaine' : 'fixe';
      const cetteSemaine = coaching.lundiDe(new Date());
      const lundis = [cetteSemaine, coaching.ajouterJours(cetteSemaine, 7)];
      const lundi = lundis.includes(req.query.semaine) ? req.query.semaine : lundis[0];
      const id = session.id;
      return res.send(C.pageCoaching(config, {
        session, coaching, message, mode, lundis, grille: coaching.grille(id), semaine: mode === 'semaine' ? coaching.grilleSemaine(id, lundi) : null,
        seances: coaching.prochainesSeances(id, 14), touchees: coaching.toucheesAChoisir(id), reserves: coaching.reserves(id),
        libres: coaching.creneauxLibres(14), aDesFixes: coaching.creneauxFixes(id).length > 0, espace: espaceDe(session), validations: validations.pourEleve(id), exceptionnels: validations.exceptionnels(id),
      }));
    } catch (err) {
      console.error('[coaching]', err.message);
      return res.status(502).send(P.pageMessage(config, 'Un instant…', 'Impossible de vérifier ton rôle Discord. Réessaie dans un instant.', { lien: '/coaching', texteLien: 'Réessayer' }));
    }
  });

  // L'élève répond : valider / contester une séance passée, approuver / refuser une séance faite en avance.
  app.post('/coaching/validations/:id', formulaire, (req, res) => {
    const session = lireSession(req, config.secretApp);
    if (!session) return res.redirect(303, '/coaching');
    const oui = req.body.reponse === 'oui';
    const r = validations.repondre(req.params.id, session.id, oui, req.body.texte);
    if (r.erreur) return res.redirect(303, `/coaching?erreur=${encodeURIComponent(r.erreur)}#a-confirmer`);
    const v = r.validation; const p = eleveDe(session.id);
    const quand = `${v.date.split('-').reverse().join('/')} à ${v.heure} GMT`;
    if (v.statut === 'conteste') prevenir('activiteEleve', p, `**conteste le coaching du ${quand}** :\n${v.reponse}`, '/admin/a-traiter?filtre=coachings');
    else if (v.statut === 'refuse') prevenir('activiteEleve', p, `**refuse** la validation en avance du coaching du ${quand} :\n${v.reponse}`, '/admin/a-traiter?filtre=coachings');
    else if (v.type === 'avance') prevenir('activiteEleve', p, `a **approuvé** : le coaching du ${quand} est retiré, le créneau est libre.`, `/admin?semaine=${coaching.lundiDe(new Date(`${v.date}T12:00:00Z`))}`);
    return res.redirect(303, `/coaching?fait=${v.statut === 'conteste' || v.statut === 'refuse' ? 'envoye' : 'valide'}`);
  });
  async function sessionCoaching(req, res) {
    const session = lireSession(req, config.secretApp);
    if (!session) { res.status(401).json({ erreur: 'Reconnecte-toi.' }); return null; }
    const d = await droitsCoaching(session);
    if (!d.ok) { res.status(403).json({ erreur: d.interdit }); return null; }
    if (req.body && req.body.fuseau) coaching.majFuseau(session.id, String(req.body.fuseau), session.pseudo);
    return session;
  }
  const prevenirSeances = (nom, ...args) => { if (bob && bob.seances && bob.seances[nom]) bob.seances[nom](...args).catch((e) => console.error(`[bob] coaching ${nom} :`, e.message)); };
  // Petite enveloppe commune aux appels du membre (erreurs 400, panne 500).
  const apiCoaching = (chemin, action) => app.post(chemin, json, async (req, res) => {
    try {
      const session = await sessionCoaching(req, res);
      if (!session) return undefined;
      const r = await action(session, req.body || {});
      if (r && r.erreur) return res.status(400).json(r);
      return res.json({ ok: true, ...(r || {}) });
    } catch (err) {
      console.error('[coaching]', err.message);
      return res.status(500).json({ erreur: 'Erreur, réessaie.' });
    }
  });
  const creneauDe = (x) => ({ date: String((x && x.date) || ''), heure: String((x && x.heure) || '') });
  apiCoaching('/api/coaching/fuseau', async () => ({}));
  apiCoaching('/api/coaching/rappel', async (session, b) => coaching.majRappel(session.id, Number(b.rappelMin), session.pseudo));
  apiCoaching('/api/coaching/semaine', async (session, b) => {
    const selection = Array.isArray(b.selection) ? b.selection.slice(0, 7).map(creneauDe) : null;
    const r = coaching.reserverSemaine(session.id, String(b.lundi || ''), selection, session.pseudo);
    if (r.erreur) return r;
    if (b.rappelMin !== undefined) coaching.majRappel(session.id, Number(b.rappelMin), session.pseudo);
    prevenirSeances('semaineReservee', session.id, r.seances);
    return { seances: r.seances.length };
  });
  apiCoaching('/api/coaching/retirer-fixes', async (session) => ({ retires: coaching.retirerCreneauxFixes(session.id) }));
  apiCoaching('/api/coaching/reporter', async (session, b) => {
    const avant = creneauDe(b);
    const r = coaching.reporter(session.id, avant.date, avant.heure, b.justification, creneauDe(b.nouvelle));
    if (!r.erreur) prevenirSeances('report', session.id, r.seance, r.nouvelle, String(b.justification).trim());
    return r.erreur ? r : {};
  });
  apiCoaching('/api/coaching/reserve', async (session, b) => {
    const x = creneauDe(b);
    const r = coaching.utiliserReserve(session.id, x.date, x.heure);
    if (!r.erreur) prevenirSeances('reserveUtilisee', session.id, r.seance);
    return r.erreur ? r : { reserves: r.reserves };
  });
  apiCoaching('/api/coaching/touchee', async (session, b) => {
    const x = creneauDe(b);
    const r = coaching.choisirTouchee(session.id, x.date, x.heure, String(b.choix || ''), creneauDe(b.nouvelle));
    if (!r.erreur && r.seance) prevenirSeances('reserveUtilisee', session.id, r.seance);
    return r.erreur ? r : {};
  });

  app.post('/api/coaching/creneaux', json, async (req, res) => {
    try {
      const session = await sessionCoaching(req, res);
      if (!session) return undefined;
      const selection = Array.isArray(req.body.selection) ? req.body.selection.slice(0, 7).map((s) => ({ jour: Number(s.jour), heure: String(s.heure) })) : null;
      const r = coaching.enregistrer(session.id, selection, req.body.rappelMin === undefined ? undefined : Number(req.body.rappelMin), session.pseudo);
      if (r.erreur) return res.status(400).json(r);
      if (bob) bob.recapCoaching(session.id, r.reservations, r.decales).catch(() => {});
      return res.json({ ok: true, decales: r.decales });
    } catch (err) {
      console.error('[coaching]', err.message);
      return res.status(500).json({ erreur: 'Erreur, réessaie.' });
    }
  });

  app.post('/api/coaching/annuler', json, async (req, res) => {
    try {
      const session = await sessionCoaching(req, res);
      if (!session) return undefined;
      const r = coaching.annuler(session.id, String(req.body.date || ''), String(req.body.heure || ''), req.body.justification);
      if (r.erreur) return res.status(400).json(r);
      if (bob) bob.annulation(session.id, r.seance, String(req.body.justification).trim()).catch(() => {});
      return res.json({ ok: true });
    } catch (err) {
      console.error('[coaching]', err.message);
      return res.status(500).json({ erreur: 'Erreur, réessaie.' });
    }
  });

  // ================= Candidature Elite =================

  // Cookie de suivi posé après le formulaire 1 : il ne donne accès qu'à SA candidature (statut, formulaire 2, vidéo),
  // jamais au coaching ni à l'admin.
  const COOKIE_SUIVI = 'ovx_cand';
  function poserSuivi(res, c) {
    res.cookie(COOKIE_SUIVI, signer({ cand: c.id, discord: c.discord_id, exp: Date.now() + 45 * 24 * 3600 * 1000 }, config.secretApp), {
      httpOnly: true, sameSite: 'lax', secure: config.baseUrl.startsWith('https://'), maxAge: 45 * 24 * 3600 * 1000, path: '/',
    });
  }
  function candidatureDe(req) {
    if (!candidatures) return { c: null };
    const session = lireSession(req, config.secretApp);
    if (session) {
      const c = candidatures.parDiscord(session.id);
      if (c) return { c, session };
    }
    const brut = (req.headers.cookie || '').split(';').map((x) => x.trim()).find((x) => x.startsWith(`${COOKIE_SUIVI}=`));
    const t = brut && verifier(decodeURIComponent(brut.slice(COOKIE_SUIVI.length + 1)), config.secretApp);
    const c = t && candidatures.parId(Number(t.cand));
    if (c && c.discord_id === t.discord) return { c, session: session || { id: c.discord_id, pseudo: c.pseudo } };
    return { c: null, session };
  }
  // Rattache la candidature (remplie sans Discord) au compte connecté ; Floh lui donne le rôle Attente et lui écrit.
  function relierCandidature(res, c, u) {
    const r = candidatures.lier(c, u.id, u.pseudo);
    if (r.erreur) { console.warn(`[candidature ${c.id}] liaison Discord : ${r.erreur}`); return r; }
    poserSuivi(res, r.candidature);
    if (bob && bob.candidatRelie) bob.candidatRelie(r.candidature).catch(() => {});
    return r;
  }
  const etapeCandidature = (c, o = {}) => E.pageEtapeCandidature(config, {
    candidature: c, creneaux: c.engagements_le && !c.appel_debut ? candidatures.creneaux() : [],
    lienDiscord: config.oauthActif ? lienDiscord({ but: 'candidat' }, { rejoindre: true }) : '/connexion?retour=%2Fcoaching%2Felite%2Fcandidature', ...o,
  });

  app.get('/coaching/elite/candidature', (req, res) => {
    if (estLeCoach(lireSession(req, config.secretApp))) return res.redirect(302, '/admin/candidatures');
    const suivi = candidatureDe(req);
    let { c } = suivi;
    const { session } = suivi;
    const connecteVraiment = lireSession(req, config.secretApp);
    if (!c && connecteVraiment && candidatures) c = candidatures.parDiscord(connecteVraiment.id);
    if (!c) return res.send(E.pageCandidature(config, { session: null, lienDiscord: config.oauthActif ? lienDiscord({ but: 'candidat' }, { rejoindre: true }) : '' }));
    if (c.statut === 'formulaire') return res.redirect(302, elite.base);
    // Connecté par un autre moyen (code, lien de Floh) avec une candidature pas encore rattachée.
    if (!c.discord_id && connecteVraiment) {
      const r = relierCandidature(res, c, connecteVraiment);
      if (r.ok) c = r.candidature;
    }
    if (c.statut === 'examen') return res.send(etapeCandidature(c));
    if (c.statut === 'retenu') return res.send(E.pageConfirmation(config, { session }));
    const inv = c.invitation_token ? commandes.invitation(c.invitation_token) : null;
    return res.send(E.pageCandidature(config, { session, candidature: c, lienPaiement: candidatures.lienPaiement(c), paye: Boolean(inv && inv.utilisee_le) }));
  });

  // Anti-spam : 5 envois du formulaire par heure et par adresse IP.
  const envoisParIp = new Map();
  function tropDEnvois(req) {
    const ip = req.ip || 'inconnue';
    const maintenantMs = Date.now();
    const liste = (envoisParIp.get(ip) || []).filter((t) => maintenantMs - t < 3600 * 1000);
    if (liste.length >= 5) return true;
    liste.push(maintenantMs);
    envoisParIp.set(ip, liste);
    if (envoisParIp.size > 5000) envoisParIp.clear();
    return false;
  }

  // Formulaire 1 (candidature à l'accompagnement) : public, rempli avant la connexion Discord.
  // Le cookie de suivi lui permet ensuite de continuer (vidéo, créneau, Discord) depuis ce navigateur.
  app.post('/api/candidature/formulaire', json, async (req, res) => {
    if (!candidatures) return res.status(503).json({ erreur: 'Les candidatures ne sont pas encore ouvertes.' });
    if (tropDEnvois(req)) return res.status(429).json({ erreur: 'Trop d\'essais. Réessaie dans une heure.' });
    const session = lireSession(req, config.secretApp);
    if (estLeCoach(session)) return res.status(403).json({ erreur: 'C\'est toi le coach : tu ne postules pas à l\'Elite.' });
    const brutes = (req.body && req.body.reponses) || {};
    const v = verifierReponses('candidature', brutes, { avecFichier: Boolean(req.body && req.body.fichier) });
    if (v.erreur) return res.status(400).json(v);
    const { c: deja } = candidatureDe(req);
    if (deja && deja.statut !== 'formulaire' && deja.statut !== 'refuse') return res.status(409).json({ erreur: 'Tu as déjà une candidature en cours.', suite: `${elite.base}/candidature` });
    const valeur = (id) => (v.reponses.find((x) => x.id === id) || {}).valeur || null;
    const lien = valeur('realisation');
    const r = candidatures.soumettre({
      discordId: session ? session.id : null, pseudo: session ? session.pseudo : null, reponses: v.reponses,
      whatsapp: valeur('whatsapp'), profil: PROFILS[String(brutes.experience || '').trim()] || null, realisationLien: lien && /^https?:/i.test(lien) ? lien : null,
    });
    if (r.erreur) return res.status(409).json({ erreur: r.erreur });
    poserSuivi(res, r.candidature);
    return res.json({ ok: true });
  });

  // Les 3 cases cochées après la vidéo de présentation.
  app.post('/coaching/elite/candidature/engagements', formulaire, (req, res) => {
    const { c } = candidatureDe(req);
    if (!c) return res.redirect(303, elite.base);
    if (!['e0', 'e1', 'e2'].every((k) => req.body && req.body[k])) return res.status(400).send(etapeCandidature(c, { erreur: 'Coche les 3 cases pour continuer.' }));
    candidatures.engager(c);
    return res.redirect(303, `${elite.base}/candidature`);
  });

  // Réservation de l'appel : un créneau libre de 20 minutes ; le coach est prévenu avec la fiche.
  app.post('/coaching/elite/candidature/creneau', formulaire, (req, res) => {
    const { c } = candidatureDe(req);
    if (!c) return res.redirect(303, elite.base);
    const r = candidatures.reserver(c, String((req.body && req.body.debut) || ''));
    if (r.erreur) return res.status(409).send(etapeCandidature(candidatures.parId(c.id), { erreur: r.erreur }));
    if (bob && bob.appelReserve) bob.appelReserve(r.candidature).catch(() => {});
    return res.redirect(303, `${elite.base}/candidature`);
  });

  // Réalisation envoyée en fichier avec le formulaire.
  app.post('/api/candidature/realisation', async (req, res) => {
    const { c } = candidatureDe(req);
    if (!c) { req.resume(); return res.status(401).json({ erreur: 'Ta candidature est introuvable. Recharge la page.' }); }
    try {
      const r = await candidatures.enregistrerVideo(c, req, { type: req.get('content-type'), taille: Number(req.get('content-length')) || 0, realisation: true });
      if (r.erreur) { req.resume(); return res.status(400).json(r); }
      return res.json({ ok: true });
    } catch (err) {
      console.error('[candidature] réalisation :', err.message);
      return res.status(500).json({ erreur: 'L\'envoi a échoué. Réessaie.' });
    }
  });

  // Formulaire 2 (profils retenus) : réponses écrites ; la vidéo suit sur /api/candidature/video.
  app.post('/api/candidature/confirmation', json, (req, res) => {
    const { c } = candidatureDe(req);
    if (!c) return res.status(401).json({ erreur: 'Ton lien a expiré. Dans Discord, tape /connexion pour en recevoir un nouveau.' });
    const v = verifierReponses('confirmation', req.body && req.body.reponses);
    if (v.erreur) return res.status(400).json(v);
    const r = candidatures.enregistrerConfirmation(c, v.reponses.map(({ label, valeur }) => ({ label, valeur })));
    if (r.erreur) return res.status(409).json(r);
    return res.json({ ok: true });
  });

  app.get('/api/candidature', (req, res) => {
    const { c } = candidatureDe(req);
    res.json({ statut: c ? c.statut : null });
  });

  app.post('/api/candidature/video', async (req, res) => {
    const { c } = candidatureDe(req);
    if (!c) { req.resume(); return res.status(401).json({ erreur: 'Ton lien a expiré. Dans Discord, tape /connexion pour en recevoir un nouveau.' }); }
    try {
      const r = await candidatures.enregistrerVideo(c, req, { type: req.get('content-type'), taille: Number(req.get('content-length')) || 0 });
      if (r.erreur) { req.resume(); return res.status(400).json(r); }
      if (bob) bob.videoRecue(r.candidature).catch(() => {});
      return res.json({ ok: true });
    } catch (err) {
      console.error('[candidature] vidéo :', err.message);
      return res.status(500).json({ erreur: 'L\'envoi a échoué. Réessaie.' });
    }
  });

  // ================= Parcours de l'accompagnement Elite =================

  // Le parcours d'un membre Elite est créé à sa première visite (paiement mobile money ou carte).
  function parcoursDe(session) {
    if (!session || estLeCoach(session)) return null;
    const p = parcours.get(session.id);
    if (p && !p.retire_le) return p;
    const m = commandes.membresParDiscord(session.id).find((x) => x.programme === 'elite' && x.statut === 'actif');
    if (m) return parcours.assurer(session.id, { pseudo: session.pseudo || m.discord_pseudo, nom: m.nom, entree: m.cree_le, fin: m.acces_jusqu_au });
    const carte = commandes.db.prepare("SELECT * FROM abonnes_carte WHERE discord_id = ? AND programme = 'elite' AND termine_le IS NULL").get(session.id);
    if (carte) return parcours.assurer(session.id, { pseudo: session.pseudo || carte.pseudo, entree: carte.depuis });
    return null;
  }
  function membreParcours(req, res, retour, { sinistreOk = false } = {}) {
    const session = connecte(req, res, retour, 'Overmaxx Elite');
    if (!session) return null;
    if (estLeCoach(session)) { res.redirect(302, '/admin/a-traiter'); return null; }
    const p = parcoursDe(session);
    if (!p) {
      res.status(403).send(P.pageMessage(config, 'Accompagnement Elite', 'Cette page est réservée aux membres de l\'accompagnement Elite.', { lien: elite.base, texteLien: 'Découvrir l\'Elite' }));
      return null;
    }
    // Absence = aucune interaction sur la plateforme (docs/ACCOMPAGNEMENT-ELITE.md, partie 6).
    sinistres.noterActivite(session.id);
    if (sinistres.estSinistre(p) && !sinistreOk) { res.redirect(303, '/sinistre'); return null; }
    return { session, p: parcours.get(session.id), espace: espaceDe(session) };
  }
  // Envois par l'API (vidéos, images) : membre du parcours, pas sinistré.
  function membreApi(req) {
    const session = lireSession(req, config.secretApp);
    const p = session && parcoursDe(session);
    if (!p) return { statut: 401, erreur: 'Ta connexion a expiré. Recharge la page.' };
    if (sinistres.estSinistre(p)) return { statut: 403, erreur: 'Tu es sinistré : remplis d\'abord ta fiche de sinistre.' };
    sinistres.noterActivite(session.id);
    return { session, p };
  }
  // Progression dans les cours Whop (leçons terminées), si son compte Whop est connu.
  function formationDe(discordId) {
    const m = commandes.db.prepare('SELECT whop_user_id FROM membres WHERE discord_id = ? AND whop_user_id IS NOT NULL ORDER BY maj_le DESC LIMIT 1').get(discordId);
    if (!m) return null;
    const r = commandes.db.prepare(`SELECT COALESCE(SUM(termine), 0) faites, MAX(maj_le) derniere,
      (SELECT COALESCE(SUM(c.lecons), 0) FROM cours_whop c WHERE c.id IN (SELECT DISTINCT cours_id FROM progression_whop x WHERE x.whop_user_id = ?)) total
      FROM progression_whop WHERE whop_user_id = ?`).get(m.whop_user_id, m.whop_user_id);
    return { faites: r.faites, total: r.total, derniere: r.derniere };
  }
  const remarquesDe = (id) => parcours.remarquesDe(id);
  const maxMo = config.videoParcoursMo || 150;

  // Régularité : le nombre de tâches faites chaque jour (6 derniers mois) : exercices et vidéos envoyés, vidéos déclarées,
  // résultats donnés, updates du compte envoyés.
  const aujourdhuiDe = (p) => (p && p.fuseau ? suivi.aujourdhui(p) : new Date().toISOString().slice(0, 10));
  function activiteDe(id) {
    const depuis = new Date(Date.now() - 190 * 864e5).toISOString().slice(0, 10);
    const n = {};
    const compter = (sql) => { for (const r of commandes.db.prepare(sql).all(id, depuis)) if (r.j) n[r.j] = (n[r.j] || 0) + r.n; };
    compter("SELECT substr(envoye_le, 1, 10) j, COUNT(*) n FROM soumissions WHERE discord_id = ? AND envoye_le IS NOT NULL AND envoye_le >= ? GROUP BY j");
    compter('SELECT jour j, COUNT(*) n FROM publications WHERE discord_id = ? AND jour >= ? GROUP BY j');
    compter('SELECT substr(res_envoye_le, 1, 10) j, COUNT(*) n FROM publications WHERE discord_id = ? AND res_envoye_le IS NOT NULL AND res_envoye_le >= ? GROUP BY j');
    compter('SELECT jour j, COUNT(*) n FROM comptes_rendus WHERE discord_id = ? AND envoye_le IS NOT NULL AND jour >= ? GROUP BY j');
    return n;
  }
  // Le nouveau parcours, tant que le coaching de démarrage n'est pas validé.
  const PHASES_DEMARRAGE = ['reserver1', 'tests', 'pret', 'delai'];
  const enDemarrage = (id) => { const e = demarrage.etat(id); return e && PHASES_DEMARRAGE.includes(e.phase) ? e : null; };
  app.get('/parcours', (req, res) => {
    const x = membreParcours(req, res, '/parcours');
    if (!x) return;
    const dm = config.parcoursOvm ? demarrage.etat(x.session.id) : enDemarrage(x.session.id);
    if (dm && dm.phase === 'reserver1') return res.redirect(303, '/parcours/gros-coaching');
    if (dm) {
      const fait = { reserve: 'Ton coaching est réservé. Commence les tests.', confirme: 'C\'est confirmé : ton coach est notifié.', demande: 'Message envoyé à ton coach.' }[req.query.fait];
      return res.send(DM.pageDemarrage(config, { espace: x.espace, etat: dm, message: fait ? { texte: fait } : null }));
    }
    const prochaine = coaching.prochainesSeances(x.session.id, 14)[0];
    res.send(V.pageParcours(config, { espace: x.espace, parcours: x.p, tache: parcours.tache(x.session.id), rappel: aFaireDe(x.p),
      prochain: prochaine ? prochaine.debut : null, derniere: parcours.remarques(x.session.id)[0] || null, formation: formationDe(x.session.id),
      stats: x.p.etape >= 4 ? suivi.stats(x.session.id) : null, activite: activiteDe(x.session.id), aujourdhui: aujourdhuiDe(x.p),
      chaine: communaute.chaine(x.session.id), lienWhop: config.offres.elite.lienFormation || null, avant: DM.encartGros2(demarrage.etat(x.session.id)) }));
  });

  // ---- Nouveau parcours : coaching de démarrage, tests, BANANA13 ----
  app.get('/parcours/gros-coaching', (req, res) => {
    const x = membreParcours(req, res, '/parcours/gros-coaching');
    if (!x) return;
    const e = demarrage.etat(x.session.id);
    if (!e || !['reserver1', 'reserver2'].includes(e.phase)) return res.redirect(303, '/parcours');
    res.send(DM.pageGrille(config, { espace: x.espace, numero: e.phase === 'reserver2' ? 2 : 1, jours: demarrage.grille(x.session.id),
      message: req.query.erreur ? { erreur: true, texte: String(req.query.erreur).slice(0, 200) } : null }));
  });
  app.post('/parcours/gros-coaching', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/gros-coaching');
    if (!x) return;
    const [date, bloc] = String(req.body.creneau || '').split('|');
    const r = demarrage.reserver(x.session.id, date, bloc);
    if (r.erreur) return res.redirect(303, `/parcours/gros-coaching?erreur=${encodeURIComponent(r.erreur)}`);
    const quand = `${DM.dateLongue(date)}, ${require('./demarrage').BLOCS[bloc].libelle} GMT`;
    prevenir('activiteEleve', x.p, `a réservé son **${r.numero === 1 ? 'coaching de démarrage' : '2e gros coaching'}** : ${quand}.`, `/admin/gros-coachings/${encodeURIComponent(x.session.id)}`);
    res.redirect(303, r.numero === 1 ? '/parcours?fait=reserve' : '/parcours');
  });
  app.get('/parcours/test/:n', (req, res) => {
    const x = membreParcours(req, res, `/parcours/test/${encodeURIComponent(req.params.n)}`);
    if (!x) return;
    const e = enDemarrage(x.session.id);
    const test = require('./demarrage').TESTS.find((t) => String(t.n) === req.params.n);
    if (!e || !test || !['tests', 'pret'].includes(e.phase)) return res.redirect(303, '/parcours');
    res.send(DM.pageTest(config, { espace: x.espace, test, envois: e.envois.filter((y) => y.test === test.n), verrouille: Boolean(e.banana_le),
      message: req.query.erreur ? { erreur: true, texte: String(req.query.erreur).slice(0, 200) } : req.query.fait ? { texte: `Partie ${Number(req.query.fait) === 2 ? 2 : 1} envoyée.` } : null }));
  });
  app.post('/parcours/test/:n/:partie', express.urlencoded({ extended: false, limit: '200kb' }), (req, res) => {
    const x = membreParcours(req, res, '/parcours');
    if (!x) return;
    const r = demarrage.envoyerTest(x.session.id, req.params.n, req.params.partie, { texte: req.body.texte, fichiers: req.body.fichiers });
    const n = encodeURIComponent(req.params.n);
    if (r.erreur) return res.redirect(303, `/parcours/test/${n}?erreur=${encodeURIComponent(r.erreur)}`);
    if (r.etat.nbEnvois === r.etat.total) prevenir('activiteEleve', x.p, `a envoyé ses **${r.etat.total} parties des tests** : coaching 1 confirmé.`, `/admin/gros-coachings/${encodeURIComponent(x.session.id)}`);
    res.redirect(303, Number(req.params.partie) === 1 ? `/parcours/test/${n}?fait=1#partie-2` : '/parcours');
  });
  app.post('/api/demarrage/fichier', async (req, res) => {
    const m = membreApi(req);
    if (m.erreur) { req.resume(); return res.status(m.statut).json({ erreur: m.erreur }); }
    const e = enDemarrage(m.session.id);
    if (!e || e.phase !== 'tests') { req.resume(); return res.status(403).json({ erreur: 'Les tests ne sont pas ouverts.' }); }
    try {
      const r = await demarrage.recevoirFichier(m.session.id, req, { type: req.get('content-type'), taille: Number(req.get('content-length')) || 0 });
      if (r.erreur) { req.resume(); return res.status(400).json(r); }
      return res.json(r);
    } catch (err) {
      console.error('[demarrage] fichier :', err.message);
      return res.status(500).json({ erreur: 'L\'envoi a échoué. Réessaie.' });
    }
  });
  app.get('/parcours/confirmer', (req, res) => {
    const x = membreParcours(req, res, '/parcours/confirmer');
    if (!x) return;
    const e = enDemarrage(x.session.id);
    if (!e || e.phase !== 'tests' || e.nbEnvois < e.total) return res.redirect(303, '/parcours');
    res.send(DM.pageConfirmer(config, { espace: x.espace, message: req.query.erreur ? { erreur: true, texte: String(req.query.erreur).slice(0, 200) } : null }));
  });
  app.post('/parcours/confirmer', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/confirmer');
    if (!x) return;
    const r = demarrage.confirmer(x.session.id, { mot: String(req.body.mot || '').trim(), capture: imageDe(req.body.capture, x.session.id) });
    if (r.erreur) return res.redirect(303, `/parcours/confirmer?erreur=${encodeURIComponent(r.erreur)}`);
    const pr = r.etat.prochain;
    prevenir('activiteEleve', x.p, `a **confirmé son coaching de démarrage** (BANANA13)${pr ? ` : ${DM.dateLongue(pr.date)}, ${require('./demarrage').BLOCS[pr.bloc].libelle} GMT` : ''}. Écris-lui sur Discord pour le préparer.`, `/admin/gros-coachings/${encodeURIComponent(x.session.id)}`);
    res.redirect(303, '/parcours?fait=confirme');
  });
  app.post('/parcours/demander', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours');
    if (!x) return;
    const r = demarrage.demander(x.session.id, req.body.texte);
    if (!r.erreur) {
      // La demande arrive aussi dans le chat avec le coach.
      messages.ecrireAuCoach(x.session.id, { texte: r.etat.demande_texte || 'Je demande à replanifier mon coaching.', sujet: 'Replanifier mon coaching' });
      prevenir('activiteEleve', x.p, `**demande le coaching de démarrage** (délai dépassé)${r.etat.demande_texte ? ` : « ${r.etat.demande_texte.slice(0, 300)} »` : ''}. Réponds-lui dans le chat, puis autorise-le dans Gros coachings.`, `/admin/chat/${encodeURIComponent(x.session.id)}`);
    }
    const chat = req.body.retour === 'chat';
    res.redirect(303, r.erreur ? (chat ? '/remarques' : '/parcours') : (chat ? '/remarques?fait=demande' : '/parcours?fait=demande'));
  });

  // Coach : disponibilités des gros coachings, élèves bloqués, étapes à valider, tests des élèves.
  const nomEleveGc = (id) => (qProfils.get.get(id) || {}).prenom || ((parcours.get(id) || {}).pseudo) || id;
  const MESSAGES_GC = { autorise: 'Autorisé : il peut choisir un nouveau créneau.', valide1: 'Coaching 1 terminé : compte rendu envoyé, il passe au coaching 2.', valide2: 'Coaching 2 terminé : il passe en suivi.',
    absent: 'Marqué en retard.', prevenu: 'Absence notifiée : il doit se justifier dans la messagerie.' };
  app.get('/admin/gros-coachings', (req, res) => {
    if (!estAdmin(req, res, '/admin/gros-coachings')) return;
    const session = lireSession(req, config.secretApp);
    res.send(DM.pageGrosCoachings(config, { espace: espaceDe(session), jours: demarrage.planning(4), eleves: demarrage.eleves(), nomDe: nomEleveGc,
      maintenant: (coaching.maintenant || (() => new Date()))(),
      message: req.query.erreur ? { erreur: true, texte: String(req.query.erreur).slice(0, 200) } : MESSAGES_GC[req.query.fait] ? { texte: MESSAGES_GC[req.query.fait] } : null }));
  });
  app.post('/admin/gros-coachings/dispo', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/gros-coachings')) return;
    const [date, bloc] = String(req.body.creneau || '').split('|');
    const r = demarrage.basculerDispo(date, bloc);
    res.redirect(303, r.erreur ? `/admin/gros-coachings?erreur=${encodeURIComponent(r.erreur)}` : '/admin/gros-coachings');
  });
  app.get('/admin/gros-coachings/:id', (req, res) => {
    if (!estAdmin(req, res, '/admin/gros-coachings')) return;
    const session = lireSession(req, config.secretApp);
    const e = demarrage.etat(req.params.id);
    if (!e) return res.status(404).send(P.pageMessage(config, 'Introuvable', 'Cet élève n\'est pas dans le nouveau parcours.', { lien: '/admin/gros-coachings', texteLien: 'Gros coachings' }));
    res.send(DM.pageEleveDemarrage(config, { espace: espaceDe(session), etat: e, nom: nomEleveGc(e.discord_id), fichiers: demarrage.fichier }));
  });
  app.post('/admin/gros-coachings/:id/autoriser', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/gros-coachings')) return;
    const r = demarrage.autoriser(req.params.id);
    if (!r.erreur) prevenir('messageEleve', parcours.get(req.params.id), 'Ton coach t\'autorise à replanifier ton **coaching de démarrage** : choisis un nouveau créneau.', '/parcours/gros-coaching');
    const base = req.body.retour === 'kanban' ? '/admin/eleves' : '/admin/gros-coachings';
    res.redirect(303, r.erreur ? `${base}?erreur=${encodeURIComponent(r.erreur)}` : `${base}?fait=autorise`);
  });
  app.post('/admin/gros-coachings/:id/valider', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/gros-coachings')) return;
    const numero = Number(req.body.numero) === 2 ? 2 : 1;
    const compteRendu = String(req.body.compte_rendu || '').trim();
    if (numero === 1 && config.parcoursOvm && compteRendu.length < 10) {
      const base = req.body.retour === 'kanban' ? '/admin/eleves' : '/admin/gros-coachings';
      return res.redirect(303, `${base}?erreur=${encodeURIComponent('Écris le compte rendu du coaching 1.')}`);
    }
    const r = demarrage.valider(req.params.id, numero, { compteRendu });
    if (!r.erreur && numero === 1 && r.etat.compte_rendu1) {
      // Le compte rendu part dans la messagerie de l'élève (et reste dans Mon parcours).
      const envoi = messages.envoyer({ titre: 'Compte rendu du coaching 1', texte: r.etat.compte_rendu1, images: [], ids: [String(req.params.id)] });
      if (!envoi.erreur) diffuser(envoi.envoi, envoi.remarques);
    }
    if (!r.erreur) prevenir('messageEleve', parcours.get(req.params.id), numero === 1
      ? 'Ton **coaching 1** est terminé : ton compte rendu est dans Mon parcours. Planifie ton second coaching.'
      : 'Ton **coaching 2** est terminé : place au suivi.', '/parcours');
    const base = req.body.retour === 'kanban' ? '/admin/eleves' : '/admin/gros-coachings';
    res.redirect(303, r.erreur ? `${base}?erreur=${encodeURIComponent(r.erreur)}` : `${base}?fait=valide${numero}`);
  });
  // Le coach marque l'élève absent (coaching « en retard »), puis le prévient dans la messagerie pour qu'il se justifie.
  app.post('/admin/gros-coachings/:id/absent', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/eleves')) return;
    const r = demarrage.absent(req.params.id, Number(req.body.numero) === 2 ? 2 : 1);
    res.redirect(303, r.erreur ? `/admin/eleves?erreur=${encodeURIComponent(r.erreur)}` : '/admin/eleves?fait=absent');
  });
  app.post('/admin/gros-coachings/:id/prevenir', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/eleves')) return;
    const id = String(req.params.id);
    const e = demarrage.etat(id);
    if (!e || !['delai', 'delai2'].includes(e.phase)) return res.redirect(303, `/admin/eleves?erreur=${encodeURIComponent('Il n\'est pas en retard.')}`);
    const numero = e.phase === 'delai2' ? 2 : 1;
    const date = numero === 1 ? e.annule_date : e.annule2_date;
    const texte = `Tu n'étais pas là pour ton coaching ${numero}${date ? ` du ${DM.dateLongue(date)}` : ''}. Explique-moi ce qui s'est passé ici, et on verra quand le replanifier.`;
    const envoi = messages.envoyer({ titre: `Coaching ${numero} manqué`, texte, images: [], ids: [id] });
    if (envoi.erreur) return res.redirect(303, `/admin/eleves?erreur=${encodeURIComponent(envoi.erreur)}`);
    diffuser(envoi.envoi, envoi.remarques);
    demarrage.prevenu(id);
    prevenir('messageEleve', parcours.get(id), `Tu as manqué ton **coaching ${numero}** : explique à ton coach ce qui s'est passé dans la messagerie.`, '/remarques');
    res.redirect(303, '/admin/eleves?fait=prevenu');
  });
  app.get('/admin/demarrage/fichier/:nom', (req, res) => {
    const session = lireSession(req, config.secretApp);
    const f = demarrage.fichier(req.params.nom);
    const chemin = demarrage.cheminFichier(req.params.nom);
    if (!session || !f || !chemin || (!estLeCoach(session) && session.id !== f.discord_id)) return res.status(404).end();
    res.set('Cache-Control', 'private, max-age=86400');
    res.type(f.type).sendFile(chemin, (err) => { if (err && !res.headersSent) res.status(404).end(); });
  });

  app.get('/parcours/etape-:n', (req, res) => {
    const n = Number(req.params.n);
    const x = membreParcours(req, res, `/parcours/etape-${n}`);
    if (!x) return;
    if (enDemarrage(x.session.id)) { res.redirect(302, '/parcours'); return; }
    if (![1, 2, 3, 4].includes(n) || x.p.etape < n) { res.redirect(302, '/parcours'); return; }
    const commun = { espace: x.espace, parcours: x.p, tache: parcours.tache(x.session.id), maxMo };
    if (n === 4) { res.send(pageEtape4(x, commun, MESSAGES_ETAPE4[req.query.ok] ? { texte: MESSAGES_ETAPE4[req.query.ok] } : null)); return; }
    if (n === 1) { res.send(V.pageEtape1(config, { ...commun, soumissions: parcours.soumissions(x.session.id, 1), remarquesDe, formation: formationDe(x.session.id) })); return; }
    if (n === 2) {
      const message = req.query.ok ? { texte: 'Ton coaching d\'entrée est réservé. Floh te le rappellera.' } : null;
      res.send(V.pageEtape2(config, { ...commun, entree: coaching.seancePonctuelle(x.session.id, 'entree'), libres: coaching.creneauxLibres(3), message }));
      return;
    }
    const lundiCourant = coaching.lundiDe(new Date());
    const reserves = coaching.creneauxFixes(x.session.id).length
      || coaching.occurrences(lundiCourant, coaching.ajouterJours(lundiCourant, 6), { discordId: x.session.id }).filter((o) => o.type === 'semaine').length;
    res.send(V.pageEtape3(config, { ...commun, soumissions: parcours.soumissions(x.session.id, 3), remarquesDe,
      coachings: { reserves, min: config.coaching.minParSemaine, max: config.coaching.maxParSemaine || 7 },
      strategie: { strategie: parcours.strategie(x.session.id), formation: config.formation,
        message: { strategie: 'Envoyée à ton coach : il te prévient dès qu\'il l\'a validée.' }[req.query.fait] || req.query.erreur || null } }));
  });

  app.post('/parcours/etape-3/strategie', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/etape-3');
    if (!x) return;
    if (x.p.etape < 3) return res.redirect(303, '/parcours');
    const r = parcours.choisirStrategie(x.session.id, { niche: req.body.niche, capture: imageDe(req.body.capture, x.session.id) });
    if (!r.erreur && r.envoye) prevenir('activiteEleve', r.parcours, `a envoyé sa **niche** : ${r.parcours.niche}. À valider.`, `/admin/membres/${encodeURIComponent(x.session.id)}#positionnement`);
    res.redirect(303, r.erreur ? `/parcours/etape-3?erreur=${encodeURIComponent(r.erreur)}#strategie` : '/parcours/etape-3?fait=strategie#strategie');
  });
  // Envoi en deux temps : les informations (note et retour de l'IA à l'étape 1), puis la vidéo.
  app.post('/api/parcours/envoi', json, (req, res) => {
    const m = membreApi(req);
    if (m.erreur) return res.status(m.statut).json({ erreur: m.erreur });
    const { session } = m;
    const b = req.body || {};
    const r = parcours.preparerEnvoi(session.id, String(b.emplacement || ''), { note: b.note, retour: b.retour, remarque: b.remarque, script: b.script, axe: b.axe });
    if (r.erreur) return res.status(400).json(r);
    return res.json({ id: r.soumission.id });
  });
  app.post('/api/parcours/envoi/:id/video', async (req, res) => {
    const m = membreApi(req);
    if (m.erreur) { req.resume(); return res.status(m.statut).json({ erreur: m.erreur }); }
    const { session } = m;
    try {
      const r = await parcours.recevoirVideo(session.id, req.params.id, req, { type: req.get('content-type'), taille: Number(req.get('content-length')) || 0 });
      if (r.erreur) { req.resume(); return res.status(400).json(r); }
      prevenir('envoiRecu', r.soumission, parcours.get(session.id));
      return res.json({ ok: true });
    } catch (err) {
      console.error('[parcours] vidéo :', err.message);
      return res.status(500).json({ erreur: 'L\'envoi a échoué. Réessaie.' });
    }
  });

  app.post('/parcours/etape-2/reserver', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/etape-2');
    if (!x) return;
    if (x.p.etape !== 2) { res.redirect(303, '/parcours'); return; }
    const [date, heure] = String(req.body.creneau || '').split('|');
    const r = coaching.reserverPonctuelle(x.session.id, date, heure, 'entree');
    if (r.erreur) {
      res.status(409).send(V.pageEtape2(config, { espace: x.espace, parcours: x.p, tache: parcours.tache(x.session.id), maxMo,
        entree: coaching.seancePonctuelle(x.session.id, 'entree'), libres: coaching.creneauxLibres(3), message: { erreur: true, texte: r.erreur } }));
      return;
    }
    prevenir('entreeReservee', x.p, r.seance);
    res.redirect(303, '/parcours/etape-2?ok=1');
  });

  // Ce qu'il reste à faire au membre (fenêtre à chaque ouverture de Mon parcours).
  function aFaireDe(p) {
    const id = p.discord_id;
    const items = [];
    const ajouter = (texte, lien) => { if (!items.some((x) => x.texte === texte)) items.push({ texte, lien }); };
    if (!accueilFini(id)) ajouter('Termine ton accueil : l\'application et tes notifications', '/bienvenue');
    const t = parcours.tache(id);
    if (t && !['attente1', 'attente3', 'entree-reservee', 'ok', 'goat'].includes(t.cle)) ajouter(t.titre, t.lien);
    if (p.etape === 4 && p.heure_creation) {
      for (const v of suivi.videosAFaire(id)) ajouter(`${v.res_etat === 'corriger' ? 'Corrige les' : 'Donne les'} résultats de ta vidéo du ${jourLisible(v.jour)}`, `/parcours/videos/${v.id}`);
      for (const x of suivi.comptesRendusAFaire(id)) ajouter(x.cr && x.cr.etat === 'corriger' ? `Corrige ton update du compte du ${jourLisible(x.jour)}` : 'Fais l\'update de ton compte', `/parcours/compte-rendu/${x.jour}`);
      if (!suivi.publications(id, suivi.aujourdhui(p)).length) ajouter('Publie ta vidéo du jour', '/parcours/etape-4');
    }
    // Ce qui est obligatoire, même pour un élève passé à une étape par le coach (seuls L1, L2 et les 3 vidéos tests
    // peuvent être sautés) : niche, compte TikTok, 3 heures, programme de coaching, dans l'ordre du parcours.
    if (p.etape >= 4) {
      const st = parcours.strategie(id);
      if (!st.envoye && !st.valide) ajouter(p.niche_refus ? 'Propose une autre niche' : 'Envoie ta niche', '/parcours/etape-3#strategie');
      if (!p.compte_tiktok && !p.compte_livraison_le) ajouter('Ajoute ton compte TikTok', '/parcours/etape-4#compte');
      if (!p.heure_creation) ajouter('Choisis tes 3 heures', '/parcours/etape-4');
    }
    if ([3, 4].includes(p.etape) && !coaching.aUnPlanning(id)) ajouter('Réserve tes coachings de la semaine', '/coaching');
    // Un coaching aujourd'hui ou demain, sans demande d'aide ces 3 derniers jours, et sans « Je n'ai aucune question » :
    // « Un problème ? Dis-le à ton coach ».
    try {
      const proche = seanceProche(id);
      const recente = commandes.db.prepare("SELECT 1 FROM messages_coach WHERE discord_id = ? AND cree_le >= ? LIMIT 1").get(id, new Date(Date.now() - 3 * 864e5).toISOString());
      if (proche && !recente && !aucuneQuestion(id, proche)) ajouter('Ton coaching approche : un problème ? Dis-le à ton coach', '/aide');
    } catch { /* pas de séance */ }
    if (p.etape >= 4 && p.fuseau) for (const x of updatesMois.aFaire(id, suivi.aujourdhui(p))) ajouter(x.titre, '/parcours/mois');
    const e = config.offres.elite;
    const video = [null, e.wistiaEtape1, e.wistiaEtape2, e.wistiaEtape3, e.wistiaEtape4, e.wistiaGoat][Math.min(p.etape, 5)] || null;
    // Le décompte de la tâche la plus importante (son délai, ou son échéance à l'étape 4).
    const tache = p.etape === 4 ? suivi.tache(p) : t;
    const ech = tache && (tache.delai || tache.echeance);
    return { etape: Math.min(p.etape, 5), items, video, fin: ech ? ech.fin : null, duree: ech ? ech.duree : null };
  }

  // ---- Étape 4 : publication et suivi ----
  const MESSAGES_ETAPE4 = {
    monetisation: 'Envoyé : ton coach vérifie ta capture et te répond.',
    preuve: 'Envoyée : ton coach la regarde.',
    rappel: 'C\'est noté : Floh te rappellera de revenir faire l\'update de ta vidéo à l\'heure choisie.',
    compte: 'Ta soumission est en cours d\'examen : tu recevras une notification quand ton coach aura approuvé ton compte. En attendant, choisis tes 3 heures.',
    heures: 'Tes heures sont enregistrées. Floh te les rappellera chaque jour.',
    publication: 'Vidéo déclarée. Dans 24 h, tu donneras ses résultats.',
    'compte-rendu': 'Update du compte envoyé. Ton coach le regarde, Floh te prévient de sa décision.',
    resultat: 'Résultats envoyés. Ton coach les regarde, Floh te prévient de sa décision.',
  };
  function pageEtape4(x, commun, message) {
    const id = x.session.id;
    const jour = suivi.aujourdhui(x.p);
    return V.pageEtape4(config, { ...commun, aujourdhui: x.p.fuseau ? jour : null, publications: suivi.publications(id, jour), videos: suivi.videos(id).slice(0, 21).map((v) => ({ ...v, updateLe: updateDeLaVideo(x.p, v) })),
      aFaire: suivi.comptesRendusAFaire(id), updateDuJour: suivi.compteRendu(id, jour), stats: suivi.stats(id), message,
      avis: parcours.soumissions(id, 4).slice().sort((a, b) => String(b.cree_le).localeCompare(String(a.cree_le))), remarquesDe, maxMo, formation: config.formation,
      preuves: parcours.preuvesDues(id), prochainUpdate: prochainUpdateDe(x.p) });
  }
  // L'update d'une vidéo : à l'heure de résultats de l'élève, au moins 24 h après sa publication.
  function updateDeLaVideo(p, v) {
    const pret = Date.parse(v.cree_le) + 24 * 3600 * 1000;
    if (!p.fuseau || !p.heure_compte_rendu) return new Date(pret).toISOString();
    const min = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
    const ecart = (min(p.heure_compte_rendu) - min(heureDans(p.fuseau, new Date(pret))) + 1440) % 1440;
    return new Date(pret + ecart * 60000 - (pret % 60000)).toISOString();
  }
  // Le prochain update : la prochaine fois qu'arrive l'heure de résultats de l'élève (à son heure locale).
  function prochainUpdateDe(p) {
    if (!p.fuseau || !p.heure_compte_rendu) return null;
    const min = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
    const now = new Date();
    let ecart = (min(p.heure_compte_rendu) - min(heureDans(p.fuseau, now)) + 1440) % 1440;
    if (ecart === 0) ecart = 1440;
    return new Date(now.getTime() + ecart * 60000 - now.getUTCSeconds() * 1000).toISOString();
  }
  // « Se faire juger » : les 3 spots ; libérer un spot (ou tous) ; toutes les vidéos déclarées.
  app.get('/parcours/etape-4/avis', (req, res) => {
    const x = membreParcours(req, res, '/parcours/etape-4/avis');
    if (!x) return;
    if (x.p.etape < 4) return res.redirect(303, '/parcours');
    const fait = { libere: 'Spot libéré.', tous: 'Les spots sont libérés.' }[req.query.fait];
    res.send(V.pageSpots(config, { espace: x.espace, parcours: x.p, avis: parcours.soumissions(x.session.id, 4).slice().sort((a, b) => String(a.cree_le).localeCompare(String(b.cree_le))),
      remarquesDe, maxMo, formation: config.formation, message: fait ? { texte: fait } : req.query.erreur ? { erreur: true, texte: String(req.query.erreur).slice(0, 200) } : null }));
  });
  app.post('/parcours/etape-4/avis/liberer-tout', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/etape-4/avis');
    if (!x) return;
    parcours.libererTousLesSpots(x.session.id);
    res.redirect(303, '/parcours/etape-4/avis?fait=tous');
  });
  app.post('/parcours/etape-4/avis/:id/liberer', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/etape-4/avis');
    if (!x) return;
    const r = parcours.libererSpot(x.session.id, req.params.id);
    res.redirect(303, r.erreur ? `/parcours/etape-4/avis?erreur=${encodeURIComponent(r.erreur)}` : '/parcours/etape-4/avis?fait=libere');
  });
  app.get('/parcours/etape-4/videos', (req, res) => {
    const x = membreParcours(req, res, '/parcours/etape-4/videos');
    if (!x) return;
    res.send(V.pageMesVideos(config, { espace: x.espace, videos: suivi.videos(x.session.id) }));
  });
  // Une image n'est acceptée que si ce membre l'a lui-même envoyée.
  const imageDe = (nom, discordId) => (nom && parcours.imageDuMembre(String(nom), discordId) ? String(nom) : null);
  app.post('/parcours/etape-4/heures', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/etape-4');
    if (!x) return;
    if (x.p.etape < 4) { res.redirect(303, '/parcours'); return; }
    const b = req.body;
    const r = suivi.choisirHeures(x.session.id, { creation: b.creation, publication: b.publication, compteRendu: b.compte_rendu, fuseau: String(b.fuseau || '') });
    if (r.erreur) { res.status(400).send(pageEtape4(x, { espace: x.espace, parcours: x.p, tache: parcours.tache(x.session.id) }, { erreur: true, texte: r.erreur })); return; }
    prevenir('activiteEleve', parcours.get(x.session.id), `a choisi ses **3 heures** : création ${b.creation}, publication ${b.publication}, résultats ${b.compte_rendu}.`);
    res.redirect(303, '/parcours/etape-4?ok=heures');
  });
  app.post('/parcours/etape-4/tuto', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/etape-4');
    if (!x) return;
    parcours.marquerTuto(x.session.id, String(req.body.axe || ''));
    res.redirect(303, '/parcours/etape-4#avis');
  });
  // « Mon coach me livre mon compte » : la demande, l'annulation ; la livraison par le coach (fiche).
  app.post('/parcours/etape-4/livraison', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/etape-4');
    if (!x) return;
    const r = parcours.demanderLivraison(x.session.id, req.body.note_livraison);
    if (!r.erreur) prevenir('activiteEleve', r.parcours, `demande un **compte TikTok livré par toi**${r.parcours.compte_livraison_note ? ` : ${r.parcours.compte_livraison_note}` : ''}.`, `/admin/membres/${encodeURIComponent(x.session.id)}#compte`);
    res.redirect(303, '/parcours/etape-4#compte');
  });
  app.post('/parcours/etape-4/livraison/annuler', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/etape-4');
    if (!x) return;
    parcours.annulerLivraison(x.session.id);
    res.redirect(303, '/parcours/etape-4#compte');
  });
  app.post('/admin/membres/:id/compte/livrer', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    const id = String(req.params.id);
    const r = parcours.livrerCompte(id, String(req.body.compte || '').trim());
    if (r.erreur) return res.redirect(303, `/admin/membres/${encodeURIComponent(id)}?erreur=${encodeURIComponent(r.erreur)}#compte`);
    const mot = String(req.body.message || '').trim().slice(0, 600);
    prevenir('messageEleve', r.parcours, `📱 **Ton compte TikTok est prêt** : ${r.parcours.compte_tiktok}${mot ? `\n${mot}` : ''}\nIl est déjà validé : choisis maintenant tes 3 heures à l'étape 4.`, '/parcours/etape-4');
    if (mot) parcours.ajouterRemarque(id, { texte: `Ton compte TikTok est livré : ${r.parcours.compte_tiktok}\n${mot}` });
    res.redirect(303, `/admin/membres/${encodeURIComponent(id)}#compte`);
  });
  // 10K : la preuve de monétisation ; les preuves d'audience et de RPM (captures), validées par le coach.
  app.post('/parcours/etape-4/monetisation', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/etape-4');
    if (!x) return;
    const r = parcours.envoyerMonetisation(x.session.id, { vue: req.body.vue, resultat: req.body.resultat, capture: imageDe(req.body.capture, x.session.id) });
    if (r.erreur) { res.status(400).send(pageEtape4(x, { espace: x.espace, parcours: x.p, tache: parcours.tache(x.session.id) }, { erreur: true, texte: r.erreur })); return; }
    prevenir('activiteEleve', r.parcours, `a envoyé sa **preuve de monétisation** (candidature ${req.body.resultat === 'acceptee' ? 'acceptée' : 'refusée'}) : à vérifier.`, `/admin/membres/${encodeURIComponent(x.session.id)}#monetisation`);
    if (req.body.resultat === 'acceptee') prevenir('monetisationPublique', r.parcours);
    res.redirect(303, '/parcours/etape-4?ok=monetisation');
  });
  app.post('/parcours/etape-4/preuve/:type', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/etape-4');
    if (!x) return;
    const type = String(req.params.type);
    const r = parcours.envoyerPreuve(x.session.id, type, imageDe(req.body.capture, x.session.id));
    if (r.erreur) { res.status(400).send(pageEtape4(x, { espace: x.espace, parcours: x.p, tache: parcours.tache(x.session.id) }, { erreur: true, texte: r.erreur })); return; }
    prevenir('activiteEleve', r.parcours, `a envoyé sa **preuve ${type === 'rpm' ? 'de RPM' : 'd\'audience'}** : à vérifier.`, `/admin/membres/${encodeURIComponent(x.session.id)}#monetisation`);
    res.redirect(303, '/parcours/etape-4?ok=preuve');
  });
  // Le lien du compte TikTok : demandé au passage à l'étape 4.
  app.post('/parcours/etape-4/compte', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/etape-4');
    if (!x) return;
    if (x.p.etape < 4) { res.redirect(303, '/parcours'); return; }
    const { lienCompte } = require('./tiktok');
    const l = lienCompte(req.body.compte);
    if (!l) { res.status(400).send(pageEtape4(x, { espace: x.espace, parcours: x.p, tache: parcours.tache(x.session.id) }, { erreur: true, texte: 'Colle le lien de ton profil TikTok, par exemple https://www.tiktok.com/@ton.compte.' })); return; }
    const r = parcours.envoyerCompte(x.session.id, l, { methode: req.body.methode || undefined, abonnes: req.body.abonnes });
    if (r.erreur) { res.status(400).send(pageEtape4(x, { espace: x.espace, parcours: x.p, tache: parcours.tache(x.session.id) }, { erreur: true, texte: r.erreur })); return; }
    prevenir('activiteEleve', r.parcours, `a ${r.changement ? 'changé' : 'envoyé'} son **compte TikTok** : ${l}\nÀ valider.`, `/admin/membres/${encodeURIComponent(x.session.id)}#compte`);
    res.redirect(303, '/parcours/etape-4?ok=compte');
  });
  app.post('/parcours/etape-4/publication', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/etape-4');
    if (!x) return;
    if (x.p.etape < 4) { res.redirect(303, '/parcours'); return; }
    if (!x.p.compte_tiktok) { res.redirect(303, '/parcours/etape-4#compte'); return; }
    const liens = String(req.body.liens || '').split(/\s+/).filter(Boolean);
    const r = suivi.declarer(x.session.id, { liens, capture: imageDe(req.body.capture, x.session.id) });
    if (r.erreur) { res.status(400).send(pageEtape4(x, { espace: x.espace, parcours: x.p, tache: parcours.tache(x.session.id) }, { erreur: true, texte: r.erreur })); return; }
    prevenir('activiteEleve', x.p, `a **publié** ${liens.length > 1 ? `${liens.length} vidéos` : 'sa vidéo du jour'} :\n${liens.slice(0, 5).join('\n')}`, `/admin/membres/${encodeURIComponent(x.session.id)}/profil`);
    res.redirect(303, '/parcours/etape-4?ok=publication');
  });
  // Update du compte : aujourd'hui (ou hier en retard), ou un update à corriger.
  function compteRenduMembre(req, res) {
    const jour = String(req.params.jour || '');
    const x = membreParcours(req, res, `/parcours/compte-rendu/${encodeURIComponent(jour)}`);
    if (!x) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || x.p.etape < 4) { res.redirect(303, '/parcours/etape-4'); return null; }
    const cr = suivi.compteRendu(x.session.id, jour);
    if (cr && cr.etat === 'valide') {
      res.send(P.pageMessage(config, 'Update validé', `Ton update du compte du ${jourLisible(jour)} est validé par ton coach.`, { lien: '/parcours/etape-4', texteLien: 'Étape 4' }));
      return null;
    }
    const remarques = parcours.remarques(x.session.id).filter((r) => String(r.texte || '').startsWith(`Update du compte du ${jourLisible(jour)}`));
    return { ...x, jour, cr, remarques };
  }
  app.get('/parcours/compte-rendu/:jour', (req, res) => {
    const x = compteRenduMembre(req, res);
    if (!x) return;
    res.send(V.pageCompteRendu(config, { espace: x.espace, parcours: x.p, jour: x.jour, cr: x.cr, remarques: x.remarques }));
  });
  app.post('/parcours/compte-rendu/:jour', formulaire, (req, res) => {
    const x = compteRenduMembre(req, res);
    if (!x) return;
    const b = req.body;
    const d = { abonnes: b.abonnes, vues_28j: b.vues_28j, revenus_28j: b.revenus_28j, capture: imageDe(b.capture, x.session.id), question: b.question };
    const r = suivi.enregistrerCompteRendu(x.session.id, x.jour, d);
    if (r.erreur) {
      const saisi = { ...(x.cr || {}), vues_28j: b.vues_28j, revenus_28j: b.revenus_28j, question: b.question, capture_revenus: d.capture || (x.cr && x.cr.capture_revenus) || null };
      res.status(400).send(V.pageCompteRendu(config, { espace: x.espace, parcours: x.p, jour: x.jour, cr: saisi, remarques: x.remarques, erreur: r.erreur }));
      return;
    }
    prevenir('compteRenduRecu', r.compteRendu, x.p);
    if (r.dixK) {
      prevenir('messageEleve', x.p, '🎉 **Tu viens d\'atteindre les 10 000 abonnés !** Ouvre l\'étape 4 : le formulaire pour rejoindre la monétisation t\'attend.', '/parcours/etape-4#monetisation');
      prevenir('activiteEleve', x.p, 'vient d\'atteindre les **10 000 abonnés** : formulaire de monétisation ouvert.');
    }
    res.redirect(303, '/parcours/etape-4?ok=compte-rendu');
  });
  // Résultats d'une vidéo (24 h après la publication ; mise à jour possible ensuite : nouvelle capture, vues, revenus).
  function videoMembre(req, res) {
    const x = membreParcours(req, res, `/parcours/videos/${encodeURIComponent(req.params.id)}`);
    if (!x) return null;
    const v = suivi.video(req.params.id);
    if (!v || v.discord_id !== x.session.id) { res.redirect(303, '/parcours/etape-4'); return null; }
    const remarques = parcours.remarques(x.session.id).filter((r) => String(r.texte || '').startsWith(`Résultats de ta vidéo du ${jourLisible(v.jour)}`));
    return { ...x, v, remarques };
  }
  app.get('/parcours/videos/:id', (req, res) => {
    const x = videoMembre(req, res);
    if (!x) return;
    res.send(V.pageResultatVideo(config, { espace: x.espace, parcours: x.p, video: x.v, remarques: x.remarques }));
  });
  app.post('/parcours/videos/:id', formulaire, (req, res) => {
    const x = videoMembre(req, res);
    if (!x) return;
    const b = req.body;
    const r = suivi.enregistrerResultat(x.session.id, x.v.id, { vues: b.vues, abonnes: b.abonnes, revenus: b.revenus, rpm: b.rpm, capture: imageDe(b.capture, x.session.id),
      rappelRevenus: b.maj === 'non' ? (b.rappel_iso || 'invalide') : null });
    if (r.rappel) return res.redirect(303, '/parcours/etape-4?ok=rappel');
    if (r.erreur) { res.status(400).send(V.pageResultatVideo(config, { espace: x.espace, parcours: x.p, video: { ...x.v, res_vues: b.vues, res_revenus: b.revenus }, remarques: x.remarques, erreur: r.erreur })); return; }
    prevenir('resultatRecu', r.video, x.p);
    prevenir('resultatPublic', r.video, x.p);
    res.redirect(303, '/parcours/etape-4?ok=resultat');
  });
  // Captures envoyées par le membre (compte du jour, revenus).
  app.post('/api/parcours/image', async (req, res) => {
    const m = membreApi(req);
    if (m.erreur) { req.resume(); res.status(m.statut).json({ erreur: m.erreur }); return; }
    try {
      const r = await parcours.recevoirImage(req, { type: req.get('content-type'), taille: Number(req.get('content-length')) || 0 }, m.session.id);
      if (r.erreur) { req.resume(); res.status(400).json(r); return; }
      res.json(r);
    } catch (err) {
      console.error('[parcours] image du membre :', err.message);
      res.status(500).json({ erreur: 'Envoi impossible.' });
    }
  });


  // ---- Formation : 4 modules, des tests, des exercices corrigés par l'IA ----
  const TYPES_EX = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/3gpp': '3gp', 'video/x-m4v': 'm4v', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  const messageDe = (req, textes = {}) => (req.query.erreur ? { erreur: true, texte: String(req.query.erreur).slice(0, 200) } : textes[req.query.fait] ? { texte: textes[req.query.fait] } : null);
  // Vue du coach : chaque module avec le nombre de prompts prêts.
  const modulesCoach = () => Object.entries(exercices.MODULES).map(([code, d]) => {
    const ex = code === 'coaching' ? [] : exercices.zone(code);
    return { code, ...d, ouvert: true, total: ex.length, prets: ex.filter((e) => e.prompt).length };
  });
  const testsCoach = (zone) => exercices.tests(zone).map((t) => ({ ...t, exercices: exercices.zone(zone).filter((e) => e.groupe === t.code) }));
  // Le coach ou un élève de l'accompagnement.
  // L'étape du parcours fixée par le coach compte : à partir de l'étape 2, le Lazy Mode est fait ; à partir de l'étape 4 (Suivi), Lance-toi aussi.
  // OVERMAXX Mode reste facultatif. Rien n'est redemandé.
  function synchroniserEtape(p) {
    if (!p) return;
    const zones = [...(p.etape >= 2 ? ['lazy'] : []), ...(p.etape >= 4 ? ['lancement'] : [])];
    if (zones.length) exercices.acquerir(p.discord_id, zones);
  }
  function visiteurFormation(req, res, retour) {
    const session = lireSession(req, config.secretApp);
    if (session && estLeCoach(session)) return { coach: true, session, espace: espaceDe(session) };
    const x = membreParcours(req, res, retour);
    if (x) synchroniserEtape(x.p);
    return x;
  }
  // Nouveau parcours : l'interface Formation n'est plus affichée (élèves et coach) ; ses pages renvoient à l'accueil.
  app.get(['/formation', '/formation/*'], (req, res, next) => {
    if (!config.parcoursOvm) return next();
    const session = lireSession(req, config.secretApp);
    res.redirect(303, session && session.id === config.discord.adminId ? '/coach' : '/parcours');
  });
  app.get('/formation', (req, res) => {
    const x = visiteurFormation(req, res, '/formation');
    if (!x) return;
    if (x.coach) return res.send(FX.pageFormation(config, { espace: x.espace, modules: modulesCoach(), coach: true, message: messageDe(req) }));
    exercices.demarrer(x.session.id);
    return res.send(FX.pageFormation(config, { espace: x.espace, modules: exercices.modules(x.session.id), niveau: exercices.niveau(x.session.id), message: messageDe(req) }));
  });
  app.get('/formation/exercice/:code', (req, res) => {
    const x = visiteurFormation(req, res, `/formation/exercice/${encodeURIComponent(req.params.code)}`);
    if (!x) return;
    const e = exercices.un(req.params.code);
    if (!e) return res.redirect(303, '/formation');
    if (x.coach) return res.redirect(303, `/admin/exercices/${encodeURIComponent(e.code)}`);
    if (!exercices.moduleOuvert(x.session.id, e.zone)) return res.redirect(303, `/formation?erreur=${encodeURIComponent('Ce module n\'est pas encore ouvert.')}`);
    const etat = exercices.parcoursZone(x.session.id, e.zone).find((y) => y.code === e.code);
    return res.send(FX.pageExercice(config, { espace: x.espace, exercice: e, test: exercices.test(e.groupe), etat, corrections: exercices.corrections(x.session.id, e.code),
      actif: exercices.actif(), termine: Boolean((exercices.membre(x.session.id) || {})[`${e.zone}_fini_le`]), message: messageDe(req) }));
  });
  app.get('/formation/:module', (req, res) => {
    const code = req.params.module;
    if (code === 'coaching') return res.redirect(303, '/coaching');
    if (!['lazy', 'overmaxx', 'lancement'].includes(code)) return res.redirect(303, '/formation');
    const x = visiteurFormation(req, res, `/formation/${code}`);
    if (!x) return;
    if (x.coach) return res.send(FX.pageModule(config, { espace: x.espace, module: modulesCoach().find((m) => m.code === code), tests: testsCoach(code), coach: true,
      message: messageDe(req, { test: 'Test enregistré.' }) }));
    exercices.demarrer(x.session.id);
    const mo = exercices.modules(x.session.id).find((m) => m.code === code);
    if (!mo.ouvert) return res.redirect(303, `/formation?erreur=${encodeURIComponent(code === 'lazy' ? '' : 'Finis d\'abord le Lazy Mode.')}`);
    return res.send(FX.pageModule(config, { espace: x.espace, module: mo, tests: exercices.parTests(x.session.id, code), message: messageDe(req) }));
  });
  // Un fichier de l'élève (vidéo ou capture), envoyé seul ; la correction le cite ensuite par son nom.
  app.post('/api/exercices/fichier', async (req, res) => {
    const m = membreApi(req);
    if (m.erreur) { req.resume(); return res.status(m.statut).json({ erreur: m.erreur }); }
    const type = String(req.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const ext = TYPES_EX[type];
    if (!ext) { req.resume(); return res.status(400).json({ erreur: 'Format non accepté : une vidéo MP4 ou MOV, ou une image JPG, PNG ou WEBP.' }); }
    const max = (type.startsWith('video/') ? 100 : 10) * 1024 * 1024;
    if (Number(req.get('content-length')) > max) { req.resume(); return res.status(400).json({ erreur: `Fichier trop lourd (maximum ${max / 1048576} Mo).` }); }
    const nom = `${m.session.id}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
    try {
      const r = await enregistrerFlux(req, require('path').join(dossierExercices, nom), max);
      if (r.erreur) { req.resume(); return res.status(400).json({ erreur: r.erreur }); }
      exercices.noterFichier(nom, m.session.id, type);
      return res.json({ nom });
    } catch (err) {
      console.error('[exercices] fichier :', err.message);
      return res.status(500).json({ erreur: 'L\'envoi a échoué. Réessaie.' });
    }
  });
  // Un module vient d'être fini : l'élève est prévenu de ce qui s'ouvre.
  function finsDeModules(discordId) {
    const p = parcours.get(discordId);
    for (const z of exercices.noterFins(discordId)) {
      const mo = exercices.modules(discordId).find((m) => m.code === z);
      const texte = { lazy: `🏆 **Lazy Mode terminé${mo && mo.rapide ? ' en moins de 3 jours' : ''} !** OVERMAXX Mode et Lance-toi mon ami sont ouverts.`,
        lancement: '🚀 **Lance-toi mon ami terminé !** Le module Coaching est ouvert : réserve ton coaching d\'entrée.',
        overmaxx: '🔥 **OVERMAXX Mode terminé !** Bravo.' }[z];
      if (p && texte) prevenir('messageEleve', p, texte, '/formation');
      if (p) prevenir('activiteEleve', p, `a terminé le module **${exercices.MODULES[z].titre}**.`, `/admin/membres/${encodeURIComponent(discordId)}`);
    }
  }
  // La correction : vérifiée tout de suite, faite à part ; l'élève est prévenu du résultat.
  function corrigerPuisPrevenir(id) {
    return exercices.lancer(id, cheminExercice).then((c) => {
      if (!c || c.statut === 'en_cours') return c;
      const e = exercices.un(c.code) || { titre: c.code };
      const t = exercices.test(e.groupe);
      const nomEx = t ? `${t.titre.split(' · ')[0]} · ${e.titre}` : e.titre;
      const p = parcours.get(c.discord_id);
      const lien = `/formation/exercice/${encodeURIComponent(c.code)}`;
      const n = c.note === null ? '' : `${String(c.note).replace('.', ',')}/10`;
      const texte = { valide: `✅ **${nomEx} : validé avec ${n}.**${c.note >= 8 ? ' Excellent travail !' : ''} L'exercice suivant est ouvert.`,
        a_refaire: `**${nomEx} : ${n}, à refaire.** Lis la correction, puis renvoie ta version (6/10 pour valider).`,
        incomplet: `**${nomEx} : la correction n'a pas donné de note.** Lis-la, puis renvoie ta version.`,
        erreur: `**${nomEx} : la correction n'a pas pu se faire.** Elle ne compte pas : renvoie tes fichiers dans un moment.` }[c.statut];
      if (p && texte) prevenir('messageEleve', p, texte, lien);
      if (c.statut === 'erreur') console.error(`[exercices] correction ${c.id} : ${c.erreur}`);
      if (c.statut === 'valide') finsDeModules(c.discord_id);
      // 5 essais ratés sur le même exercice : le coach est prévenu (l'élève bloque).
      const rates = exercices.corrections(c.discord_id, c.code).filter((x) => ['a_refaire', 'incomplet'].includes(x.statut)).length;
      if (p && ['a_refaire', 'incomplet'].includes(c.statut) && rates === 5) prevenir('activiteEleve', p, `bloque sur **${nomEx}** : 5 essais ratés. Regarde sa dernière copie.`, `/admin/exercices/correction/${c.id}`);
      return c;
    }).catch((err) => console.error('[exercices] correction :', err.message));
  }
  app.locals.corrigerExercice = corrigerPuisPrevenir;
  app.post('/api/exercices/:code/corriger', json, (req, res) => {
    const m = membreApi(req);
    if (m.erreur) return res.status(m.statut).json({ erreur: m.erreur });
    synchroniserEtape(m.p);
    const r = exercices.soumettre(m.session.id, req.params.code, (req.body || {}).fichiers);
    if (r.erreur) return res.status(400).json(r);
    setImmediate(() => corrigerPuisPrevenir(r.correction.id));
    return res.json({ id: r.correction.id, statut: r.correction.statut });
  });
  app.get('/api/exercices/correction/:id', (req, res) => {
    const session = lireSession(req, config.secretApp);
    const c = exercices.correction(req.params.id);
    if (!session || !c || (c.discord_id !== session.id && !estLeCoach(session))) return res.status(404).json({ erreur: 'Introuvable.' });
    return res.json({ id: c.id, statut: c.statut, note: c.note });
  });
  app.get('/fichiers/exercices/:nom', (req, res) => {
    const session = lireSession(req, config.secretApp);
    const chemin = cheminExercice(req.params.nom);
    const f = chemin && exercices.fichier(req.params.nom);
    if (!session || !f || (f.discord_id !== session.id && !estLeCoach(session))) { res.status(404).end(); return; }
    res.set('Cache-Control', 'private, max-age=86400');
    res.type(f.type).sendFile(chemin, (err) => { if (err && !res.headersSent) res.status(404).end(); });
  });
  // Coach : la vue Formation remplace l'ancienne liste ; un exercice ouvre ses réglages.
  app.get('/admin/exercices', (req, res) => res.redirect(302, '/formation'));
  app.get('/admin/exercices/:code', (req, res) => {
    if (!estAdmin(req, res, `/admin/exercices/${encodeURIComponent(req.params.code)}`)) return;
    const e = exercices.un(req.params.code);
    if (!e) return res.redirect(303, '/formation');
    const copies = commandes.db.prepare('SELECT * FROM corrections WHERE code = ? ORDER BY id DESC LIMIT 30').all(e.code)
      .map((c) => ({ ...c, nom: (parcours.get(c.discord_id) || {}).pseudo || null }));
    return res.send(FX.pageReglagesExercice(config, { espace: espaceDe(lireSession(req, config.secretApp)), exercice: e, test: exercices.test(e.groupe), copies,
      actif: exercices.actif(), modele: gemini.modele, message: messageDe(req, { 1: 'Exercice enregistré.' }) }));
  });
  app.post('/admin/exercices/test/:code', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/formation')) return;
    const r = exercices.definirTest(req.params.code, { description: (req.body || {}).description, lecon: (req.body || {}).lecon });
    const t = exercices.test(req.params.code);
    const base = t ? `/formation/${t.zone}` : '/formation';
    return res.redirect(303, r.erreur ? `${base}?erreur=${encodeURIComponent(r.erreur)}#test-${encodeURIComponent(req.params.code)}` : `${base}?fait=test#test-${encodeURIComponent(req.params.code)}`);
  });
  app.post('/admin/exercices/:code', express.urlencoded({ extended: false, limit: '200kb' }), (req, res) => {
    if (!estAdmin(req, res, '/formation')) return;
    const b = req.body || {};
    const r = exercices.definir(req.params.code, { prompt: b.prompt, consigne: b.consigne, titre: b.titre });
    if (r.erreur) return res.redirect(303, `/formation?erreur=${encodeURIComponent(r.erreur)}`);
    return res.redirect(303, `/admin/exercices/${encodeURIComponent(req.params.code)}?fait=1`);
  });
  app.get('/admin/exercices/correction/:id', (req, res) => {
    if (!estAdmin(req, res, '/formation')) return;
    const c = exercices.correction(req.params.id);
    if (!c) return res.redirect(303, '/formation');
    const p = parcours.get(c.discord_id);
    return res.send(FX.pageCorrectionCoach(config, { espace: espaceDe(lireSession(req, config.secretApp)), correction: c, exercice: exercices.un(c.code), nom: p && (p.pseudo || p.nom),
      message: req.query.fait ? { texte: req.query.fait === 'valide' ? 'Exercice validé : l\'élève est prévenu.' : 'Copie refusée : l\'élève est prévenu.' } : null }));
  });
  app.post('/admin/exercices/correction/:id/forcer', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/formation')) return;
    const d = String((req.body || {}).decision || '');
    const r = exercices.forcer(req.params.id, d);
    if (r.erreur || !r.correction) return res.redirect(303, '/formation');
    const c = r.correction; const e = exercices.un(c.code) || { titre: c.code };
    prevenir('messageEleve', parcours.get(c.discord_id), d === 'valide' ? `✅ **${e.titre} : ton coach a validé ta copie.** L'exercice suivant est ouvert.`
      : `**${e.titre} : ton coach a refusé ta copie.** Renvoie une nouvelle version.`, `/formation/exercice/${encodeURIComponent(c.code)}`);
    if (d === 'valide') finsDeModules(c.discord_id);
    return res.redirect(303, `/admin/exercices/correction/${c.id}?fait=${d}`);
  });
  // 10 jours après la fin d'un module : fichiers et textes des corrections effacés (une fois par heure).
  let derniereRevue = 0;
  app.locals.purgerFormation = () => exercices.purger((nom) => { const ch = cheminExercice(nom); if (ch) require('fs').rmSync(ch, { force: true }); });
  const purgerSiBesoin = () => { if (Date.now() - derniereRevue > 36e5) { derniereRevue = Date.now(); try { app.locals.purgerFormation(); } catch (err) { console.error('[exercices] purge :', err.message); } } };

  // ---- Sinistré : sa fiche de sinistre ----
  function pageSinistreDe(x, erreur) {
    const s = sinistres.enCours(x.session.id);
    const remarques = parcours.remarques(x.session.id).filter((r) => String(r.texte || '').startsWith('Fiche de sinistre'));
    return V.pageSinistre(config, { espace: x.espace, parcours: x.p, sinistre: s, joursAbsence: sinistres.joursAbsence(x.session.id), remarques, erreur });
  }
  app.get('/sinistre', (req, res) => {
    const x = membreParcours(req, res, '/sinistre', { sinistreOk: true });
    if (!x) return;
    if (!sinistres.estSinistre(x.p)) { res.redirect(302, '/parcours'); return; }
    res.send(pageSinistreDe(x));
  });
  app.post('/sinistre', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/sinistre', { sinistreOk: true });
    if (!x) return;
    if (!sinistres.estSinistre(x.p)) { res.redirect(303, '/parcours'); return; }
    const r = sinistres.remplirFiche(x.session.id, { pourquoi: req.body.pourquoi, engagements: req.body.engagements });
    if (r.erreur) { res.status(400).send(pageSinistreDe(x, r.erreur)); return; }
    prevenir('ficheSinistre', x.p, r.sinistre);
    res.redirect(303, '/sinistre');
  });

  // Mon profil : tableau de bord des récompenses, objectifs, statistiques.
  const donneesProfil = (p) => ({ parcours: p, tableau: suivi.tableau(p.discord_id), stats: suivi.stats(p.discord_id), recompenses: suivi.recompenses(p.discord_id) });
  // Un membre tel que les autres le voient : prénom ou pseudo (jamais le nom complet), photo, rang, chaîne.
  const membreVu = (id) => {
    const p = parcours.get(id) || {};
    const profil = qProfils.get.get(id) || {};
    return { id, nom: profil.prenom || p.pseudo || 'Membre', avatar: profil.avatar || null, role: roleLePlusHaut(suivi.recompenses(id)), chaine: communaute.chaine(id) };
  };
  const decaler = (jour, n) => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  function donneesMonProfil(p) {
    const id = p.discord_id;
    trophees.verifier(id);
    const profil = qProfils.get.get(id) || {};
    const aujourdhui = p.fuseau ? suivi.aujourdhui(p) : new Date().toISOString().slice(0, 10);
    const entree = (p.entree_le || aujourdhui).slice(0, 10);
    const debut = entree > decaler(aujourdhui, -45) ? entree : decaler(aujourdhui, -45);
    const videosParJour = {};
    for (const v of suivi.videos(id)) (videosParJour[v.jour] = videosParJour[v.jour] || []).push(v);
    const crs = Object.fromEntries(suivi.comptesRendus(id).map((c) => [c.jour, c]));
    const ordre = ['corriger', 'attente', 'valide'];
    const jours = [];
    for (let j = debut; j <= decaler(aujourdhui, 3); j = decaler(j, 1)) {
      const vids = (videosParJour[j] || []).slice().reverse();
      const etats = [...vids.map((v) => v.res_etat), crs[j] && crs[j].etat].filter(Boolean);
      const e = ordre.find((x) => etats.includes(x)) || (vids.length ? 'publie' : 'vide');
      jours.push({ j, aujourdhui: j === aujourdhui, futur: j > aujourdhui, e, etape4: p.etape >= 4, cr: crs[j] || null,
        videos: vids.map((v) => ({ id: v.id, lien: v.lien, etat: v.res_etat, vues: v.res_vues, revenus: v.res_revenus, pret: v.pret })) });
    }
    const envoyes = new Set(Object.values(crs).filter((c) => c.envoye_le).map((c) => c.jour));
    const chaine = communaute.chaine(id);
    const suivis = communaute.suivis(id);
    const tache = p.etape === 4 ? suivi.tache(p) : parcours.tache(id);
    return {
      parcours: p, prenom: profil.prenom, avatar: profil.avatar, stats: suivi.stats(id) || {}, role: roleLePlusHaut(suivi.recompenses(id)) || 'elite',
      jourDepuis: Math.max(1, Math.floor((Date.now() - new Date(p.entree_le)) / 864e5) + 1), jours, chaine, flamme: communaute.flamme(chaine),
      derniers7: [7, 6, 5, 4, 3, 2, 1].map((k) => envoyes.has(decaler(aujourdhui, -k))), tache,
      suivis: suivis.filter((s) => s.type !== 'concurrent').map((s) => membreVu(s.suivi)), concurrents: suivis.filter((s) => s.type === 'concurrent').map((s) => membreVu(s.suivi)),
      nbSuivis: suivis.length, nbConcurrents: communaute.concurrents(id).length, activite: activiteDe(id), aujourdhui,
      invitations: communaute.invitationsRecues(id).length, notifications: notifsAdmin.nonLuesMembre(id),
      remarquesNouvelles: commandes.db.prepare('SELECT COUNT(*) n FROM remarques WHERE discord_id = ? AND COALESCE(modifie_le, cree_le) > ?').get(id, profil.remarques_vues_le || '').n,
      salleTrophees: { moi: { obtenus: trophees.obtenus(id), total: trophees.TROPHEES.length }, badges: evenements.badgesDe(id),
        concurrents: suivis.filter((x) => x.type === 'concurrent').map((x) => ({ ...membreVu(x.suivi), trophees: trophees.obtenus(x.suivi).slice(0, 3), nb: trophees.obtenus(x.suivi).length })) },
      ...carrousel(p, aujourdhui), seances: coaching.prochainesSeances(id, 14).filter((x) => !x.touchee)
        .map((x) => ({ date: x.date, heure: x.heure, debut: new Date(x.debut).toISOString(), type: C.NOMS_TYPES[x.type] || 'Coaching' })),
    };
  }
  // Le carrousel de Mon profil : place au classement, revenus du mois, prochain objectif.
  function carrousel(p, aujourdhui) {
    const liste = classement();
    const moi = liste.find((x) => x.id === p.discord_id);
    const mois = aujourdhui.slice(0, 7);
    const stats = suivi.stats(p.discord_id) || {};
    return {
      rang: moi && moi.revenus > 0 ? moi.rang : null, totalClasses: liste.length,
      revenusMois: Math.round(suivi.gains(p.discord_id).filter((g) => g.jour.slice(0, 7) === mois).reduce((t, g) => t + g.gain, 0) * 100) / 100,
      objectif: (stats.objectifs || []).find((o) => !o.atteint) || null,
    };
  }
  // ---- Annonces du coach à tous les élèves Elite ----
  // Planifier : événement (bannière), remarque à un élève, message à tous. /admin/annonces reste une autre adresse.
  const pagePlanifier = (req, res) => {
    if (!estAdmin(req, res, '/admin/planifier')) return;
    // La page Planifier n'existe plus : les événements sont dans Gestion › Événements ; seul « Envoyer un message » reste ici.
    if (!['remarque', 'message'].includes(req.query.onglet) && !req.query.fait && !req.query.erreur) return res.redirect(302, '/admin/evenements');
    const onglet = ['remarque', 'message'].includes(req.query.onglet) ? 'message' : 'evenement';
    const qp = (id) => qProfils.get.get(id) || {};
    const fait = { modifie: 'Message modifié.', relance: `Relance envoyée à ${Number(req.query.n) || 0} élève(s).`, message: `Message envoyé à ${Number(req.query.n) || 0} élève(s).` }[req.query.fait];
    res.send(PF.pageAnnonces(config, { espace: espaceDe(lireSession(req, config.secretApp)), nbEleves: parcours.tous().length, onglet,
      envois: onglet === 'message' ? messages.envois(40) : [],
      choisis: [].concat(req.query.a || []).map(String).slice(0, 200),
      eleves: parcours.tous().map((p) => ({ id: p.discord_id, nom: qp(p.discord_id).prenom || p.pseudo || p.discord_id, pseudo: p.pseudo, etape: p.etape })).sort((x, y) => x.nom.localeCompare(y.nom, 'fr')),
      annonces: commandes.db.prepare('SELECT * FROM annonces ORDER BY id DESC LIMIT 30').all(),
      test: req.query.test ? String(req.query.test).slice(0, 200) : null,
      message: fait || (req.query.fait ? (Number(req.query.n) ? `Événement publié et envoyé à ${Number(req.query.n)} élève(s).` : 'Événement publié dans la bannière.') : null), maintenant: new Date().toISOString(),
      erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null }));
  };
  app.get('/admin/planifier', pagePlanifier);
  app.get('/admin/annonces', pagePlanifier);
  // Envoyer un message : à un ou plusieurs élèves (ids). « eleve » reste accepté (ancien formulaire de remarque).
  const envoyerMessage = (req, res, retour) => {
    const ids = [].concat(req.body.ids || [], req.body.eleve || []).flatMap((x) => String(x).split(',')).map((x) => x.trim()).filter(Boolean);
    const r = messages.envoyer({ titre: req.body.titre, texte: req.body.texte, images: imagesDe(req.body), ids });
    if (r.erreur) return res.redirect(303, retour(r.erreur));
    diffuser(r.envoi, r.remarques);
    return res.redirect(303, retour(null, r.remarques.length));
  };
  app.post(['/admin/planifier/message', '/admin/planifier/remarque'], formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/planifier?onglet=message')) return;
    envoyerMessage(req, res, (erreur, n) => (erreur ? `/admin/planifier?onglet=message&erreur=${encodeURIComponent(erreur)}` : `/admin/planifier?onglet=message&fait=message&n=${n}`));
  });
  // Modifier un message (jamais le supprimer) : ceux qui l'avaient lu sont prévenus.
  app.post('/admin/messages/:id', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/planifier?onglet=message')) return;
    const r = messages.modifier(req.params.id, { titre: req.body.titre, texte: req.body.texte });
    if (r.erreur) return res.redirect(303, `/admin/planifier?onglet=message&erreur=${encodeURIComponent(r.erreur)}`);
    for (const d of r.dejaLu) prevenir('remarqueModifiee', parcours.get(d.id));
    return res.redirect(303, '/admin/planifier?onglet=message&fait=modifie');
  });
  // Relancer ceux qui ne l'ont pas encore lu.
  app.post('/admin/messages/:id/relancer', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/planifier?onglet=message')) return;
    const e = messages.envoi(req.params.id);
    if (!e) return res.redirect(303, `/admin/planifier?onglet=message&erreur=${encodeURIComponent('Message introuvable.')}`);
    const cibles = e.destinataires.filter((d) => !d.lu).map((d) => ({ id: d.remarqueId, parcours: parcours.get(d.id) })).filter((x) => x.parcours);
    diffuser(e, cibles, { relance: true });
    return res.redirect(303, `/admin/planifier?onglet=message&fait=relance&n=${cibles.length}`);
  });
  // Ancienne modification d'une remarque seule (remarques écrites avant « Envoyer un message »).
  app.post('/admin/remarques/:id', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/planifier?onglet=message')) return;
    const r = parcours.modifierRemarque(req.params.id, req.body.texte);
    if (r.erreur) return res.redirect(303, `/admin/planifier?onglet=message&erreur=${encodeURIComponent(r.erreur)}`);
    const vues = (qProfils.get.get(r.remarque.discord_id) || {}).remarques_vues_le;
    if (vues && vues >= (r.remarque.modifie_le || r.remarque.cree_le)) prevenir('remarqueModifiee', parcours.get(r.remarque.discord_id));
    return res.redirect(303, '/admin/planifier?onglet=message&fait=modifie');
  });
  // Gestion : Planifier, Élèves, Ressources (et mes rappels).
  app.get('/admin/gestion', (req, res) => {
    if (!estAdmin(req, res, '/admin/gestion')) return;
    // Inviter Bob sur l'ancien serveur : gérer les rôles (attente) et créer une invitation.
    const lienSalon = (cle) => { const r = commandes.db.prepare('SELECT valeur FROM reglages WHERE cle = ?').get(cle); return r ? `https://discord.com/channels/${config.discord.serveurAttenteId || '@me'}/${r.valeur}` : ''; };
    const serveurGratuit = { actif: Boolean(config.discord.serveurAttenteId), lien: config.discord.serveurAttenteId ? config.lienDiscord : null,
      salonResultats: lienSalon('salon_resultats_gratuit'), forumTestimonials: lienSalon('forum_testimonials_gratuit'),
      invitationBob: config.discord.clientId ? `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(config.discord.clientId)}&scope=bot&permissions=268436481` : null };
    res.send(PF.pageGestion(config, { espace: espaceDe(lireSession(req, config.secretApp)), serveurGratuit,
      lienCall: (commandes.db.prepare("SELECT valeur FROM reglages WHERE cle = 'lien_call'").get() || {}).valeur || config.discord.salonCoaching || '',
      salonOffres: (commandes.db.prepare("SELECT valeur FROM reglages WHERE cle = 'salon_offres'").get() || {}).valeur || '',
      message: { salons: 'Salons du serveur gratuit enregistrés : Floh y publie les prochains résultats.', call: 'Lien du call enregistré.',
        offres: 'Message des offres publié par Floh.', 'offres-maj': 'Message des offres mis à jour par Floh.' }[req.query.fait] || null, erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null, nbEleves: parcours.tous().length, evenements: evenementsEnCours().length,
      ressources: commandes.db.prepare("SELECT COUNT(*) n FROM ressources WHERE etat = 'public'").get().n, aValider: ressources.enAttente().length , exercices: { total: exercices.tous().length, prets: exercices.tous().filter((e) => e.prompt).length, actif: exercices.actif() } }));
  });
  // Profil du coach.
  app.get('/coach', (req, res) => {
    if (!estAdmin(req, res, '/coach')) return;
    const session = lireSession(req, config.secretApp);
    const liste = classement();
    const espace = espaceDe(session);
    const aujourdhui = new Date().toISOString().slice(0, 10);
    let seances = 0;
    try { seances = coaching.occurrences(aujourdhui, aujourdhui).filter((o) => !o.touchee).length; } catch { seances = 0; }
    // Tâches du jour : décisions prises aujourd'hui, sur ce qui reste à traiter.
    const debut = `${aujourdhui}T00:00:00.000Z`;
    const n = (sql) => { try { return commandes.db.prepare(sql).get(debut).n; } catch { return 0; } };
    const faites = n('SELECT COUNT(*) n FROM soumissions WHERE decide_le >= ?') + n('SELECT COUNT(*) n FROM comptes_rendus WHERE decide_le >= ?') + n('SELECT COUNT(*) n FROM publications WHERE res_decide_le >= ?')
      + n('SELECT COUNT(*) n FROM recompenses WHERE confirme_le >= ?') + n('SELECT COUNT(*) n FROM acces_manuels WHERE decide_le >= ?') + n('SELECT COUNT(*) n FROM candidatures WHERE maj_le >= ? AND statut NOT IN (\'examen\', \'video\')');
    let seancesFaites = 0;
    try { seancesFaites = coaching.occurrences(aujourdhui, aujourdhui).filter((o) => !o.touchee && new Date(o.debut) < new Date()).length; } catch { seancesFaites = 0; }
    const profil = qProfils.get.get(session.id) || {};
    // Le programme des coachings : semaine (par défaut), mois, ou un jour (avec les noms).
    const vue = ['jour', 'mois'].includes(req.query.vue) ? req.query.vue : 'semaine';
    let programme = null;
    try {
      const jourChoisi = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || '')) ? String(req.query.date) : aujourdhui;
      let jours;
      if (vue === 'jour') jours = [jourChoisi];
      else if (vue === 'mois') { const m0 = `${aujourdhui.slice(0, 7)}-01`; jours = []; for (let j = m0; j.slice(0, 7) === m0.slice(0, 7); j = coaching.ajouterJours(j, 1)) jours.push(j); }
      else { const l = coaching.lundiDe(new Date()); jours = Array.from({ length: 7 }, (_, i) => coaching.ajouterJours(l, i)); }
      const du = jours[0]; const au = jours[jours.length - 1];
      const occ = coaching.occurrences(du, au); const abs = coaching.absences(du, au);
      const cases = {}; const parJour = {}; const ids = new Set();
      const maintenant = Date.now();
      for (const a of abs) cases[`${a.date} ${a.heure}`] = { e: 'absent' };
      for (const o of occ) {
        cases[`${o.date} ${o.heure}`] = { e: o.touchee ? 'annule' : 'reserve', id: o.discordId, type: C.NOMS_TYPES[o.type] || 'Coaching', passe: new Date(o.debut).getTime() < maintenant };
        if (!o.touchee) { parJour[o.date] = (parJour[o.date] || 0) + 1; ids.add(o.discordId); }
      }
      const depuis = new Date(maintenant - 14 * 864e5).toISOString();
      const eleves = {};
      for (const id of ids) {
        const p = parcours.get(id) || {}; const pr = qProfils.get.get(id) || {};
        const rem = p.discord_id ? parcours.remarques(id)[0] : null;
        const demandes = commandes.db.prepare("SELECT sujet, texte, cree_le FROM messages_coach WHERE discord_id = ? AND cree_le >= ? AND (sujet LIKE 'Demande d''aide%' OR traite_le IS NULL) ORDER BY cree_le DESC LIMIT 5").all(id, depuis)
          .map((d) => ({ sujet: d.sujet || 'Message', texte: String(d.texte).split('\n\n').pop().slice(0, 400) }));
        eleves[id] = { nom: pr.prenom || p.pseudo || (eleveDe(id).pseudo) || 'Élève', niveau: p.etape ? (p.etape >= 5 ? 'GOAT' : `Étape ${p.etape}`) : 'Hors parcours',
          remarque: rem ? `${String(rem.texte).slice(0, 300)} (${new Date(rem.cree_le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })})` : null, demandes };
      }
      programme = { vue, jours, creneaux: coaching.creneaux, cases, parJour, eleves, aujourdhui,
        titreJour: new Date(`${jourChoisi}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) };
    } catch (err) { console.warn('[coach] programme :', err.message); }
    res.send(PF.pageCoach(config, { espace, programme, pseudo: profil.prenom || (session.pseudo !== 'coach' ? session.pseudo : null), avatar: profil.avatar, nbEleves: parcours.tous().length,
      aTraiter: espace.aTraiterParcours, faites, seancesAujourdhui: seances, seancesFaites, top: liste.filter((m) => m.revenus > 0).slice(0, 5),
      // À la une : les meilleurs résultats de vidéos validés ces 7 derniers jours.
      aLaUne: commandes.db.prepare(`SELECT id, discord_id, jour, ok_vues vues, ok_revenus revenus FROM publications WHERE res_etat = 'valide' AND res_decide_le >= ?
        ORDER BY ok_revenus DESC, ok_vues DESC LIMIT 8`).all(new Date(Date.now() - 7 * 864e5).toISOString())
        .map((x) => ({ ...x, nom: (qProfils.get.get(x.discord_id) || {}).prenom || (parcours.get(x.discord_id) || {}).pseudo || x.discord_id })) }));
  });
  app.post('/admin/annonces', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/annonces')) return;
    const titre = String(req.body.titre || '').trim().slice(0, 120);
    const texte = String(req.body.texte || '').trim().slice(0, 1800);
    let lien = String(req.body.lien || '').trim().slice(0, 400) || null;
    const erreur = (t) => res.redirect(303, `/admin/annonces?erreur=${encodeURIComponent(t)}`);
    if (!titre || !texte) return erreur('Écris un titre et un message.');
    if (lien && !/^https:\/\/\S+$/.test(lien) && !/^\/(?![/\\])\S*$/.test(lien)) return erreur('Le lien doit commencer par https:// ou être une page du site (/…).');
    const image = imagesDe(req.body)[0] || null;
    const couleur = /^#[0-9a-f]{6}$/i.test(String(req.body.couleur || '')) ? req.body.couleur : '#1a1a1a';
    const fin = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.fin || '')) ? `${req.body.fin}T23:59:59.000Z` : null;
    const notifier = req.body.notifier === '1';
    const ids = notifier ? parcours.tous().map((p) => p.discord_id) : [];
    const r = commandes.db.prepare('INSERT INTO annonces (titre, texte, lien, image, destinataires, cree_le, couleur, fin_le, notifier, envoyes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(titre, texte, lien, image, ids.length, new Date().toISOString(), couleur, fin, notifier ? 1 : 0, notifier ? null : 0);
    const a = commandes.db.prepare('SELECT * FROM annonces WHERE id = ?').get(Number(r.lastInsertRowid));
    if (!notifier) { /* seulement la bannière */ } else if (bob && bob.parcours && bob.parcours.annonce) {
      bob.parcours.annonce(a, ids, image ? parcours.cheminImage(image) : null)
        .then((n) => commandes.db.prepare('UPDATE annonces SET envoyes = ? WHERE id = ?').run(n, a.id))
        .catch((err) => console.error('[bob] annonce :', err.message));
    } else commandes.db.prepare('UPDATE annonces SET envoyes = 0 WHERE id = ?').run(a.id);
    lien = null;
    return res.redirect(303, `/admin/annonces?fait=1&n=${ids.length}`);
  });
  // Test : une notification envoyée à un seul compte (pseudo Discord), pour voir comment elle s'affiche.
  app.post('/admin/notifications/test', formulaire, async (req, res) => {
    if (!estAdmin(req, res, '/admin/annonces')) return;
    const pseudo = String(req.body.pseudo || '').trim().replace(/^@/, '').slice(0, 40);
    const retour = (t, ok) => res.redirect(303, `/admin/planifier?onglet=message&${ok ? 'test' : 'erreur'}=${encodeURIComponent(t)}`);
    if (!pseudo) return retour('Écris le pseudo Discord du compte de test.');
    if (!bob || !bob.idDepuisPseudo || !bob.notifier) return retour('Floh est indisponible : réessaie dans un instant.');
    try {
      const id = await bob.idDepuisPseudo(pseudo);
      if (!id) return retour(`@${pseudo} n'est pas sur le serveur Overmaxx.`);
      const ok = await bob.notifier.membre(id, { content: '🔔 **Notification test d\'Overmaxx**\nSi tu lis ce message, les notifications marchent. Ouvre ton profil : la cloche affiche une pastille rouge.',
        components: bob.boutonsLien ? bob.boutonsLien([{ label: 'Ouvrir mon profil', url: bob.lienPerso(id, pseudo, '/profil') }]) : undefined });
      return retour(ok ? `Notification test envoyée à @${pseudo}.` : `Notification rangée pour @${pseudo}, mais ni l'application ni Floh n'ont pu la lui envoyer.`, ok);
    } catch (err) {
      console.error('[notif test]', err.message);
      return retour('Envoi impossible : réessaie.');
    }
  });
  app.post('/admin/annonces/:id/retirer', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/annonces')) return;
    commandes.db.prepare('UPDATE annonces SET fin_le = ? WHERE id = ?').run(new Date().toISOString(), Number(req.params.id));
    res.redirect(303, '/admin/annonces');
  });
  app.get('/revenus', (req, res) => {
    const x = membreParcours(req, res, '/revenus', { sinistreOk: true });
    if (!x) return;
    const stats = suivi.stats(x.p.discord_id) || {};
    res.send(PF.pageRevenus(config, { espace: x.espace, tableau: suivi.tableau(x.p.discord_id), stats, objectif: (stats.objectifs || []).find((o) => !o.atteint) || null }));
  });
  // Réglages : prénom, pays, lien du compte TikTok ; liens vers notifications et coachings.
  // ---- Widgets iPhone (Scriptable) : les chiffres du widget (lien personnel et secret), et la page d'installation ----
  const jetonWidget = (session) => signer({ but: 'widget', id: session.id, pseudo: session.pseudo, exp: Date.now() + 5 * 365 * 864e5 }, config.secretApp);
  const lienWidget = (session) => `${config.baseUrl}/api/widget?t=${encodeURIComponent(jetonWidget(session))}`;
  function donneesWidget(id) {
    const now = Date.now();
    const jourDe = (ms) => new Date(ms).toISOString().slice(0, 10);
    if (id === config.discord.adminId) {
      const aujourdhui = jourDe(now);
      const seances = coaching.occurrences(aujourdhui, jourDe(now + 7 * 864e5)).filter((o) => !o.touchee).sort((a, b) => new Date(a.debut) - new Date(b.debut));
      const prochaine = seances.find((o) => new Date(o.debut).getTime() > now);
      const e = evenements.actifs()[0];
      const c = e ? evenements.compteRebours(e) : null;
      const liste = classement();
      return { coach: true, traiter: espaceDe({ id }).aTraiterParcours || 0,
        coachingsJour: seances.filter((o) => o.date === aujourdhui).map((o) => ({ heure: o.heure, nom: profilCourt(o.discordId).nom })),
        coaching: prochaine ? { debut: new Date(prochaine.debut).toISOString(), nom: profilCourt(prochaine.discordId).nom } : null,
        challenge: e ? { titre: e.titre, inscrits: evenements.inscrits(e.id).length, cible: c.cible || null, libelle: c.libelle || '' } : null,
        revenus: { total: Math.round(liste.reduce((t, m) => t + (m.revenus || 0), 0)), variation: 0, serie: [] } };
    }
    const p = parcours.get(id);
    if (!p) return { erreur: 'Réservé aux élèves de l\'accompagnement.' };
    const st = suivi.stats(id) || {};
    const total = st.revenusTotal || 0;
    // La courbe : le cumul des revenus validés, jour par jour, sur 28 jours.
    const serie = suivi.cumul(id, { valides: true });
    const auJour = (jour) => { let v = 0; for (const x of serie) { if (x.jour <= jour) v = x.revenus; else break; } return v; };
    const points = Array.from({ length: 29 }, (_, i) => Math.round(auJour(jourDe(now - (28 - i) * 864e5)) * 100) / 100);
    const base = points[0];
    const liste = classement(); const i = liste.findIndex((m) => m.id === id);
    const debut = i < 0 ? 0 : Math.max(0, Math.min(i - 1, liste.length - 3));
    const o = (st.objectifs || []).find((x) => !x.atteint);
    const s = coaching.prochainesSeances(id, 14).find((x) => !x.touchee && new Date(x.debut).getTime() > now);
    return { coach: false,
      revenus: { total, variation: base > 0 ? Math.round(((total - base) / base) * 100) : (total > 0 ? 100 : 0), serie: points },
      classement: i < 0 ? { voisins: [] } : { rang: i + 1, voisins: liste.slice(debut, debut + 3).map((m) => ({ rang: m.rang, nom: m.nom, revenus: m.revenus, moi: m.id === id })) },
      flamme: communaute.chaine(id), updateFaite: Boolean(p.fuseau && suivi.compteRendu(id, suivi.aujourdhui(p))),
      objectif: o ? { libelle: o.libelle, pct: Math.min(100, Math.round(((o.valeur || 0) / o.seuil) * 100)) } : null,
      coaching: s ? { debut: new Date(s.debut).toISOString() } : null };
  }
  app.get('/api/widget', (req, res) => {
    const j = verifier(String(req.query.t || ''), config.secretApp);
    res.set('Cache-Control', 'no-store');
    if (!j || j.but !== 'widget' || !j.id) return res.status(401).json({ erreur: 'Lien du widget invalide : recopie le script depuis le site.' });
    try { return res.json(donneesWidget(j.id)); } catch (err) { console.error('[widget]', err.message); return res.status(500).json({ erreur: 'Indisponible' }); }
  });
  app.get('/widgets', (req, res) => {
    const session = connecte(req, res, '/widgets', 'Widgets');
    if (!session) return;
    const coach = session.id === config.discord.adminId;
    res.send(PF.pageWidgets(config, { espace: espaceDe(session), coach, script: require('./widgets').scriptWidget(lienWidget(session), { coach }) }));
  });
  app.get('/reglages', (req, res) => {
    const session = connecte(req, res, '/reglages', 'Réglages');
    if (!session) return;
    const profil = qProfils.get.get(session.id) || {};
    const p = parcours.get(session.id);
    res.send(PF.pageReglages(config, { espace: espaceDe(session), prenom: profil.prenom, pays: profil.pays, parcours: Boolean(p && !p.retire_le), etape: p ? p.etape : 0, compteTikTok: p && p.compte_tiktok,
      compte: { valide: Boolean(p && p.compte_valide_le), autorise: Boolean(p && p.compte_change_autorise), demande: Boolean(p && p.compte_demande_le) },
      message: { profil: 'Profil enregistré.', tiktok: 'Lien envoyé : ton coach le valide.', demande: 'Demande envoyée à ton coach.' }[req.query.fait], erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null }));
  });
  app.post('/reglages/profil', formulaire, (req, res) => {
    const session = connecte(req, res, '/reglages', 'Réglages');
    if (!session) return;
    const ancien = qProfils.get.get(session.id) || {};
    qProfils.infos.run(session.id, String(req.body.prenom || '').trim().slice(0, 40) || ancien.prenom || null,
      String(req.body.pays || '').trim().slice(0, 60) || ancien.pays || null, null, new Date().toISOString());
    res.redirect(303, '/reglages?fait=profil');
  });
  app.post('/reglages/tiktok', formulaire, (req, res) => {
    const session = connecte(req, res, '/reglages', 'Réglages');
    if (!session) return;
    const p = parcours.get(session.id);
    const brut = String(req.body.compte || '').trim();
    if (!p || p.retire_le) return res.redirect(303, '/reglages');
    if (!brut || lienCompte(brut) === undefined) return res.redirect(303, `/reglages?erreur=${encodeURIComponent('Colle le lien de ton profil TikTok (https://www.tiktok.com/@ton.compte).')}`);
    const r = parcours.envoyerCompte(session.id, lienCompte(brut) || brut);
    if (r.erreur) return res.redirect(303, `/reglages?erreur=${encodeURIComponent(r.erreur)}`);
    prevenir('activiteEleve', r.parcours, `a ${r.changement ? 'changé' : 'envoyé'} son **compte TikTok** : ${lienCompte(brut) || brut}\nÀ valider.`, `/admin/membres/${encodeURIComponent(session.id)}#compte`);
    return res.redirect(303, '/reglages?fait=tiktok');
  });
  // Compte validé : l'élève demande un changement (compte bloqué, shadowban…) ; le coach l'autorise ou non.
  app.post('/reglages/tiktok/demande', formulaire, (req, res) => {
    const session = connecte(req, res, '/reglages', 'Réglages');
    if (!session) return;
    const r = parcours.demanderChangementCompte(session.id, req.body.motif);
    if (r.erreur) return res.redirect(303, `/reglages?erreur=${encodeURIComponent(r.erreur)}`);
    prevenir('activiteEleve', r.parcours, `demande à **changer de compte TikTok** :\n${r.parcours.compte_demande}`, `/admin/membres/${encodeURIComponent(session.id)}#compte`);
    return res.redirect(303, '/reglages?fait=demande');
  });
  // ---- Trophées et « Garde ce qui marche » ----
  // Ce qui attend l'élève à l'ouverture d'une page : trophées pas encore vus, signaux « banger » de ses vidéos.
  // Alerte « 3 vidéos de suite sous 500 vues » : les 3 derniers résultats validés par le coach ; une fois par série.
  commandes.db.exec('CREATE TABLE IF NOT EXISTS alertes_aide (discord_id TEXT NOT NULL, cle TEXT NOT NULL, reponse TEXT, le TEXT NOT NULL, PRIMARY KEY (discord_id, cle))');
  function alerteAide(id) {
    const v = commandes.db.prepare("SELECT id, jour, ok_vues FROM publications WHERE discord_id = ? AND res_etat = 'valide' ORDER BY jour DESC, id DESC LIMIT 3").all(id);
    if (v.length < 3 || v.some((x) => (Number(x.ok_vues) || 0) >= 500)) return null;
    const cle = v.map((x) => x.id).sort((a, b) => a - b).join('-');
    if (commandes.db.prepare('SELECT 1 FROM alertes_aide WHERE discord_id = ? AND cle = ?').get(id, cle)) return null;
    const liste = v.slice().reverse().map((x) => `${jourLisible(x.jour)} : ${Number(x.ok_vues || 0).toLocaleString('fr-FR')} vues`);
    return { cle, videos: liste,
      message: `Bonjour coach, mes 3 dernières vidéos ont toutes fait moins de 500 vues (${liste.join(' ; ')}). Je ne comprends pas ce qui bloque : peux-tu regarder mon compte et me dire quoi améliorer ?` };
  }
  app.post('/api/alerte-aide', json, (req, res) => {
    const m = membreApi(req);
    if (m.erreur) return res.status(m.statut).json({ erreur: m.erreur });
    const id = m.session.id; const b = req.body || {};
    const a = alerteAide(id);
    if (!a || a.cle !== String(b.cle || '')) return res.json({ ok: true });
    commandes.db.prepare('INSERT OR IGNORE INTO alertes_aide (discord_id, cle, reponse, le) VALUES (?, ?, ?, ?)').run(id, a.cle, b.oui ? 'oui' : 'non', new Date().toISOString());
    if (b.oui) {
      const texte = String(b.message || a.message).trim().slice(0, 3000) || a.message;
      const r = messages.ecrireAuCoach(id, { texte, images: [], sujet: 'Demande d\'aide · 3 vidéos sous 500 vues' });
      if (!r.erreur) prevenir('messageAuCoach', r.message, parcours.get(id));
    }
    res.json({ ok: true });
  });
  app.get('/api/celebrations', (req, res) => {
    const session = lireSession(req, config.secretApp);
    const p = session && parcoursDe(session);
    if (!p || session.id === config.discord.adminId) return res.json({ trophees: [], banger: null });
    trophees.verifier(p.discord_id);
    const banger = p.etape >= 4 && !config.parcoursOvm ? trophees.bangers(p.discord_id) : null;
    const speciaux = evenements.badgesDe(p.discord_id).filter((b) => !b.vu_le).map((b) => ({ cle: `badge:${b.evenement_id}:${b.stat}`, titre: b.titre,
      label: `${['', '1er', '2e', '3e'][b.rang]} du challenge ${b.badge_nom ? b.titre : b.titre} (${evenements.STATS[b.stat]})`, metal: b.metal, piece: EV.pieceBadge(b, { taille: 150 }) }));
    res.json({ trophees: [...speciaux, ...trophees.nonVus(p.discord_id).slice(0, 6).map((t) => ({ cle: t.cle, titre: t.titre, label: t.label, metal: t.metal, carte: CT.lienCarte(t.cle) }))],
      banger: banger ? { ...banger, lecon: config.formation.gardeCeQuiMarche || null, piece: pieceTrophee({ court: '🔥', metal: 'or', titre: 'Banger', famille: 'revenus', image: 'regularite-or' }, { taille: 150 }) } : null,
      aide: p.etape >= 4 && !config.parcoursOvm ? alerteAide(p.discord_id) : null });
  });
  app.post('/api/celebrations/vu', json, (req, res) => {
    const m = membreApi(req);
    if (m.erreur) return res.status(m.statut).json({ erreur: m.erreur });
    const b = req.body || {};
    const vus = [].concat(b.trophees || []).map(String).slice(0, 30);
    if (vus.some((c) => c.startsWith('badge:'))) evenements.badgesVus(m.session.id);
    trophees.marquerVus(m.session.id, vus.filter((c) => !c.startsWith('badge:')));
    if (b.banger) trophees.bangersVus(m.session.id);
    if (b.bangersOff) trophees.couperBangers(m.session.id);
    res.json({ ok: true });
  });
  // La salle des trophées : les siens, ou ceux d'un membre qu'il suit (ou d'un concurrent).
  app.get('/trophees', (req, res) => {
    const x = membreParcours(req, res, '/trophees', { sinistreOk: true });
    if (!x) return;
    let id = x.p.discord_id;
    const de = String(req.query.de || '');
    // Les trophées des élèves de l'accompagnement sont visibles par les autres membres.
    const visible = (x) => Boolean(parcours.get(x));
    if (de && de !== id && parcours.get(de) && visible(de)) id = de;
    trophees.verifier(id);
    // Qui a chaque trophée : les élèves de l'accompagnement (prénom ou pseudo, photo).
    const eleves = parcours.tous();
    const membres = Object.fromEntries(eleves.map((e) => { const pr = qProfils.get.get(e.discord_id) || {}; return [e.discord_id, { nom: pr.prenom || e.pseudo || 'Membre', avatar: pr.avatar || null }]; }));
    res.send(PF.pageTrophees(config, { espace: x.espace, salle: trophees.salle(id), membre: id === x.p.discord_id ? null : membreVu(id), mesures: trophees.mesures(id),
      detenteurs: trophees.detenteurs(), membres, totalMembres: eleves.length, badges: evenements.badgesDe(id) }));
  });
  app.get('/profil', (req, res) => {
    const x = membreParcours(req, res, '/profil', { sinistreOk: true });
    if (!x) return;
    const dm = demarrage.etat(x.session.id);
    const donnees = donneesMonProfil(x.p);
    // Nouveau parcours : plus de fenêtre « à faire » ni de tâches du jour ; la heatmap montre les jours avec un résultat posté sur Discord.
    if (config.parcoursOvm) {
      const activite = {};
      for (const r of resultatsDiscord.de(x.p.discord_id)) { const j = String(r.poste_le).slice(0, 10); activite[j] = (activite[j] || 0) + 1; }
      donnees.activite = activite;
    }
    res.send(PF.pageMonProfil(config, { espace: x.espace, ...donnees, rappel: config.parcoursOvm ? null : aFaireDe(x.p), ovm: Boolean(config.parcoursOvm),
      coachingReserve: dm && dm.prochain ? DM.phraseCoaching(dm.prochain) : null }));
  });

  // ---- Communauté : suivre (10 places), concurrences (3), invitations ----
  app.get('/communaute', (req, res) => {
    const x = membreParcours(req, res, '/communaute', { sinistreOk: true });
    if (!x) return;
    const id = x.p.discord_id;
    const stats = (a) => (suivi.stats(a) || {}).revenusTotal || 0;
    const suivis = communaute.suivis(id).map((s) => ({ ...s, membre: membreVu(s.suivi) }));
    res.send(PF.pageCommunaute(config, { espace: x.espace, suivis,
      concurrents: communaute.concurrents(id).map((c) => ({ ...c, membre: membreVu(c.autre), moi: stats(id), lui: stats(c.autre) })),
      recues: communaute.invitationsRecues(id).map((c) => ({ ...c, membre: membreVu(c.de) })),
      envoyees: communaute.invitationsEnvoyees(id).map((c) => ({ ...c, membre: membreVu(c.vers) })),
      enVogue: communaute.enVogue(id).map((v) => ({ ...v, membre: membreVu(v.parcours.discord_id) })),
      proches: communaute.proches(id).map((v) => ({ ...v, membre: membreVu(v.parcours.discord_id) })),
      peutConcourir: communaute.peutConcourir(id), fil: communaute.fil(id).map((n) => ({ ...n, membre: membreVu(n.auteur) })), places: suivis.length + communaute.invitationsEnvoyees(id).filter((c) => !communaute.suit(id, c.vers)).length,
      message: { suivi: 'Tu le suis : tu recevras ses nouveaux résultats.', retire: 'Tu ne le suis plus.', defi: 'Invitation envoyée : Floh le prévient.', accepte: 'Concurrence lancée !', refuse: 'Invitation refusée.', abandon: 'Concurrence arrêtée.' }[req.query.fait],
      erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null }));
  });
  // Après l'action : retour à la page d'où elle vient (Communauté, ou le profil d'un membre du classement).
  let retourAction = '/communaute';
  const versCommunaute = (res, r, fait) => {
    const base = retourAction;
    retourAction = '/communaute';
    res.redirect(303, `${base}?${r.erreur ? `erreur=${encodeURIComponent(r.erreur)}` : `fait=${fait}`}`);
  };
  const membreCommunaute = (req, res) => {
    const x = membreParcours(req, res, '/communaute', { sinistreOk: true });
    const r = String((req.body && req.body.retour) || '');
    retourAction = /^\/classement\/[\w-]{1,40}$/.test(r) ? r : '/communaute';
    return x ? x.p.discord_id : null;
  };
  app.post('/communaute/suivre', formulaire, (req, res) => {
    const id = membreCommunaute(req, res); if (!id) return;
    versCommunaute(res, communaute.suivre(id, String(req.body.id || '')), 'suivi');
  });
  app.post('/communaute/ne-plus-suivre', formulaire, (req, res) => {
    const id = membreCommunaute(req, res); if (!id) return;
    versCommunaute(res, communaute.nePlusSuivre(id, String(req.body.id || '')), 'retire');
  });
  app.post('/communaute/defier', formulaire, (req, res) => {
    const id = membreCommunaute(req, res); if (!id) return;
    const r = communaute.inviter(id, String(req.body.id || ''));
    if (r.ok) prevenir('invitationConcurrence', r.concurrence, membreVu(id));
    versCommunaute(res, r, 'defi');
  });
  app.post('/communaute/concurrences/:cid', formulaire, (req, res) => {
    const id = membreCommunaute(req, res); if (!id) return;
    const oui = req.body.reponse === 'oui';
    const r = communaute.repondre(id, req.params.cid, oui);
    if (r.ok) prevenir('reponseConcurrence', r.concurrence, membreVu(id), oui);
    versCommunaute(res, r, oui ? 'accepte' : 'refuse');
  });
  app.post('/communaute/concurrences/:cid/abandon', formulaire, (req, res) => {
    const id = membreCommunaute(req, res); if (!id) return;
    versCommunaute(res, communaute.annuler(id, req.params.cid), 'abandon');
  });
  app.get('/remarques', (req, res) => {
    const x = membreParcours(req, res, '/remarques', { sinistreOk: true });
    if (!x) return;
    commandes.db.prepare(`INSERT INTO profils_membres (discord_id, remarques_vues_le, maj_le) VALUES (?, ?, ?)
      ON CONFLICT(discord_id) DO UPDATE SET remarques_vues_le = excluded.remarques_vues_le`).run(x.p.discord_id, new Date().toISOString(), new Date().toISOString());
    if (config.parcoursOvm) {
      const id = x.p.discord_id;
      const dm = demarrage.etat(id);
      const fait = { envoye: 'Message envoyé à ton coach.', demande: 'Demande envoyée : ton coach va te répondre ici.' }[req.query.fait];
      return res.send(CH.pageChatEleve(config, { espace: { ...x.espace, remarquesNouvelles: 0 },
        fil: CH.filDe({ remarques: parcours.remarques(id), envoyes: messages.envoyesPar(id, 300) }),
        presetDemarrage: Boolean(dm && ['delai', 'delai2'].includes(dm.phase) && !dm.demande_le),
        message: req.query.erreur ? { erreur: true, texte: String(req.query.erreur).slice(0, 200) } : fait ? { texte: fait } : null }));
    }
    res.send(PF.pageRemarques(config, { espace: { ...x.espace, remarquesNouvelles: 0 }, remarques: parcours.remarques(x.p.discord_id),
      envoyes: messages.envoyesPar(x.p.discord_id), fait: req.query.fait === 'envoye', erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null }));
  });
  // Updates du mois (du 28 au 5) : publiées par Bob dans le forum Testimonials.
  const moisDe = (p) => (p.fuseau ? updatesMois.moisDeLUpdate(suivi.aujourdhui(p)) : null);
  app.get('/parcours/mois', (req, res) => {
    const x = membreParcours(req, res, '/parcours/mois');
    if (!x) return;
    const mois = x.p.etape >= 4 ? moisDe(x.p) : null;
    const revenus = mois ? Math.round(suivi.gains(x.p.discord_id).filter((g) => g.jour.slice(0, 7) === mois).reduce((t, g) => t + g.gain, 0) * 100) / 100 : 0;
    res.send(pageMois(config, { espace: x.espace, mois, libelle: mois ? updatesMois.moisLisible(mois) : '', etat: mois ? updatesMois.etat(x.p.discord_id, mois) : null,
      revenusCalcules: revenus > 0 ? revenus : null,
      message: { passe: 'C\'est noté : pas d\'update ce mois-ci.', revenus: 'Update envoyée : Floh la publie dans #testimonials.', 'revenus-non': 'C\'est noté. Partage maintenant ton plus gros résultat du mois.', resultat: 'Résultat publié dans #testimonials. Bravo !' }[req.query.fait] || null,
      erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null }));
  });
  const nomPublic = (p) => (qProfils.get.get(p.discord_id) || {}).prenom || p.pseudo || 'Membre';
  app.post('/parcours/mois/revenus', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/mois');
    if (!x) return;
    const mois = moisDe(x.p);
    if (!mois || x.p.etape < 4) return res.redirect(303, '/parcours/mois');
    const b = req.body || {};
    const aGagne = [].concat(b.a_gagne || []).includes('1') && ![].concat(b.a_gagne || []).includes('0');
    const r = updatesMois.enregistrerRevenus(x.p.discord_id, mois, { aGagne, montant: b.montant, reponses: b,
      images: imagesDe(b).filter((n) => parcours.imageDuMembre(n, x.p.discord_id)) });
    if (r.erreur) return res.redirect(303, `/parcours/mois?erreur=${encodeURIComponent(r.erreur)}`);
    if (aGagne) prevenir('updateMoisPublique', r.update, x.p, nomPublic(x.p));
    return res.redirect(303, `/parcours/mois?fait=${aGagne ? 'revenus' : 'revenus-non'}`);
  });
  app.post('/parcours/mois/passer', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/mois');
    if (!x) return;
    const mois = moisDe(x.p);
    if (mois && x.p.etape >= 4) updatesMois.passer(x.p.discord_id, mois);
    return res.redirect(303, '/parcours/mois?fait=passe');
  });
  app.post('/parcours/mois/resultat', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/parcours/mois');
    if (!x) return;
    const mois = moisDe(x.p);
    if (!mois || x.p.etape < 4) return res.redirect(303, '/parcours/mois');
    const b = req.body || {};
    const r = updatesMois.enregistrerResultat(x.p.discord_id, mois, { modele: String(b.modele || ''), valeur: b.valeur, ressenti: b.ressenti,
      images: imagesDe(b).filter((n) => parcours.imageDuMembre(n, x.p.discord_id)) });
    if (r.erreur) return res.redirect(303, `/parcours/mois?erreur=${encodeURIComponent(r.erreur)}`);
    prevenir('updateMoisPublique', r.update, x.p, nomPublic(x.p));
    return res.redirect(303, '/parcours/mois?fait=resultat');
  });

  // « Je n'ai aucune question » avant un coaching : la tâche « Ton coaching approche » disparaît pour cette séance.
  commandes.db.exec('CREATE TABLE IF NOT EXISTS aide_aucune_question (discord_id TEXT NOT NULL, seance TEXT NOT NULL, cree_le TEXT NOT NULL, PRIMARY KEY (discord_id, seance))');
  function seanceProche(id) {
    try { return coaching.prochainesSeances(id, 2).find((o) => !o.touchee && new Date(o.debut).getTime() > Date.now()) || null; } catch { return null; }
  }
  const cleSeance = (o) => `${o.date} ${o.heure}`;
  const aucuneQuestion = (id, o) => Boolean(commandes.db.prepare('SELECT 1 FROM aide_aucune_question WHERE discord_id = ? AND seance = ?').get(id, cleSeance(o)));
  app.post('/aide/aucune-question', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/aide', { sinistreOk: true });
    if (!x) return;
    const o = seanceProche(x.p.discord_id);
    if (o) commandes.db.prepare('INSERT OR IGNORE INTO aide_aucune_question (discord_id, seance, cree_le) VALUES (?, ?, ?)').run(x.p.discord_id, cleSeance(o), new Date().toISOString());
    return res.redirect(303, '/aide?fait=aucune');
  });
  // Demander de l'aide : une demande guidée, rangée avec les messages des élèves (À traiter, Bob).
  const donneesAide = (p) => ({ parcours: p, axes: AIDE.etatAxes(p, parcours.soumissions(p.discord_id, 4)), formation: config.formation,
    videos: suivi.videos(p.discord_id).slice(0, 10), envoyees: messages.envoyesPar(p.discord_id, 20).filter((m) => String(m.sujet || '').startsWith('Demande d\'aide')) });
  app.get('/aide', (req, res) => {
    const x = membreParcours(req, res, '/aide', { sinistreOk: true });
    if (!x) return;
    const o = seanceProche(x.p.discord_id);
    res.send(pageAide(config, { espace: x.espace, ...donneesAide(x.p), fait: req.query.fait === '1', aucune: req.query.fait === 'aucune',
      seance: o && !aucuneQuestion(x.p.discord_id, o) ? o : null, erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null }));
  });
  app.post('/aide', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/aide', { sinistreOk: true });
    if (!x) return;
    const b = req.body || {};
    const c = AIDE.composer({ categorie: String(b.categorie || ''), axe: String(b.axe || ''), video: b.video, texte: b.texte }, donneesAide(x.p).axes);
    if (c.erreur) return res.redirect(303, `/aide?erreur=${encodeURIComponent(c.erreur)}`);
    const imgs = imagesDe(b).filter((n) => parcours.imageDuMembre(n, x.p.discord_id));
    const r = messages.ecrireAuCoach(x.p.discord_id, { texte: c.texte, images: imgs, sujet: c.sujet });
    if (r.erreur) return res.redirect(303, `/aide?erreur=${encodeURIComponent(r.erreur)}`);
    prevenir('messageAuCoach', r.message, x.p);
    return res.redirect(303, config.parcoursOvm ? '/remarques?fait=envoye' : '/aide?fait=1');
  });
  // L'élève écrit au coach : rangé dans À traiter, et Bob prévient le coach.
  app.post('/remarques/ecrire', formulaire, (req, res) => {
    const x = membreParcours(req, res, '/remarques', { sinistreOk: true });
    if (!x) return;
    const imgs = imagesDe(req.body).filter((n) => parcours.imageDuMembre(n, x.p.discord_id));
    const r = messages.ecrireAuCoach(x.p.discord_id, { texte: req.body.texte, images: imgs });
    if (r.erreur) return res.redirect(303, `/remarques?erreur=${encodeURIComponent(r.erreur)}`);
    prevenir('messageAuCoach', r.message, x.p);
    return res.redirect(303, config.parcoursOvm ? '/remarques' : '/remarques?fait=envoye');
  });
  // Coach : lire un message d'élève, y répondre (un message à lui seul), ou le marquer traité.
  const messageRecuDe = (req, res) => {
    const m = messages.recu(req.params.id);
    if (!m) res.status(404).send(P.pageMessage(config, 'Introuvable', 'Ce message n\'existe pas.', { lien: '/admin/a-traiter', texteLien: 'À traiter' }));
    return m;
  };
  // Chat du coach : toutes les conversations, puis le fil d'un élève.
  app.get('/admin/chat', (req, res) => {
    if (!estAdmin(req, res, '/admin/chat')) return;
    const nonLus = messages.nonLusParMembre();
    const liste = parcours.tous().filter((p) => !p.retire_le).map((p) => {
      const fil = CH.filDe({ remarques: parcours.remarques(p.discord_id), envoyes: messages.envoyesPar(p.discord_id, 5) });
      const dernier = fil[fil.length - 1] || null;
      return { id: p.discord_id, nom: nomEleveGc(p.discord_id), dernier, nonLus: nonLus.get(p.discord_id) || 0 };
    }).sort((a, b) => (b.nonLus > 0) - (a.nonLus > 0) || String((b.dernier || {}).le || '').localeCompare(String((a.dernier || {}).le || '')) || a.nom.localeCompare(b.nom, 'fr'));
    res.send(CH.pageConversations(config, { espace: espaceDe(lireSession(req, config.secretApp)), liste }));
  });
  app.get('/admin/chat/:id', (req, res) => {
    if (!estAdmin(req, res, '/admin/chat')) return;
    const p = parcours.get(req.params.id);
    if (!p) return res.status(404).send(P.pageMessage(config, 'Introuvable', 'Cet élève n\'existe pas.', { lien: '/admin/chat', texteLien: 'Chat' }));
    messages.marquerLusDe(p.discord_id);
    const vu = (commandes.db.prepare('SELECT remarques_vues_le v FROM profils_membres WHERE discord_id = ?').get(p.discord_id) || {}).v || null;
    res.send(CH.pageChatCoach(config, { espace: espaceDe(lireSession(req, config.secretApp)), id: p.discord_id, nom: nomEleveGc(p.discord_id),
      fil: CH.filDe({ remarques: parcours.remarques(p.discord_id), envoyes: messages.envoyesPar(p.discord_id, 300), vuParEleveLe: vu }),
      message: req.query.erreur ? { erreur: true, texte: String(req.query.erreur).slice(0, 200) } : null }));
  });
  app.post('/admin/chat/:id', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/chat')) return;
    const id = String(req.params.id);
    const r = messages.envoyer({ titre: null, texte: req.body.texte, images: imagesDe(req.body), ids: [id] });
    if (r.erreur) return res.redirect(303, `/admin/chat/${encodeURIComponent(id)}?erreur=${encodeURIComponent(r.erreur)}`);
    diffuser(r.envoi, r.remarques);
    messages.marquerTraitesDe(id);
    res.redirect(303, `/admin/chat/${encodeURIComponent(id)}`);
  });
  app.get('/admin/messages-recus/:id', (req, res) => {
    if (!estAdmin(req, res, `/admin/messages-recus/${encodeURIComponent(req.params.id)}`)) return;
    const m = messageRecuDe(req, res);
    if (!m) return;
    if (config.parcoursOvm) return res.redirect(302, `/admin/chat/${encodeURIComponent(m.discord_id)}#m${m.id}`);
    messages.marquerLu(m.id);
    const nom = (qProfils.get.get(m.discord_id) || {}).prenom || (m.parcours && m.parcours.pseudo) || m.discord_id;
    res.send(PF.pageMessageRecu(config, { espace: espaceDe(lireSession(req, config.secretApp)), m, nom, fait: req.query.fait === 'repondu' }));
  });
  app.post('/admin/messages-recus/:id/repondre', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    const m = messageRecuDe(req, res);
    if (!m) return;
    const r = messages.envoyer({ titre: req.body.titre || 'Réponse à ton message', texte: req.body.texte, images: imagesDe(req.body), ids: [m.discord_id] });
    if (r.erreur) return res.redirect(303, `/admin/messages-recus/${m.id}?erreur=${encodeURIComponent(r.erreur)}`);
    diffuser(r.envoi, r.remarques);
    messages.marquerTraite(m.id);
    return res.redirect(303, `/admin/messages-recus/${m.id}?fait=repondu`);
  });
  app.post('/admin/messages-recus/:id/traite', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    const m = messageRecuDe(req, res);
    if (!m) return;
    messages.marquerTraite(m.id);
    return res.redirect(303, '/admin/a-traiter');
  });


  // ================= Ressources (élèves Elite et coach) =================
  // Cachées pour l'instant (config.ressourcesActives) : les adresses mènent à l'accueil, rien n'est supprimé.
  app.use(['/ressources', '/admin/ressources'], (req, res, next) => (config.ressourcesActives ? next() : res.redirect(302, '/app')));
  // Qui regarde : le coach, ou un élève de l'accompagnement (sinon la page explique pourquoi).
  function lecteurRessources(req, res, retour) {
    const session = connecte(req, res, retour, 'Ressources');
    if (!session) return null;
    if (estLeCoach(session)) return { session, coach: true, espace: espaceDe(session) };
    const x = membreParcours(req, res, retour, { sinistreOk: true });
    return x ? { ...x, coach: false } : null;
  }
  // Images d'une ressource : celles du coach, ou celles envoyées par l'élève lui-même (ou déjà sur la ressource).
  const imagesRessource = (b, x, deja = []) => imagesDe(b).filter((n) => x.coach || deja.includes(n) || parcours.imageDuMembre(n, x.session.id));
  // Double base : une ressource publique est aussi postée (ou mise à jour) dans le forum « ressources » du Discord.
  function versForum(r) {
    if (!config.ressourcesActives) return;
    if (!r || r.etat !== 'public' || !bob || !bob.parcours || !bob.parcours.publierRessource) return;
    Promise.resolve(bob.parcours.publierRessource(r, r.auteur ? nomAuteur(r.auteur) : null))
      .then((fil) => { if (typeof fil === 'string' && fil !== r.discord_fil) commandes.db.prepare('UPDATE ressources SET discord_fil = ? WHERE id = ?').run(fil, r.id); })
      .catch((err) => console.error('[bob] forum des ressources :', err.message));
  }
  const nomAuteur = (id) => (id ? (qProfils.get.get(id) || {}).prenom || (parcours.get(id) || {}).pseudo || 'un élève' : null);
  app.get('/ressources', (req, res) => {
    const type = ['niche', 'methode', 'tutoriel'].includes(req.query.type) ? req.query.type : 'niche';
    const x = lecteurRessources(req, res, `/ressources?type=${type}`);
    if (!x) return;
    res.send(RS.pageRessources(config, { espace: x.espace, type, coach: x.coach, liste: ressources.liste(type, { pour: x.session.id, coach: x.coach }),
      aimees: ressources.aimees(x.session.id), message: { propose: 'Proposition envoyée : le coach la relit avant de la rendre visible.', ajoute: 'Ressource publiée.' }[req.query.fait] || null }));
  });
  app.get('/ressources/nouvelle', (req, res) => {
    const type = ['niche', 'methode', 'tutoriel'].includes(req.query.type) ? req.query.type : 'niche';
    const x = lecteurRessources(req, res, `/ressources/nouvelle?type=${type}`);
    if (!x) return;
    res.send(RS.pageFormRessource(config, { espace: x.espace, type, coach: x.coach }));
  });
  app.post('/ressources/nouvelle', formulaire, (req, res) => {
    const type = ['niche', 'methode', 'tutoriel'].includes(req.body.type) ? req.body.type : 'niche';
    const x = lecteurRessources(req, res, `/ressources/nouvelle?type=${type}`);
    if (!x) return;
    const r = ressources.creer(type, req.body, { auteur: x.coach ? null : x.session.id, images: imagesRessource(req.body, x) });
    if (r.erreur) return res.status(400).send(RS.pageFormRessource(config, { espace: x.espace, type, coach: x.coach, erreur: r.erreur, valeurs: req.body }));
    if (!x.coach) prevenir('ressourceProposee', r.ressource, x.p);
    else versForum(r.ressource);
    // « Ajouter ma niche » depuis l'étape 3 : on y revient, la niche déjà choisie.
    if (!x.coach && type === 'niche' && req.query.retour === 'etape-3') { parcours.choisirStrategie(x.session.id, { niche: r.ressource.id }); return res.redirect(303, '/parcours/etape-3?fait=niche'); }
    return res.redirect(303, `/ressources?type=${type}&fait=${x.coach ? 'ajoute' : 'propose'}`);
  });
  const ressourceDe = (req, res, x) => {
    const r = ressources.une(req.params.id);
    // Une proposition n'est visible que par son auteur et le coach.
    if (!r || (r.etat !== 'public' && !x.coach && r.auteur !== x.session.id)) {
      res.status(404).send(P.pageMessage(config, 'Introuvable', 'Cette ressource n\'existe pas.', { lien: '/ressources', texteLien: 'Ressources' }));
      return null;
    }
    return r;
  };
  app.get('/ressources/:id', (req, res) => {
    const x = lecteurRessources(req, res, `/ressources/${encodeURIComponent(req.params.id)}`);
    if (!x) return;
    const r = ressourceDe(req, res, x);
    if (!r) return;
    res.send(RS.pageRessource(config, { espace: x.espace, r, coach: x.coach, aime: ressources.aimees(x.session.id).has(r.id),
      peutModifier: ressources.peutModifier(r, { discordId: x.session.id, coach: x.coach }), auteur: nomAuteur(r.auteur),
      message: { remarque: 'Remarque envoyée au coach.', modifie: 'Modifications enregistrées.', valide: 'Validée : visible par tous les élèves.', refuse: 'Refusée : l\'élève est prévenu.' }[req.query.fait] || null,
      erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null }));
  });
  app.post('/ressources/:id/aimer', formulaire, (req, res) => {
    const x = lecteurRessources(req, res, `/ressources/${encodeURIComponent(req.params.id)}`);
    if (!x) return;
    ressources.basculerLike(req.params.id, x.session.id);
    res.redirect(303, `/ressources/${encodeURIComponent(req.params.id)}`);
  });
  app.get('/ressources/:id/modifier', (req, res) => {
    const x = lecteurRessources(req, res, `/ressources/${encodeURIComponent(req.params.id)}/modifier`);
    if (!x) return;
    const r = ressourceDe(req, res, x);
    if (!r) return;
    if (!ressources.peutModifier(r, { discordId: x.session.id, coach: x.coach })) return res.redirect(303, `/ressources/${r.id}`);
    res.send(RS.pageFormRessource(config, { espace: x.espace, type: r.type, r, coach: x.coach }));
  });
  app.post('/ressources/:id/modifier', formulaire, (req, res) => {
    const x = lecteurRessources(req, res, `/ressources/${encodeURIComponent(req.params.id)}/modifier`);
    if (!x) return;
    const r = ressourceDe(req, res, x);
    if (!r) return;
    const m = ressources.modifier(r.id, req.body, { discordId: x.session.id, coach: x.coach, images: imagesRessource(req.body, x, r.images) });
    if (m.erreur) return res.status(400).send(RS.pageFormRessource(config, { espace: x.espace, type: r.type, r, coach: x.coach, erreur: m.erreur, valeurs: req.body }));
    versForum(m.ressource);
    return res.redirect(303, `/ressources/${r.id}?fait=modifie`);
  });
  // Une remarque d'élève sur une ressource : un message au coach (À traiter), avec le nom de la ressource.
  app.post('/ressources/:id/remarque', formulaire, (req, res) => {
    const x = lecteurRessources(req, res, `/ressources/${encodeURIComponent(req.params.id)}`);
    if (!x || x.coach) return x ? res.redirect(303, `/ressources/${req.params.id}`) : undefined;
    const r = ressourceDe(req, res, x);
    if (!r) return;
    const m = messages.ecrireAuCoach(x.session.id, { texte: req.body.texte, sujet: `Ressource : ${RS.titreDe(r)} (/ressources/${r.id})` });
    if (m.erreur) return res.redirect(303, `/ressources/${r.id}?erreur=${encodeURIComponent(m.erreur)}`);
    prevenir('messageAuCoach', m.message, x.p);
    return res.redirect(303, `/ressources/${r.id}?fait=remarque`);
  });
  // Importer un ancien forum Discord : lien d'invitation de Bob, puis le lien du forum ; Bob prévient quand c'est fini.
  app.get('/admin/ressources/import', (req, res) => {
    if (!estAdmin(req, res, '/admin/ressources/import')) return;
    const invite = config.discord.clientId ? `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(config.discord.clientId)}&scope=bot&permissions=66560` : null;
    res.send(RS.pageImport(config, { espace: espaceDe(lireSession(req, config.secretApp)), invite, lance: req.query.fait === 'lance',
      erreur: req.query.erreur ? String(req.query.erreur).slice(0, 300) : null }));
  });
  app.post('/admin/ressources/import', formulaire, async (req, res) => {
    if (!estAdmin(req, res, '/admin/ressources/import')) return;
    if (!bob || !bob.parcours || !bob.parcours.importerForum) return res.redirect(303, `/admin/ressources/import?erreur=${encodeURIComponent('Floh est indisponible : réessaie dans un instant.')}`);
    const lien = String(req.body.lien || '').trim();
    if (!/channels\/\d+\/\d+|^\d{15,25}$/.test(lien)) return res.redirect(303, `/admin/ressources/import?erreur=${encodeURIComponent('Colle le lien du forum : clic droit sur le forum › Copier le lien.')}`);
    // Long (images à copier) : Bob travaille en arrière-plan et t'envoie le bilan.
    Promise.resolve(bob.parcours.importerForum(lien)).then((r) => { if (r && r.erreur) prevenir('activiteEleve', { discord_id: config.discord.adminId, pseudo: 'Import' }, `: ${r.erreur}`, '/admin/ressources/import'); })
      .catch((err) => console.error('[bob] import du forum :', err.message));
    return res.redirect(303, '/admin/ressources/import?fait=lance');
  });
  app.post('/admin/ressources/:id/decision', formulaire, (req, res) => {
    if (!estAdmin(req, res, `/ressources/${encodeURIComponent(req.params.id)}`)) return;
    const r = ressources.decider(req.params.id, String(req.body.decision || ''), req.body.motif);
    if (r.erreur) return res.redirect(303, `/ressources/${encodeURIComponent(req.params.id)}?erreur=${encodeURIComponent(r.erreur)}`);
    if (r.ressource.auteur) prevenir('ressourceDecidee', r.ressource, parcours.get(r.ressource.auteur), RS.titreDe(r.ressource));
    versForum(r.ressource);
    return res.redirect(303, `/ressources/${r.ressource.id}?fait=${r.ressource.etat === 'public' ? 'valide' : 'refuse'}`);
  });

  // Données de la fiche (membre et coach).
  // Réalisations : les vidéos de l'étape 3 (jusqu'au passage à l'étape 4) et les vidéos relues de l'étape 4 (les 3 dernières).
  const realisationsDe = (id) => [...((parcours.get(id) || {}).etape <= 3 ? parcours.soumissions(id, 3) : []), ...parcours.soumissions(id, 4).slice().sort((a, b) => String(b.cree_le).localeCompare(String(a.cree_le)))]
    .filter((x) => x.etat !== 'brouillon').map((x) => ({ ...x, remarque: (parcours.remarquesDe(x.id) || [])[0] || null }));
  const donneesFiche = (id) => ({ realisations: realisationsDe(id), strategie: parcours.strategie(id), stats: suivi.stats(id), recompenses: suivi.recompenses(id), sinistre: sinistres.enCours(id),
    historique: sinistres.historique(id), joursAbsence: sinistres.joursAbsence(id) });
  app.get('/fiche', (req, res) => {
    const x = membreParcours(req, res, '/fiche', { sinistreOk: true });
    if (!x) return;
    res.send(V.pageFiche(config, { espace: x.espace, parcours: x.p, remarques: parcours.remarques(x.session.id), toutes: Boolean(req.query.toutes), ...donneesFiche(x.session.id) }));
  });

  // Images jointes aux remarques : visibles par le coach et par le membre concerné.
  app.get('/fichiers/images/:nom', (req, res) => {
    const session = lireSession(req, config.secretApp);
    const chemin = parcours.cheminImage(req.params.nom);
    if (!session || !chemin) { res.status(404).end(); return; }
    const n = req.params.nom;
    const deLAnnonce = Boolean(commandes.db.prepare('SELECT 1 FROM annonces WHERE image = ?').get(n))
      // Images des événements (badges, bannière) : visibles par tous les connectés.
      || Boolean(commandes.db.prepare("SELECT 1 FROM evenements WHERE statut = 'publie' AND ? IN (banniere, affiche, badge_or, badge_argent, badge_bronze)").get(n));
    if (!estLeCoach(session) && !deLAnnonce && !parcours.peutVoirImage(req.params.nom, session.id)
      && !(parcours.get(session.id) && ressources.imagePublique(req.params.nom, session.id))) { res.status(403).end(); return; }
    res.set('Cache-Control', 'private, max-age=86400');
    res.sendFile(chemin, (err) => { if (err && !res.headersSent) res.status(404).end(); });
  });

  // ---- Côté coach ----
  app.get('/admin/a-traiter', (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    // Demandes d'intégration : candidats retenus qui ont envoyé leur vidéo, puis nouvelles candidatures.
    const demandes = candidatures ? candidatures.liste().filter((c) => c.statut === 'video' || c.statut === 'examen').map((c) => {
      const r = (c.reponses || []).find((x) => /nom/i.test(x.label) && !/discord|pseudo/i.test(x.label)) || (c.reponses || [])[0];
      return { id: c.id, nom: (r && r.valeur) || c.pseudo || c.discord_id, pseudo: c.pseudo, statut: c.statut, maj_le: c.maj_le };
    }) : [];
    res.send(V.pageATraiter(config, { espace: espaceDe(lireSession(req, config.secretApp)), a: parcours.aTraiter(), candidatures: demandes,
      comptesRendus: suivi.enAttente(), resultats: suivi.resultatsEnAttente(), fichesSinistre: sinistres.fichesATraiter(), roles: suivi.aConfirmer(),
      acces: acces.enAttente(), accesRefuses: acces.refuses(), nomsOffres: Object.fromEntries(Object.values(config.offres).map((o) => [o.id, o.nom])),
      ressources: config.ressourcesActives ? ressources.enAttente().map((r) => ({ ...r, nom: nomAuteur(r.auteur), titre: RS.titreDe(r) })) : [],
      aValider: parcours.aValider(),
      coachingsAValider: validations.pourCoach().map((v) => ({ ...v, nom: (qProfils.get.get(v.discord_id) || {}).prenom || eleveDe(v.discord_id).pseudo || v.discord_id })),
      messagesRecus: messages.recusATraiter().map((m) => ({ ...m, nom: (qProfils.get.get(m.discord_id) || {}).prenom || (m.parcours && m.parcours.pseudo) || m.discord_id })),
      // Les notifications non lues du coach, sauf celles qui mènent à un élément déjà dans la liste (même page).
      notifications: notifsAdmin.nonLuesListe(300).filter((n) => !String(n.lien || '').startsWith('/admin/messages-recus/')),
    }));
  });
  // Archives d'À traiter : tout ce qui a été traité (décidé, lu, répondu), du plus récent au plus ancien, filtrable.
  app.get('/admin/a-traiter/archives', (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter/archives')) return;
    const db = commandes.db;
    const nomDe = (id) => (qProfils.get.get(id) || {}).prenom || ((parcours.get(id) || {}).pseudo) || id;
    const items = [
      ...notifsAdmin.archives(300).map((n) => ({ cat: 'notifications', qui: 'Notification', quand: n.cree_le, quoi: n.texte,
        quoiHtml: require('./admin-notifs').gras(require('./pages').echapper(n.texte.length > 160 ? `${n.texte.slice(0, 160)}…` : n.texte)),
        lien: n.lien ? `/admin/notifications/${n.id}/ouvrir` : null, bouton: n.lien ? 'Rouvrir' : null })),
      ...db.prepare("SELECT * FROM messages_coach WHERE traite_le IS NOT NULL ORDER BY traite_le DESC LIMIT 200").all().map((m) => ({ cat: 'messages', qui: nomDe(m.discord_id), ficheId: m.discord_id,
        quand: m.traite_le, quoi: `${m.sujet ? `${m.sujet} : ` : ''}${m.texte.length > 140 ? `${m.texte.slice(0, 140)}…` : m.texte}`, lien: `/admin/messages-recus/${m.id}`, bouton: 'Revoir' })),
      ...db.prepare("SELECT * FROM soumissions WHERE etat IN ('valide', 'corriger') AND decide_le IS NOT NULL ORDER BY decide_le DESC LIMIT 200").all().map((x) => ({
        cat: x.etape === 1 ? 'etape-1' : x.etape === 4 ? 'avis' : 'etape-3', qui: nomDe(x.discord_id), ficheId: x.discord_id, quand: x.decide_le,
        quoi: `${x.etape === 1 ? `Exercice ${x.emplacement}` : x.etape === 4 ? 'Vidéo à relire' : `Vidéo ${String(x.emplacement).slice(1)}`} · ${x.etat === 'valide' ? 'validé' : 'modifications demandées'}`, lien: `/admin/envois/${x.id}`, bouton: 'Revoir' })),
      ...db.prepare("SELECT * FROM publications WHERE res_decide_le IS NOT NULL ORDER BY res_decide_le DESC LIMIT 200").all().map((v) => ({ cat: 'videos', qui: nomDe(v.discord_id), ficheId: v.discord_id,
        quand: v.res_decide_le, quoi: `Résultats de la vidéo du ${jourLisible(v.jour)} · ${v.res_etat === 'valide' ? 'validés' : 'à corriger'}`, lien: `/admin/resultats/${v.id}`, bouton: 'Revoir' })),
      ...db.prepare("SELECT * FROM comptes_rendus WHERE decide_le IS NOT NULL ORDER BY decide_le DESC LIMIT 200").all().map((c) => ({ cat: 'etape-4', qui: nomDe(c.discord_id), ficheId: c.discord_id,
        quand: c.decide_le, quoi: `Update du compte du ${jourLisible(c.jour)} · ${c.etat === 'valide' ? 'validé' : 'à corriger'}`, lien: `/admin/comptes-rendus/${c.id}`, bouton: 'Revoir' })),
      ...db.prepare("SELECT * FROM validations_coaching WHERE statut IN ('valide', 'reporte', 'classe', 'invalide') ORDER BY COALESCE(decide_le, cree_le) DESC LIMIT 200").all().map((v) => ({ cat: 'coachings', qui: nomDe(v.discord_id), ficheId: v.discord_id,
        quand: v.decide_le || v.cree_le, quoi: `Coaching du ${v.date.split('-').reverse().join('/')} à ${v.heure} GMT · ${{ valide: 'validé', reporte: 'coaching en réserve donné', classe: 'classé', invalide: `invalidé (${({ coach: 'tu n\'étais pas disponible', eleve: 'élève absent', autre: v.texte || 'autre' })[v.raison] || ''})` }[v.statut]}` })),
      ...(candidatures ? candidatures.liste().filter((c) => !['examen', 'video', 'formulaire', 'brouillon'].includes(c.statut)).slice(0, 200)
        .map((c) => ({ cat: 'candidatures', qui: c.pseudo || c.discord_id, quand: c.maj_le, quoi: `Candidature · ${c.statut}`, lien: `/admin/candidatures/${c.id}`, bouton: 'Revoir' })) : []),
    ].sort((x, y) => String(y.quand || '').localeCompare(String(x.quand || '')));
    res.send(V.pageArchivesTraiter(config, { espace: espaceDe(lireSession(req, config.secretApp)), items, filtre: String(req.query.filtre || '') }));
  });
  // Le membre cité dans une notification : sa fiche s'il est dans l'accompagnement, sinon la liste des élèves.
  app.get('/admin/qui/:id', (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    res.redirect(302, parcours.get(String(req.params.id)) ? `/admin/membres/${encodeURIComponent(req.params.id)}` : '/admin/eleves');
  });
  // Ouvrir une notification depuis À traiter : marquée lue, puis sa page (ou la liste des notifications).
  app.get('/admin/notifications/:id/ouvrir', (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    const n = notifsAdmin.lire(req.params.id);
    const lien = n && n.lien && /^\/(?![/\\])/.test(n.lien) ? n.lien : n && n.lien && /^https:\/\//.test(n.lien) ? n.lien : '/admin/a-traiter?filtre=notifications';
    res.redirect(302, lien);
  });
  // Rôle donné à la main : Oui (accès au site) ou Non. Même décision que les boutons de Bob.
  app.post('/admin/acces/:programme/:id', formulaire, async (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    const r = acces.decider(req.params.id, req.params.programme, req.body.decision === 'oui');
    if (r.ok && bob && bob.accesDecide) { try { await bob.accesDecide(r); } catch (err) { console.error('[bob] accès ouvert :', err.message); } }
    res.redirect(303, '/admin/a-traiter#acces');
  });
  // Comptes rendus de l'étape 4.
  // Résultats d'une vidéo (coach).
  function resultatDe(req, res) {
    const v = suivi.video(req.params.id);
    if (!v || !v.res_etat) { res.status(404).send(P.pageMessage(config, 'Introuvable', 'Ces résultats n\'existent pas.', { lien: '/admin/a-traiter', texteLien: 'À traiter' })); return null; }
    return v;
  }
  app.get('/admin/resultats/:id', (req, res) => {
    if (!estAdmin(req, res, `/admin/resultats/${encodeURIComponent(req.params.id)}`)) return;
    const v = resultatDe(req, res);
    if (!v) return;
    res.send(V.pageResultatCoach(config, { espace: espaceDe(lireSession(req, config.secretApp)), video: v, parcours: parcours.get(v.discord_id),
      message: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null }));
  });
  app.post('/admin/resultats/:id/decision', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    const v = resultatDe(req, res);
    if (!v) return;
    const decision = String(req.body.decision || '');
    const r = suivi.deciderResultat(v.id, decision, { texte: req.body.texte, images: imagesDe(req.body) });
    if (r.erreur) { res.redirect(303, `/admin/resultats/${v.id}?erreur=${encodeURIComponent(r.erreur)}`); return; }
    const p = parcours.get(v.discord_id);
    prevenir('resultatDecide', r.video, p, decision);
    if (r.nouvelles.length) prevenir('recompensesAtteintes', p, r.nouvelles);
    if (decision === 'valider') verifierTrophees(v.discord_id);
    if (decision === 'valider') {
      const suiveurs = communaute.suiveurs(v.discord_id);
      if (suiveurs.length) prevenir('resultatPartage', membreVu(v.discord_id), communaute.nouvelle(r.video), suiveurs);
      for (const c of communaute.verifierConcurrences(v.discord_id)) prevenir('concurrenceGagnee', c, membreVu(v.discord_id), membreVu(c.autre));
    }
    res.redirect(303, '/admin/a-traiter');
  });
  function compteRenduDe(req, res) {
    const cr = suivi.compteRenduParId(req.params.id);
    if (!cr) { res.status(404).send(P.pageMessage(config, 'Introuvable', 'Ce compte rendu n\'existe pas.', { lien: '/admin/a-traiter', texteLien: 'À traiter' })); return null; }
    return cr;
  }
  app.get('/admin/comptes-rendus/:id', (req, res) => {
    if (!estAdmin(req, res, `/admin/comptes-rendus/${encodeURIComponent(req.params.id)}`)) return;
    const cr = compteRenduDe(req, res);
    if (!cr) return;
    res.send(V.pageCompteRenduCoach(config, { espace: espaceDe(lireSession(req, config.secretApp)), cr, parcours: parcours.get(cr.discord_id),
      capture: suivi.captureDuJour(cr.discord_id, cr.jour), message: req.query.erreur || null, precedent: suivi.totalPrecedent(cr.discord_id, cr.jour) }));
  });
  app.post('/admin/comptes-rendus/:id/decision', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    const cr = compteRenduDe(req, res);
    if (!cr) return;
    const decision = String(req.body.decision || '');
    const r = suivi.decider(cr.id, decision, { texte: req.body.texte, images: imagesDe(req.body) });
    if (r.erreur) { res.redirect(303, `/admin/comptes-rendus/${cr.id}?erreur=${encodeURIComponent(r.erreur)}`); return; }
    const p = parcours.get(cr.discord_id);
    prevenir('compteRenduDecide', r.compteRendu, p, decision);
    if (r.nouvelles.length) prevenir('recompensesAtteintes', p, r.nouvelles);
    if (decision === 'valider') verifierTrophees(cr.discord_id);
    // Les revenus viennent des updates du compte : une update validée peut faire gagner une concurrence.
    if (decision === 'valider') for (const c of communaute.verifierConcurrences(cr.discord_id)) prevenir('concurrenceGagnee', c, membreVu(cr.discord_id), membreVu(c.autre));
    res.redirect(303, '/admin/a-traiter#etape-4');
  });
  function envoiDe(req, res) {
    const s = parcours.soumission(req.params.id);
    if (!s) { res.status(404).send(P.pageMessage(config, 'Introuvable', 'Cet envoi n\'existe pas.', { lien: '/admin/a-traiter', texteLien: 'À traiter' })); return null; }
    return s;
  }
  app.get('/admin/envois/:id', (req, res) => {
    if (!estAdmin(req, res, `/admin/envois/${encodeURIComponent(req.params.id)}`)) return;
    const s = envoiDe(req, res);
    if (!s) return;
    res.send(V.pageEnvoi(config, { espace: espaceDe(lireSession(req, config.secretApp)), s, parcours: parcours.get(s.discord_id),
      remarques: parcours.remarquesDe(s.id), niveauPropose: parcours.niveauPropose(s.discord_id), message: req.query.erreur || null }));
  });
  // L'élève revoit ses propres vidéos envoyées (réalisations).
  app.get('/parcours/envois/:id/video', (req, res) => {
    const session = lireSession(req, config.secretApp);
    const s = parcours.soumission(req.params.id);
    if (!session || !s || s.discord_id !== session.id) { res.status(404).end(); return; }
    const chemin = parcours.cheminVideo(s);
    if (!chemin) { res.status(404).end(); return; }
    res.set('Cache-Control', 'private, max-age=0');
    res.sendFile(chemin, (err) => { if (err && !res.headersSent) res.status(404).end(); });
  });
  app.get('/admin/envois/:id/video', (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    const chemin = parcours.cheminVideo(parcours.soumission(req.params.id));
    if (!chemin) { res.status(404).end(); return; }
    res.set('Cache-Control', 'private, max-age=0');
    res.sendFile(chemin, (err) => { if (err && !res.headersSent) res.status(404).end(); });
  });
  const imagesDe = (b) => String((b && b.images) || '').split(',').map((n) => n.trim()).filter((n) => parcours.cheminImage(n)).slice(0, 10);
  app.post('/admin/envois/:id/decision', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    const s = envoiDe(req, res);
    if (!s) return;
    const r = parcours.decider(s.id, String(req.body.decision || ''), { texte: req.body.texte, images: imagesDe(req.body), niveau: req.body.niveau });
    if (r.erreur) { res.redirect(303, `/admin/envois/${s.id}?erreur=${encodeURIComponent(r.erreur)}`); return; }
    prevenir('decision', r.soumission, r.parcours, r.etapeSuivante);
    res.redirect(303, '/admin/a-traiter');
  });
  app.post('/admin/images', async (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) { req.resume(); return; }
    try {
      const r = await parcours.recevoirImage(req, { type: req.get('content-type'), taille: Number(req.get('content-length')) || 0 });
      if (r.erreur) { req.resume(); res.status(400).json(r); return; }
      res.json(r);
    } catch (err) {
      console.error('[parcours] image :', err.message);
      res.status(500).json({ erreur: 'Envoi impossible.' });
    }
  });
  function ficheDe(req, res) {
    const p = parcours.get(req.params.id);
    if (!p) { res.status(404).send(P.pageMessage(config, 'Introuvable', 'Ce membre n\'a pas de parcours Elite.', { lien: '/admin/membres', texteLien: 'Membres' })); return null; }
    return p;
  }
  app.get('/admin/membres/:id', (req, res) => {
    if (!estAdmin(req, res, `/admin/membres/${encodeURIComponent(req.params.id)}`)) return;
    const p = ficheDe(req, res);
    if (!p) return;
    const message = { monetisation: 'Décision enregistrée : l\'élève est prévenu.', preuve: 'Preuve validée.', 'niche-refusee': 'Niche refusée : l\'élève est prévenu et en proposera une autre.', positionnement: 'Niche validée : verrouillée pour l\'élève, Floh l\'a prévenu.', 'compte-valide': 'Compte TikTok validé : verrouillé pour l\'élève.',
      changement: 'Changement de compte autorisé : l\'élève peut envoyer un nouveau lien une fois.', refus: 'Changement refusé : il garde son compte.',
      remarque: 'Message envoyé : il le voit dans ses Remarques, et Floh l\'a prévenu.', compte: 'Fiche enregistrée.', etape3: 'Étape 3 ouverte. Floh a prévenu le membre.', etape: 'Étape changée.',
      recompense: 'Rôle confirmé. Floh le donne et prévient le membre.', precisions: 'Précisions demandées. Floh a prévenu le membre.', rehabiliter: 'Membre réhabilité : Floh lui rend le rôle Elite.',
      declarer: 'Sinistre déclaré. Floh l\'a prévenu.', retirer: 'Sinistres retirés : jours d\'absence rendus sur ses 90 jours.' }[req.query.fait] || req.query.erreur || null;
    res.send(V.pageFiche(config, { espace: espaceDe(lireSession(req, config.secretApp)), vueCoach: true, parcours: p, remarques: parcours.remarques(p.discord_id), choix: choixStrategie(),
      toutes: Boolean(req.query.toutes), message, nom: (qProfils.get.get(p.discord_id) || {}).prenom || p.nom || null, ...donneesFiche(p.discord_id) }));
  });
  // La fiche (coach) : sa progression, ses vidéos (son compte), toutes ses remarques.
  const nomEleve = (p) => (qProfils.get.get(p.discord_id) || {}).prenom || p.nom || p.pseudo || null;
  app.get('/admin/membres/:id/progression', (req, res) => {
    if (!estAdmin(req, res, `/admin/membres/${encodeURIComponent(req.params.id)}/progression`)) return;
    const p = ficheDe(req, res); if (!p) return;
    res.send(V.pageProgression(config, { espace: espaceDe(lireSession(req, config.secretApp)), parcours: p, nom: nomEleve(p), choix: choixStrategie(), ...donneesFiche(p.discord_id) }));
  });
  app.get('/admin/membres/:id/videos', (req, res) => {
    if (!estAdmin(req, res, `/admin/membres/${encodeURIComponent(req.params.id)}/videos`)) return;
    const p = ficheDe(req, res); if (!p) return;
    const videos = suivi.videos(p.discord_id).slice().sort((a, b) => String(b.jour).localeCompare(String(a.jour)) || b.id - a.id);
    const v = req.query.a ? videos.find((x) => String(x.id) === String(req.query.a)) : null;
    const espace = espaceDe(lireSession(req, config.secretApp));
    const page = V.pageVideosEleve(config, { espace, parcours: p, nom: nomEleve(p), videos });
    // « Lui écrire à ce sujet » : le formulaire, prérempli avec la vidéo.
    res.send(v ? page.replace('<div class="fc">', `<div class="fc">${V.formMessageCoach(`/admin/membres/${encodeURIComponent(p.discord_id)}`, p, { titre: `À propos de ta vidéo du ${jourLisible(v.jour)}`, ouvert: true, id: 'ecrire' })}`) : page);
  });
  app.get('/admin/membres/:id/remarques', (req, res) => {
    if (!estAdmin(req, res, `/admin/membres/${encodeURIComponent(req.params.id)}/remarques`)) return;
    const p = ficheDe(req, res); if (!p) return;
    res.send(V.pageRemarquesEleve(config, { espace: espaceDe(lireSession(req, config.secretApp)), parcours: p, nom: nomEleve(p), remarques: parcours.remarques(p.discord_id) }));
  });
  app.post('/admin/membres/:id/remarque', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/membres')) return;
    const p = ficheDe(req, res);
    if (!p) return;
    const r = messages.envoyer({ titre: req.body.titre, texte: req.body.texte, images: imagesDe(req.body), ids: [p.discord_id] });
    if (!r.erreur) diffuser(r.envoi, r.remarques);
    res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}${r.erreur ? `?erreur=${encodeURIComponent(r.erreur)}` : '?fait=remarque'}#remarques`);
  });
  app.post('/admin/membres/:id/compte', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/membres')) return;
    const p = ficheDe(req, res);
    if (!p) return;
    const vide = (v) => (v === undefined || v === null || String(v) === '' ? undefined : String(v));
    const st = parcours.choisirStrategie(p.discord_id, { niche: vide(req.body.niche), methode: vide(req.body.methode), pays: vide(req.body.pays) }, { coach: true });
    if (st.erreur) return res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}?erreur=${encodeURIComponent(st.erreur)}`);
    const champs = p.etape >= 4 && typeof req.body.compte === 'string' && req.body.compte.trim() ? { compte: req.body.compte } : {};
    if (req.body.ouvrir === '3') {
      const r = parcours.ouvrirEtape3(p.discord_id, champs);
      if (!r.erreur) prevenir('etapeOuverte', r.parcours, 3);
      res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}?fait=etape3`);
      return;
    }
    if (champs.compte) { parcours.majCompte(p.discord_id, champs); parcours.validerCompte(p.discord_id); }
    res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}?fait=compte`);
  });
  // Positionnement et compte TikTok : le coach valide (verrouillé pour l'élève), autorise ou refuse un changement de compte.
  app.post('/admin/membres/:id/positionnement/valider', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    const p = ficheDe(req, res);
    if (!p) return;
    const r = parcours.validerPositionnement(p.discord_id);
    if (r.erreur) return res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}?erreur=${encodeURIComponent(r.erreur)}#positionnement`);
    prevenir('messageEleve', r.parcours, `**Ta niche « ${r.parcours.niche} » est validée.** C\'est avec elle que ton coach t\'accompagne.`, '/parcours/etape-3#strategie');
    return res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}?fait=positionnement#positionnement`);
  });
  app.post('/admin/membres/:id/niche/refuser', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    const p = ficheDe(req, res);
    if (!p) return;
    const r = parcours.refuserNiche(p.discord_id, req.body.motif);
    if (r.erreur) return res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}?erreur=${encodeURIComponent(r.erreur)}#positionnement`);
    prevenir('messageEleve', r.parcours, `**Ton coach a refusé ta niche « ${p.niche || ''} ».** ${r.parcours.niche_refus}\nPropose-en une autre.`, '/parcours/etape-3#strategie');
    return res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}?fait=niche-refusee#positionnement`);
  });
  app.post('/admin/membres/:id/monetisation', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    const p = ficheDe(req, res);
    if (!p) return;
    const r = parcours.deciderMonetisation(p.discord_id, String(req.body.decision || ''));
    if (r.erreur) return res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}?erreur=${encodeURIComponent(r.erreur)}#monetisation`);
    prevenir('messageEleve', r.parcours, r.parcours.monetisation_etat === 'acceptee'
      ? '💸 **Ta monétisation est validée !** À partir de maintenant, tu indiques aussi tes revenus et ton RPM.'
      : '**Ta candidature a été refusée : on t\'aide à contester.** Surtout, n\'envoie aucun message de contestation toi-même. Ton coach te guide.', '/parcours/etape-4');
    return res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}?fait=monetisation#monetisation`);
  });
  app.post('/admin/membres/:id/preuve/:type/valider', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    const p = ficheDe(req, res);
    if (!p) return;
    const r = parcours.validerPreuve(p.discord_id, String(req.params.type));
    if (!r.erreur) prevenir('messageEleve', r.parcours, `**Ta preuve ${req.params.type === 'rpm' ? 'de RPM' : 'd\'audience'} est validée.** Continue comme ça !`, '/parcours/etape-4');
    return res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}?fait=preuve#monetisation`);
  });
  app.post('/admin/membres/:id/compte/valider', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    const p = ficheDe(req, res);
    if (!p) return;
    const r = parcours.validerCompte(p.discord_id);
    if (r.erreur) return res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}?erreur=${encodeURIComponent(r.erreur)}#compte`);
    prevenir('messageEleve', r.parcours, '**Ton compte TikTok est validé.** C\'est celui que ton coach suit.', '/parcours/etape-4');
    return res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}?fait=compte-valide#compte`);
  });
  app.post('/admin/membres/:id/compte/changement', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    const p = ficheDe(req, res);
    if (!p) return;
    const oui = req.body.decision === 'autoriser';
    const r = parcours.deciderChangementCompte(p.discord_id, oui);
    prevenir('messageEleve', r.parcours, oui ? '**Ton coach autorise le changement de compte TikTok.** Envoie le lien du nouveau compte (Réglages).'
      : '**Ton coach garde ton compte TikTok actuel.** Écris-lui si tu as une question.', oui ? '/reglages' : '/remarques');
    return res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}?fait=${oui ? 'changement' : 'refus'}#compte`);
  });
  app.get('/admin/membres/:id/profil', (req, res) => {
    if (!estAdmin(req, res, `/admin/membres/${encodeURIComponent(req.params.id)}/profil`)) return;
    const p = ficheDe(req, res);
    if (!p) return;
    res.send(V.pageProfil(config, { espace: espaceDe(lireSession(req, config.secretApp)), vueCoach: true, ...donneesProfil(p), strategie: parcours.strategie(p.discord_id) }));
  });
  app.post('/admin/membres/:id/recompense', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/membres')) return;
    const p = ficheDe(req, res);
    if (!p) return;
    const role = String(req.body.role || '');
    const r = suivi.confirmerRecompense(p.discord_id, role);
    if (!r.erreur) prevenir('recompenseConfirmee', r.parcours, role);
    res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}?${r.erreur ? `erreur=${encodeURIComponent(r.erreur)}` : 'fait=recompense'}`);
  });
  app.post('/admin/membres/:id/sinistre', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/membres')) return;
    const p = ficheDe(req, res);
    if (!p) return;
    const action = String(req.body.action || '');
    const texte = String(req.body.texte || '').trim();
    let r;
    if (action === 'precisions') {
      r = texte ? sinistres.demanderPrecisions(p.discord_id) : { erreur: 'Écris ce qu\'il doit préciser.' };
      if (!r.erreur) { parcours.ajouterRemarque(p.discord_id, { texte: `Fiche de sinistre : ${texte}`, type: 'corriger' }); prevenir('sinistre', 'precisions', p); }
    } else if (action === 'rehabiliter') {
      r = sinistres.rehabiliter(p.discord_id);
      if (!r.erreur) prevenir('sinistre', 'rehabilite', r.parcours);
    } else if (action === 'declarer') {
      r = sinistres.ouvrir(p.discord_id);
      if (!r.erreur) prevenir('sinistre', 'ouvert', r.parcours, r);
    } else if (action === 'retirer') {
      const etait = Boolean(p.sinistre_depuis);
      r = sinistres.retirerSinistres(p.discord_id);
      if (!r.erreur) prevenir('sinistre', 'retire', r.parcours, { joursRendus: r.joursRendus, etaitSinistre: etait });
    } else r = { erreur: 'Action inconnue.' };
    res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}?${r.erreur ? `erreur=${encodeURIComponent(r.erreur)}` : `fait=${action}`}`);
  });
  app.post('/admin/membres/:id/etape', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/membres')) return;
    const p = ficheDe(req, res);
    if (!p) return;
    const r = parcours.forcerEtape(p.discord_id, req.body.etape, { compte: req.body.compte, niche: req.body.niche, pays: req.body.pays });
    if (!r.erreur && r.parcours.etape > p.etape) prevenir('etapeOuverte', r.parcours, r.parcours.etape);
    res.redirect(303, `/admin/membres/${encodeURIComponent(p.discord_id)}?${r.erreur ? `erreur=${encodeURIComponent(r.erreur)}` : 'fait=etape'}`);
  });

  // ---- Tableau des élèves Elite (Kanban) ----
  function donneesEleves() {
    // Les membres Elite payés (mobile money ou carte) ont tous leur parcours, même s'ils ne sont pas encore venus.
    for (const m of db.prepare("SELECT * FROM membres WHERE programme = 'elite' AND statut = 'actif' AND discord_id IS NOT NULL").all()) {
      if (!parcours.get(m.discord_id)) parcours.assurer(m.discord_id, { pseudo: m.discord_pseudo, nom: m.nom, entree: m.cree_le, fin: m.acces_jusqu_au });
    }
    for (const c of db.prepare("SELECT * FROM abonnes_carte WHERE programme = 'elite' AND termine_le IS NULL").all()) {
      if (!parcours.get(c.discord_id)) parcours.assurer(c.discord_id, { pseudo: c.pseudo, entree: c.depuis });
    }
    const a = parcours.aTraiter();
    const retards = new Set(a.retards.map((x) => x.parcours.discord_id));
    const compte = {};
    for (const x of [...a.envois, ...suivi.enAttente(), ...sinistres.fichesATraiter()]) compte[x.discord_id] = (compte[x.discord_id] || 0) + 1;
    const maintenant = Date.now();
    return parcours.tous().map((p) => ({
      id: p.discord_id, nom: p.nom || p.pseudo || p.discord_id, pseudo: p.pseudo, etape: p.etape,
      jour: Math.min(90, Math.max(1, Math.floor((maintenant - new Date(p.entree_le)) / 864e5) + 1)),
      compte: p.compte_tiktok, niche: p.niche, methode: p.methode_texte, pays: p.pays_cible || p.pays, niveau: p.niveau, paysCible: p.pays_cible, heures: Boolean(p.heure_creation),
      // Plus il a rempli (niveau, positionnement, compte, vidéos, revenus), plus il monte dans sa colonne.
      score: [p.niveau, p.niche, p.methode_texte, p.pays_cible, p.positionnement_valide_le, p.compte_tiktok, p.compte_valide_le, p.etape3_le].filter(Boolean).length,
      sinistre: Boolean(p.sinistre_depuis), sinistres: p.sinistres || 0, retard: retards.has(p.discord_id), aTraiter: compte[p.discord_id] || 0,
      forcees: JSON.parse(p.etapes_forcees || '[]'), tache: p.etape <= 4 ? (parcours.tache(p.discord_id) || {}).titre : null,
      manquants: parcours.manquants(p.discord_id), entree: (p.entree_le || '').slice(0, 10),
      // Vue liste : revenus, vidéos, régularité (chaîne et jours avec un compte rendu), rang.
      ...(() => { const st = suivi.stats(p.discord_id) || {}; const r = roleLePlusHaut(suivi.recompenses(p.discord_id));
        return { revenus: st.revenusTotal || 0, videos: st.videosPubliees || 0, scoreActivite: (st.videosPubliees ? 1 : 0) + (st.revenusTotal ? 1 : 0), joursCr: commandes.db.prepare('SELECT COUNT(*) n FROM comptes_rendus WHERE discord_id = ? AND envoye_le IS NOT NULL').get(p.discord_id).n,
          chaine: communaute.chaine(p.discord_id), role: p.sinistre_depuis ? 'sinistre' : r || 'elite', rang: ['elite', 'goat', '1500', '5000', '10000'].indexOf(r || 'elite') }; })(),
    })).sort((x, y) => x.nom.localeCompare(y.nom, 'fr'));
  }
  app.get('/admin/eleves', (req, res) => {
    if (!estAdmin(req, res, '/admin/eleves')) return;
    if (config.parcoursOvm && !['etapes', 'liste'].includes(req.query.vue)) {
      const now = (coaching.maintenant || (() => new Date()))();
      const eleves = parcours.tous().filter((p) => !p.retire_le).map((p) => {
        const e = demarrage.etat(p.discord_id);
        const m = coaching.prochainesSeances(p.discord_id, 14)[0];
        return { id: p.discord_id, nom: nomEleveGc(p.discord_id), etat: e, prochaineMaintenance: m ? { date: m.date, heure: m.heure } : null,
          aValider: Boolean(e && e.prochain && ['pret', 'gros2'].includes(e.phase) && new Date(e.prochain.fin).getTime() - 30 * 60000 <= now.getTime()),
          // En retard : le dernier message de l'élève dans la messagerie (ou sa demande).
          ditRecemment: e && ['delai', 'delai2'].includes(e.phase) ? (() => { const d = messages.envoyesPar(p.discord_id, 1)[0];
            return d ? { texte: d.texte, le: d.envoye_le || d.cree_le } : e.demande_texte ? { texte: e.demande_texte, le: e.demande_le } : null; })() : null };
      }).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
      return res.send(DM.pageKanbanOvm(config, { espace: espaceDe(lireSession(req, config.secretApp)), eleves,
        message: MESSAGES_GC[req.query.fait] ? { texte: MESSAGES_GC[req.query.fait] } : req.query.erreur ? { erreur: true, texte: String(req.query.erreur).slice(0, 200) } : null }));
    }
    const fait = req.query.fait === 'ajoute' ? 'Élève ajouté à l\'étape 1 : glisse-le à son étape.' : req.query.fait === 'infos' ? 'Infos enregistrées.'
      : /^[1-4]$/.test(String(req.query.fait || '')) ? `Élève placé à l'étape ${req.query.fait}. Floh l'a prévenu.` : null;
    res.send(K.pageEleves(config, { espace: espaceDe(lireSession(req, config.secretApp)), eleves: donneesEleves(), vue: req.query.vue === 'liste' ? 'liste' : 'kanban', choix: choixStrategie(),
      sansDiscord: db.prepare("SELECT nom, email FROM membres WHERE programme = 'elite' AND statut = 'actif' AND discord_id IS NULL ORDER BY nom").all(),
      message: fait, erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null }));
  });
  app.post('/admin/eleves/:id/etape', json, (req, res) => {
    if (!estAdmin(req, res, '/admin/eleves')) return;
    const avant = parcours.get(req.params.id);
    if (!avant) { res.status(404).json({ erreur: 'Élève introuvable.' }); return; }
    const b = req.body || {};
    const r = parcours.forcerEtape(avant.discord_id, b.etape, { compte: b.compte, niveau: b.niveau });
    if (r.erreur) { res.status(400).json(r); return; }
    if (r.parcours.etape > avant.etape) prevenir('etapeOuverte', r.parcours, r.parcours.etape);
    res.json({ ok: true, etape: r.parcours.etape, forcees: r.forcees });
  });
  // Les choix proposés au coach : niches et méthodes publiques, les 8 pays.
  const choixStrategie = () => ({ niches: ressources.liste('niche', { coach: true }).filter((r) => r.etat === 'public').map((r) => ({ id: r.id, titre: r.titre, categorie: r.categorie })),
    methodes: ressources.liste('methode', { coach: true }).filter((r) => r.etat === 'public').map((r) => ({ id: r.id, titre: RS.titreDe(r) })), pays: ressources.PAYS, drapeaux: ressources.DRAPEAUX });
  // « Incomplet » : demander à l'élève de compléter ses informations (une remarque du coach ; Bob le prévient).
  app.post('/admin/eleves/:id/demander-infos', json, (req, res) => {
    if (!estAdmin(req, res, '/admin/eleves')) return;
    const p = parcours.get(String(req.params.id));
    if (!p) return res.status(404).json({ erreur: 'Élève introuvable.' });
    const manque = [p.etape >= 3 && !p.niche ? 'Ta niche' : null, p.etape >= 4 && !p.compte_tiktok ? 'Le lien de ton compte TikTok' : null,
      p.etape >= 4 && !p.heure_creation ? 'Tes 3 heures (création, publication, résultats)' : null].filter(Boolean);
    if (!manque.length) return res.json({ ok: true, rien: true });
    const r = messages.envoyer({ titre: 'Informations à compléter', texte: `Il te manque les informations suivantes :\n${manque.map((x) => `- ${x}`).join('\n')}\nComplète-les au plus vite pour pouvoir continuer cette étape sans encombre.`, images: [], ids: [p.discord_id] });
    if (r.erreur) return res.json({ erreur: r.erreur });
    diffuser(r.envoi, r.remarques);
    return res.json({ ok: true });
  });
  app.post('/admin/eleves/:id/infos', json, (req, res) => {
    if (!estAdmin(req, res, '/admin/eleves')) return;
    if (!parcours.get(req.params.id)) { res.status(404).json({ erreur: 'Élève introuvable.' }); return; }
    const b = req.body || {};
    // Niche, méthode et pays : choisis dans les listes (ressources publiques, 8 pays) ; compte TikTok à partir de l'étape 4.
    const vide = (v) => (v === undefined || v === null || String(v) === '' ? undefined : String(v));
    const r = parcours.choisirStrategie(req.params.id, { niche: vide(b.niche), methode: vide(b.methode), pays: vide(b.pays) }, { coach: true });
    if (r.erreur) { res.status(400).json(r); return; }
    if (typeof b.compte === 'string' && b.compte.trim()) { parcours.majCompte(req.params.id, { compte: b.compte }); parcours.validerCompte(req.params.id); }
    res.json({ ok: true });
  });
  app.post('/admin/eleves/ajouter', formulaire, async (req, res) => {
    if (!estAdmin(req, res, '/admin/eleves')) return;
    const retour = (erreur) => res.redirect(303, `/admin/eleves?erreur=${encodeURIComponent(erreur)}`);
    const pseudo = String(req.body.pseudo || '').trim().replace(/^@/, '').slice(0, 40);
    if (pseudo.length < 2) { retour('Écris son pseudo Discord.'); return; }
    if (!bob || !bob.idDepuisPseudo) { retour('Floh est indisponible : réessaie dans un instant.'); return; }
    try {
      const id = await bob.idDepuisPseudo(pseudo);
      if (!id) { retour(`« ${pseudo} » n'est pas sur le serveur Overmaxx.`); return; }
      const deja = parcours.get(id);
      parcours.assurer(id, { pseudo });
      if (req.body.entree && /^\d{4}-\d{2}-\d{2}$/.test(req.body.entree)) parcours.majEntree(id, `${req.body.entree}T12:00:00.000Z`);
      res.redirect(303, deja ? `/admin/eleves?eleve=${encodeURIComponent(id)}` : '/admin/eleves?fait=ajoute');
    } catch (err) {
      console.error('[élèves]', err.message);
      retour('Impossible de retrouver ce pseudo pour le moment.');
    }
  });

  // ================= Admin =================

  app.get('/admin', (req, res) => {
    const session = lireSession(req, config.secretApp);
    if (!session) return res.send(E.pageConnexionRequise(config, { retour: '/admin', message: 'Espace admin', lienDiscord: lienDiscord({ but: 'connexion', retour: '/admin' }) }));
    if (session.id !== config.discord.adminId) return res.status(403).send(P.pageMessage(config, 'Accès refusé', 'Cet espace est réservé à l\'admin.'));
    const fait = { dispo: `Disponibilités enregistrées. ${Number(req.query.n) || 0} séance(s) annulée(s) : Floh a prévenu les membres.`,
      imprevu: `Imprévu signalé. ${Number(req.query.n) || 0} membre(s) prévenu(s) par Floh.` }[req.query.fait] || null;
    // Par défaut : la vue « Aujourd'hui » (une colonne). « Semaine » : la grille de la semaine.
    const vue = req.query.vue === 'semaine' || (req.query.semaine && req.query.vue !== 'jour') ? 'semaine' : 'jour';
    const jour = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || '')) ? String(req.query.date) : coaching.dateISO(new Date());
    res.send(C.pageAdmin(config, { ...donneesAdmin(vue === 'jour' ? jour : String(req.query.semaine || '')), vue, jour, message: fait, espace: espaceDe(session) }));
    return undefined;
  });

  // Un créneau réservé (coach) : infos, fiche, message, et une demande de déplacement ou d'annulation à l'élève.
  function creneauReserve(date, heure) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || !coaching.creneaux.includes(String(heure))) return null;
    const o = coaching.occurrences(date, date).find((x) => x.heure === heure);
    if (!o) return null;
    return { o, date, heure, jourNom: coaching.JOURS[(new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7] };
  }
  app.post('/admin/creneau/call', formulaire, async (req, res) => {
    if (!estAdmin(req, res, '/admin')) return;
    const c = creneauReserve(String(req.body.date || ''), String(req.body.heure || ''));
    const retour = `/admin/creneau?date=${encodeURIComponent(String(req.body.date || ''))}&heure=${encodeURIComponent(String(req.body.heure || ''))}`;
    if (!c) return res.redirect(303, retour);
    if (!bob || !bob.envoyerInvitationCall) return res.redirect(303, `${retour}&erreur=${encodeURIComponent('Floh est indisponible : réessaie.')}`);
    try { await bob.envoyerInvitationCall(c.o.discordId, c.date, c.heure); } catch (err) { console.error('[call]', err.message); }
    return res.redirect(303, `${retour}&fait=call`);
  });
  app.get('/admin/creneau', (req, res) => {
    if (!estAdmin(req, res, `/admin/creneau?date=${encodeURIComponent(String(req.query.date || ''))}&heure=${encodeURIComponent(String(req.query.heure || ''))}`)) return;
    const c = creneauReserve(String(req.query.date || ''), String(req.query.heure || ''));
    if (!c) return res.status(404).send(P.pageMessage(config, 'Créneau libre', 'Personne n\'a réservé ce créneau (ou la séance a été déplacée).', { lien: `/admin?semaine=${encodeURIComponent(String(req.query.date || ''))}`, texteLien: 'Calendrier' }));
    const membre = { ...infoMembre(c.o.discordId), type: C.NOMS_TYPES[c.o.type] || c.o.type,
      etat: c.o.touchee ? (c.o.touchee.type === 'imprevu' ? 'Annulée (imprévu)' : 'Annulée (tu es absent)') : 'Prévue' };
    res.send(C.pageCreneau(config, { espace: espaceDe(lireSession(req, config.secretApp)), ...c, id: c.o.discordId, membre, libres: coaching.creneauxLibres(14),
      message: req.query.fait === 'call' ? 'Invitation de call envoyée à l\'élève (Floh te l\'a confirmé en privé).' : req.query.fait ? 'Demande envoyée : l\'élève la voit dans ses Remarques, et Floh l\'a prévenu.' : null, erreur: req.query.erreur ? String(req.query.erreur).slice(0, 200) : null }));
  });
  // Valider en avance (fait en avance, annulé car non nécessaire…) : l'élève approuve, le créneau se libère.
  app.post('/admin/creneau/avance', formulaire, (req, res) => {
    const date = String(req.body.date || ''); const heure = String(req.body.heure || '');
    const retour = `/admin/creneau?date=${encodeURIComponent(date)}&heure=${encodeURIComponent(heure)}`;
    if (!estAdmin(req, res, retour)) return;
    const c = creneauReserve(date, heure);
    if (!c) return res.redirect(303, retour);
    const r = validations.avance(c.o.discordId, date, heure, { raison: req.body.raison, texte: req.body.texte });
    if (r.erreur) return res.redirect(303, `${retour}&erreur=${encodeURIComponent(r.erreur)}`);
    prevenir('messageEleve', eleveDe(c.o.discordId), `**${RAISONS_VALID[r.validation.raison]}** (coaching du ${date.split('-').reverse().join('/')} à ${heure} GMT)${r.validation.texte ? ` : ${r.validation.texte}` : ''}.\nApprouve ou refuse.`, '/coaching#a-confirmer');
    return res.redirect(303, `${retour}&fait=1`);
  });
  // Le coach : confirmer une séance passée, ou traiter une contestation (coaching en réserve, ou classer).
  app.post('/admin/validations/:id', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/a-traiter')) return;
    const d = String(req.body.decision || '');
    const r = deciderCoaching(req.params.id, d, String(req.body.raison || ''), req.body.texte);
    if (r.erreur) return res.redirect(303, `/admin/a-traiter?filtre=coachings&erreur=${encodeURIComponent(r.erreur)}`);
    if (d === 'invalider') return res.redirect(303, '/admin/a-traiter?filtre=coachings');
    const v = r.validation; const quand = `${v.date.split('-').reverse().join('/')} à ${v.heure} GMT`;
    if (v.statut === 'reporte') prevenir('messageEleve', eleveDe(v.discord_id), `**Ta contestation est acceptée** : tu as un coaching en réserve pour remplacer celui du ${quand}. Reprogramme-le dans Mes coachings.`, '/coaching');
    if (v.statut === 'classe' && v.type === 'apres') prevenir('messageEleve', eleveDe(v.discord_id), `Ton coach a traité ta contestation du coaching du ${quand} : elle est classée. Écris-lui si tu as une question.`, '/remarques');
    return res.redirect(303, '/admin/a-traiter?filtre=coachings');
  });
  app.post('/admin/creneau/demande', formulaire, (req, res) => {
    const date = String(req.body.date || ''); const heure = String(req.body.heure || '');
    const retour = `/admin/creneau?date=${encodeURIComponent(date)}&heure=${encodeURIComponent(heure)}`;
    if (!estAdmin(req, res, retour)) return;
    const c = creneauReserve(date, heure);
    if (!c) return res.redirect(303, retour);
    const id = c.o.discordId;
    // L'heure à l'heure de l'élève (son fuseau), sinon en GMT.
    const fuseau = (coaching.profil(id) || {}).fuseau || (parcours.get(id) || {}).fuseau;
    const aSonHeure = (d, h) => {
      const t = new Date(`${d}T${h}:00Z`);
      try { if (fuseau) return t.toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: fuseau }).replace(':', ' h '); } catch { /* fuseau inconnu */ }
      return `${t.toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })} à ${h} GMT`;
    };
    const quand = aSonHeure(date, heure);
    const vers = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(String(req.body.vers || '')) ? String(req.body.vers).split(' ') : null;
    const demande = req.body.demande === 'annuler'
      ? `Je ne suis pas disponible à cette heure-là. **Peux-tu annuler ce coaching ?** (Mes coachings → Annuler ou reporter.)`
      : `**Peux-tu le déplacer${vers ? ` au ${aSonHeure(vers[0], vers[1])}` : ' à une autre heure'} ?** (Mes coachings → Annuler ou reporter.)`;
    const mot = String(req.body.texte || '').trim().slice(0, 1000);
    const r = messages.envoyer({ titre: `Ton coaching du ${quand}`, texte: `${demande}${mot ? `\n${mot}` : ''}`, ids: [id] });
    if (r.erreur) return res.redirect(303, `${retour}&erreur=${encodeURIComponent(r.erreur)}`);
    diffuser(r.envoi, r.remarques);
    return res.redirect(303, `${retour}&fait=1`);
  });

  function estAdmin(req, res, retour) {
    const session = lireSession(req, config.secretApp);
    if (!session) { res.send(E.pageConnexionRequise(config, { retour, message: 'Espace admin', lienDiscord: lienDiscord({ but: 'connexion', retour }) })); return false; }
    if (session.id !== config.discord.adminId) { res.status(403).send(P.pageMessage(config, 'Accès refusé', 'Cet espace est réservé à l\'admin.')); return false; }
    return true;
  }

  app.get('/admin/candidatures', (req, res) => {
    if (!estAdmin(req, res, '/admin/candidatures')) return;
    res.send(E.pageAdminCandidatures(config, { liste: candidatures ? candidatures.liste() : [], espace: espaceDe(lireSession(req, config.secretApp)) }));
  });

  app.get('/admin/candidatures/:id', (req, res) => {
    if (!estAdmin(req, res, `/admin/candidatures/${encodeURIComponent(req.params.id)}`)) return;
    const c = candidatures && (candidatures.liste().find((x) => x.id === Number(req.params.id)));
    if (!c) { res.status(404).send(P.pageMessage(config, 'Introuvable', 'Cette candidature n\'existe pas.', { lien: '/admin/candidatures', texteLien: 'Toutes les candidatures' })); return; }
    const MESSAGES = { retenir: 'Retenu : Floh lui a envoyé le lien de la suite.', refuser: 'Refusé : Floh l\'a prévenu.', valider: 'Validé : Floh lui a envoyé son lien de paiement.' };
    res.send(E.pageAdminCandidature(config, { candidature: c, espace: espaceDe(lireSession(req, config.secretApp)), message: MESSAGES[req.query.fait] }));
  });

  app.get('/admin/membres', (req, res) => {
    if (!estAdmin(req, res, '/admin/membres')) return;
    const db = commandes.db;
    const membres = db.prepare('SELECT * FROM membres ORDER BY statut, acces_jusqu_au').all();
    const cartes = db.prepare('SELECT * FROM abonnes_carte ORDER BY termine_le IS NOT NULL, perdu_le IS NOT NULL, depuis DESC').all();
    // Leçons terminées sur le total des cours que le membre a commencés.
    const progression = Object.fromEntries(db.prepare(`SELECT p.whop_user_id, SUM(p.termine) terminees, MAX(p.maj_le) derniere,
      (SELECT COALESCE(SUM(c.lecons), 0) FROM cours_whop c WHERE c.id IN (SELECT DISTINCT cours_id FROM progression_whop x WHERE x.whop_user_id = p.whop_user_id)) total
      FROM progression_whop p GROUP BY p.whop_user_id`).all().map((p) => [p.whop_user_id, p]));
    const totalLecons = db.prepare('SELECT COALESCE(SUM(lecons), 0) n FROM cours_whop').get().n;
    const fiches = new Set(parcours.tous().map((p) => p.discord_id));
    res.send(E.pageAdminMembres(config, { membres, cartes, progression, totalLecons, fiches, espace: espaceDe(lireSession(req, config.secretApp)) }));
  });

  // Tous les liens du site, et des aperçus des pages qu'on ne voit qu'après un paiement ou une décision.
  app.get('/admin/pages', (req, res) => {
    if (!estAdmin(req, res, '/admin/pages')) return;
    res.send(E.pageAdminPages(config, { espace: espaceDe(lireSession(req, config.secretApp)) }));
  });
  const APERCUS = {
    'guide-community': () => P.pageGuide(config, { offre: community, ref: 'APERCU', membre: { email: 'exemple@gmail.com' }, lienWhop: 'https://whop.com', codeLiaison: 'AB12CD', lienDiscord: '#' }),
    'guide-elite': () => P.pageGuide(config, { offre: elite, ref: 'APERCU', membre: { email: 'exemple@gmail.com' }, lienWhop: 'https://whop.com', codeLiaison: 'AB12CD', lienDiscord: '#' }),
    'candidature-retenu': () => E.pageConfirmation(config, { session: { id: 'apercu', pseudo: 'exemple' } }),
    'paiement-elite': () => P.pageFormulaire(config, { offre: elite, type: 'inscription', action: '#', lienCarte: elite.lienCarte }),
    candidature: () => E.pageEliteCandidature(config, { session: { id: 'apercu', pseudo: 'exemple' } }),
    coaching: () => {
      const membre = { id: 'apercu', pseudo: 'membre exemple' };
      return C.pageCoaching(config, { session: membre, coaching, grille: coaching.grille(membre.id), seances: [], libres: coaching.creneauxLibres(14), espace: { session: membre, estAdmin: false } });
    },
  };
  for (const statut of ['examen', 'video', 'valide', 'refuse']) {
    APERCUS[`candidature-${statut}`] = () => E.pageCandidature(config, {
      session: { id: 'apercu', pseudo: 'exemple' }, candidature: { statut }, apercu: true,
      lienPaiement: `${config.baseUrl}${elite.base}/paiement/exemple`, paye: false,
    });
  }
  app.get('/admin/apercu/:page', (req, res) => {
    if (!estAdmin(req, res, `/admin/apercu/${encodeURIComponent(req.params.page)}`)) return;
    const page = Object.hasOwn(APERCUS, req.params.page) ? APERCUS[req.params.page] : null;
    if (!page) { res.status(404).send(P.pageMessage(config, 'Aperçu introuvable', 'Cette page n\'existe pas.', { lien: '/admin/pages', texteLien: 'Pages du site' })); return; }
    res.send(page());
  });

  app.get('/admin/videos/:id', (req, res) => {
    if (!estAdmin(req, res, '/admin/candidatures')) return;
    const chemin = candidatures && candidatures.cheminVideo(candidatures.parId(Number(req.params.id)));
    if (!chemin) { res.status(404).end(); return; }
    res.set('Cache-Control', 'private, max-age=0');
    res.sendFile(chemin);
  });

  app.post('/admin/candidatures/:id/supprimer', (req, res) => {
    if (!estAdmin(req, res, '/admin/candidatures')) return;
    if (candidatures) candidatures.supprimer(Number(req.params.id));
    res.redirect(303, '/admin/candidatures');
  });

  app.post('/admin/candidatures/:id/:decision', formulaire, async (req, res) => {
    if (!estAdmin(req, res, '/admin/candidatures')) return;
    const { id, decision } = req.params;
    const r = bob ? await bob.appliquerDecision(Number(id), decision) : candidatures.decider(Number(id), decision);
    if (r.erreur) console.warn('[admin] décision :', r.erreur);
    res.redirect(303, req.body && req.body.retour === 'fiche' ? `/admin/candidatures/${Number(id)}${r.erreur ? '' : `?fait=${encodeURIComponent(decision)}`}` : '/admin/candidatures');
  });

  const db = commandes.db;
  // Qui est ce membre ? (pour le calendrier, les disponibilités et l'imprévu)
  function infoMembre(id) {
    const m = commandes.membresParDiscord(id).sort((a, b) => (a.programme === 'elite' ? -1 : 1) - (b.programme === 'elite' ? -1 : 1))[0] || {};
    const profil = coaching.profil(id) || {};
    const pc = parcours.get(id);
    const pseudo = m.discord_pseudo || profil.pseudo || (pc && pc.pseudo);
    const fixes = coaching.creneauxFixes(id);
    return {
      nom: m.nom || (pc && pc.nom) || pseudo || '(inconnu)', pseudo: pseudo || id, email: m.email || 'payé sur Whop',
      court: (pseudo || m.nom || '?').slice(0, 8),
      creneaux: fixes.map((x) => `${coaching.JOURS[x.jour].slice(0, 3)} ${x.heure}`).join(', ') || 'aucun',
      rappel: profil.rappel_min ? `${profil.rappel_min >= 120 ? `${profil.rappel_min / 60} h` : '1 h 30'} avant` : null,
      fuseau: profil.fuseau || (pc && pc.fuseau) || 'inconnue', fiche: pc ? `/admin/membres/${encodeURIComponent(id)}` : null,
    };
  }
  const nomMembre = (id) => infoMembre(id).nom;
  function donneesAdmin(semaine) {
    const lundi = /^\d{4}-\d{2}-\d{2}$/.test(semaine) ? coaching.lundiDe(new Date(`${semaine}T12:00:00Z`)) : coaching.lundiDe(new Date());
    const dimanche = coaching.ajouterJours(lundi, 6);
    const occ = coaching.occurrences(lundi, dimanche);
    const absences = coaching.absences(lundi, dimanche);
    const annulations = db.prepare('SELECT * FROM annulations WHERE date BETWEEN ? AND ? ORDER BY date, heure').all(lundi, dimanche);
    const infos = new Map();
    const info = (id) => { if (!infos.has(id)) infos.set(id, infoMembre(id)); return infos.get(id); };
    const jours = [];
    const cases = [];
    for (let i = 0; i < 7; i++) {
      const date = coaching.ajouterJours(lundi, i);
      jours.push({ nom: coaching.JOURS[i], date });
      for (const heure of coaching.creneaux) {
        const o = occ.find((x) => x.date === date && x.heure === heure);
        const a = absences.find((x) => x.date === date && x.heure === heure);
        const membre = o ? { ...info(o.discordId), type: C.NOMS_TYPES[o.type] || o.type,
          etat: o.touchee ? (o.touchee.type === 'imprevu' ? 'Annulée (imprévu)' : 'Annulée (tu es absent)') : 'Prévue' } : null;
        cases.push({ date, heure, cle: `${date} ${heure}`, membre, touchee: o ? o.touchee || null : null, absence: a ? { type: a.type } : null });
      }
    }
    const lundiProchain = coaching.ajouterJours(coaching.lundiDe(new Date()), 7);
    return {
      lundi, jours, cases, coaching, lundiProchain, dispoProchaine: coaching.dispoEnvoyee(lundiProchain), aujourdhui: coaching.dateISO(new Date()),
      annulations: annulations.map((a) => ({ ...a, nom: info(a.discord_id).nom })),
      touchees: coaching.touchees(lundi, dimanche).map((t) => ({ ...t, nom: info(t.discord_id).nom })),
    };
  }

  // ---- Disponibilités de la semaine et imprévu (coach) ----
  const lundiValide = (x, defaut) => (/^\d{4}-\d{2}-\d{2}$/.test(String(x || '')) ? coaching.lundiDe(new Date(`${x}T12:00:00Z`)) : defaut);
  app.get('/admin/disponibilites', (req, res) => {
    if (!estAdmin(req, res, '/admin/disponibilites')) return;
    const lundi = lundiValide(req.query.semaine, coaching.ajouterJours(coaching.lundiDe(new Date()), 7));
    const d = coaching.disponibilites(lundi);
    res.send(C.pageDisponibilites(config, { espace: espaceDe(lireSession(req, config.secretApp)), coaching, lundi, absences: d.absences, seances: d.seances,
      envoye: d.envoye, nomDe: nomMembre }));
  });
  app.post('/admin/disponibilites', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/disponibilites')) return;
    const lundi = lundiValide(req.body.semaine, null);
    if (!lundi) { res.redirect(303, '/admin'); return; }
    const coches = new Set([].concat(req.body.dispo || []).map(String));
    const absences = [];
    for (let i = 0; i < 7; i++) {
      const date = coaching.ajouterJours(lundi, i);
      for (const heure of coaching.creneaux) if (!coches.has(`${date}|${heure}`)) absences.push({ date, heure });
    }
    const r = coaching.enregistrerDisponibilites(lundi, absences);
    prevenirSeances('touchees', r.touchees);
    prevenirSeances('retablies', r.retablies);
    res.redirect(303, `/admin?semaine=${lundi}&fait=dispo&n=${r.touchees.length}`);
  });
  function pageImprevuDe(req, res, date, erreur) {
    const maintenant = new Date();
    const seances = coaching.occurrences(date, date).filter((o) => o.debut > maintenant);
    return C.pageImprevu(config, { espace: espaceDe(lireSession(req, config.secretApp)), date, seances, nomDe: nomMembre, erreur });
  }
  app.get('/admin/imprevu', (req, res) => {
    if (!estAdmin(req, res, '/admin/imprevu')) return;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || '')) ? req.query.date : coaching.dateISO(new Date());
    res.send(pageImprevuDe(req, res, date));
  });
  app.post('/admin/imprevu', formulaire, (req, res) => {
    if (!estAdmin(req, res, '/admin/imprevu')) return;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.date || '')) ? req.body.date : coaching.dateISO(new Date());
    const r = coaching.signalerImprevu(date, [].concat(req.body.heure || []).map(String), req.body.message);
    if (r.erreur) { res.status(400).send(pageImprevuDe(req, res, date, r.erreur)); return; }
    prevenirSeances('touchees', r.touchees);
    res.redirect(303, `/admin?semaine=${date}&fait=imprevu&n=${r.touchees.length}`);
  });

  // ================= Webhooks =================

  app.post('/webhooks/saspay', express.raw({ type: '*/*', limit: '100kb' }), async (req, res) => {
    const corps = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    const ok = signatureValide(corps, req.get('X-Webhook-Signature'), req.get('X-Webhook-Timestamp'), config.saspay.secretWebhook);
    if (!ok) return res.status(401).json({ erreur: 'signature invalide' });

    let evenement;
    try { evenement = JSON.parse(corps.toString('utf8')); } catch { return res.status(400).json({ erreur: 'JSON invalide' }); }

    if (evenement.event !== 'transaction.success') return res.json({ ignore: evenement.event });
    const tx = evenement.data || {};
    if (!tx.id || (tx.type && tx.type !== 'PAIEMENT')) return res.json({ ignore: 'pas un paiement' });

    try {
      const r = await commandes.traiterTransaction(tx.id);
      if (!r) {
        console.log(`[webhook] transaction ${tx.id} : pas une commande Overmaxx, ignorée`);
        return res.json({ ignore: 'pas une commande de ce site' });
      }
      console.log(`[webhook] commande ${r.ref} : ${r.etat}`);
      return res.json({ ok: true, etat: r.etat });
    } catch (err) {
      console.error('[webhook]', err.message);
      return res.status(500).json({ erreur: 'traitement impossible, réessayer' });
    }
  });

  // Candidatures Elite (formulaire Tally) → message privé à l'admin.
  app.post('/webhooks/tally', express.raw({ type: '*/*', limit: '200kb' }), async (req, res) => {
    const corps = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    if (config.tally.secret) {
      const attendu = crypto.createHmac('sha256', config.tally.secret).update(corps).digest('base64');
      const recu = Buffer.from(String(req.get('tally-signature') || ''));
      if (recu.length !== Buffer.from(attendu).length || !crypto.timingSafeEqual(recu, Buffer.from(attendu))) {
        return res.status(401).json({ erreur: 'signature invalide' });
      }
    }
    try {
      const evt = JSON.parse(corps.toString('utf8'));
      const champs = ((evt.data && evt.data.fields) || []).map((f) => {
        let v = f.value;
        if (Array.isArray(v) && Array.isArray(f.options)) v = v.map((id) => (f.options.find((o) => o.id === id) || {}).text || id).join(', ');
        else if (Array.isArray(v)) v = v.map((x) => (typeof x === 'object' ? x.url || x.name || JSON.stringify(x) : x)).join(', ');
        else if (v && typeof v === 'object') v = JSON.stringify(v);
        return { label: String(f.label || f.key || '?').slice(0, 100), valeur: String(v == null ? '—' : v).slice(0, 400) };
      });
      const estCache = (c) => /^(discord_id|pseudo)$/i.test(c.label.trim());
      let discordId = (champs.find((c) => /^discord_id$/i.test(c.label.trim())) || {}).valeur;
      const reponses = champs.filter((c) => !estCache(c));
      // Sans champ caché : on retrouve le candidat grâce à la question « pseudo Discord » du formulaire.
      const champPseudo = reponses.find((c) => /discord/i.test(c.label));
      if ((!discordId || !/^\d{15,22}$/.test(discordId)) && champPseudo && bob && bob.idDepuisPseudo) {
        discordId = await bob.idDepuisPseudo(champPseudo.valeur);
        if (discordId && candidatures) candidatures.demarrer(discordId, String(champPseudo.valeur).trim().replace(/^@/, ''));
      }
      const cand = candidatures && discordId && /^\d{15,22}$/.test(discordId) ? candidatures.recevoirFormulaire(discordId, reponses) : null;
      if (cand) { if (bob) await bob.candidatureRecue(cand, reponses); } else if (bob) {
        await bob.candidature(reponses, champPseudo ? `Pseudo Discord « ${champPseudo.valeur} » introuvable sur le serveur : réponds-lui toi-même.` : null);
      }
      return res.json({ ok: true });
    } catch (err) {
      console.error('[tally]', err.message);
      return res.status(400).json({ erreur: 'contenu invalide' });
    }
  });

  app.get('/sante', (req, res) => res.json({ ok: true }));

  app.locals.verifierCoachings = verifierCoachings;
  app.locals.trophees = trophees;
  // Appelé chaque minute avec les coachings (server.js) : les événements finis donnent leurs badges.
  const verifierAvant = app.locals.verifierCoachings;
  app.locals.verifierCoachings = async () => {
    try { cloturerEvenements(); } catch (err) { console.warn('[evenements] clôture :', err.message); }
    try { notifierEvenements(); } catch (err) { console.warn('[evenements] notifications :', err.message); }
    return verifierAvant();
  };
  app.locals.notifierEvenements = () => notifierEvenements();
  app.locals.validations = validations;
  app.locals.exercices = exercices;
  return app;
}

module.exports = { creerApp };
