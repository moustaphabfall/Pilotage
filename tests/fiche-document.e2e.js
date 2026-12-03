/* Test navigateur : fiche de document refaite (page plein écran, rubans repliés, champs modifiables et mémorisés, 3 largeurs, clair et sombre).
   Lancer : node tests/fiche-document.e2e.js   (nécessite playwright et chromium) ; variable CAPT = dossier des captures */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+(process.env.INDEX||path.join(__dirname,'..','index.html')); let n=0, bad=0; const CAPT=process.env.CAPT||'';
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SEED=()=>{
 state.projet={nom:'Résidence A'}; state.niveaux=['RDC','R+1']; state.metiers=[{id:'m1',nom:'Gros œuvre'}];
 state.tasks=[{id:'T1',quoi:'Mur périphérique',niveau:'RDC',metierId:'m1',etat:'afaire',pct:0,dependances:[]}];
 const D=(id,nom,x)=>Object.assign({id,nom,docType:'Plan de coffrage',niveau:'RDC',emetteur:'',phase:'EXE',periode:'',zone:'',discipline:'Gros œuvre',type:'',numero:'001',indice:'A',format:'',etat:'aemettre',date:'2026-11-02',fichier:'coffrage.pdf',taille:1200,etapeNom:'E0',duree:5},x||{});
 state.documents=[D('D3','Plan de fondations',{docType:'Plan de fondations'}),D('D2','Plan de coffrage RDC'),D('D1','Plan de ferraillage RDC',{docType:'Plan de ferraillage',liens:[{id:'D2',rel:'condition'}]})];
 try{ persist(); }catch(_){ } try{ renderAll(); }catch(_){ } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,theme){ const ctx=await b.newContext({viewport:{width:w,height:w<500?844:900}}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1300); await p.evaluate(SEED); if(theme) await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),theme); return {p,errs}; }
 const ouv=p=>p.evaluate(()=>!!document.getElementById('fdPage'));
 const D=(p,id)=>p.evaluate(i=>{ const d=state.documents.find(x=>x.id===i); return JSON.parse(JSON.stringify(d)); },id);
 const noScrollX=p=>p.evaluate(()=>{ const e=document.querySelector('#fdPage'); return e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=window.innerWidth+1; });
 const smallTargets=p=>p.evaluate(()=>[...document.querySelectorAll('#fdPage button,#fdPage input:not([type=checkbox]):not([hidden]),#fdPage select')].filter(e=>e.offsetParent&&(e.getBoundingClientRect().height<43.5||e.getBoundingClientRect().width<43.5)).map(e=>(e.dataset.fdAct||e.dataset.fd||e.className)+':'+Math.round(e.getBoundingClientRect().width)+'x'+Math.round(e.getBoundingClientRect().height)));
 for(const [w,theme] of [[1180,''],[820,'sombre'],[390,''],[390,'sombre'],[1920,'']]){
  const {p,errs}=await neuf(w,theme); const tag=w+(theme?'-'+theme:'');
  /* ouverture par double-clic depuis le tableau des documents */
  await p.evaluate(()=>{ try{ window.pjOpenLib(); }catch(_){ } }); await p.waitForTimeout(600);
  const tr=await p.$('#pjDb tr[data-did="D2"]');
  if(tr){ const bx=await tr.boundingBox(); const cell=await tr.$('td:nth-child(3)')||tr; const cb=await cell.boundingBox(); await p.mouse.dblclick(cb.x+cb.width/2,cb.y+cb.height/2); await p.waitForTimeout(600); ok(await ouv(p),tag+' : double-clic sur la ligne ouvre la fiche'); }
  if(!(await ouv(p))) await p.evaluate(()=>window.pjOpenDoc('D2')); await p.waitForTimeout(300);
  ok(await ouv(p),tag+' : fiche ouverte');
  ok(await p.evaluate(()=>!document.querySelector('#modalBody .tf-grid')),tag+' : plus de boîtes encadrées de l’ancienne fiche');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#fdPage .fdB')].every(e=>e.hidden)&&document.querySelectorAll('#fdPage .fdH[aria-expanded="false"]').length===5),tag+' : tout replié par défaut');
  ok(await noScrollX(p),tag+' : pas de défilement horizontal (replié)');
  if(CAPT) await p.screenshot({path:path.join(CAPT,'fiche-doc-'+tag+'-replie.png')});
  await p.click('[data-fd-all]'); await p.waitForTimeout(250);
  ok(await p.evaluate(()=>document.querySelectorAll('#fdPage .fdH[aria-expanded="true"]').length===5),tag+' : Tout déplier');
  ok(await noScrollX(p),tag+' : pas de défilement horizontal (déplié)');
  const sm=await smallTargets(p); ok(sm.length===0,tag+' : zones tactiles >= 44 px '+JSON.stringify(sm));
  ok(await p.evaluate(()=>{ const t=document.querySelector('#fdPage .fdTitle').getBoundingClientRect(), r=[...document.querySelectorAll('#fdPage .fdRail button,#fdPage .fdSide button')].map(e=>e.getBoundingClientRect()); return !r.some(q=>!(q.right<=t.left||q.left>=t.right||q.bottom<=t.top||q.top>=t.bottom)); }),tag+' : le titre ne chevauche rien');
  ok(await p.evaluate(()=>{ const g=document.querySelector('[data-s="pln"] .fdG'); return !!g&&/Plan de coffrage RDC/.test(g.querySelector('.fdGn').innerText)&&/Plan de ferraillage RDC|Plan de fondations/.test(g.innerText)&&g.querySelectorAll('[data-fd-go]').length>=1; }),tag+' : graphe avec nœud du document au milieu et voisins');
  if(CAPT) await p.screenshot({path:path.join(CAPT,'fiche-doc-'+tag+'-deplie.png')});
  if(w===1180&&!theme){
   /* modification de chaque groupe de champs */
   await p.waitForTimeout(1000); /* l'historique d'annulation regroupe les changements de moins de 0,8 s */
   const set=async(sel,val)=>{ await p.fill(sel,String(val)); await p.dispatchEvent(sel,'change'); await p.waitForTimeout(80); };
   await set('[data-fd="nom"]','Coffrage niveau 0'); await set('[data-fd="indice"]','B'); await p.selectOption('[data-fd="docType"]','Plan de ferraillage'); await p.selectOption('[data-fd="niveau"]','R+1'); await p.selectOption('[data-fd="etat"]','vso');
   await set('[data-fd="phase"]','PRO'); await set('[data-fd="periode"]','P2'); await set('[data-fd="duree"]',12);
   await p.selectOption('[data-fd="typeStructureId"]',{index:1}); await p.waitForTimeout(100);
   let d=await D(p,'D2');
   ok(d.nom==='Coffrage niveau 0'&&d.indice==='B'&&d.docType==='Plan de ferraillage'&&d.niveau==='R+1'&&d.etat==='vso','groupe Document enregistré '+JSON.stringify([d.nom,d.indice,d.docType,d.niveau,d.etat]));
   ok(d.phase==='PRO'&&d.periode==='P2','groupe Projet enregistré'); ok(String(d.duree)==='12'&&!!d.dateFin,'groupe Planning enregistré (durée, fin prévue)'); ok(!!d.typeStructureId,'groupe Métier enregistré (type structural)');
   ok(await p.evaluate(()=>document.querySelector('[data-fd-fin]').innerText!=='—'&&/Coffrage niveau 0/.test(document.querySelector('.fdTitle').innerText)),'fin prévue et titre mis à jour sur place');
   /* le lot du ruban Projet est celui du ruban Métier */
   await set('[data-fd="discipline"]','Gros œuvre'); await p.waitForTimeout(250);
   ok(await p.evaluate(()=>document.querySelector('[data-fd-lot]').innerText===document.querySelector('[data-fd="discipline"]').value),'Métier : même lot que le ruban Projet');
   /* annuler / rétablir */
   await p.waitForTimeout(1000); await set('[data-fd="phase"]','ZZ'); ok((await D(p,'D2')).phase==='ZZ','phase modifiée avant annulation');
   await p.click('#fdPage [data-undo]'); await p.waitForTimeout(400); ok(await ouv(p),'annuler : la fiche reste ouverte'); ok((await D(p,'D2')).phase==='PRO'&&await p.evaluate(()=>document.querySelector('[data-fd="phase"]').value==='PRO'),'annuler : la valeur revient et la fiche se met à jour');
   await p.click('#fdPage [data-redo]'); await p.waitForTimeout(400); ok(await ouv(p)&&(await D(p,'D2')).phase==='ZZ','rétablir : la valeur revient');
   /* lecteur : message clair tant que le lecteur n'existe pas */
   await p.click('#fdPage [data-fd-act="read"]'); await p.waitForTimeout(200);
   ok(await p.evaluate(()=>/lecteur/i.test((document.getElementById('clipToast')||{}).innerText||'')||typeof window.docLecteurOuvrir==='function'),'Lire le document : message clair ou lecteur appelé');
   /* ajout d'une photo */
   await p.setInputFiles('[data-fd-photoin]',{name:'p.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64')}); await p.waitForTimeout(500);
   ok(await p.evaluate(()=>document.querySelectorAll('#fdPage .fdPhi').length===1),'photo ajoutée');
   /* persistance après rechargement */
   await p.waitForTimeout(600); await p.reload(); await p.waitForTimeout(1500);
   await p.evaluate(()=>window.pjOpenDoc('D2')); await p.waitForTimeout(400);
   d=await D(p,'D2'); ok(d.nom==='Coffrage niveau 0'&&d.indice==='B'&&String(d.duree)==='12'&&d.phase==='ZZ'&&(d.photos||[]).length===1,'persistance après rechargement');
   ok(await p.evaluate(()=>document.querySelector('[data-fd="nom"]').value==='Coffrage niveau 0'&&document.querySelectorAll('#fdPage .fdH[aria-expanded="true"]').length===5),'valeurs et sections dépliées reprises après rechargement');
   /* Retour : un seul bouton, la fiche se ferme */
   ok(await p.evaluate(()=>document.querySelectorAll('#fdPage [data-fd-act="back"]').length===1),'un seul bouton Retour');
   await p.click('#fdPage [data-fd-act="back"]'); await p.waitForTimeout(200); ok(!(await ouv(p)),'Retour ferme la fiche');
   /* nature « planning » : ouvre toujours la fiche de planning historique */
   await p.evaluate(()=>{ state.documents.find(x=>x.id==='D3').nature='planning'; window.pjOpenDoc('D3'); }); await p.waitForTimeout(300); ok(!(await ouv(p))&&await p.evaluate(()=>!!document.querySelector('#modalBody .pjp-top')),'nature Planning : fiche de planning conservée');
  }
  ok(errs.length===0,tag+' : aucune erreur de page '+errs.join('|'));
 }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
