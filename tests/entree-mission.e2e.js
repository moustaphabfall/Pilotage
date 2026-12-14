/* Test navigateur : cadre « Entrée » de la Vue globale. BE : le titre est la MISSION choisie, les rubriques ne montrent que les documents de cette mission (choix mémorisé). EG : inchangé (bâtiment / projet).
   Lancer : node tests/entree-mission.e2e.js   (playwright + chromium) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SEED=()=>{
 const S=state;
 S.batiments=[{id:'B1',nom:'Bâtiment A'}]; S.niveaux=['RDC','R+1','R+2']; S.nivBat={'RDC':'B1','R+1':'B1','R+2':'B1'};
 S.missions=[{id:'M1',client:'Client Un',projet:'Projet Alpha',dateDebut:'2026-03-01'},{id:'M2',client:'Client Deux',projet:'Projet Beta',dateDebut:'2026-04-01'}];
 S.projetsMission=[{id:'PJ1',nom:'Projet Alpha'},{id:'PJ2',nom:'Projet Beta'}];
 S.tasks=[{id:'T1',quoi:'Poutre A',niveau:'RDC',quand:'2026-03-02',missionId:'M1',mbf:{projet:'Projet Alpha'},dependances:[],etat:'afaire'},
  {id:'T2',quoi:'Poteau B',niveau:'RDC',quand:'2026-04-02',missionId:'M2',mbf:{projet:'Projet Beta'},dependances:[],etat:'afaire'},
  {id:'T3',quoi:'Dalle orpheline',niveau:'RDC',quand:'2026-04-03',dependances:[],etat:'afaire'}];
 S.documents=[{id:'D1',nom:'PGC alpha',docType:'PGC',projetMission:'Projet Alpha',indice:'A',date:'2026-03-15'},
  {id:'D2',nom:'Note poutre A',docType:'Note de calcul',ouvrageTaskId:'T1',indice:'0',date:'2026-03-30'},
  {id:'D3',nom:'CCTP beta',docType:'Document technique',missionId:'M2',indice:'A',date:'2026-04-05'},
  {id:'D4',nom:'Doc libre',docType:'Document technique',indice:'A',date:'2026-04-06'}];
 S.finDocs=[{id:'F1',type:'devis',numero:1,missionId:'M1',societe:'X',montant:1000,date:'2026-04-02'},{id:'F2',type:'devis',numero:2,missionId:'M2',societe:'Y',montant:2000,date:'2026-04-03'}];
};
async function neuf(b,type,w,h){
 const p=await b.newPage({viewport:{width:w||1280,height:h||900}}); const errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
 await p.addInitScript(t=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:t,mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; },type);
 await p.goto(URL_); await p.waitForTimeout(1800); await p.evaluate(SEED);
 await p.evaluate(()=>showPage('vueglobale')); await p.waitForTimeout(400);
 return {p,errs};
}
const comptes=p=>p.evaluate(()=>[...document.querySelectorAll('#vgFam .vgEnt')].map(e=>e.dataset.e+':'+e.querySelector('.vgN').textContent).join());
const titre=p=>p.evaluate(()=>(document.querySelector('#vgScopeT')||{}).textContent||'');
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 /* BE */
 let {p,errs}=await neuf(b,'bureau_etudes');
 ok(await p.evaluate(()=>!!document.querySelector('#vgMisBtn')),'BE : le titre est un sélecteur de mission');
 ok(/Client Un/.test(await titre(p)),'BE : titre = première mission par défaut ('+await titre(p)+')');
 let c=await comptes(p);
 ok(/sec:1/.test(c)&&/tec:1/.test(c)&&/bud:1/.test(c),'BE mission 1 : rubriques filtrées ('+c+')');
 await p.click('#vgMisBtn'); ok(await p.evaluate(()=>!!document.querySelector('.vgPop .vgPopX')),'menu mission avec Fermer');
 ok(await p.evaluate(()=>document.querySelectorAll('.vgPop button[role=menuitemradio]').length===3),'menu : 2 missions + Sans mission');
 await p.click('.vgPop button[data-i="1"]'); await p.waitForTimeout(200);
 ok(/Client Deux/.test(await titre(p)),'BE : titre = mission 2');
 c=await comptes(p); ok(/sec:0/.test(c)&&/tec:1/.test(c)&&/bud:1/.test(c),'BE mission 2 : rubriques filtrées ('+c+')');
 ok(await p.evaluate(()=>document.querySelector('#vgMisBtn').getBoundingClientRect().height>=44),'cible >= 44 px');
 await p.click('#vgMisBtn'); await p.click('.vgPop button[data-i="2"]'); await p.waitForTimeout(200);
 ok(/Sans mission/.test(await titre(p)),'BE : état Sans mission');
 c=await comptes(p); ok(/tec:1/.test(c)&&/bud:0/.test(c),'BE sans mission : documents sans mission seulement ('+c+')');
 /* mémorisé */
 await p.evaluate(()=>{ showPage('dashboard'); showPage('vueglobale'); }); await p.waitForTimeout(300);
 ok(/Sans mission/.test(await titre(p)),'choix mémorisé');
 ok(await p.evaluate(()=>{ try{ return JSON.parse(localStorage.getItem('vg_ui_TEST')).mis==='__none__'; }catch(_){ return false; } }),'choix enregistré dans les réglages de vue');
 ok(errs.length===0,'aucune erreur de page BE : '+errs.join('|'));
 await p.close();
 /* BE sans mission du tout */
 ({p,errs}=await neuf(b,'bureau_etudes')); await p.evaluate(()=>{ state.missions=[]; localStorage.removeItem('vg_ui_TEST'); showPage('vueglobale'); window.dispatchEvent(new Event('resize')); });
 await p.reload(); await p.waitForTimeout(1500); await p.evaluate(()=>{ state.missions=[]; showPage('vueglobale'); }); await p.waitForTimeout(300);
 ok(/Aucune mission/.test(await titre(p)),'BE sans aucune mission : « Aucune mission »'); await p.close();
 /* EG : le titre est le PROJET (choix de la barre des projets réutilisé), rubriques et compteurs = ceux du projet ouvert */
 ({p,errs}=await neuf(b,'entreprise_generale'));
 ok(await p.evaluate(()=>!document.querySelector('#vgMisBtn')),'EG : pas de sélecteur de mission');
 ok(await p.evaluate(()=>!!document.querySelector('#vgProjBtn')),'EG : le titre est un sélecteur de projet');
 ok(/TEST/.test(await titre(p))&&!/Bâtiment A/.test(await titre(p)),'EG : titre = nom du projet ('+await titre(p)+')');
 c=await comptes(p); ok(/sec:1/.test(c)&&/tec:3/.test(c)&&/bud:2/.test(c),'EG : aucun filtre de mission, tout le projet ('+c+')');
 await p.evaluate(()=>{ window.PILOTAGE_PROJET.projets=[{id:'TEST',nom:'TEST'},{id:'P2',nom:'Second projet'}]; window.__sw=[]; window.pilotageSwitchProjet=id=>window.__sw.push(id); });
 await p.click('#vgProjBtn'); ok(await p.evaluate(()=>!!document.querySelector('.vgPop .vgPopX')),'menu projet avec Fermer');
 ok(await p.evaluate(()=>document.querySelectorAll('.vgPop button[role=menuitemradio]').length===2),'menu : les projets de la barre');
 await p.click('.vgPop button[data-i="1"]'); await p.waitForTimeout(100);
 await p.waitForTimeout(500);
 ok(await p.evaluate(()=>window.__sw.join()==='P2'&&sessionStorage.getItem('ch_page')==='vueglobale'),'choix = bascule de projet existante, retour à la Vue globale');
 await p.close();
 /* largeurs BE */
 for(const [w,h] of [[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,820],[844,390]]){
  ({p,errs}=await neuf(b,'bureau_etudes',w,h));
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'pas de défilement horizontal à '+w); await p.close();
 }
 await b.close(); console.log(n+' contrôles, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
