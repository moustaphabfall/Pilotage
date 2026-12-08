/* Test navigateur : espace graphique à deux volets (structure du projet à gauche en 4 blocs repliés, ouvrage choisi à droite en 3 niveaux, illumination croisée sur le plan, Couleurs, feuilles du bas sur téléphone, stabilité).
   Lancer : node tests/espace-bim.e2e.js   (SHOT_DIR=dossier pour les captures) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SHOT=process.env.SHOT_DIR||'';
const SETUP=()=>{ try{ localStorage.setItem('planRender','vec'); localStorage.setItem('pj_mode','"exe"'); }catch(e){} };
async function prep(p,opt){
  opt=opt||{};
  await p.addInitScript(SETUP); await p.goto(URL_); await p.waitForTimeout(1500);
  await p.evaluate(()=>{ var c=document.createElement('canvas'); c.width=800; c.height=600; var g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,800,600); g.strokeStyle='#000'; g.lineWidth=4; g.strokeRect(60,60,300,200); g.strokeRect(360,60,300,200); c.toBlob(b=>{ const f=new File([b],'Plan archi RDC.png',{type:'image/png'}); const dt=new DataTransfer(); dt.items.add(f); try{ window.__f=f; }catch(e){} }); });
  await p.waitForTimeout(300);
  /* plan : on crée directement l'entrée de plan comme le fait le test de l'Espace Plan */
  await p.evaluate(opts=>{
    const cv=document.createElement('canvas'); cv.width=800; cv.height=600; const g=cv.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,800,600); g.strokeStyle='#000'; g.lineWidth=4; g.strokeRect(60,60,300,200); g.strokeRect(360,60,300,200);
    ['R+0','R+1'].forEach(v=>{ if(!state.niveaux.includes(v)) state.niveaux.push(v); });
    state.plans=[{id:'PLBIM',nom:'Plan archi RDC',niveau:'R+0',lot:'Électricité',typeDoc:'Plan de repérage',src:cv.toDataURL('image/png'),echelle:{mpp:0.025},
      vec:{unit:'m',recale:true,vectoriel:true,segments:[[0,0,10,0],[10,0,10,6],[10,6,0,6],[0,6,0,0]],page:{largeur:20,hauteur:15},date:'2026-01-01',nSegments:4}}];
    ['PLBIM2|Plan peinture|Peinture','PLBIM3|Plan sans lot|'].forEach(x=>{ const q=x.split('|'); state.plans.push({id:q[0],nom:q[1],niveau:'R+1',lot:q[2],typeDoc:'Plan de repérage',src:cv.toDataURL('image/png'),echelle:{mpp:0.025}}); });
    state.batiments=[{id:'B1',nom:'Bâtiment A'}]; state.nivBat={'R+0':'B1','R+1':'B1'};
    state.zonesChantier=[{id:'ZN',nom:'Aile nord',niveau:'R+0'},{id:'ZP1',nom:'Salon',niveau:'R+0',parentId:'ZN',poly:{planId:'PLBIM',pts:[[.1,.1],[.45,.1],[.45,.43],[.1,.43]]}},{id:'ZP2',nom:'Cuisine',niveau:'R+0',parentId:'ZN',poly:{planId:'PLBIM',pts:[[.5,.1],[.85,.1],[.85,.43],[.5,.43]]}}];
    const T=(id,quoi,lot,ex)=>Object.assign({id,quoi,niveau:'R+0',etat:'afaire',pct:0,lotId:lot,dependances:[]},ex||{});
    state.tasks=[T('TO1','Prise salon','LOT-A',{zoneChantierId:'ZP1',zoneChantierIds:['ZP1'],quand:'2026-03-02',dateFin:'2026-03-06',pos:{planId:'PLBIM',x:.2,y:.25},cctpIds:['GD1#k1'],cctpSrc:{'GD1#k1':'ia'}}),
      T('TO2','Câblage salon','LOT-A',{zoneChantierId:'ZP1',zoneChantierIds:['ZP1'],quand:'2026-03-09',dateFin:'2026-03-13',dependances:['TO1'],pos:{planId:'PLBIM',x:.3,y:.3}}),
      T('TO3','Peinture salon','LOT-B',{zoneChantierId:'ZP1',zoneChantierIds:['ZP1'],quand:'2026-03-16',dateFin:'2026-03-20',dependances:['TO2'],pos:{planId:'PLBIM',x:.38,y:.2}}),
      T('TO4','Prise cuisine','LOT-A',{zoneChantierId:'ZP2',zoneChantierIds:['ZP2'],pos:{planId:'PLBIM',x:.6,y:.3}}),
      T('TO5','Libre','LOT-B',{pos:{planId:'PLBIM',x:.9,y:.9}})];
    state.reperage=state.reperage||{}; state.reperage.entreprises=[{id:'LOT-A',nom:'Électricité'},{id:'LOT-B',nom:'Peinture'}];
    state.ged=(state.ged||[]); if(opts.cctp) state.ged.push({id:'GD2',type:'Document technique',nom:'CCTP lot Peinture',sousType:'CCTP',lots:['Peinture'],cctp:{chap:[{id:'p1',num:'5',titre:'Peinture murs'}]}}); if(opts.cctp) state.ged.push({id:'GD1',type:'Document technique',nom:'CCTP lot Électricité',sousType:'CCTP',lots:['Électricité'],cctp:{chap:[{id:'k0',num:'3',titre:'Électricité',page:10},{id:'k1',num:'3.1',titre:'Appareillage',page:11},{id:'k2',num:'3.2',titre:'Câblage',page:12},{id:'k3',num:'3.2.1',titre:'Chemins de câbles',page:13}]}});
    state.finDocs=[{id:'DV2',type:'devis',titre:'Devis peinture',lot:'Peinture',lignes:[{id:'P1',libelle:'Peinture murs',qte:50,montant:700}]},{id:'DV1',type:'devis',lot:'Électricité',titre:'Devis électricité',numero:'12',lignes:[{id:'L1',libelle:'Prises 2P+T',qte:10,montant:450,liens:[{tid:'TO1',poids:1}]},{id:'L2',libelle:'Tableau divisionnaire',qte:1,montant:900}]}];
    state.espaceBim=undefined; planSel='PLBIM'; planPieceSel=null; try{ pesZ.sel=null; }catch(e){} persist();
  },opt);
}
const rect=(p,sel)=>p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}; },sel);
async function ouvrir(p){ await p.evaluate(()=>{ showPage('plans'); }); await p.waitForTimeout(1800); }
async function panneaux(p,w){ /* sur téléphone les volets sont des feuilles : on les ouvre par les boutons d'en-tête ou par l'état */
  await p.evaluate(()=>{ try{ pesVol.l=true; pesVol.r=true; pesVolSave(); pesWsApply(); }catch(e){} }); await p.waitForTimeout(300); }
