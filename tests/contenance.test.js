/* Tests du classement interne et de la chaîne de contenance (lit <script id="contenanceJs"> de index.html, sans navigateur).
   Lancer : node tests/contenance.test.js */
const fs=require('fs'), path=require('path'), assert=require('assert');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const m=/<script id="contenanceJs">([\s\S]*?)<\/script>/.exec(html); if(!m){ console.error('script contenanceJs introuvable'); process.exit(1); }
const src=m[1]; global.window=global; new Function(src).call(global);
const C=global.Contenance, K=global.Classement; let n=0, bad=0;
function t(nom,fn){ n++; try{ fn(); }catch(e){ bad++; console.error('ECHEC : '+nom+' -> '+(e&&e.message)); } }
const clone=o=>JSON.parse(JSON.stringify(o));
function base(){ return {
  projet:{id:'PR1',nom:'Résidence Test'}, nextNum:20,
  batiments:[{id:'B1',nom:'Bâtiment A'},{id:'B2',nom:'Bâtiment B'}],
  niveaux:['R+0','R+1','R+0 B'], nivBat:{'R+0':'B1','R+1':'B1','R+0 B':'B2'},
  zonesChantier:[
    {id:'Z1',nom:'Z1',niveau:'R+0',parentId:null},
    {id:'Z1a',nom:'Z1a',niveau:'R+0',parentId:'Z1'},
    {id:'P1',nom:'Salon',niveau:'R+0',parentId:'Z1a',poly:{planId:'PL',pts:[[0,0],[1,0],[1,1]]}},
    {id:'P2',nom:'Cuisine',niveau:'R+0',parentId:'Z1',poly:{planId:'PL',pts:[[0,0],[1,0],[1,1]]}},
    {id:'P3',nom:'Chambre',niveau:'R+1',parentId:null,poly:{planId:'PL',pts:[[0,0],[1,0],[1,1]]}},
    {id:'PB',nom:'Hall B',niveau:'R+0 B',parentId:null,poly:{planId:'PL2',pts:[[0,0],[1,0],[1,1]]}}
  ],
  zoneFamilles:[
    {id:'F1',zoneChantierId:'P1',familleTypeId:'ft-base-sols'},
    {id:'F2',zoneChantierId:null,niveau:'R+1',familleTypeId:'ft-base-murs'},
    {id:'F3',zoneChantierId:'PB',familleTypeId:'ft-base-sols'}
  ],
  tasks:[
    {id:'T-001',quoi:'Carrelage salon',niveau:'R+0',zoneChantierId:'P1',zoneChantierIds:['P1'],zoneFamilleId:'F1',etat:'fait',photos:['x'],dependances:[],sousTaches:[{nom:'Ragréage',fait:true},{nom:'Pose',fait:true}]},
    {id:'T-002',quoi:'Plinthes salon',niveau:'R+0',zoneChantierId:'P1',zoneChantierIds:['P1','P2'],zoneFamilleId:'F1',etat:'encours',photos:[],dependances:['T-001'],sousTaches:[]},
    {id:'T-003',quoi:'Peinture niveau',niveau:'R+1',zoneChantierId:null,zoneChantierIds:[],zoneFamilleId:'F2',etat:'afaire',photos:[],dependances:[],sousTaches:[]},
    {id:'T-004',quoi:'Ouvrage libre',niveau:'',zoneChantierId:null,zoneChantierIds:[],zoneFamilleId:null,etat:'afaire',photos:[],dependances:[],sousTaches:[]},
    {id:'T-005',quoi:'Sol hall B',niveau:'R+0 B',zoneChantierId:'PB',zoneChantierIds:['PB'],zoneFamilleId:'F3',etat:'afaire',photos:[],dependances:[],sousTaches:[]},
    {id:'T-006',quoi:'Dalle R+0',niveau:'R+0',zoneChantierId:null,zoneChantierIds:[],zoneFamilleId:null,etat:'afaire',photos:[],dependances:[],sousTaches:[]},
    {id:'T-007',quoi:'Chape cuisine',niveau:'R+0',zoneChantierId:'P2',zoneChantierIds:['P2'],zoneFamilleId:null,etat:'afaire',photos:[],dependances:[],sousTaches:[]}
  ],
  interlocuteurs:[{id:'I1',familles:[{zoneFamilleId:'F1',role:'acteur'},{zoneFamilleId:'F2',role:'acteur'}]}],
  familleTypes:[{id:'ft-base-sols',nom:'Sols',estBase:true,familleBaseId:null},{id:'ft-base-murs',nom:'Murs',estBase:true},{id:'ft-9',nom:'Carrelage',familleBaseId:'ft-base-sols'},{id:'ft-x',nom:'Divers',familleBaseId:null}]
}; }
const noms=a=>a.map(x=>x.nom).join(' > ');
const mk=s=>C.sur(()=>s);

