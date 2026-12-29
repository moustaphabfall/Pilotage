/* Test navigateur : le bouton « 🤖 Dimensionner » de la barre de sélection (page des ouvrages du projet) donne toujours un retour clair
   (jamais de silence), ne reste jamais bloqué sur « ⏳ Dimensionnement… », ne lance pas deux calculs sur un double-clic,
   et ouvre la fiche d'un ouvrage incomplet (avant : refus silencieux de openTaskDetail).
   Lancer : node tests/dimensionner-bouton.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 const ctx=await b.newContext({viewport:{width:1180,height:820},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[];
 p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
 await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); localStorage.setItem('pj_mode','"exe"'); }catch(e){} });
 await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
 await p.goto(URL_); await p.waitForTimeout(1600);
 const ids=await p.evaluate(()=>{ const T=L_typesStructure(); const tid=nm=>(T.find(t=>t.nom===nm)||{}).id;
  state.typesMission=[{id:'TM1',nom:'Élaboration des plans d’exécution – structures en béton armé'}]; state.missions=[{id:'M1',client:'C',typeMissionId:'TM1',projet:'',ouvrages:[]}];
  const mk=(id,quoi,ts)=>({id:id,quoi:quoi,niveau:'RDC',etat:'afaire',pct:0,missionId:'M1',typeStructureId:ts});
  state.tasks=[mk('N0','Sans type'),mk('NX','Type inconnu','ZZZ'),mk('B1','Poutre vide',tid('Poutres & éléments horizontaux')),mk('P1','Poteau vide',tid('Poteaux & structures verticales')),
   mk('M2','Mixte sans module',tid('Poteaux mixtes acier-béton')),mk('S1','Métal sans module',tid('Structures métalliques')),mk('D1','Dalle vide',tid('Dalles, planchers & poinçonnement'))];
  try{ persist(); }catch(e){} renderAll(); window.pjOpenLib(); try{ window.beMissionOpen(state.missions[0]); const mid=window.pjDimLock&&window.pjDimLock(); if(mid){ state.tasks.forEach(t=>{ t.metierId=mid.id; }); persist(); renderAll(); } }catch(e){}
  return state.tasks.map(t=>t.id); });
 const rouvrir=async()=>{ await p.evaluate(()=>{ try{ window.pjOpenLib(); window.beMissionOpen(state.missions[0]); const mid=window.pjDimLock&&window.pjDimLock(); if(mid){ state.tasks.forEach(t=>{ t.metierId=mid.id; }); persist(); renderAll(); } }catch(e){} }); await p.waitForTimeout(800); await p.evaluate(()=>{ document.querySelectorAll('#notifLayer .nf').forEach(x=>x.remove()); try{ closeModal(); }catch(e){} }); await p.waitForTimeout(300); };
 await rouvrir();
 const msgs=()=>p.evaluate(()=>[...document.querySelectorAll('#notifLayer .nf-t')].map(x=>x.textContent).join(' || '));
 const vider=()=>p.evaluate(()=>{ document.querySelectorAll('#notifLayer .nf').forEach(x=>x.remove()); try{ closeModal(); }catch(e){} });
 const bouton=()=>p.evaluate(()=>{ const x=document.querySelector('#pjDb [data-seldim]'); return x?{txt:x.textContent,dis:x.disabled,h:x.getBoundingClientRect().height}:null; });
 async function cas(id,dbl){
  errs.length=0; await vider(); await p.waitForTimeout(100);
  if(!(await p.$('#pjDb tr[data-id="'+id+'"]'))){ await rouvrir(); }
  await p.evaluate(id=>{ const tr=document.querySelector('#pjDb tr[data-id="'+id+'"]'); (tr.querySelector('td[data-ted="tache"]')||tr).dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window})); },id);
  await p.waitForTimeout(200);
  const b0=await bouton(); if(!b0) return {sansBarre:true};
  ok(b0.h>=43.5,id+' : bouton ≥ 44 px ('+b0.h+')');
  await p.evaluate(dbl=>{ window.__nCalc=0; if(!window.__w){ window.__w=1; const o=window.pjDimensionnerSelection; window.pjDimensionnerSelection=function(i){ window.__nCalc++; return o.apply(this,arguments); }; } const x=document.querySelector('#pjDb [data-seldim]'); x.click(); if(dbl) x.click(); },!!dbl);
  await p.waitForTimeout(2500);
  return {msg:await msgs(), op:await p.evaluate(()=>document.getElementById('overlay').classList.contains('open')), b:await bouton(), nCalc:await p.evaluate(()=>window.__nCalc), errs:errs.slice()};
 }
 let r=await cas('N0'); ok(/pas de type connu/.test(r.msg),'sans type : message clair : '+r.msg); ok(!r.b,'sans type : barre refermée, bouton remis à zéro');
 r=await cas('NX'); ok(/pas de type connu/.test(r.msg),'type inconnu : message clair : '+r.msg);
 r=await cas('M2'); ok(/pas encore prévu pour le type/.test(r.msg),'type sans module : message clair : '+r.msg);
 r=await cas('S1'); ok(/pas encore prévu pour le type/.test(r.msg),'métallique sans module : message clair : '+r.msg);
 r=await cas('B1'); ok(r.op,'poutre sans données : la fiche s’ouvre'); ok(/attente de données/.test(r.msg),'poutre sans données : message : '+r.msg);
 r=await cas('P1'); ok(r.op||/dimensionné/.test(r.msg),'poteau : retour visible : '+r.msg); ok(!/ignoré \(hors type/.test(r.msg),'pas de message trompeur « ignoré » en plus');
 r=await cas('D1'); ok(r.op||r.msg.length>0,'dalle : retour visible');
 for(const id of ['N0','B1','M2']){ r=await cas(id,true); ok(r.nCalc===1,id+' : double-clic = un seul calcul ('+r.nCalc+')'); ok(r.msg.length>0||r.op,id+' : double-clic donne un retour'); ok(!r.b||(!/⏳/.test(r.b.txt)&&!r.b.dis),id+' : bouton jamais bloqué'); ok(r.errs.length===0,id+' : aucune erreur : '+r.errs.join(';')); }
 /* une exception dans le calcul : message clair, bouton débloqué */
 await vider(); await p.evaluate(()=>{ window.__oldPJ=window.pjDimensionnerSelection; window.pjDimensionnerSelection=async function(){ throw new Error('boum'); }; });
 if(!(await p.$('#pjDb tr[data-id="B1"]'))){ await rouvrir(); }
 await p.evaluate(()=>{ const tr=document.querySelector('#pjDb tr[data-id="B1"]'); (tr.querySelector('td[data-ted="tache"]')||tr).dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window})); }); await p.waitForTimeout(200);
 await p.evaluate(()=>document.querySelector('#pjDb [data-seldim]').click()); await p.waitForTimeout(1500);
 ok(/pas pu aller au bout/.test(await msgs()),'exception : message clair'); ok(!(await bouton()),'exception : bouton remis en état'); await p.evaluate(()=>{ window.pjDimensionnerSelection=window.__oldPJ; });
 ok(!(await p.evaluate(()=>/👁/.test(document.getElementById('pjDb').innerHTML))),'aucune icône œil');
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
