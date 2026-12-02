/* Hors connexion : l'application installée (service worker) garde lib/planvec.js en cache et PlanVec répond sans réseau. */
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const root = path.join(__dirname, '..'), G = require('./planvec-gen.js');
const mime = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.gz': 'application/gzip', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
(async () => {
  const srv = http.createServer((req, res) => { let u = decodeURIComponent(req.url.split('?')[0]); if (u === '/') u = '/index.html'; if (u === '/_vec.pdf') return res.end(Buffer.from(G.creerPdf(G.SCENES.quatre, { echelle: 50 }).bytes)); const f = path.join(root, u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); } res.setHeader('content-type', mime[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f)); }).listen(0);
  const port = srv.address().port, b = await chromium.launch({ args: ['--no-sandbox'] }), ctx = await b.newContext({ serviceWorkers: 'allow' }), pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://localhost:' + port + '/index.html', { waitUntil: 'domcontentloaded' });
  await pg.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(() => true), null, { timeout: 30000 }).catch(() => {});
  await pg.evaluate(() => navigator.serviceWorker.ready); await pg.waitForTimeout(4000);
  const cached = await pg.evaluate(async () => { const ks = await caches.keys(); let ok = false; for (const k of ks) { const c = await caches.open(k); if (await c.match('./lib/planvec.js')) ok = true; } return ok; });
  await ctx.setOffline(true); await pg.reload({ waitUntil: 'domcontentloaded' }).catch(() => {}); await pg.waitForTimeout(1500);
  const r = await pg.evaluate(async () => { if (typeof PlanVec === 'undefined') return { present: false }; const by = new Uint8Array(await (await fetch('/_vec.pdf')).arrayBuffer().catch(() => new ArrayBuffer(0))); return { present: true, api: typeof PlanVec.analyserPdf }; });
  console.log(JSON.stringify({ cached, hors_ligne: r, pageerrors: errs.filter(e => /PlanVec|planvec/i.test(e)) }));
  const ok = cached && r.present && r.api === 'function'; await b.close(); srv.close(); console.log(ok ? 'OK' : 'ECHEC'); process.exit(ok ? 0 : 1);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
