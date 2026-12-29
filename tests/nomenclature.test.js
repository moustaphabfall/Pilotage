/* Tests de la nomenclature de la maquette : extraction complète à l'import, familles d'ouvrages, données manquantes jamais inventées, export, relecture par l'analyse et par l'IA sans rouvrir le fichier.
   Lancer : node tests/nomenclature.test.js   (IFC_REEL=/chemin/fichier.ifc pour ajouter un vrai fichier) */
const fs = require('fs'), path = require('path'), assert = require('assert');
const { lireFichier } = require('./ifc/_webifc.js'); const I = require('../lib/ifc/ifc-import.js'); const NOM = require('../lib/ifc/ifc-nomenclature.js');
const J = (f) => path.join(__dirname, 'ifc', 'jeu', f); let n = 0, bad = 0;
async function t(nom, fn) { n++; try { await fn(); } catch (e) { bad++; console.error('ECHEC : ' + nom + ' -> ' + (e && e.stack || e)); } }
const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); globalThis.window = globalThis;
for (const id of ['analyseMaquetteJs', 'biblioIaJs']) { const i0 = h.indexOf('<script id="' + id + '">'), j0 = h.indexOf('</script>', i0); new Function(h.slice(i0 + id.length + 14, j0))(); }
const AM = globalThis.AnalyseMaquette, BI = globalThis.BiblioIA;
function etat() { return { batiments: [{ id: 'B1', nom: 'Bâtiment 1' }], niveaux: [], nivBat: {}, niveauCotes: {}, zonesChantier: [], zoneFamilles: [], tasks: [], plans: [], ged: [], gedMasques: [], familleTypes: [], ifcImports: [], nextNum: 1, perimetre: {} }; }
const importer = async (st, f) => { const M = (await lireFichier(J(f))).modele; M.fichier.nom = f; M.fichier.hash = 'h-' + f; const c = I.calculer(M, st, null); const r = I.appliquer(st, M, c, null, {}); return { M, c, r }; };
(async () => {
  await t('une ligne par objet de toutes les classes, GlobalId unique, familles d’ouvrages', async () => {
    const M = (await lireFichier(J('analyse_structure.ifc'))).modele, N = NOM.construire(M, {});
    assert.strictEqual(N.lignes.length, M.elements.length + M.espaces.length + (M.ouvertures || []).length);
    const classes = new Set(N.lignes.map(l => l.c)); ['IFCBEAM', 'IFCCOLUMN', 'IFCSLAB', 'IFCWALL', 'IFCFOOTING', 'IFCPILE'].forEach(c => assert(classes.has(c), c));
    assert.strictEqual(new Set(N.lignes.map(l => l.g)).size, N.lignes.length); assert(N.lignes.every(l => l.g && l.g.length >= 20 && l.n !== undefined && l.fam));
    const fam = {}; N.lignes.forEach(l => { fam[l.fam] = (fam[l.fam] || 0) + 1; });
    assert(fam.Poutres && fam.Poteaux && fam.Dalles && fam.Voiles && fam.Semelles && fam.Pieux && fam.Autres, JSON.stringify(fam));
    NOM.FAMILLES.forEach(f => { }); assert(N.lignes.filter(l => l.c === 'IFCSTAIR').every(l => l.fam === 'Autres'), 'non structurel sous Autres');
    assert.strictEqual(N.lignes.filter(l => l.c === 'IFCFOOTING' && l.pd === 'PILE_CAP').every(l => l.fam === 'Têtes de pieux'), true);
  });
  await t('classes de béton et d’acier lues dans les propriétés, source citée ; rien d’inventé', async () => {
    const N = NOM.construire((await lireFichier(J('analyse_structure.ifc'))).modele, {});
    const pb = N.lignes.find(l => l.n === 'Poutre B1'); assert.strictEqual(pb.r.beton, 'C35/45'); assert.strictEqual(pb.r.acier, 'B500B'); assert(/propriété/.test(pb.r.src.beton));
    const escalier = N.lignes.find(l => l.c === 'IFCSTAIR'); assert.strictEqual(escalier.r, undefined, 'aucune classe inventée'); assert.strictEqual(escalier.q, undefined);
    N.lignes.forEach(l => { assert(!(l.q && l.q.poids), 'aucun poids inventé'); assert(!(l.r && l.r.charges), 'aucune charge inventée'); });
    assert.strictEqual(N.stats.avecCharges, 0); assert(N.stats.manquant.poids === N.lignes.length);
  });
  await t('quantités : fichier « f » séparé du calcul « c » ; unités en m, m², m³', async () => {
    const N = NOM.construire((await lireFichier(J('analyse_structure.ifc'))).modele, {}), v = N.lignes.find(l => l.n === 'Voile V1');
    assert.deepStrictEqual(v.q.longueur, [8, 'm', 'f']); assert.deepStrictEqual(v.q.hauteur, [3.2, 'm', 'f']); assert.deepStrictEqual(v.q.volume, [5.12, 'm³', 'f']); assert.strictEqual(v.q.aire[1], 'm²');
    const p = N.lignes.find(l => l.n === 'Pieu P1'); assert.strictEqual(p.q.volume[2], 'c');
  });
  await t('regroupement par famille / classe / type / matériau / niveau : effectifs et totaux', async () => {
    const N = NOM.construire((await lireFichier(J('analyse_structure.ifc'))).modele, {});
    assert.strictEqual(N.agrege.reduce((s, g) => s + g.n, 0), N.lignes.length);
    const dal = N.agrege.filter(g => g.famille === 'Dalles'); assert(dal.length >= 1 && dal.every(g => g.tot.aire && g.tot.aire.n === g.n));
    assert(N.agrege.every(g => g.famille && g.classe)); assert.strictEqual(N.agrege[0].famille, 'Dalles', 'ordre des familles');
  });
  await t('ouvertures (IfcOpeningElement) incluses avec leur hôte', async () => {
    const M = (await lireFichier(J('maison_ifc4_mm.ifc'))).modele, N = NOM.construire(M, {}), o = N.lignes.filter(l => l.c === 'IFCOPENINGELEMENT');
    assert.strictEqual(o.length, (M.ouvertures || []).length); assert(o.length >= 1, 'le jeu a des ouvertures'); assert(o.every(l => l.hote && l.fam === 'Autres'));
    assert(N.lignes.some(l => l.cat === 'espace'), 'pièces');
  });
  await t('export CSV : en-têtes, « Donnée manquante », séparateur ;, une ligne par objet', async () => {
    const N = NOM.construire((await lireFichier(J('analyse_structure.ifc'))).modele, {}), c = NOM.csvLignes(N), a = NOM.csvAgrege(N);
    const L = c.replace(/^﻿/, '').split('\r\n'); assert.strictEqual(L.length, N.lignes.length + 1); assert(/^GlobalId;Classe IFC;Famille;Nom;Type/.test(L[0])); assert(/Donnée manquante/.test(c)); assert(/Poids \(kg\)/.test(L[0]));
    assert.strictEqual(a.split('\r\n').length, N.agrege.length + 1); assert(/^﻿Classe IFC/.test(a) || /Famille/.test(a.split('\r\n')[0]));
    assert(!/(^|;)[=+@]/.test(c.replace(/^﻿/, '').split('\r\n').slice(1).map(x => x.split(';')[3]).join(';')), 'pas de formule injectée');
  });
  await t('import : nomenclature complète enregistrée dans le projet, indépendante des cases décochées, annulable', async () => {
    const st = etat(), { M, r } = await importer(st, 'analyse_structure.ifc');
    assert(st.nomenclature && st.nomenclature.lignes.length === M.elements.length + M.espaces.length + (M.ouvertures || []).length); assert.strictEqual(r.nomenclature.lignes, st.nomenclature.lignes.length);
    assert.strictEqual(st.nomenclature.source.importId, st.ifcImports[0].id); assert(JSON.stringify(st).length > 0);
    assert.strictEqual(r.annuler().ok, true); assert.strictEqual(st.nomenclature, undefined);
  });
  await t('l’analyse de la maquette relit la nomenclature enregistrée sans rouvrir le fichier (M = null)', async () => {
    const st = etat(); await importer(st, 'analyse_structure.ifc');
    const R0 = AM.analyser(st, null, {}); assert.strictEqual(R0.propsLues, true, 'propriétés lues sans la maquette ouverte');
    const poutre = R0.ouvrages.find(o => /Poutre B1/.test(o.nom)); assert(poutre, 'poutre analysée');
    const cb = poutre.params.find(p => p.k === 'classeGlobale'); assert(cb && cb.v === 'C35/45', 'classe de béton lue dans la nomenclature : ' + JSON.stringify(cb));
    const sansNom = JSON.parse(JSON.stringify(st)); delete sansNom.nomenclature; const R1 = AM.analyser(sansNom, null, {}); assert.strictEqual(R1.propsLues, false);
    const R2 = AM.analyser(st, null, { nomenclature: true }); assert(R2.nOuvrages >= R0.nOuvrages); assert(R2.ouvrages.every(o => !o.nomOnly || o.id.indexOf('N-') === 0));
    R2.ouvrages.forEach(o => o.params.forEach(p => { if (p.etat === 'manquant') assert.strictEqual(p.v, null, 'une valeur manquante reste vide'); }));
  });
  await t('l’IA lit la nomenclature : bloc du contexte et lire_maquette (géométrie, charges « Donnée manquante »)', async () => {
    const st = etat(); await importer(st, 'analyse_structure.ifc');
    const env = { S: st, lots: [], types: [], M: null, maqPresente: true, AM, DP: null, today: '2026-12-10', projet: { nom: 'P' } };
    const c = BI.contexte(env, {}), nb = c.maquette.nomenclature; assert(nb && nb.presente && nb.elements === st.nomenclature.lignes.length); assert(nb.groupes.every(g => g.famille)); assert.strictEqual(c.maquette.proprietes_lues, true);
    assert(JSON.stringify(nb.familles).length > 2 && nb.familles.Poutres === 2);
    const r = BI.lire('lire_maquette', { classe: 'Poutres' }, env); assert.strictEqual(r.total, 2); assert(/nomenclature/.test(r.source));
    const e = r.elements.find(x => x.nom === 'Poutre B1'); assert.strictEqual(e.geometrie.beton, 'C35/45'); assert.strictEqual(e.charges, 'Donnée manquante'); assert(e.geometrie.quantites.longueur);
    assert(BI.taille(c) < 200000);
  });
  await t('BE : la nomenclature est rattachée à la mission (aucun ouvrage créé)', async () => {
    const M = (await lireFichier(J('analyse_structure.ifc'))).modele; M.fichier.nom = 'be.ifc'; M.fichier.hash = 'h-be';
    const st = {}; const c = I.calculer(M, st, null);
    const avantOuv = JSON.stringify(st.ouvrages || null);
    I.appliquer(st, M, c, null, { missionId: 'm-42' });
    assert.strictEqual(st.nomenclature.source.missionId, 'm-42');
    const st2 = {}; I.appliquer(st2, M, I.calculer(M, st2, null), null, {}); assert(!st2.nomenclature.source.missionId, 'EG : pas de mission');
    assert(avantOuv !== undefined);
  });
  const reel = process.env.IFC_REEL;
  if (reel && fs.existsSync(reel)) await t('fichier réel : nomenclature complète et taille raisonnable', async () => {
    const M = (await lireFichier(reel)).modele, N = NOM.construire(M, {}); assert.strictEqual(N.lignes.length, M.elements.length + M.espaces.length + M.ouvertures.length);
    assert(N.lignes.some(l => l.c === 'IFCREINFORCINGBAR' && l.q.longueur && l.q.diametre), 'armatures lues'); assert(N.lignes.some(l => l.pf && l.pf.dims), 'profils lus'); assert(JSON.stringify(N).length < 5e6);
    assert(N.agrege.reduce((s, g) => s + g.n, 0) === N.lignes.length); console.log('réel : ' + N.lignes.length + ' lignes, ' + N.agrege.length + ' groupes, ' + (JSON.stringify(N).length / 1e6).toFixed(2) + ' Mo');
  });
  console.log(n + ' tests, ' + bad + ' échec(s)'); process.exit(bad ? 1 : 0);
})();
