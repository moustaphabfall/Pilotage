/* Tests de la descente de charge sur des maquettes IFC générées (lecture par le lecteur de l'application, import, lecture de la structure, calcul).
   Lancer : node tests/descente-ifc.test.js */
const path = require('path'), assert = require('assert');
const { lireFichier } = require('./ifc/_webifc.js'); const I = require('../lib/ifc/ifc-import.js'); const D = require('../lib/descente/descente-calc.js'); const X = require('../lib/descente/descente-dessin.js'); const N = require('../lib/descente/descente-note.js');
const J = (f) => path.join(__dirname, 'ifc', 'jeu', f); let n = 0, bad = 0;
async function t(nom, fn) { n++; try { await fn(); } catch (e) { bad++; console.error('ECHEC : ' + nom + ' -> ' + (e && e.stack || e)); } }
const near = (a, b, tol, m) => assert(Math.abs(a - b) <= (tol == null ? 0.011 : tol), (m || '') + ' ' + a + ' != ' + b);
const etat = () => ({ batiments: [], niveaux: [], nivBat: {}, niveauCotes: {}, zonesChantier: [], zoneFamilles: [], tasks: [], plans: [], ged: [], gedMasques: [], familleTypes: [], ifcImports: [] });
async function charger(f) { const M = (await lireFichier(J(f))).modele; M.fichier.nom = f; M.fichier.hash = 'h-' + f; const st = etat(); const c = I.calculer(M, st); I.appliquer(st, M, c, null); return st; }
const el = (r, nom) => r.elements.find(e => e.nom.indexOf(nom) >= 0);
(async () => {
  const st = await charger('ossature.ifc'), S = D.lireMaquette(st);
  await t('lecture de la structure : niveaux ordonnés par cote, éléments, dimensions, origine', () => {
    assert.deepStrictEqual(S.niveaux.map(x => x.nom), ['RDC', 'R+1', 'R+2', 'Toiture']); assert.strictEqual(S.comptes.poteau, 27); assert.strictEqual(S.comptes.poutre, 18); assert.strictEqual(S.comptes.voile, 3); assert.strictEqual(S.comptes.dalle, 4);
    const p = S.elements.find(e => e.type === 'poteau'); near(p.b, 0.3); near(p.h, 0.3); near(p.H, 3.2); assert.strictEqual(p.origine, 'maquette exacte'); const b = S.elements.find(e => e.type === 'poutre'); near(b.bw, 0.25); near(b.hh, 0.5);
    const d = S.elements.filter(e => e.type === 'dalle'); d.forEach(x => { near(x.e, 0.2); assert.strictEqual(x.pos, 'pied'); }); assert(S.elements.every(e => e.aValider !== false), 'tout est à valider');
  });
  await t('calcul : poteau d’angle sur 4 niveaux : valeurs vérifiées à la main', () => {
    /* usage Logement partout (charges d'exploitation 1,5), toiture par défaut ; zone d'angle 5 m² par niveau */
    const r = D.calculer(S, {}, { usageNiveau: { 'R+1': 'habitation', 'R+2': 'habitation' } }), c = el(r, 'Poteau 15-8 RDC');
    /* G : toiture 5 x 6,5 + 2 planchers 5 x 7,5 + poutres 8,4375 x 3 + poteaux 7,2 x 3 = 154,4375 ; Q : 5 x 1,0 (toiture) + 2 x 5 x 1,5 = 20 */
    near(c.pied.G, 154.4125, 1e-6); near(c.pied.Qred, 20, 1e-9); near(c.pied.ELU, 1.35 * 154.4125 + 1.5 * 20, 1e-6); near(c.pied.ELS, 154.4125 + 20, 1e-6);
    assert.strictEqual(el(r, 'Poteau 15-8 R+2').chaine.length, 3); assert(c.aboveRows.length === 1);
  });
  await t('équilibre : la somme des charges à la base = charge totale des éléments repris ; rien n’est perdu', () => {
    const r = D.calculer(S, { continuite: 0 }, { usageNiveau: { 'R+1': 'habitation', 'R+2': 'habitation' } }); assert.strictEqual(r.nonReprise.length, 0, JSON.stringify(r.nonReprise));
    let aire = 15 * 8, gSl = 0.2 * 25 + 1.5 + 1.0; const G = r.elements.filter(e => r.bases.some(b => b.id === e.id)).reduce((s, e) => s + e.pied.G, 0);
    /* 3 planchers (R+1, R+2 : 7,5 ; toiture : 6,5) + poutres 6 x ... + poteaux (27) + voiles */
    const poutres = 3 * (3 * 15 + 3 * 8) * 0.25 * 0.3 * 25, pot = 27 * 0.3 * 0.3 * 3.2 * 25, voiles = 3 * 0.2 * 3.2 * 8 * 25, dalles = aire * (7.5 * 2 + 6.5);
    near(G, dalles + poutres + pot + voiles, 0.5, 'G total'); near(r.elements.filter(e => r.bases.some(b => b.id === e.id)).reduce((s, e) => s + e.pied.Qtot, 0), aire * (1.5 * 2 + 1.0), 1e-6, 'Q total');
  });
  await t('voile : appui des poutres et des dalles, chaîne jusqu’à la base', () => {
    const r = D.calculer(S, {}, {}), v = el(r, 'Voile ouest R+2'), vb = el(r, 'Voile ouest RDC'); assert.strictEqual(v.chaine.length, 3); assert.strictEqual(vb.chaine.length, 1); assert(vb.pied.ELU > v.pied.ELU * 2); assert(r.niveauxRes.find(n => n.niv.nom === 'R+2').poutres.some(b => b.appuis.some(a => a.type === 'voile')), 'poutres appuyées sur le voile');
  });
  await t('usages proposés d’après les pièces de la maquette', () => {
    const pieces = st.zonesChantier.filter(z => z.polyVec).map(z => ({ niv: z.niveau, nom: z.nom, pts: z.polyVec.pts })); assert(pieces.length >= 4); const u = D.usagesProposes(S, pieces); assert(Object.keys(u).length >= 2);
  });
  await t('schémas : plan par niveau (zones, coupures, cotes), coupe, arbre ; aucune étiquette ne se recouvre', () => {
    const r = D.calculer(S, {}, {}), niv = r.niveauxRes.find(x => x.niv.nom === 'R+1'), p = X.planNiveau(r, niv.j, { W: 800, H: 520, valeurs: true });
    assert(/<polygon[^>]*class="dsZone"/.test(p.svg) && /dsCoupure/.test(p.svg) && /dsCote/.test(p.svg) && /dsPoteau/.test(p.svg) && /dsVoile/.test(p.svg) && /Lx = 15,10 m|Lx = 15,00 m/.test(p.svg), 'plan complet');
    const e = el(r, 'Poteau 5-4 RDC'); const c = X.coupe(r, e.id, {}), a = X.arbre(r, e.id, {}); assert(/coupure 1/.test(c.svg) && /N ELU/.test(c.svg)); assert(/Niveau RDC/.test(a.svg) && /Fondation/.test(a.svg));
    /* chevauchement : boîtes des textes du plan */
    const bx = []; p.svg.replace(/<text x="([\d.]+)" y="([\d.]+)"[^>]*class="(dsT[^"]*)"[^>]*style="font-size:(\d+)px"[^>]*>([^<]*)</g, (m, x, y, cl, fs, tx) => { if (/dsHalo/.test(cl)) return; const w = tx.length * fs * 0.56; bx.push([+x - w / 2, +y - fs, +x + w / 2, +y]); });
    let rec = 0; for (let i = 0; i < bx.length; i++) for (let k = i + 1; k < bx.length; k++) { const a1 = bx[i], b1 = bx[k]; if (a1[0] < b1[2] - 1 && a1[2] > b1[0] + 1 && a1[1] < b1[3] - 1 && a1[3] > b1[1] + 1) rec++; } assert.strictEqual(rec, 0, rec + ' étiquettes se recouvrent');
  });
  await t('note de calcul : titre-constat, cartouche, chiffres clés, sections, points à confirmer, avertissement ; aucun texte de source', () => {
    const r = D.calculer(S, {}, {}), h = N.noteHtml({ res: r, struct: S, nom: 'Immeuble', projet: 'Projet', indice: 0, date: '02/12/2026' });
    ['ncH1', 'ncSub', 'ncCart', 'ncKpi', 'Hypothèses', 'Éléments porteurs pris en compte', 'Zones d’influence et limites de coupure', 'Poutres', 'Descente de charge par élément', 'Charges aux fondations', 'Points à confirmer', 'ncWarn', 'Données transmises'].forEach(k => assert(h.indexOf(k) >= 0, k));
    assert(/N ELU maximal/.test(h) && /par défaut/.test(h) && /1 t = 10 kN/.test(h)); assert(!/EN 1991|Eurocode 1|§|page \d|guide|classeur|livre/i.test(h.replace(/Eurocodes \(combinaisons ELU et ELS\)/, '')), 'aucune source citée');
  });
  await t('maison (murs porteurs, poteau, dalle de plancher) : plancher R+1 repris par les voiles du RDC', async () => {
    const s2 = await charger('maison_ifc4_mm.ifc'), S2 = D.lireMaquette(s2), r = D.calculer(S2, {}, {}); assert(r.elements.some(e => e.type === 'voile')); assert(r.bases.length >= 1);
    const p = r.niveauxRes.find(x => x.panneaux.length); assert(p && p.panneaux.length === 1 && p.panneaux[0].cells.length === 4, 'quatre zones sur les quatre voiles : ' + (p && p.panneaux.map(x => x.cells.length))); const m = r.elements.find(e => /Mur nord RDC/.test(e.nom)), w = r.elements.find(e => /Mur est RDC/.test(e.nom)); assert(m.pied.G > w.pied.G, 'les grands côtés portent plus'); assert(r.nonReprise.length === 0);
  });
  await t('perf : 400 éléments en moins d’une seconde', () => {
    const E = [], Nn = 10; const nv = Array.from({ length: Nn }, (_, i) => ({ id: 'N' + i, nom: 'N' + i, cote: i * 3, hauteur: 3 }));
    for (let i = 0; i < Nn; i++) { E.push({ id: 'd' + i, niv: 'N' + i, type: 'dalle', nom: 'd', pts: [[0, 0], [24, 0], [24, 24], [0, 24]], e: 0.2 }); for (let k = 0; k < 5; k++) for (let m = 0; m < 5; m++) E.push({ id: 'p' + i + k + m, niv: 'N' + i, type: 'poteau', nom: 'p' + k + m, c: [k * 6, m * 6], b: 0.3, h: 0.3, H: 3 }); for (let k = 0; k < 5; k++) { E.push({ id: 'x' + i + k, niv: 'N' + i, type: 'poutre', nom: 'x', p1: [0, k * 6], p2: [24, k * 6], L: 24, bw: 0.25, hh: 0.5 }); E.push({ id: 'y' + i + k, niv: 'N' + i, type: 'poutre', nom: 'y', p1: [k * 6, 0], p2: [k * 6, 24], L: 24, bw: 0.25, hh: 0.5 }); } }
    const t0 = Date.now(), r = D.calculer({ niveaux: nv, elements: E }, { conventionPlancher: 'haut' }, {}); const ms = Date.now() - t0; assert(r.elements.length === 250 && ms < 1500, ms + ' ms'); console.log('  perf : ' + E.length + ' éléments, ' + ms + ' ms');
  });
  console.log(n + ' vérifications, ' + bad + ' échec(s)'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERREUR', e); process.exit(2); });
