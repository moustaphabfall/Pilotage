/* Navigateur (Chromium) : PlanVec dans la vraie page, sans réseau : voie vectorielle, voie scan avec OCR Tesseract local (échelle lue dans le cartouche).
   Usage : node tests/planvec.e2e.js [scan.pdf] [vecteur.pdf]  (par défaut, les PDF sont fabriqués par planvec-gen.js et planvec-scan.py) */
const http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const { chromium } = require('playwright'); const G = require('./planvec-gen.js');
const root = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-'));
(async () => {
  const g = G.creerPdf(G.SCENES.quatre, { echelle: 50 }); const vec = path.join(tmp, 'vec.pdf'); fs.writeFileSync(vec, g.bytes);
  const scan = path.join(tmp, 'scan.pdf'); cp.execFileSync('python3', [path.join(__dirname, 'planvec-scan.py'), vec, scan, '200', '1.0', '1']);
  /* scan avec cotes écrites et distorsion d'échelle (0,6 % en x) : lecture de la page entière par Tesseract, calibrage par les cotes */
  const gc = G.creerPdf(G.SCENES.quatre, { echelle: 50, cotes: true, noms: false, surfaces: false }); const vecC = path.join(tmp, 'vecc.pdf'); fs.writeFileSync(vecC, gc.bytes); const scanC = path.join(tmp, 'scanc.pdf'); cp.execFileSync('python3', [path.join(__dirname, 'planvec-scan.py'), vecC, scanC, '200', '0', '0', '1.006', '1.0']);
  const mime = { '.js': 'text/javascript', '.html': 'text/html', '.gz': 'application/gzip', '.wasm': 'application/wasm' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    if (u === '/_pv.html') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><meta charset=utf-8><script src="lib/pdf.min.js"></script><script src="ocr/tesseract.min.js"></script><script src="lib/planvec.js"></script><body>PlanVec'); }
    if (u === '/_scanc.pdf') return res.end(fs.readFileSync(scanC)); if (u === '/_scan.pdf') return res.end(fs.readFileSync(scan)); if (u === '/_vec.pdf') return res.end(fs.readFileSync(vec));
    const f = path.join(root, u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', mime[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f));
  }).listen(0); const port = srv.address().port;
  const b = await chromium.launch({ args: ['--no-sandbox'] }), pg = await b.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://localhost:' + port + '/_pv.html');
  const res = await pg.evaluate(async () => {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js'; window.OCR_LOCAL = 'ocr/';
    const out = {}; const lire = async (u, o) => new Uint8Array(await (await fetch(u)).arrayBuffer());
    let t = performance.now(); const rv = await PlanVec.analyserPdf(await lire('/_vec.pdf'), {}); out.vec = { ms: Math.round(performance.now() - t), origine: rv.origine, recale: rv.recale, echelle: rv.echelle && rv.echelle.source, pieces: rv.pieces.length };
    t = performance.now(); const rs = await PlanVec.analyserPdf(await lire('/_scan.pdf'), {}); out.scan = { ms: Math.round(performance.now() - t), origine: rs.origine, recale: rs.recale, echelle: rs.echelle && rs.echelle.source, m: rs.echelle && rs.echelle.m_par_unite, pieces: rs.pieces.length, surfaces: rs.pieces.map(p => p.surface), diag: rs.diagnostics.map(d => d.msg) };
    t = performance.now(); const rc = await PlanVec.analyserPdf(await lire('/_scanc.pdf'), { calibrageCotes: true, ocrPageEntiere: true }); out.scanCotes = { ms: Math.round(performance.now() - t), echelle: rc.echelle && rc.echelle.source, facteurs: rc.echelle && rc.echelle.facteur_axes, aVerifier: rc.echelle && rc.echelle.a_verifier, sources: rc.echelle && rc.echelle.sources, pieces: rc.pieces.length, surfaces: rc.pieces.map(p => p.surface), incert: rc.pieces[0] && rc.pieces[0].incertitude, diag: rc.diagnostics.map(d => d.msg) };
    return out;
  });
  console.log(JSON.stringify(res, null, 1)); console.log('pageerrors', errs.length, errs.slice(0, 3));
  const okC = res.scanCotes.facteurs && Math.abs(res.scanCotes.facteurs.x - 1 / 1.006) < 0.002 && res.scanCotes.aVerifier === true && res.scanCotes.pieces === 4 && res.scanCotes.surfaces.every(v => Math.abs(v - 19.55) < 0.2) && res.scan.pieces === 4; const ok = okC && res.vec.recale && res.scan.origine === 'pdf-raster' && res.scan.pieces === 4 && /OCR/.test(res.scan.echelle || '') && errs.length === 0;
  await b.close(); srv.close(); console.log(ok ? 'OK' : 'ECHEC'); process.exit(ok ? 0 : 1);
})().catch(e => { console.log('ERR', e); process.exit(1); });
