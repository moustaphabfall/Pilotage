/* Tests PlanVec (Node, sans navigateur). Variables optionnelles : PLANVEC_JEU=/chemin/jeu-tests (PDF+DXF), PLANVEC_REEL=/chemin/snowdon.pdf.
   Ces fichiers ne sont jamais dans le dépôt. Usage : node tests/planvec.test.js */
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os'), assert = require('assert');
const E = require('./planvec-eval.js'), G = require('./planvec-gen.js'), PV = E.PlanVec;
let n = 0, ko = 0; const t = async (nom, f) => { try { await f(); n++; console.log('ok  ' + nom); } catch (e) { ko++; console.log('KO  ' + nom + ' : ' + (e && e.message)); } };
const gen = (sc, o) => G.creerPdf(G.SCENES[sc], o);
const moy = (c) => c.reduce((a, x) => a + x.iou, 0) / c.length;
(async () => {
  await t('unités impériales et échelles écrites', () => {
    assert.strictEqual(PV._t.echelleCartouche([{ str: 'Echelle 1/50' }])[0].n, 50);
    assert.strictEqual(PV._t.echelleCartouche([{ str: 'Feuille 1/5 | Echelle graphique indicative' }]).length, 0, 'feuille 1/5 ne doit pas être une échelle');
    assert.strictEqual(Math.round(PV._t.echelleCartouche([{ str: '1/8" = 1\'-0"' }])[0].n), 96);
    assert.strictEqual(Math.round(PV._t.echelleCartouche([{ str: '1 1/2" = 1\'-0"' }])[0].n), 8);
    assert.ok(Math.abs(PV._t.nombreCote('19\'-8 1/2"').v - 6.0 * 1.0 - 0.0) < 0.1 && Math.abs(PV._t.nombreCote('19\'-8 1/2"').v - 6.014) < 0.01);
    assert.strictEqual(PV._t.nombreCote('19,55 m²'), null);
    assert.strictEqual(PV._t.formatFeuille(1190.55, 841.89), 'A3');
  });
  for (const [sc, o, nbP] of [['une', { echelle: 50 }, 1], ['quatre', { echelle: 50 }, 4], ['quatre', { echelle: 100, style: 'poche', format: 'a4' }, 4], ['quatre', { echelle: 50, style: 'hachure', cotes: true }, 4], ['quatre', { echelle: 50, style: 'trait' }, 4], ['six', { echelle: 50 }, 7], ['six', { echelle: 100, style: 'hachure', format: 'a3' }, 7]]) {
    await t('vecteur ' + sc + ' ' + JSON.stringify(o), async () => {
      const g = gen(sc, o), s = Date.now(), r = await E.lire(g.bytes), ms = Date.now() - s;
      assert.ok(r.vectoriel && r.origine === 'pdf-vecteur' && r.recale, 'recalé'); assert.strictEqual(r.pieces.length, nbP);
      assert.ok(Math.abs(r.echelle.m_par_unite / g.verite.echelleMParPt - 1) < 0.002, 'échelle');
      const c = E.comparer(g.verite.pieces, r, false); assert.ok(moy(c) > 0.985, 'IoU ' + moy(c)); assert.ok(c.every(x => Math.abs(x.erreurSurface) < 0.02), 'surface');
      assert.ok(ms < 15000, 'temps ' + ms); assert.ok(r.pieces.every(p => p.origine === 'pdf-vecteur' && p.statut === 'a_valider'));
      assert.strictEqual(r.ouvertures.filter(x => x.type === 'porte').length, g.verite.portes); assert.strictEqual(r.ouvertures.filter(x => x.type === 'fenetre').length, g.verite.fenetres);
    });
  }
  await t('échelle par cotes reliées (sans cartouche)', async () => { const g = gen('quatre', { echelle: 100, cartouche: false, cotes: true, noms: false, surfaces: false }), r = await E.lire(g.bytes); assert.ok(r.recale && /cotes/.test(r.echelle.source)); assert.ok(Math.abs(r.echelle.m_par_unite / g.verite.echelleMParPt - 1) < 0.002); });
  await t('échelle par surfaces écrites (sans cartouche ni cotes)', async () => { const g = gen('quatre', { echelle: 50, cartouche: false, cotes: false }), r = await E.lire(g.bytes); assert.ok(r.recale && /surfaces/.test(r.echelle.source), r.echelle.source); assert.ok(Math.abs(r.echelle.m_par_unite / g.verite.echelleMParPt - 1) < 0.01); });
  await t('plan sans échelle : recale:false, aucune demande de saisie', async () => { const g = gen('quatre', { echelle: 50, cartouche: false, cotes: false, noms: false, surfaces: false }), r = await E.lire(g.bytes); assert.strictEqual(r.recale, false); assert.strictEqual(r.unit, 'pdf'); assert.ok(r.pieces.length === 4 && r.pieces.every(p => p.surface === null)); assert.ok(r.diagnostics.some(d => /Non recalé/.test(d.msg))); });
  await t('plan sans trait ni image : vectoriel:false et message', async () => { const { jsPDF } = require('../lib/jspdf.umd.min.js').jsPDF ? require('../lib/jspdf.umd.min.js') : { jsPDF: globalThis.jspdf.jsPDF }; const d = new jsPDF({ unit: 'pt', format: 'a4' }); d.text('page de texte', 50, 50); const r = await E.lire(new Uint8Array(d.output('arraybuffer'))); assert.strictEqual(r.vectoriel, false); assert.ok(r.diagnostics.some(x => /sans tracé/.test(x.msg))); assert.strictEqual(r.pieces.length, 0); });
  await t('recalage des niveaux par la grille (décalage connu)', () => {
    const ax = (dx, dy) => [1, 2, 3, 4].map((k, i) => ({ nom: String(k), orient: 'v', coord: 100 * k + dx })).concat(['A', 'B', 'C'].map((k, i) => ({ nom: k, orient: 'h', coord: 90 * i + dy })));
    const r = PV.recalerNiveaux([{ nom: 'n0', axes: ax(0, 0), mpp: 0.03 }, { nom: 'n1', axes: ax(40, -25), mpp: 0.03 }]);
    assert.ok(r[1].recale && Math.abs(r[1].dx + 1.2) < 1e-9 && Math.abs(r[1].dy - 0.75) < 1e-9, JSON.stringify(r[1]));
  });
  if (process.env.PLANVEC_RASTER !== '0') {
    try { cp.execFileSync('python3', ['-c', 'import PIL, numpy']); } catch (e) { console.log('(scans : PIL/numpy absents, tests raster ignorés)'); process.env.PLANVEC_RASTER = '0'; }
  }
  if (process.env.PLANVEC_RASTER !== '0') {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pvt-'));
    for (const [sc, o, dpi, rot, br, seuil] of [['quatre', { echelle: 50 }, 150, 0, 0, 0.98], ['quatre', { echelle: 50 }, 200, 1.2, 1, 0.97], ['quatre', { echelle: 100, style: 'poche' }, 300, -2, 2, 0.97], ['six', { echelle: 50, style: 'hachure' }, 200, 0.8, 1, 0.95]]) {
      await t('scan ' + sc + ' ' + o.style + ' ' + dpi + 'dpi rot ' + rot + ' bruit ' + br, async () => {
        const g = gen(sc, Object.assign({ cartouche: false, noms: false, surfaces: false }, o)), src = path.join(tmp, 'a.pdf'), dst = path.join(tmp, 'b.pdf'); fs.writeFileSync(src, g.bytes);
        cp.execFileSync('python3', [path.join(__dirname, 'planvec-scan.py'), src, dst, String(dpi), String(rot), String(br)]);
        const s = Date.now(), r = await E.lire(new Uint8Array(fs.readFileSync(dst)), { echelleN: o.echelle }), ms = Date.now() - s;
        assert.strictEqual(r.origine, 'pdf-raster'); assert.ok(r.recale); assert.strictEqual(r.pieces.length, g.verite.pieces.length, 'nombre de pièces');
        const c = E.comparer(g.verite.pieces, r, 'global'); assert.ok(moy(c) > seuil, 'IoU ' + moy(c)); assert.ok(r.pieces.every(p => p.origine === 'pdf-raster' && p.confiance <= 0.7 && p.statut === 'a_valider')); assert.ok(ms < 15000, 'temps ' + ms);
      });
    }
    await t('scan sans échelle lisible : recale:false', async () => { const g = gen('quatre', { cartouche: false, noms: false, surfaces: false, echelle: 50 }), src = path.join(tmp, 'c.pdf'), dst = path.join(tmp, 'd.pdf'); fs.writeFileSync(src, g.bytes); cp.execFileSync('python3', [path.join(__dirname, 'planvec-scan.py'), src, dst, '150', '0.5', '1']); const r = await E.lire(new Uint8Array(fs.readFileSync(dst)), {}); assert.strictEqual(r.origine, 'pdf-raster'); assert.strictEqual(r.recale, false); assert.ok(r.pieces.length >= 3); });
  }
  if (process.env.PLANVEC_JEU) {
    const dir = process.env.PLANVEC_JEU, lireDxf = require('child_process');
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.pdf')).sort()) await t('jeu propriétaire ' + f, async () => { const r = await E.lire(new Uint8Array(fs.readFileSync(path.join(dir, f)))); assert.ok(r.recale && r.pieces.length >= 6, 'pièces ' + r.pieces.length); assert.ok(/cotes globales/.test(r.echelle.source)); });
  }
  if (process.env.PLANVEC_REEL) {
    await t('Snowdon : 12 feuilles, échelle impériale, grille, recalage', async () => {
      const s = Date.now(), r = await PV.analyserDocument(new Uint8Array(fs.readFileSync(process.env.PLANVEC_REEL)), { pdfjs: E.pdfjs }), ms = Date.now() - s;
      assert.strictEqual(r.pages.length, 12); const niv = r.pages.filter(p => p.page >= 3 && p.page <= 11);
      assert.ok(niv.every(p => p.echelle && Math.abs(p.echelle.m_par_unite - 96 * 25.4 / 72 / 1000) < 1e-6), 'échelle 1/96'); assert.ok(niv.every(p => p.grille.length >= 13));
      assert.ok(r.recalage.filter(x => x.nom !== 'p12').every(x => x.recale), 'recalage'); assert.ok(ms < 60000);
    });
  }
  console.log(ko ? ko + ' échec(s) sur ' + (n + ko) : 'tous verts (' + n + ')'); process.exit(ko ? 1 : 0);
})();
