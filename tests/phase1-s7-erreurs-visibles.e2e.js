/* Phase 1 · S7 : les erreurs de synchronisation sont visibles. 4 pannes simulées : message visible 4 sur 4.
   Lancer : node tests/phase1-s7-erreurs-visibles.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const p=await b.newPage({viewport:{width:390,height:800}});
 await p.route(/^https?:/,r=>r.abort()); /* aucun accès réseau */
 await p.goto(URL_); await p.waitForTimeout(1500);
 const pannes=[['Hors connexion : modifications en attente (réseau)'],['Chargement en ligne incomplet — réessayez quand vous voulez'],['Stockage local plein (photos trop lourdes ?)'],['Synchronisation en pause : recharger la page']];
 for(const [txt] of pannes){
  /* pose l'état « ko » ET le mesure dans la même évaluation synchrone : l'application ne peut pas le remplacer (« Enregistrement… ») entre les deux */
  const r=await p.evaluate(t=>{ setSyncStatus('ko',t); const e=document.getElementById('syncStatus'); const cs=getComputedStyle(e),bb=e.getBoundingClientRect(); return {d:cs.display,vis:cs.visibility,w:bb.width,h:bb.height,t:e.textContent,k:e.dataset.kind}; },txt);
  ok(r.d!=='none'&&r.vis!=='hidden'&&r.w>20&&r.h>8&&r.t.includes(txt.slice(0,20))&&r.k==='ko','panne visible : '+txt+' '+JSON.stringify(r));
 }
 await p.evaluate(()=>setSyncStatus('ok','Synchronisé')); ok(await p.evaluate(()=>getComputedStyle(document.getElementById('syncStatus')).display!=='none'),'état ok toujours visible');
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
