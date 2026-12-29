/* Test navigateur : « Annuler » / « Rétablir » (↶ ↷) ne suppriment jamais une mission créée.
   Lancer : node tests/annuler-missions.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const type of ['bureau_etudes','entreprise_generale']){
  const p=await b.newPage({viewport:{width:390,height:844}}); const errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(t=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:t,mrole:'admin',role:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; },type);
  await p.goto(URL_); await p.waitForTimeout(2600);
  /* 1 : une action ordinaire, puis une mission créée, puis Annuler deux fois */
  await p.evaluate(async()=>{ state.tasks=state.tasks||[]; state.tasks.push({id:'T-ann-1',nom:'Ouvrage test',type:'poutre'}); persist(); await new Promise(r=>setTimeout(r,1100));
    state.missions=state.missions||[]; state.missions.push({id:'M-ann-1',client:'Mission test annuler',projet:'P-ann'}); persist(); await new Promise(r=>setTimeout(r,1100));
    state.tasks.push({id:'T-ann-2',nom:'Autre',type:'poutre'}); persist(); await new Promise(r=>setTimeout(r,1100)); });
  for(let i=0;i<3;i++){ await p.evaluate(()=>undoLast()); await p.waitForTimeout(200); }
  let r=await p.evaluate(()=>({m:(state.missions||[]).map(m=>m.id),t:(state.tasks||[]).map(t=>t.id)}));
  ok(r.m.includes('M-ann-1'),type+' : la mission créée survit à Annuler ('+r.m+')');
  ok(!r.t.includes('T-ann-2'),type+' : Annuler fait toujours reculer les ouvrages ('+r.t+')');
  /* 2 : Rétablir ne la supprime pas non plus */
  for(let i=0;i<3;i++){ await p.evaluate(()=>redoLast()); await p.waitForTimeout(200); }
  r=await p.evaluate(()=>({m:(state.missions||[]).map(m=>m.id)}));
  ok(r.m.includes('M-ann-1'),type+' : la mission survit à Rétablir');
  /* 3 : une mission mise à la corbeille reste dans la corbeille après Annuler */
  await p.evaluate(()=>{ state.corbeilleMissions=[{id:'CB-ann',supprimeLe:new Date().toISOString(),mission:{id:'M-ann-2',client:'Corbeille'}}]; state.missions=state.missions.filter(m=>m.id!=='M-ann-2'); persist(); });
  await p.waitForTimeout(1100); await p.evaluate(()=>{ state.tasks.push({id:'T-ann-3'}); persist(); }); await p.waitForTimeout(1100);
  await p.evaluate(()=>undoLast()); await p.waitForTimeout(200);
  r=await p.evaluate(()=>({c:(state.corbeilleMissions||[]).map(e=>e.id),m:(state.missions||[]).map(m=>m.id)}));
  ok(r.c.includes('CB-ann')&&r.m.includes('M-ann-1'),type+' : corbeille et missions intactes après Annuler');
  ok(!errs.length,type+' : aucune erreur de page ('+errs[0]+')');
  await p.close();
 }
 await b.close(); console.log((n-bad)+'/'+n+' verts'); process.exit(bad?1:0);
})();
