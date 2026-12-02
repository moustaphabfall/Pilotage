/* Générateur de plans synthétiques (tests PlanVec) : PDF vectoriels via jsPDF + vérité terrain en mètres.
   Aucun plan réel ici. Usage Node : const G=require('./planvec-gen.js'); G.creerPdf(G.SCENES.quatre,{echelle:50,style:'double'}) */
const path = require('path');
globalThis.window = globalThis.window || globalThis;
const jspdfMod = require(path.join(__dirname, '..', 'lib', 'jspdf.umd.min.js'));
const jsPDF = (jspdfMod.jsPDF || (globalThis.jspdf && globalThis.jspdf.jsPDF));
const MM = 72 / 25.4;  /* points par mm */

/* Scène : murs = rectangles pleins (m), portes/fenêtres = ouvertures dans un mur, pieces = vérité terrain (rectangles intérieurs ou polygones) */
function rect(x0, y0, x1, y1) { return { x0, y0, x1, y1 }; }
const SCENES = {};
SCENES.une = {
  nom: 'une', W: 4.4, H: 5.4,
  murs: [rect(0, 0, 4.4, 0.2), rect(0, 5.2, 4.4, 5.4), rect(0, 0, 0.2, 5.4), rect(4.2, 0, 4.4, 5.4)],
  portes: [{ o: 'h', a: 1.0, w: 0.9, c: 0.1, s: 1, h: 0 }],
  fenetres: [{ o: 'h', a: 2.4, w: 1.2, c: 5.3 }],
  pieces: [{ nom: 'Chambre', poly: [[0.2, 0.2], [4.2, 0.2], [4.2, 5.2], [0.2, 5.2]], surface: 20 }]
};
SCENES.quatre = {
  nom: 'quatre', W: 10.4, H: 8.4,
  murs: [rect(0, 0, 10.4, 0.2), rect(0, 8.2, 10.4, 8.4), rect(0, 0, 0.2, 8.4), rect(10.2, 0, 10.4, 8.4), rect(5.15, 0.2, 5.25, 8.2), rect(0.2, 4.15, 10.2, 4.25)],
  portes: [
    { o: 'v', a: 1.2, w: 0.9, c: 5.2, s: 1, h: 0 }, { o: 'v', a: 5.6, w: 0.9, c: 5.2, s: -1, h: 1 },
    { o: 'h', a: 2.0, w: 0.9, c: 4.2, s: 1, h: 0 }, { o: 'h', a: 7.5, w: 0.9, c: 4.2, s: -1, h: 1 }
  ],
  fenetres: [{ o: 'h', a: 1.5, w: 1.4, c: 0.1 }, { o: 'h', a: 7.0, w: 1.4, c: 0.1 }, { o: 'h', a: 2.0, w: 1.4, c: 8.3 }, { o: 'v', a: 5.5, w: 1.2, c: 10.3 }],
  pieces: [
    { nom: 'Salon', poly: [[0.2, 0.2], [5.15, 0.2], [5.15, 4.15], [0.2, 4.15]] },
    { nom: 'Cuisine', poly: [[5.25, 0.2], [10.2, 0.2], [10.2, 4.15], [5.25, 4.15]] },
    { nom: 'Chambre', poly: [[0.2, 4.25], [5.15, 4.25], [5.15, 8.2], [0.2, 8.2]] },
    { nom: 'Bureau', poly: [[5.25, 4.25], [10.2, 4.25], [10.2, 8.2], [5.25, 8.2]] }
  ]
};
/* plan plus riche : 6 pièces, couloir (circulation), pièce en L */
SCENES.six = {
  nom: 'six', W: 12.4, H: 9.4,
  murs: [rect(0, 0, 12.4, 0.2), rect(0, 9.2, 12.4, 9.4), rect(0, 0, 0.2, 9.4), rect(12.2, 0, 12.4, 9.4),
    rect(0.2, 3.95, 7.2, 4.05), rect(4.15, 0.2, 4.25, 3.95),
    rect(0.2, 5.15, 7.2, 5.25), rect(4.15, 5.25, 4.25, 9.2),
    rect(7.15, 0.2, 7.25, 9.2), rect(7.25, 4.65, 12.2, 4.75)],
  portes: [
    { o: 'h', a: 1.0, w: 0.9, c: 4.0, s: 1, h: 0 }, { o: 'h', a: 5.0, w: 0.9, c: 4.0, s: 1, h: 1 }, { o: 'h', a: 1.0, w: 0.9, c: 5.2, s: -1, h: 0 }, { o: 'h', a: 5.2, w: 0.9, c: 5.2, s: -1, h: 1 },
    { o: 'v', a: 6.5, w: 0.9, c: 7.2, s: 1, h: 0 }, { o: 'v', a: 2.0, w: 0.9, c: 7.2, s: -1, h: 0 }, { o: 'h', a: 9.0, w: 0.9, c: 4.7, s: 1, h: 0 }
  ],
  fenetres: [{ o: 'h', a: 1.5, w: 1.4, c: 0.1 }, { o: 'h', a: 9.0, w: 1.4, c: 0.1 }, { o: 'h', a: 1.5, w: 1.4, c: 9.3 }, { o: 'h', a: 9.0, w: 1.4, c: 9.3 }],
  pieces: [
    { nom: 'Chambre 1', poly: [[0.2, 0.2], [4.15, 0.2], [4.15, 3.95], [0.2, 3.95]] },
    { nom: 'Chambre 2', poly: [[4.25, 0.2], [7.15, 0.2], [7.15, 3.95], [4.25, 3.95]] },
    { nom: 'Couloir', poly: [[0.2, 4.05], [7.15, 4.05], [7.15, 5.15], [0.2, 5.15]], circulation: true },
    { nom: 'Bureau', poly: [[0.2, 5.25], [4.15, 5.25], [4.15, 9.2], [0.2, 9.2]] },
    { nom: 'Salle de bain', poly: [[4.25, 5.25], [7.15, 5.25], [7.15, 9.2], [4.25, 9.2]] },
    { nom: 'Séjour', poly: [[7.25, 0.2], [12.2, 0.2], [12.2, 4.65], [7.25, 4.65]] },
    { nom: 'Cuisine', poly: [[7.25, 4.75], [12.2, 4.75], [12.2, 9.2], [7.25, 9.2]] }
  ].filter((p) => true)
};
/* La scène « six » : la paroi 7.15–7.25 n'est pas tracée entre 0.2 et 9.2 pour le séjour ? Si : elle l'est. Séjour/Cuisine : mur horizontal à y=4.7. */

