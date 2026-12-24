/* Le métier du profil suit l'espace ouvert : BE → « Ingénieur structure », Construction (EG) → « Conducteur de travaux ».
   Lancer : node tests/profil-espace.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ try{ if(await f()) return true; }catch(e){} await att(250); } return false; }
const LARGEURS=[[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,900],[844,390]];
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});
 const base=S.creerBase(); base.projets=[{id:'P1',nom:'Projet BE',type:'bureau_etudes'},{id:'P2',nom:'Chantier EG',type:'entreprise_generale'},{id:'P3',nom:'Nettoyage X',type:'nettoyage'}];
 const ctx=await b.newContext({viewport:{width:1180,height:900},serviceWorkers:'block'});
 const A=await S.ouvrirClient(b,base,url,'A',{ctx}); const p=A.page;

 await p.addInitScript(()=>{ try{ const e=sessionStorage.getItem('tst_esp'); if(e) localStorage.setItem('pg_projet',e); }catch(_){} });
 const lire=()=>p.evaluate(()=>({fab:(document.getElementById('pgFabMet')||{}).textContent||'', pv:(document.getElementById('pvMetier')||{}).textContent||'', ty:window.pilotageType&&window.pilotageType()}));
 const attend=async ty=>jusque(()=>p.evaluate(t=>window.pilotageType&&window.pilotageType()===t&&!!document.getElementById('pgFabBtn'),ty),25000);
 ok(await attend('bureau_etudes'),'espace BE ouvert');
 let r=await lire(); ok(r.fab==='Ingénieur structure','BE : pastille du profil = « Ingénieur structure » (lu : '+r.fab+')');
 await p.click('#pgFabBtn'); await att(500); r=await lire(); ok(/Ingénieur structure/.test(r.pv)&&!/Conducteur/.test(r.pv),'BE : carte profil = Métier : Ingénieur structure ('+r.pv+')');
 await p.evaluate(()=>sessionStorage.setItem('tst_esp','P2')); await p.reload();
 ok(await attend('entreprise_generale'),'espace Construction (EG) ouvert');
 r=await lire(); ok(r.fab==='Conducteur de travaux','EG : pastille = « Conducteur de travaux » (lu : '+r.fab+')');
 await p.click('#pgFabBtn'); await att(500); r=await lire(); ok(/Conducteur de travaux/.test(r.pv)&&!/Ingénieur/.test(r.pv),'EG : carte profil = Métier : Conducteur de travaux ('+r.pv+')');
 await p.reload(); ok(await attend('entreprise_generale'),'rechargement : espace EG conservé');
 r=await lire(); ok(r.fab==='Conducteur de travaux','persistance après rechargement : « Conducteur de travaux »');
 await p.evaluate(()=>sessionStorage.setItem('tst_esp','P1')); await p.reload(); ok(await attend('bureau_etudes'),'retour en BE');
 r=await lire(); ok(r.fab==='Ingénieur structure','retour en BE : « Ingénieur structure »');
 await p.evaluate(()=>sessionStorage.setItem('tst_esp','P3')); await p.reload(); ok(await attend('nettoyage'),'espace Nettoyage ouvert');
 r=await lire(); ok(r.fab==='','Nettoyage : aucun métier d’ingénierie affiché (à définir)');
 ok(await p.evaluate(()=>JSON.stringify(window.PILOTAGE_USER.metiers)==='["Ingénieur structure","Conducteur de travaux"]'),'le profil enregistré n’est pas modifié');
 for(const esp of ['P1','P2']){ await p.evaluate(e=>sessionStorage.setItem('tst_esp',e),esp); for(const [w,h] of LARGEURS){ await p.setViewportSize({width:w,height:h}); await p.reload(); await attend(esp==='P1'?'bureau_etudes':'entreprise_generale');
   const o=await p.evaluate(()=>{ const m=document.getElementById('pgFabMet'); const r=m?m.getBoundingClientRect():null; return {sc:document.documentElement.scrollWidth<=window.innerWidth+1, dans:!r||(r.right<=window.innerWidth&&r.left>=0)}; });
   ok(o.sc&&o.dans,esp+' '+w+'×'+h+' : pas de débordement'); } }
 console.log(n-bad+'/'+n+' ok'); await b.close(); srv.close(); process.exit(bad?1:0);
})();
