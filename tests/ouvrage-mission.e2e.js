/* Test navigateur : en BE un ouvrage appartient toujours à une mission (choix de la mission, aucune mission, rubrique « Sans mission »,
   rattachement, commandes IA, pas de bibliothèque du projet), EG et Nettoyage inchangés.
   Lancer : node tests/ouvrage-mission.e2e.js   (playwright + chromium) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const vis=p=>p.evaluate(()=>[...document.querySelectorAll('#tabMenu .tab')].filter(t=>!t.hidden&&getComputedStyle(t).display!=='none').map(t=>t.dataset.page));
const TYPE='Élaboration des plans d’exécution – structures en béton armé';
async function ouvre(b,type,w,h){
 const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.goto(URL_); await p.waitForTimeout(1300);
 await p.evaluate(t=>{ window.PILOTAGE_PROJET={id:'P1',nom:'Projet',role:'admin',type:t,global:true,projets:[{id:'P1',nom:'Projet',type:t}]}; window.PILOTAGE_RESUMES={liste:async()=>[],doc:async()=>null}; },type);
 await p.waitForTimeout(3500); p.__errs=errs; return p;
}
const donnees=p=>p.evaluate(T=>{
 state.typesMission=[{id:'TM1',nom:T}]; state.projetsMission=[{id:'PJ1',nom:'Tour A'},{id:'PJ2',nom:'Hall B'}];
 state.missions=[{id:'M1',client:'Client Un',typeMissionId:'TM1',projet:'Tour A',ouvrages:[]},{id:'M2',client:'Client Deux',typeMissionId:'TM1',projet:'Hall B',ouvrages:[]}];
 state.tasks=state.tasks||[];
 state.tasks.unshift(taskBase('OVA','Poutre A1','R+1',{mbf:{projet:'Tour A'}}),taskBase('OVB','Poteau B1','R+1',{missionId:'M2',mbf:{projet:'Hall B'}}),taskBase('ORP1','Dalle orpheline','R+2',{}),taskBase('ORP2','Voile orphelin','R+2',{mbf:{projet:'Projet inconnu'}}));
 persist();
},TYPE);
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 /* ---- BE ---- */
 for(const [w,h] of [[360,800],[390,800],[600,900],[820,1000],[1024,800],[1180,900],[844,390]]){
  const tg='BE '+w+'x'+h; const p=await ouvre(b,'bureau_etudes',w,h); await donnees(p);
  const menu=await vis(p); ok(!menu.includes('bibliotheque'),tg+' : pas de « Bibliothèque du projet » dans le menu '+menu);
  ok(await p.evaluate(()=>window.beOuvrageMissionDe(state.tasks.find(t=>t.id==='OVA')).id==='M1'&&window.beOuvrageMissionDe(state.tasks.find(t=>t.id==='OVB')).id==='M2'&&!window.beOuvrageMissionDe(state.tasks.find(t=>t.id==='ORP1'))&&!window.beOuvrageMissionDe(state.tasks.find(t=>t.id==='ORP2'))),tg+' : mission des ouvrages (missionId, sinon nom de projet)');
  ok(await p.evaluate(()=>window.beOuvragesSansMission().map(t=>t.id).sort().join()==='ORP1,ORP2'),tg+' : deux ouvrages sans mission repérés');
  /* la bibliothèque ne s'ouvre pas hors mission */
  await p.evaluate(()=>window.pjOpenLib()); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>!document.getElementById('pjDb')||!document.getElementById('pjDb').classList.contains('on')),tg+' : pas de page « Ouvrages du projet » hors mission');
  ok(await p.evaluate(()=>document.querySelector('.page.active')&&document.querySelector('.page.active').id==='page-missions'),tg+' : on arrive sur Missions');
  /* rubrique Sans mission : repliée */
  await p.evaluate(()=>window.beMissionsRender());
  ok(await p.evaluate(()=>{ const d=document.getElementById('be-sm'); return d&&!d.open&&/Sans mission \(2\)/.test(d.textContent); }),tg+' : rubrique « Sans mission (2) » repliée');
  await p.click('#be-sm>summary'); await p.waitForTimeout(250);
  ok(await p.evaluate(()=>{ const bt=document.getElementById('be-sm-go'); const r=bt.getBoundingClientRect(); const c=document.querySelector('[data-be-sm]').closest('label').getBoundingClientRect(); return r.height>=44&&c.height>=44; }),tg+' : cibles >= 44 px');
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tg+' : pas de défilement horizontal (Missions)');
  /* rattacher : rien coché -> message ; puis un ouvrage */
  await p.click('#be-sm-go'); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>/Cochez d’abord/.test(document.getElementById('modalBody').textContent)&&!!document.querySelector('#modalBody .close-x')&&/Fermer/.test(document.getElementById('modalBody').textContent)),tg+' : rien coché -> message avec Fermer');
  await p.evaluate(()=>closeModal());
  if(!(await p.evaluate(()=>document.getElementById('be-sm').open))) await p.click('#be-sm>summary'); await p.waitForTimeout(250); await p.click('[data-be-sm="ORP1"]');
  await p.click('#be-sm-go'); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>document.querySelectorAll('#be-rat-list [data-be-rat]').length===2&&[...document.querySelectorAll('#be-rat-list [data-be-rat]')].every(x=>x.getBoundingClientRect().height>=44)),tg+' : fenêtre de choix de mission (2 missions, >= 44 px)');
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tg+' : pas de défilement horizontal (fenêtre)');
  await p.click('[data-be-rat="M2"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>{ const t=state.tasks.find(x=>x.id==='ORP1'); return t.missionId==='M2'&&t.mbf.projet==='Hall B'&&state.tasks.some(x=>x.id==='ORP2'); }),tg+' : ORP1 rattaché à M2, rien supprimé');
  ok(await p.evaluate(()=>/Sans mission \(1\)/.test(document.getElementById('be-sm').textContent)),tg+' : il reste 1 sans mission');
  /* création : plusieurs missions -> choix ; une seule -> direct ; aucune -> proposition */
  const r1=await p.evaluate(()=>{ window.__got='rien'; beOuvrageAvecMission({},m=>{ window.__got=m&&m.id; }); return {modal:/Choisir la mission/.test(document.getElementById('modalBody').textContent), btns:document.querySelectorAll('#be-om-list [data-be-om]').length, fermer:/Fermer/.test(document.getElementById('modalBody').textContent), got:window.__got}; });
  ok(r1.modal&&r1.btns===2&&r1.fermer&&r1.got==='rien',tg+' : plusieurs missions -> fenêtre de choix avec Fermer '+JSON.stringify(r1));
  await p.click('[data-be-om="M1"]'); await p.waitForTimeout(150); ok(await p.evaluate(()=>window.__got==='M1'),tg+' : la mission choisie est donnée');
  ok(await p.evaluate(()=>{ let g=null; beOuvrageAvecMission({missionId:'M2'},m=>{ g=m.id; }); return g==='M2'; }),tg+' : mission imposée -> sans question');
  ok(await p.evaluate(()=>{ let g=null; beOuvrageAvecMission({projet:'Tour A'},m=>{ g=m.id; }); return g==='M1'; }),tg+' : projet connu -> mission du projet sans question');
  await p.evaluate(()=>{ window.__sv=state.missions.slice(); state.missions=[state.missions[0]]; });
  ok(await p.evaluate(()=>{ let g=null; beOuvrageAvecMission({},m=>{ g=m.id; }); return g==='M1'; }),tg+' : une seule mission -> directe');
  await p.evaluate(()=>{ state.missions=[]; window.__got='rien'; beOuvrageAvecMission({},m=>{ window.__got='appelé'; }); });
  ok(await p.evaluate(()=>/Aucune mission/.test(document.getElementById('modalBody').textContent)&&!!document.getElementById('be-om-new')&&window.__got==='rien'),tg+' : aucune mission -> proposition d’en créer une, pas d’ouvrage');
  await p.evaluate(()=>{ closeModal(); state.missions=window.__sv; });
  /* commandes IA : mission imposée par le client */
  const ia=await p.evaluate(()=>{
   const env={state:state,taskBase:taskBase,nextTaskId:nextTaskId,persist:()=>{},peut:true,lots:[],types:[],lot:'L1',demande:'t',date:'2026-12-11',mission:state.missions.find(m=>m.id==='M1')};
   const bil=CommandesIA.executer([{action:'creer_ouvrage',nom:'Poutre IA'}],null,env);
   const t=state.tasks.find(x=>x.quoi==='Poutre IA'); return {raison:bil.refuses.map(r=>r.raison).join(),n:bil.crees.length,mid:t&&t.missionId,pj:t&&t.mbf&&t.mbf.projet,refus:bil.refuses.length};
  });
  ok(ia.n===1&&ia.mid==='M1'&&ia.pj==='Tour A',tg+' : commande IA creer_ouvrage rattachée à la mission '+JSON.stringify(ia));
  /* page d'une mission : seulement ses ouvrages */
  await p.evaluate(()=>beMissionOpen(state.missions.find(m=>m.id==='M2'))); await p.waitForTimeout(800);
  await p.evaluate(()=>{ const id=window.pjDimLock().id; state.tasks.forEach(t=>{ t.metierId=id; }); persist(); renderAll(); }); await p.waitForTimeout(500);
  const v=await p.evaluate(()=>{ const d=document.getElementById('pjDb'); return {on:d&&d.classList.contains('on'), h1:d&&d.querySelector('h1')&&d.querySelector('h1').textContent, noms:d?[...d.querySelectorAll('tbody tr[data-id]')].map(r=>r.dataset.id).sort().join():'' , sw:document.documentElement.scrollWidth<=innerWidth}; });
  ok(v.on&&v.h1==='Ouvrages de la mission'&&v.noms==='ORP1,OVB',tg+' : la page de la mission M2 ne montre que ses ouvrages '+JSON.stringify(v));
  ok(!(await p.evaluate(()=>document.getElementById('pjDb').textContent.includes('Toutes les missions'))),tg+' : pas de « Toutes les missions » en BE');
  /* nouvel ouvrage depuis la page de la mission : rattaché à la mission courante, sans question */
  /* (le « + » de ligne ouvre désormais le formulaire où le bâtiment est à choisir ; la mission courante est ensuite retenue sans question) */
  const nw=await p.evaluate(()=>{ state.batiments=[{id:'B1',nom:'Bâtiment A'}]; pjQuickAddRow('OVB'); document.getElementById('paoNom').value='Nouvel ouvrage'; document.getElementById('paoBat').value='B1'; document.getElementById('paoOk').click(); const t=state.tasks.find(x=>x.quoi==='Nouvel ouvrage'); return t&&t.missionId; });
  ok(nw==='M2',tg+' : création depuis la mission M2 -> mission M2 ('+nw+')');
  ok(p.__errs.length===0,tg+' : aucune erreur de page '+p.__errs.join('|'));
  await p.close();
 }
 /* ---- EG et Nettoyage : inchangés ---- */
 for(const type of ['entreprise_generale','nettoyage']){
  const p=await ouvre(b,type,1100,900); await donnees(p);
  const menu=await vis(p);
  ok(type==='nettoyage'||menu.includes('bibliotheque'),type+' : la bibliothèque du projet reste');
  ok(await p.evaluate(()=>{ let g='x'; beOuvrageAvecMission({},m=>{ g=m; }); return g===null&&!/Choisir la mission|Aucune mission/.test(document.getElementById('modalBody').textContent); }),type+' : pas d’obligation de mission');
  ok(await p.evaluate(()=>window.beOuvragesSansMission().length===0),type+' : pas de rubrique « Sans mission »');
  ok(await p.evaluate(()=>{ const t=taskBase('Z1','Zz','R+0',{}); const env={state:state,taskBase:taskBase,nextTaskId:nextTaskId,persist:()=>{},peut:true,lots:[],types:[],lot:'L2',demande:'t',date:'2026-12-11'}; CommandesIA.executer([{action:'creer_ouvrage',nom:'Ouv IA'}],null,env); const o=state.tasks.find(x=>x.quoi==='Ouv IA'); return !o||!o.missionId; }),type+' : commande IA sans mission');
  ok(p.__errs.length===0,type+' : aucune erreur de page '+p.__errs.join('|'));
  await p.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
