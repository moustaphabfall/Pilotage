/* Tests du lecteur DWFX (archive, feuilles, échelle, propriétés, catégories, liaison IFC, recalage, cas dégradés) et de son import. Lancer : node tests/dwfx-lecteur.test.js */
const fs = require('fs'), path = require('path'), assert = require('assert'); const { lireFichier } = require('./ifc/_webifc.js'); const D = require('../lib/dwfx/dwfx-lecteur.js'), Zip = require('../lib/dwfx/zip.js'), I = require('../lib/ifc/ifc-import.js'); const { genere, zip } = require('./dwfx/gen-dwfx.js');
const J = (f) => path.join(__dirname, 'ifc', 'jeu', f); let n = 0, bad = 0;
async function t(nom, fn) { n++; try { await fn(); } catch (e) { bad++; console.error('ECHEC : ' + nom + ' -> ' + (e && e.stack || e)); } }
const near = (a, b, tol, m) => assert(Math.abs(a - b) <= (tol || 0.005), (m || '') + ' ' + a + ' != ' + b);
const lireBuf = (buf, nom) => { const u = new Uint8Array(buf); return D.lire(async (o, k) => u.subarray(o, Math.min(u.length, o + k)), u.length, { nomFichier: nom || 'test.dwfx' }); };
const REEL = '/tmp/claude-0/-home-user/ed90c2ff-9e48-574e-ae4a-b9bb201904e9/scratchpad/jeu-reel/snowdon.dwfx', REEL_IFC = REEL.replace('.dwfx', '.ifc');
function etat() { return { batiments: [{ id: 'B1', nom: 'Bâtiment 1' }], niveaux: ['R+0'], nivBat: { 'R+0': 'B1' }, niveauCotes: {}, zonesChantier: [], zoneFamilles: [], tasks: [], plans: [], ged: [], gedMasques: [], nextNum: 1, familleTypes: [{ id: 'ft-base-murs', nom: 'Murs', estBase: true }, { id: 'ft-base-sols', nom: 'Sols', estBase: true }, { id: 'ft-base-plafonds', nom: 'Plafonds', estBase: true }] }; }
(async () => {
  const Mi = (await lireFichier(J('maison_ifc4_mm.ifc'))).modele; Mi.elements.forEach(e => { e.tag = String(e.id); });
  const BUF = genere(Mi, { rot: 30, dx: 40, dy: 15, denom: 100, nom: 'v1' });
  await t('archive zip : annuaire, entrées stockées et compressées, à la demande', async () => {
    const buf = zip([{ nom: 'a/un.txt', data: Buffer.from('bonjour '.repeat(500)) }, { nom: 'b.txt', data: Buffer.from('stocké'), stocke: true }]); const u = new Uint8Array(buf); const z = await Zip.ouvrir(async (o, k) => u.subarray(o, Math.min(u.length, o + k)), u.length);
    assert.strictEqual(z.liste.length, 2); assert.strictEqual(await z.texte('b.txt'), 'stocké'); assert.strictEqual((await z.texte('a/un.txt')).length, 4000); assert.strictEqual(await z.lireEntree('absent'), null);
  });
  await t('lecture : feuilles de plan, échelle 1:100, niveaux, éléments avec Id Revit, Guid, IfcGUID', async () => {
    const M = (await lireBuf(BUF)).modele; assert.strictEqual(M.source, 'dwfx'); assert.strictEqual(M.feuilles.length, 2); assert(M.feuilles.every(f => f.plan && f.echelle === 100)); assert.strictEqual(M.niveaux.length, 2); assert.strictEqual(M.projet.nom, 'Maison synthétique'); assert.strictEqual(M.batiments[0].nom, 'Maison');
    assert.strictEqual(M.elements.length, 16 + 2 - 2 + 0 + (Mi.elements.filter(e => e.contour).length - 16)); const w = M.elements.find(e => /Cloison/.test(e.nom) && e.cat === 'mur'); assert(w.idRevit && w.guidRevit && w.ifcGuid && w.guid === w.ifcGuid);
  });
  await t('conversion en mètres : longueur, épaisseur et position d’un mur (échelle, rotation, décalage connus)', async () => {
    const M = (await lireBuf(BUF)).modele, w = M.elements.find(e => e.cat === 'mur' && /Mur sud/.test(e.nom) && /RDC/.test(M.niveaux.find(x => x.id === e.niveauId).nom)); near(w.axe.L, 10, 0.02); near(w.axe.W, 0.3, 0.02);
    const iw = Mi.elements.find(e => e.guid === w.ifcGuid), th = 30 * Math.PI / 180, c = [iw.centre[0] * Math.cos(th) - iw.centre[1] * Math.sin(th) + 40, iw.centre[0] * Math.sin(th) + iw.centre[1] * Math.cos(th) + 15]; near(w.centre[0], c[0], 0.03); near(w.centre[1], c[1], 0.03);
  });
  await t('quantités et propriétés : unités impériales converties (pieds -> mètres)', async () => {
    const M = (await lireBuf(BUF)).modele, w = M.elements.find(e => e.cat === 'mur'); near(w.qto.Length, M.elements.find(e => e === w).axe.L, 0.02); near(w.qto.Height, 2.7, 0.01); assert(w.qto.NetVolume > 1); assert.strictEqual(w.porteur, true);
    const gr = M.defs[w.defs[0]]; assert(gr && gr.v); assert.strictEqual(M.unites.uniteSource, 'foot'); near(M.unites.echelleSource, 0.3048, 1e-9);
  });
  await t('catégories identifiées par les PROPRIÉTÉS : mur/voile, poteau, dalle (jamais devinées sur le nom)', async () => {
    const M = (await lireBuf(BUF)).modele, cat = (re) => M.elements.find(e => re.test(e.nom)); assert.strictEqual(cat(/Cloison/).cat, 'mur'); assert.strictEqual(cat(/Cloison/).sousCat, 'cloison'); assert.strictEqual(cat(/Mur sud/).sousCat, 'voile'); assert.strictEqual(cat(/Poteau/).cat, 'poteau'); assert.strictEqual(cat(/Dalle/).cat, 'dalle'); assert(M.elements.every(e => e.catRaison));
    assert.strictEqual(D.categorie({ 'Nom de la famille': { v: 'Poteau en bois' } }).cat, 'autre', 'un nom de poteau sans propriétés de poteau n’est pas classé poteau'); assert.strictEqual(D.categorie({ 'Niveau de base': { v: 'N0' }, 'Niveau supérieur': { v: 'N1' } }).cat, 'poteau'); assert.strictEqual(D.categorie({ 'Longueur de coupe': { v: '1' }, 'Niveau de référence': { v: 'N0' } }).cat, 'poutre');
  });
  await t('sortie 2D par feuille (contrat plan.vec) : mètres, murs, repère propre à la feuille', async () => {
    const M = (await lireBuf(BUF)).modele, v = M.niveaux[0].vec; assert.strictEqual(v.unit, 'm'); assert.strictEqual(v.origine, 'dwfx'); assert.strictEqual(v.recale, false); assert(v.murs.length >= 4 && v.murs.every(m => m.epaisseur > 0)); assert(v.dessin.length >= 8); assert(/1:100/.test(v.repere.echelle)); assert(M.feuilles.every(f => f.titre));
  });
  await t('liaison IFC : clé double GUID + Id Revit ; recalage de la feuille dans le repère de l’IFC', async () => {
    const sans = genere(Mi, { rot: 30, dx: 40, dy: 15, nom: 'v1', sansIfcGuid: Mi.elements.filter(e => e.cat === 'mur').slice(0, 5).map(e => e.id) }); const M = (await lireBuf(sans)).modele; assert(M.elements.filter(e => !e.ifcGuid).length >= 4, 'des objets sans identifiant IFC');
    const r = D.relier(M, D.indexIfc(Mi)); assert.strictEqual(r.lies, M.elements.length); assert(r.parTag >= 4 && r.parGuid > 0); assert(M.elements.filter(e => e.lienIfc.conflit).every(e => /porte|fenetre/.test(e.lienIfc.conflit.ifc)), 'seuls portes et fenêtres (sans propriété de catégorie dans la maquette de test) divergent'); assert(M.elements.every(e => e.guid && e.lienIfc)); assert.strictEqual(M.elements.filter(e => e.lienIfc.par === 'tag').every(e => e.guid === e.lienIfc.guid), true);
    const par = {}; r.paires.forEach(p => { (par[p.f] = par[p.f] || []).push(p); }); const T = D.recaler(par[Object.keys(par)[0]]); assert(T && T.rms < 0.05, 'écart ' + (T && T.rms)); near(T.angle * 180 / Math.PI, -30, 0.2, 'rotation retrouvée'); assert.strictEqual(T.flip, false);
    const mauvais = par[Object.keys(par)[0]].slice(); mauvais[0] = { d: [500, 500], i: [0, 0], f: 0 }; const T2 = D.recaler(mauvais); assert(T2.rms < 0.05, 'valeur aberrante écartée'); near(T2.angle * 180 / Math.PI, -30, 0.5);
  });
  await t('cas dégradés : DWF ancien, fichier quelconque, archive sans manifeste, vide, tronqué', async () => {
    const msg = async (buf) => { try { await lireBuf(buf); return null; } catch (e) { return e; } };
    let e = await msg(Buffer.from('(DWF V06.00)xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx')); assert(e && e.code === 'dwf_ancien' && /exportez-le en DWFX/i.test(e.message) && /non pris en charge/.test(e.message), 'DWF ancien');
    e = await msg(Buffer.from('ceci n’est pas un dwfx du tout, juste du texte')); assert(e && e.code === 'pas_dwfx'); e = await msg(zip([{ nom: 'a.txt', data: 'x' }])); assert(e && e.code === 'pas_dwfx' && /manifeste/.test(e.message));
    e = await msg(Buffer.alloc(0).length ? Buffer.alloc(0) : Buffer.from('')); assert(e && e.dwfx || e); e = await msg(BUF.subarray(0, Math.floor(BUF.length / 2))); assert(e && /archive|DWFX/.test(e.message), 'tronqué : ' + (e && e.message));
    const sansPlan = zip([{ nom: 'dwf/documents/X/manifest.xml', data: '<dwf:Manifest xmlns:dwf="DWF-Manifest:6.0" objectId="X"><dwf:Sections></dwf:Sections></dwf:Manifest>' }]); e = await msg(sansPlan); assert(e && e.code === 'vide' && /aucune feuille/.test(e.message));
  });
  await t('import : bâtiment, feuilles en niveaux, ouvrages à valider avec propriétés DWFX, ligne GED « Maquette DWFX », aucun plan dans l’espace Plan', async () => {
    const st = etat(), M = (await lireBuf(BUF, 'v1.dwfx')).modele; M.fichier.hash = 'h1'; const c = I.calculer(M, st), rap = I.appliquer(st, M, c, null);
    const ts = st.tasks.filter(x => x.ifcGuid); assert.strictEqual(ts.length, M.elements.length); assert(ts.every(x => x.ifcStatut === 'a_valider' && x.dwfx && x.dwfx.idRevit && x.vec && x.vec.unit === 'm' && x.ifc.source === 'dwfx'));
    const voile = ts.find(x => /Mur sud/.test(x.quoi)); assert.strictEqual(st.zoneFamilles.find(f => f.id === voile.zoneFamilleId).familleTypeId, 'ft-ifc-voile'); const cl = ts.find(x => /Cloison/.test(x.quoi)); assert.strictEqual(st.zoneFamilles.find(f => f.id === cl.zoneFamilleId).familleTypeId, 'ft-base-murs');
    assert.strictEqual(st.plans.length, 0); assert.strictEqual(st.ged.find(g => g.type === 'Maquette DWFX').faces.length, 2); assert.strictEqual(Object.keys(st.niveauCotes).filter(k => st.niveauCotes[k].ifcGuid).length, 2); assert(Object.values(st.ifcImports[0].plansVec).every(v => v.unit === 'm' && v.origine === 'dwfx'));
  });
  await t('réimport sans doublon par Guid / Id Revit : ajouté, modifié, supprimé', async () => {
    const st = etat(), M1 = (await lireBuf(BUF, 'v1.dwfx')).modele; M1.fichier.hash = 'h1'; I.appliquer(st, M1, I.calculer(M1, st), null); const nb = st.tasks.length;
    const same = I.calculer(M1, st); assert.strictEqual(same.resume.ajout + same.resume.modif + same.resume.suppr, 0);
    const v2 = genere(Mi, { rot: 30, dx: 40, dy: 15, nom: 'v1', retirer: ['Cloison RDC'], ajouter: [{ nom: 'Mur ajouté', niveau: Mi.niveaux[0].nom, a: [1, 1], b: [3, 1], ep: 0.2 }], deplacer: { 'Poteau RDC': [0.5, 0] } }); const M2 = (await lireBuf(v2, 'v2.dwfx')).modele; M2.fichier.hash = 'h2';
    const c = I.calculer(M2, st); assert(c.diff.some(d => d.op === 'ajout' && /Mur ajouté/.test(d.nom))); assert(c.diff.some(d => d.op === 'suppr' && /Cloison/.test(d.nom))); assert(c.diff.some(d => d.op === 'modif' && /Poteau/.test(d.nom)));
    I.appliquer(st, M2, c, null); assert.strictEqual(st.tasks.length, nb + 1); assert.strictEqual(st.ged.filter(g => g.type === 'Maquette DWFX').length, 1); assert.strictEqual(st.ged.find(g => g.type === 'Maquette DWFX').indice, '1');
  });
  await t('IFC puis DWFX du même modèle : le DWFX complète les ouvrages de l’IFC sans doublon ni écrasement de la géométrie', async () => {
    const st = etat(); const { lireFichier: lf } = require('./ifc/_webifc.js'); const Mi2 = (await lf(J('maison_ifc4_mm.ifc'))).modele; Mi2.fichier.nom = 'm.ifc'; I.appliquer(st, Mi2, I.calculer(Mi2, st), null); const avant = st.tasks.filter(x => x.ifcGuid).length, vecAvant = JSON.stringify(st.tasks.find(x => x.ifcGuid && /Mur sud RDC/.test(x.quoi)).vec);
    const M = (await lireBuf(BUF, 'v1.dwfx')).modele; M.fichier.hash = 'h1'; const c = I.calculer(M, st); assert.strictEqual(c.diff.filter(d => d.op === 'ajout' && d.type === 'element').length, 0, 'aucun doublon'); const r = I.appliquer(st, M, c, null);
    assert.strictEqual(st.tasks.filter(x => x.ifcGuid).length, avant); assert(r.enrichis > 10); const t0 = st.tasks.find(x => x.ifcGuid && /Mur sud RDC/.test(x.quoi)); assert.strictEqual(JSON.stringify(t0.vec), vecAvant, 'géométrie de l’IFC intacte'); assert(t0.dwfx && t0.dwfx.idRevit && t0.dwfx.feuilles.length);
  });
  if (fs.existsSync(REEL)) {
    await t('VRAI DWFX (snowdon) : lecture, comptes, échelle, propriétés', async () => {
      const fd = fs.openSync(REEL, 'r'), size = fs.statSync(REEL).size; const t0 = Date.now(); const r = await D.lire(async (o, k) => { const b = Buffer.alloc(k); fs.readSync(fd, b, 0, k, o); return new Uint8Array(b); }, size, {}); const M = r.modele, ms = Date.now() - t0;
      assert.strictEqual(M.feuilles.length, 12); assert.strictEqual(M.niveaux.length, 9); assert(M.niveaux.every(x => x.echelle === 96)); assert(M.stats.elements > 1500); assert(M.stats.avecIfcGuid > 1600); assert(M.stats.parCategorie.poutre > 900 && M.stats.parCategorie.mur >= 58 && M.stats.parCategorie.poteau >= 70 && M.stats.parCategorie.dalle >= 19);
      const w = M.elements.find(e => e.cat === 'mur'); near(w.qto.Width, 0.254, 0.001); assert.strictEqual(M.projet.nom, 'Snowdon Towers 2.0'); assert(ms < 30000, 'ouverture ' + ms + ' ms'); console.log('  snowdon.dwfx : ' + (size / 1e6).toFixed(0) + ' Mo, ' + M.stats.elements + ' objets, lu en ' + ms + ' ms, mémoire ' + Math.round(process.memoryUsage().rss / 1e6) + ' Mo');
    });
    if (fs.existsSync(REEL_IFC)) await t('VRAI DWFX + VRAI IFC : recoupement par GUID et Id Revit, rotation commune des feuilles', async () => {
      const fd = fs.openSync(REEL, 'r'), size = fs.statSync(REEL).size; const M = (await D.lire(async (o, k) => { const b = Buffer.alloc(k); fs.readSync(fd, b, 0, k, o); return new Uint8Array(b); }, size, {})).modele; const Mx = (await lireFichier(REEL_IFC, { geometrie3D: 'aucune' })).modele;
      const r = D.relier(M, D.indexIfc(Mx)); assert(r.lies > 1200 && r.parGuid > 1000 && r.parTag > 100, JSON.stringify([r.lies, r.parGuid, r.parTag])); ['mur', 'poutre', 'dalle'].forEach(c => assert.strictEqual(r.parCategorie[c].accord, r.parCategorie[c].lies, c + ' : même classe'));
      const par = {}; r.paires.forEach(p => { (par[p.f] = par[p.f] || []).push(p); }); const angles = Object.keys(par).map(k => D.recaler(par[k])).filter(T => T && T.rms < 3 && !T.flip).map(T => T.angle * 180 / Math.PI); assert(angles.length >= 7, 'feuilles recalées : ' + angles.length); angles.forEach(a => near(a, 26, 0.6, 'rotation commune'));
      console.log('  recoupement : ' + r.lies + ' / ' + r.total + ' reliés (' + r.parGuid + ' GUID, ' + r.parTag + ' Id Revit), ' + r.conflits + ' désaccords ; ' + angles.length + ' feuilles recalées, rotation ' + angles[0].toFixed(1) + '°');
    });
  }
  console.log(n + ' tests, ' + bad + ' échec(s)'); process.exit(bad ? 1 : 0);
})();
