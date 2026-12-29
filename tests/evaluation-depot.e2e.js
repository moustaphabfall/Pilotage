/* Test navigateur : dépôt direct d'un questionnaire dans la fiche « Créer une évaluation » (aucun réseau : l'appel IA est un double).
   Lancer : node tests/evaluation-depot.e2e.js   (nécessite playwright et chromium) */
const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const LEC={message:'deux questions lues',questions:[
 {type:'qcm_unique',enonce:'Quel outil compacte le béton ?',propositions:['Le vibreur','La truelle','Le niveau'],corrige:0,points:2},
 {type:'vrai_faux',enonce:'Le coffrage doit être humidifié.',corrige:true}]};
const TXT=Buffer.from('1. Quel outil compacte le béton ? A) Le vibreur B) La truelle C) Le niveau\n2. Le coffrage doit être humidifié. Vrai ou faux ?\n','utf8');
const SHOTS=process.env.SHOTS||'';
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1200);
  await p.evaluate(()=>{ window.paIsAdmin=()=>true; window.PILOTAGE_USER={id:'u1',nom:'Élève Un'}; window.__corps=[]; window.__mode='ok';
   state.sessionsFormation=[{id:'S1',nom:'Session test',eleveIds:['u1'],dateDebut:'2020-01-01T00:00',dateFin:'2099-01-01T00:00'}];
   window.dimIaCall=function(c){ window.__corps.push(JSON.parse(JSON.stringify(c))); if(window.__mode==='boom') return Promise.reject(new Error('réseau')); if(window.__mode==='attente') return new Promise(function(r){ window.__lib=function(){ r({resp:{ok:true,status:200},j:{data:window.__lec}}); }; }); return Promise.resolve({resp:{ok:true,status:200},j:{data:window.__lec}}); }; });
  await p.evaluate(l=>{ window.__lec=l; },LEC);
  return {p,errs};
 }
 const fiche=async(p)=>{ await p.evaluate(()=>evlUi.evalsAdmin('S1')); await p.click('[data-evl="ef_nouvelle"]'); await p.waitForTimeout(150); };
 const dep=(p,nom)=>p.setInputFiles('#efDepF',{name:nom||'controle.txt',mimeType:'text/plain',buffer:TXT});
 let {p,errs}=await neuf(390);
 /* absence des anciens boutons « Questionnaire(s) » et du bloc d'attente */
 ok(await p.evaluate(()=>!document.querySelector('[data-evm]')&&!document.getElementById('be-ses-ov-evm')),'plus de bouton Questionnaires séparé');
 await fiche(p);
 const txt=await p.evaluate(()=>document.querySelector('.evlRoot').innerText);
 ok(!/Questionnaires \(validés\)/.test(txt)&&!/Aucun questionnaire validé/.test(txt),'ancien bloc et ancien message supprimés');
 ok(/Déposer un questionnaire/.test(txt),'bouton Déposer un questionnaire dans la fiche');
 ok(await p.evaluate(()=>{ const r=document.querySelector('[data-evl="ef_dep"]').getBoundingClientRect(); return r.width>=44&&r.height>=44; }),'cible ≥ 44 px');
 /* titre requis, puis sans questionnaire */
 await p.fill('#efT','Évaluation dépôt'); await p.click('[data-evl="ef_save"]'); ok(await p.evaluate(()=>/Déposez un questionnaire/.test(document.getElementById('efE').textContent)),'questionnaire requis');
 /* dépôt, attente, stabilité */
 await p.evaluate(()=>{ window.__mode='attente'; });
 const h0=await p.evaluate(()=>document.getElementById('efDep').getBoundingClientRect().height);
 await dep(p); await p.waitForTimeout(600);
 ok(await p.evaluate(()=>/controle\.txt/.test(document.getElementById('efDep').innerText)&&/en cours|lit le document|Lecture/.test(document.getElementById('efDep').innerText)),'nom du fichier et état en cours');
 ok(await p.evaluate(()=>document.querySelector('[data-evl="ef_dep_retirer"]').disabled),'retrait bloqué pendant la transformation');
 await p.click('[data-evl="ef_save"]'); ok(await p.evaluate(()=>/en cours/.test(document.getElementById('efE').textContent)),'enregistrer refusé pendant la transformation');
 const pos1=await p.evaluate(()=>document.getElementById('efD').getBoundingClientRect().top);
 await p.evaluate(()=>window.__lib()); await p.waitForTimeout(600);
 ok(await p.evaluate(()=>/2 question\(s\) prêtes/.test(document.getElementById('efDep').innerText)),'questions prêtes');
 const corps=await p.evaluate(()=>window.__corps.slice(-1)[0]);
 ok(corps&&corps.mode==='evaluation_questions'&&corps.sources.length===1&&/vibreur/.test(corps.sources[0].texte),'le texte du fichier est envoyé à l’IA');
 ok(await p.evaluate(()=>(window.__evTemp||[]).length===0),'copies temporaires effacées');
 /* voir le document déposé (avant l'enregistrement) */
 ok(await p.evaluate(()=>{ const b=document.querySelector('#efDep [data-evl="ef_dep_voir"]'); if(!b) return false; const r=b.getBoundingClientRect(); return r.width>=44&&r.height>=44&&!!b.querySelector('svg path[d^="M3 7V3h4"]'); }),'bouton Voir (quatre crochets, ≥ 44 px) après le dépôt');
 await p.click('#efDep [data-evl="ef_dep_voir"]'); await p.waitForTimeout(500);
 ok(await p.evaluate(()=>!!document.getElementById('ciaView')&&/controle\.txt/.test(document.getElementById('ciaView').innerText)),'fenêtre d’aperçu ouverte');
 await p.click('#ciaView [data-cv="x"]'); await p.waitForTimeout(200); ok(await p.evaluate(()=>!document.getElementById('ciaView')),'aperçu fermé par Fermer');
 ok(await p.evaluate(()=>document.getElementById('efT').value==='Évaluation dépôt'&&!!document.getElementById('efDep')),'fiche intacte après l’aperçu');
 /* relecture repliée par défaut, ouverte puis fermée */
 ok(await p.evaluate(()=>!document.querySelector('.evlDepRev')),'relecture repliée par défaut');
 await p.click('[data-evl="ef_dep_relire"]'); ok(await p.evaluate(()=>document.querySelectorAll('.evlDepRev .evlQ').length===2),'relecture : deux questions');
 if(SHOTS){ await p.screenshot({path:path.join(SHOTS,'depot-390-relecture.png')}); }
 await p.evaluate(()=>document.querySelector('.evlDepRev [data-evl="ef_dep_relire"]').click()); ok(await p.evaluate(()=>!document.querySelector('.evlDepRev')),'Fermer replie la relecture');
 ok(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1),'pas de défilement horizontal à 390');
 /* non validé : enregistrement refusé */
 await p.click('[data-evl="ef_save"]'); ok(await p.evaluate(()=>/Validez les questions/.test(document.getElementById('efE').textContent)),'validation requise');
 await p.click('#efDepHd [data-evl="ef_dep_toutvalider"]'); await p.click('#efDepHd [data-evl="ef_dep_valider"]'); ok(await p.evaluate(()=>/2 question\(s\) validée\(s\)/.test(document.getElementById('efDep').innerText)),'questions validées dans la même fenêtre');
 ok(await p.evaluate(()=>document.getElementById('efT').value==='Évaluation dépôt'),'le titre saisi est conservé');
 await p.click('[data-evl="ef_save"]'); await p.waitForTimeout(250);
 const r=await p.evaluate(()=>({f:state.evalSessions.map(e=>({t:e.titre,ids:e.questionnaireIds})),q:state.evaluations.map(e=>({id:e.id,v:e.questionnaire&&e.questionnaire.valide,n:(e.questions||[]).length,pj:e.pj&&e.pj.name}))}));
 ok(r.f.length===1&&r.f[0].ids.length===1&&r.q.length===1&&r.q[0].id===r.f[0].ids[0]&&r.q[0].v===true&&r.q[0].n===2&&r.q[0].pj==='controle.txt','évaluation créée, rattachée au questionnaire validé '+JSON.stringify(r));
 /* ancien flux : un questionnaire déjà validé reste proposé (replié) */
 await p.click('[data-evl="ef_nouvelle"]'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>document.getElementById('efAnc').hidden&&document.querySelectorAll('[data-efq]').length===1),'anciens questionnaires validés : repliés mais disponibles');
 await p.click('[data-evl="ef_dep_anc"]'); ok(await p.evaluate(()=>!document.getElementById('efAnc').hidden),'section dépliable');
 await p.fill('#efT','Seconde'); await p.click('[data-efq]'); await p.click('[data-evl="ef_save"]'); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>state.evalSessions.length===2&&state.evalSessions[1].questionnaireIds.length===1),'évaluation créée avec un questionnaire validé existant');
 /* annulation : pas d'orphelin ; erreur ; remplacement */
 await p.evaluate(()=>{ window.__mode='ok'; }); await p.click('[data-evl="ef_nouvelle"]'); await p.waitForTimeout(150);
 const avant=await p.evaluate(()=>state.evaluations.length);
 await dep(p,'autre.txt'); await p.waitForTimeout(600); ok((await p.evaluate(()=>state.evaluations.length))===avant+1,'questionnaire créé au dépôt');
 await p.click('[data-evl="ef_annuler"]'); await p.waitForTimeout(200); ok((await p.evaluate(()=>state.evaluations.length))===avant+1&&await p.evaluate(()=>!!state.evalBrouillons.S1),'Fermer : la fiche est gardée en brouillon');
 await p.click('[data-evl="ef_nouvelle"]'); await p.waitForTimeout(150); ok(await p.evaluate(()=>/Brouillon repris/.test(document.getElementById('efBrl').innerText)&&/autre\.txt/.test(document.getElementById('efDep').innerText)),'brouillon repris avec le fichier déposé');
 await p.click('[data-evl="ef_brl_suppr"]'); await p.click('#miniPromptOkBtn'); await p.waitForTimeout(200); ok((await p.evaluate(()=>state.evaluations.length))===avant&&await p.evaluate(()=>!state.evalBrouillons.S1),'Supprimer le brouillon : aucun questionnaire orphelin');
 await p.click('[data-evl="ef_annuler"]'); await p.waitForTimeout(200);
 await p.click('[data-evl="ef_nouvelle"]'); await p.waitForTimeout(150);
 await p.evaluate(()=>{ window.__mode='boom'; }); await dep(p); await p.waitForTimeout(600);
 ok(await p.evaluate(()=>/n’a pas abouti/.test(document.getElementById('efDep').innerText)&&/Remplacer le fichier/.test(document.getElementById('efDep').innerText)),'erreur claire avec remplacement');
 ok(await p.evaluate(()=>(window.__evTemp||[]).length===0),'copies temporaires effacées après échec');
 await p.evaluate(()=>{ window.__mode='ok'; }); await dep(p,'bon.txt'); await p.waitForTimeout(600);
 ok(await p.evaluate(()=>/bon\.txt/.test(document.getElementById('efDep').innerText)&&/prêtes/.test(document.getElementById('efDep').innerText)),'remplacement après erreur');
 await p.click('[data-evl="ef_dep_retirer"]'); ok(await p.evaluate(()=>/Aucun fichier déposé/.test(document.getElementById('efDep').innerText)),'retrait du fichier'); ok((await p.evaluate(()=>state.evaluations.length))===avant,'retrait : aucun orphelin');
 await p.evaluate(()=>{ window.__mode='ok'; }); await dep(p,'bon.txt'); await p.waitForTimeout(600);
 await p.click('[data-evl="ef_dep_relire"]'); ok(await p.evaluate(()=>!!document.querySelector('.evlDepRev [data-evl="ef_dep_voir"]')),'Voir le document aussi dans la relecture');
 await p.click('.evlDepRev [data-evl="ef_dep_voir"]'); await p.waitForTimeout(400); ok(await p.evaluate(()=>!!document.getElementById('ciaView')),'aperçu depuis la relecture'); await p.click('#ciaView [data-cv="x"]'); await p.evaluate(()=>document.querySelector('.evlDepRev [data-evl="ef_dep_relire"]').click());
 /* captures et largeurs */
 await dep(p,'bon.txt'); await p.waitForTimeout(600);
 for(const w of [360,390,600,820,1024,1180,1440]){ await p.setViewportSize({width:w,height:900}); await p.waitForTimeout(100); ok(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1&&document.querySelector('.evlRoot').scrollWidth<=document.querySelector('.evlRoot').clientWidth+1),'pas de défilement horizontal à '+w); if(SHOTS&&(w===390||w===1180)) await p.screenshot({path:path.join(SHOTS,'depot-'+w+'.png')}); }
 await p.setViewportSize({width:844,height:390}); await p.waitForTimeout(100); ok(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1),'pas de défilement horizontal à 844×390');
 /* arabe */
 await p.evaluate(()=>{ window.dimLang=()=>'ar'; }); await p.evaluate(()=>evlUi.evalsAdmin('S1')); ok(await p.evaluate(()=>/Bientôt disponible/.test(document.querySelector('.evlRoot').innerText)),'arabe : Bientôt disponible');
 ok(errs.length===0,'aucune erreur de page : '+errs.join('|'));
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
