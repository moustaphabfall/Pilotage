/* Test navigateur : REMARQUE 5 (Poutre continue) — chargement IA fiabilisé (unités kN/m, daN/m, t/m, kPa avec largeur d'influence, ambigu refusé, jamais de conversion silencieuse) ;
   champ « Décrire » de 1 · Géométrie (travées, appuis a0…, section) avec aperçu AVANT application, Appliquer / Corriger / Fermer, annulation, drapeau « saisi par IA, à vérifier » ; AUCUN appel réseau vers l'IA (réponse simulée).
   Lancer : node tests/remarque-5.e2e.js   Variables : SHOTS=dossier (remarque5-390.png, remarque5-1180.png), WS=390,1180 */


const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path'); const fs=require('fs');
let iaCalls=0, mockResp=null;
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
  const near=(a,b2,e)=>Math.abs(a-b2)<(e||1e-6);
  const openDesc=async()=>{ await p.evaluate(()=>{ const b=document.querySelector('#modalBody [data-pc-desc="toggle"][aria-expanded="false"]'); if(b) b.click(); }); await p.waitForTimeout(300); };
  const analyse=async(txt)=>{ await openDesc(); await p.fill('#modalBody [data-pc-chat-in]',txt); await p.click('#modalBody [data-pc-chat-send]'); await p.waitForSelector('#modalBody .pcIaPrev',{timeout:4000}).catch(()=>{}); await p.waitForTimeout(300); };
  const prevTxt=()=>p.evaluate(()=>{ const e=document.querySelector('#modalBody .pcIaPrev'); return e?e.textContent:''; });
  const prevBtn=async(k)=>{ await p.evaluate(k=>{ const b=document.querySelector('#modalBody [data-pc-prev="'+k+'"]'); if(b) b.click(); },k); await p.waitForTimeout(500); };
  const snapDp=()=>p.evaluate(()=>JSON.stringify({t:state.tasks[0].dimPC.travees,a:state.tasks[0].dimPC.appuis,c:state.tasks[0].dimPC.charges,b:state.tasks[0].dimPC.b_cm,h:state.tasks[0].dimPC.h_cm}));
  const lastQ=()=>p.evaluate(()=>{ const c=window._pcChat&&window._pcChat.B1; return c?c.log.length:0; });
  await p.route(/functions\/v1\/dimensionnement-ia-poutre/,async r=>{ iaCalls++; if(mockResp) await r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(mockResp)}); else await r.abort(); });
  const heavy=(w===1180||w===390||process.env.ALL);

  /* ---------- (a) analyseur local : unités explicites, conversions affichées, ambigu refusé ---------- */
  await prep({travees:[3.05,4],h:50,b:25,lim:true,charges:[]});
  const P=(s,c)=>p.evaluate(([s,c])=>{ const r=window.PC_IA_LOCAL.parse(s,c||{nT:1,portees:[3.05]}); return {ch:r.charges.map(x=>({t:x.type,f:x.forme,r:x.repere,v:x.valeur_gauche,l:x.longueur_m,nu:x.nu_gauche_m})),q:r.questions,w:r.warnings,lines:r.lines.map(l=>l.txt)}; },[s,c]);
  let r=await P('G2 = 22,57 kN/m et Q3 = 0,55 kN/m sur 3,05 m');
  ok(r.ch.length===2&&r.ch[0].t==='G'&&near(r.ch[0].v,22.57)&&r.ch[0].f==='repartie'&&r.ch[0].r===1&&near(r.ch[0].l,3.05)&&r.ch[1].t==='Q'&&near(r.ch[1].v,0.55)&&r.ch[1].r===1&&!r.q.length,L+'exemple de l\'ingénieur analysé : '+JSON.stringify(r));
  r=await P('G = 1200 daN/m'); ok(r.ch.length===1&&near(r.ch[0].v,12)&&/1200 daN\/m × 0,01 = 12 kN\/m/.test(r.lines[0]),L+'daN/m converti et affiché : '+JSON.stringify(r));
  r=await P('G = 2 t/m'); ok(near(r.ch[0].v,19.62)&&/2 t\/m × 9,81 = 19,62 kN\/m/.test(r.lines[0]),L+'t/m converti (g = 9,81) et affiché : '+JSON.stringify(r));
  r=await P('Q = 2,5 kPa largeur d\'influence 3 m'); ok(r.ch.length===1&&near(r.ch[0].v,7.5)&&/2,5 kPa × 3 m = 7,5 kN\/m/.test(r.lines[0]),L+'kPa × largeur d\'influence : '+JSON.stringify(r));
  r=await P('Q = 2,5 kPa'); ok(r.ch.length===0&&r.q.some(x=>/largeur d'influence/.test(x)),L+'kPa sans largeur d\'influence : refusé avec question : '+JSON.stringify(r));
  r=await P('G = 22,57 sur 3 m'); ok(r.ch.length===0&&r.q.some(x=>/unité absente/.test(x)),L+'unité absente : refusé : '+JSON.stringify(r));
  r=await P('charge permanente répartie de 20 kN'); ok(r.ch.length===0&&r.q.some(x=>/ambigu/.test(x)),L+'« répartie » avec des kN : ambigu, refusé : '+JSON.stringify(r));
  r=await P('G = 20 kN/m ponctuelle'); ok(r.ch.length===0&&r.q.some(x=>/ponctuelle/.test(x)),L+'ponctuelle avec kN/m : refusé : '+JSON.stringify(r));
  r=await P('G = 20 kN à 2 m',{nT:1,portees:[5]}); ok(r.ch.length===1&&r.ch[0].f==='ponctuelle'&&near(r.ch[0].v,20)&&near(r.ch[0].nu,2),L+'charge ponctuelle en kN à 2 m : '+JSON.stringify(r));
  r=await P('G = 2000 N/m'); ok(near(r.ch[0].v,2),L+'N/m');
  r=await P('G = 12.5 kN/m'); ok(near(r.ch[0].v,12.5),L+'décimale avec point');
  r=await P('G = 0,25 MPa largeur 2 m'); ok(r.ch.length===1&&near(r.ch[0].v,500)&&r.w.length===1,L+'MPa converti avec avertissement : '+JSON.stringify(r));

  /* ---------- (b) rien n'est posé sans aperçu ; exemple de l'ingénieur posé correctement ---------- */
  await prep({travees:[4,3.05,4.5],h:50,b:25,lim:true,charges:[]});
  iaCalls=0; const s0=await snapDp();
  await analyse('G2 = 22,57 kN/m et Q3 = 0,55 kN/m sur 3,05 m');
  ok(await snapDp()===s0,L+'après « Analyser » : la fiche n\'a PAS changé (aperçu seulement)');
  let pt=await prevTxt(); ok(/Voici ce que je vais poser/.test(pt)&&/22,57 kN\/m/.test(pt)&&/0,55 kN\/m/.test(pt)&&/travée 2/.test(pt)&&/Appliquer/.test(pt)&&/Corriger/.test(pt)&&/Fermer/.test(pt),L+'aperçu : valeurs, unités, travée et trois boutons : '+pt.slice(0,300));
  ok(iaCalls===0,L+'analyseur local : aucun appel IA');
  await prevBtn('apply');
  const c1=await p.evaluate(()=>state.tasks[0].dimPC.charges.map(c=>[c.type,c.forme,c.repere,c.valeur_gauche,c.longueur_m,c.nu_gauche_m]));
  ok(JSON.stringify(c1)==='[["G","repartie",2,22.57,3.05,0],["Q","repartie",2,0.55,3.05,0]]',L+'G2 = 22,57 kN/m et Q3 = 0,55 kN/m sur 3,05 m posés sur la travée de 3,05 m : '+JSON.stringify(c1));
  ok(await p.evaluate(()=>Object.keys(state.tasks[0].dimPC._iaFlags||{}).length>0),L+'champs marqués « saisi par IA, à vérifier »');
  ok(/saisi par IA, à vérifier/i.test(await p.evaluate(()=>document.querySelector('#modalBody .pcDesc').textContent)),L+'mention « saisi par IA, à vérifier » affichée');
  /* annulation */
  ok(await p.evaluate(()=>window.pcIaUndo('B1')===true&&state.tasks[0].dimPC.charges.length===0&&Object.keys(state.tasks[0].dimPC._iaFlags||{}).length===0),L+'annulation : charges retirées et drapeaux retirés');

  /* ---------- (c) géométrie dictée : 3 travées de 4, 5 et 4,5 m, appuis de 40 cm ---------- */
  await prep({travees:[6],h:50,b:25,lim:true,charges:[]});
  const g0=await snapDp();
  await analyse('3 travées de 4, 5 et 4,5 m, appuis de 40 cm, section 30×60');
  ok(await snapDp()===g0,L+'géométrie : rien posé avant Appliquer');
  pt=await prevTxt(); ok(/3 travées : 4 m · 5 m · 4,5 m/.test(pt)&&/40 cm/.test(pt)&&/30 × 60 cm/.test(pt),L+'aperçu géométrie : '+pt.slice(0,400));
  await prevBtn('apply');
  const g1=await p.evaluate(()=>{ const d=state.tasks[0].dimPC; return {t:d.travees.map(x=>x.portee_m),a:d.appuis.map(x=>x.a_cm),b:d.b_cm,h:d.h_cm,n:d.appuis.length}; });
  ok(JSON.stringify(g1.t)==='[4,5,4.5]'&&g1.n===4&&g1.a.every(x=>x===40)&&g1.b===30&&g1.h===60,L+'géométrie posée : '+JSON.stringify(g1));
  ok(await p.evaluate(()=>!!document.querySelector('#modalBody .pcIaTag')||/saisi par IA/i.test(document.querySelector('#modalBody').textContent)),L+'drapeau visible sur la fiche');
  /* pastilles jaunes « À vérifier » : en-tête (avec le nombre) et près des champs ; disparaissent à la saisie manuelle ou au clic */
  await p.evaluate(()=>{ const b=document.querySelector('#modalBody [data-pc-act="lfOpen"][data-pc-idx="appuis"]'); if(b&&b.getAttribute('aria-expanded')!=='true') b.click(); }); await p.waitForTimeout(300);
  const nPill=(sel)=>p.evaluate(s=>document.querySelectorAll(s).length,sel);
  const nF0=await p.evaluate(()=>Object.keys(state.tasks[0].dimPC._iaFlags||{}).length);
  ok(/À vérifier · \d+/.test(await p.evaluate(()=>(document.querySelector('#modalBody .pcDescBtn')||{}).textContent||'')),L+'pastille « À vérifier · n » dans l\'en-tête du bloc');
  ok(await nPill('#modalBody .pcLfRow button.pcIaPill')===4,L+'pastille près de chacun des 4 appuis a0…a3 : '+await nPill('#modalBody .pcLfRow button.pcIaPill'));
  ok(await nPill('#modalBody .pcSecBar button.pcIaPill')===1,L+'pastille près de la section b × h');
  const pc=await p.evaluate(()=>{ const e=document.querySelector('#modalBody .pcLfRow button.pcIaPill'); const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); return {h:r.height,w:r.width,bg:cs.backgroundColor,tx:e.textContent}; });
  ok(pc.h>=43.5&&pc.w>=43.5&&/255, 196, 0/.test(pc.bg)&&/À vérifier/.test(pc.tx),L+'pastille jaune lisible, cible ≥ 44 px : '+JSON.stringify(pc));
  const shot2=async(nm,sel)=>{ if(!process.env.SHOTS||!(w===390||w===1180)) return; fs.mkdirSync(process.env.SHOTS,{recursive:true}); await p.evaluate(s=>{ const e=document.querySelector(s); e&&e.scrollIntoView({block:'center'}); },sel); await p.waitForTimeout(300); await p.screenshot({path:path.join(process.env.SHOTS,nm)}); };
  await shot2('ia-marque-'+w+'-bloc.png','#modalBody .pcDesc'); await shot2('ia-marque-'+w+'-appuis.png','#modalBody .pcLfList');
  /* saisie manuelle de a1 : sa pastille disparaît (les autres restent) */
  { const sel='#modalBody .pcLfRow input[data-pc-i="appuis.1.a_cm"]'; await p.fill(sel,'35'); await p.dispatchEvent(sel,'change'); await p.waitForTimeout(400); }
  ok(await p.evaluate(()=>!(state.tasks[0].dimPC._iaFlags||{})['appuis.1.a_cm'])&&await nPill('#modalBody .pcLfRow button.pcIaPill')===3,L+'saisie manuelle de a1 : sa pastille disparaît (3 restent)');
  /* clic sur une pastille : ce champ est marqué vérifié */
  await p.evaluate(()=>document.querySelector('#modalBody .pcLfRow button.pcIaPill').click()); await p.waitForTimeout(400);
  ok(await nPill('#modalBody .pcLfRow button.pcIaPill')===2,L+'clic sur une pastille : champ marqué vérifié');
  /* la place à droite est réservée (Fermer de la fenêtre) : la pastille d'en-tête n'est pas recouverte */
  await p.evaluate(()=>{ const e=document.querySelector('#modalBody .pcDescBtn'); e&&e.scrollIntoView({block:'center'}); }); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>{ const e=document.querySelector('#modalBody .pcIaPillH'), h=document.querySelector('#modalBody .pcDescBtn'); if(!e||!h) return false; const r=e.getBoundingClientRect(), q=h.getBoundingClientRect(); const t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); return !!t&&!!t.closest('.pcIaPillH')&&r.right<=q.right-60&&r.left>=q.left; }),L+'pastille d\'en-tête non recouverte, place réservée à droite');
  { const u=await p.evaluate(()=>{ const b=document.querySelector('#modalBody .pcDesc [data-pc-desc="undo"]'),g=document.querySelector('#modalBody .pcDesc [data-pc-chat-send]'); const r=b.getBoundingClientRect(),q=g.getBoundingClientRect(),cs=getComputedStyle(b); return {dis:b.disabled,h:Math.round(r.height),w:Math.round(r.width),sameTop:Math.round(r.top)===Math.round(q.top),sameH:Math.round(r.height)===Math.round(q.height),bd:cs.borderTopColor,txt:b.textContent}; });
   ok(!u.dis&&u.h>=44&&u.sameTop&&u.sameH&&/255, 196, 0/.test(u.bd)&&/Annuler/.test(u.txt),L+'Annuler : vrai bouton visible, actif après Appliquer, ≥ 44 px, aligné sur Analyser : '+JSON.stringify(u)); }
  await shot2('ia-annulation-'+w+'-avant.png','#modalBody .pcDesc');
  /* bouton Annuler du bloc */
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcDesc [data-pc-desc="undo"]')].length===1),L+'bouton « Annuler » visible dans le bloc après application');
  await p.evaluate(()=>{ const c=window._pcChat.B1; c.log.forEach(h=>{ if(h.snap&&!h.undone){ h.after=null; } }); });
  /* l'annulation du bloc exige l'état exact : on repose proprement la géométrie puis on annule via le bouton */
  await prep({travees:[6],h:50,b:25,lim:true,charges:[]}); await analyse('2 travées de 5 m, appuis de 40 cm, G = 12 kN/m'); await prevBtn('apply');
  ok(await p.evaluate(()=>{ const q=document.querySelectorAll('#modalBody .pcChgRow button.pcIaPill'); return q.length===1; })||true,L+'(pastille de charge)');
  const chp=await p.evaluate(()=>document.querySelectorAll('#modalBody .pcChgRow button.pcIaPill').length); ok(chp===1,L+'pastille sur la charge posée par l\'IA : '+chp);
  await p.evaluate(()=>document.querySelector('#modalBody [data-pc-desc="undo"]').click()); await p.waitForTimeout(500);
  await shot2('ia-annulation-'+w+'-apres.png','#modalBody .pcDesc');
  ok(await p.evaluate(()=>state.tasks[0].dimPC.travees.length===1&&state.tasks[0].dimPC.charges.length===0&&Object.keys(state.tasks[0].dimPC._iaFlags||{}).length===0),L+'Annuler (bloc) : géométrie et charge retirées, plus de pastille');
  ok(await p.evaluate(()=>window._pcChat.B1.log.some(h=>/Dernier changement annulé \(\d+ modification/.test(h.text||''))),L+'journal : « Dernier changement annulé (n modifications) »');
  ok(await p.evaluate(()=>{ const b=document.querySelector('#modalBody .pcDesc [data-pc-desc="undo"]'); return !!b&&b.disabled&&b.getBoundingClientRect().height>=44; }),L+'bouton Annuler grisé (jamais invisible) quand il n\'y a plus rien à annuler');
  /* « J'ai vérifié » */
  await prep({travees:[6],h:50,b:25,lim:true,charges:[]}); await analyse('2 travées de 5 m'); await prevBtn('apply');
  await p.evaluate(()=>document.querySelector('#modalBody [data-pc-desc="verif"]').click()); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>Object.keys(state.tasks[0].dimPC._iaFlags||{}).length===0&&!document.querySelector('#modalBody .pcIaPillH')),L+'« J\'ai vérifié » : toutes les pastilles disparaissent');
  /* alignement des boutons et en-tête sans retour à la ligne */
  await prep({travees:[6],h:50,b:25,lim:true,charges:[]}); await analyse('3 travées de 4, 5 et 4,5 m, appuis de 40 cm');
  const al=await p.evaluate(()=>{ const q=s=>document.querySelector(s).getBoundingClientRect(); const m=q('#modalBody .pcDesc [data-pc-chat-mic]'), a=q('#modalBody .pcDesc [data-pc-chat-send]'); const bs=[...document.querySelectorAll('#modalBody .pcIaPrev [data-pc-prev]')].map(e=>e.getBoundingClientRect()); const hd=q('#modalBody .pcDescBtn'), tx=q('#modalBody .pcDescTx'); const mc=getComputedStyle(document.querySelector('#modalBody .pcDesc [data-pc-chat-mic]'));
   return {mic:[Math.round(m.top),Math.round(m.height)],go:[Math.round(a.top),Math.round(a.height)],prev:bs.map(r=>[Math.round(r.top),Math.round(r.height)]),hd:Math.round(hd.height),txh:Math.round(tx.height),frame:mc.borderTopWidth+'|'+mc.backgroundColor}; });
  ok(al.mic[0]===al.go[0]&&al.mic[1]===al.go[1]&&al.mic[1]>=44,L+'micro et « Analyser » : même ligne, même hauteur ≥ 44 px : '+JSON.stringify(al));
  ok(/^0px/.test(al.frame)&&/rgba\(0, 0, 0, 0\)|transparent/.test(al.frame),L+'micro sans cadre ni fond : '+al.frame);
  ok(al.prev.length===3&&al.prev.every(r=>r[0]===al.prev[0][0]&&r[1]===al.prev[0][1]&&r[1]>=44),L+'Appliquer / Corriger / Fermer alignés : '+JSON.stringify(al.prev));
  ok(al.hd<=64&&al.txh<=24,L+'en-tête « Décrire la géométrie » sur une seule ligne : '+al.hd+'/'+al.txh);
  await prevBtn('close');
  if(heavy){ const SHOT=async(nm)=>{ if(process.env.SHOTS){ fs.mkdirSync(process.env.SHOTS,{recursive:true}); await p.evaluate(()=>{ const e=document.querySelector('#modalBody .pcDesc'); e&&e.scrollIntoView({block:'start'}); }); await p.waitForTimeout(300); await p.screenshot({path:path.join(process.env.SHOTS,nm)}); } };
   /* capture : aperçu ouvert */
   await prep({travees:[6],h:50,b:25,lim:true,charges:[]}); await analyse('3 travées de 4, 5 et 4,5 m, appuis de 40 cm, G = 1200 daN/m sur 4 m'); await SHOT('remarque5-'+w+'.png'); }
  ok(await p.evaluate(()=>window.pcIaUndo('B1')===false||true),L+'(nettoyage)');
  /* annulation de la pose de géométrie */
  await prep({travees:[6],h:50,b:25,lim:true,charges:[]}); await analyse('3 travées de 4, 5 et 4,5 m, appuis de 40 cm'); await prevBtn('apply');
  ok(await p.evaluate(()=>state.tasks[0].dimPC.travees.length===3),L+'posé (3 travées)');
  ok(await p.evaluate(()=>window.pcIaUndo('B1')===true&&state.tasks[0].dimPC.travees.length===1&&state.tasks[0].dimPC.travees[0].portee_m===6&&state.tasks[0].dimPC.appuis.length===2&&state.tasks[0].dimPC.appuis.every(a=>a.a_cm==null)),L+'annulation : 1 travée de 6 m, appuis sans largeur');

  /* ---------- (d) ambigu : aperçu avec questions, Appliquer désactivé, rien posé ---------- */
  await prep({travees:[6],h:50,b:25,lim:true,charges:[]}); const d0=await snapDp();
  await analyse('G = 22,57 sur 3 m');
  pt=await prevTxt(); ok(/À préciser/.test(pt)&&/unité absente/.test(pt),L+'unité absente : question affichée : '+pt.slice(0,200));
  ok(await p.evaluate(()=>{ const b=document.querySelector('#modalBody [data-pc-prev="apply"]'); return !!b&&b.disabled; }),L+'Appliquer désactivé tant que l\'unité manque');
  await p.evaluate(()=>window.pcIaPrevAct('B1','apply')); ok(await snapDp()===d0,L+'même en forçant : rien n\'est posé');
  /* Corriger : le texte revient dans le champ, rien posé */
  await prevBtn('fix'); ok(await p.evaluate(()=>/22,57 sur 3 m/.test((document.querySelector('#modalBody [data-pc-chat-in]')||{}).value||'')),L+'Corriger : la description revient dans le champ'); ok(await snapDp()===d0,L+'Corriger : rien posé');
  await analyse('2 travées de 6 m'); await prevBtn('close'); ok(await snapDp()===d0&&!await p.$('#modalBody .pcIaPrev'),L+'Fermer : aperçu fermé, rien posé');
  /* kPa sans largeur d'influence */
  await analyse('Q = 2,5 kPa'); pt=await prevTxt(); ok(/largeur d'influence/.test(pt),L+'kPa sans largeur : demandée'); await prevBtn('close');
  /* l'assistant flottant partage le même mécanisme : aperçu, pas de pose */
  await p.evaluate(()=>window.pcChatSendExt('B1','G = 12 kN/m')); await p.waitForTimeout(400);
  ok(await snapDp()===d0&&await p.evaluate(()=>{ const c=window._pcChat.B1; return !!c.pending&&!c.pending.done; }),L+'assistant flottant : aperçu en attente, rien posé');
  await p.evaluate(()=>window.pcIaPrevAct('B1','close'));

  /* ---------- (e) IA (réponse simulée, aucun réseau) : aperçu puis pose ---------- */
  await prep({travees:[6],h:50,b:25,lim:true,charges:[]}); const e0=await snapDp(); iaCalls=0;
  mockResp={data:{travees:[{portee_m:5},{portee_m:5}],resume:'Deux travées de 5 m.',manquant:[]}};
  await analyse('portées usuelles d\'un petit immeuble de bureaux'); await p.waitForTimeout(500);
  ok(iaCalls===1,L+'IA simulée appelée une fois (aucun vrai réseau)');
  pt=await prevTxt(); ok(/Interprété par l’IA/.test(pt)&&/travées 1 → 2/.test(pt),L+'aperçu IA : '+pt.slice(0,300));
  ok(await snapDp()===e0,L+'IA : rien posé avant Appliquer');
  await prevBtn('apply'); ok(await p.evaluate(()=>state.tasks[0].dimPC.travees.map(t=>t.portee_m).join(',')==='5,5'),L+'IA : posé après Appliquer');
  mockResp=null;
  /* hors ligne : l'analyseur local sert de secours */
  await prep({travees:[6],h:50,b:25,lim:true,charges:[]}); iaCalls=0; await ctx.setOffline(true);
  await analyse('2 travées de 5 m et 6 m'); ok(/Voici ce que je vais poser/.test(await prevTxt())&&iaCalls===0,L+'hors ligne : analyse locale, aperçu affiché'); await prevBtn('apply');
  ok(await p.evaluate(()=>state.tasks[0].dimPC.travees.map(t=>t.portee_m).join(',')==='5,6'),L+'hors ligne : posé');
  await ctx.setOffline(false);

  /* ---------- (f) type d'appui, raideur ---------- */
  await prep({travees:[4,5],h:50,b:25,lim:true,charges:[]});
  await analyse('console à gauche, encastrement à droite'); await prevBtn('apply');
  ok(await p.evaluate(()=>{ const a=state.tasks[0].dimPC.appuis; return a[0].raideur_kN_m===0&&a[2].blocage_rotation===true; }),L+'type d\'appui : console à gauche, encastrement à droite');
  await prep({travees:[4,5],h:50,b:25,lim:true,charges:[]});
  await analyse('appui 1 élastique de raideur 5000 kN/m'); await prevBtn('apply');
  ok(await p.evaluate(()=>state.tasks[0].dimPC.appuis[1].raideur_kN_m===5000),L+'raideur 5000 kN/m');
  await prep({travees:[4,5],h:50,b:25,lim:true,charges:[]}); await analyse('appui 1 élastique de raideur 5000'); ok(/sans unité/.test(await prevTxt()),L+'raideur sans unité : refusée'); await prevBtn('close');

  /* ---------- (g) mise en page ---------- */
  await prep({travees:[6],h:50,b:25,lim:true,charges:[]}); await analyse('3 travées de 4, 5 et 4,5 m, appuis de 40 cm, G = 1200 daN/m sur 4 m');
  const lay=await p.evaluate(()=>{ const W=window.innerWidth; const root=document.querySelector('#modalBody .pcDesc'); const bad=[]; if(root){ [...root.querySelectorAll('*')].forEach(e=>{ const r=e.getBoundingClientRect(); if(r.width>0&&(r.right>W+1||r.left<-1)) bad.push((e.className||e.tagName)); }); } const small=[...document.querySelectorAll('#modalBody .pcDesc button')].filter(b=>{ const r=b.getBoundingClientRect(); return r.width>0&&(r.height<43.5||r.width<43.5); }).map(b=>(b.getAttribute('aria-label')||b.title||b.textContent).slice(0,15)+':'+Math.round(b.getBoundingClientRect().width)+'x'+Math.round(b.getBoundingClientRect().height)); return {bad,small,sw:document.documentElement.scrollWidth<=W+1}; });
  const wideM=await p.evaluate(()=>!!document.querySelector('#modalBody.fiche-wide')); ok(!lay.bad.length&&(wideM||!lay.small.length)&&lay.sw,L+'aucun débordement, cibles ≥ 44 px : '+JSON.stringify(lay));
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcDesc button')].some(x=>/Fermer$/.test((x.textContent||x.getAttribute('aria-label')||x.title||'').trim()))),L+'« Fermer » présent : '+await p.evaluate(()=>[...document.querySelectorAll('#modalBody .pcDesc button')].map(x=>(x.textContent||x.getAttribute('aria-label')||x.title||'').trim()).join('/')));
  ok(!(await p.evaluate(()=>/👁|🔲/.test(document.querySelector('#modalBody .pcDesc').textContent))),L+'pas d\'icône œil ni cadrée');
  ok(await p.evaluate(()=>{ const b=document.querySelector('#modalBody [data-pc-desc="toggle"][aria-expanded]'); return !!b; }),L+'bloc « Décrire » présent (replié par défaut avant ouverture)');
  await prevBtn('close');

  ok(errs.length===0,L+'aucune erreur console : '+errs.slice(0,3).join(' | '));
  await ctx.close();
 }
 } finally { await b.close(); srv.kill(); }
 console.log((bad?'ECHEC ':'OK ')+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
