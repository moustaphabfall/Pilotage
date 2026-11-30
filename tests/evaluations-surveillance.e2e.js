/* Test navigateur de la surveillance des élèves sans note (base simulée).
   Lancer : node tests/evaluations-surveillance.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w){
  const p=await b.newPage({viewport:{width:w,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.goto(URL_); await p.waitForTimeout(1300);
  await p.evaluate(()=>{ window.paIsAdmin=()=>true; window.PILOTAGE_USER={id:'t',nom:'Formateur'};
   state.sessionsFormation=[{id:'S1',nom:'Session test',eleveIds:['u1','u2','u3'],dateDebut:'2020-01-01T00:00',dateFin:'2099-01-01T00:00'}];
   state.evaluations=[{id:'QA',sessionId:'S1',nom:'Questionnaire',dateDepot:'2026-01-01',questions:[{id:'q0',type:'ouverte_longue',texte:'Dites.',statut:'accepte',corrige:{texte:'SECRET-ATTENDU'}}],questionnaire:{valide:true},soumissions:[]}];
   const EF=window.EvalFlux, e=EF.creer({sessionId:'S1',titre:'Contrôle final',questionnaireIds:['QA']}); state.evalSessions=[e]; const iso=new Date().toISOString(); EF.envoyer(e,['u1','u2','u3'],state,iso); EF.debuter(e,'u1',iso); EF.soumettre(e,'u1','QA',{q0:'Ma réponse'},iso); EF.cloturer(e,iso); EF.recevoir(e); e.bareme='20'; state.evalPrive={corrections:{}}; EF.privEv(state.evalPrive,e.id,true).u1={note:15,mode:'20',commentaire:'Bien',corr:{}}; EF.majCorrigee(e,state.evalPrive); persist();
   window.NOMS={u1:'Alice',u2:'Bob',u3:'Chloé'}; });
  return {p,errs};
 }
 const okAlerte=async p=>{ await p.evaluate(()=>{ const o=document.getElementById('miniPromptOverlay'), b=document.getElementById('miniPromptOkBtn'); if(o&&b&&getComputedStyle(o).display!=='none') b.click(); }); await p.waitForTimeout(250); };
 const nonAlerte=async p=>{ await p.evaluate(()=>{ const c=document.getElementById('miniPromptCancelBtn'); if(c) c.click(); }); await p.waitForTimeout(250); };
 const comme=(p,id,adm)=>p.evaluate(([id,adm])=>{ window.PILOTAGE_USER={id:id,nom:'x'}; window.paIsAdmin=()=>adm; window.PILOTAGE_PROJET=Object.assign({},window.PILOTAGE_PROJET,{fonction:adm?'Formateur':'Élève stagiaire'}); },[id,adm]);
 const st=p=>p.evaluate(()=>state.evalSessions[0].statut);
 let {p,errs}=await neuf(1100);
 ok((await st(p))==='corrigee','correction terminée : Corrigée');
 /* envoi des notes : 2 élèves sans note signalés, mis en surveillance */
 await p.evaluate(()=>evlUi.evalsAdmin('S1')); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>/2 élève\(s\) en surveillance/.test(document.querySelector('.evlRoot').innerText)&&!!document.querySelector('.evlChipSv')),'liste des évaluations : mention « 2 élève(s) en surveillance » et pastille');
 ok(await p.evaluate(()=>/Corrigée/.test(document.querySelector('.evlSt').innerText)),'statut Corrigée');
 await p.evaluate(()=>{ document.querySelector('[data-evl="ef_corriger"]').click(); }); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>/Élèves sans note/.test(document.querySelector('.evlRoot').innerText)),'écran de correction : liste « Élèves sans note »');
 ok(await p.evaluate(()=>document.querySelectorAll('.evlRoot [data-evl="ef_retrait"]').length===2),'un bouton de retrait par élève surveillé');
 await p.click('[data-evl="ef_publier"]'); await p.waitForTimeout(200); ok(await p.evaluate(()=>/2 élève\(s\) n’ont pas de note/.test(document.getElementById('miniPromptMsg').textContent)),'confirmation : élèves sans note annoncés'); await okAlerte(p);
 ok((await st(p))==='corrigee','après l’envoi : toujours Corrigée (pas Notes envoyées complet)');
 ok(await p.evaluate(()=>!!state.evalSessions[0].copies.u1.resultat&&!state.evalSessions[0].copies.u2.resultat),'seule la note de l’élève noté est partie');
 /* note tardive : sortie de la surveillance + envoi après confirmation */
 await p.evaluate(()=>{ document.querySelectorAll('.evlRoot [data-evl="ef_copie"]')[1].click(); }); await p.waitForTimeout(250);
 await p.fill('#efNote','11'); await p.fill('#efCom','Rattrapage réussi'); await p.click('[data-evl="ef_noter"]'); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>/Envoyer maintenant sa note/.test(document.getElementById('miniPromptMsg').textContent)),'proposition d’envoyer la note tardive'); await okAlerte(p); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>{ const c=state.evalSessions[0].copies; const k=Object.keys(c).filter(x=>c[x].resultat&&c[x].resultat.commentaire==='Rattrapage réussi'); return k.length===1&&!c.u3.resultat; }),'note tardive envoyée à son élève seulement');
 ok(await p.evaluate(()=>EvalFlux.surveillance(state.evalSessions[0],state.evalPrive).length===1),'l’élève noté sort de la surveillance');
 ok((await st(p))==='corrigee','un élève reste surveillé : toujours Corrigée');
 /* refuser l'envoi immédiat : bouton « Envoyer cette note » */
 /* retrait manuel : motif obligatoire */
 await p.evaluate(()=>{ document.querySelector('.evlRoot [data-evl="ef_retrait"]').click(); }); await p.waitForTimeout(250);
 await p.click('[data-evl="ef_retrait_ok"]'); ok(await p.evaluate(()=>!document.getElementById('efE').hidden&&/motif/i.test(document.getElementById('efE').textContent)),'motif obligatoire');
 await p.fill('#efMotif','Dispensé'); await p.click('[data-evl="ef_retrait_ok"]'); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>EvalFlux.surveillance(state.evalSessions[0],state.evalPrive).length===0),'retrait : plus personne en surveillance');
 ok((await st(p))==='notes_envoyees','statut final : Notes envoyées (complet)');
 ok(await p.evaluate(()=>/Retirés de la surveillance/.test(document.querySelector('.evlRoot').innerText)&&/Dispensé/.test(document.querySelector('.evlRoot').innerText)&&/\d{2}\/\d{2}\/\d{4}/.test(document.querySelector('.evlRoot').innerText)),'trace du retrait : motif et date');
 /* remise en surveillance */
 await p.evaluate(()=>{ document.querySelector('.evlRoot [data-evl="ef_reprendre"]').click(); }); await p.waitForTimeout(300); ok((await st(p))==='corrigee'&&await p.evaluate(()=>EvalFlux.surveillance(state.evalSessions[0],state.evalPrive).length===1),'remise en surveillance : Corrigée de nouveau');
 /* compteur par session */
 ok(await p.evaluate(()=>__beEvalApi.counts(state.sessionsFormation[0]).sansNote===1),'compteur « élèves sans note » par session');
 /* vue élève : aucune trace */
 for(const u of ['u1','u2','u3']){ await comme(p,u,false); await p.evaluate(()=>{ document.getElementById('modalBody').innerHTML=''; __beEvalApi.eleve('S1'); }); await p.waitForTimeout(250);
  ok(await p.evaluate(()=>!/surveill|retrait|motif|dispens|sans note/i.test(document.getElementById('modalBody').innerText)),'élève '+u+' : aucune trace de surveillance'); }
 await comme(p,'u3',false); await p.evaluate(()=>{ __beEvalApi.eleve('S1'); }); await p.waitForTimeout(200); ok(await p.evaluate(()=>!/note disponible/i.test(document.getElementById('modalBody').innerText)),'élève sans note : aucune note, aucun message de surveillance');
 await comme(p,'u2',false); await p.evaluate(()=>{ __beEvalApi.eleve('S1'); }); await p.waitForTimeout(200); ok(await p.evaluate(()=>/11 \/ 20/.test(document.getElementById('modalBody').innerText)),'élève rattrapé : sa note est visible');
 ok(errs.length===0,'aucune erreur de page '+errs.join('|')); await p.close();
 /* note tardive : bouton « Envoyer cette note » quand on refuse l'envoi immédiat */
 ({p,errs}=await neuf(1100)); await p.evaluate(()=>{ EvalFlux.envoyerNotes(state.evalSessions[0],state.evalPrive,new Date().toISOString()); evlUi.evalsAdmin('S1'); }); await p.waitForTimeout(250);
 await p.evaluate(()=>{ document.querySelector('[data-evl="ef_corriger"]').click(); }); await p.waitForTimeout(250); await p.evaluate(()=>{ document.querySelectorAll('.evlRoot [data-evl="ef_copie"]')[1].click(); }); await p.waitForTimeout(250);
 await p.fill('#efNote','12'); await p.click('[data-evl="ef_noter"]'); await p.waitForTimeout(300); await nonAlerte(p); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>/Envoyer cette note/.test(document.querySelector('.evlRoot').innerText)),'« Envoyer cette note » disponible si l’envoi immédiat est reporté');
 await p.evaluate(()=>{ document.querySelector('.evlRoot [data-evl="ef_envoyer_un"]').click(); }); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>{ const c=state.evalSessions[0].copies; return Object.keys(c).filter(x=>c[x].resultat&&c[x].resultat.note===12).length===1; }),'note envoyée par le bouton'); ok(errs.length===0,'aucune erreur de page (bouton) '+errs.join('|')); await p.close();
 /* ---------- téléphone, tablette, bureau ---------- */
 for(const w of [390,820,1100]){
  ({p,errs}=await neuf(w)); await p.evaluate(()=>{ EvalFlux.envoyerNotes(state.evalSessions[0],state.evalPrive,new Date().toISOString()); EvalFlux.retirerSurveillance(state.evalSessions[0],state.evalPrive,'u3','Absence justifiée avec un motif assez long pour tester la largeur',new Date().toISOString()); evlUi.evalsAdmin('S1'); }); await p.waitForTimeout(250);
  const mes=()=>p.evaluate(()=>{ const m=document.getElementById('modalBody'); return [document.documentElement.scrollWidth<=innerWidth, m.scrollWidth<=m.clientWidth+1]; });
  let r=await mes(); ok(r[0]&&r[1],'liste sans défilement horizontal à '+w);
  await p.evaluate(()=>{ document.querySelector('[data-evl="ef_corriger"]').click(); }); await p.waitForTimeout(250); r=await mes(); ok(r[0]&&r[1],'correction avec surveillance sans défilement horizontal à '+w);
  ok(await p.evaluate(()=>[...document.querySelectorAll('.evlRoot [data-evl]')].every(b=>{ const k=b.getBoundingClientRect(); return k.width>=44&&k.height>=44; })),'cibles de 44 px à '+w);
  await p.evaluate(()=>{ document.querySelector('.evlRoot [data-evl="ef_retrait"]').click(); }); await p.waitForTimeout(250); r=await mes(); ok(r[0]&&r[1],'fenêtre de retrait sans défilement horizontal à '+w);
  ok(errs.length===0,'aucune erreur de page à '+w+' '+errs.join('|')); await p.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