/* ---- classement ---- */
t('aucune table externe : seulement des entrées internes',()=>{ K.CLASSES.forEach(c=>{ assert.strictEqual(c.systeme,'interne'); assert.deepStrictEqual(K.valider(c),[]); }); assert(!/omniclass/i.test(JSON.stringify(K.CLASSES))); });
t('migration : familles de base classées, les autres intactes, idempotent',()=>{ const s=base(); assert(K.appliquer(s)); assert.strictEqual(s.familleTypes[0].classe.code,'EL.SOL'); assert.strictEqual(s.familleTypes[1].classe.code,'EL.MUR'); assert.strictEqual(s.familleTypes[2].classe,undefined); const a=JSON.stringify(s); assert(!K.appliquer(s)); assert.strictEqual(JSON.stringify(s),a); });
t('migration : un classement existant n’est jamais écrasé',()=>{ const s=base(); s.familleTypes[0].classe={systeme:'maison',table:'elements',code:'X1',libelle:'Mon sol',niveau:1}; K.appliquer(s); assert.strictEqual(s.familleTypes[0].classe.code,'X1'); });
t('migration : état sans familleTypes ne casse pas',()=>{ assert.strictEqual(K.appliquer({}),false); assert.strictEqual(K.appliquer(null),false); });
t('un type rattaché à une base hérite de son classement',()=>{ const s=base(); K.appliquer(s); assert.strictEqual(K.classeEffective(s.familleTypes,s.familleTypes[2]).code,'EL.SOL'); assert.strictEqual(K.classeEffective(s.familleTypes,s.familleTypes[3]),null); });
t('entrée interne sans correspondance acceptée, classement propre prioritaire',()=>{ const s=base(); K.appliquer(s); assert(K.classer(s.familleTypes[2],'EL.STRUCTURE')); assert.strictEqual(K.classeEffective(s.familleTypes,s.familleTypes[2]).code,'EL.STRUCTURE'); assert(!K.classer(s.familleTypes[2],'INCONNU')); });
t('validation du classement',()=>{ assert(K.valider(null).length); assert(K.valider({systeme:'',table:'autre',code:'',libelle:''}).length>=4); assert(K.valider({systeme:'interne',table:'espaces',code:'A',libelle:'a',niveau:0}).length===1); assert.deepStrictEqual(K.valider({systeme:'interne',table:'espaces',code:'A',libelle:'a'}),[]); });
t('correspondance facultative saisie par l’utilisateur, retirable',()=>{ const ft={id:'a'}; K.correspondre(ft,{systeme:'  Autre ',code:' 12-3 ',libelle:'Sol'}); assert.deepStrictEqual(ft.correspondance,{systeme:'Autre',code:'12-3',libelle:'Sol'}); K.correspondre(ft,{code:'',libelle:''}); assert.strictEqual(ft.correspondance,undefined); });
t('regroupement par classement : non classé à part',()=>{ const s=base(); K.appliquer(s); const g=K.parClasse(s.familleTypes); assert.strictEqual(g['EL.SOL'].types.length,2); assert.strictEqual(g['—'].types.length,1); });
t('les familles de base du dépôt (sol, mur, plafond, structure, ouverture, pièce) sont classées',()=>{ const ids=['ft-base-sols','ft-base-murs','ft-base-plafonds','ft-base-structure','ft-base-ouvertures','ft-base-pieces']; ids.forEach(i=>{ assert(K.BASES[i]); assert(K.classeDe(K.BASES[i])); assert(html.indexOf("id:'"+i+"'")>0,i); }); });

