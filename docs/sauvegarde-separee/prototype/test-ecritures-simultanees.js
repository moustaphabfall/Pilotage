/* Test de principe : « chacun écrit sa ligne, personne n en bloque un autre ».
   Lancer :  node docs/sauvegarde-separee/prototype/test-ecritures-simultanees.js   (aucun réseau, aucune dépendance) */
const { creerServeur } = require('./faux-serveur-cas.js');
const M = require('./magasin-separe.js');
let n = 0, mauvais = 0; const ok = (c, m) => { n++; if (!c) { mauvais++; console.error('ECHEC : ' + m); } else console.log('ok : ' + m); };
const PJ = 'P1', NB = 20, eleves = Array.from({ length: NB }, (_, i) => 'e' + i);

(async () => {
  /* 1) 1 enseignant + 20 élèves écrivent EN MÊME TEMPS chacun 5 fois, dans leur ligne */
  { const S = creerServeur({ eleves }); let conflits = 0, essaisTot = 0;
    const base = {}; // versions lues par chaque client
    const travail = async (uid, estProf) => { let b = { obj: null, versions: {} };
      for (let k = 0; k < 5; k++) {
        const pref = estProf ? 'c' : 'u/' + uid;
        const obj = estProf ? { tasks: Array.from({ length: 30 }, (_, i) => ({ id: 'T' + i, v: k })), copies: [] } : { copies: [{ id: uid + '-' + k, auteur: uid, reponses: 'x'.repeat(5000 + k) }] };
        const r = await M.ecrireLigne(S, uid, PJ, pref, estProf ? obj : { copies: obj.copies }, b); essaisTot += r.essais; b = { obj, versions: r.versions }; } };
    await Promise.all([travail('prof', true), ...eleves.map(e => travail(e, false))]);
    conflits = S.journal.filter(j => j.op === 'conflit').length;
    ok(conflits === 0, '1) 21 utilisateurs en même temps : 0 conflit, 0 nouvel essai');
    const L = []; for (const e of eleves) L.push(await M.lireLigne(S, e, PJ, 'u/' + e));
    ok(L.every((l, i) => l.obj.copies[0].id === eleves[i] + '-4'), '1) chaque élève retrouve sa dernière sauvegarde (5/5), aucune perte');
    const prof = await M.lireLigne(S, 'prof', PJ, 'c'); ok(prof.obj.tasks[0].v === 4, '1) l’enseignant a bien sa dernière version');
    /* 2) l’affichage assemble tout */
    const par = {}; for (let i = 0; i < NB; i++) par[eleves[i]] = L[i].obj; const etat = M.assembler(prof.obj, par);
    ok(etat.copies.length === NB && etat.tasks.length === 30, '2) assemblage : 30 tâches communes + 20 copies d’élèves');
    /* 3) un élève ne peut ni lire ni écrire chez un autre */
    const r = await S.lire('e1', PJ, 'u/e2/meta'); ok(r.erreur === 'rls', '3) un élève ne peut pas lire la ligne d’un autre élève');
    const w = await S.cas('e1', PJ, [{ path: 'u/e2/meta', attendu: 0, data: {} }]); ok(!w.ok && w.erreur === 'rls', '3) un élève ne peut pas écrire chez un autre');
    const w2 = await S.cas('e1', PJ, [{ path: 'c/meta', attendu: 0, data: {} }]); ok(!w2.ok, '3) un élève ne peut pas écrire les données communes');
    const rp = await S.lire('prof', PJ, 'u/e3/meta'); ok(!rp.erreur, '3) l’enseignant peut lire la copie d’un élève');
  }
  /* 4) coupure réseau pendant l’écriture : tout ou rien */
  { const S = creerServeur({ eleves }); let b = { obj: null, versions: {} };
    let r = await M.ecrireLigne(S, 'e0', PJ, 'u/e0', { copies: [{ id: 'a', auteur: 'e0', t: 'avant' }] }, b);
    b = { obj: null, versions: r.versions }; S.coupures = 2;
    r = await M.ecrireLigne(S, 'e0', PJ, 'u/e0', { copies: [{ id: 'a', auteur: 'e0', t: 'apres' }] }, b);
    const l = await M.lireLigne(S, 'e0', PJ, 'u/e0');
    ok(r.essais === 2 && l.obj.copies[0].t === 'apres', '4) deux coupures réseau : l’écriture est reprise, état final cohérent');
    S.coupures = 1; let echec = false; try { await M.ecrireLigne(S, 'e0', PJ, 'u/e0', { copies: [{ id: 'a', auteur: 'e0', t: 'jamais' }] }, { obj: l.obj, versions: l.versions }, { max: 0 }); } catch (e) { echec = true; }
    const l2 = await M.lireLigne(S, 'e0', PJ, 'u/e0'); ok(echec && l2.obj.copies[0].t === 'apres', '4) coupure sans reprise : l’ancienne version reste intacte (pas d’état à moitié écrit)'); }
  /* 5) même élève sur deux appareils : conflit détecté puis fusionné, sans perte */
  { const S = creerServeur({ eleves });
    let r = await M.ecrireLigne(S, 'e0', PJ, 'u/e0', { copies: [{ id: 'a' }] }, { obj: null, versions: {} });
    const base = { obj: { copies: [{ id: 'a' }] }, versions: r.versions };
    await M.ecrireLigne(S, 'e0', PJ, 'u/e0', { copies: [{ id: 'a' }, { id: 'tel' }] }, base);                 // appareil 1
    const fusion = (b, l, c) => { const ids = new Set(c.copies.map(x => x.id)); return { copies: c.copies.concat(l.copies.filter(x => !ids.has(x.id))) }; };
    const r2 = await M.ecrireLigne(S, 'e0', PJ, 'u/e0', { copies: [{ id: 'a' }, { id: 'tablette' }] }, base, { fusion });  // appareil 2 (base périmée)
    const l = await M.lireLigne(S, 'e0', PJ, 'u/e0'); const ids = l.obj.copies.map(x => x.id).sort().join(',');
    ok(r2.essais === 1 && ids === 'a,tablette,tel', '5) deux appareils du même élève : conflit détecté, fusion, aucune perte (' + ids + ')'); }
  /* 6) comparaison : ANCIEN modèle (ligne partagée, lire-puis-écrire) : écritures perdues */
  { const S = creerServeur({ eleves }); await S.ancienEcrire(PJ, 'pilotage/p0', { copies: [] }); let perdus = 0;
    const ecrire = async uid => { const d = await S.ancienLire(PJ, 'pilotage/p0'); d.copies.push({ auteur: uid }); await S.ancienEcrire(PJ, 'pilotage/p0', d); };
    await Promise.all(eleves.map(ecrire)); const d = await S.ancienLire(PJ, 'pilotage/p0'); perdus = NB - d.copies.length;
    ok(perdus > 0, '6) témoin : avec la ligne partagée actuelle, ' + perdus + ' sauvegarde(s) d’élèves sur ' + NB + ' sont écrasées en silence'); }
  console.log(n - mauvais + '/' + n + ' vérifications réussies'); process.exit(mauvais ? 1 : 0);
})();
