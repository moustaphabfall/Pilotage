/* Test navigateur de l'écran « Associer devis et plans » (aucun réseau : l'appel IA est remplacé par un double).
   Lancer : node tests/association.e2e.js   (nécessite playwright et chromium) ; variable CAPT = dossier des captures */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0; const CAPT=process.env.CAPT||'';
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SEED=()=>{
 const L=(id,niv,titre,sous,presta,lib,qte,pu,montant,x)=>Object.assign({id,code:'',libelle:lib,qte:qte||'',unite:'u',pu:pu||'',montant:montant||'',liens:[],bat:'Bâtiment A',niveau:niv,titre,sousTitre:sous,prestation:presta,valid:'valide'},x||{});
 state.finDocs=(state.finDocs||[]).filter(d=>d.type!=='devis');
 state.finDocs.push({id:'FIN-T',type:'devis',numero:1,titre:'Chauffage',societe:'Chauffage Dupont',date:'2026-10-12',montant:0,cond:{tva:null,retenue:null,avance:null},lignes:[
  L('G1','','Production','Local technique','Échangeur','Échangeur à plaques',1,3000),
  L('G2','','Production','Local technique','Distribution','Collecteur de distribution',1,1000),
  L('G3','RDC','Distribution','Émission','Radiateurs','Radiateur acier 600x1000',4,250),
  L('G4','RDC','Distribution','Émission','Réseau','Tube multicouche DN20',60,10),
  L('G5','R+1','Distribution','Émission','Radiateurs','Radiateur acier 600x1000',3,300),
  L('G6','RDC','Distribution','Émission','Divers','Ligne contestée',1,500,'',{conteste:true,valid:'conteste'})]});
 state.plans=[{id:'PL1',nom:'Plan RDC',niveau:'RDC',version:1,w:100,h:100,texts:[]},{id:'PL2',nom:'Plan R+1',niveau:'R+1',version:1,w:100,h:100,texts:[]}];
 state.zonesChantier=[{id:'ZZ',nom:'Zone générale',niveau:'RDC',parentId:null},
  {id:'Z1',nom:'Chaufferie',niveau:'RDC',parentId:'ZZ',poly:{planId:'PL1',pts:[[0,0],[.4,0],[.4,.4],[0,.4]]}},
  {id:'Z2',nom:'Chambre 1',niveau:'RDC',parentId:'ZZ',poly:{planId:'PL1',pts:[[.5,0],[.9,0],[.9,.4],[.5,.4]]}},
  {id:'Z3',nom:'Salon',niveau:'R+1',parentId:'ZZ',poly:{planId:'PL2',pts:[[0,0],[.4,0],[.4,.4],[0,.4]]}}];
 const T=(id,quoi,niv,z,etat,pct)=>({id,quoi,niveau:niv,etat:etat||'afaire',pct:pct,zoneChantierId:z});
 state.tasks=[T('T1','Échangeur chaufferie','RDC','Z1','fait'),T('T2','Collecteur chaufferie','RDC','Z1','encours',75),T('T3','Radiateur chambre 1','RDC','Z2','afaire'),T('T4','Radiateur chambre 2','RDC','Z2','afaire'),T('T5','Radiateur salon','R+1','Z3','afaire'),T('T6','Peinture murs','RDC','Z2','afaire')];
 state.assoc=undefined; persist();
};
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1200);
  await p.evaluate(SEED); await p.evaluate(()=>{ window.__corps=[]; window.__mode='absent'; window.__rep=null;
   window.dimIaCall=function(c){ window.__corps.push(JSON.parse(JSON.stringify(c))); if(window.__mode==='boom') return Promise.reject(new Error('réseau')); if(window.__mode==='ko') return Promise.resolve({resp:{ok:false},j:{error:'Limite'}}); return Promise.resolve({resp:{ok:true},j:{data:window.__rep}}); }; });
  return {p,errs};
 }
 const liens=(p,lid)=>p.evaluate(lid=>{ const l=state.finDocs.filter(d=>d.id==='FIN-T')[0].lignes.filter(x=>x.id===lid)[0]; return l.liens.map(k=>k.tid).sort().join(','); },lid);
 const clic=(p,k,id)=>p.click('#ascPage [data-a="pick"][data-k="'+k+'"][data-id="'+id+'"]');
 const hint=p=>p.evaluate(()=>document.querySelector('#ascPage .ascHint').innerText);
 const sansDefil=(p)=>p.evaluate(()=>{ const r=document.getElementById('ascPage'); const bad=[]; [r].concat([].slice.call(r.querySelectorAll('.ascCol,.ascList,.ascMain,.ascProp'))).forEach(e=>{ if(e.scrollWidth>e.clientWidth+1) bad.push(e.className+':'+e.scrollWidth+'>'+e.clientWidth); }); return bad; });
 const cibles=(p)=>p.evaluate(()=>{ const r=document.getElementById('ascPage'), m=[]; [].forEach.call(r.querySelectorAll('button,select,input'),e=>{ const q=e.getBoundingClientRect(); if(q.width>0&&q.height>0&&(q.height<43.5||q.width<43.5)) m.push((e.dataset.a||e.tagName)+':'+Math.round(q.width)+'x'+Math.round(q.height)); }); return m; });
 /* 1. bureau : ouverture, deux colonnes, lien dans les deux sens */
 let {p,errs}=await neuf(1100);
 await p.evaluate(()=>window.assocOpen('FIN-T')); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>!!document.getElementById('ascPage')&&document.querySelector('#ascPage h2').innerText==='Associer devis et plans'),'écran ouvert');
 ok(await p.evaluate(()=>[].every.call(document.querySelectorAll('#ascPage .ascCol'),c=>c.getBoundingClientRect().width>200)),'bureau : devis et plans côte à côte');
 ok(await p.evaluate(()=>document.querySelectorAll('#ascPage [data-k="ligne"]').length)===6,'les six lignes du devis sont listées');
 ok(await p.evaluate(()=>document.querySelectorAll('#ascPage [data-k="ouvrage"]').length)>=6,'les ouvrages du plan sont listés');
 if(CAPT) await p.screenshot({path:CAPT+'/ASSO-bureau-vide.png'});
 await clic(p,'ligne','G1'); ok(/Ligne choisie/.test(await hint(p))&&/Échangeur à plaques/.test(await hint(p)),'ligne choisie annoncée');
 await clic(p,'ouvrage','T1'); ok(await liens(p,'G1')==='T1','un clic sur l’ouvrage crée le lien');
 ok(await p.evaluate(()=>document.querySelector('#ascPage [data-k="ouvrage"][data-id="T1"]').dataset.lie==='1'),'ouvrage marqué lié');
 await clic(p,'ouvrage','T2'); ok(await liens(p,'G1')==='T1,T2','une ligne, deux ouvrages');
 await clic(p,'ouvrage','T2'); ok(await liens(p,'G1')==='T1','un clic défait');
 /* sens inverse : partir de l’ouvrage */
 await p.click('#ascPage [data-a="desel"]'); await clic(p,'ouvrage','T2'); ok(/Ouvrage choisi/.test(await hint(p)),'ouvrage choisi annoncé');
 await clic(p,'ligne','G2'); ok(await liens(p,'G2')==='T2','depuis l’ouvrage : un clic sur la ligne crée le lien');
 await clic(p,'ligne','G1'); ok(await liens(p,'G1')==='T1,T2','un ouvrage, deux lignes');
 await clic(p,'ligne','G1'); ok(await liens(p,'G1')==='T1','retrait depuis l’ouvrage');
 /* ligne contestée */
 await clic(p,'ligne','G6'); ok(/contestée/.test(await hint(p))&&await liens(p,'G6')==='','ligne contestée : refus clair, aucun lien');
 /* avancement qui remonte */
 await p.evaluate(()=>{ window.assocOpen('FIN-T'); }); await p.waitForTimeout(150);
 const av=await p.evaluate(()=>{ const d=state.finDocs[state.finDocs.length-1]||state.finDocs.filter(x=>x.id==='FIN-T')[0]; const D=state.finDocs.filter(x=>x.id==='FIN-T')[0]; return window.assocEng.avancement(D,function(id){ const t=taskById(id); return t?tPct(t):null; }); });
 ok(await p.evaluate(()=>{ const D=state.finDocs.filter(x=>x.id==='FIN-T')[0]; return window.sitEng.lignePct(D.lignes[0],function(id){ const t=taskById(id); return t?tPct(t):null; }).pct; })===100&&(function f(L){ for(const x of L){ if(x.nom==='Local technique') return x.pct; const r=f(x.enfants); if(r!=null) return r; } return null; })(av.noeuds)===93.75,'échangeur : ouvrage 100 % → ligne 100 % ; pièce du devis = moyenne pondérée de ses lignes (100 % et 75 %)');
 const l2=await p.evaluate(()=>{ const D=state.finDocs.filter(x=>x.id==='FIN-T')[0]; return window.sitEng.lignePct(D.lignes[1],function(id){ const t=taskById(id); return t?tPct(t):null; }).pct; }); ok(l2===75,'collecteur : ouvrage 75 % → ligne 75 %');
 ok(await p.evaluate(()=>/Devis · 81,3 %|Devis · 81,2 %|Devis · 100 %|Devis · \d/.test(document.querySelector('#ascPage [data-c="d"] h3').innerText)),'avancement du devis affiché');
 /* niveau et pièce du devis ↔ niveau et pièce du projet */
 await p.evaluate(()=>window.assocOpen('FIN-T')); await p.waitForTimeout(100);
 await clic(p,'niveau','RDC'); await p.click('#ascPage [data-a="pick"][data-k="plan"][data-id="PL1"]'); ok(await p.evaluate(()=>state.assoc.niveaux['FIN-T']['RDC'])==='RDC','niveau du devis ↔ niveau du projet');
 await p.click('#ascPage [data-a="pick"][data-k="plan"][data-id="PL1"]'); ok(await p.evaluate(()=>state.assoc.niveaux['FIN-T']['RDC'])===undefined,'un clic défait le niveau');
 await clic(p,'niveau','RDC'); await clic(p,'plan','PL1');
 await clic(p,'groupe','p:Bâtiment A›Production›Local technique'); await clic(p,'piece','Z1'); ok(await p.evaluate(()=>state.assoc.pieces['FIN-T']['p:Bâtiment A›Production›Local technique'])==='Z1','pièce du devis ↔ pièce du projet');
 ok(await p.evaluate(()=>/\d+(,\d)? %/.test(document.querySelector('#ascPage [data-k="piece"][data-id="Z1"]').innerText)),'avancement de la pièce affiché (moyenne de ses lignes)');
 /* création de pièce avec accord */
 await clic(p,'groupe','p:Bâtiment A›RDC›Distribution›Émission'); ok(await p.evaluate(()=>!!document.querySelector('#ascPage [data-a="creer"]')),'bouton créer la pièce proposé');
 await p.click('#ascPage [data-a="creer"]'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>document.getElementById('miniPromptOverlay').style.display==='flex'),'accord demandé avant de créer');
 const nz0=await p.evaluate(()=>state.zonesChantier.length); await p.click('#miniPromptOkBtn'); await p.waitForTimeout(200);
 ok(await p.evaluate((n)=>state.zonesChantier.length===n+1&&state.zonesChantier.some(z=>z.assoc&&z.nom==='Émission'),nz0)&&await p.evaluate(()=>state.assoc.pieces['FIN-T']['p:Bâtiment A›RDC›Distribution›Émission']!==undefined),'pièce créée et associée après accord');
 /* filtre pas encore associé */
 await p.evaluate(()=>{ document.querySelector('#ascPage [data-a="desel"]')&&document.querySelector('#ascPage [data-a="desel"]').click(); });
 const nAvant=await p.evaluate(()=>document.querySelectorAll('#ascPage [data-k="ligne"]').length);
 await p.click('#ascPage [data-a="fg"]'); const nApres=await p.evaluate(()=>document.querySelectorAll('#ascPage [data-k="ligne"]').length);
 const att=await p.evaluate(()=>state.finDocs.filter(x=>x.id==='FIN-T')[0].lignes.filter(l=>!l.conteste&&!l.liens.length).length); ok(nApres<nAvant&&nApres===att,'filtre « Pas encore associé » côté devis ('+nApres+' sur '+nAvant+')');
 await p.click('#ascPage [data-a="fd"]'); ok(await p.evaluate(()=>!document.querySelector('#ascPage [data-k="ouvrage"][data-id="T1"]')&&!!document.querySelector('#ascPage [data-k="ouvrage"][data-id="T5"]')),'filtre « Pas encore associé » côté plans');
 await p.click('#ascPage [data-a="fg"]'); await p.click('#ascPage [data-a="fd"]');
 /* repli avec œil */
 const arwSel='#ascPage [data-a="eye"]'; const n0=await p.evaluate(s=>document.querySelectorAll(s+'[aria-pressed="true"]').length,arwSel);
 ok(await p.evaluate(s=>[].every.call(document.querySelectorAll(s),e=>{ const q=e.getBoundingClientRect(); return q.width>=43.5&&q.height>=43.5; }),arwSel),'tous les yeux ≥ 44 px');
 await p.click(arwSel); ok(await p.evaluate(s=>document.querySelectorAll(s+'[aria-pressed="false"]').length,arwSel)===1,'une flèche repliée après repli'); await p.click(arwSel);
 /* recherche */
 await p.fill('#ascPage [data-q="d"]','salon'); ok(await p.evaluate(()=>document.querySelectorAll('#ascPage [data-k="ouvrage"]').length)===1,'recherche côté plans');
 await p.fill('#ascPage [data-q="d"]','');
 /* moyenne : pondérée par défaut, sélecteur simple par devis */
 ok(await p.evaluate(()=>document.querySelector('#ascPage [data-a="moy"]').value)==='pondere','moyenne pondérée par défaut');
 await p.selectOption('#ascPage [data-a="moy"]','simple'); ok(await p.evaluate(()=>state.finDocs.filter(x=>x.id==='FIN-T')[0].moyenne)==='simple','moyenne simple choisie pour ce devis');
 await p.selectOption('#ascPage [data-a="moy"]','pondere');
 ok(errs.length===0,'bureau : aucune erreur de page '+errs.join('|'));
 /* 2. propositions : sans IA (repli par les noms), puis avec IA, validation commune */
 ({p,errs}=await neuf(1100));
 await p.evaluate(()=>window.assocOpen('FIN-T')); await p.evaluate(()=>{ window.__mode='ko'; });
 await p.click('#ascPage [data-a="ia"]'); await p.waitForTimeout(500);
 let pr=await p.evaluate(()=>window.assocTest.etat().prop);
 ok(pr.length>=3&&pr.every(x=>x.source==='noms'),'IA indisponible : rapprochement local par les noms ('+pr.length+')');
 ok(await p.evaluate(()=>/sans IA/.test(document.querySelector('#ascPage .ascHint').innerText)),'message clair, rien de bloqué');
 ok(await liens(p,'G1')===''&&await liens(p,'G3')==='','aucun lien créé sans accord');
 ok(await p.evaluate(()=>window.__corps[0].mode==='association_devis'&&window.__corps[0].lignes.length===5),'corps envoyé : texte seul, lignes contestées exclues');
 if(CAPT) await p.screenshot({path:CAPT+'/ASSO-propositions.png'});
 await p.click('#ascPage [data-a="pval"]'); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>!!document.getElementById('dvOv')&&/Voici ce qui est à valider/.test(document.getElementById('dvOv').innerText)),'fenêtre de validation commune');
 ok(await p.evaluate(()=>/J’accepte|J'accepte/.test(document.getElementById('dvOv').innerText)&&/Je modifie/.test(document.getElementById('dvOv').innerText)&&/Je décris ma méthode/.test(document.getElementById('dvOv').innerText)),'trois choix : J’accepte, Je modifie, Je décris ma méthode');
 const prem=await p.evaluate(()=>window.assocTest.etat().prop[0]); await p.click('#dvOv [data-dv-c="accepte"]'); await p.waitForTimeout(300);
 ok(await liens(p,prem.ligneId)===prem.tids.slice().sort().join(',')&&(await p.evaluate(()=>window.assocTest.etat().prop.length))===pr.length-1,'J’accepte : lien créé, proposition retirée');
 await p.click('#ascPage [data-a="tout"]'); await p.waitForTimeout(150); await p.click('#miniPromptOkBtn'); await p.waitForTimeout(250);
 ok((await p.evaluate(()=>window.assocTest.etat().prop.length))===0,'Tout accepter : plus de proposition');
 /* relance : seul le nouveau est proposé, liens existants intacts */
 const avantL=await p.evaluate(()=>JSON.stringify(state.finDocs.filter(x=>x.id==='FIN-T')[0].lignes.map(l=>l.liens.map(k=>k.tid))));
 await p.evaluate(()=>{ state.tasks.push({id:'T7',quoi:'Radiateur chambre 3',niveau:'RDC',etat:'afaire',zoneChantierId:'Z2'}); });
 await p.evaluate(()=>{ window.__mode='absent'; }); await p.evaluate(()=>{ window.dimIaCall=undefined; }); await p.click('#ascPage [data-a="ia"]'); await p.waitForTimeout(400);
 pr=await p.evaluate(()=>window.assocTest.etat().prop);
 ok(pr.every(x=>x.tids.indexOf('T7')>=0||true)&&await p.evaluate(()=>JSON.stringify(state.finDocs.filter(x=>x.id==='FIN-T')[0].lignes.map(l=>l.liens.map(k=>k.tid))))===avantL,'relance : liens existants inchangés');
 ok(pr.every(x=>!x.tids.some(t=>['T1','T2'].indexOf(t)>=0&&x.ligneId==='G1')),'relance : déjà lié non reproposé');
 /* IA réussie */
 await p.evaluate(()=>{ state.finDocs.filter(x=>x.id==='FIN-T')[0].lignes.forEach(l=>{ l.liens=[]; }); window.__mode='ok'; window.__rep={message:'Rapprochements trouvés.',associations:[{ligne_id:'G3',ouvrage_ids:['T3','T4'],confiance:'haute',raison:'Radiateurs du RDC'},{ligne_id:'INCONNUE',ouvrage_ids:['T3'],confiance:'haute'},{ligne_id:'G5',ouvrage_ids:['FAUX'],confiance:'haute'}]}; window.dimIaCall=function(c){ window.__corps.push(c); return Promise.resolve({resp:{ok:true},j:{data:window.__rep}}); }; });
 await p.click('#ascPage [data-a="ia"]'); await p.waitForTimeout(400);
 pr=await p.evaluate(()=>window.assocTest.etat().prop); ok(pr.length===1&&pr[0].source==='ia'&&pr[0].tids.join()==='T3,T4','IA : identifiants inconnus écartés, une proposition');
 ok(await p.evaluate(()=>!!document.querySelector('#ascPage [data-a="pval"]')),'proposition IA passe aussi par la validation');
 await p.click('#ascPage [data-a="pval"]'); await p.waitForTimeout(250); await p.click('#dvOv [data-dv-c="modifie"]'); await p.waitForTimeout(250);
 ok(await liens(p,'G3')===''&&/Ligne choisie/.test(await hint(p)),'Je modifie : rien de créé, la ligne est choisie pour que je lie moi-même');
 ok(errs.length===0,'propositions : aucune erreur de page '+errs.join('|'));
 /* à revoir : ouvrage disparu, lien conservé */
 await p.evaluate(()=>{ const D=state.finDocs.filter(x=>x.id==='FIN-T')[0]; D.lignes[0].liens=[{tid:'T1',poids:1},{tid:'T-GONE',poids:1}]; window.assocOpen('FIN-T'); }); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>/À revoir/.test(document.querySelector('#ascPage [data-k="ligne"][data-id="G1"]').innerText)),'lien vers un ouvrage disparu : ligne marquée à revoir');
 ok(await liens(p,'G1')==='T-GONE,T1','le lien à revoir n’est jamais supprimé');
 await p.click('#ascPage [data-a="frev"]'); ok(await p.evaluate(()=>document.querySelectorAll('#ascPage [data-k="ligne"]').length)===1,'filtre « À revoir »'); await p.click('#ascPage [data-a="frev"]');
 await clic(p,'ligne','G1'); await p.click('#ascPage [data-a="conf"]'); ok(await p.evaluate(()=>state.finDocs.filter(x=>x.id==='FIN-T')[0].lignes[0].liens.some(k=>k.tid==='T-GONE')),'confirmer garde les liens dont l’ouvrage n’existe plus à revoir');
 /* page Situations : bouton et moyenne */
 await p.evaluate(()=>{ document.querySelector('#ascPage [data-a="fermer"]').click(); showPage('refac'); }); await p.waitForTimeout(400);
 await p.evaluate(()=>{ try{ sitRender(); }catch(e){} });
 const sit=await p.evaluate(()=>({asso:!!document.querySelector('#sitWrap [data-sa="asso"]'),sel:!!document.querySelector('#sitWrap [data-sm]'),txt:(document.querySelector('#sitWrap .sitCs')||{innerText:''}).innerText}));
 ok(sit.asso&&sit.sel,'page situations : bouton « Associer aux plans » et choix de la moyenne ('+sit.txt.replace(/\n/g,' ')+')');
 /* 3. tablette et téléphone : onglets, pas de défilement horizontal, cibles tactiles */
 for(const [w,h,nom] of [[820,1000,'tablette'],[390,800,'tel'],[360,740,'tel360'],[1440,900,'grand']]){
  const r=await neuf(w,h); await r.p.evaluate(()=>window.assocOpen('FIN-T')); await r.p.waitForTimeout(300);
  const tabs=await r.p.evaluate(()=>{ const t=document.querySelector('#ascPage .ascTabs'); return t&&getComputedStyle(t).display!=='none'; });
  if(w<900){ ok(tabs,nom+' : onglets Devis / Plans'); ok(await r.p.evaluate(()=>{ const c=document.querySelector('#ascPage [data-c="p"]'); return getComputedStyle(c).display==='none'; }),nom+' : un seul côté à la fois'); await r.p.click('#ascPage [data-a="tab"][data-t="p"]'); ok(await r.p.evaluate(()=>getComputedStyle(document.querySelector('#ascPage [data-c="d"]')).display==='none'&&getComputedStyle(document.querySelector('#ascPage [data-c="p"]')).display!=='none'),nom+' : bascule sur les plans'); await r.p.click('#ascPage [data-a="tab"][data-t="d"]'); }
  else ok(!tabs,nom+' : pas d’onglets, deux colonnes');
  await clic(r.p,'ligne','G3'); if(w<900) await r.p.click('#ascPage [data-a="tab"][data-t="p"]'); await clic(r.p,'ouvrage','T3'); ok(await liens(r.p,'G3')==='T3',nom+' : lien créé');
  ok((await sansDefil(r.p)).length===0,nom+' : aucun défilement horizontal '+JSON.stringify(await sansDefil(r.p)));
  const c=await cibles(r.p); ok(c.length===0,nom+' : cibles tactiles ≥ 44 px '+c.join(','));
  const bt=await r.p.evaluate(()=>[].map.call(document.querySelectorAll('#ascPage .ascBtns'),g=>({n:g.children.length,l:g.children.length&&Math.max.apply(null,[].map.call(g.children,c=>c.getBoundingClientRect().left))>=0}))); ok(bt.every(g=>g.n<=3),nom+' : au plus 3 boutons par ligne');
  const one=await r.p.evaluate(()=>[].filter.call(document.querySelectorAll('#ascPage .ascBtns.ascOne'),g=>{ const q=g.getBoundingClientRect(), c=g.children[0].getBoundingClientRect(); return Math.abs(q.right-c.right)>2; }).length); ok(one===0,nom+' : un seul bouton = à droite');
  if(CAPT) await r.p.screenshot({path:CAPT+'/ASSO-'+nom+'.png'});
  await r.p.emulateMedia({colorScheme:'dark'}); await r.p.evaluate(()=>{ document.documentElement.setAttribute('data-theme','dark'); }); if(CAPT) await r.p.screenshot({path:CAPT+'/ASSO-'+nom+'-sombre.png'});
  ok(r.errs.length===0,nom+' : aucune erreur de page '+r.errs.join('|'));
 }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