/* ---- remonter ---- */
t('remonter : ouvrage dans une pièce dans un compartiment imbriqué, jusqu’au projet',()=>{ const c=mk(base()); assert.strictEqual(noms(c.remonter('T-001').reverse()),'Résidence Test > Bâtiment A > R+0 > Z1 (compartiment)'.replace(' (compartiment)','')+' > Z1a > Salon > Carrelage salon'); });
t('remonter : types de chaque étage',()=>{ const r=mk(base()).remonter('T-001'); assert.deepStrictEqual(r.map(x=>x.type),['ouvrage','piece','compartiment','compartiment','niveau','batiment','projet']); });
t('remonter : pièce sous un seul compartiment',()=>{ assert.deepStrictEqual(mk(base()).remonter('Z:P2').map(x=>x.nom),['Cuisine','Z1','R+0','Bâtiment A','Résidence Test']); });
t('remonter : ouvrage sans pièce (rattaché au niveau)',()=>{ const r=mk(base()).remonter('T-006'); assert.deepStrictEqual(r.map(x=>x.type),['ouvrage','niveau','batiment','projet']); });
t('remonter : ouvrage sans pièce via une famille de niveau',()=>{ assert.deepStrictEqual(mk(base()).remonter('T-003').map(x=>x.nom),['Peinture niveau','R+1','Bâtiment A','Résidence Test']); });
t('remonter : ouvrage sans pièce ni niveau (rattaché au projet)',()=>{ assert.deepStrictEqual(mk(base()).remonter('T-004').map(x=>x.type),['ouvrage','projet']); });
t('remonter : pièce sans niveau (rattachée au projet)',()=>{ const s=base(); s.zonesChantier.push({id:'PX',nom:'Orpheline',niveau:'',parentId:null,poly:{}}); assert.deepStrictEqual(mk(s).remonter('Z:PX').map(x=>x.type),['piece','projet']); });
t('remonter : niveau absent de la liste mais utilisé reste navigable',()=>{ const s=base(); s.zonesChantier.push({id:'PY',nom:'Cave',niveau:'S-1',parentId:null,poly:{}}); assert.deepStrictEqual(mk(s).remonter('Z:PY').map(x=>x.type),['piece','niveau','batiment','projet']); });
t('remonter : niveau sans correspondance de bâtiment suit le premier bâtiment',()=>{ const s=base(); delete s.nivBat['R+1']; assert.strictEqual(mk(s).remonter('N:R+1')[1].nom,'Bâtiment A'); });
t('remonter : parent de zone inexistant ou en boucle ne bloque pas',()=>{ const s=base(); s.zonesChantier[1].parentId='ZZ'; assert.deepStrictEqual(mk(s).remonter('Z:Z1a').map(x=>x.type),['compartiment','niveau','batiment','projet']); const b=base(); b.zonesChantier[0].parentId='Z1a'; const r=mk(b).remonter('Z:P1'); assert(r.length<=64 && r[r.length-1].type==='projet'); });
t('remonter : identifiant inconnu = liste vide',()=>{ assert.deepStrictEqual(mk(base()).remonter('nope'),[]); });
t('remonter : bâtiments au format texte (ancien format)',()=>{ const s=base(); s.batiments=['Bât. A']; s.nivBat={}; assert.strictEqual(mk(s).remonter('N:R+0')[1].nom,'Bât. A'); });
t('chemin lisible',()=>{ assert.strictEqual(mk(base()).chemin('T-005'),'Résidence Test › Bâtiment B › R+0 B › Hall B › Sol hall B'); });
t('état suivi : l’état lu par la fonction suit l’état modifié (getter)',()=>{ let s=base(); const c=C.sur(()=>s); s=clone(s); s.tasks[0].etat='afaire'; assert.strictEqual(c.etat('T-001').etat,'afaire'); });

