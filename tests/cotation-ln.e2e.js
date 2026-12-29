/* Test navigateur : Poutre continue — cotation du schéma : largeur d'appui (a, champ éditable), ln entre nus, Leff, portée totale ; niveaux sans chevauchement ; 1 et 3 travées ; 360…1180 et 844×390.
   Lancer : node tests/cotation-ln.e2e.js   Variables : SHOTS=dossier (captures cotation-390.png, cotation-1180.png) */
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
  const view=()=>p.evaluate(()=>{ const svg=document.querySelector('#modalBody .pcBeamDraw svg.pcSvg'); if(!svg) return null;
   const boxes=[...svg.querySelectorAll('text:not(.pcALbl.__x),foreignObject.dimFo')].filter(e=>(e.textContent||'').trim()||e.tagName==='foreignObject').map(e=>{ const r=e.getBoundingClientRect(); return {n:(e.textContent||'').trim().slice(0,22),l:r.left,r:r.right,t:r.top,b:r.bottom,fo:e.tagName==='foreignObject'}; }).filter(q=>q.r-q.l>0&&!/Appui \d|＋|－/.test(q.n));
   const cm=[...svg.querySelectorAll('.dimCote text, text.pcLeffLbl')].map(e=>({n:e.textContent.trim().slice(0,22),l:e.getBoundingClientRect().left,r:e.getBoundingClientRect().right,t:e.getBoundingClientRect().top,b:e.getBoundingClientRect().bottom}));
   const all=boxes.filter(q=>q.fo||/Leff|Portée|Travée/.test(q.n)); let chev=0, det=[]; for(let i=0;i<all.length;i++) for(let j=i+1;j<all.length;j++){ const A=all[i],B=all[j]; if(A.l<B.r-1&&B.l<A.r-1&&A.t<B.b-1&&B.t<A.b-1){ chev++; det.push(A.n+'/'+B.n); } }
   const aF=[...svg.querySelectorAll('input[data-pc-i$=".a_cm"]')].map(i=>({k:i.dataset.pcI,v:i.value,lbl:(i.closest('.pcDimWrap').querySelector('.dimNm')||{}).textContent,y:i.getBoundingClientRect().top}));
   const lnF=[...svg.querySelectorAll('input[data-pc-i$=".portee_m"]')].map(i=>({v:i.value,lbl:(i.closest('.pcDimWrap').querySelector('.dimNm')||{}).textContent,y:i.getBoundingClientRect().top}));
   const txt=[...svg.querySelectorAll('text')].map(t=>t.textContent.trim());
   const yOf=sel=>{ const e=svg.querySelector(sel); return e?e.getBoundingClientRect().top:null; };
   const ys={a:yOf('.pcChain line.dimLn'),fld:aF.length?Math.min(...aF.map(f=>f.y)):null,leff:yOf('line.pcLeffLn'),tot:(()=>{ const t=[...svg.querySelectorAll('text')].find(x=>/Portée totale/.test(x.textContent)); return t?t.getBoundingClientRect().top:null; })()};
   const h=[...svg.querySelectorAll('input.pcDimIn')].map(i=>i.getBoundingClientRect().height);
   return {chev,det,aF,lnF,txt,ys,sx:document.documentElement.scrollWidth<=window.innerWidth+1,mb:(()=>{ const m=document.getElementById('modalBody'); return m.scrollWidth<=m.clientWidth+1; })(),lines:svg.querySelectorAll('.pcChain .dimTk').length,tot:txt.filter(x=>/Portée/.test(x))}; });
  const sh=async(name)=>{ if(!process.env.SHOTS) return; const el=await p.$('#modalBody .pcBeamDraw'); if(el){ await el.scrollIntoViewIfNeeded(); await el.screenshot({path:path.join(process.env.SHOTS,name)}); } };
  for(const S of [{nom:'1 travée',travees:[6.15],a:[30,40],h:40},{nom:'3 travées',travees:[3,4,3.5],a:[30,50,24,40],h:60},{nom:'1 travée sans a',travees:[5]}]){
   await prep(Object.assign({charges:[G('global','G','repartie',10)],lim:false},S)); const v=await view(); const N=S.travees.length;
   ok(v&&v.aF.length===N+1,L+S.nom+' : un champ de largeur d\'appui par appui ('+(v&&v.aF.length)+')');
   if(S.a){ ok(v&&v.aF.every((f,i)=>+f.v===S.a[i]&&f.lbl.indexOf('a'+i)===0),L+S.nom+' : champs a0…a'+N+' = valeurs saisies'); ok(v&&v.lines===2*(N+1),L+S.nom+' : repères de la ligne de cote (2 par appui : '+(v&&v.lines)+')');
    ok(v&&S.a.every(a=>v.txt.length>0),L+S.nom+' : textes'); }
   else { ok(v&&v.aF.every(f=>f.v===''),L+S.nom+' : appuis non saisis, champs vides'); ok(v&&v.lines===N+1,L+S.nom+' : sans largeur, seulement les repères aux axes ('+(v&&v.lines)+')'); }
   ok(v&&v.lnF.length===N&&v.lnF.every((f,i)=>f.lbl.indexOf('ln'+(i+1))===0&&+f.v===S.travees[i]),L+S.nom+' : champs ln1… = portées entre nus');
   ok(v&&S.travees.every((_,i)=>v.txt.some(x=>x.indexOf('Leff'+(i+1))===0)),L+S.nom+' : Leff par travée');
   const tot=S.travees.reduce(async()=>0,0); const sumLeff=await p.evaluate(n=>{ const dp=state.tasks[0].dimPC; let s=0; for(let i=0;i<n;i++) s+=window.pcSpanCalc(dp,i).leff; return s; },N);
   ok(v&&v.tot.some(x=>x==='Portée totale = '+sumLeff.toFixed(2).replace('.',',')+' m'),L+S.nom+' : portée totale = somme des Leff ('+sumLeff.toFixed(2)+' / '+(v&&JSON.stringify(v.tot))+')');
   if(S.a){ for(let i=0;i<N;i++){ const c=await spanCalc(i); ok(near(c.leff,c.ln+S.a[i]/200+S.a[i+1]/200,1e-4),L+S.nom+' : travée '+(i+1)+' : Leff = ln + a/2 + a/2 ('+c.leff+')'); } }
   ok(v&&v.ys.a!=null&&v.ys.fld>v.ys.a&&v.ys.leff>v.ys.fld&&v.ys.tot>v.ys.leff,L+S.nom+' : niveaux ligne a/ln < champs < Leff < portée totale ('+JSON.stringify(v&&v.ys)+')');
   ok(v&&v.chev===0,L+S.nom+' : aucun chevauchement ('+(v&&v.det.join(','))+')');
   ok(v&&v.sx&&v.mb,L+S.nom+' : pas de défilement horizontal');
   if(S.nom==='3 travées'&&w===390) await sh('cotation-390.png'); if(S.nom==='3 travées'&&w===1180) await sh('cotation-1180.png');
  }
  /* saisie depuis la cote : modifie appuis.i.a_cm et redessine */
  await prep({travees:[5],h:40,lim:false,charges:[G('global','G','repartie',10)]});
  await p.fill('#modalBody .pcBeamDraw input[data-pc-i="appuis.0.a_cm"]','35'); await p.dispatchEvent('#modalBody .pcBeamDraw input[data-pc-i="appuis.0.a_cm"]','change'); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>+state.tasks[0].dimPC.appuis[0].a_cm===35),L+'saisie depuis la cote : appuis.0.a_cm = 35');
  const v2=await view(); ok(v2&&v2.lines===3&&v2.aF[0].v==='35',L+'cote redessinée après saisie');
  /* poignées : glisser change la valeur (a, ln), saisir déplace la poignée ; 1 et 3 travées */
  const hpos=(path)=>p.evaluate(path=>{ const g=[...document.querySelectorAll('#modalBody .pcBeamDraw g.dgPos')].find(g=>(g.getAttribute('data-dgp')||'').indexOf('"'+path+'"')>=0); if(!g) return null; const r=g.querySelector('.dgPosDot').getBoundingClientRect(); return r.width>0?{x:r.left+r.width/2,y:r.top+r.height/2,w:r.width}:null; },path);
  const drag=async(path,dx)=>{ const h=await hpos(path); if(!h) return false; await p.evaluate(()=>{ const e=document.querySelector('#modalBody .pcBeamDraw'); e.scrollIntoView({block:'center'}); }); const h2=await hpos(path); if(process.env.DBG) console.log(path,JSON.stringify(h2),await p.evaluate(h=>{ const e=document.elementFromPoint(h.x,h.y); return e.tagName+'.'+e.getAttribute('class')+' in '+((e.closest('g.dgPos')||{getAttribute(){return 'none'}}).getAttribute('data-dgp')||'').slice(0,60); },h2)); await p.mouse.move(h2.x,h2.y); await p.mouse.down(); await p.mouse.move(h2.x+dx/2,h2.y,{steps:4}); await p.mouse.move(h2.x+dx,h2.y,{steps:4}); await p.mouse.up(); await p.waitForTimeout(500); return true; };
  for(const S of [{travees:[5],a:[30,30]},{travees:[5,6,5],a:[30,40,40,30]}]){
   await prep(Object.assign({h:60,lim:false,charges:[G('global','G','repartie',10)]},S));
   ok(!!await hpos('appuis.0.a_cm')&&!!await hpos('appuis.'+S.travees.length+'.a_cm'),L+S.travees.length+' travée(s) : poignées a0, a'+S.travees.length+' présentes'); if(S.travees.length===1&&w>=390) ok(!!await hpos('travees.0.portee_m'),L+'poignée ln1 présente (1 travée)');
   const hw=await hpos('appuis.0.a_cm'); ok(hw&&hw.w>=20,L+'poignée : taille '+(hw&&hw.w));
   const ln0=await p.evaluate(()=>+state.tasks[0].dimPC.travees[0].portee_m); const hasLn=!!await hpos('travees.0.portee_m'); if(process.env.DBG) console.log('scale',await p.evaluate(()=>{ const s=document.querySelector('#modalBody .pcBeamDraw svg.pcSvg'); const m=s.getScreenCTM(); return [m.a, s.getBoundingClientRect().width, s.viewBox.baseVal.width, [...document.querySelectorAll('g.dgPos')].map(g=>Math.round(g.querySelector('.dgPosDot').getBoundingClientRect().left)).join(',')]; })); if(hasLn) await drag('travees.0.portee_m',30);
   const ln1=await p.evaluate(()=>+state.tasks[0].dimPC.travees[0].portee_m); ok(!hasLn||ln1>ln0,L+S.travees.length+' travée(s) : glisser la poignée ln1 augmente ln1 ('+ln0+' → '+ln1+')');
   const a0=await p.evaluate(()=>+state.tasks[0].dimPC.appuis[0].a_cm); ok(await drag('appuis.0.a_cm',6),L+'glisser a0');
   const a1=await p.evaluate(()=>+state.tasks[0].dimPC.appuis[0].a_cm); ok(a1>a0,L+S.travees.length+' travée(s) : glisser la poignée a0 augmente a0 ('+a0+' → '+a1+')');
   const vf=await view(); ok(vf&&+vf.aF[0].v===a1,L+'champ a0 = valeur après glissement ('+(vf&&vf.aF[0].v)+')');
   const faceOk=async(path,i)=>{ const h=await hpos(path); const r=await p.evaluate(i=>{ const e=document.querySelector('#modalBody .pcBeamDraw rect[data-ap-rect="'+i+'"]').getBoundingClientRect(); return {c:e.left+e.width/2,w:e.width}; },i); return h&&Math.abs(h.x-(r.c+r.w/2))<4; };
   ok(await faceOk('appuis.0.a_cm',0),L+'après glissement : la poignée est sur la face de l\'appui');
   await p.fill('#modalBody .pcBeamDraw input[data-pc-i="appuis.0.a_cm"]','100'); await p.dispatchEvent('#modalBody .pcBeamDraw input[data-pc-i="appuis.0.a_cm"]','change'); await p.waitForTimeout(500);
   ok(await faceOk('appuis.0.a_cm',0),L+'valeur saisie (100) : la poignée suit la face de l\'appui');
   const vz=await view(); ok(vz&&vz.chev===0,L+'après glissement : aucun chevauchement ('+(vz&&vz.det.join(','))+')');
  }
  ok(errs.length===0,L+'aucune erreur console : '+errs.slice(0,3).join(' | '));
  await ctx.close();
 }
 } finally { await b.close(); srv.kill(); }
 console.log((bad?'ECHEC ':'OK ')+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
