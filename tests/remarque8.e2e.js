/* Test navigateur : remarque 8 — ELS après le ferraillage ; diagrammes alignés sur les travées (M, V, déformée, aciers posés).
   Lancer : node tests/remarque8.e2e.js */
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path');
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const PORT=9900+Math.floor(Math.random()*90), ROOT=path.join(__dirname,'..');
(async()=>{
 const srv=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:ROOT,stdio:'ignore'}); await new Promise(r=>setTimeout(r,1200));
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:390,height:800},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[];
 p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
 await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; });
 await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort()); await p.goto('http://127.0.0.1:'+PORT+'/index.html'); await p.waitForTimeout(1600);
 try{
  const R=await p.evaluate(()=>{ const d=window.DIM_DATA.dimPC({}); d.travees=[{portee_m:5},{portee_m:4.5},{portee_m:4}]; d.appuis=[0,1,2,3].map(()=>({raideur_kN_m:null,blocage_rotation:false,a_cm:40}));
   d.poidsPropre=true; d.h_cm=50; d.b_cm=25; d.charges=[{type:'G',forme:'repartie',repere:'global',valeur_gauche:25},{type:'Q',forme:'repartie',repere:'global',valeur_gauche:15}];
   const h=window.pcResHtmlTest(d); const box=document.createElement('div'); box.innerHTML=h;
   const charts=[...box.querySelectorAll('svg.pcChart')];
   const srv=[...box.querySelectorAll('details.pcEls')];
   return {nCharts:charts.length, titres:charts.map(c=>(c.querySelector('text[font-size="11"]')||{}).textContent), marks:charts.map(c=>c.querySelectorAll('text[font-size="9"]').length), phases:srv.map(x=>x.dataset.elsPhase||'aucune'), sum:srv.map(x=>(x.querySelector('summary')||{}).textContent), elsInSrv:srv.filter(x=>x.dataset.elsPhase==='service').map(x=>x.innerHTML.includes('data-els="kcFiss"')||x.innerHTML.includes('kcFiss')), htmlIdx:{fer:h.indexOf('Ferraillage'),srv:h.indexOf('data-els-phase="service"')}}; });
  ok(R.nCharts>=4,'4 diagrammes (M, V, déformée, aciers) : '+JSON.stringify(R.titres));
  ok(R.titres.some(t=>/Aciers posés/.test(t||'')),'diagramme des aciers posés présent');
  ok(R.marks.every(m=>m===3),'repères T1 T2 T3 sur chaque diagramme : '+JSON.stringify(R.marks));
  ok(R.phases.includes('service'),'bloc « Vérifications en service » présent après le ferraillage : '+JSON.stringify(R.phases));
  ok(R.htmlIdx.srv>R.htmlIdx.fer&&R.htmlIdx.fer>=0,'bloc ELS placé après le ferraillage');
  const E=await p.evaluate(()=>{ const d=window.DIM_DATA.dimPC({}); return {am:window.elsBlockTest(d,'amont'),sv:window.elsBlockTest(d,'service')}; });
  ok(/Fatigue du béton : non vérifiée/.test(E.sv),'mention « Fatigue du béton : non vérifiée » dans le bloc en service'); ok(/ELS et fissuration/.test(E.sv)&&!/Aciers autorisés|Effort tranchant/.test(E.sv),'bloc en service : seulement « ELS et fissuration »');
  ok(!/ELS et fissuration/.test(E.am)&&/Aciers autorisés/.test(E.am)&&/Effort tranchant/.test(E.am),'saisie amont : plus d\'ELS, aciers autorisés et tranchant conservés');
  ok(/<summary>Paramètres avancés<\/summary>/.test(E.am),'titre amont : « Paramètres avancés » (sans ELS)');
  ok(errs.length===0,'aucune erreur JavaScript : '+errs.join(' ; '));
 }catch(e){ ok(false,'exception : '+e.message); }
 await b.close(); srv.kill(); console.log(bad?'ÉCHECS : '+bad+' / '+n:'OK : '+n+' contrôles'); process.exit(bad?1:0);
})();
