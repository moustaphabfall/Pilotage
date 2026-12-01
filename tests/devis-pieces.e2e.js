/* Test navigateur des pièces de devis imbriquables : lecture d'un devis de chauffage à 6 niveaux d'imbrication, parcours en profondeur de « Validons le devis », association d'une pièce parente (héritage, le plus précis gagne), avancement qui remonte, ancien devis plat migré (aucun réseau : l'appel IA est remplacé par un double).
   Lancer : node tests/devis-pieces.e2e.js   (nécessite playwright et chromium) ; variable CAPT = dossier des captures */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); const {lecture}=require('./devis-pieces.fixture.js'); let n=0, bad=0; const CAPT=process.env.CAPT||'';
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SEED_PLAN=()=>{
 state.plans=[{id:'PL1',nom:'Plan RDC',niveau:'RDC',version:1,w:100,h:100,texts:[]},{id:'PL2',nom:'Plan R+1',niveau:'R+1',version:1,w:100,h:100,texts:[]}];
 state.zonesChantier=[{id:'ZZ',nom:'Zone générale',niveau:'RDC',parentId:null},
  {id:'Z1',nom:'Chaufferie',niveau:'RDC',parentId:'ZZ',poly:{planId:'PL1',pts:[[0,0],[.4,0],[.4,.4],[0,.4]]}},
  {id:'Z2',nom:'Chambre 1',niveau:'RDC',parentId:'ZZ',poly:{planId:'PL1',pts:[[.5,0],[.9,0],[.9,.4],[.5,.4]]}}];
 const T=(id,quoi,niv,z,etat,pct)=>({id,quoi,niveau:niv,etat:etat||'afaire',pct:pct,zoneChantierId:z});
 state.tasks=[T('T1','Chaudière gaz','RDC','Z1','fait'),T('T2','Raccordements hydrauliques','RDC','Z1','encours',50),T('T3','Radiateur chambre 1','RDC','Z2','afaire'),T('T4','Radiateur chambre 2','RDC','Z2','afaire')];
 state.assoc=undefined; persist();
};
const SEED_PLAT=()=>{
 const L=(id,niv,titre,sous,presta,lib,qte,pu)=>({id,code:'',libelle:lib,qte:String(qte),unite:'u',pu:String(pu),montant:'',liens:[],bat:'Bâtiment A',niveau:niv,titre:titre,sousTitre:sous,prestation:presta,valid:'valide'});
 state.finDocs=(state.finDocs||[]).filter(d=>d.type!=='devis');
 state.finDocs.push({id:'FIN-OLD',type:'devis',numero:1,titre:'Ancien devis plat',societe:'Chauffage Dupont',date:'2026-10-12',montant:0,cond:{tva:null,retenue:null,avance:null},lignes:[
  L('G1','','Production','Local technique','Échangeur','Échangeur à plaques',1,3000),
  L('G2','RDC','Distribution','Émission','Radiateurs','Radiateur acier',4,250),
  L('G3','RDC','Distribution','Émission','Réseau','Tube multicouche',60,10)]});
 state.assoc={niveaux:{},pieces:{'FIN-OLD':{'RDC|Émission':'Z2','|Local technique':'Z1'}},fold:{}}; persist();
};
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1200);
  await p.evaluate((lec)=>{ window.__corps=[]; window.__lec=lec; window.dimIaCall=function(c){ window.__corps.push(JSON.parse(JSON.stringify(c))); return Promise.resolve({resp:{ok:true},j:{data:window.__lec}}); }; },lecture);
  return {p,errs};
 }
 const kind=p=>p.evaluate(()=>{ const t=document.querySelector('#dvlPage .dvlKind'); return t?t.innerText:''; });
 const nomStep=p=>p.evaluate(()=>{ const e=document.querySelector('#dvlPage .dvlBig'); return e?(e.value!==undefined&&e.tagName==='INPUT'?e.value:e.innerText):''; });
 const clic=(p,a)=>p.click('#dvlPage [data-dvl="'+a+'"]');
 const aclic=(p,k,id)=>p.click('#ascPage [data-a="pick"][data-k="'+k+'"][data-id="'+id+'"]');
 const cleP=(p,nom)=>p.evaluate(nom=>{ const d=state.finDocs.filter(x=>x.type==='devis'&&x.lecture)[0]; return window.pieceEng.arbre(d.lignes)&&(function f(x){ for(const i of x.items){ if(i.n){ if(i.n.nom===nom) return i.n.cle; const r=f(i.n); if(r) return r; } } return null; })(window.pieceEng.arbre(d.lignes)); },nom);
 const lignesL=(p,nomL)=>p.evaluate(nomL=>{ const d=state.finDocs.filter(x=>x.type==='devis'&&x.lecture)[0]; return d.lignes.filter(l=>l.libelle===nomL).map(l=>({liens:l.liens.map(k=>k.tid).join(),h:(l.liensHerites||[]).map(k=>k.tid).join()})); },nomL);
 const sansDefil=(p,sel)=>p.evaluate(sel=>{ const r=document.querySelector(sel); const bad=[]; [r].concat([].slice.call(r.querySelectorAll('*'))).forEach(e=>{ const cs=getComputedStyle(e); if(e.scrollWidth>e.clientWidth+1&&cs.overflowX!=='hidden'&&cs.overflowX!=='auto'&&cs.overflowX!=='scroll') bad.push(e.className+':'+e.scrollWidth+'>'+e.clientWidth); }); if(r.scrollWidth>r.clientWidth+1) bad.push('racine'); return bad.slice(0,4); },sel);
 const cibles=(p,sel)=>p.evaluate(sel=>{ const r=document.querySelector(sel), m=[]; [].forEach.call(r.querySelectorAll('button,select,input:not([type=checkbox]),label.dvlCk'),e=>{ const q=e.getBoundingClientRect(); if(q.width>0&&q.height>0&&(q.height<43.5||q.width<43.5)) m.push((e.dataset.a||e.dataset.dvl||e.tagName)+':'+Math.round(q.width)+'x'+Math.round(q.height)); }); return m; },sel);
 /* 1. lecture de l'arbre et parcours en profondeur */
 let {p,errs}=await neuf(1100);
 await p.evaluate(()=>{ const f=new File([new Uint8Array([37,80,68,70,45,49])],'devis-chauffage-arbre.pdf',{type:'application/pdf'}); window.dvlApresDepot(f,'G-arbre'); }); await p.waitForTimeout(800);
 await p.click('#miniPromptOkBtn'); await p.waitForTimeout(500);
 ok(await p.evaluate(()=>!!document.getElementById('dvlPage')),'page « Validons le devis » ouverte sur un devis en arbre');
 ok(/BÂTIMENT/i.test(await kind(p))&&(await nomStep(p))==='Bâtiment A','première étape : le bâtiment cité par le devis');
 const vus=[]; let guard=0;
 while(guard++<60){ const k=await kind(p); if(/RÉCAPITULATIF/i.test(k)) break; const feu=await p.evaluate(()=>!!document.querySelector('#dvlPage [data-dvl="valider"]')); vus.push((feu?'F:':'N:')+await nomStep(p)); if(feu){ if(vus.length===6){ ok(await p.evaluate(()=>document.querySelectorAll('#dvlPage [data-lg]').length)===2,'étape Hydraulique : ses deux lignes regroupées'); ok(await p.evaluate(()=>document.querySelectorAll('#dvlPage .dvlCrumb span').length)===5,'fil d’Ariane : cinq pièces parentes'); ok(await p.evaluate(()=>[].map.call(document.querySelectorAll('#dvlPage .dvlBtns .dvlBt'),x=>x.innerText).join('|'))==='Passer à la suivante|Valider tout','boutons : Passer à la suivante, Valider tout'); } await clic(p,'valider'); } else await clic(p,'suivant'); }
 ok(vus.join(' / ')==='N:Bâtiment A / N:Production / N:Chaufferie / N:Chaudière gaz / N:Raccordements / F:Hydraulique / F:Lignes du devis / F:Lignes du devis / N:RDC / N:Distribution / F:Réseau hydraulique / N:Émission / F:Radiateurs / N:R+1 / N:Distribution / N:Émission / F:Radiateurs','parcours en profondeur dans l’ordre du devis : '+vus.join(' / '));
 ok(/RÉCAPITULATIF/i.test(await kind(p)),'récapitulatif atteint');
 await clic(p,'final'); await p.waitForTimeout(300);
 const d=await p.evaluate(()=>{ const x=state.finDocs.filter(y=>y.type==='devis')[0]; return {l:x.lignes.length,prof:Math.max.apply(null,x.lignes.map(l=>l.chemin.length)),v:x.lignes.filter(l=>l.valid==='valide'||l.valid==='modifie').length,tot:x.montant,sit:window.sitEng.totalDevis(x),str:x.structure[0].enfants.length}; });
 ok(d.l===11&&d.prof===6&&d.v===11&&d.tot===d.sit&&d.str===3,'devis enregistré avec son arbre : '+JSON.stringify(d));
 ok(errs.length===0,'aucune erreur de page (lecture) : '+errs.join(' ; '));
 /* 2. association : une pièce parente se lie, ses lignes en héritent, le plus précis gagne, l'avancement remonte */
 await p.evaluate(SEED_PLAN); const id=await p.evaluate(()=>state.finDocs.filter(x=>x.type==='devis'&&x.lecture)[0].id);
 await p.evaluate(i=>window.assocOpen(i),id); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>document.querySelectorAll('#ascPage [data-k="ligne"]').length)===11,'les onze lignes sont dans l’arbre');
 ok(await p.evaluate(()=>{ let m=0; [].forEach.call(document.querySelectorAll('#ascPage [data-c="d"] .ascNode'),e=>{ let k=0, x=e; while(x&&x.id!=='ascPage'){ if(x.classList&&x.classList.contains('ascNode')) k++; x=x.parentElement; } m=Math.max(m,k); }); return m; })>=6,'arbre pliable à six niveaux d’imbrication');
 ok(await p.evaluate(()=>document.querySelectorAll('#ascPage [data-c="d"] .ascArw').length)>=10,'chaque pièce a son petite flèche');
 const cProd=await cleP(p,'Production'), cRac=await cleP(p,'Raccordements'), cHyd=await cleP(p,'Hydraulique');
 await aclic(p,'groupe',cProd); ok(/Pièce du devis choisie/.test(await p.evaluate(()=>document.querySelector('#ascPage .ascHint').innerText)),'pièce du devis choisie');
 await aclic(p,'ouvrage','T1'); ok(await p.evaluate(()=>{ const x=state.finDocs.filter(y=>y.type==='devis')[0]; return Object.keys(x.liensPieces||{}).length===1; }),'lien posé sur la pièce parente');
 ok((await lignesL(p,'Fourniture chaudière gaz à condensation'))[0].h==='T1'&&(await lignesL(p,'Tube multicouche DN20'))[0].h==='','les lignes de la pièce héritent, les autres non');
 ok(await p.evaluate(()=>[].filter.call(document.querySelectorAll('#ascPage [data-k="ligne"]'),e=>/Hérité/.test(e.innerText)).length)===5,'badge « Hérité » sur les cinq lignes');
 /* le plus précis gagne : lien propre sur une pièce enfant puis sur une ligne */
 await p.click('#ascPage [data-a="desel"]'); await aclic(p,'groupe',cHyd); await aclic(p,'ouvrage','T2');
 ok((await lignesL(p,'Raccord départ'))[0].h==='T2'&&(await lignesL(p,'Évacuation fumées'))[0].h==='T1','pièce enfant avec son propre lien : le plus précis gagne');
 await p.click('#ascPage [data-a="desel"]'); await aclic(p,'ligne',await p.evaluate(()=>state.finDocs.filter(y=>y.type==='devis')[0].lignes.filter(l=>l.libelle==='Mise en service')[0].id)); await aclic(p,'ouvrage','T3');
 ok((await lignesL(p,'Mise en service'))[0].liens==='T3','une ligne a son propre lien');
 /* avancement : T1 fait (100 %), T2 à 50 %, T3 à 0 % */
 const av=await p.evaluate(()=>{ const x=state.finDocs.filter(y=>y.type==='devis')[0]; const a=window.assocEng.avancement(x,id=>{ const t=taskById(id); return t?tPct(t):null; }); const f=(L,nom)=>{ for(const q of L){ if(q.nom===nom) return q; const r=f(q.enfants,nom); if(r) return r; } return null; }; return {tot:a.pct,prod:f(a.noeuds,'Production').pct,hyd:f(a.noeuds,'Hydraulique').pct,cha:f(a.noeuds,'Chaudière gaz').pct,rdc:f(a.noeuds,'RDC').pct}; });
 ok(av.hyd===50&&av.prod>50&&av.prod<100&&av.rdc===0&&av.tot>0&&av.tot<av.prod,'avancement qui remonte jusqu’au devis : '+JSON.stringify(av));
 ok(await p.evaluate(()=>/\d+(,\d)? %/.test(document.querySelector('#ascPage [data-c="d"] h3').innerText)),'avancement du devis affiché');
 if(CAPT) await p.screenshot({path:CAPT+'/PIECES-asso-1100.png'});
 /* délier la pièce parente : les lignes redeviennent libres, les liens propres restent */
 await p.click('#ascPage [data-a="desel"]'); await aclic(p,'groupe',cProd); await aclic(p,'ouvrage','T1'); await p.waitForTimeout(100);
 ok((await lignesL(p,'Évacuation fumées'))[0].h===''&&(await lignesL(p,'Mise en service'))[0].liens==='T3'&&(await lignesL(p,'Raccord départ'))[0].h==='T2','lien de la pièce parente défait, autres liens intacts');
 /* pièce du projet associée à une pièce parente */
 await p.click('#ascPage [data-a="desel"]'); await aclic(p,'groupe',cProd); await aclic(p,'piece','Z1');
 ok(await p.evaluate(c=>state.assoc.pieces[state.finDocs.filter(y=>y.type==='devis')[0].id][c]==='Z1',cProd)&&await p.evaluate(()=>/\d+(,\d)? %/.test(document.querySelector('#ascPage [data-k="piece"][data-id="Z1"]').innerText)),'pièce du projet ↔ pièce parente du devis, avancement affiché');
 ok(errs.length===0,'aucune erreur de page (association) : '+errs.join(' ; '));
 /* le brouillon persiste : rechargement des données */
 ok(await p.evaluate(()=>{ const c=JSON.parse(JSON.stringify(state.finDocs.filter(y=>y.type==='devis')[0])); return window.sitEng.lignePct(c.lignes.filter(l=>l.libelle==='Raccord départ')[0],id=>{ const t=taskById(id); return t?tPct(t):null; }).pct===50; }),'les liens hérités survivent à l’enregistrement');
 /* 3. ancien devis plat migré sans perte */
 ({p,errs}=await neuf(1100)); await p.evaluate(SEED_PLAN); await p.evaluate(SEED_PLAT);
 await p.evaluate(()=>window.assocOpen('FIN-OLD')); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>document.querySelectorAll('#ascPage [data-k="ligne"]').length)===3,'ancien devis plat : trois lignes dans l’arbre');
 const mig=await p.evaluate(()=>Object.keys(state.assoc.pieces['FIN-OLD']).sort().join('|'));
 ok(mig==='p:Bâtiment A›Production›Local technique|p:Bâtiment A›RDC›Distribution›Émission','anciennes clés de pièces traduites : '+mig);
 ok(await p.evaluate(()=>/Chambre 1/.test(document.querySelector('#ascPage [data-k="groupe"][data-id="p:Bâtiment A›RDC›Distribution›Émission"]').innerText)),'ancienne association de pièce toujours visible');
 await p.evaluate(()=>{ window.assocOpen('FIN-OLD'); }); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>state.finDocs.filter(d=>d.id==='FIN-OLD')[0].lignes.every(l=>!l.chemin&&l.liens.length===0)),'ancien devis : lignes intactes, rien ajouté');
 /* l'ancien devis peut aussi recevoir un lien sur sa pièce parente */
 await aclic(p,'niveau','RDC'); await aclic(p,'ouvrage','T3'); ok(await p.evaluate(()=>{ const d=state.finDocs.filter(x=>x.id==='FIN-OLD')[0]; return d.lignes.filter(l=>(l.liensHerites||[]).length).length===2; }),'ancien devis : lien posé sur le niveau, ses deux lignes en héritent');
 ok(errs.length===0,'aucune erreur de page (ancien devis) : '+errs.join(' ; '));
 /* 4. tailles d'écran : pas de défilement horizontal, cibles de 44 px, au plus trois boutons par ligne */
 for(const [w,h] of [[360,740],[390,800],[820,1000],[1100,900],[1440,900]]){
  ({p,errs}=await neuf(w,h));
  await p.evaluate(()=>{ const r=window.DevisLecture.normaliser(window.__lec); window.dvlTest.ouvrir(window.dvlTest.creer({docId:'G1',nom:'d.pdf'},r).id); });
  for(let i=0;i<5;i++) await clic(p,'suivant');
  const m1=await p.evaluate(()=>{ const r=document.querySelector('#dvlPage'); return {rows:Math.max.apply(null,[].map.call(r.querySelectorAll('.dvlBtns'),g=>g.children.length))}; });
  ok((await sansDefil(p,'#dvlPage')).length===0,'validation : pas de défilement horizontal à '+w+' '+JSON.stringify(await sansDefil(p,'#dvlPage')));
  ok((await cibles(p,'#dvlPage')).length===0,'validation : cibles de 44 px à '+w+' '+(await cibles(p,'#dvlPage')).join(','));
  ok(m1.rows<=3,'validation : au plus trois boutons par ligne à '+w);
  if(CAPT) await p.screenshot({path:CAPT+'/PIECES-valid-'+w+'.png'});
  await p.evaluate(SEED_PLAN); await p.evaluate(()=>{ const r=window.DevisLecture.normaliser(window.__lec); const br={devis:r.devis,etat:window.DevisLecture.etatVide(),source:{docId:'G1'}}; const doc=window.DevisLecture.construire(br,{uid:p=>p+Math.random().toString(36).slice(2,6),numero:9,today:'2026-11-30'}); doc.id='FIN-W'; state.finDocs.push(doc); persist(); window.dvlOuvrir&&0; const x=document.getElementById('dvlPage'); if(x) x.remove(); window.assocOpen('FIN-W'); }); await p.waitForTimeout(300);
  const cp=await p.evaluate(()=>{ const d=state.finDocs.filter(x=>x.id==='FIN-W')[0]; let c=null; (function f(x){ x.items.forEach(i=>{ if(c||!i.n) return; if(i.n.nom==='Production') c=i.n.cle; else f(i.n); }); })(window.pieceEng.arbre(d.lignes)); return c; });
  if(w<900){ await p.click('#ascPage [data-a="tab"][data-t="d"]'); }
  await aclic(p,'groupe',cp); if(w<900) await p.click('#ascPage [data-a="tab"][data-t="p"]'); await aclic(p,'ouvrage','T1');
  ok(await p.evaluate(()=>Object.keys(state.finDocs.filter(x=>x.id==='FIN-W')[0].liensPieces).length)===1,'lien de pièce créé à '+w);
  if(w<900) await p.click('#ascPage [data-a="tab"][data-t="d"]');
  ok((await sansDefil(p,'#ascPage')).length===0,'association : pas de défilement horizontal à '+w+' '+JSON.stringify(await sansDefil(p,'#ascPage')));
  const ci=await p.evaluate(()=>{ const r=document.getElementById('ascPage'), m=[]; [].forEach.call(r.querySelectorAll('button,select,input'),e=>{ const q=e.getBoundingClientRect(); if(q.width>0&&q.height>0&&(q.height<43.5||q.width<43.5)) m.push((e.dataset.a||e.tagName)+':'+Math.round(q.width)+'x'+Math.round(q.height)); }); return m; }); ok(ci.length===0,'association : cibles de 44 px à '+w+' '+ci.join(','));
  ok(await p.evaluate(()=>Math.max.apply(null,[0].concat([].map.call(document.querySelectorAll('#ascPage .ascBtns'),g=>g.children.length))))<=3,'association : au plus trois boutons par ligne à '+w);
  /* flèche : masque puis réaffiche une pièce */
  const k0=await p.evaluate(()=>document.querySelector('#ascPage [data-c="d"] .ascNodeH .ascArw').dataset.k); await p.click('#ascPage .ascArw[data-k="'+k0+'"]'); ok(await p.evaluate(k=>document.querySelector('#ascPage .ascArw[data-k="'+k+'"]').getAttribute('aria-pressed'),k0)==='false','flèche : pièce masquée à '+w); await p.click('#ascPage .ascArw[data-k="'+k0+'"]'); ok(await p.evaluate(k=>document.querySelector('#ascPage .ascArw[data-k="'+k+'"]').getAttribute('aria-pressed'),k0)==='true','flèche : pièce réaffichée à '+w);
  if(CAPT) await p.screenshot({path:CAPT+'/PIECES-asso-'+w+'.png'});
  await p.emulateMedia({colorScheme:'dark'}); await p.evaluate(()=>{ document.documentElement.setAttribute('data-theme','dark'); }); if(CAPT&&w!==1440) await p.screenshot({path:CAPT+'/PIECES-asso-'+w+'-sombre.png'});
  ok(errs.length===0,'aucune erreur de page à '+w+' : '+errs.join(' ; '));
  await p.close();
 }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
