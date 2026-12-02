/* Banc complet en centimètres : vectoriel (7 variantes), scans (48 cas), jeu du propriétaire (PDF + DXF), Snowdon.
   Usage : node tests/planvec-banc-cm.js sortie.json [vec|scans|jeu|reel|tout] [--jeu /chemin] [--reel /chemin/snowdon.pdf] [--cache /dossier]
   Variable PV = chemin d'une autre version de planvec.js (comparaison avant/après). */
const fs = require('fs'), path = require('path'), cp = require('child_process'), E = require('./planvec-eval.js'), G = require('./planvec-gen.js'), M = require('./planvec-cm.js');
const av = process.argv.slice(2), out = av[0] || '/tmp/banc-cm.json', quoi = (av[1] && !av[1].startsWith('--')) ? av[1] : 'tout';
const opt = (n, d) => { const i = av.indexOf(n); return i >= 0 ? av[i + 1] : d; };
const cache = opt('--cache', '/tmp/planvec-scans-cm'); fs.mkdirSync(cache, { recursive: true });
const JEU = opt('--jeu', '/tmp/claude-0/-home-user/ed90c2ff-9e48-574e-ae4a-b9bb201904e9/scratchpad/jeu-tests'), REEL = opt('--reel', '/tmp/claude-0/-home-user/ed90c2ff-9e48-574e-ae4a-b9bb201904e9/scratchpad/jeu-reel/snowdon.pdf');
const VEC = [['une', { echelle: 50 }], ['quatre', { echelle: 50 }], ['quatre', { echelle: 100, style: 'poche', format: 'a4' }], ['quatre', { echelle: 50, style: 'hachure', cotes: true }], ['quatre', { echelle: 50, style: 'trait' }], ['six', { echelle: 50 }], ['six', { echelle: 100, style: 'hachure', format: 'a3' }]];
const PLANS = [['quatre-double-1/50', 'quatre', { echelle: 50, style: 'double' }], ['quatre-poche-1/100', 'quatre', { echelle: 100, style: 'poche' }], ['six-hachure-1/50', 'six', { echelle: 50, style: 'hachure' }], ['six-trait-1/50', 'six', { echelle: 50, style: 'trait' }]];
const DPIS = [150, 200, 300], DEF = [['propre', 0, 0], ['rot1.2+bruit1', 1.2, 1], ['rot2.5+bruit2', 2.5, 2], ['rot-1.5+bruit3', -1.5, 3]];
const { lireDxf } = require('./planvec-jeu.js');
const res = { vec: [], scans: [], jeu: [], reel: null };
(async () => {
  if (quoi === 'tout' || quoi === 'vec') for (const [sc, o] of VEC) {
    const g = G.creerPdf(G.SCENES[sc], o), t = Date.now(), r = await E.lire(g.bytes), ms = Date.now() - t, c = M.comparerCm(g.verite.pieces, r);
    res.vec.push(Object.assign({ cas: sc + ' ' + JSON.stringify(o), ms, echelleErrPct: +(100 * (r.echelle.m_par_unite / g.verite.echelleMParPt - 1)).toFixed(3), pieces: r.pieces.length + '/' + g.verite.pieces.length }, M.agreger(c))); console.log(JSON.stringify(res.vec[res.vec.length - 1]));
  }
  if (quoi === 'tout' || quoi === 'scans') for (const [pn, sn, o] of PLANS) {
    const g = G.creerPdf(G.SCENES[sn], Object.assign({}, o, { cartouche: false, noms: false, surfaces: false })), tag = pn.replace('/', '_'), src = path.join(cache, 'src_' + tag + '.pdf'); fs.writeFileSync(src, g.bytes);
    for (const dpi of DPIS) for (const [dn, rot, br] of DEF) {
      const dst = path.join(cache, 'sc_' + tag + '_' + dpi + '_' + dn + '.pdf');
      if (!fs.existsSync(dst)) cp.execFileSync('python3', [path.join(__dirname, 'planvec-scan.py'), src, dst, String(dpi), String(rot), String(br)]);
      const t = Date.now(); let r; try { r = await E.lire(new Uint8Array(fs.readFileSync(dst)), { echelleN: o.echelle }); } catch (e) { res.scans.push({ plan: pn, dpi, defaut: dn, erreur: e.message }); continue; }
      const c = M.comparerCm(g.verite.pieces, r);
      res.scans.push(Object.assign({ plan: pn, dpi, defaut: dn, ms: Date.now() - t, pieces: r.pieces.length + '/' + g.verite.pieces.length }, M.agreger(c))); console.log(JSON.stringify(res.scans[res.scans.length - 1]));
    }
  }
  if ((quoi === 'tout' || quoi === 'jeu') && fs.existsSync(JEU)) for (const f of fs.readdirSync(JEU).filter(n => n.endsWith('.pdf')).sort()) {
    const base = f.replace('.pdf', ''), vt = lireDxf(fs.readFileSync(path.join(JEU, base + '.dxf'), 'utf8')), t = Date.now(), r = await E.lire(new Uint8Array(fs.readFileSync(path.join(JEU, f)))), c = M.comparerCm(vt, r);
    const W = Math.max(...vt.flatMap(p => p.pts.map(q => q[0]))) - Math.min(...vt.flatMap(p => p.pts.map(q => q[0]))), ex = r.pieces.flatMap(p => p.pts.map(q => q[0])), Wx = ex.length ? Math.max(...ex) - Math.min(...ex) : 0;
    res.jeu.push(Object.assign({ f, ms: Date.now() - t, echelle: r.echelle && r.echelle.source, pieces: r.pieces.length + '/' + vt.length }, M.agreger(c))); console.log(JSON.stringify(res.jeu[res.jeu.length - 1]));
  }
  if ((quoi === 'tout' || quoi === 'reel') && fs.existsSync(REEL)) {
    const t = Date.now(), r = await E.PlanVec.analyserDocument(new Uint8Array(fs.readFileSync(REEL)), { pdfjs: E.pdfjs });
    res.reel = { ms: Date.now() - t, pages: r.pages.length, echelles: r.pages.filter(p => p.echelle).map(p => p.echelle.m_par_unite), grilles: r.pages.map(p => (p.grille || []).length), recales: (r.recalage || []).filter(x => x.recale).length, recalage: (r.recalage || []).map(x => ({ nom: x.nom, recale: x.recale, dx: x.dx, dy: x.dy, residuCm: x.residu != null ? +(x.residu * 100).toFixed(2) : undefined })) };
    console.log(JSON.stringify(res.reel));
  }
  fs.writeFileSync(out, JSON.stringify(res, null, 1)); process.exit(0);
})();