/* ---- descendre ---- */
t('descendre : bâtiment = tous ses niveaux, compartiments, pièces et ouvrages',()=>{ const d=mk(base()).descendre('B:B1'); const T=x=>d.filter(a=>a.type===x).map(a=>a.id).sort(); assert.deepStrictEqual(T('niveau'),['R+0','R+1']); assert.deepStrictEqual(T('compartiment'),['Z1','Z1a']); assert.deepStrictEqual(T('piece'),['P1','P2','P3']); assert.deepStrictEqual(T('ouvrage'),['T-001','T-002','T-003','T-006','T-007']); assert(!d.some(a=>a.id==='T-005')); });
t('descendre : projet = tout, y compris l’ouvrage libre',()=>{ const d=mk(base()).descendre('P:PR1'); assert.strictEqual(d.filter(a=>a.type==='ouvrage').length,7); assert.strictEqual(d.filter(a=>a.type==='batiment').length,2); });
t('descendre : compartiments imbriqués',()=>{ const d=mk(base()).descendre('Z:Z1'); assert.deepStrictEqual(d.map(x=>x.id).sort(),['P1','P2','T-001','T-002','T-007','Z1a'].sort()); });
t('descendre : ouvrage seul = rien (ou ses sous-éléments à la demande)',()=>{ const c=mk(base()); assert.deepStrictEqual(c.descendre('T-001'),[]); const d=c.descendre('T-001',{sousElements:true}); assert.deepStrictEqual(d.map(x=>x.nom),['Ragréage','Pose']); assert(d.every(x=>x.type==='sous-element')); });
t('descendre : sous-éléments listés dans un parcours complet',()=>{ const d=mk(base()).descendre('P:PR1',{sousElements:true}); assert.strictEqual(d.filter(x=>x.type==='sous-element').length,2); });
t('descendre : chaque descendant remonte bien jusqu’au nœud de départ',()=>{ const c=mk(base()); c.descendre('B:B1').forEach(x=>{ assert(c.remonter(x.key).some(a=>a.key==='B:B1'),x.key); }); });
t('descendre : ouvrage sans pièce reste sous son niveau',()=>{ assert(mk(base()).descendre('N:R+0').some(x=>x.id==='T-006')); assert(!mk(base()).descendre('Z:P1').some(x=>x.id==='T-006')); });
t('descendre : ouvrage lié à deux pièces appartient à la première seulement (pas de doublon)',()=>{ const c=mk(base()); assert(c.descendre('Z:P1').some(x=>x.id==='T-002')); assert(!c.descendre('Z:P2').some(x=>x.id==='T-002')); });
t('descendre : inconnu = vide',()=>{ assert.deepStrictEqual(mk(base()).descendre('Z:nope'),[]); });

/* ---- sélection, état ---- */
t('sélection d’un bâtiment implique tout son contenu',()=>{ const s=mk(base()).selection('B:B1'); assert.deepStrictEqual(s.batiments,['B1']); assert.deepStrictEqual(s.niveaux.sort(),['R+0','R+1']); assert.strictEqual(s.zones.length,5); assert.strictEqual(s.ouvrages.length,5); assert(s.cles.includes('B:B1')); });
t('état agrégé',()=>{ const c=mk(base()); assert.deepStrictEqual(c.etat('Z:P1'),{afaire:0,encours:1,fait:1,total:2,etat:'encours'}); assert.strictEqual(c.etat('T-001').etat,'fait'); assert.strictEqual(c.etat('Z:P2').etat,'afaire'); assert.strictEqual(c.etat('Z:P3').etat,'vide'); });
t('état : tout fait = fait ; état inconnu compte « à faire »',()=>{ const s=base(); s.tasks.forEach(x=>{ x.etat='fait'; }); assert.strictEqual(mk(s).etat('P:PR1').etat,'fait'); s.tasks[0].etat='???'; assert.strictEqual(mk(s).etat('T-001').etat,'afaire'); });
t('aperçu avant suppression',()=>{ assert.deepStrictEqual(mk(base()).apercu('B:B1'),{batiments:1,niveaux:2,zones:5,ouvrages:5}); });

