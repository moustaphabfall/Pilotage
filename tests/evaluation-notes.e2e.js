/* Test navigateur : PDF du questionnaire visible + calcul direct des notes (total de l'évaluation, total de l'élève, saisie à la main).
   Aucun réseau. Lancer : node tests/evaluation-notes.e2e.js   (SHOTS=/dossier pour les captures) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SHOTS=process.env.SHOTS||'';
const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.goto(URL_); await p.waitForTimeout(1300);
  await p.evaluate(PNG=>{ window.paIsAdmin=()=>true; window.PILOTAGE_USER={id:'t',nom:'Formateur'};
   state.sessionsFormation=[{id:'S1',nom:'Session test',eleveIds:['u1','u2','u3'],dateDebut:'2020-01-01T00:00',dateFin:'2099-01-01T00:00'}];
   state.evaluations=[
    {id:'QA',sessionId:'S1',nom:'Sujet maçonnerie',dateDepot:'2026-01-01',pj:{name:'sujet.png',src:PNG},visibleEleves:true,questions:[
      {id:'q0',type:'ouverte_longue',texte:'Décrivez le coulage.',statut:'accepte',points:3},{id:'q1',type:'ouverte_courte',texte:'Quel ciment ?',statut:'accepte',points:5},{id:'q2',type:'ouverte_courte',texte:'Écartée',statut:'ecarte',points:9}],questionnaire:{valide:true},soumissions:[]},
    {id:'QB',sessionId:'S1',nom:'Sans fichier',dateDepot:'2026-01-01',visibleEleves:true,questions:[{id:'r0',type:'ouverte_courte',texte:'Vieille question',statut:'accepte'}],questionnaire:{valide:true},soumissions:[]}];
   const EF=window.EvalFlux, iso=new Date().toISOString();
   function mk(id,titre,qid){ const e=EF.creer({sessionId:'S1',titre:titre,questionnaireIds:[qid]}); e.id=id; EF.envoyer(e,['u1','u2','u3'],state,iso); EF.debuter(e,'u1',iso); const rep={}; rep[qid==='QA'?'q0':'r0']='Ma réponse'; EF.soumettre(e,'u1',qid,rep,iso); EF.cloturer(e,iso); EF.recevoir(e); e.bareme='20'; return e; }
   state.evalSessions=[mk('EVA','Contrôle PDF','QA'),mk('EVB','Ancienne évaluation','QB')];
   state.evalPrive={corrections:{}}; EF.privEv(state.evalPrive,'EVB',true).u1={note:13.5,mode:'20',maxTotal:4,commentaire:'ancien',corr:{}};
   persist(); window.NOMS={u1:'Alice',u2:'Bob',u3:'Chloé'}; },PNG);
  return {p,errs};
 }
 const val=(p,sel)=>p.evaluate(s=>document.querySelector(s).value,sel);
 const on=(p,id)=>p.evaluate(i=>document.getElementById(i).getAttribute('data-on'),id);
 const set=(p,sel,v)=>p.evaluate(([s,v])=>{ const i=document.querySelector(s); i.value=v; i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); },[sel,v]);
 const noscroll=(p,m)=>p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('.evlRoot, #modalBody')].every(x=>x.scrollWidth<=x.clientWidth+2)).then(r=>ok(r,m));
 const copie=async(p,id,eid)=>{ await p.evaluate(([i,e])=>evlUi.evalsAdmin('S1')||0,[id,eid]); await p.evaluate(([i,e])=>{ document.querySelector('[data-efid="'+i+'"] [data-evl="ef_corriger"]').click(); },[id,eid]); await p.waitForTimeout(200); await p.evaluate(e=>{ [...document.querySelectorAll('[data-evl="ef_copie"]')].filter(b=>b.getAttribute('data-id').split('|')[1]===e)[0].click(); },eid); await p.waitForTimeout(250); };
 let {p,errs}=await neuf(390);

 /* 1. PDF : fiche enseignant, correction, copie */
 await p.evaluate(()=>evlUi.evalsAdmin('S1')); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>!!document.querySelector('[data-efid="EVA"] [data-evl="ef_voirq"]')),'fiche : bouton Voir le questionnaire (avec fichier)');
 ok(await p.evaluate(()=>!document.querySelector('[data-efid="EVB"] [data-evl="ef_voirq"]')),'évaluation sans fichier : pas de bouton');
 await p.evaluate(()=>document.querySelector('[data-efid="EVA"] [data-evl="ef_voirq"]').click()); await p.waitForTimeout(500);
 ok(await p.evaluate(()=>!!document.getElementById('ciaView')&&/sujet\.png/.test(document.getElementById('ciaView').innerText)),'fiche : le questionnaire s’ouvre');
 await p.click('#ciaView [data-cv="x"]'); await p.waitForTimeout(200); ok(await p.evaluate(()=>!document.getElementById('ciaView')),'fiche : Fermer ferme le visionneur');
 await p.evaluate(()=>document.querySelector('[data-efid="EVA"] [data-evl="ef_corriger"]').click()); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>{ const b=document.querySelector('.evlRoot [data-evl="ef_voirq"]'); if(!b) return false; const r=b.getBoundingClientRect(); return r.width>=44&&r.height>=44; }),'correction : bouton ≥ 44 px');
 ok(await p.evaluate(()=>/Total de l’évaluation : 8 points/.test(document.querySelector('.evlRoot').innerText)),'correction : total de l’évaluation = 3 + 5 (question écartée ignorée)');
 await p.evaluate(()=>document.querySelector('.evlRoot [data-evl="ef_voirq"]').click()); await p.waitForTimeout(400); ok(await p.evaluate(()=>!!document.getElementById('ciaView')),'correction : visionneur ouvert'); await p.click('#ciaView [data-cv="x"]'); await p.waitForTimeout(150);
 await p.evaluate(()=>[...document.querySelectorAll('[data-evl="ef_copie"]')].filter(b=>b.getAttribute('data-id')==='EVA|u1')[0].click()); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>!!document.querySelector('.evlRoot [data-evl="ef_voirq"]')),'copie : sujet à côté des notes');
 await p.evaluate(()=>document.querySelector('.evlRoot [data-evl="ef_voirq"]').click()); await p.waitForTimeout(400); ok(await p.evaluate(()=>!!document.getElementById('ciaView')),'copie : visionneur ouvert'); await p.click('#ciaView [data-cv="x"]'); await p.waitForTimeout(150);

 /* 2. totaux automatiques */
 ok((await val(p,'#efTM'))==='8','total de l’évaluation automatique = 8');
 const cf=await p.evaluate(()=>[...document.querySelectorAll('[data-cf="max"]')].map(i=>i.value)); ok(cf.join()==='3,5','max par question = points des questions : '+cf);
 await set(p,'[data-qid="q0"] [data-cf="obtenu"]','2'); await set(p,'[data-qid="q1"] [data-cf="obtenu"]','4');
 ok((await val(p,'#efTO'))==='6','total des notes = somme des points attribués (6)');
 ok((await val(p,'#efNote'))==='15','note sur 20 = 6/8 → 15');
 ok((await on(p,'efTOm'))==='0'&&(await on(p,'efTMm'))==='0','pas de repère « modifié à la main » en automatique');
 /* stabilité : le repère réserve sa place */
 const h0=await p.evaluate(()=>document.getElementById('efTO').closest('.evlFld').getBoundingClientRect().height);
 await set(p,'#efTO','7'); ok((await on(p,'efTOm'))==='1','repère « modifié à la main » affiché');
 const h1=await p.evaluate(()=>document.getElementById('efTO').closest('.evlFld').getBoundingClientRect().height); ok(Math.abs(h0-h1)<1,'aucun décalage quand le repère apparaît ('+h0+' / '+h1+')');
 ok((await val(p,'#efNote'))==='17,5','la saisie à la main remplace le calcul (7/8 → 17,5)');
 await set(p,'[data-qid="q1"] [data-cf="obtenu"]','5'); ok((await val(p,'#efTO'))==='7','le total saisi à la main reste quand une question change');
 if(SHOTS){ await p.screenshot({path:path.join(SHOTS,'notes-390-copie-manuel.png')}); }
 await p.click('[data-evl="ef_to_auto"]'); ok((await val(p,'#efTO'))==='7'&&(await on(p,'efTOm'))==='0','retour au calcul automatique (2 + 5 = 7)');
 await set(p,'[data-qid="q1"] [data-cf="obtenu"]','4'); ok((await val(p,'#efTO'))==='6','le calcul automatique suit de nouveau');
 await set(p,'#efTM','10'); ok((await on(p,'efTMm'))==='1'&&(await val(p,'#efNote'))==='12','total de l’évaluation modifié à la main : 6/10 → 12');
 await p.click('[data-evl="ef_tm_auto"]'); ok((await val(p,'#efTM'))==='8'&&(await val(p,'#efNote'))==='15','retour automatique du total de l’évaluation');
 /* enregistrement avec total élève manuel */
 await set(p,'#efTO','7'); await p.click('[data-evl="ef_noter"]'); await p.waitForTimeout(300);
 let r=await p.evaluate(()=>{ const P=state.evalPrive.corrections.EVA.u1; return {note:P.note,max:P.maxTotal,m:P.totObtMain,tm:state.evalSessions[0].totalMain}; });
 ok(r.note===17.5&&r.max===8&&r.m===7&&r.tm===undefined,'enregistré : note 17,5 sur 8, total élève manuel 7 '+JSON.stringify(r));
 await p.evaluate(()=>{ [...document.querySelectorAll('[data-evl="ef_copie"]')].filter(b=>b.getAttribute('data-id')==='EVA|u1')[0].click(); }); await p.waitForTimeout(250);
 ok((await val(p,'#efTO'))==='7'&&(await on(p,'efTOm'))==='1','le total manuel est relu à la réouverture');
 await p.click('[data-evl="ef_to_auto"]'); await p.click('[data-evl="ef_noter"]'); await p.waitForTimeout(300);
 r=await p.evaluate(()=>{ const P=state.evalPrive.corrections.EVA.u1; return {note:P.note,m:P.totObtMain}; }); ok(r.note===15&&r.m===undefined,'retour au calcul : champ manuel effacé, note recalculée (15) '+JSON.stringify(r));
 /* total d'évaluation manuel enregistré */
 await p.evaluate(()=>{ [...document.querySelectorAll('[data-evl="ef_copie"]')].filter(b=>b.getAttribute('data-id')==='EVA|u1')[0].click(); }); await p.waitForTimeout(250);
 await set(p,'#efTM','10'); await p.click('[data-evl="ef_calc"]'); await p.click('[data-evl="ef_noter"]'); await p.waitForTimeout(300);
 r=await p.evaluate(()=>({n:state.evalPrive.corrections.EVA.u1.note,tm:state.evalSessions[0].totalMain,mx:state.evalPrive.corrections.EVA.u1.maxTotal})); ok(r.tm===10&&r.mx===10&&r.n===12,'total de l’évaluation manuel : 10, note 12 '+JSON.stringify(r));
 /* statistiques et export utilisent la note finale */
 await p.evaluate(()=>{ state.evalSessions[0].absents='zero'; });
 const st=await p.evaluate(()=>{ const e=state.evalSessions[0]; return EvalFlux.stats(EvalFlux.notesDe(e,state.evalPrive)); }); ok(st.n===3&&st.min===0&&st.max===12,'statistiques : valeur finale + absents à 0 '+JSON.stringify(st));
 await p.evaluate(()=>{ state.evalSessions[0].absents='vide'; });
 const st2=await p.evaluate(()=>EvalFlux.stats(EvalFlux.notesDe(state.evalSessions[0],state.evalPrive))); ok(st2.n===1&&st2.moyenne===12,'absents : note vide, moyenne = note finale '+JSON.stringify(st2));

 /* 3. ancienne évaluation inchangée */
 await copie(p,'EVB','u1');
 ok((await val(p,'#efNote'))==='13,5','ancienne évaluation : note gardée à l’ouverture');
 await p.click('[data-evl="ef_noter"]'); await p.waitForTimeout(300);
 r=await p.evaluate(()=>{ const P=state.evalPrive.corrections.EVB.u1; return {note:P.note,m:P.totObtMain,tm:state.evalSessions[1].totalMain}; }); ok(r.note===13.5&&r.m===undefined&&r.tm===undefined,'ancienne évaluation : note 13,5 inchangée, aucun champ ajouté '+JSON.stringify(r));
 await p.evaluate(()=>evlUi.evalsAdmin('S1')); ok(await p.evaluate(()=>!document.querySelector('[data-efid="EVB"] [data-evl="ef_voirq"]')),'ancienne évaluation : pas de bouton sans fichier');

 /* 4. fiche : total de l'évaluation modifiable */
 await p.evaluate(()=>{ state.evalSessions[0].statut='brouillon'; }); await p.evaluate(()=>evlUi.evalsAdmin('S1')); await p.waitForTimeout(150);
 await p.evaluate(()=>document.querySelector('[data-efid="EVA"] [data-evl="ef_modifier"]').click()); await p.waitForTimeout(250);
 ok((await val(p,'#efTP'))==='10'&&(await on(p,'efTPm'))==='1','fiche : total manuel relu (10)');
 ok(await p.evaluate(()=>!!document.querySelector('#modalBody [data-evl="ef_voirq"]')),'fiche en modification : bouton Voir le questionnaire');
 await p.click('[data-evl="ef_tp_auto"]'); ok((await val(p,'#efTP'))==='8'&&(await on(p,'efTPm'))==='0','fiche : retour automatique = 8');
 await p.click('[data-evl="ef_save"]'); await p.waitForTimeout(250); ok(await p.evaluate(()=>state.evalSessions[0].totalMain===undefined),'fiche : total manuel effacé à l’enregistrement');
 await p.evaluate(()=>{ state.evalSessions[0].statut='cloturee'; });
 await p.evaluate(()=>evlUi.evalsAdmin('S1')); await p.click('[data-evl="ef_nouvelle"]'); await p.waitForTimeout(200);
 ok((await val(p,'#efTP'))===''&&(await on(p,'efTPm'))==='0','nouvelle fiche : total vide sans question');
 await p.click('[data-evl="ef_dep_anc"]'); await p.evaluate(()=>{ const c=document.querySelector('[data-efq="QA"]'); c.click(); }); ok((await val(p,'#efTP'))==='8','nouvelle fiche : le total suit les questionnaires choisis');
 await set(p,'#efTP','20'); ok((await on(p,'efTPm'))==='1','nouvelle fiche : saisie à la main');
 if(SHOTS){ await p.screenshot({path:path.join(SHOTS,'notes-390-fiche.png')}); }
 await p.click('[data-evl="ef_annuler"]');

 /* 5. côté élève */
 await p.evaluate(()=>{ window.PILOTAGE_USER={id:'u1',nom:'Alice'}; window.paIsAdmin=()=>false; window.PILOTAGE_PROJET=Object.assign({},window.PILOTAGE_PROJET,{fonction:'Élève stagiaire'}); state.evalSessions[0].statut='envoyee'; });
 await p.evaluate(()=>evlUi.recap('EVA')); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>{ const b=document.querySelector('.evlRoot [data-evl="ef_voirq"], #modalBody [data-evl="ef_voirq"]'); if(!b) return false; const r=b.getBoundingClientRect(); return r.width>=44&&r.height>=44; }),'élève : bouton Voir le questionnaire ≥ 44 px');
 await p.evaluate(()=>document.querySelector('#modalBody [data-evl="ef_voirq"]').click()); await p.waitForTimeout(400); ok(await p.evaluate(()=>!!document.getElementById('ciaView')),'élève : le questionnaire s’ouvre'); await p.click('#ciaView [data-cv="x"]'); await p.waitForTimeout(150); ok(await p.evaluate(()=>!document.getElementById('ciaView')),'élève : Fermer');
 await p.evaluate(()=>{ state.evaluations[0].visibleEleves=false; evlUi.recap('EVA'); }); await p.waitForTimeout(200); ok(await p.evaluate(()=>!document.querySelector('#modalBody [data-evl="ef_voirq"]')),'élève : questionnaire non destiné aux élèves → pas de bouton'); await p.evaluate(()=>{ state.evaluations[0].visibleEleves=true; });
 await p.evaluate(()=>{ window.PILOTAGE_USER={id:'u2',nom:'Bob'}; evlUi.jouer('EVA','QA'); }); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>!!document.querySelector('#modalBody [data-evl="ef_voirq"]')),'élève qui passe l’évaluation : bouton présent pendant les questions');
 if(SHOTS){ await p.screenshot({path:path.join(SHOTS,'notes-390-eleve.png')}); }
 ok(errs.length===0,'aucune erreur JS : '+errs.join('|'));
 await p.close();

 /* 6. largeurs */
 for(const [w,h] of [[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,900],[844,390]]){
  const q=await neuf(w,h); await copie(q.p,'EVA','u1');
  await set(q.p,'#efTO','7');
  await noscroll(q.p,'copie sans défilement horizontal à '+w+'×'+h);
  ok(await q.p.evaluate(()=>[...document.querySelectorAll('.evlRoot .evlIcB')].every(b=>{ const r=b.getBoundingClientRect(); return !r.width||(r.width>=43&&r.height>=43)||b.closest('.be-corr-q'); })),'cibles ≥ 44 px à '+w);
  if(SHOTS&&(w===390||w===1180)){ await q.p.screenshot({path:path.join(SHOTS,'notes-'+w+'-copie.png')}); }
  await q.p.evaluate(()=>{ state.evalSessions[0].statut='brouillon'; evlUi.evalsAdmin('S1'); document.querySelector('[data-efid="EVA"] [data-evl="ef_modifier"]').click(); }); await q.p.waitForTimeout(250);
  await noscroll(q.p,'fiche sans défilement horizontal à '+w+'×'+h);
  if(SHOTS&&(w===390||w===1180)){ await q.p.screenshot({path:path.join(SHOTS,'notes-'+w+'-fiche.png')}); }
  await q.p.close();
 }
 /* arabe */
 { const q=await neuf(390); await q.p.evaluate(()=>{ window.dimLang=()=>'ar'; }); await q.p.evaluate(()=>evlUi.evalsAdmin('S1')); ok(await q.p.evaluate(()=>/Bientôt disponible/.test(document.querySelector('.evlRoot')?document.querySelector('.evlRoot').innerText:document.body.innerText)),'arabe : Bientôt disponible'); await q.p.close(); }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
