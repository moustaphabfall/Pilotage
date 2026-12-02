/*DESCENTE-CALC-BEGIN*/
/* Descente de charge : lecture de la structure (maquette importée ou plan traité) et calcul déterministe.
   Aucune page, aucun réseau, aucune IA : le calcul est purement géométrique et arithmétique (mètres, kN ; 1 t = 10 kN).
   Entrée : une « structure » {niveaux:[{id,nom,cote,hauteur}], elements:[{id,niv,type,...}]} (voir lireMaquette / lireDocument).
   Sortie : zones d'influence par niveau (dalle sur poutres ou voiles, puis poutres sur poteaux), arbre de descente par poteau ou voile, avertissements.
   Toutes les règles incertaines sont des paramètres (PARAMS) avec valeur par défaut visible. */
(function (root) {
  'use strict';
  var EPS = 1e-9;
  function arr(a) { return Array.isArray(a) ? a : []; }
  function r2(v) { return Math.round(v * 100) / 100; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function num(v, d) { var n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : d; }
  function fr(v, d) { if (v == null || !isFinite(v)) return '—'; var s = (Math.round(v * Math.pow(10, d == null ? 2 : d)) / Math.pow(10, d == null ? 2 : d)).toFixed(d == null ? 2 : d); return s.replace('.', ','); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function lbl(pre, nom) { return new RegExp('^' + pre, 'i').test(String(nom)) ? String(nom) : pre + ' ' + nom; }
  function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }

  /* ================= paramètres (valeur par défaut visible, bornes, aide d'une ligne) ================= */
  var PARAMS = [
    { k: 'rhoBeton', lbl: 'Poids volumique du béton armé', def: 25, min: 20, max: 28, step: 0.5, unit: 'kN/m³', aide: 'Poids propre des dalles, poutres, poteaux et voiles = dimensions × cette valeur.', grp: 'Poids propres' },
    { k: 'rhoMacon', lbl: 'Poids volumique des murs non porteurs', def: 14, min: 5, max: 22, step: 0.5, unit: 'kN/m³', aide: 'Cloisons et murs non porteurs posés sur une poutre : longueur × hauteur × épaisseur × cette valeur.', grp: 'Poids propres' },
    { k: 'gammaG', lbl: 'Coefficient des charges permanentes (ELU)', def: 1.35, min: 1, max: 1.5, step: 0.05, unit: '', aide: 'ELU = coefficient × G + coefficient × Q.', grp: 'Combinaisons' },
    { k: 'gammaQ', lbl: 'Coefficient des charges d’exploitation (ELU)', def: 1.5, min: 1, max: 1.6, step: 0.05, unit: '', aide: 'ELS = G + Q (coefficients égaux à 1).', grp: 'Combinaisons' },
    { k: 'seuilUnSens', lbl: 'Rapport grande/petite portée d’une dalle portant dans un seul sens', def: 2, min: 1.2, max: 5, step: 0.1, unit: '', aide: 'À partir de ce rapport, la dalle porte dans le sens de la petite portée (lignes à mi-portée). En dessous : deux sens (lignes à 45°).', grp: 'Zones d’influence' },
    { k: 'tolAppui', lbl: 'Distance maximale entre une poutre ou un voile et le bord de la dalle', def: 0.4, min: 0.05, max: 1, step: 0.05, unit: 'm', aide: 'Une poutre, un voile ou un poteau plus loin que cette distance n’est pas considéré comme un appui de la dalle.', grp: 'Zones d’influence' },
    { k: 'tolAlign', lbl: 'Écart maximal pour aligner deux poteaux ou voiles de deux niveaux', def: 0.3, min: 0.05, max: 1, step: 0.05, unit: 'm', aide: 'Un poteau est repris par le poteau du niveau inférieur situé à moins de cette distance.', grp: 'Zones d’influence' },
    { k: 'continuite', lbl: 'Majoration de continuité des poutres', def: 1, min: 0, max: 1, step: 1, unit: '0 = non, 1 = oui', aide: 'Majore la réaction des appuis intermédiaires d’une poutre continue (valeurs ci-dessous). Non redistribuée : sens de la sécurité.', grp: 'Continuité' },
    { k: 'kInter2', lbl: 'Majoration de l’appui central d’une poutre à deux travées', def: 1.15, min: 1, max: 1.3, step: 0.01, unit: '', aide: 'Réaction de l’appui central × cette valeur (poutre à deux travées).', grp: 'Continuité' },
    { k: 'kInterN', lbl: 'Majoration des premiers appuis intermédiaires (plus de deux travées)', def: 1.1, min: 1, max: 1.3, step: 0.01, unit: '', aide: 'Réaction des appuis voisins de la rive × cette valeur ; les autres appuis ne sont pas majorés.', grp: 'Continuité' },
    { k: 'psi0', lbl: 'Coefficient ψ0 de la dégressivité (vide = selon l’usage)', def: null, min: 0.3, max: 1, step: 0.05, unit: '', aide: 'Réduction des charges d’exploitation cumulées : α = (2 + (n − 2) × ψ0) / n pour n > 2 niveaux chargés.', grp: 'Dégressivité' },
    { k: 'seuilBael', lbl: 'Niveau à partir duquel la dégressivité s’applique (méthode simple)', def: 5, min: 2, max: 10, step: 1, unit: '', aide: 'Méthode simple : coefficient (3 + n) / (2n) à partir de ce niveau.', grp: 'Dégressivité' },
    { k: 'toitureHors', lbl: 'Charge de la toiture hors dégressivité', def: 1, min: 0, max: 1, step: 1, unit: '0 = non, 1 = oui', aide: 'La charge de la toiture n’est pas réduite et ne compte pas dans le nombre de niveaux.', grp: 'Dégressivité' },
    { k: 'hPoteauDef', lbl: 'Section de poteau supposée quand elle est inconnue', def: 0.3, min: 0.15, max: 1.2, step: 0.05, unit: 'm', aide: 'Côté du poteau carré utilisé si la maquette ne donne pas la section.', grp: 'Valeurs supposées' },
    { k: 'ePlancherDef', lbl: 'Épaisseur de dalle supposée quand elle est inconnue', def: 0.2, min: 0.1, max: 0.6, step: 0.01, unit: 'm', aide: 'Épaisseur utilisée si la maquette ou le plan ne la donne pas.', grp: 'Valeurs supposées' },
    { k: 'bPoutreDef', lbl: 'Largeur de poutre supposée quand elle est inconnue', def: 0.25, min: 0.1, max: 1, step: 0.05, unit: 'm', aide: 'Largeur utilisée si la maquette ne la donne pas.', grp: 'Valeurs supposées' },
    { k: 'hPoutreDef', lbl: 'Hauteur de poutre supposée quand elle est inconnue', def: 0.5, min: 0.2, max: 1.5, step: 0.05, unit: 'm', aide: 'Hauteur utilisée si la maquette ne la donne pas.', grp: 'Valeurs supposées' }
  ];
  var CHOIX = {
    conventionPlancher: { def: 'auto', opts: [['auto', 'Selon la position de la dalle dans le niveau'], ['pied', 'Dalle au pied du niveau (elle repose sur les poteaux du niveau en dessous)'], ['haut', 'Dalle en haut du niveau (elle repose sur les poteaux du même niveau)']], aide: 'Dit sur quels poteaux repose le plancher d’un niveau.' },
    conventionDefaut: { def: 'pied', opts: [['pied', 'Au pied du niveau'], ['haut', 'En haut du niveau']], aide: 'Utilisé quand la position de la dalle dans le niveau est inconnue.' },
    degMode: { def: 'en1991', opts: [['aucune', 'Aucune dégressivité'], ['en1991', 'Réduction selon le nombre de niveaux (ψ0)'], ['bael', 'Méthode simple (3 + n) / (2n)'], ['saisie', 'Coefficients saisis niveau par niveau']], aide: 'Règle de réduction des charges d’exploitation cumulées.' }
  };
  function paramsDef() { var o = {}; PARAMS.forEach(function (p) { o[p.k] = p.def; }); Object.keys(CHOIX).forEach(function (k) { o[k] = CHOIX[k].def; }); o.alphaSaisi = {}; return o; }
  function paramsFusion(sur) { var o = paramsDef(); sur = sur || {}; PARAMS.forEach(function (p) { var v = sur[p.k]; if (v === null || v === undefined || v === '') return; v = num(v, null); if (v == null) return; if (v < p.min - 1e-12 || v > p.max + 1e-12) return; o[p.k] = v; }); Object.keys(CHOIX).forEach(function (k) { var v = sur[k]; if (v != null && CHOIX[k].opts.some(function (x) { return x[0] === v; })) o[k] = v; }); if (sur.alphaSaisi && typeof sur.alphaSaisi === 'object') o.alphaSaisi = sur.alphaSaisi; return o; }
  function paramsSaisis(sur) { var d = paramsDef(), f = paramsFusion(sur), l = []; PARAMS.forEach(function (p) { if (f[p.k] !== d[p.k]) l.push(p.k); }); Object.keys(CHOIX).forEach(function (k) { if (f[k] !== d[k]) l.push(k); }); return l; }

  /* usages : charges proposées par défaut (table modifiable) ; finitions (revêtement, chape), cloisons légères, exploitation, ψ0 */
  var USAGES = [
    { id: 'habitation', nom: 'Logement', gFin: 1.5, gCloison: 1, q: 1.5, psi0: 0.7, mots: 'chambre salon sejour séjour cuisine logement habitation appartement studio salle de bain sdb wc toilette dressing entree entrée couloir dégagement degagement buanderie cellier' },
    { id: 'bureaux', nom: 'Bureaux', gFin: 1.5, gCloison: 1, q: 2.5, psi0: 0.7, mots: 'bureau bureaux open space réunion reunion accueil direction salle de reunion archives' },
    { id: 'commerce', nom: 'Commerce', gFin: 1.5, gCloison: 0.5, q: 5, psi0: 0.7, mots: 'commerce boutique magasin vente restaurant salle de restaurant hall exposition' },
    { id: 'rassemblement', nom: 'Salle de réunion, enseignement', gFin: 1.5, gCloison: 0.5, q: 4, psi0: 0.7, mots: 'classe amphi amphithéâtre amphitheatre enseignement salle polyvalente salle de classe cantine' },
    { id: 'circulation', nom: 'Circulation, escalier', gFin: 1.5, gCloison: 0, q: 2.5, psi0: 0.7, mots: 'circulation escalier palier hall coursive passage' },
    { id: 'balcon', nom: 'Balcon', gFin: 1.5, gCloison: 0, q: 3.5, psi0: 0.7, mots: 'balcon loggia terrasse accessible' },
    { id: 'parking', nom: 'Parking', gFin: 0.5, gCloison: 0, q: 2.5, psi0: 0.7, mots: 'parking garage stationnement' },
    { id: 'stockage', nom: 'Stockage', gFin: 1, gCloison: 0, q: 7.5, psi0: 1, mots: 'stockage stock entrepôt entrepot archive local technique reserve réserve' },
    { id: 'toiture', nom: 'Toiture-terrasse inaccessible', gFin: 1.5, gCloison: 0, q: 1, neige: 0.5, psi0: 0.7, toit: true, mots: 'toiture toit couverture terrasse inaccessible' }
  ];
  function usagesTable(over) { var o = {}; USAGES.forEach(function (u) { o[u.id] = Object.assign({}, u); }); if (over) Object.keys(over).forEach(function (id) { if (!o[id]) { o[id] = Object.assign({ id: id, nom: id, gFin: 0, gCloison: 0, q: 0, psi0: 0.7 }, over[id]); return; } var s = over[id]; ['gFin', 'gCloison', 'q', 'psi0', 'neige'].forEach(function (k) { if (s && s[k] != null && s[k] !== '' && isFinite(+s[k])) o[id][k] = +s[k]; }); }); return o; }
  function usageDe(id, T) { return T[id] || T.habitation; }
  function qEff(u) { return u.toit ? Math.max(num(u.q, 0), num(u.neige, 0)) : num(u.q, 0); }
  function devinerUsage(nom) {
    var s = String(nom || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''), best = null, bl = 0;
    USAGES.forEach(function (u) { u.mots.normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\s+/).forEach(function (m) { if (m.length >= 4 && s.indexOf(m) >= 0 && m.length > bl) { bl = m.length; best = u.id; } }); });
    return best;
  }

  /* ================= géométrie plane ================= */
  function airePoly(p) { var a = 0, i, j; for (i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; }
  function antihoraire(p) { return airePoly(p) < 0 ? p.slice().reverse() : p.slice(); }
  function nettoyer(p) { var o = [], i; for (i = 0; i < p.length; i++) { var q = p[i], pr = o[o.length - 1]; if (!pr || Math.abs(pr[0] - q[0]) > 1e-7 || Math.abs(pr[1] - q[1]) > 1e-7) o.push(q); } if (o.length > 1 && Math.abs(o[0][0] - o[o.length - 1][0]) < 1e-7 && Math.abs(o[0][1] - o[o.length - 1][1]) < 1e-7) o.pop(); return o; }
  function couper(p, nx, ny, c) {
    /* garde la partie du polygone où nx*x + ny*y <= c */
    var out = [], n = p.length, i;
    for (i = 0; i < n; i++) {
      var a = p[i], b = p[(i + 1) % n], da = nx * a[0] + ny * a[1] - c, db = nx * b[0] + ny * b[1] - c;
      if (da <= 0) out.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) { var t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return nettoyer(out);
  }
  function centroide(p) { var a = airePoly(p), cx = 0, cy = 0, i, j; if (Math.abs(a) < EPS) { var sx = 0, sy = 0; p.forEach(function (q) { sx += q[0]; sy += q[1]; }); return [sx / p.length, sy / p.length]; } for (i = 0, j = p.length - 1; i < p.length; j = i++) { var f = p[j][0] * p[i][1] - p[i][0] * p[j][1]; cx += (p[j][0] + p[i][0]) * f; cy += (p[j][1] + p[i][1]) * f; } return [cx / (6 * a), cy / (6 * a)]; }
  function dansPoly(pt, p) { var d = false, i, j; for (i = 0, j = p.length - 1; i < p.length; j = i++) { if (((p[i][1] > pt[1]) !== (p[j][1] > pt[1])) && (pt[0] < (p[j][0] - p[i][0]) * (pt[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0])) d = !d; } return d; }
  function distSeg(pt, a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 < EPS ? 0 : ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / L2, tc = Math.max(0, Math.min(1, t)), x = a[0] + dx * tc, y = a[1] + dy * tc; return { d: Math.hypot(pt[0] - x, pt[1] - y), t: t * Math.sqrt(L2), L: Math.sqrt(L2), perp: ((pt[0] - a[0]) * dy - (pt[1] - a[1]) * dx) / (Math.sqrt(L2) || 1) }; }
  function distPoly(pt, p) { if (dansPoly(pt, p)) return 0; var m = 1e18, i; for (i = 0; i < p.length; i++) m = Math.min(m, distSeg(pt, p[i], p[(i + 1) % p.length]).d); return m; }
  function bboxPoly(p) { var x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18; p.forEach(function (q) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }); return [x0, y0, x1, y1]; }
  function rectOriente(p) {
    /* rectangle de plus petite aire parmi les directions des côtés : centre, axe long u, longueur L, largeur W */
    var best = null, n = p.length, i;
    for (i = 0; i < n; i++) {
      var a = p[i], b = p[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < 1e-6) continue; var ux = dx / l, uy = dy / l, mn = 1e18, mx = -1e18, mn2 = 1e18, mx2 = -1e18;
      p.forEach(function (q) { var s = (q[0] - a[0]) * ux + (q[1] - a[1]) * uy, t = -(q[0] - a[0]) * uy + (q[1] - a[1]) * ux; mn = Math.min(mn, s); mx = Math.max(mx, s); mn2 = Math.min(mn2, t); mx2 = Math.max(mx2, t); });
      var A = (mx - mn) * (mx2 - mn2); if (!best || A < best.A - 1e-9) best = { A: A, a: a, ux: ux, uy: uy, mn: mn, mx: mx, mn2: mn2, mx2: mx2 };
    }
    if (!best) return null; var Lx = best.mx - best.mn, Ly = best.mx2 - best.mn2, cs = (best.mn + best.mx) / 2, ct = (best.mn2 + best.mx2) / 2, c = [best.a[0] + best.ux * cs - best.uy * ct, best.a[1] + best.uy * cs + best.ux * ct];
    return Lx >= Ly ? { c: c, u: [best.ux, best.uy], L: Lx, W: Ly } : { c: c, u: [-best.uy, best.ux], L: Ly, W: Lx };
  }
  function normaleInt(a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; }

  /* ================= zones d'influence d'une dalle sur ses appuis ================= */
  /* cellules par lignes d'appui : la zone d'une ligne i = points de la dalle plus proches de la ligne i que de toute autre ligne retenue (lignes à mi-portée entre appuis parallèles, à 45° entre appuis perpendiculaires) */
  function cellulesLignes(poly, lignes) {
    var out = [];
    lignes.forEach(function (li, i) {
      var cell = poly.slice(), ni = normaleInt(li.a, li.b), ci = ni[0] * li.a[0] + ni[1] * li.a[1];
      lignes.forEach(function (lj, j) {
        if (i === j || cell.length < 3) return; var nj = normaleInt(lj.a, lj.b), cj = nj[0] * lj.a[0] + nj[1] * lj.a[1], nx = ni[0] - nj[0], ny = ni[1] - nj[1], c = ci - cj;
        if (Math.hypot(nx, ny) < 1e-7) { if (c < -1e-7 || (Math.abs(c) <= 1e-7 && i > j)) cell = []; return; }
        cell = couper(cell, nx, ny, c);
      });
      out.push(cell.length >= 3 ? cell : []);
    });
    return out;
  }
  function cellulesPoints(poly, pts) {
    return pts.map(function (pi, i) { var cell = poly.slice(); pts.forEach(function (pj, j) { if (i === j || cell.length < 3) return; var nx = pj[0] - pi[0], ny = pj[1] - pi[1], c = (pj[0] * pj[0] + pj[1] * pj[1] - pi[0] * pi[0] - pi[1] * pi[1]) / 2; if (Math.hypot(nx, ny) < 1e-7) { if (i > j) cell = []; return; } cell = couper(cell, nx, ny, c); }); return cell.length >= 3 ? cell : []; });
  }
  /* découpe d'une dalle en panneaux par les poutres et voiles qui la traversent de bord à bord */
  function decouperPanneaux(poly, coupeurs, tol, minW) {
    var panneaux = [antihoraire(poly)];
    coupeurs.slice().sort(function (a, b) { return b.L - a.L; }).forEach(function (s) {
      var ux = (s.p2[0] - s.p1[0]) / s.L, uy = (s.p2[1] - s.p1[1]) / s.L, nx = -uy, ny = ux, c = nx * s.p1[0] + ny * s.p1[1], nxt = [];
      panneaux.forEach(function (pn) {
        var d = pn.map(function (q) { return nx * q[0] + ny * q[1] - c; }), ent = false, i;
        var pos = d.some(function (v) { return v > 1e-6; }), neg = d.some(function (v) { return v < -1e-6; });
        if (!(pos && neg)) { nxt.push(pn); return; }
        /* cordes : points d'intersection de la droite avec le contour */
        var xs = [], n = pn.length; for (i = 0; i < n; i++) { var a = pn[i], b = pn[(i + 1) % n], da = d[i], db = d[(i + 1) % n]; if ((da < -1e-9 && db > 1e-9) || (da > 1e-9 && db < -1e-9)) { var t = da / (da - db); xs.push((a[0] + (b[0] - a[0]) * t - s.p1[0]) * ux + (a[1] + (b[1] - a[1]) * t - s.p1[1]) * uy); } else if (Math.abs(da) <= 1e-9) xs.push((a[0] - s.p1[0]) * ux + (a[1] - s.p1[1]) * uy); }
        if (xs.length < 2) { nxt.push(pn); return; } var t0 = Math.min.apply(null, xs), t1 = Math.max.apply(null, xs);
        if (t1 - t0 < 0.3 || t0 < -tol || t1 > s.L + tol) { nxt.push(pn); return; }
        var A = couper(pn, nx, ny, c), B = couper(pn, -nx, -ny, -c);
        if (minW) { var ra = A.length >= 3 ? rectOriente(A) : null, rb = B.length >= 3 ? rectOriente(B) : null; if ((ra && ra.W < minW) || (rb && rb.W < minW)) { nxt.push(pn); return; } }
        [A, B].forEach(function (q) { if (q.length >= 3 && Math.abs(airePoly(q)) > 0.05) nxt.push(q); });
      });
      panneaux = nxt;
    });
    return panneaux;
  }
  /* appuis d'un bord de panneau : segments (poutres, voiles) confondus avec le bord */
  function appuisDuBord(a, b, supports, tol) {
    var len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 1e-6) return []; var ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, res = [];
    supports.forEach(function (s) {
      var sl = s.L, sux = (s.p2[0] - s.p1[0]) / sl, suy = (s.p2[1] - s.p1[1]) / sl;
      if (Math.abs(ux * suy - uy * sux) > 0.12) return;
      var t1 = (s.p1[0] - a[0]) * ux + (s.p1[1] - a[1]) * uy, t2 = (s.p2[0] - a[0]) * ux + (s.p2[1] - a[1]) * uy, lo = Math.max(0, Math.min(t1, t2)), hi = Math.min(len, Math.max(t1, t2));
      if (hi - lo < 0.3) return;
      var mid = [a[0] + ux * (lo + hi) / 2, a[1] + uy * (lo + hi) / 2], d = distSeg(mid, s.p1, s.p2).d; if (d > tol) return;
      res.push({ s: s, lo: lo, hi: hi });
    });
    return res;
  }

  /* ================= lecture de la structure ================= */
  function nomNiveauCle(n) { return String(n == null ? '' : n); }
  function dimsRect(pts) { var r = pts && pts.length >= 3 ? rectOriente(pts) : null; return r ? { b: r.W, h: r.L, c: r.c, aire: Math.abs(airePoly(pts)) } : null; }
  function lireMaquette(st, opts) {
    opts = opts || {}; st = st || {}; var tasks = arr(st.tasks), cotes = st.niveauCotes || {}, impId = opts.importId || null, niveaux = {}, els = [], avert = [], comptes = {};
    var ordre = {}; arr(st.niveaux).forEach(function (n, i) { ordre[nomNiveauCle(typeof n === 'string' ? n : (n.nom || n.id))] = i; });
    tasks.forEach(function (t) {
      var f = t && t.ifc; if (!f || !t.ifcGuid || f.retire) return; if (impId && t.ifcImport !== impId) return; if (f.statut === 'refuse') return;
      var cat = f.cat, vec = f.vec || t.vec || null, type = null; if (cat === 'poteau') type = 'poteau'; else if (cat === 'poutre') type = 'poutre'; else if (cat === 'dalle' || cat === 'toit') type = 'dalle'; else if (cat === 'fondation') type = 'fondation';
      else if (cat === 'mur') { if (f.regle === 'mur-voile' || f.porteur === true || f.sousCat === 'voile') type = 'voile'; else if (f.regle === 'mur-cloison' || f.porteur === false || f.sousCat === 'cloison') type = 'murNP'; else type = 'murNP'; }
      if (!type) return; var nom = t.niveau; if (opts.niveaux && opts.niveaux.length && opts.niveaux.indexOf(nom) < 0) return; if (!nom) return;
      if (!niveaux[nom]) { var c = cotes[nom] || {}; niveaux[nom] = { id: nom, nom: nom, cote: c.cote != null ? +c.cote : null, hauteur: c.haut != null ? +c.haut : null, ordre: ordre[nom] != null ? ordre[nom] : 999 }; }
      var qv = (t.qteMaquette && t.qteMaquette.valeurs) || {}, q = (f.qte && f.qte.valeurs) || {}, V = Object.assign({}, q, qv);
      var e = { id: t.id, niv: nom, type: type, nom: String(t.quoi || t.id).replace(/^[^—]{2,20} — /, ''), guid: t.ifcGuid, origine: f.source === 'dwfx' ? 'maquette (DWFX)' : 'maquette exacte', classe: f.classe || '', materiau: (f.materiau && f.materiau.nom) || '', aValider: t.ifcStatut !== 'valide', zRel: vec && vec.z0 != null ? vec.z0 : null, hVec: vec && vec.hauteur != null ? vec.hauteur : null, toit: cat === 'toit' };
      if (type === 'poteau') {
        var d = vec && vec.pts ? dimsRect(vec.pts) : null, ctr = vec && vec.c ? vec.c : (d ? d.c : null);
        if (!ctr && vec && vec.a) ctr = [(vec.a[0] + vec.b[0]) / 2, (vec.a[1] + vec.b[1]) / 2]; if (!ctr) return;
        e.c = [r3(ctr[0]), r3(ctr[1])]; if (d && d.b > 0.05) { e.b = r3(d.b); e.h = r3(d.h); } else e.estime = ['section'];
        e.H = V.hauteur != null ? V.hauteur : (e.hVec != null ? e.hVec : null);
      } else if (type === 'poutre' || type === 'voile' || type === 'murNP') {
        if (!vec || !vec.a || !vec.b) return; e.p1 = vec.a.map(r3); e.p2 = vec.b.map(r3); e.L = r3(Math.hypot(e.p2[0] - e.p1[0], e.p2[1] - e.p1[1])); if (e.L < 0.05) return;
        if (type === 'poutre') { e.bw = vec.epaisseur != null ? vec.epaisseur : (V.epaisseur != null ? V.epaisseur : null); e.hh = e.hVec != null ? e.hVec : (V.hauteur != null ? V.hauteur : null); if (e.bw == null) (e.estime = e.estime || []).push('largeur'); if (e.hh == null) (e.estime = e.estime || []).push('hauteur'); }
        else { e.e = vec.epaisseur != null ? vec.epaisseur : (f.epaisseur_cm != null ? f.epaisseur_cm / 100 : (V.epaisseur != null ? V.epaisseur : null)); e.H = V.hauteur != null ? V.hauteur : e.hVec; if (e.e == null) (e.estime = e.estime || []).push('épaisseur'); }
      } else if (type === 'dalle') {
        if (!vec || !vec.pts || vec.pts.length < 3) return; e.pts = antihoraire(vec.pts.map(function (q) { return [r3(q[0]), r3(q[1])]; })); e.e = V.epaisseur != null ? V.epaisseur : e.hVec; if (e.e == null || e.e > 1.2) { e.e = null; e.estime = ['épaisseur']; }
      } else if (type === 'fondation') {
        var dd = vec && vec.pts ? dimsRect(vec.pts) : null; if (vec && vec.pts && vec.pts.length >= 3) e.pts = vec.pts.map(function (q) { return [r3(q[0]), r3(q[1])]; }); else if (vec && vec.c) e.c = vec.c; else return; if (dd) { e.b = r3(dd.b); e.h = r3(dd.h); }
      }
      els.push(e); comptes[type] = (comptes[type] || 0) + 1;
    });
    var liste = Object.keys(niveaux).map(function (k) { return niveaux[k]; });
    liste.sort(function (a, b) { if (a.cote != null && b.cote != null && a.cote !== b.cote) return a.cote - b.cote; return a.ordre - b.ordre; });
    /* hauteur d'un niveau : hauteur saisie, sinon écart avec le niveau au-dessus, sinon 3 m (à confirmer) */
    liste.forEach(function (n, i) { if (n.hauteur == null) { var up = liste[i + 1]; if (up && up.cote != null && n.cote != null) { n.hauteur = r3(up.cote - n.cote); n.hauteurDeduite = true; } else { n.hauteur = 3; n.hauteurDef = true; } } });
    var H = {}; liste.forEach(function (n) { H[n.id] = n.hauteur; });
    els.forEach(function (e) { if ((e.type === 'poteau' || e.type === 'voile') && e.H == null) { e.H = H[e.niv]; (e.estime = e.estime || []).push('hauteur'); } if (e.zRel != null && e.hVec != null && (e.type === 'dalle' || e.type === 'poutre')) e.pos = (e.zRel + e.hVec <= 0.5 * H[e.niv]) ? 'pied' : 'haut'; });
    return { source: { type: 'maquette', id: impId || 'tout' }, niveaux: liste, elements: els, comptes: comptes, avertissements: avert };
  }
  /* maquette importée : liste des imports du projet */
  function importsMaquette(st) { return arr(st && st.ifcImports).map(function (r) { return { id: r.id, nom: (r.fichier && r.fichier.nom) || 'Maquette', indice: r.indice, date: r.date, projet: r.projetNom || '' }; }); }

  /* document : plan traité (plan.vec) : éléments porteurs reconnus ou estimés à partir des murs et pièces ; tout est « estimation » */
  function lireDocument(st, opts) {
    opts = opts || {}; st = st || {}; var plans = arr(st.plans).filter(function (p) { return p && p.vec && (!opts.planIds || opts.planIds.indexOf(p.id) >= 0); }), niveaux = {}, els = [], comptes = {}, seq = 0;
    var cotes = st.niveauCotes || {}, ordre = {}; arr(st.niveaux).forEach(function (n, i) { ordre[nomNiveauCle(typeof n === 'string' ? n : (n.nom || n.id))] = i; });
    plans.forEach(function (pl) {
      var nom = pl.niveau || pl.nom; if (!niveaux[nom]) { var c = cotes[nom] || {}; niveaux[nom] = { id: nom, nom: nom, cote: c.cote != null ? +c.cote : null, hauteur: c.haut != null ? +c.haut : null, ordre: ordre[nom] != null ? ordre[nom] : 999, plan: pl.id }; }
      var v = pl.vec, add = function (e) { e.id = 'D' + (++seq) + '-' + e.type; e.niv = nom; e.plan = pl.id; e.aValider = true; els.push(e); comptes[e.type] = (comptes[e.type] || 0) + 1; };
      arr(v.poteaux).forEach(function (p) { var c = p.c || p.centre; if (!c) return; var d = p.dims || [null, null]; add({ type: 'poteau', nom: 'Poteau', c: [r3(c[0]), r3(c[1])], b: d[0] ? r3(Math.min(d[0], d[1])) : null, h: d[1] ? r3(Math.max(d[0], d[1])) : null, H: null, origine: p.origine === 'ia' ? 'estimation IA' : 'plan vectoriel', estime: d[0] ? [] : ['section', 'hauteur'] }); });
      arr(v.voiles).forEach(function (p) { if (!p.a || !p.b) return; add({ type: 'voile', nom: 'Voile', p1: p.a, p2: p.b, L: r3(Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1])), e: p.epaisseur || null, H: null, origine: 'plan vectoriel', estime: ['hauteur'] }); });
      arr(v.poutres).forEach(function (p) { if (!p.a || !p.b) return; add({ type: 'poutre', nom: 'Poutre', p1: p.a, p2: p.b, L: r3(Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1])), bw: p.largeur || null, hh: p.hauteur || null, origine: 'plan vectoriel', estime: ['largeur', 'hauteur'] }); });
      /* murs épais du plan : voiles supposés porteurs (estimation, à valider) ; murs minces : non porteurs */
      if (!arr(v.voiles).length) arr(v.murs).forEach(function (m) { if (!m.a || !m.b) return; var L = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]); if (L < 0.5) return; var ep = m.epaisseur || 0; add({ type: ep >= 0.18 ? 'voile' : 'murNP', nom: ep >= 0.18 ? 'Mur porteur supposé' : 'Cloison', p1: m.a, p2: m.b, L: r3(L), e: ep || null, H: null, origine: 'estimation à partir du plan', estime: ['porteur', 'hauteur'] }); });
      /* dalles supposées : une par pièce (contours des pièces du plan) */
      var pcs = arr(v.pieces).map(function (p) { return { pts: p.pts, etiquette: p.etiquette }; });
      arr(st.zonesChantier).forEach(function (z) { var vv = z.polyVec || (z.poly && z.poly.planId === pl.id && z.poly.vec); if (vv && vv.pts && vv.pts.length >= 3 && (z.poly ? z.poly.planId === pl.id : z.niveau === nom)) pcs.push({ pts: vv.pts, etiquette: z.nom }); });
      pcs.forEach(function (p) { if (!p.pts || p.pts.length < 3) return; add({ type: 'dalle', nom: 'Dalle ' + (p.etiquette || 'pièce'), pts: antihoraire(p.pts), e: null, origine: 'estimation à partir des pièces', estime: ['épaisseur'], usage: devinerUsage(p.etiquette) }); });
    });
    var liste = Object.keys(niveaux).map(function (k) { return niveaux[k]; }); liste.sort(function (a, b) { if (a.cote != null && b.cote != null && a.cote !== b.cote) return a.cote - b.cote; return a.ordre - b.ordre; });
    liste.forEach(function (n) { if (n.hauteur == null) { n.hauteur = 3; n.hauteurDef = true; } });
    var Hn = {}; liste.forEach(function (n) { Hn[n.id] = n.hauteur; }); els.forEach(function (e) { if ((e.type === 'poteau' || e.type === 'voile' || e.type === 'murNP') && e.H == null) e.H = Hn[e.niv]; });
    return { source: { type: 'document', id: arr(opts.planIds).join(',') || 'tout' }, niveaux: liste, elements: els, comptes: comptes, avertissements: [] };
  }

  /* usages proposés par pièce : pour chaque dalle, la pièce (nom) qui la recouvre le plus ; table de mots-clés locale */
  function usagesProposes(S, pieces) {
    var out = {}; arr(S.elements).filter(function (e) { return e.type === 'dalle' && e.pts && !e.toit; }).forEach(function (d) {
      var votes = {}, bb = bboxPoly(d.pts), n = 14, i, j;
      for (i = 0; i < n; i++) for (j = 0; j < n; j++) { var pt = [bb[0] + (bb[2] - bb[0]) * (i + 0.5) / n, bb[1] + (bb[3] - bb[1]) * (j + 0.5) / n]; if (!dansPoly(pt, d.pts)) continue; arr(pieces).forEach(function (pc) { if (pc.niv !== d.niv || !pc.pts || !dansPoly(pt, pc.pts)) return; var u = devinerUsage(pc.nom); if (u) votes[u] = (votes[u] || 0) + 1; }); }
      var best = null, bn = 0; Object.keys(votes).forEach(function (u) { if (votes[u] > bn) { bn = votes[u]; best = u; } }); if (best) out[d.id] = { usage: best, source: 'pièces du niveau' };
    }); return out;
  }

  /* ================= calcul ================= */
  function calculer(S, P0, C0) {
    var P = paramsFusion(P0), C = C0 || {}, T = usagesTable(C.usages), avert = [], info = [];
    var rho = P.rhoBeton, gG = P.gammaG, gQ = P.gammaQ, tolA = P.tolAppui, tolAl = P.tolAlign;
    var niveaux = arr(S.niveaux).slice(), nIdx = {}; niveaux.forEach(function (n, i) { nIdx[n.id] = i; });
    var Hn = {}; niveaux.forEach(function (n) { Hn[n.id] = n.hauteur || 3; });
    var ov = C.elements || {}, els = arr(S.elements).filter(function (e) { return nIdx[e.niv] != null && !(ov[e.id] && ov[e.id].exclu); }).map(function (e) { var o = Object.assign({}, e); if (ov[e.id]) Object.keys(ov[e.id]).forEach(function (k) { if (k !== 'exclu' && ov[e.id][k] != null && ov[e.id][k] !== '') o[k] = ov[e.id][k]; }); return o; });
    /* valeurs supposées quand une dimension est inconnue (signalé) */
    els.forEach(function (e) {
      var sup = []; function dflt(k, v, lib) { if (e[k] == null || !isFinite(e[k]) || e[k] <= 0) { e[k] = v; sup.push(lib); } }
      if (e.type === 'poteau') { if (e.b == null || e.h == null || e.b <= 0) { e.b = P.hPoteauDef; e.h = P.hPoteauDef; sup.push('section ' + fr(P.hPoteauDef, 2) + ' × ' + fr(P.hPoteauDef, 2) + ' m'); } dflt('H', Hn[e.niv], 'hauteur ' + fr(Hn[e.niv], 2) + ' m'); }
      else if (e.type === 'voile') { dflt('e', 0.2, 'épaisseur 0,20 m'); dflt('H', Hn[e.niv], 'hauteur ' + fr(Hn[e.niv], 2) + ' m'); }
      else if (e.type === 'poutre') { dflt('bw', P.bPoutreDef, 'largeur ' + fr(P.bPoutreDef, 2) + ' m'); dflt('hh', P.hPoutreDef, 'hauteur ' + fr(P.hPoutreDef, 2) + ' m'); }
      else if (e.type === 'dalle') { dflt('e', P.ePlancherDef, 'épaisseur ' + fr(P.ePlancherDef, 2) + ' m'); }
      else if (e.type === 'murNP') { dflt('e', 0.1, 'épaisseur 0,10 m'); dflt('H', Hn[e.niv], 'hauteur ' + fr(Hn[e.niv], 2) + ' m'); }
      e.supposes = sup; if (sup.length) info.push({ el: e.id, nom: e.nom, niv: e.niv, txt: e.nom + ' (' + e.niv + ') : ' + sup.join(', ') + ' supposée' + (sup.length > 1 ? 's' : '') });
    });
    var parNiv = {}; niveaux.forEach(function (n) { parNiv[n.id] = { poteau: [], voile: [], poutre: [], dalle: [], murNP: [], fondation: [] }; });
    els.forEach(function (e) { if (parNiv[e.niv][e.type]) parNiv[e.niv][e.type].push(e); });
    /* niveau de reprise d'un plancher : vn (indice du niveau dont les poteaux et voiles portent ce plancher) */
    function niveauReprise(e) {
      var j = nIdx[e.niv], cv = P.conventionPlancher === 'auto' ? (e.pos || (e.toit ? 'haut' : P.conventionDefaut)) : P.conventionPlancher; return cv === 'pied' ? j - 1 : j;
    }
    var systemes = {}, hors = []; niveaux.forEach(function (n, i) { systemes[i] = { dalles: [], poutres: [], murNP: [] }; });
    els.forEach(function (e) { if (e.type !== 'dalle' && e.type !== 'poutre' && e.type !== 'murNP') return; var vn = e.type === 'murNP' ? nIdx[e.niv] - 1 : niveauReprise(e); if (vn < 0) { hors.push(e); return; } if (!systemes[vn]) return; systemes[vn][e.type === 'dalle' ? 'dalles' : (e.type === 'poutre' ? 'poutres' : 'murNP')].push(e); });
    if (hors.length) info.push({ txt: hors.length + ' dalle(s) ou poutre(s) du niveau le plus bas reposent sur le sol : elles ne font pas partie de la descente de charge.' });
    function usageEl(e) { var id = (C.usageDalle && C.usageDalle[e.id]) || e.usage || (C.usageNiveau && C.usageNiveau[e.niv]) || (e.toit ? 'toiture' : 'habitation'); return usageDe(id, T); }

    var vert = {}, nonReprise = [], resNiveaux = [], carriesDown = {}, J = niveaux.length - 1, j;
    function nouvelleVert(e, jj) { return { el: e, j: jj, lignes: [], fl: { G: 0, Q: 0 }, aboveRows: [], nqAbove: 0, QflAbove: 0, QtoitAbove: 0, GAbove: 0, psiAbove: 0 }; }
    for (j = J; j >= 0; j--) { arr(parNiv[niveaux[j].id].poteau).concat(arr(parNiv[niveaux[j].id].voile)).forEach(function (e) { vert[e.id] = nouvelleVert(e, j); }); }

    /* appariement vertical : poteau ou voile d'un niveau -> élément du niveau inférieur */
    function chercherEnDessous(u, jj) {
      if (jj - 1 < 0) return null; var lv = niveaux[jj - 1].id, cand = [];
      if (u.el.type === 'poteau') { arr(parNiv[lv].poteau).forEach(function (w) { var d = Math.hypot(w.c[0] - u.el.c[0], w.c[1] - u.el.c[1]); if (d <= tolAl + Math.max(w.b, w.h) / 4) cand.push({ w: w, d: d, f: 1 }); }); arr(parNiv[lv].voile).forEach(function (w) { var s = distSeg(u.el.c, w.p1, w.p2); if (s.d <= tolAl + w.e / 2 && s.t >= -tolAl && s.t <= w.L + tolAl) cand.push({ w: w, d: s.d + 0.5, f: 1 }); }); }
      else { arr(parNiv[lv].voile).forEach(function (w) { var a = distSeg(w.p1, u.el.p1, u.el.p2), b = distSeg(w.p2, u.el.p1, u.el.p2), a2 = distSeg(u.el.p1, w.p1, w.p2), b2 = distSeg(u.el.p2, w.p1, w.p2); var proche = Math.max(Math.min(a2.d, b2.d), 0) <= tolAl + w.e; var d1 = distSeg(u.el.p1, w.p1, w.p2).d, d2 = distSeg(u.el.p2, w.p1, w.p2).d; if (Math.max(d1, d2) > tolAl + Math.max(w.e, u.el.e) && !(a.d <= tolAl + w.e && b.d <= tolAl + w.e)) return; var ux = (u.el.p2[0] - u.el.p1[0]) / u.el.L, uy = (u.el.p2[1] - u.el.p1[1]) / u.el.L; var t1 = (w.p1[0] - u.el.p1[0]) * ux + (w.p1[1] - u.el.p1[1]) * uy, t2 = (w.p2[0] - u.el.p1[0]) * ux + (w.p2[1] - u.el.p1[1]) * uy; var lo = Math.max(0, Math.min(t1, t2)), hi = Math.min(u.el.L, Math.max(t1, t2)); if (hi - lo < 0.05) return; cand.push({ w: w, d: Math.max(d1, d2), f: (hi - lo) / u.el.L, ov: hi - lo }); }); }
      if (!cand.length) return null; if (u.el.type === 'voile') return cand; cand.sort(function (a, b) { return a.d - b.d; }); return [cand[0]];
    }

    /* ----- niveau par niveau, du haut vers le bas ----- */
    for (j = J; j >= 0; j--) {
      var niv = niveaux[j], sys = systemes[j], vj = arr(parNiv[niv.id].poteau).concat(arr(parNiv[niv.id].voile));
      var NR = { j: j, niv: niv, dalles: [], poutres: [], panneaux: [], coupures: [], murs: [], avert: [] }; resNiveaux.push(NR);
      /* charges reportées du niveau supérieur (poteaux et voiles du niveau j+1) vers ce niveau */
      var ponctuelles = [];
      if (j + 1 <= J) {
        Object.keys(vert).forEach(function (id) {
          var u = vert[id]; if (u.j !== j + 1 || !u.pied) return; var m = chercherEnDessous(u, j + 1);
          if (m && m.length) { var totF = 0; m.forEach(function (x) { totF += x.f; }); m.forEach(function (x) { var part = u.el.type === 'voile' ? (x.ov / u.el.L) : 1 / m.length; if (u.el.type === 'voile') part = x.f; var below = vert[x.w.id]; if (!below) return; below.aboveRows.push({ from: u, part: part }); }); if (u.el.type === 'voile') { var cov = m.reduce(function (a, x) { return a + x.f; }, 0); if (cov < 0.98) { var reste = 1 - cov; u.transfere = true; ponctuelles.push({ from: u, part: reste, pos: [(u.el.p1[0] + u.el.p2[0]) / 2, (u.el.p1[1] + u.el.p2[1]) / 2], libre: true }); } } }
          else { u.transfere = true; ponctuelles.push({ from: u, part: 1, pos: u.el.type === 'poteau' ? u.el.c : [(u.el.p1[0] + u.el.p2[0]) / 2, (u.el.p1[1] + u.el.p2[1]) / 2] }); }
        });
      }
      /* appuis linéaires : poutres et voiles du niveau */
      var poutres = arr(sys.poutres).map(function (b) { return { el: b, p1: b.p1, p2: b.p2, L: b.L, kind: 'poutre', id: b.id, parts: [], pts: [], murs: [] }; });
      var voilesJ = arr(parNiv[niv.id].voile).map(function (v) { return { el: v, p1: v.p1, p2: v.p2, L: v.L, kind: 'voile', id: v.id }; });
      var poteauxJ = arr(parNiv[niv.id].poteau);
      /* dalles : panneaux, zones d'influence */
      var panneaux = [];
      arr(sys.dalles).forEach(function (d) {
        var u = usageEl(d), g = d.e * rho + num(u.gFin, 0) + num(u.gCloison, 0), q = qEff(u), coup = voilesJ.concat(poutres).filter(function (s) { return true; });
        var pans = decouperPanneaux(d.pts, coup, tolA, Math.max(0.6, 1.5 * tolA));
        pans.forEach(function (pn, k) {
          var aire = Math.abs(airePoly(pn)), rect = rectOriente(pn), id = d.id + (pans.length > 1 ? '.' + (k + 1) : ''), edges = [], n = pn.length, i;
          for (i = 0; i < n; i++) { var a = pn[i], b = pn[(i + 1) % n]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.05) continue; var apps = appuisDuBord(a, b, voilesJ.concat(poutres), tolA); var len = Math.hypot(b[0] - a[0], b[1] - a[1]), cov = 0; apps.slice().sort(function (x, y) { return x.lo - y.lo; }).reduce(function (hi, x) { var lo = Math.max(x.lo, hi); if (x.hi > lo) cov += x.hi - lo; return Math.max(hi, x.hi); }, 0); edges.push({ a: a, b: b, len: len, apps: apps, cov: len ? cov / len : 0 }); }
          var portes = edges.filter(function (e2) { return e2.apps.length && e2.cov >= 0.5; }), mode = 'deux', rat = rect && rect.W > 0 ? rect.L / rect.W : 1, bear = portes, lib = '';
          if (portes.length) {
            if (rat >= P.seuilUnSens && rect) { var par = portes.filter(function (e2) { var ux = (e2.b[0] - e2.a[0]) / e2.len, uy = (e2.b[1] - e2.a[1]) / e2.len; return Math.abs(ux * rect.u[1] - uy * rect.u[0]) < 0.35; }); if (par.length) { bear = par; mode = 'un'; lib = 'dalle portant dans un seul sens (rapport ' + fr(rat, 2) + ' ≥ ' + fr(P.seuilUnSens, 2) + ') : lignes à mi-portée'; } else { mode = 'deux'; lib = 'dalle allongée dont seuls les petits côtés sont appuyés : portée dans le sens long, à confirmer'; NR.avert.push(lbl('Dalle', d.nom) + ' : seuls les petits côtés sont appuyés, la dalle porte dans le sens long : à confirmer.'); } }
            else { mode = 'deux'; lib = 'dalle portant dans deux sens (rapport ' + fr(rat, 2) + ' < ' + fr(P.seuilUnSens, 2) + ') : lignes à 45°'; }
          }
          var cells = [], pan = { id: id, dalleId: d.id, nom: d.nom + (pans.length > 1 ? ' — panneau ' + (k + 1) : ''), niv: niv.id, poly: pn, aire: aire, e: d.e, usage: u.id, usageNom: u.nom, g: g, q: q, gPP: d.e * rho, gFin: num(u.gFin, 0), gCl: num(u.gCloison, 0), mode: mode, mod: lib, rapport: rat, cells: cells, nonReprise: 0, toit: !!d.toit, supposes: d.supposes, origine: d.origine };
          if (bear.length) {
            var lignes = bear.map(function (e2) { return { a: e2.a, b: e2.b, e: e2 }; }), cs = cellulesLignes(pn, lignes), somme = 0;
            cs.forEach(function (c) { if (c.length >= 3) somme += Math.abs(airePoly(c)); });
            var sc = somme > 0 && Math.abs(somme - aire) > 0.01 * aire ? aire / somme : 1; if (sc !== 1) { NR.avert.push(lbl('Dalle', d.nom) + ' : zones d’influence approchées (forme non convexe), corrigées pour conserver la charge totale.'); }
            cs.forEach(function (c, ci) {
              if (c.length < 3) return; var ed = lignes[ci].e, A = Math.abs(airePoly(c)) * sc, ap = ed.apps.slice().sort(function (x, y) { return x.lo - y.lo; });
              /* partage de la zone d'une ligne entre les appuis collinéaires qui la portent */
              var chaine = []; ap.forEach(function (x) { if (x.s.kind === 'voile' || !chaine.some(function (y) { return y.s.kind === 'voile' && x.lo >= y.lo - 1e-6 && x.hi <= y.hi + 1e-6; })) chaine.push(x); });
              var ux = (ed.b[0] - ed.a[0]) / ed.len, uy = (ed.b[1] - ed.a[1]) / ed.len, coupes = [];
              for (var q2 = 0; q2 + 1 < chaine.length; q2++) coupes.push((Math.min(chaine[q2].hi, chaine[q2 + 1].hi) + Math.max(chaine[q2].lo, chaine[q2 + 1].lo)) / 2);
              chaine.forEach(function (x, q3) { var cc = c.slice(); if (chaine.length > 1) { if (q3 > 0) cc = couper(cc, -ux, -uy, -(ux * ed.a[0] + uy * ed.a[1] + coupes[q3 - 1])); if (q3 < coupes.length) cc = couper(cc, ux, uy, ux * ed.a[0] + uy * ed.a[1] + coupes[q3]); } if (cc.length < 3) return; var Ai = Math.abs(airePoly(cc)) * sc; cells.push({ support: x.s.id, kind: x.s.kind, poly: cc, aire: Ai }); });
            });
          } else {
            var cols = poteauxJ.filter(function (p) { return distPoly(p.c, pn) <= tolA; });
            if (cols.length) { var pc = cellulesPoints(pn, cols.map(function (p) { return p.c; })); pan.mode = 'poteaux'; pan.mod = 'dalle sans poutre ni voile reconnu : appuyée directement sur les poteaux (zones à mi-distance entre poteaux)'; pc.forEach(function (c, ci) { if (c.length >= 3) cells.push({ support: cols[ci].id, kind: 'poteau', poly: c, aire: Math.abs(airePoly(c)) }); }); }
            else { pan.mode = 'aucun'; pan.mod = 'aucun appui reconnu'; pan.nonReprise = aire; nonReprise.push({ niv: niv.nom, nom: pan.nom, G: aire * g, Q: aire * q, txt: lbl('Dalle', pan.nom) + ' : aucun appui reconnu (poutre, voile ou poteau) : charge non reprise' }); NR.avert.push(lbl('Dalle', pan.nom) + ' : aucun appui reconnu : sa charge n’est reprise par aucun élément.'); }
          }
          panneaux.push(pan); NR.panneaux.push(pan);
        });
      });
      /* murs non porteurs : charge linéaire sur la poutre qui les porte, sinon ramenée à la dalle (non reprise ici : signalée) */
      var murSurPoutre = {};
      arr(sys.murNP).forEach(function (m) { var tr = null, best = 1e9; poutres.forEach(function (b) { var d1 = distSeg(m.p1, b.p1, b.p2).d, d2 = distSeg(m.p2, b.p1, b.p2).d, d = Math.max(d1, d2); if (d < best) { best = d; tr = b; } }); if (tr && best <= tolA) { var w = m.e * m.H * rho * 0 + m.e * m.H * P.rhoMacon; tr.murs.push({ el: m, w: w, G: w * m.L }); } else { NR.murs.push({ el: m, G: m.e * m.H * P.rhoMacon * m.L }); } });
      /* appuis des poutres */
      var poteauxFlat = poteauxJ;
      poutres.forEach(function (b) {
        var ux = (b.p2[0] - b.p1[0]) / b.L, uy = (b.p2[1] - b.p1[1]) / b.L, ap = [];
        poteauxFlat.forEach(function (p) { var s = distSeg(p.c, b.p1, b.p2); if (s.d <= Math.max(tolA, Math.max(p.b, p.h) / 2 + 0.05) && s.t >= -Math.max(p.b, p.h) / 2 - 0.1 && s.t <= b.L + Math.max(p.b, p.h) / 2 + 0.1) ap.push({ type: 'poteau', id: p.id, nom: p.nom, s: Math.max(0, Math.min(b.L, s.t)) }); });
        var surVoile = null; voilesJ.forEach(function (v) { var d1 = distSeg(b.p1, v.p1, v.p2).d, d2 = distSeg(b.p2, v.p1, v.p2).d, dm = distSeg([(b.p1[0] + b.p2[0]) / 2, (b.p1[1] + b.p2[1]) / 2], v.p1, v.p2).d; if (d1 <= v.el.e / 2 + 0.05 && d2 <= v.el.e / 2 + 0.05 && dm <= v.el.e / 2 + 0.05) surVoile = v; });
        b.supp = ap; b.surVoile = surVoile;
        if (!surVoile) { [[b.p1, 0], [b.p2, b.L]].forEach(function (x) { if (ap.some(function (a) { return Math.abs(a.s - x[1]) < 0.5; })) return; var vv = null, bd = 1e9; voilesJ.forEach(function (v) { var d = distSeg(x[0], v.p1, v.p2); if (d.d <= v.el.e / 2 + tolA && d.d < bd) { bd = d.d; vv = v; } }); if (vv) ap.push({ type: 'voile', id: vv.id, nom: vv.el.nom, s: x[1] }); }); }
      });
      /* poutre sur poutre (appui d'extrémité) : ordre de calcul, secondaires d'abord */
      poutres.forEach(function (b) { if (b.surVoile) return; [[b.p1, 0], [b.p2, b.L]].forEach(function (x) { if (b.supp.some(function (a) { return Math.abs(a.s - x[1]) < 0.5; })) return; var pp = null, bd = 1e9; poutres.forEach(function (o) { if (o === b) return; var d = distSeg(x[0], o.p1, o.p2); if (d.d <= Math.max(tolA, o.el.bw / 2 + 0.05) && d.t > 0.2 && d.t < o.L - 0.2 && d.d < bd) { bd = d.d; pp = { o: o, t: d.t }; } }); if (pp) b.supp.push({ type: 'poutre', id: pp.o.id, nom: pp.o.el.nom, s: x[1], t: pp.t, o: pp.o }); }); });
      /* charges ponctuelles reportées sur les poutres (poteau sans poteau en dessous) */
      ponctuelles.forEach(function (pt) {
        var best = null, bd = 1e9; poutres.forEach(function (b) { var d = distSeg(pt.pos, b.p1, b.p2); if (d.d <= Math.max(tolA, b.el.bw / 2 + 0.1) && d.d < bd) { bd = d.d; best = { b: b, t: Math.max(0, Math.min(b.L, d.t)) }; } });
        if (best) { best.b.pts.push({ from: pt.from, part: pt.part, s: best.t }); return; }
        var vb = null; voilesJ.forEach(function (v) { var d = distSeg(pt.pos, v.p1, v.p2); if (d.d <= v.el.e / 2 + tolA && (!vb || d.d < vb.d)) vb = { v: v, d: d.d }; }); if (vb) { vert[vb.v.id].aboveRows.push({ from: pt.from, part: pt.part, repris: true }); return; }
        var rr = pt.from.pied; nonReprise.push({ niv: niv.nom, nom: pt.from.el.nom, G: rr.G * pt.part, Q: rr.Qtot * pt.part, txt: pt.from.el.nom + ' (' + niveaux[pt.from.j].nom + ') : aucun poteau, poutre ni voile en dessous : charge non reprise' }); NR.avert.push(pt.from.el.nom + ' (' + niveaux[pt.from.j].nom + ') ne repose sur aucun élément du niveau ' + niv.nom + ' : sa charge n’est pas reprise.');
      });
      /* tri : une poutre secondaire est calculée avant la poutre qui la porte */
      var ordrePoutres = [], vus = {}, vis = {}, portees = {};
      poutres.forEach(function (b) { b.supp.forEach(function (a) { if (a.type === 'poutre' && a.o) (portees[a.o.id] = portees[a.o.id] || []).push(b); }); });
      function visite(b) { if (vus[b.id] || vis[b.id]) return; vis[b.id] = 1; arr(portees[b.id]).forEach(visite); vis[b.id] = 0; vus[b.id] = 1; ordrePoutres.push(b); }
      poutres.forEach(visite);
      /* parts de dalle sur chaque poutre ; charges ; réactions */
      var cellsBy = {}; panneaux.forEach(function (pan) { pan.cells.forEach(function (c) { (cellsBy[c.support] = cellsBy[c.support] || []).push({ pan: pan, cell: c }); }); });
      var pointsVers = {};
      ordrePoutres.forEach(function (b) {
        var e = b.el, shares = arr(cellsBy[b.id]), ux = (b.p2[0] - b.p1[0]) / b.L, uy = (b.p2[1] - b.p1[1]) / b.L;
        var hdalle = 0; shares.forEach(function (s) { hdalle = Math.max(hdalle, s.pan.e); }); if (!hdalle) hdalle = P.ePlancherDef;
        var ppU = e.bw * Math.max(0, e.hh - hdalle) * rho, items = [];
        shares.forEach(function (s) { items.push({ k: 'dalle', lib: s.pan.nom, usageId: s.pan.usage, aire: s.cell.aire, G: s.cell.aire * s.pan.g, Q: s.cell.aire * s.pan.q, g: s.pan.g, q: s.pan.q, gPP: s.pan.gPP, gFin: s.pan.gFin, gCl: s.pan.gCl, e: s.pan.e, usage: s.pan.usageNom, toit: s.pan.toit, poly: s.cell.poly }); });
        items.push({ k: 'pp', lib: 'Poids propre de la poutre', L: b.L, bw: e.bw, hh: e.hh, hd: hdalle, G: ppU * b.L, Q: 0, u: ppU });
        b.murs.forEach(function (m) { items.push({ k: 'mur', lib: m.el.nom + ' (mur non porteur)', G: m.G, Q: 0, L: m.el.L, ee: m.el.e, H: m.el.H }); });
        (b.pts || []).forEach(function (p) { var rr = p.from.pied; items.push({ k: 'ponct', lib: p.from.el.nom + ' (' + niveaux[p.from.j].nom + ')', G: rr.G * p.part, Q: rr.Qtot * p.part, s: p.s, from: p.from.el.id, part: p.part }); });
        (pointsVers[b.id] || []).forEach(function (p) { items.push(p); });
        var Gt = 0, Qt = 0; items.forEach(function (it) { Gt += it.G; Qt += it.Q; });
        var res = { id: b.id, nom: e.nom, niv: niv.id, nivNom: niv.nom, L: b.L, bw: e.bw, hh: e.hh, items: items, G: Gt, Q: Qt, appuis: [], supposes: e.supposes, origine: e.origine, p1: b.p1, p2: b.p2 };
        var supp = b.supp.slice().sort(function (x, y) { return x.s - y.s; });
        if (b.surVoile) { var rv = { type: 'voile', id: b.surVoile.id, nom: b.surVoile.el.nom, s: 0, k: 1, G0: Gt, Q0: Qt, G: Gt, Q: Qt }; res.appuis.push(rv); res.surVoile = true; (vert[b.surVoile.id].floorIn = vert[b.surVoile.id].floorIn || []).push({ k: 'poutre', b: res, rv: rv, G: Gt, Q: Qt, Qtoit: items.reduce(function (a, it) { return a + (it.toit ? it.Q : 0); }, 0) }); NR.poutres.push(res); return; }
        if (!supp.length) { nonReprise.push({ niv: niv.nom, nom: e.nom, G: Gt, Q: Qt, txt: lbl('Poutre', e.nom) + ' (' + niv.nom + ') : aucun appui reconnu : charge non reprise' }); NR.avert.push(lbl('Poutre', e.nom) + ' : aucun appui reconnu (poteau, voile ou poutre) : sa charge n’est reprise par aucun élément.'); res.sansAppui = true; NR.poutres.push(res); return; }
        /* répartition le long de la poutre : bandes, puis appui par appui (règle du levier) */
        var NB = Math.max(10, Math.min(80, Math.ceil(b.L / 0.2))), d = b.L / NB, cumG = new Array(NB).fill(0), cumQ = new Array(NB).fill(0), cumT = new Array(NB).fill(0), ptsL = [], bi;
        items.forEach(function (it) {
          if (it.k === 'dalle') { for (bi = 0; bi < NB; bi++) { var s0 = bi * d, s1 = s0 + d, o0 = b.p1[0] + ux * s0, o1 = b.p1[1] + uy * s0, c = couper(couper(it.poly, -ux, -uy, -(ux * b.p1[0] + uy * b.p1[1] + s0)), ux, uy, ux * b.p1[0] + uy * b.p1[1] + s1); var ar = c.length >= 3 ? Math.abs(airePoly(c)) : 0; cumG[bi] += ar * it.g; cumQ[bi] += ar * it.q; if (it.toit) cumT[bi] += ar * it.q; } }
          else if (it.k === 'ponct') ptsL.push({ s: it.s, G: it.G, Q: it.Q, from: it.from, t: it.Q && it.toit ? it.Q : 0 });
          else if (it.k === 'pointe') ptsL.push({ s: it.s, G: it.G, Q: it.Q, from: it.from });
          else { for (bi = 0; bi < NB; bi++) cumG[bi] += it.G / NB; }
        });
        var ss = supp.map(function (a) { return a.s; }), R = ss.map(function () { return { G: 0, Q: 0, T: 0 }; });
        function lever(s, G, Q, T) { var i; if (ss.length === 1) { R[0].G += G; R[0].Q += Q; R[0].T += T; return; } if (s <= ss[0]) { R[0].G += G; R[0].Q += Q; R[0].T += T; return; } if (s >= ss[ss.length - 1]) { var l = ss.length - 1; R[l].G += G; R[l].Q += Q; R[l].T += T; return; } for (i = 0; i + 1 < ss.length; i++) { if (s >= ss[i] && s <= ss[i + 1]) { var sp = ss[i + 1] - ss[i], w2 = sp < 1e-6 ? 0.5 : (s - ss[i]) / sp; R[i].G += G * (1 - w2); R[i].Q += Q * (1 - w2); R[i].T += T * (1 - w2); R[i + 1].G += G * w2; R[i + 1].Q += Q * w2; R[i + 1].T += T * w2; return; } } }
        for (bi = 0; bi < NB; bi++) lever(bi * d + d / 2, cumG[bi], cumQ[bi], cumT[bi]); ptsL.forEach(function (p) { lever(p.s, p.G, p.Q, 0); });
        var nSp = ss.length - 1, kk = ss.map(function (x, i) { if (!P.continuite || i === 0 || i === ss.length - 1) return 1; if (nSp === 2) return P.kInter2; if (i === 1 || i === ss.length - 2) return P.kInterN; return 1; });
        supp.forEach(function (a, i) { var rv = { type: a.type, id: a.id, nom: a.nom, s: a.s, k: kk[i], G0: R[i].G, Q0: R[i].Q, G: R[i].G * kk[i], Q: R[i].Q * kk[i], Qtoit: R[i].T * kk[i] }; res.appuis.push(rv);
          if (a.type === 'poteau' || a.type === 'voile') (vert[a.id].floorIn = vert[a.id].floorIn || []).push({ k: 'poutre', b: res, rv: rv, G: rv.G, Q: rv.Q, Qtoit: rv.Qtoit });
          else if (a.type === 'poutre') { var tg = a.o; (pointsVers[tg.id] = pointsVers[tg.id] || []).push({ k: 'pointe', lib: e.nom + ' (poutre secondaire)', G: rv.G, Q: rv.Q, s: a.t, from: e.id }); }
        });
        res.nSp = nSp; if (supp.length === 1) { res.avert = lbl('Poutre', e.nom) + ' : un seul appui reconnu (porte-à-faux ou appui manquant) : à vérifier.'; NR.avert.push(res.avert); }
        NR.poutres.push(res);
      });
      /* dalles sur voiles et poteaux directement */
      panneaux.forEach(function (pan) { pan.cells.forEach(function (c) { if (c.kind === 'voile' || c.kind === 'poteau') { var v = vert[c.support]; if (!v) return; (v.floorIn = v.floorIn || []).push({ k: 'dalle', pan: pan, cell: c, G: c.aire * pan.g, Q: c.aire * pan.q, Qtoit: pan.toit ? c.aire * pan.q : 0 }); } }); });
      /* totaux par poteau ou voile */
      vj.forEach(function (e) {
        var v = vert[e.id]; if (!v) return; var G = 0, Qfl = 0, Qt = 0, nq = 0, lignes = [];
        if (!arr(v.floorIn).length && !arr(v.aboveRows).length && sys.dalles.length) NR.avert.push(e.nom + ' : aucune poutre ni dalle ne s’appuie sur cet élément : seul son poids propre est compté (appui ponctuel intérieur d’une dalle sans poutre non pris en compte), à vérifier.');
        var upG = 0, upQfl = 0, upQt = 0;
        arr(v.floorIn).forEach(function (f) {
          if (f.k === 'poutre') { var b = f.b; lignes.push({ k: 'poutre', lib: (/^poutre/i.test(b.nom) ? '' : 'Poutre ') + b.nom + (b.surVoile ? ' (portée par le voile)' : ''), ref: b.id, k2: f.rv.k, G0: f.rv.G0, Q0: f.rv.Q0, G: f.G, Q: f.Q, Qtoit: f.Qtoit || 0, formule: 'réaction d’appui' + (f.rv.k !== 1 ? ' × ' + fr(f.rv.k, 2) + ' (continuité)' : '') }); G += f.G; if (f.Qtoit && P.toitureHors) { Qt += f.Qtoit; Qfl += f.Q - f.Qtoit; } else Qfl += f.Q; }
          else { lignes.push({ k: 'dalle', lib: 'Dalle ' + f.pan.nom + ' (zone d’influence)', aire: f.cell.aire, g: f.pan.g, q: f.pan.q, G: f.G, Q: f.Q, Qtoit: f.Qtoit, formule: fr(f.cell.aire, 2) + ' m² × ' + fr(f.pan.g, 2) + ' kN/m²' }); G += f.G; if (f.Qtoit && P.toitureHors) Qt += f.Qtoit; else Qfl += f.Q; }
        });
        var Qflo = Qfl, nOwn = 0; if (Qflo > 1e-9 || (Qt > 1e-9 && !P.toitureHors)) nOwn = 1; if (Qt > 1e-9 && P.toitureHors && Qflo <= 1e-9) nOwn = 0;
        v.head = { G: G, Qfl: Qfl, Qt: Qt }; v.nOwn = nOwn;
        /* poids propre */
        var pp, ppF;
        if (e.type === 'poteau') { pp = e.b * e.h * e.H * rho; ppF = fr(e.b, 2) + ' × ' + fr(e.h, 2) + ' m × ' + fr(e.H, 2) + ' m × ' + fr(rho, 1) + ' kN/m³'; }
        else { pp = e.e * e.H * e.L * rho; ppF = fr(e.e, 2) + ' × ' + fr(e.H, 2) + ' × ' + fr(e.L, 2) + ' m × ' + fr(rho, 1) + ' kN/m³'; }
        v.pp = { G: pp, formule: ppF };
        /* report des niveaux supérieurs */
        var nqUp = 0, psiUp = 0, rep = [];
        arr(v.aboveRows).forEach(function (r) { var u = r.from, f = u.pied, part = r.part; upG += f.G * part; upQfl += f.Qfl * part; upQt += f.Qt * part; nqUp = Math.max(nqUp, f.nq); psiUp = Math.max(psiUp, f.psi || 0); rep.push({ k: 'report', lib: 'Report du niveau ' + niveaux[u.j].nom + ' (' + u.el.nom + ')', ref: u.el.id, part: part, G: f.G * part, Q: (f.Qfl + f.Qt) * part, Qfl: f.Qfl * part, Qt: f.Qt * part, nq: f.nq }); });
        v.rep = rep;
        var Gc = G + pp + upG, Qflc = Qfl + upQfl, Qtc = Qt + upQt, nqc = nqUp + nOwn;
        /* ψ0 : celui de l'usage le plus chargé rencontré (sens de la sécurité : le plus élevé) */
        var psiHere = 0; arr(v.floorIn).forEach(function (f) { if (f.k === 'dalle') psiHere = Math.max(psiHere, T[f.pan.usage] ? T[f.pan.usage].psi0 : 0.7); else if (f.b) f.b.items.forEach(function (it) { if (it.k === 'dalle' && it.usageId && T[it.usageId]) psiHere = Math.max(psiHere, T[it.usageId].psi0); }); });
        var psi = Math.max(psiHere, psiUp) || 0.7, psiEff = P.psi0 != null ? P.psi0 : psi, alpha = 1, mode = P.degMode;
        if (mode === 'en1991') alpha = nqc > 2 ? (2 + (nqc - 2) * psiEff) / nqc : 1; else if (mode === 'bael') alpha = nqc >= P.seuilBael ? (3 + nqc) / (2 * nqc) : 1; else if (mode === 'saisie') { var sv = P.alphaSaisi && P.alphaSaisi[niv.id]; alpha = sv != null && isFinite(+sv) ? Math.max(0.3, Math.min(1, +sv)) : 1; }
        var Qred = Qtc + alpha * Qflc, QtotBrut = Qtc + Qflc;
        v.pied = { G: Gc, Qfl: Qflc, Qt: Qtc, nq: nqc, psi: psi, alpha: alpha, Qred: Qred, Qtot: QtotBrut, ELU: gG * Gc + gQ * Qred, ELS: Gc + Qred, ELUsd: gG * Gc + gQ * QtotBrut, tete: { G: G + upG, Q: Qfl + Qt + upQfl + upQt } };
        v.lignes = lignes.concat(rep); v.psiEff = psiEff; v.mode = mode;
      });
    }
    /* assemblage du résultat par poteau / voile : du dernier niveau aux fondations */
    var verticaux = [];
    Object.keys(vert).forEach(function (id) { var v = vert[id]; if (!v.pied) return; verticaux.push(v); });
    /* chaînes : un élément « tête » n'a aucun élément au-dessus qui le charge ; sa chaîne descend par les appariements */
    var dessous = {}; verticaux.forEach(function (u) { var m = chercherEnDessous(u, u.j); if (m && m.length) dessous[u.el.id] = m.map(function (x) { return x.w.id; }); });
    var estSousUn = {}; Object.keys(dessous).forEach(function (id) { dessous[id].forEach(function (w) { estSousUn[w] = true; }); });
    var fond = []; arr(S.elements).forEach(function (e) { if (e.type === 'fondation' && nIdx[e.niv] != null) fond.push(e); });
    verticaux.forEach(function (v) {
      var e = v.el, chain = [], cur = v, g2 = 0; var vus2 = {}; chain.push(cur); while (dessous[cur.el.id] && g2++ < 60) { var nx = vert[dessous[cur.el.id][0]]; if (!nx || vus2[nx.el.id]) break; vus2[nx.el.id] = 1; chain.push(nx); cur = nx; }
      v.chaine = chain.map(function (x) { return x.el.id; });
      var bas = chain[chain.length - 1], fd = null; if (bas) { var bp = bas.el.type === 'poteau' ? bas.el.c : [(bas.el.p1[0] + bas.el.p2[0]) / 2, (bas.el.p1[1] + bas.el.p2[1]) / 2]; fond.forEach(function (f) { var ok = f.pts ? distPoly(bp, f.pts) <= 0.3 : (f.c && Math.hypot(f.c[0] - bp[0], f.c[1] - bp[1]) <= 0.5); if (ok && !fd) fd = f; }); }
      v.fondation = fd ? { id: fd.id, nom: fd.nom, b: fd.b, h: fd.h } : null;
    });
    resNiveaux.forEach(function (n) { n.avert.forEach(function (w) { avert.push(w); }); });
    var elemRes = verticaux.map(function (v) {
      var e = v.el, nv = niveaux[v.j];
      return { id: e.id, type: e.type, nom: e.nom, niv: e.niv, nivNom: nv.nom, j: v.j, c: e.c || null, p1: e.p1 || null, p2: e.p2 || null, b: e.b, h: e.h, e: e.e, H: e.H, L: e.L, supposes: e.supposes, origine: e.origine,
        lignes: v.lignes, pp: v.pp, head: v.head, pied: v.pied, aboveRows: v.rep, chaine: v.chaine, fondation: v.fondation, psiEff: v.psiEff, mode: v.mode };
    });
    elemRes.sort(function (a, b) { return b.j - a.j || String(a.nom).localeCompare(String(b.nom), 'fr', { numeric: true }); });
    var tete = elemRes.filter(function (r) { return !estSousUn[r.id]; });
    /* fondations : charge à la base de chaque chaîne */
    var bases = elemRes.filter(function (r) { return !dessous[r.id] && !(vert[r.id] && vert[r.id].transfere); }).map(function (r) { return { id: r.id, nom: r.nom, niv: r.nivNom, N_ELU: r.pied.ELU, N_ELS: r.pied.ELS, fondation: r.fondation }; });
    var totalG = 0, totalQ = 0; bases.forEach(function (b) { var r = elemRes.find(function (x) { return x.id === b.id; }); totalG += r.pied.G; totalQ += r.pied.Qtot; });
    return { params: P, usages: T, niveaux: niveaux, niveauxRes: resNiveaux.sort(function (a, b) { return b.j - a.j; }), elements: elemRes, tetes: tete.map(function (r) { return r.id; }), bases: bases, info: info, avertissements: avert.concat(nonReprise.map(function (n) { return n.txt; })), nonReprise: nonReprise, hors: hors.map(function (h) { return h.id; }), total: { G: totalG, Q: totalQ } };
  }

  var API = { PARAMS: PARAMS, CHOIX: CHOIX, USAGES: USAGES, paramsDef: paramsDef, paramsFusion: paramsFusion, paramsSaisis: paramsSaisis, usagesTable: usagesTable, qEff: qEff, devinerUsage: devinerUsage, usagesProposes: usagesProposes,
    lireMaquette: lireMaquette, importsMaquette: importsMaquette, lireDocument: lireDocument, calculer: calculer, fr: fr, esc: esc, r2: r2, clone: clone,
    geo: { airePoly: airePoly, couper: couper, centroide: centroide, dansPoly: dansPoly, distSeg: distSeg, rectOriente: rectOriente, cellulesLignes: cellulesLignes, cellulesPoints: cellulesPoints, decouperPanneaux: decouperPanneaux, bboxPoly: bboxPoly, antihoraire: antihoraire, distPoly: distPoly } };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.DescenteCalc = API;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
/*DESCENTE-CALC-END*/