/* ---- suppression en cascade et annulation ---- */
t('supprimer un bâtiment : niveaux, zones, familles, ouvrages partent ; l’autre bâtiment reste',()=>{ const s=base(), c=mk(s); const r=c.supprimer('B:B1'); assert(r.ok); assert.deepStrictEqual(r.supprime,{batiments:1,niveaux:2,zones:5,familles:3-1,ouvrages:5});
  assert.deepStrictEqual(s.batiments.map(b=>b.id),['B2']); assert.deepStrictEqual(s.niveaux,['R+0 B']); assert.deepStrictEqual(s.zonesChantier.map(z=>z.id),['PB']); assert.deepStrictEqual(s.tasks.map(x=>x.id).sort(),['T-004','T-005']); assert.deepStrictEqual(s.zoneFamilles.map(f=>f.id),['F3']); assert.strictEqual(s.nivBat['R+0'],undefined); assert.deepStrictEqual(s.interlocuteurs[0].familles,[]); });
t('supprimer : annulation exacte',()=>{ const s=base(), a=JSON.stringify(s); const r=mk(s).supprimer('B:B1'); assert.notStrictEqual(JSON.stringify(s),a); r.annuler(); assert.strictEqual(JSON.stringify(s),a); });
t('supprimer : annulation par instantané complet (comme le fait l’application)',()=>{ const s=base(), a=JSON.stringify(s); mk(s).supprimer('N:R+0'); const rest=JSON.parse(a); assert.strictEqual(JSON.stringify(rest),a); });
t('supprimer un compartiment imbriqué : sous-compartiment, pièces et ouvrages partent',()=>{ const s=base(); mk(s).supprimer('Z:Z1'); assert.deepStrictEqual(s.zonesChantier.map(z=>z.id).sort(),['P3','PB']); assert(!s.tasks.some(x=>['T-001','T-002','T-007'].includes(x.id))); assert(s.tasks.some(x=>x.id==='T-006')); });
t('supprimer un sous-compartiment seulement : le parent reste',()=>{ const s=base(); mk(s).supprimer('Z:Z1a'); assert(s.zonesChantier.some(z=>z.id==='Z1')); assert(s.zonesChantier.some(z=>z.id==='P2')); assert(!s.zonesChantier.some(z=>z.id==='P1')); });
t('supprimer une pièce : les liens des autres ouvrages vers elle sont retirés, pas les ouvrages',()=>{ const s=base(); mk(s).supprimer('Z:P2'); assert(!s.tasks.some(x=>x.id==='T-007')); assert.deepStrictEqual(s.tasks.find(x=>x.id==='T-002').zoneChantierIds,['P1']); });
t('supprimer un ouvrage : les dépendances vers lui sont retirées',()=>{ const s=base(); mk(s).supprimer('T-001'); assert.deepStrictEqual(s.tasks.find(x=>x.id==='T-002').dependances,[]); assert.strictEqual(s.tasks.length,6); });
t('supprimer un niveau : sa liste, sa correspondance et son contenu',()=>{ const s=base(); mk(s).supprimer('N:R+1'); assert.deepStrictEqual(s.niveaux,['R+0','R+0 B']); assert(!s.zonesChantier.some(z=>z.id==='P3')); assert(!s.tasks.some(x=>x.id==='T-003')); assert(!s.zoneFamilles.some(f=>f.id==='F2')); });
t('supprimer : pièce sans niveau et ouvrage orphelin',()=>{ const s=base(); s.zonesChantier.push({id:'PX',nom:'O',niveau:'',parentId:null,poly:{}}); const r=mk(s).supprimer('Z:PX'); assert(r.ok); assert(!s.zonesChantier.some(z=>z.id==='PX')); const r2=mk(s).supprimer('T-004'); assert(r2.ok); assert(!s.tasks.some(x=>x.id==='T-004')); });
t('supprimer : simulation sans modification',()=>{ const s=base(), a=JSON.stringify(s); const r=mk(s).supprimer('B:B1',{dry:true}); assert(r.ok); assert.strictEqual(JSON.stringify(s),a); });
t('supprimer : projet et inconnu refusés',()=>{ const s=base(), a=JSON.stringify(s); assert(!mk(s).supprimer('P:PR1').ok); assert(!mk(s).supprimer('Z:nope').ok); assert.strictEqual(JSON.stringify(s),a); });

