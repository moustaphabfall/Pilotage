/* Test navigateur : l'espace Plan avec le moteur PixiJS intégré à l'application (interrupteur, affichage des pièces et cloisons, sélection, glisser, annuler/rétablir, calques, tracé de pièce, repli).
   Lancer : node tests/plan-pixi.e2e.js */
const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SHOT=process.env.SHOT_DIR||'';
async function prep(p,mode){
  await p.addInitScript(m=>{ try{ localStorage.setItem('planRender',m); }catch(e){} },mode);
  await p.goto(URL_); await p.waitForTimeout(1500);
  await p.evaluate(()=>{ var c=document.createElement('canvas'); c.width=800; c.height=600; var g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,800,600); g.strokeStyle='#000'; g.lineWidth=4; g.strokeRect(60,60,300,200); g.strokeRect(360,60,300,200); openPlanForm(c.toDataURL('image/png'),800,600,'Plan RDC'); savePlan(); });
  await p.waitForTimeout(600);
  for(let i=0;i<4;i++){ await p.evaluate(()=>{ [...document.querySelectorAll('button')].filter(x=>/^(Plus tard|Fermer|Annuler|×)$/.test(x.innerText.trim())&&x.offsetParent).forEach(x=>x.click()); }); await p.waitForTimeout(150); }
  await p.evaluate(()=>{ if(!state.niveaux.includes('R+0')) state.niveaux.push('R+0'); state.plans.forEach(pl=>{ pl.niveau='R+0'; pl.echelle={mpp:0.025}; });
    state.zonesChantier=state.zonesChantier||[]; state.zonesChantier.push({id:'ZT1',nom:'Salon',niveau:'R+0',poly:{planId:state.plans[0].id,pts:[[.1,.1],[.45,.1],[.45,.43],[.1,.43]]}},{id:'ZT2',nom:'Cuisine',niveau:'R+0',poly:{planId:state.plans[0].id,pts:[[.45,.1],[.83,.1],[.83,.43],[.45,.43]]}});
    state.cloisons=state.cloisons||[]; planSel=state.plans[0].id; persist(); showPage('plans'); });
  await p.waitForTimeout(1500);
}
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const [w,h,th] of [[1920,1040,''],[390,780,''],[1920,1040,'sombre'],[390,780,'sombre']]){
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await prep(p,'vec'); if(th) await p.evaluate(t=>{ document.documentElement.setAttribute('data-theme',t); },th); await p.waitForTimeout(600);
  const tag=w+(th?'-sombre':'');
  ok(await p.evaluate(()=>!!document.querySelector('.ppx-sw')),'interrupteur visible ('+tag+')');
  ok(await p.evaluate(()=>!!document.querySelector('#planPixiHost canvas')),'canvas WebGL présent ('+tag+')');
  ok(await p.evaluate(()=>getComputedStyle(document.getElementById('planView')).display==='none'),'ancien rendu masqué ('+tag+')');
  const sw=await p.evaluate(()=>[...document.querySelectorAll('.ppx-seg button')].map(x=>{ const r=x.getBoundingClientRect(); return [r.width,r.height,r.top]; })); ok(sw.length===2&&sw.every(r=>r[0]>=44&&r[1]>=44)&&new Set(sw.map(r=>Math.round(r[2]))).size===1,'2 boutons (Vectoriel, PDF) alignés de 44 px au moins ('+tag+')');
  ok(await p.evaluate(()=>PlanPixiApp.getView().entities().length)>=2,'les pièces sont affichées ('+tag+')');
  if(w===1920&&!th){
   /* sélection : clic sur le Salon */
   const sel=async(id)=>p.evaluate(id=>{ const v=PlanPixiApp.getView(), e=v.entities().find(x=>x.id===id); const c=e.pts.reduce((a,q)=>[a[0]+q[0]/e.pts.length,a[1]+q[1]/e.pts.length],[0,0]); const s=v.worldToScreen(c[0],c[1]); const r=v.canvas.getBoundingClientRect(); return [s[0]+r.left,s[1]+r.top]; },id);
   const c1=await sel('pc:ZT1'); await p.mouse.click(c1[0],c1[1]); await p.waitForTimeout(1000);
   ok(await p.evaluate(()=>planPieceSel==='ZT1'),'clic = pièce sélectionnée dans l\'application'); ok(await p.evaluate(()=>PlanPixiApp.getView().getSelection().join()==='pc:ZT1'),'le moteur garde la sélection après re-rendu');
   /* glisser = déplacer, écrit dans les données */
   const before=await p.evaluate(()=>JSON.stringify(state.zonesChantier.find(z=>z.id==='ZT1').poly.pts)); const c1b=await sel('pc:ZT1');
   await p.mouse.move(c1b[0],c1b[1]); await p.mouse.down(); await p.mouse.move(c1b[0]+80,c1b[1]+40,{steps:6}); await p.mouse.up(); await p.waitForTimeout(500);
   const after=await p.evaluate(()=>JSON.stringify(state.zonesChantier.find(z=>z.id==='ZT1').poly.pts)); ok(before!==after,'glisser modifie la pièce dans les données');
   if(SHOT) await p.screenshot({path:path.join(SHOT,'PXI-bureau-selection.png')});
   /* annuler / rétablir de l'application */
   await p.evaluate(()=>{ persistFlush(); undoLast(); window.__r=_redoStack.length; }); await p.waitForTimeout(600);
   ok(await p.evaluate(b=>JSON.stringify(state.zonesChantier.find(z=>z.id==='ZT1').poly.pts)===b,before),'annuler restaure la pièce'); ok(await p.evaluate(()=>{ const e=PlanPixiApp.getView().entities().find(x=>x.id==='pc:ZT1'); const z=state.zonesChantier.find(z=>z.id==='ZT1'); return Math.abs(e.pts[0][0]-z.poly.pts[0][0]*planById(planSel).w*0.025)<0.01; }),'le moteur se redessine depuis les données après annuler');
   await p.evaluate(()=>{ _redoStack.length||(window.__r&&0); }); ok((await p.evaluate(()=>window.__r))>=1,'l\'application garde l\'action annulée à rétablir');
   /* calques */
   await p.evaluate(()=>document.querySelector('.ppx-lay>button').click()); await p.evaluate(()=>document.querySelector('.ppx-ly[data-layer=pieces] input').click()); ok(await p.evaluate(()=>PlanPixiApp.getView().getLayerVisible().pieces===false),'calque pièces masqué'); await p.evaluate(()=>document.querySelector('.ppx-ly[data-layer=pieces] input').click());
   /* tracé d'une pièce au clic (outil existant) */
   await p.evaluate(()=>{ planMode='piece'; planPoly=[]; renderPlans(true); }); await p.waitForTimeout(500);
   const wp=[[.5,.45],[.7,.45],[.7,.6]]; const box=await p.evaluate(()=>{ const r=document.querySelector('#planPixiHost canvas').getBoundingClientRect(); return [r.left,r.top]; });
   for(const q of wp){ const s=await p.evaluate(q=>{ const v=PlanPixiApp.getView(); const R=PlanPixiCore.repereOf(planById(planSel)); const w=PlanPixiCore.toWorld(R,q[0],q[1]); return v.worldToScreen(w[0],w[1]); },q); await p.mouse.click(box[0]+s[0],box[1]+s[1]); await p.waitForTimeout(250); }
   ok((await p.evaluate(()=>planPoly.length))===3,'3 clics = 3 points du tracé dans planPoly'); 
   await p.evaluate(()=>{ planPoly=[]; planMode='pieces'; renderPlans(true); });
   /* plan vectoriel : traits, murs, portes et fenêtres de plan.vec sont affichés en mode Vectoriel */
   await p.evaluate(()=>{ const pl=planById(planSel); pl.vec={unit:'m',recale:true,repere:{mpp:0.025},segments:[[1,1,5,1],[5,1,5,4],[5,4,1,4]],murs:[{a:[1,1],b:[1,4],epaisseur:0.2}],ouvertures:[{type:'porte',a:[2,1],b:[3,1],largeur:0.9},{type:'fenetre',a:[5,2],b:[5,3],largeur:1}]}; renderPlans(true); }); await p.waitForTimeout(900);
   ok(await p.evaluate(()=>PlanPixiApp.getView().stats().segments)===6,'le mode Vectoriel affiche le tracé du plan (traits, murs, portes, fenêtres)');
   ok(await p.evaluate(()=>{ document.querySelector('.ppx-lay>button').click(); const f=document.querySelector('.ppx-fold'); if(f) f.click(); return [...document.querySelectorAll('.ppx-ly')].map(x=>x.dataset.layer).filter(x=>/^c:/.test(x)).sort().join(); })==='c:Fenêtres,c:Murs,c:Portes,c:Traits','calques du plan vectoriel : traits, murs, portes, fenêtres');
   /* vues sol / plafonds / murs : hachures et murs de pièce */
   await p.evaluate(()=>{ const z=state.zonesChantier.find(z=>z.id==='ZT1'); const ft=state.familleTypes[0]; state.zoneFamilles.push({id:'ZF-T1',zoneChantierId:'ZT1',niveau:'R+0',familleTypeId:ft.id}); state.tasks.push({id:'T-SOLX',quoi:'Sol salon',niveau:'R+0',zoneChantierId:'ZT1',zoneFamilleId:'ZF-T1',support:'sol',etat:'encours',pct:50,metierId:null,zone:'Salon',quand:todayStr()}); persist(); });
   const box2=async()=>p.evaluate(()=>{ const r=document.querySelector('#planPixiHost canvas').getBoundingClientRect(); return {x:r.left,y:r.top,width:r.width,height:r.height}; });
   const shot=async()=>{ const b2=await box2(); return (await p.screenshot({clip:{x:b2.x+b2.width*0.2,y:b2.y+40,width:b2.width*0.5,height:b2.height-80}})).toString('base64'); };
   await p.evaluate(()=>{ pzView.sol=false; pzView.ceil=false; pzView.mur=false; renderPlans(true); }); await p.waitForTimeout(700); const s0=await shot();
   await p.evaluate(()=>{ pzViewToggle('sol'); }); await p.waitForTimeout(900); const s1=await shot(); ok(s0!==s1,'vue Sol : les hachures d\'avancement apparaissent');
   ok(await p.evaluate(()=>{ const e=PlanPixiApp.getView().entities().find(x=>x.id==='pc:ZT1'); return e.av&&typeof e.av.sol==='number'&&e.av.sol>0; }),'avancement du sol lu depuis les ouvrages');
   await p.evaluate(()=>{ pzViewToggle('ceil'); }); await p.waitForTimeout(700); const s2=await shot(); ok(s2!==s1,'vue Plafonds : hachures verticales à la place');
   await p.evaluate(()=>{ pzView.sol=false; pzView.ceil=false; pzViewToggle('mur'); }); await p.waitForTimeout(900);
   ok(await p.evaluate(()=>PlanPixiApp.getView().entities().filter(e=>e.type==='mur').length)>=8,'vue Murs : un mur par côté de pièce');
   await p.evaluate(()=>{ planPieceSel=null; planCloSel=null; renderPlans(true); }); await p.waitForTimeout(700);
   await p.evaluate(()=>{ window.__wc=[]; window.pzWallClick=(z,k)=>window.__wc.push([z,k]); });
   { const w=await p.evaluate(()=>{ const v=PlanPixiApp.getView(), e=v.entities().find(x=>x.type==='mur'&&x.ref==='ZT1'); const m=[(e.pts[0][0]+e.pts[1][0])/2,(e.pts[0][1]+e.pts[1][1])/2]; const s=v.worldToScreen(m[0],m[1]); const r=v.canvas.getBoundingClientRect(); return [s[0]+r.left,s[1]+r.top]; });
     await p.mouse.click(w[0],w[1]); await p.waitForTimeout(300); ok((await p.evaluate(()=>window.__wc.length))===1,'clic sur un mur : ouvre l\'ouvrage mur ou propose de le créer'); }
   await p.evaluate(()=>{ pzViewToggle('mur'); }); await p.waitForTimeout(700);
   /* édition des murs : ajouter / retirer un sommet appelle la mise à jour des ouvrages « mur » */
   await p.evaluate(()=>{ window.__we=[]; const o=window.pzWallEdit; window.__weOrig=o; window.pzWallEdit=function(k,z,i){ window.__we.push(k+':'+i); return o.apply(this,arguments); }; });
   await p.evaluate(()=>{ planPieceSel='ZT2'; renderPlans(true); }); await p.waitForTimeout(700);
   { const mid=await p.evaluate(()=>{ const v=PlanPixiApp.getView(); const h=v.handles().find(x=>x.t==='m'&&x.i===0); const r=v.canvas.getBoundingClientRect(); return [h.x+r.left,h.y+r.top]; });
     await p.mouse.click(mid[0],mid[1]); await p.waitForTimeout(600); ok((await p.evaluate(()=>window.__we)).join()==='add:0','poignée milieu : pzWallEdit(add) appelé, un sommet ajouté ('+(await p.evaluate(()=>window.__we))+')');
     ok((await p.evaluate(()=>state.zonesChantier.find(z=>z.id==='ZT2').poly.pts.length))===5,'la pièce a 5 sommets'); }
   { const h=await p.evaluate(()=>{ const v=PlanPixiApp.getView(); const q=v.handles().filter(x=>x.t==='v')[1]; const r=v.canvas.getBoundingClientRect(); return [q.x+r.left,q.y+r.top]; });
     await p.mouse.dblclick(h[0],h[1]); await p.waitForTimeout(700); ok((await p.evaluate(()=>window.__we)).join()==='add:0,delv:1','double-clic sommet : pzWallEdit(delv) appelé'); ok((await p.evaluate(()=>state.zonesChantier.find(z=>z.id==='ZT2').poly.pts.length))===4,'retour à 4 sommets'); }
   await p.evaluate(()=>{ window.pzWallEdit=window.__weOrig; });
   /* suppression d'une cloison et d'une pièce avec la touche Suppr (demande de confirmation existante) */
   await p.evaluate(()=>{ const pl=planById(planSel); const c=cloCreate(pl,[[.2,.8],[.5,.8]],'Cloison test'); planCloSel=c.id; planPieceSel=null; persist(); renderPlans(true); }); await p.waitForTimeout(700);
   await p.evaluate(()=>{ window.__ca=[]; const o=window.cloDelAsk; window.cloDelAsk=ids=>window.__ca.push(['c',ids.length]); window.planPieceUnlink=id=>window.__ca.push(['p',1]); });
   await p.evaluate(()=>document.querySelector('#planPixiHost .ppx-host').focus()); await p.keyboard.press('Delete'); await p.waitForTimeout(300); ok(JSON.stringify(await p.evaluate(()=>window.__ca))==='[["c",1]]','Suppr sur une cloison : demande de suppression (comportement existant)');
   await p.evaluate(()=>{ planCloSel=null; planPieceSel='ZT1'; renderPlans(true); }); await p.waitForTimeout(700); await p.evaluate(()=>document.querySelector('#planPixiHost .ppx-host').focus()); await p.keyboard.press('Delete'); await p.waitForTimeout(300); ok(JSON.stringify(await p.evaluate(()=>window.__ca))==='[["c",1],["p",1]]','Suppr sur une pièce : demande de retrait du tracé (comportement existant)');
   /* Espace : la pièce sélectionnée suit le pointeur, clic pour déposer */
   { await p.evaluate(()=>{ planPieceSel='ZT1'; renderPlans(true); }); await p.waitForTimeout(700); const c=await sel('pc:ZT1'); const b4=await p.evaluate(()=>JSON.stringify(state.zonesChantier.find(z=>z.id==='ZT1').poly.pts));
     await p.mouse.move(c[0],c[1]); await p.evaluate(()=>document.querySelector('#planPixiHost .ppx-host').focus()); await p.keyboard.press(' '); await p.mouse.move(c[0]+50,c[1]+30,{steps:5}); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(600);
     ok(await p.evaluate(b=>JSON.stringify(state.zonesChantier.find(z=>z.id==='ZT1').poly.pts)!==b,b4),'Espace : la pièce suit le pointeur et se dépose au clic'); }
   /* bascule PDF et Ancien */
   await p.click('[data-ppx=pdf]'); await p.waitForTimeout(900); ok(await p.evaluate(()=>!!document.querySelector('#planPixiHost canvas')&&localStorage.getItem('planRender')==='pdf'),'mode PDF');
   if(SHOT) await p.screenshot({path:path.join(SHOT,'PXI-bureau-pdf.png')});
   ok(await p.evaluate(()=>!/Ancien/.test(document.querySelector('.ppx-sw').innerText)),'plus d\'option Ancien');
   ok(await p.evaluate(()=>![...document.querySelectorAll('#pbFly button')].some(b=>/auto|virtuel|Zone/i.test(b.textContent))),'boutons Pièce auto, Contour virtuel et Zone retirés');
  }
  if(SHOT && w===390 && !th){ await p.screenshot({path:path.join(SHOT,'PXI-tel.png')}); }
  if(SHOT){ await p.screenshot({path:path.join(SHOT,'PXI-'+tag+'.png')}); }
  ok(errs.length===0,'aucune erreur page ('+tag+') : '+errs.slice(0,2).join(' | '));
  await p.close();
 }
 /* repli sans WebGL */
 { const p=await b.newPage({viewport:{width:1100,height:800}}); await p.addInitScript(()=>{ const o=HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext=function(t){ return /webgl/.test(t)?null:o.apply(this,arguments); }; }); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
   await prep(p,'vec'); await p.waitForTimeout(1200);
   ok(await p.evaluate(()=>/simplifié/.test(document.getElementById('ppxNote').textContent)&&getComputedStyle(document.getElementById('planView')).display!=='none'),'sans WebGL : message clair et affichage de secours'); ok(errs.length===0,'sans WebGL : aucune erreur page '+errs.slice(0,2)); await p.close(); }
 await b.close(); console.log('plan-pixi : '+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
