/* Test : le bouton « Fermer » des fiches de calcul a sa propre bande pleine largeur, opaque, au-dessus du contenu qui défile (390, 600, 844×390, 1180).
   Lancer : node tests/fermer-bande.e2e.js   Variable : SHOTS=dossier (captures avant défilement et après) */
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path'); const fs=require('fs');
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const PORT=9400+Math.floor(Math.random()*90);
(async()=>{
 const srv=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:path.join(__dirname,'..'),stdio:'ignore'}); await new Promise(r=>setTimeout(r,1200));
 const b=await chromium.launch();
 for(const w of [390,600,'844x390',1180]){
  const VP=w==='844x390'?{width:844,height:390}:{width:w,height:w<500?780:820}; const ctx=await b.newContext({viewport:VP,serviceWorkers:'block'}), p=await ctx.newPage(), errs=[];
  p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); }catch(_){ } });
  await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort()); await p.goto('http://127.0.0.1:'+PORT+'/index.html'); await p.waitForTimeout(1600);
  const L='['+w+'] ';
  await p.evaluate(()=>{ state.typesMission=[{id:'TM1',nom:'Élaboration des plans d’exécution – structures en béton armé'}]; state.missions=[{id:'M1',client:'Client Un',typeMissionId:'TM1',projet:'',ouvrages:[]}];
   const ts=L_typesStructure().find(x=>x.nom==='Poutres & éléments horizontaux'); state.tasks=[{id:'B1',quoi:'Poutre B1',niveau:'RDC',etat:'afaire',pct:0,typeStructureId:ts.id,missionId:'M1'}];
   try{ persist(); }catch(_){ } try{ renderAll(); }catch(_){ }
   window.pjOpenLib(); try{ window.beMissionOpen(state.missions[0]); const mid=window.pjDimLock&&window.pjDimLock(); if(mid){ state.tasks.forEach(t=>{ t.metierId=mid.id; }); persist(); renderAll(); } }catch(_){ } });
  await p.waitForTimeout(600);
  await p.evaluate(()=>{ const t=state.tasks[0]; delete t.dimPC; const d=window.DIM_DATA.dimPC(t); d.travees=[{portee_m:4},{portee_m:4}]; d.appuis=[0,1,2].map(()=>({raideur_kN_m:null,blocage_rotation:false,a_cm:30})); d.charges=[{type:'G',forme:'repartie',repere:'global',valeur_gauche:10}]; d.resultats=null; d.statut=null; persist(); });
  const lg=p.locator('#pjDb tr[data-id="B1"] td[data-ted="tache"] .pjd-nm'); const ev=t=>lg.evaluate((e,t)=>{ e.scrollIntoView({block:'center'}); e.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,view:window,detail:t==='dblclick'?2:1})); },t);
  await ev('click'); await p.waitForTimeout(500); await ev('dblclick'); await p.waitForTimeout(1200);
  const info=()=>p.evaluate(()=>{ const bar=document.querySelector('.modal .mb-top'); if(!bar) return null; const r=bar.getBoundingClientRect(), cs=getComputedStyle(bar), m=bar.closest('.modal'); const bg=cs.backgroundColor.match(/[\d.]+/g)||[]; const a=bg.length>3?+bg[3]:1; const x=bar.querySelector('button'); const xr=x?x.getBoundingClientRect():null; return {w:r.width,h:r.height,vw:innerWidth,a,z:cs.zIndex,pos:cs.position,mTop:m?m.scrollTop:0,btn:xr&&{h:xr.height,w:xr.width}}; });
  const i0=await info(); ok(!!i0,L+'barre « Fermer » présente');
  if(i0){ ok(i0.w>=i0.vw-2,L+'la barre « Fermer » occupe toute la largeur (largeur '+i0.w+' / '+i0.vw+')'); ok(i0.a>=0.99,L+'fond de la barre opaque (alpha '+i0.a+')'); ok(i0.h>=44&&i0.btn&&i0.btn.h>=44,L+'bande et bouton ≥ 44 px (bande '+i0.h+')'); ok(i0.pos==='fixed',L+'barre fixe en haut'); }
  if(process.env.SHOTS){ fs.mkdirSync(process.env.SHOTS,{recursive:true}); await p.screenshot({path:path.join(process.env.SHOTS,'fermer-'+w+'-haut.png')}); await p.evaluate(()=>{ const m=document.querySelector('.modal'); m.scrollTop=300; }); await p.waitForTimeout(300); await p.screenshot({path:path.join(process.env.SHOTS,'fermer-'+w+'-defile.png')}); }
  ok(errs.length===0,L+'aucune erreur JavaScript : '+errs.join(' ; ')); await ctx.close();
 }
 await b.close(); srv.kill(); console.log(bad?'ÉCHECS : '+bad+' / '+n:'OK : '+n+' contrôles'); process.exit(bad?1:0);
})();
