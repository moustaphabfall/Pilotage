/*DESCENTE-SW-BEGIN*/
/* Mise en cache de l'outil Descente de charge pour le hors-ligne (importé par sw.js). Même cache que le reste de l'application. */
var DESCENTE_LIBS = ['./lib/descente/descente-calc.js', './lib/descente/descente-dessin.js', './lib/descente/descente-note.js', './lib/descente/descente-ui.js'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return Promise.all(DESCENTE_LIBS.map(function (u) { return c.add(u).catch(function () { }); })); }).catch(function () { })); });
/*DESCENTE-SW-END*/
