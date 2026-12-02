/* Aides d'évaluation : charge pdf.js dans Node, compare des pièces extraites à une vérité terrain (IoU, erreur de surface). */
const path = require('path');
globalThis.window = globalThis;
const pdfjs = require(path.join(__dirname, '..', 'lib', 'pdf.min.js'));
pdfjs.GlobalWorkerOptions.workerSrc = path.join(__dirname, '..', 'lib', 'pdf.worker.min.js');
const PlanVec = require(process.env.PV||path.join(__dirname, '..', 'lib', 'planvec.js'));
function aire(p) { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
function centroide(p) { let x = 0, y = 0; p.forEach(q => { x += q[0]; y += q[1]; }); return [x / p.length, y / p.length]; }
function dans(pt, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
/* IoU par échantillonnage sur grille de 2 cm ; alignement optionnel par translation (centre de boîte) */
function iou(A, B, align) {
  const bx = (P) => { const xs = P.map(q => q[0]), ys = P.map(q => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  let ba = bx(A), bb = bx(B), dx = 0, dy = 0;
  if (align) { dx = (ba[0] + ba[2]) / 2 - (bb[0] + bb[2]) / 2; dy = (ba[1] + ba[3]) / 2 - (bb[1] + bb[3]) / 2; }
  const Bs = B.map(q => [q[0] + dx, q[1] + dy]); bb = bx(Bs);
  const x0 = Math.min(ba[0], bb[0]), y0 = Math.min(ba[1], bb[1]), x1 = Math.max(ba[2], bb[2]), y1 = Math.max(ba[3], bb[3]), st = 0.02;
  let i = 0, u = 0;
  for (let y = y0 + st / 2; y < y1; y += st) for (let x = x0 + st / 2; x < x1; x += st) { const a = dans([x, y], A), b = dans([x, y], Bs); if (a && b) i++; if (a || b) u++; }
  return u ? i / u : 0;
}
/* apparie chaque pièce vraie à l'extraite d'IoU max (translation libre) */
function comparer(verite, sortie, align) {
  const res = [];
  if (align === 'global') { /* une seule translation pour tout le plan (emprise des pièces vraies vs extraites) */
    const bb = (L) => { const xs = L.flatMap(p => p.pts.map(q => q[0])), ys = L.flatMap(p => p.pts.map(q => q[1])); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
    const a = bb(verite), b = bb(sortie.pieces), dx = (a[0] + a[2]) / 2 - (b[0] + b[2]) / 2, dy = (a[1] + a[3]) / 2 - (b[1] + b[3]) / 2;
    sortie = Object.assign({}, sortie, { pieces: sortie.pieces.map(p => Object.assign({}, p, { pts: p.pts.map(q => [q[0] + dx, q[1] + dy]) })) }); align = false;
  }
  verite.forEach(v => {
    let best = null, bi = -1;
    sortie.pieces.forEach(p => { if (!p.pts || p.pts.length < 3) return; const c1 = centroide(v.pts), c2 = centroide(p.pts); if (Math.hypot(c1[0] - c2[0], c1[1] - c2[1]) > 6 && !align) return; const v2 = iou(v.pts, p.pts, align); if (v2 > bi) { bi = v2; best = p; } });
    const sv = Math.abs(aire(v.pts)), se = best ? Math.abs(aire(best.pts)) : 0;
    res.push({ nom: v.nom, iou: bi < 0 ? 0 : bi, erreurSurface: best ? (se - sv) / sv : null, etiquette: best && best.etiquette, vraiSurface: sv, extraiteSurface: se });
  });
  return res;
}
async function lire(octets, opts) { return PlanVec.analyserPdf(octets, Object.assign({ pdfjs }, opts || {})); }
module.exports = { pdfjs, PlanVec, comparer, iou, aire, lire };
