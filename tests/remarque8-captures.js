/* Captures de la remarque 8 : élévation de la poutre 2 travées, 390 px. Usage : OUT=dossier node tests/remarque8-captures.js */
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path');
const PORT=9600+Math.floor(Math.random()*300), OUT=process.env.OUT||'/tmp', ROOT=path.join(__dirname,'..');
(async()=>{
 const srv=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:ROOT,stdio:'ignore'}); await new Promise(r=>setTimeout(r,1200));
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:390,height:800},deviceScaleFactor:2,serviceWorkers:'block'}), p=await ctx.newPage();
 await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; });
 await p.route(/supabase|jsdelivr|googleapis|gstatic/,r=>r.fulfill({status:200,contentType:'text/css',body:''})); await p.goto('http://127.0.0.1:'+PORT+'/index.html'); await p.waitForTimeout(1600);
  for(const [nom,o] of [['apres',{}]]){
  const html=await p.evaluate(()=>{ const d=window.DIM_DATA.dimPC({}); d.travees=[{portee_m:5},{portee_m:4.5},{portee_m:4}]; d.appuis=[0,1,2,3].map(()=>({raideur_kN_m:null,blocage_rotation:false,a_cm:40})); d.poidsPropre=true; d.h_cm=50; d.b_cm=25; d.limiteH2=true; d.charges=[{type:'G',forme:'repartie',repere:'global',valeur_gauche:25},{type:'Q',forme:'repartie',repere:'global',valeur_gauche:15}]; return window.pcResHtmlTest(d); });
  const css=await p.evaluate(()=>[...document.querySelectorAll('style')].map(s=>s.textContent).join('\n'));
  const q=await ctx.newPage(); await q.setContent('<html><head><meta name="viewport" content="width=390"><style>'+css+'</style><style>body{background:#fff!important;margin:0;display:block!important}</style></head><body><div style="background:#111;color:#f2a900;font:700 11px sans-serif;padding:4px 8px;text-align:center">ESSAI · DONNÉES FACTICES · remarque 8 · 2027-01-01</div><div style="padding:4px">'+html+'</div></body></html>',{waitUntil:'domcontentloaded'});
  await q.waitForTimeout(500); await q.screenshot({path:OUT+'/r8-diagrammes-390.png',timeout:60000,fullPage:true,clip:{x:0,y:0,width:390,height:1250}});
  await q.evaluate(()=>{ const d=document.querySelector('details.pcEls[data-els-phase="service"]'); d.open=true; d.scrollIntoView(); });
  const bb=await (await q.$('details.pcEls[data-els-phase="service"]')).boundingBox(); await q.screenshot({path:OUT+'/r8-service-390.png',timeout:60000,fullPage:true,clip:{x:0,y:bb.y-260,width:390,height:420}});
 }
 await b.close(); srv.kill();
})();
