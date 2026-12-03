/* Test navigateur du bouton « Créer des pièces, des ouvrages et lier à un devis » : registre des parcours (plan, devis, type inconnu), reprise, retraitement, traiter plus tard, boutons de la liste des documents et des ouvrages.
   Lancer : node tests/creer-lier.e2e.js   (nécessite playwright et chromium) ; variable CAPT = dossier des captures */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0; const CAPT=process.env.CAPT||'';
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SEED=()=>{
 const L=(id,niv,titre,sous,presta,lib,qte,pu,x)=>Object.assign({id,code:'',libelle:lib,qte:String(qte||1),unite:'u',pu:String(pu||100),montant:'',liens:[],bat:'Bâtiment A',niveau:niv,titre,sousTitre:sous,prestation:presta,valid:'valide'},x||{});
 state.finDocs=(state.finDocs||[]).filter(d=>d.type!=='devis');
 state.finDocs.push({id:'FIN-T',type:'devis',numero:1,titre:'Chauffage',societe:'Chauffage Dupont',date:'2026-10-12',montant:0,cond:{tva:null,retenue:null,avance:null},lignes:[
  L('G1','','Production','Chaufferie','Chaudière','Chaudière gaz à condensation'),
  L('G2','RDC','Distribution','Émission','Radiateurs','Radiateur acier 600x1000',6,210),
  L('G3','RDC','Distribution','Émission','Radiateurs','Robinet thermostatique',6,38.5),
  L('G4','R+1','Distribution','Émission','Radiateurs','Radiateur acier 600x1000',8,210),
  L('G5','RDC','Distribution','Émission','Divers','Ligne contestée',1,500,{conteste:true,valid:'conteste'}),
  L('G6','RDC','Distribution','Réseau','Colonnes','Tube multicouche DN20',60,14.5)]});
 const W=1000,H=700, svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 700" width="1000" height="700"><rect width="1000" height="700" fill="#fff"/><rect x="40" y="40" width="920" height="620" fill="none" stroke="#111" stroke-width="8"/></svg>';
 state.plans=[{id:'PL1',nom:'Plan chauffage RDC',niveau:'RDC',version:1,w:W,h:H,src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg),texts:[]}];
 state.zonesChantier=[]; state.tasks=[]; state.assoc=undefined; state.plansLecture=null; state.batiments=[{id:'B1',nom:'Bâtiment 1'}]; state.niveaux=[]; state.nivBat={}; persist();
};
const sn=(x,y)=>[Math.round(x/1000*10000)/10000,Math.round(y/700*10000)/10000];
const LEC=()=>({message:'Plan de chauffage lu.',lecture:{niveaux:[{nom:'RDC',cote_cm:0,batiment:'Bâtiment A'}],batiment:'Bâtiment A',
 cotes_lues:[{p1:{x:sn(40,690)[0],y:sn(40,690)[1]},p2:{x:sn(960,690)[0],y:sn(960,690)[1]},longueur_cm:1104,libelle:'Longueur'},{p1:{x:sn(14,40)[0],y:sn(14,40)[1]},p2:{x:sn(14,660)[0],y:sn(14,660)[1]},longueur_cm:744,libelle:'Largeur'}],
 pieces:[{nom:'Séjour',polygone:[sn(44,44),sn(516,44),sn(516,396),sn(44,396)]},{nom:'Chambre',polygone:[sn(44,404),sn(396,404),sn(396,656),sn(44,656)]}],
 circulations:[{nom:'Couloir',type_circulation:'couloir',polygone:[sn(520,44),sn(956,44),sn(956,200),sn(520,200)]}],
 pastilles:[
  {nom:'Radiateur séjour',type:'radiateur',lot:'cvc',forme:'rectangle',x:sn(300,60)[0],y:sn(300,60)[1],dimensions_cm:{largeur:100,profondeur:10},piece:'Séjour',confiance:'haute',ligne_id:'G2'},
  {nom:'Radiateur chambre',type:'radiateur',lot:'cvc',forme:'rectangle',x:sn(200,640)[0],y:sn(200,640)[1],dimensions_cm:{largeur:80,profondeur:10},piece:'Chambre',confiance:'moyenne',ligne_id:'G2'},
  {nom:'Robinet séjour',type:'autre',lot:'cvc',forme:'cercle',x:sn(330,60)[0],y:sn(330,60)[1],dimensions_cm:{diametre:10},piece:'Séjour',confiance:'faible',ligne_id:'G3'},
  {nom:'Radiateur sans ligne sûre',type:'radiateur',lot:'cvc',forme:'rectangle',x:sn(100,500)[0],y:sn(100,500)[1],dimensions_cm:{largeur:60,profondeur:10},piece:'Chambre',confiance:'moyenne',ligne_id:'G5'},
  {nom:'Détecteur sans ligne',type:'detecteur',lot:'cvc',forme:'cercle',x:sn(600,120)[0],y:sn(600,120)[1],dimensions_cm:{diametre:12},confiance:'moyenne'}]}});
