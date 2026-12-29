/* Test navigateur : le carré Situation du ruban « Devis, situations et factures » ouvre la page Situations (avec le ruban Situations, Tout déplier/replier, Fermer).
   Lancer : node tests/budget-situations.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SIZES=[[360,800],[390,800],[600,900],[820,1000],[1024,800],[1180,820],[844,390]];
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const [w,h] of SIZES){
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const tg=w+'x'+h;
  await p.goto(URL_); await p.waitForTimeout(2000);
  await p.evaluate(()=>{ window.PILOTAGE_PROJET={id:'P1',nom:'Résidence A',role:'admin',type:'entreprise_generale',global:true,projets:[{id:'P1',nom:'Résidence A',type:'entreprise_generale'}]}; window.PILOTAGE_RESUMES={liste:async()=>[],doc:async()=>null}; });
  await p.waitForTimeout(3000);
  await p.evaluate(()=>{ state.niveaux=['RDC']; state.lotsProjet=[{id:'l1',nom:'Plâtrerie',famille:'',etape:''}]; finAll().push({id:'F1',type:'devis',numero:1,titre:'x',societe:'CERENN',montant:12000,date:'2026-11-02',lot:'Plâtrerie'},{id:'F2',type:'situation',numero:1,titre:'s',societe:'CERENN',montant:6000,date:'2026-11-20',lot:'Plâtrerie'}); showPage('refac'); }); await p.waitForTimeout(2000);
  const vis=s=>p.evaluate(s=>{ const e=document.querySelector(s); return !!e&&e.offsetParent!==null&&getComputedStyle(e).display!=='none'; },s);
  ok(!(await vis('#sitPage')),tg+' : page Situations fermée au départ');
  ok(!(await vis('#sitRib')),tg+' : ruban Situations plus au niveau Budget');
  /* ruban Devis ouvert, carré Situation = bouton */
  await p.evaluate(()=>{ finOuvert=true; renderFinDocs(); }); await p.waitForTimeout(300);
  const bt=await p.evaluate(()=>{ const e=document.querySelector('#finDocsWrap .fin-card [data-sitopen]'); if(!e) return null; const r=e.getBoundingClientRect(); return {tag:e.tagName,h:r.height,txt:e.textContent.trim()}; });
  ok(bt&&bt.tag==='BUTTON'&&/Situations/.test(bt.txt),tg+' : carré Situation est un bouton');
  ok(bt&&bt.h>=43.5,tg+' : cible tactile >= 44 px ('+(bt&&bt.h)+')');
  const dateB=await p.evaluate(()=>{ const e=document.querySelector('#finDocsWrap .fin-card-dtb'); const r=e.getBoundingClientRect(); return r.height>=43.5&&r.width>=43.5; });
  ok(dateB,tg+' : bouton date du carré >= 44 px');
  await p.click('#finDocsWrap [data-sitopen]'); await p.waitForTimeout(600);
  ok(await vis('#sitPage'),tg+' : page Situations ouverte');
  ok(!(await vis('#finDocsWrap')),tg+' : ruban Devis masqué dans la page Situations');
  ok(await vis('#sitPage #sitRib'),tg+' : ruban Situations dans la page');
  ok(await p.evaluate(()=>!document.getElementById('sitRib').open),tg+' : ruban replié par défaut');
  ok(await p.evaluate(()=>document.querySelectorAll('#sitPage details[open]').length===0),tg+' : tout replié par défaut');
  const btns=await p.evaluate(()=>[...document.querySelectorAll('#sitPage [data-sitp]')].map(x=>({a:x.dataset.sitp,h:x.getBoundingClientRect().height,t:x.textContent.trim()})));
  ok(btns.length===3&&btns.every(x=>x.h>=43.5),tg+' : 3 boutons >= 44 px '+JSON.stringify(btns.map(x=>x.t)));
  ok(btns.some(x=>x.t==='Fermer')&&btns.some(x=>x.t==='Tout déplier')&&btns.some(x=>x.t==='Tout replier'),tg+' : Fermer, Tout déplier, Tout replier');
  await p.click('#sitPage [data-sitp=open]'); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>{ const L=[...document.querySelectorAll('#sitPage details')]; return L.length>0&&L.every(d=>d.open); }),tg+' : Tout déplier');
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),tg+' : pas de défilement horizontal');
  await p.click('#sitPage [data-sitp=close]'); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>[...document.querySelectorAll('#sitPage details')].every(d=>!d.open)),tg+' : Tout replier');
  await p.click('#sitPage [data-sitp=fermer]'); await p.waitForTimeout(400);
  ok(!(await vis('#sitPage')),tg+' : Fermer ferme la page');
  ok(await vis('#budBar'),tg+' : retour au Budget');
  /* quitter la page budget ferme aussi la page Situations */
  await p.evaluate(()=>sitPageOpen()); await p.evaluate(()=>showPage('rapports')); await p.evaluate(()=>showPage('refac')); await p.waitForTimeout(400);
  ok(!(await vis('#sitPage')),tg+' : page Situations refermée après navigation');
  /* pas d'icône œil dans la page */
  await p.evaluate(()=>sitPageOpen());
  ok(await p.evaluate(()=>!/👁/.test(document.getElementById('sitPage').innerText)),tg+' : aucun œil');
  ok(errs.length===0,tg+' : aucune erreur JS '+errs.join('|'));
  await p.close();
 }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
