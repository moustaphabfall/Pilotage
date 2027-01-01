/* Captures de la remarque 6 : élévation de la poutre 2 travées, 390 px. Usage : OUT=dossier node tests/remarque6-captures.js */
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path');
const PORT=9600+Math.floor(Math.random()*300), OUT=process.env.OUT||'/tmp', ROOT=path.join(__dirname,'..');
(async()=>{
 const srv=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:ROOT,stdio:'ignore'}); await new Promise(r=>setTimeout(r,1200));
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:390,height:800},deviceScaleFactor:2,serviceWorkers:'block'}), p=await ctx.newPage();
 await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; });
 await p.route(/supabase|jsdelivr|googleapis|gstatic/,r=>r.fulfill({status:200,contentType:'text/css',body:''})); await p.goto('http://127.0.0.1:'+PORT+'/index.html'); await p.waitForTimeout(1600);
 const cas=[['avant_a30',{a_cm:40,lim:true,legacy:true}],['apres_a40',{a_cm:40}]];
 for(const [nom,o] of [['apres',{}]]){
  const html=await p.evaluate(()=>{ const d=window.DIM_DATA.dimPC({}); d.travees=[{portee_m:5},{portee_m:4.5}]; d.appuis=[0,1,2].map(()=>({raideur_kN_m:null,blocage_rotation:false,a_cm:40})); d.poidsPropre=true; d.h_cm=30; d.b_cm=30; d.limiteH2=true; d.charges=[{type:'G',forme:'repartie',repere:'global',valeur_gauche:8},{type:'Q',forme:'repartie',repere:'global',valeur_gauche:5}]; const r=window.pcComputeTest(d); return window.fplHtmlTest(d,r); });
  const css=await p.evaluate(()=>[...document.querySelectorAll('style')].map(s=>s.textContent).join('\n'));
  const q=await ctx.newPage(); await q.setContent('<html><head><meta name="viewport" content="width=390"><style>'+css+'</style><style>body{background:#fff!important;margin:0;display:block!important}</style></head><body><div style="background:#111;color:#f2a900;font:700 11px sans-serif;padding:4px 8px;text-align:center">ESSAI · DONNÉES FACTICES · remarque 6 · 2027-01-01</div><div style="padding:4px">'+html+'</div></body></html>',{waitUntil:'domcontentloaded'});
  await q.waitForTimeout(500);
  await q.evaluate(()=>{ const el=document.querySelector('.fplDraw'); document.body.innerHTML='<div style="background:#111;color:#f2a900;font:700 11px sans-serif;padding:4px 8px;text-align:center">ESSAI · DONNÉES FACTICES · remarque 6 · 2027-01-01</div><div id="z" style="background:#fff;overflow:hidden;width:390px">'+el.outerHTML+'</div>'; const s=document.querySelector('#z svg'); window.__w=s.getAttribute('width'); });
  await q.screenshot({path:OUT+'/r6-elevation-390.png',timeout:60000,clip:{x:0,y:0,width:390,height:330}});
  await q.evaluate(()=>{ const z=document.querySelector('#z'), s=z.querySelector('svg'); const h=s.getBoundingClientRect().height; z.style.height='300px'; z.style.position='relative'; s.style.transformOrigin='0 0'; s.style.transform='scale(3) translate(-2px,-'+(h*0.28)+'px)'; });
  await q.screenshot({path:OUT+'/r6-zoom-390.png',timeout:60000,clip:{x:0,y:0,width:390,height:330}});
  await q.evaluate(()=>{ const z=document.querySelector('#z'), s=z.querySelector('svg'); s.style.transform='none'; const tx=[...s.querySelectorAll('text')].find(e=>/1er cadre/.test(e.textContent)); const zr=z.getBoundingClientRect(), tr=tx.getBoundingClientRect(); const cx=tr.left-zr.left+tr.width/2, cy=tr.top-zr.top+tr.height/2; s.style.transformOrigin='0 0'; s.style.transform='scale(2.6) translate('+(-(cx-80))+'px,'+(-(cy-40))+'px)'; s.style.transform='translate(195px,170px) scale(2.6) translate('+(-cx)+'px,'+(-cy)+'px)'; });
  await q.screenshot({path:OUT+'/r6-cote-390.png',timeout:60000,clip:{x:0,y:0,width:390,height:330}});
 }
 await b.close(); srv.kill();
})();
