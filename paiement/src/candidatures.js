'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Candidatures Elite, en deux étapes :
//   formulaire (Tally) → examen → retenu → vidéo d'1 minute → validé (lien de paiement) ; refusé possible à chaque étape.
const TRANSITIONS = {
  retenir: { depuis: ['examen'], vers: 'retenu' },
  refuser: { depuis: ['examen', 'retenu', 'video'], vers: 'refuse' },
  valider: { depuis: ['examen', 'video'], vers: 'valide' },
};
const TYPES_VIDEO = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/3gpp': '3gp', 'video/x-m4v': 'm4v', 'video/mpeg': 'mpeg' };

function creerCandidatures({ db, config, commandes, maintenant = () => new Date() }) {
  const dossierVideos = config.fichierBase === ':memory:'
    ? path.join(require('os').tmpdir(), 'overmaxx-videos')
    : path.join(path.dirname(path.resolve(config.fichierBase)), 'videos');
  fs.mkdirSync(dossierVideos, { recursive: true });
  const tailleMax = Number(config.videoMaxMo || 20) * 1024 * 1024;

  const q = {
    parDiscord: db.prepare('SELECT * FROM candidatures WHERE discord_id = ?'),
    parId: db.prepare('SELECT * FROM candidatures WHERE id = ?'),
    inserer: db.prepare("INSERT INTO candidatures (discord_id, pseudo, statut, cree_le, maj_le) VALUES (?, ?, 'formulaire', ?, ?)"),
    pseudo: db.prepare('UPDATE candidatures SET pseudo = COALESCE(?, pseudo), maj_le = ? WHERE id = ?'),
    formulaire: db.prepare("UPDATE candidatures SET reponses = ?, statut = 'examen', maj_le = ? WHERE id = ? AND statut = 'formulaire'"),
    statut: db.prepare('UPDATE candidatures SET statut = ?, maj_le = ?, decision_le = ? WHERE id = ? AND statut = ?'),
    video: db.prepare("UPDATE candidatures SET video_fichier = ?, video_type = ?, video_taille = ?, statut = 'video', maj_le = ? WHERE id = ? AND statut = 'retenu'"),
    effacerVideo: db.prepare('UPDATE candidatures SET video_fichier = NULL WHERE id = ?'),
    invitation: db.prepare('UPDATE candidatures SET invitation_token = ? WHERE id = ?'),
    confirmation: db.prepare("UPDATE candidatures SET reponses_confirmation = ?, maj_le = ? WHERE id = ? AND statut = 'retenu'"),
    soumettre: db.prepare(`INSERT INTO candidatures (discord_id, pseudo, statut, reponses, whatsapp, profil, realisation_lien, cree_le, maj_le)
                           VALUES (?, ?, 'examen', ?, ?, ?, ?, ?, ?)`),
    completer: db.prepare(`UPDATE candidatures SET pseudo = COALESCE(?, pseudo), statut = 'examen', reponses = ?, whatsapp = ?, profil = ?,
                           realisation_lien = ?, maj_le = ? WHERE id = ? AND statut = 'formulaire'`),
    lier: db.prepare('UPDATE candidatures SET discord_id = ?, pseudo = COALESCE(?, pseudo), maj_le = ? WHERE id = ? AND discord_id IS NULL'),
    engager: db.prepare('UPDATE candidatures SET engagements_le = ?, maj_le = ? WHERE id = ? AND engagements_le IS NULL'),
    reserver: db.prepare('UPDATE candidatures SET appel_debut = ?, maj_le = ? WHERE id = ? AND appel_debut IS NULL'),
    pris: db.prepare("SELECT appel_debut FROM candidatures WHERE appel_debut >= ? AND statut <> 'refuse'"),
    realisation: db.prepare("UPDATE candidatures SET video_fichier = ?, video_type = ?, video_taille = ?, maj_le = ? WHERE id = ? AND statut = 'examen' AND video_fichier IS NULL"),
    liste: db.prepare(`SELECT * FROM candidatures ORDER BY CASE statut WHEN 'video' THEN 0 WHEN 'examen' THEN 1 WHEN 'retenu' THEN 2
                       WHEN 'formulaire' THEN 3 ELSE 4 END, maj_le DESC LIMIT 200`),
  };

  function supprimerVideo(c) {
    if (!c || !c.video_fichier) return;
    try { fs.unlinkSync(path.join(dossierVideos, c.video_fichier)); } catch { /* déjà supprimée */ }
    q.effacerVideo.run(c.id);
  }

  return {
    TYPES_VIDEO,
    tailleMax,
    dossierVideos,

    parDiscord(id) { return q.parDiscord.get(id) || null; },
    parId(id) { return q.parId.get(id) || null; },
    liste() {
      return q.liste.all().map((c) => ({
        ...c, reponses: c.reponses ? JSON.parse(c.reponses) : [], reponsesConfirmation: c.reponses_confirmation ? JSON.parse(c.reponses_confirmation) : [],
      }));
    },

    // Formulaire 2 (profils retenus) : réponses écrites, avant l'envoi de la vidéo.
    enregistrerConfirmation(c, reponses) {
      if (!c || c.statut !== 'retenu') return { erreur: 'Tu ne peux pas remplir ce formulaire à cette étape.' };
      q.confirmation.run(JSON.stringify(reponses), maintenant().toISOString(), c.id);
      return { ok: true };
    },

    // Après la connexion Discord : crée la candidature si elle n'existe pas encore.
    demarrer(discordId, pseudo) {
      const iso = maintenant().toISOString();
      const c = q.parDiscord.get(discordId);
      if (c) { q.pseudo.run(pseudo || null, iso, c.id); return q.parId.get(c.id); }
      q.inserer.run(discordId, pseudo || null, iso, iso);
      return q.parDiscord.get(discordId);
    },

    // Webhook Tally : formulaire reçu pour ce compte Discord.
    recevoirFormulaire(discordId, champs) {
      const c = q.parDiscord.get(discordId);
      if (!c) return null;
      if (q.formulaire.run(JSON.stringify(champs), maintenant().toISOString(), c.id).changes !== 1) return null;
      return q.parId.get(c.id);
    },

    // Enregistre la vidéo envoyée (flux) ; refuse si trop lourde ou d'un autre type.
    // realisation : le montage envoyé avec le formulaire (statut examen) ; sinon la vidéo d'un profil retenu.
    async enregistrerVideo(candidature, flux, { type, taille, realisation = false }) {
      const etape = realisation ? candidature && candidature.statut === 'examen' && !candidature.video_fichier : candidature && candidature.statut === 'retenu';
      if (!etape) return { erreur: 'Tu ne peux pas envoyer de vidéo à cette étape.' };
      const ext = TYPES_VIDEO[String(type || '').split(';')[0].trim().toLowerCase()];
      if (!ext) return { erreur: 'Format non accepté. Envoie une vidéo MP4, MOV ou WEBM.' };
      if (taille && taille > tailleMax) return { erreur: `Vidéo trop lourde (maximum ${Math.round(tailleMax / 1048576)} Mo).` };
      const nom = `${candidature.id}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
      const chemin = path.join(dossierVideos, nom);
      // Le dossier peut avoir été supprimé pendant que le site tournait : on le recrée à chaque envoi.
      fs.mkdirSync(dossierVideos, { recursive: true });
      let recu = 0;
      let cause = null;
      const ok = await new Promise((resolve) => {
        const sortie = fs.createWriteStream(chemin);
        let trop = false;
        flux.on('data', (morceau) => {
          recu += morceau.length;
          if (recu > tailleMax && !trop) { trop = true; flux.unpipe(sortie); sortie.destroy(); resolve(false); }
        });
        flux.on('error', (err) => { cause = `réception interrompue (${err.message})`; sortie.destroy(); resolve(false); });
        flux.on('aborted', () => { cause = 'envoi interrompu par le téléphone'; });
        sortie.on('finish', () => resolve(!trop));
        sortie.on('error', (err) => { cause = `écriture impossible (${err.message})`; flux.unpipe(sortie); resolve(false); });
        flux.pipe(sortie);
      });
      if (!ok || recu === 0) {
        console.error(`[candidature ${candidature.id}] vidéo refusée : ${recu > tailleMax ? 'trop lourde' : cause || (recu === 0 ? 'fichier vide' : 'inconnue')} (${recu} octets reçus, type ${type})`);
        try { fs.unlinkSync(chemin); } catch { /* rien */ }
        return { erreur: recu > tailleMax ? `Vidéo trop lourde (maximum ${Math.round(tailleMax / 1048576)} Mo).` : 'L\'envoi a échoué. Réessaie.' };
      }
      if ((realisation ? q.realisation : q.video).run(nom, ext, recu, maintenant().toISOString(), candidature.id).changes !== 1) {
        try { fs.unlinkSync(chemin); } catch { /* rien */ }
        return { erreur: 'Tu ne peux pas envoyer de vidéo à cette étape.' };
      }
      return { ok: true, candidature: q.parId.get(candidature.id) };
    },

    // Formulaire public (avant la connexion Discord) : la candidature part directement à l'examen.
    // Avec un compte Discord connu : une seule candidature par compte.
    soumettre({ discordId = null, pseudo = null, reponses, whatsapp = null, profil = null, realisationLien = null }) {
      const iso = maintenant().toISOString();
      const json = JSON.stringify(reponses);
      if (discordId) {
        const c = q.parDiscord.get(discordId);
        if (c && c.statut !== 'formulaire') return { erreur: c.statut === 'refuse' ? 'Une candidature avec ce compte Discord a déjà été examinée.' : 'Tu as déjà une candidature en cours.' };
        if (c) {
          q.completer.run(pseudo, json, whatsapp, profil, realisationLien, iso, c.id);
          return { ok: true, candidature: q.parId.get(c.id) };
        }
      }
      const r = q.soumettre.run(discordId, pseudo, json, whatsapp, profil, realisationLien, iso, iso);
      return { ok: true, candidature: q.parId.get(Number(r.lastInsertRowid)) };
    },

    // Connexion Discord après le formulaire : la candidature est rattachée à ce compte.
    // Une candidature vide (créée par une ancienne connexion) est remplacée ; une autre candidature en cours bloque.
    lier(c, discordId, pseudo) {
      if (!c) return { erreur: 'Candidature introuvable.' };
      if (c.discord_id) return c.discord_id === discordId ? { ok: true, candidature: c } : { erreur: 'Cette candidature est déjà reliée à un autre compte Discord.' };
      const autre = q.parDiscord.get(discordId);
      if (autre && autre.statut !== 'formulaire') return { erreur: 'Ce compte Discord a déjà une candidature.', candidature: autre };
      if (autre) db.prepare('DELETE FROM candidatures WHERE id = ?').run(autre.id);
      q.lier.run(discordId, pseudo || null, maintenant().toISOString(), c.id);
      return { ok: true, candidature: q.parId.get(c.id) };
    },

    // Les 3 cases cochées après la vidéo de présentation.
    engager(c) {
      if (!c || c.statut !== 'examen') return { erreur: 'Tu ne peux pas faire ça à cette étape.' };
      const iso = maintenant().toISOString();
      q.engager.run(iso, iso, c.id);
      return { ok: true, candidature: q.parId.get(c.id) };
    },

    // Créneaux de l'appel (heure GMT) : de debut à fin, tous les `minutes`, sur `jours` jours ; le jour même compris.
    // Un créneau passé ou déjà pris par un autre candidat n'est pas réservable.
    creneaux() {
      const r = config.creneauxAppel || { debut: '11:30', fin: '14:00', minutes: 20, jours: 14 };
      const now = maintenant();
      const pris = new Set(q.pris.all(now.toISOString()).map((x) => x.appel_debut));
      const [hd, md] = String(r.debut).split(':').map(Number);
      const [hf, mf] = String(r.fin).split(':').map(Number);
      const pas = Math.max(5, Number(r.minutes) || 20);
      const jours = [];
      for (let j = 0; j < (Number(r.jours) || 14); j++) {
        const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + j);
        const liste = [];
        for (let m = hd * 60 + md; m + pas <= hf * 60 + mf; m += pas) {
          const debut = new Date(base + m * 60000);
          if (debut <= now) continue;
          const iso = debut.toISOString();
          liste.push({ debut: iso, heure: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, libre: !pris.has(iso) });
        }
        if (liste.length) jours.push({ date: new Date(base).toISOString().slice(0, 10), creneaux: liste });
      }
      return jours;
    },
    reserver(c, debut) {
      if (!c || c.statut !== 'examen') return { erreur: 'Tu ne peux pas réserver à cette étape.' };
      if (c.appel_debut) return { erreur: 'Ton appel est déjà réservé.' };
      const ok = this.creneaux().some((j) => j.creneaux.some((x) => x.debut === debut && x.libre));
      if (!ok) return { erreur: 'Ce créneau n\'est plus disponible. Choisis-en un autre.' };
      try {
        if (q.reserver.run(debut, maintenant().toISOString(), c.id).changes !== 1) return { erreur: 'Ton appel est déjà réservé.' };
      } catch {
        return { erreur: 'Ce créneau vient d\'être pris. Choisis-en un autre.' };
      }
      return { ok: true, candidature: q.parId.get(c.id) };
    },

    cheminVideo(c) {
      return c && c.video_fichier ? path.join(dossierVideos, c.video_fichier) : null;
    },

    // Décision de l'admin. La vidéo est supprimée dès qu'une décision finale est prise.
    decider(id, decision) {
      const t = TRANSITIONS[decision];
      const c = q.parId.get(Number(id));
      if (!t || !c) return { erreur: 'Candidature introuvable.' };
      if (!t.depuis.includes(c.statut)) return { erreur: `Déjà traitée (statut : ${c.statut}).` };
      const iso = maintenant().toISOString();
      if (q.statut.run(t.vers, iso, iso, c.id, c.statut).changes !== 1) return { erreur: 'Déjà traitée.' };
      if (t.vers === 'refuse' || t.vers === 'valide') supprimerVideo(c);
      if (t.vers === 'valide') {
        const inv = commandes.creerInvitation(`Candidature ${c.pseudo || c.discord_id}`);
        q.invitation.run(inv.token, c.id);
      }
      return { ok: true, candidature: q.parId.get(c.id) };
    },

    // Efface une candidature (tests, ou pour laisser quelqu'un recommencer) : vidéo, fiche, relances.
    supprimer(id) {
      const c = q.parId.get(Number(id));
      if (!c) return false;
      supprimerVideo(c);
      db.prepare('DELETE FROM candidatures WHERE id = ?').run(c.id);
      db.prepare('DELETE FROM envois WHERE cle LIKE ?').run(`relance-cand:${c.id}:%`);
      return true;
    },

    lienPaiement(c) {
      return c && c.invitation_token ? `${config.baseUrl}${config.offres.elite.base}/paiement/${c.invitation_token}` : null;
    },
  };
}

module.exports = { creerCandidatures, TRANSITIONS };
