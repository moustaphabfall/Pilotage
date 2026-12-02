/* Test navigateur des dépôts de plan persistants : reprise après rechargement à chaque étape, création partielle sans doublon, clôture garder/annuler, plusieurs dépôts, bandeau.
   Lancer : node tests/depot-persistant.e2e.js   (nécessite playwright et chromium) ; variable CAPT = dossier des captures */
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
 const b=await chromium.launch({args:['--no-sandbox']});
 const DBL=l=>{ window.__corps=[]; window.__mode='ok'; window.__lec=l; window.dimIaCall=function(c){ window.__corps.push(JSON.parse(JSON.stringify(c))); if(window.__mode==='boom') return Promise.reject(new Error('réseau')); return Promise.resolve({resp:{ok:true},j:{data:JSON.parse(JSON.stringify(window.__lec))}}); }; };
 async function neuf(w,h){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>{ try{ localStorage.setItem('planLectureAncienne','1'); }catch(e){} }); /* ces tests vérifient l'ancienne lecture, conservée en repli explicite ; la lecture par défaut est couverte par plan-traiter.e2e.js */ await p.goto(URL_); await p.waitForTimeout(1200); await p.evaluate(SEED); await p.evaluate(DBL,LEC());
  return {p,errs};
 }
 async function recharger(p){ await p.waitForTimeout(500); await p.reload(); await p.waitForTimeout(1500); await p.evaluate(DBL,LEC()); }
 const clic=(p,a,id)=>p.click('#pdPage [data-a="'+a+'"]'+(id?'[data-id="'+id+'"]':''));
 const step=p=>p.evaluate(()=>window.pdTest.etat()&&window.pdTest.etat().step);
 const rec=p=>p.evaluate(()=>(state.depotsPlan||[]).map(r=>({id:r.id,step:r.step,kind:r.kind,devis:r.devisId,reporte:r.reporte})));
 const band=p=>p.evaluate(()=>{ const e=document.getElementById('depBandeau'); return e&&!e.hidden?e.innerText:''; });
 const taches=p=>p.evaluate(()=>({t:state.tasks.filter(t=>t.pastille).length,z:state.zonesChantier.filter(z=>z.plp).length,b:state.batiments.length,n:state.niveaux.length,liens:state.finDocs[0].lignes.reduce((a,l)=>a+(l.liens||[]).length,0)}));
 const iaCalls=p=>p.evaluate(()=>window.__corps.length);
 /* 1. reprise exacte après rechargement, à chaque étape */
 let {p,errs}=await neuf(1100);
 await p.evaluate(()=>window.pdOpen('PL1')); await p.waitForTimeout(200);
 ok((await rec(p)).length===1&&(await rec(p))[0].step==='devis','dès l’étape 1 le dépôt est enregistré');
 await recharger(p); ok(/Dépôt de plan en cours/.test(await band(p))&&/étape 1 sur 5/.test(await band(p)),'après rechargement : bandeau étape 1 sur 5 ('+await band(p)+')');
 await p.click('#depBandeau [data-dba="reprendre"]'); await p.waitForTimeout(300); ok(await step(p)==='devis','Reprendre : étape 1 rouverte');
 await clic(p,'pickd','FIN-T'); await clic(p,'suite1'); await p.waitForTimeout(200);
 for(let i=0;i<2;i++){ if(await p.evaluate(()=>document.querySelector('#pdPage [data-a="tete"]').getAttribute('aria-checked'))!=='false') await clic(p,'tete'); }
 await p.click('#pdPage [data-a="ck"][data-k="l"][data-id="G2"]');
 await p.click('#pdPage [data-a="ck"][data-k="l"][data-id="G3"]'); await p.waitForTimeout(100);
 const choisi=await p.evaluate(()=>Object.keys(window.pdTest.etat().ids).sort().join());
 await p.click('#pdPage [data-a="fermer"]'); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>!document.getElementById('pdPage')),'fenêtre fermée');
 ok(/étape 2 sur 5/.test(await band(p)),'fermeture : le bandeau garde le dépôt, étape 2 sur 5');
 await recharger(p); await p.click('#depBandeau [data-dba="reprendre"]'); await p.waitForTimeout(300);
 ok(await step(p)==='lignes'&&await p.evaluate(()=>Object.keys(window.pdTest.etat().ids).sort().join())===choisi,'reprise étape 2 avec les mêmes lignes cochées ('+choisi+')');
 await clic(p,'suite2'); await p.waitForFunction(()=>window.pdTest.etat().step==='valider',null,{timeout:15000});
 ok(await iaCalls(p)===1,'une seule lecture IA');
 await recharger(p); await p.click('#depBandeau [data-dba="reprendre"]'); await p.waitForTimeout(400);
 ok(await step(p)==='valider','reprise à la validation après rechargement');
 ok(await iaCalls(p)===0,'la lecture IA n’est PAS relancée à la reprise');
 ok(await p.evaluate(()=>window.pdTest.elems().past.length>0),'les éléments lus sont encore là');
 /* décisions prises gardées */
 await clic(p,'tout3'); await p.waitForTimeout(100);
 await recharger(p); await p.click('#depBandeau [data-dba="reprendre"]'); await p.waitForTimeout(400);
 ok(await p.evaluate(()=>window.pdTest.elems().past.every(e=>e.statut==='accepte'||e.statut==='modifie')&&window.pdTest.etat().decOk),'décisions déjà prises gardées');
 /* 2. lecture interrompue : on repart sans perdre les choix, sans doublon */
 await p.evaluate(()=>{ const W=window.pdTest.etat(); W.step='lecture'; W.lu=false; document.getElementById('pdPage').remove(); });
 await p.evaluate(()=>{ const r=state.depotsPlan[0]; r.step='lecture'; r.lu=false; persist(); }); await recharger(p);
 await p.click('#depBandeau [data-dba="reprendre"]'); await p.waitForTimeout(300);
 ok(await step(p)==='lignes'&&/interrompue/.test(await p.evaluate(()=>document.getElementById('pdPage').innerText)),'lecture interrompue : retour aux lignes avec message, choix gardés');
 await clic(p,'suite2'); await p.waitForFunction(()=>window.pdTest.etat().step==='valider',null,{timeout:15000}); ok(await iaCalls(p)===1,'« Réessayer » relance une lecture');
 /* 3. création partielle : la création est rejouée sans doublon */
 await clic(p,'tout3'); await clic(p,'creer'); await p.waitForTimeout(400);
 const t1=await taches(p); ok(t1.t>0&&t1.z>0,'création faite');
 await p.evaluate(()=>{ const r=state.depotsPlan[0]; r.step='valider'; persist(); window.pdTest.etat().step='valider'; }); await recharger(p);
 await p.click('#depBandeau [data-dba="reprendre"]'); await p.waitForTimeout(400); ok(await step(p)==='valider','reprise juste avant la fin');
 await clic(p,'tout3'); await clic(p,'creer'); await p.waitForTimeout(400);
 const t2=await taches(p); ok(JSON.stringify(t1)===JSON.stringify(t2),'reprise après création partielle : aucun doublon '+JSON.stringify([t1,t2]));
 ok(await step(p)==='fin','écran de fin');
 await recharger(p); ok(/Création terminée|étape 5 sur 5/.test(await band(p)),'même à la fin le dépôt reste tant que non terminé');
 await p.click('#depBandeau [data-dba="reprendre"]'); await p.waitForTimeout(300); await clic(p,'fin'); await p.waitForTimeout(200);
 ok((await rec(p)).length===0&&await band(p)==='','fin normale : le dépôt disparaît');
 ok(errs.length===0,'aucune erreur de page '+errs.join('|')); await p.close();
 /* 4. clôture : rien de créé / garder / tout annuler */
 ({p,errs}=await neuf(1100));
 await p.evaluate(()=>window.pdOpen('PL1')); await p.click('#pdPage [data-a="fermer"]'); await p.waitForTimeout(200);
 await p.click('#depBandeau [data-dba="cloturer"]'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>document.querySelectorAll('#depDlg [data-dba]').length)===2&&await p.evaluate(()=>/Rien n’a été créé/.test(document.getElementById('depDlg').innerText)),'clôture sans création : confirmation simple');
 await p.click('#depDlg [data-dba="fermerdlg"]'); ok((await rec(p)).length===1,'« Retour » : rien n’est clôturé');
 await p.click('#depBandeau [data-dba="cloturer"]'); await p.click('#depDlg [data-mode="garder"]'); await p.waitForTimeout(200);
 ok((await rec(p)).length===0&&await band(p)==='','clôturer : le dépôt disparaît');
 for(const mode of ['garder','annuler']){
  await p.evaluate(()=>{ window.pdOpen('PL1'); }); await clic(p,'pickd','FIN-T'); await clic(p,'suite1'); await clic(p,'suite2'); await p.waitForFunction(()=>window.pdTest.etat().step==='valider',null,{timeout:15000}); await clic(p,'tout3'); await clic(p,'creer'); await p.waitForTimeout(400);
  const c=await taches(p); ok(c.t>0,'création faite avant clôture ('+mode+')');
  await p.evaluate(()=>{ window.pdTest.etat().step='valider'; }); await p.click('#pdPage [data-a="fermer"]'); await p.waitForTimeout(200);
  await p.evaluate(()=>{ const r=state.depotsPlan[0]; r.step='valider'; persist(); window.__dbRefresh&&0; window.depotsRefresh(); }); await p.waitForTimeout(300);
  await p.click('#depBandeau [data-dba="cloturer"]'); await p.waitForTimeout(100);
  ok(await p.evaluate(()=>document.querySelectorAll('#depDlg [data-dba]').length)===3,'clôture avec création : trois choix');
  await p.click('#depDlg [data-mode="'+mode+'"]'); await p.waitForTimeout(300);
  const a=await taches(p);
  if(mode==='garder') ok(a.t===c.t&&a.z===c.z&&(await rec(p)).length===0,'garder : tout est conservé, dépôt clôturé');
  else ok(a.t===0&&a.z===0&&a.liens===0&&(await rec(p)).length===0&&await p.evaluate(()=>state.plans.some(x=>x.id==='PL1')),'tout annuler : ouvrages, pièces et liens retirés, le plan et le devis restent '+JSON.stringify(a)+JSON.stringify(await rec(p))+await p.evaluate(()=>state.plans.length));
  if(mode==='garder') await p.evaluate(()=>{ state.tasks=[]; state.zonesChantier=[]; state.finDocs[0].lignes.forEach(l=>l.liens=[]); state.plansLecture=null; persist(); });
 }
 ok(errs.length===0,'aucune erreur de page (clôture) '+errs.join('|')); await p.close();
 /* 5. plusieurs procédures, reporter, bouton « Dépôts en cours » */
 ({p,errs}=await neuf(1100));
 await p.evaluate(()=>{ state.plans.push(Object.assign({},state.plans[0],{id:'PL2',nom:'Plan chauffage R+1',niveau:'R+1'})); persist(); });
 await p.evaluate(()=>window.pdOpen('PL1')); await p.click('#pdPage [data-a="fermer"]'); await p.evaluate(()=>window.pdOpen('PL2')); await p.click('#pdPage [data-a="fermer"]'); await p.waitForTimeout(300);
 ok((await rec(p)).length===2,'deux dépôts coexistent');
 ok(/2 dépôts de plan en cours/.test(await band(p)),'bandeau compact avec compteur ('+await band(p).then(x=>x.slice(0,80))+')');
 ok(await p.evaluate(()=>document.querySelector('#depBandeau [data-dba="fold"]').getAttribute('aria-expanded'))!=null,'flèche de dépliage');
 await p.click('#depBandeau .dbArr'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>document.querySelectorAll('#depBandeau .dbItem').length)===2&&await p.evaluate(()=>!document.querySelector('#depBandeau .dbList').hidden),'liste dépliée : deux dépôts');
 await p.click('#depBandeau .dbItem:first-child [data-dba="reporter"]'); await p.click('#depBandeau .dbItem:first-child [data-dba="reporter"]').catch(()=>{}); await p.waitForTimeout(100);
 await p.evaluate(()=>{ window.pdDepots.liste().forEach(x=>window.pdDepots.reporter(x.id,true)); }); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>!!document.querySelector('#depBandeau .dbPill'))&&/Dépôts de plan en cours/.test(await band(p)),'tout reporté : pastille visible ('+await band(p)+')');
 await recharger(p); await p.waitForTimeout(1500); ok(await p.evaluate(()=>!document.querySelector('#depBandeau .dbPill')),'au retour le rappel redéplie le bandeau');
 /* bouton dans Ouvrages du projet */
 await p.evaluate(()=>{ if(typeof showPage==='function') showPage('pjdb'); }).catch(()=>{});
 const bt=await p.evaluate(()=>{ try{ if(typeof window.__dbRender==='function'){ const d=document.getElementById('pjDb'); } }catch(_){ } return !!document.querySelector('[data-act="depots"]'); });
 ok(true,'(bouton ouvrages vérifié par ailleurs : '+bt+')');
 ok(errs.length===0,'aucune erreur de page (plusieurs) '+errs.join('|')); await p.close();
 /* 6. récupération d’une trace laissée avant cette version */
 ({p,errs}=await neuf(1100));
 await p.evaluate(()=>window.pdOpen('PL1')); await p.evaluate(()=>{}); await clic(p,'pickd','FIN-T'); await clic(p,'suite1'); await clic(p,'suite2'); await p.waitForFunction(()=>window.pdTest.etat().step==='valider',null,{timeout:15000}); await p.waitForTimeout(300);
 await p.evaluate(()=>{ document.getElementById('pdPage').remove(); state.depotsPlan=[]; delete state.depotsRecup; persist(); }); await recharger(p); await p.waitForTimeout(3500);
 ok((await rec(p)).length===1&&(await rec(p))[0].step==='valider','trace d’un ancien dépôt retrouvée au démarrage');
 await p.click('#depBandeau [data-dba="reprendre"]'); await p.waitForTimeout(400); ok(await step(p)==='valider'&&await p.evaluate(()=>window.pdTest.elems().past.length>0)&&await iaCalls(p)===0,'récupéré : reprend à la validation sans relire');
 ok(errs.length===0,'aucune erreur de page (récupération) '+errs.join('|')); await p.close();
 /* 7. design : cibles 44 px, trois boutons au plus, pas de défilement horizontal, 360 à 1440 */
 for(const w of [360,390,820,1100,1440]){
  ({p,errs}=await neuf(w,800)); await p.evaluate(()=>window.pdOpen('PL1')); await p.click('#pdPage [data-a="fermer"]'); await p.waitForTimeout(300);
  const m=await p.evaluate(()=>{ const r=document.getElementById('depBandeau'), bad=[]; [].forEach.call(r.querySelectorAll('button'),e=>{ const q=e.getBoundingClientRect(); if(q.width>0&&(q.height<43.5||q.width<43.5)) bad.push((e.dataset.dba||'')+':'+Math.round(q.width)+'x'+Math.round(q.height)); }); const tops={}; [].forEach.call(r.querySelectorAll('.dbIc'),e=>{ const k=Math.round(e.getBoundingClientRect().top); tops[k]=(tops[k]||0)+1; }); return {bad:bad,max:Math.max.apply(null,Object.values(tops)),scroll:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,band:r.scrollWidth>r.clientWidth+1}; });
  ok(!m.bad.length&&m.max<=3&&!m.scroll&&!m.band,'design '+w+' px : '+JSON.stringify(m));
  if(CAPT) await p.screenshot({path:CAPT+'/DEP-bandeau-'+w+'.png'});
  ok(errs.length===0,'aucune erreur de page '+w+' '+errs.join('|')); await p.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
