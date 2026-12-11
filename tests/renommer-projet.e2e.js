/* Test navigateur : renommer le projet d'une mission (espace BE).
   Couvre : renommage simple, projet partagé par 2 missions (confirmation), nom vide, nom déjà pris, ouvrages / documents / liste qui suivent,
   alias Revit mis à jour, Annuler / Rétablir sans renommage à moitié, aucune erreur de page, 7 largeurs.
   Lancer : node tests/renommer-projet.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function prep(p){
  await p.evaluate(()=>{
   state.typesMission=[{id:'TM1',nom:'Élaboration des plans d’exécution – structures en béton armé'}];
   state.projetsMission=[{id:'PJ1',nom:'Villa Atlas'},{id:'PJ2',nom:'Résidence Océan'}];
   state.missions=[
    {id:'M1',client:'Client A',projet:'Villa Atlas',typeMissionId:'TM1',ouvrages:[{id:'OV1',nom:'P1',taskId:'T1',hote:{id:'revit',uid:'U1'}}]},
    {id:'M2',client:'Client B',projet:'Villa Atlas',typeMissionId:'TM1'},
    {id:'M3',client:'Client C',projet:'Résidence Océan',typeMissionId:'TM1'}];
   state.tasks=[
    {id:'T1',quoi:'Poteau P1',niveau:'RDC',etat:'afaire',pct:0,missionId:'M1',mbf:{projet:'Villa Atlas'},revitV1:{projet:'Atlas-Revit'}},
    {id:'T2',quoi:'Poutre B1',niveau:'RDC',etat:'afaire',pct:0,missionId:'M2',mbf:{projet:'Villa Atlas'}},
    {id:'T3',quoi:'Dalle D1',niveau:'RDC',etat:'afaire',pct:0,missionId:'M3',mbf:{projet:'Résidence Océan'}},
    {id:'T4',quoi:'Sans projet',niveau:'RDC',etat:'afaire',pct:0}];
   state.documents=[{id:'D1',nom:'Plan 1',projetMission:'Villa Atlas'},{id:'D2',nom:'Plan 2',projetMission:'Résidence Océan'}];
   state.projetAlias=[{revit:'atlas revit',mission:'villa atlas',nom:'Villa Atlas'}];
   try{ persist(); }catch(_){ } try{ renderAll(); }catch(_){ }
  });
  await p.waitForTimeout(400);
 }
 const ouvrir=async(p,id)=>{ await p.evaluate(i=>{ beMissionEdit(beMissionsAll().find(m=>m.id===i)); },id); await p.waitForTimeout(250); };
 const st=p=>p.evaluate(()=>({m:state.missions.map(m=>m.id+':'+m.projet),t:state.tasks.map(t=>t.id+':'+((t.mbf&&t.mbf.projet)||'')),d:state.documents.map(d=>d.id+':'+d.projetMission),l:state.projetsMission.map(x=>x.id+':'+x.nom),al:JSON.stringify(state.projetAlias)}));
 for(const [w,h] of [[1180,820],[1024,800],[820,1000],[600,900],[390,844],[360,800],[844,390]].filter(x=>!process.env.W||String(x[0])===process.env.W)){
  const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); localStorage.setItem('pj_mode','"exe"'); }catch(e){} });
  await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
  await p.goto(URL_); await p.waitForTimeout(1600); await prep(p);
  const L='BE '+w+' : ';
  ok(await p.evaluate(()=>pilotageType()==='bureau_etudes'),L+'espace BE');
  /* fiche : bouton présent, sans icône œil, cible >= 44 px */
  await ouvrir(p,'M3');
  ok(await p.evaluate(()=>{ const b=document.getElementById('be-renom-btn'); if(!b) return false; const r=b.getBoundingClientRect(); return r.height>=43.5&&r.width>=43.5&&/Renommer le projet/.test(b.textContent); }),L+'bouton « Renommer le projet » (≥ 44 px)');
  /* 1. renommage simple (projet à une seule mission) */
  await p.click('#be-renom-btn'); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>document.getElementById('bp-nom').value==='Résidence Océan'),L+'champ prérempli avec le nom actuel');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody button')].filter(x=>x.offsetParent&&!x.classList.contains('close-x')).every(x=>x.getBoundingClientRect().height>=43.5&&x.getBoundingClientRect().width>=43.5)&&/Fermer/.test(document.getElementById('bp-form').textContent)&&/Enregistrer/.test(document.getElementById('bp-form').textContent)&&!/👁/.test(document.getElementById('modalBody').innerHTML)),L+'boutons Fermer / Enregistrer ≥ 44 px, pas d’œil');
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),L+'pas de défilement horizontal');
  /* 2. nom vide */
  await p.fill('#bp-nom','   '); await p.click('#bp-ok'); await p.waitForTimeout(150);
  ok(await p.evaluate(()=>/ne peut pas être vide/.test(document.getElementById('bp-err').textContent)),L+'nom vide refusé avec un message clair');
  ok((await st(p)).m.join()==='M1:Villa Atlas,M2:Villa Atlas,M3:Résidence Océan','nom vide : rien ne change');
  /* 3. nom déjà pris (même avec casse / accents différents) */
  await p.fill('#bp-nom','villa  ATLAS'); await p.click('#bp-ok'); await p.waitForTimeout(150);
  ok(await p.evaluate(()=>/déjà pris/.test(document.getElementById('bp-err').textContent)&&/Villa Atlas/.test(document.getElementById('bp-err').textContent)),L+'nom déjà pris refusé');
  ok((await st(p)).t.join()==='T1:Villa Atlas,T2:Villa Atlas,T3:Résidence Océan,T4:','nom en double : rien ne change');
  /* 4. même nom : message, rien ne change */
  await p.fill('#bp-nom','Résidence Océan'); await p.click('#bp-ok'); await p.waitForTimeout(100);
  ok(await p.evaluate(()=>/n’a pas changé/.test(document.getElementById('bp-err').textContent)),L+'nom inchangé signalé');
  /* 5. renommage valide */
  await p.fill('#bp-nom','  Résidence   Les Pins '); await p.click('#bp-ok'); await p.waitForTimeout(900);
  let s=await st(p);
  ok(s.m[2]==='M3:Résidence Les Pins'&&s.t[2]==='T3:Résidence Les Pins'&&s.d[1]==='D2:Résidence Les Pins'&&s.l[1]==='PJ2:Résidence Les Pins',L+'mission, ouvrage, document et liste suivent (espaces nettoyés) : '+JSON.stringify(s));
  ok(s.m[0]==='M1:Villa Atlas'&&s.t[0]==='T1:Villa Atlas'&&s.t[3]==='T4:'&&s.d[0]==='D1:Villa Atlas'&&s.l[0]==='PJ1:Villa Atlas','les autres projets ne bougent pas');
  ok(await p.evaluate(()=>!state.tasks.some(t=>t.mbf&&t.mbf.projet&&!beMissionsAll().some(m=>m.projet===t.mbf.projet))),L+'aucun ouvrage orphelin');
  ok(await p.evaluate(()=>/Résidence Les Pins/.test(document.getElementById('modalBody').textContent)&&!!document.getElementById('be-renom-btn')),L+'la fiche se rouvre avec le nouveau nom');
  ok(await p.evaluate(()=>!!beMissionsAll().find(m=>m.id==='M3').modifieLe),L+'mission datée de la modification');
  /* 6. projet partagé par 2 missions : confirmation avec les chiffres, puis tout suit */
  await ouvrir(p,'M2'); await p.click('#be-renom-btn'); await p.waitForTimeout(150);
  ok(await p.evaluate(()=>/partagé par 2 missions/.test(document.getElementById('bp-form').textContent)&&/Revit/.test(document.getElementById('bp-form').textContent)),L+'info : partagé par 2 missions + import Revit');
  await p.fill('#bp-nom','Villa Atlas 2'); await p.click('#bp-ok'); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>{ const c=document.getElementById('bp-conf'); return !c.hidden&&/2 missions/.test(c.textContent)&&/2 ouvrages/.test(c.textContent); }),L+'confirmation : 2 missions et 2 ouvrages annoncés');
  ok((await st(p)).m[0]==='M1:Villa Atlas','avant confirmation : rien n’est changé');
  await p.click('#bp-non'); await p.waitForTimeout(100);
  ok(await p.evaluate(()=>!document.getElementById('bp-form').hidden),L+'« Non, revenir » ramène au champ');
  await p.click('#bp-ok'); await p.waitForTimeout(150); await p.click('#bp-oui'); await p.waitForTimeout(900);
  s=await st(p);
  ok(s.m.join()==='M1:Villa Atlas 2,M2:Villa Atlas 2,M3:Résidence Les Pins'&&s.t.join()==='T1:Villa Atlas 2,T2:Villa Atlas 2,T3:Résidence Les Pins,T4:'&&s.d[0]==='D1:Villa Atlas 2'&&s.l[0]==='PJ1:Villa Atlas 2',L+'2 missions + 2 ouvrages + document + liste suivent : '+JSON.stringify(s));
  ok(s.al.indexOf('"mission":"villa atlas 2"')>=0&&s.al.indexOf('"revit":"atlas revit"')>=0,L+'alias Revit mis à jour (le prochain import ne repose pas la question) : '+s.al);
  ok(await p.evaluate(()=>{ const m=beMissionsAll().find(x=>x.id==='M1'); const o=m.ouvrages[0]; return o.taskId==='T1'&&o.hote.uid==='U1'&&state.tasks[0].revitV1.projet==='Atlas-Revit'; }),L+'lien avec la maquette (hôte, élément, tâche) inchangé');
  ok(await p.evaluate(()=>RevitEchange.orphelins(state.tasks,beMissionsAll().find(x=>x.id==='M1')).length===0&&RevitEchange.nomProjetDecision('Atlas-Revit',beMissionsAll().find(x=>x.id==='M1').projet,state.projetAlias).ok===true),L+'import suivant : aucun ouvrage orphelin, pas de nouvelle question de nom');
  /* 7. Annuler puis Rétablir : jamais de demi-renommage */
  await p.evaluate(()=>{ persistFlush(); undoLast(); }); await p.waitForTimeout(500);
  s=await st(p);
  const coh=async()=>p.evaluate(()=>{ const noms=new Set(beMissionsAll().map(m=>m.projet)); return state.tasks.every(t=>!(t.mbf&&t.mbf.projet)||noms.has(t.mbf.projet))&&state.documents.every(d=>!d.projetMission||noms.has(d.projetMission))&&beMissionsAll().every(m=>!m.projet||state.projetsMission.some(x=>x.nom===m.projet)); });
  ok(await coh(),L+'après Annuler : missions, ouvrages, documents et liste concordent : '+JSON.stringify(s));
  await p.evaluate(()=>{ redoLast(); }); await p.waitForTimeout(500);
  ok(await coh(),L+'après Rétablir : tout concorde'); s=await st(p);
  ok(s.t[0]==='T1:Villa Atlas 2'&&s.m[0]==='M1:Villa Atlas 2',L+'après Rétablir : nouveau nom partout');
  /* simulation du cas « Annuler ne touche plus aux missions » : ouvrages revenus à l'ancien nom, missions gardées */
  await p.evaluate(()=>{ state.tasks.forEach(t=>{ if(t.mbf&&t.mbf.projet==='Villa Atlas 2') t.mbf.projet='Villa Atlas'; }); state.documents.forEach(d=>{ if(d.projetMission==='Villa Atlas 2') d.projetMission='Villa Atlas'; }); state.projetsMission[0].nom='Villa Atlas'; });
  ok(!(await coh()),L+'(simulation) incohérence créée');
  ok(await p.evaluate(()=>beProjetsReconcilier()===true),L+'réalignement signale un changement');
  ok(await coh(),L+'(simulation) ouvrages réalignés sur les missions');
  /* fermeture sans enregistrer */
  await ouvrir(p,'M1'); await p.click('#be-renom-btn'); await p.waitForTimeout(150); await p.fill('#bp-nom','Autre'); await p.click('#bp-ferme'); await p.waitForTimeout(200);
  ok((await st(p)).m[0]==='M1:Villa Atlas 2'&&await p.evaluate(()=>/Villa Atlas 2/.test(document.getElementById('modalBody').textContent)),L+'Fermer : rien n’est enregistré, retour à la fiche');
  ok(errs.length===0,L+'aucune erreur de page : '+errs.slice(0,2).join(' | '));
  await ctx.close();
 }
 await b.close(); console.log(bad?('ÉCHEC : '+bad+' / '+n):('OK : '+n+' vérifications')); process.exit(bad?1:0);
})();
