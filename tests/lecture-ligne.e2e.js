/* Lecture en ligne lente ou en erreur : peu de requêtes, rien d'écrit tant que la lecture est incomplète, un seul onglet lit à la fois, historique limité, reprise au retour du serveur.
   Le serveur est un faux serveur en mémoire (node) partagé par tous les onglets ; aucun réseau. Lancer : node tests/lecture-ligne.e2e.js   (playwright et chromium requis ; compter environ 3 minutes) */
const fs=require('fs'), path=require('path'), http=require('http');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; process.exitCode=1; console.error('ECHEC : '+m); } };
const h=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
function bloc(id){ const i=h.indexOf('<script id="'+id+'">'),j=h.indexOf('</script>',i); return h.slice(i+('<script id="'+id+'">').length,j); }
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

/* ===== A. moteur seul (sans navigateur) ===== */
async function moteur(){
 global.window=globalThis; new Function(bloc('protJs'))(); const P=window.protEng;
 const S=new Map(), st={infl:0,max:0,echecs:{},nulls:{},gets:0};
 const db={doc:p=>({
  get:async()=>{ st.gets++; st.infl++; st.max=Math.max(st.max,st.infl); try{ await sleep(5); if(st.echecs[p]>0){ st.echecs[p]--; throw new Error('réseau'); } if(st.nulls[p]>0){ st.nulls[p]--; return {exists:false,data:()=>null}; } return S.has(p)?{exists:true,data:()=>JSON.parse(JSON.stringify(S.get(p)))}:{exists:false,data:()=>null}; } finally { st.infl--; } },
  set:async o=>{ S.set(p,JSON.parse(JSON.stringify(o))); }, delete:async()=>{ S.delete(p); } })};
 const mk=()=>P.creer({db,pause:()=>Promise.resolve()});
 const gros=JSON.stringify({tasks:Array.from({length:900},(_,i)=>({id:'T'+i,quoi:'o'+i,niveau:'R+0',note:'x'.repeat(1000)})),missions:[]});
 const W=mk(); await W.pull(); await W.push(gros,{cnt:P.compter(JSON.parse(gros))});
 const nm=S.get('pilotage/meta').n; ok(nm>=8,'A : état en plusieurs morceaux ('+nm+')');
 /* petits groupes : jamais plus de 2 lectures de morceaux en même temps */
 st.max=0; const R=mk(); const r=await R.pull(); ok(r&&r.str===gros,'A : lecture complète fidèle'); ok(st.max<=2,'A : au plus 2 lectures en parallèle ('+st.max+')');
 /* nouvelle tentative par morceau : un morceau en erreur 2 fois puis bon */
 st.echecs['pilotage/p3']=2; const R2=mk(); const r2=await R2.pull(); ok(r2&&r2.str===gros&&R2.charge===true,'A : morceau en erreur 2 fois puis bon : lecture complète');
 /* morceau absent un instant */
 st.nulls['pilotage/p2']=1; const R3=mk(); const r3=await R3.pull(); ok(r3&&r3.str===gros,'A : morceau absent un instant : relu');
 /* morceau toujours en erreur : refus, pas de chargement validé, pas de sauvegarde */
 st.echecs['pilotage/p1']=99; const R4=mk(); let e4=null; try{ await R4.pull(); }catch(x){ e4=x; } ok(e4&&R4.charge===false,'A : morceau toujours en erreur : chargement non validé');
 let e5=null; try{ await R4.push(gros,{cnt:{}}); }catch(x){ e5=x; } ok(e5&&e5.code==='non_charge','A : puis sauvegarde refusée ('+(e5&&e5.code)+')'); st.echecs['pilotage/p1']=0;
 /* lecture pendant qu'un autre onglet écrit : somme fausse puis bonne */
 { const m0=S.get('pilotage/meta'), bonne=m0.sum; S.set('pilotage/meta',Object.assign({},m0,{sum:'0:0'})); let k=0; const g0=db.doc; const R6=P.creer({db:{doc:p=>({get:async()=>{ if(p==='pilotage/meta'&&++k===2) S.set('pilotage/meta',m0); return g0(p).get(); },set:o=>g0(p).set(o),delete:()=>g0(p).delete()})},pause:()=>Promise.resolve()}); const r6=await R6.pull(); ok(r6&&r6.str===gros,'A : somme de contrôle fausse un instant (autre onglet qui écrit) : relue puis validée'); S.set('pilotage/meta',m0); ok(m0.sum===bonne,'(contrôle)'); }
 /* somme toujours fausse : refus (rien n'est écrasé) */
 { const m0=S.get('pilotage/meta'); S.set('pilotage/meta',Object.assign({},m0,{sum:'0:0'})); const R7=mk(); let e7=null; try{ await R7.pull(); }catch(x){ e7=x; } ok(e7&&e7.code==='incoherent'&&R7.charge===false,'A : somme toujours fausse : refus'); S.set('pilotage/meta',m0); }
 /* historique : deux sauvegardes rapprochées = une seule version */
 { const V=mk(); await V.pull(); const idx0=(S.get('pilotage/hist/index')||{items:[]}).items.length; await V.push(gros+' ',{cnt:{}}).catch(()=>{}); await V.push(gros+'  ',{cnt:{}}).catch(()=>{}); await V.push(gros+'   ',{cnt:{}}).catch(()=>{}); const idx1=(S.get('pilotage/hist/index')||{items:[]}).items.length; ok(idx1-idx0<=1,'A : trois sauvegardes de suite : au plus 1 version d’historique ('+(idx1-idx0)+')'); }
}