/* ---- duplication ---- */
t('dupliquer un ouvrage : état remis à faire, photos et dépendances vidées, même parent',()=>{ const s=base(), c=mk(s); const r=c.dupliquer('T-002'); assert(r.ok); const nt=s.tasks.find(x=>x.id===r.maps.tache['T-002']); assert.strictEqual(nt.etat,'afaire'); assert.deepStrictEqual(nt.dependances,[]); assert.strictEqual(c.parent(r.cle).key,'Z:P1'); assert.strictEqual(s.tasks.find(x=>x.id==='T-002').etat,'encours'); assert.strictEqual(s.nextNum,21); });
t('dupliquer : ids uniques, originaux inchangés',()=>{ const s=base(); const r=mk(s).dupliquer('B:B1'); const ids=s.tasks.map(x=>x.id); assert.strictEqual(new Set(ids).size,ids.length); const zi=s.zonesChantier.map(x=>x.id); assert.strictEqual(new Set(zi).size,zi.length); const fi=s.zoneFamilles.map(x=>x.id); assert.strictEqual(new Set(fi).size,fi.length); assert(r.ok); });
t('dupliquer un bâtiment : tout le contenu est copié sous le nouveau bâtiment',()=>{ const s=base(), c=mk(s), av=mk(clone(s)).apercu('B:B1'); const r=c.dupliquer('B:B1'); assert(r.ok); assert.deepStrictEqual(c.apercu(r.cle),av); assert.strictEqual(s.batiments.length,3); assert.strictEqual(s.niveaux.length,5); assert.strictEqual(r.copies.ouvrages,5); const nb=r.cle.slice(2); assert.strictEqual(Object.keys(s.nivBat).filter(k=>s.nivBat[k]===nb).length,2); assert.deepStrictEqual(mk(s).apercu('B:B1'),av); });
t('dupliquer un bâtiment : hiérarchie conservée (compartiments imbriqués)',()=>{ const s=base(), c=mk(s); const r=c.dupliquer('B:B1'); const copiePiece=c.descendre(r.cle).find(x=>x.nom==='Salon'); assert.deepStrictEqual(c.remonter(copiePiece.key).map(x=>x.type).slice(1,4),['compartiment','compartiment','niveau']); });
t('dupliquer un niveau : nom libre, ouvrages remis à faire, ouvrage sans pièce copié',()=>{ const s=base(), c=mk(s); const r=c.dupliquer('N:R+0'); assert(r.ok); const cp=r.cle.slice(2); assert(s.niveaux.includes(cp)); assert.strictEqual(s.nivBat[cp],'B1'); const o=c.descendre(r.cle).filter(x=>x.type==='ouvrage'); assert.strictEqual(o.length,4); o.forEach(x=>assert.strictEqual(s.tasks.find(k=>k.id===x.id).etat,'afaire')); assert.strictEqual(c.etat('N:R+0').total,4); });
t('dupliquer un niveau : nom déjà pris refusé',()=>{ const s=base(); const r=mk(s).dupliquer('N:R+0',{nom:'R+1'}); assert(!r.ok); assert.strictEqual(s.niveaux.length,3); });
t('dupliquer une pièce : copie dans le même compartiment',()=>{ const s=base(), c=mk(s); const r=c.dupliquer('Z:P1'); assert.strictEqual(c.parent(r.cle).key,'Z:Z1a'); assert.strictEqual(c.apercu(r.cle).ouvrages,2); assert.strictEqual(c.noeud(r.cle).nom,'Salon (copie)'); });
t('dupliquer un compartiment imbriqué : sous-compartiment inclus',()=>{ const s=base(), c=mk(s); const r=c.dupliquer('Z:Z1'); assert.deepStrictEqual(c.apercu(r.cle),{batiments:0,niveaux:0,zones:4,ouvrages:3}); });
t('dupliquer : générateur d’identifiants fourni',()=>{ const s=base(); let i=0; const r=mk(s).dupliquer('T-001',{idGen:p=>p+'-g'+(++i)}); assert.strictEqual(r.cle,'T:T-g1'); });
t('dupliquer : projet refusé',()=>{ assert(!mk(base()).dupliquer('P:PR1').ok); });

