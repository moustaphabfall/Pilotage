/* Jeu du propriétaire (chemin passé en paramètre, jamais copié dans le dépôt) : PDF vs vérité DXF.
   Usage : node tests/planvec-jeu.js /chemin/jeu-tests */
const fs = require('fs'), path = require('path'), E = require('./planvec-eval.js');
function lireDxf(txt) {
  const L = txt.split(/\r?\n/).map(s => s.trim()); const ent = []; let i = L.indexOf('ENTITIES') - 1;
  let cur = null;
  for (; i < L.length - 1; i += 2) { const c = L[i], v = L[i + 1]; if (c === '0') { if (cur) ent.push(cur); cur = (v === 'ENDSEC' || v === 'EOF') ? null : { t: v, g: {} }; } else if (cur) cur.g[c] = v; }
  const pieces = []; let grp = [];
  ent.forEach(e => {
    if (e.t === 'LINE' && e.g['8'] === 'MURS') grp.push(e);
    else if (e.t === 'TEXT' && e.g['8'] === 'TEXTES') {
      const xs = [], ys = []; grp.slice(-4).forEach(l => { xs.push(+l.g['10'], +l.g['11']); ys.push(+l.g['20'], +l.g['21']); }); grp = [];
      if (!xs.length) return; const x0 = Math.min(...xs) / 1000, x1 = Math.max(...xs) / 1000, y0 = Math.min(...ys) / 1000, y1 = Math.max(...ys) / 1000;
      pieces.push({ nom: e.g['1'], pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
    }
  });
  return pieces;
}
if (require.main === module) (async () => {
  const dir = process.argv[2]; const rows = [];
  for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.pdf')).sort()) {
    const base = f.replace('.pdf', ''); const vt = lireDxf(fs.readFileSync(path.join(dir, base + '.dxf'), 'utf8'));
    const t = Date.now(); const r = await E.lire(new Uint8Array(fs.readFileSync(path.join(dir, f)))); const ms = Date.now() - t;
    const c = E.comparer(vt, r, 'global');
    /* échelle : emprise extraite / emprise DXF */
    const W = Math.max(...vt.flatMap(p => p.pts.map(q => q[0]))) - Math.min(...vt.flatMap(p => p.pts.map(q => q[0])));
    const ex = r.pieces.flatMap(p => p.pts.map(q => q[0])); const Wx = ex.length ? Math.max(...ex) - Math.min(...ex) : 0;
    rows.push({ f, ms, pieces: r.pieces.length, attendues: vt.length, recale: r.recale, ech: r.echelle && r.echelle.source, echErr: W ? (Wx / W - 1) : null, iouMoy: c.reduce((a, x) => a + x.iou, 0) / c.length, iouMin: Math.min(...c.map(x => x.iou)), surfMax: Math.max(...c.map(x => Math.abs(x.erreurSurface == null ? 1 : x.erreurSurface))), noms: c.filter(x => x.etiquette && x.etiquette.toUpperCase().indexOf(x.nom.toUpperCase()) >= 0).length });
  }
  rows.forEach(r => console.log(JSON.stringify(r)));
  process.exit(0);
})();

module.exports = { lireDxf };
