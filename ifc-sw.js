/*IFC-SW-BEGIN*/
/* Mise en cache du lecteur IFC pour le hors-ligne (importé par sw.js). Même cache que le reste de l'application. */
var IFC_LIBS = ['./lib/ifc/ifc-geom.js', './lib/ifc/ifc-lecteur.js', './lib/ifc/ifc-nomenclature.js', './lib/ifc/ifc-import.js', './lib/ifc/ifc-ui.js', './lib/ifc/ifc-pieces.js', './lib/planvec.js', './lib/ifc/ifc-worker.js', './lib/ifc/web-ifc-api-iife.js', './lib/ifc/web-ifc.wasm', './lib/ifc/three.module.min.js', './lib/ifc/sha256.js', './lib/dwfx/zip.js', './lib/dwfx/dwfx-lecteur.js', './lib/dwfx/dwfx-worker.js', './lib/gros-fichiers.js'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return Promise.all(IFC_LIBS.map(function (u) { return c.add(u).catch(function () { }); })); }).catch(function () { })); });
/*IFC-SW-END*/
