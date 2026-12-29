/* Test navigateur : Poutre continue, coefficients ψ par catégorie d'usage et combinaisons EN 1990 (données de l'ingénieur, à confirmer par lui).
   - table ψ0 / ψ1 / ψ2 par catégorie (A à E, neige ≤ 1000 m, vent ; F, G, H marquées « à fournir / confirmer ») ; menu « Catégorie d'usage » par charge ; la valeur saisie prime ;
   - type Neige (S) : lettre, couleur propre, verticale seulement, ELU / ELS comme le vent ;
   - ELU fondamentale complète (chaque action variable prise comme base) et G favorable à 1,00 sur une console, valeurs vérifiées à la main ;
   - ELS caractéristique, fréquente et quasi permanente, valeurs vérifiées à la main ; flèche et fissuration sur la quasi permanente ;
   - poutres avec seulement G et Q de catégorie A (1, 2, 3 travées) : résultats identiques à ceux d'avant (empreintes mesurées avant la modification) ;
   - fiche : liste « Combinaisons » repliée (Tout déplier / Tout replier / Fermer), cibles ≥ 44 px, pas d'icône œil, pas de décalage ; note de calcul : tableau des combinaisons ;
   - 360, 390, 600, 820, 1024, 1180 et 844×390 ; arabe : « Bientôt disponible », aucune nouvelle fenêtre.
   Lancer : node tests/psi-combinaisons.e2e.js   (playwright et chromium requis, serveur local : python3 -m http.server) */
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path'); const crypto=require('crypto');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const near=(a,b,e)=>Math.abs(a-b)<=(e||0.06);
const PORT=9000+Math.floor(Math.random()*300);
/* Empreintes AVANT la modification (G + Q de catégorie A seulement) : S1 = 1 travée 6 m, G 10 + Q 5 ; S2 = 2 travées 4 + 5 m, G 8, Q 6, Q ponctuelle 20 ;
   S3 = 3 travées 4 + 5 + 4,5 m, G 8 + G ponctuelle 30, Q 6 global + Q groupe 1 (travée 1) + Q groupe 2 (travée 3) ; empreinte de {M, V, R, Defl, ferraillage} */
