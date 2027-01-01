/* Test navigateur : REMARQUE 2 (Poutre continue, 1 · Géométrie) — « Saisie tabulaire des poutres » : Mode Tableau en plus du Mode Schéma, synchronisés dans les deux sens (mêmes données dp.travees / dp.appuis / b×h) ;
   bascule Schéma / Tableau mémorisée dans la fiche ; ＋ / － travées ; copier-coller valide et invalide (message, rien de modifié) ; Leff auto selon la norme (BAEL / Eurocode 2) ;
   persistance après rechargement ; ancienne fiche (sans mode) = Schéma ; largeurs 360…1180 et 844×390 sans débordement horizontal de la page.
   Lancer : node tests/remarque-2.e2e.js   Variables : SHOTS=dossier (remarque2-390.png, remarque2-1180.png), WS=390,1180 (liste de largeurs) */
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
  const sc=(i)=>p.evaluate(i=>{ const c=window.pcSpanCalc(state.tasks[0].dimPC,i); return {leff:c.leff,leffB:c.leffB,leffE:c.leffE,ln:c.ln,norme:c.norme,impose:c.impose,saisi:c.saisi}; },i);
  const near=(a,b2,e)=>Math.abs(a-b2)<(e||1e-6);
  const D=()=>p.evaluate(()=>{ const d=state.tasks[0].dimPC; return {n:d.travees.length,p:d.travees.map(t=>t.portee_m),a:d.appuis.map(x=>x.a_cm==null?null:x.a_cm),b:d.b_cm,h:d.h_cm,mode:d.saisieMode,norme:d.normeLeff}; });
  const fillT=async(key,v)=>{ const sel='#modalBody .pcTbl input[data-pc-i="'+key+'"]'; await p.fill(sel,String(v)); await p.dispatchEvent(sel,'change'); await p.waitForTimeout(300); };
  const fillS=async(key,v)=>{ const sel='#modalBody .pcBeamDraw input[data-pc-i="'+key+'"]'; await p.fill(sel,String(v)); await p.dispatchEvent(sel,'change'); await p.waitForTimeout(300); };
  const valT=key=>p.evaluate(k=>{ const e=document.querySelector('#modalBody .pcTbl input[data-pc-i="'+k+'"]'); return e?e.value:null; },key);
  const valS=key=>p.evaluate(k=>{ const e=document.querySelector('#modalBody .pcBeamDraw input[data-pc-i="'+k+'"]'); return e?e.value:null; },key);
  const clickAct=async(act,extra)=>{ await p.evaluate(([a,x])=>{ const b=document.querySelector('#modalBody [data-pc-act="'+a+'"]'+(x||'')); if(b) b.click(); },[act,extra]); await p.waitForTimeout(350); };
  const msg=()=>p.evaluate(()=>{ const e=document.querySelector('#modalBody .pcTblMsg'); return e?e.textContent:''; });
  const rowsN=()=>p.evaluate(()=>document.querySelectorAll('#modalBody .pcTbl tbody tr[data-tr]').length);
  const pasteApply=async(txt)=>{ await p.evaluate(()=>{ const d=document.querySelector('#modalBody .pcTblPaste'); if(d) d.open=true; }); await p.fill('#modalBody [data-pc-tbl-ta]',txt); await clickAct('tblApply'); };
  const noOverflow=async(lab)=>{ const r=await p.evaluate(()=>{ const W=window.innerWidth; const bad=[]; const T=document.querySelector('#modalBody .pcTbl'); if(T){ [...T.querySelectorAll('*')].forEach(e=>{ if(e.closest('.pcTblW')) return; const r=e.getBoundingClientRect(); if(r.width>0&&(r.right>W+1||r.left<-1)) bad.push((e.className||e.tagName)+':'+Math.round(r.left)+'-'+Math.round(r.right)); }); } const w=document.querySelector('#modalBody .pcTblW'); return {sw:document.documentElement.scrollWidth,W,bad:bad.slice(0,4),wr:w?Math.round(w.getBoundingClientRect().right):0}; }); ok(r.sw<=r.W+1&&r.bad.length===0&&r.wr<=r.W+1,L+lab+' : aucun débordement horizontal de la page ('+JSON.stringify(r)+')'); };
  const targets=async(sel,lab)=>{ const r=await p.evaluate(sel=>[...document.querySelectorAll(sel)].filter(e=>e.getBoundingClientRect().width>0).map(e=>{ const r=e.getBoundingClientRect(); return Math.round(Math.max(r.height,(e.closest('label')||e).getBoundingClientRect().height))+(r.height<44?':'+e.outerHTML.slice(0,90):''); }),sel); ok(r.length>0&&r.every(h=>parseInt(h)>=44),L+lab+' : cibles tactiles ≥ 44 px ('+r.join(',')+')'); };
  const heavy=(w===1180||w===390||process.env.ALL);

  /* ---------- (a) ancienne fiche (sans mode) : Schéma, bascule visible, rien déplié ---------- */
  await prep({travees:[3,4],h:40,b:25,lim:true,charges:[G('global','G','repartie',10)]});
  ok(await p.evaluate(()=>state.tasks[0].dimPC.saisieMode===undefined),L+'fiche existante : aucun mode enregistré');
  ok(await p.$('#modalBody .pcTblModeBar')!==null&&await p.$('#modalBody .pcTbl')===null,L+'mode Schéma par défaut : bascule présente, tableau absent');
  ok(await p.evaluate(()=>{ const b=[...document.querySelectorAll('#modalBody .pcTblMd')]; return b.length===2&&b[0].getAttribute('aria-checked')==='true'&&b[1].getAttribute('aria-checked')==='false'; }),L+'Schéma coché par défaut');
  await targets('#modalBody .pcTblMd','bouton de bascule');
  ok(await p.$('#modalBody .pcBeamDraw svg.pcSvg input[data-pc-i="travees.0.portee_m"]')!==null,L+'le schéma garde ses champs de saisie');

  /* ---------- (b) bascule vers le tableau ---------- */
  await clickAct('tblMode','[data-pc-mode="tableau"]');
  ok(await p.$('#modalBody .pcTbl')!==null&&await rowsN()===2,L+'Mode Tableau : une ligne par travée (2)');
  ok((await D()).mode==='tableau',L+'mode mémorisé dans la fiche (saisieMode)');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcTbl thead th')].map(x=>x.textContent).join('|')==='Travée|Longueur (ln / Leff)|b × h|Appuis / entretoises|Leff auto'),L+'colonnes : Travée | Longueur (ln / Leff) | b × h | Appuis / entretoises | Leff auto');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcTbl tbody tr[data-tr] th')].map(x=>x.textContent.replace(/[▾▴]/g,'').trim()).join('|')==='Travée 1|Travée 2'),L+'lignes Travée 1, Travée 2');
  ok(await p.$('#modalBody .pcTbl .pcTblDet')===null,L+'rien déplié par défaut');
  ok(await p.$('#modalBody .pcBeamDraw svg.pcSvg')!==null,L+'le schéma reste affiché et synchronisé');
  ok(await p.evaluate(()=>!!document.querySelector('#modalBody [data-pc-act="addSpan"][data-pc-side="right"].pcTblBt')&&!!document.querySelector('#modalBody [data-pc-act="removeSpan"].pcTblBt')&&!!document.querySelector('#modalBody .pcTbl [data-pc-act="tblAll"]')),L+'boutons ＋ / － travée et Tout déplier / Tout replier présents');
  await targets('#modalBody .pcTbl .pcTblBt, #modalBody .pcTbl .pcTblIn, #modalBody .pcTbl .pcTblSel, #modalBody .pcTbl .pcTblEx','cibles du tableau');
  await noOverflow('tableau fermé');

  /* ---------- (c) tableau → schéma ---------- */
  await fillT('travees.0.portee_m',5);
  ok(near((await D()).p[0],5)&&await valS('travees.0.portee_m')==='5',L+'longueur saisie dans le tableau : fiche et schéma mis à jour ('+await valS('travees.0.portee_m')+')');
  await fillT('appuis.0.a_cm',50); await fillT('appuis.1.a_cm',40);
  ok((await D()).a.slice(0,2).join(',')==='50,40'&&await valS('appuis.0.a_cm')==='50'&&await valS('appuis.1.a_cm')==='40',L+'largeurs a0, a1 saisies dans le tableau : visibles sur le schéma');
  ok(await valT('appuis.1.a_cm')==='40',L+'a1 commun aux deux travées (même donnée)');
  await fillT('b_cm',30); await fillT('h_cm',45);
  { const d=await D(); ok(d.b===30&&d.h===45,L+'b × h saisi dans le tableau : section commune mise à jour ('+d.b+'×'+d.h+')'); }
  ok(await p.evaluate(()=>/30/.test((document.querySelector('#modalBody .pcBeamDraw svg.pcSvg')||{textContent:''}).textContent)||[...document.querySelectorAll('#modalBody .pcBeamDraw input')].some(i=>i.value==='30')),L+'section visible sur le schéma');

  /* ---------- (d) schéma → tableau ---------- */
  await fillS('travees.1.portee_m',7);
  ok(await valT('travees.1.portee_m')==='7',L+'longueur saisie sur le schéma : tableau mis à jour');
  await fillS('appuis.2.a_cm',35);
  ok(await valT('appuis.2.a_cm')==='35',L+'a2 saisi sur le schéma : tableau mis à jour');

  /* ---------- (e) Leff auto selon la norme (EC2 puis BAEL) ---------- */
  const leffCell=i=>p.evaluate(i=>{ const e=document.querySelector('#modalBody .pcTbl tr[data-tr="'+i+'"] .pcTblAuto'); return e?e.textContent:''; },i);
  await p.evaluate(()=>{ const d=state.tasks[0].dimPC; d.normeLeff='ec2'; persist(); }); await clickAct('lfNorme','[data-pc-norme="ec2"]');
  { const c=await sc(0); const t=await leffCell(0); ok(t.includes(String(c.leff.toFixed(2)).replace('.',','))&&/EC2/.test(t)&&c.norme==='ec2',L+'Leff auto (Eurocode 2) = '+c.leff+' : « '+t.trim()+' »'); }
  await clickAct('lfNorme','[data-pc-norme="bael"]');
  { const c=await sc(0); const t=await leffCell(0); ok(t.includes(String(c.leff.toFixed(2)).replace('.',','))&&/BAEL/.test(t)&&c.norme==='bael',L+'Leff auto (BAEL) = '+c.leff+' : « '+t.trim()+' »'); }
  ok(await p.evaluate(()=>{ const c=document.querySelector('#modalBody .pcTbl .pcTblAuto'); const i=document.querySelector('#modalBody .pcTbl .pcTblIn'); return c&&!c.querySelector('input')&&getComputedStyle(c).fontStyle==='italic'&&getComputedStyle(i).fontStyle!=='italic'; }),L+'Leff généré distinct (italique, non modifiable) des champs saisis');
  await clickAct('lfNorme','[data-pc-norme="ec2"]');

  /* ---------- (f) ＋ / － travées ---------- */
  await clickAct('addSpan','.pcTblBt'); ok(await rowsN()===3&&(await D()).n===3,L+'＋ : 3 travées (tableau et fiche)');
  ok(await p.evaluate(()=>document.querySelectorAll('#modalBody .pcBeamDraw svg.pcSvg [data-pc-i^="travees."][data-pc-i$=".portee_m"]').length===3),L+'＋ : le schéma a 3 champs de longueur');
  await clickAct('removeSpan','.pcTblBt'); ok(await rowsN()===2&&(await D()).n===2,L+'− : retour à 2 travées');
  await clickAct('removeSpan','.pcTblBt'); await clickAct('removeSpan','.pcTblBt'); ok(await rowsN()===1,L+'− : au moins une travée reste');
  await clickAct('addSpan','.pcTblBt'); ok(await rowsN()===2,L+'＋ : 2 travées');

  /* ---------- (g) Tout déplier / Tout replier : entretoises par appui ---------- */
  await clickAct('tblAll','[data-pc-open="1"]');
  ok(await p.evaluate(()=>document.querySelectorAll('#modalBody .pcTbl .pcTblDet').length===2&&document.querySelectorAll('#modalBody .pcTbl .pcTblDet .pcLfClose').length===2),L+'Tout déplier : détails (entretoises) de chaque travée, « Fermer » présent');
  await p.evaluate(()=>{ const c=document.querySelector('#modalBody .pcTbl .pcTblDet input[data-pc-i="appuis.1.entretoise_on"]'); if(c){ c.checked=true; c.dispatchEvent(new Event('change',{bubbles:true})); } }); await p.waitForTimeout(350);
  ok(await p.evaluate(()=>state.tasks[0].dimPC.appuis[1].entretoise_on===true),L+'entretoise de l’appui 1 déclarée dans le tableau (donnée de la remarque 1)');
  await clickAct('tblAll','[data-pc-open="0"]'); ok(await p.$('#modalBody .pcTbl .pcTblDet')===null,L+'Tout replier');
  await p.evaluate(()=>{ const d=state.tasks[0].dimPC; delete d.appuis[1].entretoise_on; persist(); });

  /* ---------- (h) copier-coller invalide : message, rien de modifié ---------- */
  const avant=JSON.stringify(await D());
  for(const [txt,re] of [['abc\t25x50\t30\t30',/invalide/],['6\t25x50\t30\t30\n4\t25x50\t99\t30',/deux largeurs différentes/],['6\t25 par 50',/section/],['',/vide/]]){
   await pasteApply(txt); const m=await msg();
   ok(re.test(m)&&(txt===''||/Format invalide/.test(m)||/vide/.test(m)),L+'collage invalide « '+txt.replace(/\t/g,'→').replace(/\n/g,'⏎')+' » : message « '+m.slice(0,90)+' »'); }
  ok(JSON.stringify(await D())===avant,L+'collage invalide : aucune donnée modifiée');

  /* ---------- (i) copier-coller valide (bouton) ---------- */
  await pasteApply('Travée\tLongueur\tb×h\ta g\ta d\n6\t25x50\t30\t30\n4,5\t25x50\t\t30\n3\t25x50\t\t');
  { const d=await D(); ok(d.n===3&&d.p.join(',')==='6,4.5,3'&&d.b===25&&d.h===50&&d.a[0]===30&&d.a[1]===30&&d.a[2]===30,L+'collage valide : 3 travées, longueurs 6 ; 4,5 ; 3, 25×50, appuis 30 ('+JSON.stringify(d)+')'); }
  ok(/mise/.test(await msg())&&await rowsN()===3&&await valS('travees.1.portee_m')==='4.5',L+'collage valide : message de réussite, 3 lignes, schéma à jour');
  /* collage direct dans une cellule (événement paste, 2 lignes, avec colonne Travée) */
  await p.evaluate(()=>{ const c=document.querySelector('#modalBody .pcTbl input[data-pc-i="travees.0.portee_m"]'); c.focus(); const dt=new DataTransfer(); dt.setData('text/plain','Travée 1\t8\t25x50\t\t\nTravée 2\t2,5\t25x50\t\t\n'); c.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true})); }); await p.waitForTimeout(400);
  { const d=await D(); ok(d.n===2&&d.p.join(',')==='8,2.5',L+'collage dans une cellule : 2 travées 8 ; 2,5 ('+JSON.stringify(d.p)+')'); }
  /* section différente : conservée par travée, le calcul la refuse toujours (inchangé) */
  await pasteApply('8\t25x50\t\t\n2,5\t30x60\t\t');
  ok(await p.evaluate(()=>{ const d=state.tasks[0].dimPC; return d.travees[1].sectionPropre===true&&d.travees[1].b_cm===30&&d.travees[1].h_cm===60; }),L+'sections différentes collées : section propre de la travée 2 (le calcul les refuse encore)');
  await p.evaluate(()=>{ const d=state.tasks[0].dimPC; d.travees.forEach(t=>{ delete t.sectionPropre; delete t.b_cm; delete t.h_cm; }); d.b_cm=25; d.h_cm=50; persist(); });

  /* ---------- (k) retour au Schéma ---------- */
  await prep({travees:[3,4],h:40,b:25,lim:true,charges:[]}); await clickAct('tblMode','[data-pc-mode="tableau"]'); await clickAct('tblMode','[data-pc-mode="schema"]');
  ok(await p.$('#modalBody .pcTbl')===null&&(await D()).mode==='schema',L+'retour au Mode Schéma : tableau masqué, mode mémorisé');

  /* ---------- largeurs, captures ---------- */
  await clickAct('tblMode','[data-pc-mode="tableau"]'); await clickAct('tblAll','[data-pc-open="1"]');
  await noOverflow('tableau déplié');
  const sw=await p.evaluate(()=>{ const w=document.querySelector('#modalBody .pcTblW'); return w?{c:w.clientWidth,s:w.scrollWidth}:null; });
  ok(sw!==null,L+'largeur '+(typeof w==='number'?w:w)+' : tableau listé (zone '+JSON.stringify(sw)+', défilement interne si nécessaire)');
  await clickAct('tblAll','[data-pc-open="0"]');
  if(w===390||w===1180){ if(process.env.SHOTS){ fs.mkdirSync(process.env.SHOTS,{recursive:true}); await p.evaluate(()=>{ const e=document.querySelector('#modalBody .pcTblModeBar'); e&&e.scrollIntoView({block:'start'}); }); await p.waitForTimeout(300); await p.screenshot({path:path.join(process.env.SHOTS,'remarque2-'+w+'.png')}); await p.evaluate(()=>{ const b=document.querySelector('[data-pc-mode="schema"]'); b&&b.click(); }); await p.waitForTimeout(500); await p.evaluate(()=>{ const e=document.querySelector('#modalBody .pcDraw'); e&&e.scrollIntoView({block:'center'}); }); await p.waitForTimeout(300); await p.screenshot({path:path.join(process.env.SHOTS,'remarque2-'+w+'-schema.png')}); await p.evaluate(()=>{ const b=document.querySelector('[data-pc-mode="tableau"]'); b&&b.click(); }); await p.waitForTimeout(500); } }
  /* ---------- (j) persistance : mode et données après rechargement ---------- */
  if(heavy){
   await p.evaluate(()=>{ const d=state.tasks[0].dimPC; d.appuis[1].a_cm=45; d.normeLeff='bael'; persist(); }); await p.waitForTimeout(600);
   await p.reload(); await p.waitForTimeout(1800);
   const after=await p.evaluate(()=>{ try{ const d=state.tasks.find(x=>x.id==='B1').dimPC; return {mode:d.saisieMode,n:d.travees.length,a1:d.appuis[1].a_cm,norme:d.normeLeff}; }catch(e){ return null; } });
   ok(after&&after.mode==='tableau'&&after.n===2&&after.a1===45&&after.norme==='bael',L+'après rechargement : mode Tableau, travées, a1 et norme conservés '+JSON.stringify(after));
  }

  ok(errs.length===0,L+'aucune erreur console : '+errs.slice(0,3).join(' | '));
  await ctx.close();
 }
 } finally { await b.close(); srv.kill(); }
 console.log((bad?'ECHEC ':'OK ')+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
