/* Phase 1 · S9 : persist(), estimate(), alerte stockage refusé. Critère : alerte sur stockage plein simulé ; retour de persist() consigné.
   Lancer : node tests/phase1-s9-stockage.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const p=await b.newPage(); await p.route(/^https?:/,r=>r.abort()); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.goto(URL_); await p.waitForTimeout(2000);
 /* 1. persist() refusé + estimate presque plein : retour consigné */
 let r=await p.evaluate(async()=>{ window.__al=[]; window.miniAlert=m=>window.__al.push(String(m)); const S=navigator.storage; S.persisted=async()=>false; S.persist=async()=>false; S.estimate=async()=>({usage:50,quota:100});
  const e=await pgStockage.mesurer(); return {e:e,ls:JSON.parse(localStorage.getItem(pgStockage.CLE)),al:window.__al.slice()}; });
 ok(r.ls&&r.ls.persistRetour==='refuse'&&r.ls.persistant===false&&r.ls.usage===50&&r.ls.quota===100,'persist() refusé consigné avec estimate : '+JSON.stringify(r.ls));
 ok(r.al.length===1&&/stockage durable/.test(r.al[0]),'alerte « stockage durable refusé » : '+r.al.join('|'));
 /* 2. persist() accordé */
 r=await p.evaluate(async()=>{ const S=navigator.storage; S.persisted=async()=>false; S.persist=async()=>true; S.estimate=async()=>({usage:10,quota:100}); await pgStockage.mesurer(); return JSON.parse(localStorage.getItem(pgStockage.CLE)); }); ok(r.persistRetour==='accorde'&&r.persistant===true,'persist() accordé consigné : '+r.persistRetour);
 /* 3. stockage plein simulé : l'écriture locale échoue → indicateur ko + alerte */
 r=await p.evaluate(async()=>{ window.__al.length=0; pgStockage.etat.nbAlertes=0; const o=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){ if(k==='pilotage_state') throw new DOMException('quota','QuotaExceededError'); return o.call(this,k,v); };
  state.tasks=[{id:'T1',quoi:'x',niveau:'RDC'}]; persist(); await new Promise(r=>setTimeout(r,700)); Storage.prototype.setItem=o;
  const st=document.getElementById('syncStatus'); return {kind:st.dataset.kind,txt:st.textContent,al:window.__al.slice(),n:pgStockage.etat.nbAlertes}; });
 ok(r.n>=1&&r.al.some(m=>/plein ou refusé/.test(m)),'stockage plein simulé : alerte affichée ('+r.al.join('|').slice(0,80)+')');
 ok(errs.length===0,'aucune erreur de page '+errs.slice(0,2)); await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
