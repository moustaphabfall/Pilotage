/*IFC-GEOM-BEGIN*/
/* Géométrie 2D pure du lecteur IFC : emprise (contour) d'un maillage, rectangle orienté, aire, simplification. Aucune dépendance, aucun accès à la page.
   Chargé dans le Web Worker (importScripts) et dans Node (require) pour les tests. Toutes les longueurs sont en mètres. */
(function (root) {
  'use strict';
  function aire(pts) { var s = 0, n = pts.length, i, a, b; for (i = 0; i < n; i++) { a = pts[i]; b = pts[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  /* retire les sommets alignés (tolérance en mètres) et les doublons ; garde l'ordre */
  function simplifier(pts, tol) {
    tol = tol == null ? 0.001 : tol; var p = pts.slice(), ch = true, n, i, a, b, c, d, cr, L;
    while (ch && p.length > 3) {
      ch = false; n = p.length;
      for (i = 0; i < n; i++) {
        a = p[(i + n - 1) % n]; b = p[i]; c = p[(i + 1) % n];
        if (Math.abs(a[0] - b[0]) < tol && Math.abs(a[1] - b[1]) < tol) { p.splice(i, 1); ch = true; break; }
        L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < tol) { p.splice(i, 1); ch = true; break; }
        cr = Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / L;
        if (cr < tol) { d = (b[0] - a[0]) * (c[0] - a[0]) + (b[1] - a[1]) * (c[1] - a[1]); if (d > 0) { p.splice(i, 1); ch = true; break; } }
      }
    }
    return p;
  }
  /* contour extérieur (et trous) de l'union de triangles projetés. tri = {P:Float64Array [x,y,z..], I:Uint32Array|Array, sel:'bas'|'haut'|'tous'}
     Méthode : arêtes orientées, une arête partagée par deux triangles voisins s'annule ; le reste forme les contours. */
  function contour(P, I, sel) {
    var n = I.length / 3, edges = new Map(), pts = new Map(), t, a, b, c, ia, ib, ic, x1, y1, x2, y2, x3, y3, nz, ar, k, uses = 0, key;
    function kv(i) { var x = Math.round(P[3 * i] * 1000), y = Math.round(P[3 * i + 1] * 1000); var kk = x + ',' + y; if (!pts.has(kk)) pts.set(kk, [x / 1000, y / 1000]); return kk; }
    function add(u, v) { var rev = v + '>' + u; if (edges.has(rev)) { edges.delete(rev); } else { edges.set(u + '>' + v, [u, v]); } }
    for (t = 0; t < n; t++) {
      ia = I[3 * t]; ib = I[3 * t + 1]; ic = I[3 * t + 2];
      x1 = P[3 * ia]; y1 = P[3 * ia + 1]; x2 = P[3 * ib]; y2 = P[3 * ib + 1]; x3 = P[3 * ic]; y3 = P[3 * ic + 1];
      var ux = P[3 * ib] - P[3 * ia], uy = P[3 * ib + 1] - P[3 * ia + 1], uz = P[3 * ib + 2] - P[3 * ia + 2], vx = P[3 * ic] - P[3 * ia], vy = P[3 * ic + 1] - P[3 * ia + 1], vz = P[3 * ic + 2] - P[3 * ia + 2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nzz = ux * vy - uy * vx, ln = Math.sqrt(nx * nx + ny * ny + nzz * nzz); if (ln < 1e-12) continue; nz = nzz / ln;
      if (sel === 'bas' && nz > -0.5) continue; if (sel === 'haut' && nz < 0.5) continue;
      ar = (x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1); if (Math.abs(ar) < 1e-9) continue;
      a = kv(ia); b = kv(ib); c = kv(ic); if (a === b || b === c || a === c) continue;
      if (ar > 0) { add(a, b); add(b, c); add(c, a); } else { add(a, c); add(c, b); add(b, a); }
      uses++;
    }
    if (!uses || !edges.size) return null;
    var out = new Map(); edges.forEach(function (e) { if (!out.has(e[0])) out.set(e[0], []); out.get(e[0]).push(e[1]); });
    var loops = [], guard = 0;
    out.forEach(function (lst, start) {
      while (lst.length && guard++ < 1e6) {
        var loop = [start], cur = lst.shift(), safe = 0;
        while (cur !== start && safe++ < 1e6) {
          loop.push(cur); var nx2 = out.get(cur); if (!nx2 || !nx2.length) { loop = null; break; }
          /* à un sommet partagé par plusieurs contours, on prend l'arête qui tourne le plus à gauche pour séparer les contours */
          var pi = pts.get(loop[loop.length - 2]), pc = pts.get(cur), best = 0;
          if (nx2.length > 1) { var bestAng = -1e9, ax = pc[0] - pi[0], ay = pc[1] - pi[1]; nx2.forEach(function (cand, ci) { var pcand = pts.get(cand), bx = pcand[0] - pc[0], by = pcand[1] - pc[1], ang = Math.atan2(ax * by - ay * bx, ax * bx + ay * by); if (ang > bestAng) { bestAng = ang; best = ci; } }); }
          cur = nx2.splice(best, 1)[0];
        }
        if (loop && loop.length >= 3) loops.push(loop.map(function (kk) { return pts.get(kk); }));
      }
    });
    if (!loops.length) return null;
    var res = loops.map(function (l) { l = simplifier(l, 0.001); return { pts: l, a: aire(l) }; }).filter(function (l) { return l.pts.length >= 3 && Math.abs(l.a) > 1e-6; });
    if (!res.length) return null;
    var ext = null; res.forEach(function (l) { if (l.a > 0 && (!ext || l.a > ext.a)) ext = l; });
    if (!ext) { res.sort(function (u, v) { return Math.abs(v.a) - Math.abs(u.a); }); ext = { pts: res[0].pts.slice().reverse(), a: Math.abs(res[0].a) }; }
    /* plusieurs pièces séparées (union non connexe) : on garde le plus grand contour extérieur et on signale les autres */
    var autres = res.filter(function (l) { return l !== ext && l.a > 0; }), trous = res.filter(function (l) { return l.a < 0; }).map(function (l) { return l.pts.slice().reverse(); });
    var total = ext.a - trous.reduce(function (s, h) { return s + Math.abs(aire(h)); }, 0);
    return { pts: ext.pts, trous: trous, aire: total, autres: autres.map(function (l) { return l.pts; }) };
  }
  function enveloppeConvexe(pts) {
    var p = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }), n = p.length, h = [], i, t;
    if (n < 3) return p;
    function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    for (i = 0; i < n; i++) { while (h.length >= 2 && cr(h[h.length - 2], h[h.length - 1], p[i]) <= 0) h.pop(); h.push(p[i]); }
    t = h.length + 1; for (i = n - 2; i >= 0; i--) { while (h.length >= t && cr(h[h.length - 2], h[h.length - 1], p[i]) <= 0) h.pop(); h.push(p[i]); }
    h.pop(); return h;
  }
  /* rectangle orienté d'aire minimale : {c:[x,y], u:[ux,uy] (grand côté), L (long), W (court)} */
  function rectOriente(pts) {
    var h = enveloppeConvexe(pts), best = null, i, n = h.length, j, ux, uy, ln, min1, max1, min2, max2, p, d1, d2, A;
    if (n < 2) return null;
    for (i = 0; i < n; i++) {
      var a = h[i], b = h[(i + 1) % n]; ln = Math.hypot(b[0] - a[0], b[1] - a[1]); if (ln < 1e-9) continue; ux = (b[0] - a[0]) / ln; uy = (b[1] - a[1]) / ln;
      min1 = min2 = 1e18; max1 = max2 = -1e18;
      for (j = 0; j < n; j++) { p = h[j]; d1 = p[0] * ux + p[1] * uy; d2 = -p[0] * uy + p[1] * ux; if (d1 < min1) min1 = d1; if (d1 > max1) max1 = d1; if (d2 < min2) min2 = d2; if (d2 > max2) max2 = d2; }
      A = (max1 - min1) * (max2 - min2);
      if (!best || A < best.A - 1e-12) best = { A: A, ux: ux, uy: uy, min1: min1, max1: max1, min2: min2, max2: max2 };
    }
    if (!best) return null;
    var l1 = best.max1 - best.min1, l2 = best.max2 - best.min2, m1 = (best.max1 + best.min1) / 2, m2 = (best.max2 + best.min2) / 2;
    var cx = m1 * best.ux - m2 * best.uy, cy = m1 * best.uy + m2 * best.ux, uu = [best.ux, best.uy], L = l1, W = l2;
    if (l2 > l1) { uu = [-best.uy, best.ux]; L = l2; W = l1; }
    return { c: [cx, cy], u: uu, L: L, W: W };
  }
  function boite(pts) { var x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18, i; for (i = 0; i < pts.length; i++) { if (pts[i][0] < x0) x0 = pts[i][0]; if (pts[i][0] > x1) x1 = pts[i][0]; if (pts[i][1] < y0) y0 = pts[i][1]; if (pts[i][1] > y1) y1 = pts[i][1]; } return [x0, y0, x1, y1]; }
  function centroide(pts) { var A = aire(pts), cx = 0, cy = 0, n = pts.length, i, a, b, f; if (Math.abs(A) < 1e-12) { var bb = boite(pts); return [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2]; } for (i = 0; i < n; i++) { a = pts[i]; b = pts[(i + 1) % n]; f = a[0] * b[1] - b[0] * a[1]; cx += (a[0] + b[0]) * f; cy += (a[1] + b[1]) * f; } return [cx / (6 * A), cy / (6 * A)]; }
  function distancePoly(pt, poly) { var d = 1e18, i, a, b, dx, dy, t, L2; if (dansPoly(pt, poly)) return 0; for (i = 0; i < poly.length; i++) { a = poly[i]; b = poly[(i + 1) % poly.length]; dx = b[0] - a[0]; dy = b[1] - a[1]; L2 = dx * dx + dy * dy; t = L2 ? Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / L2)) : 0; d = Math.min(d, Math.hypot(pt[0] - a[0] - t * dx, pt[1] - a[1] - t * dy)); } return d; }
  function dansPoly(pt, poly) { var c = false, i, j, a, b; for (i = 0, j = poly.length - 1; i < poly.length; j = i++) { a = poly[i]; b = poly[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  /* volume d'un maillage fermé (tétraèdres signés) */
  function volume(P, I) { var v = 0, t, a, b, c; for (t = 0; t < I.length; t += 3) { a = I[t] * 3; b = I[t + 1] * 3; c = I[t + 2] * 3; v += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6; } return Math.abs(v); }
  var G = { aire: aire, simplifier: simplifier, contour: contour, enveloppeConvexe: enveloppeConvexe, rectOriente: rectOriente, boite: boite, centroide: centroide, dansPoly: dansPoly, distancePoly: distancePoly, volume: volume, r3: r3 };
  if (typeof module !== 'undefined' && module.exports) module.exports = G; else root.IfcGeom = G;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
/*IFC-GEOM-END*/