/* ---- export ---- */
t('export d’un bâtiment : tout son contenu et rien d’autre, schéma identique',()=>{ const e=mk(base()).exporter('B:B1'); assert.deepStrictEqual(e.batiments.map(b=>b.id),['B1']); assert.deepStrictEqual(e.niveaux.sort(),['R+0','R+1']); assert.strictEqual(e.tasks.length,5); assert.strictEqual(e.zonesChantier.length,5); assert.deepStrictEqual(e.zoneFamilles.map(f=>f.id).sort(),['F1','F2']); const c2=mk(e); assert.deepStrictEqual(c2.apercu('B:B1'),{batiments:1,niveaux:2,zones:5,ouvrages:5}); });
t('export d’une pièce : garde la chaîne d’ancêtres navigable',()=>{ const e=mk(base()).exporter('Z:P1'); assert.deepStrictEqual(mk(e).remonter('T-001').map(x=>x.type),['ouvrage','piece','compartiment','compartiment','niveau','batiment','projet']); assert.strictEqual(e.tasks.length,2); });
t('export : ne modifie pas l’original et inconnu = null',()=>{ const s=base(), a=JSON.stringify(s); mk(s).exporter('B:B1'); assert.strictEqual(JSON.stringify(s),a); assert.strictEqual(mk(s).exporter('nope'),null); });
t('tables externes : refus sans licence, chargement, recherche, retrait',()=>{ const lg=[{table:'21',code:'21-01 10',libelle:'Fondations'},{table:'',code:'x',libelle:'y'}]; assert(!K.chargerTable({systeme:'ext',lignes:lg}).ok); const r=K.chargerTable({systeme:'ext',version:'1',licence:'test',lignes:lg}); assert.deepStrictEqual([r.ok,r.charge,r.rejet],[true,1,1]); assert.strictEqual(K.chercher('fondation',{systeme:'ext'}).length,1); assert(K.chercher('murs').length>=1); assert(!K.chargerTable({systeme:'interne',licence:'a',lignes:[]}).ok); assert.strictEqual(K.tablesChargees().length,1); K.retirerTable('ext'); assert.strictEqual(K.chercher('fondation').length,0); });
t('correspondance : candidats externes proposés depuis la table chargée',()=>{ K.chargerTable({systeme:'u',licence:'test',lignes:[{table:'EF',code:'EF_25',libelle:'Wall and barrier elements'},{table:'EF',code:'EF_30',libelle:'Roof, floor and paving elements'},{table:'Ss',code:'Ss_25',libelle:'Wall systems'}]}); assert.deepStrictEqual(K.proposer('EL.MUR','u').map(x=>x.code),['EF_25']); assert.deepStrictEqual(K.proposer('EL.SOL','u').map(x=>x.code),['EF_30']); assert.deepStrictEqual(K.proposer('EL.MUR','absent'),[]); K.retirerTable('u'); });
t('module local : aucun réseau, aucun accès page',()=>{ ['fetch(','XMLHttpRequest','WebSocket','document.','eval(','new Function','localStorage'].forEach(w=>assert(src.indexOf(w)<0,w)); });
t('pas de commentaire // en fin de ligne dans le module',()=>{ src.split('\n').forEach(l=>{ assert(!/(^|[^:'"\\])\/\/[^\/]/.test(l.replace(/\/\*.*?\*\//g,'')) || /^\s*\/\*/.test(l),l.slice(0,80)); }); });
console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
