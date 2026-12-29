/* Test navigateur : validation question par question, QCM proposés par l'IA, changement de type, brouillon automatique,
   bibliothèque d'évaluations, zone « Réponse » côté élève. Aucun réseau (l'appel IA est un double).
   Lancer : node tests/evaluation-biblio.e2e.js   (SHOTS=/dossier pour les captures) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const LEC={message:'lu',questions:[
 {type:'qcm_unique',enonce:'Quel outil compacte le béton ?',propositions:['Le vibreur','La truelle','Le niveau'],corrige:0,points:2},
 {type:'ouverte_courte',enonce:'Quel engin sert à malaxer ?',propositions:['La bétonnière','Le marteau'],points:1},
 {type:'ouverte_longue',enonce:'Décrivez la préparation d’un coulage.',corrige:'Nettoyer, coffrer, ferrailler.',points:3},
 {type:'vrai_faux',enonce:'Le coffrage doit être humidifié.',corrige:true,points:1}]};
const TXT=Buffer.from('1. Quel outil compacte le béton ?\n','utf8');
const SHOTS=process.env.SHOTS||'';
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1200);
  await p.evaluate(l=>{ window.paIsAdmin=()=>true; window.PILOTAGE_USER={id:'u1',nom:'Élève Un'}; window.__corps=[]; window.__lec=l;
   state.sessionsFormation=[{id:'S1',nom:'Session un',eleveIds:['u1'],dateDebut:'2020-01-01T00:00',dateFin:'2099-01-01T00:00'},{id:'S2',nom:'Session deux',eleveIds:['u1'],dateDebut:'2020-01-01T00:00',dateFin:'2099-01-01T00:00'}];
   window.dimIaCall=function(c){ window.__corps.push(c); return Promise.resolve({resp:{ok:true,status:200},j:{data:window.__lec}}); }; },LEC);
  return {p,errs};
 };
 const fiche=async(p,s)=>{ await p.evaluate(x=>evlUi.evalsAdmin(x),s||'S1'); await p.click('[data-evl="ef_nouvelle"]'); await p.waitForTimeout(150); };
 const dep=(p)=>p.setInputFiles('#efDepF',{name:'controle.txt',mimeType:'text/plain',buffer:TXT});
 const oui=async(p)=>{ await p.click('#miniPromptOkBtn'); await p.waitForTimeout(150); };
 const Q=(p)=>p.evaluate(()=>{ const e=state.evaluations[state.evaluations.length-1]; return JSON.parse(JSON.stringify(e.questions)); });
 const cnt=(p)=>p.evaluate(()=>document.querySelector('.evlCnt').innerText.trim());
 let {p,errs}=await neuf(390);
 const ancien=await p.evaluate(()=>{ state.evaluations=state.evaluations||[]; state.evaluations.push({id:'EVold',sessionId:'S1',nom:'Ancien',questions:[{id:'o1',type:'ouverte_longue',texte:'Décrire.',statut:'accepte',points:2}],questionnaire:{valide:true,source:'formulaire'},statut:'brouillon',soumissions:[]}); return JSON.stringify(state.evaluations[0]); });

 /* 1. IA : consigne QCM, question ouverte avec propositions = QCM */
 await fiche(p); await p.fill('#efT','Contrôle béton'); await dep(p); await p.waitForTimeout(700);
 const c0=await p.evaluate(()=>window.__corps[0]);
 ok(c0&&/qcm_unique/.test(c0.consigne)&&/qcm_multiple/.test(c0.consigne)&&/propositions/.test(c0.consigne)&&c0.consigne.length<=1500,'la demande à l’IA réclame des QCM (mélange de types)');
 let q=await Q(p); ok(q.length===4&&q[1].type==='qcm_unique'&&q[1].propositions.length===2,'une question ouverte accompagnée de propositions devient un QCM');
 ok(q.filter(x=>x.type==='qcm_unique'||x.type==='qcm_multiple').length===2,'mélange : deux QCM, une ouverte, un vrai/faux');

 /* 2. validation une par une */
 await p.click('[data-evl="ef_dep_relire"]');
 ok(await p.evaluate(()=>document.querySelectorAll('.evlDepRev .evlQ [data-evl="ef_q_valider"]').length===4),'un bouton Valider par question');
 ok(await cnt(p)==='0/4 validées','compteur 0/4 validées');
 ok(await p.evaluate(()=>[...document.querySelectorAll('.evlDepRev .evlQ')].every(c=>c.dataset.val==='0'&&getComputedStyle(c.querySelector('.evlVal')).visibility==='hidden')),'aucune validée au départ');
 await p.click('.evlQ:nth-child(1) [data-evl="ef_q_valider"]');
 ok(await cnt(p)==='1/4 validées'&&await p.evaluate(()=>{ const c=document.querySelector('.evlQ:nth-child(1)'); return c.dataset.val==='1'&&getComputedStyle(c.querySelector('.evlVal')).visibility==='visible'&&getComputedStyle(c.querySelector('[data-evl="ef_q_valider"]').closest('.evlBw')).display==='none'&&!!c.querySelector('[data-evl="ef_q_devalider"]'); }),'question 1 validée : état visible, compteur 1/4');
 ok((await Q(p))[0].validee===true,'état enregistré');
 await p.click('[data-evl="ef_dep_valider"]'); ok(/3 question\(s\) restent à valider/.test(await p.evaluate(()=>document.getElementById('efDep').innerText)),'Terminer refusé tant que tout n’est pas validé');
 await p.fill('.evlQ:nth-child(1) [data-f="points"]','4');
 ok(await cnt(p)==='0/4 validées'&&(await Q(p))[0].validee===false,'modifier une question validée la dé-valide');
 await p.click('.evlQ:nth-child(1) [data-evl="ef_q_valider"]'); await p.click('.evlQ:nth-child(1) [data-evl="ef_q_devalider"]'); ok(await cnt(p)==='0/4 validées','« Retirer la validation »');
 await p.fill('.evlQ:nth-child(1) [data-f="texte"]','   '); await p.click('.evlQ:nth-child(1) [data-evl="ef_q_valider"]');
 ok(await p.evaluate(()=>{ const m=document.querySelector('.evlQ:nth-child(1) .evlVe'); return !m.hidden&&/énoncé/.test(m.textContent); })&&await cnt(p)==='0/4 validées','énoncé vide : validation refusée sur la carte');
 await p.fill('.evlQ:nth-child(1) [data-f="texte"]','Quel outil compacte le béton ?');
 if(SHOTS){ await p.click('.evlQ:nth-child(2) [data-evl="ef_q_valider"]'); await p.evaluate(()=>document.querySelector('.evlQ').scrollIntoView()); await p.screenshot({path:path.join(SHOTS,'eval-biblio-390-relecture.png')}); await p.setViewportSize({width:1180,height:900}); await p.waitForTimeout(150); await p.screenshot({path:path.join(SHOTS,'eval-biblio-1180-relecture.png')}); await p.setViewportSize({width:390,height:900}); await p.click('.evlQ:nth-child(2) [data-evl="ef_q_devalider"]'); }

 /* 3. changement de type */
 const c2='.evlQ:nth-child(3)';
 await p.selectOption(c2+' [data-f="type"]','qcm_unique'); q=await Q(p);
 ok(q[2].type==='qcm_unique'&&q[2].texte==='Décrivez la préparation d’un coulage.'&&q[2].points===3&&q[2].propositions[0].texte==='Nettoyer, coffrer, ferrailler.'&&q[2].corrige.reponse==='a','ouverte → QCM : énoncé et points gardés, la réponse attendue devient la bonne proposition');
 ok(await p.evaluate(()=>!document.querySelector('.evlQ:nth-child(3) [data-evl="ef_q_type_undo"]').disabled),'annulation possible');
 await p.click(c2+' [data-evl="ef_q_type_undo"]'); q=await Q(p); ok(q[2].type==='ouverte_longue'&&q[2].corrige.texte==='Nettoyer, coffrer, ferrailler.'&&!q[2].propositions,'changement de type annulé');
 await p.selectOption('.evlQ:nth-child(1) [data-f="type"]','ouverte_courte'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>/supprimera/.test(document.getElementById('miniPromptMsg').textContent)&&/propositions/.test(document.getElementById('miniPromptMsg').textContent)),'avertissement avant de perdre les propositions');
 await p.evaluate(()=>document.getElementById('miniPromptCancelBtn').click()); await p.waitForTimeout(100); ok((await Q(p))[0].type==='qcm_unique'&&await p.evaluate(()=>document.querySelector('.evlQ:nth-child(1) [data-f="type"]').value==='qcm_unique'),'refus : rien ne change');
 await p.selectOption('.evlQ:nth-child(1) [data-f="type"]','ouverte_courte'); await oui(p); q=await Q(p); ok(q[0].type==='ouverte_courte'&&q[0].corrige.texte==='Le vibreur'&&q[0].points===4&&!q[0].propositions,'QCM → ouverte : bonne réponse en réponse attendue');
 await p.click('.evlQ:nth-child(1) [data-evl="ef_q_type_undo"]'); ok((await Q(p))[0].type==='qcm_unique'&&(await Q(p))[0].propositions.length===3,'QCM rétabli');
 await p.selectOption('.evlQ:nth-child(4) [data-f="type"]','qcm_unique'); q=await Q(p); ok(q[3].propositions.map(x=>x.texte).join()==='Vrai,Faux'&&q[3].corrige.reponse==='a','vrai/faux → QCM');
 await p.click('.evlQ:nth-child(4) [data-evl="ef_q_type_undo"]');
 ok(await p.evaluate(()=>[...document.querySelectorAll('.evlDepRev select,.evlDepRev button.evlIcB')].filter(e=>e.offsetParent).every(e=>{ const r=e.getBoundingClientRect(); return r.height>=43&&(e.tagName==='SELECT'||r.width>=43); })),'cibles ≥ 44 px');

 /* 4. tout valider, terminer, enregistrer → bibliothèque */
 await p.click('#efDepRv [data-evl="ef_dep_toutvalider"]'); ok(await cnt(p)==='4/4 validées','Tout valider : 4/4');
 await p.click('#efDepHd [data-evl="ef_dep_valider"]'); ok(/validée/.test(await p.evaluate(()=>document.getElementById('efDep').innerText)),'questionnaire validé');
 await p.click('[data-evl="ef_save"]'); await p.waitForTimeout(250);
 let bib=await p.evaluate(()=>JSON.parse(JSON.stringify(state.evalBiblio||[])));
 ok(bib.length===1&&bib[0].titre==='Contrôle béton'&&bib[0].questions.length===4&&!bib[0].questions.some(x=>x.validee||x.texteIA||x.origine),'évaluation enregistrée = évaluation type dans la bibliothèque');
 ok(await p.evaluate(()=>!state.evalBrouillons.S1&&!state.evaluations.some(e=>e.brouillonEval)),'plus de brouillon après enregistrement');
 await p.evaluate(()=>{ const e=state.evalSessions[0]; e.soumissions=[{x:1}]; e.dateLimite='2030-01-01T10:00'; evlUi.evalsAdmin('S1'); });

 /* 5. bibliothèque : replié, recherche, aperçu, utiliser */
 await p.click('[data-evl="ef_biblio"]'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>!!document.querySelector('#bibL .evlIt')&&!document.querySelector('#bibL .evlPv')&&!!document.querySelector('[data-evl="bib_fermer"]')),'liste repliée par défaut, bouton Fermer');
 await p.fill('#bibQ','zzz'); ok(await p.evaluate(()=>/Aucun résultat/.test(document.getElementById('bibL').innerText)),'recherche sans résultat');
 await p.fill('#bibQ','VIBREUR'); ok(await p.evaluate(()=>document.querySelectorAll('#bibL .evlIt').length===1),'recherche (sans accent ni majuscule) dans les questions');
 await p.click('[data-evl="bib_deplier"]'); ok(await p.evaluate(()=>/Le vibreur/.test(document.querySelector('.evlPv').innerText)&&/Bonne réponse/.test(document.querySelector('.evlPv').innerText)&&!!document.querySelector('[data-evl="bib_util"]')),'Tout déplier : aperçu avec bonne réponse');
 if(SHOTS){ await p.screenshot({path:path.join(SHOTS,'eval-biblio-390-bibliotheque.png')}); await p.setViewportSize({width:1180,height:900}); await p.waitForTimeout(150); await p.screenshot({path:path.join(SHOTS,'eval-biblio-1180-bibliotheque.png')}); await p.setViewportSize({width:390,height:900}); }
 await p.click('[data-evl="bib_replier"]'); ok(await p.evaluate(()=>!document.querySelector('.evlPv')),'Tout replier');
 await p.click('[data-evl="bib_tog"]'); ok(await p.evaluate(()=>!!document.querySelector('.evlPv')&&document.querySelector('[data-evl="bib_tog"]').getAttribute('aria-expanded')==='true'),'déplier une évaluation');
 ok(await p.evaluate(()=>[...document.querySelectorAll('.evlBib button')].every(e=>{ const r=e.getBoundingClientRect(); return r.width>=43&&r.height>=43; })&&!document.querySelector('.evlBib .evlArw svg circle'),'cibles ≥ 44 px, pas d’icône œil'));
 await p.evaluate(()=>evlUi.evalsAdmin('S2')); await p.click('[data-evl="ef_biblio"]'); await p.click('[data-evl="bib_tog"]'); await p.click('[data-evl="bib_util"]'); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>/reprise de la bibliothèque/.test(document.getElementById('efBrl').innerText)&&document.getElementById('efT').value==='Contrôle béton'&&/validée/.test(document.getElementById('efDep').innerText)&&document.getElementById('efD').value===''),'fiche de la session 2 préremplie, sans date');
 await p.click('[data-evl="ef_dep_relire"]'); ok(await p.evaluate(()=>document.querySelectorAll('.evlDepRev .evlQ').length===4),'quatre questions à relire');
 await p.click('.evlQ:nth-child(4) [data-evl="ef_q_suppr"]'); await oui(p); ok(await cnt(p)==='3/3 validées','question retirée');
 await p.selectOption('#dpType','ouverte_courte'); await p.click('[data-evl="ef_q_ajout"]'); await p.fill('.evlQ:nth-child(4) [data-f="texte"]','Citez un EPI.'); ok(await cnt(p)==='3/4 validées','question ajoutée : non validée');
 await p.click('[data-evl="ef_save"]'); ok(/Validez les questions/.test(await p.evaluate(()=>document.getElementById('efE').textContent)),'enregistrement refusé tant que tout n’est pas validé');
 await p.click('#efDepRv [data-evl="ef_dep_toutvalider"]'); await p.click('#efDepHd [data-evl="ef_dep_valider"]'); await p.click('[data-evl="ef_save"]'); await p.waitForTimeout(250);
 const r2=await p.evaluate(()=>{ const f=state.evalSessions[state.evalSessions.length-1], qn=state.evaluations.find(e=>e.id===f.questionnaireIds[0]); return {s:f.sessionId,st:f.statut,t:f.titre,n:qn.questions.length,sub:(f.soumissions||[]).length,dl:f.dateLimite,dest:(f.destinataires||[]).length,old:state.evalSessions[0].soumissions.length,oldn:state.evaluations.find(e=>e.id===state.evalSessions[0].questionnaireIds[0]).questions.length,nb:state.evalBiblio.length}; });
 ok(r2.s==='S2'&&r2.st==='brouillon'&&r2.t==='Contrôle béton'&&r2.n===4&&!r2.sub&&!r2.dl&&!r2.dest,'copie pour la session 2 : brouillon, sans notes ni copies ni dates '+JSON.stringify(r2));
 ok(r2.oldn===4&&r2.old===1,'l’évaluation d’origine n’est pas modifiée');
 ok(r2.nb===2,'la version modifiée est ajoutée à la bibliothèque ('+r2.nb+')');
 /* reprise sans modification : pas de doublon */
 await p.evaluate(()=>evlUi.evalsAdmin('S1')); await p.click('[data-evl="ef_biblio"]'); await p.evaluate(()=>document.querySelector('[data-evl="bib_deplier"]').click());
 await p.evaluate(()=>{ const t=[...document.querySelectorAll('#bibL .evlIt')].find(x=>x.querySelector('b').textContent==='Contrôle béton'&&/Le vibreur/.test(x.innerText)&&!/Citez un EPI/.test(x.innerText)); t.querySelector('[data-evl="bib_util"]').click(); }); await p.waitForTimeout(250);
 await p.click('[data-evl="ef_save"]'); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>state.evalBiblio.length===2&&state.evalSessions.length===3),'reprise sans changement : pas de doublon dans la bibliothèque');

 /* 6. brouillon automatique */
 await fiche(p,'S1'); await p.fill('#efT','Évaluation en cours'); await p.fill('#efM','45'); await dep(p); await p.waitForTimeout(700); await p.click('[data-evl="ef_dep_relire"]');
 await p.fill('.evlQ:nth-child(2) [data-f="texte"]','Quel engin malaxe le béton ?'); await p.click('.evlQ:nth-child(1) [data-evl="ef_q_valider"]'); await p.waitForTimeout(500);
 ok(await p.evaluate(()=>{ const b=state.evalBrouillons.S1; return b&&b.titre==='Évaluation en cours'&&b.dureeMin==='45'&&!!b.depId; }),'brouillon enregistré automatiquement');
 await p.click('[data-evl="ef_annuler"]'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>state.evaluations.some(e=>e.brouillonEval&&e.questions&&e.questions.length===4)&&!/Évaluation en cours/.test(document.querySelector('.evlRoot').innerText)),'fermer sans enregistrer : rien n’est effacé, pas de questionnaire visible dans la liste');
 await p.click('[data-evl="ef_nouvelle"]'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>/Brouillon repris/.test(document.getElementById('efBrl').innerText)&&document.getElementById('efT').value==='Évaluation en cours'&&document.getElementById('efM').value==='45'&&/controle\.txt/.test(document.getElementById('efDep').innerText)&&!!document.querySelector('[data-evl="ef_brl_suppr"]')),'brouillon repris avec message clair et bouton Supprimer le brouillon');
 await p.click('[data-evl="ef_dep_relire"]'); ok(await p.evaluate(()=>document.querySelector('.evlQ:nth-child(2) [data-f="texte"]').value==='Quel engin malaxe le béton ?'&&document.querySelector('.evlQ:nth-child(1)').dataset.val==='1'),'questions modifiées et validation conservées');
 await p.evaluate(()=>{ window.__rech=1; }); await p.evaluate(()=>closeModal()); await p.evaluate(()=>evlUi.evalsAdmin('S1')); await p.click('[data-evl="ef_nouvelle"]'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>/Brouillon repris/.test(document.getElementById('efBrl').innerText)),'brouillon repris aussi après fermeture par la croix');
 await p.click('[data-evl="ef_brl_suppr"]'); await oui(p);
 ok(await p.evaluate(()=>!state.evalBrouillons.S1&&!state.evaluations.some(e=>e.brouillonEval)&&!document.getElementById('efBrl')&&document.getElementById('efT').value===''),'Supprimer le brouillon : tout est effacé, fiche vide');
 await p.click('[data-evl="ef_annuler"]'); await p.waitForTimeout(100);
 ok(await p.evaluate(a=>JSON.stringify(state.evaluations.find(e=>e.id==='EVold'))===JSON.stringify(JSON.parse(a)),ancien),'ancienne évaluation inchangée');

 /* 7. vue élève : zone de réponse */
 await p.evaluate(()=>{ const EF=window.EvalFlux, iso=new Date().toISOString();
  state.evaluations.push({id:'QE',sessionId:'S1',nom:'Élève',dateDepot:'2026-01-01',visibleEleves:true,questions:[
   {id:'a1',type:'ouverte_courte',texte:'Citez un EPI.',statut:'accepte'},{id:'a2',type:'ouverte_longue',texte:'Décrivez.',statut:'accepte'},{id:'a3',type:'numerique',texte:'Surface ?',unite:'m²',statut:'accepte'},{id:'a4',type:'qcm_unique',texte:'Outil ?',propositions:[{id:'a',texte:'Vibreur'},{id:'b',texte:'Truelle'}],statut:'accepte'}],questionnaire:{valide:true},soumissions:[]});
  const e=EF.creer({sessionId:'S1',titre:'Pour élève',questionnaireIds:['QE']}); e.id='EVE'; EF.envoyer(e,['u1'],state,iso); state.evalSessions.push(e); persist(); });
 await p.evaluate(()=>evlUi.jouer('EVE','QE')); await p.waitForTimeout(250);
 for(const [i,sel,type] of [[0,'input#evlRep','courte'],[1,'textarea#evlRep','longue'],[2,'input#evlRep','numérique']]){
  ok(await p.evaluate(s=>{ const f=document.querySelector(s), l=document.querySelector('label[for="evlRep"]'); return !!f&&f.placeholder==='Votre réponse ici…'&&!!l&&l.textContent==='Réponse'&&getComputedStyle(l).display!=='none'; },sel),'élève, question '+type+' : « Réponse » + « Votre réponse ici… »');
  if(i===1&&SHOTS){ await p.screenshot({path:path.join(SHOTS,'eval-biblio-390-eleve.png')}); await p.setViewportSize({width:1180,height:900}); await p.waitForTimeout(150); await p.screenshot({path:path.join(SHOTS,'eval-biblio-1180-eleve.png')}); await p.setViewportSize({width:390,height:900}); }
  await p.click('[data-evl="p_suiv"]'); await p.waitForTimeout(120); }
 ok(await p.evaluate(()=>!document.querySelector('#evlRep')&&document.querySelectorAll('.evlOpt input[type=radio]').length===2),'QCM côté élève : choix à cocher, pas de zone de texte');
 await p.evaluate(()=>{ window.dimLang=()=>'en'; }); await p.evaluate(()=>evlUi.jouer('EVE','QE')); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>document.querySelector('label[for="evlRep"]').textContent==='Answer'&&document.querySelector('#evlRep').placeholder==='Write your answer here…'),'anglais : Answer / Write your answer here…');
 await p.evaluate(()=>{ window.dimLang=()=>'fr'; });
 ok(errs.length===0,'aucune erreur de page : '+errs.join('|')); await p.close();

 /* 8. largeurs et arabe */
 ({p,errs}=await neuf(390)); await p.evaluate(()=>{ for(let i=0;i<3;i++) state.evalBiblio=(state.evalBiblio||[]).concat([{id:'EB'+i,evalId:'x'+i,titre:'Évaluation type avec un titre assez long numéro '+i,questions:[{id:'q',type:'qcm_unique',texte:'Quel outil compacte le béton frais sur un chantier de grande hauteur ?',propositions:[{id:'a',texte:'Le vibreur à aiguille'},{id:'b',texte:'La truelle'}],corrige:{reponse:'a'},statut:'accepte',points:2}],majLe:'2026-01-0'+(i+1)}]); });
 await p.evaluate(()=>evlUi.evalsAdmin('S1')); await p.click('[data-evl="ef_biblio"]'); await p.click('[data-evl="bib_deplier"]');
 for(const [w,h] of [[360,900],[390,900],[600,900],[820,900],[1024,900],[1180,900],[844,390]]){ await p.setViewportSize({width:w,height:h}); await p.waitForTimeout(100);
  ok(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1&&document.querySelector('.evlRoot').scrollWidth<=document.querySelector('.evlRoot').clientWidth+1),'bibliothèque : pas de défilement horizontal à '+w+'×'+h); }
 await p.evaluate(()=>{ window.dimLang=()=>'ar'; }); await p.evaluate(()=>evlUi.bibliotheque('S1')); ok(await p.evaluate(()=>/Bientôt disponible/.test(document.querySelector('.evlRoot').innerText)),'arabe : Bientôt disponible');
 ok(errs.length===0,'aucune erreur de page (largeurs) : '+errs.join('|'));
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
