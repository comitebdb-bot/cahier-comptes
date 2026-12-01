/**
 * Cahier des comptes – ajout au script Google du comité (pièces jointes + lecture des tickets)
 * ----------------------------------------------------------------------------------------
 * À AJOUTER au script existant (celui des mails et de HelloAsso), sans rien supprimer :
 *
 *  1. Dans le fichier existant, renommez la fonction   doPost   en   doPostAvant
 *     (seulement son nom, sur la ligne « function doPost(e) { »).
 *  2. Créez un nouveau fichier de script (+ → Script), nommez-le « Pieces », collez tout ce fichier.
 *  3. Services (+ à gauche) → « Drive API » → Ajouter   (sert à lire le texte des tickets).
 *  4. Sélectionnez la fonction  autoriserPieces  puis ▶ Exécuter, et acceptez les autorisations.
 *  5. Déployer → Gérer les déploiements → crayon → Version : « Nouvelle version » → Déployer.
 *     (Ne pas faire « Nouveau déploiement » : l'adresse changerait.)
 *
 * Lecture des photos par Gemini (version 19.3, gratuit) :
 *  a. https://aistudio.google.com/apikey avec le compte Google du comité → « Create API key » → copiez la clé.
 *  b. Paramètres du projet (roue dentée à gauche) → Propriétés du script → Ajouter :
 *        propriété  GEMINI_KEY    valeur  la clé copiée
 *  c. Sélectionnez la fonction  testerGemini  puis ▶ Exécuter : le journal doit afficher « Gemini OK ».
 *  d. Redéployez en « Nouvelle version » (étape 5).
 *  Facultatif : propriété GEMINI_MODELE pour changer de modèle (par défaut gemini-2.5-flash puis gemini-2.5-flash-lite).
 */

// Clé partagée avec l'application (Réglages → HelloAsso → « Clé de l'application »).
// Reprend APP_KEY du script existant (constante ou propriété du script).
function cleAppli_() {
  try { if (typeof APP_KEY !== 'undefined' && APP_KEY) return String(APP_KEY); } catch (e) {}
  return PropertiesService.getScriptProperties().getProperty('APP_KEY') || '';
}

function doPost(e) {
  var p = {};
  try { p = JSON.parse(e && e.postData ? e.postData.contents : '{}'); }
  catch (err) { return json_({ error: 'requête illisible' }); }

  // nouvelles actions : envoi d'une pièce et lecture d'un ticket
  if (p.action === 'upload' || p.action === 'ocr' || p.action === 'ia') {
    if (!p.key || p.key !== cleAppli_()) return json_({ error: 'Clé refusée : vérifiez la clé dans Réglages → HelloAsso.' });
    try {
      if (p.action === 'upload') return json_(envoyerPiece_(p));
      if (p.action === 'ia') return json_({ ia: lireIA_(blob_(p)) });
      return json_(lireTicket_(p));
    }
    catch (err) { return json_({ error: String(err && err.message || err) }); }
  }
  // action inconnue de l'ancien script : on répond proprement au lieu d'envoyer un mail « undefined »
  var connues = ['forms', 'items', 'fichier'];
  if (p.action && connues.indexOf(p.action) < 0) return json_({ error: 'action inconnue : ' + p.action });
  if (!p.action && !p.sujet) return json_({ error: 'requête illisible' });

  return doPostAvant(e); // mails de notification, HelloAsso, listes Excel : comme avant
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Dossier de destination : identifiant connu, sinon chemin de noms créé au besoin
function dossier_(p) {
  if (p.dossier) return DriveApp.getFolderById(p.dossier);
  var f = p.racine ? DriveApp.getFolderById(p.racine) : DriveApp.getRootFolder();
  (p.chemin || []).forEach(function (nom) {
    nom = String(nom || '').trim(); if (!nom) return;
    var it = f.getFoldersByName(nom);
    f = it.hasNext() ? it.next() : f.createFolder(nom);
  });
  return f;
}

function envoyerPiece_(p) {
  if (!p.data) throw new Error('Fichier vide.');
  var blob = Utilities.newBlob(Utilities.base64Decode(p.data), p.mime || 'application/octet-stream', p.nom || 'piece');
  var file = dossier_(p).createFile(blob);
  return { id: file.getId(), nom: file.getName(), mime: file.getMimeType(), url: file.getUrl() };
}

function blob_(p) {
  if (!p.data) throw new Error('Fichier vide.');
  return Utilities.newBlob(Utilities.base64Decode(p.data), p.mime || 'image/jpeg', p.nom || 'ticket');
}

function lireTicket_(p) {
  var blob = blob_(p);
  var texte = '';
  // conversion temporaire en Google Doc avec reconnaissance de texte (service avancé Drive API)
  var doc = Drive.Files.create({ name: 'OCR temporaire – ' + (p.nom || 'ticket'), mimeType: 'application/vnd.google-apps.document' }, blob, { ocrLanguage: 'fr' });
  try { texte = DocumentApp.openById(doc.id).getBody().getText(); }
  finally { try { DriveApp.getFileById(doc.id).setTrashed(true); } catch (e) {} }
  var out = { texte: texte, iaDispo: !!cleGemini_() };
  if (p.ia && out.iaDispo) {
    try { out.ia = lireIA_(blob); } catch (err) { out.iaErreur = String(err && err.message || err); }
  } else if (p.ia) out.iaErreur = 'clé Gemini absente du script (propriété GEMINI_KEY).';
  if (p.garder) out.fichier = envoyerPiece_(p); // le ticket est aussi rangé dans le Drive
  return out;
}

/* ---------- Lecture par Gemini (offre gratuite de Google AI Studio) ---------- */
function cleGemini_() {
  try { if (typeof GEMINI_KEY !== 'undefined' && GEMINI_KEY) return String(GEMINI_KEY); } catch (e) {}
  return PropertiesService.getScriptProperties().getProperty('GEMINI_KEY') || '';
}

var CONSIGNE_IA_ = [
  'Tu lis un ticket de caisse ou une facture fournisseur français (photo ou PDF) pour la comptabilité d\'une association.',
  'Renvoie uniquement les informations visibles, sans rien inventer. Champ illisible : chaîne vide ou 0.',
  'fournisseur : nom commercial du magasin ou de l\'entreprise qui vend (pas le client).',
  'date : date d\'achat ou de facture au format AAAA-MM-JJ.',
  'numero : numéro de facture s\'il y en a un.',
  'total_ttc : montant total TTC réellement payé ou à payer, en euros.',
  'paiement : CB, Especes, Cheque, Virement, Prelevement ou Inconnu.',
  'lignes : une entrée par article acheté, dans l\'ordre du document.',
  ' - libelle : texte de l\'article tel qu\'imprimé, avec la contenance (ex. « COCA COLA PET 6X1,75L »).',
  ' - ean : code-barres de l\'article s\'il est imprimé (8 à 14 chiffres), sinon vide.',
  ' - quantite : nombre d\'unités achetées (ou poids en kg pour un article au poids).',
  ' - total_ttc : montant TTC de la ligne, remises de la ligne déduites. Si le document est en HT, convertis avec le taux de TVA de la ligne.',
  ' - prix_unitaire_ttc : total_ttc / quantite.',
  'N\'ajoute pas de lignes pour les sous-totaux, la TVA, le total, le paiement, les points fidélité ou le rendu monnaie.',
  'Une remise affichée sous un article est déduite de cet article, pas mise en ligne à part.'
].join('\n');

var SCHEMA_IA_ = {
  type: 'OBJECT',
  properties: {
    fournisseur: { type: 'STRING' }, date: { type: 'STRING' }, numero: { type: 'STRING' },
    total_ttc: { type: 'NUMBER' },
    paiement: { type: 'STRING', enum: ['CB', 'Especes', 'Cheque', 'Virement', 'Prelevement', 'Inconnu'] },
    lignes: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      libelle: { type: 'STRING' }, ean: { type: 'STRING' }, quantite: { type: 'NUMBER' },
      prix_unitaire_ttc: { type: 'NUMBER' }, total_ttc: { type: 'NUMBER' }
    }, required: ['libelle', 'quantite', 'total_ttc'] } }
  },
  required: ['total_ttc', 'lignes']
};

