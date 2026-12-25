/* Fenêtre « Mission ? » : le client déjà connu du projet est pré-rempli (modifiable), Valider ne le redemande pas.
   Lancer : node tests/client-mission.e2e.js */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js');
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ try{ if(await f()) return true; }catch(e){} await att(250); } return false; }
const SHOTS=process.env.SHOTS||'';
const NORAPPEL=c=>c.addInitScript(()=>{ try{ sessionStorage.setItem('pj_mis_rappel','{"P1":1,"P4":1,"P5":1}'); }catch(_){} });
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});
 for(const w of [390,1180]){
  const base=S.creerBase(); base.projets=[{id:'P1',nom:'TEST',type:'bureau_etudes'},{id:'P4',nom:'XYZ',type:'bureau_etudes'}];
  const ctx=await b.newContext({viewport:{width:w,height:900},serviceWorkers:'block'}); await NORAPPEL(ctx); const A=await S.ouvrirClient(b,base,url,'A',{ctx}); const p=A.page; const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
  ok(await jusque(()=>p.evaluate(()=>!!document.querySelector('#pjBar .pj-pl[data-cliadd="Moustapha Fall"]')),25000),w+' : menu affiché');
  const menu=async()=>{ if(w<900){ await att(800); await p.evaluate(()=>{ const m=document.getElementById('tabMenu'); if(m&&!m.classList.contains('open')) toggleTabMenu(); }); await att(700); } };
  await menu(); await p.click('#pjBar .pj-pl[data-cliadd="Moustapha Fall"]'); await att(300);
  ok(await p.inputValue('#pjPop [data-mcli]')==='Moustapha Fall',w+' : client connu pré-rempli');
  const g=await p.evaluate(()=>{ const r=e=>document.querySelector(e).getBoundingClientRect(); return {f:!!document.querySelector('#pjPop [data-mfermer]'),h:[r('#pjPop [data-mcli]').height,r('#pjPop [data-mok]').height,r('#pjPop [data-mfermer]').height,r('#pjPop .pp-i').height],right:r('#pjPop').right,sw:document.documentElement.scrollWidth}; });
  ok(g.f&&g.h.every(x=>x>=43.5),w+' : Fermer présent, cibles ≥ 44 px '+g.h);
  ok(g.right<=w&&g.sw<=w,w+' : pas de débordement');
  if(SHOTS) await p.screenshot({path:SHOTS+'/client-mission-'+w+'.png'});
  await p.click('#pjPop [data-mfermer]'); ok(!await p.$('#pjPop'),w+' : Fermer ferme la fenêtre');
  await menu(); await p.click('#pjBar .pj-pl[data-cliadd="Moustapha Fall"]'); await att(300);
  await p.click('#pjPop [data-mv="conception"]'); await p.click('#pjPop [data-mv="suivi"]'); await p.click('#pjPop [data-mok]'); await att(1800);
  const mt=await p.evaluate(()=>({t:(document.querySelector('#pjBar .pj-mt[data-mtyp="P1"]')||{}).textContent,u:JSON.stringify((window.__majProfil||[]).slice(-1)[0]),c:[...document.querySelectorAll('#pjBar .pj-cl .pj-nm')].map(x=>x.textContent).join('|')}));
  ok(mt.t===undefined&&/Moustapha Fall/.test(mt.u),w+' : Valider enregistre missions + client sans ressaisie ('+JSON.stringify(mt)+')');
  ok(/Moustapha Fall/.test(mt.c),w+' : groupe du menu inchangé');
  /* client vide dans les données : champ vide */
  await menu(); await p.evaluate(()=>document.querySelectorAll('#pjBar .pj-cl[aria-expanded="false"]').forEach(x=>x.click())); await att(400); await menu(); await p.click('#pjBar .pj-pl[data-cliadd="Client à renseigner"]'); await att(300);
  ok(await p.inputValue('#pjPop [data-mcli]')==='',w+' : client inconnu → champ vide');
  ok(errs.length===0,w+' : aucune erreur de page '+errs.join(' | '));
  await A.ctx.close();
 }
 await b.close(); srv.close(); console.log(n-bad+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
