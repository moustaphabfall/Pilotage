/* Test navigateur : la fiche d'ouvrage ne s'ouvre qu'au double-clic / double-tap / Entrée (base simulée, aucun réseau).
   Lancer : node tests/fiche-double-clic.e2e.js   (nécessite playwright et chromium) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,touch){
  const ctx=await b.newContext({viewport:{width:w,height:900},hasTouch:!!touch,isMobile:!!touch}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1300);
  await p.evaluate(()=>{
   state.projet={nom:'Résidence A'}; state.metiers=[{id:'m1',nom:'Gros œuvre'}];
   state.tasks=[{id:'T1',quoi:'Mur périphérique',niveau:'RDC',metierId:'m1',etat:'afaire',pct:0},{id:'T2',quoi:'Dalle haute',niveau:'RDC',metierId:'m1',etat:'encours',pct:40}];
   try{ persist(); }catch(_){ } try{ renderAll(); }catch(_){ }
   window.__n=0; const o=window.openTaskDetail; window.__ouvertes=[];
  });
  return {p,errs};
 }
 const ouverte=p=>p.evaluate(()=>!!(document.getElementById('overlay').classList.contains('open')&&document.querySelector('#modalBody .fiche-exp-bar')));
 const fermer=async p=>{ await p.evaluate(()=>closeModal()); await p.waitForTimeout(80); };
 let {p,errs}=await neuf(1100);
 /* appel direct sans geste : sans effet */
 await p.evaluate(()=>{ try{ openTaskDetail('T1'); }catch(e){} }); await p.waitForTimeout(150);
 ok(!(await ouverte(p)),'appel direct sans double-clic : la fiche ne s’ouvre pas');
 /* liens dans une liste : simple clic sans effet */
 await p.evaluate(()=>{ const d=document.createElement('div'); d.id='tstL'; d.style.cssText='position:fixed;left:10px;top:10px;z-index:99999;background:#fff;padding:20px'; d.innerHTML='<a href="#" id="tstA" onclick="event.preventDefault(); openTaskDetail(\'T1\')">lien T1</a> <div class="cr-item" id="tstB" onclick="openTaskDetail(\'T2\')">ligne T2</div><table><tr data-id="T1" id="tstR"><td>ligne data-id</td></tr></table><div id="tstX">autre</div>'; document.body.appendChild(d); });
 await p.click('#tstA'); await p.waitForTimeout(150); ok(!(await ouverte(p)),'simple clic sur un lien d’ouvrage : rien');
 await p.click('#tstB'); await p.waitForTimeout(150); ok(!(await ouverte(p)),'simple clic sur une ligne : rien');
 await p.click('#tstR'); await p.waitForTimeout(150); ok(!(await ouverte(p)),'simple clic sur une ligne data-id : rien');
 await p.dblclick('#tstX'); await p.waitForTimeout(150); ok(!(await ouverte(p)),'double-clic hors ouvrage : rien');
 /* double-clic */
 await p.dblclick('#tstB'); await p.waitForTimeout(500); ok(await ouverte(p),'double-clic sur une ligne : la fiche s’ouvre'); ok(await p.evaluate(()=>window._ficheIaId==='T2'),'bonne fiche (T2)');
 /* retour de sous-fenêtre : même fiche rouverte */
 await p.evaluate(()=>{ try{ openModal('<div id="sousF">sous-fenêtre</div>'); }catch(e){} }); await p.waitForTimeout(80);
 await p.evaluate(()=>{ closeModal(); openTaskDetail('T2'); }); await p.waitForTimeout(400); ok(await ouverte(p)&&await p.evaluate(()=>window._ficheIaId==='T2'),'retour de sous-fenêtre : la même fiche se rouvre');
 await p.evaluate(()=>{ closeModal(); openTaskDetail('T1'); }); await p.waitForTimeout(300); ok(!(await p.evaluate(()=>window._ficheIaId==='T1')),'autre ouvrage depuis une fiche refermée : pas ouvert');
 await fermer(p); await p.waitForTimeout(100);
 await p.evaluate(()=>{ try{ openTaskDetail('T2'); }catch(e){} }); await p.waitForTimeout(200); ok(!(await ouverte(p)),'après fermeture, appel direct : rien');
 /* clavier */
 await p.evaluate(()=>{ const e=document.getElementById('tstB'); e.tabIndex=0; e.focus(); }); await p.keyboard.press('Enter'); await p.waitForTimeout(400); ok(await ouverte(p),'Entrée sur un ouvrage sélectionné : ouvre');
 await fermer(p);
 /* double-clic sur un champ de saisie : rien */
 await p.evaluate(()=>{ const i=document.createElement('input'); i.id='tstI'; i.setAttribute('onclick',"openTaskDetail('T1')"); i.style.cssText='position:fixed;left:200px;top:200px;z-index:99999'; document.body.appendChild(i); });
 await p.dblclick('#tstI'); await p.waitForTimeout(200); ok(!(await ouverte(p)),'double-clic dans un champ : rien');
 /* ouverture automatique après création / mémorisée / lien profond */
 await p.evaluate(()=>{ try{ localStorage.setItem('pg_lastFiche','T1'); }catch(_){ } });
 await p.reload(); await p.waitForTimeout(1800); ok(!(await ouverte(p)),'dernière fiche mémorisée : plus rouverte au démarrage');
 ok(errs.length===0,'aucune erreur de page : '+errs.join('|'));
 await p.context().close();
 /* double-tap tactile */
 ({p,errs}=await neuf(390,true));
 await p.evaluate(()=>{ const d=document.createElement('div'); d.id='tstL'; d.style.cssText='position:fixed;left:10px;top:10px;width:300px;height:60px;z-index:99999;background:#fff'; d.setAttribute('onclick',"openTaskDetail('T1')"); d.textContent='ligne T1'; document.body.appendChild(d); });
 await p.tap('#tstL'); await p.waitForTimeout(700); ok(!(await ouverte(p)),'un seul tap : rien');
 await p.tap('#tstL'); await p.waitForTimeout(80); await p.tap('#tstL'); await p.waitForTimeout(500); ok(await ouverte(p),'double-tap : la fiche s’ouvre');
 ok(errs.length===0,'tactile : aucune erreur de page');
 await b.close();
 console.log(bad?('ECHECS : '+bad+' / '+n):('tous verts ('+n+')')); process.exit(bad?1:0);
})();
