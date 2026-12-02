/* Aide des tests IFC : charge la version Node de web-ifc 0.0.79 (installée à la demande hors dépôt) et lit un fichier avec le lecteur de l'application. */
const fs = require('fs'), path = require('path'), cp = require('child_process');
function trouver() {
  const cands = [process.env.WEBIFC_DIR, path.join(__dirname, 'node_modules', 'web-ifc'), '/tmp/ifc-tests/node_modules/web-ifc', '/tmp/ifcwork/node_modules/web-ifc'].filter(Boolean);
  for (const c of cands) if (fs.existsSync(path.join(c, 'web-ifc-api-node.js'))) return c;
  fs.mkdirSync('/tmp/ifc-tests', { recursive: true });
  cp.execSync('npm init -y >/dev/null 2>&1 && npm i web-ifc@0.0.79 >/dev/null 2>&1', { cwd: '/tmp/ifc-tests', stdio: 'ignore' });
  return '/tmp/ifc-tests/node_modules/web-ifc';
}
const dir = trouver(), W = require(path.join(dir, 'web-ifc-api-node.js')), L = require('../../lib/ifc/ifc-lecteur.js');
let api = null;
async function init() { if (!api) { api = new W.IfcAPI(); await api.Init(); } return api; }
async function lire(buf, opt) {
  await init(); const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf); const id = api.OpenModel(u8, { COORDINATE_TO_ORIGIN: false });
  try { return L.lire(W, api, id, Object.assign({ nomFichier: 'test.ifc', taille: u8.length }, opt || {})); } finally { api.CloseModel(id); }
}
async function lireFichier(f, opt) { return lire(fs.readFileSync(f), opt); }
module.exports = { lire, lireFichier, W, L, init };
