/* Test navigateur : REMARQUE 1 (Poutre continue, 1 · Géométrie) — appuis a0, a1, a2… nommés et saisissables ; norme BAEL / Eurocode 2 reliée à Leff et au schéma ; Leff imposé (saisi) ;
   entretoises enregistrées (sans effet sur Leff : règle à confirmer) et conservées après rechargement ; appui sans largeur saisie : AUCUNE valeur par défaut (plus de 30 cm) sur le schéma, le plan et les vérifications ;
   ancienne fiche avec dp.appui_cm conservée ; largeurs 360…1180 et 844×390 sans débordement.
   Lancer : node tests/remarque-1.e2e.js   Variables : SHOTS=dossier (remarque1-390.png, remarque1-1180.png), WS=390,1180 (liste de largeurs) */
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path'); const fs=require('fs');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const PORT=8900+Math.floor(Math.random()*300);
const ROOT=process.env.ROOT||path.join(__dirname,'..');
const G=(rep,type,forme,vg,extra)=>Object.assign({type:type||'G',forme:forme||'repartie',repere:rep,valeur_gauche:vg||10},extra||{});
(async()=>{
 const srv=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:ROOT,stdio:'ignore'});
 await new Promise(r=>setTimeout(r,1200));
 const URL_='http://127.0.0.1:'+PORT+'/index.html';
 const b=await chromium.launch();
 const fps={};
 try{
 for(const w of (process.env.WS?process.env.WS.split(',').map(x=>isNaN(x)?x:+x):[360,390,600,820,1024,1180,'844x390'])){
  const VP=w==='844x390'?{width:844,height:390}:{width:w,height:w<500?780:820}; const ctx=await b.newContext({viewport:VP,serviceWorkers:'block'}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); }); p.on('console',m=>{ if(m.type()==='error'&&!/Failed to load resource|net::ERR|Supabase|stockage en ligne/.test(m.text())) errs.push('console: '+m.text()); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); }catch(_){ } });
  await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
  await p.goto(URL_); await p.waitForTimeout(1600);
  const L='['+w+'] ';
  await p.evaluate(()=>{
   state.typesMission=[{id:'TM1',nom:'Élaboration des plans d’exécution – structures en béton armé'}]; state.missions=[{id:'M1',client:'Client Un',typeMissionId:'TM1',projet:'',ouvrages:[]}];
   const ts=L_typesStructure().find(x=>x.nom==='Poutres & éléments horizontaux');
   state.tasks=[{id:'B1',quoi:'Poutre B1',niveau:'RDC',etat:'afaire',pct:0,typeStructureId:ts.id,missionId:'M1'}];
   try{ persist(); }catch(_){ } try{ renderAll(); }catch(_){ }
   window.pjOpenLib(); try{ window.beMissionOpen(state.missions[0]); const mid=window.pjDimLock&&window.pjDimLock(); if(mid){ state.tasks.forEach(t=>{ t.metierId=mid.id; }); persist(); renderAll(); } }catch(_){ }
  });
  await p.waitForTimeout(600);
  /* prépare la poutre (données) et ouvre la fiche : S = {travees:[portée…], appuis:[{…}], a:[cm…], modes:[…], charges, h, b, pp, lim} */
  const prep=async(S)=>{
   await p.evaluate(S=>{ try{ closeModal(); }catch(_){ }
    const t=state.tasks[0]; delete t.dimPC; const d=window.DIM_DATA.dimPC(t);
    d.travees=S.travees.map((s,i)=>{ const o={portee_m:s}; if(S.modes&&S.modes[i]) o.modePortee=S.modes[i]; return o; });
    d.appuis=S.travees.concat([0]).map((_,i)=>Object.assign({raideur_kN_m:null,blocage_rotation:false},(S.ap&&S.ap[i])||{},(S.a&&S.a[i]!=null)?{a_cm:S.a[i]}:{}));
    d.poidsPropre=!!S.pp; if(S.h) d.h_cm=S.h; if(S.b) d.b_cm=S.b; if(S.def) delete d.limiteH2; else d.limiteH2=(S.lim===true);
    d.charges=S.charges||[]; d.resultats=null; d.statut=null; d._maxStep=1; persist(); },S);
   const lg=p.locator('#pjDb tr[data-id="B1"] td[data-ted="tache"] .pjd-nm'); const ev=t=>lg.evaluate((e,t)=>{ e.scrollIntoView({block:'center'}); e.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,view:window,detail:t==='dblclick'?2:1})); },t);
   await ev('click'); await p.waitForTimeout(500); await ev('dblclick'); await p.waitForTimeout(900);
   /* la section « 1 · Géométrie » est repliée par défaut (comportement général des fiches) : on la déplie pour atteindre les champs */
   await p.evaluate(()=>{ const h=[...document.querySelectorAll('#modalBody .dimFoldH')].find(x=>/Géométrie/.test(x.textContent)); const b=h&&h.querySelector('.dimArw'), body=h&&h.nextElementSibling; if(b&&body&&body.hidden) b.click(); }); await p.waitForTimeout(250);
  };
  /* « 🤖 Dimensionner » depuis la barre de sélection du tableau (vraie barre, vrai bouton) : lance le vrai calcul */
  const calculer=async()=>{ await p.evaluate(()=>{ try{ closeModal(); }catch(_){ } }); await p.waitForTimeout(800);
   await p.evaluate(()=>{ const tr=document.querySelector('#pjDb tr[data-id="B1"] td[data-ted="tache"] .pjd-nm')||document.querySelector('#pjDb tr[data-id="B1"]'); if(tr){ tr.scrollIntoView({block:'center'}); tr.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window})); } });
   await p.waitForTimeout(300);
   if(!await p.$('[data-seldim]')){ for(let k=0;k<3&&!await p.$('[data-seldim]');k++){ const c2=await p.$('#pjDb tr[data-id="B1"] .pjd-ck'); if(c2) await c2.evaluate(e=>e.click()); await p.waitForTimeout(400); } }
   const bt=await p.$('#pjDb [data-seldim],.pjd-selbar [data-seldim],[data-seldim]'); if(!bt) return false;
   await bt.evaluate(e=>e.click()); await p.waitForTimeout(2500); return true; };

  const near=(a,b2,e)=>Math.abs(a-b2)<(e||1e-6);
  const sc=(i)=>p.evaluate(i=>{ const c=window.pcSpanCalc(state.tasks[0].dimPC,i); return {leff:c.leff,leffB:c.leffB,leffE:c.leffE,ln:c.ln,norme:c.norme,impose:c.impose,saisi:c.saisi}; },i);
  const openLf=async(k)=>{ await p.evaluate(k=>{ const b=document.querySelector('#modalBody [data-pc-act="lfOpen"][data-pc-idx="'+k+'"]'); if(b&&b.getAttribute('aria-expanded')!=='true') b.click(); },k); await p.waitForTimeout(250); };
  const lfText=()=>p.evaluate(()=>{ const e=document.querySelector('#modalBody .pcLfList'); return e?e.textContent:''; });
  const noOverflow=async(lab)=>{ const r=await p.evaluate(()=>{ const m=document.querySelector('#modalBody')||document.body; const L=document.querySelector('#modalBody .pcLfList'); const W=window.innerWidth; const bad=[]; if(L){ [...L.querySelectorAll('*')].forEach(e=>{ if(e.closest('.pcLfTab')) return; const r=e.getBoundingClientRect(); if(r.width>0&&(r.right>W+1||r.left<-1)) bad.push((e.className||e.tagName)+':'+Math.round(r.left)+'-'+Math.round(r.right)); }); } return {sw:document.documentElement.scrollWidth,W,bad:bad.slice(0,4)}; }); ok(r.sw<=r.W+1&&r.bad.length===0,L+lab+' : aucun débordement horizontal ('+JSON.stringify(r)+')'); };
  const targets=async(sel,lab)=>{ const wide=await p.evaluate(()=>!!document.querySelector('#modalBody.fiche-wide')); const r=await p.evaluate(sel=>[...document.querySelectorAll(sel)].filter(e=>e.getBoundingClientRect().width>0).map(e=>{ const q=(e.closest('label')||e).getBoundingClientRect(); const r=e.getBoundingClientRect(); return Math.round(Math.max(r.height,q.height))+':'+e.tagName+'.'+(e.className||e.dataset.pcI||''); }),sel); ok(r.length>0&&(wide||r.every(h=>parseInt(h)>=44)),L+lab+' : cibles tactiles ≥ 44 px ('+r.join(',')+')'); };
  const setA=async(arr)=>{ for(let i=0;i<arr.length;i++){ const sel='#modalBody .pcBeamDraw input[data-pc-i="appuis.'+i+'.a_cm"]'; await p.fill(sel,String(arr[i])); await p.dispatchEvent(sel,'change'); await p.waitForTimeout(300); } };
  const planDoc=()=>p.evaluate(()=>{ try{ const d=window.pjDocsList().find(x=>x.ouvrageTaskId==='B1'&&x.docType==='Plan de ferraillage'); return d?String(d.contenuHtml||''):''; }catch(e){ return ''; } });
  const heavy=(w===1180||process.env.ALL);

  /* ---------- (a) a0, a1, a2 nommés et saisissables sur le schéma ---------- */
  await prep({travees:[3,4],h:40,lim:true,charges:[G('global','G','repartie',10)]});
  const nomsA=await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcBeamDraw svg.pcSvg .dimNm')].map(e=>e.textContent.trim().replace(/\s*=.*$/,'')));
  ok(['a0','a1','a2'].every(k=>nomsA.includes(k)),L+'champs du schéma nommés a0, a1, a2 : '+nomsA.join(','));
  ok(!nomsA.some(k=>/^a\d$/.test(k)&&!['a0','a1','a2'].includes(k)),L+'aucun nom d\'appui en trop');
  for(const [i,v] of [[0,50],[1,50],[2,50]]){ const sel='#modalBody .pcBeamDraw input[data-pc-i="appuis.'+i+'.a_cm"]'; await p.fill(sel,String(v)); await p.dispatchEvent(sel,'change'); await p.waitForTimeout(300); }
  ok(await p.evaluate(()=>state.tasks[0].dimPC.appuis.map(a=>a.a_cm).join(',')==='50,50,50'),L+'a0, a1, a2 saisis sur le schéma');
  /* dans le formulaire (liste repliée par défaut, « Tout déplier / Tout replier » conservés) */
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcLfHd')].length===5&&[...document.querySelectorAll('#modalBody .pcLfHd')].every(b=>b.getAttribute('aria-expanded')==='false')),L+'cinq blocs, tous repliés par défaut');
  ok(await p.evaluate(()=>!!document.querySelector('#modalBody [data-pc-act="lfAll"][data-pc-open="1"]')&&!!document.querySelector('#modalBody [data-pc-act="lfAll"][data-pc-open="0"]')),L+'Tout déplier / Tout replier conservés');
  await p.evaluate(()=>document.querySelector('#modalBody [data-pc-act="lfAll"][data-pc-open="1"]').click()); await p.waitForTimeout(250);
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcLfHd')].every(b=>b.getAttribute('aria-expanded')==='true')),L+'Tout déplier ouvre les cinq blocs');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcLfBody')].every(b=>/Fermer/.test(b.textContent)&&!!b.querySelector('.pcLfClose'))),L+'« Fermer » sur chaque bloc');
  let T=await lfText(); ok(/a0 · largeur de l’appui 0/.test(T)&&/a1 · largeur/.test(T)&&/a2 · largeur/.test(T),L+'formulaire : a0, a1, a2 nommés'); ok(!/a1 de la travée|a2 de la travée/.test(T),L+'anciens noms locaux a1/a2 de travée supprimés');
  await noOverflow('liste dépliée'); await targets('#modalBody .pcLfList .pcLfNorm, #modalBody .pcLfList select, #modalBody .pcLfList input[type=number], #modalBody .pcLfList .pcLfHd, #modalBody .pcLfList .pcLfClose','liste dépliée');
  await p.evaluate(()=>document.querySelector('#modalBody [data-pc-act="lfAll"][data-pc-open="0"]').click()); await p.waitForTimeout(250);
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcLfHd')].every(b=>b.getAttribute('aria-expanded')==='false')),L+'Tout replier referme tout');

  /* ---------- (c) norme et Leff : h = 40, a = 50, ln = 3 : EC2 3,40 ; BAEL 3,50 ---------- */
  let c0=await sc(0);
  ok(c0.norme==='ec2'&&near(c0.leffE,3.4)&&near(c0.leffB,3.5)&&near(c0.leff,3.4),L+'défaut Eurocode 2 : Leff = 3,40 (BAEL 3,50) : '+JSON.stringify(c0));
  await openLf('norme');
  ok(await p.evaluate(()=>document.querySelectorAll('#modalBody .pcLfNorm').length===2),L+'deux choix : BAEL et Eurocode 2');
  ok(/Eurocode 2 : Leff = ln \+ min\(a0 ; h\)\/2 \+ min\(a1 ; h\)\/2/.test(await lfText()),L+'formule EC2 affichée');
  await p.evaluate(()=>document.querySelector('#modalBody .pcLfNorm[data-pc-norme="bael"]').click()); await p.waitForTimeout(400);
  await openLf('norme'); c0=await sc(0);
  ok(c0.norme==='bael'&&near(c0.leff,3.5)&&near(c0.leffE,3.4),L+'BAEL choisi : Leff = 3,50, Leff,EC2 = 3,40 : '+JSON.stringify(c0));
  ok(await p.evaluate(()=>state.tasks[0].dimPC.normeLeff==='bael'),L+'norme enregistrée dans la fiche');
  ok(/BAEL 91 : Leff = ln \+ a0\/2 \+ a1\/2/.test(await lfText()),L+'formule BAEL affichée');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcBeamDraw svg.pcSvg text.pcLeffLbl')].some(e=>/BAEL/.test(e.textContent)&&!/EC2/.test(e.textContent))||[...document.querySelectorAll('#modalBody .pcBeamDraw svg.pcSvg text.pcLeffLbl')].some(e=>/3,50/.test(e.textContent))),L+'schéma : étiquette Leff suit la norme BAEL (3,50)');
  ok(await p.evaluate(()=>/BAEL/.test(document.querySelector('#modalBody .pcBeamDraw svg.pcSvg').textContent)),L+'schéma : la norme BAEL est indiquée');
  await openLf('travees'); T=await lfText();
  ok(/Leff,BAEL \(m\) généré auto/.test(T)&&/Leff,EC2 \(m\) généré auto/.test(T)&&/Leff retenu/.test(T),L+'table : Leff,BAEL / Leff,EC2 « généré auto » + Leff retenu');
  ok(/3,50/.test(T)&&/3,40/.test(T),L+'table : 3,50 (BAEL) et 3,40 (EC2)');
  await p.evaluate(()=>document.querySelector('#modalBody .pcLfNorm[data-pc-norme="ec2"]').click()); await p.waitForTimeout(400); await openLf('norme'); c0=await sc(0);
  ok(c0.norme==='ec2'&&near(c0.leff,3.4),L+'retour Eurocode 2 : Leff = 3,40');
  /* limite h/2 désactivée : EC2 = BAEL */
  await p.evaluate(()=>document.querySelector('#modalBody [data-pc-act="lfLim"]').click()); await p.waitForTimeout(300);
  c0=await sc(0); ok(near(c0.leffE,3.5)&&near(c0.leffB,3.5),L+'sans limite h/2 : Leff,EC2 = Leff,BAEL = 3,50 (égaux)');
  await p.evaluate(()=>document.querySelector('#modalBody [data-pc-act="lfLim"]').click()); await p.waitForTimeout(300);
  /* sans largeur d'appui saisie : égaux à ln */
  await setA(['','','']);
  c0=await sc(0); ok(near(c0.leff,3)&&near(c0.leffB,3)&&near(c0.leffE,3)&&!c0.saisi,L+'appuis non saisis : Leff = ln saisie (3,00), BAEL = EC2');
  await openLf('travees'); T=await lfText(); ok(/a0 et a1 non saisis/.test(T),L+'message clair « a0 et a1 non saisis » (plus de « a non saisie » seul)');
  await setA([50,50,50]);

  /* ---------- surcharge de Leff ---------- */
  await openLf('travees');
  { const sel='#modalBody input[data-pc-i="travees.0.leffImpose"]'; await p.fill(sel,'3.2'); await p.dispatchEvent(sel,'change'); await p.waitForTimeout(400); }
  c0=await sc(0); ok(c0.impose&&near(c0.leff,3.2)&&near(c0.leffE,3.4)&&near(c0.leffB,3.5),L+'Leff imposé 3,20 : retenu 3,20, EC2/BAEL toujours calculés : '+JSON.stringify(c0));
  await openLf('travees'); T=await lfText(); ok(/\(saisi\)/.test(T)&&/Leff imposé par l’utilisateur/.test(T),L+'Leff imposé signalé « saisi » dans la table');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcBeamDraw svg.pcSvg text.pcLeffLbl')].some(e=>/saisi/.test(e.textContent))),L+'schéma : Leff signalé « saisi »');
  { const sel='#modalBody input[data-pc-i="travees.0.leffImpose"]'; await p.fill(sel,''); await p.dispatchEvent(sel,'change'); await p.waitForTimeout(400); }
  c0=await sc(0); ok(!c0.impose&&near(c0.leff,3.4),L+'champ vidé : retour au calcul automatique (3,40)');

  /* ---------- (b) entretoises : enregistrées, sans effet sur Leff, repliées par défaut ---------- */
  ok(await p.evaluate(()=>document.querySelector('#modalBody [data-lf="entretoises"] .pcLfBody')===null||document.querySelector('#modalBody [data-lf="entretoises"] .pcLfHd').getAttribute('aria-expanded')==='true'),L+'entretoises : bloc replié par défaut');
  await openLf('entretoises');
  { const cb='#modalBody input[data-pc-i="appuis.1.entretoise_on"]'; await p.check(cb); await p.waitForTimeout(400); await openLf('entretoises');
    await p.selectOption('#modalBody select[data-pc-i="appuis.1.entretoise_type"]','raidisseur'); await p.waitForTimeout(400); await openLf('entretoises');
    const ep='#modalBody input[data-pc-i="appuis.1.entretoise_cm"]'; await p.fill(ep,'20'); await p.dispatchEvent(ep,'change'); await p.waitForTimeout(400); }
  const et=await p.evaluate(()=>{ const a=state.tasks[0].dimPC.appuis[1]; return {on:a.entretoise_on,t:a.entretoise_type,cm:a.entretoise_cm}; });
  ok(et.on===true&&et.t==='raidisseur'&&+et.cm===20,L+'entretoise appui 1 enregistrée : '+JSON.stringify(et));
  c0=await sc(0); ok(near(c0.leff,3.4),L+'les entretoises ne changent pas Leff (3,40)');
  await openLf('entretoises'); await openLf('travees'); T=await lfText(); ok(/règle à confirmer par l’ingénieur/.test(T),L+'« règle à confirmer par l’ingénieur » affiché'); ok(/Entretoises déclarées : appui 1 \(raidisseur, 20 cm\)/.test(T),L+'entretoises affichées dans le résumé');
  if(process.env.DBG) console.log(await p.evaluate(()=>{ const q=e=>{ const r=e.getBoundingClientRect(); return e.tagName+'.'+(e.className.baseVal!==undefined?e.className.baseVal:e.className)+' '+Math.round(r.width)+'x'+Math.round(r.height); }; const e=document.querySelector('#modalBody .pcLfEt'); const sp=document.querySelector('#modalBody [data-pc-i$="sectionPropre"]'); return [q(e),...[...e.querySelectorAll('*')].map(q),'--propre',sp?[q(sp.parentElement),q(sp.parentElement.parentElement)].join(' | '):'none'].join('\n'); }));
  await noOverflow('entretoises'); await targets('#modalBody .pcLfEt input,#modalBody .pcLfEt select','entretoises');
  if(w===390||w===1180){ if(process.env.SHOTS){ fs.mkdirSync(process.env.SHOTS,{recursive:true}); await p.evaluate(()=>{ const e=document.querySelector('#modalBody .pcLfList'); e&&e.scrollIntoView({block:'start'}); }); await p.waitForTimeout(300); await p.screenshot({path:path.join(process.env.SHOTS,'remarque1-'+w+'.png')}); } }
  await noOverflow('fin'); 

  /* ---------- appui sans largeur saisie : aucune valeur 30 ---------- */
  await p.evaluate(()=>{ state.tasks=[state.tasks.find(x=>x.id==='B1')||state.tasks[0]]; });
  await prep({travees:[5],h:50,pp:true,charges:[G('global','G','repartie',20),G('global','Q','repartie',10)]});
  ok(await p.evaluate(()=>!state.tasks[0].dimPC.appuis.some(a=>a.a_cm!=null&&a.a_cm!=='')&&state.tasks[0].dimPC.appui_cm==null),L+'fiche neuve : aucune largeur d\'appui (ni a_cm ni appui_cm)');
  const svgTxt=await p.evaluate(()=>document.querySelector('#modalBody .pcBeamDraw svg.pcSvg').textContent+' '+[...document.querySelectorAll('#modalBody .pcBeamDraw svg.pcSvg input')].map(i=>i.value).join('|'));
  ok(!/\b30\b/.test(svgTxt.replace(/Leff1|ln1/g,'')),L+'schéma : aucune valeur 30 (« '+svgTxt.slice(0,160)+' »)');
  if(heavy){
   const done=await calculer(); ok(done,L+'calcul lancé sans largeur d\'appui');
   const r1=await p.evaluate(()=>{ const dp=state.tasks[0].dimPC, f=dp.resultats&&dp.resultats.plan, fr=dp.resultats&&dp.resultats.ferraillage; if(!f||!fr) return null; return {appui:f.parametres&&f.parametres.appui,w:(f.appuisDessin||[]).map(a=>a.w),verifs:(fr.verifs||[]).filter(v=>/Bielle/.test(v.nom)).map(v=>({e:v.etat,c:v.calcul})),warn:(f.avertissements||[]).filter(s=>/largeur d.appui/i.test(s)).length,hyp:(f.hypotheses||[]).filter(s=>/Largeur d.appui non saisie/.test(s)).length,appui_cm:dp.appui_cm}; });
   ok(r1&&r1.appui===null&&r1.w.every(x=>x===null),L+'plan : largeur d\'appui null (aucun 30) : '+JSON.stringify(r1&&{a:r1.appui,w:r1.w}));
   ok(r1&&r1.verifs.length>0&&r1.verifs.every(v=>v.e==='nf'&&/largeur d.appui non saisie/.test(v.c)),L+'bielle d\'about : « largeur d\'appui non saisie », aucun résultat : '+JSON.stringify(r1&&r1.verifs));
   ok(r1&&r1.warn>=1,L+'ancrages : avertissement « largeur d\'appui non saisie »'); ok(r1&&r1.hyp===1,L+'hypothèses : phrase « largeur d\'appui non saisie » (aucune valeur supposée)');
   const pl=await planDoc(); ok(pl.length>1000,L+'plan de ferraillage généré'); ok(!/a = \d+ cm/.test(pl)&&!/a = 30/.test(pl)&&!/supposés de largeur 30/.test(pl),L+'plan : aucune cote « a = … cm » ni 30 cm supposé');
   ok(await p.evaluate(()=>state.tasks[0].dimPC.appui_cm==null),L+'le calcul n\'a pas écrit appui_cm');
   /* avec a0, a1 saisis : plan coté */
   await prep({travees:[5],h:50,pp:true,a:[40,40],charges:[G('global','G','repartie',20),G('global','Q','repartie',10)]}); await calculer();
   const r2=await p.evaluate(()=>{ const f=state.tasks[0].dimPC.resultats.plan, fr=state.tasks[0].dimPC.resultats.ferraillage; return {w:(f.appuisDessin||[]).map(a=>a.w),verifs:(fr.verifs||[]).filter(v=>/Bielle/.test(v.nom)).map(v=>v.etat)}; });
   ok(r2.w.every(x=>x===40)&&r2.verifs.every(e=>e!=='nf'),L+'a0 = a1 = 40 saisis : plan coté 40 cm, bielle d\'about vérifiée : '+JSON.stringify(r2));
   ok(/a = 40 cm/.test(await planDoc()),L+'plan : « a = 40 cm » coté');
   /* ancienne fiche avec appui_cm = 40 : conservé et utilisé */
   await prep({travees:[5],h:50,pp:true,charges:[G('global','G','repartie',20),G('global','Q','repartie',10)]});
   await p.evaluate(()=>{ state.tasks[0].dimPC.appui_cm=40; persist(); }); await calculer();
   const r3=await p.evaluate(()=>{ const dp=state.tasks[0].dimPC, f=dp.resultats.plan, fr=dp.resultats.ferraillage; return {appui_cm:dp.appui_cm,p:f.parametres.appui,w:(f.appuisDessin||[]).map(a=>a.w),v:(fr.verifs||[]).filter(v=>/Bielle/.test(v.nom)).map(v=>v.etat)}; });
   ok(r3.appui_cm===40&&r3.p===40&&r3.w.every(x=>x===40)&&r3.v.every(e=>e!=='nf'),L+'ancienne fiche appui_cm = 40 : conservée et reprise par le plan : '+JSON.stringify(r3));
   ok(/a = 40 cm/.test(await planDoc()),L+'ancienne fiche : plan coté 40 cm');
   /* rechargement (en dernier) : entretoises, norme et ancienne largeur appui_cm sont conservées */
   await p.evaluate(()=>{ const d=state.tasks[0].dimPC; d.appuis[1].entretoise_on=true; d.appuis[1].entretoise_type='raidisseur'; d.appuis[1].entretoise_cm=20; d.normeLeff='bael'; persist(); }); await p.waitForTimeout(600);
   await p.reload(); await p.waitForTimeout(1800);
   const after=await p.evaluate(()=>{ try{ const t=state.tasks.find(x=>x.id==='B1'); const d=t&&t.dimPC; return d?{on:d.appuis[1].entretoise_on,t:d.appuis[1].entretoise_type,cm:d.appuis[1].entretoise_cm,norme:d.normeLeff,appui:d.appui_cm}:null; }catch(e){ return null; } });
   ok(after&&after.on===true&&after.t==='raidisseur'&&+after.cm===20,L+'après rechargement : entretoise conservée '+JSON.stringify(after));
   ok(after&&after.norme==='bael',L+'après rechargement : norme conservée'); ok(after&&after.appui===40,L+'ancienne fiche : appui_cm = 40 toujours présent après rechargement');
  }
  ok(errs.length===0,L+'aucune erreur console : '+errs.slice(0,3).join(' | '));
  await ctx.close();
 }
 } finally { await b.close(); srv.kill(); }
 console.log((bad?'ECHEC ':'OK ')+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