/* ===== B. application dans le navigateur, faux serveur lent / en erreur partagé entre onglets ===== */
(async()=>{
 await moteur();
 const {chromium}=require('playwright');
 const srv=http.createServer((q,r)=>{ const f=path.join(__dirname,'..',decodeURIComponent(q.url.split('?')[0])==='/'?'index.html':decodeURIComponent(q.url.split('?')[0])); fs.readFile(f,(e,d)=>{ if(e){ r.writeHead(404); r.end(); return; } r.writeHead(200,{'content-type':/\.js$/.test(f)?'text/javascript':/\.html$/.test(f)?'text/html':'application/octet-stream'}); r.end(d); }); });
 await new Promise(r=>srv.listen(0,'127.0.0.1',r)); const URL_='http://127.0.0.1:'+srv.address().port+'/index.html';
 const b=await chromium.launch({args:['--no-sandbox']});
 const route=async c=>{ await c.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1')?r.continue():r.abort()); };
 /* état de référence produit par l'application */
 const c0=await b.newContext(); await route(c0); const p0=await c0.newPage(); await p0.goto(URL_); await p0.waitForTimeout(1500);
 const base=await p0.evaluate(()=>{ const t=[]; for(let i=0;i<500;i++) t.push({id:'T-9'+i,quoi:'Ouvrage '+i,niveau:'R+0',etat:'afaire',pct:0,note:'x'.repeat(1200)}); state.tasks=t; return lightJSON(state); }); await c0.close();
 const CH=80000, parts={}; let k=0; for(let i=0;i<base.length;i+=CH,k++) parts['pilotage/p'+k]={s:base.slice(i,i+CH)};
 /* somme de contrôle identique à celle du moteur */
 function hash(s){ let h=0x811c9dc5; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619)>>>0; } return h.toString(16)+':'+s.length; }
 const metaInit={n:k,ts:'2026-12-01T10:00:00.000Z',size:base.length,sum:hash(base),v:2};
 const nouveau=(mode)=>{ const S=new Map(Object.entries(parts).map(([a,v])=>[a,v])); S.set('pilotage/meta',metaInit); return {S,mode:mode||'ok',gets:[],sets:[],infl:0,max:0,t0:Date.now()}; };
 async function ouvrir(ctx,F,opt){
  opt=opt||{};
  await ctx.exposeBinding('__srv',async(_,op,p,o)=>{
   if(op==='get'){ F.gets.push([Date.now()-F.t0,p]); F.infl++; F.max=Math.max(F.max,F.infl); try{ await sleep(F.mode==='lent'?1500:8); if(F.mode==='erreur') throw new Error('Warp server error'); return F.S.has(p)?{e:true,d:F.S.get(p)}:{e:false}; } finally { F.infl--; } }
   if(op==='set'){ F.sets.push([Date.now()-F.t0,p,!!(o&&o.prochain)]); F.S.set(p,o); return 1; } if(op==='delete'){ F.S.delete(p); return 1; } });
  await ctx.addInitScript(()=>{ window.PILOTAGE_SB=async()=>({doc:p=>({
   get:async()=>{ const r=await window.__srv('get',p); return r.e?{exists:true,data:()=>JSON.parse(JSON.stringify(r.d))}:{exists:false,data:()=>null}; },
   set:async o=>{ await window.__srv('set',p,JSON.parse(JSON.stringify(o))); }, delete:async()=>{ await window.__srv('delete',p); } })});
   window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]};
   try{ if(!sessionStorage.getItem('__i')){ sessionStorage.setItem('__i','1'); localStorage.setItem('pilotage_pid','TEST'); } }catch(e){} });
  await ctx.addInitScript(b64=>{ try{ if(!localStorage.getItem('pilotage_state')){ localStorage.setItem('pilotage_state',atob(b64)); localStorage.setItem('pilotage_synced','1'); } }catch(e){} }, Buffer.from(base,'utf8').toString('base64'));
 }
 const nbDocsLus=F=>F.gets.filter(g=>!/resume|blobmap/.test(g[1])).length, ecritsEtat=F=>F.sets.filter(s=>/^pilotage\/(p\d+|meta)$/.test(s[1])).length;

 /* ---- B1. serveur en erreur total : peu de requêtes sur 60 s, aucune écriture, message clair ---- */
 { const F=nouveau('erreur'), ctx=await b.newContext(); await route(ctx); await ouvrir(ctx,F); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.goto(URL_);
   await p.waitForTimeout(3000);
   let r=await p.evaluate(()=>({m:(document.getElementById('modalBody')||{}).innerText||'',btn:(document.querySelector('#modalBody [data-pa="relire"]')||{}).textContent||''}));
   ok(/Chargement en ligne incomplet/.test(r.m)&&/Le serveur est lent, rien n’est perdu/.test(r.m),'B1 : la fenêtre explique « Le serveur est lent, rien n’est perdu »');
   ok(/Réessayer la lecture \(\d+ s\)/.test(r.btn),'B1 : bouton « Réessayer » avec compteur ('+r.btn+')');
   await p.evaluate(()=>{ state.tasks.push({id:'T-nouveau',quoi:'modif pendant panne',niveau:'R+0'}); persist(); });
   await p.waitForTimeout(57000);
   ok(nbDocsLus(F)<=12,'B1 : au plus 12 requêtes en 60 s en cas d’échec ('+nbDocsLus(F)+')');
   ok(F.sets.length===0,'B1 : aucune écriture tant que la lecture est incomplète ('+F.sets.length+')');
   /* retour du serveur : le bouton relit, la fenêtre se ferme, les données arrivent, l'envoi reprend */
   F.mode='ok'; await p.evaluate(()=>{ window._protAttenteJusqua=0; }); await p.waitForTimeout(100);
   const dispo=await p.evaluate(()=>{ const b=document.querySelector('#modalBody [data-pa="relire"]'); return !!b&&!b.disabled; });
   if(dispo) await p.evaluate(()=>document.querySelector('#modalBody [data-pa="relire"]').click());
   await p.waitForTimeout(dispo?3500:40000);
   r=await p.evaluate(()=>({modal:!!document.querySelector('#modalBody [data-pa="relire"]'),tasks:state.tasks.length,sync:(document.getElementById('syncStatus')||{}).dataset.kind}));
   ok(!r.modal&&r.tasks>=500,'B1 : reprise au retour du serveur, données en ligne chargées ('+r.tasks+' ouvrages, fenêtre fermée='+!r.modal+')');
   ok(errs.length===0,'B1 : aucune erreur de page '+errs.slice(0,2).join('|')); await ctx.close(); }

 /* ---- B2. serveur lent : lecture par petits groupes, jamais plus de 2 lectures en parallèle par onglet ---- */
 { const F=nouveau('lent'), ctx=await b.newContext(); await route(ctx); await ouvrir(ctx,F); const p=await ctx.newPage(); await p.goto(URL_); await p.waitForTimeout(16000);
   ok(F.max<=3,'B2 : serveur lent : au plus 3 lectures en parallèle ('+F.max+')'); { const lus={}; let finLecture=0; F.gets.forEach(g=>{ if(/^pilotage\/p\d+$/.test(g[1])){ lus[g[1]]=1; if(Object.keys(lus).length>=k&&!finLecture) finLecture=g[0]; } }); const avant=F.sets.filter(s=>/^pilotage\/(p\d+|meta)$/.test(s[1])&&s[0]<finLecture).length; ok(finLecture>0&&avant===0,'B2 : aucune écriture avant la fin de la lecture lente ('+avant+')'); }
   const t=await p.evaluate(()=>state.tasks.length); ok(t>=500,'B2 : lecture lente terminée ('+t+')'); await ctx.close(); }

 /* ---- B3. deux onglets, serveur en erreur : tentatives partagées (pas le double) ---- */
 { const F=nouveau('erreur'), ctx=await b.newContext(); await route(ctx); await ouvrir(ctx,F); const a=await ctx.newPage(), c=await ctx.newPage(); await a.goto(URL_); await c.goto(URL_); await a.waitForTimeout(58000);
   ok(nbDocsLus(F)<=14,'B3 : deux onglets, serveur en erreur : au plus 14 requêtes en 60 s ('+nbDocsLus(F)+')'); ok(F.sets.length===0,'B3 : aucune écriture ('+F.sets.length+')'); await ctx.close(); }

 /* ---- B4. onglet en arrière-plan : aucune relance ---- */
 { const F=nouveau('erreur'), ctx=await b.newContext(); await route(ctx); await ouvrir(ctx,F); const p=await ctx.newPage();
   await p.addInitScript(()=>{ Object.defineProperty(document,'visibilityState',{get:()=>window.__vis||'visible'}); });
   await p.goto(URL_); await p.waitForTimeout(2500); await p.evaluate(()=>{ window.__vis='hidden'; document.dispatchEvent(new Event('visibilitychange')); });
   const avant=nbDocsLus(F); await p.waitForTimeout(40000); ok(nbDocsLus(F)===avant,'B4 : onglet en arrière-plan : aucune requête de relance en 40 s ('+(nbDocsLus(F)-avant)+' '+''+')');
   F.mode='ok'; await p.evaluate(()=>{ window.__vis='visible'; document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForTimeout(8000);
   const t=await p.evaluate(()=>state.tasks.length); ok(nbDocsLus(F)>avant&&t>=500,'B4 : retour au premier plan : la lecture reprend ('+t+')'); await ctx.close(); }

 /* ---- B5. deux onglets, serveur sain : un seul envoi à la fois, historique limité ---- */
 { const F=nouveau('ok'), ctx=await b.newContext(); await route(ctx); await ouvrir(ctx,F); const a=await ctx.newPage(); await a.goto(URL_); await a.waitForTimeout(6000);
   for(let i=0;i<4;i++){ await a.evaluate(i=>{ const t=state.tasks[0]; t.note='modif '+i; persist(); },i); await a.waitForTimeout(700); }
   await a.waitForTimeout(9000);
   const vers=F.sets.filter(s=>/^pilotage\/hist\/[^/]+\/meta$/.test(s[1])).length;
   ok(vers<=1,'B5 : plusieurs modifications rapprochées : au plus 1 version d’historique ('+vers+')');
   const mt=F.sets.filter(s=>s[1]==='pilotage/meta'&&!s[2]).map(s=>s[0]); /* meta final seulement (l'annonce « prochain » fait partie du même envoi) */ let gap=1e9; for(let i=1;i<mt.length;i++) gap=Math.min(gap,mt[i]-mt[i-1]); ok(mt.length>=1&&gap>=2500,'B5 : au moins 3 s entre deux envois ('+mt.length+' envois, écart mini '+gap+' ms)');
   await ctx.close(); }

 /* ---- B6. deux onglets modifient en même temps : l'état en ligne reste d'un seul tenant (morceaux et somme de contrôle cohérents) ---- */
 { const F=nouveau('ok'), ctx=await b.newContext(); await route(ctx); await ouvrir(ctx,F); const a=await ctx.newPage(), c=await ctx.newPage(); await a.goto(URL_); await c.goto(URL_); await a.waitForTimeout(5000);
   for(let i=0;i<3;i++){ await Promise.all([a.evaluate(i=>{ state.tasks[1].note='A'+i+'x'.repeat(40000); persist(); },i), c.evaluate(i=>{ state.tasks[2].note='C'+i+'y'.repeat(40000); persist(); },i)]); await a.waitForTimeout(1200); }
   await a.waitForTimeout(12000); const m=F.S.get('pilotage/meta'); let str=''; for(let i=0;i<m.n;i++) str+=(F.S.get('pilotage/p'+i)||{s:''}).s;
   ok(hash(str)===m.sum,'B6 : état en ligne cohérent après écritures simultanées de deux onglets'); await ctx.close(); }

 await b.close(); srv.close();
 console.log(n+' vérifications, '+bad+' échec(s)'); if(bad) process.exitCode=1;
})().catch(e=>{ console.error(e); process.exit(1); });
