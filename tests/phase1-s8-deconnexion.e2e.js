/* Phase 1 · S8 : déconnexion sans perte. Critère : 2 comptes factices, saisie en attente sur le 1er : 0 perte après déconnexion/reconnexion ; 0 donnée du 1er lisible par le 2e ; purge seulement si tout est synchronisé, sans erreur ni conflit.
   Lancer : node tests/phase1-s8-deconnexion.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const MARQ='SAISIE-EN-ATTENTE-COMPTE-1';
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const ctx=await b.newContext(); const p=await ctx.newPage(); await p.route(/^https?:/,r=>r.abort()); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 const boot=async uid=>{ await p.goto(URL_); await p.waitForTimeout(2200); await p.evaluate(u=>{ window.PILOTAGE_USER={id:u,nom:'Compte '+u}; window.PILOTAGE_PROJET={id:'P-S8',nom:'S8',role:'admin'}; window.__al=[]; window.miniAlert=m=>window.__al.push(String(m)); window.miniConfirm=(m,cb)=>{ window.__conf=m; cb(); }; },uid); await p.waitForTimeout(1200); };
 const synchro=()=>p.evaluate(()=>{ try{ sbDirty(false); }catch(e){} localStorage.removeItem('pilotage_dirty'); localStorage.removeItem('pilotage_state_ko'); if(typeof sbHold!=='undefined') sbHold=false; setSyncStatus('ok','Synchronisé'); });
 /* ---- compte 1 : saisie en attente, déconnexion ---- */
 await boot('u1');
 await p.evaluate(m=>{ state.tasks=[{id:'T1',quoi:m,niveau:'RDC'},{id:'T2',quoi:'autre',niveau:'RDC'}]; persist(); persistFlush(); sbDirty(true); setSyncStatus('pending','Enregistrement…'); },MARQ);
 const avant=await p.evaluate(()=>({st:!!localStorage.getItem('pilotage_state'),dirty:sbDirty()})); ok(avant.st&&avant.dirty,'départ : copie locale + saisie en attente');
 const r1=await p.evaluate(()=>pgAvantDeconnexion()); 
 let ls=await p.evaluate(m=>{ const o={}; for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); o[k]=(localStorage.getItem(k)||'').includes(m); } return {cles:o,conf:window.__conf}; },MARQ);
 ok(r1===true,'S8 : déconnexion autorisée après mise à l’abri'); ok(!('pilotage_state' in ls.cles),'S8 : copie partagée retirée (le compte 2 ne la verra pas)'); ok(ls.cles['pilotage_attente_u1']===true,'S8 : saisie en attente conservée sous la clé du compte 1');
 ok(/conservée sur cet appareil pour votre compte/.test(ls.conf||''),'S8 : message « modification(s) non envoyée(s) conservée(s) sur cet appareil pour votre compte » : '+(ls.conf||'').slice(0,160));
 /* ---- compte 2 : ne voit rien du premier ---- */
 await boot('u2'); await synchro();
 const v2=await p.evaluate(m=>({etat:JSON.stringify(state).includes(m),dom:document.documentElement.innerHTML.includes(m),bandeau:!!document.getElementById('pgAttente'),lu:pgDeconnexion.lireAttente('u2')}),MARQ);
 ok(!v2.etat&&!v2.dom,'S8 : 0 donnée du compte 1 lisible par le compte 2 (état et page)'); ok(!v2.bandeau&&v2.lu===null,'S8 : pas de bandeau pour le compte 2');
 /* le compte 2, tout synchronisé, se déconnecte : purge silencieuse */
 await p.evaluate(()=>{ state.tasks=[{id:'X',quoi:'compte2',niveau:'RDC'}]; persist(); persistFlush(); });  await synchro();
 const raison2=await p.evaluate(()=>pgDeconnexion.nonSynchronise()); const r2=await p.evaluate(()=>pgAvantDeconnexion());
 const apres2=await p.evaluate(()=>({st:localStorage.getItem('pilotage_state'),conf:window.__conf})); ok(raison2===null&&r2===true&&apres2.st===null,'S8 : tout synchronisé → purge de la copie locale ('+raison2+')');
 ok(await p.evaluate(()=>localStorage.getItem('pilotage_attente_u1')!==null),'S8 : la purge du compte 2 ne touche pas aux données en attente du compte 1');
 /* ---- compte 1 se reconnecte : 0 perte ---- */
 await boot('u1'); await p.waitForTimeout(2500);
 const b1=await p.evaluate(()=>{ const d=document.getElementById('pgAttente'); return d?d.textContent:''; }); ok(/modifications? non envoyée/.test(b1)&&/retrouvée/.test(b1),'S8 : bandeau « modifications non envoyées retrouvées » : '+b1.slice(0,90));
 await p.click('#pgAtEnv'); await p.waitForTimeout(900);
 const f=await p.evaluate(m=>({marq:JSON.stringify(state).includes(m),att:localStorage.getItem('pilotage_attente_u1')}),MARQ); ok(f.marq,'S8 : saisie du compte 1 retrouvée (0 perte)'); ok(f.att===null,'S8 : copie en attente retirée après rétablissement');
 /* ---- stockage plein pendant la mise à l'abri : rien n'est perdu, déconnexion refusée ---- */
 await boot('u1'); await p.evaluate(m=>{ state.tasks=[{id:'T1',quoi:m,niveau:'RDC'}]; persist(); persistFlush(); sbDirty(true); },MARQ);
 const plein=await p.evaluate(async()=>{ const o=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){ if(String(k).startsWith('pilotage_attente_')) throw new DOMException('quota','QuotaExceededError'); return o.call(this,k,v); }; const r=await pgAvantDeconnexion(); Storage.prototype.setItem=o; return {r:r,st:!!localStorage.getItem('pilotage_state'),al:window.__al.join('|')}; });
 ok(plein.r===false&&plein.st,'S8 : stockage plein pendant la mise à l’abri → déconnexion annulée, copie locale intacte ('+plein.al.slice(0,100)+')');
 /* ---- état de synchronisation illisible / erreur / conflit : on conserve ---- */
 for(const [nom,prep] of [['erreur','localStorage.setItem("pilotage_state_ko","P-S8")'],['conflit (pause)','sbHold=true'],['statut ko','setSyncStatus("ko","Hors connexion")']]){
  await p.evaluate(()=>{ localStorage.removeItem('pilotage_attente_u1'); sbDirty(false); localStorage.removeItem('pilotage_dirty'); localStorage.removeItem('pilotage_state_ko'); if(typeof sbHold!=='undefined') sbHold=false; setSyncStatus('ok','Synchronisé'); persist(); persistFlush(); });
  await p.evaluate(prep); const rz=await p.evaluate(()=>pgDeconnexion.nonSynchronise()); ok(rz!==null,'S8 : '+nom+' → considéré non synchronisé ('+rz+')');
 }
 /* interrupteur de retour arrière */
 await p.evaluate(()=>{ window.PG_S8_OFF=true; localStorage.removeItem('pilotage_attente_u1'); }); const off=await p.evaluate(async()=>({r:await pgAvantDeconnexion(),att:localStorage.getItem('pilotage_attente_u1'),st:!!localStorage.getItem('pilotage_state')})); ok(off.r===true&&off.att===null&&off.st,'S8 : interrupteur PG_S8_OFF = ancien comportement');
 ok(errs.length===0,'aucune erreur de page '+errs.slice(0,2)); await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
