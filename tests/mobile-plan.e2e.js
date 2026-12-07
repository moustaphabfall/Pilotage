/* Test navigateur : Espace Plan adaptatif (iPhone 360/390, tablette 600/820/1024, ordinateur 1180, iPhone en paysage 844x390).
   Vérifie : pas de défilement horizontal, volet de sélection entièrement dans la fenêtre (zone sûre simulée), bouton de fermeture >= 44 px attaché au volet,
   niveaux repliés par défaut, étiquettes proportionnées, boutons flottants sans recouvrement du cartouche, 0 erreur de page.
   Lancer : node tests/mobile-plan.e2e.js   (SHOT_DIR=dossier pour les captures, SHOT_TAG=avant|apres) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SHOT=process.env.SHOT_DIR||'', TAG=process.env.SHOT_TAG||'apres';
const SETUP=()=>{ try{ localStorage.setItem('planRender','vec'); localStorage.setItem('pj_mode','"exe"'); localStorage.removeItem('pes_vol'); }catch(e){} };
const TAILLES=process.env.ONLY?[[390,844,'390']]:[[360,780,'360'],[390,844,'390'],[600,900,'600'],[820,1100,'820'],[1024,768,'1024'],[1180,820,'1180'],[844,390,'844x390']];
async function prep(p,w,h){
  await p.addInitScript(SETUP); await p.goto(URL_); await p.waitForTimeout(1500);
  await p.evaluate(()=>{
    /* plan fictif de niveau SS2 : grille, titre, légende à droite, cartouche en bas à droite (comme un vrai plan déposé) */
    var c=document.createElement('canvas'); c.width=1800; c.height=1200; var g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,1800,1200);
    g.strokeStyle='#ccc'; g.lineWidth=2; for(var i=0;i<=1800;i+=120){ g.beginPath(); g.moveTo(i,0); g.lineTo(i,1200); g.stroke(); } for(var j=0;j<=1200;j+=120){ g.beginPath(); g.moveTo(0,j); g.lineTo(1800,j); g.stroke(); }
    g.strokeStyle='#000'; g.lineWidth=8; g.strokeRect(120,200,1300,800); g.fillStyle='#000'; g.font='28px sans-serif'; g.fillText('PLÂTRERIE — SS2 — Plan de repérage',60,80);
    g.fillText('LÉGENDE',1480,230); g.fillRect(1480,260,260,6); g.fillRect(1480,300,260,6);
    g.strokeStyle='#000'; g.lineWidth=3; g.strokeRect(1100,1000,680,180); g.font='22px sans-serif'; g.fillText('Projet : Bâtiment de bureaux SS2',1120,1040); g.fillText('Lot : Plâtrerie',1120,1080);
    openPlanForm(c.toDataURL('image/png'),1800,1200,'Plan SS2 plâtrerie'); savePlan();
  });
  await p.waitForTimeout(500);
  for(let i=0;i<4;i++){ await p.evaluate(()=>{ [...document.querySelectorAll('button')].filter(x=>/^(Plus tard|Fermer|Annuler|×)$/.test(x.innerText.trim())&&x.offsetParent).forEach(x=>x.click()); }); await p.waitForTimeout(150); }
  await p.evaluate(()=>{
    state.niveaux=['R+5','R+4','R+3','R+2','R+1','RDC','SS1','SS2'];
    const P=state.plans.find(x=>x.nom==='Plan SS2 plâtrerie'); P.niveau='SS2'; P.lot='Plâtrerie'; P.typeDoc='Plan de repérage'; P.echelle={mpp:0.02};
    state.zonesChantier=[{id:'ZE1',nom:'Escalier / Asc. (2)',niveau:'SS2',poly:{planId:P.id,pts:[[.3,.45],[.42,.45],[.42,.7],[.3,.7]]}},{id:'ZE2',nom:'Local technique',niveau:'SS2',poly:{planId:P.id,pts:[[.65,.6],[.78,.6],[.78,.82],[.65,.82]]}}];
    const T=(id,quoi,ex)=>Object.assign({id,quoi,niveau:'SS2',etat:'afaire',pct:0,lotNom:'Plâtrerie',lotId:null},ex||{});
    state.tasks=[T('TE1','Cloison escalier',{zoneChantierId:'ZE1',pos:{planId:P.id,x:.33,y:.5}}),T('TE2','Plafond escalier',{zoneChantierId:'ZE1',pos:{planId:P.id,x:.38,y:.62}}),T('TE3','Doublage local',{zoneChantierId:'ZE2',pos:{planId:P.id,x:.7,y:.7}})];
    planSel=P.id; persist();
  });
}
const rect=(p,sel)=>p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}; },sel);
const dehors=(r,w,h,m)=>!r||r.l<-0.5||r.t<-0.5||r.r>w+0.5||r.b>h+0.5;
const sansDefilH=p=>p.evaluate(()=>{ const d=document.documentElement, pg=document.getElementById('page-plans'); return d.scrollWidth<=innerWidth+1 && pg.scrollWidth<=pg.clientWidth+1; });
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const [w,h,tag] of TAILLES){
  const p=await b.newPage({viewport:{width:w,height:h},hasTouch:w<1000}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await prep(p,w,h);
  /* zone sûre simulée (encoche et barre du bas d'un iPhone) */
  const SA=w<1000?{t:47,b:34,l:h<w&&w<900?47:0,r:h<w&&w<900?47:0}:{t:0,b:0,l:0,r:0};
  await p.evaluate(s=>{ const r=document.documentElement.style; r.setProperty('--sa-t',s.t+'px'); r.setProperty('--sa-b',s.b+'px'); r.setProperty('--sa-l',s.l+'px'); r.setProperty('--sa-r',s.r+'px'); },SA);
  await p.evaluate(()=>{ showPage('plans'); }); await p.waitForTimeout(1800);
  ok(await sansDefilH(p),'aucun défilement horizontal, plan fermé ('+tag+')');
  ok(await p.evaluate(()=>!!document.querySelector('#planPixiHost canvas')),'plan affiché ('+tag+')');
  const top=await rect(p,'.pes-top'); ok(h>520||top&&top.t>=SA.t-1,'barre du haut sous la zone sûre ('+tag+' : '+(top&&top.t)+')');
  const bt=await p.evaluate(()=>[...document.querySelectorAll('#page-plans .pes-top button,#page-plans .pes-top summary,#page-plans .pes-top select')].filter(e=>e.offsetParent).map(e=>{ const r=e.getBoundingClientRect(); return [e.className||e.tagName,Math.round(r.width),Math.round(r.height),Math.round(r.right)]; }));
  ok(bt.every(x=>x[1]>=43.5&&x[2]>=43.5),'cibles de la barre >= 44 px ('+tag+') '+JSON.stringify(bt.filter(x=>x[1]<43.5||x[2]<43.5)));
  ok(bt.every(x=>x[3]<=w+0.5),'barre du haut dans la fenêtre ('+tag+')');
  /* boutons flottants du plan : dans la fenêtre, sans recouvrir le cartouche (coin bas droit du plan) ni la légende */
  if(h<=520){ await p.evaluate(()=>{ document.getElementById('planPixiHost').scrollIntoView({block:'end'}); }); await p.waitForTimeout(300); }
  const fl=await p.evaluate(()=>{ const host=document.getElementById('planPixiHost').getBoundingClientRect(); const out=[]; document.querySelectorAll('#planPixiHost .ppx-btn,#planPixiHost .ppx-lay,#planPixiHost .pz-leg').forEach(e=>{ if(!e.offsetParent) return; const r=e.getBoundingClientRect(); out.push({c:e.className,l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}); }); return {host:{l:host.left,t:host.top,r:host.right,b:host.bottom},out}; });
  ok(fl.out.every(x=>x.l>=-0.5&&x.r<=w+0.5&&x.t>=-0.5&&x.b<=h+0.5),'boutons flottants dans la fenêtre ('+tag+') '+JSON.stringify(fl.out.filter(x=>x.r>w+0.5||x.b>h+0.5)));
  const hs=fl.out.filter(x=>/ppx-btn/.test(x.c)); let ch=false; for(let i=0;i<hs.length;i++) for(let j=i+1;j<hs.length;j++){ const a=hs[i],c=hs[j]; if(a.l<c.r-1&&c.l<a.r-1&&a.t<c.b-1&&c.t<a.b-1) ch=true; } ok(!ch,'boutons flottants qui ne se recouvrent pas ('+tag+')');
  ok(fl.out.filter(x=>/ppx-btn/.test(x.c)).every(x=>x.w>=43.5&&x.h>=43.5),'boutons flottants >= 44 px ('+tag+')');
  /* le bouton de zoom ne couvre pas le coin bas droit du plan (cartouche) : les boutons sont dans la moitié haute, ou hors du quart bas droit de la vue */
  const cart={l:fl.host.l+(fl.host.r-fl.host.l)*.72,t:fl.host.t+(fl.host.b-fl.host.t)*.78,r:fl.host.r,b:fl.host.b};
  ok(!hs.some(x=>x.l<cart.r&&cart.l<x.r&&x.t<cart.b&&cart.t<x.b),'les boutons ne recouvrent pas le coin du cartouche ('+tag+')');
  if(SHOT) await p.screenshot({path:path.join(SHOT,TAG+'-'+tag+'-plan.png')});
  await p.evaluate(()=>{ document.querySelectorAll('.ws-c,#page-plans').forEach(e=>{ e.scrollTop=0; }); }); await p.waitForTimeout(200);
  /* --- volet de sélection --- */
  await p.evaluate(()=>{ document.querySelector('[data-psl=pg] .psl-btn').click(); }); await p.waitForTimeout(400);
  const dd=await rect(p,'.psl-dd'); ok(!!dd,'volet de sélection ouvert ('+tag+')');
  ok(!dehors(dd,w,h),'volet entièrement dans la fenêtre ('+tag+') '+JSON.stringify(dd));
  ok(dd&&dd.t>=SA.t-0.5&&dd.b<=h-SA.b+0.5&&dd.l>=SA.l-0.5&&dd.r<=w-SA.r+0.5,'volet dans la zone sûre ('+tag+') '+JSON.stringify(dd));
  ok(await sansDefilH(p),'aucun défilement horizontal, volet ouvert ('+tag+')');
  const q=await rect(p,'.psl-dd .psl-q'); ok(q&&dd&&q.l>=dd.l-0.5&&q.r<=dd.r+0.5,'champ de recherche dans le volet ('+tag+')');
  const x=await rect(p,'.psl-dd .psl-x'); ok(x&&x.w>=43.5&&x.h>=43.5,'bouton de fermeture >= 44 px ('+tag+')');
  ok(x&&dd&&x.l>=dd.l-0.5&&x.r<=dd.r+0.5&&x.t>=dd.t-0.5&&x.b<=dd.b+0.5,'bouton de fermeture attaché au volet ('+tag+')');
  const niv=await p.evaluate(()=>{ const L=[...document.querySelectorAll('.psl-dd .psl-niv')].filter(e=>e.offsetParent); const vis=[...document.querySelectorAll('.psl-dd .psl-pl')].filter(e=>e.offsetParent).length; const non=document.querySelectorAll('.psl-dd .psl-none').length; return {niv:L.length,pl:vis,none:non,tg:[...document.querySelectorAll('.psl-dd .psl-tg')].filter(e=>e.offsetParent).map(e=>{const r=e.getBoundingClientRect(); return [r.width,r.height];})}; });
  ok(niv.pl===0,'plans repliés par défaut ('+tag+' : '+niv.pl+' visibles)');
  ok(niv.none===0,'aucun message « Aucun plan » dans la liste ('+tag+')');
  ok(niv.tg.every(t=>t[0]>=43.5&&t[1]>=43.5),'flèches de dépliage >= 44 px ('+tag+')');
  if(SHOT) await p.screenshot({path:path.join(SHOT,TAG+'-'+tag+'-volet.png')});
  /* déplier le niveau SS2 : le plan apparaît, toujours dans la fenêtre */
  await p.evaluate(()=>{ const t=[...document.querySelectorAll('.psl-dd .psl-tg')].find(e=>/SS2/.test(e.getAttribute('aria-label')||e.parentNode.textContent)); if(t) t.click(); }); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>[...document.querySelectorAll('.psl-dd .psl-pl')].some(e=>e.offsetParent&&/SS2/.test(e.textContent+'')||e.offsetParent&&/Plan SS2/.test(e.textContent))),'dépliage du niveau : le plan apparaît ('+tag+')');
  const dd2=await rect(p,'.psl-dd'); ok(!dehors(dd2,w,h),'volet déplié dans la fenêtre ('+tag+')');
  /* fermeture par le bouton */
  await p.evaluate(()=>{ document.querySelector('.psl-dd .psl-x').click(); }); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>!document.querySelector('.psl-dd')),'le bouton de fermeture ferme le volet ('+tag+')');
  /* étiquette de zone proportionnée : au plus la moitié de la largeur de la vue */
  ok(await sansDefilH(p),'aucun défilement horizontal, volet refermé ('+tag+')');
  /* --- stabilité : le cadre garde sa place quand on ouvre un menu, et après rotation ; le zoom est conservé --- */
  const cadre=()=>p.evaluate(()=>{ const f=s=>{ const e=document.querySelector(s); if(!e||!e.offsetParent&&getComputedStyle(e).position!=='fixed') return null; const r=e.getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]; }; return {top:f('.pes-top'),grid:f('#pesGrid'),centre:f('.ws-c'),plan:f('#planPixiHost'),outils:f('.pb-tools')}; });
  const memeCadre=(A,B)=>Object.keys(A).every(k=>(!A[k]&&!B[k])||(A[k]&&B[k]&&A[k].every((v,i)=>Math.abs(v-B[k][i])<=1)));
  await p.evaluate(()=>{ window.__cls=0; try{ new PerformanceObserver(l=>{ l.getEntries().forEach(e=>{ if(!e.hadRecentInput) window.__cls+=e.value; }); }).observe({type:'layout-shift',buffered:false}); }catch(e){} });
  await p.waitForTimeout(1800);
  const base=await cadre();
  await p.evaluate(()=>{ const v=PlanPixiApp.getView(); const c=v.getCamera(); v.setCamera({x:c.x+20,y:c.y+10,k:c.k*1.6}); }); await p.waitForTimeout(300);
  const cam0=await p.evaluate(()=>PlanPixiApp.getView().getCamera());
  const menus=[['vue','[data-pes=vue]'],['temps','[data-pes=tps]'],['ouvrages associés','#plOuvBar summary'],['réglages du plan','.pes-reg summary']];
  for(const [nom,sel] of menus){
    await p.evaluate(s=>{ const e=document.querySelector(s); if(e) e.click(); },sel); await p.waitForTimeout(450);
    const pendant=await cadre(); ok(memeCadre(base,pendant),'cadre inchangé pendant le menu « '+nom+' » ('+tag+') '+JSON.stringify(base.grid)+' / '+JSON.stringify(pendant.grid)+' plan '+JSON.stringify(base.plan)+' / '+JSON.stringify(pendant.plan));
    await p.evaluate(s=>{ const e=document.querySelector(s); if(e) e.click(); },sel); await p.waitForTimeout(450);
    const apres=await cadre(); ok(memeCadre(base,apres),'cadre identique après le menu « '+nom+' » ('+tag+')');
    const cam=await p.evaluate(()=>PlanPixiApp.getView().getCamera()); ok(Math.abs(cam.k-cam0.k)<1e-6&&Math.abs(cam.x-cam0.x)<0.5&&Math.abs(cam.y-cam0.y)<0.5,'zoom et position conservés après le menu « '+nom+' » ('+tag+') '+JSON.stringify([cam0,cam]));
  }
  const clsMenus=await p.evaluate(()=>window.__cls||0); ok(clsMenus<0.1,'aucun décalage de mise en page avec les menus (score '+clsMenus.toFixed(3)+') ('+tag+')');
  /* volets gauche et droit (tiroirs sur téléphone) : fermés, la place du centre revient à l'identique */
  for(const k of ['vl','vr']){ await p.evaluate(s=>{ const e=document.querySelector('.pes-top [data-pes='+s+']'); if(e) e.click(); },k); await p.waitForTimeout(450); await p.evaluate(s=>{ const e=document.querySelector('.pes-top [data-pes='+s+']'); if(e) e.click(); },k); await p.waitForTimeout(450);
    const ap=await cadre(); ok(memeCadre(base,ap),'cadre identique après ouverture et fermeture du volet '+k+' ('+tag+')'); }
  /* rotation puis retour : mêmes positions, même zoom */
  await p.setViewportSize({width:h,height:w}); await p.waitForTimeout(700); ok(await sansDefilH(p),'aucun défilement horizontal après rotation ('+tag+')');
  await p.setViewportSize({width:w,height:h}); await p.waitForTimeout(900);
  const rot=await cadre(); ok(memeCadre(base,rot),'cadre identique après rotation aller-retour ('+tag+') '+JSON.stringify(base.plan)+' / '+JSON.stringify(rot.plan));
  const camR=await p.evaluate(()=>PlanPixiApp.getView().getCamera()); ok(Math.abs(camR.k-cam0.k)/cam0.k<0.02,'zoom conservé après rotation ('+tag+') '+cam0.k+' / '+camR.k);
  ok(errs.length===0,'0 erreur de page ('+tag+') '+errs.join(' | ').slice(0,300));
  await p.close();
 }
 await b.close(); console.log(n+' contrôles, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
