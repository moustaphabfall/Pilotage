/* OCR simulé pour les tests (Node, sans Tesseract) : relit les textes du PDF vectoriel d'origine et les place dans le repère du faux scan
   (résolution dpi, distorsion d'échelle sx/sy, pas de rotation). Renvoie une fonction ocr(img,w,h,dpi) -> [{text,x0,y0,x1,y1}] en pixels. */
const E = require('./planvec-eval.js');
async function creerOcrSimule(octetsSource, dpi, sx, sy) {
  const doc = await E.pdfjs.getDocument({ data: octetsSource.slice(), verbosity: 0 }).promise, pg = await doc.getPage(1), tc = await pg.getTextContent(), PH = pg.view[3] - pg.view[1], k = dpi / 72, lignes = [];
  tc.items.forEach(it => {
    if (!it.str || !it.str.trim()) return; const t = it.transform, h = Math.hypot(t[2], t[3]), ang = Math.atan2(t[1], t[0]), w = it.width, vert = Math.abs(Math.sin(ang)) > 0.7;
    let X0, X1, Y0, Y1; /* repère PDF (y vers le haut) */
    if (!vert) { X0 = t[4]; X1 = t[4] + w; Y0 = t[5]; Y1 = t[5] + h; } else { X0 = t[4] - h; X1 = t[4]; Y0 = t[5]; Y1 = t[5] + w; }
    lignes.push({ text: it.str.trim(), x0: X0 * k * sx, x1: X1 * k * sx, y0: (PH - Y1) * k * sy, y1: (PH - Y0) * k * sy, vertical: vert });
  });
  return async () => lignes;
}
module.exports = { creerOcrSimule };
