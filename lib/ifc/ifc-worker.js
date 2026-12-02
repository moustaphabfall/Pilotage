/*IFC-WORKER-BEGIN*/
/* Web Worker du lecteur IFC. Le fichier est lu par morceaux sur l'appareil ; rien n'est envoyé à un serveur.
   Messages reçus  : {type:'lire', fichier:File|ArrayBuffer, nom, options:{geometrie3D, max3dTris}}
   Messages émis   : {type:'prog', pc, etape} | {type:'fin', modele, geo3d, hash, ms} | {type:'erreur', code, message}
   L'annulation se fait en arrêtant le worker (terminate), ce qui libère toute la mémoire d'un coup. */
var BASE = (function () { try { return new URL('./', self.location.href).href; } catch (e) { return './'; } })();
var pret = null, api = null;
function charger() {
  if (pret) return pret;
  pret = new Promise(function (ok, ko) {
    try {
      importScripts(BASE + 'web-ifc-api-iife.js', BASE + 'ifc-geom.js', BASE + 'ifc-lecteur.js', BASE + 'sha256.js');
      api = new WebIFC.IfcAPI(); api.SetWasmPath(BASE, true);
      api.Init().then(function () { ok(); }, function (e) { ko(e); });
    } catch (e) { ko(e); }
  });
  return pret;
}
function tete(txt) { return /ISO-10303-21/.test(txt); }
function messageErreur(e) {
  var m = String((e && e.message) || e || '');
  if (e && e.ifc) return { code: e.code, message: e.message };
  if (/memory|alloc|out of bounds|RangeError|Aborted|OOM/i.test(m) || (e && e.name === 'RangeError')) return { code: 'memoire', message: 'Ce fichier est trop volumineux pour la mémoire de cet appareil. Essayez sur un ordinateur, ou exportez un IFC plus léger (un bâtiment ou quelques niveaux à la fois).' };
  return { code: 'illisible', message: 'Ce fichier IFC est illisible ou incomplet. Exportez-le de nouveau depuis votre logiciel (format IFC2x3, IFC4 ou IFC4x3) puis réessayez.' };
}
self.onmessage = function (ev) {
  var d = ev.data || {};
  if (d.type !== 'lire') return;
  var t0 = Date.now(), modelId = null;
  function prog(pc, etape) { self.postMessage({ type: 'prog', pc: pc, etape: etape }); }
  prog(0, 'Chargement du lecteur');
  charger().then(function () {
    var f = d.fichier, taille = f.size != null ? f.size : f.byteLength, sha = Sha256(), enTete = '', tail = '';
    var lireMorceau;
    if (typeof FileReaderSync !== 'undefined' && f.slice && !(f instanceof ArrayBuffer)) { var frs = new FileReaderSync(); lireMorceau = function (o, n) { return new Uint8Array(frs.readAsArrayBuffer(f.slice(o, Math.min(taille, o + n)))); }; }
    else { var u8 = f instanceof Uint8Array ? f : new Uint8Array(f); lireMorceau = function (o, n) { return u8.subarray(o, Math.min(taille, o + n)); }; }
    if (!taille) throw { ifc: true, code: 'vide', message: 'Ce fichier est vide.' };
    /* en-tête et fin du fichier : un IFC (STEP) commence par ISO-10303-21 et finit par END-ISO-10303-21 */
    var h0 = lireMorceau(0, 4096); enTete = ''; for (var i = 0; i < h0.length; i++) enTete += String.fromCharCode(h0[i]);
    if (!tete(enTete)) throw { ifc: true, code: 'pas_ifc', message: 'Ce fichier n’est pas un IFC lisible (format STEP). Les formats IFC compressé (ifcZIP) ou XML (ifcXML) ne sont pas pris en charge : exportez en IFC classique (.ifc).' };
    var t0b = lireMorceau(Math.max(0, taille - 4096), 4096); for (i = 0; i < t0b.length; i++) tail += String.fromCharCode(t0b[i]);
    var tronque = !/END-ISO-10303-21/.test(tail);
    /* empreinte (lecture séquentielle par morceaux de 4 Mo) */
    prog(1, 'Calcul de l’empreinte du fichier');
    for (var o = 0; o < taille; o += 4194304) sha.add(lireMorceau(o, 4194304));
    var hash = sha.fin();
    prog(2, 'Ouverture du fichier');
    var cb = function (offset, size) { return lireMorceau(offset, size); };
    modelId = api.OpenModelFromCallback(cb, { COORDINATE_TO_ORIGIN: false });
    if (modelId == null || modelId < 0) throw { ifc: true, code: 'illisible', message: 'Ce fichier IFC est illisible ou incomplet.' };
    var r = IfcLecteur.lire(WebIFC, api, modelId, { nomFichier: d.nom || '', taille: taille, geometrie3D: (d.options && d.options.geometrie3D) || 'complete', max3dTris: d.options && d.options.max3dTris, progression: prog });
    var M = r.modele; M.fichier.hash = hash; M.fichier.tronque = !!tronque; M.fichier.nom = d.nom || ''; M.fichier.taille = taille;
    if (tronque) M.avertissements.unshift('Le fichier semble incomplet (la fin du fichier manque) : seules les données présentes sont lues.');
    try { api.CloseModel(modelId); modelId = null; } catch (e) { }
    var tr = []; if (r.geo3d) { tr.push(r.geo3d.pos.buffer, r.geo3d.idx.buffer); }
    self.postMessage({ type: 'fin', modele: M, geo3d: r.geo3d, ms: Date.now() - t0 }, tr);
  }).catch(function (e) {
    try { if (modelId != null) api.CloseModel(modelId); } catch (x) { }
    var m = messageErreur(e); self.postMessage({ type: 'erreur', code: m.code, message: m.message, detail: String((e && e.message) || e) });
  });
};
/*IFC-WORKER-END*/
