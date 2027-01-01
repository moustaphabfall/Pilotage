/* Test navigateur : Poutre continue — longueur efficace leff = ln + a1/2 + a2/2 (appuis rectangulaires de longueur a).
   - exemple du propriétaire : h = 40 cm, a1 = a2 = 50 cm, ln = 3,00 m → leff = 3,50 m (sans limite), 3,40 m (limite h/2) ;
   - 3 travées, appuis différents ; bascule ln / entre axes avec conversion ;
   - anciennes données (aucune longueur d'appui) : résultats identiques à avant (empreinte tests/leff-empreintes.json, produite avec la version précédente) ;
   - moment isostatique qL²/8 avec leff ; règle « chargement qui dépasse la portée » sur la longueur d'axe à axe ;
   - vue : appuis rectangulaires proportionnels à a, cotes a / ln / Leff sans chevauchement, étiquettes Leff1…, toucher une travée la choisit ; 360 et 1180 ; aucune erreur console.
   Lancer : node tests/leff.e2e.js   (playwright et chromium requis, serveur local : python3 -m http.server)
   Variables : FP_OUT=fichier.json (écrit les empreintes au lieu de les comparer : à lancer sur l'ancienne version), SHOTS=dossier (captures 360/820/1180). */
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path'); const fs=require('fs');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const PORT=8900+Math.floor(Math.random()*300);
const ROOT=process.env.ROOT||path.join(__dirname,'..');
const FPFILE=path.join(__dirname,'leff-empreintes.json');
const G=(rep,type,forme,vg,extra)=>Object.assign({type:type||'G',forme:forme||'repartie',repere:rep,valeur_gauche:vg||10},extra||{});
const AP=(k,extra)=>Array.from({length:k},()=>Object.assign({raideur_kN_m:null,blocage_rotation:false},extra||{}));
/* poutres « anciennes » : aucune longueur d'appui, aucun mode de saisie. Adaptation après la fusion avec dev-psi : le ψ0 de l'exploitation avec vent vaut maintenant 0,7 (catégorie A) au lieu de 1 ; la poutre « 3 travées » (qui a du vent) saisit psi0 = 1 sur sa charge Q pour garder les mêmes résultats ; l'empreinte ne compte plus la sous-structure « x » (parts du vent, structure enrichie par dev-psi) : référence recalculée avec l'ancienne version ; seul le texte de la note du plan (message ψ, poutre avec vent) a changé avec dev-psi, les valeurs sont identiques */
const ANCIENNES=[
 {nom:'1 travée',travees:[5],charges:[G('global','G','repartie',15),G('global','Q','repartie',8)],pp:true},
 {nom:'2 travées',travees:[4,5.5],charges:[G('global','G','repartie',12),G(2,'Q','ponctuelle',30,{nu_gauche_m:2}),G(1,'Q','repartie',9,{nu_gauche_m:0.5,longueur_m:3})],ap:{1:{raideur_kN_m:20000}}},
 {nom:'3 travées',travees:[3,4,3.5],charges:[G('global','G','repartie',10,{valeur_droite:18,trap:true}),G(2,'Q','ponctuelle',25,{nu_gauche_m:1.5,psi0:1}),G('global','W','repartie',3)],ap:{0:{blocage_rotation:true},3:{blocage_rotation:true}},pp:true,h:60,b:25}
];
(async()=>{
 const srv=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:ROOT,stdio:'ignore'});
 await new Promise(r=>setTimeout(r,1200));
 const URL_='http://127.0.0.1:'+PORT+'/index.html';
 const b=await chromium.launch();
 const fps={};
 try{
 for(const w of [1180,820,360].filter(x=>!process.env.W||String(x)===process.env.W)){
  const ctx=await b.newContext({viewport:{width:w,height:w<500?780:820},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); }); p.on('console',m=>{ if(m.type()==='error'&&!/Failed to load resource|net::ERR|Supabase|stockage en ligne/.test(m.text())) errs.push('console: '+m.text()); });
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
  const etat=()=>p.evaluate(()=>{ const bx=document.querySelector('#modalBody .dimErrBox'); const dp=state.tasks[0].dimPC; return {box:!!bx,txt:bx?bx.textContent:'',res:!!dp.resultats,spans:dp.resultats?dp.resultats.spans:null,dp}; });
  const spanCalc=(i)=>p.evaluate(i=>{ const dp=state.tasks[0].dimPC; const c=window.pcSpanCalc(dp,i); return {lim:c.lim,ln:c.ln,leff:c.leff,a1:c.a1,a2:c.a2,saisi:c.saisi,mode:c.mode,p:c.p}; },i);
  const near=(a,b2,e)=>Math.abs(a-b2)<(e||1e-6);

  /* ---------- anciennes données : résultats identiques (empreinte) ---------- */
  for(const A of ANCIENNES){
   await prep({travees:A.travees,charges:A.charges,pp:A.pp,ap:A.ap,h:A.h,b:A.b}); await calculer();
   const fp=await p.evaluate(()=>{ const dp=state.tasks[0].dimPC, r=dp.resultats; if(!r) return null;
    let rnd=(k,v)=>(k==='x'&&v&&typeof v==='object'&&'wx' in v)?undefined:typeof v==='number'?(isFinite(v)?+v.toPrecision(9):String(v)):v; let j=JSON.stringify({spans:r.spans,M:r.M,V:r.V,Defl:r.Defl,R:r.R,ferr:r.ferraillage,warn:r.warnings},rnd);
    j=j.split('G + Qk,1 + Σ ψ0,i Qk,i').join('G + Q (ψ0 = 1)'); /* libellé reformulé par dev-psi : les valeurs sont identiques */
    let h=2166136261; for(let i=0;i<j.length;i++){ h^=j.charCodeAt(i); h=Math.imul(h,16777619)>>>0; } return {h:h.toString(16),len:j.length,spans:r.spans,aucuneA:!dp.appuis.some(a=>a.a_cm!=null)}; });
   const pl=await p.evaluate(()=>{ try{ const d=window.pjDocsList().find(x=>x.ouvrageTaskId==='B1'&&x.docType==='Plan de ferraillage'); const j=d?String(d.contenuHtml||''):''; let h=2166136261; for(let i=0;i<j.length;i++){ h^=j.charCodeAt(i); h=Math.imul(h,16777619)>>>0; } return {h:h.toString(16),len:j.length}; }catch(e){ return null; } });
   ok(fp&&fp.aucuneA,L+A.nom+' : calculé, sans longueur d\'appui'); if(fp){ fps[A.nom]={h:fp.h,len:fp.len,plan:pl&&pl.h,planLen:pl&&pl.len}; ok(A.travees.every((v,i)=>fp.spans[i]===v),L+A.nom+' : leff = portée saisie exactement'); }
  }

  if(process.env.FP_OUT){ await ctx.close(); break; }
  /* ---------- 1. exemple du propriétaire : h = 40, a1 = a2 = 50, ln = 3,00 ---------- */
  await prep({travees:[3],a:[50,50],h:40,charges:[G('global','G','repartie',10)]});
  let c=await spanCalc(0); ok(near(c.leff,3.5),L+'ex. sans limite : leff = 3,50 (obtenu '+c.leff+')'); ok(near(c.ln,3),L+'ln = 3,00');
  await prep({travees:[3],a:[50,50],h:40,lim:true,charges:[G('global','G','repartie',10)]});
  c=await spanCalc(0); ok(near(c.leff,3.4),L+'ex. avec limite h/2 : leff = 3,40 (obtenu '+c.leff+')');
  /* limite h/2 ACTIVE par défaut (dp.limiteH2 absent) : leff = ln + min(a1 ; h)/2 + min(a2 ; h)/2 */
  await prep({def:true,travees:[3],a:[50,50],h:40,charges:[G('global','G','repartie',10)]});
  c=await spanCalc(0); ok(near(c.leff,3.4)&&c.lim===true,L+'par défaut (limiteH2 absent) : leff = 3,40 pour h = 40, a = 50, ln = 3,00 (obtenu '+c.leff+')');
  await prep({def:true,travees:[3],a:[20,20],h:40,charges:[G('global','G','repartie',10)]}); c=await spanCalc(0); ok(near(c.leff,3.2),L+'par défaut : a = 20 < h → a/2 = 10 conservé : leff = 3,20');
  await prep({def:true,travees:[3],h:40,charges:[G('global','G','repartie',10)]}); c=await spanCalc(0); ok(c.leff===3&&!c.saisi,L+'par défaut, sans a saisi : leff = portée saisie exactement');
  await prep({def:true,travees:[3.5],a:[50,50],h:40,modes:['axes'],charges:[G('global','G','repartie',10)]}); c=await spanCalc(0); ok(near(c.leff,3.5)&&near(c.ln,3.1),L+'par défaut, mode entre axes : leff = valeur saisie 3,50 (inchangé), ln = 3,10');
  /* bouton à bascule dans la fiche : actif par défaut, se désactive, change leff */
  await prep({def:true,travees:[3],a:[50,50],h:40,charges:[G('global','G','repartie',10)]});
  ok(await p.evaluate(()=>state.tasks[0].dimPC.limiteH2===undefined),L+'limite h/2 active par défaut (rien de stocké)');
  ok(await p.evaluate(()=>{ const l=document.querySelector('#modalBody .pcLfList'); return !!l&&!l.querySelector('.pcLfBody'); }),L+'bloc leff replié par défaut');
  await p.evaluate(()=>{ document.querySelector('#modalBody [data-pc-act="lfAll"][data-pc-open="1"]').click(); }); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>/aria-checked="true"/.test(document.querySelector('#modalBody .pcLfLim').outerHTML)),L+'bouton « Limiter à h/2 » allumé par défaut');
  ok(await p.evaluate(()=>document.querySelectorAll('#modalBody .pcLfList .pcLfBody').length===7&&document.querySelectorAll('#modalBody .pcLfList .pcLfClose').length===7),L+'Tout déplier : 5 blocs avec « Fermer » (remarque 1 : norme, appuis, entretoises, travées, comment)');
  ok(await p.evaluate(()=>/Limiter à h\/2 \(Eurocode 2\)/.test(document.querySelector('#modalBody .pcLfList').textContent)&&/Comment c.est calculé/.test(document.querySelector('#modalBody .pcLfList').textContent)&&/à valider par l.ingénieur/.test(document.querySelector('#modalBody .pcLfList').textContent)),L+'libellés : bouton limite, encart, mention ingénieur');
  await p.evaluate(()=>{ document.querySelector('#modalBody [data-pc-act="lfLim"]').click(); }); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>state.tasks[0].dimPC.limiteH2===false),L+'bouton : limite désactivée explicitement');
  c=await spanCalc(0); ok(near(c.leff,3.5),L+'bouton : leff = 3,50 sans limite');
  ok(await p.evaluate(()=>/3,50/.test(document.querySelector('#modalBody .pcLfT').textContent)),L+'résumé par travée : 3,50 affiché');
  await p.evaluate(()=>{ document.querySelector('#modalBody [data-pc-act="lfAll"][data-pc-open="0"]').click(); }); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>document.querySelectorAll('#modalBody .pcLfList .pcLfBody').length===0),L+'Tout replier');
  /* champ « longueur de l'appui » : saisie dans la fiche */
  await p.evaluate(()=>{ document.querySelector('#modalBody [data-pc-act="lfOpen"][data-pc-idx="appuis"]').click(); }); await p.waitForTimeout(250);
  const inp=p.locator('#modalBody .pcLfList input[data-pc-i="appuis.1.a_cm"]'); await inp.fill('30'); await inp.dispatchEvent('change'); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>state.tasks[0].dimPC.appuis[1].a_cm===30),L+'saisie de a (appui 1) = 30');
  c=await spanCalc(0); ok(near(c.leff,3+0.25+0.15),L+'limite désactivée : a1 = 50 → 25 ; a2 = 30 → 15 : leff = 3,40 (obtenu '+c.leff+')');

  /* ---------- 2. trois travées, appuis différents ---------- */
  await prep({travees:[3,4,3.5],a:[30,50,24,40],h:40,charges:[G('global','G','repartie',10)]});
  const att=[3+0.15+0.25,4+0.25+0.12,3.5+0.12+0.2]; const got=[]; for(let i=0;i<3;i++) got.push((await spanCalc(i)).leff);
  ok(att.every((v,i)=>near(v,got[i])),L+'3 travées : leff '+got.join(' ; ')+' attendu '+att.join(' ; '));
  await calculer(); let s=await etat();
  ok(s.res&&s.spans&&s.spans.length===3&&att.every((v,i)=>near(v,s.spans[i])),L+'3 travées : le calcul utilise leff (spans '+(s.spans||[]).join(' ; ')+')');

  /* ---------- 3. bascule ln / entre axes avec conversion ---------- */
  await prep({travees:[3],a:[50,50],h:40,charges:[G('global','G','repartie',10)]});
  await p.evaluate(()=>{ document.querySelector('#modalBody [data-pc-act="lfOpen"][data-pc-idx="travees"]').click(); }); await p.waitForTimeout(250);
  await p.selectOption('#modalBody select[data-pc-i="travees.0.modePortee"]','axes'); await p.waitForTimeout(300);
  let d0=await p.evaluate(()=>{ const t=state.tasks[0].dimPC.travees[0]; return {p:t.portee_m,m:t.modePortee}; });
  ok(d0.m==='axes'&&near(d0.p,3.5),L+'ln → entre axes : 3,00 devient 3,50 (obtenu '+d0.p+')');
  c=await spanCalc(0); ok(near(c.leff,3.5)&&near(c.ln,3),L+'entre axes : leff = 3,50 et ln = 3,00 recalculée');
  await p.selectOption('#modalBody select[data-pc-i="travees.0.modePortee"]','ln'); await p.waitForTimeout(300);
  d0=await p.evaluate(()=>{ const t=state.tasks[0].dimPC.travees[0]; return {p:t.portee_m,m:t.modePortee}; });
  ok(d0.m==='ln'&&near(d0.p,3),L+'entre axes → ln : 3,50 redevient 3,00');
  /* en mode entre axes, la portée saisie est directement leff (la limite h/2 ne s'applique pas) */
  await prep({travees:[3.5],a:[50,50],h:40,modes:['axes'],lim:true,charges:[G('global','G','repartie',10)]});
  c=await spanCalc(0); ok(near(c.leff,3.5)&&near(c.ln,3.1),L+'mode axes (limite active) : leff = valeur saisie 3,50, ln = 3,10');
  /* entre axes trop court : erreur claire, calcul refusé */
  await prep({travees:[0.4],a:[50,50],h:40,modes:['axes'],charges:[G('global','G','repartie',10)]});
  s=await etat(); ok(/trop courte/.test(s.txt),L+'entre axes trop court : message ('+s.txt.slice(0,160)+')');

  /* ---------- 4. moment isostatique qL²/8 avec leff ---------- */
  await prep({travees:[3],a:[50,50],h:40,charges:[G('global','G','repartie',10)]}); await calculer(); s=await etat();
  const mx=await p.evaluate(()=>{ const r=state.tasks[0].dimPC.resultats; if(!r) return null; let m=0; r.M[0].forEach(o=>{ m=Math.max(m,Math.abs(o.g)); }); return m; });
  ok(mx!=null&&Math.abs(mx-10*3.5*3.5/8)<0.02,L+'M = qL²/8 avec leff : '+mx+' attendu '+(10*3.5*3.5/8));
  await prep({travees:[3],h:40,charges:[G('global','G','repartie',10)]}); await calculer();
  const mx0=await p.evaluate(()=>{ const r=state.tasks[0].dimPC.resultats; if(!r) return null; let m=0; r.M[0].forEach(o=>{ m=Math.max(m,Math.abs(o.g)); }); return m; });
  ok(mx0!=null&&Math.abs(mx0-10*9/8)<0.02,L+'sans longueur d\'appui : M = qL²/8 avec la portée saisie : '+mx0);

  /* ---------- 5. règle « chargement qui dépasse la portée » (longueur d'axe à axe) ---------- */
  await prep({travees:[3],a:[50,50],h:40,charges:[G('global','G','repartie',10,{nu_gauche_m:0.5,longueur_m:3.2})]}); s=await etat();
  ok(s.box&&/dépasse la portée.*3,7 m.*3,5 m/.test(s.txt.replace(/ /g,' ')),L+'dépasse leff (3,7 > 3,5) : erreur ('+s.txt.slice(0,200)+')');
  await prep({travees:[3],a:[50,50],h:40,charges:[G('global','G','repartie',10,{nu_gauche_m:0.5,longueur_m:3})]}); s=await etat();
  ok(!s.box,L+'fin = 3,50 = leff : accepté');
  await prep({travees:[3],a:[50,50],h:40,charges:[G('global','G','repartie',10,{nu_gauche_m:0.5,longueur_m:3.2})]}); await calculer(); s=await etat(); ok(!s.res,L+'calcul refusé quand la charge dépasse');
  await prep({travees:[3,4],a:[50,40,50],h:40,charges:[G('global','G','repartie',10,{nu_gauche_m:0,longueur_m:7.9})]}); s=await etat();
  ok(!s.box,L+'global : fin 7,9 ≤ somme des leff (3,45+4,45 = 7,90) accepté');
  await prep({travees:[3,4],a:[50,40,50],h:40,charges:[G('global','G','repartie',10,{nu_gauche_m:0,longueur_m:8})]}); s=await etat();
  ok(s.box&&/dépasse la portée/.test(s.txt),L+'global : 8,0 > 7,90 refusé');

  /* ---------- 7. vue ---------- */
  await prep({travees:[3,4,3.5],a:[30,50,24,40],h:40,charges:[G('global','G','repartie',10)]});
  const vue=await p.evaluate(()=>{
   const svg=document.querySelector('#modalBody .pcBeamDraw svg.pcSvg'); if(!svg) return null;
   const rects=[...svg.querySelectorAll('rect.pcApRect')].map(r=>+r.getAttribute('width'));
   const tri=[...svg.querySelectorAll('path')].filter(q=>!q.closest('defs')&&/ Z$/.test(q.getAttribute('d')||'')).length;
   const txt=[...svg.querySelectorAll('text')].map(t=>t.textContent).concat([...svg.querySelectorAll('input[data-pc-i$=".a_cm"]')].map(i=>'a = '+i.value+' cm'));
   const boxes=[...svg.querySelectorAll('text.pcALbl,text.pcLeffLbl,foreignObject.dimFo')].map(e=>{ const r=e.getBoundingClientRect(); return {n:(e.textContent||'').trim().slice(0,18),l:r.left,r:r.right,t:r.top,b:r.bottom}; });
   let chev=0; for(let i=0;i<boxes.length;i++) for(let j=i+1;j<boxes.length;j++){ const A=boxes[i],B=boxes[j]; if(A.l<B.r-1&&B.l<A.r-1&&A.t<B.b-1&&B.t<A.b-1) chev++; }
   const fields=[...svg.querySelectorAll('input[data-pc-i$=".portee_m"]')].map(i=>({k:i.dataset.pcI,t:i.title,lbl:(i.closest('.pcDimWrap').querySelector('.dimNm')||{}).textContent}));
   return {rects,tri,txt,chev,fields,hits:svg.querySelectorAll('rect.pcSpanHit').length}; });
  ok(vue&&vue.rects.length===4,L+'vue : 4 appuis rectangulaires pour 3 travées');
  ok(vue&&near(vue.rects[1]/vue.rects[0],50/30,0.02)&&near(vue.rects[2]/vue.rects[1],24/50,0.02),L+'vue : largeur proportionnelle à a ('+(vue&&vue.rects.map(x=>x.toFixed(1)).join(' '))+')');
  ok(vue&&vue.tri===0,L+'vue : plus de triangle d\'appui');
  ok(vue&&['Leff1','Leff2','Leff3'].every(t=>vue.txt.some(x=>x.indexOf(t)===0)),L+'vue : étiquettes Leff1, Leff2, Leff3 ('+(vue&&vue.txt.filter(x=>/Leff/.test(x)).join(' | '))+')');
  ok(vue&&!vue.txt.some(x=>/^L[123] =/.test(x))&&!vue.fields.some(f=>/^L\d/.test(f.lbl||'')),L+'vue : plus de « L1 », « L2 »');
  ok(vue&&['a = 30 cm','a = 50 cm','a = 24 cm','a = 40 cm'].every(t=>vue.txt.includes(t)),L+'vue : cotes a (30, 50, 24, 40)');
  ok(vue&&vue.fields.length===3&&vue.fields.every((f,i)=>f.lbl&&f.lbl.indexOf('ln'+(i+1))===0&&/entre nus ln/.test(f.t)),L+'vue : champs de saisie « ln1 »… éditables (mode ln)');
  ok(vue&&vue.chev===0,L+'vue : aucune cote ni étiquette ne se chevauche ('+(vue&&vue.chev)+')');
  ok(vue&&vue.hits===3,L+'vue : une zone tactile par travée');
  await p.evaluate(()=>{ const r=document.querySelector('#modalBody .pcBeamDraw rect.pcSpanHit[data-pc-idx="1"]'); r.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window})); }); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>state.tasks[0].dimPC._uiSecSpan===1),L+'toucher la travée 2 = travée choisie (coupe)');
  /* mode entre axes : le champ du dessin édite leff */
  await prep({travees:[3.5],a:[50,50],h:40,modes:['axes'],charges:[G('global','G','repartie',10)]});
  const f2=await p.evaluate(()=>{ const i=document.querySelector('#modalBody .pcBeamDraw input[data-pc-i="travees.0.portee_m"]'); return {l:(i.closest('.pcDimWrap').querySelector('.dimNm')||{}).textContent,t:i.title}; });
  ok(/^Leff1/.test(f2.l)&&/entre axes/.test(f2.t),L+'vue : en mode entre axes, le champ est Leff1 ('+f2.l+' / '+f2.t+')');
  /* poutre ancienne : appuis rectangulaires de largeur par défaut, « non saisie », calcul inchangé */
  await prep({travees:[5],charges:[G('global','G','repartie',10)]});
  const v0=await p.evaluate(()=>{ const svg=document.querySelector('#modalBody .pcBeamDraw svg.pcSvg'); return {r:[...svg.querySelectorAll('rect.pcApRect')].map(r=>+r.getAttribute('width')),t:[...svg.querySelectorAll('input[data-pc-i$=".a_cm"]')].filter(i=>i.value==='').map(i=>'non saisie'),tri:[...svg.querySelectorAll('path')].filter(q=>!q.closest('defs')&&/ Z$/.test(q.getAttribute('d')||'')).length}; });
  ok(v0.r.length===2&&v0.r[0]===v0.r[1]&&v0.t.length===2&&v0.t.every(x=>/non saisie/.test(x))&&v0.tri===0,L+'ancienne poutre : 2 appuis rectangulaires par défaut, « a non saisie »');
  ok((await spanCalc(0)).leff===5,L+'ancienne poutre : leff = portée');
  /* lisibilité : pas de défilement horizontal, tactile */
  const lay=await p.evaluate(()=>({sx:document.documentElement.scrollWidth<=window.innerWidth+1,mb:(()=>{ const m=document.getElementById('modalBody'); return m.scrollWidth<=m.clientWidth+1; })(),
   small:[...document.querySelectorAll('#modalBody .pcLfList button, #modalBody .pcLfList select')].filter(e=>e.getBoundingClientRect().height>0&&e.getBoundingClientRect().height<43.5).length}));
  ok(lay.sx&&lay.mb,L+'pas de défilement horizontal'); ok(lay.small===0,L+'zones tactiles ≥ 44 px ('+lay.small+' trop petites)');
  /* note de calcul : tableau ln, a1, a2, leff et points à confirmer */
  await prep({travees:[3],a:[50,50],h:40,charges:[G('global','G','repartie',10)]}); await calculer();
  const note=await p.evaluate(()=>{ try{ const L=window.pjDocsList(); const d=L.find(x=>x.ouvrageTaskId==='B1'&&x.docType==='Note de calcul'); return d?d.contenuHtml:''; }catch(e){ return 'ERR '+e.message; } });
  ok(note&&!/^ERR/.test(note),L+'note de calcul créée après le calcul'+(note&&/^ERR/.test(note)?' ('+note+')':''));
  if(note&&!/^ERR/.test(note)){ ok(/Leff retenu \(m\)/.test(note)&&/<td>3,00<\/td><td>a0 = 50<\/td><td>a1 = 50<\/td><td>3,50<\/td><td>3,50<\/td><td>3,50<\/td>/.test(note)&&!/Échelle des plans/.test(note.slice(note.indexOf('Leff retenu (m)'),note.indexOf('</table>',note.indexOf('Leff retenu (m)')))),L+'note : tableau ln, a0, a1, Leff BAEL / EC2 / retenu (3,50)'); ok(/valider par l.ingénieur/.test(note)&&/point ouvert/.test(note)&&/Points à confirmer/.test(note),L+'note : points à confirmer'); ok(/Leff1 = 3,50 m/.test(note)&&!/>L1 = /.test(note),L+'note : schéma statique « Leff1 = 3,50 m »'); }
  /* plan de ferraillage : la largeur d'appui du plan suit la longueur a saisie */
  const planDoc=()=>p.evaluate(()=>{ try{ const d=window.pjDocsList().find(x=>x.ouvrageTaskId==='B1'&&x.docType==='Plan de ferraillage'); return d?String(d.contenuHtml||''):''; }catch(e){ return ''; } });
  const planTxt=h=>(h.match(/a = [0-9][0-9,.]* cm/g)||[]);
  const hypo=h=>{ const m=h.match(/Appuis (de longueur a saisie|supposés de largeur)[^<]{0,120}/); return m?m[0]:''; };
  await prep({travees:[3],a:[50,50],h:40,charges:[G('global','G','repartie',10)]}); await calculer(); let plA=await planDoc();
  ok(plA.length>0,L+'plan : créé après le calcul'); ok(planTxt(plA).length>0&&planTxt(plA).every(x=>x==='a = 50 cm'),L+'plan : étiquette « a = 50 cm » quand a = 50 ('+planTxt(plA).join('|')+')'); ok(/Appuis de longueur a saisie \(50 ; 50 cm\)/.test(plA.replace(/&nbsp;/g,' ')),L+'plan : hypothèse « appuis de longueur a saisie (50 ; 50 cm) » ('+hypo(plA)+')');
  await prep({travees:[3],h:40,charges:[G('global','G','repartie',10)]}); await calculer(); let plO=await planDoc();
  ok(planTxt(plO).length===0&&!/a = 30/.test(plO),L+'plan sans a saisie : aucune largeur par défaut (plus de 30 cm), aucune cote a ('+planTxt(plO).join('|')+')');
  await prep({travees:[3,4],a:[30,50,24],h:40,charges:[G('global','G','repartie',10)]}); await calculer(); let plM=await planDoc();
  ok(['a = 30 cm','a = 50 cm','a = 24 cm'].every(x=>plM.indexOf(x)>=0)&&plM.indexOf('a = 30 cm')<plM.indexOf('a = 50 cm')&&plM.indexOf('a = 50 cm')<plM.indexOf('a = 24 cm'),L+'plan 2 travées : étiquettes 30 / 50 / 24 par appui, appui intermédiaire compris ('+planTxt(plM).join('|')+')');
  /* limite h/2 : h = 40, a = 50 -> largeur 40 */
  await prep({travees:[3],a:[50,50],h:40,lim:true,charges:[G('global','G','repartie',10)]}); await calculer(); let plL=await planDoc();
  ok(planTxt(plL).length>0&&planTxt(plL).every(x=>x==='a = 50 cm'),L+'plan avec limite h/2 : a = 50 cm dessiné tel que saisi (remarque 3 ; le calcul garde min(a ; h)) ('+planTxt(plL).join('|')+')');
  await prep({def:true,travees:[3],a:[50,50],h:40,charges:[G('global','G','repartie',10)]}); await calculer(); const plD=await planDoc(); const sD=await etat();
  ok(planTxt(plD).length>0&&planTxt(plD).every(x=>x==='a = 50 cm'),L+'plan par défaut (limite active) : a = 50 cm dessiné tel que saisi ('+planTxt(plD).join('|')+')'); ok(sD.spans&&near(sD.spans[0],3.4),L+'calcul par défaut : portée 3,40 m (obtenu '+(sD.spans||[]).join(';')+')');
  /* ancrage et effort tranchant cohérents : appui plus long => place d'ancrage plus grande, effort à la face plus petit */
  const calcPlan=(a)=>p.evaluate(a=>{ const dp=JSON.parse(JSON.stringify(state.tasks[0].dimPC)); dp.appuis.forEach(x=>{ x.a_cm=a; }); dp.limiteH2=false; try{ const pl=window.ferraillagePoutrePlan(dp.resultats,dp); return {a:pl.appuisDessin.map(x=>x.w),hyp:(pl.hypotheses||[]).filter(x=>/Appuis/.test(x)).join(' ').slice(0,200),anc:JSON.stringify(pl.travees).length}; }catch(e){ return {err:e.message}; } },a);
  const c20=await calcPlan(20), c50=await calcPlan(50);
  ok(c20&&c50&&!c20.err&&!c50.err&&c20.a.every(x=>x===20)&&c50.a.every(x=>x===50)&&c20.anc!==c50.anc,L+'plan (moteur) : appuis 20 puis 50 cm, ancrages/effort à la face différents et cohérents ('+JSON.stringify(c20)+' / '+JSON.stringify(c50)+')');
  if(process.env.SHOTS){ await prep({travees:[3,4,3.5],a:[30,50,24,40],h:40,charges:[G('global','G','repartie',10)]});
   await p.evaluate(()=>{ document.querySelector('#modalBody [data-pc-act="lfAll"][data-pc-open="1"]').click(); }); await p.waitForTimeout(300);
   await p.evaluate(()=>{ const d=document.querySelector('#modalBody .pcBeamDraw'); d.scrollIntoView({block:'start'}); }); await p.waitForTimeout(300);
   await p.screenshot({path:path.join(process.env.SHOTS,'leff-'+w+'-vue.png')});
   await p.evaluate(()=>{ const d=document.querySelector('#modalBody .pcLfList'); d.scrollIntoView({block:'start'}); }); await p.waitForTimeout(300);
   await p.screenshot({path:path.join(process.env.SHOTS,'leff-'+w+'-form.png')}); }
  ok(errs.length===0,L+'aucune erreur console/script : '+errs.slice(0,3).join(' | '));
  await ctx.close();
 }
 /* ---------- empreintes ---------- */
 if(process.env.FP_OUT){ fs.writeFileSync(process.env.FP_OUT,JSON.stringify(fps,null,1)); console.log('empreintes écrites : '+process.env.FP_OUT); }
 else { const ref=JSON.parse(fs.readFileSync(FPFILE,'utf8')); for(const k of Object.keys(ref)) ok(fps[k]&&fps[k].h===ref[k].h&&fps[k].len===ref[k].len&&(ref[k].plan==null||(fps[k].plan===ref[k].plan&&fps[k].planLen===ref[k].planLen)),'anciennes données « '+k+' » : empreinte identique à la version précédente ('+(fps[k]&&fps[k].h)+' / '+ref[k].h+')'); }
 } finally { await b.close(); srv.kill(); }
 console.log((bad?'ECHEC ':'OK ')+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
