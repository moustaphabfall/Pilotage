/* Banc des scans synthétiques : plans de test rendus en bitmap avec défauts, extraits par la voie image. Usage : node tests/planvec-raster-bench.js [dossier_sortie] */
const fs = require('fs'), path = require('path'), cp = require('child_process'), E = require('./planvec-eval.js'), G = require('./planvec-gen.js');
const out = process.argv[2] || '/tmp/planvec-scans'; fs.mkdirSync(out, { recursive: true });
const plans = [['quatre-double-1/50', 'quatre', { echelle: 50, style: 'double' }], ['quatre-poche-1/100', 'quatre', { echelle: 100, style: 'poche' }], ['six-hachure-1/50', 'six', { echelle: 50, style: 'hachure' }], ['six-trait-1/50', 'six', { echelle: 50, style: 'trait' }]];
const dpis = [150, 200, 300];
const defauts = [['propre', 0, 0], ['rot1.2+bruit1', 1.2, 1], ['rot2.5+bruit2', 2.5, 2], ['rot-1.5+bruit3', -1.5, 3]];
(async () => {
  const rows = [];
  for (const [pn, sn, o] of plans) {
    const g = G.creerPdf(G.SCENES[sn], Object.assign({}, o, { cartouche: false, noms: false, surfaces: false })), src = path.join(out, 'src_' + pn.replace('/', '_') + '.pdf'); fs.writeFileSync(src, g.bytes);
    for (const dpi of dpis) for (const [dn, rot, br] of defauts) {
      const dst = path.join(out, 'sc_' + pn.replace('/', '_') + '_' + dpi + '_' + dn + '.pdf');
      cp.execFileSync('python3', [path.join(__dirname, 'planvec-scan.py'), src, dst, String(dpi), String(rot), String(br)]);
      const t = Date.now(); let r;
      try { r = await E.lire(new Uint8Array(fs.readFileSync(dst)), { echelleN: o.echelle }); } catch (e) { rows.push({ pn, dpi, dn, erreur: e.message }); continue; }
      const ms = Date.now() - t, c = E.comparer(g.verite.pieces, r, 'global');
      rows.push({ plan: pn, dpi, defaut: dn, ms, pieces: r.pieces.length + '/' + g.verite.pieces.length, iouMoy: +(c.reduce((a, x) => a + x.iou, 0) / c.length).toFixed(3), iouMin: +Math.min(...c.map(x => x.iou)).toFixed(3), surfMoyPct: +(100 * c.reduce((a, x) => a + Math.abs(x.erreurSurface == null ? 1 : x.erreurSurface), 0) / c.length).toFixed(1), surfMaxPct: +(100 * Math.max(...c.map(x => Math.abs(x.erreurSurface == null ? 1 : x.erreurSurface)))).toFixed(1), portes: r.ouvertures.length + '/' + g.verite.portes, angle: r.mesures && r.mesures.angleRedressementDeg });
      console.log(JSON.stringify(rows[rows.length - 1]));
    }
  }
  fs.writeFileSync(path.join(out, 'bench.json'), JSON.stringify(rows, null, 1));
  process.exit(0);
})();
