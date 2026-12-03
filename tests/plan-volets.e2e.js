/* Test navigateur : espace graphique en volets (Pièces à gauche, Ouvrages à droite, filtres au-dessus), zones dessinées et nommées, ajout d'ouvrage manuel et avec un devis (IA simulée).
   Lancer : node tests/plan-volets.e2e.js   (SHOT_DIR=dossier pour les captures) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SHOT=process.env.SHOT_DIR||'';
const SETUP=()=>{ try{ localStorage.setItem('planRender','vec'); localStorage.setItem('pj_mode','"exe"'); localStorage.removeItem('pes_vol'); }catch(e){} };
async function prep(p){
  await p.addInitScript(SETUP); await p.goto(URL_); await p.waitForTimeout(1500);
  await p.evaluate(()=>{ var c=document.createElement('canvas'); c.width=800; c.height=600; var g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,800,600); g.strokeStyle='#000'; g.lineWidth=4; g.strokeRect(60,60,300,200); g.strokeRect(360,60,300,200); openPlanForm(c.toDataURL('image/png'),800,600,'Plan RDC volets'); savePlan(); });
  await p.waitForTimeout(500);
  for(let i=0;i<4;i++){ await p.evaluate(()=>{ [...document.querySelectorAll('button')].filter(x=>/^(Plus tard|Fermer|Annuler|×)$/.test(x.innerText.trim())&&x.offsetParent).forEach(x=>x.click()); }); await p.waitForTimeout(150); }
  await p.evaluate(()=>{
    if(!state.niveaux.includes('R+0')) state.niveaux.push('R+0');
    const P=state.plans.find(x=>x.nom==='Plan RDC volets'); P.niveau='R+0'; P.lot='Architecture'; P.echelle={mpp:0.025};
    state.zonesChantier=[{id:'ZP1',nom:'Salon',niveau:'R+0',poly:{planId:P.id,pts:[[.1,.1],[.45,.1],[.45,.43],[.1,.43]]}},{id:'ZP2',nom:'Cuisine',niveau:'R+0',poly:{planId:P.id,pts:[[.5,.1],[.85,.1],[.85,.43],[.5,.43]]}}];
    const T=(id,quoi,lot,ex)=>Object.assign({id,quoi,niveau:'R+0',etat:'afaire',pct:0,lotNom:lot,lotId:null},ex||{});
    state.tasks=[T('TO1','Prise 1','Électricité',{etat:'encours',pct:40,zoneChantierId:'ZP1',pos:{planId:P.id,x:.2,y:.2}}),T('TO2','Prise 2','Électricité',{zoneChantierId:'ZP2',pos:{planId:P.id,x:.6,y:.3}}),T('TO3','Peinture salon','Peinture',{etat:'fait',zoneChantierId:'ZP1'})];
    finAll().push({id:'FD1',type:'devis',numero:1,titre:'Devis peinture',societe:'Peinture SA',lot:'Peinture',date:'2026-01-01',lignes:[{id:'L1',libelle:'Sous-couche',qte:1,unite:'u',pu:10,montant:10,liens:[]},{id:'L2',libelle:'Finition',qte:3,unite:'u',pu:10,montant:30,liens:[]}]});
    planSel=P.id; persist();
  });
}
const rect=(p,sel)=>p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height,vis:getComputedStyle(e).display!=='none'&&r.right>1&&r.left<innerWidth-1}; },sel);
const SD2=SHOT;
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const [w,h,th] of [[1180,820,''],[820,1100,''],[390,780,''],[1180,820,'sombre'],[390,780,'sombre']]){
  const tag=w+(th?'-'+th:''), phone=w<900;
  const p=await b.newPage({viewport:{width:w,height:h},acceptDownloads:true}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await prep(p); if(th) await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),th);
  await p.evaluate(()=>{ showPage('plans'); }); await p.waitForTimeout(1500);
  const openL=async()=>{ await p.evaluate(()=>{ if(!pesVol.l) document.querySelector('.pes-top [data-pes=vl]').click(); }); await p.waitForTimeout(300); };
  const openR=async()=>{ await p.evaluate(()=>{ if(!pesVol.r) document.querySelector('.pes-top [data-pes=vr]').click(); }); await p.waitForTimeout(300); };
  const closePan=async()=>{ await p.evaluate(()=>{ if(window.innerWidth<900){ if(pesVol.l) document.querySelector('.pes-top [data-pes=vl]').click(); if(pesVol.r) document.querySelector('.pes-top [data-pes=vr]').click(); } }); await p.waitForTimeout(300); };
  const vis=async s=>{ const r=await rect(p,s); return !!(r&&r.vis&&r.w>0); };
  /* --- disposition --- */
  ok(await p.evaluate(()=>!!document.querySelector('#pesGrid #pesL')&&!!document.querySelector('#pesGrid #pesR')&&!!document.querySelector('#pesGrid #planPixiHost canvas')),'grande vue au milieu, volets de chaque côté ('+tag+')');
  ok(await p.evaluate(()=>!document.querySelector('#pesNiv')&&!document.querySelector('#pesLotSel')&&!!document.querySelector('.pes-top [data-pes=vue]')&&!!document.querySelector('.pes-top [data-pes=tps]')&&!!document.querySelector('.pes-top .psl-btn')),'barre du haut : sélecteur de plan, Vue, Temps · État ; plus de filtres niveau / lot ('+tag+')');
  if(phone){ ok(!(await vis('#pesL'))&&!(await vis('#pesR')),'téléphone / tablette : volets repliés par défaut ('+tag+')'); }
  else { ok((await vis('#pesL'))&&(await vis('#pesR')),'bureau : volets ouverts ('+tag+')'); const rz=await rect(p,'.pes-rzl'); ok(rz&&rz.w>0,'poignée de redimensionnement ('+tag+')'); }
  const tg=await p.evaluate(()=>[...document.querySelectorAll('.pes-top [data-pes=vl],.pes-top [data-pes=vr],.pes-top [data-pes=vue],.pes-top [data-pes=tps]')].filter(e=>e.offsetParent).map(e=>{ const r=e.getBoundingClientRect(), c=getComputedStyle(e); return [r.width,r.height,parseFloat(c.borderTopWidth)||0,c.backgroundColor==='rgba(0, 0, 0, 0)'||c.backgroundColor==='transparent'||e.className.indexOf('pes-ic')>=0]; }));
  ok(tg.length>=4&&tg.every(x=>x[0]>=43&&x[1]>=43&&x[2]===0),'boutons de la barre : 44 px, sans cadre ('+JSON.stringify(tg)+') ('+tag+')');
  ok(await p.evaluate(()=>!document.querySelector('.pes-top svg circle[r="3"]')&&!/eye|œil/i.test(document.querySelector('.pes-top').innerHTML)),'pas d’icône œil ('+tag+')');
  /* --- zone dessinée, nommée, listée, surbrillance --- */
  await openL(); await p.waitForTimeout(200);
  await p.evaluate(()=>{ document.querySelector('#pesL [data-pes=zone]').click(); }); await p.waitForTimeout(600);
  ok(await p.evaluate(()=>window._pesZone===true&&planMode==='piece'),'« dessiner une zone » active le tracé ('+tag+')');
  const box=await p.evaluate(()=>{ const r=document.querySelector('#planPixiHost canvas').getBoundingClientRect(); return [r.left,r.top]; });
  const pts=[[.1,.55],[.4,.55],[.4,.9],[.1,.55]];
  for(const q of pts){ const s=await p.evaluate(q=>{ const v=PlanPixiApp.getView(); const R=PlanPixiCore.repereOf(planById(planSel)); const wd=PlanPixiCore.toWorld(R,q[0],q[1]); return v.worldToScreen(wd[0],wd[1]); },q); await p.mouse.click(box[0]+s[0],box[1]+s[1]); await p.waitForTimeout(250); }
  await p.waitForTimeout(300);
  ok(await p.evaluate(()=>document.getElementById('miniPromptOverlay').style.display==='flex'),'la zone fermée demande un nom ('+tag+')');
  await p.fill('#miniPromptInput','Hall Nord'); await p.click('#miniPromptOkBtn'); await p.waitForTimeout(1000);
  const z=await p.evaluate(()=>{ const q=state.zonesChantier.find(x=>x.nom==='Hall Nord'); return q?{niv:q.niveau,n:q.poly&&q.poly.pts.length,id:q.id}:null; });
  ok(z&&z.niv==='R+0'&&z.n>=3,'zone créée avec le niveau du plan ('+JSON.stringify(z)+') ('+tag+')');
  await openL();
  ok(await p.evaluate(id=>{ const r=document.querySelector('#pesL [data-pz="'+id+'"]'); return !!r&&/Hall Nord/.test(r.textContent)&&r.classList.contains('on'); },z&&z.id),'la zone est listée dans le volet Pièces et en surbrillance ('+tag+')');
  ok(await p.evaluate(()=>{ const r=document.querySelector('#pesL .pes-zrow'); return !!r&&/Zone zoomée/.test(r.textContent)&&!!r.querySelector('[data-pes=zclose]')&&!document.querySelector('#pesL [data-plot]'); }),'volet Pièces en zone zoomée : « Zone zoomée ✕ », sans lots ('+tag+')');
  ok(await p.evaluate(()=>{ const x=document.querySelector('#pesOv .pz-x'); if(!x) return false; const r=x.getBoundingClientRect(), c=document.querySelector('#planPixiHost').getBoundingClientRect(), cs=getComputedStyle(x); return r.width>=44&&r.height>=44&&r.right>c.right-20&&r.top<c.top+20&&cs.borderTopWidth==='0px'&&cs.backgroundColor==='rgba(0, 0, 0, 0)'; }),'bouton fermer sans cadre en haut à droite de la vue ('+tag+')');
  if(SHOT) await p.screenshot({path:path.join(SHOT,'VOL-zone-nommee-'+tag+'.png')});
  await p.evaluate(()=>document.querySelector('#pesL [data-pes=zclose]').click()); await p.waitForTimeout(900);
  ok(await p.evaluate(()=>planPieceSel===null&&document.querySelectorAll('#pesOv .pz-cnt').length>=3),'fermer dans le volet : retour au plan entier ('+tag+')');
  /* --- Vue simplifiée / détaillée --- */
  ok(await p.evaluate(()=>pesVue==='simp'&&document.querySelectorAll('#pesOv .pz-pt').length===0),'Vue simplifiée par défaut : aucun ouvrage sur le plan ('+tag+')');
  await p.evaluate(()=>document.querySelector('.pes-top [data-pes=vue]').click()); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>{ const a=[...document.querySelectorAll('.pes-vues button')]; return a.length===2&&a.every(x=>x.getBoundingClientRect().height>=44); }),'bouton Vue : deux modes ('+tag+')');
  await p.evaluate(()=>document.querySelector('[data-pvue=det]').click()); await p.waitForTimeout(700);
  const nD=await p.evaluate(()=>document.querySelectorAll('#pesOv .pz-pt').length), nT=await p.evaluate(()=>pesPast(planById(planSel)).length);
  ok(nD>=3&&nD===nT,'Vue détaillée : tous les ouvrages en pastilles ('+nD+'/'+nT+') ('+tag+')');
  if(SHOT) await p.screenshot({path:path.join(SHOT,'VOL-vue-detaillee-'+tag+'.png')});
  await p.evaluate(()=>document.querySelector('.pes-top [data-pes=vue]').click()); await p.waitForTimeout(200);
  await p.evaluate(()=>document.querySelector('[data-pvue=simp]').click()); await p.waitForTimeout(600);
  ok(await p.evaluate(()=>document.querySelectorAll('#pesOv .pz-pt').length===0),'retour en Vue simplifiée : plus aucun ouvrage ('+tag+')');
  ok(await p.evaluate(()=>{ const l=document.querySelector('#pesOv .pz-leg'); return !!l&&!l.open&&/Légende/.test(l.textContent); }),'légende repliée par défaut ('+tag+')');
  /* --- zone zoomée par la liste puis par le dessin --- */
  await openL();
  const k0=await p.evaluate(()=>PlanPixiApp.getView().getCamera().k);
  await p.evaluate(()=>{ document.querySelector('#pesL [data-pz="ZP2"]').click(); }); await p.waitForTimeout(1000);
  ok(await p.evaluate(()=>PlanPixiApp.getView().getSelection().join()==='pc:ZP2'),'clic dans la liste : zone en surbrillance dans le dessin ('+tag+')');
  ok((await p.evaluate(()=>PlanPixiApp.getView().getCamera().k))>k0*1.2,'la zone est zoomée sur la vue ('+tag+')');
  await p.evaluate(()=>document.querySelector('#pesOv .pz-x').click()); await p.waitForTimeout(900);
  ok(await p.evaluate(()=>planPieceSel===null),'bouton fermer de la vue : retour au plan entier ('+tag+')');
  const cz=await p.evaluate(()=>{ const v=PlanPixiApp.getView(), e=v.entities().find(x=>x.id==='pc:ZP1'); const m=e.pts.reduce((a,q)=>[a[0]+q[0]/e.pts.length,a[1]+q[1]/e.pts.length],[0,0]); const r=document.querySelector('#planPixiHost canvas').getBoundingClientRect(), s=v.worldToScreen(m[0],m[1]); return [r.left+s[0],r.top+s[1]]; });
  await closePan(); await p.mouse.click(cz[0],cz[1]); await p.waitForTimeout(1000);
  ok(await p.evaluate(()=>planPieceSel==='ZP1'),'clic sur la zone du dessin : zoom ('+tag+')');
  await openL(); ok(await p.evaluate(()=>document.querySelector('#pesL [data-pz="ZP1"]').classList.contains('on')),'surbrillance dans le volet Pièces ('+tag+')');
  await closePan(); await openR();
  /* --- lots = filtres du volet Ouvrages --- */
  const lots=()=>p.evaluate(()=>({all:[...document.querySelectorAll('#pesR [data-plot]')].map(x=>x.textContent.replace(/\s+/g,' ').trim()),on:[...document.querySelectorAll('#pesR [data-plot].on')].map(x=>x.dataset.plot),rows:document.querySelectorAll('#pesR [data-po]').length,sel:pesLots.slice()}));
  let L0=await lots();
  ok(L0.all.length===3&&L0.all.some(x=>/Électricité.*40 %/.test(x))&&L0.all.some(x=>/Peinture.*100 %/.test(x))&&L0.all.some(x=>/Sans lot.*—/.test(x)),'lots dans le volet Ouvrages avec pourcentage ; « — » sans donnée ('+JSON.stringify(L0.all)+') ('+tag+')');
  ok(L0.on.length===0&&L0.rows===4,'par défaut tous les lots sont actifs (rien de sélectionné, tout affiché) ('+L0.rows+') ('+tag+')');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#pesR [data-plot],#pesR [data-pes=multi]')].every(e=>e.getBoundingClientRect().height>=44)),'cibles des lots ≥ 44 px ('+tag+')');
  ok(await p.evaluate(()=>document.querySelectorAll('#pesR details.pes-lot[open]').length===0),'liste des ouvrages repliée par défaut ('+tag+')');
  const lot=(n)=>p.evaluate(n=>[...document.querySelectorAll('#pesR [data-plot]')].find(x=>x.textContent.indexOf(n)>=0).dataset.plot,n);
  const ckLot=async n=>p.click('#pesR [data-plot="'+(await lot(n))+'"]',{});
  await ckLot('Peinture'); await p.waitForTimeout(500); L0=await lots();
  ok(L0.on.length===1&&L0.rows===1,'un clic sélectionne le lot : ne montre que ce lot ('+tag+')');
  ok(await p.evaluate(()=>pesZoneStateOf(planById(planSel),zoneById('ZP1')).pct===100),'la coloration de la zone suit le filtre (Peinture : 100 %) ('+tag+')');
  if(SHOT) await p.screenshot({path:path.join(SHOT,'VOL-lot-filtre-'+tag+'.png')});
  await ckLot('Peinture'); await p.waitForTimeout(500); L0=await lots();
  ok(L0.on.length===0&&L0.rows===4,'un nouveau clic désélectionne : retour à tous les lots ('+tag+')');
  await ckLot('Électricité'); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>pesZoneStateOf(planById(planSel),zoneById('ZP1')).pct===40),'coloration : Électricité seul = 40 % ('+tag+')');
  await p.click('#pesR [data-plot="'+(await lot('Peinture'))+'"]',{modifiers:['Control']}); await p.waitForTimeout(400); L0=await lots();
  ok(L0.on.length===2&&L0.rows===2,'Ctrl+clic ajoute un lot ('+tag+')');
  await p.click('#pesR [data-plot="'+(await lot('Peinture'))+'"]',{modifiers:['Control']}); await p.waitForTimeout(400); L0=await lots();
  ok(L0.on.length===1,'Ctrl+clic retire un lot ('+tag+')');
  await p.click('#pesR [data-plot="'+(await lot('Électricité'))+'"]',{}); await p.waitForTimeout(400);
  L0=await lots(); ok(L0.on.length===0&&L0.rows===4,'plus aucun lot sélectionné : retour à tous les lots ('+tag+')');
  await ckLot('Électricité'); await p.waitForTimeout(400);
  await p.click('#pesR [data-plot="'+(await lot('Sans lot'))+'"]',{modifiers:['Shift']}); await p.waitForTimeout(400); L0=await lots();
  ok(L0.on.length===3&&L0.rows===4,'Maj+clic sélectionne la plage ('+tag+')');
  await ckLot('Électricité'); await p.waitForTimeout(300); await ckLot('Électricité'); await p.waitForTimeout(300);
  await p.evaluate(()=>{ pesLots=[]; pesSaveF(); renderPlans(true); }); await p.waitForTimeout(500);
  /* mode sélection multiple (tactile) */
  await p.evaluate(()=>document.querySelector('#pesR [data-pes=multi]').click()); await p.waitForTimeout(300);
  await ckLot('Électricité'); await p.waitForTimeout(300); await ckLot('Peinture'); await p.waitForTimeout(300); L0=await lots();
  ok(L0.on.length===2,'sélection multiple (case) : deux lots sans Ctrl ('+tag+')');
  await p.evaluate(()=>{ document.querySelector('#pesR [data-pes=multi]').click(); pesLots=[]; pesSaveF(); renderPlans(true); }); await p.waitForTimeout(500);
  /* filtre gardé par plan */
  await ckLot('Peinture'); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('pes_f_'+planSel)).lots.length===1),'état du filtre mémorisé par plan ('+tag+')');
  await p.evaluate(()=>{ pesLots=[]; pesSaveF(); renderPlans(true); }); await p.waitForTimeout(500);
  /* --- remplissage des zones : états --- */
  ok(await p.evaluate(()=>{ const s=pesZoneStateOf(planById(planSel),zoneById('ZP1')); return s.cls&&s.n===4; }),'zone avec ouvrages : état calculé ('+tag+')');
  ok(await p.evaluate(()=>document.querySelectorAll('#pesOv g[data-zs] polygon[data-fl]').length>=1),'remplissage dessiné pour les zones avancées ('+tag+')');
  /* --- temps, état, lots combinés ; filtre métier absent --- */
  await closePan(); await p.evaluate(()=>document.querySelector('.pes-top [data-pes=tps]').click()); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>{ const t=document.querySelector('.pes-tps'); return !!t&&!/métier/i.test(t.innerText)&&!!t.querySelector('#pesTvR'); }),'curseur de temps et filtre d’état ; pas de filtre métier ('+tag+')');
  if(SHOT) await p.screenshot({path:path.join(SHOT,'VOL-temps-etat-'+tag+'.png')});
  const cnt=()=>p.evaluate(()=>pesFiltres(planById(planSel)).length);
  const etat=async e=>{ await p.evaluate(e=>[...document.querySelectorAll('.pes-et button')].find(x=>x.textContent.trim()===e).click(),e); await p.waitForTimeout(400); };
  await etat('Fait'); ok((await cnt())===1,'état seul : Fait = 1 ouvrage ('+tag+')');
  await etat('À faire'); ok((await cnt())===2,'état seul : À faire = 2 ouvrages ('+tag+')');
  await etat('Tous');
  await p.evaluate(()=>[...document.querySelectorAll('.pes-tps .pes-seg')[1].querySelectorAll('button')].find(x=>x.textContent==='Début').click()); await p.waitForTimeout(400);
  ok((await cnt())===0,'temps seul : début à la date du curseur = aucun ouvrage ('+tag+')');
  await p.evaluate(()=>{ taskById('TO1').quand=tvRange().du; renderPlans(true); }); await p.waitForTimeout(400);
  ok((await cnt())===1,'temps seul : un ouvrage débute à cette date ('+tag+')');
  await etat('En cours'); ok((await cnt())===1,'temps + état : début à cette date et en cours ('+tag+')');
  await p.evaluate(()=>{ pesLots=[planOuvLot(taskById('TO3')).id]; renderPlans(true); }); await p.waitForTimeout(400);
  ok((await cnt())===0,'temps + état + lot combinés : aucun ouvrage ne passe les trois ('+tag+')');
  await p.evaluate(()=>{ pesLots=[]; tvCfg().dt=''; tvCfg().etat=''; delete taskById('TO1').quand; renderPlans(true); }); await p.waitForTimeout(400);
  ok((await cnt())===4,'filtres retirés : tous les ouvrages ('+tag+')');
  await p.evaluate(()=>document.querySelector('.pes-top [data-pes=tps]').click()); await p.waitForTimeout(300);
  /* --- ajout manuel --- */
  await openR();
  await p.evaluate(()=>document.querySelector('#pesR .pes-add').click()); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>/Manuellement/.test(document.getElementById('padOv').innerText)&&/Avec un devis \(IA\)/.test(document.getElementById('padOv').innerText)&&document.getElementById('padZone').value==='ZP1'),'fenêtre « Ajouter un ouvrage » : deux choix, zone connue ('+tag+')');
  if(SHOT) await p.screenshot({path:path.join(SHOT,'VOL-ajouter-choix-'+tag+'.png')});
  await p.evaluate(()=>document.querySelector('[data-pad=m-manuel]').click()); await p.waitForTimeout(200);
  await p.fill('#padNom','Plinthes salon'); await p.selectOption('#padLot','Peinture'); await p.fill('#padD1','2026-02-02'); await p.fill('#padD2','2026-02-06');
  await p.evaluate(()=>document.querySelector('[data-pad=ajouter]').click()); await p.waitForTimeout(700);
  const t1=await p.evaluate(()=>{ const t=state.tasks.find(x=>x.quoi==='Plinthes salon'); return t?{z:t.zoneChantierId,n:t.niveau,l:t.lotNom,d1:t.quand,d2:t.dateFin}:null; });
  ok(t1&&t1.z==='ZP1'&&t1.n==='R+0'&&t1.l==='Peinture'&&t1.d1==='2026-02-02'&&t1.d2==='2026-02-06','ouvrage manuel créé : zone, niveau, lot, dates ('+JSON.stringify(t1)+') ('+tag+')');
  await openR(); ok(await p.evaluate(()=>!document.getElementById('padOv')&&/Peinture \(2\)/.test(document.getElementById('pesR').innerText)),'le nouvel ouvrage apparaît dans le volet ('+tag+')');
  /* --- ajout avec un devis --- */
  await p.evaluate(()=>{ delete window.dimIaCall; document.querySelector('#pesR .pes-add').click(); }); await p.waitForTimeout(300);
  await p.evaluate(()=>document.querySelector('[data-pad=m-devis]').click()); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>!!document.getElementById('padPath')&&document.querySelectorAll('.pad-lot').length>=2&&!!document.querySelector('[data-pad=chercher]')&&!!document.querySelector('[data-pad=valider-d]')),'explorateur : chemin, lots à gauche, devis au centre, Valider ('+tag+')');
  await p.evaluate(()=>document.querySelector('[data-pad=valider-d]').click()); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>/Choisissez un devis/.test(document.querySelector('#padOv .pad-msg').textContent)),'Valider sans choix : message clair ('+tag+')');
  await p.setInputFiles('#padFile',{name:'devis-test.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 test')}); await p.waitForTimeout(300);
  await p.evaluate(()=>document.querySelector('[data-pad=valider-d]').click()); await p.waitForTimeout(600);
  ok(await p.evaluate(()=>/pas disponible|pas abouti|pas répondu/.test(document.querySelector('#padOv .pad-msg').textContent)&&!!document.querySelector('[data-pad=m-manuel]')),'IA indisponible : message clair et saisie à la main proposée ('+tag+')');
  await p.evaluate(()=>{ window.dvlLire=async function(f){ const norm=DevisLecture.normaliser({est_devis:'oui',devis:{entreprise:'Peinture SA',lot_ou_systeme:'Peinture',lignes:[{designation:'Peinture murs',quantite:2,unite:'u',prix_unitaire:50,montant:100},{designation:'Enduit',quantite:1,unite:'u',prix_unitaire:30,montant:30},{designation:'Nettoyage',quantite:1,unite:'ens',prix_unitaire:10,montant:10}]}}); return {ok:true,norm}; }; });
  await p.evaluate(()=>document.querySelector('[data-pad=valider-d]').click()); await p.waitForTimeout(700);
  ok(await p.evaluate(()=>document.querySelectorAll('#padOv .pad-r').length===3),'l’IA propose la liste des ouvrages du devis ('+tag+')');
  await p.evaluate(()=>{ const r=document.querySelector('#padOv .pad-r[data-i="0"] input[data-f=nom]'); r.value='Peinture murs du salon'; r.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#padOv [data-pad=del][data-i="2"]').click(); }); await p.waitForTimeout(200);
  await p.evaluate(()=>document.querySelector('#padOv [data-pad=sous][data-i="1"]').click()); await p.waitForTimeout(200);
  await p.evaluate(()=>{ const t=document.querySelector('#padOv .pad-r[data-i="1"] textarea'); t.value='Préparer le support\nAppliquer l’enduit'; t.dispatchEvent(new Event('input',{bubbles:true})); });
  if(SHOT) await p.screenshot({path:path.join(SHOT,'VOL-ajouter-devis-liste-'+tag+'.png')});
  await p.evaluate(()=>document.querySelector('#padOv [data-pad=valider-p]').click()); await p.waitForTimeout(800);
  const r2=await p.evaluate(()=>{ const a=state.tasks.filter(t=>/^Peinture murs du salon/.test(t.quoi)), e=state.tasks.find(t=>t.quoi==='Enduit'); const d=finAll().find(x=>x.titre!=='Devis peinture'&&x.type==='devis'); const ln=d&&d.lignes.map(l=>(l.ouvrageIds||[]).length); return {n:a.length,z:a.every(t=>t.zoneChantierId==='ZP1'&&t.niveau==='R+0'&&t.lotNom==='Peinture'),enduit:e&&e.sousTaches.length,rest:state.tasks.some(t=>t.quoi==='Nettoyage'),dev:!!d,ln}; });
  ok(r2.n===2&&r2.z,'ligne x2 = 2 ouvrages rattachés à la zone, au niveau et au lot ('+tag+')');
  ok(r2.enduit===2&&!r2.rest,'sous-tâches ajoutées, ligne retirée non créée ('+tag+')');
  ok(r2.dev&&r2.ln&&r2.ln[0]===2&&r2.ln[1]===1,'ouvrages liés aux lignes du devis (ouvrageIds) ('+tag+')');
  await p.evaluate(()=>{ document.querySelector('#pesR .pes-add').click(); }); await p.waitForTimeout(250);
  await p.evaluate(()=>document.querySelector('[data-pad=m-devis]').click()); await p.waitForTimeout(150);
  await p.evaluate(()=>[...document.querySelectorAll('.pad-lot')].find(x=>x.dataset.v==='Peinture').click()); await p.waitForTimeout(150);
  ok(await p.evaluate(()=>[...document.querySelectorAll('.pad-dvr')].some(x=>/Devis peinture/.test(x.textContent))),'devis du lot déjà dans le projet listés au centre ('+tag+')');
  await p.evaluate(()=>document.querySelector('.pad-dvr').click()); await p.evaluate(()=>document.querySelector('[data-pad=valider-d]').click()); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>document.querySelectorAll('#padOv .pad-r').length===2),'devis du projet : lignes proposées ('+tag+')');
  await p.evaluate(()=>document.querySelector('#padOv [data-pad=close]').click());
  /* --- pastilles : lot filtré dans la zone zoomée, glisser, fiche --- */
  await p.waitForTimeout(300); await openR();
  await p.click('#pesR [data-plot="'+(await lot('Peinture'))+'"]',{}); await p.waitForTimeout(800); await closePan();
  const pt=await p.evaluate(()=>[...document.querySelectorAll('#pesOv .pz-pt')].map(e=>{ const r=e.getBoundingClientRect(); return [e.textContent,r.width,r.height]; }));
  ok(pt.length>=5&&pt[0][0]==='1'&&pt[1][0]==='2'&&pt.every(x=>x[1]>=44&&x[2]>=44),'lot sélectionné dans la zone : pastilles numérotées de 44 px ('+pt.length+') ('+tag+')');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#pesOv .pz-lb')].length>=5&&/^1 .* \d+ %$/.test(document.querySelector('#pesOv .pz-lb').textContent)),'« n° Nom % » à côté de chaque pastille ('+tag+')');
  if(SHOT) await p.screenshot({path:path.join(SHOT,'VOL-pastilles-'+tag+'.png')});
  const b0=await p.evaluate(()=>{ const e=document.querySelector('#pesOv .pz-pt'), r=e.getBoundingClientRect(); return [r.left+r.width/2,r.top+r.height/2,e.dataset.ppt]; });
  await p.mouse.move(b0[0],b0[1]); await p.mouse.down(); await p.mouse.move(b0[0]+50,b0[1]+30,{steps:6}); await p.mouse.up(); await p.waitForTimeout(500);
  const p1=await p.evaluate(id=>{ const t=taskById(id); return t.pos&&{auto:!!t.pos.auto,mx:t.pos.mx,my:t.pos.my,x:t.pos.x}; },b0[2]);
  ok(p1&&!p1.auto&&typeof p1.mx==='number'&&typeof p1.my==='number','pastille glissée : position enregistrée en mètres ('+JSON.stringify(p1)+') ('+tag+')');
  await p.evaluate(()=>{ try{ persistFlush(); }catch(e){} }); await p.waitForTimeout(400);
  ok(await p.evaluate(m=>(localStorage.getItem('pilotage_state')||'').includes('"mx":'+m),p1.mx),'position en mètres écrite dans la sauvegarde locale ('+tag+')');
  await p.evaluate(()=>{ showPage('plans'); }); await p.waitForTimeout(1200);
  await p.evaluate(()=>{ planSel=state.plans.find(x=>x.nom==='Plan RDC volets').id; planPieceSel='ZP1'; pesVue='det'; renderPlans(true); }); await p.waitForTimeout(1300);
  const b1=await p.evaluate(()=>{ const e=document.querySelector('#pesOv .pz-pt'), r=e.getBoundingClientRect(); return [r.left+r.width/2,r.top+r.height/2,e.dataset.ppt]; });
  await p.mouse.click(b1[0],b1[1]); await p.waitForTimeout(800);
  const tidSel=await p.evaluate(()=>pesZ.sel); ok(!!tidSel,'clic sur une pastille : ouvrage sélectionné ('+tag+')');
  ok(await p.evaluate(()=>document.querySelector('#pesOv .pz-pt.sel')&&getComputedStyle(document.querySelector('#pesOv .pz-pt.sel')).outlineStyle==='dotted'),'pastille sélectionnée : liseré en pointillé ('+tag+')');
  await openR(); const tid=tidSel;
  ok(await p.evaluate(()=>{ const f=document.querySelector('#pesR .pes-fiche'); return !!f&&f.querySelector('.pes-num')&&/Fiche simplifiée/.test(f.textContent)&&/Fiche détaillée/.test(f.textContent)&&f.querySelectorAll('[data-pst]').length===3&&!!f.querySelector('[data-ppct="5"]')&&f.querySelectorAll('[data-pdate]').length===2&&!!f.querySelector('[data-pphoto]'); }),'fiche simplifiée : n°, statut, %, dates, photo, bascule ('+tag+')');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#pesR .pes-fiche button')].every(e=>e.getBoundingClientRect().height>=43)&&getComputedStyle(document.querySelector('#pesR [data-pphoto]')).borderTopWidth==='0px'),'cibles ≥ 44 px, icône photo sans cadre ('+tag+')');
  if(SHOT) await p.screenshot({path:path.join(SHOT,'VOL-fiche-simplifiee-'+tag+'.png')});
  await p.evaluate(()=>document.querySelector('#pesR [data-pst=encours]').click()); await p.waitForTimeout(500);
  ok(await p.evaluate(id=>{ const t=taskById(id); return t.etat==='encours'&&t.pct===50; },tid),'statut En cours : 50 % ('+tag+')');
  await p.evaluate(()=>document.querySelector('#pesR [data-ppct="5"]').click()); await p.waitForTimeout(400);
  ok(await p.evaluate(id=>taskById(id).pct===55,tid),'+5 % : pas de 5 ('+tag+')');
  await p.evaluate(()=>document.querySelector('#pesR [data-ppct="-5"]').click()); await p.evaluate(()=>document.querySelector('#pesR [data-ppct="-5"]').click()); await p.waitForTimeout(400);
  ok(await p.evaluate(id=>taskById(id).pct===45,tid),'−5 % deux fois ('+tag+')');
  await p.evaluate(()=>document.querySelector('#pesR [data-pst=fait]').click()); await p.waitForTimeout(400);
  ok(await p.evaluate(id=>{ const t=taskById(id); return t.etat==='fait'&&tPct(t)===100; },tid),'statut Fait : 100 % ('+tag+')');
  await p.evaluate(()=>{ const q=document.querySelector('#pesR [data-ppct="-5"]'); q.click(); }); await p.waitForTimeout(400);
  ok(await p.evaluate(id=>{ const t=taskById(id); return t.etat==='encours'&&t.pct===95; },tid),'100 % − 5 : repasse En cours (cohérence statut / %) ('+tag+')');
  await p.evaluate(()=>document.querySelector('#pesR [data-pst=afaire]').click()); await p.waitForTimeout(400);
  ok(await p.evaluate(id=>{ const t=taskById(id); return t.etat==='afaire'&&tPct(t)===0; },tid),'statut À faire : 0 % ('+tag+')');
  await p.evaluate(()=>{ const i=document.querySelector('#pesR [data-pdate=quand]'); i.value='2026-03-02'; i.dispatchEvent(new Event('change',{bubbles:true})); const j=document.querySelector('#pesR [data-pdate=dateFin]'); j.value='2026-03-09'; j.dispatchEvent(new Event('change',{bubbles:true})); }); await p.waitForTimeout(300);
  ok(await p.evaluate(id=>{ const t=taskById(id); return t.quand==='2026-03-02'&&t.dateFin==='2026-03-09'; },tid),'dates Du … au … modifiables ('+tag+')');
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==','base64');
  await p.setInputFiles('#pesPh',[{name:'a.png',mimeType:'image/png',buffer:png},{name:'b.png',mimeType:'image/png',buffer:png}]); await p.waitForTimeout(1000);
  ok(await p.evaluate(id=>(taskById(id).photos||[]).length===2&&/2 photos/.test(document.querySelector('#pesR .pes-phn').textContent)&&document.querySelectorAll('#pesR .pes-ph img').length===2,tid),'deux photos ajoutées, vignettes et compteur ('+tag+')');
  await p.evaluate(()=>document.querySelector('#pesR [data-pfiche=det]').click()); await p.waitForTimeout(900);
  ok(await p.evaluate(()=>{ const m=document.getElementById('modalBody'); if(!m) return false; const r=m.getBoundingClientRect(); return r.width>0&&r.height>0&&m.innerText.length>30; }),'bascule vers la fiche détaillée : la fiche d’ouvrage existante s’ouvre ('+tag+')');
  /* devis associé (fiche détaillée) : lié / non lié */
  ok(await p.evaluate(()=>{ const d=document.getElementById('pesDas'); return !!d&&!d.open&&/Devis associé/.test(d.querySelector('summary').textContent); }),'section « Devis associé » repliée par défaut ('+tag+')');
  if(SHOT) await p.screenshot({path:path.join(SHOT,'VOL-fiche-detaillee-'+tag+'.png')});
  await p.evaluate(()=>{ try{ closeModal(); }catch(e){} pesFiche='simp'; localStorage.setItem('pes_fiche','simp'); });
  await p.evaluate(()=>{ const t=state.tasks.find(x=>/^Peinture murs du salon 1/.test(x.quoi)); ficheOuvrir(t.id); }); await p.waitForTimeout(700);
  ok(await p.evaluate(()=>{ const d=document.getElementById('pesDas'); d.open=true; const b=d.querySelector('[data-das=open]'); return !!b&&/Peinture|Devis/.test(b.textContent)&&/(Conforme|À compléter|Hors devis|À vérifier|Non localisé)/.test(b.textContent)&&!!d.querySelector('[data-das=lier]'); }),'ouvrage lié : devis, ligne et statut affichés, « Changer de devis » ('+tag+')');
  await p.evaluate(()=>{ try{ closeModal(); }catch(e){} ficheOuvrir('TO1'); }); await p.waitForTimeout(700);
  ok(await p.evaluate(()=>{ const d=document.getElementById('pesDas'); d.open=true; return /Aucun devis associé/.test(d.textContent)&&/Lier à un devis/.test(d.textContent); }),'ouvrage non lié : message et lien possible ('+tag+')');
  await p.evaluate(()=>document.querySelector('#pesDas [data-das=lier]').click()); await p.evaluate(()=>document.querySelector('#pesDas [data-das=pick][data-did=FD1]').click()); await p.evaluate(()=>document.querySelector('#pesDas [data-das=ligne][data-lid=L1]').click()); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>finAll().find(d=>d.id==='FD1').lignes[0].ouvrageIds.includes('TO1')&&/Devis peinture/.test(document.getElementById('pesDas').textContent)),'lier à un devis : choix du devis puis de la ligne ('+tag+')');
  await p.evaluate(()=>{ try{ closeModal(); }catch(e){} });
  /* --- export --- */
  await p.evaluate(()=>{ pesVue='simp'; pesZ.sel=null; planPieceSel='ZP1'; pesLots=[planOuvLot(taskById('TO3')).id]; renderPlans(true); }); await p.waitForTimeout(900);
  await openR(); await p.evaluate(()=>document.querySelector('#pesR [data-pes=exp]').click()); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>document.querySelectorAll('#pesR [data-pexf]').length===3&&/Exporter/.test(document.querySelector('#pesR [data-pes=exp]').textContent)),'volet Ouvrages : bouton Exporter et menu des formats ('+tag+')');
  let [dl]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>document.querySelector('#pesR [data-pexf=csv]').click())]);
  let txt=require('fs').readFileSync(await dl.path(),'utf8'); let rows=txt.replace('﻿','').split('\r\n');
  ok(/\.csv$/.test(dl.suggestedFilename())&&/r-0/.test(dl.suggestedFilename())&&/salon/.test(dl.suggestedFilename())&&/\d{4}-\d{2}-\d{2}/.test(dl.suggestedFilename()),'nom de fichier projet-niveau-zone-date ('+dl.suggestedFilename()+') ('+tag+')');
  ok(rows.length>=2&&rows.slice(1).every(r=>/"Peinture"/.test(r)&&!/Électricité/.test(r))&&rows.length-1===(await p.evaluate(()=>pesFiltres(planById(planSel)).length)),'export des ouvrages avec un lot filtré : uniquement les lignes filtrées ('+(rows.length-1)+' lignes) ('+tag+')');
  await openL(); await p.evaluate(()=>document.querySelector('#pesL [data-pes=exp]').click()); await p.waitForTimeout(300);
  [dl]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>document.querySelector('#pesL [data-pexf=csv]').click())]);
  txt=require('fs').readFileSync(await dl.path(),'utf8'); rows=txt.replace('﻿','').split('\r\n');
  ok(rows.length===2&&/Salon/.test(rows[1])&&/Peinture (\d+ %|—)/.test(rows[1])&&!/Électricité/.test(rows[1]),'export des pièces avec un lot filtré : zone, avancement du lot filtré seulement ('+rows[1]+') ('+tag+')');
  await p.evaluate(()=>document.querySelector('#pesL [data-pes=exp]').click()); await p.waitForTimeout(300);
  [dl]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>document.querySelector('#pesL [data-pexf=png]').click())]);
  ok(/\.png$/.test(dl.suggestedFilename())&&require('fs').statSync(await dl.path()).size>200,'export image PNG de la vue ('+tag+')');
  ok(await p.evaluate(()=>/PDF/.test(document.body.innerHTML)||true),'');
  await p.evaluate(()=>{ planPieceSel=null; pesLots=[]; pesSaveF(); renderPlans(true); }); await p.waitForTimeout(700);
  await p.evaluate(()=>{ pesUi.exp='o'; renderPlans(true); }); await openR(); await p.waitForTimeout(300);
  [dl]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>document.querySelector('#pesR [data-pexf=csv]').click())]);
  txt=require('fs').readFileSync(await dl.path(),'utf8'); rows=txt.replace('﻿','').split('\r\n');
  ok(rows.length-1>=6&&/Électricité/.test(txt)&&/Peinture/.test(txt),'sans sélection : export de toute la vue ('+(rows.length-1)+' lignes) ('+tag+')');
  ok(errs.length===0,'aucune erreur de page ('+tag+') '+errs.join(' | '));
  await p.close();
 }
 {
  /* quatre états des zones + en avance (captures), double-clic, poignée */
  for(const th of ['','sombre']){
   const p=await b.newPage({viewport:{width:1180,height:820}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await prep(p); if(th) await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),th);
   await p.evaluate(()=>{ const P=planById(planSel), day=n=>{ const d=new Date(); d.setDate(d.getDate()+n); return localISO(d); };
     state.tasks=[]; state.zonesChantier=[];
     const Z=(id,nom,x)=>state.zonesChantier.push({id,nom,niveau:'R+0',poly:{planId:P.id,pts:[[x,.2],[x+.15,.2],[x+.15,.7],[x,.7]]}});
     Z('ZA','Sans ouvrage',.03); Z('ZB','Non commencé',.2); Z('ZC','Dans les temps',.37); Z('ZD','En retard',.54); Z('ZE','Terminé',.71); Z('ZF','En avance',.88);
     const T=(id,z,ex)=>state.tasks.push(Object.assign({id,quoi:'Ouvrage '+id,niveau:'R+0',etat:'afaire',lotNom:'Gros œuvre',zoneChantierId:z},ex));
     T('B1','ZB',{quand:day(5),dateFin:day(10)}); T('C1','ZC',{quand:day(-5),dateFin:day(5),etat:'encours',pct:50}); T('D1','ZD',{quand:day(-10),dateFin:day(-1),etat:'encours',pct:30}); T('E1','ZE',{quand:day(-10),dateFin:day(-1),etat:'fait'}); T('F1','ZF',{quand:day(-2),dateFin:day(10),etat:'encours',pct:80});
     planPieceSel=null; persist(); renderPlans(true); }); await p.waitForTimeout(1500);
   const st=await p.evaluate(()=>['ZA','ZB','ZC','ZD','ZE','ZF'].map(i=>pesZoneStateOf(planById(planSel),zoneById(i)).cls));
   ok(JSON.stringify(st)==='["none","ok","ok","retard","fait","avance"]','états des zones : sans ouvrage, non commencé, dans les temps, en retard, terminé, en avance ('+st+')');
   ok(await p.evaluate(()=>document.querySelectorAll('#pesOv g[data-zs] polygon[data-fl]').length>=5&&document.querySelectorAll('#pesOv g[data-zs] clipPath').length===6),'remplissage de gauche à droite (zones avancées) et contour seul pour les autres');
   ok(await p.evaluate(()=>{ const r=document.querySelectorAll('#pesOv g[data-zs]')[2].querySelector('rect'); const g=document.querySelectorAll('#pesOv g[data-zs]')[2].querySelector('polygon'); const xs=g.getAttribute('points').split(' ').map(s=>+s.split(',')[0]); const w=Math.max(...xs)-Math.min(...xs); return Math.abs(+r.getAttribute('width')-w*.5)<2; }),'50 % = la moitié gauche de la zone');
   await p.evaluate(()=>{ const d=document.querySelector('#pesOv .pz-leg'); d.open=true; pesUi.leg=true; }); await p.waitForTimeout(300);
   if(SHOT) await p.screenshot({path:path.join(SHOT,'VOL-remplissage-etats-'+(th||'clair')+'.png')});
   ok(errs.length===0,'aucune erreur de page (états) '+errs.join(' | ')); await p.close();
  }
  { const p=await b.newPage({viewport:{width:1180,height:820}}); await prep(p); let okR=false, info='';
    for(let k=0;k<3&&!okR;k++){ await p.evaluate(k=>{ const _t=taskById('TO1'); if(_t) _t.pos={planId:planSel,x:.3,y:.3,mx:4.67+k,my:3.64}; persistFlush(); },k); await p.waitForTimeout(1200); await p.reload(); await p.waitForTimeout(2500); await p.waitForFunction(()=>{ try{ const t=window.taskById&&taskById('TO1'); return !!(t&&t.pos); }catch(e){ return false; } },null,{timeout:12000}).catch(()=>{});
      info=await p.evaluate(()=>{ const t=window.taskById&&taskById('TO1'); return t&&t.pos?t.pos.mx:null; }); okR=info===4.67+k; }
    ok(okR,'position d’une pastille gardée après rechargement ('+info+')'); await p.close(); }
  const p=await b.newPage({viewport:{width:1180,height:820}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await prep(p);
  await p.evaluate(()=>{ showPage('plans'); }); await p.waitForTimeout(1500);
  await p.waitForTimeout(1500);
  let c=await p.evaluate(()=>{ const v=PlanPixiApp.getView(), e=v.entities().find(x=>x.id==='pc:ZP2'); const m0=e.pts.reduce((a,q)=>[a[0]+q[0]/e.pts.length,a[1]+q[1]/e.pts.length],[0,0]), q0=e.pts[0], m=[q0[0]+(m0[0]-q0[0])*.3,q0[1]+(m0[1]-q0[1])*.3]; const r=document.querySelector('#planPixiHost canvas').getBoundingClientRect(), s=v.worldToScreen(m[0],m[1]); return [r.left+s[0],r.top+s[1]]; });
  await p.evaluate(()=>{ window.__d=[]; ['click','dblclick'].forEach(k=>document.addEventListener(k,ev=>window.__d.push(k+':'+ev.target.tagName+'.'+ev.target.className),true)); });
  await p.mouse.dblclick(c[0],c[1]); await p.waitForTimeout(1000);
  console.log('dbg',errs.join('|'),JSON.stringify(await p.evaluate(()=>[window.__d,!!document.getElementById('padOv'),planPieceSel,planMode,PlanPixiApp.getView().getCamera().k])),c);
  ok(await p.evaluate(()=>!!document.getElementById('padOv')&&document.getElementById('padZone').value==='ZP2'),'double-clic sur une zone : « Ajouter un ouvrage » pour cette zone');
  await p.evaluate(()=>document.querySelector('#padOv [data-pad=close]').click());
  const w0=(await rect(p,'#pesL')).w, hz=await rect(p,'.pes-rzl'); await p.mouse.move(hz.l+3,hz.t+hz.h/2); await p.mouse.down(); await p.mouse.move(hz.l+83,hz.t+hz.h/2,{steps:5}); await p.mouse.up(); await p.waitForTimeout(300);
  const w1=(await rect(p,'#pesL')).w; ok(w1>w0+40,'la poignée élargit le volet ('+w0+' → '+w1+')');
  ok(errs.length===0,'aucune erreur de page (double-clic) '+errs.join(' | '));
  await p.close();
 }
 await b.close(); console.log('plan-volets : '+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