function grilleMurs(sc) {
  const xs = new Set(), ys = new Set();
  sc.murs.forEach((r) => { xs.add(r.x0); xs.add(r.x1); ys.add(r.y0); ys.add(r.y1); });
  const gaps = (sc.portes || []).map(porteRect);
  gaps.forEach((r) => { xs.add(r.x0); xs.add(r.x1); ys.add(r.y0); ys.add(r.y1); });
  const X = [...xs].sort((a, b) => a - b), Y = [...ys].sort((a, b) => a - b);
  const cov = [];
  for (let j = 0; j < Y.length - 1; j++) {
    cov[j] = [];
    for (let i = 0; i < X.length - 1; i++) {
      const cx = (X[i] + X[i + 1]) / 2, cy = (Y[j] + Y[j + 1]) / 2;
      let c = sc.murs.some((r) => cx > r.x0 && cx < r.x1 && cy > r.y0 && cy < r.y1);
      if (c && gaps.some((r) => cx > r.x0 && cx < r.x1 && cy > r.y0 && cy < r.y1)) c = false;
      cov[j][i] = c;
    }
  }
  return { X, Y, cov };
}
function porteRect(p) { /* trou dans le mur : épaisseur large pour traverser toute la paroi */
  return p.o === 'h' ? { x0: p.a, x1: p.a + p.w, y0: p.c - 0.5, y1: p.c + 0.5 } : { x0: p.c - 0.5, x1: p.c + 0.5, y0: p.a, y1: p.a + p.w };
}
function murRectsOf(sc) { /* rectangles de mur après découpe des portes, pour le remplissage plein */
  const g = grilleMurs(sc), out = [];
  for (let j = 0; j < g.Y.length - 1; j++) for (let i = 0; i < g.X.length - 1; i++) if (g.cov[j][i]) out.push(rect(g.X[i], g.Y[j], g.X[i + 1], g.Y[j + 1]));
  return out;
}
function contourSegs(sc) { /* arêtes de contour de la couverture murale (fusionnées si colinéaires) */
  const g = grilleMurs(sc), segs = [];
  const C = (j, i) => (j >= 0 && j < g.Y.length - 1 && i >= 0 && i < g.X.length - 1) ? g.cov[j][i] : false;
  const H = {}, V = {};
  for (let j = 0; j <= g.Y.length - 1; j++) for (let i = 0; i < g.X.length - 1; i++) if (C(j, i) !== C(j - 1, i)) (H[g.Y[j]] = H[g.Y[j]] || []).push([g.X[i], g.X[i + 1]]);
  for (let i = 0; i <= g.X.length - 1; i++) for (let j = 0; j < g.Y.length - 1; j++) if (C(j, i) !== C(j, i - 1)) (V[g.X[i]] = V[g.X[i]] || []).push([g.Y[j], g.Y[j + 1]]);
  const merge = (arr) => { arr.sort((a, b) => a[0] - b[0]); const o = []; arr.forEach((s) => { const l = o[o.length - 1]; if (l && Math.abs(l[1] - s[0]) < 1e-9) l[1] = s[1]; else o.push([s[0], s[1]]); }); return o; };
  Object.keys(H).forEach((y) => merge(H[y]).forEach((s) => segs.push([s[0], +y, s[1], +y])));
  Object.keys(V).forEach((x) => merge(V[x]).forEach((s) => segs.push([+x, s[0], +x, s[1]])));
  return segs;
}

