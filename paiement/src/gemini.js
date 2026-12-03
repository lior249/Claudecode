'use strict';

// Correction par Gemini (API Google, clé GEMINI_API_KEY) : le prompt de validation de l'exercice, puis les fichiers de l'élève.
// Les vidéos passent par l'API des fichiers (envoi en une fois, puis attente du traitement) ; les images sont envoyées en ligne.
// Pour garder le coût bas : modèle Flash, vidéos analysées en résolution réduite.
const fs = require('fs');

const BASE = 'https://generativelanguage.googleapis.com';

function creerGemini({ cle, modele = 'gemini-2.5-flash', fetch: f = globalThis.fetch, attendre = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const k = () => `key=${encodeURIComponent(cle)}`;

  async function envoyerVideo(chemin, type) {
    const taille = fs.statSync(chemin).size;
    const debut = await f(`${BASE}/upload/v1beta/files?${k()}`, {
      method: 'POST',
      headers: { 'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start', 'X-Goog-Upload-Header-Content-Length': String(taille),
        'X-Goog-Upload-Header-Content-Type': type, 'Content-Type': 'application/json' },
      body: JSON.stringify({ file: { display_name: 'exercice' } }),
    });
    const adresse = debut.headers.get('x-goog-upload-url');
    if (!adresse) throw new Error(`envoi de la vidéo refusé (${debut.status})`);
    const fin = await f(adresse, { method: 'POST', headers: { 'Content-Length': String(taille), 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' },
      body: fs.readFileSync(chemin) });
    let fichier = ((await fin.json()) || {}).file;
    if (!fichier || !fichier.name) throw new Error('vidéo non reçue par Gemini');
    // Gemini prépare la vidéo avant de pouvoir la regarder (quelques secondes).
    for (let i = 0; i < 60 && fichier.state === 'PROCESSING'; i += 1) {
      await attendre(2000);
      fichier = await (await f(`${BASE}/v1beta/${fichier.name}?${k()}`)).json();
    }
    if (fichier.state && fichier.state !== 'ACTIVE') throw new Error(`vidéo illisible par Gemini (${fichier.state})`);
    return fichier;
  }

  // prompt : le prompt de validation ; fichiers : [{ chemin, type }]. Renvoie { texte } (la réponse du correcteur).
  async function corriger({ prompt, fichiers = [] }) {
    if (!cle) throw new Error('clé Gemini absente');
    const parts = [{ text: prompt }];
    const envoyes = [];
    for (const x of fichiers) {
      if (String(x.type).startsWith('video/')) {
        const fi = await envoyerVideo(x.chemin, x.type);
        envoyes.push(fi.name);
        parts.push({ file_data: { mime_type: x.type, file_uri: fi.uri } });
      } else {
        parts.push({ inline_data: { mime_type: x.type, data: fs.readFileSync(x.chemin).toString('base64') } });
      }
    }
    parts.push({ text: 'Voici les fichiers de l\'élève. Corrige maintenant, en respectant exactement le format de réponse demandé (NOTE : x/10).' });
    const r = await f(`${BASE}/v1beta/models/${encodeURIComponent(modele)}:generateContent?${k()}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { temperature: 0.2, mediaResolution: 'MEDIA_RESOLUTION_LOW' } }),
    });
    const j = await r.json().catch(() => ({}));
    // Les vidéos envoyées à Gemini sont supprimées tout de suite (elles y resteraient 48 h sinon).
    for (const n of envoyes) f(`${BASE}/v1beta/${n}?${k()}`, { method: 'DELETE' }).catch(() => {});
    if (!r.ok) throw new Error((j.error && j.error.message) || `Gemini a répondu ${r.status}`);
    const texte = (((j.candidates || [])[0] || {}).content || {}).parts ? j.candidates[0].content.parts.map((p) => p.text || '').join('').trim() : '';
    if (!texte) throw new Error('réponse vide de Gemini');
    return { texte };
  }

  return { actif: Boolean(cle), modele, corriger };
}

// La note dans la réponse : « NOTE : 7,5/10 » (ou /20, ramenée sur 10). null si absente.
function lireNote(texte) {
  const m = /NOTE\s*:\s*(\d+(?:[.,]\d+)?)\s*\/\s*(10|20)\b/i.exec(String(texte || ''));
  if (!m) return null;
  const n = Number(m[1].replace(',', '.')) * (m[2] === '20' ? 0.5 : 1);
  return Number.isFinite(n) ? Math.max(0, Math.min(10, Math.round(n * 10) / 10)) : null;
}

module.exports = { creerGemini, lireNote };
