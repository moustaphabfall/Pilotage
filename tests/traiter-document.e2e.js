/* Test navigateur du registre de traitement des documents : registre des parcours (plan, devis, type inconnu), reprise, retraitement, traiter plus tard, boutons de la liste des documents et des ouvrages.
   Lancer : node tests/traiter-document.e2e.js   (nécessite playwright et chromium) ; variable CAPT = dossier des captures */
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
 const DBL=l=>{ window.__corps=[]; window.__mode='ok'; window.__lec=l; window.dimIaCall=function(c){ window.__corps.push(JSON.parse(JSON.stringify(c))); return Promise.resolve({resp:{ok:true},j:{data:JSON.parse(JSON.stringify(window.__lec))}}); }; window.__appels=[]; window.dvlLireDoc=function(id){ window.__appels.push(['lire',id]); }; window.dvlOuvrir=function(id){ window.__appels.push(['ouvrir',id]); }; };
 async function neuf(w,h){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>{ try{ localStorage.setItem('planLectureAncienne','1'); }catch(e){} }); /* ces tests vérifient l'ancienne lecture, conservée en repli explicite ; la lecture par défaut est couverte par plan-traiter.e2e.js */ await p.goto(URL_); await p.waitForTimeout(1200); await p.evaluate(SEED); await p.evaluate(DBL,LEC());
  await p.evaluate(()=>{ gedSyncPlans(); state.documents=state.documents||[]; state.documents.push({id:'DV1',nom:'Devis chauffage Dupont',docType:'Devis',niveau:'RDC',discipline:'Architecture',phase:'EXE',emetteur:'Dupont',etat:'aemettre',indice:'0',date:'2026-10-01'},{id:'DX1',nom:'Compte rendu de réunion',docType:'Compte-rendu',niveau:'',discipline:'',etat:'aemettre',indice:'0',date:'2026-10-02'}); persist(); });
  return {p,errs};
 }
 const clic=(p,a,id)=>p.click('#pdPage [data-a="'+a+'"]'+(id?'[data-id="'+id+'"]':''));
 const step=p=>p.evaluate(()=>window.pdTest.etat()&&window.pdTest.etat().step);
 const dta=(p,a)=>p.click('#depDlg [data-dta="'+a+'"]');
 const txt=p=>p.evaluate(()=>{ const o=document.getElementById('depDlg'); return o&&!o.hidden?o.innerText:''; });
 const rec=p=>p.evaluate(()=>(state.depotsPlan||[]).map(r=>({id:r.id,step:r.step,attente:!!r.attente})));
 const taches=p=>p.evaluate(()=>({t:state.tasks.filter(t=>t.pastille).length,z:state.zonesChantier.filter(z=>z.plp).length,b:state.batiments.length,n:state.niveaux.length,liens:state.finDocs[0].lignes.reduce((a,l)=>a+(l.liens||[]).length,0)}));
 let {p,errs}=await neuf(1100);
 const gid=await p.evaluate(()=>{ const g=state.ged.filter(x=>x.planId==='PL1')[0]; return g&&g.id; }); ok(!!gid,'le plan déposé est un document de la base ('+gid+')');
 /* 1. registre : plan, devis, type inconnu */
 ok(await p.evaluate(g=>window.docTrait.typeDe(g),gid)==='plan','type plan reconnu');
 ok(await p.evaluate(()=>window.docTrait.typeDe('DV1'))==='devis','type devis reconnu');
 ok(await p.evaluate(()=>window.docTrait.typeDe('DX1'))==='','type inconnu : aucun parcours');
 await p.evaluate(()=>window.docTrait.ouvrir('DX1')); await p.waitForTimeout(150);
 let t=await txt(p); ok(/Pas de traitement pour ce type/.test(t)&&/Plan, Devis/.test(t),'type inconnu : message simple et liste des types traités ('+t.replace(/\n/g,' | ')+')');
 await dta(p,'fermer');
 ok(await p.evaluate(()=>window.docTrait.libelle('DX1'))==='Créer des pièces, des ouvrages et lier à un devis','un seul libellé pour tous les documents');
 /* 2. devis : traiter, reprendre, retraiter */
 await p.evaluate(()=>window.docTrait.ouvrir('DV1')); await dta(p,'maintenant'); await p.waitForTimeout(100);
 ok(JSON.stringify(await p.evaluate(()=>window.__appels))==='[["lire","DV1"]]','devis : lance « Validons le devis »');
 await p.evaluate(()=>{ state.devisLectures=[{id:'DVL-1',statut:'encours',source:{docId:'DV1'},devis:{lignes:[]},etat:{}}]; });
 ok(await p.evaluate(()=>window.docTrait.etat('DV1'))==='encours','devis en cours : « Reprendre le traitement »');
 await p.evaluate(()=>window.docTrait.ouvrir('DV1')); await dta(p,'reprendre'); await p.waitForTimeout(100);
 ok(JSON.stringify(await p.evaluate(()=>window.__appels.slice(-1)))==='[["ouvrir","DVL-1"]]','devis : reprend le brouillon exact');
 await p.evaluate(()=>{ state.devisLectures=[]; state.finDocs.push({id:'FIN-Z',type:'devis',titre:'Z',lignes:[{id:'Z1',libelle:'x',liens:[]}],lecture:{docSourceId:'DV1'}}); });
 ok(await p.evaluate(()=>window.docTrait.etat('DV1'))==='traite','devis déjà traité : « Retraiter »');
 await p.evaluate(()=>window.docTrait.ouvrir('DV1')); t=await txt(p); ok(/Retraiter/.test(t)&&/Voir le résultat/.test(t)&&/aucun doublon/.test(t),'devis traité : retraiter ou voir le résultat'); await dta(p,'retraiter'); await p.waitForTimeout(100);
 ok(JSON.stringify(await p.evaluate(()=>window.__appels.slice(-1)))==='[["lire","DV1"]]','retraitement du devis relit le document');
 await p.evaluate(()=>{ state.finDocs=state.finDocs.filter(d=>d.id!=='FIN-Z'); });
 /* 3. plan : plus tard, en attente, reprise exacte, fin, retraitement sans doublon */
 await p.evaluate(g=>window.docTrait.ouvrir(g),gid); t=await txt(p); ok(/Plan/.test(t)&&/Traiter maintenant/.test(t)&&/Plus tard/.test(t),'plan : traiter maintenant ou plus tard');
 await dta(p,'tard'); await p.waitForTimeout(300);
 ok((await rec(p)).length===1&&(await rec(p))[0].attente,'plus tard : la procédure démarre en attente');
 ok(/en attente/.test(await p.evaluate(()=>{ const e=document.getElementById('depBandeau'); return e&&!e.hidden?e.innerText:''; })),'visible dans le bandeau');
 ok(await p.evaluate(g=>window.docTrait.etat(g),gid)==='encours','libellé : en attente');
 await p.evaluate(()=>window.depotsOuvrirListe()); ok(/Dépôts en cours \(1\)/.test(await txt(p))&&/en attente/.test(await txt(p)),'visible dans « Dépôts en cours »'); await p.click('#depDlg [data-dba="fermerdlg"]');
 await p.evaluate(g=>window.docTrait.ouvrir(g),gid); await dta(p,'reprendre'); await p.waitForTimeout(300);
 ok(await step(p)==='devis','traiter maintenant : parcours de dépôt de plan ouvert');
 await clic(p,'pickd','FIN-T'); await clic(p,'suite1'); await p.click('#pdPage [data-a="fermer"]'); await p.waitForTimeout(200);
 ok(await p.evaluate(g=>window.docTrait.etat(g),gid)==='encours','procédure en cours : « Reprendre le traitement »');
 await p.evaluate(g=>window.docTrait.ouvrir(g),gid); await dta(p,'reprendre'); await p.waitForTimeout(300);
 ok(await step(p)==='lignes','reprise à l’étape exacte (choix des lignes)');
 await clic(p,'suite2'); await p.waitForFunction(()=>window.pdTest.etat().step==='valider',null,{timeout:15000}); await clic(p,'tout3'); await clic(p,'creer'); await p.waitForTimeout(400);
 const c1=await taches(p); ok(c1.t>0&&c1.z>0,'plan traité : pièces et ouvrages créés'); await clic(p,'fin'); await p.waitForTimeout(200);
 ok(await p.evaluate(g=>window.docTrait.etat(g),gid)==='traite','plan traité : « Retraiter »');
 await p.evaluate(g=>window.docTrait.ouvrir(g),gid); t=await txt(p); ok(/Retraiter/.test(t)&&/Voir le résultat/.test(t),'retraiter ou voir le résultat');
 await dta(p,'retraiter'); await p.waitForTimeout(300); ok(await step(p)==='devis','retraiter : nouveau parcours');
 await clic(p,'pickd','FIN-T'); await clic(p,'suite1'); await clic(p,'suite2'); await p.waitForFunction(()=>window.pdTest.etat().step==='valider',null,{timeout:15000}); await clic(p,'tout3'); await clic(p,'creer'); await p.waitForTimeout(400);
 const c2=await taches(p); ok(JSON.stringify(c1)===JSON.stringify(c2),'retraitement : aucun doublon '+JSON.stringify([c1,c2]));
 await clic(p,'fin');
 ok(errs.length===0,'aucune erreur de page '+errs.join('|')); await p.close();
 /* 4. dépôt : question maintenant / plus tard */
 ({p,errs}=await neuf(1100));
 await p.evaluate(()=>{ const c=document.createElement('canvas'); c.width=800; c.height=600; const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,800,600); g.fillStyle='#000'; g.fillRect(40,40,300,200); openPlanForm(c.toDataURL('image/png'),800,600,'Plan déposé'); document.getElementById('pl-nom')&&0; const f=document.querySelector('#modalBody [onclick*="savePlan"]'); if(f) f.click(); else savePlan(); });
 await p.waitForTimeout(1500); t=await txt(p);
 ok(/Plan déposé/.test(t)&&/Plus tard/.test(t)&&/Traiter maintenant/.test(t),'au dépôt : question traiter maintenant ou plus tard ('+t.replace(/\n/g,' | ').slice(0,120)+')');
 await dta(p,'tard'); await p.waitForTimeout(300);
 ok((await rec(p)).length===1&&(await rec(p))[0].attente&&await p.evaluate(()=>!document.getElementById('pdPage')),'plus tard : en attente, rien ne s’ouvre');
 ok(errs.length===0,'aucune erreur de page (dépôt) '+errs.join('|')); await p.close();
 /* 5. boutons : liste des documents, fiche, ouvrages du projet */
 ({p,errs}=await neuf(1100));
 await p.evaluate(()=>{ window.__dbRender(); const d=document.getElementById('pjDb'); d.classList.add('on'); const m=d.querySelector('[data-mode="etude"]'); if(m) m.click(); window.__dbRender(); });
 await p.waitForTimeout(300);
 const nb=await p.evaluate(()=>{ const d=document.getElementById('pjDb'); const m=d.querySelector('[data-mode="etude"]'); if(m&&!document.body.classList.contains('pj-etude')) m.click(); return document.querySelectorAll('#pjDb [data-dtrait]').length; });
 ok(nb>=3,'liste des documents : un bouton « Traiter » par document ('+nb+')');
 const cible=await p.evaluate(()=>{ const q=[].filter.call(document.querySelectorAll('#pjDb [data-dtrait]'),e=>e.dataset.dtrait==='DX1')[0]; if(!q) return null; const r=q.getBoundingClientRect(); return {w:r.width,h:r.height}; });
 const MINT=await p.evaluate(()=>window.matchMedia('(pointer:fine) and (min-width:900px)').matches?22:43.5); ok(cible&&cible.w>=MINT&&cible.h>=MINT,'cible tactile 44 px '+JSON.stringify(cible));
 ok(await p.evaluate(()=>{ const b=document.querySelector('#pjDb [data-dtrait="DX1"]'); return b.getAttribute('aria-disabled')==='true'&&/n’est pas un plan/.test(b.title); }),'bouton de la ligne : grisé avec la raison pour un autre type'); await p.evaluate(()=>window.docTrait.ouvrir('DX1')); ok(/Pas de traitement pour ce type/.test(await txt(p)),'registre : message pour un type inconnu'); await dta(p,'fermer'); await p.evaluate(()=>document.querySelector('#pjDb [data-dtrait="DV1"]').click()); await p.waitForTimeout(150); ok(/devis/i.test(await txt(p)),'bouton de la ligne : devis → « Validons le devis » proposé'); await dta(p,'fermer');
 for(const k of [2,3,5,6,7,8]){ await p.dblclick('#pjDb tr[data-did="DV1"] td:nth-child('+k+')'); await p.waitForTimeout(150); if(await p.evaluate(()=>!!document.getElementById('fdPage')||document.getElementById('modalBody').innerText.length>0)) break; } await p.waitForTimeout(250); ok(await p.evaluate(()=>!!document.querySelector('#fdPage [data-fd-act="cl"]')),'fiche d’un document : bouton Traiter'); await p.click('#fdPage [data-fd-act="cl"]'); await p.waitForTimeout(150); ok(/devis/i.test(await txt(p)),'depuis la fiche : parcours devis proposé'); await dta(p,'fermer');
 await p.evaluate(()=>{ document.querySelector('#pjDb [data-mode="exe"]')&&document.querySelector('#pjDb [data-mode="exe"]').click(); window.__dbRender(); }); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>!document.querySelector('#pjDb [data-act="traitplan"],#pjDb [data-act="lirePlan"],#pjDb [data-act="descente"]')),'ouvrages du projet : boutons « Traiter un plan », « Lire le plan » et « Descente de charge » retirés du ruban');
 await p.evaluate(()=>window.docTrait.choisirPlan()); await p.waitForTimeout(150); t=await txt(p); ok(/Plan chauffage RDC/.test(t)&&/Traiter maintenant/.test(t),'ouvrages : liste des plans avec leur action');
 ok(errs.length===0,'aucune erreur de page (boutons) '+errs.join('|')); await p.close();
 await b.close(); console.log(n+' tests, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
