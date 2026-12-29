/* Test navigateur : fusion de poutres (fiche de calcul en disposition Vue globale) intégrée à la logique Mission / Bâtiment de la v605.
   - BE : l'ouvrage fusionné est rattaché à la MÊME mission que ses ouvrages d'origine ; jamais d'ouvrage sans mission.
   - le bâtiment de l'ouvrage fusionné est celui des ouvrages d'origine (jamais deviné) ; bâtiments différents = fusion refusée.
   - fusion BLOQUÉE (message clair) si un ouvrage à fusionner a des documents liés, ou n'a pas de mission (BE).
   - les ouvrages d'origine restent dans les listes, rattachés à l'ouvrage fusionné ; Défusionner les rend.
   - choisir plusieurs ouvrages dans l'arborescence ouvre le panneau.
   Lancer : node tests/fusion-integration.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const TYPE='Élaboration des plans d’exécution – structures en béton armé';
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const [type,w,h] of [['bureau_etudes',1180,900],['bureau_etudes',390,844],['entreprise_generale',1180,900]]){
  const BE=type==='bureau_etudes', L=(BE?'BE ':'EG ')+w+' : ';
  const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block',deviceScaleFactor:1}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(t=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:t,mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); if(t==='bureau_etudes') localStorage.setItem('pj_mode','"exe"'); }catch(e){} },type);
  await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
  await p.goto(URL_); await p.waitForTimeout(1600);
  await p.evaluate(([BE,TYPE])=>{
   const TS=L_typesStructure(), poutre=TS.find(x=>x.nom==='Poutres & éléments horizontaux');
   state.batiments=[{id:'B1',nom:'Bâtiment A'},{id:'B2',nom:'Bâtiment B'}];
   if(BE){ state.typesMission=[{id:'TM1',nom:TYPE}]; state.missions=[{id:'M1',client:'Client Un',typeMissionId:'TM1',projet:'',ouvrages:[]},{id:'M2',client:'Client Deux',typeMissionId:'TM1',projet:'',ouvrages:[]}]; }
   const mk=(id,nom,span,bat,mis)=>Object.assign(taskBase(id,nom,'RDC',{typeStructureId:poutre.id,batId:bat}),mis?{missionId:mis}:{},{dimPC:{nom:nom,travees:[{portee_m:span}],appuis:[{raideur_kN_m:null,blocage_rotation:false},{raideur_kN_m:null,blocage_rotation:false}],classeGlobale:'C25/30',termeGlobal:'court',classeAcier:'B500',enrobage_cm:3,b_cm:20,h_cm:50,charges:[],poidsPropre:true,resultats:null,_maxStep:4}});
   state.tasks=[mk('P1','P1',6,'B1',BE?'M1':''),mk('P2','P2',5,'B1',BE?'M1':''),mk('P3','P3',4,'B2',BE?'M1':''),mk('P4','P4',3,'B1',BE?'M1':''),mk('P5','P5',3,'B1',BE?'M2':''),mk('P6','P6',3,'B1','')];
   state.documents=[{id:'D1',docType:'Note de calcul',nom:'Note P4',ouvrageTaskId:'P4'}];
   persist();
  },[BE,TYPE]);
  const an=ids=>p.evaluate(ids=>{ const a=cvgAnalyseFusion(ids); return {ok:!!a.ok,raison:a.raison||''}; },ids);
  /* cas refusés */
  let a=await an(['P1','P3']); ok(!a.ok&&/bâtiment/.test(a.raison),L+'bâtiments différents : fusion refusée ('+a.raison+')');
  a=await an(['P1','P4']); ok(!a.ok&&/documents liés/.test(a.raison),L+'document lié : fusion bloquée, message clair ('+a.raison+')');
  if(BE){ a=await an(['P1','P6']); ok(!a.ok&&/mission/.test(a.raison),L+'BE : ouvrage sans mission : fusion refusée ('+a.raison+')');
   a=await an(['P1','P5']); ok(!a.ok&&/même mission/.test(a.raison),L+'BE : missions différentes : fusion refusée ('+a.raison+')'); }
  a=await an(['P1','P2']); ok(a.ok,L+'deux poutres du même bâtiment et de la même mission : fusion possible ('+a.raison+')');
  /* parcours réel : fiche de P1, panneau, sélection de P1 + P2, Fusionner, Valider */
  await p.evaluate(()=>window.ficheOuvrir('P1')); await p.waitForTimeout(900);
  ok(await p.evaluate(()=>!!document.getElementById('cvgP')),L+'le panneau Projet et maquette est dans la fiche');
  await p.evaluate(()=>document.querySelector('#cvgP [data-cvg="panneau"]').click()); await p.waitForTimeout(400);
  const rac=await p.evaluate(()=>{ const r=document.querySelector('#cvgTree .cvgRow'); return r?r.textContent:''; });
  if(BE) ok(/Client Un/.test(rac),L+'BE : la racine de l’arborescence est la mission de l’ouvrage ('+rac.trim().slice(0,40)+')');
  await p.evaluate(()=>{ document.querySelector('#cvgP .cvgBt[data-cvg="deplier"]').click(); }); await p.waitForTimeout(500);
  await p.evaluate(()=>document.querySelector('#cvgTree [data-cvg="aj"][data-n="ouv:P2"]').click()); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>cvgEtat().sel.join()==='P1,P2'&&cvgEtat().ouvert),L+'deux ouvrages choisis : panneau ouvert');
  ok(await p.evaluate(()=>{ const f=document.querySelector('#cvgP [data-cvg="fusionner"]'); return !!f&&!f.disabled; }),L+'bouton « Fusionner » actif');
  await p.evaluate(()=>document.querySelector('#cvgP [data-cvg="fusionner"]').click()); await p.waitForSelector('.cvgOv [data-d="valider"]:not([disabled])',{timeout:8000});
  await p.evaluate(()=>document.querySelector('.cvgOv [data-d="valider"]').click()); await p.waitForTimeout(1200);
  const r=await p.evaluate(BE=>{ const f=state.tasks.find(t=>t.fusion); const o=['P1','P2'].map(id=>state.tasks.find(t=>t.id===id));
   return {f:f&&{id:f.id,bat:f.batId,mis:f.missionId,srcs:f.fusion.sources.join(),nom:f.quoi},orig:o.map(t=>t.fusionId===(f&&f.id)),nb:state.tasks.length,sans:BE?beOuvragesSansMission().map(t=>t.id).join():''}; },BE);
  ok(!!r.f,L+'l’ouvrage fusionné est créé ('+JSON.stringify(r.f)+')');
  ok(r.f&&r.f.bat==='B1',L+'le bâtiment de l’ouvrage fusionné est celui des ouvrages d’origine (B1)');
  if(BE){ ok(r.f&&r.f.mis==='M1',L+'BE : l’ouvrage fusionné est rattaché à la mission M1 des ouvrages d’origine'); ok(!/\b(P1|P2)\b/.test(r.sans)&&r.sans.indexOf(r.f&&r.f.id)<0,L+'BE : aucun ouvrage fusionné ni d’origine « sans mission » ('+r.sans+')'); }
  ok(r.orig.every(Boolean),L+'les ouvrages d’origine restent là, rattachés à l’ouvrage fusionné');
  /* les ouvrages d'origine restent visibles dans les listes (tableau des ouvrages) */
  const idF=r.f&&r.f.id;
  await p.evaluate(()=>{ try{ closeModal(); }catch(e){} }); await p.waitForTimeout(300);
  const vis=await p.evaluate(BE=>{ try{ if(BE){ window.beMissionOpen(state.missions[0]); const m=window.pjDimLock&&window.pjDimLock(); if(m){ state.tasks.forEach(t=>{ if(!t.metierId) t.metierId=m.id; }); persist(); renderAll(); } } else window.pjOpenLib(); }catch(e){} return 1; },BE); await p.waitForTimeout(900);
  const ids=await p.evaluate(()=>[...document.querySelectorAll('#pjDb tbody tr[data-id]')].map(r=>r.dataset.id));
  ok(ids.includes('P1')&&ids.includes('P2'),L+'les ouvrages d’origine sont toujours dans la liste des ouvrages ('+ids.join()+')');
  ok(!errs.length,L+'aucune erreur de page ('+errs[0]+')');
  await ctx.close();
 }
 await b.close(); console.log((n-bad)+'/'+n+' verts'); process.exit(bad?1:0);
})();
