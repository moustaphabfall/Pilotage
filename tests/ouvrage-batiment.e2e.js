/* Test navigateur : création d'un ouvrage (tableau Ouvrages du projet) — le bâtiment n'est jamais deviné, il est à choisir.
   Lancer : node tests/ouvrage-batiment.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const type of ['entreprise_generale','bureau_etudes']){
  const p=await b.newPage({viewport:{width:390,height:844}}); const errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(t=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:t,mrole:'admin',role:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; },type);
  await p.goto(URL_); await p.waitForTimeout(2600);
  await p.evaluate(()=>{ state.batiments=[{id:'B1',nom:'Bâtiment A'},{id:'B2',nom:'Bâtiment B'}]; state.tasks=state.tasks||[]; if(window.pilotageType&&window.pilotageType()==='bureau_etudes'){ state.typesMission=[{id:'TM1',nom:'Études'}]; state.projetsMission=[{id:'PJ1',nom:'Tour A'}]; state.missions=[{id:'M1',client:'Client Un',typeMissionId:'TM1',projet:'Tour A',ouvrages:[]}]; } persist(); });
  const nb0=await p.evaluate(()=>state.tasks.length);
  await p.evaluate(()=>pjAjouterOuvrage()); await p.waitForTimeout(300);
  let v=await p.evaluate(()=>({val:document.getElementById('paoBat').value,opts:[...document.getElementById('paoBat').options].map(o=>o.textContent)}));
  ok(v.val==='','"'+type+'" : aucun bâtiment présélectionné ('+v.val+')');
  ok(!v.opts.some(o=>/Aucun/.test(o)),type+' : plus d\'option « Aucun »');
  await p.evaluate(()=>{ document.getElementById('paoNom').value='Poutre test'; document.getElementById('paoOk').click(); }); await p.waitForTimeout(300);
  let r=await p.evaluate(()=>({n:state.tasks.length,msg:document.body.innerText.includes('Choisissez un bâtiment'),open:!!document.getElementById('paoOk')}));
  ok(r.n===nb0,type+' : sans bâtiment, aucun ouvrage créé');
  ok(r.msg,type+' : message d\'erreur affiché');
  ok(r.open,type+' : le formulaire reste ouvert');
  await p.evaluate(()=>{ const btn=[...document.querySelectorAll('button')].find(x=>/^(OK|Fermer|J’ai compris)$/.test(x.textContent.trim())); if(btn) btn.click(); }); 
  await p.evaluate(()=>{ if(!document.getElementById('paoOk')) pjAjouterOuvrage(); document.getElementById('paoNom').value='Poutre test'; const s=document.getElementById('paoBat'); s.value='B2'; document.getElementById('paoOk').click(); }); await p.waitForTimeout(300);
  r=await p.evaluate(()=>({n:state.tasks.length,bat:(state.tasks[0]||{}).batId,mis:(state.tasks[0]||{}).missionId}));
  ok(r.n===nb0+1&&r.bat==='B2',type+' : avec un bâtiment choisi, l\'ouvrage est créé dans ce bâtiment ('+r.bat+')');
  if(type==='bureau_etudes') ok(r.mis==='M1',type+' : bâtiment ET mission : l\'ouvrage est aussi rattaché à la mission ('+r.mis+')');
  await p.evaluate(()=>pjQuickAddRow('x')); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>!!document.getElementById('paoBat')&&document.getElementById('paoBat').value===''),type+' : l\'ajout rapide ouvre le formulaire, bâtiment à choisir');
  ok(!errs.length,type+' : aucune erreur de page ('+errs[0]+')');
  await p.close();
 }
 await b.close(); console.log((n-bad)+'/'+n+' verts'); process.exit(bad?1:0);
})();
