/*PLANVEC-BEGIN*/
/* PlanVec : extraction déterministe de la géométrie d'un plan PDF (vectoriel natif ou scanné), en mètres.
   Aucune IA, aucune saisie. Fonctions pures, utilisables dans le navigateur (window.PlanVec) et dans Node (module.exports).
   Contrat : PlanVec.analyserPdf(octets, options) -> { unit:'m', echelle:{m_par_unite, source, confiance}, recale, vectoriel, origine,
     segments, murs, ouvertures, pieces:[{pts, surface, etiquette, origine, confiance}], circulations, diagnostics }
   Sans échelle exploitable : recale:false, unit:'pdf' (points PDF), aucune demande de saisie.
   Ne modifie aucune entité de state. Licence : code interne, aucune dépendance (pdf.js et Tesseract déjà dans le dépôt). */
(function (root) {
  'use strict';
  var PT_MM = 25.4 / 72;            /* millimètres papier par point PDF */
  /* réglages modifiables (largeur des portes SANS arc : interruption de mur reliée entre porteMin et porteMax mètres) */
  var REGL = { porteMin: 0.55, porteMax: 1.15 };
  var ECH_STD = [10, 12, 16, 20, 24, 25, 32, 33.3, 40, 48, 50, 64, 75, 96, 100, 125, 128, 150, 192, 200, 250, 384, 500, 1000];

  /* ---------- utilitaires ---------- */
  function now() { return (typeof performance !== 'undefined' ? performance.now() : Date.now()); }
  function tick() { return new Promise(function (r) { if (typeof MessageChannel !== 'undefined') { var c = new MessageChannel(); c.port1.onmessage = function () { r(); }; c.port2.postMessage(0); } else setTimeout(r, 0); }); }
  function aire(pts) { var s = 0; for (var i = 0; i < pts.length; i++) { var a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function dansPoly(pt, poly) { var c = false; for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) { var a = poly[i], b = poly[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  function stdProche(n, tol) { var best = null, bd = 1e9; ECH_STD.forEach(function (s) { var d = Math.abs(n - s) / s; if (d < bd) { bd = d; best = s; } }); return bd <= tol ? best : null; }
  function lum(c) { return c ? (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) : 0; }

  /* ---------- morphologie binaire par runs (Uint8Array w*h, 1 = encre) ---------- */
  function forRuns(a, w, h, horiz, fn) {
    var n1 = horiz ? h : w, n2 = horiz ? w : h, st1 = horiz ? w : 1, st2 = horiz ? 1 : w;
    for (var i = 0; i < n1; i++) {
      var base = i * st1, j = 0;
      while (j < n2) {
        if (a[base + j * st2]) { var s = j; while (j < n2 && a[base + j * st2]) j++; fn(base, st2, s, j - 1, n2); } else j++;
      }
    }
  }
  function keepRuns(a, w, h, horiz, L) { var o = new Uint8Array(a.length); forRuns(a, w, h, horiz, function (b, st, s, e) { if (e - s + 1 >= L) for (var k = s; k <= e; k++) o[b + k * st] = 1; }); return o; }
  function erode1(a, w, h, horiz, L) { var r = (L - 1) >> 1, o = new Uint8Array(a.length); forRuns(a, w, h, horiz, function (b, st, s, e) { if (e - s + 1 >= L) for (var k = s + r; k <= e - r; k++) o[b + k * st] = 1; }); return o; }
  function dilate1(a, w, h, horiz, L) { var r = (L - 1) >> 1, o = new Uint8Array(a.length); forRuns(a, w, h, horiz, function (b, st, s, e, n) { var s2 = Math.max(0, s - r), e2 = Math.min(n - 1, e + r); for (var k = s2; k <= e2; k++) o[b + k * st] = 1; }); return o; }
  function openSquare(a, w, h, s) { if (s <= 1) return a; var e = erode1(erode1(a, w, h, true, s), w, h, false, s); return dilate1(dilate1(e, w, h, false, s), w, h, true, s); }
  /* comble les trous (0) de longueur <= g situés entre deux 1, le long de la direction horiz ; renvoie un nouveau masque */
  function fillGaps(a, w, h, horiz, g) {
    var o = new Uint8Array(a); var n1 = horiz ? h : w, n2 = horiz ? w : h, st1 = horiz ? w : 1, st2 = horiz ? 1 : w;
    for (var i = 0; i < n1; i++) {
      var base = i * st1, last = -1;
      for (var j = 0; j < n2; j++) { if (a[base + j * st2]) { if (last >= 0 && j - last - 1 > 0 && j - last - 1 <= g) for (var k = last + 1; k < j; k++) o[base + k * st2] = 1; last = j; } }
    }
    return o;
  }
  function inv(a) { var o = new Uint8Array(a.length); for (var i = 0; i < a.length; i++) o[i] = a[i] ? 0 : 1; return o; }
  function ou(a, b) { var o = new Uint8Array(a.length); for (var i = 0; i < a.length; i++) o[i] = (a[i] | b[i]); return o; }
  function compter(a) { var n = 0; for (var i = 0; i < a.length; i++) n += a[i]; return n; }

  /* composantes connexes 4-voisins d'un masque binaire ; renvoie {lab:Int32Array, n, aire:[], bbox:[]} */
  function composantes(a, w, h) {
    var lab = new Int32Array(w * h), q = new Int32Array(w * h), n = 0, ar = [0], bb = [null];
    for (var p0 = 0; p0 < a.length; p0++) {
      if (!a[p0] || lab[p0]) continue;
      n++; var qh = 0, qt = 0; q[qt++] = p0; lab[p0] = n; var cnt = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
      while (qh < qt) {
        var p = q[qh++], x = p % w, y = (p - x) / w; cnt++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && a[p - 1] && !lab[p - 1]) { lab[p - 1] = n; q[qt++] = p - 1; }
        if (x < w - 1 && a[p + 1] && !lab[p + 1]) { lab[p + 1] = n; q[qt++] = p + 1; }
        if (y > 0 && a[p - w] && !lab[p - w]) { lab[p - w] = n; q[qt++] = p - w; }
        if (y < h - 1 && a[p + w] && !lab[p + w]) { lab[p + w] = n; q[qt++] = p + w; }
      }
      ar.push(cnt); bb.push([x0, y0, x1, y1]);
    }
    return { lab: lab, n: n, aire: ar, bbox: bb };
  }

  /* contour extérieur d'une région (labels == L) en coins de pixels, sens quelconque */
  function contourRegion(lab, w, h, L, bbox) {
    var x0 = bbox[0], y0 = bbox[1], x1 = bbox[2], y1 = bbox[3], edges = new Map(), cnt = 0;
    var key = function (x, y) { return y * (w + 2) + x; };
    function add(ax, ay, bx, by) { var k = key(ax, ay); var l = edges.get(k); if (l) l.push([bx, by]); else edges.set(k, [[bx, by]]); cnt++; }
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      if (lab[y * w + x] !== L) continue;
      /* région à gauche du sens de parcours (y vers le bas : sens horaire à l'écran) */
      if (y === 0 || lab[(y - 1) * w + x] !== L) add(x, y, x + 1, y);
      if (x === w - 1 || lab[y * w + x + 1] !== L) add(x + 1, y, x + 1, y + 1);
      if (y === h - 1 || lab[(y + 1) * w + x] !== L) add(x + 1, y + 1, x, y + 1);
      if (x === 0 || lab[y * w + x - 1] !== L) add(x, y + 1, x, y);
    }
    var loops = [];
    while (edges.size) {
      var first = edges.keys().next().value, sx = first % (w + 2), sy = (first - sx) / (w + 2), cx = sx, cy = sy, pts = [], dir = null, guard = 0;
      do {
        var k = key(cx, cy), l = edges.get(k); if (!l) break;
        var pick = 0;
        if (l.length > 1 && dir) { /* point selle : tourner à droite de préférence pour garder 4-connexité */
          var best = -9; for (var i = 0; i < l.length; i++) { var d = [l[i][0] - cx, l[i][1] - cy], cr = dir[0] * d[1] - dir[1] * d[0]; if (cr > best) { best = cr; pick = i; } }
        }
        var nx = l[pick]; l.splice(pick, 1); if (!l.length) edges.delete(k);
        var nd = [nx[0] - cx, nx[1] - cy]; if (!dir || nd[0] !== dir[0] || nd[1] !== dir[1]) pts.push([cx, cy]); dir = nd; cx = nx[0]; cy = nx[1];
      } while ((cx !== sx || cy !== sy) && ++guard < 5e6);
      if (pts.length >= 3) loops.push(pts);
    }
    var best = null, ba = 0; loops.forEach(function (lp) { var a = Math.abs(aire(lp)); if (a > ba) { ba = a; best = lp; } });
    return best;
  }
  function dp(pts, tol) { /* Douglas-Peucker sur polygone fermé */
    if (pts.length < 5) return pts.slice();
    var n = pts.length, far = 0, fd = 0; for (var i = 1; i < n; i++) { var d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > fd) { fd = d; far = i; } }
    function seg(a, b) { var out = [pts[a]]; rec(a, b, out); return out; }
    function rec(a, b, out) {
      if (b - a < 2) { out.push(pts[b]); return; }
      var pa = pts[a], pb = pts[b], dx = pb[0] - pa[0], dy = pb[1] - pa[1], L = Math.hypot(dx, dy) || 1e-9, md = 0, mi = a;
      for (var i = a + 1; i < b; i++) { var d = Math.abs((pts[i][0] - pa[0]) * dy - (pts[i][1] - pa[1]) * dx) / L; if (d > md) { md = d; mi = i; } }
      if (md > tol) { rec(a, mi, out); rec(mi, b, out); } else out.push(pb);
    }
    var all = pts.concat([pts[0]]), saved = pts; pts = all;
    var s1 = seg(0, far), s2 = seg(far, all.length - 1); pts = saved;
    var res = s1.concat(s2.slice(1)); res.pop(); return res;
  }
  /* retire les sommets situés à moins de tol de la droite de leurs voisins (simplification sans perte au-delà de tol) */
  function epurerTol(pts, tol) {
    var o = pts.slice(), ch = true;
    while (ch && o.length > 3) {
      ch = false; var bi = -1, bd = tol;
      for (var i = 0; i < o.length; i++) { var a = o[(i + o.length - 1) % o.length], b = o[i], c = o[(i + 1) % o.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1e-9, d = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / L; if (d <= bd) { bd = d; bi = i; } }
      if (bi >= 0) { o.splice(bi, 1); ch = true; }
    }
    return o;
  }
  function epurer(pts) { /* retire points colinéaires/doublons */
    var o = pts.slice(), ch = true;
    while (ch && o.length > 3) { ch = false; for (var i = 0; i < o.length; i++) { var a = o[(i + o.length - 1) % o.length], b = o[i], c = o[(i + 1) % o.length]; if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) < 1e-9) { o.splice(i, 1); ch = true; break; } } }
    return o;
  }

  /* ---------- extraction vectorielle pdf.js ---------- */
  function mmul(m, n) { return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]; }
  function mpt(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  function cercle3(a, b, c) { /* centre et rayon du cercle par 3 points */
    var d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])); if (Math.abs(d) < 1e-9) return null;
    var ux = ((a[0] * a[0] + a[1] * a[1]) * (b[1] - c[1]) + (b[0] * b[0] + b[1] * b[1]) * (c[1] - a[1]) + (c[0] * c[0] + c[1] * c[1]) * (a[1] - b[1])) / d;
    var uy = ((a[0] * a[0] + a[1] * a[1]) * (c[0] - b[0]) + (b[0] * b[0] + b[1] * b[1]) * (a[0] - c[0]) + (c[0] * c[0] + c[1] * c[1]) * (b[0] - a[0])) / d;
    return { cx: ux, cy: uy, r: Math.hypot(a[0] - ux, a[1] - uy) };
  }
  async function extraireVecteurs(pdfjs, page, opts) {
    var OPS = pdfjs.OPS, ol = await page.getOperatorList(), fn = ol.fnArray, ar = ol.argsArray;
    var vp = page.view, PW = vp[2] - vp[0], PH = vp[3] - vp[1];
    var ocConfig = null; try { ocConfig = await page.getOptionalContentConfig ? await page.getOptionalContentConfig() : null; } catch (e) { ocConfig = null; }
    var segs = [], fills = [], rects = [], chemins = [], images = [], ctm = [1, 0, 0, 1, 0, 0], stack = [], lw = 1, dash = false, sc = [0, 0, 0], fc = [0, 0, 0], path = [], cur = null, start = null;
    var ocStack = [], hidden = 0, nbOps = fn.length, calques = {};
    function curOk() { return hidden === 0; }
    function lumRGB(r, g, b) { return 0.3 * r + 0.59 * g + 0.11 * b; }
    function col(args, kind) {
      if (kind === 'g') { var g = args[0]; if (g > 1) g /= 255; return [g, g, g]; }
      if (kind === 'rgb') { var a = args; if (typeof a === 'string' && a[0] === '#') return [parseInt(a.substr(1, 2), 16) / 255, parseInt(a.substr(3, 2), 16) / 255, parseInt(a.substr(5, 2), 16) / 255]; return [a[0] / 255, a[1] / 255, a[2] / 255]; }
      if (kind === 'cmyk') { var c = args; if (typeof c === 'string' && c[0] === '#') return [parseInt(c.substr(1, 2), 16) / 255, parseInt(c.substr(3, 2), 16) / 255, parseInt(c.substr(5, 2), 16) / 255]; var k = c[3]; return [(1 - c[0]) * (1 - k), (1 - c[1]) * (1 - k), (1 - c[2]) * (1 - k)]; }
      return [0, 0, 0];
    }
    function colArg(a, kind) { /* pdf.js 3.x : setStroke/FillRGBColor reçoit une chaîne '#rrggbb' ou 3 nombres */
      if (a.length === 1 && typeof a[0] === 'string') return col(a[0], kind); if (kind === 'g') return col(a, 'g'); return col(a, kind);
    }
    function sx(m, x, y) { return mpt(m, x, y); }
    function scaleW(m) { return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])); }
    function flush(stroke, fill, close) {
      if (!curOk() || !path.length) { path = []; return; }
      var w = lw * scaleW(ctm), l = lumRGB(sc[0], sc[1], sc[2]), lf = lumRGB(fc[0], fc[1], fc[2]);
      path.forEach(function (sp) {
        var pts = sp.pts; if (pts.length < 2) return;
        var closed = sp.closed || close;
        if (stroke) {
          for (var i = 0; i + 1 < pts.length; i++) segs.push({ x1: pts[i][0], y1: pts[i][1], x2: pts[i + 1][0], y2: pts[i + 1][1], w: w, lum: l, dash: dash, courbe: !!sp.courbe });
          if (closed && pts.length > 2) segs.push({ x1: pts[pts.length - 1][0], y1: pts[pts.length - 1][1], x2: pts[0][0], y2: pts[0][1], w: w, lum: l, dash: dash, courbe: false });
          if (pts.length >= 3 && !closed || sp.courbe) chemins.push({ pts: pts, courbe: !!sp.courbe, bez: sp.bez || null });
        }
        if (fill && pts.length >= 3) fills.push({ pts: pts, lum: lf });
        if (stroke && closed && !sp.courbe && (pts.length === 4 || (pts.length === 5 && Math.hypot(pts[0][0] - pts[4][0], pts[0][1] - pts[4][1]) < 0.01))) rects.push({ pts: pts.slice(0, 4), lum: l, w: w });
      });
      path = [];
    }
    function sub() { if (!cur) { cur = { pts: [], closed: false, courbe: false, bez: [] }; path.push(cur); } return cur; }
    for (var i = 0; i < nbOps; i++) {
      var f = fn[i], a = ar[i];
      switch (f) {
        case OPS.save: stack.push([ctm.slice(), lw, dash, sc.slice(), fc.slice()]); break;
        case OPS.restore: if (stack.length) { var s = stack.pop(); ctm = s[0]; lw = s[1]; dash = s[2]; sc = s[3]; fc = s[4]; } break;
        case OPS.transform: ctm = mmul(ctm, a); break;
        case OPS.paintFormXObjectBegin: stack.push([ctm.slice(), lw, dash, sc.slice(), fc.slice()]); if (a && a[0]) ctm = mmul(ctm, a[0]); break;
        case OPS.paintFormXObjectEnd: if (stack.length) { var s2 = stack.pop(); ctm = s2[0]; lw = s2[1]; dash = s2[2]; sc = s2[3]; fc = s2[4]; } break;
        case OPS.setLineWidth: lw = a[0]; break;
        case OPS.setDash: dash = !!(a[0] && a[0].length && a[0].some(function (v) { return v > 0; })); break;
        case OPS.setStrokeGray: sc = col(a, 'g'); break; case OPS.setFillGray: fc = col(a, 'g'); break;
        case OPS.setStrokeRGBColor: sc = colArg(a, 'rgb'); break; case OPS.setFillRGBColor: fc = colArg(a, 'rgb'); break;
        case OPS.setStrokeCMYKColor: sc = colArg(a, 'cmyk'); break; case OPS.setFillCMYKColor: fc = colArg(a, 'cmyk'); break;
        case OPS.beginMarkedContentProps: {
          var vis = true, nom = null;
          if (a && a[0] === 'OC') { var id = (typeof a[1] === 'string') ? a[1] : (a[1] && (a[1].id || a[1].name)); try { if (ocConfig && id != null) { var g = ocConfig.getGroup ? ocConfig.getGroup(id) : null; if (g && g.name) { nom = g.name; calques[nom] = 1; } if (ocConfig.isVisible) vis = ocConfig.isVisible({ type: 'OCG', id: id }); } } catch (e) { /* groupe inconnu : visible */ } }
          ocStack.push(!vis); if (!vis) hidden++; break;
        }
        case OPS.beginMarkedContent: ocStack.push(false); break;
        case OPS.endMarkedContent: if (ocStack.length) { if (ocStack.pop()) hidden--; } break;
        case OPS.constructPath: {
          var ops = a[0], co = a[1], k = 0; cur = null;
          for (var j = 0; j < ops.length; j++) {
            var o = ops[j];
            if (o === OPS.moveTo) { cur = { pts: [], closed: false, courbe: false, bez: [] }; path.push(cur); var p = sx(ctm, co[k], co[k + 1]); cur.pts.push(p); start = p; k += 2; }
            else if (o === OPS.lineTo) { var c = sub(); if (!c.pts.length) c.pts.push(start || [0, 0]); c.pts.push(sx(ctm, co[k], co[k + 1])); k += 2; }
            else if (o === OPS.curveTo || o === OPS.curveTo2 || o === OPS.curveTo3) {
              var c2 = sub(), p0 = c2.pts.length ? c2.pts[c2.pts.length - 1] : (start || [0, 0]); if (!c2.pts.length) c2.pts.push(p0);
              var q1, q2, q3;
              if (o === OPS.curveTo) { q1 = sx(ctm, co[k], co[k + 1]); q2 = sx(ctm, co[k + 2], co[k + 3]); q3 = sx(ctm, co[k + 4], co[k + 5]); k += 6; }
              else if (o === OPS.curveTo2) { q1 = p0; q2 = sx(ctm, co[k], co[k + 1]); q3 = sx(ctm, co[k + 2], co[k + 3]); k += 4; }
              else { q1 = sx(ctm, co[k], co[k + 1]); q3 = sx(ctm, co[k + 2], co[k + 3]); q2 = q3; k += 4; }
              c2.courbe = true; c2.bez.push([p0, q1, q2, q3]);
              for (var t = 1; t <= 8; t++) { var u = t / 8, v = 1 - u; c2.pts.push([v * v * v * p0[0] + 3 * v * v * u * q1[0] + 3 * v * u * u * q2[0] + u * u * u * q3[0], v * v * v * p0[1] + 3 * v * v * u * q1[1] + 3 * v * u * u * q2[1] + u * u * u * q3[1]]); }
            }
            else if (o === OPS.closePath) { if (cur) { cur.closed = true; start = cur.pts[0]; } cur = null; }
            else if (o === OPS.rectangle) {
              var rx = co[k], ry = co[k + 1], rw = co[k + 2], rh = co[k + 3]; k += 4;
              var rp = [sx(ctm, rx, ry), sx(ctm, rx + rw, ry), sx(ctm, rx + rw, ry + rh), sx(ctm, rx, ry + rh)];
              path.push({ pts: rp, closed: true, courbe: false, bez: [], rect: true }); cur = null; start = rp[0];
            }
          }
          break;
        }
        case OPS.stroke: flush(true, false, false); cur = null; break;
        case OPS.closeStroke: flush(true, false, true); cur = null; break;
        case OPS.fill: case OPS.eoFill: flush(false, true, true); cur = null; break;
        case OPS.fillStroke: case OPS.eoFillStroke: flush(true, true, false); cur = null; break;
        case OPS.closeFillStroke: case OPS.closeEOFillStroke: flush(true, true, true); cur = null; break;
        case OPS.endPath: path = []; cur = null; break;
        case OPS.paintImageXObject: case OPS.paintInlineImageXObject: case OPS.paintImageMaskXObject: {
          if (!curOk()) break;
          var nm = (f === OPS.paintImageXObject) ? a[0] : null; images.push({ nom: nm, ctm: ctm.slice(), op: f, args: a, idx: i }); break;
        }
        default: break;
      }
    }
    /* textes */
    var tc = await page.getTextContent(), textes = [];
    tc.items.forEach(function (it) { if (!it.str || !it.str.trim()) return; var t = it.transform, h = Math.hypot(t[2], t[3]) || it.height; textes.push({ str: it.str.trim(), x: t[4], y: t[5], h: h, ang: Math.atan2(t[1], t[0]), w: it.width }); });
    return { segs: segs, fills: fills, rects: rects, chemins: chemins, images: images, textes: textes, PW: PW, PH: PH, nbOps: nbOps, calques: Object.keys(calques), page: page, ol: ol };
  }

  /* ---------- détection d'échelle ---------- */
  /* cote impériale « 19'-8 1/2" » -> mètres (ou null) */
  function pouces(s) {
    var t = s.replace(/[”″]/g, '"').replace(/[’′]/g, "'").trim(), m = /^(-)?\s*(?:(\d+)\s*')?\s*-?\s*(?:(\d+)(?:\s+(\d+)\/(\d+))?\s*"|(\d+)\/(\d+)\s*")?$/.exec(t);
    if (!m || !/['"]/.test(t)) return null;
    var ft = m[2] ? +m[2] : 0, inch = m[3] ? +m[3] : 0; if (m[4]) inch += (+m[4]) / (+m[5]); if (m[6]) inch += (+m[6]) / (+m[7]);
    var v = (ft * 12 + inch) * 0.0254; return v > 0 ? v : null;
  }
  function nombreCote(s) { /* renvoie {v, unite} ou null ; unite : 'm' | 'cm' | 'mm' | '?' */
    var imp = pouces(s); if (imp != null) return { v: imp, unite: 'm', imperial: true };
    var t = s.replace(/\s/g, '').replace(/,/g, '.');
    if (/m[²2]|m2|°|%/i.test(t)) return null;
    var m = /^(\d+(?:\.\d+)?)(m|cm|mm)?$/i.exec(t); if (!m) return null; var v = parseFloat(m[1]);
    if (m[2]) return { v: v, unite: m[2].toLowerCase() };
    if (/\./.test(m[1])) return { v: v, unite: 'm' };
    return { v: v, unite: '?' };
  }
  function echelleCartouche(textes) {
    var res = [];
    textes.forEach(function (t) {
      var s = t.str.replace(/\s+/g, ' ');
      var m = /[ée]ch(?:elle|\.)?\s*:?\s*1\s*[\/:]\s*(\d{1,4})\b/i.exec(s), expl = true;
      if (!m) { m = /^\s*1\s*[\/:]\s*(\d{1,4})\s*$/.exec(s); expl = false; }
      if (m) { var n = +m[1]; if (n >= 10 && n <= 5000) res.push({ n: n, texte: s, explicite: expl }); }
      var t2 = s.replace(/[”″]/g, '"').replace(/[’′]/g, "'"), im = /(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)\s*"\s*=\s*1\s*'/.exec(t2), im2 = /(?:^|\s)(\d+(?:\.\d+)?)\s*"\s*=\s*(\d+)\s*'/.exec(t2);
      if (im) { var pap = (im[1] ? +im[1] : 0) + (+im[2]) / (+im[3]); if (pap > 0) res.push({ n: 12 / pap, texte: s, explicite: true, imperial: true }); }
      else if (im2) { var n2 = (+im2[2]) * 12 / (+im2[1]); if (n2 > 0) res.push({ n: n2, texte: s, explicite: true, imperial: true }); }
    });
    return res;
  }
  function echelleCotes(segs, textes, PW, PH) {
    var votes = [];
    var longs = segs.filter(function (s) { return !s.dash || true; });
    var horiz = [], vert = [];
    longs.forEach(function (s) { var dx = s.x2 - s.x1, dy = s.y2 - s.y1, L = Math.hypot(dx, dy); if (L < 8) return; if (Math.abs(dy) < 0.02 * L) horiz.push({ a: Math.min(s.x1, s.x2), b: Math.max(s.x1, s.x2), c: (s.y1 + s.y2) / 2, L: L }); else if (Math.abs(dx) < 0.02 * L) vert.push({ a: Math.min(s.y1, s.y2), b: Math.max(s.y1, s.y2), c: (s.x1 + s.x2) / 2, L: L }); });
    textes.forEach(function (t) {
      var nb = nombreCote(t.str); if (!nb) return;
      var ang = ((t.ang % Math.PI) + Math.PI) % Math.PI, estH = (ang < 0.05 || ang > Math.PI - 0.05), estV = Math.abs(ang - Math.PI / 2) < 0.05; if (!estH && !estV) return;
      var cx = t.x + (estH ? t.w / 2 : 0), cy = t.y + (estH ? 0 : t.w / 2);
      var arr = estH ? horiz : vert, pos = estH ? cx : cy, perp = estH ? cy : cx, best = null, bd = 1e9;
      arr.forEach(function (s) { if (pos < s.a - t.h || pos > s.b + t.h) return; if (s.L < 3 * t.h) return; var d = Math.abs(s.c - perp); if (d < 2.6 * t.h && d < bd) { bd = d; best = s; } });
      if (!best) return;
      var us = nb.unite === '?' ? ['cm', 'mm'] : [nb.unite], L = best.L;
      us.forEach(function (u) {
        var f = u === 'm' ? 1 : u === 'cm' ? 0.01 : 0.001, mpp = nb.v * f / L, N = mpp / (PT_MM / 1000), sn = stdProche(N, 0.02);
        if (sn) votes.push({ mpp: sn * PT_MM / 1000, N: sn, texte: t.str, brut: mpp }); else if (nb.unite !== '?') votes.push({ mpp: mpp, N: N, texte: t.str, nonstd: true, brut: mpp });
      });
    });
    return votes;
  }
  function echelleBarre(textes) { /* barre graphique : suite de graduations alignées 0, 1, 2 ... (m) */
    var num = textes.map(function (t) { var m = /^(\d+(?:[.,]\d+)?)\s*(m)?$/i.exec(t.str); return m ? { v: parseFloat(m[1].replace(',', '.')), x: t.x + t.w / 2, y: t.y, h: t.h } : null; }).filter(Boolean);
    var best = null;
    for (var i = 0; i < num.length; i++) {
      if (num[i].v !== 0) continue; var row = num.filter(function (n) { return Math.abs(n.y - num[i].y) < 0.5 * num[i].h && n.x > num[i].x && n.v > 0; }).sort(function (a, b) { return a.x - b.x; });
      if (row.length < 2) continue; var r = row.map(function (n) { return (n.x - num[i].x) / n.v; }), m = r[0];
      if (r.every(function (v) { return Math.abs(v - m) / m < 0.03; })) { best = { mpp: 1 / m }; break; }
    }
    return best;
  }
  function cotesGlobales(textes, ext) { /* textes « 24.00 m » en regard des dimensions de l'emprise du plan */
    var out = [];
    textes.forEach(function (t) {
      var m = /^(\d+(?:[.,]\d+)?)\s*m$/i.exec(t.str); if (!m) return; var v = parseFloat(m[1].replace(',', '.'));
      var ang = ((t.ang % Math.PI) + Math.PI) % Math.PI, vert = Math.abs(ang - Math.PI / 2) < 0.05, hor = (ang < 0.05 || ang > Math.PI - 0.05);
      var dims = vert ? [ext.h] : hor ? [ext.w] : [];
      dims.forEach(function (d) { if (d > 20) out.push({ mpp: v / d, texte: t.str, orient: vert ? 'v' : 'h', dimM: v }); });
    });
    return out;
  }
  function choisirEchelle(pw, ph, cart, votes, barre, glob, diag) {
    var res = null;
    /* cotes reliées à leurs traits */
    var std = votes.filter(function (v) { return !v.nonstd; }), groups = {};
    std.forEach(function (v) { groups[v.N] = (groups[v.N] || 0) + 1; });
    var bestN = null, bc = 0; Object.keys(groups).forEach(function (k) { if (groups[k] > bc) { bc = groups[k]; bestN = +k; } });
    var cartN = cart.length ? cart[0].n : null;
    if (bestN && bc >= 2) res = { mpp: bestN * PT_MM / 1000, source: 'cotes (' + bc + ' cotes reliées à leurs traits)', confiance: Math.min(0.97, 0.7 + 0.08 * bc), N: bestN };
    else if (bestN && bc === 1 && cartN && Math.abs(cartN - bestN) / bestN < 0.02) res = { mpp: bestN * PT_MM / 1000, source: 'cotes + cartouche', confiance: 0.9, N: bestN };
    if (res && cartN && Math.abs(cartN - res.N) / res.N > 0.03) diag.push({ niveau: 'avertissement', msg: 'Échelle du cartouche (1/' + cartN + ') différente de celle des cotes (1/' + res.N + ') : cotes retenues.' });
    if (!res && cartN) {
      var f = Math.max(pw, ph) * PT_MM / 1000;  /* grand côté de la feuille en m */
      var fmt = formatFeuille(pw, ph); res = { mpp: cartN * PT_MM / 1000, source: 'cartouche (1/' + cartN + ')' + (fmt ? ', feuille ' + fmt : ''), confiance: fmt ? 0.8 : 0.7, N: cartN };
    }
    if (!res && barre) { res = { mpp: barre.mpp, source: 'barre graphique', confiance: 0.8, N: barre.mpp / (PT_MM / 1000) }; }
    if (!res && glob.length) {
      var ms = glob.map(function (g) { return g.mpp; }), m0 = ms[0], ok = ms.filter(function (m) { return Math.abs(m - m0) / m0 < 0.02; });
      if (glob.length >= 2 && ok.length >= 2) res = { mpp: m0, source: 'cotes globales du plan (' + ok.length + ' dimensions)', confiance: 0.8, N: m0 / (PT_MM / 1000) };
      else if (glob.length === 1) res = { mpp: m0, source: 'cote globale du plan', confiance: 0.55, N: m0 / (PT_MM / 1000) };
      else diag.push({ niveau: 'avertissement', msg: 'Cotes globales incohérentes entre elles.' });
    }
    if (!res && votes.length) { var v0 = votes[0]; res = { mpp: v0.mpp, source: 'cote isolée', confiance: 0.4, N: v0.N }; }
    if (res) {
      var cr = croiserEchelles(res, cart, votes, barre, glob), cs = cr.sources.filter(function (x) { return x.type === 'cotes'; })[0];
      /* calibrage fin : au moins deux cotes concordantes (écart <= 0,3 %) qui s'écartent de l'échelle normalisée de 0,3 à 2 % (plan imprimé en réduction) : on retient la mesure */
      if (cs && cs.n >= 2 && cs.dispersion_pct <= 0.3 && Math.abs(cs.ecart_pct) > 0.3 && Math.abs(cs.ecart_pct) <= 2) {
        res = { mpp: cs.m_par_unite, source: 'cotes mesurées (' + cs.n + ' cotes ; écart de ' + cs.ecart_pct.toFixed(2) + ' % avec l\'échelle normalisée 1/' + res.N + ')', confiance: Math.min(res.confiance, 0.85), N: cs.m_par_unite / (PT_MM / 1000) };
        cr = croiserEchelles(res, cart, votes, barre, glob);
      }
      res.croise = cr; if (cr.aVerifier) { res.confiance = Math.min(res.confiance, 0.5); diag.push({ niveau: 'avertissement', msg: 'Échelle à vérifier : les sources d\'échelle divergent de plus de 0,5 % (' + cr.sources.filter(function (x) { return !x.coherent; }).map(function (x) { return x.type + ' ' + x.ecart_pct.toFixed(2) + ' %'; }).join(', ') + ').' }); }
    }
    return res;
  }
  /* Croisement des sources d'échelle : cartouche, cotes reliées à leurs traits de cote, dimensions globales, barre graphique.
     Chaque source donne sa propre valeur ; l'écart à l'échelle retenue est calculé ; au-delà de 0,5 % (tolérance élargie pour les dimensions globales,
     mesurées sur l'emprise des murs) la source est jugée incohérente et l'échelle est marquée « à vérifier ». Retourne {sources, divergencePct, aVerifier, incertitudePct, mppFin}. */
  function croiserEchelles(res, cart, votes, barre, glob, seuilPct, extra) {
    seuilPct = seuilPct || 0.5; var src = [], ref = res.mpp;
    if (cart.length) src.push({ type: 'cartouche', mpp: cart[0].n * PT_MM / 1000, detail: '1/' + Math.round(cart[0].n), tolPct: seuilPct });
    var vc = votes.filter(function (v) { return v.brut && (v.nonstd ? Math.abs(v.brut / ref - 1) < 0.03 : Math.abs(v.mpp / ref - 1) < 0.03); });
    if (vc.length) { var br = vc.map(function (v) { return v.brut; }), mb = medianeNum(br); src.push({ type: 'cotes', mpp: mb, n: vc.length, disp: 100 * (Math.max.apply(null, br) - Math.min.apply(null, br)) / mb, tolPct: seuilPct }); }
    if (barre) src.push({ type: 'barre graphique', mpp: barre.mpp, tolPct: seuilPct });
    var gl = glob.filter(function (g) { return Math.abs(g.mpp / ref - 1) < 0.1; });
    if (gl.length) { var mg = medianeNum(gl.map(function (g) { return g.mpp; })), dm = medianeNum(gl.map(function (g) { return g.dimM || 20; })); src.push({ type: 'dimensions globales', mpp: mg, n: gl.length, tolPct: seuilPct + 100 * 0.6 / dm }); }
    (extra || []).forEach(function (x) { src.push(x); });
    var maxDiv = 0, bad = false;
    src.forEach(function (x) { x.ecartPct = 100 * (x.mpp / ref - 1); x.coherent = Math.abs(x.ecartPct) <= x.tolPct; if (!x.coherent) bad = true; if (Math.abs(x.ecartPct) > maxDiv) maxDiv = Math.abs(x.ecartPct); });
    /* incertitude relative sur l'échelle (1 écart-type) : plusieurs sources cohérentes = faible ; source unique = prudente */
    var fiables = src.filter(function (x) { return x.coherent; }), types = {}; fiables.forEach(function (x) { types[x.type] = 1; });
    var nt = Object.keys(types).length, cn = src.filter(function (x) { return x.type === 'cotes'; })[0], inc = nt >= 2 ? 0.05 : (types.cotes && cn.n >= 2 ? 0.1 : (types.cotes || types.cartouche || types['barre graphique'] ? 0.2 : 0.5));
    return { sources: src.map(function (x) { return { type: x.type, m_par_unite: r6(x.mpp), ecart_pct: Math.round(x.ecartPct * 1000) / 1000, coherent: x.coherent, n: x.n || 1, dispersion_pct: x.disp == null ? undefined : Math.round(x.disp * 1000) / 1000 }; }), divergencePct: Math.round(maxDiv * 1000) / 1000, aVerifier: bad, incertitudePct: inc, nbSourcesCoherentes: nt };
  }
  function r6(v) { return Math.round(v * 1e8) / 1e8; }
  function formatFeuille(w, h) {
    var a = Math.max(w, h) * PT_MM, b = Math.min(w, h) * PT_MM, F = { A0: [1189, 841], A1: [841, 594], A2: [594, 420], A3: [420, 297], A4: [297, 210] }, r = null;
    Object.keys(F).forEach(function (k) { if (Math.abs(a - F[k][0]) < 8 && Math.abs(b - F[k][1]) < 8) r = k; }); return r;
  }

  /* ---------- angle dominant ---------- */
  function angleDominant(segs) {
    var hist = new Float64Array(180);
    segs.forEach(function (s) { var dx = s.x2 - s.x1, dy = s.y2 - s.y1, L = Math.hypot(dx, dy); if (L < 5) return; var a = Math.atan2(dy, dx) * 180 / Math.PI; a = ((a % 90) + 90) % 90; hist[Math.round(a * 2) % 180] += L; });
    var bi = 0; for (var i = 1; i < 180; i++) if (hist[i] > hist[bi]) bi = i; var a0 = bi / 2; if (a0 > 45) a0 -= 90; return a0;
  }

  /* ---------- masque vecteur ---------- */
  function tracerLigne(m, w, h, x1, y1, x2, y2, ep) {
    var L = Math.hypot(x2 - x1, y2 - y1), n = Math.max(1, Math.ceil(L * 2)), r = Math.max(0, (ep - 1) / 2);
    for (var i = 0; i <= n; i++) {
      var t = i / n, x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t, xa = Math.floor(x - r), xb = Math.floor(x + r), ya = Math.floor(y - r), yb = Math.floor(y + r);
      for (var yy = ya; yy <= yb; yy++) { if (yy < 0 || yy >= h) continue; for (var xx = xa; xx <= xb; xx++) { if (xx < 0 || xx >= w) continue; m[yy * w + xx] = 1; } }
    }
  }
  function remplirPoly(m, w, h, pts) {
    var ys = pts.map(function (p) { return p[1]; }), y0 = Math.max(0, Math.floor(Math.min.apply(null, ys))), y1 = Math.min(h - 1, Math.ceil(Math.max.apply(null, ys)));
    for (var y = y0; y <= y1; y++) {
      var yc = y + 0.5, xs = [];
      for (var i = 0; i < pts.length; i++) { var a = pts[i], b = pts[(i + 1) % pts.length]; if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
      xs.sort(function (p, q) { return p - q; });
      for (var k = 0; k + 1 < xs.length; k += 2) { var xa = Math.max(0, Math.round(xs[k])), xb = Math.min(w - 1, Math.round(xs[k + 1]) - 1); for (var x = xa; x <= xb; x++) m[y * w + x] = 1; }
    }
  }

  /* Construit le masque des murs à partir de l'encre. mpx = mètres par pixel. mode : 'double' | 'simple' */
  function masqueMurs(ink, w, h, mpx, mode) {
    var Lmin = Math.max(3, Math.round(0.45 / mpx)), cf = Math.max(2, Math.round(0.40 / mpx)), tmin = Math.max(2, Math.round(0.05 / mpx));
    var inkH = fillGaps(ink, w, h, true, 2), inkV = fillGaps(ink, w, h, false, 2);
    var H = keepRuns(inkH, w, h, true, Lmin), V = keepRuns(inkV, w, h, false, Lmin);
    var fH = fillGaps(H, w, h, false, cf), fV = fillGaps(V, w, h, true, cf);
    var thick = openSquare(ink, w, h, tmin);
    var dbl = ou(ou(thick, fH), fV);
    /* ne garde que le « remplissage » entre traits : fH/fV contiennent aussi les traits H/V seuls : on retire ceux sans appariement */
    var pairH = new Uint8Array(ink.length), pairV = new Uint8Array(ink.length);
    for (var i = 0; i < ink.length; i++) { pairH[i] = (fH[i] && !H[i]) ? 1 : 0; pairV[i] = (fV[i] && !V[i]) ? 1 : 0; }
    var pH = dilate1(pairH, w, h, false, 3), pV = dilate1(pairV, w, h, true, 3);
    var wall = new Uint8Array(ink.length);
    for (var j = 0; j < ink.length; j++) { var d = 0; if (thick[j]) d = 1; else if ((fH[j] && pH[j]) || (fV[j] && pV[j])) d = 1; wall[j] = d; }
    return { wall: wall, H: H, V: V, thick: thick, paires: compter(pairH) + compter(pairV), lignes: compter(H) + compter(V), pixLignes: 0, Lmin: Lmin };
  }

  /* ---------- pièces depuis un masque de murs ---------- */
  function piecesDepuisMasque(wall, w, h, mpx, o) {
    o = o || {};
    var free = inv(wall), lab, n, bb, ar, ext = {};
    var cc = composantes(free, w, h); lab = cc.lab; n = cc.n; bb = cc.bbox; ar = cc.aire;
    function touchBorder(L) { var b = bb[L]; return b[0] === 0 || b[1] === 0 || b[2] === w - 1 || b[3] === h - 1; }
    var exterior = {}; for (var L = 1; L <= n; L++) if (touchBorder(L)) exterior[L] = 1;
    var finalLab = lab;
    if (o.coupures) { /* raster : séparer les pièces reliées par des passages étroits (portes non closes) */
      var s = Math.max(3, Math.round(o.coupures / mpx)); if (s % 2 === 0) s++;
      var cores = openSquare(free, w, h, s), cl = composantes(cores, w, h);
      var N = w * h, q = new Int32Array(N), qh = 0, qt = 0, lab2 = new Int32Array(N);
      /* graines : coeurs ; coeurs ayant des pixels hors-cadre => extérieur (label négatif géré par table) */
      var ext2 = {};
      for (var p = 0; p < N; p++) if (cl.lab[p]) { lab2[p] = cl.lab[p]; q[qt++] = p; }
      var nb = cl.n; for (var cI = 1; cI <= cl.n; cI++) { var cb = cl.bbox[cI]; if (cb[0] === 0 || cb[1] === 0 || cb[2] === w - 1 || cb[3] === h - 1) ext2[cI] = 1; }
      while (qh < qt) {
        var p1 = q[qh++], x = p1 % w, l2 = lab2[p1];
        if (x > 0 && free[p1 - 1] && !lab2[p1 - 1]) { lab2[p1 - 1] = l2; q[qt++] = p1 - 1; }
        if (x < w - 1 && free[p1 + 1] && !lab2[p1 + 1]) { lab2[p1 + 1] = l2; q[qt++] = p1 + 1; }
        if (p1 >= w && free[p1 - w] && !lab2[p1 - w]) { lab2[p1 - w] = l2; q[qt++] = p1 - w; }
        if (p1 < N - w && free[p1 + w] && !lab2[p1 + w]) { lab2[p1 + w] = l2; q[qt++] = p1 + w; }
      }
      /* composantes libres sans coeur (petites pièces) : labels nouveaux */
      for (var p2 = 0; p2 < N; p2++) if (free[p2] && !lab2[p2]) { nb++; lab2[p2] = nb; if (exterior[lab[p2]]) ext2[nb] = 1; }
      finalLab = lab2; exterior = ext2;
      var ar2 = new Array(nb + 1).fill(0), bb2 = new Array(nb + 1); for (var p3 = 0; p3 < N; p3++) { var l3 = lab2[p3]; if (!l3) continue; ar2[l3]++; var xx = p3 % w, yy = (p3 - xx) / w, b = bb2[l3]; if (!b) bb2[l3] = [xx, yy, xx, yy]; else { if (xx < b[0]) b[0] = xx; if (xx > b[2]) b[2] = xx; if (yy < b[1]) b[1] = yy; if (yy > b[3]) b[3] = yy; } }
      ar = ar2; bb = bb2; n = nb;
    }
    var minA = (o.surfaceMin || 0.8) / (mpx * mpx), regions = [];
    for (var Lr = 1; Lr <= n; Lr++) {
      if (exterior[Lr] || ar[Lr] < minA || !bb[Lr]) continue;
      var cnt = contourRegion(finalLab, w, h, Lr, bb[Lr]); if (!cnt) continue;
      regions.push({ id: Lr, contour: cnt, aire: ar[Lr], bbox: bb[Lr] });
    }
    return { regions: regions, lab: finalLab, exterior: exterior };
  }

  /* recale les arêtes d'un polygone rectilinéaire sur les traits sources (coordonnées px) */
  function aimanter(poly, segsPx, tol) {
    var n = poly.length; if (n < 4) return poly;
    var ori = [];
    for (var i = 0; i < n; i++) { var a = poly[i], b = poly[(i + 1) % n], dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]); if (dx > 3 && dy > 3) return poly; ori.push(dx <= dy); }
    var coord = [];
    for (var e = 0; e < n; e++) {
      var p = poly[e], q = poly[(e + 1) % n], vert = ori[e], c0 = vert ? (p[0] + q[0]) / 2 : (p[1] + q[1]) / 2, lo = vert ? Math.min(p[1], q[1]) : Math.min(p[0], q[0]), hi = vert ? Math.max(p[1], q[1]) : Math.max(p[0], q[0]), best = c0, bd = tol + 1e-9, bl = 0;
      segsPx.forEach(function (s) {
        var sv = Math.abs(s.x1 - s.x2) < 1e-3, sh = Math.abs(s.y1 - s.y2) < 1e-3; if (vert ? !sv : !sh) return;
        var sc = vert ? (s.x1 + s.x2) / 2 : (s.y1 + s.y2) / 2, d = Math.abs(sc - c0 - 0.5 * 0); if (d > tol) return;
        var sl = vert ? Math.min(s.y1, s.y2) : Math.min(s.x1, s.x2), sh2 = vert ? Math.max(s.y1, s.y2) : Math.max(s.x1, s.x2), ov = Math.min(hi, sh2) - Math.max(lo, sl); if (ov < 0.3 * (hi - lo) && ov < 6) return;
        if (d < bd || (Math.abs(d - bd) < 1e-9 && ov > bl)) { bd = d; best = sc; bl = ov; }
      });
      coord.push({ vert: vert, c: best });
    }
    var out = [];
    for (var k = 0; k < n; k++) { var prev = coord[(k + n - 1) % n], cur = coord[k]; if (prev.vert === cur.vert) { out.push(poly[k]); continue; } out.push(cur.vert ? [cur.c, prev.c] : [prev.c, cur.c]); }
    return out;
  }

  /* ---------- ajustement exact des contours (vecteur) : droites portées par les traits sources, angles = intersections ---------- */
  function interDroites(p1, d1, p2, d2) { var c = d1[0] * d2[1] - d1[1] * d2[0]; if (Math.abs(c) < 1e-9) return null; var t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / c; return [p1[0] + d1[0] * t, p1[1] + d1[1] * t, c]; }
  /* assemble un contour à partir d'une droite par côté : un côté non fiable (aretes[i].snap faux : seuil de porte, baie) voisin d'un côté fiable et parallèle à moins de maxProf adopte sa droite,
     les petits ressauts entre eux disparaissent, les sommets sont les intersections des droites voisines */
  function assemblerContour(poly, lines, aretes, maxProf, tol, stepMax, cornerMax) {
    var n = poly.length; stepMax = stepMax || maxProf; cornerMax = cornerMax || maxProf;
    var lens = poly.map(function (p, i) { var q = poly[(i + 1) % n]; return Math.hypot(q[0] - p[0], q[1] - p[1]); });
    if (maxProf) {
      var adopte = function (g, ref) { if (!lines[g] || !lines[ref] || !(aretes[ref].snap || aretes[ref].adopte) || aretes[g].snap || aretes[g].adopte) return false; var Lg = lines[g], Lr = lines[ref], c = Lg.d[0] * Lr.d[1] - Lg.d[1] * Lr.d[0]; if (Math.abs(c) > 0.026 || Lg.d[0] * Lr.d[0] + Lg.d[1] * Lr.d[1] < 0) return false; var off = Math.abs((Lg.p[0] - Lr.p[0]) * -Lr.d[1] + (Lg.p[1] - Lr.p[1]) * Lr.d[0]); if (off > maxProf) return false; lines[g] = Lr; aretes[g].adopte = true; return true; };
      for (var pass = 0; pass < 2; pass++) for (var g = 0; g < n; g++) {
        if (aretes[g].snap || aretes[g].adopte || lens[g] <= stepMax) continue;
        var pv = (g + n - 1) % n, k1 = 0; while (lens[pv] <= stepMax && k1++ < n) pv = (pv + n - 1) % n;
        var nx2 = (g + 1) % n, k2 = 0; while (lens[nx2] <= stepMax && k2++ < n) nx2 = (nx2 + 1) % n;
        if (!adopte(g, pv)) adopte(g, nx2);
      }
    }
    var R = [];
    var meme = function (A, B) { if (!A || !B) return false; if (A === B) return true; if (!maxProf) return false; var c = A.d[0] * B.d[1] - A.d[1] * B.d[0]; if (Math.abs(c) > 0.026 || A.d[0] * B.d[0] + A.d[1] * B.d[1] < 0) return false; return Math.abs((B.p[0] - A.p[0]) * -A.d[1] + (B.p[1] - A.p[1]) * A.d[0]) <= maxProf; };
    var e2 = 0;
    while (e2 < n) {
      var last = R.length ? R[R.length - 1] : null, ln = lines[e2];
      if (last && meme(last.line, ln)) { if (lens[e2] > last.dom) { last.line = ln; last.dom = lens[e2]; } e2++; continue; }
      if (maxProf && last && lens[e2] <= stepMax) {
        var j = e2, cum = 0; while (j < n && lens[j] <= stepMax) { cum += lens[j]; j++; }
        var nl = j < n ? lines[j] : (R.length ? R[0].line : null);
        if (nl && meme(last.line, nl)) { e2 = j; continue; }
        if (nl && last.line && Math.abs(last.line.d[0] * nl.d[1] - last.line.d[1] * nl.d[0]) > 0.7 && cum <= cornerMax) { e2 = j; continue; }
      }
      R.push({ line: ln, e: e2, dom: lens[e2] }); e2++;
    }
    while (R.length > 2 && meme(R[0].line, R[R.length - 1].line)) { if (R[R.length - 1].dom > R[0].dom) R[0].line = R[R.length - 1].line; R[0].e = R[R.length - 1].e; R.pop(); }
    var out = [], m = R.length;
    for (var k = 0; k < m; k++) {
      var a = R[(k + m - 1) % m].line, b = R[k].line, v = poly[R[k].e];
      if (a && b) { var I = interDroites(a.p, a.d, b.p, b.d); if (I && Math.abs(I[2]) > 0.17 && Math.hypot(I[0] - v[0], I[1] - v[1]) <= 2 * tol + 1) v = [I[0], I[1]]; }
      out.push(v);
    }
    return out;
  }
  /* Pour chaque côté du polygone (px), cherche les traits sources (faces de mur) parallèles à moins de 1,5 degré, à moins de tol, qui le recouvrent :
     la droite retenue est celle du groupe le plus long (portée exactement par le trait). Les sommets sont les intersections des droites voisines.
     Un côté sans trait source garde sa droite d'origine : aucune orthogonalité n'est imposée. Renvoie {poly, partSnap (part du périmètre calée), aretes:[{snap, ecart}]} */
  function ajusterContour(poly, faces, tol, maxProf) {
    var n = poly.length; if (n < 3) return { poly: poly, partSnap: 0, aretes: [] };
    var lines = [], aretes = [], tot = 0, snap = 0;
    for (var e = 0; e < n; e++) {
      var p = poly[e], q = poly[(e + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
      if (L < 1e-9) { lines.push(null); aretes.push({ snap: false, ecart: 0 }); continue; }
      var ux = dx / L, uy = dy / L, nx = -uy, ny = ux, cand = [];
      for (var i = 0; i < faces.length; i++) {
        var f = faces[i], fx = f.x2 - f.x1, fy = f.y2 - f.y1, fl = Math.hypot(fx, fy); if (fl < 1e-9) continue;
        if (Math.abs(ux * fy - uy * fx) / fl > 0.026) continue;
        var d = ((f.x1 + f.x2) / 2 - p[0]) * nx + ((f.y1 + f.y2) / 2 - p[1]) * ny; if (Math.abs(d) > 1.6 * tol) continue;
        var t1 = (f.x1 - p[0]) * ux + (f.y1 - p[1]) * uy, t2 = (f.x2 - p[0]) * ux + (f.y2 - p[1]) * uy, ov = Math.min(L, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2));
        if (ov < Math.min(0.3 * L, 6)) continue;
        cand.push({ f: f, d: d, ov: ov * (f.k || 1) });
      }
      var best = null, bs = 0, bd = 1e9;
      cand.forEach(function (c) { var sum = 0; cand.forEach(function (o) { if (Math.abs(o.d - c.d) < 0.35) sum += o.ov; }); if (sum > bs + 1e-9 || (Math.abs(sum - bs) < 1e-9 && Math.abs(c.d) < bd)) { bs = sum; best = c; bd = Math.abs(c.d); } });
      tot += L;
      if (best) { var gl = Math.hypot(best.f.x2 - best.f.x1, best.f.y2 - best.f.y1), gdx = (best.f.x2 - best.f.x1) / gl, gdy = (best.f.y2 - best.f.y1) / gl; if (gdx * ux + gdy * uy < 0) { gdx = -gdx; gdy = -gdy; } lines.push({ p: [best.f.x1, best.f.y1], d: [gdx, gdy] }); aretes.push({ snap: true, ecart: best.d }); snap += L; }
      else { lines.push({ p: p, d: [ux, uy] }); aretes.push({ snap: false, ecart: 0 }); }
    }
    var out = assemblerContour(poly, lines, aretes, maxProf, tol);
    return { poly: out, partSnap: tot ? snap / tot : 0, aretes: aretes };
  }
  /* retire les encoches et saillies minuscules (jambages de porte, jonctions, seuils peu profonds) : trois côtés consécutifs en créneau (aller-retour de même longueur), tous courts ou de profondeur <= maxProf et de largeur <= maxLarg */
  function retirerEncoches(poly, maxLen, tolEg, maxProf, maxLarg) {
    var o = poly.slice(), ch = true, guard = 0; tolEg = tolEg || 1.5;
    while (ch && o.length > 4 && guard++ < 200) {
      ch = false; var n = o.length;
      for (var i = 0; i < n; i++) {
        var a = o[i], b = o[(i + 1) % n], c = o[(i + 2) % n], d = o[(i + 3) % n], e1 = [b[0] - a[0], b[1] - a[1]], e2 = [c[0] - b[0], c[1] - b[1]], e3 = [d[0] - c[0], d[1] - c[1]], l1 = Math.hypot(e1[0], e1[1]), l2 = Math.hypot(e2[0], e2[1]), l3 = Math.hypot(e3[0], e3[1]);
        if (l1 < 1e-9 || l3 < 1e-9) continue;
        if (!((l1 <= maxLen && l2 <= maxLen && l3 <= maxLen) || (maxProf && l1 <= maxProf && l3 <= maxProf && l2 <= maxLarg))) continue;
        if (Math.abs(l1 - l3) > tolEg) continue;
        if (Math.abs(e1[0] * e2[0] + e1[1] * e2[1]) / (l1 * l2) > 0.08 || (e1[0] * e3[0] + e1[1] * e3[1]) / (l1 * l3) > -0.92) continue;
        var idx = [(i + 1) % n, (i + 2) % n].sort(function (x, y) { return y - x; }); idx.forEach(function (j) { o.splice(j, 1); }); ch = true; break;
      }
    }
    return o;
  }
  /* retire les pointes et petits ressauts : tant qu'un sommet forme avec ses voisins un triangle d'aire <= aireMax, il est supprimé (Visvalingam) */
  function retirerPointes(poly, aireMax) {
    var o = poly.slice();
    while (o.length > 4) {
      var bi = -1, ba = aireMax;
      for (var i = 0; i < o.length; i++) { var a = o[(i + o.length - 1) % o.length], b = o[i], c = o[(i + 1) % o.length], tr = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; if (tr <= ba) { ba = tr; bi = i; } }
      if (bi < 0) break; o.splice(bi, 1);
    }
    return o;
  }
  /* alignement orthogonal contrôlé : un côté à moins de tolDeg d'un axe est remis exactement sur l'axe, les côtés parallèles voisins distants de moins de maxProf fusionnent ;
     un côté plus oblique (mur réellement non orthogonal) garde sa droite. Le contour doit être dans le repère redressé. */
  function rectifierContour(poly, tolDeg, maxProf, tol, stepMax, cornerMax) {
    var n = poly.length; if (n < 4) return poly; var lines = [], ar = [], t = Math.tan(tolDeg * Math.PI / 180);
    for (var e = 0; e < n; e++) {
      var p = poly[e], q = poly[(e + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy); if (L < 1e-9) { lines.push(null); ar.push({ snap: true }); continue; }
      if (Math.abs(dy) <= t * Math.abs(dx)) lines.push({ p: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], d: [dx >= 0 ? 1 : -1, 0] });
      else if (Math.abs(dx) <= t * Math.abs(dy)) lines.push({ p: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], d: [0, dy >= 0 ? 1 : -1] });
      else lines.push({ p: p, d: [dx / L, dy / L] });
      ar.push({ snap: true });
    }
    return assemblerContour(poly, lines, ar, maxProf, tol, stepMax, cornerMax);
  }
  /* faces de mur candidates (px) : traits fins = leur axe ; traits épais (> 0,55 mm sur le papier) = leurs deux bords ; remplissages = leurs côtés */
  function construireFaces(segsR, fillsR, toPx, pxPt, mpp) {
    var faces = [];
    segsR.forEach(function (s) {
      if (s.courbe) return; var a = toPx([s.x1, s.y1]), b = toPx([s.x2, s.y2]), L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-9) return;
      if (s.w * PT_MM >= 0.55) { if (L * pxPt * mpp < 1.3) return; /* barre courte et épaisse : symbole de fenêtre ou de porte, pas une face de mur */ var h = s.w / pxPt / 2, nx = -(b[1] - a[1]) / L * h, ny = (b[0] - a[0]) / L * h; faces.push({ x1: a[0] + nx, y1: a[1] + ny, x2: b[0] + nx, y2: b[1] + ny, k: 0.9 }); faces.push({ x1: a[0] - nx, y1: a[1] - ny, x2: b[0] - nx, y2: b[1] - ny, k: 0.9 }); }
      else faces.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
    });
    fillsR.forEach(function (f) { var P = f.map(toPx); for (var i = 0; i < P.length; i++) { var a = P[i], b = P[(i + 1) % P.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-9) faces.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1] }); } });
    return faces;
  }

  function dedoubler(pts) { var o = []; pts.forEach(function (p) { var l = o[o.length - 1]; if (!l || Math.abs(l[0] - p[0]) > 1e-6 || Math.abs(l[1] - p[1]) > 1e-6) o.push(p); }); if (o.length > 1 && Math.abs(o[0][0] - o[o.length - 1][0]) < 1e-6 && Math.abs(o[0][1] - o[o.length - 1][1]) < 1e-6) o.pop(); return o; }
  /* ferme les interruptions de murs (portes, baies) : deux tronçons de mur colinéaires, longs, séparés de 0,55 à 1,15 m, sont reliés */
  function fermerOuvertures(wall, w, h, mpx, plage) {
    plage = plage || {}; var Lw = Math.max(3, Math.round(0.30 / mpx)), gmin = Math.round((plage.min || REGL.porteMin) / mpx), gmax = Math.round((plage.max || REGL.porteMax) / mpx), out = new Uint8Array(wall), nb = 0, ev = [];
    [true, false].forEach(function (horiz) {
      var n1 = horiz ? h : w, n2 = horiz ? w : h, st1 = horiz ? w : 1, st2 = horiz ? 1 : w;
      /* extrémité de tronçon posée sur un mur perpendiculaire (jonction en T) : ce n'est pas une porte */
      var jonction = function (i, j) { var x = horiz ? j : i, y = horiz ? i : j, c = 1, lim = Math.round(Lw * 1.2); if (horiz) { for (var yy = y - 1; yy >= 0 && wall[yy * w + x] && c < lim; yy--) c++; for (var y2 = y + 1; y2 < h && wall[y2 * w + x] && c < lim; y2++) c++; } else { for (var xx = x - 1; xx >= 0 && wall[y * w + xx] && c < lim; xx--) c++; for (var x2 = x + 1; x2 < w && wall[y * w + x2] && c < lim; x2++) c++; } return c >= lim; };
      var jonctionR = function (i, j, dir) { for (var r = 0; r <= 8; r++) { var jj = j + dir * r; if (jj >= 0 && jj < n2 && jonction(i, jj)) return true; } return false; };
      for (var i = 0; i < n1; i++) {
        var base = i * st1, prev = null, j = 0;
        while (j < n2) {
          if (wall[base + j * st2]) { var s0 = j; while (j < n2 && wall[base + j * st2]) j++; var e0 = j - 1; if (e0 - s0 + 1 >= Lw) { if (prev != null && s0 - prev - 1 >= gmin && s0 - prev - 1 <= gmax && !jonctionR(i, prev, -1) && !jonctionR(i, s0, 1)) { for (var k = prev + 1; k < s0; k++) out[base + k * st2] = 1; nb++; ev.push([horiz ? 1 : 0, i, prev, s0]); } prev = e0; } else prev = null; }
          else j++;
        }
      }
    });
    /* regroupe les barres de fermeture contiguës en ouvertures : {horiz, a:[x,y], b:[x,y], largeur} en pixels */
    var ouv = [], used = new Array(ev.length).fill(false);
    ev.sort(function (a, b) { return a[0] - b[0] || a[2] - b[2] || a[1] - b[1]; });
    for (var q = 0; q < ev.length; q++) {
      if (used[q]) continue; var g = [ev[q]]; used[q] = true;
      for (var r = q + 1; r < ev.length; r++) { var l = g[g.length - 1], e = ev[r]; if (!used[r] && e[0] === l[0] && Math.abs(e[2] - l[2]) <= 3 && Math.abs(e[3] - l[3]) <= 3 && e[1] - l[1] <= 2) { g.push(e); used[r] = true; } }
      var i0 = g[0][1], i1 = g[g.length - 1][1], pm = (g[0][2] + 1 + g[0][3] - 1) / 2, a0 = g[0][2] + 1, a1 = g[0][3], im = (i0 + i1 + 1) / 2;
      if (g.length < 3) continue;
      ouv.push(g[0][0] ? { a: [a0, im], b: [a1, im], largeur: a1 - a0, epaisseur: i1 - i0 + 1 } : { a: [im, a0], b: [im, a1], largeur: a1 - a0, epaisseur: i1 - i0 + 1 });
    }
    return { mask: out, nb: nb, ouvertures: ouv };
  }
  /* ---------- murs depuis le masque ---------- */
  function mursDepuisMasque(wall, w, h, mpx) {
    var Lw = Math.max(3, Math.round(0.30 / mpx)), res = [];
    [true, false].forEach(function (horiz) {
      var m = keepRuns(wall, w, h, horiz, Lw), cc = composantes(m, w, h);
      for (var L = 1; L <= cc.n; L++) {
        var b = cc.bbox[L], bw = b[2] - b[0] + 1, bh = b[3] - b[1] + 1, len = horiz ? bw : bh, th = horiz ? bh : bw;
        if (len < Lw || th * mpx > 0.7 || len < 1.5 * th) continue;
        res.push(horiz ? { a: [b[0], (b[1] + b[3] + 1) / 2], b: [b[2] + 1, (b[1] + b[3] + 1) / 2], ep: th } : { a: [(b[0] + b[2] + 1) / 2, b[1]], b: [(b[0] + b[2] + 1) / 2, b[3] + 1], ep: th });
      }
    });
    return res;
  }

  /* ---------- ouvertures vecteur ---------- */
  function trouverPortes(chemins, mpp) {
    var portes = [];
    chemins.forEach(function (c) {
      var pts = c.pts; if (pts.length < 4) return; var P0 = pts[0], P1 = pts[Math.floor(pts.length / 2)], P2 = pts[pts.length - 1];
      var ci = cercle3(P0, P1, P2); if (!ci) return; var r = ci.r * mpp; if (r < 0.55 || r > 1.4) return;
      var ok = true; for (var i = 0; i < pts.length; i++) { if (Math.abs(Math.hypot(pts[i][0] - ci.cx, pts[i][1] - ci.cy) - ci.r) > 0.04 * ci.r) { ok = false; break; } }
      if (!ok) return;
      var a0 = Math.atan2(P0[1] - ci.cy, P0[0] - ci.cx), a2 = Math.atan2(P2[1] - ci.cy, P2[0] - ci.cx), d = Math.abs(a2 - a0); if (d > Math.PI) d = 2 * Math.PI - d;
      if (d < 0.8 * Math.PI / 2 || d > 1.2 * Math.PI / 2) return;
      portes.push({ c: [ci.cx, ci.cy], r: ci.r, p0: P0, p2: P2, largeur: r });
    });
    return portes;
  }
  function trouverFenetres(segs, mpp) { /* groupes de >=3 traits fins parallèles, alignés, de 0,4 à 3 m, espacés <= 0,15 m */
    var H = [], V = [];
    segs.forEach(function (s) { var dx = s.x2 - s.x1, dy = s.y2 - s.y1, L = Math.hypot(dx, dy), Lm = L * mpp; if (Lm < 0.4 || Lm > 3.2 || s.courbe) return; if (Math.abs(dy) < 1e-3 * L + 1e-6) H.push({ a: Math.min(s.x1, s.x2), b: Math.max(s.x1, s.x2), c: s.y1 }); else if (Math.abs(dx) < 1e-3 * L + 1e-6) V.push({ a: Math.min(s.y1, s.y2), b: Math.max(s.y1, s.y2), c: s.x1 }); });
    var out = [], tol = 0.04 / mpp, dmax = 0.15 / mpp;
    [[H, true], [V, false]].forEach(function (pair) {
      var arr = pair[0], horiz = pair[1], used = new Array(arr.length).fill(false);
      for (var i = 0; i < arr.length; i++) {
        if (used[i]) continue; var grp = [i];
        for (var j = 0; j < arr.length; j++) if (j !== i && !used[j] && Math.abs(arr[j].a - arr[i].a) < tol && Math.abs(arr[j].b - arr[i].b) < tol && Math.abs(arr[j].c - arr[i].c) < dmax) grp.push(j);
        if (grp.length >= 3) { grp.forEach(function (g) { used[g] = true; }); var cs = grp.map(function (g) { return arr[g].c; }), cm = (Math.min.apply(null, cs) + Math.max.apply(null, cs)) / 2; out.push(horiz ? { a: [arr[i].a, cm], b: [arr[i].b, cm], largeur: (arr[i].b - arr[i].a) * mpp } : { a: [cm, arr[i].a], b: [cm, arr[i].b], largeur: (arr[i].b - arr[i].a) * mpp }); }
      }
    });
    return out;
  }

  /* ---------- étiquettes ---------- */
  function etiqueterPieces(pieces, textes, mpp2) {
    pieces.forEach(function (p) {
      var inside = textes.filter(function (t) { return dansPoly([t.x + (Math.cos(t.ang) * t.w) / 2, t.y + (Math.sin(t.ang) * t.w) / 2], p.ptsU); });
      var nom = [], surf = null;
      inside.sort(function (a, b) { return b.y - a.y || a.x - b.x; });
      inside.forEach(function (t) { var m = /(\d+(?:[.,]\d+)?)\s*m\s*[²2]/i.exec(t.str); if (m) { surf = parseFloat(m[1].replace(',', '.')); return; } if (/^[\d\s.,]+$/.test(t.str)) return; nom.push(t.str); });
      p.etiquette = nom.join(' ').trim() || null; p.surfaceEcrite = surf;
    });
  }

  /* ---------- pipeline vectoriel ---------- */
  function ptsVers(poly, f) { return poly.map(f); }
  async function analyserVecteur(ex, opts, diag, t0) {
    var PW = ex.PW, PH = ex.PH, texts = ex.textes;
    /* segments sombres, pleins, non pointillés ; on écarte le cadre de feuille (trait > 90 % de la page) */
    var sombres = ex.segs.filter(function (s) { return s.lum < 0.6 && !s.dash && Math.hypot(s.x2 - s.x1, s.y2 - s.y1) < 0.9 * Math.max(PW, PH); });
    var ang = angleDominant(sombres), cosA = Math.cos(-ang * Math.PI / 180), sinA = Math.sin(-ang * Math.PI / 180);
    if (Math.abs(ang) < 0.2) { ang = 0; cosA = 1; sinA = 0; }
    var rot = function (x, y) { return [x * cosA - y * sinA, x * sinA + y * cosA]; };
    var rotBack = function (x, y) { return [x * cosA + y * sinA, -x * sinA + y * cosA]; };
    /* échelle (a priori) */
    var cart = echelleCartouche(texts), votes = echelleCotes(ex.segs, texts, PW, PH), barre = echelleBarre(texts);
    var main = sombres, bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    main.forEach(function (s) { [[s.x1, s.y1], [s.x2, s.y2]].forEach(function (p) { if (p[0] < bx0) bx0 = p[0]; if (p[1] < by0) by0 = p[1]; if (p[0] > bx1) bx1 = p[0]; if (p[1] > by1) by1 = p[1]; }); });
    ex.fills.forEach(function (f) { if (f.lum < 0.4) f.pts.forEach(function (p) { if (p[0] < bx0) bx0 = p[0]; if (p[1] < by0) by0 = p[1]; if (p[0] > bx1) bx1 = p[0]; if (p[1] > by1) by1 = p[1]; }); });
    var emprise = emprisePlan(main, PW, PH), glob = emprise ? cotesGlobales(texts, emprise) : [];
    var ech = choisirEchelle(PW, PH, cart, votes, barre, glob, diag);
    var mppA = ech ? ech.mpp : 100 * PT_MM / 1000;   /* mètres par point (supposé 1/100 si inconnu) */
    if (!ech) { var bestC = -1; [100, 50, 200, 20, 500].forEach(function (N) { var c = trouverPortes(ex.chemins, N * PT_MM / 1000).length; if (c > bestC) { bestC = c; mppA = N * PT_MM / 1000; } }); }
    var res = await calculerPieces(ex, sombres, mppA, ang, rot, rotBack, diag, opts, emprise);
    /* échelle par surfaces écrites si encore inconnue */
    if (!ech) {
      var rap = res.pieces.filter(function (p) { return p.surfaceEcrite && p.surfacePdf > 0; }).map(function (p) { return Math.sqrt(p.surfaceEcrite / (p.surfacePdf * mppA * mppA)) * mppA; });
      if (rap.length >= 2) { var m0 = rap[0], ok = rap.filter(function (v) { return Math.abs(v - m0) / m0 < 0.02; }); if (ok.length >= 2) { var nn = m0 / (PT_MM / 1000), sn = stdProche(nn, 0.03); ech = { mpp: sn ? sn * PT_MM / 1000 : m0, source: 'surfaces écrites dans les pièces (' + ok.length + ')', confiance: 0.75, N: nn }; if (Math.abs(ech.mpp - mppA) / mppA > 0.12) res = await calculerPieces(ex, sombres, ech.mpp, ang, rot, rotBack, diag, opts, emprise); } }
    }
    /* source supplémentaire : surfaces écrites dans les pièces (comparées aux surfaces tracées à l'échelle retenue) */
    if (ech && ech.croise && !/surfaces écrites/.test(ech.source)) {
      var rapS = res.pieces.filter(function (p) { return p.surfaceEcrite && p.aireM2 > 0; }).map(function (p) { return Math.sqrt(p.surfaceEcrite / p.aireM2); });
      if (rapS.length >= 2) {
        var mS = medianeNum(rapS), dispS = 100 * (Math.max.apply(null, rapS) - Math.min.apply(null, rapS)) / mS;
        if (dispS <= 3) { var cr2 = croiserEchelles(ech, cart, votes, barre, glob, 0.5, [{ type: 'surfaces écrites', mpp: ech.mpp * mS, n: rapS.length, tolPct: 1.0, disp: dispS }]); ech.croise = cr2; if (cr2.aVerifier) { ech.confiance = Math.min(ech.confiance, 0.5); diag.push({ niveau: 'avertissement', msg: 'Échelle à vérifier : les surfaces écrites dans les pièces ne correspondent pas à l\'échelle retenue (écart ' + cr2.sources.filter(function (x) { return x.type === 'surfaces écrites'; })[0].ecart_pct.toFixed(2) + ' %).' }); } }
      }
    }
    return { res: res, ech: ech, cart: cart, ang: ang };
  }
  function emprisePlan(segs, PW, PH) { /* emprise du plus gros amas de traits reliés (exclut cartouche, cotes éloignées) */
    if (!segs.length) return null;
    var n = segs.length, par = new Int32Array(n); for (var i = 0; i < n; i++) par[i] = i;
    function find(x) { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; }
    /* grille spatiale des extrémités */
    var g = new Map(), cs = 1.5;
    function key(x, y) { return Math.round(x / cs) + ',' + Math.round(y / cs); }
    for (var k = 0; k < n; k++) { var s = segs[k]; [[s.x1, s.y1], [s.x2, s.y2]].forEach(function (p) { var kk = key(p[0], p[1]), l = g.get(kk); if (!l) g.set(kk, [k]); else { l.forEach(function (o) { var a = find(o), b = find(k); if (a !== b) par[a] = b; }); l.push(k); } }); }
    var cnt = {}, box = {}, tot = {};
    for (var m = 0; m < n; m++) { var r = find(m), s2 = segs[m], L = Math.hypot(s2.x2 - s2.x1, s2.y2 - s2.y1); tot[r] = (tot[r] || 0) + L; var b = box[r] || (box[r] = [1e9, 1e9, -1e9, -1e9]); [[s2.x1, s2.y1], [s2.x2, s2.y2]].forEach(function (p) { if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1]; if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1]; }); }
    var best = null, bl = 0; Object.keys(tot).forEach(function (r) { if (tot[r] > bl) { bl = tot[r]; best = r; } });
    var b2 = box[best]; return { x0: b2[0], y0: b2[1], x1: b2[2], y1: b2[3], w: b2[2] - b2[0], h: b2[3] - b2[1] };
  }
  async function calculerPieces(ex, sombres, mpp, ang, rot, rotBack, diag, opts, emprise) {
    /* tout est calculé en repère tourné (axes alignés) ; pixel = pxPt points */
    var segsR = sombres.map(function (s) { var a = rot(s.x1, s.y1), b = rot(s.x2, s.y2); return { x1: a[0], y1: a[1], x2: b[0], y2: b[1], w: s.w, courbe: s.courbe }; });
    var fillsR = ex.fills.filter(function (f) { return f.lum < 0.4; }).map(function (f) { return f.pts.map(function (p) { return rot(p[0], p[1]); }); });
    var bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    var ref = segsR; if (emprise) { var c = rot((emprise.x0 + emprise.x1) / 2, (emprise.y0 + emprise.y1) / 2); }
    segsR.forEach(function (s) { [[s.x1, s.y1], [s.x2, s.y2]].forEach(function (p) { if (p[0] < bx0) bx0 = p[0]; if (p[1] < by0) by0 = p[1]; if (p[0] > bx1) bx1 = p[0]; if (p[1] > by1) by1 = p[1]; }); });
    fillsR.forEach(function (f) { f.forEach(function (p) { if (p[0] < bx0) bx0 = p[0]; if (p[1] < by0) by0 = p[1]; if (p[0] > bx1) bx1 = p[0]; if (p[1] > by1) by1 = p[1]; }); });
    var marge = 1.5 / mpp; bx0 -= marge; by0 -= marge; bx1 += marge; by1 += marge;
    var aireCells = 16e6, pxPt = Math.max(0.01 / mpp, Math.sqrt(((bx1 - bx0) * (by1 - by0)) / aireCells), 0.02 / 1);
    if (!(pxPt > 0)) pxPt = 0.5;
    var W = Math.ceil((bx1 - bx0) / pxPt), Hh = Math.ceil((by1 - by0) / pxPt), mpx = pxPt * mpp;
    var toPx = function (p) { return [(p[0] - bx0) / pxPt, (p[1] - by0) / pxPt]; };
    var ink = new Uint8Array(W * Hh);
    segsR.forEach(function (s) { var a = toPx([s.x1, s.y1]), b = toPx([s.x2, s.y2]); tracerLigne(ink, W, Hh, a[0], a[1], b[0], b[1], Math.max(1, s.w / pxPt)); });
    fillsR.forEach(function (f) { remplirPoly(ink, W, Hh, f.map(toPx)); });
    await tick();
    var mm = masqueMurs(ink, W, Hh, mpx, 'double');
    var mode = 'double', wall = mm.wall;
    /* traits simples : peu d'appariements -> les murs sont les traits eux-mêmes (amas principal) */
    var cartes = compter(mm.wall);
    if (cartes < 0.35 * (mm.lignes + 1)) {
      mode = 'simple';
      var long1 = ou(mm.H, mm.V), inkS = ink;
      wall = dilate1(dilate1(inkS, W, Hh, true, 3), W, Hh, false, 3);
      diag.push({ niveau: 'info', msg: 'Murs dessinés en trait simple : la limite des pièces est prise sur l\'axe du trait.' });
    }
    await tick();
    var murs = mursDepuisMasque(mm.wall, W, Hh, mpx);
    /* portes : arcs */
    var epL = murs.map(function (m) { return m.ep; }).sort(function (a, b) { return a - b; }), epMed = epL.length ? epL[Math.floor(epL.length / 2)] : 0;
    var arcsPdf = trouverPortes(ex.chemins, mpp), ouvertures = [], closers = wall.slice();
    arcsPdf.forEach(function (d) {
      var c = rot(d.c[0], d.c[1]), p0 = rot(d.p0[0], d.p0[1]), p2 = rot(d.p2[0], d.p2[1]);
      /* l'ouverture est le rayon dont l'extrémité est sur l'axe du mur : on prend celui qui est le plus aligné sur un axe */
      var cand = [p0, p2].map(function (p) { var dx = p[0] - c[0], dy = p[1] - c[1]; return { p: p, al: Math.min(Math.abs(dx), Math.abs(dy)) / Math.hypot(dx, dy) }; });
      /* le vantail relie la charnière à p0 ou p2 ; l'autre rayon aboutit sur le mur : celui qui n'a pas de trait de vantail */
      var rayon = null;
      [p0, p2].forEach(function (p) { var dx = p[0] - c[0], dy = p[1] - c[1]; var aSeg = segsR.some(function (s) { var d1 = Math.hypot(s.x1 - c[0], s.y1 - c[1]), d2 = Math.hypot(s.x2 - p[0], s.y2 - p[1]), d3 = Math.hypot(s.x2 - c[0], s.y2 - c[1]), d4 = Math.hypot(s.x1 - p[0], s.y1 - p[1]); return !s.courbe && ((d1 < 1.5 && d2 < 1.5) || (d3 < 1.5 && d4 < 1.5)); }); if (!aSeg && !rayon) rayon = p; });
      if (!rayon) rayon = cand[0].al < cand[1].al ? p0 : p2;
      var u = [rayon[0] - c[0], rayon[1] - c[1]], L = Math.hypot(u[0], u[1]); u = [u[0] / L, u[1] / L];
      var nrm = [-u[1], u[0]];
      /* épaisseur locale du mur : balayage perpendiculaire derrière la charnière */
      var S = [c[0] - u[0] * 0.04 / mpp, c[1] - u[1] * 0.04 / mpp], sp = toPx(S), t1 = 0, t2 = 0, found = false;
      if (mm.wall[Math.round(sp[1]) * W + Math.round(sp[0])]) { found = true; for (var s = 1; s < 0.8 / mpx; s++) { var q = [sp[0] + nrm[0] * s, sp[1] + nrm[1] * s]; if (!mm.wall[Math.round(q[1]) * W + Math.round(q[0])]) break; t1 = s; } for (var s2 = 1; s2 < 0.8 / mpx; s2++) { var q2 = [sp[0] - nrm[0] * s2, sp[1] - nrm[1] * s2]; if (!mm.wall[Math.round(q2[1]) * W + Math.round(q2[0])]) break; t2 = s2; } }
      if (!found) { t1 = t2 = Math.max(1, (epMed ? epMed / 2 : 0.06 / mpx)); }
      var cpx = toPx(c), ex2 = toPx(rayon), nx = nrm[0], ny = nrm[1];
      var quad = [[cpx[0] + nx * (t1 + 1), cpx[1] + ny * (t1 + 1)], [ex2[0] + nx * (t1 + 1), ex2[1] + ny * (t1 + 1)], [ex2[0] - nx * (t2 + 1), ex2[1] - ny * (t2 + 1)], [cpx[0] - nx * (t2 + 1), cpx[1] - ny * (t2 + 1)]];
      remplirPoly(closers, W, Hh, quad);
      ouvertures.push({ type: 'porte', a: rotBack(c[0], c[1]), b: rotBack(rayon[0], rayon[1]), largeurU: L, origine: 'pdf-vecteur', confiance: 0.85 });
    });
    var fen = trouverFenetres(segsR, mpp); fen.forEach(function (f) { ouvertures.push({ type: 'fenetre', a: rotBack(f.a[0], f.a[1]), b: rotBack(f.b[0], f.b[1]), largeurU: f.largeur / mpp, origine: 'pdf-vecteur', confiance: 0.7 }); });
    var foV = (opts && opts.fermetureVecteur === false) ? null : fermerOuvertures(closers, W, Hh, mpx, opts && opts.fermeture);
    var rr = piecesDepuisMasque(foV ? foV.mask : closers, W, Hh, mpx, { surfaceMin: 0.8 }); if (foV && foV.nb) diag.push({ niveau: 'info', msg: foV.nb + ' interruption(s) de mur sans arc de porte refermée(s) (largeur entre ' + ((opts && opts.fermeture && opts.fermeture.min) || 0.55) + ' et ' + ((opts && opts.fermeture && opts.fermeture.max) || 1.15) + ' m).' });
    /* simple : ne garder que ce qui est entouré par l'amas principal */
    var pieces = [], faces = construireFaces(segsR, fillsR, toPx, pxPt, mpp), tolPx = Math.max(3, 0.04 / mpx);
    rr.regions.forEach(function (rg) {
      var poly = epurer(dp(rg.contour, 0.9)); poly = epurer(retirerEncoches(poly, 0.15 / mpx, 1.5, 0.06 / mpx, 1.5 / mpx)); var aj = ajusterContour(poly, faces, tolPx, 0.05 / mpx); poly = epurer(epurerTol(dedoubler(aj.poly), 0.5));
      var ptsR = poly.map(function (p) { return [bx0 + p[0] * pxPt, by0 + p[1] * pxPt]; }), ptsU = ptsR.map(function (p) { return rotBack(p[0], p[1]); });
      var ar = Math.abs(aire(ptsU));
      var sgp = Math.sqrt(0.0007 * 0.0007 + Math.pow((1 - aj.partSnap) * 0.5 * mpx, 2));
      pieces.push({ ptsU: ptsU, surfacePdf: ar, aireM2: ar * mpp * mpp, mode: mode, partSnap: aj.partSnap, partFiable: aj.partSnap, pixelM: mpx, sigmaPosU: sgp / mpp });
    });
    etiqueterPieces(pieces, ex.textes, mpp * mpp);
    return { pieces: pieces, murs: murs.map(function (m) { var a = rotBack(bx0 + m.a[0] * pxPt, by0 + m.a[1] * pxPt), b = rotBack(bx0 + m.b[0] * pxPt, by0 + m.b[1] * pxPt); return { aU: a, bU: b, epU: m.ep * pxPt }; }), ouvertures: ouvertures, mode: mode, pxPt: pxPt, mpx: mpx, bbox: [bx0, by0, bx1, by1] };
  }

  /* ---------- pipeline raster ---------- */
  function otsu(gray, n) {
    var hist = new Int32Array(256), step = Math.max(1, Math.floor(n / 2e6)); var tot = 0;
    for (var i = 0; i < n; i += step) { hist[gray[i]]++; tot++; }
    var sum = 0; for (var t = 0; t < 256; t++) sum += t * hist[t];
    var sB = 0, wB = 0, best = 0, th = 128;
    for (var t2 = 0; t2 < 256; t2++) { wB += hist[t2]; if (!wB) continue; var wF = tot - wB; if (!wF) break; sB += t2 * hist[t2]; var mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; th = t2; } }
    return th;
  }
  function normaliserFond(gray, w, h) { /* divise par le fond estimé (blocs 32x32, maximum) : corrige les ombres de scan */
    var bs = 32, bw = Math.ceil(w / bs), bh = Math.ceil(h / bs), bgm = new Float32Array(bw * bh);
    for (var by = 0; by < bh; by++) for (var bx = 0; bx < bw; bx++) { var m = 0; for (var y = by * bs; y < Math.min(h, by * bs + bs); y += 2) for (var x = bx * bs; x < Math.min(w, bx * bs + bs); x += 2) { var v = gray[y * w + x]; if (v > m) m = v; } bgm[by * bw + bx] = m || 255; }
    var out = new Uint8Array(w * h);
    for (var y2 = 0; y2 < h; y2++) { var fy = Math.min(bh - 1, Math.max(0, (y2 + 0.5) / bs - 0.5)), y0 = Math.floor(fy), y1 = Math.min(bh - 1, y0 + 1), ty = fy - y0; for (var x2 = 0; x2 < w; x2++) { var fx = Math.min(bw - 1, Math.max(0, (x2 + 0.5) / bs - 0.5)), x0 = Math.floor(fx), x1 = Math.min(bw - 1, x0 + 1), tx = fx - x0; var bg = (bgm[y0 * bw + x0] * (1 - tx) + bgm[y0 * bw + x1] * tx) * (1 - ty) + (bgm[y1 * bw + x0] * (1 - tx) + bgm[y1 * bw + x1] * tx) * ty; var v2 = gray[y2 * w + x2] * 255 / Math.max(80, bg); out[y2 * w + x2] = v2 > 255 ? 255 : v2; } }
    return out;
  }
  /* bruit du fond (écart-type) : médiane des différences horizontales entre pixels voisins clairs */
  function bruitFond(gray, w, h) {
    var d = [], st = Math.max(1, Math.floor(Math.sqrt(w * h / 3e5)));
    for (var y = 0; y < h; y += st) for (var x = 0; x + 1 < w; x += st) { var a = gray[y * w + x], b = gray[y * w + x + 1]; if (a > 200 && b > 200) d.push(Math.abs(a - b)); }
    if (d.length < 100) return 4; d.sort(function (p, q) { return p - q; }); return Math.max(1, 1.4826 * d[d.length >> 1] / Math.SQRT2 * 1.0);
  }
  /* binarisation à hystérésis bornée : encre forte (gris < th) + pixels faibles (gris < thH) à moins de 3 pixels d'encre forte reliés par des pixels faibles :
     recolle les traits fins pointillés par le bruit sans laisser le bruit de fond se propager */
  function binariserHysteresis(gray, w, h, th, thH, ink) {
    var n = w * h, q = new Int32Array(n), dist = new Uint8Array(n), qh = 0, qt = 0, i;
    for (i = 0; i < n; i++) { if (gray[i] < th) { ink[i] = 1; q[qt++] = i; } else ink[i] = 0; }
    if (thH <= th) return;
    while (qh < qt) {
      var p = q[qh++], dp1 = dist[p]; if (dp1 >= 3) continue; var x = p % w, y = (p - x) / w;
      for (var dy = -1; dy <= 1; dy++) { var yy = y + dy; if (yy < 0 || yy >= h) continue; for (var dx = -1; dx <= 1; dx++) { var xx = x + dx; if (xx < 0 || xx >= w) continue; var k = yy * w + xx; if (!ink[k] && gray[k] < thH) { ink[k] = 1; dist[k] = dp1 + 1; q[qt++] = k; } } }
    }
  }
  /* poussières : composantes d'encre de moins de 8 pixels */
  function despeckle(ink, w, h) { var cc = composantes(ink, w, h); for (var i = 0; i < ink.length; i++) if (ink[i] && cc.aire[cc.lab[i]] < 8) ink[i] = 0; }
  function angleRaster(ink, w, h) { /* angle de redressement par profil de projection sur les pixels d'encre sous-échantillonnés */
    var pts = [], step = Math.max(1, Math.floor(Math.sqrt(compter(ink) / 120000)));
    for (var y = 0; y < h; y += step) for (var x = 0; x < w; x += step) if (ink[y * w + x]) pts.push(x, y);
    function sc2(a, bin) { var c = Math.cos(a), s = Math.sin(a), h1 = new Map(), h2 = new Map(); for (var i = 0; i < pts.length; i += 2) { var v = Math.round((-pts[i] * s + pts[i + 1] * c) / bin), u = Math.round((pts[i] * c + pts[i + 1] * s) / bin); h1.set(v, (h1.get(v) || 0) + 1); h2.set(u, (h2.get(u) || 0) + 1); } var t = 0; h1.forEach(function (n) { t += n * n; }); h2.forEach(function (n) { t += n * n; }); return t; }
    var best = 0, bs = -1, d2r = Math.PI / 180, Lr = Math.max(w, h) * 0.6;
    function balayer(c0, demi, pas, bin) { for (var a = c0 - demi; a <= c0 + demi + 1e-9; a += pas) { var sc = sc2(a * d2r, bin); if (sc > bs) { bs = sc; best = a; } } }
    balayer(0, 8, 0.4, Math.max(2, Math.round(Lr * 0.2 * d2r)));
    var c1 = best; bs = -1; balayer(c1, 0.4, 0.08, Math.max(1.5, Math.round(Lr * 0.04 * d2r * 10) / 10));
    var c2 = best; bs = -1; balayer(c2, 0.08, 0.02, 1);
    return best; /* degrés : rotation à appliquer pour que les lignes deviennent horizontales (sens image) */
  }
  function pivoter(gray, w, h, deg) { /* rotation bilinéaire autour du centre, fond blanc */
    var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), cx = w / 2, cy = h / 2, out = new Uint8Array(w * h);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var dx = x - cx, dy = y - cy, sx = c * dx - s * dy + cx, sy = s * dx + c * dy + cy;
      if (sx < 0 || sy < 0 || sx >= w - 1 || sy >= h - 1) { out[y * w + x] = 255; continue; }
      var x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, i = y0 * w + x0;
      out[y * w + x] = (gray[i] * (1 - fx) + gray[i + 1] * fx) * (1 - fy) + (gray[i + w] * (1 - fx) + gray[i + w + 1] * fx) * fy;
    }
    return out;
  }
  /* ---------- affinage sous-pixel des contours (scans) ----------
     Pour chaque côté d'un polygone grossier : profils d'intensité perpendiculaires (pleine résolution, interpolation bilinéaire), position du bord
     au dixième de pixel (centre du trait pour un trait fin, passage à mi-hauteur pour un mur plein), droite ajustée par moindres carrés robustes
     sur toute la longueur du mur, orthogonalité imposée seulement quand l'écart est dans le bruit, angles = intersections des droites ajustées. */
  function echantillonneur(gris, w, h, angDeg, cx, cy) {
    var a = angDeg * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a), rot = Math.abs(angDeg) > 0.03;
    return function (U, V) {
      var X = U, Y = V;
      if (rot) { var dx = U - cx, dy = V - cy; X = c * dx - sn * dy + cx; Y = sn * dx + c * dy + cy; }
      var fx = X - 0.5, fy = Y - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy); if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) return -1;
      var tx = fx - x0, ty = fy - y0, i = y0 * w + x0;
      return 1 - ((gris[i] * (1 - tx) + gris[i + 1] * tx) * (1 - ty) + (gris[i + w] * (1 - tx) + gris[i + w + 1] * tx) * ty) / 255;   /* noirceur 0 (blanc) .. 1 (noir) */
    };
  }
  function medianeNum(a) { if (!a.length) return 0; var b = a.slice().sort(function (x, y) { return x - y; }), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }
  /* ajustement robuste s = a + b t ; pente imposée si bFixe != null ; renvoie {a, b, sigma, n} */
  function ajusterRobuste(T, S, bFixe) {
    var n = T.length, w = new Array(n).fill(1), a = medianeNum(S), b = bFixe == null ? 0 : bFixe, sigma = 1;
    for (var it = 0; it < 8; it++) {
      if (bFixe != null) { var sw = 0, ss = 0; for (var i = 0; i < n; i++) { sw += w[i]; ss += w[i] * (S[i] - b * T[i]); } a = sw ? ss / sw : a; }
      else { var W = 0, Wt = 0, Ws = 0, Wtt = 0, Wts = 0; for (var j = 0; j < n; j++) { W += w[j]; Wt += w[j] * T[j]; Ws += w[j] * S[j]; Wtt += w[j] * T[j] * T[j]; Wts += w[j] * T[j] * S[j]; } var den = W * Wtt - Wt * Wt; if (Math.abs(den) > 1e-9 && W > 2) { b = (W * Wts - Wt * Ws) / den; a = (Ws - b * Wt) / W; } else a = W ? Ws / W : a; }
      var r = []; for (var k = 0; k < n; k++) r.push(Math.abs(S[k] - a - b * T[k])); sigma = Math.max(0.12, 1.4826 * medianeNum(r));
      for (var m = 0; m < n; m++) w[m] = r[m] > 3 * sigma ? 0 : 1;
    }
    var nn = 0, v = 0; for (var q = 0; q < n; q++) if (w[q]) { nn++; var rr = S[q] - a - b * T[q]; v += rr * rr; }
    return { a: a, b: b, sigma: nn > 2 ? Math.sqrt(v / (nn - 2)) : sigma, n: nn };
  }
  /* profils le long d'un côté : renvoie {T, S, classe} (S : décalage du bord vers l'intérieur de la pièce, en pixels pleine résolution) */
  function profilsArete(samp, P, u, nIn, L, G) {
    var T = [], S = [], cls = [], marge = Math.max(0.12 * L, G.margePx), pas = Math.max(1, (L - 2 * marge) / 500), win = G.win, prof = G.profondeur, dS = 0.5, K = Math.round((2 * win + prof) / dS) + 1;
    var d = new Float32Array(K);
    for (var t = marge; t <= L - marge; t += pas) {
      var ox = P[0] + u[0] * t, oy = P[1] + u[1] * t, bad = false;
      for (var k = 0; k < K; k++) { var sv = win - k * dS, v = samp(ox + nIn[0] * sv, oy + nIn[1] * sv); if (v < 0) { bad = true; break; } d[k] = v; }
      if (bad) continue;
      if (d[0] > 0.2 || d[1] > 0.2) continue;                                  /* encre côté pièce : mobilier, texte */
      var a = -1; for (var i = 1; i < K; i++) if (d[i] > 0.2) { a = i; break; }
      if (a < 2) continue;
      var ip = a, ie = Math.min(K - 1, a + Math.round(1.2 * G.pxMm / dS)); for (var iq = a; iq <= ie; iq++) if (d[iq] > d[ip]) ip = iq;
      var je = -1, lim = Math.min(K - 1, ip + Math.round(0.9 * G.pxMm / dS)), seuil = Math.max(0.12, 0.35 * d[ip]); for (var j = ip + 1; j <= lim; j++) if (d[j] < seuil) { je = j; break; }
      var masse = 0; if (je >= 0) for (var qm = Math.max(0, a - 4); qm <= Math.min(K - 1, je + 4); qm++) masse += Math.max(0, d[qm] - 0.03) * dS;
      var thin = je >= 0 && masse < G.masseFin, s;
      if (thin) { var i0 = Math.max(0, a - 4), i1 = Math.min(K - 1, je + 6), sw = 0, ssw = 0; for (var q = i0; q <= i1; q++) { var dv = Math.max(0, d[q] - 0.04); sw += dv; ssw += dv * (win - q * dS); } if (sw < 0.3) continue; s = ssw / sw; }
      else {
        var pl = 0, np = 0; for (var q2 = a + Math.round(0.5 * G.minSolide / dS); q2 <= Math.min(K - 1, a + Math.round(G.minSolide / dS)); q2++) { pl += d[q2]; np++; } pl = np ? pl / np : d[a]; if (pl < 0.45) continue;
        var lv = 0.5 * Math.min(1, pl), qa = -1; for (var q3 = 1; q3 < K; q3++) if (d[q3] >= lv) { qa = q3; break; }
        if (qa < 1) continue; var fr = (lv - d[qa - 1]) / Math.max(1e-6, d[qa] - d[qa - 1]); s = win - (qa - 1 + fr) * dS;
      }
      T.push(t); S.push(s); cls.push(thin ? 1 : 0);   /* S > 0 : bord à l'intérieur de la pièce (côté de la normale rentrante) */
    }
    return { T: T, S: S, cls: cls };
  }
  /* G : {pxMm (px pleine résolution par mm papier), win, profondeur, margePx, masseFin, minSolide, mpx (m par px pleine résolution)}
     polys : sommets en px pleine résolution (repère redressé). Renvoie [{pts, aretes:[{L, nValid, sigmaPx, classe, oblique, retenue}], delta0Deg}] */
  function affinerContours(samp, polys, G) {
    var edgeRes = [];
    polys.forEach(function (poly, pi) {
      var n = poly.length, sgn = aire(poly) >= 0 ? 1 : -1, ed = [];
      for (var e = 0; e < n; e++) {
        var P = poly[e], Q = poly[(e + 1) % n], dx = Q[0] - P[0], dy = Q[1] - P[1], L = Math.hypot(dx, dy); if (L < 1e-6) { ed.push(null); continue; }
        var u = [dx / L, dy / L], nIn = sgn > 0 ? [-u[1], u[0]] : [u[1], -u[0]];
        var pr = profilsArete(samp, P, u, nIn, L, G), nTot = Math.max(1, Math.floor((L - 2 * Math.max(0.12 * L, G.margePx)) / Math.max(1, (L - 2 * Math.max(0.12 * L, G.margePx)) / 500)) + 1);
        var n1 = pr.cls.reduce(function (a, b) { return a + b; }, 0), thin = n1 >= 0.35 * pr.cls.length, T = [], S = [];
        for (var i = 0; i < pr.T.length; i++) if ((pr.cls[i] === 1) === thin) { T.push(pr.T[i]); S.push(pr.S[i]); }
        var ok = T.length >= Math.max(10, 0.2 * nTot), fit = ok ? ajusterRobuste(T, S, null) : null; if (ok && (fit.sigma > 1.5 || fit.n < 0.5 * T.length || Math.abs(fit.a) > G.win - 1)) { ok = false; fit = null; }
        ed.push({ P: P, Q: Q, u: u, n: nIn, L: L, T: T, S: S, fit: fit, ok: ok, classe: thin ? 'fin' : 'plein', nTot: nTot });
      }
      edgeRes.push(ed);
    });
    /* rotation résiduelle globale : médiane pondérée des écarts d'axe des côtés longs et bien mesurés */
    var devs = [], wts = [];
    edgeRes.forEach(function (ed) { ed.forEach(function (E) { if (!E || !E.ok || E.L < 3 * G.margePx) return; var th = Math.atan2(E.u[1], E.u[0]) + E.fit.b / (1 + E.fit.b * E.fit.b), dv = th - Math.round(th / (Math.PI / 2)) * Math.PI / 2; if (Math.abs(dv) < 0.02) { devs.push(dv); wts.push(E.L); } }); });
    var d0 = 0; if (devs.length >= 2) { var idx = devs.map(function (_, i) { return i; }).sort(function (a, b) { return devs[a] - devs[b]; }), tw = wts.reduce(function (a, b) { return a + b; }, 0), cw = 0; for (var q = 0; q < idx.length; q++) { cw += wts[idx[q]]; if (cw >= tw / 2) { d0 = devs[idx[q]]; break; } } }
    var out = [];
    polys.forEach(function (poly, pi) {
      var n = poly.length, ed = edgeRes[pi], lines = [], aretes = [];
      for (var e = 0; e < n; e++) {
        var E = ed[e];
        if (!E) { lines.push(null); aretes.push({ L: 0, retenue: false }); continue; }
        if (!E.ok) { lines.push({ p: E.P, d: E.u }); aretes.push({ L: E.L, retenue: false, nValid: E.T.length, classe: E.classe }); continue; }
        var th = Math.atan2(E.u[1], E.u[0]) + Math.atan(E.fit.b), axe = Math.round(th / (Math.PI / 2)) * Math.PI / 2, ob = Math.abs(th - axe - d0) > 0.007 && E.L > 4 * G.margePx, fit = E.fit, bUse = fit.b;
        if (!ob) { var w = [Math.cos(axe + d0), Math.sin(axe + d0)], uw = w[0] * E.u[0] + w[1] * E.u[1], bf = (w[0] * E.n[0] + w[1] * E.n[1]) / (uw || 1e-9); if (Math.abs(bf) < 0.2) { fit = ajusterRobuste(E.T, E.S, bf); bUse = bf; } }
        var dir = [E.u[0] + bUse * E.n[0], E.u[1] + bUse * E.n[1]], dl = Math.hypot(dir[0], dir[1]); dir = [dir[0] / dl, dir[1] / dl];
        lines.push({ p: [E.P[0] + E.n[0] * fit.a, E.P[1] + E.n[1] * fit.a], d: dir });
        var neff = Math.max(3, fit.n / 4), sg = Math.sqrt(fit.sigma * fit.sigma / neff + 0.2 * 0.2);
        aretes.push({ L: E.L, retenue: true, nValid: E.T.length, sigmaPx: sg, classe: E.classe, oblique: ob, ecartPx: fit.a });
      }
      aretes.forEach(function (ar) { ar.snap = !!ar.retenue; });
      var pts = assemblerContour(poly, lines, aretes, 0.05 / G.mpx, G.win * 1.5, 0.5 / G.mpx, 0.2 / G.mpx);
      var Lt = 0, Lr = 0, s2 = 0, ls2 = 0; aretes.forEach(function (ar) { Lt += ar.L; if (ar.retenue) { Lr += ar.L; s2 += ar.sigmaPx * ar.sigmaPx * ar.L; } var sg = ar.retenue ? ar.sigmaPx : Math.max(G.win * 0.5, 2); ls2 += ar.L * ar.L * sg * sg; });
      out.push({ pts: pts, aretes: aretes, delta0Deg: d0 * 180 / Math.PI, stats: { partRetenue: Lt ? Lr / Lt : 0, sigmaPx: Lr ? Math.sqrt(s2 / Lr) : G.win, sigmaSurfPx2: ls2, perimPx: Lt, ob: aretes.filter(function (ar) { return ar.oblique; }).length } });
    });
    return out;
  }

  /* chaîne image -> pièces pour une échelle donnée (mpx = mètres par pixel) */
  function traiterRaster(ink0, w, h, mpx, ptPx, diag, verbeux, debug, plage) {
    var ink = erode1(erode1(dilate1(dilate1(ink0, w, h, true, 3), w, h, false, 3), w, h, true, 3), w, h, false, 3);
    var mm = masqueMurs(ink, w, h, mpx, 'double'), mode = 'double', wall = mm.wall;
    if (debug) debug({ ink: ink, wall: mm.wall, w: w, h: h });
    if (compter(mm.wall) < 0.35 * (mm.lignes + 1)) { mode = 'simple'; wall = dilate1(dilate1(ink, w, h, true, 3), w, h, false, 3); if (verbeux) diag.push({ niveau: 'info', msg: 'Murs en trait simple détectés.' }); }
    var kc = Math.max(5, Math.round(0.10 / mpx)); if (kc % 2 === 0) kc++;
    wall = erode1(erode1(dilate1(dilate1(wall, w, h, true, kc), w, h, false, kc), w, h, true, kc), w, h, false, kc);
    var fo = fermerOuvertures(wall, w, h, mpx, plage), rr = piecesDepuisMasque(fo.mask, w, h, mpx, { surfaceMin: 0.8 });
    if (!rr.regions.length) rr = piecesDepuisMasque(wall, w, h, mpx, { surfaceMin: 0.8, coupures: 0.95 });
    return { mm: mm, fo: fo, rr: rr, mode: mode, pieces: rr.regions };
  }
  /* ---------- repères du scan : cotes lues (OCR) reliées à leur trait de cote ---------- */
  function runAutour(ink, w, h, x, y, horiz, maxGap) { /* étendue [a,b] de la suite d'encre qui contient (x,y), en tolérant des trous de maxGap pixels */
    var n = horiz ? w : h, pos = horiz ? x : y, base = horiz ? y * w : x, st = horiz ? 1 : w;
    if (pos < 0 || pos >= n || !ink[base + pos * st]) return null;
    var a = pos, b = pos, gap = 0, k;
    for (k = pos - 1; k >= 0; k--) { if (ink[base + k * st]) { a = k; gap = 0; } else if (++gap > maxGap) break; }
    gap = 0; for (k = pos + 1; k < n; k++) { if (ink[base + k * st]) { b = k; gap = 0; } else if (++gap > maxGap) break; }
    return [a, b];
  }
  /* textes : [{str, x0, y0, x1, y1}] en pixels de l'image redressée. Renvoie {x:[{rapport, valeur, lg, texte}], y:[...]} ; rapport = échelle mesurée / échelle nominale */
  function reperesCotes(ink, w, h, textes, mppNom, ptPx) {
    var res = { x: [], y: [] };
    textes.forEach(function (t) {
      var nb = nombreCote(t.str); if (!nb) return;
      var tw = t.x1 - t.x0, th = t.y1 - t.y0, horiz = tw >= 1.2 * th, vert = th >= 1.2 * tw; if (!horiz && !vert) return;
      var txt = horiz ? th : tw, xc = Math.round((t.x0 + t.x1) / 2), yc = Math.round((t.y0 + t.y1) / 2), best = null, bd = 1e9;
      var rang = Math.ceil(3 * txt);
      for (var dd = -rang; dd <= rang; dd++) {
        var y = horiz ? yc + dd : yc, x = horiz ? xc : xc + dd; if (Math.abs(dd) < 0.3 * txt) continue;
        var cote1 = horiz ? [Math.round(t.x0 - 0.6 * txt - 2), y] : [x, Math.round(t.y0 - 0.6 * txt - 2)], cote2 = horiz ? [Math.round(t.x1 + 0.6 * txt + 2), y] : [x, Math.round(t.y1 + 0.6 * txt + 2)];
        var r1 = runAutour(ink, w, h, cote1[0], cote1[1], horiz, 2), r2 = runAutour(ink, w, h, cote2[0], cote2[1], horiz, 2);
        var ra = r1 || r2; if (!ra) continue;
        var rb = (r1 && r2) ? [Math.min(r1[0], r2[0]), Math.max(r1[1], r2[1])] : ra, a = rb[0], b = rb[1], lg = b - a + 1; if (lg < 4 * txt) continue;
        /* trait fin : pas d'encre à 3 px de part et d'autre au milieu de la gauche de la cote */
        var m = horiz ? cote1[0] : cote1[1], ok = true; for (var sgn = -1; sgn <= 1; sgn += 2) { var o = sgn * 4, px = horiz ? m : x + o, py = horiz ? y + o : m; if (px >= 0 && px < w && py >= 0 && py < h && ink[py * w + px]) ok = false; }
        if (!ok) continue;
        var mid = Math.round((a + b) / 2), th2 = 1; for (var o1 = 1; o1 < 12; o1++) { var pa = horiz ? mid : x - 0, ya = horiz ? y - o1 : mid; if (horiz ? (ya >= 0 && ink[ya * w + mid]) : (x - o1 >= 0 && ink[mid * w + x - o1])) th2++; else break; }
        for (var o2 = 1; o2 < 12; o2++) { if (horiz ? (y + o2 < h && ink[(y + o2) * w + mid]) : (x + o2 < w && ink[mid * w + x + o2])) th2++; else break; }
        if (Math.abs(dd) < bd) { bd = Math.abs(dd); best = { lg: lg - th2 }; }
      }
      if (!best) return;
      var us = nb.unite === '?' ? ['cm', 'mm'] : [nb.unite], pick = null, pd = 1e9;
      us.forEach(function (u) { var v = nb.v * (u === 'm' ? 1 : u === 'cm' ? 0.01 : 0.001), rap = v / (best.lg * ptPx) / mppNom, dv = Math.abs(rap - 1); if (dv < pd) { pd = dv; pick = { rapport: rap, valeur: v, lg: best.lg, texte: t.str }; } });
      if (pick && pd < 0.03) (horiz ? res.x : res.y).push(pick);
    });
    return res;
  }
  /* échelle par axe : médiane des rapports ; correction appliquée si >= 2 cotes concordantes (écart <= 0,3 %) et écart > 0,2 % à l'échelle nominale */
  function calibrerAxes(rep) {
    function axe(L) {
      if (!L.length) return { facteur: 1, n: 0, applique: false, aVerifier: false };
      var r = L.map(function (c) { return c.rapport; }), m = medianeNum(r), disp = 100 * (Math.max.apply(null, r) - Math.min.apply(null, r)) / m, dev = 100 * (m - 1);
      var ok = L.length >= 2 && disp <= 0.5, seule = L.length === 1 && L[0].valeur >= 3, applique = (ok || seule) && Math.abs(dev) > 0.2 && Math.abs(dev) <= 3;
      return { facteur: applique ? m : 1, n: L.length, applique: applique, devPct: Math.round(dev * 1000) / 1000, dispersionPct: Math.round(disp * 1000) / 1000, concordant: ok, aVerifier: Math.abs(dev) > 0.5 || (L.length >= 2 && disp > 0.5) || (L.length === 1 && !seule && Math.abs(dev) > 0.2) };
    }
    var X = axe(rep.x), Y = axe(rep.y);
    return { x: X, y: Y, aVerifier: X.aVerifier || Y.aVerifier, eps: (X.concordant || Y.concordant) ? 0.0015 : (X.n + Y.n ? 0.003 : 0.004) };
  }

  /* gray : Uint8Array w*h (0 noir, 255 blanc) ; dpi : résolution de l'image sur la feuille ; opts.echelleN : 1/N connu (sinon cherché par OCR) */
  async function analyserRaster(gray, w, h, dpi, opts) {
    opts = opts || {}; var diag = opts.diag || [], t0 = now();
    var gFull = gray, w0 = w, h0 = h, dpi0 = dpi;
    var f = Math.max(1, Math.ceil(Math.sqrt((w * h) / 12e6)));
    if (f > 1) { var w2 = Math.floor(w / f), h2 = Math.floor(h / f), g2 = new Uint8Array(w2 * h2); for (var y = 0; y < h2; y++) for (var x = 0; x < w2; x++) { var m = 255; for (var yy = 0; yy < f; yy++) for (var xx = 0; xx < f; xx++) { var v = gray[(y * f + yy) * w + x * f + xx]; if (v < m) m = v; } g2[y * w2 + x] = m; } gray = g2; w = w2; h = h2; dpi = dpi / f; diag.push({ niveau: 'info', msg: 'Image réduite d\'un facteur ' + f + ' pour tenir dans le temps imparti.' }); }
    gray = normaliserFond(gray, w, h); var grayNorm = gray;
    var th = otsu(gray, w * h), ink = new Uint8Array(w * h); th = Math.min(th, 200);
    var sgBruit = bruitFond(gray, w, h), thH = Math.min(th + 35, 215, 255 - 6 * sgBruit); binariserHysteresis(gray, w, h, th, thH, ink);
    despeckle(ink, w, h); await tick();
    var ang = angleRaster(ink, w, h);
    if (Math.abs(ang) > 0.03) { gray = pivoter(gray, w, h, ang); binariserHysteresis(gray, w, h, th, thH, ink); despeckle(ink, w, h); }
    var grayOcr = new Uint8Array(ink.length); for (var jo = 0; jo < ink.length; jo++) grayOcr[jo] = ink[jo] ? 0 : 255;
    await tick();
    var ptPx = 72 / dpi;      /* points PDF par pixel */
    var ocr = null, echN = opts.echelleN || null, ech = null, texteOcr = [];
    var lireOcr = async function (img) { try { return await opts.ocr(img, w, h, dpi) || []; } catch (e) { diag.push({ niveau: 'info', msg: 'Lecture du texte (OCR) indisponible : ' + (e && e.message) }); return []; } };
    if ((!echN || opts.calibrageCotes) && opts.ocr) { texteOcr = await lireOcr(gray); if (!echelleCartouche(texteOcr.map(function (t) { return { str: t.text || t.str }; })).length) { var t2 = await lireOcr(grayOcr); texteOcr = texteOcr.concat(t2); } }
    var textesPt = texteOcr.map(function (t) { return { str: t.text || t.str, x: t.x0 * ptPx, y: (h - t.y1) * ptPx, h: (t.y1 - t.y0) * ptPx, ang: t.vertical ? Math.PI / 2 : 0, w: (t.x1 - t.x0) * ptPx }; });
    var cart = echelleCartouche(textesPt);
    if (echN) ech = { mpp: echN * PT_MM / 1000, source: 'échelle fournie 1/' + echN, confiance: 0.9, N: echN };
    else if (cart.length) ech = { mpp: cart[0].n * PT_MM / 1000, source: 'cartouche lu par OCR (1/' + cart[0].n + ')', confiance: 0.7, N: cart[0].n };
    var essais = ech ? [ech.mpp] : [100, 50, 200].map(function (N) { return N * PT_MM / 1000; }), meilleur = null;
    for (var ei = 0; ei < essais.length; ei++) {
      var cand = traiterRaster(ink, w, h, essais[ei] * ptPx, ptPx, diag, ei === 0, opts.debug, opts.fermeture);
      if (!meilleur || cand.pieces.length > meilleur.r.pieces.length) meilleur = { r: cand, mpp: essais[ei] };
      if (ech) break; if (cand.pieces.length >= 3) break;
      await tick();
    }
    var mppRef = meilleur.mpp, mpx = mppRef * ptPx, R = meilleur.r, mm = R.mm, fo = R.fo, mode = R.mode, rr = R.rr;
    var calib = null, fX = 1, fY = 1;
    if (texteOcr.length) { try { var rep = reperesCotes(ink, w, h, texteOcr.map(function (t) { return { str: t.text || t.str, x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1 }; }), mppRef, ptPx); if (rep.x.length + rep.y.length) { calib = calibrerAxes(rep); calib.reperes = rep; fX = calib.x.facteur; fY = calib.y.facteur; } } catch (e) { diag.push({ niveau: 'info', msg: 'Lecture des cotes du scan impossible : ' + (e && e.message) }); } }
    if (calib) diag.push({ niveau: calib.aVerifier ? 'avertissement' : 'info', msg: 'Cotes lues sur le scan : ' + calib.x.n + ' horizontale(s), ' + calib.y.n + ' verticale(s) ; écart à l\'échelle nominale ' + (calib.x.n ? calib.x.devPct + ' % en x' : '') + (calib.y.n ? ' ' + calib.y.devPct + ' % en y' : '') + (calib.x.applique || calib.y.applique ? ' : correction de distorsion appliquée.' : '.') + (calib.aVerifier ? ' Échelle à vérifier.' : '') });
    var polys = rr.regions.map(function (rg) { var poly = epurer(dp(rg.contour, 2.0)); poly = epurer(retirerEncoches(poly, 0.15 / mpx, 1.5, 0.06 / mpx, 1.5 / mpx)); poly = epurerTol(poly, 1.0); return epurerTol(rectifierContour(poly, 4, 0.06 / mpx, 3 + 0.1 / mpx, 0.5 / mpx, 0.2 / mpx), 0.5); });
    var ptFull = 72 / dpi0, mpxF = mppRef * ptFull, raff = null, delta0 = 0;
    if (opts.affiner !== false && polys.length) {
      try {
        var gN = f > 1 ? normaliserFond(gFull, w0, h0) : grayNorm, samp = echantillonneur(gN, w0, h0, ang, (w / 2 + 0.5) * f, (h / 2 + 0.5) * f), pxMm = dpi0 / 25.4;
        var G = { pxMm: pxMm, win: Math.max(8, 4 * f + 4), profondeur: Math.max(8, 2.0 * pxMm), margePx: 0.25 / mpxF, masseFin: 0.75 * pxMm, minSolide: Math.max(4, 0.8 * pxMm), mpx: mpxF };
        raff = affinerContours(samp, polys.map(function (pl) { return pl.map(function (q) { return [q[0] * f, q[1] * f]; }); }), G); delta0 = raff.length ? raff[0].delta0Deg : 0;
      } catch (e) { raff = null; diag.push({ niveau: 'info', msg: 'Affinage sous-pixel indisponible : ' + (e && e.message) }); }
    }
    var cR = Math.cos(-delta0 * Math.PI / 180), sR = Math.sin(-delta0 * Math.PI / 180), cxF = w0 / 2, cyF = h0 / 2;
    var pieces = polys.map(function (poly, i) {
      var ptsPx = raff ? retirerPointes(raff[i].pts, 0.03 * 0.3 / (mpxF * mpxF)) : poly.map(function (q) { return [q[0] * f, q[1] * f]; });
      if (raff && Math.abs(delta0) > 1e-9) ptsPx = ptsPx.map(function (q) { var dx = q[0] - cxF, dy = q[1] - cyF; return [cxF + dx * cR - dy * sR, cyF + dx * sR + dy * cR]; });
      var ptsPt = ptsPx.map(function (q) { return [q[0] * ptFull, (h * f - q[1]) * ptFull]; }), ar = Math.abs(aire(ptsPt));
      var pc = { ptsU: ptsPt, surfacePdf: ar, aireM2: ar * mppRef * mppRef, mode: mode, pixelM: mpxF };
      if (raff) { var st = raff[i].stats; pc.stats = st; pc.partFiable = st.partRetenue; pc.sigmaPosM = Math.sqrt(Math.pow(st.sigmaPx * mpxF, 2) + Math.pow((1 - st.partRetenue) * 1.0 * f * mpxF, 2)); pc.sigmaSurfM2 = Math.sqrt(st.sigmaSurfPx2) * mpxF * mpxF; }
      else { pc.partFiable = 0; pc.sigmaPosM = 1.0 * f * mpxF; }
      return pc;
    });
    etiqueterPieces(pieces, textesPt, mppRef * mppRef);
    var murs = mursDepuisMasque(mm.wall, w, h, mpx).map(function (m) { return { aU: [m.a[0] * ptPx, (h - m.a[1]) * ptPx], bU: [m.b[0] * ptPx, (h - m.b[1]) * ptPx], epU: m.ep * ptPx }; });
    /* portes : interruptions de murs refermées */
    var ouvertures = fo.ouvertures.map(function (o) { return { type: 'porte', a: [o.a[0] * ptPx, (h - o.a[1]) * ptPx], b: [o.b[0] * ptPx, (h - o.b[1]) * ptPx], largeurU: o.largeur * ptPx, origine: 'pdf-raster', confiance: 0.5 }; });
    if (fX !== 1 || fY !== 1) {
      pieces.forEach(function (p) { p.ptsU = p.ptsU.map(function (q) { return [q[0] * fX, q[1] * fY]; }); var ar2 = Math.abs(aire(p.ptsU)); p.surfacePdf = ar2; p.aireM2 = ar2 * mppRef * mppRef; });
      murs.forEach(function (m) { m.aU = [m.aU[0] * fX, m.aU[1] * fY]; m.bU = [m.bU[0] * fX, m.bU[1] * fY]; });
      ouvertures.forEach(function (o) { o.a = [o.a[0] * fX, o.a[1] * fY]; o.b = [o.b[0] * fX, o.b[1] * fY]; });
    }
    return { pieces: pieces, murs: murs, ouvertures: ouvertures, ech: ech, cart: cart, mode: mode, mpp: mppRef, angleRedressement: ang, residuDeg: delta0, mpx: mpx, dims: [w, h], dpi: dpi, ms: now() - t0, calibrage: calib, epsEchelle: calib ? calib.eps : 0.004, aVerifier: !!(calib && calib.aVerifier), affine: !!raff };
  }


  /* ---------- OCR du cartouche (navigateur, Tesseract local déjà dans ocr/) : lit les bandes du bas et de droite de la feuille ---------- */
  async function ocrNavigateur(gray, w, h, dpi, opt) {
    opt = opt || {}; var T = root.Tesseract; if (!T || typeof document === 'undefined') throw new Error('Tesseract absent');
    var L = opt.base || root.OCR_LOCAL || 'ocr/', B = new URL(L, root.location.href).href;
    var worker = await T.createWorker('fra', 1, { workerPath: B + 'worker.min.js', corePath: B, langPath: B, gzip: true, workerBlobURL: false, logger: function () {} });
    var out = [];
    try {
      var zones = opt.pageEntiere ? [[0.45, 0.78, 1, 1], [0.7, 0, 1, 0.78], [0, 0, 1, 1]] : [[0.45, 0.78, 1, 1], [0.7, 0, 1, 0.78]];     /* coin bas-droite (cartouche), bande droite ; page entière (cotes) si demandé */
      var f = dpi > 200 ? 200 / dpi : 1;                          /* inutile de lire à plus de 200 dpi */
      for (var zi = 0; zi < zones.length; zi++) {
        var z = zones[zi], x0 = Math.floor(z[0] * w), y0 = Math.floor(z[1] * h), x1 = Math.floor(z[2] * w), y1 = Math.floor(z[3] * h), cw = Math.max(1, Math.round((x1 - x0) * f)), ch = Math.max(1, Math.round((y1 - y0) * f));
        var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; var cx = cv.getContext('2d'), id = cx.createImageData(cw, ch);
        for (var yy = 0; yy < ch; yy++) for (var xx = 0; xx < cw; xx++) { var v = gray[(y0 + Math.min(y1 - y0 - 1, Math.floor(yy / f))) * w + x0 + Math.min(x1 - x0 - 1, Math.floor(xx / f))], o = (yy * cw + xx) * 4; id.data[o] = id.data[o + 1] = id.data[o + 2] = v; id.data[o + 3] = 255; }
        cx.putImageData(id, 0, 0);
        var r = await worker.recognize(cv); var lines = (r.data.lines || []);
        lines.forEach(function (ln) { if (!ln.text || !ln.text.trim()) return; var bb = ln.bbox; out.push({ text: ln.text.trim(), x0: x0 + bb.x0 / f, y0: y0 + bb.y0 / f, x1: x0 + bb.x1 / f, y1: y0 + bb.y1 / f }); });
        await tick();
      }
    } finally { try { await worker.terminate(); } catch (e) { /* déjà fermé */ } }
    return out;
  }
  /* ---------- scans : image du PDF ---------- */
  async function imagePage(pdfjs, page, ex) {
    /* image la plus grande de la page (hors masque) ; renvoie {gray,w,h,dpi} ou null */
    var imgs = ex.images.filter(function (i) { return i.op === pdfjs.OPS.paintImageXObject || i.op === pdfjs.OPS.paintInlineImageXObject; });
    if (!imgs.length) return null;
    var best = null, ba = 0; imgs.forEach(function (i) { var wpt = Math.hypot(i.ctm[0], i.ctm[1]), hpt = Math.hypot(i.ctm[2], i.ctm[3]); if (wpt * hpt > ba) { ba = wpt * hpt; best = i; } });
    if (ba < 0.4 * ex.PW * ex.PH) return null;
    var img = null;
    if (best.op === pdfjs.OPS.paintInlineImageXObject) img = best.args[0];
    else { img = await new Promise(function (res) { var done = false; try { page.objs.get(best.nom, function (o) { done = true; res(o); }); } catch (e) { res(null); } setTimeout(function () { if (!done) res(null); }, 8000); }); }
    if (img && !img.data && img.bitmap && typeof document !== 'undefined') { var cvb = document.createElement('canvas'); cvb.width = img.bitmap.width; cvb.height = img.bitmap.height; var cxb = cvb.getContext('2d'); cxb.drawImage(img.bitmap, 0, 0); var idb = cxb.getImageData(0, 0, cvb.width, cvb.height); img = { width: cvb.width, height: cvb.height, data: idb.data, kind: 2 }; }
    if (!img || !img.data) return null;
    var w = img.width, h = img.height, d = img.data, n = w * h, gray = new Uint8Array(n);
    var bytesPerPx = Math.round(d.length / n);
    if (img.kind === 1 || bytesPerPx === 0) { /* 1 bit par pixel */ var rb = Math.ceil(w / 8); for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) gray[y * w + x] = (d[y * rb + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0; }
    else if (bytesPerPx === 1) gray.set(d.subarray ? d.subarray(0, n) : d);
    else { for (var i = 0; i < n; i++) gray[i] = (d[i * bytesPerPx] * 0.3 + d[i * bytesPerPx + 1] * 0.59 + d[i * bytesPerPx + 2] * 0.11); }
    var wpt = Math.hypot(best.ctm[0], best.ctm[1]), dpi = w / (wpt / 72);
    return { gray: gray, w: w, h: h, dpi: dpi };
  }

  /* ---------- point d'entrée ---------- */
  /* incertitude (niveau 95 %) d'une pièce, en centimètres : position des angles, longueur d'un côté, surface */
  function incertitudePiece(pts, sigmaPos, sigmaSurf, eps) {
    var n = pts.length, Ls = [], A = Math.abs(aire(pts)), xs = pts.map(function (q) { return q[0]; }), ys = pts.map(function (q) { return q[1]; });
    for (var i = 0; i < n; i++) { var a = pts[i], b = pts[(i + 1) % n]; Ls.push(Math.hypot(b[0] - a[0], b[1] - a[1])); }
    var Lm = Ls.reduce(function (a, b) { return a + b; }, 0) / (n || 1), diag = Math.hypot(Math.max.apply(null, xs) - Math.min.apply(null, xs), Math.max.apply(null, ys) - Math.min.apply(null, ys));
    var sA = Math.sqrt(sigmaSurf * sigmaSurf + Math.pow(2 * eps * A, 2));
    return { position_cm: Math.round(200 * Math.sqrt(sigmaPos * sigmaPos + Math.pow(eps * diag / 2, 2)) * 100) / 100, cote_cm: Math.round(200 * Math.sqrt(2 * sigmaPos * sigmaPos + Math.pow(eps * Lm, 2)) * 100) / 100, surface_cm2: Math.round(2 * sA * 1e4), surface_pct: A > 0 ? Math.round(200 * sA / A * 100) / 100 : null, niveau: '95 %' };
  }
  function convertirPieces(pieces, mpp, origine, confBase, ctx) {
    ctx = ctx || {};
    return pieces.map(function (p) {
      var pts = p.ptsU.map(function (q) { return [r3(q[0] * mpp), r3(q[1] * mpp)]; });
      var conf = confBase * (p.mode === 'simple' ? 0.9 : 1), raisons = [];
      if (ctx.aVerifier) { conf = Math.min(conf, 0.5); raisons.push('échelle : sources divergentes'); }
      if (p.partFiable != null && p.partFiable < 0.5) { conf *= 0.85; raisons.push('contour peu mesuré (moins de la moitié du périmètre confirmée par les traits)'); }
      var sp = p.sigmaPosM != null ? p.sigmaPosM : 0.005, ss = p.sigmaSurfM2 != null ? p.sigmaSurfM2 : sp * Math.sqrt(pts.reduce(function (t, q, i) { var b = pts[(i + 1) % pts.length]; return t + Math.pow(Math.hypot(b[0] - q[0], b[1] - q[1]), 2); }, 0));
      var inc = incertitudePiece(pts, sp, ss, ctx.eps != null ? ctx.eps : 0.005);
      if (inc.position_cm > 5) raisons.push('incertitude de position supérieure à 5 cm');
      return { pts: pts, surface: r3(Math.abs(aire(pts))), etiquette: p.etiquette || null, surfaceEcrite: p.surfaceEcrite || null, origine: origine, confiance: Math.round(conf * 100) / 100, statut: 'a_valider', incertitude: inc, incertitudeCm: inc.position_cm, aVerifier: raisons.length > 0, raisonsVerifier: raisons };
    });
  }
  async function analyserPdf(octets, options) {
    options = options || {}; var t0 = now(), diag = [];
    var pdfjs = options.pdfjs || root.pdfjsLib || (root.loadPdfJs ? await root.loadPdfJs() : null); if (!pdfjs) throw new Error('pdf.js introuvable');
    var data = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
    var doc = await pdfjs.getDocument({ data: data.slice(), useSystemFonts: false, isEvalSupported: false, isOffscreenCanvasSupported: false, verbosity: 0 }).promise;
    var page = await doc.getPage(options.page || 1);
    var ex = await extraireVecteurs(pdfjs, page, options); await tick();
    var out = { unit: 'm', echelle: null, recale: false, vectoriel: false, origine: null, segments: [], murs: [], ouvertures: [], pieces: [], circulations: [], escaliers: [], diagnostics: diag, page: { largeur: ex.PW, hauteur: ex.PH, format: formatFeuille(ex.PW, ex.PH) }, calques: ex.calques };
    var vecSegs = ex.segs.filter(function (s) { return Math.hypot(s.x2 - s.x1, s.y2 - s.y1) < 0.9 * Math.max(ex.PW, ex.PH); }).length;
    if (vecSegs >= 12 || (ex.fills.length >= 20 && vecSegs >= 4)) {
      out.vectoriel = true; out.origine = 'pdf-vecteur';
      var r = await analyserVecteur(ex, options, diag, t0), res = r.res, ech = r.ech, mpp = ech ? ech.mpp : 1;
      if (ech) { out.echelle = { m_par_unite: ech.mpp, source: ech.source, confiance: ech.confiance }; if (ech.croise) { out.echelle.sources = ech.croise.sources; out.echelle.divergence_pct = ech.croise.divergencePct; out.echelle.a_verifier = ech.croise.aVerifier; out.echelle.incertitude_pct = ech.croise.incertitudePct; } out.recale = true; out.unit = 'm'; }
      else { out.echelle = { m_par_unite: null, source: 'aucune', confiance: 0 }; out.recale = false; out.unit = 'pdf'; diag.push({ niveau: 'avertissement', msg: 'Non recalé : aucune échelle, cote ou surface exploitable.' }); }
      var f = ech ? ech.mpp : 1;
      res.pieces.forEach(function (p) { p.sigmaPosM = p.sigmaPosU * f; });
      out.pieces = convertirPieces(res.pieces, f, 'pdf-vecteur', ech ? ech.confiance : 0.3, { eps: ech && ech.croise ? ech.croise.incertitudePct / 100 : 0.005, aVerifier: !!(ech && ech.croise && ech.croise.aVerifier) });
      if (!ech) out.pieces.forEach(function (p) { p.surface = null; });
      out.murs = res.murs.map(function (m) { return { a: [r3(m.aU[0] * f), r3(m.aU[1] * f)], b: [r3(m.bU[0] * f), r3(m.bU[1] * f)], epaisseur: r3(m.epU * f), origine: 'pdf-vecteur' }; });
      out.ouvertures = res.ouvertures.map(function (o) { return { type: o.type, a: [r3(o.a[0] * f), r3(o.a[1] * f)], b: [r3(o.b[0] * f), r3(o.b[1] * f)], largeur: r3(o.largeurU * f), origine: o.origine, confiance: o.confiance }; });
      out.segments = ex.segs.filter(function (s) { return s.lum < 0.6; }).map(function (s) { return [r3(s.x1 * f), r3(s.y1 * f), r3(s.x2 * f), r3(s.y2 * f)]; });
      out.circulations = out.pieces.filter(function (p) { var xs = p.pts.map(function (q) { return q[0]; }), ys = p.pts.map(function (q) { return q[1]; }); var a = Math.max.apply(null, xs) - Math.min.apply(null, xs), b = Math.max.apply(null, ys) - Math.min.apply(null, ys); return (ech && Math.min(a, b) <= 1.6 && Math.max(a, b) / Math.min(a, b) >= 3) || /circulation|couloir|d[ée]gagement|hall/i.test(p.etiquette || ''); }).map(function (p) { p.circulation = true; return p; });
      var ecarts = res.pieces.filter(function (p) { return p.surfaceEcrite; }).map(function (p) { return Math.abs(p.aireM2 - p.surfaceEcrite) / p.surfaceEcrite; });
      if (ecarts.length && ech) diag.push({ niveau: 'info', msg: 'Surfaces écrites comparées aux surfaces tracées sur ' + ecarts.length + ' pièces : écart moyen ' + (100 * ecarts.reduce(function (a, b) { return a + b; }, 0) / ecarts.length).toFixed(1) + ' %.' });
      out.mesures = { mode: res.mode, pixelPt: res.pxPt };
    } else {
      var im = await imagePage(pdfjs, page, ex);
      if (!im) { diag.push({ niveau: 'erreur', msg: 'Page sans tracé vectoriel ni image exploitable.' }); out.origine = null; out.ms = now() - t0; return out; }
      out.origine = 'pdf-raster'; diag.push({ niveau: 'info', msg: 'Plan scanné (' + Math.round(im.dpi) + ' dpi) : voie image. Pièces à valider.' });
      var rr = await analyserRaster(im.gray, im.w, im.h, im.dpi, { calibrageCotes: options.calibrageCotes, ocr: options.ocr === false ? null : (options.ocr || (root.Tesseract ? function (g, ww, hh, dd) { return ocrNavigateur(g, ww, hh, dd, { pageEntiere: options.ocrPageEntiere }); } : null)), echelleN: options.echelleN, diag: diag, debug: options.debug });
      var ech2 = rr.ech, f2 = ech2 ? ech2.mpp : 1;
      if (ech2) { out.echelle = { m_par_unite: ech2.mpp, source: ech2.source, confiance: Math.min(ech2.confiance, 0.7) }; out.recale = true; if (rr.calibrage) { var cb = rr.calibrage; out.echelle.facteur_axes = { x: cb.x.facteur, y: cb.y.facteur }; out.echelle.a_verifier = cb.aVerifier; out.echelle.incertitude_pct = cb.eps * 100; out.echelle.sources = [{ type: 'nominale (dpi du scan + échelle écrite ou fournie)', ecart_pct: 0, coherent: true, n: 1 }].concat(['x', 'y'].filter(function (k) { return cb[k].n; }).map(function (k) { return { type: 'cotes lues ' + (k === 'x' ? 'horizontales' : 'verticales'), ecart_pct: cb[k].devPct, coherent: !cb[k].aVerifier, n: cb[k].n, dispersion_pct: cb[k].dispersionPct }; })); out.echelle.divergence_pct = Math.max(Math.abs(cb.x.n ? cb.x.devPct : 0), Math.abs(cb.y.n ? cb.y.devPct : 0)); } else { out.echelle.incertitude_pct = 0.4; } }
      else { out.echelle = { m_par_unite: null, source: 'aucune', confiance: 0 }; out.unit = 'pdf'; diag.push({ niveau: 'avertissement', msg: 'Non recalé : échelle du scan introuvable.' }); }
      var conf = ech2 ? Math.min(0.6, ech2.confiance * 0.75) : 0.25; if (rr.dpi < 180) conf *= 0.85;
      out.pieces = convertirPieces(rr.pieces, f2, 'pdf-raster', conf, { eps: rr.epsEchelle, aVerifier: !!rr.aVerifier }); if (!ech2) out.pieces.forEach(function (p) { p.surface = null; });
      out.murs = rr.murs.map(function (m) { return { a: [r3(m.aU[0] * f2), r3(m.aU[1] * f2)], b: [r3(m.bU[0] * f2), r3(m.bU[1] * f2)], epaisseur: r3(m.epU * f2), origine: 'pdf-raster' }; });
      out.ouvertures = rr.ouvertures.map(function (o) { return { type: o.type, a: [r3(o.a[0] * f2), r3(o.a[1] * f2)], b: [r3(o.b[0] * f2), r3(o.b[1] * f2)], largeur: r3(o.largeurU * f2), origine: o.origine, confiance: o.confiance }; });
      out.mesures = { mode: rr.mode, dpi: Math.round(rr.dpi), angleRedressementDeg: Math.round((rr.angleRedressement + (rr.residuDeg || 0)) * 100) / 100, pixelMetres: rr.mpx, affinageSousPixel: rr.affine };
    }
    out.ms = now() - t0; return out;
  }


  /* ---------- structure : grille d'axes, zones de la feuille, éléments, recalage entre niveaux ---------- */
  function medianeP(a) { var b = a.slice().sort(function (x, y) { return x - y; }); return b[Math.floor(b.length / 2)]; }
  function detecterGrille(ex) {
    var lab = ex.textes.filter(function (t) { return /^([A-Z]|\d{1,2})$/.test(t.str) && t.h >= 6; }).map(function (t) { return { nom: t.str, cx: t.x + (t.w || 0) / 2, cy: t.y, h: t.h }; });
    function groupes(cle, autre) { /* labels alignés (même valeur de cle) : plus gros groupe */
      var best = []; lab.forEach(function (a) { var g = lab.filter(function (b) { return Math.abs(b[cle] - a[cle]) < 3; }); var noms = {}; g.forEach(function (x) { noms[x.nom] = 1; }); if (Object.keys(noms).length >= 3 && g.length > best.length) best = g; }); return best;
    }
    var rangee = groupes('cy'), colonne = groupes('cx'), axes = [];
    var vs = ex.segs.filter(function (s) { return !s.dash && Math.abs(s.x1 - s.x2) < 0.4 && Math.abs(s.y2 - s.y1) > 1.5; }), hs = ex.segs.filter(function (s) { return !s.dash && Math.abs(s.y1 - s.y2) < 0.4 && Math.abs(s.x2 - s.x1) > 1.5; });
    function ligne(arr, pos, perp, lo) { /* coordonnée réelle de la ligne d'axe : traits quasi colinéaires autour de pos */
      var cand = arr.filter(function (s) { return Math.abs((perp === 'x' ? s.x1 : s.y1) - pos) < 3; }); if (!cand.length) return null;
      var tot = 0; cand.forEach(function (s) { tot += Math.hypot(s.x2 - s.x1, s.y2 - s.y1); });
      return { c: medianeP(cand.map(function (s) { return perp === 'x' ? s.x1 : s.y1; })), longueur: tot };
    }
    var seen = {};
    rangee.forEach(function (l) { if (seen['v' + l.nom]) return; var r = ligne(vs, l.cx, 'x'); if (r && r.longueur > 150) { seen['v' + l.nom] = 1; axes.push({ nom: l.nom, orient: 'v', coord: r.c, longueur: r.longueur }); } });
    colonne.forEach(function (l) { if (seen['h' + l.nom]) return; var r = ligne(hs, l.cy + l.h * 0.35, 'y'); if (!r) r = ligne(hs, l.cy, 'y'); if (r && r.longueur > 150) { seen['h' + l.nom] = 1; axes.push({ nom: l.nom, orient: 'h', coord: r.c, longueur: r.longueur }); } });
    return axes;
  }
  function zonesFeuille(ex) {
    var V = ex.segs.filter(function (s) { return Math.abs(s.x1 - s.x2) < 0.4 && Math.abs(s.y2 - s.y1) > 20; }), H = ex.segs.filter(function (s) { return Math.abs(s.y1 - s.y2) < 0.4 && Math.abs(s.x2 - s.x1) > 20; });
    if (!V.length || !H.length) return null;
    var lens = V.map(function (s) { return Math.abs(s.y2 - s.y1); }).sort(function (a, b) { return b - a; }), fh = 0;
    for (var i = 0; i < lens.length; i++) { var c = lens.filter(function (l) { return l >= 0.97 * lens[i] && l <= 1.03 * lens[i]; }).length; if (c >= 3) { fh = lens[i]; break; } }
    if (!fh) return null;
    var full = V.filter(function (s) { return Math.abs(Math.abs(s.y2 - s.y1) - fh) < 0.03 * fh; }), cadres = full.map(function (s) { return s.x1; }).sort(function (a, b) { return a - b; });
    var ux = []; cadres.forEach(function (x) { if (!ux.length || x - ux[ux.length - 1] > 1) ux.push(x); });
    if (ux.length < 3) return null;
    var y0 = Math.min.apply(null, full.map(function (s) { return Math.min(s.y1, s.y2); })), y1 = y0 + fh, xg = ux[0], xs = ux[ux.length - 2], xd = ux[ux.length - 1];
    return { vue: [xg, y0, xs, y1], cartouche: [xs, y0, xd, y1] };
  }
  function tableaux(ex, zone) {
    var rows = {}; ex.segs.forEach(function (s) { if (Math.abs(s.y1 - s.y2) > 0.3) return; var L = Math.abs(s.x2 - s.x1); if (L < 40) return; var k = Math.round(Math.min(s.x1, s.x2)) + '_' + Math.round(Math.max(s.x1, s.x2)); (rows[k] = rows[k] || []).push(s.y1); });
    var out = []; Object.keys(rows).forEach(function (k) { var ys = rows[k]; if (ys.length >= 6) { var p = k.split('_').map(Number); out.push({ bbox: [p[0], Math.min.apply(null, ys), p[1], Math.max.apply(null, ys)], lignes: ys.length }); } });
    return out;
  }
  function elementsStructure(ex, mpp, axes) {
    var out = { poteaux: [], voiles: [], noyaux: [], poutres: [] };
    var vx = axes.filter(function (a) { return a.orient === 'v'; }), hy = axes.filter(function (a) { return a.orient === 'h'; });
    (ex.rects || []).forEach(function (f) {
      if (f.lum > 0.6) return;
      var xs = f.pts.map(function (p) { return p[0]; }), ys = f.pts.map(function (p) { return p[1]; }), w = (Math.max.apply(null, xs) - Math.min.apply(null, xs)) * mpp, h = (Math.max.apply(null, ys) - Math.min.apply(null, ys)) * mpp, cx = (Math.max.apply(null, xs) + Math.min.apply(null, xs)) / 2, cy = (Math.max.apply(null, ys) + Math.min.apply(null, ys)) / 2;
      var mn = Math.min(w, h), mx = Math.max(w, h); if (mx < 0.2 || mx > 60) return;
      var el = { centre: [cx, cy], dims: [r3(w), r3(h)], pts: f.pts };
      if (mx <= 1.6 && mx / mn <= 2.5 && mn >= 0.2) { el.surGrille = vx.some(function (a) { return Math.abs(a.coord - cx) * mpp < 0.6; }) && hy.some(function (a) { return Math.abs(a.coord - cy) * mpp < 0.6; }); out.poteaux.push(el); }
      else if (mn >= 0.12 && mn <= 0.7 && mx >= 1.6 && mx / mn >= 3) out.voiles.push(el);
      else if (mn > 0.7 && mx >= 1.6) out.noyaux.push(el);
    });
    var lbl = ex.textes.filter(function (t) { return /^[A-Z]{1,3}\s?\d{1,3}\s?[xX]\s?\d{1,3}$/.test(t.str); }); out.poutres = lbl.map(function (t) { return { etiquette: t.str, pos: [t.x, t.y] }; });
    return out;
  }
  /* boucles fermées de traits dans la vue : petits carrés = poteaux, boucles minces et longues = voiles/poutres, grandes = noyaux */
  function elementsParBoucles(ex, mpp, axes, zone) {
    var out = { poteaux: [], voiles: [], noyaux: [], poutres: [] }, px = 0.04 / mpp;
    var z = zone ? zone.vue : [-1e9, -1e9, 1e9, 1e9], segs = ex.segs.filter(function (s) { return s.lum < 0.6 && !s.dash && s.x1 >= z[0] && s.x2 >= z[0] && s.x1 <= z[2] && s.x2 <= z[2] && s.y1 >= z[1] && s.y2 >= z[1] && s.y1 <= z[3] && s.y2 <= z[3] && Math.hypot(s.x2 - s.x1, s.y2 - s.y1) * mpp < 40; });
    if (segs.length < 20) return out;
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; segs.forEach(function (s) { x0 = Math.min(x0, s.x1, s.x2); y0 = Math.min(y0, s.y1, s.y2); x1 = Math.max(x1, s.x1, s.x2); y1 = Math.max(y1, s.y1, s.y2); });
    var W = Math.ceil((x1 - x0) / px) + 6, H = Math.ceil((y1 - y0) / px) + 6; if (W * H > 30e6) return out;
    var ink = new Uint8Array(W * H); segs.forEach(function (s) { tracerLigne(ink, W, H, (s.x1 - x0) / px + 3, (s.y1 - y0) / px + 3, (s.x2 - x0) / px + 3, (s.y2 - y0) / px + 3, 2); });
    var cc = composantes(inv(ink), W, H), vx = axes.filter(function (a) { return a.orient === 'v'; }), hy = axes.filter(function (a) { return a.orient === 'h'; });
    for (var L = 1; L <= cc.n; L++) {
      var b = cc.bbox[L]; if (b[0] === 0 || b[1] === 0 || b[2] === W - 1 || b[3] === H - 1) continue;
      var w = (b[2] - b[0] + 1) * px * mpp, h = (b[3] - b[1] + 1) * px * mpp, ar = cc.aire[L] * px * px * mpp * mpp, mn = Math.min(w, h), mx = Math.max(w, h), fill = ar / (w * h);
      var cx = x0 + ((b[0] + b[2]) / 2 - 3) * px, cy = y0 + ((b[1] + b[3]) / 2 - 3) * px, el = { centre: [cx, cy], dims: [r3(w), r3(h)], aire: r3(ar) };
      if (mn < 0.12 || fill < 0.7) continue;
      if (mx <= 1.6 && mx / mn <= 2.5 && mn >= 0.2) { el.surGrille = vx.some(function (a) { return Math.abs(a.coord - cx) * mpp < 0.6; }) && hy.some(function (a) { return Math.abs(a.coord - cy) * mpp < 0.6; }); out.poteaux.push(el); }
      else if (mn <= 0.7 && mx >= 1.6 && mx / mn >= 3) out.voiles.push(el);
      else if (mn > 0.7 && mx >= 1.6 && ar < 400) out.noyaux.push(el);
    }
    return out;
  }
  function recalerNiveaux(niveaux) { /* niveaux : [{nom, axes:[{nom,orient,coord}], mpp}] ; ref = premier ; décalages en mètres */
    var ref = niveaux[0], out = [];
    niveaux.forEach(function (n) {
      var dx = [], dy = [], res = [];
      n.axes.forEach(function (a) { var r = ref.axes.filter(function (b) { return b.nom === a.nom && b.orient === a.orient; })[0]; if (!r) return; var d = r.coord * ref.mpp - a.coord * n.mpp; (a.orient === 'v' ? dx : dy).push(d); });
      var ox = dx.length ? medianeP(dx) : null, oy = dy.length ? medianeP(dy) : null, ecart = 0;
      dx.forEach(function (d) { ecart = Math.max(ecart, Math.abs(d - ox)); }); dy.forEach(function (d) { ecart = Math.max(ecart, Math.abs(d - oy)); });
      out.push({ nom: n.nom, dx: ox, dy: oy, axesCommuns: dx.length + dy.length, ecartMax: ecart, recale: ox != null && oy != null && dx.length + dy.length >= 4 && ecart < 0.05 });
    });
    return out;
  }
  /* analyse structurelle d'une page : zones, échelle (cartouche impérial inclus), grille, éléments */
  async function analyserStructure(pdfjs, page, opts) {
    var ex = await extraireVecteurs(pdfjs, page, opts || {}), t0 = now(), diag = [];
    var zones = zonesFeuille(ex), cart = echelleCartouche(ex.textes), toutes = cart.slice();
    if (zones && cart.length) { var dedans = echelleCartouche(ex.textes.filter(function (t) { return t.x >= zones.cartouche[0] && t.x <= zones.cartouche[2] && t.y >= zones.cartouche[1] && t.y <= zones.cartouche[3]; })); if (dedans.length) cart = dedans; }
    cart = cart.filter(function (c) { return c.n >= 4; });
    var mpp = cart.length ? cart[0].n * PT_MM / 1000 : null, distincts = {}; toutes.forEach(function (c) { distincts[Math.round(c.n)] = 1; }); if (Object.keys(distincts).length > 1) diag.push({ niveau: 'info', msg: 'Plusieurs échelles sur la feuille (' + Object.keys(distincts).join(', ') + ') : échelle du cartouche retenue.' });
    var axes = detecterGrille(ex);
    var res = { echelle: mpp ? { m_par_unite: mpp, source: 'cartouche (1/' + Math.round(cart[0].n) + (cart[0].imperial ? ', unités impériales' : '') + ')', confiance: 0.8 } : null, zones: zones, echelles: Object.keys(distincts).map(Number), grille: axes.map(function (a) { return { nom: a.nom, orient: a.orient, coord: r3(a.coord), longueur: r3(a.longueur) }; }), traits: ex.segs.length, remplissages: ex.fills.length, textes: ex.textes.length, diagnostics: diag };
    if (mpp) res.elements = (function () { var e = elementsStructure(ex, mpp, axes), e2 = elementsParBoucles(ex, mpp, axes, zones); e.poteaux = e.poteaux.concat(e2.poteaux); e.voiles = e.voiles.concat(e2.voiles); e.noyaux = e.noyaux.concat(e2.noyaux); return { poteaux: e.poteaux.length, poteauxSurGrille: e.poteaux.filter(function (p) { return p.surGrille; }).length, voiles: e.voiles.length, noyaux: e.noyaux.length, poutresEtiquetees: e.poutres.length, detail: e }; })();
    res.tableaux = tableaux(ex, zones).length; res.ms = now() - t0; res._axes = axes; res._mpp = mpp;
    return res;
  }
  async function analyserDocument(octets, options) {
    options = options || {}; var pdfjs = options.pdfjs || root.pdfjsLib, data = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
    var doc = await pdfjs.getDocument({ data: data.slice(), verbosity: 0, isEvalSupported: false }).promise, pages = [];
    for (var n = 1; n <= doc.numPages; n++) { var pg = await doc.getPage(n), r = await analyserStructure(pdfjs, pg, options); r.page = n; pages.push(r); pg.cleanup(); await tick(); }
    var niv = pages.filter(function (p) { return p._mpp && p._axes.length >= 6; }).map(function (p) { return { nom: 'p' + p.page, page: p.page, axes: p._axes, mpp: p._mpp }; });
    return { pages: pages, recalage: niv.length ? recalerNiveaux(niv) : [] };
  }

  var API = { reglages: REGL, ocrNavigateur: ocrNavigateur, analyserDocument: analyserDocument, analyserStructure: analyserStructure, recalerNiveaux: recalerNiveaux, analyserPdf: analyserPdf, analyserRaster: analyserRaster, extraireVecteurs: extraireVecteurs, _t: { retirerPointes: retirerPointes, affinerContours: affinerContours, echantillonneur: echantillonneur, ajusterContour: ajusterContour, retirerEncoches: retirerEncoches, epurerTol: epurerTol, masqueMurs: masqueMurs, piecesDepuisMasque: piecesDepuisMasque, echelleCartouche: echelleCartouche, nombreCote: nombreCote, formatFeuille: formatFeuille, angleRaster: angleRaster, pivoter: pivoter, otsu: otsu }, version: 1 };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.PlanVec = API;
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));
/*PLANVEC-END*/