const C=(type,forme,vg,o)=>Object.assign({type,forme:forme||'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:vg},o||{});
const FP={
 S1:{spans:[6],ch:[C('G',0,10),C('Q',0,5)],sig:'eb020b288b73d471f1d143ba9e322bc97216d4c5c64dc3a4d80e8cbb79dfb818'},
 S2:{spans:[4,5],ch:[C('G',0,8),C('Q',0,6),C('Q','ponctuelle',20,{nu_gauche_m:2})],sig:'fc1005743bcad49c2dd4c1ba0756f91ebfb8d6b24af685ee92f9ed4f2b6e9794'},
 S3:{spans:[4,5,4.5],ch:[C('G',0,8),C('G','ponctuelle',30,{repere:2,nu_gauche_m:2}),C('Q',0,6),C('Q',0,12,{repere:1,groupe:1}),C('Q',0,10,{repere:3,groupe:2})],sig:'80c8f9419b46411ae5b3eac9604f011f7cbec67468e43e58e665fe369273b2c8'}
};
(async()=>{
 const srv=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:path.join(__dirname,'..'),stdio:'ignore'});
 await new Promise(r=>setTimeout(r,1200));
 const URL_='http://127.0.0.1:'+PORT+'/index.html';
 const b=await chromium.launch();
 try{
 const VIEWS=[[1180,820],[360,780],[390,844],[600,900],[820,1000],[1024,800],[844,390]].filter(x=>!process.env.W||String(x[0])===process.env.W);
 for(const [w,h] of VIEWS){
  const main=(w===1180||w===360);
  const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); localStorage.setItem('pj_mode','"exe"'); }catch(e){} });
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
  const prep=async(spans,charges,extra,apps)=>{
   await p.evaluate(({spans,charges,extra,apps})=>{ try{ closeModal(); }catch(_){ }
    const t=state.tasks[0]; delete t.dimPC; const d=window.DIM_DATA.dimPC(t); d.travees=spans.map(s=>({portee_m:s})); d.appuis=apps||spans.concat([0]).map(()=>({raideur_kN_m:null,blocage_rotation:false})); d.poidsPropre=false; d.appui_cm=30; /* remarque 1 : ancienne fiche avec appui_cm = 30 (conservé) ; sans largeur saisie il n'y a plus de 30 cm par défaut */
    Object.assign(d,extra||{}); d.charges=charges; d.resultats=null; d.statut=null; d._maxStep=1; persist(); },{spans,charges,extra,apps});
   const lg=p.locator('#pjDb tr[data-id="B1"] td[data-ted="tache"] .pjd-nm'); const ev=t=>lg.evaluate((e,t)=>{ e.scrollIntoView({block:'center'}); e.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,view:window})); },t);
   await ev('click'); await p.waitForTimeout(500); await ev('dblclick'); await p.waitForTimeout(900);
   await p.evaluate(()=>{ const h=[...document.querySelectorAll('#modalBody [data-dimfold]')].find(x=>/chargement/i.test(x.dataset.dimfold)); const b=h&&h.querySelector('.dimArw'); if(b&&b.getAttribute('aria-pressed')==='false') b.click(); }); await p.waitForTimeout(400);
  };
  /* calcul direct par le moteur (sans passer par l'écran) : renvoie M au milieu de la première travée et les combinaisons */
  const eng=(spans,charges,extra,apps)=>p.evaluate(({spans,charges,extra,apps})=>{ const d=window.DIM_DATA.dimPC({quoi:'X'}); d.travees=spans.map(s=>({portee_m:s})); d.appuis=apps||spans.concat([0]).map(()=>({raideur_kN_m:null,blocage_rotation:false})); d.poidsPropre=false; d.appui_cm=30; /* remarque 1 : ancienne fiche avec appui_cm = 30 (conservé) ; sans largeur saisie il n'y a plus de 30 cm par défaut */ Object.assign(d,extra||{}); d.charges=JSON.parse(JSON.stringify(charges));
    const r=window.pcComputeTest(d); const o=r.M[0][Math.floor(r.M[0].length/2)];
    let mx=-1e9; r.M.forEach(sp=>sp.forEach(q=>{ const e=window.pcEnvTest(q,1.35,1.5); if(e[1]>mx) mx=e[1]; }));
    return {acts:r._acts,comb:r._comb&&r._comb.T.M,combV:r._comb&&r._comb.T.V,serv:r._serv,uplift:r._uplift,els:window.pcEnvTest(o,1,1),elu:window.pcEnvTest(o,1.35,1.5),maxELU:mx,fl:r.ferraillage&&r.ferraillage.flechePar,fiss:r.ferraillage&&r.ferraillage.fissuration&&r.ferraillage.fissuration.psi2,hasX:!!r._hasX,gAlt:!!r._gAlt,
     sig:JSON.stringify({M:r.M,V:r.V,R:r.R,Defl:r.Defl,F:r.ferraillage}),pt:!!o.x}; },{spans,charges,extra,apps});
  const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
  const noSx=async(m)=>ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),L+m+' : pas de défilement horizontal');
  const L8=6; /* portée */

  /* ---------- 0. interface : menu « Catégorie d'usage », fiche des combinaisons, mise en page ---------- */
  await prep([L8],[C('G','repartie',10),C('Q','repartie',5),C('W','repartie',4),C('S','repartie',3)]);
  const ui=await p.evaluate(()=>{ const rows=[...document.querySelectorAll('#modalBody .pcChgRow')]; const cat=i=>rows[i].querySelector('[data-pc-i="charges.'+i+'.cat"]');
   const opts=i=>cat(i)?[...cat(i).options].map(o=>o.value+'='+o.textContent):null;
   const fb=document.querySelector('#modalBody details.pcCombF'); const txt=fb?fb.textContent.replace(/\s+/g,' '):'';
   const btns=[...document.querySelectorAll('#modalBody .pcPsiWrap button, #modalBody .pcPsiWrap summary, #modalBody .pcChgRow select, #modalBody .pcChgRow summary')];
   return {n:rows.length,catG:!!cat(0),optQ:opts(1),optW:opts(2),optS:opts(3),fiche:!!fb,open:fb?fb.open:null,txt,
    bar:!!document.querySelector('#modalBody .pcPsiWrap .pcFicheBar'),tout:/Tout déplier/.test(document.querySelector('#modalBody').textContent)&&/Tout replier/.test(document.querySelector('#modalBody').textContent),
    psiBlocs:[...document.querySelectorAll('#modalBody details.pcPsiCh')].map(d=>d.open),eye:/👁/.test(document.getElementById('modalBody').innerHTML),
    tiny:btns.filter(x=>x.matches('.pcFicheAll,.pcFicheNone,.pcFicheClose,.pcCombo button,.pcCombF>summary,.pcPsiCh>summary')).filter(x=>{ const r=x.getBoundingClientRect(); return r.width>0&&r.height>0&&r.height<43.5; }).map(x=>(x.className||x.tagName)+':'+Math.round(x.getBoundingClientRect().height)).slice(0,5)}; });
  ok(ui.n===4&&!ui.catG,L+'pas de catégorie sur la charge permanente G');
  ok(ui.optQ&&ui.optQ.length===9&&/^A=A · Habitation/.test(ui.optQ[0])&&/ψ0 0,7 · ψ1 0,5 · ψ2 0,3/.test(ui.optQ[0]),L+'menu Q : catégories A à H et Autre, A = 0,7 / 0,5 / 0,3 : '+(ui.optQ&&ui.optQ[0]));
  ok(ui.optQ&&/E=E · Stockage, archives — ψ0 1 · ψ1 0,9 · ψ2 0,8/.test(ui.optQ[4])&&/C=C · Lieux de réunion — ψ0 0,7 · ψ1 0,7 · ψ2 0,6/.test(ui.optQ[2])&&/D=D · Commerces — ψ0 0,7 · ψ1 0,7 · ψ2 0,6/.test(ui.optQ[3])&&/B=B · Bureaux — ψ0 0,7 · ψ1 0,5 · ψ2 0,3/.test(ui.optQ[1]),L+'table : B, C, D, E');
  ok(ui.optQ&&['F','G','H'].every((k,i)=>new RegExp('hors table de l.ingénieur : à fournir / confirmer').test(ui.optQ[5+i])),L+'F, G, H marquées « à fournir / confirmer » : '+(ui.optQ&&ui.optQ.slice(5,8).join(' | ')));
  ok(ui.optW&&ui.optW.length===2&&/V=Vent — ψ0 0,6 · ψ1 0,2 · ψ2 0/.test(ui.optW[0]),L+'vent : table 0,6 / 0,2 / 0 : '+(ui.optW&&ui.optW.join('|')));
  ok(ui.optS&&ui.optS.length===2&&/N=Neige \(altitude ≤ 1000 m\) — ψ0 0,5 · ψ1 0,2 · ψ2 0/.test(ui.optS[0])&&!/1000 m/.test(ui.optS[1]),L+'neige ≤ 1000 m : 0,5 / 0,2 / 0, rien pour > 1000 m : '+(ui.optS&&ui.optS.join('|')));
  ok(ui.fiche&&ui.open===false,L+'fiche « Combinaisons » repliée par défaut');
  ok(ui.psiBlocs.length===3&&ui.psiBlocs.every(o=>o===false),L+'blocs ψ de chaque charge repliés par défaut');
  ok(ui.bar&&ui.tout,L+'« Tout déplier » / « Tout replier » présents');
  ok(!ui.eye,L+'aucune icône œil');
  ok(ui.tiny.length===0,L+'boutons et titres ≥ 44 px : '+ui.tiny.join(','));
  await noSx('fiche, étape charges (repliée)');
  /* tout déplier : la liste montre les formules et les ψ retenus, avec « à confirmer par l'ingénieur » et un bouton « Fermer » ≥ 44 px */
  await p.evaluate(()=>{ const bt=document.querySelector('#modalBody .pcPsiWrap .pcFicheAll'); if(bt){ bt.scrollIntoView({block:'center'}); bt.click(); } }); await p.waitForTimeout(300);
  const dep=await p.evaluate(()=>{ const fb=document.querySelector('#modalBody details.pcCombF'); const cl=fb.querySelector('.pcFicheClose'); const r=cl.getBoundingClientRect(); return {open:fb.open,txt:fb.textContent.replace(/\s+/g,' '),closeH:r.height,closeW:r.width,allOpen:[...document.querySelectorAll('#modalBody .pcPsiWrap details.pcFiche')].every(d=>d.open),dbg:[...document.querySelectorAll('#modalBody details.pcFiche')].map(d=>d.dataset.fiche+':'+d.open+(d.closest('.pcPsiWrap')?'':'!out')).join(' ')}; });
  ok(dep.open&&dep.allOpen,L+'Tout déplier ouvre la fiche et les blocs ψ : '+dep.dbg);
  ok(/ELU fondamentale, exploitation dominante : 1,35 G \+ 1,5 Q \+ 1,5 ψ0,W W \+ 1,5 ψ0,S S/.test(dep.txt)&&/ELU fondamentale, vent dominant : 1,35 G \+ 1,5 W \+ 1,5 ψ0,Q Q \+ 1,5 ψ0,S S/.test(dep.txt)&&/ELU fondamentale, neige dominante/.test(dep.txt),L+'fiche : formules ELU de chaque action de base');
  ok(/ELS caractéristique, exploitation dominante : G \+ Q \+ ψ0,W W \+ ψ0,S S/.test(dep.txt)&&/ELS fréquente, exploitation dominante : G \+ ψ1,Q Q \+ ψ2,W W \+ ψ2,S S/.test(dep.txt)&&/ELS quasi permanente : G \+ ψ2,Q Q \+ ψ2,W W \+ ψ2,S S/.test(dep.txt),L+'fiche : formules ELS caractéristique, fréquente, quasi permanente');
  ok(/Q \(exploitation, catégorie A\) : ψ0 = 0,7 · ψ1 = 0,5 · ψ2 = 0,3/.test(dep.txt)&&/W \(vent, vent\) : ψ0 = 0,6 · ψ1 = 0,2 · ψ2 = 0/.test(dep.txt)&&/S \(neige, neige ≤ 1000 m\) : ψ0 = 0,5 · ψ1 = 0,2 · ψ2 = 0/.test(dep.txt),L+'fiche : ψ retenus pour chaque action : '+dep.txt.slice(dep.txt.indexOf('ψ retenus'),dep.txt.indexOf('ψ retenus')+160));
  ok(/À confirmer par l.ingénieur/.test(dep.txt),L+'fiche : mention « à confirmer par l\'ingénieur »');
  ok(dep.closeH>=43.5&&dep.closeW>=43.5,L+'bouton « Fermer » ≥ 44 px');
  await noSx('fiche, étape charges (dépliée)');
  await p.evaluate(()=>{ const bt=document.querySelector('#modalBody details.pcCombF .pcFicheClose'); bt.click(); }); ok(await p.evaluate(()=>!document.querySelector('#modalBody details.pcCombF').open),L+'« Fermer » referme la fenêtre');
  await p.evaluate(()=>{ const bt=document.querySelector('#modalBody .pcPsiWrap .pcFicheNone'); if(bt) bt.click(); }); ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcPsiWrap details.pcFiche')].every(d=>!d.open)),L+'Tout replier referme tout');
  /* types : lettre et couleur de la neige */
  const cols=await p.evaluate(()=>{ const o={}; [...document.querySelectorAll('#modalBody .pcChgRow')].forEach((r,i)=>{ const t=state.tasks[0].dimPC.charges[i].type; o[t]=((/#[0-9a-fA-F]{6}/.exec(r.getAttribute('style')||''))||[''])[0]; }); return o; });
  ok(cols.S&&cols.S!==cols.G&&cols.S!==cols.Q&&cols.S!==cols.W&&cols.S!==cols.E,L+'neige : couleur distincte des autres types : '+JSON.stringify(cols));
  ok(/S4 = 3/.test(await p.evaluate(()=>(document.querySelector('.pcBeamDraw')||document.body).textContent.replace(/\s+/g,' '))),L+'étiquette S4 = 3 sur le dessin');
  /* changement de catégorie : les ψ suivent, les valeurs saisies sont remises à zéro ; la valeur saisie ensuite prime */
  await p.evaluate(()=>{ const s=document.querySelector('#modalBody [data-pc-i="charges.1.cat"]'); s.value='E'; s.dispatchEvent(new Event('change',{bubbles:true})); }); await p.waitForTimeout(350);
  ok(await p.evaluate(()=>state.tasks[0].dimPC.charges[1].cat)==='E',L+'catégorie E enregistrée sur la charge');
  await p.evaluate(()=>{ const i=document.querySelector('#modalBody [data-pc-i="charges.1.psi2"]'); i.value='0.45'; i.dispatchEvent(new Event('change',{bubbles:true})); }); await p.waitForTimeout(350);
  ok(await p.evaluate(()=>+state.tasks[0].dimPC.charges[1].psi2)===0.45,L+'ψ2 saisi sur la charge : 0,45');
  await p.evaluate(()=>{ const s=document.querySelector('#modalBody [data-pc-i="charges.1.cat"]'); s.value='B'; s.dispatchEvent(new Event('change',{bubbles:true})); }); await p.waitForTimeout(350);
  ok(await p.evaluate(()=>state.tasks[0].dimPC.charges[1].psi2==null),L+'changer de catégorie remet les ψ de la catégorie');
  /* arabe : « Bientôt disponible », aucune nouvelle fenêtre */
  await p.evaluate(()=>{ window.__dl=window.dimLang; window.dimLang=()=>'ar'; }); await prep([L8],[C('G','repartie',10),C('Q','repartie',5)]);
  const ar=await p.evaluate(()=>({txt:document.querySelector('#modalBody').textContent.replace(/\s+/g,' '),sel:!!document.querySelector('#modalBody [data-pc-i="charges.1.cat"]'),dlg:document.querySelectorAll('[role=dialog],.modal.open,#overlay.open').length}));
  ok(/Bientôt disponible/.test(ar.txt)&&!ar.sel,L+'arabe : « Bientôt disponible » à la place du menu de catégorie');
  await p.evaluate(()=>{ window.dimLang=window.__dl; });

  /* ---------- 1. moteur : valeurs vérifiées à la main ---------- */
  /* poutre isostatique 6 m, charges uniformes G 10, Q 5 (cat. A), W 4, S 3 : w·L²/8 avec L²/8 = 4,5
     ELU : base Q 60,75 + 33,75 + 1,5·0,6·18 + 1,5·0,5·13,5 = 120,825 ; base W 60,75 + 27 + 1,5·0,7·22,5 + 1,5·0,5·13,5 = 121,5 ; base S 60,75 + 20,25 + 23,625 + 16,2 = 120,825
     ELS caractéristique : base W 45 + 18 + 0,7·22,5 + 0,5·13,5 = 85,5 ; fréquente : base Q 45 + 0,5·22,5 = 56,25 (W : 55,35 ; S : 54,45) ; quasi permanente : 45 + 0,3·22,5 = 51,75 */
  let r=await eng([L8],[C('G','repartie',10),C('Q','repartie',5),C('W','repartie',4),C('S','repartie',3)]);
  ok(near(r.comb.fond,94.5)&&near(r.comb.vq,120.825)&&near(r.comb.vd,121.5)&&near(r.comb.vs,120.825),L+'neige : moments des combinaisons 94,5 / 120,825 / 121,5 / 120,825 : '+JSON.stringify(r.comb));
  ok(near(r.elu[1],121.5)&&near(r.elu[0],60.75),L+'ELU milieu de travée : 121,5 (maxi) et 60,75 (mini = 1,35 G) : '+r.elu);
  ok(near(r.els[1],85.5),L+'ELS caractéristique : 85,5 kN·m : '+r.els);
  ok(near(r.serv.car.Mmax,85.5)&&near(r.serv.freq.Mmax,56.25)&&near(r.serv.qp.Mmax,51.75),L+'trois ELS : caractéristique 85,5 · fréquente 56,25 · quasi permanente 51,75 : '+[r.serv.car.Mmax,r.serv.freq.Mmax,r.serv.qp.Mmax].map(v=>v.toFixed(2)));
  ok(near(r.serv.car.Vabs,19*3,0.2)||near(r.serv.car.Vabs,57,0.2),L+'effort tranchant caractéristique 19 × 3 = 57 kN : '+r.serv.car.Vabs);
  ok(r.acts.map(a=>a.sym+a.cat+a.p.join('/')).join(' ')==='QA0.7/0.5/0.3 WV0.6/0.2/0 SN0.5/0.2/0',L+'actions retenues : '+r.acts.map(a=>a.sym+a.cat+a.p.join('/')).join(' '));
  /* G + Q seul, catégorie A : ELS caractéristique 15 × 4,5 = 67,5 ; fréquente 56,25 ; quasi permanente 51,75 (ψ2 = 0,3 comme avant) ; flèche et fissuration sur ψ2 = 0,3 */
  r=await eng([L8],[C('G','repartie',10),C('Q','repartie',5)]);
  ok(!r.hasX&&!r.pt,L+'G + Q de catégorie A : aucun détail par action ajouté aux points');
  ok(near(r.serv.car.Mmax,67.5)&&near(r.serv.freq.Mmax,56.25)&&near(r.serv.qp.Mmax,51.75),L+'G + Q (A) : 67,5 / 56,25 / 51,75 : '+[r.serv.car.Mmax,r.serv.freq.Mmax,r.serv.qp.Mmax].map(v=>v.toFixed(2)));
  ok(near(r.fl.psi2,0.3,1e-9),L+'flèche : ψ2 = 0,3 (catégorie A, comme avant)');
  /* la catégorie change ψ : E → ψ1 = 0,9, ψ2 = 0,8 (quasi permanente 45 + 0,8·22,5 = 63 ; fréquente 45 + 0,9·22,5 = 65,25) ; la flèche suit ψ2 */
  r=await eng([L8],[C('G','repartie',10),C('Q','repartie',5,{cat:'E'})]);
  ok(near(r.serv.qp.Mmax,63)&&near(r.serv.freq.Mmax,65.25)&&near(r.fl.psi2,0.8,1e-9),L+'catégorie E : quasi permanente 63, fréquente 65,25, flèche ψ2 = 0,8 : '+[r.serv.qp.Mmax,r.serv.freq.Mmax,r.fl.psi2]);
  r=await eng([L8],[C('G','repartie',10),C('Q','repartie',5,{cat:'C'})]); ok(near(r.serv.qp.Mmax,45+0.6*22.5)&&near(r.fl.psi2,0.6,1e-9),L+'catégorie C : ψ2 = 0,6 : '+r.serv.qp.Mmax);
  /* la valeur saisie prime (sur la charge, puis globale) */
  r=await eng([L8],[C('G','repartie',10),C('Q','repartie',5,{cat:'C',psi2:0.5})]); ok(near(r.serv.qp.Mmax,45+0.5*22.5)&&near(r.fl.psi2,0.5,1e-9),L+'ψ2 saisi sur la charge (0,5) prime sur la catégorie C : '+r.serv.qp.Mmax);
  r=await eng([L8],[C('G','repartie',10),C('Q','repartie',5,{cat:'E'})],{psi2:0.4}); ok(near(r.serv.qp.Mmax,45+0.4*22.5)&&near(r.fl.psi2,0.4,1e-9),L+'ψ2 saisi globalement (0,4) prime sur la catégorie E : '+r.serv.qp.Mmax);
  r=await eng([L8],[C('G','repartie',10),C('Q','repartie',5,{psi1:0.8})]); ok(near(r.serv.freq.Mmax,45+0.8*22.5),L+'ψ1 saisi (0,8) : fréquente '+r.serv.freq.Mmax);
  r=await eng([L8],[C('G','repartie',10),C('Q','repartie',5),C('W','repartie',4)],{psi0W:0.3}); ok(near(r.comb.vq,60.75+33.75+1.5*0.3*18),L+'ψ0 du vent saisi (0,3) prime : '+r.comb.vq);
  /* sismique : ψ2 de la table (G + ψ2 Q + E) ; catégorie E : 10 + 0,8 × 5 + 20 = 34 → 153 */
  r=await eng([L8],[C('G','repartie',10),C('Q','repartie',5,{cat:'E'}),C('E','repartie',20)]); ok(near(r.comb.acc_e,34*4.5),L+'sismique avec ψ2 de la catégorie E : 153 kN·m : '+r.comb.acc_e);
  r=await eng([L8],[C('G','repartie',10),C('Q','repartie',5),C('E','repartie',20)]); ok(near(r.comb.acc_e,31.5*4.5),L+'sismique, catégorie A : 141,75 comme avant : '+r.comb.acc_e);
  /* neige seule comme action variable : comme le vent, verticale seulement ; ELU = 1,35 G + 1,5 S */
  r=await eng([L8],[C('G','repartie',10),C('S','repartie',3)]); ok(near(r.comb.fond||r.comb.vs,(13.5+4.5)*4.5)&&near(r.serv.qp.Mmax,45)&&near(r.serv.freq.Mmax,45+0.2*13.5),L+'neige seule : ELU 81, quasi permanente 45 (ψ2 = 0), fréquente 47,7 : '+JSON.stringify([r.comb,r.serv.qp.Mmax,r.serv.freq.Mmax]));
  /* deux catégories de Q = deux actions : base A 60,75 + 33,75 + 1,5 × 1,0 × 18 = 121,5 ; base E 60,75 + 27 + 1,5 × 0,7 × 22,5 = 111,375 ; quasi permanente 45 + 0,3 × 22,5 + 0,8 × 18 = 66,15 */
  r=await eng([L8],[C('G','repartie',10),C('Q','repartie',5),C('Q','repartie',4,{cat:'E'})]); ok(near(r.comb.q1,121.5)&&near(r.comb.q2,111.375)&&near(r.serv.qp.Mmax,66.15),L+'deux catégories d\'exploitation : 121,5 / 111,375 / 66,15 : '+JSON.stringify([r.comb,r.serv.qp.Mmax]));
  /* deux Q de même catégorie : une seule action (groupes de pianotage), comme avant : pas de ψ0 entre elles */
  r=await eng([4,5],[C('G','repartie',8),C('Q','repartie',6,{repere:1,groupe:1}),C('Q','repartie',6,{repere:2,groupe:2})]); ok(!r.hasX&&r.acts.length===1,L+'groupes de pianotage d\'une même catégorie : une seule action variable');

  /* ---------- 2. ELU avec G favorable : console ---------- */
  /* travée 6 m + console 2 m (appui 0, appui 1, extrémité libre), G = 10 partout, sans variable.
     Sans alternance : M(x) = 1,35·(…) ; avec : 1,35 sur la travée et 1,00 sur la console. M_B (appui B) = G·c²/2 = 20 (console, G à 1,00) → 13,5 (3x − x²/2) − 20·x/6 ; maxi en x = 3 − 20/(6·13,5) = 2,7531 → 51,15 kN·m */
  const apC=[{raideur_kN_m:null,blocage_rotation:false},{raideur_kN_m:null,blocage_rotation:false},{raideur_kN_m:0,blocage_rotation:false}];
  const xs=3-20/(6*13.5), Mfav=13.5*(3*xs-xs*xs/2)-20*xs/6, xs2=3-27/(6*13.5), Mnon=13.5*(3*xs2-xs2*xs2/2)-27*xs2/6;
  let rc=await eng([6,2],[C('G','repartie',10)],{},apC);
  ok(rc.gAlt,L+'console : l\'alternance des permanentes est active (automatique)');
  ok(near(rc.maxELU,Mfav,0.25),L+'console : M maxi en travée = '+Mfav.toFixed(2)+' (G console à 1,00) : '+rc.maxELU.toFixed(2));
  rc=await eng([6,2],[C('G','repartie',10)],{gFav:'non'},apC);
  ok(!rc.gAlt&&near(rc.maxELU,Mnon,0.25),L+'console, alternance coupée (« non ») : 1,35 partout, M = '+Mnon.toFixed(2)+' : '+rc.maxELU.toFixed(2));
  ok(Mfav>Mnon+1,L+'G favorable à 1,00 sur la console : moment de travée plus grand, car la console dégage moins la travée ('+Mfav.toFixed(1)+' > '+Mnon.toFixed(1)+')');
  /* moment sur l'appui B (console) : G défavorable partout → 1,35 × 20 = 27 (inchangé) */
  rc=await eng([6,2],[C('G','repartie',10)],{},apC);
  const mB=await p.evaluate(()=>{ const d=window.DIM_DATA.dimPC({quoi:'X'}); d.travees=[{portee_m:6},{portee_m:2}]; d.appuis=[{raideur_kN_m:null,blocage_rotation:false},{raideur_kN_m:null,blocage_rotation:false},{raideur_kN_m:0,blocage_rotation:false}]; d.poidsPropre=false; d.charges=[{type:'G',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:10}]; const r=window.pcComputeTest(d); const o=r.M[1][0]; return {mn:window.pcEnvTest(o,1.35,1.5)[0],up:r._uplift.map(u=>u.Rmin_ELU)}; });
  ok(near(mB.mn,-27,0.2),L+'moment sur appui B : 1,35 × 20 = −27 kN·m (G défavorable) : '+mB.mn);
  /* sans console : 1,35 G partout comme avant, même avec « auto » */
  rc=await eng([6,6],[C('G','repartie',10),C('Q','repartie',5)]); ok(!rc.gAlt,L+'sans console : pas d\'alternance (1,35 G partout, comme avant)');
  /* réaction minimale à l'ELU (soulèvement) : poutre 6 m + console 6 m, G 10 → réaction en A = 1,0 × G(…) − …, négative = soulèvement */
  const up=await p.evaluate(()=>{ const d=window.DIM_DATA.dimPC({quoi:'X'}); d.travees=[{portee_m:4},{portee_m:6}]; d.appuis=[{raideur_kN_m:null,blocage_rotation:false},{raideur_kN_m:null,blocage_rotation:false},{raideur_kN_m:0,blocage_rotation:false}]; d.poidsPropre=false; d.charges=[{type:'G',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:10}]; const r=window.pcComputeTest(d); return r._uplift; });
  /* G = 10 : console 6 m → M_B = 180 ; R_A = 10·4/2 − 180/4 = 20 − 45 = −25 kN (soulèvement) ; ELU : travée à 1,00 (comprimant), console à 1,35 (soulève) → 1,00 × 20 − 1,35 × 45 = −40,75 */
  ok(up&&near(up[0].Rmin_ELU,-40.75,0.2)&&up[0].soulevement,L+'soulèvement de l\'appui A : R min ELU = 20 − 1,35 × 45 = −40,75 kN : '+(up&&up[0].Rmin_ELU));

  /* ---------- 3. compatibilité : G + Q de catégorie A, 1, 2 et 3 travées ---------- */
  for(const k of ['S1','S2','S3']){ const e=await eng(FP[k].spans,FP[k].ch,{poidsPropre:true}); ok(sha(e.sig)===FP[k].sig,L+k+' ('+FP[k].spans.length+' travée'+(FP[k].spans.length>1?'s':'')+') : résultats ELU et ELS identiques à avant (empreinte '+sha(e.sig).slice(0,12)+' attendue '+FP[k].sig.slice(0,12)+')'); }

  if(main){
   /* ---------- 4. écran : calcul, résultats (trois ELS), note de calcul ---------- */
   const calcul=async()=>{ await p.evaluate(()=>{ const bt=document.querySelector('#modalBody [data-pc-act="validerForm"]'); if(bt){ bt.scrollIntoView({block:'center'}); bt.click(); } }); await p.waitForTimeout(1200);
    await p.evaluate(()=>{ const e=[...document.querySelectorAll('.pcFeuOv *')].filter(x=>/^J.accepte/.test((x.firstChild&&x.firstChild.textContent||'').trim())||/^J.accepte$/.test(x.textContent.trim())).pop(); const bt=e&&(e.closest('button,[role=button],[data-act],label')||e); if(bt) bt.click(); });
    await p.waitForTimeout(3500); const okc=await p.evaluate(()=>!!state.tasks[0].dimPC.resultats); await p.evaluate(()=>{ const id=state.tasks[0].id; window._dimView=window._dimView||{}; window._dimView[id]={view:'wizard',step:6}; try{ closeModal(); }catch(_){ } });
   { const lg=p.locator('#pjDb tr[data-id="B1"] td[data-ted="tache"] .pjd-nm'); const ev=t=>lg.evaluate((e,t)=>{ e.scrollIntoView({block:'center'}); e.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,view:window})); },t); await ev('click'); await p.waitForTimeout(500); await ev('dblclick'); await p.waitForTimeout(1200); }
   if(process.env.DBG) console.log('DBG',await p.evaluate(()=>JSON.stringify({steps:[...document.querySelectorAll('[data-pc-step]')].map(b=>b.dataset.pcStep+(b.disabled?'d':'')),ttl:[...document.querySelectorAll('#modalBody [data-dimfold]')].map(h=>h.dataset.dimfold+(h.querySelector('.dimArw')?h.querySelector('.dimArw').getAttribute('aria-pressed'):'')),mb:document.querySelector('#modalBody').textContent.slice(0,200)}))); return okc; };
   await prep([L8],[C('G','repartie',10),C('Q','repartie',5),C('W','repartie',4),C('S','repartie',3)]); ok(await calcul(),L+'calcul avec exploitation, vent et neige');
   const showRes=v=>p.evaluate(v=>{ const t=state.tasks[0], x=t.dimPC; x.vueCombo=v; let box=document.getElementById('pcResTest'); if(!box){ box=document.createElement('div'); box.id='pcResTest'; document.querySelector('#modalBody').appendChild(box); } box.innerHTML=window.pcResultatsTest(x.resultats,x,t); box.scrollIntoView({block:'center'});
     return {txt:box.textContent.replace(/\s+/g,' '),btns:[...box.querySelectorAll('.pcCombo button')].map(b=>({t:b.textContent.trim(),h:b.getBoundingClientRect().height,on:b.classList.contains('on'),v:b.dataset.pcVue})),fiche:!!box.querySelector('details.pcCombF'),open:[...box.querySelectorAll('details.pcFiche')].some(d=>d.open)}; },v);
   const res=await showRes('ELS');
   ok(res.btns.length===4&&res.btns.map(b=>b.t).join('|')==='ELS caractéristique|ELS fréquente|ELS quasi permanente|ELU fondamentale',L+'résultats : quatre combinaisons au choix : '+res.btns.map(b=>b.t).join('|'));
   ok(res.btns.every(b=>b.h>=43.5),L+'boutons des combinaisons ≥ 44 px : '+res.btns.map(b=>b.h).join(','));
   ok(res.fiche&&!res.open,L+'résultats : liste des combinaisons repliée');
   ok(/Valeurs des trois combinaisons ELS/.test(res.txt)&&/aucune vérification ne s.y rattache/.test(res.txt),L+'résultats : les trois ELS affichés, fréquente « affichée seulement » : '+(res.txt.match(/Valeurs des trois.{0,200}/)||[''])[0]);
   for(const v of ['FREQ','QP','ELU','ELS']){ const r=await showRes(v); ok(r.btns.filter(b=>b.on).map(b=>b.v).join()===v,L+'bascule vers '+v+' : bouton actif '+r.btns.filter(b=>b.on).map(b=>b.v).join()); }
   await p.evaluate(()=>{ const b=document.getElementById('pcResTest'); if(b) b.remove(); });
   await noSx('résultats');
   const note=await p.evaluate(()=>{ const t=state.tasks[0]; const Ls=(window.pjDocsList&&window.pjDocsList())||[]; const d=Ls.find(x=>x.ouvrageTaskId===t.id&&x.docType==='Note de calcul'); return d?d.contenuHtml:''; });
   const nt=await p.evaluate(h=>{ const d=document.createElement('div'); d.innerHTML=h||''; return d.textContent.replace(/\s+/g,' '); },note);
   ok(note.length>0,L+'note de calcul créée');
   if(note.length>0){
    ok(/Combinaisons d.actions \(EN 1990\)/.test(nt)&&/à confirmer par l.ingénieur/.test(nt),L+'note : tableau des combinaisons, à confirmer par l\'ingénieur');
    ok(/Exploitation \(Q\) 2A · Habitation, résidentiel0,700,500,30/.test(nt),L+'note : ψ de la charge Q avec sa catégorie A');
    ok(/Vent \(W\) 3Vent0,600,200,00/.test(nt)&&/Neige \(S\) 4Neige \(altitude ≤ 1000 m\)0,500,200,00/.test(nt),L+'note : ψ du vent et de la neige');
    ok(/ELS fréquente/.test(nt)&&/ELS quasi permanente/.test(nt)&&/ELS caractéristique/.test(nt)&&/ELU fondamentale, neige dominante/.test(nt),L+'note : combinaisons ELS et ELU listées');
    ok(/Quasi permanente51,[78]0,0/.test(nt)&&/Fréquente56,[23]0,0/.test(nt)&&/Caractéristique85,50,0/.test(nt),L+'note : valeurs des trois ELS (85,5 · 56,25 · 51,75)');
    ok(/Permanentes favorables|Alternance des permanentes inactive/.test(nt),L+'note : traitement des permanentes favorables expliqué');
    ok(/F, G, H \(maquette\)/.test(nt)&&/à fournir \/ confirmer par l.ingénieur/.test(nt),L+'note : catégories hors table signalées');
    ok(!/👁/.test(note),L+'note : aucune icône œil');
   }
  }
  ok(errs.length===0,L+'aucune erreur de script : '+errs.slice(0,3).join(' | '));
  await ctx.close();
 }
 } finally { await b.close(); srv.kill(); }
 console.log((bad?'ECHEC ':'OK ')+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
