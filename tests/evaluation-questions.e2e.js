/* Test navigateur : relecture MODIFIABLE des questions proposées par l'IA dans « Créer une évaluation » (aucun réseau : l'appel IA est un double).
   Lancer : node tests/evaluation-questions.e2e.js   (SHOTS=/dossier pour les captures) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const LEC={message:'trois questions lues',questions:[
 {type:'qcm_unique',enonce:'Quel outil compacte le béton ?',propositions:['Le vibreur','La truelle','Le niveau'],corrige:0,points:2},
 {type:'vrai_faux',enonce:'Le coffrage doit être humidifié.',corrige:true,points:1},
 {type:'qcm_unique',enonce:'Question douteuse ?',propositions:['Seule proposition']}]};
const TXT=Buffer.from('1. Quel outil compacte le béton ? A) Le vibreur B) La truelle C) Le niveau\n2. Le coffrage doit être humidifié. Vrai ou faux ?\n','utf8');
const SHOTS=process.env.SHOTS||'';
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h,mode){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1200);
  await p.evaluate(m=>{ window.paIsAdmin=()=>true; window.PILOTAGE_USER={id:'u1',nom:'Élève Un'}; window.__mode=m;
   state.sessionsFormation=[{id:'S1',nom:'Session test',eleveIds:['u1'],dateDebut:'2020-01-01T00:00',dateFin:'2099-01-01T00:00'}];
   window.dimIaCall=function(){ if(window.__mode==='boom') return Promise.reject(new Error('réseau')); return Promise.resolve({resp:{ok:true,status:200},j:{data:window.__lec}}); }; },mode||'ok');
  await p.evaluate(l=>{ window.__lec=l; },LEC);
  return {p,errs};
 }
 const fiche=async(p)=>{ await p.evaluate(()=>evlUi.evalsAdmin('S1')); await p.click('[data-evl="ef_nouvelle"]'); await p.waitForTimeout(150); };
 const dep=(p,nom)=>p.setInputFiles('#efDepF',{name:nom||'controle.txt',mimeType:'text/plain',buffer:TXT});
 const Q=(p)=>p.evaluate(()=>{ const d=evlUi&&0; const e=state.evaluations[state.evaluations.length-1]; return JSON.parse(JSON.stringify(e.questions)); });
 const st=(p)=>p.evaluate(()=>document.getElementById('efDep').innerText);
 const tot=(p)=>p.evaluate(()=>document.getElementById('efTP').value);
 const V=async(p)=>{ await p.click('#efDepHd [data-evl="ef_dep_toutvalider"]'); await p.click('#efDepHd [data-evl="ef_dep_valider"]'); };
 const oui=async(p)=>{ await p.click('#miniPromptOkBtn'); await p.waitForTimeout(150); };
 let {p,errs}=await neuf(390);
 await fiche(p); await p.fill('#efT','Éval questions'); await dep(p); await p.waitForTimeout(700);
 await p.click('[data-evl="ef_dep_relire"]');
 ok(await p.evaluate(()=>document.querySelectorAll('.evlDepRev .evlQ').length===3),'trois questions en relecture');
 ok(await p.evaluate(()=>[...document.querySelectorAll('.evlDepRev textarea,.evlDepRev input[type=text],.evlDepRev select')].every(e=>e.getBoundingClientRect().height>=43)),'champs ≥ 44 px');
 ok(await p.evaluate(()=>!document.querySelector('.evlDepRev [data-evl*="oeil"],.evlDepRev .evlArw')),'pas d’icône œil');
 ok(await tot(p)==='3','total 2+1 = 3');
 /* énoncé, réponse, points */
 const c1='.evlQ:nth-child(1)';
 await p.fill(c1+' [data-f="texte"]','Quel engin compacte le béton frais ?');
 ok(await p.evaluate(()=>document.querySelector('.evlQ .evlMod').dataset.on==='1'),'repère « modifiée »');
 ok(await p.evaluate(()=>document.querySelectorAll('.evlQ .evlMod[data-on="1"]').length===1),'une seule question marquée');
 await p.fill(c1+' [data-prop="1"]','La dame'); 
 await p.check(c1+' [data-bon="b"]');
 ok((await Q(p))[0].corrige.reponse==='b'&&(await Q(p))[0].propositions[1].texte==='La dame'&&(await Q(p))[0].texte==='Quel engin compacte le béton frais ?','énoncé, proposition et bonne réponse modifiés dans l’état');
 ok(await p.evaluate(()=>!document.querySelector('.evlQ [data-bon="a"]').checked),'une seule bonne réponse (QCM unique)');
 await p.fill(c1+' [data-f="points"]','5'); ok(await tot(p)==='6','total recalculé en direct : 6');
 await p.fill(c1+' [data-f="points"]','abc'); await p.press(c1+' [data-f="points"]','Tab'); ok(await p.evaluate(()=>document.querySelector('.evlQ [data-f="points"]').value==='5'),'points invalides refusés');
 /* ajouter / supprimer une proposition */
 await p.click(c1+' [data-evl="ef_p_ajout"]'); ok((await Q(p))[0].propositions.length===4,'proposition ajoutée');
 await p.fill(c1+' [data-prop="3"]','Le pilon');
 await p.click(c1+' [data-evl="ef_p_suppr"][data-id$="|0"]'); let q0=(await Q(p))[0];
 ok(q0.propositions.length===3&&q0.propositions[0].texte==='La dame'&&q0.corrige.reponse==='a','proposition supprimée, bonne réponse suivie (B→A)');
 /* revenir à la proposition de l'IA */
 await p.click(c1+' [data-evl="ef_q_ia"]'); q0=(await Q(p))[0];
 ok(q0.texte==='Quel outil compacte le béton ?'&&q0.propositions.length===3&&q0.propositions[0].texte==='Le vibreur'&&q0.corrige.reponse==='a'&&q0.points===2&&!q0.modifiee,'retour à la proposition de l’IA');
 ok(await tot(p)==='3'&&await p.evaluate(()=>document.querySelector('.evlQ .evlMod').dataset.on==='0'),'total et repère rétablis');
 /* ajouter (manuel), réordonner, supprimer */
 await p.selectOption('#dpType','ouverte_courte'); await p.click('[data-evl="ef_q_ajout"]');
 ok(await p.evaluate(()=>document.querySelectorAll('.evlDepRev .evlQ').length===4&&document.activeElement.dataset.f==='texte'),'question ajoutée, curseur dans l’énoncé');
 await p.fill('.evlQ:nth-child(4) [data-f="texte"]','Citez un risque.'); await p.fill('.evlQ:nth-child(4) [data-f="rep"]','Chute'); await p.fill('.evlQ:nth-child(4) [data-f="points"]','3');
 ok(await tot(p)==='6','total avec la question ajoutée : 6');
 await p.click('.evlQ:nth-child(4) [data-evl="ef_q_haut"]'); await p.click('.evlQ:nth-child(3) [data-evl="ef_q_haut"]'); await p.click('.evlQ:nth-child(2) [data-evl="ef_q_haut"]');
 let L=(await Q(p)).map(q=>q.texte); ok(L[0]==='Citez un risque.'&&L[1]==='Quel outil compacte le béton ?','questions réordonnées (monter ×3)');
 await p.click('.evlQ:nth-child(1) [data-evl="ef_q_bas"]'); L=(await Q(p)).map(q=>q.texte); ok(L[1]==='Citez un risque.','descendre');
 ok(await p.evaluate(()=>document.querySelector('.evlQ:first-child [data-evl="ef_q_haut"]').disabled),'Monter désactivé sur la première');
 await p.click('.evlQ:nth-child(2) [data-evl="ef_q_suppr"]'); await oui(p); ok((await Q(p)).length===3&&(await tot(p))==='3','question supprimée (avec confirmation), total 3');
 /* flaguée : reste à vérifier tant que non corrigée ou acceptée */
 const idx=(await Q(p)).findIndex(q=>q.a_verifier); const cf='.evlQ:nth-child('+(idx+1)+')';
 ok(idx>=0&&await p.evaluate(s=>!document.querySelector(s+' .evlFl').hidden,cf),'question à vérifier signalée');
 await p.click('[data-evl="ef_dep_valider"]'); ok(/restent à valider/.test(await st(p)),'validation refusée tant que des questions ne sont pas validées');
 await p.click('#efDepHd [data-evl="ef_dep_toutvalider"]'); ok(/acceptez-la ou corrigez-la/.test(await st(p)),'« Tout valider » refuse la question à vérifier');
 await p.click(cf+' [data-evl="ef_p_ajout"]'); await p.fill(cf+' [data-prop="1"]','Seconde proposition');
 ok(await p.evaluate(()=>!!document.querySelector('.evlQ')&&true)&&!(await Q(p))[idx].a_verifier&&(await Q(p))[idx].statut==='modifie','corrigée : plus à vérifier');
 /* contrôles : énoncé vide */
 await p.fill('.evlQ:nth-child(1) [data-f="texte"]','   '); await p.click('#efDepHd [data-evl="ef_dep_toutvalider"]');
 ok(/énoncé ne peut pas être vide/.test(await st(p)),'énoncé vide refusé'); await p.fill('.evlQ:nth-child(1) [data-f="texte"]','Citez un risque lié à la hauteur.');
 /* validation, puis levée par une modification */
 await V(p); ok(/question\(s\) validée\(s\)/.test(await st(p))&&await p.evaluate(()=>state.evaluations[state.evaluations.length-1].questionnaire.valide===true),'validée telle quelle');
 const h1=await p.evaluate(()=>document.getElementById('efDepRv').getBoundingClientRect().top-document.getElementById('efDepHd').getBoundingClientRect().top);
 await p.fill('.evlQ:nth-child(2) [data-f="points"]','4');
 ok(/validez-les de nouveau/.test(await st(p))&&await p.evaluate(()=>state.evaluations[state.evaluations.length-1].questionnaire.valide===false)&&!!(await p.$('[data-evl="ef_dep_valider"]')),'modification après validation : validation levée, message clair');
 const h2=await p.evaluate(()=>document.getElementById('efDepRv').getBoundingClientRect().top-document.getElementById('efDepHd').getBoundingClientRect().top); if(Math.abs(h1-h2)>=1) console.error('h',h1,h2); ok(Math.abs(h1-h2)<1,'aucun décalage de la liste pendant l’édition');
 await p.click('[data-evl="ef_save"]'); ok(/Validez les questions/.test(await p.evaluate(()=>document.getElementById('efE').textContent)),'enregistrement refusé tant que non revalidé');
 await V(p); ok(/validée/.test(await st(p)),'revalidée');
 /* fermer / rouvrir : rien n'est perdu ; tout replié par défaut */
 await p.click('.evlDepRev [data-evl="ef_dep_relire"]'); ok(await p.evaluate(()=>!document.querySelector('.evlDepRev')),'Fermer replie');
 await p.click('[data-evl="ef_dep_relire"]'); ok(await p.evaluate(()=>document.querySelector('.evlQ [data-f="texte"]').value==='Citez un risque lié à la hauteur.'),'modifications conservées à la réouverture');
 if(SHOTS){ await p.screenshot({path:path.join(SHOTS,'questions-390-relecture.png')}); await p.setViewportSize({width:1180,height:900}); await p.waitForTimeout(150); await p.screenshot({path:path.join(SHOTS,'questions-1180-relecture.png')}); await p.setViewportSize({width:390,height:900}); }
 /* changer de fichier : avertissement */
 await dep(p,'autre.txt'); await p.waitForTimeout(200); ok(await p.evaluate(()=>/supprimera/.test(document.getElementById('miniPromptMsg').textContent)),'avertissement avant de remplacer des questions modifiées');
 await p.evaluate(()=>{ document.getElementById('miniPromptCancelBtn').click(); }); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>/controle\.txt/.test(document.getElementById('efDep').innerText)),'refus : questions conservées');
 await p.click('[data-evl="ef_save"]'); await p.waitForTimeout(250);
 const r=await p.evaluate(()=>{ const e=state.evaluations[state.evaluations.length-1], f=state.evalSessions[0]; return {n:e.questions.length,t:f&&f.titre,total:f&&f.totalMain}; });
 ok(r.t==='Éval questions'&&r.n===3,'évaluation enregistrée avec la liste modifiée '+JSON.stringify(r));
 /* ancienne évaluation intacte */
 const anc=await p.evaluate(()=>{ state.evaluations.push({id:'EVold',sessionId:'S1',nom:'Ancien',questions:[{id:'o1',type:'ouverte_longue',texte:'Décrire.',statut:'accepte',points:2}],questionnaire:{valide:true,source:'formulaire'},statut:'brouillon',soumissions:[]}); const a=JSON.stringify(state.evaluations.find(e=>e.id==='EVold')); evlUi.evalsAdmin('S1'); return a; });
 await p.click('[data-evl="ef_nouvelle"]'); await p.waitForTimeout(100); await p.click('[data-evl="ef_annuler"]');
 ok(JSON.stringify(await p.evaluate(()=>state.evaluations.find(e=>e.id==='EVold')))===anc,'ancienne évaluation inchangée');
 ok(errs.length===0,'aucune erreur de page : '+errs.join('|')); await p.close();
 /* IA en échec = saisie manuelle */
 ({p,errs}=await neuf(390,900,'boom')); await fiche(p); await p.fill('#efT','Manuelle'); await dep(p); await p.waitForTimeout(700);
 ok(/n’a pas abouti/.test(await st(p))&&!!(await p.$('#efDep [data-evl="ef_dep_manuel"]')),'IA en échec : saisie manuelle proposée');
 await p.click('#efDep [data-evl="ef_dep_manuel"]'); ok(await p.evaluate(()=>/0 question\(s\) prêtes/.test(document.getElementById('efDep').innerText)&&!!document.querySelector('.evlDepRev')),'liste vide en relecture');
 await p.click('#efDep [data-evl="ef_dep_valider"]'); ok(/au moins une question/.test(await st(p)),'au moins une question exigée');
 await p.selectOption('#dpType','qcm_multiple'); await p.click('[data-evl="ef_q_ajout"]'); await p.fill('.evlQ [data-f="texte"]','Quels EPI ?'); await p.fill('.evlQ [data-prop="0"]','Casque'); await p.fill('.evlQ [data-prop="1"]','Gants'); await p.check('.evlQ [data-bon="a"]'); await p.check('.evlQ [data-bon="b"]'); await p.fill('.evlQ [data-f="points"]','2,5');
 ok(await tot(p)==='2,5','total 2,5 (saisie manuelle)');
 await p.fill('#efTP','10'); await p.fill('.evlQ [data-f="points"]','3'); ok(await tot(p)==='10','total saisi à la main reste prioritaire');
 await V(p); ok(/validée/.test(await st(p)),'validation de la liste saisie à la main');
 await p.click('[data-evl="ef_save"]'); await p.waitForTimeout(250);
 const m=await p.evaluate(()=>{ const e=state.evaluations[state.evaluations.length-1]; return {q:e.questions,t:state.evalSessions[0].totalMain,v:e.questionnaire.valide,pj:e.pj}; });
 ok(m.q.length===1&&m.q[0].origine==='manuel'&&m.q[0].corrige.reponses.join()==='a,b'&&m.t===10&&m.v,'évaluation 100 % manuelle enregistrée');
 ok(errs.length===0,'aucune erreur (manuel) : '+errs.join('|')); await p.close();
 /* largeurs */
 ({p,errs}=await neuf(390)); await fiche(p); await dep(p); await p.waitForTimeout(700); await p.click('[data-evl="ef_dep_relire"]');
 for(const [w,h] of [[360,900],[390,900],[600,900],[820,900],[1024,900],[1180,900],[1440,900],[844,390]]){ await p.setViewportSize({width:w,height:h}); await p.waitForTimeout(100);
  ok(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1&&document.querySelector('.evlRoot').scrollWidth<=document.querySelector('.evlRoot').clientWidth+1),'pas de défilement horizontal à '+w+'×'+h); }
 /* arabe */
 await p.evaluate(()=>{ window.dimLang=()=>'ar'; }); await p.evaluate(()=>evlUi.evalsAdmin('S1')); ok(await p.evaluate(()=>/Bientôt disponible/.test(document.querySelector('.evlRoot').innerText)),'arabe : Bientôt disponible');
 ok(errs.length===0,'aucune erreur de page (largeurs) : '+errs.join('|'));
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
