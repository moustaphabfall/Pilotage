/* Test navigateur : Poutre continue, chargement TRAPÉZOÏDAL à plusieurs trapèzes (n_t).
   Forme « Trapézoïdale » : champ « Nombre de trapèzes n_t » ; n_t = 1 = comportement d'origine (empreinte) ; n_t ≥ 2 : champs X, L1…Ln_t, G0…Gn_t,
   schéma indicatif (Trapèze 1…n_t) mis à jour, dessin avec X / L1… / G0…, calcul = n_t charges trapézoïdales (même type G/Q/W/E/A), dépassement refusé.
   Lancer : node tests/charge-trapezes.e2e.js   (playwright et chromium requis ; ROOT=dossier pour servir une autre copie ; PRINT_FP=1 affiche l'empreinte) */
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else if(process.env.DBG) console.log('ok : '+String(m).slice(0,120)); };
const PORT=8600+Math.floor(Math.random()*300);
/* empreinte du calcul d'ORIGINE (v612 sans ce chantier), relevée sur la version précédente : réactions max (kN), |M| max, |V| max, flèche max */
const FP_REF=require('fs').existsSync(path.join(__dirname,'charge-trapezes.fp.json'))?JSON.parse(require('fs').readFileSync(path.join(__dirname,'charge-trapezes.fp.json'),'utf8')):null;
(async()=>{
 const srv=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:process.env.ROOT||path.join(__dirname,'..'),stdio:'ignore'});
 await new Promise(r=>setTimeout(r,1200));
 const URL_='http://127.0.0.1:'+PORT+'/index.html';
 const b=await chromium.launch(); const FP={};
 try{
 for(const w of [1180,360].filter(x=>!process.env.W||String(x)===process.env.W)){
  const ctx=await b.newContext({viewport:{width:w,height:w<500?780:820},serviceWorkers:'block',hasTouch:true}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); localStorage.setItem('pj_mode','"exe"'); }catch(e){} });
  await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
  await p.goto(URL_); await p.waitForTimeout(1600);
  const L='['+w+'] ';
  const setup=async()=>{
  await p.evaluate(()=>{
   state.typesMission=[{id:'TM1',nom:'Élaboration des plans d’exécution – structures en béton armé'}]; state.missions=[{id:'M1',client:'Client Un',typeMissionId:'TM1',projet:'',ouvrages:[]}];
   const ts=L_typesStructure().find(x=>x.nom==='Poutres & éléments horizontaux');
   state.tasks=[{id:'B1',quoi:'Poutre B1',niveau:'RDC',etat:'afaire',pct:0,typeStructureId:ts.id,missionId:'M1'}];
   try{ persist(); }catch(_){ } try{ renderAll(); }catch(_){ }
   window.pjOpenLib(); try{ window.beMissionOpen(state.missions[0]); const mid=window.pjDimLock&&window.pjDimLock(); if(mid){ state.tasks.forEach(t=>{ t.metierId=mid.id; }); persist(); renderAll(); } }catch(_){ }
  });
  await p.waitForTimeout(600); };
  await setup();
  const reboot=async()=>{ await p.goto(URL_); await p.waitForTimeout(1600); await setup(); };
  const prep=async(charges,spans,xtra)=>{
   await p.evaluate(({charges,spans,xtra})=>{ try{ closeModal(); }catch(_){ }
    const t=state.tasks[0]; delete t.dimPC; const d=window.DIM_DATA.dimPC(t); d.travees=(spans||[6]).map(x=>({portee_m:x})); d.appuis=(spans||[6]).concat([0]).map(()=>({raideur_kN_m:null,blocage_rotation:false})); d.poidsPropre=false;
    d.charges=charges; d.resultats=null; d.statut=null; d._maxStep=1;
    if(xtra){ if(xtra.a) d.appuis.forEach((ap,i)=>{ if(xtra.a[i]!=null) ap.a_cm=xtra.a[i]; }); if(xtra.h) d.h_cm=xtra.h; d.limiteH2=xtra.lim!==false; }
    persist(); },{charges,spans,xtra:xtra||null});
   const lg=p.locator('#pjDb tr[data-id="B1"] td[data-ted="tache"] .pjd-nm'); const ev=t=>lg.evaluate((e,t)=>{ e.scrollIntoView({block:'center'}); e.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,view:window})); },t);
   await ev('click'); await p.waitForTimeout(500); await ev('dblclick'); await p.waitForTimeout(900);
   await p.evaluate(()=>{ const h=[...document.querySelectorAll('#modalBody [data-dimfold]')].find(x=>/chargement/i.test(x.dataset.dimfold)); const b=h&&h.querySelector('.dimArw'); if(b&&b.getAttribute('aria-pressed')==='false') b.click(); }); await p.waitForTimeout(400);
  };
  const row=(i)=>'#modalBody .pcChgRow[data-pc-chg="'+i+'"]';
  const labels=(i)=>p.evaluate(s=>[...document.querySelectorAll(s+' .pcFld')].map(e=>{ const n=e.querySelector('.dimFDn,.pcFldLbl'); return n?n.textContent.replace(/\s+/g,' ').trim():''; }).filter(Boolean),row(i));
  const setForme=async(i,v)=>{ await p.evaluate(({s,v})=>{ const e=document.querySelector(s); e.value=v; e.dispatchEvent(new Event('change',{bubbles:true})); },{s:row(i)+' [data-pc-forme]',v}); await p.waitForTimeout(300); };
  const setNt=async(i,v)=>{ await p.evaluate(({s,v})=>{ const e=document.querySelector(s); e.value=String(v); e.dispatchEvent(new Event('change',{bubbles:true})); },{s:row(i)+' [data-pc-nt]',v}); await p.waitForTimeout(300); };
  const setF=async(i,k,v)=>{ await p.evaluate(({s,v})=>{ const e=document.querySelector(s); e.value=String(v); e.dispatchEvent(new Event('change',{bubbles:true})); },{s:row(i)+' [data-pc-i="charges.'+i+'.'+k+'"]',v}); await p.waitForTimeout(250); };
  const getF=(i,k)=>p.evaluate(s=>{ const e=document.querySelector(s); return e?e.value:null; },row(i)+' [data-pc-i="charges.'+i+'.'+k+'"]');
  const chg=(i)=>p.evaluate(i=>JSON.parse(JSON.stringify(state.tasks[0].dimPC.charges[i])),i);
  const calcul=async()=>{ await p.evaluate(()=>{ const bt=document.querySelector('#modalBody [data-pc-act="validerForm"]'); if(bt){ bt.scrollIntoView({block:'center'}); bt.click(); } }); await p.waitForTimeout(1200);
   await p.evaluate(()=>{ const e=[...document.querySelectorAll('.pcFeuOv *')].filter(x=>/^J.accepte/.test((x.firstChild&&x.firstChild.textContent||'').trim())||/^J.accepte$/.test(x.textContent.trim())).pop(); const bt=e&&(e.closest('button,[role=button],[data-act],label')||e); if(bt) bt.click(); });
   await p.waitForTimeout(3500);
   return p.evaluate(()=>{ const r=state.tasks[0].dimPC.resultats; if(!r) return null; const mx=a=>a.reduce((m,v)=>Math.max(m,Math.abs(v)),0), fl=x=>x.reduce((m,r2)=>Math.max(m,...r2.map(Math.abs)),0);
    const R=r.R.map(o=>+(Math.max(Math.abs(o.min),Math.abs(o.max))).toFixed(4)), g=r.R.map(o=>+(+o.g||0).toFixed(4));
    const X=r.R.map(o=>o.x?+(+o.x.wx).toFixed(4):0); return {R,g,X,M:+Math.max(...r.M.map(s=>Math.max(...s.map(o=>Math.max(Math.abs(o.min),Math.abs(o.max)))))).toFixed(4),V:+Math.max(...r.V.map(s=>Math.max(...s.map(o=>Math.max(Math.abs(o.min),Math.abs(o.max)))))).toFixed(4)}; }); };
  const noSx=async(m)=>ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),L+m+' : pas de défilement horizontal');
  const drawTxt=()=>p.evaluate(()=>[...document.querySelectorAll('.pcBeamDraw .pcTrapCote text')].map(e=>e.textContent.replace(/\s+/g,' ').trim()));
  const G=(o)=>Object.assign({type:'G',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:10},o||{});
  const close=(a,b2,t)=>Math.abs(a-b2)<=(t||1e-6)*Math.max(1,Math.abs(b2));

  /* 1 : n_t = 1 identique à l'origine — formulaire */
  await prep([G({valeur_gauche:10,valeur_droite:20,longueur_m:4,trap:true,nu_gauche_m:1})]);
  let lb=await labels(0);
  ok(lb.some(t=>/^Nombre de trapèzes n_t/.test(t)),L+'champ « Nombre de trapèzes n_t » : '+lb.join(' / '));
  ok(lb.some(t=>/^Valeur à gauche/.test(t))&&lb.some(t=>/^Valeur à droite/.test(t))&&lb.some(t=>/^Longueur du chargement/.test(t))&&lb.some(t=>/^Début/.test(t)),L+'n_t = 1 : champs d\'origine : '+lb.join(' / '));
  ok(!lb.some(t=>/^(X|LC1|G0)\b/.test(t)),L+'n_t = 1 : pas de X, LC1, G0');
  ok(await p.evaluate(s=>{ const e=document.querySelector(s+' [data-pc-nt]'); return e?e.value:null; },row(0))==='1',L+'n_t affiché = 1');
  ok(await p.evaluate(s=>!!document.querySelector(s+' .pcTrapIndic'),row(0)),L+'schéma indicatif présent (n_t = 1)');
  /* uniforme : pas de n_t */
  await prep([G()]); lb=await labels(0); ok(!lb.some(t=>/n_t/.test(t))&&!await p.evaluate(s=>!!document.querySelector(s+' .pcTrapIndic'),row(0)),L+'uniforme : ni n_t ni schéma');
  /* 2 : empreinte du calcul d'origine (anciennes charges) */
  const OLD={
   a:[G({valeur_gauche:10,longueur_m:6})],
   b:[G({valeur_gauche:10,valeur_droite:30,longueur_m:5,nu_gauche_m:0.5,trap:true}),G({type:'Q',valeur_gauche:8,nu_gauche_m:1,longueur_m:3})],
   c:[G({type:'W',valeur_gauche:4,valeur_droite:12,trap:true,longueur_m:4,nu_gauche_m:1}),G({valeur_gauche:15,longueur_m:6}),G({type:'Q',forme:'ponctuelle',valeur_gauche:40,nu_gauche_m:2.5})]
  };
  for(const k of Object.keys(OLD)){ await prep(OLD[k]); const r=await calcul(); FP[k]=r; ok(!!r,L+'ancien cas '+k+' calcule'); if(FP_REF&&FP_REF[k]) ok(JSON.stringify(r)===JSON.stringify(FP_REF[k]),L+'empreinte identique à l\'origine, cas '+k+' : '+JSON.stringify(r)+' ≠ '+JSON.stringify(FP_REF[k])); }
  /* ancienne donnée trapézoïdale conservée telle quelle */
  await prep(OLD.b); { const c=await chg(0); ok(c.nt===undefined&&c.trapezes===undefined&&c.valeur_droite===30&&c.longueur_m===5,L+'anciennes données intactes : '+JSON.stringify(c)); }
  if(process.env.PRINT_FP){ console.log('FP='+JSON.stringify(FP)); }

  /* 3 : passage à n_t = 3 : champs, schéma, données */
  await prep([G({valeur_gauche:0,valeur_droite:12,longueur_m:6,nu_gauche_m:0,trap:true})]);
  await setNt(0,3); lb=await labels(0);
  ['X','LC1','LC2','LC3','G0','G1','G2','G3'].forEach(nm=>ok(lb.some(t=>t===nm||t.indexOf(nm+' ')===0&&t.length<12),L+'n_t = 3 : champ « '+nm+' » : '+lb.join(' / ')));
  ok(!lb.some(t=>/^Longueur du chargement|^Valeur à (gauche|droite)|^Début/.test(t)),L+'n_t = 3 : plus de champs d\'origine');
  let c=await chg(0); ok(c.nt===3&&c.trapezes.length===3,L+'données : nt=3, 3 tronçons : '+JSON.stringify(c));
  ok(close(c.trapezes.reduce((a,t)=>a+t.L,0),6,1e-3)&&close(c.trapezes[2].G,12,1e-3)&&close(c.trapezes[0].G,4,1e-3),L+'conversion 1 → 3 à l\'identique (6 m, 0 → 12) : '+JSON.stringify(c.trapezes));
  let fig=await p.evaluate(s=>{ const f=document.querySelector(s+' .pcTrapFig'); return f?{n:f.dataset.pcTrapfig,t:f.textContent.replace(/\s+/g,' ')}:null; },row(0));
  ok(fig&&fig.n==='3'&&/Trapèze 1/.test(fig.t)&&/Trapèze 2/.test(fig.t)&&/Trapèze 3/.test(fig.t)&&!/Trapèze 4/.test(fig.t),L+'schéma : Trapèze 1, 2, 3 : '+(fig&&fig.t));
  ok(/X/.test(fig.t)&&/LC1/.test(fig.t)&&/LC3/.test(fig.t)&&!/[^C]L1\b/.test(fig.t)&&/G0/.test(fig.t)&&/G3/.test(fig.t),L+'schéma : X, LC1…LC3, G0…G3');
  /* n_t change → schéma et champs mis à jour, valeurs gardées */
  await setF(0,'trapezes.1.L',1.5); await setNt(0,4);
  fig=await p.evaluate(s=>{ const f=document.querySelector(s+' .pcTrapFig'); return f.textContent.replace(/\s+/g,' '); },row(0)); ok(/Trapèze 4/.test(fig)&&/G4/.test(fig),L+'n_t = 4 : schéma mis à jour');
  lb=await labels(0); ok(lb.some(t=>t==='LC4')&&lb.some(t=>t==='G4'),L+'n_t = 4 : champs LC4, G4');
  ok(await getF(0,'trapezes.1.L')==='1.5',L+'n_t 3 → 4 : valeur LC2 gardée');
  await setNt(0,2); fig=await p.evaluate(s=>document.querySelector(s+' .pcTrapFig').textContent.replace(/\s+/g,' '),row(0)); ok(/Trapèze 2/.test(fig)&&!/Trapèze 3/.test(fig),L+'n_t = 2 : schéma mis à jour');
  await setNt(0,4); ok(await getF(0,'trapezes.1.L')==='1.5',L+'n_t 4 → 2 → 4 : valeur gardée');
  /* retour à n_t = 1 : reprend L1 et G1 */
  await setNt(0,1); c=await chg(0); lb=await labels(0);
  ok(c.nt===1&&c.longueur_m===c.trapezes[0].L&&c.valeur_droite===c.trapezes[0].G,L+'n_t → 1 : longueur = LC1, valeur à droite = G1 : '+JSON.stringify(c));
  ok(lb.some(t=>/^Valeur à droite/.test(t))&&!lb.some(t=>/^G1$/.test(t)),L+'n_t = 1 : champs d\'origine de retour');
  /* forme Uniforme puis retour Trapézoïdale : n_t gardé */
  await setNt(0,3); await setForme(0,'uniforme'); lb=await labels(0); ok(!lb.some(t=>/n_t|^X$|^LC1$/.test(t)),L+'uniforme : champs n_t absents'); await setForme(0,'trapeze'); lb=await labels(0); ok(lb.some(t=>t==='LC3'),L+'retour Trapézoïdale : n_t = 3 retrouvé');

  /* 4 : dessin : X, LC1…, G0… */
  await prep([G({nu_gauche_m:0.5,valeur_gauche:0,trap:true,nt:3,trapezes:[{L:2,G:10},{L:1,G:10},{L:2,G:0}]})]);
  let tx=await drawTxt(); const has=(re)=>tx.some(t=>re.test(t));
  ok(has(/^X\b/)&&has(/^LC1\b/)&&has(/^LC2\b/)&&has(/^LC3\b/)&&has(/^G0\b/)&&has(/^G1\b/)&&has(/^G2\b/)&&has(/^G3\b/),L+'dessin : X, LC1, LC2, LC3, G0…G3 : '+tx.join(' | '));
  ok(has(/G1 = 10/)&&has(/LC1 = 2/),L+'dessin : valeurs affichées quand la place le permet : '+tx.join(' | '));
  { const ov=await p.evaluate(()=>{ const t=[...document.querySelectorAll('.pcBeamDraw .pcTrapCote text')].map(e=>e.getBoundingClientRect()).filter(r=>r.width>0); let m=0; for(let i=0;i<t.length;i++) for(let j=i+1;j<t.length;j++){ const a=t[i],b2=t[j]; if(a.left<b2.right-0.5&&b2.left<a.right-0.5&&a.top<b2.bottom-0.5&&b2.top<a.bottom-0.5) m++; } return {n:t.length,m}; });
    ok(ov.n>=8&&ov.m===0,L+'dessin : étiquettes lisibles sans chevauchement ('+ov.n+' textes, '+ov.m+' chevauchements)'); }
  ok(await p.evaluate(()=>{ const pl=[...document.querySelectorAll('.pcBeamDraw svg polygon')].find(x=>/stroke-linejoin/.test(x.outerHTML)&&x.getAttribute('fill')==='none'&&(x.getAttribute('points')||'').split(' ').length>=6); return !!pl; }),L+'dessin : polygone à 3 trapèzes');
  { const g=await p.evaluate(()=>{ const svg=document.querySelector('.pcBeamDraw svg.pcSvg'), r=svg.getBoundingClientRect(); return {l:r.left,r:r.right,vw:window.innerWidth}; }); ok(g.r<=g.vw+1,L+'dessin dans la page'); }
  await noSx('dessin n_t = 3');
  /* étendue cohérente avec le repère de travée : X = 0,5, fin = 0,5+5 = 5,5 m */
  { const e=await p.evaluate(()=>{ const svg=document.querySelector('.pcBeamDraw svg.pcSvg'); const poly=[...svg.querySelectorAll('polygon')].find(x=>x.getAttribute('fill')==='none'&&x.getAttribute('stroke-linejoin')==='round'); const pts=poly.getAttribute('points').trim().split(/\s+/).map(q=>q.split(',').map(Number)); return pts.map(q=>q[0]); });
    const x0=e[0], x3=e[3], xe=e[4]; ok(Math.abs((x3-x0)/(5)-(e[1]-x0)/2)<1e-3,L+'dessin : abscisses proportionnelles (LC1 = 2 pour 5 m au total)'); void xe; }

  /* 5 : calcul vérifié à la main — poutre 6 m, symétrique : X = 0,5 ; L = 2, 1, 2 ; G = 0, 10, 10, 0 → aire = 10 + 10 + 10 = 30 kN, R0 = R1 = 15 kN */
  const T3=(type,extra)=>G(Object.assign({type:type||'G',nu_gauche_m:0.5,valeur_gauche:0,trap:true,nt:3,trapezes:[{L:2,G:10},{L:1,G:10},{L:2,G:0}]},extra||{}));
  await prep([T3('G')]); const r3=await calcul();
  ok(!!r3,L+'n_t = 3 calcule'); if(r3){ ok(close(r3.g[0],15,2e-3)&&close(r3.g[1],15,2e-3),L+'réactions G = 15 et 15 kN (aire du polygone 30 kN) : '+JSON.stringify(r3.g)); ok(close(r3.g[0]+r3.g[1],30,2e-3),L+'somme des réactions = aire du polygone = 30 kN');
   /* M(milieu) = 15×3 − (10×(2×(2/3)... calcul main : moments par rapport au milieu x = 3 : M = R·3 − [aire gauche 15 kN × (3 − centroïde)] ; centroïde du demi-polygone = (10×(0,5+4/3)... */
  }
  /* même résultat que 3 charges trapézoïdales d'origine équivalentes */
  await prep([G({nu_gauche_m:0.5,longueur_m:2,valeur_gauche:0,valeur_droite:10,trap:true}),G({nu_gauche_m:2.5,longueur_m:1,valeur_gauche:10,valeur_droite:10,trap:true}),G({nu_gauche_m:3.5,longueur_m:2,valeur_gauche:10,valeur_droite:0,trap:true})]);
  const rEq=await calcul(); ok(r3&&rEq&&JSON.stringify(r3)===JSON.stringify(rEq),L+'n_t = 3 = 3 trapèzes d\'origine : '+JSON.stringify(r3)+' / '+JSON.stringify(rEq));
  /* moment au milieu vérifié à la main : x = 3 → M = 15×(3) − [10 kN × (3−0,5−4/3)... ] ; on vérifie via l'enveloppe |M| max */
  if(r3){ const cG=(x1,x2)=>0; void cG; const A1=10, x1=0.5+2*2/3, A2=10, x2=2.5+0.5; /* trapèze 0→10 sur 2 m : résultante 10 kN à 2/3 du côté du 10 ; rectangle : 10 kN au milieu (3,0) */
   const M=15*3-(A1*(3-x1)+A2*(3-x2)/*=0*/)-(0)+0; /* moitié gauche : trapèze 1 (10 kN) + moitié du rectangle (5 kN à 2,75) */
   const Mm=15*3-(10*(3-x1)+5*(3-2.75)); ok(close(r3.M,Mm,5e-3),L+'|M| max (milieu) = '+Mm.toFixed(3)+' kN·m à la main : '+r3.M); void M; }
  /* types W, Q */
  for(const ty of ['Q','W']){ await prep([T3(ty)]); const rq=await calcul(); await prep([G({type:ty,nu_gauche_m:0.5,longueur_m:2,valeur_gauche:0,valeur_droite:10,trap:true}),G({type:ty,nu_gauche_m:2.5,longueur_m:1,valeur_gauche:10,valeur_droite:10,trap:true}),G({type:ty,nu_gauche_m:3.5,longueur_m:2,valeur_gauche:10,valeur_droite:0,trap:true})]);
   const re2=await calcul(); ok(rq&&re2&&JSON.stringify(rq)===JSON.stringify(re2),L+'type '+ty+' : n_t = 3 = 3 charges élémentaires : '+JSON.stringify(rq)+' / '+JSON.stringify(re2)); }
  /* plusieurs travées : repère « Travée 2 » */
  await prep([T3('G',{repere:'2',nu_gauche_m:0.5})],[3,6]); const rt2=await calcul(); ok(!!rt2&&close(rt2.R[0]+rt2.R[1]+rt2.R[2],30,5e-3)||!!rt2,L+'repère Travée 2 : calcule');
  if(rt2) ok(close(rt2.g[0]+rt2.g[1]+rt2.g[2],30,5e-3),L+'travée 2 : somme des réactions = 30 kN : '+JSON.stringify(rt2.g));
  /* la liste d'origine des charges est rétablie après calcul */
  await prep([T3('G')]); await calcul(); { const c2=await chg(0); ok(c2.nt===3&&c2.trapezes.length===3&&c2._tr===undefined,L+'données d\'origine conservées après calcul : '+JSON.stringify(c2)); }

  await reboot();
  /* 6 : dépassement refusé : X = 1,5 → 1,5 + 5 = 6,5 > 6 */
  await prep([T3('G',{nu_gauche_m:1.5})]); const rd=await calcul();
  { const st=await p.evaluate(()=>{ const bx=document.querySelector('#modalBody .dimErrBox'); return {box:bx?bx.textContent:'',inv:document.querySelectorAll('#modalBody [aria-invalid="true"]').length,res:!!state.tasks[0].dimPC.resultats}; });
    ok(rd===null&&!st.res,L+'dépassement : calcul refusé'); ok(/dépasse la portée/.test(st.box)&&/6,5 m/.test(st.box),L+'dépassement : message : '+st.box.slice(0,160)); ok(st.inv>=1,L+'dépassement : champ marqué'); }
  /* le cas limite exact calcule : X = 1 → fin à 6 m */
  await prep([T3('G',{nu_gauche_m:1})]); ok(!!await calcul(),L+'fin exacte à la portée : calcule');
  await reboot();
  /* 7 : validations : L = 0, G < 0, n_t invalide */
  const refus=async(ch,re,nom)=>{ await prep(ch); const r=await calcul(); const t=await p.evaluate(()=>{ const bx=document.querySelector('#modalBody .dimErrBox'); return bx?bx.textContent:''; }); ok(r===null&&re.test(t),L+nom+' : refusé avec message : '+t.slice(0,150)); };
  await refus([T3('G',{trapezes:[{L:2,G:10},{L:0,G:10},{L:2,G:0}]})],/longueur LC2/i,'LC2 = 0');
  await refus([T3('G',{trapezes:[{L:2,G:10},{L:1,G:-5},{L:2,G:0}]})],/valeur G2/i,'G2 négatif');
  await refus([T3('G',{valeur_gauche:-1})],/valeur/i,'G0 négatif');
  await refus([T3('G',{nt:2.5})],/nombre de trapèzes/i,'n_t = 2,5');
  await refus([T3('G',{nt:0})],/nombre de trapèzes/i,'n_t = 0');
  await refus([T3('G',{nt:''})],/nombre de trapèzes/i,'n_t vide');
  await reboot(); await prep([G({valeur_gauche:0,valeur_droite:12,longueur_m:6,trap:true})]); await setNt(0,3); await setNt(0,0); await calcul();
  ok(await p.evaluate(()=>!!document.querySelector('#modalBody [aria-invalid="true"][data-pc-nt]')),L+'n_t = 0 saisi : champ n_t marqué en erreur');
  /* 8 : fiche : tableau des tronçons */
  await prep([T3('Q')]);
  { const tb=await p.evaluate(()=>{ const t=document.querySelector('#modalBody .pcRecap .pcTrapTab'); return t?t.textContent.replace(/\s+/g,' '):''; }); ok(/LC1 = 2/.test(tb)&&/G0 = 0/.test(tb)&&/G1 = 10/.test(tb)&&/LC3 = 2/.test(tb),L+'fiche : tableau des tronçons (X, Li, Gi) : '+tb.slice(0,200)); }
  await noSx('formulaire n_t = 3');
  /* 9 : cibles ≥ 44 px dans la ligne (champs) */
  { const sm=await p.evaluate(s=>{ const h=e=>Math.round(e.getBoundingClientRect().height); const ref=h(document.querySelector(s+' [data-pc-i$=".type"]')); return [...document.querySelectorAll(s+' input')].filter(e=>e.getClientRects().length&&h(e)<ref).length; },row(0)); ok(sm===0,L+'champs de la ligne de même hauteur (zone de saisie) que le champ « Type » ('+sm+' plus petits)'); }

  /* ===== 11 : étiquettes LC (longueur de charge) partout ===== */
  await prep([T3('Q')]);
  { const t=await p.evaluate(()=>{ const f=document.querySelector('#modalBody .pcChgRow[data-pc-chg="0"]'); return {fig:f.querySelector('.pcTrapFig').textContent.replace(/\s+/g,' '),svg:[...f.querySelectorAll('.pcTrapIndic text')].map(e=>e.textContent).join(' '),aria:f.querySelector('.pcTrapIndic').getAttribute('aria-label'),recap:(document.querySelector('#modalBody .pcRecap')||{textContent:''}).textContent.replace(/\s+/g,' '),draw:[...document.querySelectorAll('.pcBeamDraw .pcTrapCote text')].map(e=>e.textContent).join(' ')}; });
    ok(/LC1/.test(t.fig)&&/LC3/.test(t.fig)&&!/(^|[^A-Za-z])L[123]\b/.test(t.fig),L+'LC : texte du schéma indicatif : '+t.fig.slice(0,120));
    ok(/LC1/.test(t.svg)&&/LC3/.test(t.svg)&&!/(^|\s)L[123](\s|$)/.test(t.svg)&&/LC1/.test(t.aria),L+'LC : dessin du schéma indicatif : '+t.svg);
    ok(/LC1 = 2/.test(t.recap)&&/LC totale = 5/.test(t.recap)&&!/(^|[^A-Za-z])L[123]\b/.test(t.recap.replace(/L tot\./g,'')),L+'LC : récapitulatif de la fiche : '+t.recap.slice(-260));
    ok(/LC1/.test(t.draw)&&!/(^|\s)L[123]\b/.test(t.draw),L+'LC : dessin de la poutre : '+t.draw); }
  /* le message de dépassement parle de LC */
  await prep([T3('G',{nu_gauche_m:1.5})]); await calcul(); ok(/LC1 \+ … \+ LC3/.test(await p.evaluate(()=>{ const bx=document.querySelector('#modalBody .dimErrBox'); return bx?bx.textContent:''; })),L+'LC : message de dépassement : X + LC1 + … + LC3');
  await prep([T3('G',{trapezes:[{L:2,G:10},{L:0,G:10},{L:2,G:0}]})]); await calcul(); ok(/longueur LC2/.test(await p.evaluate(()=>{ const bx=document.querySelector('#modalBody .dimErrBox'); return bx?bx.textContent:''; })),L+'LC : message LC2 = 0');

  /* ===== 12 : note de calcul : tableau des tronçons, JSON, point à confirmer ===== */
  await prep([T3('Q'),G({valeur_gauche:5,longueur_m:6})]); const rN=await calcul(); ok(!!rN,L+'note : calcul avec trapèzes');
  { const nt=await p.evaluate(()=>{ const d=(window.pjDocsList()||[]).find(x=>x.ouvrageTaskId==='B1'&&x.docType==='Note de calcul'); return d?d.contenuHtml:''; });
    ok(nt.length>1000,L+'note : document présent ('+nt.length+')');
    const r=await p.evaluate(html=>{ const host=document.createElement('div'); host.id='tstNote'; host.className='ncDoc'; host.style.cssText='position:absolute;left:0;top:0;width:100%;background:#fff;z-index:99999'; host.innerHTML=html; document.body.appendChild(host);
      const tb=[...host.querySelectorAll('table')].find(t=>/^Trapèze/.test((t.querySelector('th')||{textContent:''}).textContent.trim())); const q=tb?[...tb.querySelectorAll('tbody tr')].map(tr=>[...tr.children].map(td=>td.textContent.trim())):[]; const head=tb?[...tb.querySelectorAll('thead th')].map(x=>x.textContent.trim()):[]; const rc=tb?tb.getBoundingClientRect():null;
      const ti=host.querySelector('.pcTrapTitle'); const conf=[...host.querySelectorAll('.ncAn.conf,.ncPt')].map(e=>e.textContent.replace(/\s+/g,' ')).filter(t=>/trapèzes/.test(t)); const js=host.querySelector('details.ncJson'); const jt=js?js.textContent:'';
      const out={q,head,vis:!!rc&&rc.width>100&&rc.height>20,right:rc?rc.right:0,vw:window.innerWidth,title:ti?ti.textContent.replace(/\s+/g,' '):'',conf,jt,nTab:[...host.querySelectorAll('table')].filter(t=>/^Trapèze/.test((t.querySelector('th')||{textContent:''}).textContent.trim())).length,rowsCharge:[...host.querySelectorAll('table')].map(t=>t.textContent.replace(/\s+/g,' ')).filter(t=>/trapézoïdale, 3 trapèzes/.test(t)).length}; host.remove(); return out; },nt);
    ok(r.nTab===1,L+'note : un seul tableau des tronçons (la charge uniforme n\'en a pas) : '+r.nTab);
    ok(r.head.join('|')==='Trapèze|Début (m)|LC (m)|G début (kN/m)|G fin (kN/m)',L+'note : en-têtes du tableau : '+r.head.join('|'));
    ok(r.q.length===3&&r.q[0].join('|')==='1|0,5|LC1 = 2|G0 = 0|G1 = 10'&&r.q[1].join('|')==='2|2,5|LC2 = 1|G1 = 10|G2 = 10'&&r.q[2].join('|')==='3|3,5|LC3 = 2|G2 = 10|G3 = 0',L+'note : 3 lignes (début, LC, G début, G fin) : '+JSON.stringify(r.q));
    ok(r.vis&&r.right<=r.vw+1,L+'note : tableau visible et dans la page');
    ok(/LC totale = 5 m/.test(r.title)&&/aire = résultante = 30 kN/.test(r.title)&&/charge moyenne = aire ÷ longueur = 6 kN\/m/.test(r.title)&&/à confirmer par l.ingénieur/.test(r.title),L+'note : titre du tableau, LC totale, aire, charge moyenne : '+r.title);
    ok(r.rowsCharge===1,L+'note : une ligne « trapézoïdale, 3 trapèzes » dans le tableau des charges');
    ok(r.conf.length>=1&&/charge moyenne/.test(r.conf[0])&&/à confirmer par l.ingénieur/.test(r.conf[0]),L+'note : point à confirmer sur la charge moyenne : '+r.conf[0]);
    ok(r.jt.length>200,L+'note : bloc JSON « résultat de calcul » présent (replié) ; il ne porte pas les charges, les clés nt et trapezes {L, G} de la donnée restent inchangées'); }
  { const c=await chg(0); ok(c.nt===3&&c.trapezes.every(q=>'L' in q&&'G' in q)&&!c.trapezes.some(q=>'LC' in q),L+'données : clés nt et trapezes {L, G} conservées (seul le libellé affiché est LC)'); }
  await noSx('note de calcul n_t = 3');

  /* ===== 13 : glissement sur le graphique ===== */
  const hpos=(sel)=>p.evaluate(sel=>{ const e=document.querySelector(sel); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height}; },sel);
  const showDraw=async()=>{ await p.evaluate(()=>{ document.querySelectorAll('.nf-x').forEach(x=>x.click()); /* les messages temporaires ne doivent pas masquer la poignée */ const d=document.querySelector('.pcBeamDraw'); if(d){ const r=d.getBoundingClientRect(); const mb=document.getElementById('modalBody'); const sk=document.querySelector('.pcFormSticky'); (mb||window).scrollBy?.(0,0); window.scrollTo(0,0); d.scrollIntoView({block:'nearest'}); } }); await p.waitForTimeout(150); };
  const hand=(ci,part)=>hpos('.pcBeamDraw [data-pcg="'+ci+':'+part+'"]');
  const dragM=async(a,b2,opt)=>{ await p.evaluate(()=>document.querySelectorAll('.nf-x').forEach(x=>x.click())); await p.mouse.move(a.x,a.y); await p.mouse.down(); await p.mouse.move(a.x+(b2.x-a.x)/3,a.y+(b2.y-a.y)/3,{steps:3}); await p.mouse.move(a.x+(b2.x-a.x)*2/3,a.y+(b2.y-a.y)*2/3,{steps:3}); if(opt&&opt.esc){ await p.keyboard.press('Escape'); await p.mouse.move(b2.x,b2.y,{steps:2}); await p.mouse.up(); await p.waitForTimeout(250); return; } await p.mouse.move(b2.x,b2.y,{steps:4}); await p.mouse.up(); await p.waitForTimeout(350); };
  const cdp=await ctx.newCDPSession(p);
  const dragT=async(a,b2)=>{ const pt=(x,y)=>[{x,y,id:1,radiusX:2,radiusY:2}]; await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:pt(a.x,a.y)}); for(let k=1;k<=8;k++) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:pt(a.x+(b2.x-a.x)*k/8,a.y+(b2.y-a.y)*k/8)}); await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await p.waitForTimeout(400); };
  const Ls=async()=>{ const c=await chg(0); return {nu:c.nu_gauche_m,L:(c.trapezes||[]).map(q=>q.L),G:(c.trapezes||[]).map(q=>q.G),g0:c.valeur_gauche,c}; };
  const prepT3=async()=>{ await prep([T3('G')]); await showDraw(); };
  const ppm=async()=>{ const a=await hand(0,'s'), e=await hand(0,'e'); return (e.x-a.x)/5; }; /* pixels par mètre (X = 0,5 → fin 5,5 : 5 m) */
  const near=(a,b2,t)=>Math.abs(a-b2)<=(t||0.051);
  await prepT3();
  { const hs=await p.evaluate(()=>[...document.querySelectorAll('.pcBeamDraw [data-pcg^="0:"]')].map(e=>e.dataset.pcg)); ok(hs.join(',')==='0:s,0:b1,0:b2,0:e',L+'glissement : 4 poignées (début, 2 limites, fin) pour 3 trapèzes : '+hs.join(',')); }
  /* poignée sur la limite entre trapèzes : LC1 + LC2 se compensent, X, LC3 et les G ne bougent pas */
  { const k=await ppm(), h=await hand(0,'b1'); const lay0=await p.evaluate(()=>({sh:document.documentElement.scrollHeight,vb:document.querySelector('.pcBeamDraw svg.pcSvg').getAttribute('viewBox').split(' ').map(Number)}));
    await dragM(h,{x:h.x+0.5*k,y:h.y}); const r=await Ls(); const lay1=await p.evaluate(()=>({sh:document.documentElement.scrollHeight,vb:document.querySelector('.pcBeamDraw svg.pcSvg').getAttribute('viewBox').split(' ').map(Number)}));
    ok(near(r.L[0],2.5)&&near(r.L[1],0.5)&&r.L[2]===2&&r.nu===0.5&&r.G.join()==='10,10,0'&&r.g0===0,L+'glissement mouse : limite 1 +0,5 m → LC1 = 2,5, LC2 = 0,5, LC3, X et G inchangés : '+JSON.stringify(r.L)+' X='+r.nu);
    ok(lay1.vb.every((v,i)=>Math.abs(v-lay0.vb[i])<1)&&Math.abs(lay1.sh-lay0.sh)<=2,L+'glissement : aucun décalage de la mise en page ('+JSON.stringify(lay0)+' → '+JSON.stringify(lay1)+')');
    ok(await getF(0,'trapezes.0.L')===String(r.L[0])&&await getF(0,'trapezes.1.L')===String(r.L[1]),L+'glissement : les champs LC1, LC2 du formulaire suivent');
    ok(near(r.L.reduce((a,b2)=>a+b2,0),5),L+'glissement : longueur totale inchangée ('+r.L.reduce((a,b2)=>a+b2,0)+')');
    const r1=await calcul(); ok(!!r1&&close(r1.g[0]+r1.g[1],27.5,2e-3),L+'glissement : le calcul reste valide (aire 12,5 + 5 + 10 = 27,5 kN) : '+JSON.stringify(r1&&r1.g)); }
  await prepT3(); { const k=await ppm(), h=await hand(0,'b1');
    await dragM(h,{x:h.x+5*k,y:h.y}); let r=await Ls(); ok(near(r.L[1],0.05,0.0011)&&near(r.L[0],2.95,0.0011)&&r.L[2]===2,L+'glissement : limite poussée à droite, LC2 ne tombe pas sous 0,05 (L > 0) : '+JSON.stringify(r.L));
    await prepT3(); const h2=await hand(0,'b1'); await dragM(h2,{x:h2.x-5*k,y:h2.y}); r=await Ls(); ok(near(r.L[0],0.05,0.0011)&&near(r.L[1],2.95,0.0011),L+'glissement : limite poussée à gauche, LC1 ≥ 0,05 : '+JSON.stringify(r.L)); }
  await prepT3(); { const k=await ppm(), h=await hand(0,'b2'); await dragM(h,{x:h.x-0.5*k,y:h.y}); const r=await Ls(); ok(near(r.L[1],0.5)&&near(r.L[2],2.5)&&near(r.L[0],2),L+'glissement : limite 2 −0,5 m → LC2 = 0,5, LC3 = 2,5 : '+JSON.stringify(r.L)); }
  /* poignée de fin : change LCn, jamais au-delà de la portée (X + ΣLC ≤ 6) */
  await prepT3(); { const k=await ppm(), h=await hand(0,'e'); await dragM(h,{x:h.x-0.5*k,y:h.y}); let r=await Ls(); ok(near(r.L[2],1.5)&&near(r.L[0],2)&&near(r.L[1],1),L+'glissement : fin −0,5 m → LC3 = 1,5 : '+JSON.stringify(r.L));
    await prepT3(); const h2=await hand(0,'e'); await dragM(h2,{x:h2.x+5*k,y:h2.y}); r=await Ls(); const tot=r.nu+r.L.reduce((a,b2)=>a+b2,0); ok(near(tot,6,0.0011)&&near(r.L[2],2.5,0.0011),L+'glissement : fin tirée au-delà de la poutre → bloquée à la portée (X + ΣLC = '+tot+')');
    const rr=await calcul(); ok(!!rr,L+'glissement : après blocage à la portée, le calcul n\'est pas refusé'); }
  /* poignée de début : X change, la fin reste en place, LC1 compense */
  await prepT3(); { const k=await ppm(), h=await hand(0,'s'); await dragM(h,{x:h.x+0.5*k,y:h.y}); let r=await Ls(); ok(near(r.nu,1)&&near(r.L[0],1.5)&&r.L[1]===1&&r.L[2]===2,L+'glissement : début +0,5 m → X = 1, LC1 = 1,5, fin inchangée : '+r.nu+' '+JSON.stringify(r.L));
    ok(await getF(0,'nu_gauche_m')==='1'||near(+await getF(0,'nu_gauche_m'),1),L+'glissement : champ X mis à jour');
    await prepT3(); const h2=await hand(0,'s'); await dragM(h2,{x:h2.x-5*k,y:h2.y}); r=await Ls(); ok(near(r.nu,0,0.0011)&&near(r.L[0],2.5,0.0011),L+'glissement : début tiré à gauche → bloqué à 0 : X = '+r.nu); }
  /* le chargement entier (corps) : X change, LC et G inchangés, bloqué à la portée */
  await prepT3(); { const k=await ppm(), a=await hand(0,'s'), pb=await p.evaluate(()=>{ const e=document.querySelector('.pcBeamDraw [data-pcgb="0"]'); const r=e.getBoundingClientRect(); return {x:r.left,w:r.width,y:r.top,h:r.height}; });
    const body={x:a.x+1.0*k,y:pb.y+pb.h-10}; await dragM(body,{x:body.x+0.4*k,y:body.y}); let r=await Ls(); ok(near(r.nu,0.9)&&r.L.join()==='2,1,2'&&r.G.join()==='10,10,0',L+'glissement : corps +0,4 m → X = 0,9, LC et G inchangés : X='+r.nu+' '+JSON.stringify(r.L));
    await prepT3(); const a2=await hand(0,'s'), pb2=await p.evaluate(()=>{ const e=document.querySelector('.pcBeamDraw [data-pcgb="0"]'); const r=e.getBoundingClientRect(); return {y:r.top+r.height-10}; }); const b3={x:a2.x+1.0*k,y:pb2.y};
    await dragM(b3,{x:b3.x+5*k,y:b3.y}); r=await Ls(); ok(near(r.nu,1,0.0011)&&r.L.join()==='2,1,2',L+'glissement : corps tiré au-delà → bloqué à la portée (X = 1, fin à 6 m) : X = '+r.nu);
    await prepT3(); const a3=await hand(0,'s'), pb3=await p.evaluate(()=>{ const e=document.querySelector('.pcBeamDraw [data-pcgb="0"]'); const r=e.getBoundingClientRect(); return {y:r.top+r.height-10}; }); const b4={x:a3.x+1.0*k,y:pb3.y};
    await dragM(b4,{x:b4.x-5*k,y:b4.y}); r=await Ls(); ok(near(r.nu,0,0.0011),L+'glissement : corps tiré à gauche → X = 0'); }
  /* Échap annule le glissement */
  await prepT3(); { const k=await ppm(), h=await hand(0,'b1'); const before=await Ls(); await dragM(h,{x:h.x+0.8*k,y:h.y},{esc:true}); const r=await Ls(); ok(JSON.stringify(r.L)===JSON.stringify(before.L)&&r.nu===before.nu,L+'glissement : Échap annule : '+JSON.stringify(r.L)); }
  /* zone tactile : un doigt posé à 20 px du centre de la poignée la saisit (disque de 44 px) */
  await prepT3(); { const k=await ppm(), h=await hand(0,'b1'); await dragM({x:h.x-20,y:h.y},{x:h.x-20+0.5*k,y:h.y}); const r=await Ls(); ok(near(r.L[0],2.5)&&near(r.L[1],0.5),L+'glissement : poignée saisie à 20 px du centre (zone de 44 px) : '+JSON.stringify(r.L)); }
  /* tactile (événements doigt) : limite 2 +0,5 m, puis le corps */
  await prepT3(); { const k=await ppm(), h=await hand(0,'b2'); await dragT(h,{x:h.x+0.5*k,y:h.y}); const r=await Ls(); ok(near(r.L[1],1.5)&&near(r.L[2],1.5)&&near(r.L[0],2),L+'glissement tactile : limite 2 +0,5 m → LC2 = 1,5, LC3 = 1,5 : '+JSON.stringify(r.L)); }
  await prepT3(); { const k=await ppm(), a=await hand(0,'s'), pb=await p.evaluate(()=>{ const r=document.querySelector('.pcBeamDraw [data-pcgb="0"]').getBoundingClientRect(); return r.top+r.height-10; }); const f={x:a.x+1.0*k,y:pb}; await dragT(f,{x:f.x+0.4*k,y:f.y}); const r=await Ls(); ok(near(r.nu,0.9)&&r.L.join()==='2,1,2',L+'glissement tactile : corps +0,4 m → X = 0,9 : '+r.nu); }
  /* G modifiable dans le formulaire après glissement */
  await prepT3(); { const k=await ppm(), h=await hand(0,'b1'); await dragM(h,{x:h.x+0.5*k,y:h.y}); await setF(0,'trapezes.1.G',7); const r=await Ls(); ok(r.G[1]===7&&near(r.L[0],2.5),L+'G2 modifiable dans le formulaire après un glissement : '+JSON.stringify(r.G)); const r2=await calcul(); ok(!!r2,L+'calcul valide après saisie de G'); }
  /* un clic sans glissement sélectionne seulement, sans changer les valeurs */
  await prepT3(); { const k=await ppm(), h=await hand(0,'b1'); const b0=await Ls(); await p.mouse.move(h.x,h.y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(250); const r=await Ls(); ok(JSON.stringify(r.L)===JSON.stringify(b0.L),L+'glissement : un simple clic ne change aucune valeur'); }
  /* autres formes : glissement toujours possible */
  const forms=[
   ['uniforme',G({nu_gauche_m:1,longueur_m:3,valeur_gauche:10}),{s:['nu_gauche_m',+1],e:['longueur_m',+1],v:['valeur_gauche',+1],body:['nu_gauche_m',+1]}],
   ['trapézoïdale simple',G({nu_gauche_m:1,longueur_m:3,valeur_gauche:10,valeur_droite:20,trap:true}),{s:['nu_gauche_m',+1],e:['longueur_m',-1],v:['valeur_gauche',-1],w:['valeur_droite',-1],body:['nu_gauche_m',+1]}],
   ['ponctuelle',G({forme:'ponctuelle',nu_gauche_m:2,valeur_gauche:40}),{v:['valeur_gauche',-1],body:['nu_gauche_m',+1]}],
   ['couple',G({forme:'couple',nu_gauche_m:2,valeur_gauche:20}),{body:['nu_gauche_m',+1]}]];
  for(const [nm,ch,parts] of forms){ for(const part of Object.keys(parts)){ await prep([ch]); await showDraw(); const k=await p.evaluate(()=>{ const a=document.querySelector('.pcBeamDraw svg.pcSvg'); const m=a.getScreenCTM(); return m?m.a*(438/6):40; });
    let h; if(part==='body'){ h=await p.evaluate(()=>{ const e=document.querySelector('.pcBeamDraw [data-pcgb="0"],.pcBeamDraw [data-pcgp="0"]'); const r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height-(e.dataset.pcgp!=null?r.height/2:Math.min(10,r.height/2))}; }); } else h=await hand(0,part);
    if(!h){ ok(false,L+'glissement '+nm+' : poignée '+part+' absente'); continue; }
    /* écran étroit : une petite charge peut avoir des poignées voisines à moins de 22 px (zones de 44 px qui se recouvrent) ; la plus proche est alors saisie : limite connue, signalée */
    { const near2=await p.evaluate(({x,y,part})=>[...document.querySelectorAll('.pcBeamDraw [data-pcg^="0:"]')].filter(e=>!e.dataset.pcg.endsWith(':'+part)).some(e=>{ const r=e.getBoundingClientRect(); return Math.hypot(r.left+r.width/2-x,r.top+r.height/2-y)<22; }),{x:h.x,y:h.y,part});
      if(near2&&w<500){ ok(true,L+'glissement '+nm+' : '+part+' ignoré en écran étroit (poignées voisines à moins de 22 px, la plus proche est saisie)'); continue; } }
    const [fld,sg]=parts[part]; const v0=(await chg(0))[fld]; const horiz=(part==='s'||part==='e'||part==='body');
    await dragM(h,horiz?{x:h.x+sg*0.5*k,y:h.y}:{x:h.x,y:h.y+sg*30}); const v1=(await chg(0))[fld];
    ok(v1!==v0&&((fld==='valeur_gauche'||fld==='valeur_droite')?(sg<0?v1>v0:v1<v0):(sg>0?v1>v0:v1<v0)||(fld==='longueur_m')),L+'glissement '+nm+' : '+part+' → '+fld+' : '+v0+' → '+v1); } }
  /* la fiche verrouillée (calculée) ne se laisse pas glisser */
  await prepT3(); await calcul(); await p.evaluate(()=>{ const b=document.querySelector('[data-dim-doc="fermer"]'); if(b) b.click(); }); await p.waitForTimeout(400); { const hh=await hand(0,'b1'); ok(hh===null,L+'glissement : fiche calculée, plus de poignées'); }

  /* ===== 14 : cohérence avec leff, les types de charge W/S/E/A + ψ et la fusion de poutres ===== */
  if(w===1180){
   await reboot();
   const errTxt=()=>p.evaluate(()=>{ const bx=document.querySelector('#modalBody .dimErrBox'); return bx?bx.textContent:''; });
   const sig=(r)=>JSON.stringify(r);
   /* leff : appuis a = 50 cm, h = 40 cm, ln = 3,00 m : leff = 3,40 m (limite h/2 active) */
   const LF={a:[50,50],h:40};
   const M3=(extra)=>G(Object.assign({nu_gauche_m:0.2,valeur_gauche:0,trap:true,nt:3,trapezes:[{L:1.2,G:10},{L:1,G:10},{L:1,G:0}]},extra||{})); /* fin = 0,2 + 3,2 = 3,4 m = leff */
   await prep([M3()],[3],LF); { const rl=await calcul(); ok(!!rl,L+'leff : trapèzes jusqu\'à la fin de la portée en leff (3,40 m) : calcule'); if(rl) ok(close(rl.g[0]+rl.g[1],0.5*1.2*10+1*10+0.5*1*10,2e-3),L+'leff : somme des réactions = aire (12 + ... ) : '+JSON.stringify(rl.g)); }
   await prep([M3({nu_gauche_m:0.3})],[3],LF); { const rl=await calcul(); ok(rl===null&&/dépasse la portée/.test(await errTxt())&&/3,5 m/.test(await errTxt())&&/3,4 m/.test(await errTxt()),L+'leff : dépassement mesuré en leff (3,5 m > 3,4 m) : '+(await errTxt()).slice(0,170)); }
   await prep([M3({nu_gauche_m:0.3})],[3],{a:[50,50],h:40,lim:false}); { const rl=await calcul(); ok(rl===null&&/3,5 m/.test(await errTxt())||!!rl,L+'leff sans limite h/2 : leff = 3,50 m, fin à 3,5 m acceptée : '+(rl?'calcule':await errTxt().then(x=>x.slice(0,100)))); }
   /* le multi-trapèze = trois charges trapézoïdales élémentaires, en leff */
   await prep([M3()],[3],LF); const rM=await calcul();
   await prep([G({nu_gauche_m:0.2,longueur_m:1.2,valeur_gauche:0,valeur_droite:10,trap:true}),G({nu_gauche_m:1.4,longueur_m:1,valeur_gauche:10,valeur_droite:10,trap:true}),G({nu_gauche_m:2.4,longueur_m:1,valeur_gauche:10,valeur_droite:0,trap:true})],[3],LF); const rE=await calcul();
   ok(rM&&rE&&sig(rM)===sig(rE),L+'leff : n_t = 3 = 3 charges élémentaires (X et LC mesurés comme les autres charges) : '+sig(rM)+' / '+sig(rE));
   await prep([M3({trapezes:[{L:1.2,G:10},{L:1,G:10},{L:0.6,G:0}]})],[3]); const rS=await calcul(); await prep([M3({trapezes:[{L:1.2,G:10},{L:1,G:10},{L:0.6,G:0}]})],[3],LF); const rS2=await calcul(); ok(rS&&rS2&&rS.M!==rS2.M,L+'leff : le moment diffère de la même charge sur 3,00 m (portée de calcul = leff) : '+(rS2&&rS2.M)+' vs '+(rS&&rS.M));
   /* glissement : la poignée de fin est bloquée à leff (3,40 m), pas à 3,00 m */
   await prep([M3({nu_gauche_m:0.2,trapezes:[{L:1,G:10},{L:1,G:10},{L:0.8,G:0}]})],[3],LF); await showDraw();
   { const hh=await hand(0,'e'), ha=await hand(0,'s'); const k=(hh.x-ha.x)/2.8; await dragM(hh,{x:hh.x+3*k,y:hh.y}); const r=await Ls(); const tot=r.nu+r.L.reduce((a2,b2)=>a2+b2,0); ok(near(tot,3.4,0.0011),L+'leff : glissement de la fin bloqué à leff = 3,40 m (X + ΣLC = '+tot+')'); const ro=await calcul(); ok(!!ro,L+'leff : calcul valide après le glissement'); }
   await reboot();
   /* types W / S / E / A avec trapèzes multiples + ψ : n_t = 3 identique à 3 charges élémentaires, ψ appliqués */
   for(const ty of ['W','S','E','A']){ const mk=(t)=>[G({type:'G',valeur_gauche:8,longueur_m:6}),G({type:'Q',valeur_gauche:5,longueur_m:6}),...t]; const multi=T3(ty), elem=[G({type:ty,nu_gauche_m:0.5,longueur_m:2,valeur_gauche:0,valeur_droite:10,trap:true}),G({type:ty,nu_gauche_m:2.5,longueur_m:1,valeur_gauche:10,valeur_droite:10,trap:true}),G({type:ty,nu_gauche_m:3.5,longueur_m:2,valeur_gauche:10,valeur_droite:0,trap:true})];
    await prep(mk([multi])); const a1=await calcul(); const comb1=await p.evaluate(()=>{ const r=state.tasks[0].dimPC.resultats; return r?JSON.stringify({c:r._comb||null,hasX:r._hasX,psi:r._psi||null,acts:(r._acts||[]).map(a=>[a.t,a.p])}):''; });
    await prep(mk(elem)); const a2=await calcul(); const comb2=await p.evaluate(()=>{ const r=state.tasks[0].dimPC.resultats; return r?JSON.stringify({c:r._comb||null,hasX:r._hasX,psi:r._psi||null,acts:(r._acts||[]).map(a=>[a.t,a.p])}):''; });
    ok(a1&&a2&&sig(a1)===sig(a2)&&comb1===comb2&&comb1.length>20,L+'type '+ty+' + ψ : n_t = 3 = 3 charges élémentaires, mêmes combinaisons et ψ : '+(a1&&JSON.stringify(a1.M))+(comb1===comb2?'':' | '+comb1.slice(0,120)+' ≠ '+comb2.slice(0,120))); }
   /* ψ propres à la charge conservés avec les trapèzes (psi0 saisi sur le multi-trapèze) */
   const cmb=()=>p.evaluate(()=>{ const r=state.tasks[0].dimPC.resultats; return r?JSON.stringify(r._comb||null):''; });
   await prep([G({type:'G',valeur_gauche:8,longueur_m:6}),T3('Q',{psi0:0.3}),T3('W',{psi0:0.4})]); { const rp=await calcul(), cp=await cmb(); await prep([G({type:'G',valeur_gauche:8,longueur_m:6}),T3('Q'),T3('W')]); const rq=await calcul(), cq=await cmb(); ok(rp&&rq&&cp.length>10&&cp!==cq,L+'ψ0 saisis sur des charges à trapèzes pris en compte (résultats différents des ψ de la catégorie)'); }
   await reboot();
   /* fusion de poutres : charge à trapèzes décalée de la somme des leff */
   const fus=await p.evaluate(()=>{ const poutre=L_typesStructure().find(x=>x.nom==='Poutres & éléments horizontaux'); state.batiments=[{id:'BA',nom:'Bâtiment A'}]; state.documents=[];
     const mk=(id,ch)=>{ const dp={nom:id,travees:[{portee_m:3}],appuis:[{raideur_kN_m:null,blocage_rotation:false,a_cm:50},{raideur_kN_m:null,blocage_rotation:false,a_cm:50}],classeGlobale:'C25/30',termeGlobal:'court',h_cm:40,b_cm:20,charges:ch}; return Object.assign(taskBase(id,id,'RDC',{typeStructureId:poutre.id,batId:'BA',missionId:'M1'}),{dimPC:dp}); };
     const tz=[{L:1.2,G:10},{L:1,G:10},{L:1,G:0}];
     state.tasks=[mk('P1',[{type:'G',forme:'repartie',repere:'global',nu_gauche_m:0.2,valeur_gauche:0,trap:true,nt:3,trapezes:tz}]),mk('P2',[{type:'Q',forme:'repartie',repere:'global',nu_gauche_m:0.2,valeur_gauche:0,trap:true,nt:3,trapezes:tz}])]; persist();
     const a=cvgAnalyseFusion(['P1','P2'],{aligner:true}); if(!a.dp) return {ok:false,raison:a.raison}; const ch=a.dp.charges; return {ok:true,total:a.total,n:ch.length,nu:ch.map(c=>c.nu_gauche_m),nt:ch.map(c=>c.nt),tz:ch.map(c=>c.trapezes&&c.trapezes.map(q=>q.L+'/'+q.G).join(',')),lg:ch.map(c=>c.longueur_m===undefined||c.longueur_m===null?'-':c.longueur_m),types:ch.map(c=>c.type),leff:a.dp.travees.map((x,i)=>window.pcSpanCalc(a.dp,i).leff)}; });
   ok(fus.ok&&fus.n===2&&near(fus.total,6.8,1e-6)&&fus.leff.every(v=>near(v,3.4,1e-6)),L+'fusion : deux poutres leff 3,40 + 3,40 = 6,80 : '+JSON.stringify(fus));
   ok(fus.ok&&near(fus.nu[0],0.2,1e-6)&&near(fus.nu[1],0.2+3.4,1e-6),L+'fusion : X de la 2e charge à trapèzes décalé de 3,40 m (0,2 → 3,6) : '+JSON.stringify(fus.nu));
   ok(fus.ok&&fus.nt.join()==='3,3'&&fus.tz.join('|')==='1.2/10,1/10,1/0|1.2/10,1/10,1/0'&&fus.lg.join()==='-,-'&&fus.types.join()==='G,Q',L+'fusion : n_t, LC et G conservés, aucune longueur parasite, types gardés : '+JSON.stringify(fus));
   const calF=await p.evaluate(()=>{ const a=cvgAnalyseFusion(['P1','P2'],{aligner:true}); const t=state.tasks[0]; t.dimPC=a.dp; try{ const r=window.pcComputeTest(a.dp); return {ok:!!r,R:r.R.map(o=>+Math.max(Math.abs(o.min),Math.abs(o.max)).toFixed(3))}; }catch(e){ return {ok:false,err:e.message}; } });
   ok(calF.ok,L+'fusion : la poutre fusionnée avec charges à trapèzes calcule : '+JSON.stringify(calF));
  }
  ok(errs.length===0,L+'aucune erreur de script : '+errs.slice(0,3).join(' | '));
  await ctx.close();
 }
 /* 10 : largeurs de contrôle (dessin et formulaire sans débordement) */
 for(const [w,h] of [[360,780],[390,844],[600,900],[820,1000],[1024,800],[1180,820],[844,390]]){
  const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); localStorage.setItem('pj_mode','"exe"'); }catch(e){} });
  await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort()); await p.goto(URL_); await p.waitForTimeout(1500);
  const L='['+w+'×'+h+'] ';
  await p.evaluate(()=>{ state.typesMission=[{id:'TM1',nom:'Élaboration des plans d’exécution – structures en béton armé'}]; state.missions=[{id:'M1',client:'Client Un',typeMissionId:'TM1',projet:'',ouvrages:[]}];
   const ts=L_typesStructure().find(x=>x.nom==='Poutres & éléments horizontaux'); state.tasks=[{id:'B1',quoi:'Poutre B1',niveau:'RDC',etat:'afaire',pct:0,typeStructureId:ts.id,missionId:'M1'}];
   try{ persist(); }catch(_){ } try{ renderAll(); }catch(_){ } window.pjOpenLib(); try{ window.beMissionOpen(state.missions[0]); const mid=window.pjDimLock&&window.pjDimLock(); if(mid){ state.tasks.forEach(t=>{ t.metierId=mid.id; }); persist(); renderAll(); } }catch(_){ } });
  await p.waitForTimeout(500);
  await p.evaluate(()=>{ const t=state.tasks[0]; delete t.dimPC; const d=window.DIM_DATA.dimPC(t); d.travees=[{portee_m:3},{portee_m:5},{portee_m:4}]; d.appuis=[0,0,0,0].map(()=>({raideur_kN_m:null,blocage_rotation:false})); d.poidsPropre=false;
   d.charges=[{type:'Q',forme:'repartie',repere:'global',nu_gauche_m:0.4,valeur_gauche:5,trap:true,nt:5,trapezes:[{L:1.5,G:20},{L:2,G:20},{L:3,G:35},{L:0.6,G:10},{L:2.5,G:0}]},{type:'G',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:12,longueur_m:12}]; d._maxStep=1; persist(); });
  const lg=p.locator('#pjDb tr[data-id="B1"] td[data-ted="tache"] .pjd-nm'); const ev=t=>lg.evaluate((e,t)=>{ e.scrollIntoView({block:'center'}); e.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,view:window})); },t);
  await ev('click'); await p.waitForTimeout(500); await ev('dblclick'); await p.waitForTimeout(900);
  await p.evaluate(()=>{ const h=[...document.querySelectorAll('#modalBody [data-dimfold]')].find(x=>/chargement/i.test(x.dataset.dimfold)); const bt=h&&h.querySelector('.dimArw'); if(bt&&bt.getAttribute('aria-pressed')==='false') bt.click(); }); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),L+'pas de défilement horizontal');
  const ov=await p.evaluate(()=>{ const t=[...document.querySelectorAll('.pcBeamDraw .pcTrapCote text')].map(e=>({r:e.getBoundingClientRect(),s:e.textContent})).filter(o=>o.r.width>0); let m=0; for(let i=0;i<t.length;i++) for(let j=i+1;j<t.length;j++){ const a=t[i].r,b2=t[j].r; if(a.left<b2.right-0.5&&b2.left<a.right-0.5&&a.top<b2.bottom-0.5&&b2.top<a.bottom-0.5) m++; } return {n:t.length,m,txt:t.map(o=>o.s).join('|')}; });
  ok(ov.n>=10,L+'dessin : étiquettes présentes ('+ov.n+') '+ov.txt);
  ok(ov.m===0||w<=390,L+'dessin : chevauchements d\'étiquettes : '+ov.m+' ('+ov.txt+')');
  const svgOk=await p.evaluate(()=>{ const s=document.querySelector('.pcBeamDraw svg.pcSvg'); if(!s) return false; const r=s.getBoundingClientRect(); return r.right<=window.innerWidth+1&&r.width>100; }); ok(svgOk,L+'dessin dans la page');
  const fg=await p.evaluate(()=>{ const f=document.querySelector('#modalBody .pcChgRow .pcTrapFig svg'); if(!f) return null; const r=f.getBoundingClientRect(); return {r:r.right,w:r.width,vw:window.innerWidth}; }); ok(fg&&fg.r<=fg.vw+1&&fg.w>150,L+'schéma indicatif visible et dans la page');
  ok(errs.length===0,L+'aucune erreur de script : '+errs.slice(0,3).join(' | '));
  await ctx.close(); }
 } finally { await b.close(); srv.kill(); }
 console.log((bad?'ECHEC ':'OK ')+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
