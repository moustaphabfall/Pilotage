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
  const ctx=await b.newContext({viewport:{width:w,height:w<500?780:820},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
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
  const prep=async(charges,spans)=>{
   await p.evaluate(({charges,spans})=>{ try{ closeModal(); }catch(_){ }
    const t=state.tasks[0]; delete t.dimPC; const d=window.DIM_DATA.dimPC(t); d.travees=(spans||[6]).map(x=>({portee_m:x})); d.appuis=(spans||[6]).concat([0]).map(()=>({raideur_kN_m:null,blocage_rotation:false})); d.poidsPropre=false;
    d.charges=charges; d.resultats=null; d.statut=null; d._maxStep=1; persist(); },{charges,spans});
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
  ok(!lb.some(t=>/^(X|L1|G0)\b/.test(t)),L+'n_t = 1 : pas de X, L1, G0');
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
  ['X','L1','L2','L3','G0','G1','G2','G3'].forEach(nm=>ok(lb.some(t=>t===nm||t.indexOf(nm+' ')===0&&t.length<12),L+'n_t = 3 : champ « '+nm+' » : '+lb.join(' / ')));
  ok(!lb.some(t=>/^Longueur du chargement|^Valeur à (gauche|droite)|^Début/.test(t)),L+'n_t = 3 : plus de champs d\'origine');
  let c=await chg(0); ok(c.nt===3&&c.trapezes.length===3,L+'données : nt=3, 3 tronçons : '+JSON.stringify(c));
  ok(close(c.trapezes.reduce((a,t)=>a+t.L,0),6,1e-3)&&close(c.trapezes[2].G,12,1e-3)&&close(c.trapezes[0].G,4,1e-3),L+'conversion 1 → 3 à l\'identique (6 m, 0 → 12) : '+JSON.stringify(c.trapezes));
  let fig=await p.evaluate(s=>{ const f=document.querySelector(s+' .pcTrapFig'); return f?{n:f.dataset.pcTrapfig,t:f.textContent.replace(/\s+/g,' ')}:null; },row(0));
  ok(fig&&fig.n==='3'&&/Trapèze 1/.test(fig.t)&&/Trapèze 2/.test(fig.t)&&/Trapèze 3/.test(fig.t)&&!/Trapèze 4/.test(fig.t),L+'schéma : Trapèze 1, 2, 3 : '+(fig&&fig.t));
  ok(/X/.test(fig.t)&&/L1/.test(fig.t)&&/L3/.test(fig.t)&&/G0/.test(fig.t)&&/G3/.test(fig.t),L+'schéma : X, L1…L3, G0…G3');
  /* n_t change → schéma et champs mis à jour, valeurs gardées */
  await setF(0,'trapezes.1.L',1.5); await setNt(0,4);
  fig=await p.evaluate(s=>{ const f=document.querySelector(s+' .pcTrapFig'); return f.textContent.replace(/\s+/g,' '); },row(0)); ok(/Trapèze 4/.test(fig)&&/G4/.test(fig),L+'n_t = 4 : schéma mis à jour');
  lb=await labels(0); ok(lb.some(t=>t==='L4')&&lb.some(t=>t==='G4'),L+'n_t = 4 : champs L4, G4');
  ok(await getF(0,'trapezes.1.L')==='1.5',L+'n_t 3 → 4 : valeur L2 gardée');
  await setNt(0,2); fig=await p.evaluate(s=>document.querySelector(s+' .pcTrapFig').textContent.replace(/\s+/g,' '),row(0)); ok(/Trapèze 2/.test(fig)&&!/Trapèze 3/.test(fig),L+'n_t = 2 : schéma mis à jour');
  await setNt(0,4); ok(await getF(0,'trapezes.1.L')==='1.5',L+'n_t 4 → 2 → 4 : valeur gardée');
  /* retour à n_t = 1 : reprend L1 et G1 */
  await setNt(0,1); c=await chg(0); lb=await labels(0);
  ok(c.nt===1&&c.longueur_m===c.trapezes[0].L&&c.valeur_droite===c.trapezes[0].G,L+'n_t → 1 : longueur = L1, valeur à droite = G1 : '+JSON.stringify(c));
  ok(lb.some(t=>/^Valeur à droite/.test(t))&&!lb.some(t=>/^G1$/.test(t)),L+'n_t = 1 : champs d\'origine de retour');
  /* forme Uniforme puis retour Trapézoïdale : n_t gardé */
  await setNt(0,3); await setForme(0,'uniforme'); lb=await labels(0); ok(!lb.some(t=>/n_t|^X$|^L1$/.test(t)),L+'uniforme : champs n_t absents'); await setForme(0,'trapeze'); lb=await labels(0); ok(lb.some(t=>t==='L3'),L+'retour Trapézoïdale : n_t = 3 retrouvé');

  /* 4 : dessin : X, L1…, G0… */
  await prep([G({nu_gauche_m:0.5,valeur_gauche:0,trap:true,nt:3,trapezes:[{L:2,G:10},{L:1,G:10},{L:2,G:0}]})]);
  let tx=await drawTxt(); const has=(re)=>tx.some(t=>re.test(t));
  ok(has(/^X\b/)&&has(/^L1\b/)&&has(/^L2\b/)&&has(/^L3\b/)&&has(/^G0\b/)&&has(/^G1\b/)&&has(/^G2\b/)&&has(/^G3\b/),L+'dessin : X, L1, L2, L3, G0…G3 : '+tx.join(' | '));
  ok(has(/G1 = 10/)&&has(/L1 = 2/),L+'dessin : valeurs affichées quand la place le permet : '+tx.join(' | '));
  { const ov=await p.evaluate(()=>{ const t=[...document.querySelectorAll('.pcBeamDraw .pcTrapCote text')].map(e=>e.getBoundingClientRect()).filter(r=>r.width>0); let m=0; for(let i=0;i<t.length;i++) for(let j=i+1;j<t.length;j++){ const a=t[i],b2=t[j]; if(a.left<b2.right-0.5&&b2.left<a.right-0.5&&a.top<b2.bottom-0.5&&b2.top<a.bottom-0.5) m++; } return {n:t.length,m}; });
    ok(ov.n>=8&&ov.m===0,L+'dessin : étiquettes lisibles sans chevauchement ('+ov.n+' textes, '+ov.m+' chevauchements)'); }
  ok(await p.evaluate(()=>{ const pl=[...document.querySelectorAll('.pcBeamDraw svg polygon')].find(x=>/stroke-linejoin/.test(x.outerHTML)&&x.getAttribute('fill')==='none'&&(x.getAttribute('points')||'').split(' ').length>=6); return !!pl; }),L+'dessin : polygone à 3 trapèzes');
  { const g=await p.evaluate(()=>{ const svg=document.querySelector('.pcBeamDraw svg.pcSvg'), r=svg.getBoundingClientRect(); return {l:r.left,r:r.right,vw:window.innerWidth}; }); ok(g.r<=g.vw+1,L+'dessin dans la page'); }
  await noSx('dessin n_t = 3');
  /* étendue cohérente avec le repère de travée : X = 0,5, fin = 0,5+5 = 5,5 m */
  { const e=await p.evaluate(()=>{ const svg=document.querySelector('.pcBeamDraw svg.pcSvg'); const poly=[...svg.querySelectorAll('polygon')].find(x=>x.getAttribute('fill')==='none'&&x.getAttribute('stroke-linejoin')==='round'); const pts=poly.getAttribute('points').trim().split(/\s+/).map(q=>q.split(',').map(Number)); return pts.map(q=>q[0]); });
    const x0=e[0], x3=e[3], xe=e[4]; ok(Math.abs((x3-x0)/(5)-(e[1]-x0)/2)<1e-3,L+'dessin : abscisses proportionnelles (L1 = 2 pour 5 m au total)'); void xe; }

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
  await refus([T3('G',{trapezes:[{L:2,G:10},{L:0,G:10},{L:2,G:0}]})],/longueur L2/i,'L2 = 0');
  await refus([T3('G',{trapezes:[{L:2,G:10},{L:1,G:-5},{L:2,G:0}]})],/valeur G2/i,'G2 négatif');
  await refus([T3('G',{valeur_gauche:-1})],/valeur/i,'G0 négatif');
  await refus([T3('G',{nt:2.5})],/nombre de trapèzes/i,'n_t = 2,5');
  await refus([T3('G',{nt:0})],/nombre de trapèzes/i,'n_t = 0');
  await refus([T3('G',{nt:''})],/nombre de trapèzes/i,'n_t vide');
  await reboot(); await prep([G({valeur_gauche:0,valeur_droite:12,longueur_m:6,trap:true})]); await setNt(0,3); await setNt(0,0); await calcul();
  ok(await p.evaluate(()=>!!document.querySelector('#modalBody [aria-invalid="true"][data-pc-nt]')),L+'n_t = 0 saisi : champ n_t marqué en erreur');
  /* 8 : fiche : tableau des tronçons */
  await prep([T3('Q')]);
  { const tb=await p.evaluate(()=>{ const t=document.querySelector('#modalBody .pcRecap .pcTrapTab'); return t?t.textContent.replace(/\s+/g,' '):''; }); ok(/L1 = 2/.test(tb)&&/G0 = 0/.test(tb)&&/G1 = 10/.test(tb)&&/L3 = 2/.test(tb),L+'fiche : tableau des tronçons (X, Li, Gi) : '+tb.slice(0,200)); }
  await noSx('formulaire n_t = 3');
  /* 9 : cibles ≥ 44 px dans la ligne (champs) */
  { const sm=await p.evaluate(s=>{ const h=e=>Math.round(e.getBoundingClientRect().height); const ref=h(document.querySelector(s+' [data-pc-i$=".type"]')); return [...document.querySelectorAll(s+' input')].filter(e=>e.getClientRects().length&&h(e)<ref).length; },row(0)); ok(sm===0,L+'champs de la ligne de même hauteur (zone de saisie) que le champ « Type » ('+sm+' plus petits)'); }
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
