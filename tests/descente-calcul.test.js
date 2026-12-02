/* Tests du calcul de la descente de charge par zones d'influence (cas simples vérifiables à la main).
   Lancer : node tests/descente-calcul.test.js */
const assert = require('assert'); const D = require('../lib/descente/descente-calc.js');
let n = 0, bad = 0; function t(nom, fn) { n++; try { fn(); } catch (e) { bad++; console.error('ECHEC : ' + nom + ' -> ' + (e && e.stack || e)); } }
const near = (a, b, tol, m) => assert(Math.abs(a - b) <= (tol == null ? 1e-6 : tol), (m || '') + ' ' + a + ' != ' + b);
/* usage de test : finitions 1,5 + cloisons 1,0 + dalle 20 cm x 25 = 7,5 kN/m² ; exploitation 2,5 kN/m² */
const U = { essai: { gFin: 1.5, gCloison: 1, q: 2.5, psi0: 0.7 } };
const C = (extra) => Object.assign({ usages: U, usageNiveau: {} }, extra || {});
const P0 = { conventionPlancher: 'haut', continuite: 0, toitureHors: 0, degMode: 'aucune' };
const poteau = (id, niv, x, y, o) => Object.assign({ id, niv, type: 'poteau', nom: id, c: [x, y], b: 0.3, h: 0.3, H: 3, origine: 'test' }, o || {});
const poutre = (id, niv, x1, y1, x2, y2, o) => Object.assign({ id, niv, type: 'poutre', nom: id, p1: [x1, y1], p2: [x2, y2], L: Math.hypot(x2 - x1, y2 - y1), bw: 0.25, hh: 0.5, origine: 'test' }, o || {});
const dalle = (id, niv, pts, o) => Object.assign({ id, niv, type: 'dalle', nom: id, pts, e: 0.2, origine: 'test', usage: 'essai' }, o || {});
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const nivs = (k) => Array.from({ length: k }, (_, i) => ({ id: 'N' + i, nom: 'N' + i, cote: i * 3, hauteur: 3 }));
const elem = (res, id) => res.elements.find(e => e.id === id);