function lireIA_(blob) {
  var cle = cleGemini_();
  if (!cle) throw new Error('clé Gemini absente du script (propriété GEMINI_KEY).');
  var modeles = (PropertiesService.getScriptProperties().getProperty('GEMINI_MODELE') || 'gemini-2.5-flash,gemini-2.5-flash-lite').split(',');
  var corps = JSON.stringify({
    contents: [{ parts: [
      { inline_data: { mime_type: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) } },
      { text: CONSIGNE_IA_ }
    ] }],
    generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: SCHEMA_IA_ }
  });
  var dernier = '';
  for (var i = 0; i < modeles.length; i++) {
    var modele = modeles[i].trim(); if (!modele) continue;
    var rep = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modele + ':generateContent',
      { method: 'post', contentType: 'application/json', payload: corps, muteHttpExceptions: true, headers: { 'x-goog-api-key': cle } });
    var code = rep.getResponseCode(), txt = rep.getContentText();
    if (code === 200) {
      var j = JSON.parse(txt), c = j.candidates && j.candidates[0], parts = c && c.content && c.content.parts || [];
      var t = parts.map(function (x) { return x.text || ''; }).join('');
      if (!t) { dernier = 'réponse vide (' + (c && c.finishReason || '?') + ')'; continue; }
      var o = JSON.parse(t); o.modele = modele; return o;
    }
    var msg = ''; try { msg = JSON.parse(txt).error.message; } catch (e) { msg = txt.slice(0, 200); }
    dernier = code + ' ' + msg;
    if (code === 400 || code === 401 || code === 403) break; // clé refusée : inutile d'essayer un autre modèle
  }
  throw new Error('Gemini : ' + dernier);
}

// À exécuter une fois depuis l'éditeur après avoir ajouté GEMINI_KEY
function testerGemini() {
  var cle = cleGemini_();
  if (!cle) { Logger.log('Propriété GEMINI_KEY absente : Paramètres du projet → Propriétés du script.'); return; }
  var rep = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    { method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { 'x-goog-api-key': cle },
      payload: JSON.stringify({ contents: [{ parts: [{ text: 'Réponds seulement : OK' }] }] }) });
  Logger.log(rep.getResponseCode() === 200 ? 'Gemini OK : la lecture des photos fonctionnera.' : 'Erreur ' + rep.getResponseCode() + ' : ' + rep.getContentText().slice(0, 300));
}

// À exécuter une fois depuis l'éditeur pour accorder les autorisations Drive et Docs
function autoriserPieces() {
  var f = DriveApp.getRootFolder();
  DocumentApp.create('test autorisation – à supprimer').getId();
  Logger.log('Autorisations OK. Clé de l\'application trouvée : ' + (cleAppli_() ? 'oui' : 'NON, renseignez APP_KEY') + '. Dossier racine : ' + f.getName());
  var it = DriveApp.getFilesByName('test autorisation – à supprimer');
  while (it.hasNext()) it.next().setTrashed(true);
}