/* options : echelle (50|100|...), style ('double'|'poche'|'hachure'|'trait'), cartouche (bool texte « Échelle 1/N »), cotes (bool), noms (bool),
   format ('a4'|'a3'|'a2'|'a1'), noms de pièces, surfaces */
function creerPdf(sc, o) {
  o = Object.assign({ echelle: 50, style: 'double', cartouche: true, cotes: false, noms: true, surfaces: true, format: 'a3', ox: 30, oy: 40 }, o || {});
  const doc = new jsPDF({ unit: 'pt', format: o.format, orientation: 'l' });
  const PW = doc.internal.pageSize.getWidth(), PH = doc.internal.pageSize.getHeight();
  const k = 1000 * MM / o.echelle * (o.reduc || 1);  /* pt par mètre réel ; reduc < 1 : plan imprimé en réduction (cartouche inchangé, cotes écrites inchangées) */
  const OX = o.ox * MM, OY = o.oy * MM;
  const px = (x) => OX + x * k, py = (y) => OY + (sc.H - y) * k;
  const lw = (mm) => doc.setLineWidth(mm * MM);
  doc.setDrawColor(0); doc.setFillColor(0); doc.setTextColor(0);
  const style = o.style;
  if (style === 'poche') { murRectsOf(sc).forEach((r) => doc.rect(px(r.x0), py(r.y1), (r.x1 - r.x0) * k, (r.y1 - r.y0) * k, 'F')); }
  else if (style === 'trait') {
    /* murs en traits épais (axe, épaisseur = largeur du trait) */
    sc.murs.forEach((r) => { const t = Math.min(r.x1 - r.x0, r.y1 - r.y0); const horiz = (r.x1 - r.x0) > (r.y1 - r.y0); doc.setLineCap('butt'); lw(t * 1000 / o.echelle); if (horiz) doc.line(px(r.x0), py((r.y0 + r.y1) / 2), px(r.x1), py((r.y0 + r.y1) / 2)); else doc.line(px((r.x0 + r.x1) / 2), py(r.y0), px((r.x0 + r.x1) / 2), py(r.y1)); });
    /* ouvertures : on efface la portion de mur (rectangle blanc) */
    doc.setFillColor(255, 255, 255); (sc.portes || []).forEach((p) => { const g = porteRect(p); const t = 0.1; const rr = p.o === 'h' ? { x0: p.a, x1: p.a + p.w, y0: p.c - t - 0.02, y1: p.c + t + 0.02 } : { x0: p.c - t - 0.02, x1: p.c + t + 0.02, y0: p.a, y1: p.a + p.w }; doc.rect(px(rr.x0), py(rr.y1), (rr.x1 - rr.x0) * k, (rr.y1 - rr.y0) * k, 'F'); }); doc.setFillColor(0);
  } else {
    lw(0.25); contourSegs(sc).forEach((s) => doc.line(px(s[0]), py(s[1]), px(s[2]), py(s[3])));
    if (style === 'hachure') { /* hachures à 45° dans les murs, découpées au rectangle */
      lw(0.1); const pas = 0.12;
      murRectsOf(sc).forEach((r) => { for (let t = r.x0 - (r.y1 - r.y0); t < r.x1; t += pas) { let xa = t, ya = r.y0, xb = t + (r.y1 - r.y0), yb = r.y1; if (xa < r.x0) { ya += r.x0 - xa; xa = r.x0; } if (xb > r.x1) { yb -= xb - r.x1; xb = r.x1; } if (xb > xa + 1e-6) doc.line(px(xa), py(ya), px(xb), py(yb)); } });
    }
  }
  /* portes : vantail + quart de cercle */
  lw(0.13);
  if (o.arcs !== false) (sc.portes || []).forEach((p) => {
    const w = p.w; let hx, hy, ex, ey, ax, ay;  /* charnière h, bout du vantail e, bout opposé de l'ouverture a */
    if (p.o === 'h') { const hxm = p.h ? p.a + w : p.a; const oth = p.h ? p.a : p.a + w; hx = hxm; hy = p.c; ex = hx; ey = p.c + p.s * w; ax = oth; ay = p.c; }
    else { const hym = p.h ? p.a + w : p.a; const oth = p.h ? p.a : p.a + w; hx = p.c; hy = hym; ex = p.c + p.s * w; ey = hy; ax = p.c; ay = oth; }
    doc.line(px(hx), py(hy), px(ex), py(ey));
    /* arc de (ex,ey) vers (ax,ay) centré (hx,hy), bézier */
    const v1 = [ex - hx, ey - hy], v2 = [ax - hx, ay - hy], kk = 0.5523;
    const P0 = [px(ex), py(ey)], C1 = [px(ex + v2[0] * kk), py(ey + v2[1] * kk)], C2 = [px(ax + v1[0] * kk), py(ay + v1[1] * kk)], P3 = [px(ax), py(ay)];
    doc.lines([[C1[0] - P0[0], C1[1] - P0[1], C2[0] - P0[0], C2[1] - P0[1], P3[0] - P0[0], P3[1] - P0[1]]], P0[0], P0[1], [1, 1], null, false);
  });
  /* fenêtres : 3 traits fins dans l'épaisseur du mur */
  lw(0.1);
  (sc.fenetres || []).forEach((f) => { [-0.06, 0, 0.06].forEach((d) => { if (f.o === 'h') doc.line(px(f.a), py(f.c + d), px(f.a + f.w), py(f.c + d)); else doc.line(px(f.c + d), py(f.a), px(f.c + d), py(f.a + f.w)); }); });
  /* textes */
  const poly = (p) => p.poly;
  sc.pieces.forEach((p) => {
    const xs = p.poly.map((q) => q[0]), ys = p.poly.map((q) => q[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    let s = 0; for (let i = 0; i < p.poly.length; i++) { const a = p.poly[i], b = p.poly[(i + 1) % p.poly.length]; s += a[0] * b[1] - b[0] * a[1]; } p.surface = Math.abs(s) / 2;
    doc.setFontSize(10); doc.setFont('helvetica', 'normal');
    if (o.noms) doc.text(p.nom, px(cx), py(cy) - 2, { align: 'center' });
    if (o.surfaces) { doc.setFontSize(8); doc.text(p.surface.toFixed(2).replace('.', ',') + ' m²', px(cx), py(cy) + 10, { align: 'center' }); }
  });
  if (o.cartouche) {
    doc.setFontSize(9); const bx = PW - 200, by = PH - 40; lw(0.3); doc.rect(bx - 6, by - 14, 190, 40);
    doc.text('Plan RDC - Echelle 1/' + o.echelle, bx, by); doc.text('Format ' + o.format.toUpperCase(), bx, by + 12);
  }
  if (o.cotes) { /* cotes extérieures : trait de cote + texte en cm (ex. « 1040 ») */
    lw(0.13); doc.setFontSize(7);
    const yc = -0.8, xc = -0.8;
    doc.line(px(0), py(yc), px(sc.W), py(yc)); doc.line(px(0), py(yc - 0.15), px(0), py(yc + 0.15)); doc.line(px(sc.W), py(yc - 0.15), px(sc.W), py(yc + 0.15));
    doc.text(String(Math.round(sc.W * 100)), px(sc.W / 2), py(yc) - 2, { align: 'center' });
    doc.line(px(xc), py(0), px(xc), py(sc.H)); doc.line(px(xc - 0.15), py(0), px(xc + 0.15), py(0)); doc.line(px(xc - 0.15), py(sc.H), px(xc + 0.15), py(sc.H));
    doc.text(String(Math.round(sc.H * 100)), px(xc) - 2, py(sc.H / 2), { angle: 90, align: 'center' });
    /* cote intermédiaire : première pièce (largeur) */
    const p0 = sc.pieces[0], xs = p0.poly.map((q) => q[0]), w0 = Math.max(...xs) - Math.min(...xs);
    const y2 = sc.H + 0.8; doc.line(px(Math.min(...xs)), py(y2), px(Math.max(...xs)), py(y2)); doc.text(w0.toFixed(2), px(Math.min(...xs) + w0 / 2), py(y2) - 2, { align: 'center' });
  }
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  /* vérité terrain en mètres, repère PDF (y vers le haut) */
  const mpp = 1 / k;  /* mètre réel par point */
  const toPdf = (x, y) => [(OX + x * k) * mpp, (PH - (OY + (sc.H - y) * k)) * mpp];
  const verite = { echelleMParPt: mpp, pieces: sc.pieces.map((p) => ({ nom: p.nom, circulation: !!p.circulation, surface: p.surface, pts: p.poly.map((q) => toPdf(q[0], q[1])) })), murs: sc.murs.length, portes: (sc.portes || []).length, fenetres: (sc.fenetres || []).length, pageW: PW, pageH: PH };
  return { bytes, verite };
}
module.exports = { SCENES, creerPdf, MM };
