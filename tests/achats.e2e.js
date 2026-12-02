/* Test navigateur : devis sous-traitant ↔ ouvrages du plan : vue « Quantités » (ensembles proposés à valider, quantité du devis et nombre d'ouvrages côte à côte, statuts, tolérance), vue « Ouvrages » (deux listes, filtres, tous niveaux), proposition de devis au dépôt d'un plan.
   Lancer : node tests/achats.e2e.js   (nécessite playwright et chromium) ; variable CAPT = dossier des captures */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0; const CAPT=process.env.CAPT||'';
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SEED=()=>{
 const L=(id,niv,titre,sous,presta,lib,qte,unite,x)=>Object.assign({id,code:'',libelle:lib,qte:qte==null?'':String(qte),unite:unite||'u',pu:'100',montant:'',liens:[],bat:'Bâtiment A',niveau:niv,titre,sousTitre:sous,prestation:presta,valid:'valide'},x||{});
 state.finDocs=(state.finDocs||[]).filter(d=>d.type!=='devis');
 state.finDocs.push({id:'FIN-T',type:'devis',numero:1,titre:'Chauffage',societe:'Chauffage Dupont',date:'2026-10-12',montant:0,cond:{tva:null,retenue:null,avance:null},lignes:[
  L('G1','','Production','Local technique','Échangeur','Échangeur à plaques',1),
  L('G2','','Production','Local technique','Divers','Installation de chantier',1),
  L('G3','RDC','Distribution','Émission','Radiateurs','Radiateur acier 600x1000',2),
  L('G4','RDC','Distribution','Émission','Réseau','Tube multicouche DN20',60,'m'),
  L('G5','R+1','Distribution','Émission','Radiateurs','Radiateur acier 600x1000',1),
  L('G6','RDC','Distribution','Émission','Divers','Ligne contestée',1,'u',{conteste:true,valid:'conteste'})]});
 state.plans=[{id:'PL1',nom:'Plan RDC',niveau:'RDC',version:1,w:100,h:100,texts:[]},{id:'PL2',nom:'Plan R+1',niveau:'R+1',version:1,w:100,h:100,texts:[]}];
 state.zonesChantier=[{id:'ZZ',nom:'Zone générale',niveau:'RDC',parentId:null},
  {id:'Z1',nom:'Chaufferie',niveau:'RDC',parentId:'ZZ',poly:{planId:'PL1',pts:[[0,0],[.4,0],[.4,.4],[0,.4]]}},
  {id:'Z2',nom:'Chambre 1',niveau:'RDC',parentId:'ZZ',poly:{planId:'PL1',pts:[[.5,0],[.9,0],[.9,.4],[.5,.4]]}},
  {id:'Z3',nom:'Salon',niveau:'R+1',parentId:'ZZ',poly:{planId:'PL2',pts:[[0,0],[.4,0],[.4,.4],[0,.4]]}}];
 const T=(id,quoi,niv,z,etat,pct)=>({id,quoi,niveau:niv,etat:etat||'afaire',pct:pct,zoneChantierId:z});
 state.tasks=[T('T1','Échangeur chaufferie','RDC','Z1','fait'),T('T3','Radiateur chambre 1','RDC','Z2'),T('T4','Radiateur chambre 2','RDC','Z2'),T('T7','Radiateur couloir','RDC','Z2'),T('T5','Radiateur salon','R+1','Z3'),T('T6','Peinture murs','RDC','Z2')];
 state.plans[0].lot='Chauffage'; state.entrepriseLots=Object.assign({},state.entrepriseLots,{'Chauffage Dupont':['Chauffage']}); state.assoc=undefined; persist();
};
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h){ const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.goto(URL_); await p.waitForTimeout(1200); await p.evaluate(SEED); return {p,errs}; }
 const ligne=(p,id)=>p.evaluate(id=>{ const l=state.finDocs.filter(d=>d.id==='FIN-T')[0].lignes.filter(x=>x.id===id)[0]; return {liens:l.liens.map(k=>k.tid).sort().join(','),ids:(l.ouvrageIds||[]).slice().sort().join(','),qte:l.qte,achat:l.achat||null}; },id);
 const deplie=p=>p.evaluate(()=>{ const b=document.querySelector('#ascPage .ascPropB'); if(b&&b.hidden) document.querySelector('#ascPage [data-a="eye"][data-k="prop"]').click(); });
 const stat=(p,id)=>p.evaluate(id=>{ const c=document.querySelector('#ascPage [data-a="qchk"][data-id="'+id+'"]'); return c?c.closest('.qRow').dataset.st:null; },id);
 const cell=(p,id,i)=>p.evaluate(({id,i})=>{ const c=document.querySelector('#ascPage [data-a="qchk"][data-id="'+id+'"]'); return c.closest('.qRow').querySelectorAll('.qN')[i].innerText.replace(/^[^:]*: /,''); },{id,i});
 /* 1. ouverture sur la vue Quantités : lecture avec le plan, propositions à valider, aucun lien posé */
 let {p,errs}=await neuf(1100);
 await p.evaluate(()=>window.assocOpen('FIN-T','q')); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>!!document.querySelector('#ascPage .qTbl')),'vue Quantités ouverte');
 ok(await p.evaluate(()=>document.querySelectorAll('#ascPage .qRow[data-st]').length)>=5,'les lignes du devis (sauf la contestée) sont dans le tableau');
 ok(await p.evaluate(()=>!document.querySelector('#ascPage [aria-label*="œil"],#ascPage .eye')),'aucun œil');
 const prop=await p.evaluate(()=>window.assocTest.etat().prop.map(x=>({l:x.ligneId,t:x.tids.slice().sort().join(','),s:x.source,st:x.statut})));
 ok(prop.some(x=>x.l==='G3'&&x.t==='T3,T4,T7'&&x.s==='ensemble'&&x.st==='a_valider'),'ligne G3 : l’ensemble T3,T4,T7 est proposé, à valider '+JSON.stringify(prop));
 ok(prop.every(x=>x.l!=='G6'&&x.l!=='G2'),'ligne contestée et ligne sans équivalent : pas de proposition');
 ok((await ligne(p,'G3')).liens==='','aucun lien posé sans accord');
 ok(await stat(p,'G3')==='Non localisé'&&await stat(p,'G2')==='Non localisé'&&await stat(p,'G6')===null,'sans ouvrage : Non localisé ; ligne contestée absente ; plus de Sans objet');
 ok(await p.evaluate(()=>!/Sans objet/.test(document.getElementById('ascPage').innerText)),'aucun « Sans objet » à l’écran');
 ok(await p.evaluate(()=>document.querySelectorAll('#ascPage .qHors').length)>=1,'ouvrages sans ligne : Hors devis');
 /* 2. accepter la proposition de G3 par la fenêtre de validation */
 await deplie(p); await p.click('#ascPage .ascPI[data-p*="-G3"] [data-a="pval"]'); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>/J’accepte|J'accepte/.test(document.body.innerText)&&/Je modifie/.test(document.body.innerText)&&/Je décris ma méthode/.test(document.body.innerText)),'fenêtre : J’accepte / Je modifie / Je décris ma méthode');
 await p.click('[data-dv-c="accepte"]'); await p.waitForTimeout(200);
 let g3=await ligne(p,'G3'); ok(g3.liens==='T3,T4,T7'&&g3.ids==='T3,T4,T7','après accord : liens et ouvrageIds = ensemble');
 ok(await stat(p,'G3')==='À compléter'&&await cell(p,'G3',0)==='2'&&await cell(p,'G3',1)==='3'&&g3.qte==='2','quantité du devis 2 et 3 ouvrages côte à côte, statut À compléter, devis non modifié');
 /* 3. case à cocher sur une valeur incertaine : fenêtre ; Je modifie = ma quantité */
 await p.click('#ascPage [data-a="qchk"][data-id="G3"]'); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>!document.querySelector('#ascPage [data-a="qchk"][data-id="G3"]').checked&&/Voici ce qui est à valider/.test(document.body.innerText)),'cocher une ligne incertaine ouvre la fenêtre, rien n’est coché avant accord');
 await p.click('[data-dv-c="modifie"]'); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>!!document.querySelector('#ascPage .oDual')&&document.querySelector('#ascPage [data-a="oligne"]').value==='G3'),'Je modifie : deux listes, ligne G3 choisie');
 ok(await p.evaluate(()=>document.querySelectorAll('#ascPage .oPane[data-p="d"] .oRow').length)===3&&await p.evaluate(()=>document.querySelectorAll('#ascPage .oPane[data-p="g"] .oRow').length)>=3,'à droite les 3 ouvrages associés, à gauche les disponibles');
 ok(await p.evaluate(()=>/Lot|Bâtiment|Niveau|Pièce|Type/.test(document.querySelector('#ascPage .oWrap').innerText)),'filtres par lot, bâtiment, niveau, pièce, type');
 await p.click('#ascPage [data-a="eye"][data-k="o|filtres"]'); await p.waitForTimeout(100);
 await p.selectOption('#ascPage [data-a="of"][data-k="niv"]','R+1'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>[].map.call(document.querySelectorAll('#ascPage .oPane[data-p="g"] .oRow'),r=>r.innerText).join('|').includes('Radiateur salon'))&&await p.evaluate(()=>document.querySelectorAll('#ascPage .oPane[data-p="g"] .oRow').length)===1,'filtre Niveau R+1 : seul le radiateur du salon');
 await p.click('#ascPage .oPane[data-p="g"] [data-a="ochk"]'); await p.click('#ascPage [data-a="oadd"]'); await p.waitForTimeout(150);
 g3=await ligne(p,'G3'); ok(g3.liens==='T3,T4,T5,T7'&&g3.ids==='T3,T4,T5,T7','un ouvrage d’un autre niveau rejoint la ligne');
 ok(await p.evaluate(()=>document.querySelectorAll('#ascPage .oPane[data-p="d"] .oRow').length)===4,'compteur et liste de droite à jour');
 await p.click('#ascPage .oPane[data-p="d"] [data-a="ochk"][data-id="T5"]'); await p.click('#ascPage [data-a="orem"]'); await p.waitForTimeout(150);
 ok((await ligne(p,'G3')).liens==='T3,T4,T7','retrait de la sélection : l’ouvrage revient à gauche');
 await p.selectOption('#ascPage [data-a="of"][data-k="niv"]',''); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>[].every.call(document.querySelectorAll('#ascPage .ascBtns'),g=>g.children.length<=3)),'deux listes : au plus 3 boutons par ligne');
 await p.click('#ascPage [data-a="oremall"]'); await p.waitForTimeout(100); await p.click('#miniPromptOkBtn'); await p.waitForTimeout(150);
 ok((await ligne(p,'G3')).liens==='','Tout retirer');
 await p.click('#ascPage [data-a="oaddall"]'); await p.waitForTimeout(100); await p.click('#miniPromptOkBtn'); await p.waitForTimeout(150);
 ok((await ligne(p,'G3')).liens.split(',').length>=6,'Tout ajouter : tous les ouvrages, tous niveaux');
 /* on revient à l’ensemble d’origine */
 await p.evaluate(()=>{ const l=state.finDocs.filter(d=>d.id==='FIN-T')[0].lignes.filter(x=>x.id==='G3')[0]; l.liens=[]; ['T3','T4','T7'].forEach(t=>window.assocEng.lier(l,t,'test')); });
 await p.click('#ascPage [data-a="vue"][data-v="q"]'); await p.waitForTimeout(200);
 await p.click('#ascPage [data-a="qchk"][data-id="G3"]'); await p.waitForTimeout(200); await p.click('[data-dv-c="accepte"]'); await p.waitForTimeout(200);
 g3=await ligne(p,'G3'); ok(g3.achat&&g3.achat.valid==='accepte'&&g3.qte==='2','J’accepte : ligne cochée, devis intact');
 ok(await p.evaluate(()=>document.querySelector('#ascPage [data-a="qchk"][data-id="G3"]').checked),'ligne cochée');
 await p.click('#ascPage [data-a="qchk"][data-id="G3"]'); await p.waitForTimeout(150); ok((await ligne(p,'G3')).achat===null,'décocher retire la validation');
 /* 4. repli par flèche, filtre de statut */
 await p.click('#ascPage .qRow[data-st] [data-a="eye"][data-k="q|FIN-T|G3"]'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>{ const r=document.querySelector('#ascPage [data-a="qchk"][data-id="G3"]').closest('.qRow'); return !r.querySelector('.qDet').hidden&&r.querySelectorAll('.qDet li').length===3; }),'la flèche déplie les ouvrages rapprochés');
 await p.selectOption('#ascPage [data-a="fstat"]','Hors devis'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>document.querySelectorAll('#ascPage .qRow[data-st]:not(.qHors):not(.qHead)').length)===0,'filtre Hors devis : seulement les ouvrages sans ligne');
 await p.selectOption('#ascPage [data-a="fstat"]',''); await p.waitForTimeout(100);
 /* 5. tolérance dans Paramètres avancés */
 await p.click('#ascPage [data-a="eye"][data-k="q|adv"]'); await p.waitForTimeout(100);
 await p.fill('#ascPage [data-a="tol"]','80'); await p.dispatchEvent('#ascPage [data-a="tol"]','change'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>state.assoc.tolerance)===undefined,'tolérance hors bornes refusée');
 await p.fill('#ascPage [data-a="tol"]','50'); await p.dispatchEvent('#ascPage [data-a="tol"]','change'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>state.assoc.tolerance)===50&&await stat(p,'G3')==='Conforme','tolérance saisie : enregistrée, 2 contre 3 devient Conforme');
 ok(await p.evaluate(()=>/saisi/.test(document.querySelector('#ascPage .qAdvB').innerText)),'tag « saisi »');
 await p.click('#ascPage [data-a="tolreset"]'); await p.waitForTimeout(100); ok(await p.evaluate(()=>state.assoc.tolerance)===undefined,'Rétablir');
 /* 6. depuis une ligne : bouton Ouvrages mène à l’association */
 await p.click('#ascPage [data-a="qopen"][data-id="G5"]'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>!!document.querySelector('#ascPage .oDual')&&document.querySelector('#ascPage [data-a="oligne"]').value==='G5'),'Ouvrages : la ligne choisie s’ouvre dans les deux listes');
 /* persistance : rechargement */
 const ids=await p.evaluate(()=>{ persist(); return state.finDocs.filter(d=>d.id==='FIN-T')[0].lignes.filter(l=>l.id==='G3')[0].ouvrageIds.join(); }); ok(ids==='T3,T4,T7','ouvrageIds conservés');
 ok(errs.length===0,'bureau : aucune erreur de page '+errs.join('|'));
 /* 7. tailles : aucun défilement horizontal, au plus 3 boutons par ligne, cibles ≥ 44 px, thèmes */
 for(const [nom,w,h] of [['bureau',1100,900],['tablette',820,1000],['tel',390,800],['tel360',360,740]]){
  const r=await neuf(w,h); await r.p.evaluate(()=>window.assocOpen('FIN-T','q')); await r.p.waitForTimeout(300);
  await deplie(r.p); await r.p.click('#ascPage .ascPI [data-a="pval"]'); await r.p.click('[data-dv-c="accepte"]'); await r.p.waitForTimeout(150);
  for(const vue of ['q','o']){
  await r.p.click('#ascPage [data-a="vue"][data-v="'+vue+'"]'); await r.p.waitForTimeout(200);
  const sd=await r.p.evaluate(()=>{ const rt=document.getElementById('ascPage'), bad=[]; [rt].concat([].slice.call(rt.querySelectorAll('.ascMain,.qWrap,.qTbl,.qRow'))).forEach(e=>{ if(e.scrollWidth>e.clientWidth+1) bad.push(e.className+':'+e.scrollWidth+'>'+e.clientWidth); }); return bad; }); ok(sd.length===0,nom+' '+vue+' : aucun défilement horizontal '+JSON.stringify(sd));
  const ci=await r.p.evaluate(()=>{ const rt=document.getElementById('ascPage'), m=[]; [].forEach.call(rt.querySelectorAll('button,select,.qK,input:not([type=checkbox])'),e=>{ const q=e.getBoundingClientRect(); if(q.width>0&&q.height>0&&(q.height<43.5||q.width<43.5)) m.push((e.dataset.a||e.tagName)+':'+Math.round(q.width)+'x'+Math.round(q.height)); }); return m; }); ok(ci.length===0,nom+' '+vue+' : cibles tactiles ≥ 44 px '+ci.join(','));
  ok(await r.p.evaluate(()=>[].every.call(document.querySelectorAll('#ascPage .ascBtns'),g=>g.children.length<=3)),nom+' : au plus 3 boutons par ligne');
  ok(await r.p.evaluate(()=>[].every.call(document.querySelectorAll('#ascPage .ascBtns.ascOne'),g=>{ const q=g.getBoundingClientRect(), c=g.children[0].getBoundingClientRect(); return Math.abs(q.right-c.right)<=2; })),nom+' : bouton seul à droite');
  if(CAPT) await r.p.screenshot({path:CAPT+'/ACH-'+vue+'-'+nom+'.png'});
  await r.p.evaluate(()=>{ document.documentElement.setAttribute('data-theme','dark'); }); if(CAPT) await r.p.screenshot({path:CAPT+'/ACH-'+vue+'-'+nom+'-sombre.png'}); await r.p.evaluate(()=>{ document.documentElement.removeAttribute('data-theme'); });
  }
  ok(r.errs.length===0,nom+' : aucune erreur de page '+r.errs.join('|'));
 }
 /* 8. dépôt d'un plan : devis proposés, validation, lecture limitée aux ouvrages du plan */
 { const r=await neuf(1100); await r.p.evaluate(()=>{ window.devisPlanDepot('PL1'); }); await r.p.waitForTimeout(200);
  ok(await r.p.evaluate(()=>!!document.getElementById('dvpBand')&&/1 devis/.test(document.getElementById('dvpBand').innerText)),'dépôt : bandeau, un devis proposé');
  await r.p.click('#dvpBand [data-dvp="go"]'); await r.p.waitForTimeout(200);
  ok(await r.p.evaluate(()=>/Voici ce qui est à valider/.test(document.body.innerText)&&/Je modifie/.test(document.body.innerText)&&/Je décris ma méthode/.test(document.body.innerText)),'dépôt : fenêtre de validation');
  await r.p.click('[data-dv-c="accepte"]'); await r.p.waitForTimeout(300);
  ok(await r.p.evaluate(()=>!!document.querySelector('#ascPage .qTbl')),'dépôt : lecture du devis avec le plan ouverte');
  const pr=await r.p.evaluate(()=>window.assocTest.etat().prop.map(x=>x.tids).join()); ok(pr.length>0&&!/T5/.test(pr),'dépôt : seuls les ouvrages du plan déposé sont proposés '+pr);
  ok(await r.p.evaluate(()=>state.finDocs.filter(d=>d.id==='FIN-T')[0].lignes.every(l=>l.liens.length===0)),'dépôt : rien n’est lié sans validation');
  await r.p.evaluate(()=>{ window.assocOpen('FIN-T'); }); await r.p.evaluate(()=>{ window.devisPlanOuvrir('PL1'); }); await r.p.waitForTimeout(200); await r.p.click('[data-dv-c="modifie"]'); await r.p.waitForTimeout(200);
  ok(await r.p.evaluate(()=>!!document.getElementById('dvpOv')&&document.querySelectorAll('#dvpOv input').length>=1),'dépôt : Je modifie = je choisis moi-même un ou plusieurs devis');
  ok(r.errs.length===0,'dépôt : aucune erreur de page '+r.errs.join('|')); }
 /* 9. arabe : texte non traduit = Bientôt disponible, jamais de français brut en tableau */
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
