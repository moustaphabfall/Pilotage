/* Filtres verrouillés de la mission : page jamais vide sans explication, retirer les filtres, rattacher, ruban « Mission », onglet Étude/Exé, exemple Revit sans nom imposé, document créé en mission.
   Lancer : node tests/filtres-mission.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SETUP=()=>{
 window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]};
 try{ localStorage.removeItem('pj_mission_actif'); localStorage.removeItem('pj_mrib_open'); localStorage.setItem('pj_mode','"exe"'); }catch(e){}
};
const PREP=()=>{
 const GO=(state.metiers||[]).find(m=>/gros/i.test(m.nom))||{id:'metGO',nom:'Gros œuvre / Structure',couleur:'#888'}; if(!(state.metiers||[]).some(m=>m.id===GO.id)){ state.metiers=(state.metiers||[]).concat([GO]); }
 state.missions=[{id:'MI-a',client:'Diawartoullah',projet:'Alpha',typeMissionId:'',dateDebut:'2026-01-05',dateFin:'2026-03-01',ouvrages:[]},{id:'MI-b',client:'Client B',projet:'Beta',typeMissionId:'',ouvrages:[]}];
 state.tasks=[1,2,3].map(i=>({id:'T-X'+i,quoi:'Poutre '+i,niveau:'R+0',etat:'afaire',pct:0,metierId:GO.id,mbf:{projet:'Exemple de projet'}})).concat([{id:'T-B1',quoi:'Dalle B',niveau:'R+0',etat:'afaire',pct:0,metierId:GO.id,mbf:{projet:'Beta'}}]);
 state.documents=[{id:'D-1',nom:'Note déposée avant',docType:'Note de calcul',niveau:'R+0',discipline:'',etat:'emis',indice:'0'},{id:'D-2',nom:'Plan ancien projet',docType:'Plan',niveau:'R+0',discipline:'Autre lot',projetMission:'Exemple de projet',etat:'emis',indice:'0'},{id:'D-3',nom:'Note liée',docType:'Note de calcul',ouvrageTaskId:'T-B1',niveau:'R+0',etat:'emis',indice:'0'}];
 return GO.id;
};
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox','--allow-file-access-from-files']});
 for(const w of [1100,820,390]){
  const p=await b.newPage({viewport:{width:w,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
  await p.addInitScript(SETUP); await p.goto(URL_); await p.waitForTimeout(1500); await p.evaluate(PREP);
  const go=async(proj)=>{ await p.evaluate(pr=>{ window.pjOpenOuvragesStructure('Gros œuvre / Structure',pr); },proj); await p.waitForTimeout(500); };
  const mode=async(m)=>{ await p.evaluate(m=>{ const bt=document.querySelector('#pjDb [data-mode="'+m+'"]'); if(bt) bt.click(); },m); await p.waitForTimeout(300); };
  const info=()=>p.evaluate(()=>{ const d=document.getElementById('pjDb'); const r=d.querySelector('.pjd-mrib'); return {h1:(d.querySelector('h1')||{}).textContent,rib:!!r,open:r&&r.open,sum:r?r.querySelector('summary').innerText.replace(/\s+/g,' '):'',sh:r?Math.round(r.querySelector('summary').getBoundingClientRect().height):0,hf:[...d.querySelectorAll('.pjd-hf')].map(x=>x.innerText.replace(/\s+/g,' ')),btns:[...d.querySelectorAll('.pjd-hfb')].map(x=>x.textContent),bh:[...d.querySelectorAll('.pjd-hfb')].map(x=>Math.round(x.getBoundingClientRect().height)),rows:d.querySelectorAll('tbody tr[data-id],tbody tr[data-did]').length,scroll:document.documentElement.scrollWidth-innerWidth,oeil:/👁/.test(d.innerHTML),min:window.matchMedia('(pointer:fine) and (min-width:900px)').matches?22:44,rat:[...d.querySelectorAll('[data-act="hfRat"]')].map(x=>x.textContent+'|'+x.title),filtres:d.querySelectorAll('.pjd-chip,[data-act="filt"]').length,lignesExt:d.querySelectorAll('[data-act="hfClear"],[data-act="hfMode"]').length}; });
  /* 1. ouvrages : mission Alpha, ouvrages d'un autre nom de projet */
  await go('Alpha'); await mode('exe'); let r=await info();
  ok(r.h1==='Ouvrages du projet'&&r.rib&&r.open===false,w+' : ruban « Mission » présent, replié par défaut'); ok(/Mission/.test(r.sum)&&/Diawartoullah — Alpha/.test(r.sum),w+' : valeur visible « client — projet » : '+r.sum); ok(r.sh>=r.min,w+' : ruban de taille minimale ('+r.sh+' px, minimum '+r.min+')');
  ok(r.hf.length===0&&r.lignesExt===0,w+' : plus de bandeau d’avertissement en dimensionnement : '+r.hf.join('|')); ok(r.filtres===0,w+' : filtres cachés en dimensionnement ('+r.filtres+')'); ok(r.rat.length===1&&/Rattacher…/.test(r.rat[0])&&/existent hors de cette mission/.test(r.rat[0]),w+' : une seule commande discrète « Rattacher… » : '+r.rat.join('|'));
  ok(r.scroll<=0&&!r.oeil,w+' : pas de défilement horizontal, pas d’œil');
  /* 2. onglet Étude : documents déposés avant visibles, métier non appliqué */
  await mode('etude'); r=await info();
  ok(r.h1==='Documents du projet'&&r.rib,w+' : ruban aussi sur Documents du projet'); ok(r.rows>=2,w+' : documents sans projet ou liés visibles ('+r.rows+')');
  const vis=await p.evaluate(()=>[...document.querySelectorAll('#pjDb tbody tr[data-did]')].map(t=>t.dataset.did).sort().join()); ok(vis.indexOf('D-1')>=0&&vis.indexOf('D-2')<0,w+' : document sans projet visible, document d’un autre projet masqué ('+vis+')');
  ok(r.hf.length===0&&r.rat.length===1,w+' : documents : pas de bandeau, commande « Rattacher… » seule');
  /* 3. rattacher les documents */
  await p.evaluate(()=>{ document.querySelector('#pjDb [data-act="hfRat"]').click(); }); await p.waitForTimeout(300); await p.evaluate(()=>document.getElementById('miniPromptOkBtn').click()); await p.waitForTimeout(300);
  r=await p.evaluate(()=>({d2:state.documents.find(x=>x.id==='D-2').projetMission,rows:document.querySelectorAll('#pjDb tbody tr[data-did]').length}));
  ok(r.d2==='Alpha'&&r.rows>=3,w+' : document rattaché au projet et affiché ('+r.d2+', '+r.rows+')');
  /* 4. rattacher les ouvrages, liste mise à jour */
  await mode('exe'); await p.evaluate(()=>{ document.querySelector('#pjDb [data-act="hfRat"]').click(); }); await p.waitForTimeout(300); await p.evaluate(()=>document.getElementById('miniPromptOkBtn').click()); await p.waitForTimeout(400);
  r=await p.evaluate(()=>({t:state.tasks.filter(t=>t.mbf.projet==='Alpha').length,beta:state.tasks.find(t=>t.id==='T-B1').mbf.projet,rows:document.querySelectorAll('#pjDb tbody tr[data-id]').length}));
  ok(r.t===3&&r.beta==='Beta'&&r.rows===3,w+' : trois ouvrages rattachés, celui de l’autre mission intact ('+r.t+','+r.beta+','+r.rows+')');
  /* 5. ruban : liste de toutes les missions, changement, recalage, mémorisation */
  await p.evaluate(()=>{ const r=document.querySelector('#pjDb .pjd-mrib'); r.open=true; }); await p.waitForTimeout(200);
  r=await p.evaluate(()=>({items:[...document.querySelectorAll('#pjDb .pjd-mit[data-mrib-pick]')].map(x=>x.innerText.replace(/\s+/g,' ')),h:[...document.querySelectorAll('#pjDb .pjd-mit')].map(x=>Math.round(x.getBoundingClientRect().height)),cur:document.querySelector('#pjDb .pjd-mit[aria-current]').innerText,mem:localStorage.getItem('pj_mрib_open')}));
  ok(r.items.length===3&&/Toutes les missions/.test(r.items[0])&&/Diawartoullah — Alpha/.test(r.items[1])&&/Client B — Beta/.test(r.items[2]),w+' : Toutes les missions + chaque mission : '+r.items.join(' || ').slice(0,120)); ok(/3 ouvrage/.test(r.items[1])&&/05\/01\/2026/.test(r.items[1]),w+' : nombre d’ouvrages et dates'); ok(r.h.every(x=>x>=(w>=900?22:44)),w+' : lignes de taille minimale (bureau compact 22 px, tactile 44 px)'); ok(/Alpha/.test(r.cur),w+' : mission active marquée');
  await p.evaluate(()=>{ document.querySelector('#pjDb [data-mrib-pick="MI-b"]').click(); }); await p.waitForTimeout(400);
  r=await p.evaluate(()=>({lock:window.pjProjLock(),mem:localStorage.getItem('pj_mission_actif'),sum:document.querySelector('#pjDb .pjd-mrib summary').innerText.replace(/\s+/g,' '),rows:[...document.querySelectorAll('#pjDb tbody tr[data-id]')].map(t=>t.dataset.id).join(),open:document.querySelector('#pjDb .pjd-mrib').open,chip:document.querySelector('#pjDb').innerText.indexOf('Projet : Beta')>=0}));
  ok(r.lock==='Beta'&&r.mem==='"MI-b"'&&/Client B — Beta/.test(r.sum),w+' : changement de mission : filtres recalés et choix mémorisé ('+r.lock+', '+r.mem+')'); ok(r.rows==='T-B1',w+' : la liste suit la mission ('+r.rows+')');
  await p.evaluate(()=>{ document.querySelector('#pjDb [data-mrib-pick="*"]').click(); }); await p.waitForTimeout(400);
  r=await p.evaluate(()=>({lock:window.pjProjLock(),dim:!!window.pjDimLock(),mem:localStorage.getItem('pj_mission_actif'),sum:document.querySelector('#pjDb .pjd-mrib summary').innerText.replace(/\s+/g,' '),rows:document.querySelectorAll('#pjDb tbody tr[data-id]').length}));
  ok(r.lock===''&&!r.dim&&r.mem==='"*"'&&/Toutes les missions/.test(r.sum)&&r.rows===4,w+' : « Toutes les missions » sans verrou ('+r.rows+' ouvrages)');
  /* 6. « Toutes les missions » : tout s'affiche, sans bandeau */
  await go('Alpha'); await p.evaluate(()=>{ state.tasks.forEach(t=>{ if(t.mbf.projet==='Alpha') t.mbf.projet='Autre nom'; }); }); await mode('etude'); await mode('exe');
  r=await info(); ok(r.hf.length===0&&r.rows===0,w+' : liste de la mission seule, aucun bandeau ('+r.rows+')');
  await p.evaluate(()=>{ const rb=document.querySelector('#pjDb .pjd-mrib'); rb.open=true; }); await p.waitForTimeout(150); await p.evaluate(()=>{ document.querySelector('#pjDb [data-mrib-pick="*"]').click(); }); await p.waitForTimeout(400);
  r=await info(); ok(r.rows===4&&/Toutes les missions/.test(r.sum),w+' : « Toutes les missions » : tout s’affiche ('+r.rows+')');
  /* 7. autre onglet : aucun bandeau */
  await go('Alpha'); await p.evaluate(()=>{ state.tasks.forEach(x=>{ if(x.mbf.projet==='Autre nom') x.mbf.projet='Alpha'; }); state.documents=[{id:'D-9',nom:'Autre projet',docType:'Plan',niveau:'R+0',projetMission:'Zzz',etat:'emis',indice:'0'}]; }); await mode('etude'); await p.evaluate(()=>{ state.documents.forEach(d=>{ d.projetMission='Zzz'; }); }); await mode('exe'); await mode('etude'); r=await info();
  ok(r.hf.length===0&&r.lignesExt===0,w+' : aucun bandeau « onglet Exé » : '+r.hf.join('|'));
  await mode('exe');
  r=await info(); ok(r.h1==='Ouvrages du projet',w+' : le bouton mène à l’onglet Exé');
  /* 8. ruban absent sans mission */
  await p.evaluate(()=>{ state.missions=[]; }); await p.evaluate(()=>{ window.pjOpenOuvragesStructure('Gros œuvre / Structure',''); }); await p.waitForTimeout(500); r=await info(); ok(!r.rib,w+' : pas de ruban quand il n’y a aucune mission');
  /* 9. fiche de la mission : ruban, clic = ouvre l'autre mission */
  await p.evaluate(()=>{ state.missions=[{id:'MI-a',client:'Diawartoullah',projet:'Alpha',typeMissionId:''},{id:'MI-b',client:'Client B',projet:'Beta',typeMissionId:''}]; closeModal(); window.beMissionEdit(state.missions[0]); }); await p.waitForTimeout(300);
  r=await p.evaluate(()=>({rib:!!document.querySelector('#modalBody .pjd-mrib[data-mrib-ctx="fiche"]'),dup:document.querySelectorAll('#pjDb').length}));
  ok(r.rib&&r.dup===1,w+' : ruban sur la page de la mission (id unique)');
  await p.evaluate(()=>{ const rb=document.querySelector('#modalBody .pjd-mrib'); rb.open=true; document.querySelector('#modalBody [data-mrib-pick="MI-b"]').click(); }); await p.waitForTimeout(300);
  r=await p.evaluate(()=>document.getElementById('modalBody').innerText.indexOf('Client B')>=0); ok(r,w+' : un clic ouvre l’autre mission');
  /* 10. exemple Revit : nom non imposé */
  r=await p.evaluate(()=>{ const H=window.hoteEchange, S=H.state; S.missionId='MI-a'; S.doc={source:{outil:'Exemple'},projet:{nom:'Exemple de projet',exemple:true},elements:[]}; const a=H.decisionNom(); window.beMissionsAll()[0].projet=''; const b=H.decisionNom(); window.beMissionsAll()[0].projet='Alpha'; S.doc={source:{outil:'Revit'},projet:{nom:'Résidence Les Lilas'},elements:[]}; const c=H.decisionNom(); return {a,b,c}; });
  ok(r.a.ok&&r.a.nom==='Alpha'&&r.a.raison==='exemple',w+' : exemple Revit : on garde le nom de la mission ('+JSON.stringify(r.a)+')'); ok(!r.b.ok&&!r.b.options.revit&&!r.b.options.mission,w+' : exemple sans nom de mission : on demande, rien d’imposé'); ok(!r.c.ok&&r.c.options.revit==='Résidence Les Lilas',w+' : un vrai nom Revit est toujours proposé');
  /* 11. documents créés en mission : projet et métier de la mission */
  await p.evaluate(()=>closeModal()); await go('Alpha'); await p.evaluate(()=>{ state.documents=[{id:'D-3',nom:'Note liée',docType:'Note de calcul',ouvrageTaskId:'T-B1',niveau:'R+0',etat:'emis',indice:'0'}]; }); await mode('etude');
  { const n0=await p.evaluate(()=>state.documents.length); const [fc]=await Promise.all([p.waitForEvent('filechooser',{timeout:4000}).catch(()=>null),p.evaluate(()=>{ document.querySelector('#pjDb [data-dact="add"]').click(); })]); r=await p.evaluate(()=>({n:state.documents.length,f:!!document.getElementById('dpwRoot')})); ok(!!fc&&r.n===n0&&!r.f,w+' : « + Document » ouvre directement l’explorateur de fichiers (aucune ligne vide créée, aucune fenêtre avant le choix)'); }
  await p.evaluate(()=>{ closeModal(); }); r=await p.evaluate(()=>{ const d=state.documents.find(x=>x.id==='D-3'); return {p:d.projetMission,m:d.discipline}; });
  await p.evaluate(()=>{ document.querySelector('#pjDb [data-mode="exe"]').click(); document.querySelector('#pjDb [data-mode="etude"]').click(); }); r=await p.evaluate(()=>{ const d=state.documents.find(x=>x.id==='D-3'); return d?{p:d.projetMission,m:d.discipline}:null; });
  ok(r&&r.p==='Beta'&&/Gros/.test(r.m),w+' : document lié à un ouvrage : reprend le projet et le métier de l’ouvrage ('+(r&&r.p)+', '+(r&&r.m)+')');
  ok(errs.length===0,w+' : aucune erreur de page '+errs.slice(0,2).join('|')); await p.close();
 }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
