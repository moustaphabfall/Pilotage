/* Tests PlanVec (Node, sans navigateur). Variables optionnelles : PLANVEC_JEU=/chemin/jeu-tests (PDF+DXF), PLANVEC_REEL=/chemin/snowdon.pdf.
   Ces fichiers ne sont jamais dans le dépôt. Usage : node tests/planvec.test.js */
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os'), assert = require('assert');
const E = require('./planvec-eval.js'), G = require('./planvec-gen.js'), M = require('./planvec-cm.js'), O = require('./planvec-ocr-sim.js'), PV = E.PlanVec;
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
      const cm = M.agreger(M.comparerCm(g.verite.pieces, r)); assert.ok(cm.angMaxCm <= 1 && cm.coteMaxCm <= 1, 'cible 1 cm : angles ' + cm.angMaxCm + ' cm, côtés ' + cm.coteMaxCm + ' cm'); assert.ok(cm.dAmaxPct <= 0.2, 'surface ' + cm.dAmaxPct + ' %');
      assert.ok(r.pieces.every(p => p.incertitude && p.incertitude.position_cm <= 3 && p.incertitude.surface_pct != null && typeof p.aVerifier === 'boolean'), 'incertitude par pièce'); assert.ok(r.echelle.sources && r.echelle.sources.length >= 1 && r.echelle.a_verifier === false, 'sources d\'échelle');
      assert.ok(ms < 15000, 'temps ' + ms); assert.ok(r.pieces.every(p => p.origine === 'pdf-vecteur' && p.statut === 'a_valider'));
      assert.strictEqual(r.ouvertures.filter(x => x.type === 'porte').length, g.verite.portes); assert.strictEqual(r.ouvertures.filter(x => x.type === 'fenetre').length, g.verite.fenetres);
    });
  }
  await t('échelle par cotes reliées (sans cartouche)', async () => { const g = gen('quatre', { echelle: 100, cartouche: false, cotes: true, noms: false, surfaces: false }), r = await E.lire(g.bytes); assert.ok(r.recale && /cotes/.test(r.echelle.source)); assert.ok(Math.abs(r.echelle.m_par_unite / g.verite.echelleMParPt - 1) < 0.002); });
  await t('échelle par surfaces écrites (sans cartouche ni cotes)', async () => { const g = gen('quatre', { echelle: 50, cartouche: false, cotes: false }), r = await E.lire(g.bytes); assert.ok(r.recale && /surfaces/.test(r.echelle.source), r.echelle.source); assert.ok(Math.abs(r.echelle.m_par_unite / g.verite.echelleMParPt - 1) < 0.01); });
  await t('plan sans échelle : recale:false, aucune demande de saisie', async () => { const g = gen('quatre', { echelle: 50, cartouche: false, cotes: false, noms: false, surfaces: false }), r = await E.lire(g.bytes); assert.strictEqual(r.recale, false); assert.strictEqual(r.unit, 'pdf'); assert.ok(r.pieces.length === 4 && r.pieces.every(p => p.surface === null)); assert.ok(r.diagnostics.some(d => /Non recalé/.test(d.msg))); });
  await t('échelle croisée : cartouche + cotes cohérents (écart < 0,5 %)', async () => { const g = gen('quatre', { echelle: 50, cotes: true }), r = await E.lire(g.bytes); assert.ok(r.echelle.sources.length >= 2, JSON.stringify(r.echelle.sources)); assert.ok(r.echelle.sources.every(x => x.coherent) && r.echelle.a_verifier === false && r.echelle.divergence_pct < 0.1, 'divergence ' + r.echelle.divergence_pct); assert.ok(r.echelle.incertitude_pct <= 0.15); });
  await t('échelle croisée : plan imprimé en réduction (cotes 1 % hors cartouche) -> à vérifier, échelle mesurée sur les cotes', async () => {
    const g = gen('quatre', { echelle: 50, cotes: true, reduc: 0.99 }), r = await E.lire(g.bytes);
    assert.strictEqual(r.echelle.a_verifier, true); assert.ok(Math.abs(r.echelle.m_par_unite / g.verite.echelleMParPt - 1) < 0.002, 'échelle mesurée ' + (r.echelle.m_par_unite / g.verite.echelleMParPt - 1));
    assert.ok(r.diagnostics.some(d => /à vérifier/.test(d.msg)) && r.pieces.every(p => p.aVerifier && p.confiance <= 0.5));
    const cm = M.agreger(M.comparerCm(g.verite.pieces, r)); assert.ok(cm.angMaxCm <= 1.5, 'angles ' + cm.angMaxCm);
  });
  await t('fermeture des trous de mur sans arc : plage 0,55-1,15 m par défaut, réglable', async () => {
    const g = gen('quatre', { echelle: 50, arcs: false }), r = await E.lire(g.bytes); assert.strictEqual(r.pieces.length, 4, 'pièces ' + r.pieces.length);
    assert.ok(M.agreger(M.comparerCm(g.verite.pieces, r)).angMaxCm <= 1);
    const r2 = await E.lire(g.bytes, { fermeture: { min: 0.2, max: 0.4 } }); assert.ok(r2.pieces.length < 4, 'plage étroite : les portes de 0,9 m ne sont plus refermées (' + r2.pieces.length + ' pièces)');
  });
  await t('contours : encoches, ressauts et angles par intersection', () => {
    const T = PV._t, noch = [[0, 0], [100, 0], [100, 40], [91, 40], [91, 49], [100, 49], [100, 100], [0, 100]], net = T.epurerTol(T.retirerEncoches(noch, 15, 1.5), 0.01);
    assert.strictEqual(net.length, 4, 'créneau 9x9 retiré');
    const faces = [{ x1: 0, y1: 0.4, x2: 100.4, y2: 0.4 }, { x1: 100.4, y1: 0, x2: 100.4, y2: 100 }, { x1: 100, y1: 100.3, x2: 0, y2: 100.3 }, { x1: 0.2, y1: 100, x2: 0.2, y2: 0 }];
    const aj = T.ajusterContour([[1, 1], [100, 1], [100, 99], [1, 99]], faces, 3, 0); assert.ok(aj.poly.every((p, i) => Math.abs(p[0] - [0.2, 100.4, 100.4, 0.2][i]) < 1e-9 && Math.abs(p[1] - [0.4, 0.4, 100.3, 100.3][i]) < 1e-9), JSON.stringify(aj.poly)); assert.strictEqual(aj.partSnap, 1);
    const obl = T.ajusterContour([[0, 0], [100, 0], [100, 100], [0, 100]], [{ x1: 0, y1: 0, x2: 100, y2: 0 }], 3, 0); assert.ok(obl.partSnap > 0 && obl.partSnap < 0.5, 'les côtés sans trait source ne sont pas déplacés');
  });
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
        const c = E.comparer(g.verite.pieces, r, 'global'); assert.ok(moy(c) > seuil, 'IoU ' + moy(c)); assert.ok(r.pieces.every(p => p.origine === 'pdf-raster' && p.confiance <= 0.6 && p.statut === 'a_valider')); assert.ok(ms < 15000, 'temps ' + ms);
        const cm = M.agreger(M.comparerCm(g.verite.pieces, r)); assert.ok(cm.angMaxCm <= (dpi >= 200 ? 2 : 3.5) && cm.coteMaxCm <= (dpi >= 200 ? 2 : 3.5), 'cm : angles ' + cm.angMaxCm + ' côtés ' + cm.coteMaxCm); assert.ok(r.pieces.every(p => p.incertitude && p.incertitude.position_cm > 0 && p.incertitude.surface_cm2 > 0), 'incertitude'); assert.strictEqual(r.mesures.affinageSousPixel, true);
      });
    }
    await t('scan : distorsion d\'échelle corrigée par les cotes lues (OCR simulé), incohérence signalée', async () => {
      const g = gen('quatre', { echelle: 50, cotes: true, cartouche: false, noms: false, surfaces: false }), src = path.join(tmp, 'e.pdf'), dst = path.join(tmp, 'f.pdf'); fs.writeFileSync(src, g.bytes);
      cp.execFileSync('python3', [path.join(__dirname, 'planvec-scan.py'), src, dst, '200', '0', '1', '1.006', '0.9965']);
      const oct = new Uint8Array(fs.readFileSync(dst)), sans = await E.lire(oct, { echelleN: 50, ocr: false }), avec = await E.lire(oct, { echelleN: 50, ocr: await O.creerOcrSimule(g.bytes, 200, 1.006, 0.9965), calibrageCotes: true });
      const a = M.agreger(M.comparerCm(g.verite.pieces, sans)), b = M.agreger(M.comparerCm(g.verite.pieces, avec));
      assert.ok(b.angMaxCm <= 1.5 && a.angMaxCm > 2, 'sans ' + a.angMaxCm + ' cm, avec ' + b.angMaxCm + ' cm'); assert.ok(Math.abs(avec.echelle.facteur_axes.x - 1 / 1.006) < 0.0015 && Math.abs(avec.echelle.facteur_axes.y - 1 / 0.9965) < 0.0015, JSON.stringify(avec.echelle.facteur_axes));
      assert.strictEqual(avec.echelle.a_verifier, true, 'écart > 0,5 % : à vérifier'); assert.ok(avec.echelle.sources.length >= 2 && avec.pieces.every(p => p.confiance <= 0.5 && p.aVerifier));
    });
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
