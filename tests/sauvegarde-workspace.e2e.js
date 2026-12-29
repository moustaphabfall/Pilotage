/* Copie locale d'un autre workspace ou périmée : jamais envoyée en ligne au démarrage (bug du 17/12 : « Sauvegarde mise en attente », 357 → 70 ouvrages dans le workspace BA).
   Cause : l'appareil n'a qu'UNE copie locale de l'état pour tous les workspaces ; un autre onglet (autre workspace) y laissait ses données avec des saisies « à envoyer »,
   et le rechargement du premier onglet les envoyait dans son propre workspace. Même chose quand la copie locale n'a pas pu être écrite (stockage plein).
   Lancer : node tests/sauvegarde-workspace.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const tasks=(k,p)=>{ const t=[]; for(let i=0;i<k;i++) t.push({id:p+'-'+i,quoi:p+' ouvrage '+i,niveau:'R+0',etat:'afaire',pct:0}); return t; };
const TS='2026-12-01T10:00:00.000Z';
function morceaux(str,ts){ const o={}; o['pilotage/p0']={s:str}; o['pilotage/meta']={n:1,ts,size:str.length}; return o; }
/* un serveur par workspace, gardé dans le stockage de session de l'onglet (survit au rechargement) */
const DOUBLE=(a)=>{
 const K='__srv_'+a.pid; let init=null; try{ init=JSON.parse(sessionStorage.getItem(K)||'null'); }catch(e){}
 const m=new Map(Object.entries(init||a.init)); window.__S={m,ops:[]};
 const sauver=()=>{ try{ sessionStorage.setItem(K,JSON.stringify(Object.fromEntries(m))); }catch(e){} };
 window.PILOTAGE_SB=async()=>({doc:p=>({
  get:async()=>m.has(p)?{exists:true,data:()=>JSON.parse(JSON.stringify(m.get(p)))}:{exists:false,data:()=>null},
  set:async o=>{ window.__S.ops.push(['set',p]); m.set(p,JSON.parse(JSON.stringify(o))); sauver(); },
  delete:async()=>{ window.__S.ops.push(['del',p]); m.delete(p); sauver(); } })});
 window.PILOTAGE_PROJET={id:a.pid,nom:a.pid,type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'BA',nom:'BA'},{id:'TEST',nom:'TEST'}]};
 window.protReload=()=>{};
 if(a.quota){ const s0=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){ if(k==='pilotage_state'&&window.__quota) throw new DOMException('plein','QuotaExceededError'); return s0.call(this,k,v); }; }
};
const lire=p=>p.evaluate(()=>({t:state.tasks.length,ids:state.tasks.slice(0,1).map(t=>t.id),modal:(document.getElementById('modalBody')||{}).innerText||'',
 enLigne:(()=>{ const x=window.__S.m.get('pilotage/p0'); try{ return JSON.parse(x.s).tasks.length; }catch(e){ return -1; } })(),writes:window.__S.ops.filter(o=>o[0]==='set').length}));
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox','--allow-file-access-from-files']});
 const BA=morceaux(JSON.stringify({tasks:tasks(40,'BA'),missions:[]}),TS), TST=morceaux(JSON.stringify({tasks:tasks(6,'TEST'),missions:[]}),TS);
 const ouvrir=async(ctx,a)=>{ const p=await ctx.newPage({viewport:{width:900,height:800}}); p.on('pageerror',e=>console.error('page : '+e.message)); await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort()); await p.addInitScript(DOUBLE,a); await p.goto(URL_); await p.waitForTimeout(3500); return p; };

 /* A. deux onglets, deux workspaces : TEST modifié puis fermé avant l'envoi, BA rechargé */
 { const ctx=await b.newContext();
  const pT=await ouvrir(ctx,{pid:'TEST',init:TST});
  const pB=await ouvrir(ctx,{pid:'BA',init:BA});
  ok((await lire(pB)).t===40,'A : BA affiche ses 40 ouvrages');
  /* saisie dans TEST, onglet fermé tout de suite (l'envoi n'a pas le temps de partir) */
  await pT.evaluate(()=>{ state.tasks.push({id:'TEST-new',quoi:'nouveau',niveau:'R+0',etat:'afaire',pct:0}); persist(); persistFlush(); });
  await pT.close();
  await pB.reload(); await pB.waitForTimeout(4500);
  const r=await lire(pB);
  ok(!/Sauvegarde mise en attente/.test(r.modal),'A : pas de fenêtre « Sauvegarde mise en attente » au rechargement de BA');
  ok(r.t===40&&r.ids[0]==='BA-0','A : BA affiche toujours ses propres données ('+r.t+' ouvrages, '+r.ids[0]+')');
  ok(r.enLigne===40,'A : rien de TEST n’est envoyé dans BA ('+r.enLigne+' ouvrages en ligne)');
  const tag=await pB.evaluate(()=>localStorage.getItem('pilotage_state_pid'));
  ok(tag==='BA','A : la copie locale est étiquetée BA ('+tag+')');
  /* Annuler juste après : ne ramène pas les données de TEST */
  await pB.evaluate(()=>{ try{ undoLast(); }catch(e){} }); await pB.waitForTimeout(800);
  const u=await lire(pB); ok(u.ids[0]==='BA-0'&&u.t===40,'A : Annuler ne ramène pas les ouvrages de TEST ('+u.t+')');
  await ctx.close(); }

 /* B. stockage plein : la copie locale n'a pas pu être écrite, saisies non envoyées, rechargement → la copie périmée n'est pas envoyée */
 { const ctx=await b.newContext();
  const p=await ouvrir(ctx,{pid:'BA',init:BA,quota:true});
  /* état de départ : une vieille copie de BA (5 ouvrages) */
  await p.evaluate(()=>{ localStorage.setItem('pilotage_state',JSON.stringify({tasks:state.tasks.slice(0,5),missions:[]})); });
  await p.evaluate(()=>{ window.__quota=true; state.tasks.push({id:'BA-new',quoi:'nouveau',niveau:'R+0',etat:'afaire',pct:0}); persist(); persistFlush(); });
  const ko=await p.evaluate(()=>localStorage.getItem('pilotage_state_ko'));
  ok(ko==='BA','B : la copie locale est marquée périmée ('+ko+')');
  await p.evaluate(()=>{ sbHold=true; localStorage.setItem('pilotage_dirty','1'); });
  await p.reload(); await p.waitForTimeout(4500);
  const r=await lire(p);
  ok(!/Sauvegarde mise en attente/.test(r.modal),'B : pas de fenêtre « Sauvegarde mise en attente »');
  ok(r.t===40,'B : la version en ligne est affichée ('+r.t+')');
  ok(r.enLigne>=40,'B : la vieille copie n’est pas envoyée ('+r.enLigne+' en ligne)');
  await ctx.close(); }

 /* C. même workspace, saisies non envoyées : elles partent toujours (pas de régression) */
 { const ctx=await b.newContext();
  const p=await ouvrir(ctx,{pid:'BA',init:BA});
  await p.evaluate(()=>{ sbHold=true; state.tasks.push({id:'BA-41',quoi:'nouveau',niveau:'R+0',etat:'afaire',pct:0}); persist(); persistFlush(); });
  await p.reload(); await p.waitForTimeout(4500);
  const r=await lire(p);
  ok(r.t===41&&r.enLigne===41,'C : la saisie en attente de BA est envoyée dans BA ('+r.t+' / '+r.enLigne+')');
  await ctx.close(); }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
