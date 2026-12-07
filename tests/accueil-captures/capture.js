/* Fabrique les quatre captures de la page d'accueil à partir du projet de démonstration fictif (seed.js).
   Lancer : node tests/accueil-captures/capture.js [dossier de sortie]   (variables : THEME = sombre|blanc|clair, DPR = 2)
   Aucun réseau : toute requête hors fichier local est refusée. L'état est local, aucune base n'est touchée. */
const {chromium}=require('playwright'); const path=require('path'); const {seed}=require('./seed.js');
const OUT=process.argv[2]||path.join(__dirname,'brut'); const TH=process.env.THEME||'clair', DPR=+(process.env.DPR||2);
const URL_='file://'+path.join(__dirname,'..','..','index.html');
const CACHE='#syncStatus,#urFloat,#pgFab,#evBtn,.ev-r,.ev-fab,#evWrap{display:none!important}';
async function neuf(b,h){
  const ctx=await b.newContext({locale:'fr-FR',viewport:{width:1440,height:h||900},deviceScaleFactor:DPR}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*',r=>/^(file|data|blob):/.test(r.request().url())?r.continue():r.abort());
  await p.addInitScript(t=>{ try{ localStorage.setItem('planRender','vec'); localStorage.setItem('pj_mode','"exe"'); localStorage.setItem('pg_pjgraph_labw','500'); if(t) localStorage.setItem('pilotage_theme',t); }catch(e){} },TH==='clair'?'':TH);
  await p.goto(URL_); await p.waitForTimeout(2500); await seed(p); await p.waitForTimeout(600);
  await p.addStyleTag({content:CACHE}); return {p,errs};
}
const att=(p,ms)=>p.waitForTimeout(ms||800);
async function planning(p,f){
  await p.evaluate(()=>showPage('planif')); await att(p,1200);
  await p.evaluate(()=>{ const sel=[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value==='gantt')); sel.value='gantt'; sel.dispatchEvent(new Event('change',{bubbles:true})); });
  await att(p,1500);
  await p.evaluate(()=>{ const m=[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value==='mois')); m.value='mois'; m.dispatchEvent(new Event('change',{bubbles:true})); });
  await att(p,1000);
  await p.evaluate(()=>{ ['gz:ZD1','gz:ZD3','gz:ZD4','gz:ZD5','gz:ZD6','gz:ZD7'].forEach(k=>{ try{ pjGanttToggle(k); }catch(e){} }); const b=[...document.querySelectorAll('button')].find(x=>/Replier le volet latéral/.test(x.title||x.getAttribute('aria-label')||x.textContent)); if(b) b.click(); });
  await att(p,1200);
  await p.getByText('Ajuster au projet').first().click(); await att(p,1500);
  await att(p,600); await p.screenshot({path:path.join(OUT,f)});
}
async function espace(p,f){
  await p.evaluate(()=>showPage('plans')); await att(p,2500);
  await p.click('.pes-top [data-pes=vue]'); await att(p,500); await p.getByText('Vue détaillée').first().click(); await att(p,1500);
  await p.evaluate(()=>{ const v=PlanPixiApp.getView(); v.fit(); const c=v.getCamera(); const W=v.canvas.getBoundingClientRect().width; const k=c.k*0.93; v.setCamera({k:k,x:c.x+(W/2)*(1/c.k-1/k)-62/k,y:c.y}); }); await att(p,1500);
  await p.screenshot({path:path.join(OUT,f)});
}
async function fiche(p,f){
  await p.evaluate(()=>showPage('plans')); await att(p,1500);
  await p.evaluate(()=>{ const t=state.tasks.find(x=>x.quoi==='Voile béton armé – local technique'); window.ficheOuvrir(t.id,{espace:'EG'}); }); await att(p,2500);
  await p.screenshot({path:path.join(OUT,f),clip:{x:16,y:172,width:1408,height:408}});
  /* deuxième partie : la section Devis de la même fiche, assemblée sous la première par optimiser.py */
  const T=await p.evaluate(()=>{ const mb=document.getElementById('modalBody'); const h=[...mb.querySelectorAll('h4')].find(x=>/Devis/.test(x.textContent)); mb.scrollTop+=h.getBoundingClientRect().top-120; return h.getBoundingClientRect().top; }); await att(p,600);
  await p.screenshot({path:path.join(OUT,f.replace('.png','-b.png')),clip:{x:16,y:Math.max(40,T-10),width:1408,height:176}});
}
async function accepter(p){ for(let i=0;i<8;i++){ const l=p.getByText("J'accepte",{exact:true}).first(); if(await l.count()&&await l.isVisible().catch(()=>false)){ await l.click(); await att(p,1200); } else break; } }
async function bureau(p,f,vue){
  await p.evaluate(()=>{ const ts=window.L_typesStructure().find(x=>/Poutres/.test(x.nom)); state.tasks.push(taskBase('T-900','Poutre P12 – plancher R+1','R+1',{lotNom:'Gros œuvre',typeStructureId:ts.id,etat:'encours',pct:50})); persist(); window.ficheOuvrir('T-900',{espace:'BE'}); });
  await att(p,1200);
  await p.evaluate(()=>{ const dp=taskById('T-900').dimPC; const ap=()=>({raideur_kN_m:null,blocage_rotation:false}); Object.assign(dp,{b_cm:25,h_cm:50,classeGlobale:'C25/30',classeAcier:'B500',travees:[{portee_m:5},{portee_m:4}],appuis:[ap(),ap(),ap()],charges:[{type:'G',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:20},{type:'Q',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:10}]}); persist(); closeModal(); });
  await att(p,300); await p.evaluate(()=>{ window.__ficheDernier=null; window.ficheOuvrir('T-900',{espace:'BE'}); }); await att(p,1200);
  await p.getByText('Calculer',{exact:true}).first().click(); await att(p,1500); await accepter(p); await att(p,2500);
  if(vue==='note'){ await p.getByText('Voir la note de calcul',{exact:true}).first().click(); await att(p,3500); }
  else if(vue==='plan'){ await p.getByText('Voir le plan de ferraillage',{exact:true}).first().click(); await att(p,3500); }
  for(const nom of (vue==='plan'?['Chiffres clés','Élévation']:['Chiffres clés','Ferraillage retenu'])){ await p.getByText(nom,{exact:true}).first().click(); await att(p,900); }
  await p.evaluate(()=>{ const h=[...document.querySelectorAll('#modalBody *')].find(e=>e.children.length<3&&(e.textContent||'').trim()==='Chiffres clés'); if(h){ const mb=document.getElementById('modalBody'); h.scrollIntoView({block:'start'}); } }); await att(p,900);
  await p.screenshot({path:path.join(OUT,f),clip:{x:16,y:36,width:1408,height:755}});
}
(async()=>{
  require('fs').mkdirSync(OUT,{recursive:true});
  const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const only=process.env.ONLY||'';
  if(!only||only==='planning'){ const {p,errs}=await neuf(b); await planning(p,'planning.png'); console.log('planning',errs); await p.close(); }
  if(!only||only==='espace'){ const {p,errs}=await neuf(b); await espace(p,'espace.png'); console.log('espace',errs); await p.close(); }
  if(!only||only==='bureau'){ const {p,errs}=await neuf(b); await bureau(p,'bureau.png','plan'); console.log('bureau',errs); await p.close(); }
  if(!only||only==='fiche'){ const {p,errs}=await neuf(b,1100); await fiche(p,'fiche.png'); console.log('fiche',errs); await p.close(); }
  await b.close();
})();
