/* Tests unitaires du module de dépôt de document (sans navigateur) : DXF, nature du fichier, types sans doublon, état « sans devis / sans ouvrage », pièce jointe, conversion possible.
   Lancer : node tests/depot-document.test.js */
const fs=require('fs'), path=require('path'), vm=require('vm'), assert=require('assert');
const noop=()=>{};
const win={dimT:s=>s,setTimeout:noop,addEventListener:noop};
global.state={ged:[],documents:[],plans:[],tasks:[],finDocs:[],typesDocPerso:{}};
const types={CEA:['Plan d’étage','Plan de calepinage','Fiche technique'],GO:['Plan de coffrage','Note de calcul']};
win.lotsApi={TYPES:types,FAM:[['CEA','a','Corps d’état architecturaux','x'],['GO','b','Gros œuvre','y']],ensure:()=>[{nom:'Cloisons',famille:'CEA'},{nom:'Béton',famille:'GO'}],famOf:()=>'CEA'};
win.IFC_TYPES_MAQUETTE=['Maquette IFC','Maquette DWFX'];
const ctx={window:win,document:{addEventListener:noop,getElementById:()=>null,createElement:()=>({}),head:{appendChild:noop}},setTimeout:noop,console,state,persist:noop,finAll:()=>state.finDocs,File:class{},Blob:class{},URL:{createObjectURL:()=>''},fetch:noop,navigator:{}};
ctx.window=win; Object.assign(win,ctx); vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','lib','depot-document.js'),'utf8'),ctx);
const D=ctx.window.depotDocument; let n=0; const t=(m,f)=>{ f(); n++; };
t('DXF',()=>{ const r=D.analyserDxf('0\nSECTION\n2\nENTITIES\n0\nLINE\n10\n0\n20\n0\n11\n10\n21\n5\n0\nCIRCLE\n10\n5\n20\n5\n40\n2\n0\nARC\n10\n0\n20\n0\n40\n3\n50\n0\n51\n90\n0\nTEXT\n10\n1\n20\n1\n40\n2\n1\nA1\n0\nENDSEC\n0\nEOF\n'); assert.strictEqual(r.ents.length,4); assert.strictEqual(r.b.x1,10); });
t('type de lecture',()=>{ assert.strictEqual(D.typeLecture('a.pdf',''),'pdf'); assert.strictEqual(D.typeLecture('a.PNG',''),'image'); assert.strictEqual(D.typeLecture('a.dxf',''),'dxf'); assert.strictEqual(D.typeLecture('a.ifc',''),'maquette'); assert.strictEqual(D.typeLecture('a.docx',''),'office'); assert.strictEqual(D.typeLecture('a.mp4',''),'video'); assert.strictEqual(D.typeLecture('a.xyz',''),'inconnu'); });
t('nature',()=>{ assert.strictEqual(D.natureFichier({name:'x.ifc'},''),'maquette'); assert.strictEqual(D.natureFichier({name:'Plan RDC.pdf',type:'application/pdf'},''),'plan'); assert.strictEqual(D.natureFichier({name:'cr.pdf',type:'application/pdf'},''),'autre'); assert.strictEqual(D.natureFichier({name:'cr.pdf',type:'application/pdf'},'Plan de coffrage'),'plan'); assert.strictEqual(D.natureFichier({name:'a.dxf'},''),'plan'); });
t('création d’ouvrages possible ?',()=>{ assert.ok(D.peutLireOuvrages({name:'a.pdf'},'plan').ok); assert.ok(!D.peutLireOuvrages({name:'a.dxf'},'plan').ok); assert.ok(!D.peutLireOuvrages({name:'a.pdf'},'autre').ok&&/n’est pas un plan/.test(D.peutLireOuvrages({name:'a.pdf'},'autre').raison)); assert.ok(!D.peutLireOuvrages({name:'a.rvt'},'maquette').ok); });
t('types sans doublon',()=>{ assert.strictEqual(JSON.stringify(D.typesPour('plan','CEA')),JSON.stringify(['Plan d’étage','Plan de calepinage'])); assert.ok(D.ajouterType('plan','CEA','plan de calepinage').doublon); const r=D.ajouterType('plan','CEA','Plan de teintes'); assert.ok(r.ok&&!r.doublon); assert.ok(D.typesPour('plan','CEA').includes('Plan de teintes')); assert.strictEqual(types.CEA.filter(x=>x==='Plan de teintes').length,1); D.ajouterType('plan','CEA','Plan de teintes'); assert.strictEqual(types.CEA.filter(x=>x==='Plan de teintes').length,1); assert.ok(!D.ajouterType('plan','CEA','a').ok); assert.ok(D.ajouterType('maquette','','Maquette structure').ok); assert.ok(D.typesPour('maquette','').includes('Maquette structure')); assert.ok(!D.ajouterType('plan','','Plan X').ok); });
t('état d’un document',()=>{ state.plans=[{id:'P1'}]; state.ged=[{id:'G1',type:'Plan de repérage',nom:'p',planId:'P1'},{id:'G2',type:'Compte rendu',nom:'c'}];
 let e=D.etat('G1'); assert.ok(e.applicable&&e.sansDevis&&e.sansOuvrage&&e.titre==='Aucun devis associé et aucun ouvrage associé');
 state.ged[0].devisIds=['D1']; e=D.etat('G1'); assert.ok(!e.sansDevis&&e.sansOuvrage&&e.titre==='Aucun ouvrage associé');
 state.tasks=[{id:'T1',pos:{planId:'P1'}}]; e=D.etat('G1'); assert.ok(!e.sansDevis&&!e.sansOuvrage&&e.titre===''); assert.strictEqual(D.marqueur('G1'),'');
 state.ged[0].devisIds=[]; state.finDocs=[{id:'D9',type:'devis',lignes:[{id:'l',liens:[{tid:'T1'}]}]}]; assert.ok(!D.etat('G1').sansDevis,'un devis relié à un ouvrage du plan compte');
 state.tasks=[]; state.finDocs=[]; assert.ok(/class="dpm"/.test(D.marqueur('G1'))&&/Aucun devis associé et aucun ouvrage associé/.test(D.marqueur('G1')));
 assert.ok(!D.etat('G2').applicable&&D.marqueur('G2')===''); assert.ok(/sans ouvrage associé ou sans devis/.test(D.legende())); });
t('pièce jointe et conversion',()=>{ state.ged=[{id:'A',type:'',nom:'x',fichier:{data:'data:application/pdf;base64,AA',name:'a.pdf',type:'application/pdf'}},{id:'B',type:'',nom:'y',fichier:{id:'u1',name:'b.png',type:'image/png'}},{id:'C',type:'',nom:'z',fichier:{id:'u2',name:'c.docx'}},{id:'E',type:'',nom:'e'}];
 assert.ok(D.aPieceJointe('A')&&D.convertible('A')); assert.ok(D.convertible('B')); assert.ok(D.aPieceJointe('C')&&!D.convertible('C')); assert.ok(!D.aPieceJointe('E')); });
t('explication du bouton',()=>{ state.ged=[{id:'G2',type:'Compte rendu',nom:'c'}]; assert.ok(/n’est pas un plan/.test(D.pourquoi(['G2']))); assert.ok(/Cochez/.test(D.pourquoi([]))); });
console.log(n+' groupes de tests unitaires OK');
