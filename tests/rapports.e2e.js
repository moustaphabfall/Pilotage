/* Test navigateur : onglet « Rapports » (ex-Retours d'expérience) : présent, liste des rapports déposés, recherche, ouverture ;
   plus d'onglet REX ; données state.rex / state.ordoPrincipes intactes.   Lancer : node tests/rapports.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const vis=p=>p.evaluate(()=>[...document.querySelectorAll('#tabMenu .tab')].filter(t=>!t.hidden&&getComputedStyle(t).display!=='none').map(t=>t.dataset.page));
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const type of ['bureau_etudes','entreprise_generale']) for(const [w,h] of [[1100,900],[390,800]]){
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const tg=type+' '+w+' px';
  await p.goto(URL_); await p.waitForTimeout(1300);
  await p.evaluate(t=>{ window.PILOTAGE_PROJET={id:'P1',nom:'Projet',role:'admin',type:t,global:true,projets:[{id:'P1',nom:'Projet',type:t}]}; window.PILOTAGE_RESUMES={liste:async()=>[],doc:async()=>null}; },type);
  await p.waitForTimeout(3500);
  const menu=await vis(p);
  ok(menu.includes('rapports')&&!menu.includes('rex'),tg+' : onglet Rapports présent, plus d’onglet REX '+menu);
  ok(await p.evaluate(()=>!document.querySelector('.tab[data-page="rex"]')&&/Rapports/.test(document.querySelector('.tab[data-page="rapports"]').textContent)&&!/Retours/.test(document.getElementById('tabMenu').textContent)),tg+' : libellé Rapports');
  await p.evaluate(()=>{ state.rex=[{id:'REX-001',titre:'Garder',lecon:'x',actions:[]}]; state.ordoPrincipes=[{id:'ORD-1',txt:'p'}]; state.documents=state.documents||[];
   state.documents.push({id:'D1',nom:'Rapport de sol G2',docType:'Rapport de sol (G1, G2)',indice:'B',date:'2026-11-02',emetteur:'GEOTEC',fichier:'sol.pdf'},{id:'D2',nom:'Plan de masse',docType:'Plan de masse',indice:'A'},{id:'D3',nom:'Note hydro',docType:'Autre',date:'2026-10-01'}); state.documents.push({id:'D4',nom:'Rapport visite',docType:'Autre',date:'2026-10-01'}); });
  await p.evaluate(()=>showPage('rapports')); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>document.querySelector('.page.active').id==='page-rapports'),tg+' : page Rapports ouverte');
  ok(await p.evaluate(()=>document.querySelectorAll('#rapWrap .rap-card').length===2),tg+' : 2 rapports listés (les plans sont exclus)');
  ok(await p.evaluate(()=>!document.querySelector('#rapWrap dl')),tg+' : tout replié par défaut');
  await p.evaluate(()=>{ const i=document.getElementById('rapQ'); i.value='sol'; i.dispatchEvent(new Event('input')); }); await p.waitForTimeout(600);
  ok(await p.evaluate(()=>document.querySelectorAll('#rapWrap .rap-card').length===1&&/Rapport de sol/.test(document.getElementById('rapWrap').textContent)),tg+' : recherche');
  await p.evaluate(()=>{ rapToutSet(true); }); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>{ const t=document.getElementById('rapWrap').textContent; return /GEOTEC/.test(t)&&/PDF/.test(t)&&/Ouvrir le document/.test(t); }),tg+' : détails (émetteur, format) après Tout déplier');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#rapWrap button')].every(x=>x.getBoundingClientRect().height>=43)),tg+' : cibles ≥ 44 px');
  await p.evaluate(()=>{ window._opened=null; window.pjOpenDocContenu=id=>{ window._opened=id; }; document.querySelector('#rapWrap .mat-act .primary').click(); });
  ok(await p.evaluate(()=>window._opened==='D1'),tg+' : ouverture du document existante');
  await p.evaluate(()=>rapToutSet(false)); ok(await p.evaluate(()=>!document.querySelector('#rapWrap dl')),tg+' : Tout replier');
  ok(await p.evaluate(()=>{ gsSearch&&0; const i=document.getElementById('gsIn'); i.value='sol'; gsSearch(); return /Rapports/.test(document.getElementById('gsRes').textContent)&&!/Retours/.test(document.getElementById('gsRes').textContent); }),tg+' : recherche globale renvoie vers Rapports');
  ok(await p.evaluate(()=>state.rex.length===1&&state.rex[0].id==='REX-001'&&state.ordoPrincipes.length===1),tg+' : données REX et principes intactes');
  await p.evaluate(()=>showPage('rex')); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>document.querySelector('.page.active').id==='page-rapports'),tg+' : ancien lien rex mène à Rapports');
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tg+' : pas de défilement horizontal');
  ok(errs.length===0,tg+' : aucune erreur de page '+errs.join('|'));
  await p.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
