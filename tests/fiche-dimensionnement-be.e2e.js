/* Test navigateur : dans un espace BE, ouvrir un ouvrage (double-clic dans « Ouvrages du projet ») ouvre la fiche de dimensionnement du module correspondant ;
   un ouvrage non rattaché reçoit une proposition (jamais de rattachement silencieux) ; un type sans module ouvre la fiche d'ouvrage avec un message ; l'espace EG est inchangé.
   Lancer : node tests/fiche-dimensionnement-be.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function prep(p){
  await p.evaluate(()=>{
   const C=(x,y,a,b)=>[[x,y],[x+a,y],[x+a,y+b],[x,y+b]];
   const base=(id,quoi,ifc,extra)=>Object.assign({id:id,quoi:quoi,niveau:'RDC',etat:'afaire',pct:0,ifcGuid:'G'+id,ifc:Object.assign({nomImport:quoi},ifc)},extra||{});
   state.tasks=[
    base('T1','Poteau P1 (maquette)',{cat:'poteau',classe:'IFCCOLUMN',materiau:{nom:'Béton C30/37'}},{vec:{pts:C(0,0,0.4,0.4)},qteMaquette:{valeurs:{hauteur:3},sources:{}}}),
    base('T2','Voile V1 (maquette)',{cat:'mur',classe:'IFCWALL',porteur:true,materiau:{nom:'Béton'}},{vec:{pts:C(0,0,5,0.2)},qteMaquette:{valeurs:{epaisseur:0.2,longueur:5,hauteur:2.8},sources:{}}}),
    base('T3','Semelle S1 (maquette)',{cat:'fondation',classe:'IFCFOOTING',pred:'PAD_FOOTING'},{vec:{pts:C(10,10,1.5,1.5)},qteMaquette:{valeurs:{},sources:{}}}),
    base('T4','Plafond (maquette)',{cat:'revetement',classe:'IFCCOVERING',pred:'CEILING'},{vec:{pts:C(0,0,4,4)}}),
    base('T5','Élément générique',{cat:'proxy',classe:'IFCBUILDINGELEMENTPROXY',type:'Poteau ?'}),
    {id:'T6',quoi:'Ouvrage saisi sans type',niveau:'RDC',etat:'afaire',pct:0}
   ];
   /* en BE un ouvrage appartient toujours à une mission */
   if(window.pilotageType&&window.pilotageType()==='bureau_etudes'){ state.typesMission=[{id:'TM1',nom:'Élaboration des plans d’exécution – structures en béton armé'}]; state.missions=[{id:'M1',client:'Client Un',typeMissionId:'TM1',projet:'',ouvrages:[]}]; state.tasks.forEach(t=>{ t.missionId='M1'; }); }
   try{ persist(); }catch(_){ } try{ renderAll(); }catch(_){ }
   window.pjOpenLib(); try{ if(window.pilotageType&&window.pilotageType()==='bureau_etudes') window.beMissionOpen(state.missions[0]); const mid=window.pjDimLock&&window.pjDimLock(); if(mid){ state.tasks.forEach(t=>{ t.metierId=mid.id; }); persist(); renderAll(); } }catch(e){}
  });
  await p.waitForTimeout(700);
 }
 const ligne=(p,id)=>p.locator('#pjDb tr[data-id="'+id+'"] td[data-ted="tache"] .pjd-nm');
 const ouv=p=>p.evaluate(()=>document.getElementById('overlay').classList.contains('open'));
 const etat=p=>p.evaluate(()=>({ouv:document.getElementById('overlay').classList.contains('open'),esp:window.__espace,dlg:!!document.querySelector('#modalBody .pgBeDlg'),
   dimRoot:!!document.querySelector('#modalBody > [class*="Root"]'),note:(document.querySelector('#modalBody .pgBeNote')||{}).textContent||'',fid:window._ficheIaId,
   ts:(()=>{ const t=state.tasks.find(x=>x.id===window._ficheIaId); return t&&t.typeStructureId; })(),h3:(document.querySelector('#modalBody h3')||{}).textContent||''}));
 const fermer=async p=>{ await p.evaluate(()=>{ try{ closeModal(); }catch(e){} }); await p.waitForTimeout(150); };
 const dbl=async(p,id)=>{ const ev=(t)=>ligne(p,id).evaluate((e,t)=>{ e.scrollIntoView({block:'center'}); e.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,view:window,detail:t==='dblclick'?2:1})); },t); await ev('click'); await p.waitForTimeout(650); await ev('dblclick'); await p.waitForTimeout(700); };

 /* ---------- ESPACE BE ---------- */
 for(const [w,h] of [[1180,820],[1024,800],[820,1000],[600,900],[390,844],[360,800],[844,390]].filter(x=>!process.env.W||String(x[0])===process.env.W)){
  const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); localStorage.setItem('pj_mode','"exe"'); }catch(e){} });
  await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
  await p.goto(URL_); await p.waitForTimeout(1600); await prep(p);
  const L='BE '+w+' : '; if(process.env.DBG) p.on('console',m=>{ if(/introuvable|Error|erreur/i.test(m.text())&&!/Supabase|sync/.test(m.text())) console.log('C:',m.text().slice(0,200)); });
  ok(await p.evaluate(()=>pilotageType()==='bureau_etudes'),L+'projet BE');
  ok(await p.evaluate(()=>document.querySelectorAll('#pjDb tr[data-id]').length===6),L+'6 ouvrages listés');
  /* poteau : proposition puis fiche Poteau avec valeurs lues */
  await dbl(p,'T1'); let s=await etat(p);
  ok(s.ouv&&s.dlg,L+'poteau non rattaché : proposition affichée (pas de rattachement silencieux)');
  ok(await p.evaluate(()=>!state.tasks[0].typeStructureId),L+'rien n’est enregistré avant l’accord');
  ok(await p.evaluate(()=>/Poteau/.test(document.querySelector('#modalBody .pgBeDlg').textContent)&&/donnée/.test(document.querySelector('#modalBody .pgBeDlg').textContent)),L+'la proposition nomme le module et les données manquantes');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pgBeDlg button')].every(x=>x.getBoundingClientRect().height>=43.5&&x.getBoundingClientRect().width>=43.5)),L+'boutons ≥ 44 px');
  ok(await p.evaluate(()=>/Fermer/.test(document.querySelector('#modalBody .pgBeDlg').textContent)&&!/👁/.test(document.getElementById('modalBody').innerHTML)),L+'bouton Fermer, aucun œil');
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),L+'pas de défilement horizontal');
  await p.click('#modalBody .pgBeDlg [data-be="ok"]'); await p.waitForTimeout(900); s=await etat(p);
  ok(s.ouv&&s.esp==='BE'&&s.dimRoot&&!s.dlg,L+'poteau : la fiche de dimensionnement s’ouvre (espace BE)');
  ok(await p.evaluate(()=>{ const t=state.tasks[0]; const ts=L_typesStructure().find(x=>x.id===t.typeStructureId); return !!ts&&ts.nom==='Poteaux & structures verticales'; }),L+'poteau rattaché au type Poteaux');
  ok(await p.evaluate(()=>{ const d=state.tasks[0].dimPT; return !!d&&Math.abs(+d.L_m-3)<1e-6&&Math.abs(+d.b_cm-40)<1e-6&&+d.h_cm===40&&d.classeGlobale==='C30/37'; }),L+'valeurs lues de la maquette écrites (L=3 m, 40×40, C30/37)');
  ok(/Donn[ée]es manquantes/.test(s.note)&&/Effort normal N/.test(s.note),L+'données manquantes visibles dans la fiche (Effort normal N) : '+s.note.slice(0,80));
  ok(await p.evaluate(()=>!!document.querySelector('#modalBody .pgEspW[data-pg-esp="EG"]')),L+'bouton secondaire vers la fiche d’ouvrage classique');
  if(w===1180){ /* bouton secondaire */
   await p.click('#modalBody .pgEspW[data-pg-esp="EG"] .pgEspIB'); await p.waitForTimeout(700); s=await etat(p);
   ok(s.ouv&&s.esp==='EG'&&!s.dimRoot&&!s.dlg,L+'bouton secondaire : fiche d’ouvrage classique');
  }
  await fermer(p);
  /* ouvrage déjà rattaché : ouverture directe */
  if(process.env.DBG) await p.evaluate(()=>{ window.__c=[]; const o=window.openTaskDetail; window.openTaskDetail=function(id,op){ window.__c.push(id+':'+JSON.stringify(op)+':'+window.__fichePermit+':'+pgIsDimTask(id)+':'+pgEspaceResolu(id,op)); return o.apply(this,arguments); }; });
  await dbl(p,'T1'); s=await etat(p); if(process.env.DBG) console.log(JSON.stringify(await p.evaluate(()=>window.__c))); ok(s.ouv&&s.esp==='BE'&&s.dimRoot&&!s.dlg,L+'poteau déjà rattaché : fiche de dimensionnement directe '+JSON.stringify(s)); await fermer(p);
  /* voile */
  await dbl(p,'T2'); s=await etat(p); ok(s.dlg&&/Voile/.test(await p.evaluate(()=>document.querySelector('#modalBody .pgBeDlg').textContent)),L+'voile : proposition Voile');
  await p.click('#modalBody .pgBeDlg [data-be="ok"]'); await p.waitForTimeout(900); s=await etat(p);
  ok(s.esp==='BE'&&s.dimRoot,L+'voile : fiche de dimensionnement'); ok(await p.evaluate(()=>{ const d=state.tasks[1].dimVL; return !!d&&+d.e_cm===20&&Math.abs(+d.Lv_m-5)<1e-6&&Math.abs(+d.Hv_m-2.8)<1e-6; }),L+'voile : e=20 cm, L=5 m, H=2,8 m'); await fermer(p);
  /* semelle */
  await dbl(p,'T3'); s=await etat(p); ok(s.dlg&&/Semelle/.test(await p.evaluate(()=>document.querySelector('#modalBody .pgBeDlg').textContent)),L+'semelle : proposition Semelle');
  await p.click('#modalBody .pgBeDlg [data-be="ok"]'); await p.waitForTimeout(900); s=await etat(p); ok(s.esp==='BE'&&s.dimRoot,L+'semelle : fiche de dimensionnement'); await fermer(p);
  /* plafond : pas de module */
  await dbl(p,'T4'); s=await etat(p);
  ok(s.ouv&&!s.dlg&&s.esp==='EG'&&!s.dimRoot,L+'plafond : fiche d’ouvrage classique (rien ne casse)');
  ok(/Pas de fiche de dimensionnement pour ce type/.test(s.note),L+'plafond : message clair « Pas de fiche de dimensionnement pour ce type »');
  ok(await p.evaluate(()=>!state.tasks[3].typeStructureId),L+'plafond : aucun type posé');
  await fermer(p);
  /* élément ambigu : choix demandé */
  await dbl(p,'T5'); s=await etat(p); ok(s.dlg&&await p.evaluate(()=>document.querySelectorAll('#modalBody .pgBeDlg [data-be="ts"]').length>=5),L+'élément ambigu : choix du module proposé');
  ok(await p.evaluate(()=>!state.tasks[4].typeStructureId),L+'ambigu : rien n’est deviné'); await p.click('#modalBody .pgBeDlg [data-be="fermer"]'); await p.waitForTimeout(200); ok(!(await ouv(p)),L+'Fermer ferme la proposition');
  /* ouvrage saisi sans type : choix, puis fiche d'ouvrage possible */
  await dbl(p,'T6'); s=await etat(p); ok(s.dlg,L+'sans type : choix demandé');
  await p.click('#modalBody .pgBeDlg [data-be="eg"]'); await p.waitForTimeout(700); s=await etat(p); ok(s.ouv&&s.esp==='EG'&&!s.dimRoot,L+'« Ouvrir la fiche d’ouvrage » : fiche classique'); await fermer(p);
  await dbl(p,'T6'); await p.click('#modalBody .pgBeDlg [data-ts]:nth-child(1)'); await p.waitForTimeout(900); s=await etat(p); ok(s.esp==='BE'&&s.dimRoot,L+'choix d’un type : fiche de dimensionnement'); await fermer(p);
  ok(errs.length===0,L+'aucune erreur de page : '+errs.join('|'));
  await ctx.close();
 }
 /* tactile : double-tap */
 { const ctx=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'}), p=await ctx.newPage();
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); localStorage.setItem('pj_mode','"exe"'); }catch(e){} });
  await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort()); await p.goto(URL_); await p.waitForTimeout(1600); await prep(p);
  await ligne(p,'T1').scrollIntoViewIfNeeded(); const bb=await ligne(p,'T1').boundingBox(); await p.touchscreen.tap(bb.x+bb.width/2,bb.y+bb.height/2); await p.waitForTimeout(120); await p.touchscreen.tap(bb.x+bb.width/2,bb.y+bb.height/2); await p.waitForTimeout(700);
  ok((await etat(p)).dlg,'tactile : double-tap = proposition du module'); await ctx.close(); }

 /* ---------- ESPACE EG : inchangé ---------- */
 for(const type of ['entreprise_generale','nettoyage']){
  const ctx=await b.newContext({viewport:{width:1180,height:820},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(t=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:t,mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); localStorage.setItem('pj_mode','"exe"'); }catch(e){} },type);
  await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort()); await p.goto(URL_); await p.waitForTimeout(1600); await prep(p);
  for(const id of ['T1','T4','T6']){ await dbl(p,id); const s=await etat(p); ok(s.ouv&&!s.dlg&&s.esp==='EG'&&!s.dimRoot&&!/Pas de fiche de dimensionnement/.test(s.note),type+' '+id+' : fiche d’ouvrage classique, aucune proposition ni message'); ok(await p.evaluate(i=>!state.tasks.find(x=>x.id===i).typeStructureId,id),type+' '+id+' : rien n’est rattaché'); await fermer(p); }
  ok(errs.length===0,type+' : aucune erreur de page : '+errs.join('|')); await ctx.close();
 }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
