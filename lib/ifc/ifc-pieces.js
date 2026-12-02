/*IFC-PIECES-BEGIN*/
/* Pièces déduites des murs (quand le fichier n'a pas d'IfcSpace, ou des espaces incomplets) : l'emprise des murs d'un niveau est dessinée dans une grille,
   les zones libres fermées par les murs deviennent des pièces. Le découpage en zones, la fermeture des portes (passages entre 0,55 m et 1,15 m) et le contour
   viennent de lib/planvec.js (extraction de pièces de l'application) : rien n'est réécrit ici. Les pièces rendues sont « à valider » (origine « ifc-deduit », confiance < 1). */
(function (root) {
  'use strict';
  var req = (typeof require === 'function' && typeof module !== 'undefined');
  var Geom = req ? require('./ifc-geom.js') : root.IfcGeom;
  function PV() { return req ? require('../planvec.js') : root.PlanVec; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function cyrb(str) { var h1 = 0xdeadbeef, h2 = 0x41c6ce57, i, ch; for (i = 0; i < str.length; i++) { ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); }
  /* remplit un polygone (règle pair-impair) dans la grille */
  function remplir(mask, w, h, poly) {
    var ys = poly.map(function (p) { return p[1]; }), y0 = Math.max(0, Math.floor(Math.min.apply(null, ys))), y1 = Math.min(h - 1, Math.ceil(Math.max.apply(null, ys))), y, i, n = poly.length;
    for (y = y0; y <= y1; y++) {
      var yc = y + 0.5, xs = []; for (i = 0; i < n; i++) { var a = poly[i], b = poly[(i + 1) % n]; if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + (yc - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); }
      xs.sort(function (p, q) { return p - q; }); for (i = 0; i + 1 < xs.length; i += 2) { var xa = Math.max(0, Math.ceil(xs[i] - 0.5)), xb = Math.min(w - 1, Math.floor(xs[i + 1] - 0.5)); for (var x = xa; x <= xb; x++) mask[y * w + x] = 1; }
    }
  }
  /* murs (et poteaux) d'un niveau : liste de contours en mètres */
  function obstacles(M, niv) {
    var L = []; (M.elements || []).forEach(function (e) { if (e.niveauId !== niv.id || !e.contour) return; if (e.cat === 'mur' || e.cat === 'poteau') L.push(e.contour); });
    return L;
  }
  /* pièces d'un niveau : [{poly, surface, confiance, ...}] ; opts : {pas_m, ferme_porte_max_m, surfaceMin_m2} */
  function pieceDuNiveau(M, niv, opts) {
    opts = opts || {}; var murs = obstacles(M, niv); if (murs.length < 3) return { pieces: [], raison: 'moins de trois murs sur ce niveau' };
    var pts = []; murs.forEach(function (c) { c.forEach(function (p) { pts.push(p); }); }); var b = Geom.boite(pts), marge = 1, W = b[2] - b[0] + 2 * marge, Hh = b[3] - b[1] + 2 * marge;
    var pas = opts.pas_m || Math.max(0.04, Math.max(W, Hh) / 2400), w = Math.ceil(W / pas), h = Math.ceil(Hh / pas), mask = new Uint8Array(w * h);
    var toPx = function (p) { return [(p[0] - b[0] + marge) / pas, (b[3] + marge - p[1]) / pas]; };
    murs.forEach(function (c) { remplir(mask, w, h, c.map(toPx)); });
    var Pv = PV(); if (!Pv || !Pv._t || !Pv._t.piecesDepuisMasque) return { pieces: [], raison: 'extraction de pièces indisponible' };
    function epaissir(m, k) { if (!k) return m; var o = new Uint8Array(m); for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (m[y * w + x]) { for (var dy = -k; dy <= k; dy++) { var yy = y + dy; if (yy < 0 || yy >= h) continue; for (var dx = -k; dx <= k; dx++) { var xx = x + dx; if (xx >= 0 && xx < w) o[yy * w + xx] = 1; } } } return o; }
    /* 1re passe sur les murs tels quels ; si rien n'est fermé (murs avec fentes), 2e passe avec des murs épaissis de 12 cm (les pièces sont alors un peu plus petites : confiance réduite) */
    var out = [], essai, fente = 0;
    for (essai = 0; essai < 2 && !out.length; essai++) {
      fente = essai ? Math.max(1, Math.round(0.12 / pas)) : 0;
      var rr = Pv._t.piecesDepuisMasque(epaissir(mask, fente), w, h, pas, { surfaceMin: opts.surfaceMin_m2 || 2, coupures: opts.ferme_porte_max_m || 1.15 });
      rr.regions.forEach(function (rg) {
        var poly = rg.contour.map(function (q) { return [r3(b[0] - marge + q[0] * pas), r3(b[3] + marge - q[1] * pas)]; }); poly = Geom.simplifier(poly, pas * 0.9); if (poly.length < 3) return; if (Geom.aire(poly) < 0) poly.reverse();
        var A = Math.abs(Geom.aire(poly)), bb = Geom.boite(poly), ratio = A / Math.max(1e-6, (bb[2] - bb[0]) * (bb[3] - bb[1])), c = 0.7;
        if (A > 250) c -= 0.25; if (ratio < 0.5) c -= 0.15; if (poly.length > 24) c -= 0.1; if (A < 4) c -= 0.1; if (fente) c -= 0.15;
        out.push({ poly: poly, surface: r3(A), confiance: Math.max(0.2, Math.round(c * 100) / 100), nbSommets: poly.length, murs_epaissis: !!fente });
      });
    }
    out.sort(function (p, q) { var a = Geom.centroide(p.poly), c2 = Geom.centroide(q.poly); return (c2[1] > a[1] + 0.5 ? 1 : a[1] > c2[1] + 0.5 ? -1 : a[0] - c2[0]); });
    return { pieces: out, pas_m: pas, taille: [w, h] };
  }
  /* ajoute les pièces déduites au modèle (jamais d'écrasement des vraies pièces) ; remplace les pièces déduites précédentes. niveaux : liste d'identifiants ou null = tous */
  function deduire(M, opts) {
    opts = opts || {}; var ajout = 0, ms = Date.now(), details = [];
    M.espaces = (M.espaces || []).filter(function (s) { return s.source !== 'deduit-murs'; });
    (M.niveaux || []).forEach(function (n) {
      if (opts.niveaux && opts.niveaux.indexOf(n.id) < 0) return;
      var vraies = M.espaces.filter(function (s) { return s.niveauId === n.id && s.poly; }).length; if (vraies && !opts.forcer) { details.push({ niveau: n.nom, sauteLeNiveau: 'a déjà ' + vraies + ' pièce(s) du fichier' }); return; }
      var r = pieceDuNiveau(M, n, opts); details.push({ niveau: n.nom, pieces: r.pieces.length, raison: r.raison });
      r.pieces.forEach(function (p, i) {
        var c = Geom.centroide(p.poly), g = 'deduit:' + cyrb((n.guid || n.nom) + '|' + Math.round(c[0] * 2) + '|' + Math.round(c[1] * 2));
        var s = { id: 900000 + M.espaces.length + 1, guid: g, nom: 'Pièce ' + (i + 1) + ' (déduite)', nomLong: '', classe: 'IfcSpace', source: 'deduit-murs', niveauId: n.id, parentEspaceId: null, pred: '', poly: p.poly, zmin: n.zMonde != null ? n.zMonde : n.cote, hauteur: n.hauteur || null, aireGeo: p.surface, surface: p.surface, surfaceSource: 'déduite des murs', confiance: p.confiance, origineVec: 'ifc-deduit', defs: [], nom_deduit: true };
        M.espaces.push(s); n.espaces.push(s.id); ajout++;
        n.vec.pieces.push({ pts: p.poly, surface: p.surface, etiquette: s.nom, origine: 'ifc-deduit', confiance: p.confiance, guid: g });
      });
    });
    M.propositions = (M.propositions || []).filter(function (p) { return p.type !== 'pieces_deduites_murs' || ajout === 0 ? p.type !== 'pieces_deduites_murs' : false; });
    M.stats.espaces = M.espaces.length; M.stats.piecesDeduites = ajout; M.piecesDeduites = { ajout: ajout, ms: Date.now() - ms, details: details };
    return M.piecesDeduites;
  }
  var API = { deduire: deduire, pieceDuNiveau: pieceDuNiveau };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.IfcPieces = API;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
/*IFC-PIECES-END*/
