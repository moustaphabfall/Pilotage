/* Test navigateur : espace BE épuré (plus d'Études ni de Dashboard, anciens liens vers le Tableau de bord), EG inchangé,
   Consultation fermée à l'arrivée, Projection dans Budget > Situations (plus dans Consultation).
   Lancer : node tests/be-finance.e2e.js   (playwright + chromium) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const vis=p=>p.evaluate(()=>[...document.querySelectorAll('#tabMenu .tab')].filter(t=>!t.hidden&&getComputedStyle(t).display!=='none').map(t=>t.dataset.page));
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const type of ['bureau_etudes','entreprise_generale']) for(const [w,h] of [[1100,900],[820,1000],[390,800]]){
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const tg=type+' '+w+' px';
  await p.goto(URL_); await p.waitForTimeout(1300);
  await p.evaluate(t=>{ window.PILOTAGE_PROJET={id:'P1',nom:'Projet',role:'admin',type:t,global:true,projets:[{id:'P1',nom:'Projet',type:t}]}; window.PILOTAGE_RESUMES={liste:async()=>[],doc:async()=>null}; },type);
  await p.waitForTimeout(3500);
  const menu=await vis(p);
  if(type==='bureau_etudes'){
   ok(!menu.includes('plans')&&!menu.includes('chantiers')&&!menu.includes('dashboard'),tg+' : Études, Dashboard et Tableau de bord absents du menu '+menu);
   ok(['vueglobale','missions','formation','planif','refac','rapports'].every(k=>menu.includes(k)),tg+' : les autres entrées restent '+menu);
   for(const pg of ['plans','chantiers','travaux']){ await p.evaluate(x=>showPage(x),pg); await p.waitForTimeout(300);
    ok(await p.evaluate(()=>document.querySelector('.page.active').id==='page-vueglobale'),tg+' : ancien lien '+pg+' mène à la Vue globale'); }
  } else {
   ok(menu.includes('plans')&&menu.includes('vueglobale')&&!menu.includes('chantiers')&&!menu.includes('dashboard'),tg+' : le Plan remplace Travaux ; en EG la Vue globale remplace le Tableau de bord '+menu);
   await p.evaluate(()=>showPage('plans')); await p.waitForTimeout(300);
   ok(await p.evaluate(()=>document.body.classList.contains('plan-esp-on')),tg+' : ancien lien Études ouvre l’Espace Plan en EG'); await p.evaluate(()=>planEspaceFermer());
   await p.evaluate(()=>{ state.lotsProjet=[{id:'l1',nom:'Plâtrerie',famille:'',etape:''}]; state.consultations=[{id:'CS1',titre:'Cloisons',lot:'Plâtrerie',statut:'attribuee',creeLe:'2026-11-01'}];
    finAll().push({id:'F1',type:'devis',numero:'D1',titre:'x',societe:'CERENN',montant:12000,date:'2026-11-02',consultationId:'CS1',stDevis:'retenu',lignes:[{id:'L1',libelle:'Cloison',qte:10,pu:100,montant:1000,liens:[]}],docs:window.consEng.docsInit()}); });
   await p.evaluate(()=>{ showPage('refac'); sitPageOpen(); }); await p.waitForTimeout(1900);
   ok(await p.evaluate(()=>{ const r=document.querySelector('#consWrap details.cnR'); return r&&!r.open; }),tg+' : Consultation fermée à l’arrivée (décision du propriétaire)');
   ok(await p.evaluate(()=>!document.querySelector('#consWrap #cnDate,#consWrap #cnProj,#consWrap .cnP')),tg+' : plus de projection dans Consultation');
   ok(await p.evaluate(()=>!document.querySelector('#sitWrap #cnProj,#sitWrap #cnDate')&&!/Projection/.test(document.getElementById('sitWrap').querySelector('summary').textContent)),tg+' : plus de ruban Projection séparé');
   ok(await p.evaluate(()=>{ const s=document.querySelector('#sitWrap #sitRib>summary'); const b=document.querySelector('#sitWrap [data-sa=moteur]'); return s&&/Situations/.test(s.textContent)&&b&&b.getBoundingClientRect().height>=44; }),tg+' : un seul ruban « Situations » avec le gros bouton « Situation »');
   ok(await p.evaluate(()=>{ const r=document.querySelector('#sitWrap .sitTab tbody tr[data-id]'); return !!r&&/CERENN/.test(r.textContent)&&!!document.querySelector('#sitWrap .sitBd'); }),tg+' : tableau des situations : une ligne par devis, état en pastille');
   ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tg+' : pas de défilement horizontal');
  }
  ok(errs.length===0,tg+' : aucune erreur de page '+errs.join('|'));
  await p.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
