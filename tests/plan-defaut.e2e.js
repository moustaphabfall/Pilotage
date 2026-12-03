/* Test navigateur : plus aucun plan créé par défaut (ni plan d'architecture, ni plan de lot) ; plans vides hérités masqués ; état vide propre.
   Lancer : node tests/plan-defaut.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const p=await b.newPage({viewport:{width:1180,height:820}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{ try{ localStorage.setItem('planRender','vec'); }catch(e){} });
 await p.goto(URL_); await p.waitForTimeout(1500);
 await p.evaluate(()=>{ state.plans=[]; state.lotsProjet=[{id:'l1',nom:'Électricité',famille:'CET'},{id:'l2',nom:'Plomberie',famille:'CET'},{id:'l3',nom:'Gros œuvre',famille:'GO'},{id:'l4',nom:'Clos et couvert',famille:'CC'}]; if(!state.niveaux.length) state.niveaux=['R+0','R+1']; persist(); });
 /* l'initialisation des lots, du projet, des documents et de l'espace Plan ne crée aucun plan */
 await p.evaluate(()=>{ try{ ensureAutoDocs(); }catch(e){} try{ gedSyncPlans(); }catch(e){} try{ repNivActif(); }catch(e){} try{ ensureRdcPlan(); }catch(e){} try{ dbRenderDocs(); }catch(e){} });
 await p.evaluate(()=>{ planEspaceOuvrir(); }); await p.waitForTimeout(1500);
 ok(await p.evaluate(()=>state.plans.length===0),'nouveau projet avec lots : zéro plan créé ('+await p.evaluate(()=>state.plans.length)+')');
 ok(await p.evaluate(()=>!(state.docs||state.documents||[]).concat((typeof DOCS==='function'?DOCS():[])).some(d=>d.auto&&!d.fichier&&/^Plan/i.test(d.docType||''))),'aucun document « Plan … » grisé créé pour les lots');
 ok(await p.evaluate(()=>{ const v=document.getElementById('planVide'); return !!v&&/Aucun plan — déposez un plan/.test(v.innerText)&&!!v.querySelector('button'); }),'espace Plan sans plan : « Aucun plan — déposez un plan » et commande de dépôt');
 /* ancien plan par défaut, vide : masqué ; avec un ouvrage posé dessus : conservé */
 await p.evaluate(()=>{ state.plans=[{id:'PL-RDC',nom:'RDC — repérage',niveau:'R+0',w:2224,h:1121,src:'@rdc'}]; persist(); renderPlans(true); }); await p.waitForTimeout(800);
 ok(await p.evaluate(()=>plansVisibles().length===0&&planSelData().every(n=>n.plans?n.plans.length===0:true)&&state.plans.length===1),'plan par défaut vide hérité : ne s’affiche plus (mais n’est pas supprimé)');
 ok(await p.evaluate(()=>/Aucun plan — déposez un plan/.test(document.getElementById('plansWrap').innerText)),'état vide propre aussi avec ce plan hérité');
 await p.evaluate(()=>{ state.tasks.unshift(Object.assign(taskBase(nextTaskId(),'Prise','R+0',{}),{pos:{planId:'PL-RDC',x:.5,y:.5}})); persist(); renderPlans(true); }); await p.waitForTimeout(500);
 ok(await p.evaluate(()=>plansVisibles().length===1),'plan hérité portant un ouvrage : conservé');
 await p.evaluate(()=>{ state.plans=[{id:'PL-X',nom:'Mon plan',niveau:'R+0',w:800,h:600,src:'data:image/png;base64,AAAA'}]; persist(); renderPlans(true); });
 ok(await p.evaluate(()=>plansVisibles().length===1),'plan déposé par l’utilisateur : visible');
 ok(errs.length===0,'aucune erreur de page '+errs.join(' | '));
 await b.close(); console.log('plan-defaut : '+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