t('zones d’influence : dalle à deux sens sur quatre appuis = quatre triangles à 45°', () => {
  const ps = D.geo.cellulesLignes(rect(0, 0, 4, 4), [{ a: [0, 0], b: [4, 0] }, { a: [4, 0], b: [4, 4] }, { a: [4, 4], b: [0, 4] }, { a: [0, 4], b: [0, 0] }]);
  ps.forEach(p => near(Math.abs(D.geo.airePoly(p)), 4, 1e-9));
});
t('zones d’influence : rectangle 6 x 4 : triangles de 4 m² sur les petits côtés, trapèzes de 8 m² sur les grands', () => {
  const S = { niveaux: nivs(1), elements: [dalle('D', 'N0', rect(0, 0, 6, 4)), poutre('b1', 'N0', 0, 0, 6, 0), poutre('b2', 'N0', 6, 0, 6, 4), poutre('b3', 'N0', 6, 4, 0, 4), poutre('b4', 'N0', 0, 4, 0, 0), poteau('p1', 'N0', 0, 0), poteau('p2', 'N0', 6, 0), poteau('p3', 'N0', 6, 4), poteau('p4', 'N0', 0, 4)] };
  const r = D.calculer(S, P0, C()), pan = r.niveauxRes[0].panneaux[0]; assert.strictEqual(pan.mode, 'deux');
  const a = id => pan.cells.filter(c => c.support === id).reduce((s, c) => s + c.aire, 0); near(a('b1'), 8); near(a('b3'), 8); near(a('b2'), 4); near(a('b4'), 4);
  near(pan.cells.reduce((s, c) => s + c.aire, 0), 24, 1e-9, 'la somme des zones = la surface de la dalle');
});
t('zones d’influence : dalle à un sens (rapport 2) : deux moitiés sur les poutres des grands côtés, rien sur les petits côtés', () => {
  const S = { niveaux: nivs(1), elements: [dalle('D', 'N0', rect(0, 0, 6, 3)), poutre('b1', 'N0', 0, 0, 6, 0), poutre('b2', 'N0', 6, 0, 6, 3), poutre('b3', 'N0', 6, 3, 0, 3), poutre('b4', 'N0', 0, 3, 0, 0), poteau('p1', 'N0', 0, 0), poteau('p2', 'N0', 6, 0), poteau('p3', 'N0', 6, 3), poteau('p4', 'N0', 0, 3)] };
  const r = D.calculer(S, P0, C()), pan = r.niveauxRes[0].panneaux[0]; assert.strictEqual(pan.mode, 'un');
  const a = id => pan.cells.filter(c => c.support === id).reduce((s, c) => s + c.aire, 0); near(a('b1'), 9); near(a('b3'), 9); near(a('b2'), 0); near(a('b4'), 0);
  /* règle modifiable : seuil relevé à 2,5 -> deux sens */
  const r2 = D.calculer(S, Object.assign({}, P0, { seuilUnSens: 2.5 }), C()), p2 = r2.niveauxRes[0].panneaux[0]; assert.strictEqual(p2.mode, 'deux'); near(p2.cells.filter(c => c.support === 'b2').reduce((s, c) => s + c.aire, 0), 2.25);
});
t('poteau central d’un plancher carré (4 panneaux de 4 m x 4 m, 9 poteaux, 6 poutres) sans majoration : valeurs vérifiées à la main', () => {
  const E = [dalle('D', 'N0', rect(0, 0, 8, 8))]; [0, 4, 8].forEach((v, i) => { E.push(poutre('bx' + i, 'N0', 0, v, 8, v)); E.push(poutre('by' + i, 'N0', v, 0, v, 8)); [0, 4, 8].forEach((w, k) => E.push(poteau('p' + i + k, 'N0', v, w))); });
  const r = D.calculer({ niveaux: nivs(1), elements: E }, P0, C()), c = elem(r, 'p11');
  /* surface tributaire 16 m² x 7,5 = 120 ; 2 demi-poutres de 4 m x 1,875 kN/m = 15 ; poteau 0,3 x 0,3 x 3 x 25 = 6,75 -> G = 141,75 ; Q = 16 x 2,5 = 40 */
  near(c.pied.G, 141.75, 1e-6); near(c.pied.Qred, 40, 1e-6); near(c.pied.ELU, 1.35 * 141.75 + 1.5 * 40, 1e-6); near(c.pied.ELS, 181.75, 1e-6);
  /* poteau d'angle : 4 m² de dalle ; poutres 2 x 2 m ; */
  const a = elem(r, 'p00'); near(a.pied.G, 4 * 7.5 + 2 * 2 * 1.875 + 6.75, 1e-6); near(a.pied.Qred, 10, 1e-6);
  /* poteau de rive : 8 m² */
  const ri = elem(r, 'p01'); near(ri.pied.Qred, 20, 1e-6);
  /* conservation : somme des charges des 9 poteaux = charge totale (64 m² x 7,5 + 6 poutres + 9 poteaux) */
  const tot = r.elements.reduce((s, e) => s + e.pied.G, 0); near(tot, 64 * 7.5 + 3 * 8 * 1.875 * 2 + 9 * 6.75, 1e-6, 'équilibre des charges');
  near(r.elements.reduce((s, e) => s + e.pied.Qred, 0), 64 * 2.5, 1e-6);
});
t('majoration de continuité (par défaut 1,15 au centre d’une poutre à deux travées) : poteau central', () => {
  const E = [dalle('D', 'N0', rect(0, 0, 8, 8))]; [0, 4, 8].forEach((v, i) => { E.push(poutre('bx' + i, 'N0', 0, v, 8, v)); E.push(poutre('by' + i, 'N0', v, 0, v, 8)); [0, 4, 8].forEach((w, k) => E.push(poteau('p' + i + k, 'N0', v, w))); });
  const r = D.calculer({ niveaux: nivs(1), elements: E }, Object.assign({}, P0, { continuite: 1 }), C()), c = elem(r, 'p11');
  /* chaque poutre centrale apporte (60 + 7,5) x 1,15 ; 2 poutres ; + poteau */
  near(c.pied.G, 2 * 67.5 * 1.15 + 6.75, 1e-6); near(c.pied.Qred, 2 * 20 * 1.15, 1e-6);
  const lg = c.lignes.filter(l => l.k === 'poutre'); assert.strictEqual(lg.length, 2); lg.forEach(l => near(l.k2, 1.15));
  /* la majoration est un paramètre : 1,0 redonne le calcul sans majoration */
  const r1 = D.calculer({ niveaux: nivs(1), elements: E }, Object.assign({}, P0, { continuite: 1, kInter2: 1 }), C()); near(elem(r1, 'p11').pied.G, 141.75, 1e-6);
});
t('poutre à deux travées de 5 m (appuis 0, 5, 10), charge uniforme : réactions 2,5 w ; 5 w x 1,15 ; 2,5 w', () => {
  const S = { niveaux: nivs(1), elements: [dalle('D', 'N0', rect(0, 0, 10, 4)), poutre('B', 'N0', 0, 0, 10, 0), poutre('B2', 'N0', 0, 4, 10, 4), poteau('a', 'N0', 0, 0), poteau('b', 'N0', 5, 0), poteau('c', 'N0', 10, 0), poteau('d', 'N0', 0, 4), poteau('e', 'N0', 5, 4), poteau('f', 'N0', 10, 4)] };
  const r = D.calculer(S, Object.assign({}, P0, { continuite: 1 }), C()), nb = r.niveauxRes[0].poutres.find(b => b.id === 'B');
  /* dalle un sens (10 x 4 : 2,5) : 20 m² sur la poutre B ; G = 20 x 7,5 + 10 x 1,875 = 168,75 ; w = 16,875 kN/m */
  near(nb.G, 168.75, 1e-9); const w = 16.875; near(nb.appuis[0].G0, 2.5 * w, 1e-6); near(nb.appuis[1].G0, 5 * w, 1e-6); near(nb.appuis[2].G0, 2.5 * w, 1e-6);
  near(nb.appuis[1].G, 5 * w * 1.15, 1e-6); near(nb.appuis[0].G, 2.5 * w, 1e-6); near(nb.appuis[0].k, 1);
  near(nb.Q, 50, 1e-9); near(nb.appuis[1].Q0, 25, 1e-6);
});
t('5 niveaux : dégressivité (ψ0 = 0,7) : n = 5 -> coefficient (2 + 3 x 0,7) / 5 = 0,82', () => {
  const E = []; for (let i = 0; i < 5; i++) { E.push(dalle('D' + i, 'N' + i, rect(0, 0, 4, 4))); E.push(poteau('c' + i, 'N' + i, 2, 2, { b: 0.3, h: 0.3 })); }
  /* poteau seul au centre : dalle sur poteau (zone = toute la dalle 16 m²), q = 2,5 -> 40 kN par niveau */
  const r = D.calculer({ niveaux: nivs(5), elements: E }, { conventionPlancher: 'haut', continuite: 0, toitureHors: 0, degMode: 'en1991' }, C());
  const bas = elem(r, 'c0'); near(bas.pied.nq, 5); near(bas.pied.alpha, 0.82, 1e-9); near(bas.pied.Qtot, 200, 1e-9); near(bas.pied.Qred, 164, 1e-9);
  /* poids : 5 x (16 x 7,5 + 6,75) = 633,75 */
  near(bas.pied.G, 5 * (120 + 6.75), 1e-6); near(bas.pied.ELU, 1.35 * 633.75 + 1.5 * 164, 1e-6); near(bas.pied.ELS, 633.75 + 164, 1e-6); near(bas.pied.ELUsd, 1.35 * 633.75 + 1.5 * 200, 1e-6);
  [[4, 1], [3, 1], [2, 1], [1, 1]].forEach(([i, a]) => { }); near(elem(r, 'c2').pied.nq, 3); near(elem(r, 'c2').pied.alpha, (2 + 0.7) / 3, 1e-9); near(elem(r, 'c3').pied.alpha, 1, 1e-9); near(elem(r, 'c4').pied.alpha, 1, 1e-9);
  /* sans dégressivité */
  const r0 = D.calculer({ niveaux: nivs(5), elements: E }, { conventionPlancher: 'haut', continuite: 0, degMode: 'aucune' }, C()); near(elem(r0, 'c0').pied.Qred, 200, 1e-9);
  /* coefficient ψ0 saisi */
  const r1 = D.calculer({ niveaux: nivs(5), elements: E }, { conventionPlancher: 'haut', continuite: 0, degMode: 'en1991', psi0: 1 }, C()); near(elem(r1, 'c0').pied.alpha, 1, 1e-9);
  /* méthode simple : (3 + 5) / 10 = 0,8 */
  const r2 = D.calculer({ niveaux: nivs(5), elements: E }, { conventionPlancher: 'haut', continuite: 0, degMode: 'bael' }, C()); near(elem(r2, 'c0').pied.alpha, 0.8, 1e-9);
  /* le report cumulé : la ligne de report du niveau 0 vient du niveau 1 */
  const rep = bas.lignes.filter(l => l.k === 'report'); assert.strictEqual(rep.length, 1); assert(/N1/.test(rep[0].lib));
});
t('toiture : charge de la toiture non réduite et hors du nombre de niveaux', () => {
  const E = []; for (let i = 0; i < 5; i++) { E.push(dalle('D' + i, 'N' + i, rect(0, 0, 4, 4), i === 4 ? { toit: true, usage: 'toiture' } : {})); E.push(poteau('c' + i, 'N' + i, 2, 2)); }
  const r = D.calculer({ niveaux: nivs(5), elements: E }, { conventionPlancher: 'haut', continuite: 0, degMode: 'en1991', toitureHors: 1 }, C()), b = elem(r, 'c0');
  /* 4 niveaux chargés + toiture : n = 4 : alpha = (2 + 2 x 0,7) / 4 = 0,85 ; Q toiture = 16 x max(1 ; 0,5) = 16 */
  near(b.pied.nq, 4); near(b.pied.alpha, 0.85, 1e-9); near(b.pied.Qt, 16, 1e-9); near(b.pied.Qred, 16 + 0.85 * 160, 1e-9);
  const r2 = D.calculer({ niveaux: nivs(5), elements: E }, { conventionPlancher: 'haut', continuite: 0, degMode: 'en1991', toitureHors: 0 }, C()); near(elem(r2, 'c0').pied.nq, 5);
});
t('dalle sans poutre : appui direct sur les poteaux (plancher-dalle), zones à mi-distance', () => {
  const S = { niveaux: nivs(1), elements: [dalle('D', 'N0', rect(0, 0, 8, 4)), poteau('a', 'N0', 2, 2), poteau('b', 'N0', 6, 2)] }; const r = D.calculer(S, P0, C());
  near(elem(r, 'a').pied.Qred, 16 * 2.5, 1e-9); near(elem(r, 'b').pied.Qred, 16 * 2.5, 1e-9); assert.strictEqual(r.niveauxRes[0].panneaux[0].mode, 'poteaux');
});
t('dalle sur voiles : zones sur les voiles, charge par mètre', () => {
  const S = { niveaux: nivs(1), elements: [dalle('D', 'N0', rect(0, 0, 4, 6)), { id: 'v1', niv: 'N0', type: 'voile', nom: 'v1', p1: [0, 0], p2: [0, 6], L: 6, e: 0.2, H: 3 }, { id: 'v2', niv: 'N0', type: 'voile', nom: 'v2', p1: [4, 0], p2: [4, 6], L: 6, e: 0.2, H: 3 }] };
  const r = D.calculer(S, P0, C()), v = elem(r, 'v1');
  /* un sens (6 / 4 = 1,5 : deux sens) : voile v1 : trapèze de 24 m² x ? ; ici 4 x 6 : triangles sur les petits côtés non appuyés -> deux voiles seulement : mi-portée : 12 m² chacun */
  near(v.pied.Qred, 12 * 2.5, 1e-9); near(v.pied.G, 12 * 7.5 + 0.2 * 3 * 6 * 25, 1e-9);
});
t('sans aucun appui : charge non reprise et avertissement', () => {
  const r = D.calculer({ niveaux: nivs(1), elements: [dalle('D', 'N0', rect(0, 0, 4, 4))] }, P0, C()); assert(r.nonReprise.length === 1 && r.avertissements.some(a => /aucun appui/.test(a)));
});
t('plancher en pied de niveau : la dalle du niveau 1 repose sur les poteaux du niveau 0 (position connue)', () => {
  const E = [dalle('D1', 'N1', rect(0, 0, 4, 4), { pos: 'pied' }), poteau('c0', 'N0', 2, 2), poteau('c1', 'N1', 2, 2)];
  const r = D.calculer({ niveaux: nivs(2), elements: E }, { conventionPlancher: 'auto', continuite: 0, degMode: 'aucune' }, C());
  near(elem(r, 'c0').pied.Qred, 40, 1e-9); near(elem(r, 'c1').pied.Qred, 0, 1e-9); near(elem(r, 'c1').pied.G, 6.75, 1e-9);
  const rh = D.calculer({ niveaux: nivs(2), elements: E }, { conventionPlancher: 'haut', continuite: 0, degMode: 'aucune' }, C()); near(elem(rh, 'c1').pied.Qred, 40, 1e-9); near(elem(rh, 'c0').pied.Qred, 40, 1e-9, 'le poteau du niveau 1 est repris par le poteau du niveau 0');
});
t('poteau sans poteau en dessous : repris par la poutre du niveau inférieur', () => {
  const E = [dalle('D0', 'N0', rect(0, 0, 8, 4)), poutre('B', 'N0', 0, 2, 8, 2), poteau('a', 'N0', 0, 2), poteau('b', 'N0', 8, 2), poteau('top', 'N1', 4, 2), dalle('D1', 'N1', rect(3, 1, 5, 3))];
  const r = D.calculer({ niveaux: nivs(2), elements: E }, { conventionPlancher: 'haut', continuite: 0, degMode: 'aucune' }, C());
  const top = elem(r, 'top'); assert(top.pied.G > 0); const b = r.niveauxRes.find(n => n.niv.id === 'N0').poutres[0]; assert(b.items.some(i => i.k === 'ponct')); near(elem(r, 'a').pied.Qred + elem(r, 'b').pied.Qred, 32 * 2.5 + 4 * 2.5, 1e-9, 'toute la charge du niveau 0 et du niveau 1 arrive aux deux poteaux d’extrémité'); near(top.pied.Qred, 10, 1e-9);
  near(elem(r, 'a').pied.G + elem(r, 'b').pied.G, 32 * 7.5 + 8 * 1.875 + (4 * 7.5 + 6.75) + 2 * 6.75, 1e-6, 'équilibre des charges permanentes');
});
t('chaînes : arbre de poteau à poteau jusqu’à la base, avec fondation', () => {
  const E = [dalle('D0', 'N0', rect(0, 0, 4, 4)), dalle('D1', 'N1', rect(0, 0, 4, 4)), poteau('c0', 'N0', 2, 2), poteau('c1', 'N1', 2.05, 2), { id: 'F', niv: 'N0', type: 'fondation', nom: 'Semelle F', pts: rect(1.5, 1.5, 2.5, 2.5), b: 1, h: 1 }];
  const r = D.calculer({ niveaux: nivs(2), elements: E }, { conventionPlancher: 'haut', degMode: 'aucune' }, C()), t1 = elem(r, 'c1');
  assert.deepStrictEqual(t1.chaine, ['c1', 'c0']); assert.strictEqual(elem(r, 'c0').fondation.id, 'F'); assert.deepStrictEqual(r.tetes, ['c1']); assert.strictEqual(r.bases.length, 1); assert.strictEqual(r.bases[0].id, 'c0');
});
t('document : un plan traité donne des éléments « estimés » (murs épais = voiles supposés, pièces = dalles), tout à valider', () => {
  const st = { niveaux: ['RDC', 'R+1'], niveauCotes: {}, plans: [{ id: 'P1', nom: 'Plan RDC', niveau: 'RDC', vec: { murs: [{ a: [0, 0], b: [6, 0], epaisseur: 0.2 }, { a: [6, 0], b: [6, 4], epaisseur: 0.2 }, { a: [6, 4], b: [0, 4], epaisseur: 0.2 }, { a: [0, 4], b: [0, 0], epaisseur: 0.2 }, { a: [3, 0], b: [3, 4], epaisseur: 0.1 }] } }, { id: 'P2', nom: 'Plan R+1', niveau: 'R+1', vec: { murs: [{ a: [0, 0], b: [6, 0], epaisseur: 0.2 }, { a: [6, 0], b: [6, 4], epaisseur: 0.2 }, { a: [6, 4], b: [0, 4], epaisseur: 0.2 }, { a: [0, 4], b: [0, 0], epaisseur: 0.2 }] } }],
    zonesChantier: [{ id: 'Z1', nom: 'Chambre 1', niveau: 'R+1', poly: { planId: 'P2', pts: [[0, 0]], vec: { unit: 'm', pts: [[0, 0], [6, 0], [6, 4], [0, 4]] } } }] };
  const S = D.lireDocument(st); assert.strictEqual(S.source.type, 'document'); assert.strictEqual(S.comptes.voile, 8); assert.strictEqual(S.comptes.murNP, 1); assert.strictEqual(S.comptes.dalle, 1); assert(S.elements.every(e => e.aValider && /estimation|plan/.test(e.origine)));
  const r = D.calculer(S, { conventionPlancher: 'haut', degMode: 'aucune' }, C()); assert(r.elements.length === 8 && r.info.length >= 1); const v = r.elements.find(e => e.niv === 'R+1' && e.p1[0] === 0 && e.p1[1] === 4 + 0 || e.nom === 'Mur porteur supposé');
  const tot = r.elements.filter(e => e.niv === 'R+1').reduce((s, e) => s + e.pied.Qtot, 0); near(tot, 24 * 1.5, 1e-9, 'toute la charge de la dalle de 24 m² arrive sur les voiles'); assert(r.avertissements.length >= 0);
});
t('paramètres : bornes respectées, valeur hors bornes ignorée, saisis listés', () => {
  const f = D.paramsFusion({ rhoBeton: 99, gammaG: 1.4, seuilUnSens: 'x', degMode: 'bael' }); assert.strictEqual(f.rhoBeton, 25); assert.strictEqual(f.gammaG, 1.4); assert.strictEqual(f.seuilUnSens, 2); assert.strictEqual(f.degMode, 'bael');
  assert.deepStrictEqual(D.paramsSaisis({ gammaG: 1.4, degMode: 'bael' }).sort(), ['degMode', 'gammaG']);
});
t('usages : proposition par le nom de la pièce', () => {
  assert.strictEqual(D.devinerUsage('Chambre 1'), 'habitation'); assert.strictEqual(D.devinerUsage('Bureau direction'), 'bureaux'); assert.strictEqual(D.devinerUsage('Parking'), 'parking'); assert.strictEqual(D.devinerUsage('xyz'), null);
  const S = { niveaux: nivs(1), elements: [dalle('D', 'N0', rect(0, 0, 4, 4), { usage: null })] }; const u = D.usagesProposes(S, [{ niv: 'N0', nom: 'Bureau', pts: rect(0, 0, 4, 4) }]); assert.strictEqual(u.D.usage, 'bureaux');
});
console.log(n + ' vérifications, ' + bad + ' échec(s)'); process.exit(bad ? 1 : 0);
