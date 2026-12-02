/*DESCENTE-DESSIN-BEGIN*/
/* Descente de charge : schémas en SVG compact (plan par niveau avec zones d'influence et limites de coupure, coupe de cheminement des charges, arbre de descente).
   Fonctions pures : elles reçoivent le résultat de DescenteCalc.calculer et rendent une chaîne SVG. Les coordonnées sont calculées directement en pixels
   (échelle s en px par mètre) : textes et traits gardent la même taille à l'écran quel que soit le zoom ; le zoom re-dessine simplement le schéma.
   Cotation : « nom = valeur unité », étiquettes sans fond, aucune étiquette ne recouvre une autre (placement par essais, sinon renvoi par numéro). */
(function (root) {
  'use strict';
  var C = (typeof require === 'function' && typeof module !== 'undefined') ? require('./descente-calc.js') : root.DescenteCalc;
  var fr = C.fr, esc = C.esc, G = C.geo;
  var PAL = ['#D9480F', '#1C7ED6', '#2F9E44', '#9C36B5', '#E8A200', '#0C8599', '#8D6E63', '#D6336C'];
  var cptSvg = 0;
  function r1(v) { return Math.round(v * 10) / 10; }
  function arr(a) { return Array.isArray(a) ? a : []; }
  /* ---- placement d'étiquettes sans chevauchement ---- */
  function Placeur() { this.l = []; }
  Placeur.prototype.libre = function (b) { for (var i = 0; i < this.l.length; i++) { var o = this.l[i]; if (b[0] < o[2] + 3 && b[2] > o[0] - 3 && b[1] < o[3] + 2 && b[3] > o[1] - 2) return false; } return true; };
  Placeur.prototype.poser = function (b) { this.l.push(b); };
  Placeur.prototype.texte = function (txt, x, y, o) {
    /* x, y : point d'ancrage ; essaie de décaler si occupé ; renvoie '' si rien n'est libre */
    o = o || {}; var fs = o.fs || 11, w = String(txt).length * fs * 0.56 + 2, h = fs + 2, anc = o.anchor || 'middle', lim = o.W || 0, essais = o.essais || [[0, 0], [0, -h], [0, h], [w * 0.6, 0], [-w * 0.6, 0], [0, -2 * h], [0, 2 * h]], i;
    for (i = 0; i < essais.length; i++) {
      var cx = x + essais[i][0], cy = y + essais[i][1], x0 = anc === 'start' ? cx : (anc === 'end' ? cx - w : cx - w / 2);
      if (lim) { if (x0 < 4) x0 = 4; if (x0 + w > lim - 4) x0 = lim - 4 - w; }
      var b = [x0, cy - h / 2, x0 + w, cy + h / 2]; if (this.libre(b)) { this.poser(b); var xx = r1(x0 + w / 2), yy = r1(cy + fs * 0.35), halo = o.cls ? '<text x="' + xx + '" y="' + yy + '" text-anchor="middle" class="dsT dsHalo ' + o.cls + '" style="font-size:' + fs + 'px">' + esc(txt) + '</text>' : ''; return halo + '<text x="' + xx + '" y="' + yy + '" text-anchor="middle" class="dsT' + (o.cls ? ' ' + o.cls : '') + '" style="font-size:' + fs + 'px"' + (o.fill ? ' fill="' + o.fill + '"' : '') + '>' + esc(txt) + '</text>'; }
    }
    return '';
  };
  function boite(niv, res) {
    var x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18, ext = function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); };
    arr(niv.panneaux).forEach(function (p) { p.poly.forEach(ext); });
    arr(niv.poutres).forEach(function (b) { ext(b.p1); ext(b.p2); });
    arr(res.elements).forEach(function (e) { if (e.j !== niv.j) return; if (e.c) ext(e.c); if (e.p1) { ext(e.p1); ext(e.p2); } });
    if (x0 > x1) return null; return [x0, y0, x1, y1];
  }
  function ajuste(bb, W, H, marge) { var m = marge || { g: 60, d: 70, h: 24, b: 64 }, dx = Math.max(bb[2] - bb[0], 0.5), dy = Math.max(bb[3] - bb[1], 0.5), s = Math.min((W - m.g - m.d) / dx, (H - m.h - m.b) / dy); return { s: s, ox: m.g + (W - m.g - m.d - dx * s) / 2 - bb[0] * s, oy: H - m.b - (H - m.h - m.b - dy * s) / 2 + bb[1] * s, W: W, H: H }; }
  function X(v, x) { return v.ox + x * v.s; }
  function Y(v, y) { return v.oy - y * v.s; }
  function pts(v, p) { return p.map(function (q) { return r1(X(v, q[0])) + ',' + r1(Y(v, q[1])); }).join(' '); }
  function defs(id) { return '<defs>' + PAL.map(function (c, i) { return '<pattern id="' + id + 'h' + i + '" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(' + (45 + i * 15) + ')"><line x1="0" y1="0" x2="0" y2="7" stroke="' + c + '" stroke-width="1.6" opacity=".75"/></pattern>'; }).join('') + '<marker id="' + id + 'a" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="currentColor"/></marker></defs>'; }
  var CSS_NOTE = '';
  /* ---- cote horizontale ou verticale : lignes d'attache, ligne de cote, texte « nom = valeur unité » ---- */
  function cote(v, pl, dir, a, b, off, nom, val) {
    var s = '', txt = nom + ' = ' + fr(val, 2) + ' m';
    if (dir === 'h') { var y = Y(v, off.y) + off.dy, xa = X(v, a), xb = X(v, b); s += '<g class="dsCote"><line x1="' + r1(xa) + '" y1="' + r1(Y(v, off.y) - 3) + '" x2="' + r1(xa) + '" y2="' + r1(y + 4) + '"/><line x1="' + r1(xb) + '" y1="' + r1(Y(v, off.y) - 3) + '" x2="' + r1(xb) + '" y2="' + r1(y + 4) + '"/><line x1="' + r1(xa) + '" y1="' + r1(y) + '" x2="' + r1(xb) + '" y2="' + r1(y) + '"/><line x1="' + r1(xa - 3) + '" y1="' + r1(y + 3) + '" x2="' + r1(xa + 3) + '" y2="' + r1(y - 3) + '"/><line x1="' + r1(xb - 3) + '" y1="' + r1(y + 3) + '" x2="' + r1(xb + 3) + '" y2="' + r1(y - 3) + '"/></g>'; var w = txt.length * 6.2; s += (xb - xa >= w * 0.8 ? pl.texte(txt, (xa + xb) / 2, y - 7, { fs: 11, essais: [[0, 0]] }) : pl.texte(txt, (xa + xb) / 2, y + 11, { fs: 11, essais: [[0, 0], [0, 13], [0, 26]] })); }
    else { var xx = X(v, off.x) + off.dx, ya = Y(v, a), yb = Y(v, b); s += '<g class="dsCote"><line x1="' + r1(X(v, off.x) + 3) + '" y1="' + r1(ya) + '" x2="' + r1(xx + 4) + '" y2="' + r1(ya) + '"/><line x1="' + r1(X(v, off.x) + 3) + '" y1="' + r1(yb) + '" x2="' + r1(xx + 4) + '" y2="' + r1(yb) + '"/><line x1="' + r1(xx) + '" y1="' + r1(ya) + '" x2="' + r1(xx) + '" y2="' + r1(yb) + '"/><line x1="' + r1(xx - 3) + '" y1="' + r1(ya + 3) + '" x2="' + r1(xx + 3) + '" y2="' + r1(ya - 3) + '"/><line x1="' + r1(xx - 3) + '" y1="' + r1(yb + 3) + '" x2="' + r1(xx + 3) + '" y2="' + r1(yb - 3) + '"/></g>'; var my = (ya + yb) / 2; s += '<text transform="rotate(-90 ' + r1(xx + 12) + ' ' + r1(my) + ')" x="' + r1(xx + 12) + '" y="' + r1(my + 4) + '" text-anchor="middle" class="dsT" style="font-size:11px">' + esc(txt) + '</text>'; pl.poser([xx + 4, Math.min(ya, yb), xx + 20, Math.max(ya, yb)]); }
    return s;
  }
  function distincts(v0, tol) { var s = v0.slice().sort(function (a, b) { return a - b; }), o = []; s.forEach(function (x) { if (!o.length || x - o[o.length - 1] > tol) o.push(x); }); return o; }
  var LET = 'abcdefghijklmnopqrstuvwxyz';

  /* ================= plan d'un niveau ================= */
  /* res : résultat de calculer ; j : indice du niveau dont les poteaux et voiles portent le plancher dessiné ; opts : {W,H,vue:{s,ox,oy}, sel, valeurs, id} */
  function planNiveau(res, j, opts) {
    opts = opts || {}; var niv = res.niveauxRes.filter(function (n) { return n.j === j; })[0]; if (!niv) return { svg: '', vue: null };
    var W = opts.W || 800, H = opts.H || 520, bb = boite(niv, res); if (!bb) return { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '"><text x="20" y="30" class="dsT">Aucun élément à dessiner à ce niveau.</text></svg>', vue: null };
    var v = opts.vue || ajuste(bb, W, H), pl = new Placeur(), id = opts.id || ('ds' + (++cptSvg)), out = [], supIdx = {}, ns = 0;
    function idxSup(k) { if (supIdx[k] == null) supIdx[k] = (ns++) % PAL.length; return supIdx[k]; }
    var nomDe = {}; arr(res.elements).forEach(function (e) { nomDe[e.id] = e.nom; }); arr(niv.poutres).forEach(function (b) { nomDe[b.id] = b.nom; });
    /* contour des dalles + zones hachurées */
    niv.panneaux.forEach(function (p) {
      out.push('<polygon points="' + pts(v, p.poly) + '" class="dsDalle"/>');
      if (!opts.sansZones) p.cells.forEach(function (c) { var k = idxSup(c.support); out.push('<polygon points="' + pts(v, c.poly) + '" fill="url(#' + id + 'h' + k + ')" class="dsZone" data-sup="' + esc(c.support) + '"' + (opts.sel && opts.sel === c.support ? ' data-sel="1"' : '') + '/>'); out.push('<polygon points="' + pts(v, c.poly) + '" class="dsCoupure" fill="none" style="stroke:' + PAL[k] + '"/>'); });
    });
    /* poutres */
    niv.poutres.forEach(function (b) { var k = idxSup(b.id); out.push('<line x1="' + r1(X(v, b.p1[0])) + '" y1="' + r1(Y(v, b.p1[1])) + '" x2="' + r1(X(v, b.p2[0])) + '" y2="' + r1(Y(v, b.p2[1])) + '" class="dsPoutre' + (opts.sel === b.id ? ' sel' : '') + '" style="stroke-width:' + Math.max(2, Math.min(7, b.bw * v.s)) + 'px" data-id="' + esc(b.id) + '"/>'); });
    /* voiles, poteaux */
    var els = res.elements.filter(function (e) { return e.j === j; });
    els.forEach(function (e) {
      if (e.type === 'voile') { out.push('<line x1="' + r1(X(v, e.p1[0])) + '" y1="' + r1(Y(v, e.p1[1])) + '" x2="' + r1(X(v, e.p2[0])) + '" y2="' + r1(Y(v, e.p2[1])) + '" class="dsVoile' + (opts.sel === e.id ? ' sel' : '') + '" style="stroke-width:' + Math.max(4, Math.min(12, e.e * v.s)) + 'px" data-id="' + esc(e.id) + '"/>'); }
      else { var w = Math.max(8, e.b * v.s), h = Math.max(8, e.h * v.s); out.push('<rect x="' + r1(X(v, e.c[0]) - w / 2) + '" y="' + r1(Y(v, e.c[1]) - h / 2) + '" width="' + r1(w) + '" height="' + r1(h) + '" class="dsPoteau' + (opts.sel === e.id ? ' sel' : '') + '" data-id="' + esc(e.id) + '"/>'); }
    });
    /* cotes : entraxes des poteaux, voiles et extrémités de poutres */
    var xs = [], ys = []; els.forEach(function (e) { if (e.type === 'voile') { xs.push(e.p1[0], e.p2[0]); ys.push(e.p1[1], e.p2[1]); } else { xs.push(e.c[0]); ys.push(e.c[1]); } }); niv.poutres.forEach(function (b) { xs.push(b.p1[0], b.p2[0]); ys.push(b.p1[1], b.p2[1]); });
    var gx = distincts(xs, 0.25), gy = distincts(ys, 0.25), cot = [];
    gx.slice(0, 40).forEach(function (x, i) { if (i === 0) return; cot.push(cote(v, pl, 'h', gx[i - 1], x, { y: bb[1], dy: 22 }, LET[(i - 1) % 26], x - gx[i - 1])); });
    if (gx.length > 2) cot.push(cote(v, pl, 'h', gx[0], gx[gx.length - 1], { y: bb[1], dy: 40 }, 'Lx', gx[gx.length - 1] - gx[0]));
    gy.slice(0, 40).forEach(function (y, i) { if (i === 0) return; cot.push(cote(v, pl, 'v', gy[i - 1], y, { x: bb[2], dx: 22 }, LET[(i - 1) % 26].toUpperCase(), y - gy[i - 1])); });
    if (gy.length > 2) cot.push(cote(v, pl, 'v', gy[0], gy[gy.length - 1], { x: bb[2], dx: 42 }, 'Ly', gy[gy.length - 1] - gy[0]));
    /* étiquettes : poteaux et voiles (nom, N ELU), poutres (nom), zones (surface) */
    var lab = [], nm = function (t) { t = String(t).replace(/^.*— /, ''); res.niveaux.forEach(function (n) { var suf = ' ' + n.nom; if (t.length > suf.length && t.slice(-suf.length) === suf) t = t.slice(0, -suf.length); }); return t; };
    els.forEach(function (e) { var cx = e.type === 'voile' ? (e.p1[0] + e.p2[0]) / 2 : e.c[0], cy = e.type === 'voile' ? (e.p1[1] + e.p2[1]) / 2 : e.c[1], tx = (opts.valeurs && !opts.sansZones ? nm(e.nom) + ' : ' + fr(e.pied.ELU, 0) + ' kN' : nm(e.nom)); lab.push(pl.texte(tx, X(v, cx), Y(v, cy) - 13, { fs: 11, W: W, cls: 'dsB', essais: [[0, 0], [0, 14], [0, -14], [38, 0], [-38, 0], [0, 28]] })); });
    niv.poutres.forEach(function (b) { var mx = (b.p1[0] + b.p2[0]) / 2, my = (b.p1[1] + b.p2[1]) / 2; lab.push(pl.texte(nm(b.nom), X(v, mx), Y(v, my) - 8, { fs: 10, W: W, cls: 'dsP', essais: [[0, 0], [0, 12], [0, -12], [30, 0], [-30, 0]] })); });
    if (!opts.sansZones) niv.panneaux.forEach(function (p) { p.cells.forEach(function (c) { var ct = G.centroide(c.poly); lab.push(pl.texte(fr(c.aire, 2) + ' m²', X(v, ct[0]), Y(v, ct[1]), { fs: 10, W: W, cls: 'dsA', essais: [[0, 0], [0, 12], [0, -12], [26, 0], [-26, 0]] })); }); });
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" class="dsSvg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="Plan du niveau ' + esc(niv.niv.nom) + '">' + defs(id) + out.join('') + cot.join('') + lab.join('') + '</svg>';
    return { svg: svg, vue: v, bb: bb, supports: Object.keys(supIdx).map(function (k) { return { id: k, nom: nm(nomDe[k] || k), c: PAL[supIdx[k]] }; }) };
  }

  /* ================= coupe : cheminement des charges d'un poteau ou d'un voile ================= */
  function coupe(res, id, opts) {
    opts = opts || {}; var W = opts.W || 760, H = opts.H || 520, e0 = res.elements.filter(function (e) { return e.id === id; })[0]; if (!e0) return { svg: '' };
    var chaine = e0.chaine.map(function (i) { return res.elements.filter(function (e) { return e.id === i; })[0]; }).filter(Boolean), n = chaine.length;
    var haut = 60, bas = 70, gh = (H - haut - bas) / Math.max(n, 1), cx = 330, lw = 46, uid = 'dc' + (++cptSvg), out = [], pl = new Placeur();
    out.push(defs(uid));
    chaine.forEach(function (e, i) {
      var y0 = haut + i * gh, y1 = y0 + gh, pied = e.pied, tete = pied.tete;
      out.push('<rect x="' + (cx - lw / 2) + '" y="' + r1(y0 + 14) + '" width="' + lw + '" height="' + r1(gh - 14) + '" class="dsPoteau"/>');
      out.push('<line x1="' + (cx - 150) + '" y1="' + r1(y0 + 14) + '" x2="' + (cx + 150) + '" y2="' + r1(y0 + 14) + '" class="dsPlancher"/>');
      var gl = e.lignes.filter(function (l) { return l.k === 'poutre' || l.k === 'dalle'; }), Gf = gl.reduce(function (a, l) { return a + l.G; }, 0), Qf = gl.reduce(function (a, l) { return a + l.Q; }, 0);
      out.push('<line x1="' + (cx - 100) + '" y1="' + r1(y0 - 6) + '" x2="' + (cx - 100) + '" y2="' + r1(y0 + 12) + '" class="dsFl" marker-end="url(#' + uid + 'a)"/>');
      out.push(pl.texte('plancher : G = ' + fr(Gf, 1) + ' kN, Q = ' + fr(Qf, 1) + ' kN', cx - 110, y0 + 4, { fs: 11, cls: 'dsA', anchor: 'end', essais: [[0, 0]] }));
      out.push(pl.texte(e.nivNom + ' · ' + (e.type === 'poteau' ? fr(e.b * 100, 0) + ' × ' + fr(e.h * 100, 0) + ' cm' : 'voile ' + fr(e.e * 100, 0) + ' cm'), cx + lw, y0 + 14 + (gh - 14) / 2 - 8, { fs: 11, cls: 'dsB', anchor: 'start', essais: [[0, 0]] }));
      out.push(pl.texte('N ELU = ' + fr(pied.ELU, 1) + ' kN (' + fr(pied.ELU / 10, 2) + ' t)', cx + lw, y0 + 14 + (gh - 14) / 2 + 8, { fs: 11, anchor: 'start', essais: [[0, 0]] }));
      out.push(pl.texte('N ELS = ' + fr(pied.ELS, 1) + ' kN', cx + lw, y0 + 14 + (gh - 14) / 2 + 24, { fs: 11, anchor: 'start', essais: [[0, 0]] }));
      out.push('<line x1="' + (cx - 150) + '" y1="' + r1(y1) + '" x2="' + (cx + 150) + '" y2="' + r1(y1) + '" class="dsCoupure2"/>');
      out.push(pl.texte('coupure ' + (i + 1) + ' : base du niveau ' + e.nivNom, cx + 156, y1 - 6, { fs: 10, cls: 'dsP', anchor: 'start', essais: [[0, 0]] }));
      if (i + 1 < n) out.push('<line x1="' + cx + '" y1="' + r1(y1 - 12) + '" x2="' + cx + '" y2="' + r1(y1 + 14) + '" class="dsFl" marker-end="url(#' + uid + 'a)"/>');
    });
    var yb = haut + n * gh; out.push('<rect x="' + (cx - 60) + '" y="' + r1(yb + 4) + '" width="120" height="26" class="dsFond"/>');
    var b = chaine[n - 1]; out.push(pl.texte(b && b.fondation ? b.fondation.nom.replace(/^.*— /, '') : 'Fondation', cx, yb + 17, { fs: 11, cls: 'dsB', essais: [[0, 0]] }));
    out.push(pl.texte(b ? 'à transmettre : ' + fr(b.pied.ELU, 1) + ' kN (ELU) · ' + fr(b.pied.ELS, 1) + ' kN (ELS)' : '', cx, yb + 46, { fs: 11, essais: [[0, 0]] }));
    return { svg: '<svg xmlns="http://www.w3.org/2000/svg" class="dsSvg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="Coupe : cheminement des charges de ' + esc(e0.nom) + '">' + out.join('') + '</svg>' };
  }

  /* ================= arbre de descente de charge ================= */
  function arbre(res, id, opts) {
    opts = opts || {}; var e0 = res.elements.filter(function (e) { return e.id === id; })[0]; if (!e0) return { svg: '' };
    var chaine = e0.chaine.map(function (i) { return res.elements.filter(function (e) { return e.id === i; })[0]; }).filter(Boolean), uid = 'da' + (++cptSvg), y = 12, out = [], nv = {}, rowsInfo = [];
    res.niveauxRes.forEach(function (n) { n.poutres.forEach(function (b) { nv[b.id] = b; }); });
    var W = Math.max(360, opts.W || 780), xs = 8, wS = Math.round(W * 0.26), xb = xs + wS + Math.round(W * 0.06), wB = Math.round(W * 0.31), xc = xb + wB + Math.round(W * 0.07), wC = W - xc - 8, hr = 34, cc = function (w) { return Math.max(8, Math.floor(w / 5.7)); };
    out.push(defs(uid));
    chaine.forEach(function (e) {
      var poutres = e.lignes.filter(function (l) { return l.k === 'poutre'; }), dalles = e.lignes.filter(function (l) { return l.k === 'dalle'; }), nb = Math.max(1, poutres.length + dalles.length), hh = Math.max(nb * hr + 22, 80), y0 = y, ymid = y0 + hh / 2 + 6, list = [];
      poutres.forEach(function (l) { list.push({ lib: l.lib.replace(/^Poutre Poutre/, 'Poutre'), val: fr(l.G, 1) + ' G · ' + fr(l.Q, 1) + ' Q kN', ref: l.ref, k: 'poutre' }); }); dalles.forEach(function (l) { list.push({ lib: l.lib.replace(' (zone d’influence)', ''), val: fr(l.aire, 2) + ' m² → ' + fr(l.G, 1) + ' G · ' + fr(l.Q, 1) + ' Q kN', k: 'dalle' }); });
      out.push('<text x="' + xs + '" y="' + (y0 + 10) + '" class="dsT dsB" style="font-size:12px">Niveau ' + esc(e.nivNom) + '</text>');
      list.forEach(function (it, q) {
        var yy = y0 + 20 + q * hr;
        out.push('<rect x="' + xb + '" y="' + r1(yy) + '" width="' + wB + '" height="' + (hr - 8) + '" rx="4" class="dsNoeud' + (it.k === 'dalle' ? ' dal' : '') + '"/><text x="' + (xb + 6) + '" y="' + r1(yy + 12) + '" class="dsT dsB" style="font-size:11px">' + esc(trunc(it.lib, cc(wB - 10))) + '</text><text x="' + (xb + 6) + '" y="' + r1(yy + 24) + '" class="dsT" style="font-size:10px">' + esc(trunc(it.val, cc(wB - 10) + 3)) + '</text>');
        out.push('<line x1="' + (xb + wB) + '" y1="' + r1(yy + (hr - 8) / 2) + '" x2="' + (xc - 2) + '" y2="' + r1(ymid) + '" class="dsFl" marker-end="url(#' + uid + 'a)"/>');
        if (it.k === 'poutre' && nv[it.ref]) { var b = nv[it.ref], zs = b.items.filter(function (z) { return z.k === 'dalle'; }); if (zs.length) { var ta = zs.reduce(function (a2, z) { return a2 + z.aire; }, 0); out.push('<rect x="' + xs + '" y="' + r1(yy) + '" width="' + wS + '" height="' + (hr - 8) + '" rx="4" class="dsNoeud dal"/><text x="' + (xs + 6) + '" y="' + r1(yy + 12) + '" class="dsT dsB" style="font-size:11px">' + esc(trunc('Dalle : ' + zs.length + ' zone' + (zs.length > 1 ? 's' : ''), cc(wS - 10))) + '</text><text x="' + (xs + 6) + '" y="' + r1(yy + 24) + '" class="dsT" style="font-size:10px">' + esc(trunc(fr(ta, 2) + ' m² → ' + fr(zs.reduce(function (a2, z) { return a2 + z.G; }, 0), 1) + ' G kN', cc(wS - 10) + 3)) + '</text>'); out.push('<line x1="' + (xs + wS) + '" y1="' + r1(yy + (hr - 8) / 2) + '" x2="' + (xb - 2) + '" y2="' + r1(yy + (hr - 8) / 2) + '" class="dsFl" marker-end="url(#' + uid + 'a)"/>'); } }
      });
      out.push('<rect x="' + xc + '" y="' + r1(ymid - 24) + '" width="' + wC + '" height="48" rx="4" class="dsNoeud col"/><text x="' + (xc + 6) + '" y="' + r1(ymid - 8) + '" class="dsT dsB" style="font-size:11px">' + esc(trunc(e.nom.replace(/^.*— /, ''), cc(wC - 10))) + '</text><text x="' + (xc + 6) + '" y="' + r1(ymid + 6) + '" class="dsT" style="font-size:10px">N ELU = ' + fr(e.pied.ELU, 1) + ' kN</text><text x="' + (xc + 6) + '" y="' + r1(ymid + 19) + '" class="dsT" style="font-size:10px">N ELS = ' + fr(e.pied.ELS, 1) + ' kN</text>');
      rowsInfo.push({ y0: y0, ymid: ymid, hh: hh }); y = y0 + hh + 14;
    });
    var mx = xc + wC / 2;
    for (var i = 0; i + 1 < rowsInfo.length; i++) out.push('<line x1="' + mx + '" y1="' + r1(rowsInfo[i].ymid + 24) + '" x2="' + mx + '" y2="' + r1(rowsInfo[i + 1].ymid - 24) + '" class="dsFl" marker-end="url(#' + uid + 'a)"/>');
    var b = chaine[chaine.length - 1], last = rowsInfo[rowsInfo.length - 1];
    out.push('<line x1="' + mx + '" y1="' + r1(last.ymid + 24) + '" x2="' + mx + '" y2="' + r1(y + 6) + '" class="dsFl" marker-end="url(#' + uid + 'a)"/>');
    out.push('<rect x="' + xc + '" y="' + r1(y + 8) + '" width="' + wC + '" height="34" rx="4" class="dsNoeud fon"/><text x="' + (xc + 6) + '" y="' + r1(y + 24) + '" class="dsT dsB" style="font-size:11px">' + esc(b && b.fondation ? trunc(b.fondation.nom.replace(/^.*— /, ''), cc(wC - 10)) : 'Fondation') + '</text><text x="' + (xc + 6) + '" y="' + r1(y + 37) + '" class="dsT" style="font-size:10px">' + esc(trunc(fr(b.pied.ELU, 1) + ' kN ELU · ' + fr(b.pied.ELS, 1) + ' kN ELS', cc(wC - 10) + 3)) + '</text>');
    var H = y + 54; return { svg: '<svg xmlns="http://www.w3.org/2000/svg" class="dsSvg" viewBox="0 0 ' + W + ' ' + r1(H) + '" width="' + W + '" height="' + r1(H) + '" role="img" aria-label="Arbre de descente de charge de ' + esc(e0.nom) + '">' + out.join('') + '</svg>', H: H };
  }
  function trunc(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  var CSS = '.dsSvg{color:var(--ink,#16232B);display:block;max-width:100%;height:auto;touch-action:none}.dsSvg .dsT{fill:currentColor;font-family:var(--font-ui,system-ui,sans-serif)}.dsSvg .dsB{font-weight:700}.dsSvg .dsA{opacity:.8}.dsSvg .dsP{opacity:.75;font-style:italic}.dsSvg .dsHalo{fill:none;stroke:#fff;stroke:var(--panel,#fff);stroke-width:3px;stroke-linejoin:round}.dsSvg .dsDalle{fill:none;stroke:currentColor;stroke-width:1.2px;opacity:.55}.dsSvg .dsZone{fill-opacity:1;stroke:none}.dsSvg .dsZone[data-sel]{outline:0}.dsSvg .dsCoupure{stroke-width:1.4px;stroke-dasharray:6 4}.dsSvg .dsPoutre{stroke:currentColor;stroke-linecap:butt;opacity:.9}.dsSvg .dsPoutre.sel,.dsSvg .dsVoile.sel{stroke:var(--ds-accent,#FFC400);opacity:1}.dsSvg .dsVoile{stroke:currentColor;stroke-linecap:butt}.dsSvg .dsPoteau{fill:none;stroke:currentColor;stroke-width:2px}.dsSvg .dsPoteau.sel{stroke:var(--ds-accent,#FFC400);stroke-width:3px}.dsSvg .dsCote line{stroke:currentColor;stroke-width:1px;opacity:.7}.dsSvg .dsFl{stroke:currentColor;stroke-width:1.4px}.dsSvg .dsPlancher{stroke:currentColor;stroke-width:3px}.dsSvg .dsCoupure2{stroke:var(--ds-accent,#FFC400);stroke-width:1.6px;stroke-dasharray:8 5}.dsSvg .dsFond{fill:none;stroke:currentColor;stroke-width:2px}.dsSvg .dsNoeud{fill:none;stroke:currentColor;stroke-width:1.2px}.dsSvg .dsNoeud.dal{stroke-dasharray:4 3;opacity:.85}.dsSvg .dsNoeud.col{stroke-width:2px}.dsSvg .dsNoeud.fon{stroke-width:2.2px}.dsSvg [data-id]{cursor:pointer}';
  var CSS_AUTO = CSS.replace(/var\(--ink,#16232B\)/g, 'currentColor').replace(/var\(--ds-accent,#FFC400\)/g, '#E0A800').replace(/stroke:#fff;stroke:var\(--panel,#fff\)/g, 'stroke:#fff').replace(/var\(--font-ui,system-ui,sans-serif\)/g, 'system-ui,Arial,sans-serif').replace('touch-action:none', '');
  function autonome(svg) { return svg.replace(/(<svg[^>]*>)/, '$1<style>' + CSS_AUTO + '</style>'); }
  var API = { autonome: autonome, planNiveau: planNiveau, coupe: coupe, arbre: arbre, ajuste: ajuste, boite: boite, PAL: PAL, CSS: CSS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.DescenteDessin = API;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
/*DESCENTE-DESSIN-END*/
