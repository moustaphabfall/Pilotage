/* Version en ligne seule : plus de fenêtre « quelle version garder ? », la version en ligne est adoptée ; les saisies non confirmées sont gardées de côté ; serveur configuré en un seul endroit.
   Lancer : node tests/en-ligne-seul.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const src=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8'), cfg=fs.readFileSync(path.join(__dirname,'..','config.js'),'utf8');
/* 1. configuration unique */
ok(!/mejwjoyumcuxvaqfooxq|sb_publishable_/.test(src),'index.html ne contient ni adresse de serveur ni clé : tout est dans config.js');
ok(/url:\s*'https:\/\/[a-z0-9]+\.supabase\.co'/.test(cfg)&&/anonKey:\s*'sb_publishable_/.test(cfg),'config.js garde l’adresse et la clé actuelles');
ok(/const SUPABASE_URL = \(window\.PILOTAGE_CONFIG&&window\.PILOTAGE_CONFIG\.url\)\|\|''/.test(src),'SUPABASE_URL lue depuis config.js seulement');
/* 2. plus de fenêtre de choix */
ok(!/_sbAdopt|_sbKeepLocal|_sbMerge|quelle version garder/.test(src),'fenêtre de choix de version supprimée du code');
ok(!/Garder cet appareil|Utiliser la version en ligne/.test(src),'boutons Garder cet appareil / Utiliser la version en ligne supprimés');
const DOUBLE=(a)=>{
 window.__S={m:new Map(Object.entries(a.init||{})),ops:[]};
 window.PILOTAGE_SB=async()=>({doc:p=>({
  get:async()=>{ const m=window.__S.m; return m.has(p)?{exists:true,data:()=>JSON.parse(JSON.stringify(m.get(p)))}:{exists:false,data:()=>null}; },
  set:async o=>{ window.__S.ops.push(['set',p]); window.__S.m.set(p,JSON.parse(JSON.stringify(o))); },
  delete:async()=>{ window.__S.ops.push(['del',p]); window.__S.m.delete(p); } })});
 window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]};
 try{ localStorage.setItem('pilotage_pid','TEST'); if(a.local){ localStorage.setItem('pilotage_state',a.local); localStorage.setItem('pilotage_synced','1'); } if(a.dirty) localStorage.setItem('pilotage_dirty','1'); localStorage.setItem('pilotage_bak_ring','[{"id":"x","ts":1,"n":1,"s":"{}"}]'); localStorage.setItem('pilotage_bak_local','{"s":"{}"}'); if(a.base) localStorage.setItem('pilotage_base_TEST',a.base); }catch(e){}
 window.protReload=()=>{};
};
function morceaux(str,ts){ const o={}; o['pilotage/p0']={s:str}; o['pilotage/meta']={n:1,ts,size:str.length}; return o; }
const tasks=k=>{ const t=[]; for(let i=0;i<k;i++) t.push({id:'T-'+i,quoi:'Ouvrage '+i,niveau:'R+0',etat:'afaire',pct:0}); return t; };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox','--allow-file-access-from-files']});
 const TS='2026-12-01T10:00:00.000Z';
 const init=morceaux(JSON.stringify({tasks:tasks(20),missions:[]}),TS);
 const cas=async(nom,a,verif)=>{ const p=await b.newPage({viewport:{width:390,height:800}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
  await p.addInitScript(DOUBLE,Object.assign({init},a)); await p.goto(URL_); await p.waitForTimeout(3500);
  const r=await p.evaluate(()=>({t:state.tasks.length,modal:(document.getElementById('modalBody')||{}).innerText||'',open:document.getElementById('overlay')&&document.getElementById('overlay').classList.contains('open'),bak:!!(localStorage.getItem('pilotage_bak_local')||localStorage.getItem('pilotage_bak_ring')),dirty:localStorage.getItem('pilotage_dirty')==='1',writes:window.__S.ops.filter(o=>o[0]==='set').length,fn:typeof window._sbAdopt,sync:(document.getElementById('syncStatus')||{}).textContent||''}));
  ok(!/quelle version/i.test(r.modal),nom+' : aucune fenêtre de choix'); ok(r.fn==='undefined',nom+' : pas de _sbAdopt');
  ok(errs.length===0,nom+' : aucune erreur de page '+errs.slice(0,2).join('|'));
  verif(r); await p.close(); };
 /* A. appareil au contenu différent, rien en attente : la version en ligne est adoptée */
 await cas('A',{local:JSON.stringify({tasks:tasks(3),missions:[]})},r=>{ ok(r.t===20,'A : version en ligne adoptée ('+r.t+' ouvrages)'); });
 /* B. saisies non envoyées + un autre appareil a enregistré : version en ligne affichée, saisies mises de côté et signalées */
 await cas('B',{local:JSON.stringify({tasks:tasks(5),missions:[]}),dirty:1,base:'2026-11-30T09:00:00.000Z'},r=>{ ok(r.t===20,'B : version en ligne affichée ('+r.t+')'); ok(!r.bak,'B : aucune copie de secours écrite ni conservée'); ok(!/copie de secours|🛟/.test(r.modal),'B : aucun message de copie'); });
 /* C. saisies non envoyées, personne d'autre n'a enregistré : elles partent en ligne (file d'envoi) */
 await cas('C',{local:JSON.stringify({tasks:tasks(21),missions:[]}),dirty:1,base:TS},r=>{ ok(r.t===21,'C : saisies en attente conservées ('+r.t+')'); ok(r.writes>0,'C : envoyées en ligne ('+r.writes+' écriture(s))'); });
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
