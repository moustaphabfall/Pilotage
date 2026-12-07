/* Test navigateur : passerelle vers la messagerie (étape 1) : boutons « Envoyer par e-mail » (compte rendu, réserves, note de calcul, fiche d'ouvrage),
   limite de longueur du mailto, fichier proposé avant l'ouverture, adresse de dépôt e-mail dans les paramètres du projet. Aucune connexion à une messagerie.
   Lancer : node tests/passerelle-mail.e2e.js [chemin index.html] [dossier de captures]   (playwright et chromium requis) */
const {chromium}=require('playwright'); const path=require('path');
const FICHIER=path.resolve(process.argv[2]||path.join(__dirname,'..','index.html')); const URL_='file://'+FICHIER; const CAPT=process.argv[3]||''; let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SETUP=()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'Résidence Les Cèdres',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'Résidence Les Cèdres'}]}; try{ localStorage.removeItem('pj_mission_actif'); localStorage.setItem('pj_mode','"exe"'); }catch(e){} };
const PREP=()=>{
 state.projet=state.projet||{}; state.projet.nom='Résidence Les Cèdres';
 state.tasks=[{id:'T-X1',quoi:'Poutre P1 du plancher haut',niveau:'R+0',etat:'afaire',pct:30,notes:'Vérifier les réservations'}];
 state.reunion=state.reunion||{}; state.reunion['Électricité']=[{id:'p1',niv:'R+0',txt:'Passer les gaines',fait:false,q:''},{id:'p2',niv:'R+0',txt:'Déjà fait',fait:true,q:''}];
 state.documents=state.documents||[]; state.documents.push({id:'D-NC1',nom:'Note de calcul P1',docType:'Note de calcul',ouvrage:'Poutre P1',ouvrageTaskId:'T-X1',indice:'B',date:'2026-12-01',contenuHtml:'<div class="ncDoc"><h2>1 · Hypothèses</h2><p>Texte de la note de calcul.</p></div>'});
};
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox','--allow-file-access-from-files']});
 for(const [vue,w,h,touch] of [['390',390,844,true],['820',820,1180,true],['1180',1180,820,true]]){
  const ctx=await b.newContext({viewport:{width:w,height:h},hasTouch:touch,isMobile:w<700,acceptDownloads:true}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
  await p.addInitScript(SETUP); await p.goto(URL_); await p.waitForTimeout(1500); await p.evaluate(PREP);
  const shot=async(nom)=>{ if(CAPT) await p.screenshot({path:path.join(CAPT,vue+'-'+nom+'.png')}); };
  const tap=async sel=>{ const e=await p.$(sel); if(touch) await e.tap(); else await e.click(); await p.waitForTimeout(300); };
  const horiz=async tag=>{ const o=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth); ok(o<=1,vue+' '+tag+' : pas de défilement horizontal ('+o+')'); };
  const petit=async(sel,tag)=>{ const r=await p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return [b.width,b.height]; },sel); ok(r&&r[0]>=44&&r[1]>=44,vue+' '+tag+' : cible tactile >= 44 px '+JSON.stringify(r)); };
  /* limite de longueur */
  const lim=await p.evaluate(()=>{ const c=pmMailto('','Objet','a'.repeat(5000)+'é€\n'+'b'.repeat(500)); const d=pmMailto('','Objet','Court'); let okDec=true; try{ decodeURIComponent(c.url.split('body=')[1]); }catch(e){ okDec=false; } return {long:c.url.length,tronque:c.tronque,okDec,court:d.tronque,courtUrl:d.url}; });
  ok(lim.tronque&&lim.long<=1800&&lim.okDec,vue+' mailto long raccourci proprement ('+lim.long+')'); ok(!lim.court&&/^mailto:\?subject=Objet&body=Court$/.test(lim.courtUrl),vue+' mailto court inchangé');
  /* fiche d'ouvrage */
  await p.evaluate(()=>openTaskDetail0('T-X1')); await p.waitForTimeout(500);
  ok(!!(await p.$('#pmBtnFiche')),vue+' fiche : bouton présent'); await p.evaluate(()=>document.getElementById('pmBtnFiche').scrollIntoView({block:'center'})); await petit('#pmBtnFiche','fiche bouton');
  await tap('#pmBtnFiche'); ok(!!(await p.$('#pmOv')),vue+' fiche : fenêtre ouverte'); ok(!(await p.$('#pmJoint')),vue+' fiche : pas de pièce jointe'); ok(await p.evaluate(()=>!document.querySelector('#pmOv details').open),vue+' fiche : message replié par défaut');
  await shot('fiche-fenetre'); await horiz('fiche fenêtre'); await petit('#pmGo','Ouvrir le message');
  await tap('#pmGo'); await p.waitForTimeout(300); const l1=await p.evaluate(()=>window.__pmLast);
  ok(l1&&/^mailto:\?subject=/.test(l1.url)&&/T-X1/.test(l1.sujet)&&/R%C3%A9sidence%20Les%20C%C3%A8dres/.test(l1.url)&&/Poutre P1/.test(l1.corps),vue+' fiche : mailto avec ouvrage et projet'); ok(!(await p.$('#pmOv')),vue+' fiche : fenêtre fermée');
  await p.evaluate(()=>closeModal());
  /* compte rendu : PDF proposé avant */
  await p.evaluate(()=>{ renderTours(); showPage?0:0; }).catch(()=>{});
  await p.evaluate(()=>{ showPage('tours'); renderTours(); }).catch(()=>{}); await p.waitForTimeout(500); await p.evaluate(()=>{ const e=document.getElementById('pmBtnCr'); if(e) e.scrollIntoView({block:'center'}); }); await petit('#pmBtnCr','compte rendu bouton'); await shot('compte-rendu-page'); await horiz('compte rendu page');
  const cr=await p.evaluate(()=>!!document.getElementById('pmBtnCr')); ok(cr,vue+' compte rendu : bouton présent');
  if(cr){ await p.evaluate(()=>document.getElementById('pmBtnCr').click()); await p.waitForTimeout(300); ok(!!(await p.$('#pmOv')),vue+' compte rendu : fenêtre'); await p.waitForFunction(()=>{ const g=document.getElementById('pmGo'); return g&&!g.disabled; },null,{timeout:30000}).catch(()=>{});
   const phrase=await p.evaluate(()=>(document.getElementById('pmJoint')||{}).textContent||''); ok(/joignez le fichier téléchargé/.test(phrase)&&/\.pdf/.test(phrase),vue+' compte rendu : phrase « joignez le fichier téléchargé » ('+phrase.slice(0,60)+')'); await shot('compte-rendu-fenetre'); await horiz('compte rendu fenêtre');
   const dl=p.waitForEvent('download',{timeout:15000}).catch(()=>null); await p.evaluate(()=>document.getElementById('pmGo').click()); const d=await dl; ok(!!d&&/\.pdf$/i.test(d.suggestedFilename()),vue+' compte rendu : PDF téléchargé avant l’ouverture'); await p.waitForTimeout(800);
   const l2=await p.evaluate(()=>window.__pmLast); ok(l2&&/Passer les gaines/.test(l2.corps)&&!/Déjà fait/.test(l2.corps)&&/Pi%C3%A8ce|Pi%C3%A8ce|%C3%A8ce/.test(l2.url)&&/\.pdf/.test(l2.corps),vue+' compte rendu : corps (points non faits, pièce jointe citée)'); }
  /* réserves */
  await p.evaluate(()=>{ try{ showPage('dashboard'); }catch(e){} try{ renderRecapSecuProp(); }catch(e){} }); await p.waitForTimeout(400); await p.evaluate(()=>{ const sty=document.createElement('style'); sty.textContent='#dashGrid .dg-block[data-b="recap"]{display:block!important}'; document.head.appendChild(sty); const c=document.getElementById('recapBody'); if(c&&c.hidden) secToggle('recapBody','recapArr'); const e=document.getElementById('pmBtnRes'); if(e) e.scrollIntoView({block:'center'}); }); /* bloc masqué dans l'interface actuelle (feuille de style du tableau de bord) : la taille tactile est vérifiée par la règle commune .pmBtn */ ok(await p.evaluate(()=>/min-height:44px/.test(document.getElementById('pmCss').textContent)&&getComputedStyle(document.getElementById('pmBtnRes')).minHeight==='44px'),vue+' réserves : bouton >= 44 px (règle)');
  const rs=await p.evaluate(()=>!!document.getElementById('pmBtnRes')); ok(rs,vue+' réserves : bouton présent');
  if(rs){ await p.evaluate(()=>{ window._pmNc=[]; document.getElementById('pmBtnRes').click(); }); await p.waitForTimeout(300); ok(await p.evaluate(()=>/Aucune réserve/.test(document.getElementById('pmPre').textContent)),vue+' réserves : liste vide gérée'); await p.evaluate(()=>document.getElementById('pmNo').click());
   await p.evaluate(()=>{ renderRecapSecuProp(); document.getElementById('pmBtnRes').click(); }); await p.waitForTimeout(300); ok(!!(await p.$('#pmOv')),vue+' réserves : fenêtre'); await p.evaluate(()=>document.getElementById('pmNo').click()); }
  /* note de calcul */
  await p.evaluate(()=>window.pjOpenDocContenu('D-NC1')); await p.waitForTimeout(600);
  const nb=await p.$('[data-envoyer-mail]'); ok(!!nb,vue+' note : bouton présent');
  if(nb){ await p.evaluate(()=>document.querySelector('[data-envoyer-mail]').scrollIntoView({block:'center'})); await petit('[data-envoyer-mail]','note bouton'); await tap('[data-envoyer-mail]');
   await p.waitForFunction(()=>{ const g=document.getElementById('pmGo'); return g&&!g.disabled; },null,{timeout:40000}).catch(()=>{});
   const ph=await p.evaluate(()=>(document.getElementById('pmJoint')||{}).textContent||''); ok(/joignez le fichier téléchargé/.test(ph)&&/Note-de-calcul/.test(ph),vue+' note : phrase de pièce jointe ('+ph.slice(0,70)+')'); await shot('note-fenetre'); await horiz('note fenêtre');
   const dl=p.waitForEvent('download',{timeout:15000}).catch(()=>null); await p.evaluate(()=>document.getElementById('pmGo').click()); const d=await dl; ok(!!d&&/^Note-de-calcul.*\.pdf$/i.test(d.suggestedFilename()),vue+' note : PDF téléchargé'); await p.waitForTimeout(800);
   const l3=await p.evaluate(()=>window.__pmLast); ok(l3&&/Poutre P1/.test(l3.sujet)&&/Indice : B/.test(l3.corps),vue+' note : sujet et corps'); }
  await p.evaluate(()=>closeModal());
  /* paramètres du projet : adresse de dépôt */
  await p.evaluate(()=>{ projParamEdit(); }); await p.waitForTimeout(400); await shot('parametres-accueil'); await horiz('paramètres');
  const tuile=await p.evaluate(()=>[...document.querySelectorAll('#overlay .pa-app')].some(x=>/Adresse de dépôt e-mail/.test(x.textContent))); ok(tuile,vue+' paramètres : rubrique présente');
  await p.evaluate(()=>paOpen('depot')); await p.waitForTimeout(400);
  const dep=await p.evaluate(()=>{ const i=document.getElementById('pmDepotAdr'); return {v:i&&i.value,ro:i&&i.readOnly,soon:(document.getElementById('pmSoon')||{}).textContent,det:document.querySelector('.pmDepot details').open,st:JSON.stringify((state.projet||{}).depotMail)}; });
  ok(/^residence-les-cedres-[a-z0-9]+@depot\.been11\.com$/.test(dep.v||'')&&dep.ro,vue+' dépôt : adresse prévue en lecture seule ('+dep.v+')'); ok(/Bientôt disponible/.test(dep.soon||''),vue+' dépôt : mention « bientôt disponible »'); ok(!dep.det,vue+' dépôt : explication repliée'); ok(/"actif":false/.test(dep.st||''),vue+' dépôt : stockage local, inactif');
  await petit('#pmDepotCp','copier'); await shot('parametres-depot'); await horiz('dépôt');
  await p.evaluate(()=>{ navigator.clipboard.writeText=function(t){ window.__cp=t; return Promise.resolve(); }; document.getElementById('pmDepotCp').click(); }); await p.waitForTimeout(300); ok(await p.evaluate(()=>window.__cp===document.getElementById('pmDepotAdr').value),vue+' dépôt : bouton copier');
  const stable=await p.evaluate(()=>{ const a=pmDepotAdresse(); return a===pmDepotAdresse(); }); ok(stable,vue+' dépôt : adresse stable');
  ok(errs.length===0,vue+' : aucune erreur de page '+errs.slice(0,2).join('|'));
  await ctx.close();
 }
 await b.close(); console.log(n+' contrôles, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