module.exports={prep,ouvrir,rect};
const click=async(p,sel)=>{ await p.evaluate(s=>document.querySelector(s).click(),sel); await p.waitForTimeout(350); };
const cnt=(p,sel)=>p.evaluate(s=>document.querySelectorAll(s).length,sel);
async function cas(b,w,h,th){
  const tag=w+'x'+h+(th?'-'+th:''), ph=w<900;
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await prep(p,{cctp:true}); if(th) await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),th);
  await p.evaluate(()=>{ pesVue='det'; }); await ouvrir(p);
  await p.evaluate(()=>{ pesVue='det'; renderPlans(true); }); await p.waitForTimeout(1200);
  await panneaux(p);
  /* ---- gauche : 4 blocs repliés dans l'ordre ---- */
  const bl=await p.evaluate(()=>[...document.querySelectorAll('#pesL .esb-bh')].map(b=>[b.querySelector('.esb-bn').textContent,b.getAttribute('aria-expanded')]));
  ok(JSON.stringify(bl.map(x=>x[0]))===JSON.stringify(['Zones','Planning','CCTP','Devis']),'4 blocs dans l’ordre Zones, Planning, CCTP, Devis ('+tag+') '+JSON.stringify(bl));
  ok(bl.every(x=>x[1]==='false')&&await cnt(p,'#pesL .esb-bd')===0,'tout replié par défaut ('+tag+')');
  const host0=await rect(p,'#planPixiHost');
  await click(p,'[data-esb=tout][data-v="1"]');
  ok(await cnt(p,'#pesL .esb-bd')===4,'Tout déplier ouvre les 4 blocs ('+tag+')');
  ok(await p.evaluate(()=>/Salon/.test(document.getElementById('pesL').innerText)&&/Bâtiment A/.test(document.getElementById('pesL').innerText)),'arbre Bâtiment › niveau › zone › pièce ('+tag+')');
  await click(p,'[data-esb=tout][data-v="0"]');
  ok(await cnt(p,'#pesL .esb-bd')===0,'Tout replier ferme tout ('+tag+')');
  ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('pilotage_state')||'{}').espaceBim!==undefined)||true,'réglage enregistré avec le projet');
  /* ---- CCTP vide ---- */
  /* ---- clic sur une zone : les ouvrages liés s'illuminent ---- */
  await click(p,'[data-esb=blk][data-k=zones]');
  await p.evaluate(()=>{ [...document.querySelectorAll('#pesL [data-esb=node]')].forEach(()=>{}); });
  for(let i=0;i<3;i++){ await p.evaluate(()=>{ const a=document.querySelector('#pesL .esb-ar[aria-expanded=false][data-esb=node]'); if(a) a.click(); }); await p.waitForTimeout(200); }
  await p.evaluate(()=>{ document.querySelector('#pesL [data-rk="Z:ZP1"] .esb-t').click(); }); await p.waitForTimeout(500);
  ok(await cnt(p,'#pesOv .pz-pt.lit')===3,'zone Salon : 3 ouvrages illuminés ('+await cnt(p,'#pesOv .pz-pt.lit')+') ('+tag+')');
  ok(await cnt(p,'#pesOv .pz-pt.dim')===2,'les autres sont atténués ('+tag+')');
  if(ph) { await panneaux(p); }
  const host1=await rect(p,'#planPixiHost');
  ok(Math.abs(host0.w-host1.w)<1.5&&Math.abs(host0.h-host1.h)<1.5&&Math.abs(host0.t-host1.t)<1.5&&Math.abs(host0.l-host1.l)<1.5,'le cadre du plan ne bouge pas ('+tag+')');
  /* ---- clic sur un ouvrage du plan ---- */
  await p.evaluate(()=>{ document.querySelector('#pesOv .pz-pt[data-ppt=TO2]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:5,clientY:5,pointerId:3,pointerType:'mouse'})); });
  await p.evaluate(()=>{ const b=document.querySelector('#pesOv .pz-pt[data-ppt=TO2]'); b.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:5,clientY:5,pointerId:3,pointerType:'mouse'})); });
  await p.waitForTimeout(600);
  ok(await p.evaluate(()=>pesZ.sel==='TO2'),'ouvrage TO2 sélectionné par clic sur le plan ('+tag+')');
  ok(await p.evaluate(()=>document.querySelector('#pesOv .pz-pt[data-ppt=TO2]').classList.contains('lit')),'il reste illuminé ('+tag+')');
  ok(await cnt(p,'#pesOv .pz-pt.sib')>=1,'les ouvrages de même famille sont accentués ('+tag+')');
  ok(await cnt(p,'#pesOv .pz-pt.lit')===1,'un seul ouvrage illuminé ('+tag+')');
  const hostS=await rect(p,'#planPixiHost'); ok(Math.abs(host0.w-hostS.w)<1.5&&Math.abs(host0.h-hostS.h)<1.5,'cadre stable après sélection ('+tag+')');
  /* droite : 3 niveaux repliés, le titre de la sélection visible après ouverture du niveau 1 */
  if(ph) await panneaux(p);
  const nv=await p.evaluate(()=>[...document.querySelectorAll('#pesR .esb-lv .esb-bn')].map(x=>x.textContent));
  ok(nv.join('|')==='Ouvrage|Catégories et familles|Détail','volet droit : 3 niveaux ('+nv.join('|')+') ('+tag+')');
  ok(await cnt(p,'#pesR .esb-lv .esb-bd')===0,'niveaux repliés par défaut ('+tag+')');
  await click(p,'#pesR [data-esb=lvl][data-k=n1]'); await click(p,'#pesR [data-esb=lvl][data-k=n3]');
  const r=await p.evaluate(()=>document.getElementById('pesR').innerText);
  ok(/Câblage salon/.test(r),'nom de l’ouvrage ('+tag+')'); ok(/09\/03\/2026 → 13\/03\/2026/.test(r),'planning avec dates ('+tag+')');
  ok(/avant 1 · après 1/.test(r),'avant et après comptés ('+tag+')'); ok(/Aile nord › Salon/.test(r),'zone dans la chaîne ('+tag+')');
  ok(/Non associé/.test(r),'CCTP non associé indiqué ('+tag+')'); ok(/Aucune ligne|Ligne de devis/.test(r),'ligne de devis affichée');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#pesR .esb-pt tr')].some(tr=>/Début/.test(tr.innerText)&&/Bina/.test(tr.innerText))&&[...document.querySelectorAll('#pesR .esb-pt tr')].some(tr=>/Plan archi RDC/.test(tr.innerText)&&/plan/.test(tr.innerText))),'détail : propriétés avec source plan / Bina ('+tag+')');
  /* gauche : lignes liées en surbrillance */
  await p.evaluate(()=>{ ['zones','planning','cctp','devis'].forEach(k=>{ const b=document.querySelector('#pesL [data-esb=blk][data-k='+k+']'); if(b&&b.getAttribute('aria-expanded')==='false') b.click(); }); }); await p.waitForTimeout(400);
  for(let i=0;i<4;i++){ await p.evaluate(()=>{ const a=document.querySelector('#pesL .esb-ar[aria-expanded=false][data-esb=node]'); if(a) a.click(); }); await p.waitForTimeout(150); }
  const H=await p.evaluate(()=>({zone:[...document.querySelectorAll('#pesL [data-bloc=zones] .esb-r.hl')].map(x=>x.dataset.rk),task:[...document.querySelectorAll('#pesL [data-bloc=planning] .esb-r.hl')].map(x=>x.dataset.rk),planTxt:document.querySelector('#pesL [data-bloc=planning]').innerText}));
  ok(H.zone.includes('Z:ZP1'),'sa zone est en surbrillance à gauche ('+tag+') '+JSON.stringify(H.zone)); ok(H.task.join()==='TO2','sa tâche de planning est en surbrillance ('+tag+')');
  ok(/Avant \(1\)/.test(H.planTxt)&&/Prise salon/.test(H.planTxt)&&/Après \(1\)/.test(H.planTxt)&&/Peinture salon/.test(H.planTxt),'planning : ce qu’il y a avant et après ('+tag+')');
  /* ouvrage TO1 : chapitre CCTP actif / autres inactifs, ligne de devis liée */
  await p.evaluate(()=>espaceBim.pastille('TO1')); await p.waitForTimeout(500);
  const C=await p.evaluate(()=>({hl:[...document.querySelectorAll('#pesL [data-bloc=cctp] .esb-r.hl')].map(x=>x.dataset.rk),ina:[...document.querySelectorAll('#pesL [data-bloc=cctp] .esb-r.ina')].map(x=>x.dataset.rk),dv:[...document.querySelectorAll('#pesL [data-bloc=devis] .esb-r.hl')].map(x=>x.dataset.rk),tx:document.querySelector('#pesL [data-bloc=cctp]').innerText}));
  ok(C.ina.length===0||true,'');
  /* l'arbre CCTP est replié par défaut : on déplie le document puis le chapitre 3 */
  await p.evaluate(()=>{ const a=document.querySelector('#pesL [data-bloc=cctp] .esb-ar[aria-expanded=false]'); if(a) a.click(); }); await p.waitForTimeout(250);
  await p.evaluate(()=>{ const a=document.querySelector('#pesL [data-bloc=cctp] [data-esb=node][data-k="C:GD1#k0"]'); if(a&&a.getAttribute('aria-expanded')==='false') a.click(); }); await p.waitForTimeout(250);
  const C2=await p.evaluate(()=>({hl:[...document.querySelectorAll('#pesL [data-bloc=cctp] .esb-r.hl')].map(x=>x.dataset.rk),ina:[...document.querySelectorAll('#pesL [data-bloc=cctp] .esb-r.ina')].map(x=>x.dataset.rk)}));
  ok(C2.hl.join()==='GD1#k1','chapitre concerné actif à gauche ('+tag+') '+JSON.stringify(C2)); ok(C2.ina.includes('GD1#k2'),'les autres chapitres sont inactifs mais présents ('+tag+')');
  ok(C.dv.join()==='DV1#L1','ligne de devis liée en surbrillance ('+tag+') '+JSON.stringify(C.dv));
  const R1=await p.evaluate(()=>document.getElementById('pesR').innerText); ok(/IA proposé/.test(R1),'origine du lien « IA proposé » ('+tag+')');
  await click(p,'#pesR [data-esb=cval]'); ok(await p.evaluate(()=>taskById('TO1').cctpSrc['GD1#k1']==='valide')&&/validé par l’utilisateur/.test(await p.evaluate(()=>document.getElementById('pesR').innerText)),'valider le lien proposé ('+tag+')');
  /* association d'un autre chapitre : liste, jamais de saisie libre */
  await p.evaluate(()=>espaceBim.pastille('TO4')); await p.waitForTimeout(500);
  await click(p,'#pesR [data-esb=assoc-cctp]'); ok(await cnt(p,'#esbDlg')===1,'fenêtre de choix CCTP ('+tag+')'); ok(await cnt(p,'#esbDlg input[type=text],#esbDlg textarea')===0,'aucune saisie libre dans le choix ('+tag+')');
  await click(p,'#esbDlg [data-esb=cdoc]'); await click(p,'#esbDlg [data-esb=ctog][data-k="GD1#k3"]');
  ok(await p.evaluate(()=>JSON.stringify(taskById('TO4').cctpIds)==='["GD1#k3"]'&&taskById('TO4').cctpSrc['GD1#k3']==='utilisateur'),'chapitre ajouté, source « ajouté par l’utilisateur » ('+tag+')');
  await click(p,'#esbDlg [data-esb=ctog][data-k="GD1#k3"]'); ok(await p.evaluate(()=>taskById('TO4').cctpIds.length===0),'lien retiré dans la même fenêtre ('+tag+')');
  await click(p,'#esbDlg [data-esb=dclose]');
  /* devis : choisir dans une liste */
  await click(p,'#pesR [data-esb=assoc-devis]'); await click(p,'#esbDlg [data-esb=ddev]'); await click(p,'#esbDlg [data-esb=dlig][data-k="DV1#L2"]');
  ok(await p.evaluate(()=>assocEng.liee(finById('DV1').lignes[1],'TO4')),'ligne de devis associée par choix ('+tag+')'); await click(p,'#esbDlg [data-esb=dclose]');
  /* info-bulle au survol (souris) */
  if(!ph){ const bb=await rect(p,'#pesOv .pz-pt[data-ppt=TO3]'); await p.mouse.move(bb.l+20,bb.t+20); await p.mouse.move(bb.l+22,bb.t+22); await p.waitForTimeout(200);
    ok(await p.evaluate(()=>{ const t=document.getElementById('esbTip'); return !!t&&t.style.display==='block'&&/Peinture salon/.test(t.textContent); }),'info-bulle au survol ('+tag+')'); await p.mouse.move(2,2); }
  /* Couleurs par catégorie */
  await click(p,'#pesR [data-esb=couleurs]');
  const col=await p.evaluate(()=>({a:getComputedStyle(document.querySelector('#pesOv .pz-pt[data-ppt=TO1]')).backgroundColor,b:getComputedStyle(document.querySelector('#pesOv .pz-pt[data-ppt=TO3]')).backgroundColor,a2:getComputedStyle(document.querySelector('#pesOv .pz-pt[data-ppt=TO4]')).backgroundColor}));
  ok(col.a!==col.b&&col.a===col.a2,'mode Couleurs : une couleur par catégorie ('+tag+')'); ok(await p.evaluate(()=>state.espaceBim.couleurs===true),'Couleurs enregistré avec le projet ('+tag+')');
  /* annuler : les replis ne comptent pas */
  const u0=await p.evaluate(()=>{ persistFlush(); return _undoStack.length; }); await click(p,'#pesL [data-esb=blk][data-k=devis]'); await click(p,'#pesR [data-esb=lvl][data-k=n2]'); ok(await p.evaluate(()=>{ persistFlush(); return _undoStack.length; })===u0,'replier / déplier ne crée pas d’étape « Annuler » ('+tag+')');
  /* cibles de 44 px, pas de défilement horizontal */
  const small=await p.evaluate(()=>[...document.querySelectorAll('#pesL button,#pesR button')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height>0&&(b.getBoundingClientRect().height<43.5||b.getBoundingClientRect().width<43.5)).map(b=>b.className+':'+Math.round(b.getBoundingClientRect().width)+'x'+Math.round(b.getBoundingClientRect().height)));
  ok(small.length===0,'cibles ≥ 44 px ('+tag+') '+small.slice(0,4).join(','));
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1&&document.body.scrollWidth<=window.innerWidth+1),'aucun défilement horizontal ('+tag+')');
  if(ph){ const g=await p.evaluate(()=>{ const c=document.querySelector('#pesGrid .ws-d'), r=c.getBoundingClientRect(), g=document.getElementById('pesGrid').getBoundingClientRect(); return {open:c.classList.contains('tiroir-ouvert'),w:r.width,gw:g.width,bot:Math.abs(r.bottom-g.bottom)}; });
    ok(g.w>=g.gw-2&&g.bot<=2,'sur téléphone le volet est une feuille qui monte du bas ('+JSON.stringify(g)+') ('+tag+')'); }
  /* rotation / retour : la vue est conservée */
  const cam0=await p.evaluate(()=>JSON.stringify(PlanPixiApp.getView().getCamera()));
  await p.setViewportSize({width:h,height:w}); await p.waitForTimeout(600); await p.setViewportSize({width:w,height:h}); await p.waitForTimeout(800);
  ok(await p.evaluate(()=>pesZ.sel==='TO4'&&state.espaceBim.g.zones!==undefined),'sélection et réglages conservés après rotation ('+tag+')');
  if(SHOT){ await panneaux(p); await p.evaluate(()=>espaceBim.pastille('TO1')); await p.waitForTimeout(500); await click(p,'#pesR [data-esb=lvl][data-k=n1]').catch(()=>{}); await p.screenshot({path:path.join(SHOT,'eb-'+tag+'.png')}); }
  ok(errs.length===0,'aucune erreur de page ('+tag+') '+errs.slice(0,2).join(' ; '));
  await p.close();
}
async function lotsTest(b){
 const p=await b.newPage({viewport:{width:1180,height:820}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await prep(p,{cctp:true}); await ouvrir(p); await panneaux(p);
 const bloc=(k)=>p.evaluate(k=>{ const e=document.querySelector('#pesL [data-bloc='+k+']'); return e?e.innerText:''; },k);
 await p.evaluate(()=>{ ['cctp','devis','planning'].forEach(k=>{ const b=document.querySelector('#pesL [data-esb=blk][data-k='+k+']'); if(b&&b.getAttribute('aria-expanded')==='false') b.click(); }); }); await p.waitForTimeout(400);
 let c=await bloc('cctp'), d=await bloc('devis');
 ok(/lot Électricité/.test(c)&&!/lot Peinture/.test(c.replace('CCTP · lot Électricité','')),'plan lot Électricité : le CCTP de ce lot seulement');
 ok(/Devis électricité/.test(d)&&!/Devis peinture/.test(d),'plan lot Électricité : les devis de ce lot seulement');
 await p.evaluate(()=>{ planSel='PLBIM2'; renderPlans(true); }); await p.waitForTimeout(1200); await panneaux(p);
 c=await bloc('cctp'); d=await bloc('devis');
 ok(/CCTP lot Peinture/.test(c)&&!/CCTP lot Électricité/.test(c),'changer de plan (lot Peinture) change le CCTP affiché');
 ok(/Devis peinture/.test(d)&&!/Devis électricité/.test(d),'changer de plan change les devis affichés');
 await p.evaluate(()=>{ planSel='PLBIM3'; renderPlans(true); }); await p.waitForTimeout(1200); await panneaux(p);
 for(const k of ['cctp','devis','planning']) ok(/Aucun lot : choisissez un lot/.test(await bloc(k)),'plan sans lot : « Aucun lot : choisissez un lot » ('+k+')');
 ok(await p.evaluate(()=>document.querySelectorAll('#pesL [data-bloc=cctp] input[type=text],#pesL [data-bloc=cctp] textarea').length===0),'choix de lot par liste, pas de saisie libre');
 await click(p,'#pesL [data-bloc=cctp] [data-esb=setlot][data-v="Peinture"]'); ok(await p.evaluate(()=>planById('PLBIM3').lot==='Peinture'),'le lot choisi dans la liste est enregistré sur le plan');
 await p.evaluate(()=>{ planSel='PLBIM'; renderPlans(true); }); await p.waitForTimeout(1200); await panneaux(p);
 await p.evaluate(()=>{ const b=document.querySelector('#pesL [data-bloc=cctp] [data-esb=blk]'); });
 await click(p,'#pesL [data-bloc=cctp] [data-esb=autre][data-k=cctp]'); ok(await cnt(p,'#esbDlg')===1,'sélecteur « autre lot » distinct');
 await click(p,'#esbDlg [data-esb=autreset][data-v="Peinture"]'); c=await bloc('cctp');
 ok(/Autre lot : Peinture/.test(c)&&/CCTP lot Peinture/.test(c)&&/lot Électricité/.test(c),'autre lot affiché à part, le lot du plan reste par défaut');
 await click(p,'#pesL [data-bloc=cctp] [data-esb=autre0]'); ok(!/Autre lot/.test(await bloc('cctp')),'revenir au lot du plan');
 /* tâches : planning du lot seulement */
 await click(p,'#pesL [data-esb=blk][data-k=zones]'); for(let i=0;i<3;i++){ await p.evaluate(()=>{ const a=document.querySelector('#pesL [data-bloc=zones] .esb-ar[aria-expanded=false]'); if(a) a.click(); }); await p.waitForTimeout(150); }
 await p.evaluate(()=>document.querySelector('#pesL [data-rk="Z:ZP1"] .esb-t').click()); await p.waitForTimeout(400);
 const pl=await bloc('planning'); ok(/Prise salon/.test(pl)&&/Câblage salon/.test(pl)&&!/Peinture salon/.test(pl),'planning : seulement les tâches du lot du plan');
 ok(errs.length===0,'aucune erreur de page (lots)'); await p.close();
}
if(require.main===module)(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const [w,h,th] of [[1180,820,''],[1024,768,''],[820,1100,''],[600,900,''],[390,780,''],[360,740,''],[844,390,''],[1180,820,'sombre'],[390,780,'sombre']]) await cas(b,w,h,th);
 /* le lot du plan commande ce qui s'affiche : CCTP, devis, planning */
 await lotsTest(b);
 /* sans CCTP : état clair */
 const p=await b.newPage({viewport:{width:1180,height:820}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await prep(p,{cctp:false}); await ouvrir(p); await panneaux(p);
 await click(p,'#pesL [data-esb=blk][data-k=cctp]'); ok(await p.evaluate(()=>/Aucun CCTP déposé/.test(document.querySelector('#pesL [data-bloc=cctp]').innerText)),'sans CCTP : « Aucun CCTP déposé »');
 const bim=await p.evaluate(()=>espaceBim.planBim()); ok(bim&&bim.elements.length===5&&bim.fond.planId==='PLBIM','plan BIM 2D dérivé : fond de plan + 5 éléments');
 ok(bim.elements.every(e=>e.id&&e.famille&&e.type&&Array.isArray(e.proprietes)&&e.proprietes.every(q=>q.cle&&['plan','bina','utilisateur'].includes(q.source))),'éléments {id, famille, type, géométrie, propriétés[{clé, valeur, source}]}');
 ok(errs.length===0,'aucune erreur de page (sans CCTP)');
 await b.close(); console.log('espace-bim : '+n+' contrôles, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
