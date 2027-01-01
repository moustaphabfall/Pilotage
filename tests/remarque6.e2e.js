/* Test navigateur : remarque 6 — appui réel (40 cm) dans le plan, limites d'acier avant calcul, pas du 1er cadre.
   Lancer : node tests/remarque6.e2e.js   (playwright + chromium ; serveur local python3 -m http.server)
   SHOTS=dossier : écrit des captures 390 px de l'élévation. */
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path'); const fs=require('fs');
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const PORT=9300+Math.floor(Math.random()*300), ROOT=path.join(__dirname,'..');
(async()=>{
 const srv=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:ROOT,stdio:'ignore'}); await new Promise(r=>setTimeout(r,1200));
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:390,height:800},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[];
 p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
 await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; });
 await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
 await p.goto('http://127.0.0.1:'+PORT+'/index.html'); await p.waitForTimeout(1600);
 const run=(extra)=>p.evaluate(ex=>{ const d=window.DIM_DATA.dimPC({});
  d.travees=[{portee_m:5},{portee_m:4.5}]; d.appuis=[0,1,2].map(()=>({raideur_kN_m:null,blocage_rotation:false,a_cm:40}));
  d.poidsPropre=true; d.h_cm=30; d.b_cm=25; d.limiteH2=true; d.charges=[{type:'G',forme:'repartie',repere:'global',valeur_gauche:25},{type:'Q',forme:'repartie',repere:'global',valeur_gauche:15}];
  Object.assign(d,ex||{}); const r=window.pcComputeTest(d); const P=window.ferraillagePoutrePlan(r,d); const ph=[];
  P.travees.forEach(t=>{ (t.litInf||[]).forEach(q=>{ if(q&&q.diam) ph.push(q.diam); }); });
  return {appuisW:P.appuisDessin.map(a=>a.w),parAppui:P.parametres.appui,pas1:P.travees.map(t=>t.cadres&&t.cadres.pas1_mm),leff0:(r.spans||[])[0],phis:ph,warn:(P.avertissements||[]).join('|'),z0:P.travees[0].cadres&&P.travees[0].cadres.zones[0]}; },extra);
 try{
  const A=await run({});
  ok(A.appuisW.every(w=>w===40),'appui dessiné = 40 cm (h = 30 cm) : '+JSON.stringify(A.appuisW));
  ok(A.pas1.every(v=>v===50),'pas du 1er cadre par défaut = 50 mm : '+JSON.stringify(A.pas1));
  const B=await run({cadrePas1_mm:80}); ok(B.pas1.every(v=>v===80),'pas du 1er cadre saisi 80 mm : '+JSON.stringify(B.pas1));
  ok(B.z0&&A.z0&&B.z0.nb<=A.z0.nb,'décaler le 1er cadre ne peut pas ajouter de cadre en première zone');
  const C=await run({phiMinLong_mm:16,phiMaxLong_mm:20}); ok(C.phis.length>0&&C.phis.every(q=>q>=16&&q<=20),'Ø des barres dans [16 ; 20] : '+JSON.stringify(C.phis));
  const D=await run({phiMinLong_mm:10,phiMaxLong_mm:10,litsMax:1,barresParLitMax:2,charges:[{type:'G',forme:'repartie',repere:'global',valeur_gauche:80},{type:'Q',forme:'repartie',repere:'global',valeur_gauche:40}]});
  ok(/limites d'acier saisies/.test(D.warn),'limites trop serrées : avertissement explicite : '+D.warn);
  ok(D.phis.every(q=>q===10),'aucun Ø hors limites même en échec : '+JSON.stringify(D.phis));
  /* BAEL : le code existant (origine main v639) prend la distance entre axes SANS limite min(a ; h) — écart signalé à la coordination, non modifié ici */
  for(const norme of ['ec2']){
   const r1=await run({normeLeff:norme,h_cm:30,travees:[{portee_m:3}],appuis:[0,1].map(()=>({raideur_kN_m:null,blocage_rotation:false,a_cm:40}))});
   const r2=await run({normeLeff:norme,h_cm:30,travees:[{portee_m:3}],appuis:[0,1].map(()=>({raideur_kN_m:null,blocage_rotation:false,a_cm:20}))});
   ok(Math.abs(r1.leff0-3.3)<1e-6,'Leff utilise min(a ; h) ['+norme+'] : a = 40, h = 30 → appui pris à 30 : Leff = 3,30 m (obtenu '+r1.leff0+')');
   ok(Math.abs(r2.leff0-3.2)<1e-6,'Leff utilise min(a ; h) ['+norme+'] : a = 20, h = 30 → appui pris à 20 : Leff = 3,20 m (obtenu '+r2.leff0+')');
  }
  ok(errs.length===0,'aucune erreur JavaScript : '+errs.join(' ; '));
 }catch(e){ ok(false,'exception : '+e.message); }
 await b.close(); srv.kill(); console.log(bad?'ÉCHECS : '+bad+' / '+n:'OK : '+n+' contrôles'); process.exit(bad?1:0);
})();
