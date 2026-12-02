/* Performance : IFC synthétique d'environ 50 Mo (généré par tests/ifc/gen_big.py, jamais ajouté au dépôt). Cible : ouverture en moins de 30 s. Lancer : node tests/ifc-perf.test.js */
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os'), assert = require('assert');
const { lire } = require('./ifc/_webifc.js');
(async () => {
  const f = path.join(os.tmpdir(), 'ifc-perf-50mo.ifc');
  try { cp.execSync('python3 ' + JSON.stringify(path.join(__dirname, 'ifc', 'gen_big.py')) + ' ' + JSON.stringify(f) + ' 50', { stdio: 'ignore' }); } catch (e) { console.log('python3 indisponible : test de performance ignoré'); process.exit(0); }
  const buf = fs.readFileSync(f), t0 = Date.now(); const r = await lire(buf, { geometrie3D: 'complete' }); const s = (Date.now() - t0) / 1000, M = r.modele;
  console.log('fichier ' + (buf.length / 1e6).toFixed(1) + ' Mo, ' + M.stats.elements + ' éléments, ' + M.stats.espaces + ' pièces, ' + M.stats.niveaux + ' niveaux : ouverture et lecture en ' + s.toFixed(1) + ' s, mémoire du processus ' + Math.round(process.memoryUsage().rss / 1e6) + ' Mo');
  assert(buf.length > 45e6 && buf.length < 60e6, 'taille voulue'); assert(M.stats.elements > 20000 && M.stats.espaces > 10000); assert(s < 30, 'ouverture en moins de 30 s : ' + s); fs.unlinkSync(f); console.log('1 test, 0 échec(s)');
})().catch(e => { console.error('ECHEC : ' + e.message); process.exit(1); });
