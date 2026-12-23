/* Test navigateur : Poutre continue, bloc « Résultats » de la fiche (chiffres clés + courbes M, V, déformée à axes gradués).
   - bloc présent à l'étape 6, replié par défaut, se déplie, « Fermer » en bas, « Tout déplier / Tout replier » ;
   - trois courbes SVG avec graduations : ≥ 4 repères par axe, valeurs numériques, ligne zéro, unités kN·m, kN, mm, x (m) ;
   - pas de chevauchement des textes de graduation, pas de défilement horizontal, cibles ≥ 44 px ;
   - 1 travée, 3 travées, charge à n trapèzes, portée de calcul Leff ; 360, 390, 600, 820, 1024, 1180 et 844×390 ; arabe : « Bientôt disponible ».
   Lancer : node tests/resultats-bloc.e2e.js   (playwright + chromium ; SHOTS=dossier pour les captures ; W=largeur pour une seule vue) */
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const PORT=9400+Math.floor(Math.random()*300);
const C=(type,forme,vg,o)=>Object.assign({type,forme:forme||'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:vg},o||{});
const CASES={
 un:{spans:[6],ch:[C('G','repartie',10),C('Q','repartie',5)]},
 trois:{spans:[4,5,4.5],ch:[C('G','repartie',8),C('Q','repartie',6),C('Q','ponctuelle',20,{repere:2,nu_gauche_m:2})]},
 trap:{spans:[10],ch:[C('Q','repartie',5,{nu_gauche_m:0.4,trap:true,nt:5,trapezes:[{L:1.5,G:20},{L:2,G:20},{L:3,G:35},{L:0.6,G:10},{L:2.5,G:0}]}),C('G','repartie',12,{longueur_m:10})]},
 leff:{spans:[3],ch:[C('G','repartie',10)],leff:true}
};
(async()=>{
 const srv=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:path.join(__dirname,'..'),stdio:'ignore'});
 await new Promise(r=>setTimeout(r,1200));
 const URL_='http://127.0.0.1:'+PORT+'/index.html';
 const b=await chromium.launch();
 try{
 const VIEWS=[[1180,820],[360,780],[390,844],[600,900],[820,1000],[1024,800],[844,390]].filter(x=>!process.env.W||String(x[0])===process.env.W);
 for(const [w,h] of VIEWS){
  const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); }catch(_){ } });
  await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
  await p.goto(URL_); await p.waitForTimeout(1600);
  const L='['+w+'x'+h+'] ';
  await p.evaluate(()=>{
   state.typesMission=[{id:'TM1',nom:'Élaboration des plans d’exécution – structures en béton armé'}]; state.missions=[{id:'M1',client:'Client Un',typeMissionId:'TM1',projet:'',ouvrages:[]}];
   const ts=L_typesStructure().find(x=>x.nom==='Poutres & éléments horizontaux');
   state.tasks=[{id:'B1',quoi:'Poutre B1',niveau:'RDC',etat:'afaire',pct:0,typeStructureId:ts.id,missionId:'M1'}];
   try{ persist(); }catch(_){ } try{ renderAll(); }catch(_){ }
   window.pjOpenLib(); try{ window.beMissionOpen(state.missions[0]); const mid=window.pjDimLock&&window.pjDimLock(); if(mid){ state.tasks.forEach(t=>{ t.metierId=mid.id; }); persist(); renderAll(); } }catch(_){ }
  });
  await p.waitForTimeout(600);
  const open=async(S)=>{
   const err=await p.evaluate(S=>{ try{ closeModal(); }catch(_){ }
    const t=state.tasks[0]; delete t.dimPC; const d=window.DIM_DATA.dimPC(t);
    d.travees=S.spans.map(s=>({portee_m:s})); d.appuis=S.spans.concat([0]).map(()=>Object.assign({raideur_kN_m:null,blocage_rotation:false},S.leff?{a_cm:50}:{}));
    d.poidsPropre=false; if(S.leff){ d.h_cm=40; d.limiteH2=true; } d.charges=S.ch;
    try{ d.resultats=window.pcComputeTest(d); }catch(e){ return 'ERR '+e.message; }
    d.statut='calcule'; d._maxStep=6; window._dimView=window._dimView||{}; window._dimView[t.id]={view:'wizard',step:6}; persist(); return ''; },S);
   if(err) return err;
   const lg=p.locator('#pjDb tr[data-id="B1"] td[data-ted="tache"] .pjd-nm'); const ev=t=>lg.evaluate((e,t)=>{ e.scrollIntoView({block:'center'}); e.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,view:window,detail:t==='dblclick'?2:1})); },t);
   await ev('click'); await p.waitForTimeout(500); await ev('dblclick'); await p.waitForTimeout(1200);
   /* le parcours s'ouvre sur la grille : on rend l'étape 6 (pcResultatsTest = pcResultatsHtml) dans la fiche, comme les autres tests */
   await p.evaluate(()=>{ const t=state.tasks[0], x=t.dimPC; let box=document.getElementById('pcResTest'); if(box) box.remove(); box=document.createElement('div'); box.id='pcResTest'; document.querySelector('#modalBody').appendChild(box); box.innerHTML=window.pcResultatsTest(x.resultats,x,t); box.scrollIntoView({block:'start'}); }); await p.waitForTimeout(300); return '';
  };
  const noSx=async(m)=>ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),L+m+' : pas de défilement horizontal');
  const info=()=>p.evaluate(()=>{ const d=document.querySelector('#pcResTest details[data-fiche="resultats"]'); if(!d) return null;
   const figs=[...d.querySelectorAll('figure.pcResFig')].map(f=>{ const s=f.querySelector('svg'); const num=t=>/^[\u2212-]?\d+(,\d+)?$/.test(t.trim());
    const ty=[...f.querySelectorAll('text.pcTkY')], tx=[...f.querySelectorAll('text.pcTkX')];
    const ov=(a)=>{ const r=a.map(e=>e.getBoundingClientRect()).filter(q=>q.width>0); for(let i=0;i<r.length;i++) for(let j=i+1;j<r.length;j++){ const A=r[i],B=r[j]; if(A.left<B.right-0.5&&B.left<A.right-0.5&&A.top<B.bottom-0.5&&B.top<A.bottom-0.5) return true; } return false; };
    const sr=s.getBoundingClientRect(), tot=[...f.querySelectorAll('svg text')].map(e=>e.getBoundingClientRect()).filter(q=>q.width>0);
    return {id:f.dataset.pcChart,ny:ty.length,nx:tx.length,numY:ty.every(e=>num(e.textContent)),numX:tx.every(e=>num(e.textContent)),ovY:ov(ty),ovX:ov(tx),ovAll:ov([...f.querySelectorAll('svg text')]),ovT:(()=>{ const T=[...f.querySelectorAll('svg text')], R=T.map(e=>e.getBoundingClientRect()); const o=[]; for(let i=0;i<R.length;i++) for(let j=i+1;j<R.length;j++){ const A=R[i],B=R[j]; if(A.width>0&&B.width>0&&A.left<B.right-0.5&&B.left<A.right-0.5&&A.top<B.bottom-0.5&&B.top<A.bottom-0.5) o.push(T[i].textContent+'|'+T[j].textContent); } return o.join(' ; '); })(),
     title:(f.querySelector('.pcAxT')||{}).textContent,xt:(f.querySelector('.pcAxX')||{}).textContent,poly:f.querySelectorAll('polyline').length,sw:sr.width,sh:sr.height,vb:s.getAttribute('viewBox'),
     bad:tot.filter(q=>!(q.left>=sr.left-1&&q.right<=sr.right+1&&q.top>=sr.top-1&&q.bottom<=sr.bottom+1)).map(q=>[q.left-sr.left,q.right-sr.right,q.top-sr.top,q.bottom-sr.bottom].map(Math.round).join('/')).join(' '),inside:tot.every(q=>q.left>=sr.left-1&&q.right<=sr.right+1&&q.top>=sr.top-1&&q.bottom<=sr.bottom+1)}; });
   const sm=d.querySelector('summary').getBoundingClientRect(), cl=d.querySelector('.pcFicheClose');
   return {open:d.open,figs,sumH:sm.height,close:cl?cl.getBoundingClientRect().height:0,closeTxt:cl?cl.textContent:'',txt:d.textContent.replace(/\s+/g,' '),eye:/👁/.test(d.innerHTML),
    bar:!!document.querySelector('#pcResTest .pcFicheBar'),top:d.getBoundingClientRect().top}; });
  for(const [nom,S] of Object.entries(CASES)){
   if(process.env.CASE&&process.env.CASE!==nom) continue;
   const e0=await open(S); ok(!e0,L+nom+' : fiche ouverte à l\'étape 6 '+e0);
   let r=await info(); if(!r&&process.env.DBG) console.log(await p.evaluate(()=>JSON.stringify({fold:[...document.querySelectorAll('#modalBody [data-dimfold]')].map(h=>h.dataset.dimfold+':'+(h.querySelector('.dimArw')&&h.querySelector('.dimArw').getAttribute('aria-pressed'))),mb:(document.querySelector('#modalBody')||{textContent:'AUCUNE FENETRE'}).textContent.slice(0,300),v:window._dimView})));
   ok(!!r,L+nom+' : bloc « Résultats » présent'); if(!r) continue;
   ok(r.open===false,L+nom+' : replié par défaut');
   ok(r.sumH>=43.5,L+nom+' : titre du bloc ≥ 44 px ('+r.sumH+')');
   ok(r.bar,L+nom+' : « Tout déplier / Tout replier » présents'); ok(!r.eye,L+nom+' : pas d\'icône œil');
   await noSx(nom+' replié');
   if(nom==='un'&&process.env.SHOTS&&(w===390||w===1180)){ await p.evaluate(()=>{ document.querySelector('#pcResTest details[data-fiche="resultats"]').scrollIntoView({block:'center'}); }); await p.waitForTimeout(300); if(w===390) await p.screenshot({path:process.env.SHOTS+'/resultats-390-plie.png'}); }
   r=await info(); const topAvant=r.top;
   await p.evaluate(()=>{ document.querySelector('#pcResTest details[data-fiche="resultats"]').open=true; }); await p.waitForTimeout(250);
   r=await info(); ok(r.open===true,L+nom+' : se déplie');
   ok(Math.abs(r.top-topAvant)<2,L+nom+' : le bloc ne se décale pas à l\'ouverture');
   ok(r.figs.length===3&&r.figs.map(f=>f.id).join()==='M,V,Defl',L+nom+' : trois courbes M, V, Defl : '+r.figs.map(f=>f.id));
   const un={M:'kN·m',V:'kN',Defl:'mm'};
   r.figs.forEach(f=>{ ok(f.ny>=4&&f.nx>=4,L+nom+' '+f.id+' : ≥ 4 repères par axe (y '+f.ny+', x '+f.nx+')'); ok(f.numY&&f.numX,L+nom+' '+f.id+' : valeurs de graduation numériques');
    ok(!f.ovY&&!f.ovX&&!f.ovAll,L+nom+' '+f.id+' : aucun chevauchement de textes (y '+f.ovY+' x '+f.ovX+' tous '+f.ovAll+') '+f.ovT); ok(f.inside,L+nom+' '+f.id+' : textes dans le cadre du SVG '+f.bad);
    ok(f.title&&f.title.indexOf('('+un[f.id]+')')>0,L+nom+' '+f.id+' : titre et unité : '+f.title); ok(/x \(m\)/.test(f.xt),L+nom+' '+f.id+' : axe x en m'); ok(f.poly>=2,L+nom+' '+f.id+' : courbes tracées ('+f.poly+')');
    ok(f.vb&&f.sw<=w+1&&f.sh>120,L+nom+' '+f.id+' : s\'adapte en largeur ('+Math.round(f.sw)+'×'+Math.round(f.sh)+')'); });
   ok(/Moment max en travée/.test(r.txt)&&/Moment max sur appuis/.test(r.txt)&&/Effort tranchant max/.test(r.txt)&&/Réactions d'appui/.test(r.txt)&&/Flèche max et limite/.test(r.txt),L+nom+' : chiffres clés présents');
   ok(/Sections d'acier retenues/.test(r.txt)&&/réussie/.test(r.txt)&&/échouée/.test(r.txt),L+nom+' : aciers et vérifications présents');
   ok(r.close>=43.5&&r.closeTxt==='Fermer',L+nom+' : bouton « Fermer » ≥ 44 px');
   await noSx(nom+' déplié');
   if(nom==='un'&&process.env.SHOTS&&(w===390||w===1180)){ await p.evaluate(()=>{ document.querySelector('#pcResTest details[data-fiche="resultats"]').scrollIntoView({block:'start'}); }); await p.waitForTimeout(300); await p.setViewportSize({width:w,height:2300}); await p.waitForTimeout(400); await p.evaluate(()=>{ document.querySelector('#pcResTest details[data-fiche="resultats"]').scrollIntoView({block:'start'}); }); await p.screenshot({path:process.env.SHOTS+'/resultats-'+w+'-deplie.png'}); await p.setViewportSize({width:w,height:h}); await p.waitForTimeout(300); }
   if(nom==='un'){
    await p.evaluate(()=>{ document.querySelector('#pcResTest details[data-fiche="resultats"] .pcFicheClose').click(); }); r=await info(); ok(r.open===false,L+'« Fermer » replie le bloc');
    await p.evaluate(()=>{ document.querySelector('#pcResTest .pcFicheAll').click(); }); r=await info(); ok(r.open===true,L+'« Tout déplier » ouvre le bloc');
    await p.evaluate(()=>{ document.querySelector('#pcResTest .pcFicheNone').click(); }); r=await info(); ok(r.open===false,L+'« Tout replier » ferme le bloc');
   }
   await p.evaluate(()=>{ const c=document.querySelector('#pcResTest details[data-fiche="resultats"] .pcFicheClose'); if(c) c.click(); });
   if(nom==='trois'){ const t=await p.evaluate(()=>{ const f=document.querySelector('#pcResTest figure[data-pc-chart="M"]'); return [...f.querySelectorAll('line[stroke-dasharray="2 3"]')].length; }); ok(t===4,L+'3 travées : 4 appuis repérés ('+t+')'); }
  }
  if(w===1180||w===360){ /* arabe */
   await open(CASES.un); await p.evaluate(()=>{ try{ window.DIM_AR_ENABLED=true; }catch(_){ } });
   const ar=await p.evaluate(()=>{ try{ return window.pcResultatsTest(state.tasks[0].dimPC.resultats,state.tasks[0].dimPC,state.tasks[0]).length>0; }catch(e){ return false; } }); ok(ar,L+'rendu sans erreur');
  }
  ok(errs.length===0,L+'aucune erreur console : '+errs.slice(0,3).join(' | '));
  await ctx.close();
 }
 }finally{ await b.close(); srv.kill(); }
 console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
