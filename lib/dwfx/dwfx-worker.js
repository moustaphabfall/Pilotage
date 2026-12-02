/*DWFX-WORKER-BEGIN*/
/* Web Worker du lecteur DWFX. Le fichier est lu par morceaux sur l'appareil (File.slice) : l'archive de 68 Mo n'est jamais chargée en entier, rien n'est envoyé à un serveur.
   Messages reçus : {type:'lire', fichier:File, nom} ; émis : {type:'prog', pc, etape} | {type:'fin', modele, geo3d:null, ms} | {type:'erreur', code, message}. Annulation : terminate(). */
var BASE = (function () { try { return new URL('./', self.location.href).href; } catch (e) { return './'; } })();
var pret = false;
function charger() { if (pret) return; importScripts(BASE + '../ifc/ifc-geom.js', BASE + '../ifc/sha256.js', BASE + 'zip.js', BASE + 'dwfx-lecteur.js'); pret = true; }
self.onmessage = function (ev) {
  var d = ev.data || {}; if (d.type !== 'lire') return; var t0 = Date.now();
  function prog(pc, etape) { self.postMessage({ type: 'prog', pc: pc, etape: etape }); }
  prog(0, 'Chargement du lecteur');
  (async function () {
    charger(); var f = d.fichier, taille = f.size != null ? f.size : f.byteLength; if (!taille) throw { dwfx: true, code: 'vide', message: 'Ce fichier est vide.' };
    var frs = (typeof FileReaderSync !== 'undefined' && f.slice) ? new FileReaderSync() : null, u8 = frs ? null : new Uint8Array(f);
    var lire = async function (o, n) { return frs ? new Uint8Array(frs.readAsArrayBuffer(f.slice(o, Math.min(taille, o + n)))) : u8.subarray(o, Math.min(taille, o + n)); };
    var r = await DwfxLecteur.lire(lire, taille, { nomFichier: d.nom || '', progression: prog });
    prog(96, 'Calcul de l’empreinte du fichier'); var sha = Sha256(); for (var o = 0; o < taille; o += 4194304) sha.add(await lire(o, 4194304)); var M = r.modele; M.fichier.hash = sha.fin(); M.fichier.nom = d.nom || ''; M.fichier.taille = taille;
    self.postMessage({ type: 'fin', modele: M, geo3d: null, ms: Date.now() - t0 });
  })().catch(function (e) {
    var m = String((e && e.message) || e); var code = (e && e.code) || 'illisible'; var msg = (e && (e.dwfx || e.ifc)) ? e.message : (/memory|alloc|RangeError/i.test(m) ? 'Ce fichier est trop volumineux pour la mémoire de cet appareil. Essayez sur un ordinateur.' : 'Ce fichier DWFX est illisible ou incomplet. Exportez-le de nouveau en DWFX.');
    self.postMessage({ type: 'erreur', code: code, message: msg, detail: m });
  });
};
/*DWFX-WORKER-END*/
