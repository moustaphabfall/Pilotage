/* Test navigateur : en-tête épuré (plus de bouton de workspace ni de retour), menu EG « Dashboard » seul, accès aux workspaces par le menu latéral.
   Lancer : node tests/entete-dashboard.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const [w,h] of [[1100,800],[820,1000],[390,800]]){
  for(const type of ['entreprise_generale','bureau_etudes']){
   const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
   await p.goto(URL_); await p.waitForTimeout(1300);
   await p.evaluate(t=>{ window.PILOTAGE_PROJET={id:'P1',nom:'Résidence A',role:'admin',type:t,global:true,projets:[{id:'P1',nom:'Résidence A',type:t},{id:'P2',nom:'Bureaux B'}]}; window.PILOTAGE_RESUMES={liste:async()=>[],doc:async()=>null}; window.__sw=[]; window.pilotageSwitchProjet=async id=>{ window.__sw.push(id); }; },type);
   await p.waitForTimeout(2500);
   const eg=type==='entreprise_generale', tag=w+' '+(eg?'EG':'BE');
   ok(await p.evaluate(()=>!document.getElementById('chSwitch')&&!document.querySelector('.chxSwitch')),tag+' : plus de bouton de workspace dans l’en-tête');
   ok(await p.evaluate(()=>{ const b=document.getElementById('pjBackBtn'); return !b||getComputedStyle(b).display==='none'; }),tag+' : plus de bouton retour dans l’en-tête');
   ok(await p.evaluate(()=>!!document.getElementById('menuOpen')),tag+' : ☰ gardé');
   ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tag+' : pas de défilement horizontal');
   const menu=await p.evaluate(()=>[...document.querySelectorAll('#tabMenu .tab')].filter(t=>getComputedStyle(t).display!=='none'&&!t.hidden).map(t=>t.textContent.trim()));
   if(eg){
    ok(menu.filter(t=>/Vue globale/.test(t)).length===1&&!menu.some(t=>/Dashboard|Tableau de bord|Tous les chantiers/.test(t)),tag+' : menu EG avec « Vue globale » seule : '+menu.join(' / '));
    ok(await p.evaluate(()=>document.querySelector('.page.active').id==='page-vueglobale'),tag+' : la Vue globale est la page d’accueil');
    await p.evaluate(()=>showPage('dashboard')); await p.waitForTimeout(500);
    ok(await p.evaluate(()=>document.querySelector('.page.active').id==='page-vueglobale'),tag+' : ancien lien tableau de bord redirigé vers la Vue globale');
    /* la page des chantiers reste dans le code : ouverte par le chemin « détail » pour contrôler son en-tête */
    await p.evaluate(()=>{ window.__chDetail=true; showPage('chantiers'); window.__chDetail=false; }); await p.waitForTimeout(500);
    ok(await p.evaluate(()=>/Dashboard/.test(document.querySelector('#chxWrap h2').innerText)&&!document.querySelector('[data-chx="calc_tous"]')),tag+' : titre Dashboard, pas de « Recalculer tous »');
    await p.evaluate(()=>document.querySelector('.chxCard[data-chid="P1"] .chxTitle')&&document.querySelector('.chxCard[data-chid="P1"] .chxTitle').click()); await p.waitForTimeout(500);
    ok(await p.evaluate(()=>document.querySelector('.page.active').id==='page-dashboard'),tag+' : le titre de la carte ouvre la vue détaillée du chantier');
   } else {
    ok(menu.filter(t=>/Vue globale/.test(t)).length===1&&!menu.some(t=>/Dashboard|Tableau de bord/.test(t)),tag+' : espace BE : « Vue globale » seule, plus de Tableau de bord');
   }
   await p.evaluate(()=>{ const m=document.getElementById('tabMenu'); if(!m.classList.contains('open')) toggleTabMenu&&toggleTabMenu({stopPropagation(){},preventDefault(){}}); }); await p.waitForTimeout(500);
   ok(await p.evaluate(()=>!!document.querySelector('#pjBar .pj-it[data-pj="P2"]')),tag+' : liste WORKSPACE accessible dans le menu latéral');
   ok(errs.length===0,tag+' : aucune erreur de page '+errs.join('|'));
   await p.close();
  }
 }
 await b.close(); console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
