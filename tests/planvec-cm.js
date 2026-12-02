/* Métriques en CENTIMÈTRES pour PlanVec : position des angles, erreur de chaque côté, erreur de surface (cm² et %).
   Les pièces extraites sont recalées par UNE translation globale (emprise des pièces) ; l'écart d'échelle global est rapporté à part. */
const E = require('./planvec-eval.js');
const aire = E.aire;
function bb(L) { const xs = L.flatMap(p => p.pts.map(q => q[0])), ys = L.flatMap(p => p.pts.map(q => q[1])); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }
function distSeg(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-12; let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
function distPoly(p, poly) { let d = 1e9; for (let i = 0; i < poly.length; i++) d = Math.min(d, distSeg(p, poly[i], poly[(i + 1) % poly.length])); return d; }
function metriquesPiece(vp, ep) {
  /* angles : distance de chaque sommet vrai au sommet extrait le plus proche (cm) */
  const ang = vp.map(v => Math.min(...ep.map(q => Math.hypot(v[0] - q[0], v[1] - q[1])))).map(d => d * 100);
  /* côtés : écart moyen entre chaque côté vrai (échantillonné tous les 5 cm, 5 % de marge aux bouts) et le contour extrait */
  const cotes = [];
  for (let i = 0; i < vp.length; i++) {
    const a = vp[i], b = vp[(i + 1) % vp.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(3, Math.round(L / 0.05)); let s = 0, mx = 0;
    for (let k = 0; k <= n; k++) { const t = 0.05 + 0.9 * k / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d = distPoly(p, ep) * 100; s += d; if (d > mx) mx = d; }
    cotes.push({ moy: s / (n + 1), max: mx, L });
  }
  const sv = Math.abs(aire(vp)), se = Math.abs(aire(ep));
  return { angMoy: ang.reduce((a, b) => a + b, 0) / ang.length, angMax: Math.max(...ang), coteMoy: cotes.reduce((a, c) => a + c.moy, 0) / cotes.length, coteMax: Math.max(...cotes.map(c => c.max)), dA_cm2: (se - sv) * 1e4, dA_pct: 100 * (se - sv) / sv, vraiM2: sv };
}
function comparerCm(verite, sortie) {
  if (!sortie.pieces || !sortie.pieces.length) return { pieces: verite.map(v => ({ nom: v.nom, manquante: true })), echelleGlobPct: null, trouvees: 0 };
  const a = bb(verite), b = bb(sortie.pieces), dx = (a[0] + a[2]) / 2 - (b[0] + b[2]) / 2, dy = (a[1] + a[3]) / 2 - (b[1] + b[3]) / 2;
  const S = sortie.pieces.filter(p => p.pts && p.pts.length >= 3).map(p => Object.assign({}, p, { pts: p.pts.map(q => [q[0] + dx, q[1] + dy]) }));
  const res = []; let trouvees = 0;
  verite.forEach(v => {
    let best = null, bi = -1;
    S.forEach(p => { const i = E.iou(v.pts, p.pts, false); if (i > bi) { bi = i; best = p; } });
    if (!best || bi < 0.5) { res.push({ nom: v.nom, manquante: true, iou: bi }); return; }
    trouvees++; const m = metriquesPiece(v.pts, best.pts); m.nom = v.nom; m.iou = bi; m.incertitude = best.incertitudeCm; m.confiance = best.confiance; res.push(m);
  });
  return { pieces: res, echelleGlobPct: 100 * (((b[2] - b[0]) / (a[2] - a[0]) + (b[3] - b[1]) / (a[3] - a[1])) / 2 - 1), trouvees };
}
/* agrège une liste de résultats par pièce */
function agreger(c) {
  const ok = c.pieces.filter(p => !p.manquante); if (!ok.length) return { trouvees: 0, sur: c.pieces.length };
  const mean = (k) => ok.reduce((a, p) => a + p[k], 0) / ok.length, mx = (k) => Math.max(...ok.map(p => p[k])), r = (v) => +v.toFixed(2);
  return { trouvees: ok.length, sur: c.pieces.length, angMoyCm: r(mean('angMoy')), angMaxCm: r(mx('angMax')), coteMoyCm: r(mean('coteMoy')), coteMaxCm: r(mx('coteMax')), dAmoyCm2: r(ok.reduce((a, p) => a + Math.abs(p.dA_cm2), 0) / ok.length), dAmaxCm2: r(Math.max(...ok.map(p => Math.abs(p.dA_cm2)))), dAmoyPct: r(ok.reduce((a, p) => a + Math.abs(p.dA_pct), 0) / ok.length), dAmaxPct: r(Math.max(...ok.map(p => Math.abs(p.dA_pct)))), echelleGlobPct: c.echelleGlobPct == null ? null : r(c.echelleGlobPct), incertMoyCm: ok.some(p => p.incertitude) ? r(ok.reduce((a, p) => a + (p.incertitude || 0), 0) / ok.length) : null, couvertureIncert: ok.some(p => p.incertitude) ? r(ok.filter(p => p.incertitude && p.angMax <= p.incertitude).length / ok.length) : null };
}
module.exports = { comparerCm, agreger, metriquesPiece };
