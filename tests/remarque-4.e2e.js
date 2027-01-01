/* Test navigateur : REMARQUE 4 (Poutre continue, 1 · Géométrie, « Section de la travée n ») — type de section PAR TRAVÉE (rectangulaire, T, T à talon, trapézoïdale, L, libre) et option Rénovation / Chemisage.
   Géométrie pure (aire, centre de gravité, inertie brute, poids propre) vérifiée sur 6 cas calculés à la main ; section commune conservée par défaut ; surcharge par travée ; chemisage avant / après ;
   persistance après rechargement ; calcul des sections non rectangulaires et du chemisage REFUSÉ avec un message clair ; rectangle uniforme inchangé ; largeurs 360…1180 et 844×390 sans débordement.
   Lancer : node tests/remarque-4.e2e.js   Variables : SHOTS=dossier (remarque4-390.png, remarque4-1180.png), WS=390,1180 */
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
  const nr=(a,b2,e)=>Math.abs(a-b2)<(e||1e-3*Math.max(1,Math.abs(b2)));
  const secTxt=()=>p.evaluate(()=>{ const e=document.querySelector('#modalBody .pcSecList'); return e?e.textContent:''; });
  const click=(sel)=>p.evaluate(s=>{ const b=document.querySelector(s); if(b) b.click(); return !!b; },sel);
  const unfold=async()=>{ await click('#modalBody [data-pc-act="secAll"][data-pc-open="1"]'); await p.waitForTimeout(250); };
  const setSel=async(i,v)=>{ const s='#modalBody select[data-pc-i="travees.'+i+'.secType"]'; await p.selectOption(s,v); await p.waitForTimeout(350); };
  const setF=async(path,v)=>{ const s='#modalBody input[data-pc-i="'+path+'"]'; await p.fill(s,String(v)); await p.dispatchEvent(s,'change'); await p.waitForTimeout(250); };
  const own=async(i)=>{ await p.evaluate(i=>{ const c=document.querySelector('#modalBody input[data-pc-i="travees.'+i+'.sectionPropre"]'); if(c&&!c.checked) c.click(); },i); await p.waitForTimeout(350); };
  const geo=(k)=>p.evaluate(k=>{ const e=document.querySelector('#modalBody [data-geo="'+k+'"]'); return e?e.textContent.replace(/\u00a0/g,'').replace(',','.'):null; },k);
  const noOv=async(lab)=>{ const r=await p.evaluate(()=>{ const L=document.querySelector('#modalBody .pcSecList'); const W=window.innerWidth; const bad=[]; if(L) [...L.querySelectorAll('*')].forEach(e=>{ const r=e.getBoundingClientRect(); if(r.width>0&&(r.right>W+1||r.left<-1)) bad.push((e.className&&e.className.baseVal!==undefined?e.className.baseVal:e.className||e.tagName)+':'+Math.round(r.left)+'-'+Math.round(r.right)); }); return {sw:document.documentElement.scrollWidth,W,bad:bad.slice(0,4)}; }); ok(r.sw<=r.W+1&&r.bad.length===0,L+lab+' : aucun débordement horizontal '+JSON.stringify(r)); };

  /* ---------- (1) 6 cas calculés à la main : [type, cotes, A cm², yG cm, I cm⁴, poids propre kN/m à 25 kN/m³] ---------- */
  const CAS=[
   ['rect',{b:20,h:50},1000,25,208333.333,2.5],
   ['T',{bf:60,hf:10,bw:20,h:50},1400,30.7142857,325952.381,3.5],
   ['Ttalon',{bf:60,hf:10,bw:20,h:60,bt:30,ht:10},1700,34.4117647,643578.431,4.25],
   ['trap',{bi:40,bs:20,h:30},900,13.3333333,65000,2.25],
   ['L',{bf:50,hf:10,bw:20,h:40},1100,24.0909091,158257.576,2.75],
   ['libre',{A:1200,I:250000,yG:22,b:30,h:45},1200,22,250000,3]];
  await prep({travees:[5,4],h:50,b:20,pp:true,charges:[G('global','G','repartie',10)]});
  /* section commune par défaut, liste repliée, tout déplier / replier */
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcSecHd')].filter(b=>/Section travée/.test(b.textContent)).every(b=>b.getAttribute('aria-expanded')==='false')),L+'sections repliées par défaut');
  await unfold();
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcRenItem .pcRenHd')].every(b=>b.getAttribute('aria-expanded')==='true')),L+'Tout déplier ouvre aussi Rénovation / Chemisage');
  await click('#modalBody [data-pc-act="secAll"][data-pc-open="0"]'); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcSecHd,#modalBody .pcRenHd')].every(b=>b.getAttribute('aria-expanded')==='false')),L+'Tout replier referme tout');
  await unfold();
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcSecBody,#modalBody .pcRenBody')].every(b=>/Fermer/.test(b.textContent)&&!!b.querySelector('.pcSecClose,.pcRenClose'))),L+'« Fermer » sur chaque fenêtre');
  /* défaut : section commune, rectangle 20 × 50, type rectangulaire, géométrie affichée */
  ok(await p.evaluate(()=>{ const s=document.querySelector('#modalBody select[data-pc-i="travees.0.secType"]'); return s&&s.value==='rect'&&s.disabled; }),L+'type Rectangulaire par défaut (section commune), choix verrouillé tant que « Section propre » n\'est pas cochée');
  ok(nr(+await geo('fin-A'),1000)&&nr(+await geo('fin-pp'),2.5),L+'section commune 20 × 50 : A = 1000, poids propre 2,5 kN/m');
  /* les options de type */
  const opts=await p.evaluate(()=>[...document.querySelectorAll('#modalBody select[data-pc-i="travees.0.secType"] option')].map(o=>o.textContent));
  ok(opts.join('|')==='Rectangulaire|En T|En T à talon|Trapézoïdale|En L|Libre (saisie libre)',L+'six types de section proposés : '+opts.join('|'));
  await own(0);
  ok(await p.evaluate(()=>!document.querySelector('#modalBody select[data-pc-i="travees.0.secType"]').disabled),L+'section propre cochée : type choisissable');
  for(const [ty,cot,A,yG,I,pp] of CAS){
   await setSel(0,ty);
   if(ty!=='rect'){ const ks=Object.keys(cot); for(const k of ks){ await setF('travees.0.sec.'+k,cot[k]); } }
   else { await setF('travees.0.b_cm',cot.b); await setF('travees.0.h_cm',cot.h); }
   const g=await p.evaluate(()=>{ const q=window.pcSecGeomTr(state.tasks[0].dimPC,0); return {ok:q.ok,A:q.A,yG:q.yG,I:q.I,pp:q.pp,type:q.type}; });
   ok(g.ok&&g.type===ty&&nr(g.A,A)&&nr(g.yG,yG)&&nr(g.I,I)&&nr(g.pp,pp),L+ty+' : A, yG, I, poids propre corrects '+JSON.stringify(g)+' attendu '+[A,yG,I,pp].join('/'));
   ok(nr(+await geo('fin-A'),A)&&nr(+await geo('fin-yG'),yG,0.06)&&nr(+await geo('fin-I'),I,1)&&nr(+await geo('fin-pp'),pp,0.006),L+ty+' : valeurs affichées dans la fiche');
   ok(await p.evaluate(()=>{ const s=document.querySelector('#modalBody .pcSecSvg'); return !!s&&s.querySelectorAll('polygon').length>=1&&s.getBoundingClientRect().width>40; }),L+ty+' : dessin de la section présent');
   if(ty!=='rect') ok(await p.evaluate(()=>!!document.querySelector('#modalBody [data-pc-secrefus="0"]')),L+ty+' : mention « calcul pas encore pris en compte »');
   /* calcul refusé pour toute section non rectangulaire (message clair), accepté (aucune erreur de section) pour le rectangle */
   const v=await p.evaluate(()=>{ const r=window.pcValidate(state.tasks[0].dimPC); return {ok:r.ok,msgs:r.errors.map(e=>e.msg)}; });
   if(ty==='rect') ok(!v.msgs.some(m=>/pas encore pris en compte/.test(m)),L+'rectangle : aucun refus de section ('+v.msgs.join(' ; ')+')');
   else ok(!v.ok&&v.msgs.some(m=>/Calcul pas encore pris en compte pour ce type de section/.test(m)),L+ty+' : calcul refusé avec un message clair : '+v.msgs.join(' ; ').slice(0,160));
  }
  /* cotes invalides : message précis, jamais de valeur inventée */
  await setSel(0,'T'); for(const [k,v2] of [['bf',60],['bw',20],['h',50],['hf',50]]) await setF('travees.0.sec.'+k,v2);
  ok(await p.evaluate(()=>{ const q=window.pcSecGeomTr(state.tasks[0].dimPC,0); return !q.ok&&/hf/.test(q.err); }),L+'T avec hf ≥ h : géométrie refusée avec un message');
  ok(/hf doit être inférieur à h/.test(await secTxt()),L+'message affiché dans la fiche');
  /* ---------- (2) surcharge par travée : la travée 2 reste commune ---------- */
  await setSel(0,'T'); for(const [k,v2] of [['bf',60],['hf',10],['bw',20],['h',50]]) await setF('travees.0.sec.'+k,v2);
  const dd=await p.evaluate(()=>{ const d=state.tasks[0].dimPC; return {t0:d.travees[0].secType,t1:d.travees[1].secType,p1:d.travees[1].sectionPropre,b:d.b_cm,h:d.h_cm,b0:d.travees[0].b_cm}; });
  ok(dd.t0==='T'&&dd.t1===undefined&&dd.p1===undefined&&dd.b===20&&dd.h===50&&dd.b0===60,L+'la travée 1 est en T, la travée 2 garde la section commune : '+JSON.stringify(dd));
  ok(await p.evaluate(()=>{ const s=[...document.querySelectorAll('#modalBody .pcSecHd')].filter(b=>/Section travée/.test(b.textContent)); return /En T/.test(s[0].textContent)&&/section commune/.test(s[1].textContent); }),L+'titres : travée 1 « En T », travée 2 « section commune »');
  await own(1); await setSel(1,'trap'); for(const [k,v2] of [['bi',40],['bs',20],['h',30]]) await setF('travees.1.sec.'+k,v2);
  ok(await p.evaluate(()=>{ const d=state.tasks[0].dimPC; return d.travees[0].secType==='T'&&d.travees[1].secType==='trap'&&d.travees[1].b_cm===40&&d.travees[1].h_cm===30; }),L+'deux types différents sur deux travées, enveloppe 40 × 30 pour la trapézoïdale');
  /* ---------- (3) chemisage avant / après ---------- */
  await prep({travees:[5],h:50,b:20,pp:true,charges:[G('global','G','repartie',10)]}); await unfold(); await own(0);
  await setF('travees.0.b_cm',40); await setF('travees.0.h_cm',50);
  ok(await p.evaluate(()=>{ const c=document.querySelector('#modalBody input[data-pc-i="travees.0.renov"]'); return !c||!c.checked; }),L+'chemisage désactivé par défaut');
  await p.evaluate(()=>{ const c=document.querySelector('#modalBody input[data-pc-i="travees.0.renov"]'); if(c&&!c.checked) c.click(); }); await p.waitForTimeout(350);
  await setF('travees.0.exist.b_cm',15); await setF('travees.0.exist.h_cm',40);
  const ch=await p.evaluate(()=>{ const dp=state.tasks[0].dimPC, r=window.pcSecGeomTr(dp,0); return {renov:dp.travees[0].renov,ex:dp.travees[0].exist,fA:r.A,fI:r.I}; });
  ok(ch.renov===true&&ch.ex.b_cm===15&&ch.ex.h_cm===40&&nr(ch.fA,2000)&&nr(ch.fI,416666.667),L+'chemisage 15 × 40 → 40 × 50 enregistré : '+JSON.stringify(ch));
  ok(nr(+await geo('ex-A'),600)&&nr(+await geo('ex-I'),80000,1)&&nr(+await geo('ex-pp'),1.5,0.006)&&nr(+await geo('fin-A'),2000)&&nr(+await geo('fin-pp'),5,0.006),L+'avant : A = 600, I = 80000, 1,5 kN/m ; après : A = 2000, 5 kN/m');
  ok(await p.evaluate(()=>document.querySelectorAll('#modalBody .pcSecSvg polygon').length===2),L+'dessin : deux contours (existante et finale)');
  ok(await p.evaluate(()=>{ const P=[...document.querySelectorAll('#modalBody .pcSecSvg polygon')]; return P.length===2&&+P[0].getAttribute('stroke-width')>+P[1].getAttribute('stroke-width'); }),L+'finale en trait fort, existante en trait fin');
  const vc=await p.evaluate(()=>{ const r=window.pcValidate(state.tasks[0].dimPC); return r.errors.map(e=>e.msg); });
  ok(vc.some(m=>/Calcul pas encore pris en compte pour le chemisage/.test(m)),L+'chemisage : calcul refusé avec un message clair');
  ok(!!await p.$('#modalBody [data-pc-secrefus="0"]'),L+'mention du refus dans la fiche');
  await setF('travees.0.exist.b_cm',60);
  ok(/doit tenir dans l’enveloppe/.test(await p.evaluate(()=>{ const r=window.pcValidate(state.tasks[0].dimPC); return r.errors.map(e=>e.msg).join(' ; '); })),L+'section existante plus grande que la finale : message');
  await setF('travees.0.exist.b_cm',15);
  /* ---------- (5) rectangle uniforme inchangé : même calcul, aucun refus, résultats identiques à la section simple ---------- */
  await prep({travees:[5],h:50,b:20,pp:true,charges:[G('global','G','repartie',20),G('global','Q','repartie',10)]});
  const vr=await p.evaluate(()=>window.pcValidate(state.tasks[0].dimPC)); ok(vr.ok,L+'rectangle uniforme : validation acceptée '+JSON.stringify(vr.errors||[]));
  if(heavy){
   ok(await calculer(),L+'rectangle : calcul lancé'); const R=await p.evaluate(()=>{ const r=state.tasks[0].dimPC.resultats; return r?{n:Object.keys(r).length,as:JSON.stringify(r.ferraillage&&r.ferraillage.verifs||[]).length}:null; });
   ok(R&&R.n>3,L+'rectangle : résultats produits');
   /* section propre identique à la globale (rectangle) : même résultat qu'une section commune */
   await prep({travees:[5],h:50,b:20,pp:true,charges:[G('global','G','repartie',20),G('global','Q','repartie',10)]}); await p.evaluate(()=>{ const d=state.tasks[0].dimPC; d.travees[0].sectionPropre=true; d.travees[0].b_cm=20; d.travees[0].h_cm=50; persist(); });
   ok(await calculer(),L+'rectangle en section propre identique : calcul lancé'); const R2=await p.evaluate(()=>{ const r=state.tasks[0].dimPC.resultats; return r?{n:Object.keys(r).length,as:JSON.stringify(r.ferraillage&&r.ferraillage.verifs||[]).length}:null; });
   ok(R&&R2&&R.n===R2.n&&R.as===R2.as,L+'mêmes résultats : '+JSON.stringify([R,R2]));
  }
  /* ---------- (6) mise en page ---------- */
  await prep({travees:[5,4],h:50,b:20,pp:true,charges:[G('global','G','repartie',10)]}); await unfold(); await own(0); await setSel(0,'Ttalon');
  for(const [k,v2] of [['bf',60],['hf',10],['bw',20],['h',60],['bt',30],['ht',10]]) await setF('travees.0.sec.'+k,v2);
  await p.evaluate(()=>{ const c=document.querySelector('#modalBody input[data-pc-i="travees.0.renov"]'); if(c&&!c.checked) c.click(); }); await p.waitForTimeout(300); await setF('travees.0.exist.b_cm',15); await setF('travees.0.exist.h_cm',40);
  await noOv('section T à talon + chemisage');
  await targets('#modalBody .pcSecBody input[type=number],#modalBody .pcRenBody input[type=number],#modalBody .pcSecBody select,#modalBody .pcSecBody button,#modalBody .pcRenBody button,#modalBody .pcSecHd,#modalBody .pcRenHd','fenêtre Section par travée');
  if(process.env.SHOTS&&(w===390||w===1180)){ try{ await p.evaluate(()=>{ const e=document.querySelector('#modalBody .pcSecList'); if(e) e.scrollIntoView({block:'start'}); }); await p.waitForTimeout(300); fs.mkdirSync(process.env.SHOTS,{recursive:true}); await p.screenshot({path:path.join(process.env.SHOTS,'remarque4-'+w+'.png')}); }catch(e){ console.error('capture : '+e.message); } }
  /* ---------- (4) persistance après rechargement (T à talon en travée 1 + chemisage 15 × 40 → section finale) ---------- */
  await p.waitForTimeout(600);
  await p.reload(); await p.waitForTimeout(1800);
  const aft=await p.evaluate(()=>{ try{ const d=state.tasks.find(x=>x.id==='B1').dimPC; return {r:d.travees[0].renov,ex:d.travees[0].exist,t:d.travees[0].secType,s:d.travees[0].sec,t2:d.travees[1].secType}; }catch(e){ return null; } });
  ok(aft&&aft.r===true&&aft.ex.b_cm===15&&aft.ex.h_cm===40&&aft.t==='Ttalon'&&aft.s.bt===30&&aft.t2===undefined,L+'après rechargement : chemisage, type et cotes conservés '+JSON.stringify(aft));
  ok(errs.length===0,L+'aucune erreur console : '+errs.slice(0,3).join(' | '));
  await ctx.close();
 }
 } finally { await b.close(); srv.kill(); }
 console.log((bad?'ECHEC ':'OK ')+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
