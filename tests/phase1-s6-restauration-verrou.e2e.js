/* Phase 1 · S6 : restauration sous verrou, suppression refusée si la copie échoue. Critère : 2 onglets : 0 collision.
   Lancer : node tests/phase1-s6-restauration-verrou.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const prep=async p=>{ await p.route(/^https?:/,r=>r.abort()); await p.goto(URL_); await p.waitForTimeout(2200);
 await p.evaluate(()=>{ window.PILOTAGE_PROJET={id:'P-S6',nom:'S6',role:'admin'}; window.miniAlert=()=>{}; window.miniConfirm=(m,cb)=>cb(); window.protReload=()=>{}; window.paIsAdmin=()=>true;
  window.protArchiverAvant=async()=>true; window.pgCopieAvant=async()=>({ok:true,id:'x',somme:'0'}); window.sbProt=async()=>({charge:true,restaurer:async()=>{ const L=()=>JSON.parse(localStorage.getItem('s6log')||'[]'); const w=(e)=>{ const l=L(); l.push({e:e,t:Date.now(),tab:window.__tab}); localStorage.setItem('s6log',JSON.stringify(l)); }; w('in'); await new Promise(r=>setTimeout(r,500)); w('out'); return {str:JSON.stringify({tasks:[]}),meta:{ts:'t'}}; }}); }); };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const ctx=await b.newContext(); const A=await ctx.newPage(), B=await ctx.newPage();
 await prep(A); await prep(B); await A.evaluate(()=>{ window.__tab='A'; localStorage.removeItem('s6log'); }); await B.evaluate(()=>{ window.__tab='B'; });
 await Promise.all([A.evaluate(()=>window.protRestaurer('v1','hier')),B.evaluate(()=>window.protRestaurer('v1','hier'))]); await A.waitForTimeout(2500);
 const log=await A.evaluate(()=>JSON.parse(localStorage.getItem('s6log')||'[]'));
 ok(log.length===4,'S6 : 2 restaurations exécutées ('+log.length+' événements)');
 let collision=0; for(let i=0;i<log.length;i++){ if(log[i].e==='in'&&log[i+1]&&log[i+1].e!=='out') collision++; }
 ok(log.length===4&&collision===0&&log[0].e==='in'&&log[1].e==='out'&&log[2].e==='in'&&log[3].e==='out','S6 : 2 onglets, 0 collision (entrées/sorties alternées) '+JSON.stringify(log.map(x=>x.tab+x.e)));
 /* suppression refusée si la copie échoue */
 await A.evaluate(()=>{ state.missions=[{id:'M1',client:'Client test'}]; state.tasks=[{id:'T1'}]; window.pgCopieAvant=async()=>({ok:false,err:'stockage plein'}); window.__al=[]; window.miniAlert=m=>window.__al.push(m); protMissionSupprimer('M1'); });
 await A.click('#pmoGo'); await A.waitForTimeout(600);
 let r=await A.evaluate(()=>({m:state.missions.length,c:(state.corbeilleMissions||[]).length,al:window.__al.join('|')})); ok(r.m===1&&r.c===0&&/copie de sécurité/.test(r.al),'S6 : copie échouée → suppression refusée, mission conservée ('+JSON.stringify(r)+')');
 /* copie réussie → suppression faite */
 await A.evaluate(()=>{ window.pgCopieAvant=async()=>({ok:true,id:'y',somme:'1'}); document.getElementById('pmoGo')&&document.getElementById('pmoGo').click(); }); await A.waitForTimeout(600);
 r=await A.evaluate(()=>({m:state.missions.length,c:(state.corbeilleMissions||[]).length})); ok(r.m===0&&r.c===1,'S6 : copie réussie → mission dans la corbeille ('+JSON.stringify(r)+')');
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
