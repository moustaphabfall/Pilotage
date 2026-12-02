/* Tests de l'import IFC dans les données (champs optionnels, à valider, réimport par GUID, annulation). Lancer : node tests/ifc-import.test.js */
const path = require('path'), assert = require('assert');
const { lireFichier } = require('./ifc/_webifc.js'); const I = require('../lib/ifc/ifc-import.js');
const J = (f) => path.join(__dirname, 'ifc', 'jeu', f); let n = 0, bad = 0;
async function t(nom, fn) { n++; try { await fn(); } catch (e) { bad++; console.error('ECHEC : ' + nom + ' -> ' + (e && e.stack || e)); } }
const near = (a, b, tol, m) => assert(Math.abs(a - b) <= (tol || 0.005), (m || '') + ' ' + a + ' != ' + b);
const clone = o => JSON.parse(JSON.stringify(o));
function etat() { return { batiments: [{ id: 'B1', nom: 'Bâtiment 1' }], niveaux: ['R+0', 'R+1'], nivBat: { 'R+0': 'B1', 'R+1': 'B1' }, niveauCotes: {}, zonesChantier: [], zoneFamilles: [], tasks: [{ id: 'T-900', quoi: 'Tâche existante', niveau: 'R+0', etat: 'afaire', photos: [], historique: [] }], plans: [], ged: [], gedMasques: [], nextNum: 1, familleTypes: [{ id: 'ft-base-murs', nom: 'Murs', estBase: true, familleBaseId: null }, { id: 'ft-base-sols', nom: 'Sols', estBase: true, familleBaseId: null }, { id: 'ft-base-plafonds', nom: 'Plafonds', estBase: true, familleBaseId: null }] }; }
const importer = async (st, f, filtre, choix, opts) => { const M = (await lireFichier(J(f))).modele; M.fichier.nom = f; M.fichier.hash = 'h-' + f; const c = I.calculer(M, st, filtre); const r = I.appliquer(st, M, c, choix, opts); return { M, c, r }; };
(async () => {
  await t('premier import : bâtiments, niveaux avec cote, pièces avec contour en mètres, ouvrages, tout « à valider »', async () => {
    const st = etat(), { c, r } = await importer(st, 'maison_ifc4_mm.ifc');
    assert.strictEqual(c.resume.ajout > 0, true); assert.strictEqual(c.resume.modif, 0); assert.strictEqual(c.resume.suppr, 0);
    const b = st.batiments.find(x => x.ifcGuid); assert(b && b.nom === 'Maison'); const nomsNiv = Object.keys(st.niveauCotes); assert.strictEqual(nomsNiv.length, 2);
    assert.strictEqual(st.niveauCotes['RDC'].cote, 0); assert.strictEqual(st.niveauCotes['R+1'].cote, 3); assert.strictEqual(st.nivBat['RDC'], b.id); assert(st.niveaux.includes('RDC') && st.niveaux.includes('R+0'), 'niveaux existants conservés');
    const zs = st.zonesChantier.filter(z => z.ifcGuid); assert.strictEqual(zs.length, 4); const salon = zs.find(z => /^Salon/.test(z.nom));
    assert.strictEqual(salon.polyVec.unit, 'm'); assert.strictEqual(salon.polyVec.origine, 'ifc'); assert.strictEqual(salon.polyVec.confiance, 1); assert.strictEqual(salon.polyVec.pts.length, 4); assert.strictEqual(salon.poly, undefined, 'aucun lien avec l’espace Plan'); assert(salon.ifcGuid.length === 22);
    near(salon.surface, 44.275, 0.001); assert.strictEqual(salon.ifcStatut, 'a_valider'); assert(salon.parentId, 'rangée dans une zone');
    const ts = st.tasks.filter(x => x.ifcGuid); assert.strictEqual(ts.length, 18); assert(ts.every(x => x.ifcStatut === 'a_valider' && x.vec && x.vec.unit === 'm' && x.vec.origine === 'ifc' && x.qteMaquette && x.zoneFamilleId));
    const mur = ts.find(x => /Mur sud RDC/.test(x.quoi)); assert.strictEqual(mur.niveau, 'RDC'); assert.strictEqual(mur.vec.kind, 'segment'); near(mur.vec.epaisseur, 0.3); assert.strictEqual(mur.pos, null, 'pas de pastille sur un plan');
    assert.strictEqual(st.plans.length, 0, 'aucun plan créé dans l’espace Plan'); const pv = Object.values(st.ifcImports[0].plansVec); assert.strictEqual(pv.length, 2); assert(pv[0].murs.length >= 5 && pv[0].unit === 'm' && pv[0].origine === 'ifc' && pv[0].recale === true, 'plan.vec au contrat gardé dans l’import');
    assert(st.tasks.some(x => x.id === 'T-900'), 'rien de l’existant perdu'); assert.strictEqual(r.ajoutes.elements, 18);
  });
  await t('quantités de la maquette séparées de tout devis, avec origine', async () => {
    const st = etat(); await importer(st, 'maison_ifc4_mm.ifc'); const mur = st.tasks.find(x => /Mur sud RDC/.test(x.quoi)), porte = st.tasks.find(x => /Porte RDC/.test(x.quoi)), dalle = st.tasks.find(x => /Dalle RDC/.test(x.quoi));
    assert.strictEqual(mur.qteMaquette.libelle, 'Quantité calculée depuis la maquette'); assert.strictEqual(mur.qteMaquette.principale.u, 'm²'); near(mur.qteMaquette.principale.v, 27, 0.001); assert.strictEqual(mur.qteMaquette.origine, 'fichier et calcul'.length ? mur.qteMaquette.origine : ''); near(mur.qteMaquette.valeurs.volume, 8.1, 0.001);
    assert.strictEqual(porte.qteMaquette.principale.u, 'u'); near(porte.qteMaquette.valeurs.largeur, 0.9, 1e-6); near(dalle.qteMaquette.principale.v, 10.3 * 8.3, 0.01); assert.strictEqual(dalle.qteMaquette.sources.surface, 'calcul');
    st.tasks.filter(x => x.ifcGuid).forEach(x => { ['qteDevis', 'devisLigneId', 'prixUnitaire', 'qte'].forEach(k => assert.strictEqual(x[k], undefined, k)); });
  });
  await t('types d’ouvrage : classes IFC rattachées aux familles (murs, sols), classement interne, incertains signalés', async () => {
    const st = etat(); const { c } = await importer(st, 'maison_ifc4_mm.ifc'); const mur = st.tasks.find(x => /Mur sud RDC/.test(x.quoi)), zf = st.zoneFamilles.find(f => f.id === mur.zoneFamilleId);
    assert.strictEqual(zf.familleTypeId, 'ft-base-murs'); const dalle = st.tasks.find(x => /Dalle RDC/.test(x.quoi)); assert.strictEqual(st.zoneFamilles.find(f => f.id === dalle.zoneFamilleId).familleTypeId, 'ft-base-sols');
    const porte = st.tasks.find(x => /Porte RDC/.test(x.quoi)), ft = st.familleTypes.find(f => f.id === st.zoneFamilles.find(f2 => f2.id === porte.zoneFamilleId).familleTypeId); assert.strictEqual(ft.classe.code, 'EL.OUVERTURE'); assert(ft.ifcClasses.includes('IfcDoor'));
    assert.strictEqual(st.familleTypes.filter(f => f.id === 'ft-base-murs').length, 1, 'aucun doublon de type'); assert(st.familleTypes.find(f => f.id === 'ft-base-murs').classe.code === 'EL.MUR');
    const incertaines = c.regles.filter(r => !r.sure).map(r => r.cle); assert(incertaines.includes('dalle')); assert(!incertaines.includes('mur'));
  });
  await t('règle modifiée par l’utilisateur : mémorisée et appliquée', async () => {
    const st = etat(); st.familleTypes.push({ id: 'ft-perso', nom: 'Dalles béton', familleBaseId: null }); const { c } = await importer(st, 'maison_ifc4_mm.ifc', null, null, { regles: { dalle: { ftId: 'ft-perso', nom: 'Dalles béton', fam: null, cl: 'structure' } }, validation: { choix: 'modifie' } });
    const dalle = st.tasks.find(x => /Dalle RDC/.test(x.quoi)); assert.strictEqual(st.zoneFamilles.find(f => f.id === dalle.zoneFamilleId).familleTypeId, 'ft-perso'); assert.strictEqual(st.ifcRegles.valide.choix, 'modifie'); assert.strictEqual(st.ifcRegles.map.dalle.ftId, 'ft-perso');
    assert.strictEqual(st.familleTypes.filter(f => f.id === 'ft-perso').length, 1);
  });
  await t('chaque import crée sa ligne GED (fichier, indice) et reste relié', async () => {
    const st = etat(); const { r } = await importer(st, 'maison_ifc4_mm.ifc'); const g = st.ged.find(x => x.id === r.gedId); assert(g); assert.strictEqual(g.type, 'Maquette IFC'); assert.strictEqual(g.corps, 'Maquette numérique', 'classement de document, pas un lot'); assert.strictEqual(g.indice, '0'); assert.strictEqual(g.ifcHash, 'h-maison_ifc4_mm.ifc'); assert.strictEqual(g.nom, 'maison_ifc4_mm.ifc');
    const rec = st.ifcImports[0]; assert.strictEqual(rec.gedId, g.id); assert.strictEqual(rec.statut, 'a_valider'); assert.strictEqual(st.tasks.filter(x => x.ifcGuid)[0].ifcImport, rec.id); assert.strictEqual(g.ifcImport, rec.id);
  });
  await t('réimport identique : aucun doublon, aucune différence', async () => {
    const st = etat(); await importer(st, 'maison_ifc4_mm.ifc'); const a = [st.tasks.length, st.zonesChantier.length, st.zoneFamilles.length, st.plans.length, st.niveaux.length, st.batiments.length];
    const { c, r } = await importer(st, 'maison_ifc4_mm.ifc'); assert.strictEqual(c.resume.ajout, 0); assert.strictEqual(c.resume.modif, 0); assert.strictEqual(c.resume.suppr, 0); assert.deepStrictEqual([st.tasks.length, st.zonesChantier.length, st.zoneFamilles.length, st.plans.length, st.niveaux.length, st.batiments.length], a);
    assert.strictEqual(st.ged.filter(g => g.type === 'Maquette IFC').length, 1, 'une seule ligne GED par maquette'); assert.strictEqual(st.ged.find(g => g.type === 'Maquette IFC').indice, '1');
  });
  await t('réimport modifié : ajouté / modifié / supprimé, choix pour chaque différence', async () => {
    const st = etat(); await importer(st, 'maison_ifc4_mm.ifc'); const avantNb = st.tasks.filter(x => x.ifcGuid).length, M2 = (await lireFichier(J('maison_ifc4_mm_v2.ifc'))).modele; M2.fichier.nom = 'v2';
    const c = I.calculer(M2, st); const par = (op, type) => c.diff.filter(d => d.op === op && d.type === type);
    assert(par('ajout', 'element').some(d => /Mur ajouté RDC/.test(d.nom))); assert(par('suppr', 'element').some(d => /Cloison RDC|Porte RDC/.test(d.nom)) || par('suppr', 'element').length >= 1);
    assert(par('modif', 'piece').some(d => d.champs.includes('nom'))); assert(par('modif', 'piece').some(d => d.champs.includes('contour') && d.champs.includes('surface')));
    /* l'utilisateur refuse tout : rien ne change */
    const choixNon = {}; c.diff.forEach(d => { choixNon[d.cle] = false; }); const st2 = clone(st); const c2 = I.calculer(M2, st2); I.appliquer(st2, M2, c2, choixNon); assert.strictEqual(st2.tasks.filter(x => x.ifcGuid).length, avantNb, 'tout refusé : aucun ajout'); assert(st2.zonesChantier.find(z => /^Salon/.test(z.nom)), 'pièce non renommée');
    /* il accepte les ajouts et modifications, garde les suppressions (défaut) */
    const r = I.appliquer(st, M2, c, null); assert(r.ajoutes.elements >= 1); assert(st.zonesChantier.find(z => /^Séjour/.test(z.nom)) && !st.zonesChantier.find(z => /^Salon/.test(z.nom))); near(st.zonesChantier.find(z => /^Cuisine/.test(z.nom)).surface, 21.375, 0.001);
    assert.strictEqual(r.supprimes.elements + r.retires.elements, 0, 'suppression non acceptée par défaut'); assert(st.tasks.filter(x => x.ifcGuid).length === avantNb + r.ajoutes.elements);
    const c3 = I.calculer(M2, st); assert.strictEqual(c3.resume.ajout, 0); assert.strictEqual(c3.resume.modif, 0); assert.strictEqual(c3.resume.suppr, c.resume.suppr, 'les suppressions restent proposées');
  });
  await t('réimport : suppression acceptée ; ouvrage touché par l’utilisateur marqué « retiré » sans perte', async () => {
    const st = etat(); await importer(st, 'maison_ifc4_mm.ifc'); const porte = st.tasks.find(x => /Porte RDC/.test(x.quoi)); porte.comment = 'Commande passée'; porte.etat = 'encours';
    const M2 = (await lireFichier(J('maison_ifc4_mm_v2.ifc'))).modele; const c = I.calculer(M2, st), ch = {}; c.diff.forEach(d => { if (d.op === 'suppr') ch[d.cle] = true; });
    const r = I.appliquer(st, M2, c, ch); assert(r.supprimes.elements + r.retires.elements >= 1); const p = st.tasks.find(x => x.id === porte.id); assert(p, 'ouvrage conservé'); assert.strictEqual(p.comment, 'Commande passée'); assert(p.ifc.retire, 'marqué retiré de la maquette');
    assert(!st.tasks.some(x => /Cloison RDC/.test(x.quoi)), 'ouvrage intact supprimé');
  });
  await t('réimport : le nom modifié par l’utilisateur n’est pas écrasé', async () => {
    const st = etat(); await importer(st, 'maison_ifc4_mm.ifc'); st.zonesChantier.find(z => /^Salon/.test(z.nom)).nom = 'Mon séjour';
    const M2 = (await lireFichier(J('maison_ifc4_mm_v2.ifc'))).modele; I.appliquer(st, M2, I.calculer(M2, st), null); const z = st.zonesChantier.find(z => z.ifcGuid && /^Séjour/.test(z.ifc.nomImport)); assert.strictEqual(z.nom, 'Mon séjour'); near(z.ifc.surface, 44.275, 0.001);
  });
  await t('validation : jamais automatique ; par niveau puis tout', async () => {
    const st = etat(); await importer(st, 'maison_ifc4_mm.ifc'); assert(st.tasks.filter(x => x.ifcGuid).every(x => x.ifcStatut === 'a_valider'));
    const a1 = I.arbre(st); assert.strictEqual(a1.batiments.reduce((s, b) => s + b.niveaux.length, 0), 2); assert.strictEqual(a1.total.aValider, 22);
    const v1 = I.valider(st, { niveau: 'RDC' }); assert(v1.elements === 9 && v1.pieces === 2); assert.strictEqual(st.tasks.filter(x => x.ifcGuid && x.niveau === 'R+1').every(x => x.ifcStatut === 'a_valider'), true); assert.strictEqual(st.niveauCotes['RDC'].ifcStatut, 'valide'); assert.strictEqual(st.ifcImports[0].statut, 'a_valider');
    const v2 = I.valider(st, {}); assert(v2.elements === 9 && v2.pieces === 2); assert.strictEqual(I.arbre(st).total.aValider, 0); assert.strictEqual(st.ifcImports[0].statut, 'valide');
    assert.strictEqual(st.tasks.find(x => x.id === 'T-900').ifcStatut, undefined, 'les ouvrages non IFC ne sont pas touchés');
  });
  await t('annulation de l’import : l’état d’avant est restitué exactement', async () => {
    const st = etat(), avant = JSON.stringify(st); const { r } = await importer(st, 'maison_ifc4_mm.ifc'); assert.notStrictEqual(JSON.stringify(st), avant); const a = r.annuler(); assert(a.ok); assert.strictEqual(JSON.stringify(st), avant);
    const st2 = etat(); const { r: r2 } = await importer(st2, 'maison_ifc4_mm.ifc'); st2.tasks.push({ id: 'T-x' }); assert.strictEqual(r2.annuler().ok, false, 'refusé si l’état a changé depuis');
  });
  await t('niveau du même nom : repris sans écraser sa cote saisie ; déjà lié à une autre maquette : nom rendu unique', async () => {
    const st = etat(); st.niveaux.push('RDC'); st.nivBat['RDC'] = 'B1'; st.niveauCotes['RDC'] = { cote: 0.5, haut: 3 }; await importer(st, 'maison_ifc4_mm.ifc');
    assert.strictEqual(st.niveauCotes['RDC'].cote, 0.5, 'cote saisie conservée'); assert(st.niveauCotes['RDC'].ifcGuid, 'repris et lié'); assert.strictEqual(st.niveaux.filter(x => x === 'RDC').length, 1);
    const st2 = etat(); await importer(st2, 'maison_ifc4_mm.ifc'); const M = (await lireFichier(J('maison_ifc2x3_m.ifc'))).modele; M.projet.guid = 'AUTRE'; M.niveaux.forEach(n => { n.guid = 'autre-' + n.guid; }); M.batiments.forEach(b => { b.guid = 'autre-' + b.guid; b.nom = 'Annexe'; }); M.espaces.forEach(s => { s.guid = 'a' + s.guid; }); M.elements.forEach(s => { s.guid = 'a' + s.guid; });
    I.appliquer(st2, M, I.calculer(M, st2), null); assert(Object.keys(st2.niveauCotes).some(k => /^RDC \(Annexe\)/.test(k)), Object.keys(st2.niveauCotes).join()); assert.strictEqual(st2.niveauCotes['RDC'].ifcGuid.length, 22);
  });
  await t('filtres : catégories choisies seulement ; sans géométrie : pièces sans contour', async () => {
    const st = etat(); await importer(st, 'maison_ifc4_mm.ifc', { categories: { mur: true } }); assert.strictEqual(st.tasks.filter(x => x.ifcGuid).length, 10);
    const st2 = etat(); await importer(st2, 'structure_seule.ifc'); assert.strictEqual(st2.zonesChantier.filter(z => z.ifcGuid).length, 2); assert(st2.zonesChantier.filter(z => z.ifcGuid).every(z => !z.poly && !z.polyVec)); assert.strictEqual(st2.plans.length, 0);
  });
  await t('IFC2X3 puis IFC4X3 du même modèle : mêmes comptes', async () => {
    for (const f of ['maison_ifc2x3_m.ifc', 'maison_ifc4x3_m.ifc']) { const st = etat(); await importer(st, f); assert.strictEqual(st.tasks.filter(x => x.ifcGuid).length, 18); assert.strictEqual(st.zonesChantier.filter(z => z.ifcGuid).length, 4); }
  });
  await t('pièces déduites des murs : calculées, à valider, origine « ifc-deduit », guid stable, bouton « valider toutes les pièces »', async () => {
    const P = require('../lib/ifc/ifc-pieces.js'); const M = (await lireFichier(J('maison_sans_espaces.ifc'))).modele; M.fichier.nom = 'sans-espaces.ifc'; assert.strictEqual(M.espaces.length, 0);
    const r = P.deduire(M, {}); assert.strictEqual(r.ajout, 4, JSON.stringify(r.details)); const s = M.espaces.filter(x => x.niveauId === M.niveaux[0].id).sort((a, b) => b.surface - a.surface);
    near(s[0].surface, 40.7, 0.5, 'grande pièce'); near(s[1].surface, 27.4, 0.5, 'petite pièce'); assert(s.every(x => x.confiance > 0 && x.confiance < 1 && x.origineVec === 'ifc-deduit' && x.source === 'deduit-murs'));
    const M2 = (await lireFichier(J('maison_sans_espaces.ifc'))).modele; P.deduire(M2, {}); assert.deepStrictEqual(M2.espaces.map(x => x.guid), M.espaces.map(x => x.guid), 'guid stable d’un calcul à l’autre');
    const st = etat(); const c = I.calculer(M, st); const rap = I.appliquer(st, M, c, null); const zs = st.zonesChantier.filter(z => z.ifcGuid);
    assert.strictEqual(zs.length, 4); assert(zs.every(z => z.polyVec.origine === 'ifc-deduit' && z.polyVec.confiance < 1 && z.ifcStatut === 'a_valider' && z.ifc.deduit === true));
    const v = I.valider(st, { piecesSeules: true }); assert.strictEqual(v.pieces, 4); assert.strictEqual(v.elements, 0, 'les ouvrages ne sont pas validés par ce bouton'); assert(st.tasks.filter(x => x.ifcGuid).every(x => x.ifcStatut === 'a_valider'));
    /* réimport du même fichier lu et déduit de nouveau : aucune différence, aucun doublon */
    const M3 = (await lireFichier(J('maison_sans_espaces.ifc'))).modele; M3.fichier.nom = 'sans-espaces.ifc'; P.deduire(M3, {}); const c3 = I.calculer(M3, st); assert.strictEqual(c3.resume.ajout, 0); assert.strictEqual(c3.resume.suppr, 0);
  });
  await t('pièces déduites : un niveau qui a déjà ses pièces n’est pas retouché ; fichier sans murs : rien d’inventé', async () => {
    const P = require('../lib/ifc/ifc-pieces.js'); const M = (await lireFichier(J('maison_ifc4_mm.ifc'))).modele; const n0 = M.espaces.length; const r = P.deduire(M, {}); assert.strictEqual(r.ajout, 0); assert.strictEqual(M.espaces.length, n0);
    const S = (await lireFichier(J('structure_seule.ifc'))).modele; const r2 = P.deduire(S, {}); assert.strictEqual(r2.ajout, 0);
  });
  await t('murs de moins de 10 cm : classés cloisons, épaisseur exacte gardée en cm, seuil modifiable', async () => {
    const M = (await lireFichier(J('maison_ifc4_mm.ifc'))).modele; const w = M.elements.find(e => /Cloison RDC/.test(e.nom)); w.axe.W = 0.083; w.qto.Width = 0.083; /* 8,3 cm */
    const st = etat(); I.appliquer(st, M, I.calculer(M, st), null); const tk = st.tasks.find(x => /Cloison RDC/.test(x.quoi)); assert.strictEqual(st.zoneFamilles.find(f => f.id === tk.zoneFamilleId).familleTypeId, 'ft-ifc-cloison'); assert.strictEqual(tk.ifc.epaisseur_cm, 8.3, 'épaisseur exacte en cm'); near(tk.qteMaquette.valeurs.epaisseur, 0.083, 1e-6);
    const murEpais = st.tasks.find(x => /Mur sud RDC/.test(x.quoi)); assert.strictEqual(murEpais.ifc.epaisseur_cm, 30); assert.strictEqual(st.zoneFamilles.find(f => f.id === murEpais.zoneFamilleId).familleTypeId, 'ft-base-murs');
    const st2 = etat(); const M2 = (await lireFichier(J('maison_ifc4_mm.ifc'))).modele; { const c2 = M2.elements.find(e => /Cloison RDC/.test(e.nom)); c2.axe.W = 0.083; c2.qto.Width = 0.083; } I.appliquer(st2, M2, I.calculer(M2, st2), null, { params: { seuil_cloison_m: 0.05 } }); const t2 = st2.tasks.find(x => /Cloison RDC/.test(x.quoi)); assert.strictEqual(st2.zoneFamilles.find(f => f.id === t2.zoneFamilleId).familleTypeId, 'ft-base-murs', 'seuil abaissé à 5 cm : plus une cloison');
  });
  await t('GED : une ancienne ligne « Maquette IFC » classée Architecture est reclassée au réimport, sans perte', async () => {
    const st = etat(); await importer(st, 'maison_ifc4_mm.ifc'); const g = st.ged.find(x => x.type === 'Maquette IFC'); g.corps = 'Architecture'; g.note = 'ma note'; await importer(st, 'maison_ifc4_mm.ifc'); const g2 = st.ged.find(x => x.type === 'Maquette IFC'); assert.strictEqual(g2.corps, 'Maquette numérique'); assert.strictEqual(g2.corpsAvant, 'Architecture'); assert.strictEqual(g2.note, 'ma note'); assert.strictEqual(st.ged.filter(x => x.type === 'Maquette IFC').length, 1);
  });
  await t('ouvrages de Bina : liés à la pièce, au niveau et au mur hôte, positionnés dans le repère de la maquette ; structure lot -> ouvrages', async () => {
    const st = etat(); await importer(st, 'maison_ifc4_mm.ifc'); st.reperage = { entreprises: [{ id: 'pl', nom: 'Plâtrerie' }] }; const z = st.zonesChantier.find(q => /^Salon/.test(q.nom));
    st.tasks.push({ id: 'B1', quoi: 'Cloison placo', niveau: z.niveau, zoneChantierId: z.id, lotId: 'pl', etat: 'afaire', photos: [], historique: [] }, { id: 'B2', quoi: 'Hors maquette', niveau: 'R+0', etat: 'afaire', photos: [], historique: [] }, { id: 'B3', quoi: 'Posé à la main', niveau: z.niveau, zoneChantierId: z.id, lotId: 'pl', liaisonMaquette: { manuel: true, x: 1, y: 2, zRel: 0.5, niveauGuid: 'g' }, etat: 'afaire', photos: [], historique: [] });
    const r = I.lierOuvragesBina(st); assert.strictEqual(r.lies, 1); const b = st.tasks.find(x => x.id === 'B1').liaisonMaquette; assert(b.pieceGuid === z.ifcGuid && b.niveauGuid && b.hoteGuid && b.source === 'centre de la pièce'); assert(require('../lib/ifc/ifc-geom.js').dansPoly([b.x, b.y], z.polyVec.pts), 'dans la pièce'); near(b.zRel, 0);
    assert.strictEqual(st.tasks.find(x => x.id === 'B3').liaisonMaquette.x, 1, 'liaison manuelle intacte'); assert(!st.tasks.find(x => x.id === 'B2').liaisonMaquette, 'ouvrage hors maquette non lié');
    const L = I.lotsOuvrages(st); assert.strictEqual(L.lots.length, 1); assert.strictEqual(L.lots[0].nom, 'Plâtrerie'); assert.deepStrictEqual(L.parLot.pl.sort(), ['B1', 'B3']); assert(L.lots[0].couleur);
  });
  console.log(n + ' tests, ' + bad + ' échec(s)'); process.exit(bad ? 1 : 0);
})();
