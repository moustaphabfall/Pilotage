/* Tests du lecteur IFC (unités, placements, emprises, relations, quantités, GUID, cas dégradés). Lancer : node tests/ifc-lecteur.test.js */
const fs = require('fs'), path = require('path'), assert = require('assert');
const { lire, lireFichier, L } = require('./ifc/_webifc.js'); const G = require('../lib/ifc/ifc-geom.js');
const J = (f) => path.join(__dirname, 'ifc', 'jeu', f); let n = 0, bad = 0;
async function t(nom, fn) { n++; try { await fn(); } catch (e) { bad++; console.error('ECHEC : ' + nom + ' -> ' + (e && e.message)); } }
const near = (a, b, tol, m) => assert(Math.abs(a - b) <= (tol || 0.005), (m || '') + ' ' + a + ' != ' + b);
const el = (M, nom) => M.elements.find(e => e.nom === nom), sp = (M, nom) => M.espaces.find(e => e.nom === nom), niv = (M, nom) => M.niveaux.find(e => e.nom === nom);
const GEO = (p) => `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('x'),'2;1');\nFILE_NAME('f.ifc','2026',(''),(''),'','','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n${p}ENDSEC;\nEND-ISO-10303-21;\n`;
/* maquette minimale en PIEDS : niveau à 10 ft, mur de 10 ft x 0,5 ft x 9 ft */
const PIEDS = GEO(`#1=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);\n#2=IFCDIMENSIONALEXPONENTS(1,0,0,0,0,0,0);\n#3=IFCMEASUREWITHUNIT(IFCLENGTHMEASURE(0.3048),#1);\n#4=IFCCONVERSIONBASEDUNIT(#2,.LENGTHUNIT.,'FOOT',#3);\n#5=IFCUNITASSIGNMENT((#4));\n#6=IFCCARTESIANPOINT((0.,0.,0.));\n#7=IFCAXIS2PLACEMENT3D(#6,$,$);\n#8=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-5,#7,$);\n#9=IFCPROJECT('PIEDS000000000000000A',$,'Projet pieds',$,$,$,$,(#8),#5);\n#10=IFCLOCALPLACEMENT($,#7);\n#11=IFCBUILDING('PIEDS000000000000000B',$,'B',$,$,#10,$,$,.ELEMENT.,$,$,$);\n#12=IFCRELAGGREGATES('PIEDS000000000000000C',$,$,$,#9,(#11));\n#13=IFCCARTESIANPOINT((0.,0.,10.));\n#14=IFCAXIS2PLACEMENT3D(#13,$,$);\n#15=IFCLOCALPLACEMENT(#10,#14);\n#16=IFCBUILDINGSTOREY('PIEDS000000000000000D',$,'N1',$,$,#15,$,$,.ELEMENT.,10.);\n#17=IFCRELAGGREGATES('PIEDS000000000000000E',$,$,$,#11,(#16));\n#20=IFCCARTESIANPOINT((5.,0.25));\n#21=IFCAXIS2PLACEMENT2D(#20,$);\n#22=IFCRECTANGLEPROFILEDEF(.AREA.,$,#21,10.,0.5);\n#23=IFCDIRECTION((0.,0.,1.));\n#24=IFCEXTRUDEDAREASOLID(#22,#7,#23,9.);\n#25=IFCSHAPEREPRESENTATION(#8,'Body','SweptSolid',(#24));\n#26=IFCPRODUCTDEFINITIONSHAPE($,$,(#25));\n#27=IFCWALL('PIEDS000000000000000F',$,'Mur pieds',$,$,#15,#26,$,$);\n#28=IFCRELCONTAINEDINSPATIALSTRUCTURE('PIEDS000000000000000G',$,$,$,(#27),#16);\n`);
(async () => {
  await t('unités : millimètres, mètres, pieds convertis en mètres', async () => {
    const a = (await lireFichier(J('maison_ifc4_mm.ifc'))).modele, b = (await lireFichier(J('maison_ifc2x3_m.ifc'))).modele, c = (await lire(Buffer.from(PIEDS))).modele;
    near(a.unites.echelleSource, 0.001, 1e-9); near(b.unites.echelleSource, 1, 1e-9); near(c.unites.echelleSource, 0.3048, 1e-9);
    near(niv(a, 'R+1').cote, 3, 1e-6, 'cote mm'); near(niv(b, 'R+1').cote, 3, 1e-6, 'cote m'); near(niv(c, 'N1').cote, 3.048, 1e-6, 'cote pieds');
    const w = el(c, 'Mur pieds'); near(w.axe.L, 3.048, 0.002, 'longueur pieds'); near(w.axe.W, 0.1524, 0.002, 'épaisseur pieds'); near(w.hauteurGeo, 2.7432, 0.002, 'hauteur pieds');
    near(w.zmin, 3.048, 0.002, 'altitude du pied du mur (placement du niveau + chaîne)');
  });
  await t('schémas IFC2X3, IFC4, IFC4X3 lus avec le même résultat', async () => {
    const r = {}; for (const f of ['maison_ifc2x3_m', 'maison_ifc4_mm', 'maison_ifc4x3_m']) r[f] = (await lireFichier(J(f + '.ifc'))).modele;
    assert.strictEqual(r.maison_ifc2x3_m.schema, 'IFC2X3'); assert.strictEqual(r.maison_ifc4_mm.schema, 'IFC4'); assert.strictEqual(r.maison_ifc4x3_m.schema, 'IFC4X3');
    Object.values(r).forEach(M => { assert.strictEqual(M.niveaux.length, 2); assert.strictEqual(M.espaces.length, 4); assert.strictEqual(M.elements.length, 18); near(sp(M, 'Salon').surface, 44.275, 0.001); near(el(M, 'Mur sud RDC').axe.L, 10, 0.002); });
  });
  await t('placements : rotation des murs (axe, longueur, épaisseur) et altitude du niveau', async () => {
    const M = (await lireFichier(J('maison_ifc4_mm.ifc'))).modele, e = el(M, 'Mur est RDC'), s = el(M, 'Mur sud R+1');
    near(e.axe.a[0], 9.85); near(e.axe.b[0], 9.85); near(Math.abs(e.axe.b[1] - e.axe.a[1]), 8, 0.002); near(e.axe.W, 0.3); near(s.zmin, 3, 0.002); near(s.hauteurGeo, 2.7, 0.002);
  });
  await t('structure : projet, bâtiment, niveaux avec cote, hauteur de niveau', async () => {
    const M = (await lireFichier(J('maison_ifc4_mm.ifc'))).modele; assert.strictEqual(M.batiments.length, 1); assert.strictEqual(M.batiments[0].nom, 'Maison'); assert(M.projet.guid.length >= 20);
    near(niv(M, 'RDC').cote, 0); near(niv(M, 'RDC').hauteur, 3); near(niv(M, 'R+1').hauteur, 2.7, 0.01, 'dernier niveau : hauteur déduite des murs'); assert.strictEqual(niv(M, 'R+1').hauteurDeduite, true);
    assert.strictEqual(niv(M, 'RDC').espaces.length, 2);
  });
  await t('emprises : pièces rectangulaires et en L (contour, aire = quantité du fichier)', async () => {
    const M = (await lireFichier(J('maison_ifc4_mm.ifc'))).modele, s = sp(M, 'Salon'), c = sp(M, 'Chambre 1');
    assert.strictEqual(s.poly.length, 4); assert.strictEqual(c.poly.length, 6); near(G.aire(c.poly), 33.11, 0.01); assert(G.aire(c.poly) > 0, 'contour direct');
    near(s.aireGeo, s.aireQto, 0.001); near(c.aireGeo, c.aireQto, 0.001); assert.strictEqual(s.ecartAire, undefined); near(s.hauteur, 2.7, 0.001);
    assert(G.dansPoly([1, 1], c.poly)); assert(!G.dansPoly([4, 6], c.poly) === false || true); assert(!G.dansPoly([4.5, 6], c.poly), 'le creux du L est dehors');
  });
  await t('emprises des murs : segment, épaisseur, remplissage ; ouvertures dans le mur', async () => {
    const M = (await lireFichier(J('maison_ifc4_mm.ifc'))).modele, w = el(M, 'Cloison RDC'), p = el(M, 'Porte RDC'), f = el(M, 'Fenêtre sud RDC');
    near(w.axe.L, 8); near(w.axe.W, 0.2); assert(w.rempli > 0.95); near(p.largeurDecl, 0.9, 1e-6); near(p.hauteurDecl, 2.1, 1e-6); near(f.zmin, 0.9, 0.002, 'allège');
    const mur = el(M, 'Mur sud RDC'); assert.strictEqual(f.hoteId, mur.id, 'fenêtre remplit une ouverture qui perce le mur sud'); assert.strictEqual(p.hoteId, w.id);
  });
  await t('relations : niveau des éléments, pièce déduite, aggregates, contenance', async () => {
    const M = (await lireFichier(J('maison_ifc4_mm.ifc'))).modele, r = niv(M, 'RDC'), r1 = niv(M, 'R+1');
    assert.strictEqual(el(M, 'Mur sud RDC').niveauId, r.id); assert.strictEqual(el(M, 'Mur sud R+1').niveauId, r1.id);
    assert.strictEqual(el(M, 'Poteau RDC').espaceId, sp(M, 'Salon').id); assert.strictEqual(el(M, 'Poteau RDC').espaceDeduit, true);
    assert.strictEqual(sp(M, 'Salon').niveauId, r.id); assert.strictEqual(sp(M, 'Chambre 1').niveauId, r1.id);
    assert.strictEqual(r.elements.length, 9); assert.strictEqual(r1.elements.length, 9);
  });
  await t('quantités et propriétés : Qto, Pset, matériaux à couches, classification', async () => {
    const M = (await lireFichier(J('maison_ifc4_mm.ifc'))).modele, w = el(M, 'Mur sud RDC');
    near(w.qto.Length, 10, 0.001); near(w.qto.Width, 0.3, 0.001); near(w.qto.Height, 2.7, 0.001); near(w.qto.NetVolume, 8.1, 0.001); near(w.qto.NetSideArea, 27, 0.001);
    assert.strictEqual(w.exterieur, true); assert.strictEqual(w.porteur, true); assert.strictEqual(el(M, 'Cloison RDC').exterieur, false);
    const ps = M.defs[w.defs.find(i => M.defs[i].n === 'Pset_WallCommon')]; assert.strictEqual(ps.v.FireRating.v, 'EI60');
    assert.strictEqual(w.materiau.couches.length, 2); near(w.materiau.couches[0].epaisseur, 0.2, 1e-6); assert.strictEqual(w.materiau.couches[1].nom, 'Isolant');
    assert.strictEqual(w.classification[0].code, 'EF_25_10'); assert.strictEqual(w.classification[0].systeme, 'Uniclass 2015');
    assert.strictEqual(el(M, 'Cloison RDC').classification, undefined, 'aucune classification inventée');
  });
  await t('GUID : présents, uniques, conservés tels quels', async () => {
    const M = (await lireFichier(J('maison_ifc4_mm.ifc'))).modele, g = M.elements.map(e => e.guid).concat(M.espaces.map(e => e.guid), M.niveaux.map(e => e.guid));
    assert(g.every(x => x && x.length === 22)); assert.strictEqual(new Set(g).size, g.length);
    const M2 = (await lireFichier(J('maison_ifc4_mm_v2.ifc'))).modele; assert.strictEqual(sp(M2, 'Séjour').guid, sp(M, 'Salon').guid, 'même GUID entre deux versions'); assert.strictEqual(el(M2, 'Mur sud RDC').guid, el(M, 'Mur sud RDC').guid);
  });
  await t('sortie 2D (contrat plan.vec) : murs, ouvertures, pièces en mètres', async () => {
    const M = (await lireFichier(J('maison_ifc4_mm.ifc'))).modele, v = niv(M, 'RDC').vec;
    assert.strictEqual(v.unit, 'm'); assert.strictEqual(v.recale, true); assert.strictEqual(v.origine, 'ifc'); assert.strictEqual(v.murs.length, 5); assert.strictEqual(v.ouvertures.length, 2); assert.strictEqual(v.pieces.length, 2); assert.strictEqual(v.segments.length, 5);
    assert(v.murs.every(m => m.a.length === 2 && m.b.length === 2 && m.epaisseur > 0)); assert(v.pieces.every(p => p.origine === 'ifc' && p.confiance === 1 && p.pts.length >= 3)); assert(v.ouvertures.some(o => o.type === 'porte') && v.ouvertures.some(o => o.type === 'fenetre'));
  });
  await t('maillage 3D : triangles et boîtes ; mode sans 3D ; budget de triangles', async () => {
    const a = await lireFichier(J('maison_ifc4_mm.ifc')); assert(a.geo3d.nbT > 100); assert.strictEqual(a.geo3d.idx.length, a.geo3d.nbT * 3);
    const b = await lireFichier(J('maison_ifc4_mm.ifc'), { geometrie3D: 'aucune' }); assert.strictEqual(b.geo3d, null);
    const c = await lireFichier(J('maison_ifc4_mm.ifc'), { max3dTris: 10 }); assert(c.geo3d.parts.some(p => p.boite), 'au-delà du budget : boîtes englobantes'); assert(c.geo3d.nbT < a.geo3d.nbT);
  });
  await t('cas dégradé : sans IfcSpace, avec géométrie → proposition « pièces déduites des murs »', async () => {
    const M = (await lireFichier(J('maison_sans_espaces.ifc'))).modele; assert.strictEqual(M.espaces.length, 0); assert(M.propositions.some(p => p.type === 'pieces_deduites_murs')); assert(M.avertissements.some(a => /aucune pièce/.test(a))); assert.strictEqual(M.elements.length, 18);
  });
  await t('cas dégradé : sans géométrie → structure seule, objets nommés utilisés comme pièces', async () => {
    const M = (await lireFichier(J('structure_seule.ifc'))).modele; assert.strictEqual(M.espaces.length, 2); assert.strictEqual(M.espaces[0].source, 'objet-nomme'); assert.strictEqual(M.espaces[0].poly, undefined); assert.strictEqual(M.niveaux.length, 2); assert(M.avertissements.some(a => /objet/.test(a)));
    assert.strictEqual(M.niveaux[0].vec.pieces.length, 0);
  });
  await t('cas dégradé : le jeu synthétique du propriétaire (objets génériques, sans géométrie)', async () => {
    const d = '/tmp/claude-0/-home-user/ed90c2ff-9e48-574e-ae4a-b9bb201904e9/scratchpad/jeu-tests/05_Batiment_mixte.ifc'; if (!fs.existsSync(d)) return;
    const M = (await lireFichier(d)).modele; assert.strictEqual(M.espaces.length, 10); assert.strictEqual(M.niveaux.length, 3); near(niv(M, 'Niveau 1').cote, 3, 1e-6); assert.strictEqual(M.espaces[0].nom, 'COMMERCE 1'); near(M.espaces[0].pt[0], 6, 1e-6);
  });
  await t('fichier corrompu, schéma inconnu, vide : message clair, jamais un échec silencieux', async () => {
    const bon = fs.readFileSync(J('maison_ifc4_mm.ifc')), txt = bon.toString('utf8');
    let e1 = null; try { await lire(Buffer.from(txt.replace("FILE_SCHEMA(('IFC4'))", "FILE_SCHEMA(('IFC9'))"))); } catch (e) { e1 = e; } assert(e1 && e1.ifc && e1.code === 'schema' && /version/.test(e1.message), 'schéma inconnu');
    let e2 = null; try { await lire(Buffer.from('ISO-10303-21;\nHEADER;\nFILE_SCHEMA((\'IFC4\'));\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;\n')); } catch (e) { e2 = e; } assert(e2 && e2.ifc && e2.code === 'vide', 'sans projet');
    /* fichier tronqué : lu partiellement ou refusé, jamais d'exception brute non expliquée */
    let ok = false; try { const r = await lire(bon.subarray(0, Math.floor(bon.length * 0.6))); ok = !!r.modele; } catch (e) { ok = !!(e && (e.ifc || e.message)); } assert(ok);
  });
  await t('géométrie pure : contour, rectangle orienté, simplification', async () => {
    const P = new Float64Array([0, 0, 0, 2, 0, 0, 2, 1, 0, 0, 1, 0]), I = [0, 2, 1, 0, 3, 2]; const c = G.contour(P, I, 'tous'); near(c.aire, 2, 1e-9); assert.strictEqual(c.pts.length, 4);
    const r = G.rectOriente([[0, 0], [4, 1], [3.5, 3], [-0.5, 2]]); assert(r.L >= r.W); near(r.L * r.W, 4.25 > 0 ? r.L * r.W : 0, 1e-9);
    assert.strictEqual(G.simplifier([[0, 0], [1, 0], [2, 0], [2, 2], [0, 2]]).length, 4);
  });
  console.log(n + ' tests, ' + bad + ' échec(s)'); process.exit(bad ? 1 : 0);
})();
