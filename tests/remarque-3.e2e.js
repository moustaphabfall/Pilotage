/* Test navigateur : REMARQUE 3 (Poutre continue, 1 · Géométrie) — « Rive affleurante & fusion des appuis » :
   plus de bloc « 3 · Appuis » (numérotation 1 · 2 · 3) ; réglages d'appui (largeur a, type, raideur, rive affleurante, entretoises) dans 1 · Géométrie ; anciennes données conservées après rechargement ;
   nu extérieur affleurant sur le schéma et sur le plan ; appui de 40 cm dessiné 40 cm (schéma et plan) ; Leff inchangé par l'affleurement ; largeurs 360…1180 et 844×390 sans débordement.
   Lancer : node tests/remarque-3.e2e.js   Variables : SHOTS=dossier (remarque3-390.png, remarque3-1180.png), WS=390,1180 (liste de largeurs), ALL=1 (calcul + plan à toutes les largeurs) */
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
  const VP=w==='844x390'?{width:844,height:390}:{width:w,height:w<500?780:820}; const ctx=await b.newContext({viewport:VP,serviceWorkers:'block',deviceScaleFactor:+(process.env.DSF||1)}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); }); p.on('console',m=>{ if(m.type()==='error'&&!/Failed to load resource|net::ERR|Supabase|stockage en ligne/.test(m.text())) errs.push('console: '+m.text()); });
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
  const blocs=()=>p.evaluate(()=>[...document.querySelectorAll('#modalBody .dimFoldH')].map(h=>h.textContent.replace(/\s+/g,' ').trim()));
  const beamBox=()=>p.evaluate(()=>{ const svg=document.querySelector('#modalBody .pcBeamDraw svg.pcSvg'); const g=[...svg.querySelectorAll('polygon,path,rect')]; /* faces du volume 3D de la poutre */ const bx=svg.querySelectorAll('[class*="pcBox"],.pcBeamFace'); return null; });
  /* géométrie du schéma : x du nu gauche de la poutre et du nu gauche de l'appui 0 (rectangle .pcApRect) */
  const geo=()=>p.evaluate(()=>{ const svg=document.querySelector('#modalBody .pcBeamDraw svg.pcSvg'); const ap=[...svg.querySelectorAll('rect.pcApRect')].map(e=>e.getBoundingClientRect()); const bm=svg.querySelector('[data-pc-beam],g.pcBeam3d,.pcBeamBody'); 
   const pts=[...svg.querySelectorAll('polygon')].filter(e=>/fill/.test(e.outerHTML)).map(e=>e.getBoundingClientRect()); const bl=Math.min(...pts.map(r=>r.left)), br=Math.max(...pts.map(r=>r.right)); return {apL:ap.length?ap[0].left:null,apR:ap.length?ap[ap.length-1].right:null,bL:isFinite(bl)?bl:null,bR:isFinite(br)?br:null,n:pts.length}; });

  /* ---------- (c) bloc « 3 · Appuis » supprimé, numérotation 1 · 2 · 3 ---------- */
  await prep({travees:[6.15],h:50,b:20,lim:true,pp:false,a:[40,40],charges:[G('global','G','repartie',10)]});
  { const B=await blocs();
    ok(!B.some(t=>/Appuis/.test(t.replace(/^\d+\s*·\s*/,'')) && /^\d+\s*·\s*Appuis/.test(t)),L+'plus de bloc « Appuis » : '+B.join(' | '));
    ok(await p.evaluate(()=>![...document.querySelectorAll('#modalBody h5')].some(h=>/Appuis\s*$/.test(h.textContent))&&!/3 · Appuis/.test(document.querySelector('#modalBody').textContent)),L+'aucun titre « 3 · Appuis »');
    const H=await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcFormPanel>h5')].map(h=>h.textContent.replace(/\s+/g,' ').trim()));
    H.length=Math.min(H.length,3); ok(H.length===3&&/^1 · Géométrie/.test(H[0])&&/^2 · Matériau/.test(H[1])&&/^3 · Chargement/.test(H[2]),L+'numérotation 1 · Géométrie, 2 · Matériau, 3 · Chargement : '+H.join(' | '));
    ok(!H.some(x=>/^4 ·/.test(x)),L+'plus de bloc 4'); }

  /* ---------- réglages d'appui réunis dans 1 · Géométrie ---------- */
  await p.evaluate(()=>document.querySelector('#modalBody [data-pc-act="lfAll"][data-pc-open="1"]').click()); await p.waitForTimeout(300);
  { const T=await lfText();
    ok(await p.evaluate(()=>['appuis','types','rives','entretoises'].every(k=>!!document.querySelector('#modalBody .pcLfList [data-lf="'+k+'"]'))),L+'1 · Géométrie contient : largeur a, type/raideur, rive affleurante, entretoises');
    ok(/a0 · largeur/.test(T)&&/Appui 0 · type/.test(T)&&/Appui 0 \(rive gauche\) : nu extérieur affleurant/.test(T)&&/Appui 1 \(rive droite\) : nu extérieur affleurant/.test(T)&&/entretoise/i.test(T),L+'champs d\'appui présents dans la liste');
    ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcLfList [data-lf="rives"] input[type=checkbox]')].length===2&&[...document.querySelectorAll('#modalBody .pcLfList [data-lf="rives"] input[type=checkbox]')].every(c=>c.checked)),L+'« Nu extérieur affleurant » : une case par appui de rive, cochée par défaut');
    ok(/À confirmer par l’ingénieur/.test(T)&&/Leff[^.]*n’est pas modifiée/.test(T),L+'« à confirmer par l\'ingénieur » : Leff non modifiée par l\'affleurement');
    ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcLfBody')].every(b=>!!b.querySelector('.pcLfClose')&&/Fermer/.test(b.textContent))),L+'« Fermer » sur chaque bloc');
    ok(await p.evaluate(()=>!!document.querySelector('#modalBody [data-pc-act="lfAll"][data-pc-open="0"]')),L+'Tout déplier / Tout replier présents');
    await noOverflow('liste dépliée'); await targets('#modalBody .pcLfList [data-lf="types"] select,#modalBody .pcLfList [data-lf="rives"] input,#modalBody .pcLfList [data-lf="rives"] .pcLfChk','types et rives'); }

  /* ---------- type d'appui et raideur depuis 1 · Géométrie (mêmes données que le schéma) ---------- */
  await p.selectOption('#modalBody select[data-pc-i="appuis.1.typeSel"]','elastique'); await p.waitForTimeout(400);
  { const a=await p.evaluate(()=>{ const x=state.tasks[0].dimPC.appuis[1]; return {k:x.raideur_kN_m,r:x.blocage_rotation,t:x.typeAppui}; }); ok(a.k>0&&a.r===false&&a.t==='elastique',L+'type « élastique » : raideur par défaut enregistrée '+JSON.stringify(a)); }
  await openLf('types');
  { const kk='#modalBody input[data-pc-i="appuis.1.kElast"]'; ok(!!(await p.$(kk)),L+'champ raideur k affiché pour un appui élastique'); await p.fill(kk,'5000'); await p.dispatchEvent(kk,'change'); await p.waitForTimeout(400); }
  ok(await p.evaluate(()=>state.tasks[0].dimPC.appuis[1].raideur_kN_m===5000),L+'raideur k = 5000 kN/m enregistrée');
  await openLf('types'); await p.selectOption('#modalBody select[data-pc-i="appuis.1.typeSel"]','articule'); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>{ const x=state.tasks[0].dimPC.appuis[1]; return x.raideur_kN_m===null&&!x.blocage_rotation; }),L+'retour articulé : appui rigide'); await openLf('types');
  await p.selectOption('#modalBody select[data-pc-i="appuis.0.typeSel"]','encastrement'); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>state.tasks[0].dimPC.appuis[0].blocage_rotation===true),L+'rive gauche : encastrement enregistré'); await openLf('types');
  await p.selectOption('#modalBody select[data-pc-i="appuis.0.typeSel"]','simple'); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>state.tasks[0].dimPC.appuis[0].blocage_rotation===false),L+'rive gauche : retour appui simple'); await openLf('types');

  /* ---------- (a) affleurement sur le schéma : nu de poutre = nu extérieur de l'appui ---------- */
  await p.evaluate(()=>{ [...document.querySelectorAll('#modalBody .pcLfHd')].forEach(b=>{ if(b.getAttribute('aria-expanded')==='true') b.click(); }); }); await p.waitForTimeout(300);
  let g=await geo(); const near2=(a,b2)=>a!=null&&b2!=null&&Math.abs(a-b2)<=1.5;
  ok(g.n>0&&near2(g.bL,g.apL)&&g.bR>=g.apR-1.5&&g.bR<=g.apR+14,L+'schéma : nu extérieur de la poutre affleure le nu de l\'appui (poutre '+Math.round(g.bL)+'…'+Math.round(g.bR)+' ; appuis '+Math.round(g.apL)+'…'+Math.round(g.apR)+')');
  const c1=await sc(0); ok(near(c1.leff,6.15+0.2+0.2)||near(c1.leff,6.15+0.4),L+'Leff inchangé par l\'affleurement : '+c1.leff);
  /* décocher la rive gauche : la poutre s'arrête à l'axe, l'appui dépasse */
  await p.evaluate(()=>{ [...document.querySelectorAll('#modalBody .pcLfHd')].forEach(b=>{ if(b.dataset.pcIdx==='rives'&&b.getAttribute('aria-expanded')!=='true') b.click(); }); }); await p.waitForTimeout(300);
  await p.uncheck('#modalBody input[data-pc-i="appuis.0.nuAffl"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>state.tasks[0].dimPC.appuis[0].nuAffl===false&&state.tasks[0].dimPC.appuis[1].nuAffl===undefined),L+'case décochée enregistrée (clé nuAffl), l\'autre rive inchangée');
  g=await geo(); ok(g.bL>g.apL+3,L+'rive gauche non affleurante : l\'appui dépasse de la poutre ('+Math.round(g.apL)+' < '+Math.round(g.bL)+')');
  ok(near(c1.leff,(await sc(0)).leff),L+'Leff identique case cochée ou non');
  await p.check('#modalBody input[data-pc-i="appuis.0.nuAffl"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>state.tasks[0].dimPC.appuis[0].nuAffl===true),L+'case recochée');

  /* ---------- appui 40 cm : dessiné 40 cm, utilisé 40 cm ---------- */
  { const px=await p.evaluate(()=>{ const svg=document.querySelector('#modalBody .pcBeamDraw svg.pcSvg'); const r=[...svg.querySelectorAll('rect.pcApRect')].map(e=>+e.getAttribute('width')); const cot=[...svg.querySelectorAll('.dimNm')].map(e=>e.textContent.trim()); const sx=(svg.viewBox.baseVal.width)?1:1; return {w:r,cot,k:window.pcSpanCalc(state.tasks[0].dimPC,0).a1}; });
    ok(px.w.length===2&&px.w[0]===px.w[1]&&px.k===40,L+'schéma : deux appuis de même largeur, a0 = 40 : '+JSON.stringify(px));
    const ratio=await p.evaluate(()=>{ const svg=document.querySelector('#modalBody .pcBeamDraw svg.pcSvg'); const ap=svg.querySelector('rect.pcApRect'); const lbl=[...svg.querySelectorAll('text.pcLeffLbl')][0]; const cl=state.tasks[0].dimPC; const L=window.pcLeffs(cl)[0]; const pos=[...svg.querySelectorAll('rect.pcApRect')].map(e=>+e.getAttribute('x')+(+e.getAttribute('width'))/2); const sx=(pos[1]-pos[0])/L; return {a:(+ap.getAttribute('width'))/sx*100}; });
    ok(Math.abs(ratio.a-40)<1.2,L+'schéma : largeur dessinée = 40 cm à l\'échelle (mesuré '+ratio.a.toFixed(1)+' cm)'); }
  /* anciennes fiches : sans clé nuAffl, aucune clé ajoutée par la simple ouverture */
  await prep({travees:[4],h:50,a:[30,30],charges:[G('global','G','repartie',10)]});
  ok(await p.evaluate(()=>state.tasks[0].dimPC.appuis.every(a=>a.nuAffl===undefined)&&window.pcAffl(state.tasks[0].dimPC,0)===true),L+'ancienne fiche : aucune clé ajoutée à l\'ouverture, rive traitée comme affleurante');
  /* appui sans largeur : rien à affleurer, aucune valeur par défaut */
  await prep({travees:[4],h:50,charges:[G('global','G','repartie',10)]});
  ok(await p.evaluate(()=>window.pcAffl(state.tasks[0].dimPC,0)===false),L+'appui sans largeur saisie : pas d\'affleurement dessiné (aucune valeur supposée)');
  await prep({travees:[6.15],h:50,b:20,lim:true,pp:false,a:[40,40],charges:[G('global','G','repartie',10)]});
  await p.evaluate(()=>document.querySelector('#modalBody [data-pc-act="lfAll"][data-pc-open="1"]').click()); await p.waitForTimeout(300);
  await noOverflow('fin dépliée');
  if(w===390||w===1180){ if(process.env.SHOTS){ fs.mkdirSync(process.env.SHOTS,{recursive:true}); await prep({travees:[6.15],h:50,b:20,lim:true,a:[40,40],charges:[G('global','G','repartie',10)]}); await p.evaluate(()=>document.querySelector('#modalBody [data-pc-act="lfAll"][data-pc-open="1"]').click()); await p.waitForTimeout(300); await p.evaluate(()=>{ const e=document.querySelector('#modalBody .pcBeamDraw'); e&&e.scrollIntoView({block:'start'}); }); await p.waitForTimeout(300); await p.screenshot({path:path.join(process.env.SHOTS,'remarque3-'+w+'.png')}); } }
  await prep({travees:[6.15],h:50,b:20,lim:true,pp:false,a:[40,40],charges:[G('global','G','repartie',10)]});
  if(heavy){
   const done=await calculer(); ok(done,L+'calcul lancé (poutre ln = 6,15 m, appuis 40 cm)');
   const r=await p.evaluate(()=>{ const dp=state.tasks[0].dimPC, f=dp.resultats&&dp.resultats.plan; if(!f) return null; return {w:(f.appuisDessin||[]).map(a=>a.w),affl:(f.appuisDessin||[]).map(a=>a.affl),leffs:window.pcLeffs(dp),appui:f.parametres.appui}; });
   ok(r&&r.w.length===2&&r.w.every(x=>x===40),L+'plan : appuis dessinés 40 cm : '+JSON.stringify(r));
   ok(r&&r.affl.every(x=>x===true),L+'plan : rives affleurantes par défaut');
   ok(r&&near(r.leffs[0],6.15+0.2+0.2),L+'Leff = ln + a0/2 + a1/2 = 6,55 m inchangé : '+(r&&r.leffs[0]));
   const pl=await planDoc(); ok(pl.length>1000,L+'plan de ferraillage généré'); ok(/a = 40 cm/.test(pl),L+'plan : cote « a = 40 cm »');
   /* élévation : la poutre (coffrage) s'étend d'un nu extérieur à l'autre : largeur = Σ ln + a0 + a1 en m = 6,15 + 0,40 + 0,40 = 6,95 m */
   const el=await p.evaluate(()=>{ const dp=state.tasks[0].dimPC, P=dp.resultats.plan; const sc=window.fplElevScenesTest?null:null; return {x0:P.travees[0].x0,x1:P.travees[P.travees.length-1].x1}; });
   ok(el&&near(el.x1-el.x0,6.55,0.011),L+'plan : axe à axe = 6,55 m : '+JSON.stringify(el));
   /* rive décochée : le plan suit */
   await p.evaluate(()=>{ const dp=state.tasks[0].dimPC; dp.appuis[0].nuAffl=false; persist(); });
   const r2=await p.evaluate(()=>{ const dp=state.tasks[0].dimPC; const P=window.ferraillagePoutrePlan(dp.resultats,dp); return {affl:P.appuisDessin.map(a=>a.affl),w:P.appuisDessin.map(a=>a.w)}; });
   ok(r2.affl[0]===false&&r2.affl[1]===true&&r2.w.every(x=>x===40),L+'plan : la rive décochée est transmise au dessin, largeur toujours 40 : '+JSON.stringify(r2));
   await p.evaluate(()=>{ delete state.tasks[0].dimPC.appuis[0].nuAffl; persist(); });
   /* ancienne fiche (sans clé nuAffl) : rives affleurantes, données conservées après rechargement */
   await p.evaluate(()=>{ const d=state.tasks[0].dimPC; d.appuis[1].entretoise_on=true; d.appuis[1].entretoise_type='raidisseur'; d.appuis[1].entretoise_cm=20; d.appuis[1].raideur_kN_m=7000; d.appuis[1].kSaisi=true; d.normeLeff='bael'; d.appuis[0].nuAffl=false; persist(); }); await p.waitForTimeout(600);
   await p.reload(); await p.waitForTimeout(1800);
   const after=await p.evaluate(()=>{ try{ const d=state.tasks.find(x=>x.id==='B1').dimPC; return {on:d.appuis[1].entretoise_on,t:d.appuis[1].entretoise_type,cm:d.appuis[1].entretoise_cm,k:d.appuis[1].raideur_kN_m,norme:d.normeLeff,a:d.appuis.map(x=>x.a_cm),aff:d.appuis[0].nuAffl}; }catch(e){ return null; } });
   ok(after&&after.on===true&&after.t==='raidisseur'&&+after.cm===20&&after.k===7000&&after.norme==='bael'&&after.a.join()==='40,40'&&after.aff===false,L+'après rechargement : appui, raideur, entretoise, norme et affleurement conservés '+JSON.stringify(after));
  }
  ok(errs.length===0,L+'aucune erreur console : '+errs.slice(0,3).join(' | '));
  await ctx.close();
 }
 } finally { await b.close(); srv.kill(); }
 console.log((bad?'ECHEC ':'OK ')+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
