/* Test : Leff utilise min(a ; h) sur chaque appui, en BAEL comme en EC2 (règle du propriétaire). Lancer : node tests/leff-bael-min.e2e.js */
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path');
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const PORT=9200+Math.floor(Math.random()*90);
(async()=>{
 const srv=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:path.join(__dirname,'..'),stdio:'ignore'}); await new Promise(r=>setTimeout(r,1200));
 const b=await chromium.launch(); const p=await (await b.newContext({serviceWorkers:'block'})).newPage();
 await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; });
 await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort()); await p.goto('http://127.0.0.1:'+PORT+'/index.html'); await p.waitForTimeout(1600);
 const leff=(norme,a)=>p.evaluate(([norme,a])=>{ const d=window.DIM_DATA.dimPC({}); d.normeLeff=norme; d.h_cm=30; d.b_cm=25; d.travees=[{portee_m:3}]; d.appuis=[0,1].map(()=>({raideur_kN_m:null,blocage_rotation:false,a_cm:a})); d.poidsPropre=true; d.charges=[{type:'G',forme:'repartie',repere:'global',valeur_gauche:10}]; return window.pcComputeTest(d).spans[0]; },[norme,a]);
 for(const norme of ['bael','ec2']){ const x=await leff(norme,40), y=await leff(norme,20);
  ok(Math.abs(x-3.3)<1e-6,norme+' : a = 40, h = 30 → appui pris à 30 : Leff = 3,30 m (obtenu '+x+')');
  ok(Math.abs(y-3.2)<1e-6,norme+' : a = 20, h = 30 → appui pris à 20 : Leff = 3,20 m (obtenu '+y+')'); }
 await b.close(); srv.kill(); console.log(bad?'ÉCHECS : '+bad+' / '+n:'OK : '+n+' contrôles'); process.exit(bad?1:0);
})();
