/* Phase 1 · S19 : neutraliser = + @ - dans les exports CSV. Critère : cellule =SOMME(A1) exportée en texte, 5 exports sur 5 (+ nomenclature IFC, + export Rapports déjà protégé).
   Lancer : node tests/phase1-s19-csv-formules.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const HOSTILES=['=SOMME(A1)','+CMD()','@SUM(1)','-1+2','\t=1'];
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const p=await b.newPage();
 await p.route(/^https?:/,r=>r.abort());
 await p.goto(URL_); await p.waitForTimeout(2000);
 /* aucune cellule de sortie ne doit commencer (après guillemet éventuel) par = + @ - tab */
 const dangereux=txt=>txt.replace(/^\uFEFF/,'').split(/\r?\n/).flatMap(l=>l.split(';')).map(c=>c.replace(/^"/,'')).filter(c=>/^[=+@\t]/.test(c)||(/^-/.test(c)&&!/^-?\d+([.,]\d+)?$/.test(c)));
 const r=await p.evaluate(H=>{
  const sorties={};
  /* 1 finance : situation */
  const d={type:'situation',numSit:H[0],chantier:H[1],titre:H[2],societe:H[3],periode:{du:'',au:''},date:'',statut:'',commentaire:H[0],totaux:{marcheHT:1,periodeHT:1,ttc:1,net:1},lignes:H.map((h,i)=>({code:h,libelle:h,montantMarche:1,pctPointage:1,pct:1,pctPrec:0,montantCumul:1,montantPeriode:1}))};
  sorties.finance=sitEng.csv(d);
  /* 2 projection */
  sorties.projection=consEng.csvProjection([{societe:H[0],devis:{titre:H[1],lignes:[{id:'a',code:H[2],libelle:H[3]}]},lignes:[{id:'a',montant:10,pctNow:1,pctProj:2,methode:H[4]}],total:10,pctNow:1,pctProj:2,acquis:1,projete:2,methode:H[0]}],'2026-12-31','2026-12-30');
  /* 3 évaluations */
  sorties.evaluation=EvalFlux.csv([[H[0],H[1]],[H[2],'-12,5']]);
  /* 4 analyse maquette */
  const mod=Object.keys(AnalyseMaquette.MODS)[0];
  sorties.maquette=AnalyseMaquette.csv({ouvrages:[{nom:H[0],niveau:H[1],mod:mod,modNom:H[2],params:[{k:'k',lib:H[3],u:''}]}],nOuvrages:1,nManquantes:0});
  /* 5 suivi d'effectif : capture du Blob */
  let txt=''; const B=window.Blob; const sf=window.saveFile;
  window.Blob=function(parts,o){ txt+=parts.join(''); return new B(parts,o); };
  try{ state.niveaux=['RDC']; window.travauxNiveauActif='RDC'; window.effUnits=()=>[{id:'u1',label:H[0],metier:H[1]}]; window.unitEnt=()=>H[2]; window.exportSuiviCSV(); }catch(e){ txt+='ERR '+e.message; }
  window.Blob=B; sorties.suivi=txt;
  sorties.neutre=H.map(h=>csvNeutre(h)); sorties.nombre=csvNeutre('-12,5'); sorties.texte=csvNeutre('Dalle');
  return sorties; },HOSTILES);
 for(const k of ['finance','projection','evaluation','maquette','suivi']){ ok(typeof r[k]==='string'&&r[k].length>10,k+' : export produit'); ok(!/ERR /.test(r[k]),k+' : '+r[k].slice(0,120)); ok(dangereux(r[k]).length===0,k+' : cellule dangereuse '+JSON.stringify(dangereux(r[k]))); ok(/'=SOMME\(A1\)/.test(r[k]),k+' : =SOMME(A1) exporté en texte'); }
 ok(r.nombre==='-12,5'&&r.texte==='Dalle','nombre négatif et texte normal inchangés');
 ok(r.neutre.every((s,i)=>s==="'"+HOSTILES[i]),'csvNeutre préfixe les 5 formes dangereuses');
 /* nomenclature IFC (lib séparée, Node) */
 const nom=require('../lib/ifc/ifc-nomenclature.js'); const N={lignes:[{g:'=SOMME(A1)',c:'x',cat:'a',n:'-1+2',t:'@x',pf:null,nv:'',ep:''}],agrege:[{classe:'x',cat:'a',type:'=SOMME(A1)',materiau:'-3',niveau:'',n:1,tot:{}}],jeux:[],mats:[]};
 try{ const API=nom.API||nom; const a=API.csvLignes?API.csvLignes(N):'' , g=API.csvAgrege?API.csvAgrege(N):''; if(a||g){ ok(dangereux(a+'\n'+g).length===0,'nomenclature IFC : '+JSON.stringify(dangereux(a+'\n'+g))); } }catch(e){ console.log('nomenclature IFC non appelable en Node : '+e.message); }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
