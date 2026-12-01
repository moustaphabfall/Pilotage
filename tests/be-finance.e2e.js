/* Test navigateur : espace BE épuré (plus d'Études ni de Dashboard, anciens liens vers le Tableau de bord), EG inchangé,
   Consultation ouverte à l'arrivée, Projection dans Finance > Situations (plus dans Consultation).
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
   ok(!menu.includes('plans')&&!menu.includes('chantiers'),tg+' : Études et Dashboard absents du menu '+menu);
   ok(['dashboard','missions','formation','planif','refac','rex'].every(k=>menu.includes(k)),tg+' : les autres entrées restent '+menu);
   for(const pg of ['plans','chantiers','travaux']){ await p.evaluate(x=>showPage(x),pg); await p.waitForTimeout(300);
    ok(await p.evaluate(()=>document.querySelector('.page.active').id==='page-dashboard'),tg+' : ancien lien '+pg+' mène au Tableau de bord'); }
  } else {
   ok(menu.includes('plans')&&menu.includes('chantiers'),tg+' : Études et Dashboard restent en EG '+menu);
   await p.evaluate(()=>showPage('plans')); await p.waitForTimeout(300);
   ok(await p.evaluate(()=>document.querySelector('.page.active').id==='page-plans'),tg+' : page Études atteignable en EG');
   await p.evaluate(()=>{ state.lotsProjet=[{id:'l1',nom:'Plâtrerie',famille:'',etape:''}]; state.consultations=[{id:'CS1',titre:'Cloisons',lot:'Plâtrerie',statut:'attribuee',creeLe:'2026-11-01'}];
    finAll().push({id:'F1',type:'devis',numero:'D1',titre:'x',societe:'CERENN',montant:12000,date:'2026-11-02',consultationId:'CS1',stDevis:'retenu',lignes:[{id:'L1',libelle:'Cloison',qte:10,pu:100,montant:1000,liens:[]}],docs:window.consEng.docsInit()}); });
   await p.evaluate(()=>showPage('refac')); await p.waitForTimeout(1900);
   ok(await p.evaluate(()=>{ const r=document.querySelector('#consWrap details.cnR'); return r&&r.open&&[...document.querySelectorAll('#consWrap details.cnL')].every(d=>d.open); }),tg+' : Consultation ouverte, lots dépliés');
   ok(await p.evaluate(()=>!document.querySelector('#consWrap #cnDate,#consWrap #cnProj,#consWrap .cnP')),tg+' : plus de projection dans Consultation');
   ok(await p.evaluate(()=>{ const d=document.querySelector('#sitWrap details#cnProj'); return d&&/Projection/.test(d.querySelector('summary').textContent)&&!d.open&&!!d.querySelector('#cnDate'); }),tg+' : Projection dans Situations, repliée, avec sa date');
   await p.click('#sitWrap #cnProj>summary',{timeout:4000}); await p.waitForTimeout(300);
   ok(await p.evaluate(()=>{ const d=document.querySelector('#sitWrap #cnProj'); return d.open&&d.querySelector('.pl-rib-body').getBoundingClientRect().height>40&&!!d.querySelector('[data-cn=csv]'); }),tg+' : la flèche de Projection l’ouvre, contenu visible');
   await p.evaluate(()=>{ const i=document.getElementById('cnDate'); i.value='2027-03-31'; i.dispatchEvent(new Event('change',{bubbles:true})); }); await p.waitForTimeout(300);
   ok(await p.evaluate(()=>{ const d=document.querySelector('#sitWrap #cnProj'); return d.open&&document.getElementById('cnDate').value==='2027-03-31'; }),tg+' : la date choisie est gardée, section toujours ouverte');
   ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tg+' : pas de défilement horizontal');
  }
  ok(errs.length===0,tg+' : aucune erreur de page '+errs.join('|'));
  await p.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