(async()=>{
 const NOM='Créer des pièces, des ouvrages et lier à un devis';
 const b=await chromium.launch({args:['--no-sandbox']});
 const DBL=l=>{ window.__corps=[]; window.__mode='ok'; window.__lec=l; window.dimIaCall=function(c){ window.__corps.push(JSON.parse(JSON.stringify(c))); return Promise.resolve({resp:{ok:true},j:{data:JSON.parse(JSON.stringify(window.__lec))}}); }; window.__appels=[]; window.dvlLireDoc=function(id){ window.__appels.push(['lire',id]); }; };
 async function neuf(w,h){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>{ try{ localStorage.setItem('planLectureAncienne','1'); }catch(e){} }); /* ces tests vérifient l'ancienne lecture, conservée en repli explicite ; la lecture par défaut est couverte par plan-traiter.e2e.js */ await p.goto(URL_); await p.waitForTimeout(1200); await p.evaluate(SEED); await p.evaluate(DBL,LEC());
  await p.evaluate(()=>{ state.plans.push(Object.assign({},state.plans[0],{id:'PL2',nom:'Plan chauffage R+1',niveau:'R+1'})); gedSyncPlans(); state.documents=state.documents||[]; state.documents.push({id:'DV1',nom:'Devis chauffage Dupont',docType:'Devis',niveau:'RDC',discipline:'Architecture',phase:'EXE',emetteur:'Dupont',etat:'aemettre',indice:'0',date:'2026-10-01'},{id:'DX1',nom:'Compte rendu de réunion',docType:'Compte-rendu',niveau:'RDC',discipline:'Architecture',phase:'EXE',emetteur:'X',etat:'aemettre',indice:'0',date:'2026-10-02'}); persist(); window.__dbRender(); const d=document.getElementById('pjDb'); d.classList.add('on'); const m=d.querySelector('[data-mode="etude"]'); if(m) m.click(); window.__dbRender(); });
  await p.waitForTimeout(300); await p.evaluate(()=>{ const d=document.getElementById('pjDb'); const m=d.querySelector('[data-mode="etude"]'); if(m&&!document.body.classList.contains('pj-etude')) m.click(); }); await p.waitForTimeout(200);
  return {p,errs};
 }
 const sel=(p,ids)=>p.evaluate(ids=>{ const d=document.getElementById('pjDb'); d.querySelectorAll('tbody tr[data-did] .pjd-ck:checked').forEach(c=>c.click()); ids.forEach(i=>{ const c=d.querySelector('tr[data-did="'+i+'"] .pjd-ck'); if(c&&!c.checked) c.click(); }); },ids);
 const bt=p=>p.evaluate(()=>[].map.call(document.querySelectorAll('#pjDb [data-dact="creerlier"]'),e=>({dis:e.disabled||e.getAttribute('aria-disabled')==='true',w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,nom:e.closest('.pjd-clw').querySelector('.pjd-cll').firstChild.textContent,bar:!!e.closest('.pjd-clbar'),sel:!!e.closest('.pjd-selbar')})));
 const clic=(p,a,id)=>p.click('#pdPage [data-a="'+a+'"]'+(id?'[data-id="'+id+'"]':''));
 const step=p=>p.evaluate(()=>window.pdTest.etat()&&window.pdTest.etat().step);
 const rec=p=>p.evaluate(()=>(state.depotsPlan||[]).map(r=>({p:r.planId,a:!!r.attente,s:r.step})));
 const ids=await (async()=>{ const {p,errs}=await neuf(1100); const r=await p.evaluate(()=>({g1:state.ged.filter(x=>x.planId==='PL1')[0].id,g2:state.ged.filter(x=>x.planId==='PL2')[0].id})); /* réutilisé plus bas */ await p.close(); return r; })();
 /* 1. sans sélection : bouton grisé dans la barre d'actions */
 let {p,errs}=await neuf(1100); const G1=await p.evaluate(()=>state.ged.filter(x=>x.planId==='PL1')[0].id), G2=await p.evaluate(()=>state.ged.filter(x=>x.planId==='PL2')[0].id);
 let B=await bt(p); ok(B.length===1&&B[0].bar&&B[0].dis&&B[0].nom===NOM,'sans sélection : bouton de la barre d’actions grisé, nom exact '+JSON.stringify(B));
 ok(await p.evaluate(()=>[...document.querySelectorAll('#pjDb .pjd-bar')].some(b=>/Mettre à jour un document/.test(b.innerText)&&/Créer des pièces, des ouvrages et lier à un devis/.test(b.innerText))),'à côté de « Mettre à jour un document »');
 /* 2. un plan */
 await sel(p,[G1]); await p.waitForTimeout(100); B=await bt(p);
 const MIN=await p.evaluate(()=>window.matchMedia('(pointer:fine) and (min-width:900px)').matches?22:43.5); /* bureau compact : outil de 22 px minimum, sans contour ; tactile et étroit : 44 px */
 ok(B.length===2&&B.every(x=>!x.dis&&x.w>=MIN&&x.h>=MIN&&x.nom===NOM),'un plan : boutons actifs (barre de sélection et barre d’actions), ≥ 44 px, nom exact '+JSON.stringify(B));
 ok(!await p.evaluate(()=>/👁|eye/i.test(document.querySelector('#pjDb .pjd-selbar').innerHTML)),'aucun œil');
 await p.click('#pjDb .pjd-selbar [data-dact="creerlier"]'); await p.waitForTimeout(400);
 ok(await step(p)==='devis'&&(await rec(p)).length===1,'un plan : parcours ouvert, procédure enregistrée');
 await clic(p,'pickd','FIN-T'); await clic(p,'suite1'); await p.click('#pdPage [data-a="fermer"]'); await p.waitForTimeout(200);
 await p.reload(); await p.waitForTimeout(1800); await p.evaluate(DBL,LEC());
 ok(/étape 2 sur 5/.test(await p.evaluate(()=>document.getElementById('depBandeau').innerText)),'reprise : le bandeau garde l’étape 2 après rechargement');
 await p.click('#depBandeau [data-dba="reprendre"]'); await p.waitForTimeout(300); ok(await step(p)==='lignes','Reprendre : étape exacte'); await p.close();
 /* 3. plusieurs plans : l'un après l'autre */
 ({p,errs}=await neuf(1100)); await sel(p,[G1,G2]); await p.click('#pjDb .pjd-selbar [data-dact="creerlier"]'); await p.waitForTimeout(500);
 let R=await rec(p); ok(R.length===2&&R.filter(x=>x.a).length===1,'deux plans : deux procédures, la seconde en attente '+JSON.stringify(R));
 ok(await step(p)==='devis'&&await p.evaluate(()=>window.pdTest.etat().planId)==='PL1','le premier plan est ouvert');
 ok(/2 dépôts de plan en cours/.test(await p.evaluate(()=>document.getElementById('depBandeau').innerText)),'liste dans le bandeau');
 await clic(p,'pickd','FIN-T'); await clic(p,'suite1'); await clic(p,'suite2'); await p.waitForFunction(()=>window.pdTest.etat().step==='valider',null,{timeout:15000}); await clic(p,'tout3'); await clic(p,'creer'); await p.waitForTimeout(400); await clic(p,'fin'); await p.waitForTimeout(900);
 ok(await p.evaluate(()=>window.pdTest.etat()&&window.pdTest.etat().planId)==='PL2','le premier terminé, le second plan s’ouvre tout seul');
 ok(errs.length===0,'aucune erreur de page '+errs.join('|')); await p.close();
 /* 4. devis */
 ({p,errs}=await neuf(1100)); await sel(p,['DV1']); await p.waitForTimeout(100); B=await bt(p); ok(B.every(x=>!x.dis),'devis : bouton actif');
 await p.click('#pjDb .pjd-selbar [data-dact="creerlier"]'); await p.waitForTimeout(200); ok(/devis/i.test(await p.evaluate(()=>document.getElementById('depDlg').innerText)),'devis : « Validons le devis » proposé à la place');
 await p.click('#depDlg [data-dta="maintenant"]'); await p.waitForTimeout(100); ok(JSON.stringify(await p.evaluate(()=>window.__appels))==='[["lire","DV1"]]','devis : lancé');
 /* 5. autre type */
 await sel(p,['DX1']); await p.waitForTimeout(100); B=await bt(p);
 ok(B.length===2&&B.every(x=>x.dis)&&/n’est pas un plan/.test(await p.evaluate(()=>document.querySelector('#pjDb .pjd-selbar').innerText)),'autre type : bouton grisé avec la raison');
 ok(errs.length===0,'aucune erreur de page (devis, autre) '+errs.join('|')); await p.close();
 /* 6. anglais et largeurs */
 for(const w of [360,390,820,1100,1440]){ ({p,errs}=await neuf(w,800)); await sel(p,[G1]); await p.waitForTimeout(100);
  const m=await p.evaluate(()=>{ const MINT=window.matchMedia('(pointer:fine) and (min-width:900px)').matches?22:43.5; const bad=[]; [].forEach.call(document.querySelectorAll('#pjDb .pjd-clb'),e=>{ const q=e.getBoundingClientRect(); if(q.width<MINT||q.height<MINT) bad.push(Math.round(q.width)+'x'+Math.round(q.height)); }); return {bad,scroll:document.documentElement.scrollWidth>document.documentElement.clientWidth+1}; });
  ok(!m.bad.length&&!m.scroll,'largeur '+w+' : '+JSON.stringify(m)); if(CAPT) await p.screenshot({path:CAPT+'/CL-'+w+'.png'}); await p.close(); }
 ({p,errs}=await neuf(1100)); const en=await p.evaluate(n=>{ window.dimSetLang('en'); const t=window.dimT(n); window.dimSetLang('fr'); return t; },NOM); ok(en==='Create rooms, works and link to a quote','libellé anglais : '+en); await p.close();
 await b.close(); console.log(n+' tests, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
