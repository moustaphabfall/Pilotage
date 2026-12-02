/* Banc de la lecture d'échelle par OCR sur scans synthétiques (cartouche « Echelle 1/N »). Navigateur requis. Usage : node tests/planvec-ocr-bench.js */
const http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const { chromium } = require('playwright'); const G = require('./planvec-gen.js'), E = require('./planvec-eval.js');
const root = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pvo-'));
const cases = []; [['quatre', 50, 'double', 'a3'], ['six', 100, 'hachure', 'a3']].forEach(c => [150, 200, 300].forEach(d => [['propre', 0, 0], ['rot1.2+bruit1', 1.2, 1], ['rot-1.5+bruit3', -1.5, 3]].forEach(df => cases.push({ sc: c[0], N: c[1], st: c[2], fmt: c[3], dpi: d, df }))));
cases.forEach((c, i) => { const g = G.creerPdf(G.SCENES[c.sc], { echelle: c.N, style: c.st, format: c.fmt }); c.vrai = g.verite; const src = path.join(tmp, 's' + i + '.pdf'); fs.writeFileSync(src, g.bytes); c.f = path.join(tmp, 'sc' + i + '.pdf'); cp.execFileSync('python3', [path.join(__dirname, 'planvec-scan.py'), src, c.f, String(c.dpi), String(c.df[1]), String(c.df[2])]); });
(async () => {
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); if (u === '/_pv.html') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><meta charset=utf-8><script src="lib/pdf.min.js"></script><script src="ocr/tesseract.min.js"></script><script src="lib/planvec.js"></script><body>PlanVec'); } const m = /^\/_c(\d+)\.pdf$/.exec(u); if (m) return res.end(fs.readFileSync(cases[+m[1]].f)); const f = path.join(root, u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); } res.setHeader('content-type', { '.js': 'text/javascript', '.gz': 'application/gzip', '.wasm': 'application/wasm' }[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f)); }).listen(0);
  const b = await chromium.launch({ args: ['--no-sandbox'] }), pg = await b.newPage(); await pg.goto('http://localhost:' + srv.address().port + '/_pv.html');
  await pg.evaluate(() => { pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js'; window.OCR_LOCAL = 'ocr/'; });
  const rows = [];
  for (let i = 0; i < cases.length; i++) {
    const c = cases[i];
    const r = await pg.evaluate(async (i) => { const by = new Uint8Array(await (await fetch('/_c' + i + '.pdf')).arrayBuffer()); const t = performance.now(); const r = await PlanVec.analyserPdf(by, {}); return { ms: Math.round(performance.now() - t), recale: r.recale, src: r.echelle && r.echelle.source, m: r.echelle && r.echelle.m_par_unite, pieces: r.pieces.map(p => ({ pts: p.pts, surface: p.surface })) }; }, i);
    const ok = r.recale && Math.abs(r.m / c.vrai.echelleMParPt - 1) < 0.005; let iou = null;
    if (r.recale) { const cmp = E.comparer(c.vrai.pieces, { recale: true, pieces: r.pieces }, 'global'); iou = +(cmp.reduce((a, x) => a + x.iou, 0) / cmp.length).toFixed(3); }
    rows.push({ plan: c.sc + '-' + c.st + '-1/' + c.N, dpi: c.dpi, defaut: c.df[0], echelleLue: ok, ms: r.ms, iouMoy: iou }); console.log(JSON.stringify(rows[rows.length - 1]));
  }
  console.log('echelle lue :', rows.filter(r => r.echelleLue).length + '/' + rows.length); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
