/* Test navigateur : barre latérale (Dashboard, Bibliothèque du projet, Finance, Plan, Planification), suppression de l'onglet Travaux et du bouton flottant « Vue »,
   espace Plan en pleine hauteur sur fond blanc avec volets à bordure mobile (largeur mémorisée), bouton « Fermer » de la fiche de calcul,
   stabilité aux largeurs 360, 390, 600, 820, 1024, 1180 et iPhone paysage, 0 erreur de page.
   Lancer : node tests/nav-plan.e2e.js   (SHOT_DIR=dossier pour les captures) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SHOT=process.env.SHOT_DIR||'';
const SETUP=()=>{ try{ localStorage.setItem('planRender','vec'); localStorage.setItem('pj_mode','"exe"'); }catch(e){} };
async function prep(p){
  await p.addInitScript(SETUP); await p.goto(URL_); await p.waitForTimeout(1500);
  await p.evaluate(()=>{
    var c=document.createElement('canvas'); c.width=800; c.height=600; var g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,800,600); g.strokeStyle='#000'; g.lineWidth=4; g.strokeRect(60,60,300,200); g.strokeRect(360,60,300,200);
    openPlanForm(c.toDataURL('image/png'),800,600,'Plan archi RDC'); savePlan();
  });
  await p.waitForTimeout(500);
  for(let i=0;i<4;i++){ await p.evaluate(()=>{ [...document.querySelectorAll('button')].filter(x=>/^(Plus tard|Fermer|Annuler|×)$/.test(x.innerText.trim())&&x.offsetParent).forEach(x=>x.click()); }); await p.waitForTimeout(150); }
  await p.evaluate(()=>{
    ['R+0','R+1'].forEach(v=>{ if(!state.niveaux.includes(v)) state.niveaux.push(v); });
    const pl=state.plans.find(x=>x.nom==='Plan archi RDC'); pl.niveau='R+0'; pl.lot='Architecture'; pl.typeDoc='Plan de repérage'; pl.echelle={mpp:0.025};
    pl.vec={unit:'m',recale:true,vectoriel:true,segments:[[0,0,10,0],[10,0,10,6],[10,6,0,6],[0,6,0,0]],page:{largeur:20,hauteur:15},date:'2026-01-01',nSegments:4};
    state.zonesChantier=[{id:'ZP1',nom:'Salon',niveau:'R+0',poly:{planId:pl.id,pts:[[.1,.1],[.45,.1],[.45,.43],[.1,.43]]}}];
    state.tasks=[{id:'TO1',quoi:'Prise 1',niveau:'R+0',etat:'afaire',pct:0,pos:{planId:pl.id,x:.2,y:.2}},{id:'TO2',quoi:'Peinture salon',niveau:'R+0',etat:'encours',pct:40,zoneChantierId:'ZP1'}];
    state.repPlanParNiv={}; planSel=pl.id; persist();
  });
}
const rect=(p,sel)=>p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {l:Math.round(r.left),t:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom),w:Math.round(r.width),h:Math.round(r.height)}; },sel);
const tabs=p=>p.evaluate(()=>[...document.querySelectorAll('#tabMenu .tab')].filter(t=>t.offsetParent!==null&&getComputedStyle(t).display!=='none').map(t=>t.textContent.trim()));
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 const SIZES=[[360,740],[390,780],[600,900],[820,1100],[1024,768],[1180,820],[844,390]];
 for(const [w,h] of SIZES){
  const tag=w+'x'+h;
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await prep(p);
  /* --- barre latérale : ordre et suppressions --- */
  const T=await tabs(p);
  const ix=re=>T.findIndex(t=>re.test(t));
  ok(ix(/Vue globale|Dashboard|Tableau de bord/)===0,'Vue globale (EG) en premier ('+tag+') : '+T.join('|'));
  ok(ix(/Bibliothèque du projet/)===1,'Bibliothèque du projet juste après le Dashboard ('+tag+')');
  ok(ix(/Finance/)===2&&ix(/^\S*\s*Plan$/)===3&&ix(/Planification/)===4,'ordre Finance, Plan, Planification ('+tag+') : '+T.join('|'));
  ok(!T.some(t=>/Travaux/.test(t)),'onglet Travaux supprimé ('+tag+')');
  ok(await p.evaluate(()=>!document.getElementById('pjViewBtn')),'bouton flottant Vue supprimé ('+tag+')');
  ok(await p.evaluate(()=>{ const pg=document.getElementById('page-travaux'); return !pg||getComputedStyle(pg).display==='none'; }),'ancien suivi travaux jamais affiché ('+tag+')');
  ok(await p.evaluate(()=>{ const e=document.getElementById('rtRoot'); return !e||e.offsetParent===null; }),'tableau blanc #rtRoot absent de l’écran ('+tag+')');
  /* --- Plan : ouvert depuis la barre latérale, ancien lien Travaux redirigé --- */
  await p.evaluate(()=>{ [...document.querySelectorAll('#tabMenu .tab')].find(t=>/^\S*\s*Plan$/.test(t.textContent.trim())).click(); }); await p.waitForTimeout(1800);
  ok(await p.evaluate(()=>document.body.classList.contains('plan-esp-on')&&document.getElementById('page-plans').classList.contains('active')),'le clic sur Plan ouvre l’espace graphique ('+tag+')');
  const pg=await rect(p,'#page-plans'), gr=await rect(p,'#pesGrid');
  ok(pg&&pg.w>=w-2&&pg.h>=h-2,'espace Plan en pleine page ('+tag+')');
  ok(gr&&gr.b>=h-16&&gr.t<=h*0.45,'la grille à trois volets occupe toute la hauteur restante, rien en bas ('+tag+') : '+JSON.stringify(gr));
  const centre=await rect(p,'#pesGrid .ws-c'); ok(centre&&Math.abs(centre.b-gr.b)<=1&&centre.h>=gr.h-2,'le centre occupe toute la hauteur de la grille ('+tag+')');
  const bg=await p.evaluate(()=>({page:getComputedStyle(document.getElementById('page-plans')).backgroundColor,host:getComputedStyle(document.getElementById('planPixiHost')).backgroundColor,mid:getComputedStyle(document.querySelector('#pesGrid .ws-c')).backgroundColor}));
  ok(bg.page==='rgb(255, 255, 255)'&&bg.host==='rgb(255, 255, 255)'&&bg.mid==='rgb(255, 255, 255)','fond blanc de l’espace graphique ('+tag+') '+JSON.stringify(bg));
  ok(await p.evaluate(()=>!!document.querySelector('#planPixiHost canvas')),'plan dessiné ('+tag+')');
  ok(await p.evaluate(()=>!document.querySelector('#page-plans [style*="position: fixed"]:not(.ws-col),#page-plans .pes-float')),'aucun filtre flottant par-dessus le plan ('+tag+')');
  /* ancien lien Travaux → même espace, sans erreur */
  await p.evaluate(()=>{ planEspaceFermer(); }); await p.waitForTimeout(400);
  await p.evaluate(()=>{ showPage('travaux'); }); await p.waitForTimeout(1200);
  ok(await p.evaluate(()=>document.body.classList.contains('plan-esp-on')),'showPage(travaux) ouvre l’espace Plan ('+tag+')');
  /* fonctions migrées : curseur de temps, filtre d'état, avancement, ajout d'ouvrage, niveaux */
  await p.evaluate(()=>{ document.querySelector('.pes-top [data-pes=tps]').click(); }); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>!!document.getElementById('pesTvR')&&document.querySelectorAll('.pes-et button').length>=4),'curseur de temps et filtre d’état présents ('+tag+')');
  await p.evaluate(()=>{ document.querySelector('.pes-top [data-pes=tps]').click(); }); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>!!document.querySelector('[data-pes=ouv]')),'ajout d’ouvrage présent ('+tag+')');
  ok(await p.evaluate(()=>!!document.querySelector('[data-psl=pg] .psl-btn')),'sélecteur de niveau et de plan présent ('+tag+')');
  /* --- stabilité : un menu s'ouvre et se ferme sans bouger le cadre --- */
  const R0=await rect(p,'#pesGrid');
  await p.evaluate(()=>{ document.querySelector('[data-psl=pg] .psl-btn').click(); }); await p.waitForTimeout(300);
  await p.evaluate(()=>{ document.querySelector('[data-psl=pg] .psl-btn').click(); }); await p.waitForTimeout(300);
  const R1=await rect(p,'#pesGrid');
  ok(R0&&R1&&R0.l===R1.l&&R0.t===R1.t&&R0.w===R1.w&&R0.b===R1.b,'cadre identique avant/après le menu des plans ('+tag+') '+JSON.stringify([R0,R1]));
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'pas de défilement horizontal ('+tag+')');
  /* --- bordure mobile : bureau seulement (sur tactile étroit, ce sont des tiroirs) --- */
  if(w>=900){
   const hg=await rect(p,'#pesGrid .ws-hg'); ok(hg&&hg.h>=gr.h-2,'poignée de bordure sur toute la hauteur ('+tag+')');
   const hit=await p.evaluate(()=>{ const e=document.querySelector('#pesGrid .ws-hg'); const c=getComputedStyle(e,'::before'); return {w:parseFloat(c.width)}; }); ok(hit.w>=44,'zone tactile de la poignée ≥ 44 px ('+tag+') '+hit.w);
   const g0=(await rect(p,'#pesGrid .ws-g')).w, cx=hg.l+hg.w/2, cy=hg.t+hg.h/2;
   await p.mouse.move(cx,cy); await p.mouse.down(); await p.mouse.move(cx+60,cy,{steps:6}); await p.mouse.up(); await p.waitForTimeout(300);
   const g1=(await rect(p,'#pesGrid .ws-g')).w; ok(g1>g0+30,'la bordure se déplace ('+g0+' → '+g1+') ('+tag+')');
   await p.evaluate(()=>{ planEspaceFermer(); }); await p.waitForTimeout(300); await p.evaluate(()=>{ showPage('plans'); }); await p.waitForTimeout(1500);
   const g2=(await rect(p,'#pesGrid .ws-g')).w; ok(Math.abs(g2-g1)<=2,'largeur du volet mémorisée après fermeture et réouverture ('+g1+' → '+g2+') ('+tag+')');
   await p.reload(); await p.waitForTimeout(1500); await p.evaluate(()=>{ showPage('plans'); }); await p.waitForTimeout(1500);
   const g3=(await rect(p,'#pesGrid .ws-g')); ok(g3&&Math.abs(g3.w-g1)<=2,'largeur mémorisée après rechargement ('+(g3&&g3.w)+') ('+tag+')');
  }
  /* --- retour --- */
  const back=await rect(p,'.pes-back'); ok(back&&back.h>=44&&back.w>=44,'bouton de sortie du Plan visible et ≥ 44 px ('+tag+')');
  if(SHOT&&[360,820,1180].includes(w)) await p.screenshot({path:path.join(SHOT,'plan-'+w+'.png')});
  await p.evaluate(()=>{ planEspaceFermer(); }); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>!document.body.classList.contains('plan-esp-on')),'la sortie referme l’espace Plan ('+tag+')');
  /* --- bibliothèque depuis la barre latérale --- */
  await p.evaluate(()=>{ [...document.querySelectorAll('#tabMenu .tab')].find(t=>/Bibliothèque du projet/.test(t.textContent)).click(); }); await p.waitForTimeout(900);
  ok(await p.evaluate(()=>document.body.classList.contains('pj-db-on')&&/du projet/.test(document.getElementById('pjDb').innerText)),'Bibliothèque du projet s’ouvre depuis la barre latérale ('+tag+')');
  ok(errs.length===0,'0 erreur de page ('+tag+') : '+errs.slice(0,2).join(' / '));
  await p.close();
 }
 /* --- thème sombre : cadre sombre, feuille blanche --- */
 { const p=await b.newPage({viewport:{width:1180,height:820}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await prep(p);
   await p.evaluate(()=>document.documentElement.setAttribute('data-theme','sombre')); await p.evaluate(()=>showPage('plans')); await p.waitForTimeout(1800);
   const bg=await p.evaluate(()=>getComputedStyle(document.getElementById('planPixiHost')).backgroundColor); ok(bg==='rgb(255, 255, 255)','thème sombre : la feuille du plan reste blanche ('+bg+')');
   if(SHOT) await p.screenshot({path:path.join(SHOT,'plan-sombre-1180.png')}); ok(errs.length===0,'thème sombre : 0 erreur de page'); await p.close(); }
 /* --- fiche de calcul : bouton Fermer --- */
 for(const [w,h] of [[1180,820],[390,780]]){
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await prep(p);
  await p.evaluate(()=>{ const ts=window.L_typesStructure().find(x=>/Poutres/.test(x.nom)); state.tasks.push(taskBase('T-900','Poutre P12','R+1',{typeStructureId:ts.id,etat:'encours',pct:50})); persist(); window.ficheOuvrir('T-900',{espace:'BE'}); });
  await p.waitForTimeout(1800);
  const fb=await p.evaluate(()=>{ const e=document.querySelector('#overlay.open .modal.fiche-wide > .mb-top .mb-x'); if(!e) return null; const r=e.getBoundingClientRect(); const t=getComputedStyle(e,'::after').content; return {w:r.width,h:r.height,t,vis:r.width>0&&r.right<=innerWidth+1&&r.top>=0,bd:getComputedStyle(e).borderTopWidth,bgc:getComputedStyle(e).backgroundColor}; });
  ok(fb&&fb.vis&&fb.h>=44&&fb.w>=44&&/Fermer/.test(fb.t),'bouton Fermer visible, ≥ 44 px, dans l’en-tête de la fiche de calcul ('+w+') '+JSON.stringify(fb));
  ok(fb&&fb.bd==='0px'&&fb.bgc==='rgba(0, 0, 0, 0)','Fermer sans cadre ni fond ('+w+')');
  await p.evaluate(()=>document.querySelector('#overlay.open .modal.fiche-wide > .mb-top .mb-x').click()); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>!document.querySelector('#overlay.open')),'Fermer referme la fiche ('+w+')');
  await p.evaluate(()=>{ window.ficheOuvrir('T-900',{espace:'BE'}); }); await p.waitForTimeout(1200); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>!document.querySelector('#overlay.open')),'Échap referme toujours la fiche ('+w+')');
  /* fiche d'ouvrage (EG) : moyen visible de sortir */
  await p.evaluate(()=>{ window.__ficheDernier=null; window.ficheOuvrir('TO1',{espace:'EG'}); }); await p.waitForTimeout(1000);
  ok(await p.evaluate(()=>{ const x=document.querySelector('#overlay.open .close-x.mb-x, #tfOv [data-tf=x]'); if(!x) return false; const r=x.getBoundingClientRect(); return r.width>=36&&r.height>=36&&r.top>=0; }),'fiche d’ouvrage : bouton de sortie visible ('+w+')');
  ok(errs.length===0,'fiche de calcul : 0 erreur de page ('+w+') '+errs.slice(0,2).join(' / ')); await p.close();
 }
 await b.close();
 console.log(bad? bad+' ÉCHEC(S) sur '+n : 'OK : '+n+' vérifications'); process.exit(bad?1:0);
})();
